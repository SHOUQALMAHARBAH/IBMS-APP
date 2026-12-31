import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
  Optional,
} from '@nestjs/common';
import { Prisma } from '@ibms/db';
import type { EndorsementStatus, PolicyStatus } from '@ibms/db';
import {
  EndorsementRepository,
  type EndorsementWithContext,
} from '../../repositories/endorsement.repository';
import {
  PolicyRepository,
  type PolicyBeneficiary,
} from '../../repositories/policy.repository';
import { UserRepository } from '../../repositories/user.repository';
import {
  scheduleInForce,
  scheduleInWords,
} from '../policy/policy-content.config';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import { PolicyContractService } from '../policy/policy-contract.service';
import { RecommendationRepository } from '../../repositories/recommendation.repository';
import { CustomerRepository } from '../../repositories/customer.repository';
import { ScreeningOperationGateService } from '../customer/screening-operation-gate.service';
import { AuditService } from '../audit/audit.service';
import { WorkflowTransitionService } from '../workflow/workflow-transition.service';
import { CommissionLedgerService } from '../commission/commission-ledger.service';
import { canReadAllEndorsementOwners } from '../../common/rbac-visibility.util';
import { DutySegregationService } from '../duty-segregation/duty-segregation.service';
import {
  combinedDutyActView,
  type CombinedDutyActView,
} from '../../common/duty-segregation.view';
import { ApproveRefundDto } from './dto/approve-refund.dto';
import {
  compareMoney,
  formatMoney,
  quantizeMoney,
} from '../../common/money.util';
import {
  assertCoverageFigures,
  parseCalendarDate,
} from '../policy/policy.config';
import { parseHistoricalInstant } from '../../common/historical-instant.util';
import {
  assertDiscardWon,
  assertDiscardable,
  discardView,
  type DiscardView,
} from '../../common/discard.util';
import { DiscardDto } from '../../common/dto/discard.dto';
import {
  CANCELLATION_CHANGE_TYPE,
  cancellationAuditSnapshot,
  cancellationReturnPremium,
  commissionReversalAmount,
  commissionReversalAuditSnapshot,
  endorsementAuditSnapshot,
  premiumInForce,
  refundAuditSnapshot,
  refundNeedsApproval,
  signedPremiumAdjustment,
} from './endorsement.config';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { CreateEndorsementDto } from './dto/create-endorsement.dto';
import type { CreateCancellationDto } from './dto/create-cancellation.dto';
import type {
  AdvanceEndorsementDto,
  CalculateAdjustmentDto,
} from './dto/endorsement-step.dto';
import { LicenseGateService } from '../compliance-risk/license-gate.service';
import type { IssuanceStamp } from '../compliance-risk/license-gate.service';
import { BranchStampService } from '../../common/branch-stamp.service';
import { refusal } from '../../common/domain-refusal-codes';

export interface EndorsementView {
  id: string;
  policyId: string;
  customerId: string;
  type: string;
  changeType: string;
  status: EndorsementStatus;
  premiumAdjustment: string;
  /** Art. 8 — the day its terms begin. */
  effectiveFrom: Date | null;
  newBeneficiaries: PolicyBeneficiary[];
  noticeDocumentId: string | null;
  requestedByUserId: string;
  submittedToInsurerAt: Date | null;
  insurerConfirmedAt: Date | null;
  financialAdjustmentCalculatedAt: Date | null;
  appliedAt: Date | null;
  clientNotifiedAt: Date | null;
  cancellation: {
    reason: string;
    basis: string;
    returnPremium: string;
    clientNotifiedAt: Date | null;
  } | null;
  refund: {
    id: string;
    combinedDutyAct: CombinedDutyActView | null;
    amount: string;
    reason: string;
    raisedByUserId: string;
    approvedByUserId: string | null;
    approvedByName: string | null;
    approvalThresholdMatrixLevel: string | null;
    paidAt: Date | null;
    needsApproval: boolean;
  } | null;
  commissionReversal: { amount: string } | null;
  scheduleVersioned: boolean;
  createdAt: Date;
  /**
   * Set once this record was withdrawn as raised in error — null on every live one. Carries the actor, the
   * timestamp and the mandatory reason, because a record that vanished and a record marked withdrawn tell a
   * reader two different things and only one of them is true here.
   */
  discard: DiscardView | null;
}

function isUniqueViolation(err: unknown): boolean {
  return (
    err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002'
  );
}

/** Null when this endorsement does not change who the beneficiary is. */
function beneficiariesOf(e: {
  newBeneficiaries: Prisma.JsonValue;
}): PolicyBeneficiary[] | null {
  return e.newBeneficiaries as unknown as PolicyBeneficiary[] | null;
}

/**
 * Process 22 — Endorsement Management (backlog Part C #22, Domain B).
 *
 * `Endorsement` IS a `WorkflowTransitionService` entity — `status` moves only
 * through the engine along `REQUESTED → SUBMITTED_TO_INSURER → INSURER_CONFIRMED
 * → FINANCIAL_ADJUSTMENT_CALCULATED → (REFUND_APPROVAL_PENDING →) APPLIED →
 * CLIENT_NOTIFIED`. The child `Cancellation` / `Refund` / `CommissionReversal`
 * have no `status` (their lifecycle is the parent endorsement's). `Refund`
 * approval is maker/checker (`DutySegregationService`, which still refuses through
 * `assertDifferentActors` in a SEGREGATED office, + the
 * `Refund_maker_checker_distinct` CHECK). The commission reversal is created
 * **automatically** in the same step as the refund from the same return
 * premium — never a separate hand calculation (`policy-lifecycle.md`).
 */
@Injectable()
export class EndorsementService {
  private readonly logger = new Logger(EndorsementService.name);

  constructor(
    private readonly endorsements: EndorsementRepository,
    private readonly policies: PolicyRepository,
    private readonly recommendations: RecommendationRepository,
    private readonly customers: CustomerRepository,
    private readonly audit: AuditService,
    private readonly workflow: WorkflowTransitionService,
    private readonly commissionLedger: CommissionLedgerService,
    private readonly dutySegregation: DutySegregationService,
    private readonly licenseGate: LicenseGateService,
    /**
     * 🔴 OWNER DECISION 124 — the branch a record is stamped with at creation.
     *
     * ONE implementation for all four stamped records, which her own reasoning requires: «والشكلُ
     * الذي يُبنى فيه تقرأه خمسةُ مديولاتٍ بعده».
     *
     * ⚠️ LAST, DELIBERATELY. Inserted FIRST — which is where it went at first — it shifts every
     * positional argument in four `new XService(...)` spec constructions, and two doubles built
     * `as unknown as` in swapped slots still COMPILE. Appending leaves every existing argument
     * where it was, so the only thing a spec has to get right is the new one.
     */
    private readonly branchStamp: BranchStampService,
    private readonly contracts: PolicyContractService,
    private readonly users: UserRepository,
    @Optional() private readonly screeningGate?: ScreeningOperationGateService,
  ) {}

  private canReachAnyPolicy(actor: AuthenticatedUser): boolean {
    return canReadAllEndorsementOwners(actor);
  }

  private async safeAudit(
    input: Parameters<AuditService['record']>[0],
  ): Promise<void> {
    try {
      await this.audit.record(input);
    } catch (err) {
      this.logger.error(
        `Endorsement audit record (${input.action} ${input.entityType} ${input.entityId}) failed after the operation already committed`,
        err as Error,
      );
    }
  }

  /** Load the parent policy and enforce the caller's visibility on its
   * Customer; every miss collapses to one NotFoundException. */
  private async loadVisiblePolicy(
    policyId: string,
    actor: AuthenticatedUser,
  ): Promise<{
    id: string;
    customerId: string;
    status: PolicyStatus;
    opportunityId: string;
    issuedPremium: Prisma.Decimal | null;
    inceptionDate: Date | null;
    expiryDate: Date | null;
    termsInForceFrom: Date | null;
  }> {
    const policy = await this.policies.findById(policyId);
    if (!policy) throw new NotFoundException('Policy not found');
    const customer = await this.customers.findById(policy.customerId);
    if (
      !customer ||
      (!this.canReachAnyPolicy(actor) && customer.ownerUserId !== actor.id)
    ) {
      throw new NotFoundException('Policy not found');
    }
    return {
      id: policy.id,
      customerId: policy.customerId,
      status: policy.status,
      opportunityId: policy.opportunityId,
      issuedPremium: policy.issuedPremium,
      inceptionDate: policy.inceptionDate,
      expiryDate: policy.expiryDate,
      termsInForceFrom:
        scheduleInForce(
          [...policy.schedules].sort(
            (a, b) => b.effectiveFrom.getTime() - a.effectiveFrom.getTime(),
          ),
          todayInJordan(),
        )?.effectiveFrom ?? null,
    };
  }

  /** An endorsement / cancellation `effectiveFrom` must fall inside the cover
   * period and no earlier than the terms that count TODAY: earlier than that
   * would rewrite the "coverage in force at the loss date" a `Claim` relies on.
   * ⚠️ Not the newest version — an endorsement dated ahead is already written,
   * and one dated between the two takes its place before it (module 7 item 11). */
  private assertEffectiveWithinCover(
    label: string,
    effectiveFrom: Date,
    policy: {
      inceptionDate: Date | null;
      expiryDate: Date | null;
      termsInForceFrom: Date | null;
    },
  ): void {
    const floor = policy.termsInForceFrom ?? policy.inceptionDate;
    if (floor && effectiveFrom.getTime() < floor.getTime()) {
      throw new UnprocessableEntityException(
        refusal(
          'ENDORSEMENT_DATE_BEFORE_SCHEDULE',
          `${label} ${effectiveFrom.toISOString()} is before the current coverage-schedule version began (${floor.toISOString()}).`,
        ),
      );
    }
    if (
      policy.expiryDate &&
      effectiveFrom.getTime() > policy.expiryDate.getTime()
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'ENDORSEMENT_DATE_AFTER_EXPIRY',
          `${label} ${effectiveFrom.toISOString()} is after the policy expires (${policy.expiryDate.toISOString()}).`,
        ),
      );
    }
  }

  private async loadVisibleEndorsement(
    id: string,
    actor: AuthenticatedUser,
    label = 'Endorsement not found',
  ): Promise<EndorsementWithContext> {
    const endorsement = await this.endorsements.findById(id);
    if (!endorsement) throw new NotFoundException(label);
    const customer = await this.customers.findById(
      endorsement.policy.customerId,
    );
    if (
      !customer ||
      (!this.canReachAnyPolicy(actor) && customer.ownerUserId !== actor.id)
    ) {
      throw new NotFoundException(label);
    }
    return endorsement;
  }

  private async commissionRateFor(
    opportunityId: string,
  ): Promise<Prisma.Decimal> {
    const recommendation =
      await this.recommendations.findByOpportunityId(opportunityId);
    const rate = recommendation?.recommendedQuotation.commissionRatePercent;
    if (rate === null || rate === undefined) {
      throw new UnprocessableEntityException(
        refusal(
          'ENDORSEMENT_QUOTATION_HAS_NO_RATE',
          "The policy's quotation captured no commission rate — a commission reversal cannot be auto-computed. Capture the rate on the quotation first (Process 13).",
        ),
      );
    }
    return rate;
  }

  private async present(e: EndorsementWithContext): Promise<EndorsementView> {
    return (await this.presentMany([e]))[0];
  }

  /** Who approved a refund, by name; one read for the whole list. */
  private async presentMany(
    rows: EndorsementWithContext[],
  ): Promise<EndorsementView[]> {
    const ids = rows.flatMap((e) => e.refund?.approvedByUserId ?? []);
    const names =
      ids.length === 0
        ? new Map<string, string>()
        : await this.users.displayNamesForUserIds([...new Set(ids)]);
    return rows.map((e) => this.toView(e, names));
  }

  private toView(
    e: EndorsementWithContext,
    names: Map<string, string>,
  ): EndorsementView {
    return {
      id: e.id,
      discard: discardView(e),
      policyId: e.policyId,
      customerId: e.policy.customerId,
      type: e.type,
      changeType: e.changeType,
      status: e.status,
      premiumAdjustment: formatMoney(e.premiumAdjustment),
      effectiveFrom: e.effectiveFrom,
      newBeneficiaries: beneficiariesOf(e) ?? [],
      noticeDocumentId: e.noticeDocumentId,
      requestedByUserId: e.requestedByUserId,
      submittedToInsurerAt: e.submittedToInsurerAt,
      insurerConfirmedAt: e.insurerConfirmedAt,
      financialAdjustmentCalculatedAt: e.financialAdjustmentCalculatedAt,
      appliedAt: e.appliedAt,
      clientNotifiedAt: e.clientNotifiedAt,
      cancellation: e.cancellation
        ? {
            reason: e.cancellation.reason,
            basis: e.cancellation.basis,
            returnPremium: formatMoney(e.cancellation.returnPremium),
            clientNotifiedAt: e.cancellation.clientNotifiedAt,
          }
        : null,
      refund: e.refund
        ? {
            id: e.refund.id,
            amount: formatMoney(e.refund.amount),
            reason: e.refund.reason,
            raisedByUserId: e.refund.raisedByUserId,
            approvedByUserId: e.refund.approvedByUserId,
            approvedByName: e.refund.approvedByUserId
              ? (names.get(e.refund.approvedByUserId) ?? null)
              : null,
            approvalThresholdMatrixLevel: e.refund.approvalThresholdMatrixLevel,
            paidAt: e.refund.paidAt,
            needsApproval: refundNeedsApproval(e.refund.amount),
            // Part 4 step 5 — on the record, not only in a report.
            combinedDutyAct: combinedDutyActView(e.refund.combinedDutyAct),
          }
        : null,
      commissionReversal: e.commissionReversal
        ? { amount: formatMoney(e.commissionReversal.amount) }
        : null,
      scheduleVersioned: e.schedule !== null,
      createdAt: e.createdAt,
    };
  }

  // ---- request -----------------------------------------------------------

  /**
   * Module 7 item 10 — after issue a beneficiary changes by an endorsement and by nothing else, and on a
   * life policy only with the customer's written notice (Insurance Contracts Law, art. 31/a/2).
   */
  private async readBeneficiaries(
    policyId: string,
    dto: CreateEndorsementDto,
  ): Promise<PolicyBeneficiary[] | null> {
    const people = dto.newBeneficiaries ?? [];
    if (dto.changeType !== 'change_beneficiary') {
      if (people.length === 0 && !dto.noticePaperId) return null;
      throw new UnprocessableEntityException(
        refusal(
          'BENEFICIARY_CHANGE_IS_ITS_OWN_ENDORSEMENT',
          'Beneficiaries change by an endorsement of the kind change_beneficiary only.',
        ),
      );
    }
    if (people.length === 0) {
      throw new UnprocessableEntityException(
        refusal(
          'BENEFICIARY_CHANGE_NEEDS_THE_NEW_ONE',
          'Name who the beneficiary becomes.',
        ),
      );
    }
    if (
      !dto.noticePaperId &&
      (await this.contracts.beneficiaryNeedsNotice(policyId))
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'LIFE_BENEFICIARY_CHANGE_NEEDS_NOTICE',
          'Changing the beneficiary of a life policy needs the written notice as an uploaded paper.',
        ),
      );
    }
    this.contracts.checkBeneficiaryShares(
      people.map((person) => person.sharePercent ?? null),
    );
    return people.map((person) => ({
      fullName: person.fullName,
      address: person.address ?? null,
      sharePercent: person.sharePercent ?? null,
    }));
  }

  async requestEndorsement(
    policyId: string,
    dto: CreateEndorsementDto,
    actor: AuthenticatedUser,
    /** MODULE 17 — recorded from the company's own notice, and never from the browser. */
    gateCompanyNoticeId: string | null = null,
  ): Promise<EndorsementView> {
    /*
     * ز.١ — AN ENDORSEMENT THAT INCREASES COVER, and only that one.
     *
     * `EndorsementType` is POSITIVE | NEGATIVE, so the distinction the owner drew is already
     * modelled: POSITIVE adds cover and additional premium, NEGATIVE reduces it. ز.٢ protects the
     * reducing one explicitly — «بده يكمّلها وهذا حقّه» — and a cancellation has its own route,
     * `requestCancellation`, which is deliberately NOT gated.
     *
     * Refused at CREATION rather than only at apply, so an office is not led through a flow that
     * cannot complete; `apply` is gated too, because a POSITIVE endorsement raised while licensed
     * must not increase cover after the licence ends.
     */
    /* 🔴 OWNER DECISION 128 — the stamp, and it is null for a NEGATIVE endorsement by
       construction: the gate does not run on one, because reducing cover continues in all
       three states and is not an issuance act. */
    /* `currentLicenseNumber` is null here for the same reason and with the same meaning: the
       gate never ran, so nothing was read, and this path writes no certificate that would print
       it. ⛔ It is not filled in with a read of its own — a number nobody asked for, taken at an
       instant no act happened at, is worse than its absence. */
    let stamp: IssuanceStamp = {
      issuedUnderStudyLicenseId: null,
      currentLicenseNumber: null,
    };
    if (dto.type === 'POSITIVE') {
      stamp = await this.licenseGate.assertMayPractise(
        'INCREASE_COVER',
        () =>
          // Art. 21/b/5 — LAZY, so it costs no extra query unless the office has a partial
          // suspension. `loadVisiblePolicy` returns a narrow projection that does not carry
          // the line, so this reads the branch directly rather than widening it.
          this.policies.findInsuranceBranch(policyId),
        undefined,
        undefined,
        { entity: 'Policy', entityId: policyId, actorUserId: actor.id },
      );
    }
    const policy = await this.loadVisiblePolicy(policyId, actor);
    if (policy.status !== 'ACTIVE') {
      throw new UnprocessableEntityException(
        refusal(
          'ENDORSEMENT_NEEDS_AN_ACTIVE_POLICY',
          `Policy ${policyId} is ${policy.status}; a mid-term endorsement is raised on an ACTIVE policy.`,
        ),
      );
    }

    const effectiveFrom = parseCalendarDate(dto.effectiveFrom, 'effectiveFrom');
    this.assertEffectiveWithinCover('effectiveFrom', effectiveFrom, policy);
    const newBeneficiaries = await this.readBeneficiaries(policyId, dto);
    let targetCoverage: Prisma.InputJsonValue | null = null;
    if (dto.targetCoverage) {
      targetCoverage = {
        limits: assertCoverageFigures(
          dto.targetCoverage.limits,
          'targetCoverage.limits',
        ),
        ...scheduleInWords({
          ...dto.targetCoverage,
          sumsInsured: assertCoverageFigures(
            dto.targetCoverage.sumsInsured,
            'targetCoverage.sumsInsured',
          ),
        }),
      };
    }

    const created = await this.endorsements.create({
      /*
       * 🔴 OWNER DECISION 124 — THE BRANCH THIS RECORD IS ISSUED FROM, stamped here and frozen by
       * `transaction_branch_stamp_is_frozen`. Owner decision 173 row 23 prints it.
       *
       * ⚠️ NULL IS A REAL AND CURRENTLY UNIVERSAL ANSWER: measured on dev, 0 of 41 employees carry
       * a branch. Her criterion 3 permits «يُرفَض أو يُسجَّل ناقصاً صريحاً» and refusing would stop
       * every issuance in the product, so it is recorded absent and the screen says so. ⛔ And never
       * a default — «ولا يُكتَب فرعٌ افتراضيٌّ من عندِ النظام».
       */
      branchId: await this.branchStamp.forActor(actor.id),
      policyId,
      type: dto.type,
      changeType: dto.changeType,
      premiumAdjustment: signedPremiumAdjustment(dto.type, dto.premiumAmount),
      effectiveFrom,
      requestedByUserId: actor.id,
      targetCoverage,
      newBeneficiaries,
      noticePaperId: dto.noticePaperId ?? null,
      issuedUnderStudyLicenseId: stamp.issuedUnderStudyLicenseId,
      gateCompanyNoticeId,
    });

    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'Endorsement',
      entityId: created.id,
      afterValue: endorsementAuditSnapshot(created),
    });

    return this.present(await this.loadVisibleEndorsement(created.id, actor));
  }

  async requestCancellation(
    policyId: string,
    dto: CreateCancellationDto,
    actor: AuthenticatedUser,
    gateCompanyNoticeId: string | null = null,
  ): Promise<EndorsementView> {
    const policy = await this.loadVisiblePolicy(policyId, actor);
    if (policy.status !== 'ACTIVE') {
      throw new UnprocessableEntityException(
        refusal(
          'CANCELLATION_NEEDS_AN_ACTIVE_POLICY',
          `Policy ${policyId} is ${policy.status}; a cancellation is raised on an ACTIVE policy.`,
        ),
      );
    }
    if (
      policy.issuedPremium === null ||
      policy.inceptionDate === null ||
      policy.expiryDate === null
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'CANCELLATION_POLICY_HAS_NO_PREMIUM',
          `Policy ${policyId} has no issued premium / period on record — a cancellation return premium cannot be computed.`,
        ),
      );
    }

    // At most one in-flight cancellation per policy (the policy stays ACTIVE
    // until the first one is APPLIED, so the plain status check above is not
    // enough — a second cancellation would mint a second Refund +
    // CommissionReversal). Pre-check for a friendly 409; the partial UNIQUE
    // index `Endorsement_one_live_cancellation_per_policy` is the real race
    // backstop (ibms-brain/meta/lex/race-safe-invariants.md).
    const liveCancellation =
      await this.endorsements.findLiveCancellation(policyId);
    if (liveCancellation) {
      throw new ConflictException(
        `Policy ${policyId} already has an in-flight cancellation endorsement (${liveCancellation.id}).`,
      );
    }

    const cancellationDate = parseCalendarDate(
      dto.effectiveFrom,
      'effectiveFrom',
    );
    this.assertEffectiveWithinCover('effectiveFrom', cancellationDate, policy);

    /*
     * THE REFUND IS COMPUTED FROM THE PREMIUM IN FORCE, NOT THE PREMIUM AT ISSUANCE.
     * Changed 2026-11-06 (module 0-c batch 6).
     *
     * This passed `policy.issuedPremium` straight in. `issuedPremium` is written ONCE, by
     * `recordIssuance`, and never again — measured: nothing under `modules/endorsement` writes it,
     * and an endorsement records its money as a signed `premiumAdjustment` on its own row instead.
     * So a policy issued at 1,000 that took an applied +500 endorsement was covered for 1,500 and
     * refunded pro-rata on 1,000: the client is short-changed on every positive endorsement and
     * over-refunded on every negative one, by exactly the unexpired share of the adjustment.
     *
     * The cancellation endorsement being created here is NOT in the sum — it does not exist yet at
     * this point, which is why the sum is taken before `createCancellationEndorsement` rather than
     * needing to exclude itself. The `findLiveCancellation` guard above is what guarantees there is
     * no OTHER live cancellation whose adjustment could be double-counted.
     */
    const appliedAdjustments =
      await this.endorsements.sumAppliedPremiumAdjustments(policyId);
    const premiumNow = premiumInForce({
      issuedPremium: policy.issuedPremium,
      appliedAdjustments,
    });
    if (compareMoney(premiumNow, 0) <= 0) {
      // Not clamped to zero: a non-positive premium in force means the applied endorsements have
      // cancelled out or exceeded the issued premium, which is a data fault upstream. Computing a
      // pro-rata share of it would return a plausible number for an impossible policy.
      throw new UnprocessableEntityException(
        refusal(
          'CANCELLATION_PREMIUM_IN_FORCE_NOT_POSITIVE',
          `Policy ${policyId} has an issued premium of ${formatMoney(policy.issuedPremium)} and applied endorsement adjustments of ${formatMoney(appliedAdjustments)}, leaving a premium in force of ${formatMoney(premiumNow)} — a cancellation return premium cannot be computed from a non-positive premium.`,
        ),
      );
    }
    const { returnPremium } = cancellationReturnPremium({
      issuedPremium: premiumNow,
      inceptionDate: policy.inceptionDate,
      expiryDate: policy.expiryDate,
      cancellationDate,
      basis: dto.basis,
    });

    let created: Awaited<
      ReturnType<EndorsementRepository['createCancellationEndorsement']>
    >;
    try {
      created = await this.endorsements.createCancellationEndorsement(
        {
          policyId,
          type: 'NEGATIVE',
          changeType: CANCELLATION_CHANGE_TYPE,
          /*
           * 🔴 OWNER DECISION 124 — AND THIS PATH WAS FOUND BY THE COMPILER, NOT BY READING.
           *
           * `CreateEndorsementInput.branchId` is REQUIRED-but-nullable rather than optional, and
           * this is what that bought: a SECOND endorsement create path — a cancellation — that an
           * optional field would have left silently unstamped. A cancellation is one of the acts an
           * inspector asks about by branch, so an unstamped one is a gap in exactly the answer the
           * decision exists to protect.
           */
          branchId: await this.branchStamp.forActor(actor.id),
          premiumAdjustment: signedPremiumAdjustment('NEGATIVE', returnPremium),
          effectiveFrom: cancellationDate,
          requestedByUserId: actor.id,
          targetCoverage: null,
          /* 🔴 OWNER DECISION 128 — ALWAYS NULL, and the compiler asked for it rather than
             letting it default. Cancelling a policy is work on existing business: it is in
             `LICENCE_UNGATED_ACTS`, it continues in all three states, and it is not an
             issuance act — so there is no gap for it to have been issued in. */
          issuedUnderStudyLicenseId: null,
          gateCompanyNoticeId,
        },
        {
          reason: dto.reason,
          basis: dto.basis,
          returnPremium: quantizeMoney(returnPremium),
        },
      );
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new ConflictException(
          `Policy ${policyId} already has an in-flight cancellation endorsement.`,
        );
      }
      throw err;
    }
    const { endorsement, cancellation } = created;

    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'Endorsement',
      entityId: endorsement.id,
      afterValue: endorsementAuditSnapshot(endorsement),
    });
    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'Cancellation',
      entityId: cancellation.id,
      afterValue: cancellationAuditSnapshot(cancellation),
    });

    return this.present(
      await this.loadVisibleEndorsement(endorsement.id, actor),
    );
  }

  // ---- lifecycle -------------------------------------------------------

  private async transition(
    id: string,
    to: EndorsementStatus,
    actorUserId: string,
    data?: Record<string, unknown>,
  ): Promise<void> {
    await this.workflow.transition({
      entityType: 'Endorsement',
      entityId: id,
      toStatus: to,
      actorUserId,
      data,
    });
  }

  /**
   * MODULE 19, PART 2, ITEM 7 — the company's answer, sent from its own portal, on the office's endorsement.
   * Its figure takes the place of the office's estimate before the adjustment is worked out from it.
   */
  async landCompanyConfirmation(
    id: string,
    answer: {
      sentAt: Date;
      at: Date;
      premium: Prisma.Decimal;
      onBehalfOfUserId: string;
    },
  ): Promise<void> {
    const e = await this.endorsements.findById(id);
    // The company answered before the office's own mark that it was sent: that mark comes first.
    if (e?.status === 'REQUESTED') {
      await this.transition(
        id,
        'SUBMITTED_TO_INSURER',
        answer.onBehalfOfUserId,
        { submittedToInsurerAt: answer.sentAt },
      );
    } else if (e?.status !== 'SUBMITTED_TO_INSURER') return;
    const premiumAdjustment = signedPremiumAdjustment(e.type, answer.premium);
    await this.endorsements.takeCompanyFigure(id, premiumAdjustment);
    await this.transition(id, 'INSURER_CONFIRMED', answer.onBehalfOfUserId, {
      insurerConfirmedAt: answer.at,
    });
    await this.safeAudit({
      userId: answer.onBehalfOfUserId,
      action: 'UPDATE',
      entityType: 'Endorsement',
      entityId: id,
      beforeValue: { premiumAdjustment: formatMoney(e.premiumAdjustment) },
      afterValue: {
        premiumAdjustment: formatMoney(premiumAdjustment),
        source: 'INSURER_PORTAL',
      },
    });
  }

  /** `throughPortal` — sent to the company inside the system (`GateChangeService`), and only once. */
  async advance(
    id: string,
    dto: AdvanceEndorsementDto,
    actor: AuthenticatedUser,
    throughPortal = false,
  ): Promise<EndorsementView> {
    const e = await this.loadVisibleEndorsement(id, actor);
    if (
      !throughPortal &&
      e.policy.source === 'INSURER_PORTAL' &&
      (e.status === 'REQUESTED' || e.status === 'SUBMITTED_TO_INSURER')
    ) {
      throw new ConflictException(
        refusal(
          'ENDORSEMENT_GOES_THROUGH_THE_PORTAL',
          'The company issued this policy through the portal, so a change to it is sent and answered there.',
        ),
      );
    }
    const at = dto.occurredAt
      ? parseHistoricalInstant(dto.occurredAt, 'occurredAt')
      : new Date();

    if (e.status === 'REQUESTED') {
      await this.transition(id, 'SUBMITTED_TO_INSURER', actor.id, {
        submittedToInsurerAt: at,
      });
    } else if (e.status === 'SUBMITTED_TO_INSURER') {
      if (
        e.submittedToInsurerAt &&
        at.getTime() < e.submittedToInsurerAt.getTime()
      ) {
        throw new UnprocessableEntityException(
          refusal(
            'ENDORSEMENT_OCCURRED_BEFORE_SUBMISSION',
            `occurredAt ${at.toISOString()} is before the submission to the insurer (${e.submittedToInsurerAt.toISOString()}).`,
          ),
        );
      }
      await this.transition(id, 'INSURER_CONFIRMED', actor.id, {
        insurerConfirmedAt: at,
      });
    } else {
      throw new UnprocessableEntityException(
        refusal(
          'ENDORSEMENT_ADVANCE_OUT_OF_ORDER',
          `Endorsement ${id} is ${e.status}; \`advance\` walks REQUESTED → SUBMITTED_TO_INSURER → INSURER_CONFIRMED only.`,
        ),
      );
    }

    return this.present(await this.loadVisibleEndorsement(id, actor));
  }

  async calculateAdjustment(
    id: string,
    dto: CalculateAdjustmentDto,
    actor: AuthenticatedUser,
  ): Promise<EndorsementView> {
    const e = await this.loadVisibleEndorsement(id, actor);

    if (
      e.status !== 'INSURER_CONFIRMED' &&
      e.status !== 'FINANCIAL_ADJUSTMENT_CALCULATED'
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'ENDORSEMENT_ADJUSTMENT_NEEDS_CONFIRMED',
          `Endorsement ${id} is ${e.status}; the financial adjustment is calculated from INSURER_CONFIRMED.`,
        ),
      );
    }

    const isCancellation = e.changeType === CANCELLATION_CHANGE_TYPE;

    // A premium override applies only to a non-cancellation and only on the
    // FIRST calculate-adjustment call (INSURER_CONFIRMED). A cancellation's
    // return premium was computed from the basis at request; and once the
    // Refund + CommissionReversal are minted from a figure, re-basing that
    // figure silently would decouple them — so a late, materially different
    // override is a loud 422, not a silent no-op.
    let premiumAdjustment = e.premiumAdjustment;
    if (dto.premiumAmount && !isCancellation) {
      const overridden = signedPremiumAdjustment(e.type, dto.premiumAmount);
      // Module 19 — the company stated this figure when it confirmed the change. It is not rewritten here.
      if (
        e.policy.source === 'INSURER_PORTAL' &&
        compareMoney(overridden, e.premiumAdjustment) !== 0
      ) {
        throw new UnprocessableEntityException(
          refusal(
            'ENDORSEMENT_FIGURE_IS_THE_COMPANYS',
            `The company confirmed this change at ${formatMoney(e.premiumAdjustment)} through the portal. Another figure is another change, sent to it.`,
          ),
        );
      }
      if (e.status === 'INSURER_CONFIRMED') {
        premiumAdjustment = overridden;
        await this.endorsements.updatePremiumAdjustment(id, premiumAdjustment);
      } else if (compareMoney(overridden, e.premiumAdjustment) !== 0) {
        throw new UnprocessableEntityException(
          refusal(
            'ENDORSEMENT_ADJUSTMENT_ALREADY_CALCULATED',
            `Endorsement ${id} adjustment is already calculated at ${formatMoney(e.premiumAdjustment)}; a premium override must be supplied on the first calculate-adjustment call.`,
          ),
        );
      }
    }

    // Negative endorsement (incl. cancellation) → the auto-tied Refund +
    // CommissionReversal, created TOGETHER in one $transaction from the SAME
    // premium adjustment so "a return premium is recorded" ⟺ "a commission
    // reversal exists" (policy-lifecycle.md: "the two numbers must move
    // together", "never computed separately by hand"). `e.refund === null`
    // implies `e.commissionReversal === null` (they are atomic), so one check
    // guards both and a crash-recovery re-call is a clean no-op once they
    // exist.
    const refundExistedBefore = e.refund !== null;
    // Nothing returned, no refund and no commission to take back: a change of beneficiary, for one.
    if (
      e.type === 'NEGATIVE' &&
      !refundExistedBefore &&
      !premiumAdjustment.isZero()
    ) {
      const returnAmount = premiumAdjustment.abs();
      const rate = await this.commissionRateFor(e.policy.opportunityId);
      const reversal = commissionReversalAmount(returnAmount, rate);
      const needsApproval = refundNeedsApproval(returnAmount);
      try {
        await this.endorsements.createRefundAndReversal(
          {
            endorsementId: id,
            amount: quantizeMoney(returnAmount),
            reason: isCancellation ? 'cancellation' : 'premium_reduction',
            raisedByUserId: actor.id,
            approvalThresholdMatrixLevel: needsApproval
              ? 'requires_manager_approval'
              : 'below_threshold_auto',
          },
          { endorsementId: id, amount: reversal },
        );
      } catch (err) {
        if (isUniqueViolation(err)) {
          throw new ConflictException(
            `Endorsement ${id} financial artefacts were recorded concurrently.`,
          );
        }
        throw err;
      }
    }

    if (e.status === 'INSURER_CONFIRMED') {
      await this.transition(id, 'FINANCIAL_ADJUSTMENT_CALCULATED', actor.id, {
        financialAdjustmentCalculatedAt: new Date(),
      });
    }

    // Reload for the up-to-date refund flag + the newly-created artefact ids.
    const after = await this.endorsements.findById(id);
    if (after?.refund && !refundExistedBefore) {
      await this.safeAudit({
        userId: actor.id,
        action: 'CREATE',
        entityType: 'Refund',
        entityId: after.refund.id,
        afterValue: refundAuditSnapshot(after.refund),
      });
    }
    if (after?.commissionReversal && !refundExistedBefore) {
      await this.safeAudit({
        userId: actor.id,
        action: 'CREATE',
        entityType: 'CommissionReversal',
        entityId: after.commissionReversal.id,
        afterValue: commissionReversalAuditSnapshot(after.commissionReversal),
      });
      // Process 36 — reflect the reversal onto the policy's CommissionLedgerEntry
      // (accumulate `reversedAmount`; flip `-> reversed` once fully clawed
      // back). Best-effort, like the #29 lossRatio.recomputeForPolicy call: it
      // must never fail the endorsement flow, the ledger entry may not exist
      // (Finance may not have run `commission.calculate` yet), and it recomputes
      // from live rows so a missed call self-heals on the next endorsement and
      // `settle` re-checks the same gate.
      try {
        await this.commissionLedger.reconcileReversalForPolicy(
          e.policy.id,
          actor.id,
        );
      } catch (err) {
        this.logger.error(
          `Endorsement ${id}: reflecting the commission reversal onto the ledger entry failed (non-fatal): ${(err as Error).message}`,
        );
      }
    }
    if (
      after &&
      after.type === 'NEGATIVE' &&
      after.refund !== null &&
      refundNeedsApproval(after.refund.amount) &&
      after.refund.approvedByUserId === null &&
      after.status === 'FINANCIAL_ADJUSTMENT_CALCULATED'
    ) {
      await this.transition(id, 'REFUND_APPROVAL_PENDING', actor.id);
    }

    await this.safeAudit({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'Endorsement',
      entityId: id,
      afterValue: {
        premiumAdjustment: formatMoney(premiumAdjustment),
        type: e.type,
        changeType: e.changeType,
        hasRefund: e.type === 'NEGATIVE',
      },
    });

    return this.present(await this.loadVisibleEndorsement(id, actor));
  }

  /** Shared "apply" — transition to APPLIED (stamping `appliedAt` in the same
   * write), version the schedule, then cancel the policy for a cancellation.
   * Re-entrant: if already APPLIED with no versioned schedule it just does the
   * schedule. Refuses outright if an at/above-threshold `Refund` is still
   * unapproved (the maker/checker gate — structurally enforced HERE, not only
   * by the `REFUND_APPROVAL_PENDING` status, because a crash or a concurrent
   * call can strand the endorsement at `FINANCIAL_ADJUSTMENT_CALCULATED` with
   * an unapproved refund; `maker-checker-segregation.md`). */
  private async applyCore(
    e: EndorsementWithContext,
    actor: AuthenticatedUser,
  ): Promise<void> {
    if (
      e.refund !== null &&
      refundNeedsApproval(e.refund.amount) &&
      e.refund.approvedByUserId === null
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'ENDORSEMENT_REFUND_NEEDS_APPROVAL',
          `Endorsement ${e.id} has a return-premium refund of ${formatMoney(e.refund.amount)} at or above the approval threshold that has not been approved — approve it via \`POST /refunds/${e.refund.id}/approve\`.`,
        ),
      );
    }

    if (e.status !== 'APPLIED') {
      await this.transition(e.id, 'APPLIED', actor.id, {
        appliedAt: new Date(),
      });
    }

    const isCancellation = e.changeType === CANCELLATION_CHANGE_TYPE;
    const existing = await this.policies.scheduleForEndorsement(e.id);
    if (existing === null) {
      const tc = e.targetCoverage as {
        limits: Prisma.InputJsonValue;
        sumsInsured: Prisma.InputJsonValue;
        namedPerils: string[];
        extensions: string[];
      } | null;
      try {
        const schedule = await this.policies.versionScheduleForEndorsement({
          policyId: e.policyId,
          endorsementId: e.id,
          effectiveFrom: e.effectiveFrom ?? e.createdAt,
          isCancellation,
          targetCoverage: tc,
          newBeneficiaries: beneficiariesOf(e),
        });
        if (schedule) {
          await this.safeAudit({
            userId: actor.id,
            action: 'CREATE',
            entityType: 'PolicySchedule',
            entityId: schedule.id,
            afterValue: {
              policyId: e.policyId,
              sourceEndorsementId: e.id,
              effectiveFrom: schedule.effectiveFrom.toISOString(),
            },
          });
        }
      } catch (err) {
        if (isUniqueViolation(err)) {
          throw new ConflictException(
            `Endorsement ${e.id} schedule version was written concurrently.`,
          );
        }
        throw err;
      }
    }

    if (isCancellation) {
      // A cancellation's terminal state IS a safety gate — a policy left
      // ACTIVE after its cover was cancelled would be picked up by renewal /
      // cross-sell sweeps and would accept claims. Per the #20 generalisation
      // in `policy-lifecycle.md` ("a best-effort status walk whose terminal
      // state is a safety gate must fail loudly"), an unappliable outcome is a
      // hard 409, not a swallowed warn. Already-CANCELLED (a concurrent apply
      // won) is success. The endorsement is already APPLIED + the schedule
      // closed, so a retry of `POST /endorsements/:id/apply` is re-entrant and
      // just re-attempts this step.
      try {
        await this.workflow.transition({
          entityType: 'Policy',
          entityId: e.policyId,
          toStatus: 'CANCELLED',
          actorUserId: actor.id,
        });
      } catch (err) {
        const policyNow = await this.policies.findStatus(e.policyId);
        if (policyNow?.status === 'CANCELLED') {
          return;
        }
        throw new ConflictException(
          `Endorsement ${e.id} applied but Policy ${e.policyId} could not be moved to CANCELLED (now ${policyNow?.status ?? 'unknown'}): ${(err as Error).message}. Retry \`POST /endorsements/${e.id}/apply\`.`,
        );
      }
    }
  }

  async apply(
    id: string,
    actor: AuthenticatedUser,
    /** Decision 235/3 — what the employee wrote when shown the screening warning. Optional. */
    screeningWarningReason?: string,
  ): Promise<EndorsementView> {
    const e = await this.loadVisibleEndorsement(id, actor);
    /*
     * The second half of ز.١'s cover-increase act: applying a POSITIVE endorsement is when cover
     * actually increases. A NEGATIVE one is untouched, because reducing cover and refunding is work
     * on existing business.
     */
    if (e.type === 'POSITIVE') {
      await this.licenseGate.assertMayPractise(
        'INCREASE_COVER',
        () =>
          // Art. 21/b/5 — the policy this endorsement sits on carries the line. LAZY, so it costs
          // no extra query unless the office has a partial suspension.
          this.policies.findInsuranceBranch(e.policyId),
        undefined,
        undefined,
        { entity: 'Endorsement', entityId: e.id, actorUserId: actor.id },
      );
    }
    if (e.status === 'REFUND_APPROVAL_PENDING') {
      throw new UnprocessableEntityException(
        refusal(
          'ENDORSEMENT_PENDING_REFUND_APPROVAL',
          `Endorsement ${id} is pending refund approval — apply it via \`POST /refunds/:id/approve\`.`,
        ),
      );
    }
    if (
      e.status !== 'FINANCIAL_ADJUSTMENT_CALCULATED' &&
      e.status !== 'APPLIED'
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'ENDORSEMENT_APPLY_NEEDS_ADJUSTMENT',
          `Endorsement ${id} is ${e.status}; it is applied once the financial adjustment is calculated.`,
        ),
      );
    }
    await this.applyCore(e, actor);
    await this.safeAudit({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'Endorsement',
      entityId: id,
      afterValue: { status: 'APPLIED', changeType: e.changeType },
    });
    // MODULE 15 item 7 — a material change to a policy asks whether the customer's sanctions
    // screening is valid. A warning is recorded with what was wrong; the change is never refused.
    await this.screeningGate?.check({
      customerId: e.policy.customerId,
      operation: 'POLICY_MATERIAL_CHANGE',
      entityType: 'Endorsement',
      entityId: id,
      actorUserId: actor.id,
      reason: screeningWarningReason,
    });
    return this.present(await this.loadVisibleEndorsement(id, actor));
  }

  async approveRefund(
    refundId: string,
    /** Present only when the approver is also the raiser and the office has declared COMBINED mode. */
    dto: ApproveRefundDto | undefined,
    actor: AuthenticatedUser,
  ): Promise<EndorsementView> {
    const refund = await this.endorsements.findRefundById(refundId);
    if (!refund) throw new NotFoundException('Refund not found');
    const customer = await this.customers.findById(
      refund.endorsement.policy.customerId,
    );
    if (
      !customer ||
      (!this.canReachAnyPolicy(actor) && customer.ownerUserId !== actor.id)
    ) {
      throw new NotFoundException('Refund not found');
    }

    const e = refund.endorsement;
    // MODULE 8 item 11 — the insurer's own credit replaced the amount somebody approved, so the approval
    // is asked for again on a change that is applied already.
    const askedAgain =
      (e.status === 'APPLIED' || e.status === 'CLIENT_NOTIFIED') &&
      refund.approvedByUserId === null &&
      refund.paidAt === null &&
      refundNeedsApproval(refund.amount);
    if (e.status !== 'REFUND_APPROVAL_PENDING' && !askedAgain) {
      throw new UnprocessableEntityException(
        refusal(
          'ENDORSEMENT_NO_REFUND_APPROVAL_PENDING',
          `Endorsement ${e.id} is ${e.status}; there is no refund approval pending.`,
        ),
      );
    }
    if (refund.approvedByUserId !== null) {
      throw new ConflictException(
        `Refund ${refundId} has already been approved.`,
      );
    }
    // Part 4 — in a SEGREGATED office this throws exactly as `assertDifferentActors` did and returns
    // nothing; in a COMBINED one it requires a reason, records the act with the hat the approver wore, and
    // returns the id the write below has to carry. The CHECK constraint refuses the write either way if the
    // id is null, so a caller that dropped the value on the floor would be refused by the database.
    const combinedDutyActId = await this.dutySegregation.resolve({
      constraint: 'Refund_maker_checker_distinct',
      makerId: refund.raisedByUserId,
      checkerId: actor.id,
      entityId: refundId,
      context: 'Refund.approve',
      actorUserId: actor.id,
      reason: dto?.combinedDutyReason,
    });

    const updated = await this.endorsements.recordRefundApproval(
      refundId,
      actor.id,
      combinedDutyActId,
    );
    if (updated === null) {
      throw new ConflictException(
        `Refund ${refundId} was approved concurrently.`,
      );
    }

    await this.safeAudit({
      userId: actor.id,
      action: 'APPROVE',
      entityType: 'Refund',
      entityId: refundId,
      afterValue: refundAuditSnapshot(updated),
    });

    if (!askedAgain) {
      const reloaded = await this.endorsements.findById(e.id);
      if (reloaded) await this.applyCore(reloaded, actor);
    }

    return this.present(await this.loadVisibleEndorsement(e.id, actor));
  }

  async notifyClient(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<EndorsementView> {
    const e = await this.loadVisibleEndorsement(id, actor);
    if (e.status !== 'APPLIED') {
      throw new UnprocessableEntityException(
        refusal(
          'ENDORSEMENT_NOTIFY_NEEDS_APPLIED',
          `Endorsement ${id} is ${e.status}; the client is notified once it is APPLIED.`,
        ),
      );
    }
    await this.transition(id, 'CLIENT_NOTIFIED', actor.id, {
      clientNotifiedAt: new Date(),
    });
    if (e.cancellation && e.cancellation.clientNotifiedAt === null) {
      await this.endorsements.stampCancellationClientNotified(
        e.cancellation.id,
      );
    }
    await this.safeAudit({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'Endorsement',
      entityId: id,
      afterValue: { status: 'CLIENT_NOTIFIED' },
    });
    return this.present(await this.loadVisibleEndorsement(id, actor));
  }

  // ---- reads --------------------------------------------------------------

  async list(
    policyId: string,
    actor: AuthenticatedUser,
  ): Promise<EndorsementView[]> {
    await this.loadVisiblePolicy(policyId, actor);
    const rows = await this.endorsements.findManyByPolicyId(policyId);
    return this.presentMany(rows);
  }

  async get(id: string, actor: AuthenticatedUser): Promise<EndorsementView> {
    return this.present(await this.loadVisibleEndorsement(id, actor));
  }
  /**
   * DISCARD — this endorsement was raised in error and never took effect.
   *
   * The record STAYS. It is marked discarded, carrying who withdrew it, when, and a mandatory reason, which
   * is the whole difference between this and a delete: somebody reading the file next year needs to see that
   * a endorsement was raised before it was applied to the policy and withdrawn, not a gap where one used to be.
   *
   * Three properties are not decided here, deliberately:
   *  - WHETHER IT MAY BE DISCARDED is `assertDiscardable`, shared by all four entities, so the commitment
   *    rule and the reason's floor cannot drift between them.
   *  - THE PERMISSION is `@RequirePermissions('endorsement.discard')` on the route — one code, because
   *    `PermissionsGuard` ORs what it is given and a second code there would weaken rather than tighten it.
   *  - WHETHER IT MAY STILL ADVANCE afterwards is the engine's guard, not this method's problem.
   *
   * VISIBILITY comes from the same `loadVisibleEndorsement` every other read of this entity uses, so a discard reaches
   * exactly the records the caller could already see — a permission to discard is not a permission to
   * discover.
   */
  async discard(
    id: string,
    dto: DiscardDto,
    actor: AuthenticatedUser,
  ): Promise<EndorsementView> {
    const row = await this.loadVisibleEndorsement(id, actor);
    assertDiscardable('Endorsement', id, row, dto.reason);
    // Module 19 — it is with the company, or the company confirmed it: only what it refused is withdrawn.
    const answer = await this.endorsements.companyAnswer(id);
    if (answer === 'SENT' || answer === 'CONFIRMED') {
      throw new ConflictException(
        refusal(
          'ENDORSEMENT_GOES_THROUGH_THE_PORTAL',
          'This change is with the company, which answers it in the portal.',
        ),
      );
    }

    const { discarded } = await this.endorsements.discard(id, {
      discardedByUserId: actor.id,
      discardedReason: dto.reason,
    });
    assertDiscardWon('Endorsement', id, discarded);

    await this.safeAudit({
      userId: actor.id,
      action: 'DISCARD',
      entityType: 'Endorsement',
      entityId: id,
      beforeValue: { status: row.status },
      afterValue: { discardedReason: dto.reason.trim() },
    });

    return this.present(await this.loadVisibleEndorsement(id, actor));
  }
}
