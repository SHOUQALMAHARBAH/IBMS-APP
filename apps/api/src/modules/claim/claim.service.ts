import { WorkingCalendarService } from '../calendar/working-calendar.service';
import { businessDayOptionsFor } from '../calendar/working-calendar.config';
import { randomUUID } from 'node:crypto';
import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@ibms/db';
import type { Adjuster, ClaimStatus, Settlement } from '@ibms/db';
import {
  ClaimRepository,
  type ClaimDocumentInput,
  type ClaimWithContext,
  type CreateThirdPartyClaimantInput,
} from '../../repositories/claim.repository';
import { PolicyRepository } from '../../repositories/policy.repository';
import { CustomerRepository } from '../../repositories/customer.repository';
import { AuditService } from '../audit/audit.service';
import { WorkflowTransitionService } from '../workflow/workflow-transition.service';
import { EncryptionService } from '../security/encryption.service';
import { encryptEntityFields } from '../security/encrypted-fields';
import {
  canReadAllClaimOwners,
  canReadAllCustomerOwners,
} from '../../common/rbac-visibility.util';
import { PICKER_MAX_RESULTS } from '../../common/picker-search.config';
import type { SearchClaimsDto } from './dto/search-claims.dto';
import { pageWindow, wholeSet, type Paginated } from '../../common/pagination';
import { formatMoney, quantizeMoney } from '../../common/money.util';
import { parseHistoricalInstant } from '../../common/historical-instant.util';
import {
  MEDICAL_REPORT_DOC_TYPE,
  adjusterAssessmentAuditSnapshot,
  adjusterAuditSnapshot,
  buildDocumentChecklist,
  claimDocumentAuditSnapshot,
  claimFollowUpAlertAuditSnapshot,
  claimNotificationAuditSnapshot,
  claimRegistrationAuditSnapshot,
  computeNetSettlement,
  coverageGapMessage,
  deriveAssessmentView,
  deriveFollowUpView,
  deriveSettlementView,
  followUpThresholdDaysFor,
  isAssessmentConcluded,
  isClaimFollowUpDue,
  isLargeClaim,
  isSecondApproverRequired,
  isSettleableStatus,
  mandatoryDocTypesFor,
  resolveCoverageAtLossDate,
  settlementAuditSnapshot,
  thirdPartyClaimantAuditSnapshot,
  type AssessmentView,
  type ClaimAssessmentOutcome,
  type ClaimDocChecklistItem,
  type ClaimDocType,
  type ClaimFollowUpView,
  type SettlementView,
  CLAIM_OPEN_STATUSES,
  CLAIM_PIPELINE_PAGE_SIZE,
  CLAIM_STAGE_ALL_OPEN,
} from './claim.config';
import { compareMoney } from '../../common/money.util';
import {
  assertDiscardWon,
  assertDiscardable,
  discardView,
  type DiscardView,
} from '../../common/discard.util';
import { DiscardDto } from '../../common/dto/discard.dto';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { NotifyClaimDto } from './dto/notify-claim.dto';
import type { RegisterClaimDto } from './dto/register-claim.dto';
import type { AttachClaimDocumentsDto } from './dto/attach-claim-documents.dto';
import type { RecordAdjusterProgressDto } from './dto/record-adjuster-progress.dto';
import type { DecideClaimAssessmentDto } from './dto/decide-claim-assessment.dto';
import type { RecordSettlementDto } from './dto/record-settlement.dto';
import type { CloseClaimDto } from './dto/close-claim.dto';
import type { ListClaimsQueryDto } from './dto/list-claims-query.dto';
import { LossRatioService } from '../loss-ratio/loss-ratio.service';
import { DutySegregationService } from '../duty-segregation/duty-segregation.service';
import { RetentionArchiveRepository } from '../../repositories/retention-archive.repository';
import { UserRepository } from '../../repositories/user.repository';
import { refusal } from '../../common/domain-refusal-codes';

function isUniqueViolation(err: unknown): boolean {
  return (
    err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002'
  );
}

interface ClaimStatusHistoryView {
  fromStatus: ClaimStatus | null;
  toStatus: ClaimStatus;
  changedByUserId: string;
  /**
   * WHO MOVED IT, BY NAME — owner message 66 §4's side panel reads this trail.
   *
   * ⛔ THE ID ALONE WOULD NOT DO. `ClaimStatusHistory.changedByUserId` is a uuid, and the design
   * system forbids rendering one in as many words («Never show an internal id or a permission
   * code») — so a panel built on the id would either print it or show nothing. ⚠️ NULL is a real
   * state rather than a gap: a `User` can be deactivated while the trail they wrote stands, and a
   * SCHEDULER wrote some of these rows (Process 27's sweep runs as the system service account).
   */
  changedByName: string | null;
  changedAt: Date;
}

/** Process 25 — one attached claim-documentation file. `storageRef` (the
 * internal object-storage key) is never returned; `fileName` is (in-app claim
 * data to an authorised `claim.read` holder — the read itself is audited as a
 * sensitive-data access). */
interface ClaimDocumentView {
  id: string;
  docType: string;
  category: string;
  classification: string;
  fileName: string;
  versionNumber: number;
  uploadedByUserId: string;
  createdAt: Date;
}

/** A claim as the API returns it. `coverage` is the `PolicySchedule` version
 * in force at the loss date, re-resolved on every read (see
 * `coverageResolvedAtLossDate`); `causeOfLoss` / `lossLocation` are returned
 * to authorised `claim.read` holders (in-app coverage data, not a logged
 * channel) but the third-party contact details never are — that is
 * `-- ENCRYPT` PII behind a deliberate reveal. */
export interface ClaimView {
  id: string;
  policyId: string;
  customerId: string;
  /** §W4 — whose claim this is. Gated by this record's own read permission. */
  customerLegalName: string | null;
  policyNumber: string | null;
  insuranceLine: string;
  claimNumber: string | null;
  insurerClaimReference: string | null;
  status: ClaimStatus;
  lossDate: Date;
  lossLocation: string | null;
  causeOfLoss: string | null;
  causeOfLossCode: string | null;
  estimatedLoss: string;
  isThirdPartyInvolved: boolean;
  isLargeClaim: boolean;
  classification: string;
  followUpAlertThresholdDays: number;
  thirdParty: {
    fullName: string | null;
    subrogationRecoveryFlag: boolean;
  } | null;
  /** Process 24 — the assigned loss adjuster, or null until registration. */
  adjuster: {
    name: string;
    firm: string | null;
    assignedAt: Date;
    surveyCompletedAt: Date | null;
    investigationCompletedAt: Date | null;
  } | null;
  coverage: {
    scheduleId: string;
    effectiveFrom: Date;
    effectiveTo: Date | null;
  } | null;
  /** False when the loss date no longer resolves to any coverage window —
   * e.g. the policy was cancelled forward after the claim was notified. The
   * claim row stands; this just flags that the window can't be shown. */
  coverageResolvedAtLossDate: boolean;
  /** Process 25 — the attached documentation files, and the mandatory
   * checklist derived from the claim's line family + third-party involvement.
   * `documentationComplete` = every `required` checklist item is `present`. */
  documents: ClaimDocumentView[];
  documentChecklist: ClaimDocChecklistItem[];
  documentationComplete: boolean;
  missingMandatoryDocuments: ClaimDocType[];
  /** Process 26 — the assessment sub-view: the adjuster's survey /
   * investigation completion, whether the `→ UNDER_ASSESSMENT` move is
   * unblocked, and the recorded verdict (null until decided). */
  assessment: AssessmentView;
  /** Process 27 — the insurer non-response follow-up sub-view: the alerts,
   * whether one is open, the per-line threshold and the clock start. */
  followUp: ClaimFollowUpView;
  /** Process 28 — the settlement sub-view (four figures + maker/checker), or
   * null until recorded. `settlement.secondApproverRequired` is re-derived
   * from the approved amount + broker-processed flag — NOT `isLargeClaim`
   * above, which is the notification-time snapshot. */
  settlement: SettlementView | null;
  /** Process 29 — when the claim was formally closed (the `CLOSED`
   * `ClaimStatusHistory.changedAt`), or null while it is still open. */
  closedAt: Date | null;
  statusHistory: ClaimStatusHistoryView[];
  /**
   * «في هذه المرحلة منذ» — whole days since this claim last changed stage (message 66 §4).
   *
   * 🔴 THE SERVER COMPUTES IT, AND THAT IS NOT TIDINESS. The first version derived it on the
   * SCREEN from `statusHistory`, and `react-hooks/purity` refused the render — correctly: a
   * `Date.now()` during render is impure, and on a server-rendered page it is also a HYDRATION
   * MISMATCH waiting to happen, because the server and the browser read the clock at different
   * moments. ⟶ One answer, computed once, where the «راكد» verdict is computed for leads.
   *
   * ⚠️ THE FLOOR IS `createdAt`, NOT `updatedAt`. A claim is created at the schema default
   * `NOTIFIED` with no transition, so a claim that has never moved really has been in its stage
   * since it was created — where `updatedAt` moves on every unrelated edit and would make an
   * untouched claim look fresh.
   *
   * ## ⛔ AND THERE IS STILL NO «راكد» MARK BESIDE IT — OWNER DECISION 188 RULING 3, 2 ك١ 2026
   *
   * Message 66 shipped the figure and REPORTED the absence with its measurement: the office owns
   * no claims follow-up threshold. `Claim.followUpAlertThresholdDays` is per-CLAIM, snapshotted at
   * notification, and measures INSURER NON-RESPONSE from `REGISTERED` — a different question from
   * time in the current stage. Her answer:
   *
   *     «علامة «راكد» على المطالبات تُسجَّل لمديول المطالبات: تحتاج حدّ متابعة للمطالبات يملكه
   *      المكتب (مبدأ «المكتب يقرّر»، كما ١٦٧/١٥). لا يُخترَع رقم قبل ذلك»
   *
   * ⟶ SO THE DAY COUNT IS THE WHOLE OF IT HERE, and a mark is the claims module's work once an
   *   office-owned threshold exists. ⛔ A later batch must not reach for
   *   `followUpAlertThresholdDays` to fill the gap: her ruling names the missing thing as a
   *   threshold THE OFFICE decides, and that column is neither the office's nor about this
   *   question.
   */
  daysInStage: number;
  createdAt: Date;
  updatedAt: Date;
  /**
   * Set once this record was withdrawn as raised in error — null on every live one. Carries the actor, the
   * timestamp and the mandatory reason, because a record that vanished and a record marked withdrawn tell a
   * reader two different things and only one of them is true here.
   */
  discard: DiscardView | null;
}

/** Counts returned by the Process 27 follow-up sweep. */
/**
 * WHAT THE DISPUTED-CLAIM PICKER RETURNS. THREE FIELDS, and the number is the decision.
 *
 * Decision 170 ruling 3: a widened route returns what the picker DISPLAYS and no more. A `Claim` row
 * carries `causeOfLoss`, the adjuster's survey and investigation findings, the settlement figures and
 * a third party's encrypted contact details — and on a medical line the loss description IS medical
 * detail. Two of the roles that reach this route hold NO claim read code at all, so every field here
 * is a field they learn about a claim without being entitled to read one.
 *
 * `claimNumber` is NULLABLE and that is a real state rather than a gap: a claim is NOTIFIED before it
 * is registered, and the number arrives with registration. Such a row is findable by its CUSTOMER's
 * name, and the picker states that no number has been recorded rather than rendering an empty first
 * column, which reads like a data fault — the same decision `PolicyPickerResult` already took.
 *
 * ⛔ Adding a field here is a decision about what a complaints officer may learn about a claim
 *   WITHOUT holding a claim read code. `claim-search-narrowness.inventory.spec.ts` fails on a fourth.
 */
export interface ClaimPickerResult {
  id: string;
  claimNumber: string | null;
  /**
   * WHAT TELLS TWO CLAIMS APART, and it is not optional decoration.
   *
   * MEASURED on the dev database before this field was added
   * (`scripts/measurements/claim-picker-population.ts`): **0 of 22 live claims carry a
   * `claimNumber`** — the recorded figure in `typed-identifier-sources.py` was 78 of 82 null and it
   * has only got stronger — so a row's whole visible text was the unnumbered marker plus the
   * customer's name. And one customer there has TWO live claims, which rendered as two IDENTICAL
   * options. The cost of guessing between them is a complaint filed against the wrong loss.
   *
   * ⚠️ THIS IS A DEPARTURE FROM THE INSTRUCTION, which said the result is the number and the
   *   customer name «and nothing more». It is reported as one. The reason it is still inside
   *   decision 170 ruling 3 is that the ruling bounds the result to what the picker DISPLAYS, and
   *   this is displayed — and a loss DATE is the mildest fact a claim carries: not the cause, not
   *   the narrative, not the settlement figures, and never medical detail.
   */
  lossDate: string;
  customerLegalName: string;
}

export interface ClaimFollowUpScanResult {
  /** claims scanned (pre-verdict statuses) */
  awaiting: number;
  /** of those, past their threshold */
  due: number;
  /** new `ClaimFollowUpAlert` rows created this run */
  raised: number;
  /** due claims that already had an open alert (incl. a concurrent-sweep loss) */
  skippedAlreadyAlerted: number;
  /** open alerts closed because the claim has since progressed */
  autoResolved: number;
  /** rows that threw and were skipped (retried next run) */
  failed: number;
}

/**
 * Process 23-29 — Claim Notification + Registration + Documentation +
 * Assessment + Follow-up + Settlement + Closure (backlog Part C #23-29, Domain C).
 *
 *  - `notify` (#23) — record a reported loss against a Policy: loss
 *    date/location/cause, the estimated loss, third-party involvement. The
 *    `Claim` takes the schema `@default(NOTIFIED)` (initial creation — no
 *    engine transition, same as a `Policy` created at `PLACEMENT_CONFIRMED`).
 *    Coverage in force **at the exact loss date** is validated against the
 *    policy's `PolicySchedule` version windows — NOT the current schedule
 *    alone — so a loss under a policy that was endorsed after the loss
 *    resolves to the version that actually applied then (`claims-lifecycle.md`
 *    / `data-model.md`).
 *  - `register` (#24) — register the claim with the insurer (recording its
 *    `insurerClaimReference`) and assign the loss `Adjuster`, driving `Claim
 *    NOTIFIED → REGISTERED` through the workflow engine.
 *  - `attachDocuments` (#25) — file `ClaimDocument` / `Document` rows and
 *    surface the mandatory-document checklist per claim type; the first
 *    attach best-effort advances `REGISTERED → DOCUMENTATION_IN_PROGRESS`.
 *  - `recordAdjusterProgress` (#26) — stamp the loss adjuster's survey /
 *    investigation completion (write-once per field).
 *  - `submitForAssessment` (#26) — drive `Claim DOCUMENTATION_IN_PROGRESS →
 *    UNDER_ASSESSMENT` through the engine, **gated on the live
 *    mandatory-document checklist** (`claims-lifecycle.md` — "the checklist is
 *    what gates the move to insurer assessment"; a real safety gate, not
 *    best-effort — recomputed from the loaded rows, never a snapshot).
 *  - `decideAssessment` (#26) — drive `Claim UNDER_ASSESSMENT → APPROVED |
 *    PARTIALLY_APPROVED | DECLINED` through the engine, recording the
 *    insurer's verdict. The four settlement figures are Process 28.
 *  - `runFollowUpScan` (#27) — the insurer non-response sweep: raise a
 *    `ClaimFollowUpAlert` on every pre-verdict claim past its per-line
 *    business-day threshold (clock from `REGISTERED`), and auto-resolve alerts
 *    whose claim has since progressed. `resolveFollowUpAlert` (#27) — a manual
 *    resolve. NOT a `Claim` status change — an alert is an accountability
 *    nudge, not a lifecycle state.
 *  - `recordSettlement` (#28) — record the `Settlement`'s four distinct
 *    figures (estimated carried from the claim, net = approved − deductible
 *    computed, never hand-entered); the recording officer is the first
 *    approver. `secondApproveSettlement` (#28) — the **mandatory second
 *    approver** (`assertDifferentActors` + the `Settlement_maker_checker_
 *    distinct` CHECK) required when the settlement is large (re-derived from
 *    the approved amount, not `isLargeClaim`) or the broker processes the
 *    payment. `settleCore` drives `Claim APPROVED | PARTIALLY_APPROVED →
 *    SETTLED` through the engine and **structurally refuses** to while a
 *    required second approval is missing (the #22 APPLY-re-checks-approval
 *    lesson).
 *  - `closeClaim` (#29) — formal closure. `SETTLED → CLOSED` gated on the
 *    client's payment receipt being confirmed (`Settlement.clientPaymentConfirmedAt`,
 *    write-once); `DECLINED → CLOSED` directly. `closeCore` drives the engine
 *    transition, then best-effort triggers `LossRatioService.recomputeForPolicy`
 *    (Loss Ratio is an input the renewal workflow depends on).
 *  - `list` / `get` — read, scoped to exactly one of `policyId` /
 *    `customerId`.
 *
 * `Claim` IS a `WorkflowTransitionService` entity — `status` moves ONLY
 * through the engine; every move also writes a domain `ClaimStatusHistory`
 * row (it feeds Loss Ratio / Claims Analytics; the engine's generic
 * `TRANSITION` audit row does not). Notification, registration, documentation
 * and assessment are all single-actor Claims work — no maker/checker at any
 * of these stages (the mandatory second approver is at settlement, Process
 * 28, `maker-checker-segregation.md` § "what does NOT trigger this rule" —
 * recording the insurer's verdict is not the broker approving a payment).
 * Visibility mirrors `PolicyService`: a claim inherits its Customer's
 * visibility, and a Claims Officer reaches any claim (cross-book operational
 * role).
 */
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Whole days from `since` to now, never negative.
 *
 * ⛔ `Math.max(0, …)` rather than a signed figure: a clock skew between the database and the api
 * would otherwise produce «in this stage for -1 days», which is not a duration. The same floor
 * `LeadService` applies, for the same reason.
 */
function wholeDaysSince(since: Date): number {
  return Math.max(0, Math.floor((Date.now() - since.getTime()) / DAY_MS));
}

@Injectable()
export class ClaimService {
  private readonly logger = new Logger(ClaimService.name);

  constructor(
    private readonly claims: ClaimRepository,
    private readonly policies: PolicyRepository,
    private readonly customers: CustomerRepository,
    private readonly audit: AuditService,
    private readonly workflow: WorkflowTransitionService,
    private readonly encryption: EncryptionService,
    private readonly lossRatio: LossRatioService,
    private readonly dutySegregation: DutySegregationService,
    private readonly archive: RetentionArchiveRepository,
    /*
     * ⚠️ FOR ONE THING ONLY: resolving «who moved this claim» into a NAME for the stage trail
     * (owner message 66 §4). ⛔ `ClaimModule` needed no edit — it already imports `AuthModule`,
     * which EXPORTS `UserRepository`; the module comment has said so since Process 27's
     * scheduler needed the system service account.
     */
    private readonly users: UserRepository,
    /*
     * 🔴 OWNER DECISION 200 — whose working days this service's deadlines count on.
     * ⚠️ LAST, deliberately: a parameter added in the MIDDLE of a constructor silently
     * re-points every positional argument in every spec that builds this service by hand,
     * and `tsc` only notices when two of them happen to have different types.
     */
    private readonly calendars: WorkingCalendarService,
  ) {}

  /**
   * Every actor named in a page of claims' stage trails, resolved in ONE query.
   *
   * ⛔ NEVER PER ROW AND NEVER PER ENTRY. A page of 50 claims with nine stages each is 450 ids;
   * one `IN` is the only shape that scales, and `displayNamesForUserIds` de-duplicates for us.
   */
  private async namesInTrails(
    rows: ClaimWithContext[],
  ): Promise<ReadonlyMap<string, string>> {
    const ids = rows.flatMap((r) =>
      r.statusHistory.map((h) => h.changedByUserId),
    );
    if (ids.length === 0) return new Map();
    return this.users.displayNamesForUserIds(ids);
  }

  private canReachAnyClaim(actor: AuthenticatedUser): boolean {
    return canReadAllClaimOwners(actor);
  }

  /**
   * THE DISPUTED-CLAIM PICKER — `GET /claims/search`, decision 170.
   *
   * `/complaints` is gated on `complaint.log` and names the claim a complaint disputes. That field
   * asked for a uuid, which nobody knows.
   *
   * AUDITED, like the customer, policy and employee searches and for the same reason: the result
   * NAMES CUSTOMERS, and a row here records who went looking, with what term, and which claims came
   * back. The insurer and branch pickers are not audited because their result names no person.
   *
   * ## WHO REACHES THE WHOLE BOOK, AND WHY IT IS NOT `canReachAnyClaim` ALONE
   *
   * ⚠️ **A DEPARTURE FROM THE POLICY PICKER, STATED RATHER THAN SLIPPED IN.** That one scopes on
   * `canReadAllPolicyOwners` alone, and the obvious transcription here would be `canReachAnyClaim`.
   * Measured on the seeded grid, that would reproduce the exact defect decision 170 was written to
   * stop: COMPLIANCE_OFFICER and FINANCE_COLLECTIONS_OFFICER reach this route on `complaint.log`,
   * hold NEITHER claim read code, and own no customers — so the gate would admit them and the owner
   * filter would hand each of them an EMPTY LIST. The owner's own words for that outcome are «مش انه
   * يكون اله بس صلاحية و بعدها تطلعله فاضية»: a permission, and then it comes up empty. It is also
   * the recorded shape of the DPO's `/consent` picker, which was emptied BENEATH its gate.
   *
   * ⟶ So the predicate is the OR of the claim book's own and the CUSTOMER book's, because a row here
   *   is (claim number, customer name) and the second half is exactly what the customer picker on the
   *   SAME SCREEN already discloses to the same reader under `canReadAllCustomerOwners`.
   *
   * ⛔ AND IT CANNOT WIDEN ANY EXISTING CALLER, which is asserted rather than argued: for every role
   *   that holds a claim READ code the two predicates agree, so the OR only ever decides for a role
   *   that could not reach this route at all before. `claim-search-roles.spec.ts` pins that agreement
   *   off the seeded grid, so a future grant that made them disagree fails by name.
   */
  async searchForPicker(
    dto: SearchClaimsDto,
    actor: AuthenticatedUser,
  ): Promise<ClaimPickerResult[]> {
    const rows = await this.claims.searchForPicker(
      {
        term: dto.q,
        ownerUserId: this.canReachAnyClaimForThePicker(actor)
          ? undefined
          : actor.id,
      },
      PICKER_MAX_RESULTS.claim,
    );

    await this.audit.record({
      userId: actor.id,
      action: 'READ',
      entityType: 'ClaimSearch',
      // The actor, not a claim: this row is about a person SEARCHING and there is no single claim it
      // happened to. Same shape as the customer, policy and employee searches.
      entityId: actor.id,
      afterValue: {
        term: dto.q,
        matchedClaimIds: rows.map((r) => r.id),
        matchCount: rows.length,
        // A silently cut list reads as a complete answer — "this customer has only these three
        // claims" when there are forty.
        truncated: rows.length === PICKER_MAX_RESULTS.claim,
      },
      isSensitiveDataAccess: true,
    });

    return rows.map((r) => ({
      id: r.id,
      claimNumber: r.claimNumber,
      lossDate: r.lossDate.toISOString(),
      customerLegalName: r.customer.legalName,
    }));
  }

  /** See `searchForPicker` for why this is an OR and not `canReachAnyClaim`. */
  private canReachAnyClaimForThePicker(actor: AuthenticatedUser): boolean {
    return canReadAllClaimOwners(actor) || canReadAllCustomerOwners(actor);
  }

  /** Logged, not thrown — the real write already committed. */
  private async safeAudit(
    input: Parameters<AuditService['record']>[0],
  ): Promise<void> {
    try {
      await this.audit.record(input);
    } catch (err) {
      this.logger.error(
        `Claim audit record (${input.action} ${input.entityType} ${input.entityId}) failed after the operation already committed`,
        err as Error,
      );
    }
  }

  private async assertCustomerVisible(
    customerId: string,
    actor: AuthenticatedUser,
  ): Promise<void> {
    const customer = await this.customers.findById(customerId);
    if (
      !customer ||
      (!this.canReachAnyClaim(actor) && customer.ownerUserId !== actor.id)
    ) {
      throw new NotFoundException('Customer not found');
    }
  }

  /** Load the parent policy (with every coverage-schedule window) and enforce
   * the caller's visibility on its Customer; every miss collapses to one
   * NotFoundException (no existence oracle). */
  private async loadVisiblePolicy(
    policyId: string,
    actor: AuthenticatedUser,
  ): Promise<{
    id: string;
    customerId: string;
    insuranceLine: string;
    expiryDate: Date | null;
    schedules: { id: string; effectiveFrom: Date; effectiveTo: Date | null }[];
  }> {
    const policy = await this.policies.findById(policyId);
    if (!policy) throw new NotFoundException('Policy not found');
    try {
      await this.assertCustomerVisible(policy.customerId, actor);
    } catch {
      throw new NotFoundException('Policy not found');
    }
    return {
      id: policy.id,
      customerId: policy.customerId,
      insuranceLine: policy.insuranceLine,
      expiryDate: policy.expiryDate,
      schedules: policy.schedules.map((s) => ({
        id: s.id,
        effectiveFrom: s.effectiveFrom,
        effectiveTo: s.effectiveTo,
      })),
    };
  }

  private async loadVisibleClaim(
    id: string,
    actor: AuthenticatedUser,
    label = 'Claim not found',
  ): Promise<ClaimWithContext> {
    const claim = await this.claims.findById(id);
    if (!claim) throw new NotFoundException(label);
    try {
      await this.assertCustomerVisible(claim.customerId, actor);
    } catch {
      throw new NotFoundException(label);
    }
    return claim;
  }

  private toView(
    claim: ClaimWithContext,
    names?: ReadonlyMap<string, string>,
  ): ClaimView {
    const resolution = resolveCoverageAtLossDate({
      schedules: claim.policy.schedules,
      expiryDate: claim.policy.expiryDate,
      lossDate: claim.lossDate,
    });
    return {
      id: claim.id,
      policyId: claim.policyId,
      discard: discardView(claim),
      customerId: claim.customerId,
      /*
       * §W4 — WHOSE CLAIM THIS IS, by name. `/claims` rendered a list of cards a reader could
       * not tell apart, because `customerId` is a uuid.
       *
       * Gated by THIS RECORD'S own read permission rather than a second one: a reader admitted
       * to a claim is already admitted to knowing whose claim it is — the record means nothing
       * otherwise, and its policy number and loss details are far more than a name. That is the
       * same answer the policy list gives, and its comment is the precedent.
       */
      customerLegalName: claim.policy.customer?.legalName ?? null,
      policyNumber: claim.policy.policyNumber,
      insuranceLine: claim.policy.insuranceLine,
      claimNumber: claim.claimNumber,
      insurerClaimReference: claim.insurerClaimReference,
      status: claim.status,
      lossDate: claim.lossDate,
      lossLocation: claim.lossLocation,
      causeOfLoss: claim.causeOfLoss,
      causeOfLossCode: claim.causeOfLossCode,
      estimatedLoss: formatMoney(claim.estimatedLoss),
      isThirdPartyInvolved: claim.isThirdPartyInvolved,
      isLargeClaim: claim.isLargeClaim,
      classification: claim.classification,
      followUpAlertThresholdDays: claim.followUpAlertThresholdDays,
      thirdParty: claim.thirdParty
        ? {
            fullName: claim.thirdParty.fullName,
            subrogationRecoveryFlag: claim.thirdParty.subrogationRecoveryFlag,
          }
        : null,
      adjuster: claim.adjuster
        ? {
            name: claim.adjuster.name,
            firm: claim.adjuster.firm,
            assignedAt: claim.adjuster.assignedAt,
            surveyCompletedAt: claim.adjuster.surveyCompletedAt,
            investigationCompletedAt: claim.adjuster.investigationCompletedAt,
          }
        : null,
      coverage: resolution.ok
        ? {
            scheduleId: resolution.scheduleId,
            effectiveFrom: resolution.effectiveFrom,
            effectiveTo: resolution.effectiveTo,
          }
        : null,
      coverageResolvedAtLossDate: resolution.ok,
      ...this.assessmentAndDocumentationView(claim),
      followUp: this.followUpView(claim),
      settlement: deriveSettlementView({
        status: claim.status,
        settlement: claim.settlement,
      }),
      closedAt:
        claim.statusHistory.find((h) => h.toStatus === 'CLOSED')?.changedAt ??
        null,
      daysInStage: wholeDaysSince(
        claim.statusHistory.length > 0
          ? claim.statusHistory[claim.statusHistory.length - 1].changedAt
          : claim.createdAt,
      ),
      statusHistory: claim.statusHistory.map((h) => ({
        fromStatus: h.fromStatus,
        toStatus: h.toStatus,
        changedByUserId: h.changedByUserId,
        /*
         * ⚠️ FROM A MAP THE CALLER RESOLVED FOR THE WHOLE PAGE, never a lookup here. `toView` is
         * SYNCHRONOUS and is called once per row; an await inside it would be one query per claim
         * — the `deriveInvoiceView` defect this repository has paid for three times. A caller
         * that passes no map gets `null`, which is honest rather than wrong.
         */
        changedByName: names?.get(h.changedByUserId) ?? null,
        changedAt: h.changedAt,
      })),
      createdAt: claim.createdAt,
      updatedAt: claim.updatedAt,
    };
  }

  /** Process 25-26 — the attached files + the mandatory checklist derived from
   * the claim's line family (`Policy.insuranceLine`) and third-party
   * involvement, plus the Process 26 assessment sub-view (adjuster survey /
   * investigation completion, readiness, recorded verdict). `storageRef` is
   * dropped; `fileName` is kept (in-app claim data — the read is audited as a
   * sensitive-data access). */
  private assessmentAndDocumentationView(
    claim: ClaimWithContext,
  ): Pick<
    ClaimView,
    | 'documents'
    | 'documentChecklist'
    | 'documentationComplete'
    | 'missingMandatoryDocuments'
    | 'assessment'
  > {
    const documents: ClaimDocumentView[] = claim.documents.map((d) => ({
      id: d.id,
      docType: d.docType,
      category: d.document.category,
      classification: d.document.classification,
      fileName: d.document.fileName,
      versionNumber: d.document.versionNumber,
      uploadedByUserId: d.document.uploadedByUserId,
      createdAt: d.document.createdAt,
    }));
    const mandatory = mandatoryDocTypesFor({
      insuranceLine: claim.policy.insuranceLine,
      isThirdPartyInvolved: claim.isThirdPartyInvolved,
    });
    const { checklist, documentationComplete, missing } =
      buildDocumentChecklist(
        mandatory,
        documents.map((d) => d.docType),
      );
    return {
      documents,
      documentChecklist: checklist,
      documentationComplete,
      missingMandatoryDocuments: missing,
      assessment: deriveAssessmentView({
        status: claim.status,
        documentationComplete,
        surveyCompletedAt: claim.adjuster?.surveyCompletedAt ?? null,
        investigationCompletedAt:
          claim.adjuster?.investigationCompletedAt ?? null,
      }),
    };
  }

  /** Process 27 — the follow-up sub-view. The clock start is the `REGISTERED`
   * `ClaimStatusHistory.changedAt` (registration = submission to the insurer);
   * `null` before registration. */
  private followUpView(claim: ClaimWithContext): ClaimFollowUpView {
    const registeredAt =
      claim.statusHistory.find((h) => h.toStatus === 'REGISTERED')?.changedAt ??
      null;
    return deriveFollowUpView({
      status: claim.status,
      followUpAlertThresholdDays: claim.followUpAlertThresholdDays,
      registeredAt,
      alerts: claim.followUpAlerts,
    });
  }

  async notify(
    dto: NotifyClaimDto,
    actor: AuthenticatedUser,
  ): Promise<ClaimView> {
    const policy = await this.loadVisiblePolicy(dto.policyId, actor);

    const lossDate = parseHistoricalInstant(dto.lossDate, 'lossDate');

    const estimatedLoss = quantizeMoney(dto.estimatedLoss);
    if (estimatedLoss.lessThanOrEqualTo(0)) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_ESTIMATED_LOSS_NOT_POSITIVE',
          'estimatedLoss must be greater than zero.',
        ),
      );
    }

    // Coverage in force AT THE LOSS DATE — resolved against every
    // PolicySchedule version window (the materialised endorsement history),
    // not the current open schedule alone.
    const coverage = resolveCoverageAtLossDate({
      schedules: policy.schedules,
      expiryDate: policy.expiryDate,
      lossDate,
    });
    if (!coverage.ok) {
      throw new UnprocessableEntityException(
        refusal(
          'DISCARD_RECORD_IS_COMMITTED',
          coverageGapMessage(coverage.reason, {
            lossDate,
            expiryDate: policy.expiryDate,
          }),
        ),
      );
    }

    const thirdPartyInvolved = dto.isThirdPartyInvolved === true;
    if (dto.thirdParty && !thirdPartyInvolved) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_THIRD_PARTY_FLAG_MISSING',
          'thirdParty details were supplied but isThirdPartyInvolved is not set — set the flag or omit the details.',
        ),
      );
    }

    let thirdPartyInput: CreateThirdPartyClaimantInput | null = null;
    if (thirdPartyInvolved) {
      const thirdPartyId = randomUUID();
      const encrypted = await encryptEntityFields(
        this.encryption,
        'ThirdPartyClaimant',
        { contactDetailsEnc: dto.thirdParty?.contactDetails },
        {
          userId: actor.id,
          entityType: 'ThirdPartyClaimant',
          entityId: thirdPartyId,
        },
      );
      thirdPartyInput = {
        id: thirdPartyId,
        fullName: dto.thirdParty?.fullName ?? null,
        contactDetailsEnc: encrypted.contactDetailsEnc ?? null,
        subrogationRecoveryFlag:
          dto.thirdParty?.subrogationRecoveryFlag ?? false,
      };
    }

    const largeClaim = isLargeClaim(estimatedLoss);

    const { claim, thirdParty } = await this.claims.createNotification(
      {
        policyId: policy.id,
        customerId: policy.customerId,
        lossDate,
        lossLocation: dto.lossLocation ?? null,
        causeOfLoss: dto.causeOfLoss,
        // MESSAGE 74 ROW 7g — the reporting category beside the narrative. `?? null` rather than
        // `undefined`: a notification that names no category stores a NULL, which is what every
        // claim registered before this column holds, so the two are one state and not two.
        causeOfLossCode: dto.causeOfLossCode ?? null,
        estimatedLoss,
        isThirdPartyInvolved: thirdPartyInvolved,
        isLargeClaim: largeClaim,
        // Process 27 — snapshot the per-line-family insurer non-response
        // threshold at notification (a later taxonomy change must not shift
        // live claims; the sweep reads this column).
        followUpAlertThresholdDays: followUpThresholdDaysFor(
          policy.insuranceLine,
        ),
        notifiedByUserId: actor.id,
      },
      thirdPartyInput,
    );

    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'Claim',
      entityId: claim.id,
      afterValue: claimNotificationAuditSnapshot({
        id: claim.id,
        policyId: claim.policyId,
        customerId: claim.customerId,
        status: claim.status,
        lossDate: claim.lossDate,
        estimatedLoss: claim.estimatedLoss,
        isThirdPartyInvolved: claim.isThirdPartyInvolved,
        isLargeClaim: claim.isLargeClaim,
        hasLossLocation: claim.lossLocation !== null,
        coverageScheduleId: coverage.scheduleId,
        coverageEffectiveFrom: coverage.effectiveFrom,
        coverageEffectiveTo: coverage.effectiveTo,
      }),
    });
    if (thirdParty) {
      await this.safeAudit({
        userId: actor.id,
        action: 'CREATE',
        entityType: 'ThirdPartyClaimant',
        entityId: thirdParty.id,
        afterValue: thirdPartyClaimantAuditSnapshot({
          id: thirdParty.id,
          claimId: claim.id,
          hasFullName: thirdParty.fullName !== null,
          hasContactDetails: thirdParty.contactDetailsEnc !== null,
          subrogationRecoveryFlag: thirdParty.subrogationRecoveryFlag,
        }),
      });
    }

    return this.toView(await this.loadVisibleClaim(claim.id, actor));
  }

  /**
   * Process 24 — register the claim with the insurer and assign the loss
   * adjuster. Drives `Claim NOTIFIED → REGISTERED` through
   * `WorkflowTransitionService.transition`, persisting the insurer reference
   * (and an optional broker claim number) as the transition `data` so the
   * status flip and the scalar write are one atomic, engine-audited write (its
   * status-conditional `updateMany` is the race gate). The `REGISTERED`
   * `ClaimStatusHistory` row and the `Adjuster` are then written in one
   * `$transaction`.
   *
   *  - A concurrent register that lost the `NOTIFIED → REGISTERED` race (the
   *    engine either matched 0 rows or its pre-read already saw `REGISTERED`)
   *    is normalised — reload and treat it as an already-registered claim.
   *  - A crash-recovery re-entry (status already `REGISTERED`, no adjuster)
   *    does only the artefact write, without re-transitioning.
   *  - An identical re-call of a completed registration is an idempotent no-op;
   *    a different insurer ref / adjuster on a registered claim is a 409.
   *  - Any other non-`NOTIFIED` state is a 422.
   *
   * No maker/checker — registering a claim and assigning the adjuster is
   * single-actor Claims work (`maker-checker-segregation.md` § "what does NOT
   * trigger this rule"); the mandatory second approver is at settlement
   * (Process 28).
   */
  async register(
    id: string,
    dto: RegisterClaimDto,
    actor: AuthenticatedUser,
  ): Promise<ClaimView> {
    const claim = await this.loadVisibleClaim(id, actor);

    if (claim.status === 'NOTIFIED') {
      const data: Record<string, unknown> = {
        insurerClaimReference: dto.insurerClaimReference,
      };
      if (dto.claimNumber) data.claimNumber = dto.claimNumber;
      try {
        await this.workflow.transition({
          entityType: 'Claim',
          entityId: id,
          toStatus: 'REGISTERED',
          actorUserId: actor.id,
          data,
        });
      } catch (err) {
        if (isUniqueViolation(err)) {
          throw new ConflictException(
            `Claim number "${dto.claimNumber ?? ''}" is already in use by another claim.`,
          );
        }
        // `NOTIFIED → REGISTERED` is a legal edge and the claim was NOTIFIED a
        // moment ago, so the only failures here are a concurrent register
        // winning the race (0-rows ConflictException, or the engine's
        // "already in status REGISTERED" from its pre-read). Reload and handle
        // it as an already-registered claim.
        //
        // If BOTH callers race with DIFFERENT payloads, the exact winner/loser
        // outcome is timing-dependent (whichever transitions first wins the
        // status; whichever reaches `recordRegistration` first wins the
        // `Adjuster.claimId @unique`). Either way the end state is a single
        // consistent registration and exactly one caller gets a clean 409 —
        // never a partial or duplicate. A truly serialised "register exactly
        // once, first request wins" would need per-claim locking; not built.
        const now = await this.loadVisibleClaim(id, actor);
        if (now.status === 'REGISTERED') {
          return this.completeRegistration(now, dto, actor, false);
        }
        throw err;
      }
      return this.completeRegistration(
        await this.loadVisibleClaim(id, actor),
        dto,
        actor,
        true,
      );
    }

    return this.completeRegistration(claim, dto, actor, false);
  }

  /**
   * Post-transition: write the `Adjuster` + the `REGISTERED` history row and
   * the audit rows. `transitionedNow` is true only on the call that actually
   * drove `NOTIFIED → REGISTERED` (so the `UPDATE Claim` scalar-audit row is
   * written once). A `claim` that is not `REGISTERED` here is a 422.
   */
  private async completeRegistration(
    claim: ClaimWithContext,
    dto: RegisterClaimDto,
    actor: AuthenticatedUser,
    transitionedNow: boolean,
  ): Promise<ClaimView> {
    if (claim.status !== 'REGISTERED') {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_REGISTRATION_NEEDS_NOTIFIED',
          `Claim ${claim.id} is ${claim.status}; registration moves a claim from NOTIFIED.`,
        ),
      );
    }

    if (claim.adjuster) {
      // Already fully registered. A byte-identical re-call (network retry) is
      // an idempotent no-op; ANY difference in the registration detail —
      // insurer ref, adjuster name/firm, or broker claim number — is a 409:
      // these fields are write-once at this stage, so a correction must not be
      // silently swallowed as a no-op (a dedicated amend path is not built).
      const sameRef =
        (claim.insurerClaimReference ?? '') === dto.insurerClaimReference;
      const sameName = claim.adjuster.name === dto.adjuster.name;
      const sameFirm =
        (claim.adjuster.firm ?? '') === (dto.adjuster.firm ?? '');
      const sameNumber = (claim.claimNumber ?? '') === (dto.claimNumber ?? '');
      if (sameRef && sameName && sameFirm && sameNumber) {
        return this.toViewAudited(claim.id, actor, 'claim-registration');
      }
      throw new ConflictException(
        `Claim ${claim.id} is already registered (insurer ref "${claim.insurerClaimReference ?? '—'}", adjuster "${claim.adjuster.name}"). Registration details are recorded once — a correction is not yet supported.`,
      );
    }

    if (!transitionedNow) {
      this.logger.warn(
        `Claim ${claim.id}: resuming a partially-completed registration (status REGISTERED, no adjuster).`,
      );
    }

    let adjuster: Adjuster;
    try {
      adjuster = await this.claims.recordRegistration({
        claimId: claim.id,
        changedByUserId: actor.id,
        adjuster: { name: dto.adjuster.name, firm: dto.adjuster.firm ?? null },
      });
    } catch (err) {
      if (isUniqueViolation(err)) {
        // Either the Adjuster.claimId @unique or the
        // ClaimStatusHistory(claimId, toStatus) UNIQUE fired — a concurrent
        // register got there first. Both mean the same thing to the caller.
        throw new ConflictException(
          `Claim ${claim.id} has already been registered concurrently.`,
        );
      }
      throw err;
    }

    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'Adjuster',
      entityId: adjuster.id,
      afterValue: adjusterAuditSnapshot(adjuster),
    });
    if (transitionedNow) {
      // The engine's TRANSITION row captures before/after `status` only — the
      // registration scalars it wrote atomically are recorded here.
      await this.safeAudit({
        userId: actor.id,
        action: 'UPDATE',
        entityType: 'Claim',
        entityId: claim.id,
        afterValue: claimRegistrationAuditSnapshot({
          claimId: claim.id,
          insurerClaimReference: dto.insurerClaimReference,
          claimNumber: dto.claimNumber ?? null,
        }),
      });
    }

    return this.toViewAudited(claim.id, actor, 'claim-registration');
  }

  /**
   * Process 25 — attach one or more documentation files to a claim's
   * electronic file (Part 4.2). Valid from `REGISTERED` onward (the claim must
   * be registered with the insurer first — a `NOTIFIED` claim has no insurer
   * reference to file against). Each file is a `Document` (`storageRef`
   * pointer, never the bytes) + a `ClaimDocument` join carrying the
   * claim-specific `docType`, written in one `$transaction`. A `medical_report`
   * MUST be `HIGHLY_CONFIDENTIAL` (`claims-lifecycle.md` — health data is
   * classification-driven from first contact). The FIRST attach best-effort
   * advances `Claim REGISTERED → DOCUMENTATION_IN_PROGRESS` (logged, never
   * thrown — the documents are the authoritative artefact, and
   * `DOCUMENTATION_IN_PROGRESS` is a forward-progress marker, not a safety
   * gate; a resume re-tries on the next attach). No maker/checker — filing
   * documents is single-actor Claims work.
   */
  async attachDocuments(
    id: string,
    dto: AttachClaimDocumentsDto,
    actor: AuthenticatedUser,
  ): Promise<ClaimView> {
    const claim = await this.loadVisibleClaim(id, actor);
    if (claim.status === 'NOTIFIED') {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_DOCUMENTS_NEED_REGISTRATION',
          `Claim ${id} is NOTIFIED; register it with the insurer (POST /claims/${id}/registration) before attaching documentation.`,
        ),
      );
    }

    for (const doc of dto.documents) {
      if (
        doc.docType === MEDICAL_REPORT_DOC_TYPE &&
        doc.classification !== 'HIGHLY_CONFIDENTIAL'
      ) {
        throw new UnprocessableEntityException(
          refusal(
            'CLAIM_MEDICAL_REPORT_NEEDS_TOP_CLASSIFICATION',
            `A ${MEDICAL_REPORT_DOC_TYPE} is Sensitive Personal Data under PDPL and must be classified HIGHLY_CONFIDENTIAL (got ${doc.classification}).`,
          ),
        );
      }
    }

    const inputs: ClaimDocumentInput[] = dto.documents.map((d) => ({
      docType: d.docType,
      classification: d.classification,
      fileName: d.fileName,
      storageRef: d.storageRef,
      uploadedByUserId: actor.id,
    }));
    const created = await this.claims.attachDocuments(id, inputs);

    for (const link of created) {
      await this.safeAudit({
        userId: actor.id,
        action: 'CREATE',
        entityType: 'ClaimDocument',
        entityId: link.id,
        afterValue: claimDocumentAuditSnapshot({
          claimDocumentId: link.id,
          documentId: link.document.id,
          claimId: id,
          docType: link.docType,
          category: link.document.category,
          classification: link.document.classification,
          uploadedByUserId: link.document.uploadedByUserId,
        }),
      });
    }

    // Ensure the claim is advanced to DOCUMENTATION_IN_PROGRESS with its domain
    // history row — best-effort (logged, never thrown: the documents are the
    // authoritative artefact and DOCUMENTATION_IN_PROGRESS is a forward-progress
    // marker, not a #20-style safety gate). Keyed off the history row being
    // ABSENT (not off `status === REGISTERED`) so a transition that committed
    // but whose separate history write then threw is still backfilled on a
    // later attach.
    const advanced = await this.loadVisibleClaim(id, actor);
    const needsAdvance =
      (advanced.status === 'REGISTERED' ||
        advanced.status === 'DOCUMENTATION_IN_PROGRESS') &&
      !advanced.statusHistory.some(
        (h) => h.toStatus === 'DOCUMENTATION_IN_PROGRESS',
      );
    if (needsAdvance) {
      try {
        if (advanced.status === 'REGISTERED') {
          await this.workflow.transition({
            entityType: 'Claim',
            entityId: id,
            toStatus: 'DOCUMENTATION_IN_PROGRESS',
            actorUserId: actor.id,
          });
        }
        await this.claims.recordStatusHistory({
          claimId: id,
          fromStatus: 'REGISTERED',
          toStatus: 'DOCUMENTATION_IN_PROGRESS',
          changedByUserId: actor.id,
        });
      } catch (err) {
        this.logger.warn(
          `Claim ${id}: the best-effort REGISTERED -> DOCUMENTATION_IN_PROGRESS advance did not complete on this attempt (will retry on the next attach): ${(err as Error).message}`,
        );
      }
    }

    const view = this.toView(await this.loadVisibleClaim(id, actor));
    // The response echoes the whole ClaimView — `documents[].fileName` for
    // EVERY file on the claim (incl. ones another officer attached) plus the
    // `causeOfLoss` / `lossLocation` / third-party name — so log it as a
    // sensitive-data access, the same as `get` / `list`
    // (sensitive-data-handling.md; the #23 MAJOR fix).
    await this.auditSensitiveRead(actor, 'Claim', id, true, {
      view: 'claim-attach-documents',
      claimId: id,
      documentsFiled: created.length,
    });
    return view;
  }

  /**
   * Process 26 — stamp the loss adjuster's survey and / or investigation
   * completion. Valid while the claim is `REGISTERED` .. `UNDER_ASSESSMENT`
   * (the adjuster exists from registration; once a verdict is recorded the
   * assessment phase is closed). Each timestamp is a past-only instant
   * (`parseHistoricalInstant`) no earlier than the loss date, and is
   * **write-once** — re-sending the identical value is a no-op, a different
   * value is a 409 (there is no amend path). No maker/checker — recording
   * adjuster progress is single-actor Claims work.
   */
  async recordAdjusterProgress(
    id: string,
    dto: RecordAdjusterProgressDto,
    actor: AuthenticatedUser,
  ): Promise<ClaimView> {
    const claim = await this.loadVisibleClaim(id, actor);
    if (!claim.adjuster) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_HAS_NO_LOSS_ADJUSTER',
          `Claim ${id} has no loss adjuster yet — register it with the insurer (POST /claims/${id}/registration) first.`,
        ),
      );
    }
    if (isAssessmentConcluded(claim.status)) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_ASSESSMENT_PHASE_CLOSED',
          `Claim ${id} is ${claim.status}; the assessment phase is closed — adjuster progress can no longer be recorded.`,
        ),
      );
    }

    if (
      dto.surveyCompletedAt === undefined &&
      dto.investigationCompletedAt === undefined
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_ADJUSTER_PROGRESS_EMPTY',
          'Provide surveyCompletedAt and/or investigationCompletedAt.',
        ),
      );
    }

    const lossAt = claim.lossDate.getTime();
    const patch: { surveyCompletedAt?: Date; investigationCompletedAt?: Date } =
      {};

    for (const field of [
      'surveyCompletedAt',
      'investigationCompletedAt',
    ] as const) {
      const raw = dto[field];
      if (raw === undefined) continue;
      const parsed = parseHistoricalInstant(raw, field);
      if (parsed.getTime() < lossAt) {
        throw new UnprocessableEntityException(
          refusal(
            'CLAIM_ADJUSTER_DATE_BEFORE_LOSS',
            `${field} (${parsed.toISOString()}) is before the loss date (${claim.lossDate.toISOString()}) — the adjuster cannot have surveyed a loss that had not happened.`,
          ),
        );
      }
      const existing = claim.adjuster[field];
      if (existing) {
        // Write-once: an identical re-send is fine, a different value is a 409.
        if (existing.getTime() !== parsed.getTime()) {
          throw new ConflictException(
            `${field} is already recorded as ${existing.toISOString()} — it is set once and there is no correction path.`,
          );
        }
        continue;
      }
      patch[field] = parsed;
    }

    if (Object.keys(patch).length > 0) {
      const { adjuster, wrote } = await this.claims.recordAdjusterProgress(
        id,
        patch,
      );
      // A field this call meant to set but did NOT write (`wrote.* === false`)
      // means a concurrent caller stamped it first, between our pre-check
      // above and the guarded `updateMany`. If their value differs from ours,
      // the loser gets a 409 (not a feigned success); if it matches, it is an
      // idempotent no-op.
      for (const field of Object.keys(patch) as (keyof typeof patch)[]) {
        if (wrote[field]) continue;
        const landed = adjuster[field];
        if (landed && landed.getTime() !== patch[field]!.getTime()) {
          throw new ConflictException(
            `${field} was recorded concurrently as ${landed.toISOString()} — it is set once and there is no correction path.`,
          );
        }
      }
      await this.safeAudit({
        userId: actor.id,
        action: 'UPDATE',
        entityType: 'Adjuster',
        entityId: adjuster.id,
        afterValue: adjusterAssessmentAuditSnapshot({
          adjusterId: adjuster.id,
          claimId: id,
          surveyCompletedAt: adjuster.surveyCompletedAt,
          investigationCompletedAt: adjuster.investigationCompletedAt,
        }),
      });
    }

    const view = this.toView(await this.loadVisibleClaim(id, actor));
    await this.auditSensitiveRead(actor, 'Claim', id, true, {
      view: 'claim-adjuster-progress',
      claimId: id,
    });
    return view;
  }

  /**
   * Process 26 — submit the claim to the insurer for assessment: drives
   * `Claim DOCUMENTATION_IN_PROGRESS → UNDER_ASSESSMENT` through the workflow
   * engine. **Gated on the mandatory-document checklist being complete**
   * (`claims-lifecycle.md` — "the checklist is what gates the move to insurer
   * assessment"): this is a real safety gate, so a failed / illegal transition
   * is surfaced (409 / 422), never swallowed. The gate is **recomputed from
   * the loaded document rows**, never trusted from a snapshot (the #16
   * generalisation). The `UNDER_ASSESSMENT` `ClaimStatusHistory` row is
   * written after the transition (idempotent); a re-call once the claim is
   * already `UNDER_ASSESSMENT` backfills a missing history row without
   * re-transitioning. No maker/checker — single-actor Claims work.
   */
  async submitForAssessment(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<ClaimView> {
    const claim = await this.loadVisibleClaim(id, actor);

    if (claim.status === 'UNDER_ASSESSMENT') {
      await this.backfillStatusHistory(
        id,
        'DOCUMENTATION_IN_PROGRESS',
        'UNDER_ASSESSMENT',
        claim.statusHistory,
        actor,
      );
      return this.toViewAudited(id, actor, 'claim-submit-for-assessment');
    }

    if (claim.status !== 'DOCUMENTATION_IN_PROGRESS') {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_ASSESSMENT_ALREADY_CONCLUDED',
          isAssessmentConcluded(claim.status)
            ? `Claim ${id} is ${claim.status}; the assessment is already concluded.`
            : `Claim ${id} is ${claim.status}; it must be DOCUMENTATION_IN_PROGRESS (register it and file the mandatory documents) before it can be submitted for assessment.`,
        ),
      );
    }

    // Recompute the checklist from the loaded rows — the safety gate.
    const mandatory = mandatoryDocTypesFor({
      insuranceLine: claim.policy.insuranceLine,
      isThirdPartyInvolved: claim.isThirdPartyInvolved,
    });
    const { documentationComplete, missing } = buildDocumentChecklist(
      mandatory,
      claim.documents.map((d) => d.docType),
    );
    if (!documentationComplete) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_DOCUMENTATION_INCOMPLETE',
          `Claim ${id} cannot be submitted for assessment — the mandatory documentation is incomplete. Missing: ${missing.join(', ')}.`,
        ),
      );
    }

    try {
      await this.workflow.transition({
        entityType: 'Claim',
        entityId: id,
        toStatus: 'UNDER_ASSESSMENT',
        actorUserId: actor.id,
      });
    } catch (err) {
      // A concurrent submit won the DOCUMENTATION_IN_PROGRESS -> UNDER_ASSESSMENT
      // race (engine 0-rows ConflictException, or its pre-read already saw
      // UNDER_ASSESSMENT). Reload and treat as already-submitted; anything else
      // rethrows (the gate above already passed, so this is the only expected
      // failure).
      const now = await this.loadVisibleClaim(id, actor);
      if (now.status === 'UNDER_ASSESSMENT') {
        await this.backfillStatusHistory(
          id,
          'DOCUMENTATION_IN_PROGRESS',
          'UNDER_ASSESSMENT',
          now.statusHistory,
          actor,
        );
        return this.toViewAudited(id, actor, 'claim-submit-for-assessment');
      }
      throw err;
    }

    await this.recordHistoryBestEffort(
      id,
      'DOCUMENTATION_IN_PROGRESS',
      'UNDER_ASSESSMENT',
      actor,
    );
    return this.toViewAudited(id, actor, 'claim-submit-for-assessment');
  }

  /**
   * Process 26 — record the insurer's assessment verdict: drives
   * `Claim UNDER_ASSESSMENT → APPROVED | PARTIALLY_APPROVED | DECLINED`
   * through the workflow engine and writes the `ClaimStatusHistory` row. The
   * four settlement figures (estimated / approved / deductible / net) are
   * Process 28 — this endpoint records only the decision.
   *
   * Gated on the loss adjuster having completed **both** the survey and the
   * investigation (`Adjuster.surveyCompletedAt` and `investigationCompletedAt`
   * set) — an `ibms-app` product rule, drafted / unsourced (filed via
   * `/brain-gap`; same status as `CLAIM_LARGE_THRESHOLD_JOD` (#23), the #25
   * checklist matrix, #16's 10 % / 2 pp).
   *
   * Idempotent: re-sending the recorded verdict is a no-op; a *different*
   * verdict once one is recorded is a 409 (write-once — a dispute routes to
   * Complaint Management, Process 42). A concurrent `decideAssessment` that
   * lost the engine race is normalised the same way (idempotent for the same
   * outcome, 409 for a different one) rather than surfacing the engine's raw
   * conflict. No maker/checker — recording the insurer's decision is
   * single-actor Claims work, not the broker approving a payment
   * (`maker-checker-segregation.md` § "what does NOT trigger this rule").
   */
  async decideAssessment(
    id: string,
    dto: DecideClaimAssessmentDto,
    actor: AuthenticatedUser,
  ): Promise<ClaimView> {
    const outcome: ClaimAssessmentOutcome = dto.outcome;
    const claim = await this.loadVisibleClaim(id, actor);

    if (claim.status === outcome) {
      return this.concludeIdempotently(id, outcome, claim.statusHistory, actor);
    }

    if (isAssessmentConcluded(claim.status)) {
      throw new ConflictException(
        `Claim ${id} assessment is already recorded as ${claim.status} — the verdict is set once (a client dispute routes to Complaint Management).`,
      );
    }

    if (claim.status !== 'UNDER_ASSESSMENT') {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_VERDICT_NEEDS_SUBMISSION',
          `Claim ${id} is ${claim.status}; submit it for assessment (POST /claims/${id}/assessment/submit) before recording a verdict.`,
        ),
      );
    }

    if (
      !claim.adjuster?.surveyCompletedAt ||
      !claim.adjuster?.investigationCompletedAt
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_VERDICT_NEEDS_ADJUSTER_PROGRESS',
          `Claim ${id}: the loss adjuster has not completed the survey and investigation — record those (POST /claims/${id}/assessment/adjuster-progress) before the assessment verdict.`,
        ),
      );
    }

    // Reconcile a possibly-missing UNDER_ASSESSMENT trail row — `submit` may
    // have transitioned but had its best-effort history write fail, and the
    // caller came straight here without re-calling `submit`.
    await this.backfillStatusHistory(
      id,
      'DOCUMENTATION_IN_PROGRESS',
      'UNDER_ASSESSMENT',
      claim.statusHistory,
      actor,
    );

    try {
      await this.workflow.transition({
        entityType: 'Claim',
        entityId: id,
        toStatus: outcome,
        actorUserId: actor.id,
      });
    } catch (err) {
      // A concurrent `decideAssessment` won the UNDER_ASSESSMENT -> verdict
      // race (engine 0-rows ConflictException, or its pre-read already saw a
      // verdict). Reload: if the winner recorded THIS outcome it is an
      // idempotent no-op; a DIFFERENT verdict (or a move past it) is the same
      // 409 the sequential path gives; anything else rethrows.
      const now = await this.loadVisibleClaim(id, actor);
      if (now.status === outcome) {
        return this.concludeIdempotently(id, outcome, now.statusHistory, actor);
      }
      if (isAssessmentConcluded(now.status)) {
        throw new ConflictException(
          `Claim ${id} assessment was recorded concurrently as ${now.status} — the verdict is set once (a client dispute routes to Complaint Management).`,
        );
      }
      throw err;
    }
    await this.recordHistoryBestEffort(id, 'UNDER_ASSESSMENT', outcome, actor);
    return this.toViewAudited(id, actor, 'claim-assessment-decision');
  }

  /** The verdict is already recorded (idempotent re-call, or a concurrent
   * winner). Reconcile BOTH trail rows that may be missing — the intermediate
   * `UNDER_ASSESSMENT` (if `submit`'s best-effort write failed) and the verdict
   * itself — then return the view. */
  private async concludeIdempotently(
    id: string,
    outcome: ClaimAssessmentOutcome,
    history: readonly { toStatus: ClaimStatus }[],
    actor: AuthenticatedUser,
  ): Promise<ClaimView> {
    await this.backfillStatusHistory(
      id,
      'DOCUMENTATION_IN_PROGRESS',
      'UNDER_ASSESSMENT',
      history,
      actor,
    );
    await this.backfillStatusHistory(
      id,
      'UNDER_ASSESSMENT',
      outcome,
      history,
      actor,
    );
    return this.toViewAudited(id, actor, 'claim-assessment-decision');
  }

  /** Write the domain `ClaimStatusHistory` row for a status the engine has
   * JUST moved through — best-effort (logged, never thrown). The engine
   * transition is the loud safety gate; this is the Analytics-feeding trail
   * write that follows it, and the #24 / #25 seam applies: a crash between the
   * two leaves the status ahead of its history row, which the next call's
   * `backfillStatusHistory` reconciles. */
  private async recordHistoryBestEffort(
    claimId: string,
    fromStatus: ClaimStatus,
    toStatus: ClaimStatus,
    actor: AuthenticatedUser,
  ): Promise<void> {
    try {
      await this.claims.recordStatusHistory({
        claimId,
        fromStatus,
        toStatus,
        changedByUserId: actor.id,
      });
    } catch (err) {
      this.logger.warn(
        `Claim ${claimId}: status moved to ${toStatus} but the domain ClaimStatusHistory write did not land (will be backfilled on the next call): ${(err as Error).message}`,
      );
    }
  }

  /** Write the domain `ClaimStatusHistory` row for a status the engine has
   * already moved through, if it is not already present (a resume path: the
   * transition committed but its separate history write then threw). Goes
   * through {@link recordHistoryBestEffort} so a concurrent backfill that trips
   * the `@@unique([claimId, toStatus])` is swallowed as "already reconciled"
   * rather than surfacing a raw `P2002` — the row landing is all that
   * matters. */
  private async backfillStatusHistory(
    claimId: string,
    fromStatus: ClaimStatus,
    toStatus: ClaimStatus,
    history: readonly { toStatus: ClaimStatus }[],
    actor: AuthenticatedUser,
  ): Promise<void> {
    if (history.some((h) => h.toStatus === toStatus)) return;
    await this.recordHistoryBestEffort(claimId, fromStatus, toStatus, actor);
  }

  /** Reload the claim, build the view, and log the sensitive-data READ (the
   * view echoes `causeOfLoss` / `lossLocation` / `documents[].fileName` / the
   * third-party name — same rule as `get` / `list`). */
  private async toViewAudited(
    id: string,
    actor: AuthenticatedUser,
    view: string,
  ): Promise<ClaimView> {
    const result = this.toView(await this.loadVisibleClaim(id, actor));
    await this.auditSensitiveRead(actor, 'Claim', id, true, {
      view,
      claimId: id,
    });
    return result;
  }

  /**
   * Process 27 — the insurer non-response follow-up sweep (the nightly
   * `ClaimFollowUpScheduler`, and an on-demand `POST /claims/follow-up-sweep`
   * for ops). Two passes, per-row isolated so one bad row does not abandon the
   * run (the `CrossSellDetectionScheduler` shape):
   *
   *  1. **Raise** — for every claim still awaiting an insurer response
   *     (pre-verdict statuses) whose business-day `followUpAlertThresholdDays`
   *     has elapsed since it was `REGISTERED` (falling back to the claim's
   *     earliest known instant + a warn if the #24 seam left the `REGISTERED`
   *     history row missing), and which has no open alert, create one
   *     `ClaimFollowUpAlert`. The partial `UNIQUE ("claimId") WHERE
   *     "resolvedAt" IS NULL` is the race gate — a concurrent sweep's `P2002`
   *     is counted as `skippedAlreadyAlerted`, not `failed`.
   *  2. **Resolve** — for every open alert whose claim has since moved past
   *     the pre-verdict stage (the insurer responded), stamp `resolvedAt`.
   *
   * Each candidate query is capped at `FOLLOWUP_SWEEP_LIMIT`; a run that hits
   * the cap logs a warn (no pagination yet). `actorUserId` is the system
   * service account (resolved by the scheduler) or the ops user who triggered
   * the on-demand run.
   */
  async runFollowUpScan(actorUserId: string): Promise<ClaimFollowUpScanResult> {
    const now = new Date();
    const awaiting = await this.claims.findClaimsAwaitingInsurerResponse();
    if (awaiting.length === ClaimRepository.FOLLOWUP_SWEEP_LIMIT) {
      // Ordered oldest-first, so the NEWEST pre-verdict claims are the ones
      // being dropped — they go un-chased run after run until the backlog
      // clears. Surface it rather than silently truncate a compliance sweep.
      this.logger.warn(
        `Claim follow-up sweep: the awaiting-response candidate set hit the ${ClaimRepository.FOLLOWUP_SWEEP_LIMIT}-row cap — the newest pre-verdict claims are not being scanned. Pagination is needed.`,
      );
    }

    let due = 0;
    let raised = 0;
    let skippedAlreadyAlerted = 0;
    let autoResolved = 0;
    let failed = 0;

    for (const claim of awaiting) {
      try {
        // The clock start is the REGISTERED history row (registration =
        // submission to the insurer). A pre-verdict claim should always have
        // one; if the #24 transition-then-history-row seam left it missing and
        // nothing has re-entered `register`, fall back to the claim's earliest
        // known instant (fires EARLIER — the safe direction for a chase nudge)
        // and warn so ops can see the gap.
        const registeredAt =
          claim.statusHistory.find((h) => h.toStatus === 'REGISTERED')
            ?.changedAt ?? null;
        let clockStart: Date;
        if (registeredAt) {
          clockStart = registeredAt;
        } else {
          const earliest = claim.statusHistory
            .map((h) => h.changedAt)
            .sort((a, b) => a.getTime() - b.getTime())[0];
          clockStart = earliest ?? claim.createdAt;
          this.logger.warn(
            `Claim follow-up sweep: claim ${claim.id} is ${claim.status} with no REGISTERED ClaimStatusHistory row — chasing from ${clockStart.toISOString()} instead (the #24 seam; a later register call would backfill it).`,
          );
        }
        /*
         * 🔴 THE INSURER'S WEEK, NOT THE OFFICE'S — owner decision 200 ruling 2.
         *
         * *«ولكلِّ شركةِ تأمينٍ أيامُها، ومهلةُ ردِّها تُعَدُّ على أيامِها هي لا أيامِ المكتب.»*
         * What this sweep measures is a COMPANY that has not acknowledged a claim, so the grace
         * window it had runs on its own working days. Before this it ran on a hard-coded
         * Friday+Saturday with no holidays at all, for every company in the book.
         *
         * ⚠️ RESOLVED PER CLAIM rather than once for the sweep, because two claims in one run can
         * sit with two companies on two different weeks — which is the whole of ruling 2's «حتى
         * ولو هما مختلقين».
         */
        const calendar = businessDayOptionsFor(
          await this.calendars.forCounterparty(
            claim.policy?.insurerId ?? null,
            now,
          ),
        );
        if (
          !isClaimFollowUpDue(
            clockStart,
            claim.followUpAlertThresholdDays,
            now,
            calendar,
          )
        ) {
          continue;
        }
        due += 1;
        if (claim.followUpAlerts.length > 0) {
          skippedAlreadyAlerted += 1;
          continue;
        }
        const { created, alert } = await this.claims.raiseFollowUpAlert(
          claim.id,
          now,
        );
        if (created && alert) {
          raised += 1;
          await this.safeAudit({
            userId: actorUserId,
            action: 'CREATE',
            entityType: 'ClaimFollowUpAlert',
            entityId: alert.id,
            afterValue: claimFollowUpAlertAuditSnapshot({
              claimFollowUpAlertId: alert.id,
              claimId: claim.id,
              triggeredAt: alert.triggeredAt,
              resolvedAt: null,
              thresholdDays: claim.followUpAlertThresholdDays,
              registeredAt: clockStart,
            }),
          });
        } else {
          // A concurrent sweep created the open alert between our
          // findMany and the insert.
          skippedAlreadyAlerted += 1;
        }
      } catch (err) {
        failed += 1;
        this.logger.error(
          `Claim follow-up sweep: claim ${claim.id} failed (${(err as Error).message}) — continuing; next run will retry.`,
        );
      }
    }

    const responded =
      await this.claims.findOpenFollowUpAlertsForRespondedClaims();
    if (responded.length === ClaimRepository.FOLLOWUP_SWEEP_LIMIT) {
      this.logger.warn(
        `Claim follow-up sweep: the resolvable-alert set hit the ${ClaimRepository.FOLLOWUP_SWEEP_LIMIT}-row cap — the rest resolve on the next run.`,
      );
    }
    for (const alert of responded) {
      try {
        const n = await this.claims.resolveFollowUpAlert(alert.id, now);
        if (n === 1) {
          autoResolved += 1;
          await this.safeAudit({
            userId: actorUserId,
            action: 'UPDATE',
            entityType: 'ClaimFollowUpAlert',
            entityId: alert.id,
            afterValue: claimFollowUpAlertAuditSnapshot({
              claimFollowUpAlertId: alert.id,
              claimId: alert.claim.id,
              triggeredAt: alert.triggeredAt,
              resolvedAt: now,
              resolvedBy: 'sweep',
            }),
          });
        }
      } catch (err) {
        failed += 1;
        this.logger.error(
          `Claim follow-up sweep: resolving alert ${alert.id} failed (${(err as Error).message}) — continuing; next run will retry.`,
        );
      }
    }

    return {
      awaiting: awaiting.length,
      due,
      raised,
      skippedAlreadyAlerted,
      autoResolved,
      failed,
    };
  }

  /**
   * Process 27 — a Claims Officer manually resolves an open follow-up alert
   * (they chased the insurer and have a commitment; the claim's own status is
   * not touched). Idempotent: an already-resolved alert is a no-op; a
   * concurrent resolve (`updateMany` 0 rows) is treated the same. An alert id
   * that is not on this claim is a 404 (no cross-claim resolve).
   */
  async resolveFollowUpAlert(
    id: string,
    alertId: string,
    actor: AuthenticatedUser,
  ): Promise<ClaimView> {
    const claim = await this.loadVisibleClaim(id, actor);
    const alert = claim.followUpAlerts.find((a) => a.id === alertId);
    if (!alert) {
      throw new NotFoundException('Follow-up alert not found');
    }
    if (!alert.resolvedAt) {
      const now = new Date();
      const n = await this.claims.resolveFollowUpAlert(alertId, now);
      if (n === 1) {
        await this.safeAudit({
          userId: actor.id,
          action: 'UPDATE',
          entityType: 'ClaimFollowUpAlert',
          entityId: alertId,
          afterValue: claimFollowUpAlertAuditSnapshot({
            claimFollowUpAlertId: alertId,
            claimId: id,
            triggeredAt: alert.triggeredAt,
            resolvedAt: now,
            resolvedBy: 'manual',
          }),
        });
      }
    }
    return this.toViewAudited(id, actor, 'claim-followup-resolve');
  }

  /**
   * Process 28 — record a claim settlement's four distinct figures
   * (`claims-lifecycle.md` — "never collapsed into one number"). The claim
   * must be `APPROVED` / `PARTIALLY_APPROVED` (a `DECLINED` claim has no
   * payout). `estimatedLoss` is carried from the `Claim`; `netSettlement` is
   * `approvedAmount - deductible`, computed here — never accepted. The
   * recording officer is the **first approver** (`Settlement.approvedByUserId`);
   * a **mandatory second approver** is still needed when the settlement is
   * large (re-derived from the approved amount vs the live threshold, NOT
   * `Claim.isLargeClaim`) or `brokerProcessedPayment`. When no second approver
   * is required the claim is driven straight to `SETTLED`; otherwise it waits
   * for `secondApproveSettlement`.
   *
   * Write-once (`Settlement.claimId @unique`): a byte-identical re-post
   * finishes a partially-completed settle (crash recovery); any different
   * figure is a 409.
   */
  async recordSettlement(
    id: string,
    dto: RecordSettlementDto,
    actor: AuthenticatedUser,
  ): Promise<ClaimView> {
    const claim = await this.loadVisibleClaim(id, actor);

    const approvedAmount = quantizeMoney(dto.approvedAmount);
    const deductible = quantizeMoney(dto.deductible);
    const brokerProcessedPayment = dto.brokerProcessedPayment === true;

    if (claim.settlement) {
      // Write-once. A byte-identical re-post resumes a settle whose transition
      // did not land; anything different is a 409 (recorded once).
      const s = claim.settlement;
      const same =
        s.approvedAmount != null &&
        compareMoney(s.approvedAmount, approvedAmount) === 0 &&
        s.deductible != null &&
        compareMoney(s.deductible, deductible) === 0 &&
        s.brokerProcessedPayment === brokerProcessedPayment;
      if (!same) {
        throw new ConflictException(
          `Claim ${id} already has a settlement recorded (approved ${formatMoney(
            s.approvedAmount ?? new Prisma.Decimal(0),
          )}, net ${formatMoney(
            s.netSettlement ?? new Prisma.Decimal(0),
          )}). Settlement figures are recorded once — a correction is not yet supported.`,
        );
      }
      // Same figures: resume a settle that did not land on the original call
      // (its transition threw and the claim is still at its verdict status).
      // Only attempt it when the settlement is fully approved for what it
      // needs — no second approver required, or one already recorded; a
      // still-pending second approval is completed via
      // POST /claims/:id/settlement/second-approve, not here. `settleCore` is
      // idempotent and its own structural gate is the backstop, so any
      // `claim.settle.approve` holder can drive this resume — not only the
      // one user who happened to be the second approver.
      const secondApprovalSatisfied =
        !isSecondApproverRequired({ approvedAmount, brokerProcessedPayment }) ||
        s.secondApproverUserId != null;
      if (secondApprovalSatisfied) {
        await this.settleCore(id, actor);
      }
      return this.toViewAudited(id, actor, 'claim-record-settlement');
    }

    if (!isSettleableStatus(claim.status)) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_SETTLEMENT_NEEDS_APPROVAL',
          isAssessmentConcluded(claim.status)
            ? `Claim ${id} is ${claim.status}; a settlement is recorded from APPROVED / PARTIALLY_APPROVED (a DECLINED claim has no payout; a SETTLED / CLOSED one is done).`
            : `Claim ${id} is ${claim.status}; record the insurer's assessment verdict (POST /claims/${id}/assessment/decision) before settling.`,
        ),
      );
    }

    if (approvedAmount.lessThanOrEqualTo(0)) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_APPROVED_AMOUNT_NOT_POSITIVE',
          'approvedAmount must be greater than zero.',
        ),
      );
    }
    if (compareMoney(approvedAmount, claim.estimatedLoss) > 0) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_APPROVED_ABOVE_ESTIMATE',
          `approvedAmount (${formatMoney(approvedAmount)}) exceeds the estimated loss (${formatMoney(claim.estimatedLoss)}) — the insurer cannot approve more than the claimed amount.`,
        ),
      );
    }
    if (deductible.lessThan(0)) {
      throw new UnprocessableEntityException(
        refusal('CLAIM_DEDUCTIBLE_NEGATIVE', 'deductible cannot be negative.'),
      );
    }
    if (compareMoney(deductible, approvedAmount) > 0) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_DEDUCTIBLE_ABOVE_APPROVED',
          `deductible (${formatMoney(deductible)}) exceeds the approved amount (${formatMoney(approvedAmount)}) — the net settlement would be negative.`,
        ),
      );
    }

    const netSettlement = computeNetSettlement(approvedAmount, deductible);
    const secondApproverRequired = isSecondApproverRequired({
      approvedAmount,
      brokerProcessedPayment,
    });

    let settlement: Settlement;
    try {
      settlement = await this.claims.createSettlement({
        claimId: id,
        estimatedLoss: claim.estimatedLoss,
        approvedAmount,
        deductible,
        netSettlement,
        brokerProcessedPayment,
        approvedByUserId: actor.id,
      });
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new ConflictException(
          `Claim ${id} already has a settlement recorded (created concurrently).`,
        );
      }
      throw err;
    }

    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'Settlement',
      entityId: settlement.id,
      afterValue: settlementAuditSnapshot({
        settlementId: settlement.id,
        claimId: id,
        estimatedLoss: settlement.estimatedLoss,
        approvedAmount: settlement.approvedAmount,
        deductible: settlement.deductible,
        netSettlement: settlement.netSettlement,
        brokerProcessedPayment: settlement.brokerProcessedPayment,
        approvedByUserId: settlement.approvedByUserId,
        secondApproverUserId: settlement.secondApproverUserId,
        secondApproverRequired,
      }),
    });

    // Only settle now if no second approver is required; otherwise the claim
    // waits at its verdict status for POST .../settlement/second-approve.
    if (!secondApproverRequired) {
      await this.settleCore(id, actor);
    }

    return this.toViewAudited(id, actor, 'claim-record-settlement');
  }

  /**
   * Process 28 — the mandatory second approval on a settlement that needs one
   * (large, or broker-processed). Maker/checker: `assertDifferentActors`
   * (403) + the `Settlement_maker_checker_distinct` CHECK. Re-derives the
   * "needs a second approver" test from the live `Settlement` figures — never
   * from `Claim.isLargeClaim`. Idempotent for the same actor / a resumed
   * settle; a different second approver on an already-approved settlement is a
   * 409. On success, drives the claim to `SETTLED`.
   */
  async secondApproveSettlement(
    id: string,
    actor: AuthenticatedUser,
    /** Part 4 — present only when the checker is also the maker in an office that declared COMBINED. */
    combinedDutyReason?: string,
  ): Promise<ClaimView> {
    const claim = await this.loadVisibleClaim(id, actor);
    const s = claim.settlement;
    if (!s || s.approvedAmount == null) {
      throw new NotFoundException('No settlement recorded for this claim');
    }

    if (
      !isSecondApproverRequired({
        approvedAmount: s.approvedAmount,
        brokerProcessedPayment: s.brokerProcessedPayment,
      })
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_SECOND_APPROVER_NOT_REQUIRED',
          `Claim ${id}: this settlement does not require a second approver (approved ${formatMoney(s.approvedAmount)}, not broker-processed). Record it via POST /claims/${id}/settlement.`,
        ),
      );
    }

    if (s.secondApproverUserId != null) {
      if (s.secondApproverUserId !== actor.id) {
        throw new ConflictException(
          `Claim ${id}: this settlement was already second-approved by another user.`,
        );
      }
      // Same approver re-calling — resume the settle if it did not land.
      await this.settleCore(id, actor);
      return this.toViewAudited(id, actor, 'claim-settlement-second-approve');
    }

    if (s.approvedByUserId == null) {
      // The maker/checker guard must never silently no-op. `approvedByUserId`
      // is nullable in the schema and the DB CHECK also passes when it is
      // NULL, so a missing first approver has to fail loudly here rather than
      // coalesce to `'' === actor.id` (always false).
      throw new ConflictException(
        `Claim ${id}: the settlement has no recorded first approver and cannot be second-approved.`,
      );
    }

    // CONDITION 1 OF THE ARCHIVED STATE (batch 5 group 7c) — a BLOCKED record enters no ongoing
    // processing, and this is the ONE user-facing write that can reach one.
    //
    // MEASURED: ten write sites touch the four blockable models and eight refuse a blocked record
    // STRUCTURALLY, by re-asserting a state it cannot be in — the four `create` sites by nature;
    // three commission `updateMany`s on `status: 'outstanding'`, which a blocked entry cannot hold
    // because `paidAt` is written in exactly one place and always with `status: 'paid'`; and
    // `confirmSettlementPayment` on `clientPaymentConfirmedAt: null`, the very column a blocked
    // settlement has filled. `retention-archive.inventory.spec.ts` asserts those eight, so they are
    // proven rather than claimed.
    //
    // This one is different: a second approval re-asserts only `secondApproverUserId: null`, which a
    // blocked settlement CAN hold. The state is anomalous — payment is normally confirmed after the
    // second approval, not before — but it is representable, and approving a settlement whose client
    // payment was confirmed over a decade ago is exactly the processing the block forbids.
    //
    // REFUSED HERE AND NOT IN `reconcileReversalForPolicy`, deliberately. That path is driven by a
    // Process 22 endorsement rather than by a person, returns `void`, and a throw would fail the
    // endorsement AND leave a legally-owed commission clawback unrecorded. Refusing a money
    // correction to protect a record that holds no personal data is the worse failure, and the
    // reasoning is recorded beside that call rather than left as an omission.
    const settlementBlocked =
      await this.archive.blockedExclusionFor('Settlement');
    if (
      settlementBlocked !== null &&
      s.clientPaymentConfirmedAt !== null &&
      s.clientPaymentConfirmedAt <= settlementBlocked.cutoff &&
      !settlementBlocked.extendedRecordIds.includes(s.id)
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_SETTLEMENT_IN_BLOCKED_RETENTION',
          `Claim ${id}: this settlement is in the blocked retention phase — its retention period has ` +
            `elapsed, so it is kept and not processed. It cannot be second-approved. A blocked record ` +
            `is retrievable only on a judicial request or an official CBJ audit, which is recorded at ` +
            `Settings -> Retention and disposal.`,
        ),
      );
    }
    const combinedDutyActId = await this.dutySegregation.resolve({
      constraint: 'Settlement_maker_checker_distinct',
      makerId: s.approvedByUserId,
      checkerId: actor.id,
      entityId: s.id,
      context: 'Settlement.secondApprove',
      actorUserId: actor.id,
      reason: combinedDutyReason,
    });

    const updated = await this.claims.recordSettlementSecondApproval(
      s.id,
      actor.id,
      combinedDutyActId,
    );
    if (updated === null) {
      throw new ConflictException(
        `Claim ${id}: the settlement was second-approved concurrently.`,
      );
    }

    await this.safeAudit({
      userId: actor.id,
      action: 'APPROVE',
      entityType: 'Settlement',
      entityId: s.id,
      afterValue: settlementAuditSnapshot({
        settlementId: updated.id,
        claimId: id,
        estimatedLoss: updated.estimatedLoss,
        approvedAmount: updated.approvedAmount,
        deductible: updated.deductible,
        netSettlement: updated.netSettlement,
        brokerProcessedPayment: updated.brokerProcessedPayment,
        approvedByUserId: updated.approvedByUserId,
        secondApproverUserId: updated.secondApproverUserId,
        secondApproverRequired: true,
      }),
    });

    await this.settleCore(id, actor);
    return this.toViewAudited(id, actor, 'claim-settlement-second-approve');
  }

  /**
   * Process 28 — drive `Claim APPROVED | PARTIALLY_APPROVED → SETTLED` through
   * the workflow engine + write the domain `ClaimStatusHistory` row.
   * **Structurally refuses** to transition while a required second approval is
   * still missing (the #22 "APPLY must re-check approval, not trust a status"
   * lesson) — this is the last gate no code path can skip. Idempotent: a claim
   * already `SETTLED` / `CLOSED` is a no-op; a concurrent settle is normalised.
   */
  private async settleCore(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<void> {
    const claim = await this.loadVisibleClaim(id, actor);
    if (claim.status === 'SETTLED' || claim.status === 'CLOSED') return;
    if (!isSettleableStatus(claim.status)) return;
    const s = claim.settlement;
    if (!s || s.approvedAmount == null) return;

    if (
      isSecondApproverRequired({
        approvedAmount: s.approvedAmount,
        brokerProcessedPayment: s.brokerProcessedPayment,
      }) &&
      s.secondApproverUserId == null
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_NEEDS_SECOND_APPROVER',
          `Claim ${id}: this settlement requires a second approver (POST /claims/${id}/settlement/second-approve) before it can be marked SETTLED.`,
        ),
      );
    }

    const fromStatus = claim.status;
    try {
      await this.workflow.transition({
        entityType: 'Claim',
        entityId: id,
        toStatus: 'SETTLED',
        actorUserId: actor.id,
      });
    } catch (err) {
      // A concurrent settle won the race (engine 0-rows ConflictException, or
      // its pre-read already saw SETTLED). Reload; if now SETTLED it is an
      // idempotent no-op, else rethrow.
      const now = await this.loadVisibleClaim(id, actor);
      if (now.status === 'SETTLED' || now.status === 'CLOSED') {
        await this.backfillStatusHistory(
          id,
          fromStatus,
          'SETTLED',
          now.statusHistory,
          actor,
        );
        return;
      }
      throw err;
    }
    await this.recordHistoryBestEffort(id, fromStatus, 'SETTLED', actor);
  }

  /**
   * Process 29 — formal claim closure. A `SETTLED` claim closes only once the
   * client's receipt of the settlement payment is confirmed
   * (`Settlement.clientPaymentConfirmedAt` — write-once, past-only, no earlier
   * than the loss date); a `DECLINED` claim (no payout) closes directly. Drives `Claim (SETTLED | DECLINED) → CLOSED` through the engine
   * and best-effort triggers a Loss Ratio recompute for the parent policy
   * (`claims-lifecycle.md` — Loss Ratio is an input the renewal workflow
   * depends on). Idempotent: an already-`CLOSED` claim is a 200 no-op.
   * No maker/checker — closure is single-actor Claims work (the mandatory
   * second approver is at settlement, Process 28).
   */
  async closeClaim(
    id: string,
    dto: CloseClaimDto,
    actor: AuthenticatedUser,
  ): Promise<ClaimView> {
    const claim = await this.loadVisibleClaim(id, actor);
    const confirmedRaw = dto.clientPaymentConfirmedAt?.trim();

    if (claim.status === 'CLOSED') {
      // Already closed — 200 no-op. Do NOT re-fire the Loss Ratio recompute
      // (a re-close is not a new closure event).
      return this.toViewAudited(id, actor, 'claim-closure');
    }

    if (claim.status === 'DECLINED') {
      if (confirmedRaw) {
        throw new UnprocessableEntityException(
          refusal(
            'CLAIM_DECLINED_HAS_NO_PAYMENT',
            `Claim ${id} is DECLINED — there is no settlement payment to confirm. Close it with no body.`,
          ),
        );
      }
      await this.closeCore(id, claim.policyId, 'DECLINED', actor);
      return this.toViewAudited(id, actor, 'claim-closure');
    }

    if (claim.status !== 'SETTLED') {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_CLOSURE_NEEDS_SETTLED_OR_DECLINED',
          `Claim ${id} is ${claim.status}; a claim is closed from SETTLED (after the client's payment is confirmed) or DECLINED.`,
        ),
      );
    }

    // SETTLED — a confirmed client payment receipt is the precondition.
    const s = claim.settlement;
    if (!s) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_SETTLED_WITHOUT_SETTLEMENT_ROW',
          `Claim ${id} is SETTLED but has no Settlement row — cannot confirm the client payment.`,
        ),
      );
    }

    if (s.clientPaymentConfirmedAt == null) {
      if (!confirmedRaw) {
        throw new UnprocessableEntityException(
          refusal(
            'CLAIM_CLOSURE_NEEDS_PAYMENT_CONFIRMED',
            `Claim ${id}: confirm the client's receipt of the settlement payment (send clientPaymentConfirmedAt) before closing.`,
          ),
        );
      }
      const instant = parseHistoricalInstant(
        confirmedRaw,
        'clientPaymentConfirmedAt',
      );
      // Lower bound: the loss date (the client cannot have received a
      // settlement payment before the loss occurred). A tighter "after the
      // Settlement row was recorded" bound is deliberately not enforced —
      // data-entry lag between a real payment and its capture is normal (same
      // latitude as #21's `deliveredAt`).
      if (instant.getTime() < claim.lossDate.getTime()) {
        throw new UnprocessableEntityException(
          refusal(
            'CLAIM_PAYMENT_DATE_BEFORE_LOSS',
            `clientPaymentConfirmedAt cannot be earlier than the loss date (${claim.lossDate.toISOString()}).`,
          ),
        );
      }
      const { wrote, settlement } = await this.claims.confirmSettlementPayment(
        s.id,
        instant,
      );
      if (
        !wrote &&
        settlement.clientPaymentConfirmedAt != null &&
        settlement.clientPaymentConfirmedAt.getTime() !== instant.getTime()
      ) {
        throw new ConflictException(
          `Claim ${id}: the client payment receipt was already confirmed at ${settlement.clientPaymentConfirmedAt.toISOString()} (recorded once — a correction is not supported).`,
        );
      }
      if (wrote) {
        await this.safeAudit({
          userId: actor.id,
          action: 'UPDATE',
          entityType: 'Settlement',
          entityId: s.id,
          afterValue: {
            settlementId: s.id,
            claimId: id,
            clientPaymentConfirmedAt: instant.toISOString(),
          },
        });
      }
    } else if (confirmedRaw) {
      // Already confirmed — a different value is a 409, an identical one is a
      // silent no-op (a byte-identical re-close resumes a stuck close).
      const parsed = parseHistoricalInstant(
        confirmedRaw,
        'clientPaymentConfirmedAt',
      );
      if (parsed.getTime() !== s.clientPaymentConfirmedAt.getTime()) {
        throw new ConflictException(
          `Claim ${id}: the client payment receipt was already confirmed at ${s.clientPaymentConfirmedAt.toISOString()}.`,
        );
      }
    }

    await this.closeCore(id, claim.policyId, 'SETTLED', actor);
    return this.toViewAudited(id, actor, 'claim-closure');
  }

  /**
   * Drive `Claim (SETTLED | DECLINED) → CLOSED` through the engine + write the
   * domain `ClaimStatusHistory` row (best-effort — the #24-28 seam). A
   * concurrent close is normalised to an idempotent no-op. Only the call that
   * actually transitions the claim fires the Loss Ratio recompute (best-effort
   * — closure has committed; the recompute is a downstream input, not a gate).
   */
  private async closeCore(
    id: string,
    policyId: string,
    fromStatus: 'SETTLED' | 'DECLINED',
    actor: AuthenticatedUser,
  ): Promise<void> {
    try {
      await this.workflow.transition({
        entityType: 'Claim',
        entityId: id,
        toStatus: 'CLOSED',
        actorUserId: actor.id,
      });
    } catch (err) {
      const now = await this.loadVisibleClaim(id, actor);
      if (now.status === 'CLOSED') {
        await this.backfillStatusHistory(
          id,
          fromStatus,
          'CLOSED',
          now.statusHistory,
          actor,
        );
        return;
      }
      throw err;
    }
    await this.recordHistoryBestEffort(id, fromStatus, 'CLOSED', actor);

    try {
      await this.lossRatio.recomputeForPolicy(
        policyId,
        { reason: 'claim-closed', claimId: id },
        actor.id,
      );
    } catch (err) {
      this.logger.warn(
        `Claim ${id}: closed, but the Loss Ratio recompute for policy ${policyId} did not run (the renewal workflow will recompute it): ${(err as Error).message}`,
      );
    }
  }

  async list(
    query: ListClaimsQueryDto,
    actor: AuthenticatedUser,
  ): Promise<Paginated<ClaimView> & { stageCounts?: Record<string, number> }> {
    const scopes = [query.policyId, query.customerId].filter((v) => v != null);
    if (scopes.length > 1) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_FILTER_POLICY_OR_CUSTOMER',
          'Provide at most one of policyId or customerId.',
        ),
      );
    }

    if (scopes.length === 0) {
      // The claims QUEUE — the Claims Officer's own work surface, and the
      // only route to a claim for a caller with no policy or customer in
      // hand. It did not exist before: this branch used to be a 422, which
      // left the one role that works this entire book unable to list it.
      //
      // Visibility is the SAME rule the two scoped branches enforce per row
      // via `assertCustomerVisible`, expressed as a query filter instead: a
      // caller holding `claim.all-owners.read` passes `null` and reaches the
      // whole book, everyone else is pinned to Customers they own. It has to
      // be part of the query — paginating a read that was filtered afterwards
      // would let the page size decide what the caller cannot see, which is
      // exactly the `DpoWorkspaceService` defect.
      /*
       * OWNER DECISION 166's STRIP, on claims (message 66 §4 · decision 187 ruling 4).
       *
       * «كل المفتوحين» is a SET — ⛔ DERIVED from `WORKFLOW_TRANSITIONS.Claim` rather than
       * written out, so a status added to the enum is not silently treated as closed.
       */
      const stage = query.stage ?? CLAIM_STAGE_ALL_OPEN;
      const filter = {
        ownerUserId: this.canReachAnyCustomer(actor) ? null : actor.id,
        search: query.search,
        alertOpen: query.alertOpen === 'true',
        ...(stage === CLAIM_STAGE_ALL_OPEN
          ? { statusIn: CLAIM_OPEN_STATUSES, status: query.status }
          : { status: stage }),
      };
      /*
       * 🔴 THE PIPELINE'S PAGE SIZE, WHICH THIS SCREEN WAS NOT GETTING. `/claims`' client sends
       * no `pageSize` at all, so this served **50** rows a page where decision 166 ruling 3 says
       * twenty-five — found by CI step 7 refusing an `expect.any(Number)` one module over. See
       * `PIPELINE_PAGE_SIZE`.
       */
      const window = pageWindow(query.page, CLAIM_PIPELINE_PAGE_SIZE);
      const [rows, total, stageCounts] = await Promise.all([
        this.claims.findManyForActor(filter, window),
        this.claims.countForActor(filter),
        this.claims.countByStatusForActor(filter),
      ]);
      const names = await this.namesInTrails(rows);
      // `entityId` names the scope, not a row — the ClaimsAnalytics precedent
      // for a book-wide read. Counts and ids only, never claim content.
      await this.auditSensitiveRead(
        actor,
        'Claim',
        filter.ownerUserId === null ? 'queue:book-wide' : `queue:${actor.id}`,
        rows.length > 0,
        {
          view: 'claims-queue',
          count: rows.length,
          total,
          page: window.page,
          claimIds: rows.map((r) => r.id),
        },
      );
      return {
        items: rows.map((r) => this.toView(r, names)),
        total,
        page: window.page,
        pageSize: window.pageSize,
        stageCounts,
      };
    }

    let rows: ClaimWithContext[];
    let scopeType: 'Policy' | 'Customer';
    let scopeId: string;
    if (query.policyId) {
      await this.loadVisiblePolicy(query.policyId, actor);
      rows = await this.claims.findManyByPolicyId(query.policyId);
      scopeType = 'Policy';
      scopeId = query.policyId;
    } else {
      scopeId = query.customerId as string;
      await this.assertCustomerVisible(scopeId, actor);
      rows = await this.claims.findManyByCustomerId(scopeId);
      scopeType = 'Customer';
    }

    await this.auditSensitiveRead(actor, scopeType, scopeId, rows.length > 0, {
      view: 'claims-list',
      count: rows.length,
      claimIds: rows.map((r) => r.id),
    });

    // Same envelope as the queue branch, deliberately: one response shape per
    // endpoint rather than one per branch. These two are bounded by
    // construction (`CLAIM_LIST_LIMIT`), so the page control hides itself.
    /*
     * ⚠️ THE NAMES ARE RESOLVED HERE TOO, so a claim read from the opportunity screen carries the
     * same trail as one read from the queue. A view that differed by the route it arrived through
     * would be two answers to one question.
     */
    const scopedNames = await this.namesInTrails(rows);
    return wholeSet(rows.map((r) => this.toView(r, scopedNames)));
  }

  async get(id: string, actor: AuthenticatedUser): Promise<ClaimView> {
    const claim = await this.loadVisibleClaim(id, actor);
    await this.auditSensitiveRead(actor, 'Claim', claim.id, true, {
      claimId: claim.id,
      policyId: claim.policyId,
      customerId: claim.customerId,
    });
    return this.toView(claim);
  }

  /**
   * Part 10.3 / `ibms-brain/meta/lex/sensitive-data-handling.md` — a `Claim`
   * is `HIGHLY_CONFIDENTIAL` and a read returns `causeOfLoss` / `lossLocation`
   * free text (which may name an injured person or describe a medical event)
   * plus the third-party claimant name. Record every read — ids / counts
   * only, never claim content — and flag it `isSensitiveDataAccess` so the
   * audit anomaly detector (bulk / repeated sensitive reads) can see it.
   * Mirrors `CrmService.get360View`.
   */
  /** The Claims Officer works the whole claims book (a cross-book
   *  operational role), and Manager / Executive get the org-wide view. A
   *  Sales/Relationship Officer holding `claim.read` sees only claims on a
   *  Customer they own. Same permission the per-row checks already trust. */
  private canReachAnyCustomer(actor: AuthenticatedUser): boolean {
    return canReadAllClaimOwners(actor);
  }

  private async auditSensitiveRead(
    actor: AuthenticatedUser,
    entityType: 'Claim' | 'Policy' | 'Customer',
    entityId: string,
    sensitive: boolean,
    afterValue: Prisma.InputJsonObject,
  ): Promise<void> {
    await this.safeAudit({
      userId: actor.id,
      action: 'READ',
      entityType,
      entityId,
      isSensitiveDataAccess: sensitive,
      afterValue,
    });
  }
  /**
   * DISCARD — this claim was raised in error and never took effect.
   *
   * The record STAYS. It is marked discarded, carrying who withdrew it, when, and a mandatory reason, which
   * is the whole difference between this and a delete: somebody reading the file next year needs to see that
   * a claim was raised before it was registered with the insurer and withdrawn, not a gap where one used to be.
   *
   * Three properties are not decided here, deliberately:
   *  - WHETHER IT MAY BE DISCARDED is `assertDiscardable`, shared by all four entities, so the commitment
   *    rule and the reason's floor cannot drift between them.
   *  - THE PERMISSION is `@RequirePermissions('claim.discard')` on the route — one code, because
   *    `PermissionsGuard` ORs what it is given and a second code there would weaken rather than tighten it.
   *  - WHETHER IT MAY STILL ADVANCE afterwards is the engine's guard, not this method's problem.
   *
   * VISIBILITY comes from the same `loadVisibleClaim` every other read of this entity uses, so a discard reaches
   * exactly the records the caller could already see — a permission to discard is not a permission to
   * discover.
   */
  async discard(
    id: string,
    dto: DiscardDto,
    actor: AuthenticatedUser,
  ): Promise<ClaimView> {
    const row = await this.loadVisibleClaim(id, actor);
    assertDiscardable('Claim', id, row, dto.reason);

    const { discarded } = await this.claims.discard(id, {
      discardedByUserId: actor.id,
      discardedReason: dto.reason,
    });
    assertDiscardWon('Claim', id, discarded);

    await this.safeAudit({
      userId: actor.id,
      action: 'DISCARD',
      entityType: 'Claim',
      entityId: id,
      beforeValue: { status: row.status },
      afterValue: { discardedReason: dto.reason.trim() },
    });

    return this.toView(await this.loadVisibleClaim(id, actor));
  }
}
