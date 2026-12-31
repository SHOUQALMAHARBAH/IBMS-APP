import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
  Logger,
} from '@nestjs/common';
import { NO_FULL_ACCOUNT_NUMBER } from '../../common/dto.util';
import { NOTICE_TERM_NAME_MAX } from '../renewal/renewal-rules.config';
import { Prisma } from '@prisma/client';
import { refusal } from '../../common/domain-refusal-codes';
import { addMoney, compareMoney, toMoney } from '../../common/money.util';
import {
  GatePolicyRepository,
  type IssuedPolicyRow,
} from '../../repositories/gate-policy.repository';
import { InsurerGateRepository } from '../../repositories/insurer-gate.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { GateCompanyService } from '../insurer-gate/gate-company.service';
import { GateLandingService } from '../insurer-gate/gate-landing.service';
import { scheduleInWords } from '../policy/policy-content.config';
import {
  codesNotOffered,
  coverageTermsForLine,
} from '../quotation/coverage-terms.config';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import { RenewalService } from '../renewal/renewal.service';
import type {
  CompanyCardDto,
  RecordReceiptDto,
  RenewalNoticeDto,
} from './dto/gate-policy.dto';
import { coverFigures, dayText } from './gate-issue.config';
import { companyMoney, policyFigures } from './gate-money.config';

const ended = (row: Pick<IssuedPolicyRow, 'expiryDate' | 'changes'>): boolean =>
  row.expiryDate < todayInJordan() ||
  row.changes.some((c) => c.isCancellation && c.state === 'CONFIRMED');

/**
 * MODULE 19, PART 2, ITEMS 8, 10, 11 AND 12 — THE COMPANY'S OWN BOOK: the policies it issued through its
 * offices by the day they end, what it is still owed for each, whether it wishes to renew, and what its
 * offices read about it.
 *
 * ⛔ Every read is of rows this company wrote or received. The office's window for renewals, its commission,
 * its invoice and what its customer paid are the office's, and none of them is reachable from here.
 */
@Injectable()
export class GateBookService {
  private readonly logger = new Logger(GateBookService.name);

  constructor(
    private readonly gate: InsurerGateRepository,
    private readonly policies: GatePolicyRepository,
    private readonly company: GateCompanyService,
    private readonly landing: GateLandingService,
    private readonly renewals: RenewalService,
    private readonly audit: AuditService,
  ) {}

  // ── the issued policies ──────────────────────────────────────────────────────────────────

  async book(actor: AuthenticatedUser) {
    await this.company.company(actor);
    const rows = await this.policies.issuedByCompany(actor.organizationId);
    const receipts = await this.policies.receipts(
      rows.map((r) => r.gateRequestId),
    );
    return rows.map((row) => {
      const mine = receipts.filter(
        (r) => r.gateRequestId === row.gateRequestId,
      );
      const money = companyMoney(row.total, row.changes, mine);
      return {
        ...row,
        ended: ended(row),
        // The line's own lists, for the terms of a renewal notice.
        coverage: coverageTermsForLine(row.gateRequest.insuranceLineCode),
        money: {
          due: money.due.toFixed(3),
          received: money.received.toFixed(3),
          open: money.open.toFixed(3),
        },
        receipts: mine.map((r) => ({
          id: r.id,
          amount: r.amount.toFixed(3),
          receivedOn: dayText(r.receivedOn),
          reference: r.reference,
          withdrawnAt: r.withdrawnAt,
          withdrawnReason: r.withdrawnReason,
          withTransfer: r.gateTransferLineId !== null,
        })),
      };
    });
  }

  private async issued(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<IssuedPolicyRow> {
    await this.company.company(actor);
    const row = (
      await this.policies.issuedByCompany(actor.organizationId)
    ).find((r) => r.id === id);
    if (row === undefined) throw new NotFoundException('Policy not found');
    return row;
  }

  // ── its receipts ─────────────────────────────────────────────────────────────────────────

  /** What the company itself wrote down as received. It says nothing to the office. */
  async recordReceipt(
    id: string,
    dto: RecordReceiptDto,
    actor: AuthenticatedUser,
  ) {
    const row = await this.issued(id, actor);
    const amount = toMoney(dto.amount);
    const receivedOn = new Date(`${dto.receivedOn.slice(0, 10)}T00:00:00.000Z`);
    if (receivedOn > todayInJordan()) {
      throw new UnprocessableEntityException(
        refusal(
          'GATE_RECEIPT_IN_THE_FUTURE',
          'Money is written down on the day it arrived, today or before.',
        ),
      );
    }
    const created = await this.policies.createReceipt(
      row.gateRequestId,
      {
        gatePolicyId: id,
        amount,
        receivedOn,
        reference: dto.reference ?? null,
        recordedByUserId: actor.id,
      },
      (already) => {
        const { open } = companyMoney(row.total, row.changes, already);
        if (compareMoney(amount, '0') <= 0 || compareMoney(amount, open) > 0) {
          throw new UnprocessableEntityException(
            refusal(
              'GATE_RECEIPT_ABOVE_WHAT_IS_DUE',
              `What is received is above zero and not more than what is still open (${open.toFixed(3)}).`,
            ),
          );
        }
      },
    );
    await this.audit.record({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'CompanyReceipt',
      entityId: created.id,
      afterValue: { gatePolicyId: id, amount: amount.toFixed(3) },
    });
    return this.book(actor);
  }

  async withdrawReceipt(id: string, reason: string, actor: AuthenticatedUser) {
    await this.company.company(actor);
    const receipt = await this.policies.receipt(id);
    if (receipt === null) throw new NotFoundException('Receipt not found');
    if (receipt.gateTransferLineId !== null) {
      throw new UnprocessableEntityException(
        refusal(
          'GATE_RECEIPT_CAME_WITH_A_TRANSFER',
          'This amount was written when the transfer was confirmed. Correct it on the transfer.',
        ),
      );
    }
    const { count } = await this.policies.withdrawReceipt(id, actor.id, reason);
    if (count === 0) {
      throw new ConflictException(
        refusal(
          'GATE_RECEIPT_ALREADY_WITHDRAWN',
          'This amount was already withdrawn.',
        ),
      );
    }
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'CompanyReceipt',
      entityId: id,
      afterValue: { withdrawn: true },
    });
    return this.book(actor);
  }

  // ── the renewal notice ───────────────────────────────────────────────────────────────────

  /**
   * Item 12 (owner decision 243/5) — whether it wishes to renew, and on what terms. The office reads it as
   * the insurer's notice of art. 19/أ/6, on the day it was sent, and it changes nothing by itself.
   */
  async sendNotice(
    id: string,
    dto: RenewalNoticeDto,
    actor: AuthenticatedUser,
  ) {
    const row = await this.issued(id, actor);
    if (row.deliveredAt === null) {
      throw new UnprocessableEntityException(
        refusal(
          'GATE_RENEWAL_NOT_FOR_THIS_POLICY',
          'The office has not received this policy yet.',
        ),
      );
    }
    if (ended(row)) {
      throw new UnprocessableEntityException(
        refusal(
          'GATE_POLICY_HAS_ENDED',
          'This policy has already ended or was cancelled.',
        ),
      );
    }
    const parties = await this.company.mine(row.gateRequestId, actor);
    const terms = dto.wishesToRenew ? this.terms(dto, row) : {};
    const created = await this.policies.createNotice(parties, {
      gatePolicyId: id,
      wishesToRenew: dto.wishesToRenew,
      ...terms,
      sentByUserId: actor.id,
      sentByName: await this.company.nameOf(actor),
    });
    await this.audit.record({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'GateRenewalNotice',
      entityId: created.id,
      afterValue: { gatePolicyId: id, wishesToRenew: dto.wishesToRenew },
    });
    await this.landing.land(parties.officeOrganizationId);
    return this.book(actor);
  }

  private terms(dto: RenewalNoticeDto, row: IssuedPolicyRow) {
    const lists = coverageTermsForLine(row.gateRequest.insuranceLineCode);
    const sums = dto.sumsInsured ?? [];
    const limits = dto.limits ?? [];
    const readable =
      dto.premium !== undefined &&
      compareMoney(dto.premium, '0') > 0 &&
      sums.length > 0 &&
      limits.length > 0 &&
      [...sums, ...limits].every(
        (f) =>
          f.code !== '' &&
          /^\d{1,15}(\.\d{1,3})?$/.test(f.amount) &&
          // The office's record of a notice takes no name with an account or a telephone in it.
          NO_FULL_ACCOUNT_NUMBER.test(f.code) &&
          f.code.length <= NOTICE_TERM_NAME_MAX,
      ) &&
      codesNotOffered(
        sums.map((s) => s.code),
        lists.sumInsuredKinds,
      ).length === 0 &&
      codesNotOffered(dto.namedPerils ?? [], lists.namedPerils).length === 0 &&
      codesNotOffered(dto.extensions ?? [], lists.extensions).length === 0;
    if (!readable) {
      throw new UnprocessableEntityException(
        refusal(
          'GATE_RENEWAL_TERMS_INVALID',
          'A wish to renew carries its premium, its sums insured and its limits, from the lists of this line.',
        ),
      );
    }
    const premium = toMoney(dto.premium!);
    const taxes = toMoney(dto.taxes ?? '0');
    const fees = toMoney(dto.fees ?? '0');
    return {
      premium,
      taxes,
      fees,
      total: addMoney(premium, taxes, fees),
      deductible: dto.deductible === undefined ? null : toMoney(dto.deductible),
      sumsInsured: sums as unknown as Prisma.InputJsonValue,
      limits: Object.fromEntries(limits.map((l) => [l.code, l.amount])),
      namedPerils: dto.namedPerils ?? [],
      extensions: dto.extensions ?? [],
      exclusions: dto.exclusions ?? null,
      conditions: dto.conditions ?? null,
    };
  }

  /** Runs in the office's context: a notice waits for the office's renewal to open, and opens none. */
  async landNotices(): Promise<void> {
    const waiting = await this.policies.noticesToLand();
    if (waiting.length === 0) return;
    const system = await this.policies.officeSystemUserId();
    for (const { renewalCaseId, notice } of waiting) {
      const words = scheduleInWords({
        sumsInsured: Object.fromEntries(
          coverFigures(notice.sumsInsured).map((s) => [s.code, s.amount]),
        ),
        namedPerils: notice.namedPerils,
        extensions: notice.extensions,
      });
      try {
        await this.renewals.recordInsurerNotice(
          renewalCaseId,
          {
            receivedOn: dayText(todayInJordan(notice.sentAt)),
            wishesToRenew: notice.wishesToRenew,
            premium: notice.premium?.toFixed(3),
            deductible: notice.deductible?.toFixed(3),
            sumsInsured: words.sumsInsured as Record<string, string>,
            limits: Object.fromEntries(
              coverFigures(notice.limits).map((l) => [l.code, l.amount]),
            ),
            namedPerils: words.namedPerils,
            extensions: words.extensions,
            exclusions: notice.exclusions ?? undefined,
          },
          system ?? notice.gateRequest.sentByUserId,
          {
            gateNoticeId: notice.id,
            sentAt: notice.sentAt,
            taxes: notice.taxes,
            fees: notice.fees,
            conditions: notice.conditions,
          },
        );
      } catch (err) {
        // Two reads landed it at the same moment: one row is one notice.
        if (
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === 'P2002'
        ) {
          continue;
        }
        // One notice the office's record will not take does not hold up the ones after it.
        this.logger.warn(
          `Renewal notice ${notice.id} did not land and is tried again on the next read: ${(err as Error).name}`,
        );
      }
    }
  }

  // ── its figures ──────────────────────────────────────────────────────────────────────────

  async figures(actor: AuthenticatedUser) {
    await this.company.company(actor);
    const [chosen, versions, book] = await Promise.all([
      this.policies.chosenRequests(actor.organizationId),
      this.policies.everyVersion(actor.organizationId),
      this.book(actor),
    ]);
    return policyFigures({
      chosen,
      policies: versions,
      open: book.map((row) => ({
        officeName:
          row.gateRequest.officeNameAr ?? row.gateRequest.officeNameEn ?? '',
        amount: toMoney(row.money.open),
      })),
    });
  }

  // ── what its offices read of it ──────────────────────────────────────────────────────────

  async card(actor: AuthenticatedUser) {
    await this.company.company(actor);
    return this.policies.companyCard(actor.organizationId);
  }

  async updateCard(dto: CompanyCardDto, actor: AuthenticatedUser) {
    const before = await this.card(actor);
    // Seven days off leaves no working day to count an answer in; the DTO already bounds it at six.
    const companyRestDays = [...dto.companyRestDays].sort((a, b) => a - b);
    await this.policies.updateCompanyCard(actor.organizationId, {
      address: dto.address,
      phone: dto.phone,
      email: dto.email,
      website: dto.website,
      quotationEmail: dto.quotationEmail,
      claimsEmail: dto.claimsEmail,
      companyRestDays,
    });
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'Organization',
      entityId: actor.organizationId,
      beforeValue: { companyRestDays: before?.companyRestDays ?? [] },
      afterValue: { companyRestDays },
    });
    return this.card(actor);
  }
}
