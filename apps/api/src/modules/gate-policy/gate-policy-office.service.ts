import {
  ConflictException,
  HttpException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { refusal } from '../../common/domain-refusal-codes';
import { compareMoney } from '../../common/money.util';
import { changesTotal } from './gate-money.config';
import {
  GatePolicyRepository,
  type GatePolicyRow,
} from '../../repositories/gate-policy.repository';
import {
  InsurerGateRepository,
  type GateParties,
} from '../../repositories/insurer-gate.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import {
  CURRENT_INSURER_SHARE_RULE,
  insurerShareOf,
} from '../finance/insurer-share';
import { CommissionAccrualService } from '../commission/commission-accrual.service';
import { InvoiceService } from '../finance/invoice.service';
import { GateDocumentService } from '../insurer-gate/gate-document.service';
import { GateLandingService } from '../insurer-gate/gate-landing.service';
import { MandateWarningService } from '../mandate/mandate-warning.service';
import { PaperService } from '../paper/paper.service';
import type { RecordPolicyIssuanceDto } from '../policy/dto/record-policy-issuance.dto';
import { coverageTermsForLine } from '../quotation/coverage-terms.config';
import { PolicyService } from '../policy/policy.service';
import { UserRepository } from '../../repositories/user.repository';
import { RfqService } from '../rfq/rfq.service';
import type { ReceivePolicyDto } from './dto/gate-policy.dto';
import {
  dayText,
  gateMissingContent,
  type GateContractContent,
  type GateParty,
  type PolicyForm,
} from './gate-issue.config';

type Arrived = NonNullable<Awaited<ReturnType<GatePolicyRepository['policy']>>>;
type OfficePolicy = Awaited<ReturnType<GatePolicyRepository['officePolicy']>>;

/** Until the office verifies it, a policy with a mistake goes back; after that a change is an endorsement. */
const RETURNABLE = ['ISSUED', 'DISCREPANCY'];

/** Before it is accepted, or after while the office has not verified it. A return is said once. */
const mayGoBack = (
  row: Pick<GatePolicyRow, 'deliveredAt' | 'returnedAt' | 'acceptedAt'>,
  officeStatus: string | null,
): boolean =>
  row.deliveredAt !== null &&
  row.returnedAt === null &&
  (row.acceptedAt === null ||
    (officeStatus !== null &&
      (RETURNABLE as readonly string[]).includes(officeStatus)));

/** The words of the codes the company chose its cover from. */
function coverageLists(insuranceLineCode: string | null) {
  const { sumInsuredKinds, namedPerils, extensions } =
    coverageTermsForLine(insuranceLineCode);
  return { sumInsuredKinds, namedPerils, extensions };
}

/** The refusal's own code, for the invoice that waits: the screen words it. */
function codeOf(err: unknown): string | null {
  if (!(err instanceof HttpException)) return null;
  const body = err.getResponse();
  return typeof body === 'object' && 'code' in body ? String(body.code) : null;
}

/**
 * MODULE 19, PART 2, ITEM 5 — THE POLICY LANDS IN THE OFFICE.
 *
 * What the company issued becomes an ordinary policy of module 7: the same act that a person performs by
 * hand (`PolicyService.place`, `recordIssuance`, `InvoiceService.create`), filled from the company's row
 * and from nothing a person typed. Every guard of those acts holds here because it is they that run.
 *
 * ⚠️ EACH STEP MAY BE THE LAST ONE THAT RAN. Receiving again goes on from where it stopped: a policy already
 * recorded for this row is not recorded twice, and an invoice already raised is not raised twice.
 */
@Injectable()
export class GatePolicyOfficeService {
  constructor(
    private readonly gate: InsurerGateRepository,
    private readonly arrived: GatePolicyRepository,
    private readonly landing: GateLandingService,
    private readonly documents: GateDocumentService,
    private readonly rfqs: RfqService,
    private readonly policies: PolicyService,
    private readonly invoices: InvoiceService,
    private readonly commission: CommissionAccrualService,
    private readonly mandates: MandateWarningService,
    private readonly papers: PaperService,
    private readonly users: UserRepository,
    private readonly audit: AuditService,
  ) {}

  // ── reading ──────────────────────────────────────────────────────────────────────────────

  /** What came of this request after the customer's choice. */
  async view(rfqInsurerId: string, actor: AuthenticatedUser) {
    await this.rfqs.findVisibleSubmission(rfqInsurerId, actor);
    await this.landing.land(actor.organizationId);
    const parties = await this.gate.partiesByLine(rfqInsurerId);
    if (parties === null) return null;
    const line = await this.arrived.opportunityOfLine(rfqInsurerId);
    if (line === null) return null;
    const [versions, changes, amendment, office] = await Promise.all([
      this.arrived.policiesOfRequest(parties.id),
      this.arrived.changesForOffice(parties.id),
      this.arrived.priceToAgreeTo(parties.id),
      this.arrived.officePolicy(line.rfq.opportunityId),
    ]);
    const last = versions.at(0) ?? null;
    const recorded =
      last !== null && office !== null && office.gatePolicyId === last.id;
    const canReceive =
      last !== null &&
      last.deliveredAt !== null &&
      last.returnedAt === null &&
      last.acceptedAt === null;
    return {
      requestId: parties.id,
      state: parties.state,
      customerId: line.rfq.opportunity.customerId,
      coverage: coverageLists(parties.insuranceLineCode),
      policies: versions.map((row) => this.versionView(row)),
      changes,
      amendmentToAgreeTo: amendment,
      officePolicy:
        office === null
          ? null
          : {
              id: office.id,
              status: office.status,
              policyNumber: office.policyNumber,
              fromCompany: office.gatePolicyId !== null,
              invoiceId: office.invoices.at(0)?.id ?? null,
            },
      canReceive,
      // Module 7's own look before it issues. It needs the policy, which the first press of «استلم» places.
      check:
        canReceive && office !== null && actor.permissions.has('policy.issue')
          ? await this.lookBefore(office.id, last, actor)
          : null,
      canReturn:
        last !== null && mayGoBack(last, recorded ? office.status : null),
    };
  }

  /** ⚠️ A policy module 7 refuses to read is still shown, and still goes back: the refusal is said on receiving it. */
  private async lookBefore(
    officePolicyId: string,
    row: GatePolicyRow,
    actor: AuthenticatedUser,
  ) {
    try {
      return await this.policies.checkIssuance(
        officePolicyId,
        this.issuanceOf(row, '', {}),
        actor,
      );
    } catch (err) {
      if (codeOf(err) === null) throw err;
      return null;
    }
  }

  /** The policy file and its terms are the office's once they arrived; before that it is told one is coming. */
  private versionView(row: GatePolicyRow) {
    const { deliveries, documents, ...stated } = row;
    const failed = deliveries.filter((d) => d.outcome === 'FAILED');
    if (row.deliveredAt === null) {
      return {
        id: row.id,
        versionNumber: row.versionNumber,
        policyNumber: row.policyNumber,
        issuedAt: row.issuedAt,
        arrived: false as const,
        failedDeliveries: failed,
      };
    }
    return {
      ...stated,
      arrived: true as const,
      failedDeliveries: failed,
      documents,
      missingContent: gateMissingContent(
        row.content as unknown as GateContractContent,
        row.parties as unknown as GateParty[],
      ),
      // Owner decision 241/1 — all three go to the company, and no commission is taken off them.
      dueToCompany: insurerShareOf(CURRENT_INSURER_SHARE_RULE, {
        premiumAmount: row.premium,
        taxAmount: row.taxes,
        feesAmount: row.fees,
      }),
    };
  }

  private async officePolicyOf(rfqInsurerId: string): Promise<OfficePolicy> {
    const line = await this.arrived.opportunityOfLine(rfqInsurerId);
    return line === null
      ? null
      : this.arrived.officePolicy(line.rfq.opportunityId);
  }

  private async loadArrived(
    gatePolicyId: string,
    actor: AuthenticatedUser,
  ): Promise<{ row: Arrived; parties: GateParties }> {
    const row = await this.arrived.policy(gatePolicyId);
    if (row === null || row.officeOrganizationId !== actor.organizationId) {
      throw new NotFoundException('Policy not found');
    }
    // Once it is a policy of the office it is reached by the policy's own door — the one who checks it
    // need not see the opportunity it came through. Before that, by the request's.
    if (row.officePolicyId !== null) {
      await this.policies.get(row.officePolicyId, actor);
    } else {
      await this.rfqs.findVisibleSubmission(
        row.gateRequest.rfqInsurerId,
        actor,
      );
    }
    const parties = await this.gate.parties(row.gateRequestId);
    if (parties === null) throw new NotFoundException('Policy not found');
    if (row.deliveredAt === null) {
      throw new UnprocessableEntityException(
        refusal(
          'GATE_POLICY_HAS_NOT_ARRIVED',
          'The file of this policy has not reached the office yet.',
        ),
      );
    }
    if (row.returnedAt !== null) {
      throw new UnprocessableEntityException(
        refusal(
          'GATE_POLICY_WAS_RETURNED',
          'This policy went back to the company. Wait for the corrected version.',
        ),
      );
    }
    return { row, parties };
  }

  private async nameOf(actor: AuthenticatedUser): Promise<string> {
    return (await this.users.displayNameForUserId(actor.id)) ?? actor.email;
  }

  // ── the customer's agreement to an amendment ─────────────────────────────────────────────

  /** Item 2 — a price amended after his choice is issued only once his agreement to it is written down. */
  async customerAgreed(gateQuotationId: string, actor: AuthenticatedUser) {
    const quotation = await this.arrived.partiesOfQuotation(gateQuotationId);
    if (
      quotation === null ||
      quotation.officeOrganizationId !== actor.organizationId
    ) {
      throw new NotFoundException('Quotation not found');
    }
    const parties = await this.gate.parties(quotation.gateRequestId);
    if (parties === null) throw new NotFoundException('Quotation not found');
    await this.rfqs.findVisibleSubmission(parties.rfqInsurerId, actor);
    const amendment = await this.arrived.priceToAgreeTo(parties.id);
    const name = await this.nameOf(actor);
    const stamped =
      amendment === gateQuotationId &&
      (await this.arrived.stampCustomerAgreed(gateQuotationId, name)).count > 0;
    if (!stamped) {
      throw new ConflictException(
        refusal(
          'GATE_NO_AMENDMENT_TO_AGREE_TO',
          'There is no amended quotation waiting for the customer.',
        ),
      );
    }
    await this.gate.transaction((tx) =>
      this.gate.note(tx, parties, {
        state: parties.state,
        side: 'OFFICE',
        actorUserId: actor.id,
        actorName: name,
        reason: 'AMENDMENT_AGREED',
      }),
    );
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'GateQuotation',
      entityId: gateQuotationId,
      afterValue: { customerAgreed: true },
    });
    return this.view(parties.rfqInsurerId, actor);
  }

  // ── receiving ────────────────────────────────────────────────────────────────────────────

  async receive(
    gatePolicyId: string,
    dto: ReceivePolicyDto,
    actor: AuthenticatedUser,
  ) {
    const { row, parties } = await this.loadArrived(gatePolicyId, actor);
    if (row.acceptedAt !== null) {
      throw new ConflictException(
        refusal(
          'GATE_POLICY_ALREADY_RECEIVED',
          'This policy has already been received.',
        ),
      );
    }
    const line = await this.arrived.opportunityOfLine(parties.rfqInsurerId);
    if (line === null) throw new NotFoundException('Policy not found');
    const { opportunityId } = line.rfq;
    const before = await this.arrived.officePolicy(opportunityId);
    this.assertInvoiceCanFollow(before, row);

    let officePolicyId: string;
    try {
      officePolicyId = await this.record(
        row,
        before,
        opportunityId,
        dto,
        actor,
      );
    } catch (err) {
      // A colleague sent it back meanwhile, and the database held the policy where it was.
      const now = await this.arrived.policy(row.id);
      if (now === null || now.returnedAt !== null) throw this.wentBack();
      throw err;
    }
    const name = await this.nameOf(actor);
    await this.gate.transaction(async (tx) => {
      const { count } = await this.arrived.stampPolicy(
        tx,
        row.id,
        'acceptedAt',
        { acceptedAt: new Date(), acceptedByName: name, officePolicyId },
      );
      const moved =
        count === 0
          ? null
          : await this.gate.move(tx, parties, {
              from: ['SENT_TO_BROKER'],
              to: 'COMPLETED',
              side: 'OFFICE',
              actorUserId: actor.id,
              actorName: name,
            });
      // A colleague sent it back, or received it, while this was being written.
      if (moved === null) throw this.wentBack();
    });
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'GatePolicy',
      entityId: row.id,
      afterValue: { receivedByOffice: true, officePolicyId },
    });
    const invoiceWaitsFor = await this.raiseInvoice(
      opportunityId,
      row,
      dto,
      actor,
    );
    return {
      ...(await this.view(parties.rfqInsurerId, actor)),
      invoiceWaitsFor,
    };
  }

  /**
   * A corrected amount cannot reach an invoice somebody already paid on. The way out is the company's: it
   * sends the policy again with the amounts it was paid on, and the difference comes as an endorsement.
   */
  private assertInvoiceCanFollow(before: OfficePolicy, row: Arrived): void {
    const invoice = before?.invoices.at(0);
    if (
      invoice === undefined ||
      this.sameFigures(invoice, row) ||
      (invoice.status === 'INVOICED' && invoice._count.receipts === 0)
    ) {
      return;
    }
    throw new UnprocessableEntityException(
      refusal(
        'GATE_CORRECTION_INVOICE_HAS_MONEY',
        'Money was already collected on the invoice of the version before, so this one keeps its amounts. Return it to the company, and ask for the difference as an endorsement once it is received.',
      ),
    );
  }

  private sameFigures(
    invoice: NonNullable<OfficePolicy>['invoices'][number],
    row: Arrived,
  ): boolean {
    const stated = row.instalments as unknown as PolicyForm['instalments'];
    return (
      compareMoney(invoice.taxAmount, row.taxes) === 0 &&
      compareMoney(invoice.feesAmount, row.fees) === 0 &&
      compareMoney(invoice.totalAmount, row.total) === 0 &&
      invoice.instalments.length === stated.length &&
      invoice.instalments.every(
        (n, i) =>
          compareMoney(n.amount, stated[i].amount) === 0 &&
          dayText(n.dueDate) === stated[i].dueDate,
      )
    );
  }

  private async record(
    row: Arrived,
    before: OfficePolicy,
    opportunityId: string,
    dto: ReceivePolicyDto,
    actor: AuthenticatedUser,
  ): Promise<string> {
    // Written whole already, and only the stamp was missing. Without its terms it is finished below.
    if (before?.gatePolicyId === row.id && before._count.schedules > 0) {
      return before.id;
    }
    if (
      before !== null &&
      before.status !== 'PLACEMENT_CONFIRMED' &&
      before.gatePolicyId === null
    ) {
      return this.adopt(row, before, actor);
    }
    const policyId =
      before?.id ??
      (
        await this.policies.place(
          {
            opportunityId,
            inceptionDate: dayText(row.inceptionDate),
            expiryDate: dayText(row.expiryDate),
          },
          actor,
        )
      ).id;
    const paperId = await this.companyFile(row, actor);
    const issuance = this.issuanceOf(row, paperId, dto);
    try {
      if (
        before === null ||
        before.gatePolicyId === null ||
        before.gatePolicyId === row.id
      ) {
        await this.policies.recordIssuance(
          policyId,
          issuance,
          actor,
          row.id,
          row.issuedOn,
        );
      } else {
        await this.policies.receiveCorrection(
          policyId,
          issuance,
          actor,
          row.id,
          row.issuedOn,
        );
      }
    } catch (err) {
      // Refused for a reason that is missing, or raced: the copy just made is not left unfiled.
      await this.papers.discard([paperId], actor.id);
      throw err;
    }
    await this.mandates.recordAct(
      'ISSUE_POLICY',
      policyId,
      dto.mandateReason,
      actor,
    );
    return policyId;
  }

  /** The company's file, as this person's own unfiled paper: the act that follows files it. */
  private async companyFile(
    row: Arrived,
    actor: AuthenticatedUser,
  ): Promise<string> {
    const file = row.documents.findLast((d) => d.purpose === 'POLICY_FILE');
    const sealed = file ? await this.documents.sentBefore(file.id) : null;
    if (sealed === null) throw new NotFoundException('Paper not found');
    return this.papers.take(sealed, actor.id);
  }

  private policyPaper(paperId: string) {
    return {
      category: 'POLICY',
      classification: 'HIGHLY_CONFIDENTIAL',
      paperId,
    } as const;
  }

  /** The office had written this same policy down by hand while it waited: it is marked, not written again. */
  private async adopt(
    row: Arrived,
    office: NonNullable<OfficePolicy>,
    actor: AuthenticatedUser,
  ): Promise<string> {
    const same =
      office.policyNumber?.trim().toLowerCase() ===
        row.policyNumber.toLowerCase() &&
      office.issuedPremium !== null &&
      compareMoney(office.issuedPremium, row.premium) === 0 &&
      office.inceptionDate?.getTime() === row.inceptionDate.getTime() &&
      office.expiryDate?.getTime() === row.expiryDate.getTime();
    if (!same) {
      throw new UnprocessableEntityException(
        refusal(
          'GATE_POLICY_RECORDED_BY_HAND_DIFFERS',
          'The office already recorded a policy for this request by hand, and it is not the one the company sent.',
        ),
      );
    }
    // The file first: the mark is what says this step is done.
    const paperId = await this.companyFile(row, actor);
    await this.policies.attachDocuments(
      office.id,
      { documents: [this.policyPaper(paperId)] },
      actor,
    );
    const { count } = await this.arrived.adoptOfficePolicy(office.id, row.id);
    if (count === 0) {
      throw new ConflictException(
        refusal(
          'GATE_POLICY_ALREADY_RECEIVED',
          'This policy has already been received.',
        ),
      );
    }
    return office.id;
  }

  private issuanceOf(
    row: GatePolicyRow,
    paperId: string,
    reasons: ReceivePolicyDto,
  ): RecordPolicyIssuanceDto {
    const content = row.content as unknown as GateContractContent;
    const sums = row.sumsInsured as unknown as {
      code: string;
      amount: string;
    }[];
    const orLeft = <T>(value: T | null): T | undefined => value ?? undefined;
    return {
      policyNumber: row.policyNumber,
      issuedPremium: row.premium.toFixed(3),
      inceptionDate: dayText(row.inceptionDate),
      expiryDate: dayText(row.expiryDate),
      schedule: {
        limits: row.limits as Record<string, unknown>,
        sumsInsured: Object.fromEntries(sums.map((s) => [s.code, s.amount])),
        namedPerils: row.namedPerils,
        extensions: row.extensions,
      },
      documents: [this.policyPaper(paperId)],
      content: {
        insurerAddress: orLeft(content.insurerAddress),
        subjectMatter: orLeft(content.subjectMatter),
        natureOfRisks: orLeft(content.natureOfRisks),
        concludedOn: orLeft(content.concludedOn),
        inceptionTime: orLeft(content.inceptionTime),
        lossReportingPeriod: orLeft(content.lossReportingPeriod),
        lossReportingUnit: orLeft(content.lossReportingUnit),
        insurerSignedOn: orLeft(content.insurerSignedOn),
        insuredSignedOn: orLeft(content.insuredSignedOn),
        otherData: orLeft(content.otherData),
      },
      parties: (row.parties as unknown as GateParty[]).map(
        ({ role, fullName, address, sharePercent }) => ({
          role,
          fullName,
          address: orLeft(address),
          sharePercent: orLeft(sharePercent),
        }),
      ),
      missingContentReason: reasons.missingContentReason,
      similarPolicyReason: reasons.similarPolicyReason,
      screeningWarningReason: reasons.screeningWarningReason,
    };
  }

  /**
   * Its invoice, on the company's three figures and its own instalments. ⚠️ An invoice that cannot be raised
   * yet — no commission rate is recorded, for one — does not undo the policy: it waits on `/invoices` among
   * «وثائق بانتظار فاتورة» with the same figures already there, and the answer says why.
   */
  private async raiseInvoice(
    opportunityId: string,
    row: Arrived,
    dto: ReceivePolicyDto,
    actor: AuthenticatedUser,
  ): Promise<string | null> {
    const policy = await this.arrived.officePolicy(opportunityId);
    if (policy === null) return null;
    const existing = policy.invoices.at(0);
    if (existing !== undefined) {
      if (this.sameFigures(existing, row)) {
        // The same money, and perhaps another day of issue, whose rate is the one that counts.
        await this.commission.reissued(policy.id, actor.id);
        return null;
      }
      await this.invoices.cancel(
        existing.id,
        { reason: row.correctionNote ?? row.policyNumber },
        actor,
      );
    }
    // Also when an earlier attempt stopped after the cancelling and before this.
    await this.commission.reissued(policy.id, actor.id);
    const instalments = row.instalments as unknown as PolicyForm['instalments'];
    try {
      await this.invoices.create(
        {
          policyId: policy.id,
          taxAmount: row.taxes.toFixed(3),
          feesAmount: row.fees.toFixed(3),
          instalments,
          splitReason: dto.splitReason,
        },
        actor,
      );
      return null;
    } catch (err) {
      const code = codeOf(err);
      if (code === null) throw err;
      return code;
    }
  }

  // ── returning ────────────────────────────────────────────────────────────────────────────

  private tooLate(): UnprocessableEntityException {
    return new UnprocessableEntityException(
      refusal(
        'GATE_POLICY_RETURN_TOO_LATE',
        'This policy was already verified. A change to it is an endorsement.',
      ),
    );
  }

  private wentBack(): ConflictException {
    return new ConflictException(
      refusal(
        'GATE_POLICY_WAS_RETURNED',
        'This policy went back to the company. Wait for the corrected version.',
      ),
    );
  }

  /** Item 5 — the office does not edit what the company stated: a mistake goes back with its reason. */
  async giveBack(
    gatePolicyId: string,
    reason: string,
    actor: AuthenticatedUser,
  ) {
    const { row, parties } = await this.loadArrived(gatePolicyId, actor);
    const office = await this.officePolicyOf(parties.rfqInsurerId);
    if (
      row.acceptedAt !== null &&
      (office === null || !RETURNABLE.includes(office.status))
    ) {
      throw this.tooLate();
    }
    const name = await this.nameOf(actor);
    await this.gate.transaction(async (tx) => {
      // Held while it goes back: a check finishing at this moment is before it, or refused after it.
      if (
        row.acceptedAt !== null &&
        !(await this.arrived.holdIfReturnable(tx, office!.id, RETURNABLE))
      ) {
        throw this.tooLate();
      }
      const { count } = await this.arrived.stampPolicy(
        tx,
        row.id,
        'returnedAt',
        { returnedAt: new Date(), returnedByName: name, returnReason: reason },
      );
      const moved =
        count === 0
          ? null
          : await this.gate.move(tx, parties, {
              from: ['SENT_TO_BROKER', 'COMPLETED'],
              to: 'ISSUANCE_PENDING',
              side: 'OFFICE',
              actorUserId: actor.id,
              actorName: name,
              reason,
            });
      if (moved === null) throw this.wentBack();
    });
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'GatePolicy',
      entityId: row.id,
      afterValue: { returned: true, wasReceived: row.acceptedAt !== null },
    });
    return { returned: true as const };
  }

  // ── the policy's own page ────────────────────────────────────────────────────────────────

  /** What the company stated beside the office's own copy: the parts module 7 has no box for as well. */
  async ofPolicy(policyId: string, actor: AuthenticatedUser) {
    const { gatePolicyId, status } = await this.policies.get(policyId, actor);
    if (gatePolicyId === null) return null;
    const found = await this.arrived.policy(gatePolicyId);
    if (found === null) return null;
    const [versions, changes] = await Promise.all([
      this.arrived.policiesOfRequest(found.gateRequestId),
      this.arrived.changesForOffice(found.gateRequestId),
    ]);
    const row = versions.find((v) => v.id === gatePolicyId);
    if (row === undefined) return null;
    return {
      rfqInsurerId: found.gateRequest.rfqInsurerId,
      coverage: coverageLists(found.gateRequest.insuranceLineCode),
      stated: this.versionView(row),
      canReturn: mayGoBack(row, status),
      changes,
      /** MODULE 17 — what the company began itself, answered or not. */
      companyNotices: await this.arrived.companyNoticesOf(found.gateRequestId),
      /** What the changes the company confirmed added to what is due to it, less what they gave back. */
      dueFromChanges: changesTotal(changes),
    };
  }
}
