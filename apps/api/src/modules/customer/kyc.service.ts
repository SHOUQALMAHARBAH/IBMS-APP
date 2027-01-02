import { peopleHeStandsFor, workScope } from '../../common/work-cover';
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  entityRuleOf,
  fileKindOf,
  type KYCRecord,
  type KycStatus,
  type RiskLevel,
} from '@ibms/db';
import {
  KycRecordRepository,
  type KycRecordWithAct,
  type KycRecordWithCustomer,
} from '../../repositories/kyc-record.repository';
import { CustomerRepository } from '../../repositories/customer.repository';
import { AuditService } from '../audit/audit.service';
import { WorkflowTransitionService } from '../workflow/workflow-transition.service';
import { ScreeningService } from './screening.service';
import { ScreeningHoldService } from './screening-hold.service';
import { SlaTimerService } from '../sla/sla-timer.service';
import { applyDuration } from '../../common/business-days.util';
import {
  canReadAllCustomerOwners,
  isHeldBy,
} from '../../common/rbac-visibility.util';
import type { AuthenticatedUser } from '../auth/auth.types';
import { pageWindow, type Paginated } from '../../common/pagination';
import type { ListKycRecordsQueryDto } from './dto/list-kyc-records-query.dto';
import { DutySegregationService } from '../duty-segregation/duty-segregation.service';
import { UserRepository } from '../../repositories/user.repository';
import { refusal } from '../../common/domain-refusal-codes';
import {
  encodeMissingFields,
  missingFileFields,
} from './customer-completeness.config';

// Re-KYC cadence by risk level — DRAFT, UNSOURCED, same caveat as the SLA
// durations in sla-registry.config.ts. See
// ibms-brain/meta/lex/kyc-aml-sla-timers.md (filed via /brain-gap).
const REVIEW_CADENCE_MONTHS: Record<'STANDARD' | 'HIGH', number> = {
  STANDARD: 12,
  HIGH: 6,
};

function slaWorkflowName(
  isEdd: boolean,
): 'kyc_edd_review' | 'kyc_standard_review' {
  return isEdd ? 'kyc_edd_review' : 'kyc_standard_review';
}

/** Process 3-4 — the KYC lifecycle on top of the generic
 * WorkflowTransitionService (A.6) and SlaTimerService (A.8). Status moves
 * (never a direct field write —
 * ibms-brain/meta/lex/workflow-state-transitions.md):
 *
 * DRAFT -[submit]-> SUBMITTED -[runScreening]-> SCREENING
 *   -[triggerEdd, only if isEdd]-> EDD -[decide]-> COMPLIANCE_REVIEW -[decide]-> APPROVED|REJECTED
 *   -[decide, only if !isEdd]-> COMPLIANCE_REVIEW -[decide]-> APPROVED|REJECTED
 *
 * `decide()` folds the SCREENING/EDD -> COMPLIANCE_REVIEW step into the same
 * call as the final APPROVED/REJECTED move — COMPLIANCE_REVIEW has no
 * separate permission of its own in the seeded grid (kyc.approve covers the
 * whole decision), so there is nothing for a caller to do with an
 * intermediate stop there. Because those are two separate transitions with
 * no `$transaction` spanning them, `decide()` also *accepts* a record left
 * in the transient COMPLIANCE_REVIEW state by an interrupted earlier call
 * and resumes it, rather than dead-ending (there is no other endpoint that
 * moves a record out of COMPLIANCE_REVIEW) — and likewise resumes an
 * APPROVED record whose post-approval tail (SLA resolve, review-date write,
 * Customer activation) did not finish, so a crash there cannot strand the
 * Customer in PENDING_KYC. `runScreening()` runs the
 * watchlist check *before* the SCREENING transition for the same reason:
 * a screening failure leaves the record retriable in SUBMITTED, never
 * stranded in SCREENING with no results. */
/** Statuses a re-screen may run from. See `rerunScreening`. */
const RERUN_SCREENING_STATUSES: KycStatus[] = [
  'APPROVED',
  'PERIODIC_REVIEW_DUE',
  'SCREENING',
  'EDD',
];

/** The codes `GET /risk-rating-reviews` is open to. */
const RISK_READERS = ['kyc.capture', 'kyc.approve', 'risk-rating.review'];

export type KycQueueRow = KycRecordWithCustomer & {
  /** As `KYC_FILE_INCOMPLETE` sends it; empty when the file lacks nothing or is decided. */
  missingFields: string;
  risk: { level: RiskLevel; determined: boolean } | null;
};

/** Who acts, with what he has in hand for a colleague who is away. */
type Doer = Pick<AuthenticatedUser, 'id' | 'covers'>;

@Injectable()
export class KycService {
  private readonly logger = new Logger(KycService.name);

  constructor(
    private readonly kycRecords: KycRecordRepository,
    private readonly customers: CustomerRepository,
    private readonly audit: AuditService,
    private readonly workflow: WorkflowTransitionService,
    private readonly screening: ScreeningService,
    private readonly holds: ScreeningHoldService,
    private readonly sla: SlaTimerService,
    private readonly dutySegregation: DutySegregationService,
    /** Decision 234/25 — the NAME of whoever rejected a file, for the customer's own page. */
    @Optional() private readonly users?: UserRepository,
  ) {}

  /**
   * MODULE 12 leftovers (decision 234/25) — who rejected each of these files, as names. The
   * responsible employee reads the rejection on the customer's file and must not be shown an id.
   */
  async rejecterNames(
    rows: readonly { rejectedByUserId: string | null }[],
  ): Promise<Map<string, string>> {
    const ids = rows
      .map((row) => row.rejectedByUserId)
      .filter((id): id is string => id !== null);
    if (ids.length === 0 || !this.users) return new Map();
    return this.users.displayNamesForUserIds(ids);
  }

  /** The same reach as any other read of a Customer file, so it is the same
   *  permission. This file kept its own byte-identical copy of the role list
   *  before Phase 2, which is exactly the duplication that lets two answers to
   *  one question drift apart. */
  private isCrossOwner(actor: AuthenticatedUser): boolean {
    return canReadAllCustomerOwners(actor);
  }

  async start(customerId: string, actor: Doer): Promise<KycRecordWithAct> {
    const actorUserId = actor.id;
    const customer = await this.customers.findById(customerId);
    if (!customer || !isHeldBy(customer, actor)) {
      throw new NotFoundException('Customer not found');
    }

    const existing = await this.kycRecords.findLatestByCustomerId(customerId);
    if (
      existing &&
      !['APPROVED', 'REJECTED', 'PERIODIC_REVIEW_DUE'].includes(existing.status)
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'KYC_FILE_ALREADY_IN_PROGRESS',
          `Customer ${customerId} already has an in-progress KYC file (${existing.id}, status ${existing.status}) — resolve it before starting another.`,
        ),
      );
    }

    const kyc = await this.kycRecords.create({
      customerId,
      createdByUserId: actorUserId,
    });

    await this.audit.record({
      userId: actorUserId,
      action: 'CREATE',
      entityType: 'KYCRecord',
      entityId: kyc.id,
      afterValue: { customerId, status: kyc.status },
    });

    return kyc;
  }

  private async findOwnedKyc(
    id: string,
    actor: Doer,
  ): Promise<KycRecordWithAct> {
    const kyc = await this.kycRecords.findById(id);
    if (!kyc || !(await this.prepares(kyc, actor))) {
      throw new NotFoundException('KYCRecord not found');
    }
    return kyc;
  }

  /**
   * Whose file it is to prepare: whoever opened it, or the customer's responsible employee.
   *
   * Module 3: an IMPORTED customer's file is opened by whoever brought the Excel file in, who is not the
   * person who works with the customer and does not hold `kyc.capture`. Read on the opener alone, no one
   * could ever submit it and the customer stayed in DRAFT for good.
   */
  private async prepares(kyc: KycRecordWithAct, actor: Doer): Promise<boolean> {
    if (peopleHeStandsFor(actor).includes(kyc.createdByUserId)) return true;
    const customer = await this.customers.findById(kyc.customerId);
    return customer ? isHeldBy(customer, actor) : false;
  }

  /** Find-or-404, shared by every method below that needs the full row —
   * both to re-fetch after a transition (WorkflowTransitionService.transition()
   * itself only returns the narrow `{id, status}` shape, same "guard right
   * at the write, re-read after" style WorkflowTransitionService and
   * SlaTimerService already use) and as the initial lookup before checking
   * a business precondition. */
  private async mustFind(id: string): Promise<KycRecordWithAct> {
    const kyc = await this.kycRecords.findById(id);
    if (!kyc) {
      throw new NotFoundException(`KYCRecord ${id} not found`);
    }
    return kyc;
  }

  /**
   * DATE OF BIRTH AND NATIONALITY ARE MANDATORY BEFORE `SUBMITTED` — the owner's decision of
   * 2026-10-28, INDIVIDUAL customers only, at this transition and not at creation.
   *
   * ## WHY HERE AND NOT ON `CreateCustomerDto`
   *
   * That DTO's own comment is the reason and it still holds: *"a broker often onboards before every
   * identity document is in hand, and refusing the customer record would push the work out of the
   * system entirely."* Capturing a lead-turned-customer with a name and a phone number is legitimate;
   * SUBMITTING their file for a sanctions check with no discriminators is not, because the check then
   * runs on a NAME ALONE — which `buildScreeningSubjects` records as *"the single largest source of
   * false positives"* against ~19,000 sanctions entries.
   *
   * So the gate sits at the first moment the data is actually needed. Everything before it is
   * unaffected: a customer record, a KYC file in DRAFT, a needs assessment, a quote.
   *
   * ## IT COULD NOT SHIP ALONE, AND THAT IS WHY THE CORRECTION ROUTE IS IN THE SAME COMMIT
   *
   * Before `PATCH /customers/:id/identifiers` existed, these two fields were settable ONLY at
   * creation — `UpdateCustomerContactDto` omits them and `forbidNonWhitelisted` refuses them. So this
   * gate on its own would make every customer already on file permanently un-submittable, with no
   * route in the product to fix it. The owner's instruction was explicit: *"Shipping the gate alone is
   * not an option, even as a step."*
   *
   * ## WHAT IT BLOCKS TODAY, MEASURED
   *
   * Dev holds 840 individuals of which **839 carry both fields**, and 2 KYC records of which none is
   * in DRAFT — so on the owner's own database this refuses nothing. The exposure it closes is
   * forward-looking, which is the honest claim; db-test is the other way round (497 of 510 individuals
   * carry neither, 100 files in DRAFT) because it is the cumulative e2e database.
   *
   * ## THE BLAST RADIUS IS THIS ROUTE AND NOTHING ELSE
   *
   * `kyc.submit` has exactly ONE caller, its own controller route. The import submits nothing: an
   * imported customer's file is submitted from the customer's own page by its responsible employee.
   */
  async submit(id: string, actor: Doer): Promise<KycRecordWithAct> {
    const actorUserId = actor.id;
    const kyc = await this.findOwnedKyc(id, actor);

    // A SECOND READ rather than widening `KYC_INCLUDE`: that payload type is shared by every read and
    // write of a KYC record, and the one place that needs the customer's discriminators is here. The
    // established shape one file away — `ScreeningService.run` does exactly this read for exactly
    // these fields.
    const customer = await this.customers.findById(kyc.customerId);
    if (customer && customer.customerType === 'INDIVIDUAL') {
      const missing = [
        customer.dateOfBirth === null ? 'dateOfBirth' : null,
        customer.nationality === null ? 'nationality' : null,
      ].filter((field): field is string => field !== null);
      if (missing.length > 0) {
        throw new UnprocessableEntityException(
          refusal(
            'KYC_INDIVIDUAL_NEEDS_IDENTIFIERS',
            `KYCRecord ${id}: cannot submit an individual's file without ${missing.join(' and ')}. Screening resolves a potential match on the name together with the date of birth and nationality (Jordan AMLU: "further search should be made with the other identifiers"), so a file submitted without them is checked on the name alone. Record the missing value with PATCH /customers/${kyc.customerId}/identifiers.`,
          ),
        );
      }
    }

    await this.workflow.transition({
      entityType: 'KYCRecord',
      entityId: id,
      toStatus: 'SUBMITTED',
      actorUserId,
      // Whoever submits is the maker the approval is compared with. Left on the person who only
      // opened the file, one employee could submit it and then approve it alone.
      data: { submittedAt: new Date(), createdByUserId: actorUserId },
    });
    return this.mustFind(id);
  }

  /** Compliance-only (screening.run). Runs the watchlist check and moves
   * the file into SCREENING — the check runs FIRST so a failure inside it
   * leaves the record retriable in SUBMITTED (re-POST this endpoint) rather
   * than stranded in SCREENING with no results (SCREENING -> SCREENING is
   * rejected by the engine, and decide() refuses a file with no
   * ScreeningResult rows). */
  async runScreening(
    id: string,
    actorUserId: string,
  ): Promise<KycRecordWithAct> {
    const kyc = await this.mustFind(id);
    if (kyc.status !== 'SUBMITTED') {
      throw new UnprocessableEntityException(
        refusal(
          'KYC_RUN_SCREENING_NEEDS_SUBMITTED',
          `KYCRecord ${id}: run-screening applies to a SUBMITTED file (this one is ${kyc.status}). Use rerun-screening for an APPROVED file.`,
        ),
      );
    }

    const { isEdd } = await this.screening.run(
      id,
      actorUserId,
      'FILE_SUBMITTED',
    );

    await this.workflow.transition({
      entityType: 'KYCRecord',
      entityId: id,
      toStatus: 'SCREENING',
      actorUserId,
    });

    // Best-effort: the file is already durably in SCREENING with its
    // results — a missing escalation timer must not turn a successful
    // screening run into a reported failure (same philosophy as the
    // workflow engine's own sideEffect catch). The SLA sweep simply won't
    // have a row to escalate for this file until it is re-run.
    const workflowName = slaWorkflowName(isEdd);
    try {
      const baseDate = new Date();
      const dueAt = await this.sla.computeDueAt(workflowName, baseDate);
      await this.sla.startTimer({
        entityType: 'KYCRecord',
        entityId: id,
        workflowName,
        dueAt,
        baseDate,
        actorUserId,
      });
    } catch (err) {
      this.logger.error(
        `KYCRecord ${id}: failed to start the ${workflowName} SLA timer after screening committed`,
        err as Error,
      );
    }

    return this.mustFind(id);
  }

  /** Compliance-only (kyc.edd.trigger). "Trigger the enhanced due-diligence
   * path on a high-risk result" — presupposes a result (isEdd already
   * true), not a free-form manual override with no screening signal behind
   * it. */
  async triggerEdd(id: string, actorUserId: string): Promise<KycRecordWithAct> {
    const kyc = await this.mustFind(id);
    if (!kyc.isEdd) {
      throw new UnprocessableEntityException(
        refusal(
          'KYC_NO_HIGH_RISK_RESULT',
          `KYCRecord ${id}: no high-risk screening result to trigger EDD from`,
        ),
      );
    }
    await this.workflow.transition({
      entityType: 'KYCRecord',
      entityId: id,
      toStatus: 'EDD',
      actorUserId,
    });
    return this.mustFind(id);
  }

  /** Compliance-only (screening.run). "on any material change" — re-screens
   * an already-onboarded customer without reopening or re-transitioning the
   * KYC file itself; a fresh HIT surfaces via `escalatedToComplianceAt` on
   * the new ScreeningResult row (see the Compliance queue), not by forcing
   * a status move — deliberately out of scope here, see README § Known
   * gaps, Part C #3-4. Accepts PERIODIC_REVIEW_DUE as well as APPROVED: a
   * file awaiting re-KYC covers an ACTIVE customer whose ongoing
   * sanctions/PEP/AML screening must not lapse just because the periodic
   * scheduler has flagged the review (same reason the monthly batch
   * re-screens both — see screening-batch.scheduler.ts).
   *
   * SCREENING and EDD were added by Part B §12. Before it, a file sitting in
   * SCREENING could not be re-screened by any endpoint at all: `runScreening`
   * requires SUBMITTED and this one required APPROVED, so the window between
   * the two had no re-screen path. That did not matter much until an identity
   * change could hold the file — at which point the ONLY way past the hold
   * would have been to waive it in writing, which is precisely the outcome
   * the hold exists to avoid. Screening the new person has to be possible, and
   * has to be the easier option than waiving.
   *
   * Safe in those two states because this method deliberately does not
   * transition anything: it re-runs the check and writes fresh
   * ScreeningResult/RiskRating rows, exactly as it does for an APPROVED file.
   * A re-screen that newly raises `isEdd` still routes the file through the
   * EDD path at decision time, which is the correct outcome. */
  async rerunScreening(id: string, actorUserId: string) {
    const kyc = await this.mustFind(id);
    if (!RERUN_SCREENING_STATUSES.includes(kyc.status)) {
      throw new UnprocessableEntityException(
        refusal(
          'KYC_RERUN_NEEDS_APPROVED',
          `KYCRecord ${id}: can only rerun screening on a ${RERUN_SCREENING_STATUSES.join('/')} KYC file (this one is ${kyc.status})`,
        ),
      );
    }
    return this.screening.run(id, actorUserId, 'PERSON_ASKED');
  }

  /** Compliance-only (kyc.approve — covers both approve and reject).
   * Maker/checker: the Compliance Officer deciding must differ from the
   * Sales Officer who captured the file (maker-checker-segregation.md). */
  async decide(
    id: string,
    decision: 'APPROVED' | 'REJECTED',
    reason: string | undefined,
    actorUserId: string,
    /** Part B §17. The written acceptance of a REVIEW_REQUIRED screening
     * hold. Ignored on a rejection — refusing a customer never needs a
     * screening finding waived. */
    screeningHoldReason?: string,
    /** Part 4 — present only when the approver is also the capturer in an office that declared COMBINED. */
    combinedDutyReason?: string,
  ): Promise<KycRecordWithAct> {
    const kyc = await this.mustFind(id);
    const combinedDutyActId = await this.dutySegregation.resolve({
      constraint: 'KYCRecord_maker_checker_distinct',
      makerId: kyc.createdByUserId,
      checkerId: actorUserId,
      entityId: id,
      context: 'KYCRecord.approve',
      refusing: decision === 'REJECTED',
      actorUserId,
      reason: combinedDutyReason,
    });

    if (decision === 'REJECTED' && !reason?.trim()) {
      throw new BadRequestException(
        refusal(
          'KYC_REJECTION_NEEDS_A_REASON',
          'A KYC rejection requires a stated reason.',
        ),
      );
    }

    // Resume path: an earlier decide('APPROVED') committed the KYCRecord ->
    // APPROVED transition but crashed before finishing the tail (the SLA
    // resolve, the audit row, the nextReviewDueAt write, and — the one that
    // actually strands the record — the Customer PENDING_KYC -> ACTIVE
    // activation). APPROVED is terminal and no other endpoint moves the
    // Customer, so without this the file is APPROVED forever while the
    // Customer sits PENDING_KYC. Re-run only the idempotent tail rather than
    // dead-ending on the status guard below — same "resumable, no
    // $transaction" shape as the SCREENING/EDD -> COMPLIANCE_REVIEW span.
    // Kept narrow: a genuinely finished approval (review date written AND
    // Customer no longer PENDING_KYC) still gets the "cannot decide from
    // APPROVED" rejection.
    if (decision === 'APPROVED' && kyc.status === 'APPROVED') {
      const customer = await this.customers.findById(kyc.customerId);
      const tailUnfinished =
        kyc.nextReviewDueAt == null || customer?.status === 'PENDING_KYC';
      if (!tailUnfinished) {
        throw new UnprocessableEntityException(
          refusal(
            'KYC_DECISION_NOT_FROM_THIS_STATE',
            `KYCRecord ${id}: cannot record a decision from status ${kyc.status}`,
          ),
        );
      }
      // Deliberately NOT re-gated on the screening hold (§17): reaching
      // APPROVED means the gate already passed and its release was already
      // recorded. Re-evaluating here would let a match confirmed AFTER the
      // approval strand the Customer in PENDING_KYC forever, with no endpoint
      // able to finish the tail. A post-approval finding is handled by the
      // review queue and re-screening, not by refusing to finish a committed
      // transition.
      await this.sla.resolve({
        entityType: 'KYCRecord',
        entityId: id,
        workflowName: slaWorkflowName(kyc.isEdd),
        actorUserId,
      });
      await this.finalizeApproval(kyc, actorUserId);
      await this.audit.record({
        userId: actorUserId,
        action: 'APPROVE',
        entityType: 'KYCRecord',
        entityId: id,
        afterValue: { reason, resumed: true },
      });
      return this.mustFind(id);
    }

    if (kyc.status === 'SCREENING' && kyc.isEdd) {
      throw new UnprocessableEntityException(
        refusal(
          'KYC_HIGH_RISK_NEEDS_EDD_FIRST',
          `KYCRecord ${id}: a high-risk result must go through the EDD path first (POST /kyc-records/${id}/trigger-edd) before a decision can be recorded.`,
        ),
      );
    }
    // COMPLIANCE_REVIEW is accepted too: it is a transient state with no
    // resting endpoint of its own, so a record left there by an earlier
    // decide() call that failed between its two transitions must be
    // resumable, not dead-ended.
    if (
      kyc.status !== 'SCREENING' &&
      kyc.status !== 'EDD' &&
      kyc.status !== 'COMPLIANCE_REVIEW'
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'KYC_DECISION_NOT_FROM_THIS_STATE',
          `KYCRecord ${id}: cannot record a decision from status ${kyc.status}`,
        ),
      );
    }

    // A decision is only meaningful once screening has actually run. A file
    // stranded in SCREENING by an interrupted runScreening() has no
    // ScreeningResult rows — approving it would activate a Customer with no
    // sanctions/PEP/AML check ever performed.
    const screeningResults =
      await this.kycRecords.findScreeningResultsByKycRecordId(id);
    if (screeningResults.length === 0) {
      throw new UnprocessableEntityException(
        refusal(
          'KYC_SCREENING_NOT_COMPLETED',
          `KYCRecord ${id}: screening has not completed — run POST /kyc-records/${id}/run-screening first.`,
        ),
      );
    }

    // Part B §17 — the screening HOLD.
    //
    // The check above asks only whether ScreeningResult rows exist. They do
    // for a file whose screening came back NOT_CONFIGURED: three of them, all
    // PENDING_INVESTIGATION. Nothing read them, so a customer nobody could
    // screen was approved exactly like one who came back clean.
    //
    // This reads them. A BLOCKED hold refuses outright; a REVIEW_REQUIRED hold
    // proceeds only against a written, attributed acceptance recorded as a
    // ScreeningHoldRelease row.
    //
    // Approval only. Rejecting a customer never needs a screening finding
    // waived, and demanding a waiver to say no would be a reason not to.
    if (decision === 'APPROVED') {
      await this.assertCompanyOwnerOrReason(kyc);
      await this.assertFileComplete(kyc);
      await this.holds.assertClearToProceed({
        kycRecordId: id,
        actorUserId,
        releaseReason: screeningHoldReason,
        workflow: 'kyc_decision',
      });
    }

    if (kyc.status !== 'COMPLIANCE_REVIEW') {
      await this.workflow.transition({
        entityType: 'KYCRecord',
        entityId: id,
        toStatus: 'COMPLIANCE_REVIEW',
        actorUserId,
      });
    }

    await this.workflow.transition({
      entityType: 'KYCRecord',
      entityId: id,
      toStatus: decision,
      actorUserId,
      data:
        decision === 'APPROVED'
          ? {
              approvedByUserId: actorUserId,
              approvedAt: new Date(),
              // Only on the APPROVED branch: a rejection writes no approver, so the CHECK's first disjunct
              // is satisfied and there is nothing for an escape column to excuse.
              combinedDutyActId,
            }
          : {
              // MODULE 12 leftovers (decision 234/25) — the rejection stays ON the file it
              // rejected: who, when and why. A corrected file is a NEW KYCRecord (`start`), so
              // these are written once and nothing later overwrites them.
              rejectedByUserId: actorUserId,
              rejectedAt: new Date(),
              rejectionReason: reason?.trim(),
            },
    });

    await this.sla.resolve({
      entityType: 'KYCRecord',
      entityId: id,
      workflowName: slaWorkflowName(kyc.isEdd),
      actorUserId,
    });

    await this.audit.record({
      userId: actorUserId,
      action: decision === 'APPROVED' ? 'APPROVE' : 'REJECT',
      entityType: 'KYCRecord',
      entityId: id,
      afterValue: { reason },
    });

    if (decision === 'APPROVED') {
      await this.finalizeApproval(kyc, actorUserId);
    }

    return this.mustFind(id);
  }

  /**
   * MODULE 12 leftovers, OWNER DECISION 234/2 — a company with no recorded beneficial owner is not
   * approved until an owner is recorded, or a written reason says why there is none.
   *
   * ⛔ Approval only, like the completeness check below, and not on the resume path. It is its own
   * refusal and NOT a row of `customer-completeness.config.ts`: that list is also what refuses a
   * policy for an imported customer and what the «ملفه ناقص» filter reads, and the decision speaks
   * of the approval alone.
   */
  private async assertCompanyOwnerOrReason(kyc: KYCRecord): Promise<void> {
    const customer = await this.customers.findById(kyc.customerId);
    if (!customer) return;
    if (entityRuleOf(customer)?.owners !== 'REQUIRED_OR_REASON') return;
    if (customer.noBeneficialOwnerReason?.trim()) return;
    const owners = await this.customers.findUbosByCustomerId(kyc.customerId);
    if (owners.length > 0) return;
    throw new UnprocessableEntityException(
      refusal(
        'KYC_COMPANY_NEEDS_OWNER_OR_REASON',
        `KYCRecord ${kyc.id}: this company has no recorded beneficial owner and no written reason why there is none. Record an owner, or the reason, on the customer's file first.`,
      ),
    );
  }

  /**
   * MODULE 3, OWNER DECISION 213/1 — the new fields never block a save; they are asked for before a
   * KYC file is APPROVED, and the refusal names every one that is missing.
   *
   * ⛔ Approval only: a file can be rejected with half of it empty. And it is not re-asked on the
   * resume path above, which only finishes an approval that already passed.
   */
  private async assertFileComplete(kyc: KYCRecord): Promise<void> {
    const customer = await this.customers.findById(kyc.customerId);
    if (!customer) throw new NotFoundException('Customer not found');
    const missing = missingFileFields(
      customer,
      await this.customers.findUbosByCustomerId(kyc.customerId),
      await this.customers.paperKindsOf(customer),
    );
    if (missing.length === 0) return;
    throw new UnprocessableEntityException(
      refusal(
        'KYC_FILE_INCOMPLETE',
        `KYCRecord ${kyc.id}: the customer file is incomplete — missing ${missing.map((m) => m.field).join(', ')}.`,
        { missing: encodeMissingFields(missing), kind: fileKindOf(customer) },
      ),
    );
  }

  /** The post-APPROVED tail: set the risk-based re-KYC date, then activate
   * the Customer. Idempotent by construction — the date is recomputed and
   * overwritten, and the activation is guarded on `PENDING_KYC` — so
   * `decide()` can re-run it to finish an approval that crashed partway
   * (see the resume branch above) without double-applying anything. */
  private async finalizeApproval(
    kyc: KYCRecord,
    actorUserId: string,
  ): Promise<void> {
    const riskRating = await this.kycRecords.findRiskRatingByKycRecordId(
      kyc.id,
    );
    const cadenceMonths =
      REVIEW_CADENCE_MONTHS[riskRating?.level ?? 'STANDARD'];
    // `months`, so `SlaHoliday` does not apply — the `months` unit never
    // consults `businessDayOptions`. A re-KYC cadence is a calendar interval.
    const nextReviewDueAt = applyDuration(new Date(), {
      value: cadenceMonths,
      unit: 'months',
    });
    await this.kycRecords.update(kyc.id, { nextReviewDueAt });

    // Only PENDING_KYC -> ACTIVE is a legal Customer move (see
    // WORKFLOW_TRANSITIONS.Customer) — the first-ever approval finds the
    // Customer PENDING_KYC and activates it, but a periodic re-KYC
    // approval (KycPeriodicReviewScheduler moves an APPROVED KYCRecord to
    // PERIODIC_REVIEW_DUE, then a fresh KYCRecord is started and decided
    // on an already-ACTIVE Customer — see kyc.service.spec.ts) finds it
    // already ACTIVE. The status guard covers the sequential case; the
    // try/catch covers the concurrent one — two KYC files for the same
    // Customer approved at once both read PENDING_KYC here, and the loser
    // of the `updateMany` race would otherwise get a thrown
    // ConflictException *after* its own KYCRecord already committed
    // APPROVED. The Customer reaching ACTIVE is the goal; that another
    // approval got there first is not this call's failure.
    const customer = await this.customers.findById(kyc.customerId);
    if (customer?.status === 'PENDING_KYC') {
      try {
        await this.workflow.transition({
          entityType: 'Customer',
          entityId: kyc.customerId,
          toStatus: 'ACTIVE',
          actorUserId,
        });
      } catch (err) {
        const after = await this.customers.findById(kyc.customerId);
        if (after?.status === 'PENDING_KYC') {
          throw err; // genuinely not activated — surface it
        }
        this.logger.warn(
          `KYCRecord ${kyc.id}: Customer ${kyc.customerId} was activated concurrently by another approval — nothing to do.`,
        );
      }
    }
  }

  async get(id: string, actor: AuthenticatedUser): Promise<KycRecordWithAct> {
    const kyc = await this.kycRecords.findById(id);
    if (!kyc) throw new NotFoundException('KYCRecord not found');
    if (this.isCrossOwner(actor)) return kyc;
    if (await this.prepares(kyc, actor)) return kyc;
    throw new NotFoundException('KYCRecord not found');
  }

  /**
   * 🔴 WALK FINDING L11 — THE QUEUE PAGES, AND THE TOTAL COMES FROM THE SAME FILTER.
   *
   * ⚠️ THE OWNER SCOPE IS PART OF THE FILTER, so the count a sales officer reads is the count
   * of THEIR files — a total taken over the whole queue would tell them how many files other
   * people's customers have, which is the one thing this scope exists to prevent.
   */
  async list(
    query: ListKycRecordsQueryDto,
    actor: AuthenticatedUser,
  ): Promise<Paginated<KycQueueRow>> {
    const filter = {
      status: query.status,
      customerId: query.customerId,
      customerOwnerUserId: this.isCrossOwner(actor)
        ? undefined
        : workScope(actor, 'customers'),
      needsWork: query.needsWork,
    };
    const window = pageWindow(query.page, query.pageSize);
    const [items, total] = await Promise.all([
      this.kycRecords.findMany(filter, window),
      this.kycRecords.countMany(filter),
    ]);
    /*
     * What the file lacks and its risk, on the row itself: both used to be learned only by pressing
     * «approve» and being refused. The level is for the codes that read it anywhere else.
     */
    const readsRisk = RISK_READERS.some((code) => actor.permissions.has(code));
    const [files, risk] = await Promise.all([
      this.customers.findForCompleteness(items.map((k) => k.customerId)),
      readsRisk
        ? this.kycRecords.findRiskOf(items.map((k) => k.id))
        : new Map<string, KycQueueRow['risk']>(),
    ]);
    const lacks = new Map(
      files.map((c) => [
        c.id,
        encodeMissingFields(missingFileFields(c, c.ubos, c.documents)),
      ]),
    );
    return {
      items: items.map((k) => ({
        ...k,
        missingFields:
          k.status === 'APPROVED' || k.status === 'REJECTED'
            ? ''
            : (lacks.get(k.customerId) ?? ''),
        risk: risk.get(k.id) ?? null,
      })),
      total,
      page: window.page,
      pageSize: window.pageSize,
    };
  }
}
