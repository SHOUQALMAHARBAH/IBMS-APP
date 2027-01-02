import { workScope } from '../../common/work-cover';
import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
  Optional,
} from '@nestjs/common';
import { Prisma } from '@ibms/db';
import { pageWindow, wholeSet, type Paginated } from '../../common/pagination';
import {
  combinedDutyActView,
  type CombinedDutyActView,
} from '../../common/duty-segregation.view';
import {
  fileKindOf,
  type Customer,
  type Policy,
  type PolicyStatus,
} from '@ibms/db';
import {
  PolicyRepository,
  type PolicyDocumentInput,
  type PolicyWithContext,
} from '../../repositories/policy.repository';
import { OpportunityRepository } from '../../repositories/opportunity.repository';
import { RecommendationRepository } from '../../repositories/recommendation.repository';
import { ClientDecisionRepository } from '../../repositories/client-decision.repository';
import {
  encodeMissingFields,
  missingFileFields,
} from '../customer/customer-completeness.config';
import { CustomerRepository } from '../../repositories/customer.repository';
import { ScreeningOperationGateService } from '../customer/screening-operation-gate.service';
import { LicenseGateService } from '../compliance-risk/license-gate.service';
import { PaperService } from '../paper/paper.service';
import { AuditService } from '../audit/audit.service';
import { WorkflowTransitionService } from '../workflow/workflow-transition.service';
import {
  canReadAllPolicyOwners,
  isHeldBy,
} from '../../common/rbac-visibility.util';
import {
  PICKER_MAX_RESULTS,
  POLICY_SEARCH_OFFICE_WIDE_CODES,
} from '../../common/picker-search.config';
import type { SearchPoliciesDto } from '../../common/picker-search.dto';
import {
  compareMoney,
  formatMoney,
  quantizeMoney,
} from '../../common/money.util';
import {
  assertDiscardWon,
  assertDiscardable,
  discardView,
  type DiscardView,
} from '../../common/discard.util';
import { DiscardDto } from '../../common/dto/discard.dto';
import {
  PLACEMENT_DECISION,
  assertCoverageFigures,
  parseCalendarDate,
  policyDocumentAuditSnapshot,
  policyIssuanceAuditSnapshot,
  policyPlacementAuditSnapshot,
  policyScheduleAuditSnapshot,
  premiumVariance,
} from './policy.config';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { PlacePolicyDto } from './dto/place-policy.dto';
import type {
  CorrectIssuedCoverDto,
  RecordPolicyIssuanceDto,
} from './dto/record-policy-issuance.dto';
import type { AttachPolicyDocumentsDto } from './dto/attach-policy-documents.dto';
import type { ListPoliciesQueryDto } from './dto/list-policies-query.dto';
import { assertWithinRoleScope } from '../../common/role-scope';
import { insurerIdentity } from '../../repositories/insurer-identity';
import { InsuranceLineRepository } from '../../repositories/insurance-line.repository';
import { insuranceLineNameAr } from '../../repositories/insurance-line-names';
import { UserRepository } from '../../repositories/user.repository';
import { BranchStampService } from '../../common/branch-stamp.service';
import { refusal } from '../../common/domain-refusal-codes';
import {
  PolicyContractService,
  type IssuanceCheckView,
  type IssuanceFacts,
  type IssuanceListsView,
  type PolicyContractView,
} from './policy-contract.service';
import {
  extensionWord,
  perilWord,
  scheduleInWords,
  scheduleInForce,
  sumInsuredWord,
} from './policy-content.config';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';

interface PolicyScheduleView {
  id: string;
  effectiveFrom: Date;
  effectiveTo: Date | null;
  limits: Prisma.JsonValue;
  sumsInsured: Prisma.JsonValue;
  namedPerils: string[];
  extensions: string[];
  sourceEndorsementId: string | null;
  /** Module 7 item 11 — art. 8: these are the terms that count today. */
  inForceToday: boolean;
  createdAt: Date;
}

interface PolicyDocumentView {
  id: string;
  category: string;
  classification: string;
  fileName: string;
  storageRef: string;
  versionNumber: number;
  previousVersionId: string | null;
  uploadedByUserId: string;
  createdAt: Date;
}

/** Process 20 — the maker/checker quality-control check, or null. `checklist`
 * is the structured field-by-field comparison (returned to authorised
 * `policy.read` readers — coverage data, not logged). */
interface PolicyCheckingView {
  placedByUserId: string;
  checkedByUserId: string | null;
  /**
   * The checker's DISPLAY name, resolved through `displayNameForUserId` — never `User.fullName`
   * (OWNER DECISION 48: a register resolves through the HR record when one is linked).
   *
   * OWNER DECISION 153 §٢ ROW ٧, as amended by DECISION 157 table أ: the policy's checking line
   * reads «دقّقها: {name} في {date}». It printed `checkedByUserId` — a 36-character internal id,
   * on a line a placement officer reads — and 153 §٦ criterion 4 says the internal number is not
   * displayed. A screen cannot resolve a name the wire does not carry, so the name travels WITH
   * the record rather than being fetched by a second call, which would need a permission this
   * reader may not hold.
   *
   * `null` while nobody has checked, and `null` too if the account is gone; the screen renders
   * this line only when `checkedAt` is set.
   */
  checkedByName: string | null;
  checkedAt: Date | null;
  discrepancyFound: boolean;
  discrepancyDetail: string | null;
  discrepancyLoggedAsPiRiskEvent: boolean;
  complianceOverrideByUserId: string | null;
  checklist: Prisma.JsonValue;
  /**
   * Set when ONE person both placed and checked this policy, in an office that declared COMBINED
   * duty segregation and stated why.
   *
   * `null` on every ordinary two-person check, which is nearly all of them. Here rather than only in
   * the report at `/internal-controls` because a reader of the policy would otherwise see
   * `placedByUserId` and `checkedByUserId` and have no way to know they are the same person without
   * going to look them up — Part 4 step 5.
   */
  combinedDutyAct: CombinedDutyActView | null;
  createdAt: Date;
}

/** Process 21 — the one delivery record, or null. */
interface PolicyDeliveryView {
  deliveredAt: Date;
  method: string;
  recipient: string;
  receiptAcknowledgedAt: Date | null;
}

/** A policy as the API returns it. `premiumVariance` is the signed
 * issued-minus-requested delta (null until issued); `issuanceComplete` is
 * true once the policy has moved past `PLACEMENT_CONFIRMED` and carries at
 * least one coverage schedule. */
export interface PolicyView {
  /** Module 19 — the company's own row, when it issued this policy through the portal. */
  gatePolicyId: string | null;
  /**
   * 🔴 OWNER DECISION 124 / 173 ROW 23 — «فرع المكتب عند الإصدار: {الاسم}».
   *
   * The branch this record was issued from, BY NAME. ⛔ Never the id: decision 182's content rule
   * forbids an internal id on a broker's screen, and `branchId` on the row is the join, not the
   * label.
   *
   * ⚠️ NULL IS THE UNIVERSAL ANSWER TODAY — measured, 0 of 41 employees carry a branch, so all 197
   * existing records and every new one are stamped absent. The screen renders «غير مسجَّل» rather
   * than hiding the row, which is her criterion 3's «يُسجَّل ناقصاً صريحاً»: a hidden row lets a
   * reader conclude the branch was never asked for.
   */
  /** `name` nullable since decision 151/3 — an office's branch may carry an Arabic name and
   *  no English one. The screen picks by LANGUAGE, so it already handles an absent half. */
  issuedFromBranch: { name: string | null; nameAr: string | null } | null;
  /** Decision 128 — issued while the office's licence renewal was under study. */
  issuedUnderRenewalStudy: boolean;
  id: string;
  /** Empty on a policy brought in from before the system. */
  opportunityId: string | null;
  /** Decision 213/2 — held before the system; its cover is typed once, from its own paper. */
  broughtIn: { coverWritten: boolean } | null;
  customerId: string;
  /** Identity only. The book-wide list must name the client each policy
   * belongs to; `customerId` alone cannot. */
  customer: { id: string; legalName: string } | null;
  insurerId: string;
  insurer: { id: string; name: string; nameAr: string | null } | null;
  policyNumber: string | null;
  insuranceLine: string;
  /** §P4 — the line's Arabic name, or null when none is known. Sent with the record because the
   *  catalogue route is gated on five codes and `policy.read` is not one of them. */
  insuranceLineAr: string | null;
  status: PolicyStatus;
  inceptionDate: Date | null;
  expiryDate: Date | null;
  requestedPremium: string;
  issuedPremium: string | null;
  premiumVariance: string | null;
  currency: string;
  placedByUserId: string | null;
  issuedByUserId: string | null;
  schedules: PolicyScheduleView[];
  documents: PolicyDocumentView[];
  checking: PolicyCheckingView | null;
  delivery: PolicyDeliveryView | null;
  issuanceComplete: boolean;
  /** Process 20 — the check has been recorded AND the policy has settled to
   * `VERIFIED` or `DISCREPANCY`. */
  checkingComplete: boolean;
  /** Process 21 — the client has acknowledged receipt of the delivery
   * (`DeliveryRecord.receiptAcknowledgedAt` is set). The authoritative
   * "client confirmed" signal; the best-effort `DELIVERED → ACTIVE` advance
   * may still be catching up, so `status` is not necessarily `ACTIVE` yet. */
  deliveryComplete: boolean;
  createdAt: Date;
  updatedAt: Date;
  /**
   * Set once this record was withdrawn as raised in error — null on every live one. Carries the actor, the
   * timestamp and the mandatory reason, because a record that vanished and a record marked withdrawn tell a
   * reader two different things and only one of them is true here.
   */
  discard: DiscardView | null;
}

/**
 * The coverage the client AGREED to, as the accepted quotation recorded it — the policy quality
 * check's prefill source (message 60 §1).
 *
 * ONE field, because `Quotation` carries one of the four dimensions the check compares. Measured
 * over `schema.prisma`: `sumsInsured`, `namedPerils` and `extensions` are columns on
 * `PolicySchedule` and on NO other model, so there is nothing anywhere to prefill them from. The
 * form says so rather than leaving three empty columns that read like a loading failure, and
 * `scripts/measurements/policy-check-form-population.ts` fails loudly the day a column is added.
 *
 * ⚠️ `limits` is NULL on 225 of 225 quotations on the dev database — the capture DTO accepts it and
 * the demo seed never fills it. So this prefills nothing on today's data and does prefill for an
 * office that records quoted limits. Both halves are measured on every run of that script; neither
 * is a reason to drop the field, and the first is a reason not to claim the prefill is doing work.
 */
export interface AcceptedCoverageView {
  limits: Prisma.JsonValue;
  /**
   * 🔴 WALK FINDING C5 — the agreed Sum Insured, from the accepted programme's own lines.
   *
   * ⚠️ The paragraph above said there was «nothing anywhere to prefill them from». That was a
   * search for a column NAMED `sumsInsured`, and it was right about that: the figure is
   * `InsuranceProgramLine.sumInsuredBasis`. A true measurement with a wrong conclusion — the
   * third of that shape in this message.
   *
   * ⚠️ AN ARRAY, because a programme has a line per cover, and ⛔ a line with no basis is
   * absent rather than zero: the form prefills from this, and «nothing agreed» must not arrive
   * looking like «agreed to be nil».
   */
  sumsInsuredBasis: string[];
  /**
   * 🔴 OWNER DECISION 175 + MODULE 6 ITEM 8 — what the accepted QUOTATION carried: each sum
   * insured with the word for what it is a sum of, and the named perils and extensions AS WORDS.
   * The quotation stores codes; the check's form is filled with what a person reads, so the
   * words are resolved here, once, from the same lists the quotation was picked from.
   */
  quoted: {
    sumsInsured: { name: string; amount: string }[];
    namedPerils: string[];
    extensions: string[];
  };
}

/**
 * A policy as the DETAIL read returns it: everything {@link PolicyView} carries, plus the agreed
 * coverage figures.
 *
 * ⛔ A SEPARATE TYPE, and `toView` is untouched. `PolicyView` is produced by `presentMany` for the
 * book-wide paginated list, and `acceptedCoverage` needs a query per policy — so putting it on the
 * shared view would make every page of the policy list run one extra query a row to serve a form
 * that is not on that screen. The `deriveInvoiceView` ruling (message 57 §1) and
 * `findByIdWithNames` (message 53 §1) are the same decision twice; this is the third.
 *
 * ⚠️ `/policies/[id]` already DECLARED a `recommendation` field of its own, under a comment saying
 * "this detail read returns it and the list read does not". Measured: `GET /policies/:id` has never
 * returned any such field, so that page's whole "Commercial Terms" block has been dead since it was
 * written — an interface that merely LACKS a field is not a type error, and one that declares a
 * field the server never sends is not either. Reported in the batch report; not repaired here,
 * because what to show on that screen is a decision and this is a form's prefill.
 */
export type PolicyDetailView = PolicyView & {
  acceptedCoverage: AcceptedCoverageView | null;
  /** Module 7 items 9, 10, 13 and 14. */
  contract: PolicyContractView;
};

const P2002 = 'P2002';
function isUniqueViolation(err: unknown): boolean {
  return (
    err instanceof Prisma.PrismaClientKnownRequestError && err.code === P2002
  );
}

/**
 * What the policy picker returns. FIVE fields, each earning its place.
 *
 * `policyNumber` is NULLABLE and that is a real state rather than a gap: a policy is placed before it
 * is issued, and the number arrives with issuance. Such a row is findable by its CUSTOMER's name, and
 * the screen states the number is not yet assigned rather than rendering an empty cell that reads like
 * a data fault — the same decision `/dashboards/policy` already took with `policyNumber ?? policyId`.
 *
 * The customer's name, the line and the status are what tell two policies apart; nothing else is here.
 */
export interface PolicyPickerResult {
  id: string;
  policyNumber: string | null;
  customerLegalName: string;
  insuranceLine: string;
  insuranceLineAr: string | null;
  status: PolicyStatus;
  /**
   * The cover's last day, as an ISO day — OWNER DECISION 209, Q9.
   *
   * ## ⚠️ WHY THIS SIXTH FIELD IS DELIBERATE AND WHAT IT COSTS
   *
   * `policy-search-narrowness.inventory.spec.ts` refused it first, and its reason is the one that
   * matters: since decision 197 the EXTERNAL_AUDITOR reaches this route on `workflow-history.read`
   * holding NEITHER `policy.read` NOR `document.read`, so this result is the WHOLE of what that
   * role may learn about a policy. Every addition here widens that.
   *
   * ⟶ Her ruling is the authorisation: «keep every issued policy including expired ones; show the
   *   status and the end date beside each». A claims officer opens this picker to find the policy
   *   a loss falls under, and whether the cover had ended is the question — ⚠️ one the STATUS
   *   alone cannot answer, because `EXPIRED` says that it ended and not when, and a loss on the
   *   last day of cover is covered.
   *
   * ⛔ AND THE AUDITOR'S WIDENING IS SMALL AND STATED: a status of `EXPIRED` already tells them
   * the cover ended; this adds the day. ⛔ A premium, a commission figure or an insurer still does
   * not belong here.
   */
  expiryDate: string | null;
}

/**
 * Process 18-19 — Policy Placement & Issuance (backlog Part C #18-19, Domain
 * B).
 *
 *  - `place` — create one `Policy` per Opportunity (`opportunityId @unique`)
 *    from a client-**accepted** recommendation. The authoritative precondition
 *    is a `ClientDecision` of `ACCEPT` (the Opportunity status can lag a #17
 *    best-effort route). Insurer / insurance line / requested premium /
 *    currency come from the accepted recommendation's current-version
 *    `Quotation`, not the request body; the caller sets the inception date.
 *    The row takes the schema `@default(PLACEMENT_CONFIRMED)` — no engine
 *    transition (initial creation, same as an Opportunity created at
 *    `NEEDS_CONFIRMED`). Gated FIRST on `LicenseGateService.assertMayPractise` (backlog
 *    Part C #51's "automatically block new business issuance once the
 *    license lapses") — see that method's own comment.
 *  - `recordIssuance` — record the insurer-issued policy: its number, the
 *    issued premium (from the premium invoice), an optional period
 *    correction, the opening `PolicySchedule`, and the issued `Document`
 *    rows. Moves the Policy `PLACEMENT_CONFIRMED -> ISSUED` through
 *    `WorkflowTransitionService.transition`, passing the issued scalars as
 *    its `data` so the status flip and the policyNumber / issuedPremium write
 *    are one atomic, engine-audited write. The schedule + documents are then
 *    created in one `$transaction`. A crash-recovery re-entry branch
 *    completes a partially-done issuance (status already `ISSUED`, no open
 *    schedule) without re-transitioning.
 *  - `attachDocuments` — add documents to the policy's electronic Insurance
 *    File (Part 4.2) at any lifecycle stage.
 *  - `list` / `get` — read. `list` takes AT MOST one of `opportunityId` /
 *    `customerId`; with neither it returns the book-wide list, filtered in
 *    the query to what the caller may see (the Policy Checking Officer's
 *    work surface — without it, the role whose whole job is Process 20 QC
 *    has no way to find a policy it was not handed the id for).
 *
 * `Policy` IS a `WorkflowTransitionService` entity — its `status` moves only
 * through the engine. `place` / `recordIssuance` are single-actor Placement
 * work with no maker/checker; the mandatory independent maker/checker check
 * is Process 20 (`PolicyCheckingService`, same module). Visibility mirrors
 * `RecommendationService` — a policy inherits its Customer's visibility — plus
 * a Policy Checking Officer reaches any policy (cross-book QC).
 */

/**
 * Does this actor search the OFFICE's policy book in the PICKER?
 *
 * ⛔ A free function over the declared set rather than a second `canReadAll…` in
 * `rbac-visibility.util.ts`: that file answers «may this actor READ this record», and this is a
 * narrower question about one picker's four columns. Folding them together would make the next
 * reader believe a claims officer may open any policy, which they may not.
 */
function holdsAnyPolicyPickerOfficeWideCode(actor: AuthenticatedUser): boolean {
  return POLICY_SEARCH_OFFICE_WIDE_CODES.some((code) =>
    actor.permissions.has(code),
  );
}

@Injectable()
export class PolicyService {
  private readonly logger = new Logger(PolicyService.name);

  /**
   * THE POLICY PICKER. `/documents` carries TWO required `policyId` fields, so without this that screen
   * cannot be used at all — the worst of the measured identifier defects.
   *
   * AUDITED, unlike the insurer and branch pickers, because the result NAMES CUSTOMERS. A row here is
   * the same kind of record the customer search writes: who went looking, with what term, and which
   * customers' policies came back. Nothing about a policy number is sensitive; the customer beside it
   * is, and the result carries both.
   *
   * The OWNER restriction is the same predicate the list uses, so the picker cannot show a policy the
   * list would hide. A search that discloses more than the screen it is a shortcut to is the defect
   * this whole family of routes has to avoid.
   */
  async searchForPicker(
    dto: SearchPoliciesDto,
    actor: AuthenticatedUser,
  ): Promise<PolicyPickerResult[]> {
    const rows = await this.policies.searchForPicker(
      dto.q,
      PICKER_MAX_RESULTS.policy,
      /*
       * 🔴 THE PICKER'S OWN VISIBILITY, NOT THE LIST'S — walk finding K2.
       *
       * ⚠️ `canReachAnyCustomer` reads `policy.all-owners.read` ALONE, and a CLAIMS_OFFICER holds
       * neither that nor a single customer — so this picker answered the empty set for every term
       * they could type, for ever. Measured 22 December: searching a live policy by number and by
       * its customer's name both returned «لا توجد وثيقة مطابقة».
       *
       * ⛔ AND THE LIST IS UNTOUCHED. `POLICY_SEARCH_OFFICE_WIDE_CODES` names the acts that are
       * office-wide BY NATURE and bounds the lift to the four columns this picker returns.
       */
      holdsAnyPolicyPickerOfficeWideCode(actor) ? undefined : actor.id,
    );

    await this.audit.record({
      userId: actor.id,
      action: 'READ',
      entityType: 'PolicySearch',
      // The actor, not a policy: this row is about a person SEARCHING and there is no single policy it
      // happened to. Same shape as the customer and employee searches.
      entityId: actor.id,
      afterValue: {
        term: dto.q,
        matchedPolicyIds: rows.map((r) => r.id),
        matchCount: rows.length,
        // A silently cut list reads as a complete answer — "these are the only three policies for this
        // customer" when there are forty.
        truncated: rows.length === PICKER_MAX_RESULTS.policy,
      },
      isSensitiveDataAccess: true,
    });

    return rows.map((r) => ({
      id: r.id,
      policyNumber: r.policyNumber,
      customerLegalName: r.customer.legalName,
      insuranceLine: r.insuranceLine,
      insuranceLineAr: insuranceLineNameAr(r),
      status: r.status,
      /*
       * 🔴 DECISION 209, Q9 — «keep every issued policy including expired ones; show the status
       * and the end date beside each».
       *
       * ⚠️ THE STATUS WAS ALREADY HERE AND THE PICKER NEVER SHOWED IT; the end date was not sent
       * at all. ⛔ The LIST is unchanged — her ruling keeps expired policies in it, which is what
       * a claims officer needs when a loss happened before a policy lapsed. What changes is that
       * a reader can now tell which is which without opening each one.
       *
       * ⚠️ AS AN ISO DAY, not a formatted one: `formatDate` is the web's own (decision 156), and
       * an api that formatted a date would be a second answer to how a date is written.
       */
      expiryDate: r.expiryDate ? r.expiryDate.toISOString().slice(0, 10) : null,
    }));
  }

  constructor(
    private readonly policies: PolicyRepository,
    private readonly opportunities: OpportunityRepository,
    private readonly recommendations: RecommendationRepository,
    private readonly clientDecisions: ClientDecisionRepository,
    private readonly customers: CustomerRepository,
    private readonly audit: AuditService,
    private readonly workflow: WorkflowTransitionService,
    // Module 0 item (h). A REPOSITORY across the module boundary — this codebase's one
    // established cross-module shape — for the line's own `category`, which the role-scope
    // decision needs and this module has no other way to know.
    private readonly lines: InsuranceLineRepository,
    private readonly licenseGate: LicenseGateService,
    // The checker's display name for the policy's checking line (DECISION 153 §٢ row ٧).
    // AuthModule already exports this repository and PolicyModule already imports AuthModule,
    // so this is one more constructor argument rather than a new module wire.
    private readonly users: UserRepository,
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
    @Optional() private readonly screeningGate?: ScreeningOperationGateService,
    @Optional() private readonly papers?: PaperService,
  ) {}

  /** Placement / Manager / Executive work the whole book; a Policy Checking
   * Officer must be able to reach any policy to perform Process 20 QC (a
   * cross-book control function, like Compliance for KYC). Sales sees only
   * policies on a Customer they own. */
  private canReachAnyCustomer(actor: AuthenticatedUser): boolean {
    return canReadAllPolicyOwners(actor);
  }

  /**
   * OWNER DECISION 208 RULING أ — an IMPORTED customer's file is complete before a policy is issued.
   *
   * Only an imported one: its file was accepted incomplete on that very condition. A customer taken
   * on in the office met the same question at the «اعرف عميلك» approval.
   */
  private async assertImportedFileIsComplete(
    customerId: string,
  ): Promise<void> {
    const customer = await this.customers.findById(customerId);
    if (customer?.source !== 'LEGACY_IMPORT') return;
    const missing = missingFileFields(
      customer,
      await this.customers.findUbosByCustomerId(customerId),
      await this.customers.paperKindsOf(customer),
    );
    if (missing.length === 0) return;
    throw new UnprocessableEntityException(
      refusal(
        'POLICY_IMPORTED_FILE_INCOMPLETE',
        `Customer ${customerId} was imported and the file still lacks ${missing.map((m) => m.field).join(', ')}.`,
        { missing: encodeMissingFields(missing), kind: fileKindOf(customer) },
      ),
    );
  }

  /** Logged, not thrown — the real write already committed. */
  private async safeAudit(
    input: Parameters<AuditService['record']>[0],
  ): Promise<void> {
    try {
      await this.audit.record(input);
    } catch (err) {
      this.logger.error(
        `Policy audit record (${input.action} ${input.entityType} ${input.entityId}) failed after the operation already committed`,
        err as Error,
      );
    }
  }

  /** Returns the fetched `Customer` (rather than `void`) so a caller that
   * already needs the row — `getByIdWithCustomer()` below, for Part F
   * item #7's document generation — does not re-fetch it a second time
   * immediately after. The 3 pre-existing callers below this all ignore
   * the return value; none is affected by the widened signature. */
  private async assertCustomerVisible(
    customerId: string,
    actor: AuthenticatedUser,
  ): Promise<Customer> {
    const customer = await this.customers.findById(customerId);
    if (
      !customer ||
      (!this.canReachAnyCustomer(actor) && !isHeldBy(customer, actor))
    ) {
      throw new NotFoundException('Customer not found');
    }
    return customer;
  }

  /** Loads an Opportunity and enforces the caller's visibility on its
   * Customer; every failure mode collapses to one NotFoundException (no
   * existence oracle). */
  private async loadVisibleOpportunity(
    opportunityId: string,
    actor: AuthenticatedUser,
  ): Promise<{ id: string; customerId: string }> {
    const opportunity = await this.opportunities.findById(opportunityId);
    if (!opportunity) {
      throw new NotFoundException('Opportunity not found');
    }
    try {
      await this.assertCustomerVisible(opportunity.customerId, actor);
    } catch {
      throw new NotFoundException('Opportunity not found');
    }
    return { id: opportunity.id, customerId: opportunity.customerId };
  }

  /*
   * THE GATE MOVED, AND ITS THREE-ANSWER PROBLEM IS WHY.
   *
   * The old private `assertLicenseNotLapsed` lived here, with exactly ONE caller, computing its
   * own answer from `pickCurrentTerm` plus `isBrokerLicenseCurrentlyLapsed`. Meanwhile
   * `deriveLicenseStanding` — decision 71's six states, with `mayPractise` beside them — had ZERO
   * non-spec consumers, and `BrokerLicense.status` was a stored two-value third answer.
   *
   * The consequence was concrete: **a CBJ SUSPENSION blocked nothing.** The derivation knew about
   * it and the gate never asked.
   *
   * It is now `LicenseGateService.assertMayPractise`, a `@Global()` engine beside
   * `WorkflowTransitionService` and `DutySegregationService` — because six acts in five modules
   * must refuse, and five private copies would be five answers to one question. Both properties
   * the old version was careful about survive and are asserted in
   * `license-gate.inventory.spec.ts`: the LATEST term decides (not the one covering today — art.
   * 11 lets an office hold two), and it is a LIVE RECOMPUTE rather than a stored-flag read, so
   * the block is correct the instant `expiresAt` passes.
   */

  /** Loads a `Policy` (with its schedules / documents / checking / delivery
   * context) and enforces the caller's visibility on its Customer; every
   * failure mode collapses to one NotFoundException. Public so the
   * per-process sub-services (`PolicyCheckingService`, `PolicyDeliveryService`)
   * resolve visibility the exact same way. */
  async loadVisible(
    id: string,
    actor: AuthenticatedUser,
    label = 'Policy not found',
  ): Promise<PolicyWithContext> {
    const policy = await this.policies.findById(id);
    if (!policy) {
      throw new NotFoundException(label);
    }
    try {
      await this.assertCustomerVisible(policy.customerId, actor);
    } catch {
      throw new NotFoundException(label);
    }
    return policy;
  }

  /** Part F item #7 — the policy-schedule-summary document
   * (`PolicyScheduleSummaryDocumentService`) needs both the raw
   * `PolicyWithContext` (real `Prisma.Decimal`/schedule fields, not
   * `toView()`'s already-formatted display strings) AND the `Customer`
   * row (for `legalName` / `languagePreference`) behind the SAME
   * visibility check `loadVisible()` already enforces. A new sibling
   * method rather than widening `loadVisible()`'s own return shape —
   * that method has other callers (`get()`, `place()`,
   * `recordIssuance()`, `attachDocuments()`, plus the checking/delivery
   * sub-services) that only want the policy, not the customer. */
  async getByIdWithCustomer(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<{ policy: PolicyWithContext; customer: Customer }> {
    const label = 'Policy not found';
    const policy = await this.policies.findById(id);
    if (!policy) {
      throw new NotFoundException(label);
    }
    let customer: Customer;
    try {
      customer = await this.assertCustomerVisible(policy.customerId, actor);
    } catch {
      throw new NotFoundException(label);
    }
    return { policy, customer };
  }

  /**
   * One name read for a whole page, never one per row.
   *
   * `toView` stays SYNCHRONOUS and takes the map it needs. Making it `async` instead would have
   * turned `rows.map((r) => this.toView(r))` into an N+1 — a name query per policy on every list
   * — which is the shape `displayNamesForUserIds` exists to make unnecessary.
   */
  private async checkerNames(
    rows: PolicyWithContext[],
  ): Promise<Map<string, string>> {
    const ids = rows
      .map((r) => r.checking?.checkedByUserId)
      .filter((id): id is string => Boolean(id));
    if (ids.length === 0) return new Map();
    return this.users.displayNamesForUserIds([...new Set(ids)]);
  }

  /** One row, presented with its checker's name resolved. */
  private async present(policy: PolicyWithContext): Promise<PolicyView> {
    return this.toView(policy, await this.checkerNames([policy]));
  }

  /** Many rows, with ONE name read for all of them. */
  private async presentMany(rows: PolicyWithContext[]): Promise<PolicyView[]> {
    const names = await this.checkerNames(rows);
    return rows.map((r) => this.toView(r, names));
  }

  private toView(
    policy: PolicyWithContext,
    checkerNames: Map<string, string>,
  ): PolicyView {
    const inForce = scheduleInForce(policy.schedules, todayInJordan());
    return {
      id: policy.id,
      discard: discardView(policy),
      /*
       * 🔴 OWNER DECISION 124 / 173 ROW 23 — the stamp, BY NAME.
       *
       * ⛔ The relation, never `policy.branchId`: the screen prints a name and an id would be
       * decision 182's own forbidden case. `null` where no branch was stamped, which is every
       * record in the product today.
       */
      issuedFromBranch: policy.branch
        ? { name: policy.branch.name, nameAr: policy.branch.nameAr }
        : null,
      issuedUnderRenewalStudy: policy.issuedUnderStudyLicenseId !== null,
      opportunityId: policy.opportunityId,
      broughtIn:
        policy.source === 'BROUGHT_IN'
          ? { coverWritten: !awaitsItsCover(policy) }
          : null,
      customerId: policy.customerId,
      customer: policy.customer
        ? { id: policy.customer.id, legalName: policy.customer.legalName }
        : null,
      insurerId: policy.insurerId,
      insurer: policy.insurer === null ? null : insurerIdentity(policy.insurer),
      gatePolicyId: policy.gatePolicyId,
      policyNumber: policy.policyNumber,
      insuranceLine: policy.insuranceLine,
      insuranceLineAr: insuranceLineNameAr(policy),
      status: policy.status,
      inceptionDate: policy.inceptionDate,
      expiryDate: policy.expiryDate,
      requestedPremium: formatMoney(policy.requestedPremium),
      issuedPremium:
        policy.issuedPremium === null
          ? null
          : formatMoney(policy.issuedPremium),
      premiumVariance: premiumVariance(
        policy.requestedPremium,
        policy.issuedPremium,
      ),
      currency: policy.currency,
      placedByUserId: policy.placedByUserId,
      issuedByUserId: policy.issuedByUserId,
      schedules: policy.schedules.map((s) => ({
        id: s.id,
        effectiveFrom: s.effectiveFrom,
        effectiveTo: s.effectiveTo,
        limits: s.limits,
        sumsInsured: s.sumsInsured,
        namedPerils: s.namedPerils,
        extensions: s.extensions,
        sourceEndorsementId: s.sourceEndorsementId,
        inForceToday: s.id === inForce?.id,
        createdAt: s.createdAt,
      })),
      documents: policy.documents.map((d) => ({
        id: d.id,
        category: d.category,
        classification: d.classification,
        fileName: d.fileName,
        storageRef: d.storageRef,
        versionNumber: d.versionNumber,
        previousVersionId: d.previousVersionId,
        uploadedByUserId: d.uploadedByUserId,
        createdAt: d.createdAt,
      })),
      checking: policy.checking
        ? {
            placedByUserId: policy.checking.placedByUserId,
            checkedByUserId: policy.checking.checkedByUserId,
            checkedByName: policy.checking.checkedByUserId
              ? (checkerNames.get(policy.checking.checkedByUserId) ?? null)
              : null,
            checkedAt: policy.checking.checkedAt,
            discrepancyFound: policy.checking.discrepancyFound,
            discrepancyDetail: policy.checking.discrepancyDetail,
            discrepancyLoggedAsPiRiskEvent:
              policy.checking.discrepancyLoggedAsPiRiskEvent,
            complianceOverrideByUserId:
              policy.checking.complianceOverrideByUserId,
            checklist: policy.checking.checklistResult ?? null,
            // Part 4 step 5 — on the record, not only in a report.
            combinedDutyAct: combinedDutyActView(
              policy.checking.combinedDutyAct,
            ),
            createdAt: policy.checking.createdAt,
          }
        : null,
      delivery: policy.deliveryRecord
        ? {
            deliveredAt: policy.deliveryRecord.deliveredAt,
            method: policy.deliveryRecord.method,
            recipient: policy.deliveryRecord.recipient,
            receiptAcknowledgedAt: policy.deliveryRecord.receiptAcknowledgedAt,
          }
        : null,
      issuanceComplete:
        policy.status !== 'PLACEMENT_CONFIRMED' && policy.schedules.length > 0,
      checkingComplete:
        policy.checking !== null &&
        (policy.status === 'VERIFIED' || policy.status === 'DISCREPANCY'),
      deliveryComplete: policy.deliveryRecord?.receiptAcknowledgedAt != null,
      createdAt: policy.createdAt,
      updatedAt: policy.updatedAt,
    };
  }

  async place(
    dto: PlacePolicyDto,
    actor: AuthenticatedUser,
  ): Promise<PolicyView> {
    const stamp = await this.licenseGate.assertMayPractise(
      'PLACE_POLICY',
      async () => {
        // Art. 21/b/5 — LAZY, so the licence check keeps its documented place ahead of the
        // reads and costs no extra query unless the office actually has a partial suspension.
        const sent = await this.recommendations.findByOpportunityId(
          dto.opportunityId,
        );
        return sent?.recommendedQuotation.rfq ?? null;
      },
      undefined,
      undefined,
      {
        entity: 'Opportunity',
        entityId: dto.opportunityId,
        actorUserId: actor.id,
      },
    );

    const opportunity = await this.loadVisibleOpportunity(
      dto.opportunityId,
      actor,
    );

    const decision = await this.clientDecisions.findByOpportunityId(
      dto.opportunityId,
    );
    if (!decision || decision.decision !== PLACEMENT_DECISION) {
      throw new UnprocessableEntityException(
        refusal(
          'POLICY_NEEDS_AN_ACCEPT_DECISION',
          `Opportunity ${dto.opportunityId} has no ACCEPT client decision — a Policy is created once the client accepts the recommendation.`,
        ),
      );
    }

    const recommendation = await this.recommendations.findByOpportunityId(
      dto.opportunityId,
    );
    if (!recommendation || recommendation.sentToClientAt === null) {
      throw new UnprocessableEntityException(
        refusal(
          'POLICY_NEEDS_A_SENT_RECOMMENDATION',
          `Opportunity ${dto.opportunityId} has an ACCEPT decision but no sent recommendation to place.`,
        ),
      );
    }
    const quote = recommendation.recommendedQuotation;

    // The office must still deal with this insurer.
    //
    // Placement is where the decision bites: it is the moment the office commits
    // money and obligation. The shortlist guard stops a deactivated insurer being
    // taken to market at all, but an insurer can be deactivated AFTER it quoted and
    // after the client accepted — and placing business with a company the office
    // has decided to stop dealing with is exactly what deactivation exists to
    // prevent.
    //
    // Deliberately NOT applied to capturing the quotation itself: `quotation.
    // service.ts` documents that recording a premium an insurer actually sent is a
    // factual event, and refuses nothing for a late quote landing after the
    // business went elsewhere. A quote is a record of what was offered; a policy is
    // a commitment. Only the second one is blocked.
    // Read from the quote's own insurer rather than a second lookup. The
    // recommendation already loads it through `INSURER_IDENTITY_SELECT`, which
    // carries `isActive` now that the comparison needs it — so the placement guard
    // and the comparison marker resolve the same fact from the same definition
    // instead of two queries that could disagree.
    // `?.isActive === false`, not `!quote.insurer.isActive`: the first version read
    // through `!== null` and threw on an `undefined` insurer, which a unit mock
    // found immediately. Only an EXPLICIT false refuses — a missing insurer is a
    // different problem and the FK is what reports it, exactly as the removed
    // `isInsurerActive` returned `null` rather than `false` for that case.
    if (quote.insurer?.isActive === false) {
      throw new UnprocessableEntityException(
        refusal(
          'INSURER_IS_DEACTIVATED_FOR_PLACEMENT',
          `Cannot place a policy with a deactivated insurer (${quote.insurerId}). Reactivate it from the insurer screen if this placement should go ahead — existing policies, claims and invoices with them are unaffected either way.`,
        ),
      );
    }

    await this.assertImportedFileIsComplete(opportunity.customerId);

    const existing = await this.policies.findByOpportunityId(dto.opportunityId);
    if (existing) {
      throw new ConflictException(
        `Opportunity ${dto.opportunityId} already has a Policy (${existing.id}${
          existing.policyNumber ? `, ${existing.policyNumber}` : ''
        }).`,
      );
    }

    const inceptionDate = parseCalendarDate(dto.inceptionDate, 'inceptionDate');
    const expiryDate = dto.expiryDate
      ? parseCalendarDate(dto.expiryDate, 'expiryDate')
      : null;
    if (expiryDate && expiryDate.getTime() <= inceptionDate.getTime()) {
      throw new UnprocessableEntityException(
        refusal(
          'POLICY_EXPIRY_BEFORE_INCEPTION',
          'expiryDate must be after the inception date.',
        ),
      );
    }

    /*
     * MODULE 0 ITEM (h) — the role scope, on the line this policy inherits from its RFQ.
     *
     * Placement is where business becomes real, so this is the check that matters most; and it is
     * re-made here rather than trusted from the RFQ for the same reason the RFQ does not trust the
     * programme — a different person places it. Positioned AFTER the licence gate and the date
     * checks and BEFORE the write, so a scoped officer gets the scope refusal rather than a
     * duplicate-policy conflict that tells them nothing about why they cannot proceed.
     */
    const scopedLineId =
      quote.rfq.insuranceLineId ?? quote.rfq.officeInsuranceLineId ?? null;
    if (scopedLineId !== null) {
      const category = await this.lines.findCategory(
        quote.rfq.insuranceLineId,
        quote.rfq.officeInsuranceLineId,
      );
      if (category) {
        assertWithinRoleScope(
          actor,
          { category, lineId: scopedLineId },
          'place a policy',
        );
      }
    }

    let created: Policy;
    try {
      created = await this.policies.create({
        /*
         * 🔴 OWNER DECISION 124 — THE BRANCH THIS RECORD IS ISSUED FROM, stamped here and frozen by
         * `transaction_branch_stamp_is_frozen`. Owner decision 173 row 23 prints it.
         *
         * ⚠️ NULL IS A REAL AND CURRENTLY UNIVERSAL ANSWER: measured on dev, 0 of 41 employees
         * carry a branch. Her criterion 3 permits «يُرفَض أو يُسجَّل ناقصاً صريحاً» and refusing
         * would stop every issuance in the product, so it is recorded absent and the screen says so.
         * ⛔ And never a default — «ولا يُكتَب فرعٌ افتراضيٌّ من عندِ النظام».
         */
        branchId: await this.branchStamp.forActor(actor.id),
        opportunityId: dto.opportunityId,
        customerId: opportunity.customerId,
        insurerId: quote.insurerId,
        insuranceLine: quote.rfq.insuranceLine,
        // Inherited from the RFQ, not resolved from the string beside it.
        insuranceLineId: quote.rfq.insuranceLineId,
        officeInsuranceLineId: quote.rfq.officeInsuranceLineId,
        inceptionDate,
        expiryDate,
        // Module 19 — the customer agreed to an amendment after he chose: its price is the one placed.
        requestedPremium: quantizeMoney(
          (await this.recommendations.findAmendedQuotation(dto.opportunityId))
            ?.premium ?? quote.premium,
        ),
        currency: quote.currency,
        placedByUserId: actor.id,
        /* 🔴 OWNER DECISION 128 — THE STAMP, from the gate that just permitted this act.
           `null` on every ordinary issuance; the term's id only while the office is past its
           printed expiry with its renewal under study. Written AT CREATION and never derived
           later, because the new certificate arriving would otherwise un-stamp the gap. */
        issuedUnderStudyLicenseId: stamp.issuedUnderStudyLicenseId,
      });
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new ConflictException(
          `Opportunity ${dto.opportunityId} already has a Policy.`,
        );
      }
      throw err;
    }

    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'Policy',
      entityId: created.id,
      afterValue: policyPlacementAuditSnapshot(created),
    });

    return this.present(await this.loadVisible(created.id, actor));
  }

  /**
   * What must be true of a policy before it is issued, read the same way by the check the screen asks for
   * first and by the issuance itself.
   */
  private issuanceFacts(
    policy: PolicyWithContext,
    dto: RecordPolicyIssuanceDto,
  ): IssuanceFacts {
    const issuedPremium = quantizeMoney(dto.issuedPremium);
    if (issuedPremium.isNegative()) {
      throw new UnprocessableEntityException(
        refusal('POLICY_PREMIUM_NEGATIVE', 'issuedPremium cannot be negative.'),
      );
    }
    // Decision 126 and «قرارات ٩ تشرين الأول» رقم ٥ — ⛔ and no permission goes round it.
    if (issuedPremium.isZero()) {
      throw new UnprocessableEntityException(
        refusal(
          'POLICY_PREMIUM_ZERO',
          'A policy is not issued with a zero premium.',
        ),
      );
    }
    const inceptionDate = dto.inceptionDate
      ? parseCalendarDate(dto.inceptionDate, 'inceptionDate')
      : policy.inceptionDate;
    const expiryDate = dto.expiryDate
      ? parseCalendarDate(dto.expiryDate, 'expiryDate')
      : policy.expiryDate;
    // Item 9 — without a last day a policy never comes up for renewal.
    if (!inceptionDate || !expiryDate) {
      throw new UnprocessableEntityException(
        refusal(
          'POLICY_PERIOD_REQUIRED',
          'A policy is issued with its first and its last day.',
        ),
      );
    }
    if (expiryDate.getTime() <= inceptionDate.getTime()) {
      throw new UnprocessableEntityException(
        refusal(
          'POLICY_EXPIRY_BEFORE_INCEPTION',
          'The policy expiry date must be after its inception date.',
        ),
      );
    }
    return {
      policyNumber: dto.policyNumber,
      issuedPremium,
      inceptionDate,
      expiryDate,
    };
  }

  /** Decision 219 — «الرقم المرجعي للمنتج» for a policy's papers. Null where the office wrote none. */
  productReferenceOf(policy: PolicyWithContext): Promise<string | null> {
    return this.contracts.productReferenceOf(policy);
  }

  /** What the contract still lacks and which policies it resembles — before anything is written. */
  async checkIssuance(
    id: string,
    dto: RecordPolicyIssuanceDto,
    actor: AuthenticatedUser,
  ): Promise<IssuanceCheckView> {
    const policy = await this.loadVisible(id, actor);
    const facts = this.issuanceFacts(policy, dto);
    return this.contracts.check(
      policy,
      facts,
      await this.contracts.read(policy, dto.content, dto.parties),
      actor,
    );
  }

  /** The lists the issued side is chosen from, which are the quotation's own (item 14). */
  async issuanceLists(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<IssuanceListsView> {
    return this.contracts.lists(await this.loadVisible(id, actor));
  }

  /** What an issuance writes, read and judged before anything is written. */
  private async readIssuance(
    policy: PolicyWithContext,
    dto: RecordPolicyIssuanceDto,
    actor: AuthenticatedUser,
    /** The day the company stated, for a policy that came through its portal. */
    statedIssuedOn: Date | null,
  ) {
    const facts = this.issuanceFacts(policy, dto);

    const limits = assertCoverageFigures(
      dto.schedule.limits,
      'schedule.limits',
    );
    const sumsInsured = assertCoverageFigures(
      dto.schedule.sumsInsured,
      'schedule.sumsInsured',
    );
    const scheduleEffectiveFrom = dto.schedule.effectiveFrom
      ? parseCalendarDate(dto.schedule.effectiveFrom, 'schedule.effectiveFrom')
      : facts.inceptionDate;
    const coverage = scheduleInWords({ ...dto.schedule, sumsInsured });

    // Before the status moves: a policy that lacks something, or resembles another, says why first.
    const contract = await this.contracts.prepare(
      policy,
      facts,
      await this.contracts.read(policy, dto.content, dto.parties),
      { missing: dto.missingContentReason, similar: dto.similarPolicyReason },
      actor,
    );

    const documents: PolicyDocumentInput[] = dto.documents.map((d) => ({
      category: d.category,
      classification: d.classification,
      paperId: d.paperId,
      uploadedByUserId: actor.id,
    }));

    // Before the status moves: an issued policy whose paper is then refused is half an issuance.
    await this.papers?.assertUnfiled(
      documents.map((d) => d.paperId),
      actor.id,
    );
    // Module 9 — the commission is worked out at the rate in force on this day, whatever changes after it.
    const today = todayInJordan();
    const concludedOn = dto.content?.concludedOn
      ? parseCalendarDate(dto.content.concludedOn, 'content.concludedOn')
      : today;
    const issuedOn =
      statedIssuedOn ??
      (concludedOn.getTime() > today.getTime() ? today : concludedOn);
    return {
      facts: { ...facts, issuedOn },
      schedule: { effectiveFrom: scheduleEffectiveFrom, limits, ...coverage },
      contract,
      documents,
    };
  }

  /**
   * MODULE 19, PART 2 — a policy the company sent and the office returned, issued again. The corrected
   * version takes the place of the one before it, all of it or none, and only while the office has not
   * verified the policy: after that a change is an endorsement.
   */
  async receiveCorrection(
    id: string,
    dto: RecordPolicyIssuanceDto,
    actor: AuthenticatedUser,
    gatePolicyId: string,
    statedIssuedOn: Date,
  ): Promise<PolicyView> {
    const policy = await this.loadVisible(id, actor);
    const input = await this.readIssuance(policy, dto, actor, statedIssuedOn);
    const replaced = await this.policies.replaceIssuance(id, {
      ...input,
      gatePolicyId,
    });
    if (!replaced) {
      throw new ConflictException(
        refusal(
          'POLICY_ISSUANCE_NEEDS_CONFIRMED_PLACEMENT',
          `Policy ${id} can no longer take a corrected version.`,
        ),
      );
    }
    await this.safeAudit({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'Policy',
      entityId: id,
      afterValue: {
        ...policyIssuanceAuditSnapshot({
          policyNumber: input.facts.policyNumber,
          issuedPremium: input.facts.issuedPremium,
          issuedByUserId: actor.id,
          scheduleEffectiveFrom: input.schedule.effectiveFrom,
          documentCount: input.documents.length,
          declarations: input.contract.declarations,
        }),
        gatePolicyId,
      },
    });
    return this.present(await this.loadVisible(id, actor));
  }

  /**
   * The check found a difference and the insurer put its document right. Until this was recorded the
   * policy stood at «difference» for good: the check reads the cover that was issued, and nothing could
   * change it. One that came through the company's portal goes back to it instead.
   */
  async correctIssuedCover(
    id: string,
    dto: CorrectIssuedCoverDto,
    actor: AuthenticatedUser,
  ): Promise<PolicyView> {
    const policy = await this.loadVisible(id, actor);
    const before = policy.schedules.find((s) => s.effectiveTo === null);
    const firstTime = awaitsItsCover(policy);
    if ((policy.status !== 'DISCREPANCY' && !firstTime) || !before) {
      throw new ConflictException(
        refusal(
          'POLICY_CORRECTION_NEEDS_A_DIFFERENCE',
          `Policy ${id} is ${policy.status}; its cover is put right only after the check found a difference.`,
        ),
      );
    }
    if (policy.gatePolicyId !== null) {
      throw new ConflictException(
        refusal(
          'PORTAL_POLICY_IS_CORRECTED_BY_ITS_COMPANY',
          'The company issued this policy through its portal. Return it to the company with the reason.',
        ),
      );
    }
    const limits = assertCoverageFigures(
      dto.schedule.limits,
      'schedule.limits',
    );
    const sumsInsured = assertCoverageFigures(
      dto.schedule.sumsInsured,
      'schedule.sumsInsured',
    );
    const schedule = {
      limits,
      ...scheduleInWords({ ...dto.schedule, sumsInsured }),
    };
    const documents: PolicyDocumentInput[] = dto.documents.map((d) => ({
      category: d.category,
      classification: d.classification,
      paperId: d.paperId,
      uploadedByUserId: actor.id,
    }));
    await this.papers?.assertUnfiled(
      documents.map((d) => d.paperId),
      actor.id,
    );
    // «Checking» again: the answer on the screen was about the cover as it was. The cover, who wrote it and
    // the status are one fact. ⛔ Whoever wrote it is not the one who checks it (`PolicyCheckingService.check`).
    let filed: Awaited<ReturnType<PolicyRepository['correctIssuedCover']>> = [];
    const writtenBy = {
      coverCorrectedByUserId: actor.id,
      coverCorrectedAt: new Date(),
    };
    if (firstTime) {
      const written = await this.policies.writeCoverOfABroughtInPolicy(
        id,
        writtenBy,
        schedule,
        documents,
      );
      if (!written) {
        throw new ConflictException(
          refusal(
            'POLICY_CORRECTION_NEEDS_A_DIFFERENCE',
            `The cover of policy ${id} was written a moment ago.`,
          ),
        );
      }
      filed = written;
    } else
      await this.workflow.transition({
        entityType: 'Policy',
        entityId: id,
        toStatus: 'CHECKING_IN_PROGRESS',
        actorUserId: actor.id,
        data: writtenBy,
        inTransaction: async (tx) => {
          filed = await this.policies.correctIssuedCover(
            tx,
            id,
            schedule,
            documents,
          );
        },
      });
    await this.safeAudit({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'PolicySchedule',
      entityId: before.id,
      beforeValue: policyScheduleAuditSnapshot(before),
      afterValue: policyScheduleAuditSnapshot({
        ...before,
        ...schedule,
        limits: schedule.limits as Prisma.JsonObject,
        sumsInsured: schedule.sumsInsured as Prisma.JsonObject,
      }),
    });
    for (const doc of filed) {
      await this.safeAudit({
        userId: actor.id,
        action: 'CREATE',
        entityType: 'Document',
        entityId: doc.id,
        afterValue: policyDocumentAuditSnapshot(doc),
      });
    }
    return this.present(await this.loadVisible(id, actor));
  }

  /** `gatePolicyId` — this policy came from the company through the portal, and says so from then on. */
  async recordIssuance(
    id: string,
    dto: RecordPolicyIssuanceDto,
    actor: AuthenticatedUser,
    gatePolicyId?: string,
    statedIssuedOn: Date | null = null,
  ): Promise<PolicyView> {
    const policy = await this.loadVisible(id, actor);
    if (
      gatePolicyId === undefined &&
      policy.opportunityId !== null &&
      (await this.policies.arrivedFromTheCompany(policy.opportunityId))
    ) {
      throw new ConflictException(
        refusal(
          'POLICY_ARRIVED_FROM_THE_COMPANY',
          'The company sent this policy through the portal. Receive it instead of typing it.',
        ),
      );
    }
    const { facts, schedule, contract, documents } = await this.readIssuance(
      policy,
      dto,
      actor,
      statedIssuedOn,
    );
    const { issuedPremium } = facts;

    const hasOpenSchedule = policy.schedules.some(
      (s) => s.effectiveTo === null,
    );

    let resumed = false;
    if (policy.status === 'PLACEMENT_CONFIRMED') {
      // Normal path: flip the status and persist the issued scalars in one
      // atomic, engine-audited write. The engine's status-conditional
      // updateMany is the race gate — a concurrent issuance matches 0 rows
      // and gets a ConflictException (mapped to 409).
      const data: Record<string, unknown> = {
        ...facts,
        issuedByUserId: actor.id,
        ...(gatePolicyId ? { source: 'INSURER_PORTAL', gatePolicyId } : {}),
      };
      try {
        await this.workflow.transition({
          entityType: 'Policy',
          entityId: id,
          toStatus: 'ISSUED',
          actorUserId: actor.id,
          data,
        });
      } catch (err) {
        // `Policy_exact_duplicate` — the same policy issued twice at the same moment.
        if (isUniqueViolation(err)) {
          throw this.contracts.exactDuplicate(dto.policyNumber);
        }
        throw err;
      }
    } else if (
      policy.status === 'ISSUED' &&
      !hasOpenSchedule &&
      policy.policyNumber === dto.policyNumber &&
      policy.issuedPremium !== null &&
      compareMoney(policy.issuedPremium, issuedPremium) === 0
    ) {
      // Crash-recovery re-entry: a prior call flipped the status + persisted
      // (and TRANSITION-audited) the issued scalars, then the artefact
      // `$transaction` failed and rolled back entirely. Do NOT re-transition
      // and do NOT rewrite the issued scalars — only the missing schedule +
      // documents are created here, from THIS call's payload (there is no
      // half-written first attempt to reconcile against). The scalar match
      // (`policyNumber` + `compareMoney(issuedPremium)`) is what distinguishes
      // this legitimate resume from a fresh issuance attempt on an
      // already-issued policy (which falls through to the 422 below).
      resumed = true;
      this.logger.warn(
        `Policy ${id}: resuming a partially-completed issuance (status already ISSUED, no open schedule).`,
      );
    } else {
      throw new UnprocessableEntityException(
        refusal(
          'POLICY_ISSUANCE_NEEDS_CONFIRMED_PLACEMENT',
          `Policy ${id} is ${policy.status}; issuance is recorded once, from PLACEMENT_CONFIRMED.`,
        ),
      );
    }

    let artifacts: Awaited<
      ReturnType<PolicyRepository['createIssuanceArtifacts']>
    >;
    try {
      artifacts = await this.policies.createIssuanceArtifacts(
        id,
        schedule,
        documents,
        contract,
      );
    } catch (err) {
      if (isUniqueViolation(err)) {
        // The partial UNIQUE PolicySchedule_one_open_per_policy fired — a
        // concurrent issuance / re-entry already opened the schedule.
        throw new ConflictException(
          `Policy ${id} issuance artefacts were recorded concurrently.`,
        );
      }
      throw err;
    }

    if (!resumed) {
      // The issued Policy columns changed on this call — record the values the
      // engine's TRANSITION row (before/after `status`) does not capture. On a
      // resume nothing on the Policy row changed (the first attempt already
      // wrote + TRANSITION-audited the scalars), so no UPDATE row is emitted
      // and `issuedByUserId` here is always the actor who actually issued.
      await this.safeAudit({
        userId: actor.id,
        action: 'UPDATE',
        entityType: 'Policy',
        entityId: id,
        afterValue: policyIssuanceAuditSnapshot({
          policyNumber: dto.policyNumber,
          issuedPremium,
          issuedByUserId: actor.id,
          scheduleEffectiveFrom: schedule.effectiveFrom,
          documentCount: documents.length,
          declarations: contract.declarations,
        }),
      });
    }
    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'PolicySchedule',
      entityId: artifacts.schedule.id,
      afterValue: policyScheduleAuditSnapshot(artifacts.schedule),
    });
    for (const doc of artifacts.documents) {
      await this.safeAudit({
        userId: actor.id,
        action: 'CREATE',
        entityType: 'Document',
        entityId: doc.id,
        afterValue: policyDocumentAuditSnapshot(doc),
      });
    }

    // MODULE 15 item 7 — at issuance, is the customer's sanctions screening valid? It records
    // a warning with what was wrong and NEVER refuses the issuance.
    await this.screeningGate?.check({
      customerId: policy.customerId,
      operation: 'POLICY_ISSUANCE',
      entityType: 'Policy',
      entityId: id,
      actorUserId: actor.id,
      reason: dto.screeningWarningReason,
    });

    return this.present(await this.loadVisible(id, actor));
  }

  async attachDocuments(
    id: string,
    dto: AttachPolicyDocumentsDto,
    actor: AuthenticatedUser,
  ): Promise<PolicyView> {
    await this.loadVisible(id, actor);

    const inputs: PolicyDocumentInput[] = dto.documents.map((d) => ({
      category: d.category,
      classification: d.classification,
      paperId: d.paperId,
      uploadedByUserId: actor.id,
    }));
    const created = await this.policies.attachDocuments(id, inputs);

    for (const doc of created) {
      await this.safeAudit({
        userId: actor.id,
        action: 'CREATE',
        entityType: 'Document',
        entityId: doc.id,
        afterValue: policyDocumentAuditSnapshot(doc),
      });
    }

    return this.present(await this.loadVisible(id, actor));
  }

  async list(
    query: ListPoliciesQueryDto,
    actor: AuthenticatedUser,
  ): Promise<Paginated<PolicyView>> {
    const scopes = [query.opportunityId, query.customerId].filter(
      (v) => v != null,
    );
    if (scopes.length > 1) {
      throw new UnprocessableEntityException(
        refusal(
          'POLICY_FILTER_OPPORTUNITY_OR_CUSTOMER',
          'Provide at most one of opportunityId or customerId.',
        ),
      );
    }

    if (query.customerId) {
      await this.assertCustomerVisible(query.customerId, actor);
    }
    const narrowed =
      query.status !== undefined ||
      query.search !== undefined ||
      query.gap !== undefined ||
      query.page !== undefined;

    if (scopes.length === 0 || (query.customerId && narrowed)) {
      // The book-wide list: the Policy Checking Officer's work surface, and
      // the only route to a policy for a caller with no customer in hand.
      //
      // Visibility is the SAME rule the two scoped branches enforce via
      // `assertCustomerVisible`, expressed as a query filter instead of a
      // per-row check: a caller who works the whole book passes `null`,
      // everyone else is pinned to Customers they own. It has to be part of
      // the query — paginating a read that was filtered afterwards would
      // let the page size decide what the caller cannot see, which is exactly
      // the `DpoWorkspaceService` defect.
      const filter = {
        ownerUserId: this.canReachAnyCustomer(actor)
          ? null
          : workScope(actor, 'customers'),
        customerId: query.customerId,
        status: query.status,
        search: query.search,
        gap: query.gap,
      };
      const window = pageWindow(query.page, query.pageSize);
      const [rows, total] = await Promise.all([
        this.policies.findManyForActor(filter, window),
        this.policies.countForActor(filter),
      ]);
      return {
        items: await this.presentMany(rows),
        total,
        page: window.page,
        pageSize: window.pageSize,
      };
    }

    if (query.opportunityId) {
      await this.loadVisibleOpportunity(query.opportunityId, actor);
      const row = await this.policies.findByOpportunityId(query.opportunityId);
      // Same envelope as the book-wide branch, deliberately: one response
      // shape per endpoint means one client. These two scoped branches are
      // bounded by construction — at most one policy per opportunity, and one
      // customer's own policies — so they report everything they have and the
      // page control hides itself.
      return wholeSet(row ? await this.presentMany([row]) : []);
    }

    const rows = await this.policies.findManyByCustomerId(
      query.customerId as string,
    );
    return wholeSet(await this.presentMany(rows));
  }

  async get(id: string, actor: AuthenticatedUser): Promise<PolicyView> {
    return this.present(await this.loadVisible(id, actor));
  }

  /**
   * One policy, with the coverage the client agreed to — what `GET /policies/:id` answers.
   *
   * The extra read is ONE query on a single-row endpoint, and it is here rather than on the list
   * because the list is paginated and this would be a query a row. The visibility rule is
   * `loadVisible`'s, unchanged: the agreed figures are read only after the caller has been proven
   * entitled to the policy they belong to, and they are that policy's own commercial terms rather
   * than a route into the recommendation record — ⛔ no rationale, no conflict-of-interest
   * disclosure, no competing quotation, which is what `findAcceptedCoverageForOpportunity`'s narrow
   * `select` enforces structurally instead of by discipline.
   *
   * ⛔ The permission is `policy.read` and is NOT widened. `recommendation.read` is held by four
   * roles and POLICY_CHECKING_OFFICER — the one role whose entire job is this check — is not among
   * them, which is exactly why the figures travel WITH the policy instead of the screen fetching
   * them: a second call would 403 for the only reader who needs it. Owner decision 170's shape, and
   * its ruling 3 is why the field carries the figures the form displays and nothing beside them.
   */
  async getDetail(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<PolicyDetailView> {
    const policy = await this.loadVisible(id, actor);
    const [view, accepted, contract] = await Promise.all([
      this.present(policy),
      policy.opportunityId === null
        ? null
        : this.recommendations.findAcceptedCoverageForOpportunity(
            policy.opportunityId,
          ),
      this.contracts.view(id, actor),
    ]);
    return {
      ...view,
      contract,
      acceptedCoverage:
        accepted === null
          ? null
          : {
              limits: accepted.limits,
              sumsInsuredBasis: accepted.sumsInsuredBasis,
              quoted: quotedCoverageInWords(accepted),
            },
    };
  }
  /**
   * DISCARD — this policy was raised in error and never took effect.
   *
   * The record STAYS. It is marked discarded, carrying who withdrew it, when, and a mandatory reason, which
   * is the whole difference between this and a delete: somebody reading the file next year needs to see that
   * a policy was raised before the insurer issued it and withdrawn, not a gap where one used to be.
   *
   * Three properties are not decided here, deliberately:
   *  - WHETHER IT MAY BE DISCARDED is `assertDiscardable`, shared by all four entities, so the commitment
   *    rule and the reason's floor cannot drift between them.
   *  - THE PERMISSION is `@RequirePermissions('policy.discard')` on the route — one code, because
   *    `PermissionsGuard` ORs what it is given and a second code there would weaken rather than tighten it.
   *  - WHETHER IT MAY STILL ADVANCE afterwards is the engine's guard, not this method's problem.
   *
   * VISIBILITY comes from the same `loadVisible` every other read of this entity uses, so a discard reaches
   * exactly the records the caller could already see — a permission to discard is not a permission to
   * discover.
   */
  async discard(
    id: string,
    dto: DiscardDto,
    actor: AuthenticatedUser,
  ): Promise<PolicyView> {
    const row = await this.loadVisible(id, actor);
    assertDiscardable('Policy', id, row, dto.reason);

    const { discarded } = await this.policies.discard(id, {
      discardedByUserId: actor.id,
      discardedReason: dto.reason,
    });
    assertDiscardWon('Policy', id, discarded);

    await this.safeAudit({
      userId: actor.id,
      action: 'DISCARD',
      entityType: 'Policy',
      entityId: id,
      beforeValue: { status: row.status },
      afterValue: { discardedReason: dto.reason.trim() },
    });

    return this.present(await this.loadVisible(id, actor));
  }
}

function quotedCoverageInWords(accepted: {
  quotedSumsInsured?: Prisma.JsonValue;
  quotedNamedPerils?: string[];
  quotedExtensions?: string[];
}): AcceptedCoverageView['quoted'] {
  const sums = Array.isArray(accepted.quotedSumsInsured)
    ? accepted.quotedSumsInsured
    : [];
  return {
    sumsInsured: sums.flatMap((row) => {
      if (row === null || typeof row !== 'object' || Array.isArray(row))
        return [];
      const { code, amount } = row as { code?: unknown; amount?: unknown };
      return typeof code === 'string' && typeof amount === 'string'
        ? [{ name: sumInsuredWord(code), amount }]
        : [];
    }),
    namedPerils: (accepted.quotedNamedPerils ?? []).map(perilWord),
    extensions: (accepted.quotedExtensions ?? []).map(extensionWord),
  };
}

/** It came from the import file, which says nothing of the cover, and nobody has written it since. */
function awaitsItsCover(policy: PolicyWithContext): boolean {
  return (
    policy.source === 'BROUGHT_IN' &&
    policy.status === 'ACTIVE' &&
    policy.coverCorrectedAt === null &&
    policy.schedules.every((s) => s.sourceEndorsementId === null)
  );
}
