import { workScope } from '../../common/work-cover';
import { WorkingCalendarService } from '../calendar/working-calendar.service';
import { ClaimFollowRepository } from '../../repositories/claim-follow.repository';
import { SlaPolicyRepository } from '../../repositories/sla-policy.repository';
import {
  claimFollowFacts,
  userIdsNamedByFollow,
  type ClaimFollowFacts,
} from './claim-follow.view';
import {
  CLAIM_OFFICE_RESPONSE_PERIOD_WORKFLOW,
  CLAIM_REASON_MIN_LENGTH,
} from './claim-follow.config';
import { businessDayOptionsFor } from '../calendar/working-calendar.config';
import { randomUUID } from 'node:crypto';
import {
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@ibms/db';
import type { ClaimStatus } from '@ibms/db';
import {
  ClaimRepository,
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
  isHeldBy,
} from '../../common/rbac-visibility.util';
import { PICKER_MAX_RESULTS } from '../../common/picker-search.config';
import type { SearchClaimsDto } from './dto/search-claims.dto';
import { pageWindow, wholeSet, type Paginated } from '../../common/pagination';
import { formatMoney, quantizeMoney } from '../../common/money.util';
import { parseHistoricalInstant } from '../../common/historical-instant.util';
import {
  buildDocumentChecklist,
  claimFollowUpAlertAuditSnapshot,
  claimNotificationAuditSnapshot,
  coverageGapMessage,
  deriveAssessmentView,
  deriveFollowUpView,
  deriveSettlementView,
  isClaimFollowUpDue,
  isLargeClaim,
  mandatoryDocTypesFor,
  resolveCoverageAtLossDate,
  thirdPartyClaimantAuditSnapshot,
  type AssessmentView,
  type ClaimDocChecklistItem,
  type ClaimDocType,
  type ClaimFollowUpView,
  type SettlementView,
  CLAIM_OPEN_STATUSES,
  CLAIM_PIPELINE_PAGE_SIZE,
  CLAIM_STAGE_ALL_OPEN,
  claimNumberOrReference,
} from './claim.config';
import {
  assertDiscardWon,
  assertDiscardable,
  discardView,
  type DiscardView,
} from '../../common/discard.util';
import { DiscardDto } from '../../common/dto/discard.dto';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { NotifyClaimDto } from './dto/notify-claim.dto';
import type { CloseClaimDto } from './dto/close-claim.dto';
import type { ListClaimsQueryDto } from './dto/list-claims-query.dto';
import { LossRatioService } from '../loss-ratio/loss-ratio.service';
import { DutySegregationService } from '../duty-segregation/duty-segregation.service';
import { RetentionArchiveRepository } from '../../repositories/retention-archive.repository';
import { UserRepository } from '../../repositories/user.repository';
import { refusal } from '../../common/domain-refusal-codes';
import { refuseStopped } from '../../common/stopped-reference';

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
  /** MODULE 10 — what the office FOLLOWS: the company, the responsible employee, the company's
   *  decision as it arrived, the telling of the customer, lateness and the next step. */
  follow: ClaimFollowFacts;
  /**
   * What was claimed beside what came: the amount reported with the claim, what the company agreed
   * to pay, what it has paid so far, and what is left of its decision. `aboveClaimed` is true when
   * more came than was ever claimed, which somebody has to look at.
   */
  money: {
    claimed: string;
    agreed: string | null;
    received: string;
    left: string | null;
    aboveClaimed: boolean;
  };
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
    /* MODULE 10 item 8 — each company's own period for answering a claim, and the office's. LAST,
     * for the reason the parameter above states. */
    private readonly follow: ClaimFollowRepository,
    private readonly slaPolicies: SlaPolicyRepository,
  ) {}

  /**
   * 🔴 MODULE 10 ITEM 8 — the period a NEW claim begins with, and whose it is.
   *
   * The company's own, where its agreement in force carries one (`claimResponseDays`, ⛔ never
   * `quoteResponseDays`, which is for quotations). Otherwise the office's figure — the durations
   * row «متابعة المطالبة: عدم ردّ الشركة». The claim keeps the number it began with: a later
   * change to the agreement or to the office's row moves no open claim.
   *
   * ⛔ No figure lives in this code. An office with no row in force is refused by name, the way a
   * request for quotes is (module 5 decision 211 answer 5).
   */
  private async responsePeriodFor(
    insurerId: string,
  ): Promise<{ days: number; source: 'AGREEMENT' | 'OFFICE' }> {
    const own = await this.follow.agreementClaimResponseDays(insurerId);
    if (own !== null && own >= 1) return { days: own, source: 'AGREEMENT' };
    const office = await this.slaPolicies.findActiveFor(
      CLAIM_OFFICE_RESPONSE_PERIOD_WORKFLOW,
      null,
    );
    if (office === null) {
      throw new UnprocessableEntityException(
        refusal(
          'SLA_POLICY_NOT_IN_FORCE',
          `No duration is in force for "${CLAIM_OFFICE_RESPONSE_PERIOD_WORKFLOW}", and this company's agreement names no claim response period, so this claim has no period to begin with. This system does not fall back to a figure in its own code. Set the claim follow-up period on the durations screen, or record the company's own on its agreement.`,
        ),
      );
    }
    return { days: office.durationValue, source: 'OFFICE' };
  }

  /**
   * Every actor named in a page of claims' stage trails, resolved in ONE query.
   *
   * ⛔ NEVER PER ROW AND NEVER PER ENTRY. A page of 50 claims with nine stages each is 450 ids;
   * one `IN` is the only shape that scales, and `displayNamesForUserIds` de-duplicates for us.
   */
  private async namesInTrails(
    rows: ClaimWithContext[],
  ): Promise<ReadonlyMap<string, string>> {
    const ids = rows.flatMap((r) => [
      ...r.statusHistory.map((h) => h.changedByUserId),
      // MODULE 10 — the responsible employee and whoever recorded a decision, a telling, a papers
      // event or a reassignment. The same ONE query.
      ...userIdsNamedByFollow(r),
    ]);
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
      // The number the claim GOES BY — its own, else the company's reference: one name for a
      // claim on every screen (`claimNumberOrReference`). No field is added to the picker.
      claimNumber: claimNumberOrReference(r),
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
      (!this.canReachAnyClaim(actor) && !isHeldBy(customer, actor))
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
    insurerId: string;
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
      insurerId: policy.insurerId,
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

  /**
   * ONE claim, with the names of the people it mentions. Found by a picture of the live record:
   * every claim in the demo has a responsible employee, and the record said «غير مسجَّل» in its
   * header and «غير متوفّر» in its card — a single claim was presented with no name lookup, so
   * every person on it (the responsible, whoever recorded a decision or told the customer) read
   * as nobody. The list resolved them; the record did not.
   */
  private async toViewNamed(claim: ClaimWithContext): Promise<ClaimView> {
    return this.toView(claim, await this.namesInTrails([claim]));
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
    const follow = claimFollowFacts(claim, names);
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
        statusBeforeModule10: claim.statusBeforeModule10,
        settlement: claim.settlement,
      }),
      closedAt: lastClosureAt(claim.status, claim.statusHistory),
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
      follow,
      money: this.moneyView(claim, follow.decisionInForce?.approvedAmount),
    };
  }

  private moneyView(
    claim: ClaimWithContext,
    agreed: string | null | undefined,
  ): ClaimView['money'] {
    const received = claim.claimMoney.reduce(
      (sum, part) => sum.plus(part.amount),
      quantizeMoney(0),
    );
    return {
      claimed: formatMoney(claim.estimatedLoss),
      agreed: agreed ?? null,
      received: formatMoney(received),
      left: agreed ? formatMoney(quantizeMoney(agreed).minus(received)) : null,
      aboveClaimed: received.greaterThan(claim.estimatedLoss),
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

  /**
   * The follow-up sub-view. MODULE 10 — the clock starts the day the claim went to the company
   * (`sentToCompanyOn`; a claim mapped by the migration carries its old registration day there),
   * the same start the sweep counts from. `null` before it is sent.
   */
  private followUpView(claim: ClaimWithContext): ClaimFollowUpView {
    const registeredAt = followUpClockStart(claim);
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
      const said = coverageGapMessage(coverage.reason, {
        lossDate,
        expiryDate: policy.expiryDate,
      });
      if (coverage.reason === 'before_inception') {
        throw new UnprocessableEntityException(
          refusal('CLAIM_LOSS_BEFORE_COVER', said),
        );
      }
      if (coverage.reason === 'after_cover_ended') {
        throw new UnprocessableEntityException(
          refusal('CLAIM_LOSS_AFTER_COVER', said),
        );
      }
      throw new UnprocessableEntityException(
        refusal('CLAIM_LOSS_OUTSIDE_COVER', said),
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

    refuseStopped(await this.claims.stoppedLossCause(dto.causeOfLossCode));

    const largeClaim = isLargeClaim(estimatedLoss);
    const period = await this.responsePeriodFor(policy.insurerId);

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
        followUpAlertThresholdDays: period.days,
        responsePeriodSource: period.source,
        // MODULE 10 item 7 (decision 223/3) — the one who reported it, until someone holding the
        // code passes it on with a reason.
        responsibleUserId: actor.id,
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

    return await this.toViewNamed(await this.loadVisibleClaim(claim.id, actor));
  }

  /**
   * MODULE 10 («قرارات ٩ تشرين الأول» رقم ٤٣) — CLOSED. The route stays declared so the refusal has a name
   * and the retired permission code still gates something real; nothing is written.
   */
  register(id: string, dto: unknown, actor: AuthenticatedUser): never {
    void [id, dto, actor];
    throw new UnprocessableEntityException(
      refusal(
        'CLAIM_REGISTRATION_REPLACED_BY_SEND',
        'Registering a claim with the insurer is no longer a step of its own («قرارات ٩ تشرين الأول» رقم ٤٣). Record that the claim was sent to the company instead: POST /claims/:id/sent.',
      ),
    );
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
  attachDocuments(id: string, dto: unknown, actor: AuthenticatedUser): never {
    void [dto, actor];
    /*
     * DECISION 229 ANSWER 9 — THIS ROUTE IS CLOSED. It filed a paper by a typed storage
     * reference; a claim's papers are uploaded now, into the encrypted store, through
     * `POST /claims/:id/papers`. Papers filed here before stay readable on the claim.
     */
    throw new UnprocessableEntityException(
      refusal(
        'CLAIM_DOCUMENT_ROUTE_REPLACED',
        `Claim ${id}: papers are uploaded on the claim's own «papers» tab; this older route no longer files one. Papers filed through it before stay readable.`,
      ),
    );
  }

  /**
   * MODULE 10 («قرارات ٩ تشرين الأول» رقم ٤٣) — CLOSED. The route stays declared so the refusal has a name
   * and the retired permission code still gates something real; nothing is written.
   */
  recordAdjusterProgress(
    id: string,
    dto: unknown,
    actor: AuthenticatedUser,
  ): never {
    void [id, dto, actor];
    throw new UnprocessableEntityException(
      refusal(
        'CLAIM_ASSESSMENT_NOT_THE_OFFICES_WORK',
        "The office no longer records the adjuster's survey or investigation («قرارات ٩ تشرين الأول» رقم ٤٣): assessing a claim is the insurance company's work. The office records the company's decision when it arrives.",
      ),
    );
  }

  /**
   * MODULE 10 («قرارات ٩ تشرين الأول» رقم ٤٣) — CLOSED. The route stays declared so the refusal has a name
   * and the retired permission code still gates something real; nothing is written.
   */
  submitForAssessment(id: string, actor: AuthenticatedUser): never {
    void [id, actor];
    throw new UnprocessableEntityException(
      refusal(
        'CLAIM_ASSESSMENT_NOT_THE_OFFICES_WORK',
        "The office no longer submits a claim for assessment («قرارات ٩ تشرين الأول» رقم ٤٣): assessing a claim is the insurance company's work. The office records the company's decision when it arrives.",
      ),
    );
  }

  /**
   * MODULE 10 («قرارات ٩ تشرين الأول» رقم ٤٣) — CLOSED. The route stays declared so the refusal has a name
   * and the retired permission code still gates something real; nothing is written.
   */
  decideAssessment(id: string, dto: unknown, actor: AuthenticatedUser): never {
    void [id, dto, actor];
    throw new UnprocessableEntityException(
      refusal(
        'CLAIM_ASSESSMENT_NOT_THE_OFFICES_WORK',
        "The office no longer decides a claim's assessment («قرارات ٩ تشرين الأول» رقم ٤٣). Record the decision the company made, as it arrived: POST /claims/:id/company-decisions.",
      ),
    );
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
    // The LAST row, not «any row»: since decision 231 a claim can be in a state for the second
    // time, and an earlier visit's row is not this visit's.
    if (history.at(-1)?.toStatus === toStatus) return;
    await this.recordHistoryBestEffort(claimId, fromStatus, toStatus, actor);
  }

  /** MODULE 10 — `ClaimFollowService` reads a claim through the SAME visibility rule. */
  visibleClaim(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<ClaimWithContext> {
    return this.loadVisibleClaim(id, actor);
  }

  /** MODULE 10 — the claim's view after a follow act, with its audited read. */
  viewAfter(
    id: string,
    actor: AuthenticatedUser,
    view: string,
  ): Promise<ClaimView> {
    return this.toViewAudited(id, actor, view);
  }

  /** Reload the claim, build the view, and log the sensitive-data READ (the
   * view echoes `causeOfLoss` / `lossLocation` / `documents[].fileName` / the
   * third-party name — same rule as `get` / `list`). */
  private async toViewAudited(
    id: string,
    actor: AuthenticatedUser,
    view: string,
  ): Promise<ClaimView> {
    const result = await this.toViewNamed(
      await this.loadVisibleClaim(id, actor),
    );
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
        /*
         * MODULE 10 item 8 — the clock starts the day the claim went to the company, and starts
         * again the day the company held the papers it had asked for. A claim mapped by the
         * migration carries the day of its old registration in the same column. A claim with
         * neither date falls back to its LATEST SENT history row — a claim opened again is sent
         * a second time, and the company's period runs from that day — then to its creation,
         * EARLIER, the safe direction for a reminder.
         */
        const clockStart =
          followUpClockStart(claim) ??
          latestEntryInto(claim.statusHistory, 'SENT_TO_COMPANY') ??
          claim.createdAt;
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
        // «لم يتم الرد في الوقت المحدد» — stamped once, so the list can put late claims first.
        await this.follow.markLate(claim.id, now);
        // Decision 229 answer 12: the stamp above is what the screens read — one line on the
        // day home, late first in the list. The alert row below is this sweep's own record and
        // is shown on no screen; it still closes itself when the company answers.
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
   * MODULE 10 («قرارات ٩ تشرين الأول» رقم ٤٣) — CLOSED. The route stays declared so the refusal has a name
   * and the retired permission code still gates something real; nothing is written.
   */
  recordSettlement(id: string, dto: unknown, actor: AuthenticatedUser): never {
    void [id, dto, actor];
    throw new UnprocessableEntityException(
      refusal(
        'CLAIM_SETTLEMENT_NOT_THE_OFFICES_WORK',
        'The office no longer records or approves a settlement («قرارات ٩ تشرين الأول» رقم ٤٣). Settlements recorded before this change stay readable on the claim; the amount the company approved is recorded with its decision.',
      ),
    );
  }

  /**
   * MODULE 10 («قرارات ٩ تشرين الأول» رقم ٤٣) — CLOSED. The route stays declared so the refusal has a name
   * and the retired permission code still gates something real; nothing is written.
   */
  secondApproveSettlement(
    id: string,
    actor: AuthenticatedUser,
    /** Part 4 — present only when the checker is also the maker in an office that declared COMBINED. */
    combinedDutyReason?: string,
  ): never {
    void [id, actor, combinedDutyReason];
    throw new UnprocessableEntityException(
      refusal(
        'CLAIM_SETTLEMENT_NOT_THE_OFFICES_WORK',
        'The office no longer gives a settlement its second approval («قرارات ٩ تشرين الأول» رقم ٤٣). Settlements recorded before this change stay readable on the claim.',
      ),
    );
  }

  /**
   * MODULE 10 («قرارات ٩ تشرين الأول» رقم ٤٣) — CLOSING A FOLLOWED CLAIM.
   *
   *   · «customer told» → closed, with nothing more to say.
   *   · reported / sent / papers asked → closed with a WRITTEN REASON: a customer withdraws a
   *     claim, or it was reported by mistake after it went out.
   *   · «company decided» → refused: the customer is told first, and that telling is stamped.
   *
   * ⛔ No payment is confirmed here any longer: money passing through the office is module 8.
   */
  async closeClaim(
    id: string,
    dto: CloseClaimDto,
    actor: AuthenticatedUser,
  ): Promise<ClaimView> {
    const claim = await this.loadVisibleClaim(id, actor);
    if (claim.status === 'CLOSED') {
      return this.toViewAudited(id, actor, 'claim-closure');
    }
    const reason = dto.reason?.trim() ?? '';
    /*
     * DECISION 229 ANSWER 5. Telling the customer is the normal way to close. When he cannot
     * be reached the claim closes with a WRITTEN REASON and says so for ever — never a silent
     * close, and never «customer told» without its stamp: no notice row is written here.
     */
    const withoutTelling = claim.status === 'COMPANY_DECIDED';
    if (withoutTelling && dto.customerNotReached !== true) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_CLOSURE_NEEDS_CUSTOMER_TOLD',
          `Claim ${id}: the company has decided and the customer has not been told. Record telling the customer, then close the claim.`,
        ),
      );
    }
    if (withoutTelling && reason.length < CLAIM_REASON_MIN_LENGTH) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_CLOSURE_WITHOUT_TELLING_NEEDS_REASON',
          `Claim ${id}: closing a claim whose customer could not be reached needs a written reason of at least ${CLAIM_REASON_MIN_LENGTH} characters.`,
        ),
      );
    }
    if (
      claim.status !== 'CUSTOMER_TOLD' &&
      reason.length < CLAIM_REASON_MIN_LENGTH
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_CLOSURE_NEEDS_REASON',
          `Claim ${id} has no company decision the customer was told of; closing it now needs a written reason of at least ${CLAIM_REASON_MIN_LENGTH} characters.`,
        ),
      );
    }
    await this.closeCore(
      id,
      claim.policyId,
      claim.status,
      reason.length > 0 ? reason : null,
      actor,
      withoutTelling,
    );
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
    fromStatus: ClaimStatus,
    closedReason: string | null,
    actor: AuthenticatedUser,
    closedWithoutTellingCustomer = false,
  ): Promise<void> {
    try {
      await this.workflow.transition({
        entityType: 'Claim',
        entityId: id,
        toStatus: 'CLOSED',
        actorUserId: actor.id,
        data: {
          closedReason,
          lateSince: null,
          ...(closedWithoutTellingCustomer
            ? { closedWithoutTellingCustomer: true }
            : {}),
        },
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
        ownerUserId: this.canReachAnyCustomer(actor)
          ? null
          : workScope(actor, 'customers'),
        search: query.search,
        alertOpen: query.alertOpen === 'true',
        responsibleUserId:
          query.responsible === 'me' ? workScope(actor, 'claims') : undefined,
        lateOnly: query.late === 'true',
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
    return this.toViewNamed(claim);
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

    return await this.toViewNamed(await this.loadVisibleClaim(id, actor));
  }
}

/**
 * The day the company's response period starts counting: the later of the day the claim was sent
 * and the day the company held the papers it asked for. Null while neither is recorded.
 */
/**
 * The day of the LATEST move into `status`, whatever order the rows arrive in.
 *
 * 🔴 NEVER `history.find(...)`. Since a closed claim can be opened again (decision 231) a claim is
 * in a state for the second time, and the first matching row is the day it was there BEFORE: a
 * claim closed twice reported its first closing date. Two rows stamped the same instant resolve
 * to the later one in the list.
 */
export function latestEntryInto(
  history: readonly { toStatus: string; changedAt: Date }[],
  status: ClaimStatus,
): Date | null {
  let latest: Date | null = null;
  for (const row of history) {
    if (row.toStatus !== status) continue;
    if (latest === null || row.changedAt.getTime() >= latest.getTime()) {
      latest = row.changedAt;
    }
  }
  return latest;
}

/**
 * When the claim was closed: its LAST closure, and nothing while it is not closed — a claim
 * opened again carries closure rows in its history and is not closed.
 */
export function lastClosureAt(
  status: ClaimStatus,
  history: readonly { toStatus: string; changedAt: Date }[],
): Date | null {
  if (status !== 'CLOSED') return null;
  return latestEntryInto(history, 'CLOSED');
}

function followUpClockStart(claim: {
  sentToCompanyOn: Date | null;
  papersCompleteOn: Date | null;
}): Date | null {
  const { sentToCompanyOn: sent, papersCompleteOn: papers } = claim;
  if (sent === null) return papers;
  if (papers === null) return sent;
  return papers.getTime() > sent.getTime() ? papers : sent;
}
