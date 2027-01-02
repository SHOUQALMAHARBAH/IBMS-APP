import type { TenantTransactionClient } from '../../prisma/tenant-scope.extension';
import { RFQ_PACKAGE_DATA_CATEGORIES } from './rfq-package.config';
import { WorkingCalendarService } from '../calendar/working-calendar.service';
import { businessDayOptionsFor } from '../calendar/working-calendar.config';
import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@ibms/db';
import type {
  Article15DPremiumAlert,
  CommunicationLog,
  InteractionChannel,
  OpportunityStatus,
  RfqArticle15DExemption,
} from '@ibms/db';
import {
  RfqRepository,
  type RfqCommunicationRow,
  type RfqInsurerWithInsurer,
  type RfqInsurerWithParents,
  type RfqListRow,
  type RfqWithSubmissions,
  type SelectableInsurer,
} from '../../repositories/rfq.repository';
import { pageWindow, wholeSet, type Paginated } from '../../common/pagination';
import { insurerIdentity } from '../../repositories/insurer-identity';
import { insuranceLineNameAr } from '../../repositories/insurance-line-names';
import { OpportunityRepository } from '../../repositories/opportunity.repository';
import { InsuranceProgramRepository } from '../../repositories/insurance-program.repository';
import { CustomerRepository } from '../../repositories/customer.repository';
import { AuditService } from '../audit/audit.service';
import { WorkflowTransitionService } from '../workflow/workflow-transition.service';
import { canReadAllCustomerFileOwners } from '../../common/rbac-visibility.util';
import { parseHistoricalInstant } from '../../common/historical-instant.util';
import {
  isFollowUpDue,
  OPPORTUNITY_NOT_OPEN_FOR_RFQ,
  RFQ_QUOTE_RESPONSE_SLA_WORKFLOW,
} from './rfq.config';
import { UserRepository } from '../../repositories/user.repository';
import { RenewalChainReader } from '../renewal/renewal-chain.reader';
import { SlaPolicyRepository } from '../../repositories/sla-policy.repository';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { CreateRfqDto } from './dto/create-rfq.dto';
import type { AddRfqInsurersDto } from './dto/add-rfq-insurers.dto';
import type { TransitionRfqInsurerDto } from './dto/transition-rfq-insurer.dto';
import type { LogRfqCommunicationDto } from './dto/log-rfq-communication.dto';
import type { AttachArticle15DEvidenceDto } from './dto/attach-article-15-d-evidence.dto';
import type { ListRfqsQueryDto } from './dto/list-rfqs-query.dto';
import { assertWithinRoleScope } from '../../common/role-scope';
import { staysFinished } from '../../repositories/filled-form.repository';
import { InsuranceLineRepository } from '../../repositories/insurance-line.repository';
import {
  CustomerFileAnchorService,
  type CustomerFileAnchor,
} from './customer-file-anchor.service';
import { LicenseGateService } from '../compliance-risk/license-gate.service';
import { exemptionLacksEvidence } from '../compliance-risk/article-15-d.config';
import type { IssuanceStamp } from '../compliance-risk/license-gate.service';
import { Article15DService } from '../compliance-risk/article-15-d.service';
import { PermissionsService } from '../rbac/services/permissions.service';
import type { Article15DOptions } from '../compliance-risk/article-15-d.service';
import type { Article15DOptionsQueryDto } from './dto/article-15-d-options-query.dto';
import { BranchStampService } from '../../common/branch-stamp.service';
import { refusal } from '../../common/domain-refusal-codes';
import { isReadyForRfq } from '../opportunity/opportunity.config';

/**
 * 🔴 THE INSURER'S NAME, RESOLVED BEFORE THE RFQ LEAVES THIS SERVICE — AND IT WAS A LIVE DEFECT.
 *
 * ## What was measured, on the owner's demo-path walk of 2026-11-17 (§W3)
 *
 * The submissions table on `/rfqs/[id]` showed **three rows with an empty insurer column**, while
 * the quotations block further down the same page named the same insurers. The cell reads
 * `submission.insurer.name`, and the web's `SelectableInsurer` type declares `{ id, name, nameAr,
 * … }`.
 *
 * ⟶ **The API side is the wrong one.** `INSURER_IDENTITY_SELECT` returns the RAW identity row —
 *   `legalName`, `legalNameAr`, and the `insuranceCompany` / `insurerMaster` sources behind them —
 *   and `insurerIdentity()` is what collapses those into the `{ name, nameAr }` pair the wire has
 *   always been documented to carry. `findSelectableInsurers` calls it, which is why the PICKER on
 *   `/rfqs/new` renders names correctly; the three RFQ reads did not, so the same web type met two
 *   different shapes and `.name` was `undefined`.
 *
 * ⚠️ `undefined` renders as NOTHING in React. The screen did not fail, it printed an empty cell —
 * the same silent shape as the `DocumentCategory` labels message 44 found, and for the same
 * reason: TypeScript believed a declared type that the runtime did not supply.
 *
 * ## Why it is resolved HERE and not in the repository
 *
 * `RfqWithSubmissions` is consumed INTERNALLY by the comparison and quotation services, which want
 * the identity row. Resolving in the repository would change what those callers see in order to
 * fix what the web sees. This is the wire boundary: the four methods that hand an RFQ to a
 * controller map through it, and nothing else does.
 *
 * ⛔ And the precedence is NOT re-implemented here. `insurerIdentity` picks ONE source (registered
 * company, then the global catalogue, then the office's own row) and reads BOTH names from it —
 * its own comment records the drift a per-field `??` caused once. One home, called.
 *
 * ⚠️ AND THESE TYPES ARE DELIBERATELY NOT GENERIC. The first version took
 * `<T extends { insurerSubmissions: … }>` and mapped `Omit` over `T` — which is more general and
 * cost the whole `apps/api` typecheck: `tsc` died with exit 134, `JavaScript heap out of memory`,
 * distributing that conditional across the Prisma payload types. Two concrete aliases compile in
 * seconds and say exactly the same thing about the only two shapes that exist.
 */
type ResolvedInsurer = ReturnType<typeof insurerIdentity>;

/** One submission as it leaves this service. */
export type RfqInsurerForWire = Omit<RfqInsurerWithInsurer, 'insurer'> & {
  insurer: ResolvedInsurer;
};

/**
 * An RFQ as it leaves this service: every submission's insurer resolved to its name pair, and
 * the insurance line carrying its own Arabic name.
 *
 * 🔴 `insuranceLineAr` IS SENT RATHER THAN LOOKED UP ON THE SCREEN, and the reason is a
 * permission the web cannot have: `GET /insurance-lines` is gated on five codes and `policy.read`
 * is not one of them, so two roles that may read these records could not resolve a line name.
 * See `insurance-line-names.ts` for the measurement. ⛔ Widening that gate was not the answer.
 */
export type RfqForWire = Omit<
  RfqWithSubmissions,
  | 'insurerSubmissions'
  | 'insuranceLine_managed'
  | 'officeInsuranceLine'
  | 'branch'
> & {
  insurerSubmissions: RfqInsurerForWire[];
  insuranceLineAr: string | null;
  /** The screen read this name and the record was sent as `branch`, so it always said «not recorded». */
  issuedFromBranch: { name: string | null; nameAr: string | null } | null;
  /** Decision 128 — issued while the office's licence renewal was under study. */
  issuedUnderRenewalStudy: boolean;
};

function rfqForWire(rfq: RfqWithSubmissions): RfqForWire {
  /*
   * ⛔ THE TWO JOINED ROWS ARE STRIPPED, NOT MERELY SUPPLEMENTED — and this batch's own new
   * assertion caught its author not doing it. Spreading `...rfq` put `insuranceLine_managed`
   * and `officeInsuranceLine` on the wire beside the resolved `insuranceLineAr`: two ways to
   * answer one question, which is the raw-join-as-payload shape that left the insurer column
   * blank in the first place.
   */
  const { insuranceLine_managed, officeInsuranceLine, branch, ...rest } = rfq;
  // `void` because this project's eslint has no `varsIgnorePattern`, so an `_`-prefixed binding
  // is still an unused variable. Naming them plainly and discarding them says what is happening
  // more clearly than a prefix convention the linter does not share.
  void insuranceLine_managed;
  void officeInsuranceLine;
  return {
    ...rest,
    insuranceLineAr: insuranceLineNameAr(rfq),
    issuedFromBranch: branch ?? null,
    issuedUnderRenewalStudy: rfq.issuedUnderStudyLicenseId !== null,
    /*
     * `s` is ANNOTATED, and it has to be: `RfqWithSubmissions` is an INTERSECTION of the plain
     * Prisma payload with `{ insurerSubmissions: RfqInsurerWithInsurer[] }`, so the inferred
     * element type is the plain row — which has `insurerId` and no `insurer` at all.
     */
    insurerSubmissions: rfq.insurerSubmissions.map(
      (s: RfqInsurerWithInsurer) => ({
        ...s,
        insurer: insurerIdentity(s.insurer),
      }),
    ),
  };
}

/**
 * A LIST ROW as it leaves this service — an RFQ on the wire, plus the customer it belongs to.
 *
 * 🔴 OWNER DECISION 150 RULING 1. A reader who opened `/rfqs` from the sidebar has no customer
 * in hand, so a row that does not name one is a row they cannot place.
 *
 * ⛔ `customer` is LIFTED out of `opportunity` rather than the join being spread onto the wire.
 * Message 45 §2's own new assertion caught `rfqForWire` doing exactly that with the two line
 * rows: a raw join beside a resolved field is two ways to answer one question, which is how the
 * insurer column came to be blank in the first place.
 */
export type RfqListRowForWire = RfqForWire & {
  customer: { id: string; legalName: string };
};

function rfqListRowForWire(row: RfqListRow): RfqListRowForWire {
  const { opportunity, ...rfq } = row;
  return { ...rfqForWire(rfq), customer: opportunity.customer };
}

/** Result of one follow-up sweep run — logged by the scheduler. Only
 * `candidates` and `due` are row counts; the tallies below are per-step and
 * **overlap** — one due row can bump `alerted` *and* `autoNoResponse`, or
 * `alerted` *and* `failed`, in the same iteration. `due` is not their sum.
 * `skippedQuoted` does NOT overlap the rest — such a row is dropped before
 * the threshold check, so it is not in `due`. */
export interface FollowUpScanResult {
  /** Open submissions (SENT / VIEWED) examined. */
  candidates: number;
  /** Of those, how many cleared the business-day threshold this run. */
  due: number;
  /** Of the due ones, how many this run newly stamped `followUpAlertSentAt`
   * (a concurrent sweep, or a prior alert-only run, may have stamped some
   * first — `stampFollowUpAlert` returns 0). */
  alerted: number;
  /** Of the due ones, how many this run moved SENT/VIEWED -> NO_RESPONSE
   * through the workflow engine. */
  autoNoResponse: number;
  /** Due rows whose NO_RESPONSE transition was a no-op because the insurer
   * responded concurrently (engine ConflictException / illegal-move 422) —
   * expected, not an error. */
  transitionSkipped: number;
  /**
   * OWNER DECISION 167/11 — candidates carrying NO send time, which have no clock to run.
   *
   * ⚠️ EXPECTED TO BE ZERO FOREVER, and reported rather than hidden for exactly that reason: the
   * candidate query selects SENT/VIEWED, and a READY_TO_SEND row cannot be either. If this is
   * ever non-zero the selection has been widened and the sweep is alerting on quote requests that
   * never left the office — which is the defect her ruling removed.
   */
  notSentYet: number;
  /** Open submissions dropped because their `(rfqId, insurerId)` already has
   * a current `Quotation` (backlog Part C #13) — an insurer that quoted is
   * not "silent" even if its best-effort `RFQInsurer -> QUOTED` move failed
   * on capture. Skipped before the threshold check, so NOT counted in `due`.
   * See ibms-brain/meta/context/policy-lifecycle.md § RFQ follow-up. */
  skippedQuoted: number;
  /** Rows that threw unexpectedly and were skipped — the next run retries. */
  failed: number;
}

const P2002 = 'P2002';

function isUniqueViolation(err: unknown): boolean {
  return (
    err instanceof Prisma.PrismaClientKnownRequestError && err.code === P2002
  );
}

/**
 * Process 11 — RFQ / Market Submission (backlog Part C #11) + Process 12 —
 * Market Placement (backlog Part C #12), Domain B.
 *
 *  - `createRfq` — one RFQ per insurance line under an Opportunity, sent to a
 *    shortlist of insurers (each a SENT `RFQInsurer` row). One RFQ per
 *    `(opportunity, insuranceLine)` is a real DB invariant
 *    (`@@unique`, ibms-brain/meta/lex/race-safe-invariants.md); the first
 *    RFQ moves the Opportunity NEEDS_CONFIRMED -> RFQ_ISSUED via
 *    WorkflowTransitionService (A.6).
 *  - `addInsurers` — broaden a shortlist later (skips insurers already on it,
 *    the `@@unique([rfqId, insurerId])` being the backstop).
 *  - `transitionInsurer` — record an insurer's response status
 *    (viewed/quoted/declined/no-response) through the workflow engine;
 *    QUOTED / DECLINED stamp `respondedAt`.
 *  - `logCommunication` / `listCommunications` (#12) — the broker<->insurer
 *    correspondence log for an RFQ ("answer insurer queries and supply
 *    additional information"). Rows live on the shared `CommunicationLog`
 *    table; a factual log — no workflow status, no maker/checker. The CREATE
 *    audit row carries metadata only, never the free-text `body`
 *    (Confidential — loss history, sums insured;
 *    ibms-brain/meta/lex/sensitive-data-handling.md).
 *  - `runFollowUpScan` — the nightly sweep: on every still-open submission
 *    past its RFQ's business-day `followUpThresholdDays`, stamps
 *    `followUpAlertSentAt` + writes an audit row AND (#12) moves it
 *    SENT/VIEWED -> NO_RESPONSE through the workflow engine. Race-safe: a
 *    concurrent manual QUOTED/DECLINED makes the transition a no-op (engine
 *    ConflictException / illegal-move 422), caught and counted as skipped.
 *    A submission whose insurer already has a current `Quotation` (#13) is
 *    dropped before the threshold check — it responded, whatever its status
 *    column says.
 *
 * No maker/checker: issuing an RFQ, recording insurer responses, and logging
 * correspondence is single-actor Placement work, and the coverage set was
 * maker/checker-approved at the Needs Assessment stage (A.5).
 *
 * Visibility mirrors InsuranceProgramService / OpportunityService: an RFQ
 * inherits its Opportunity's Customer's visibility — the owning
 * Sales/Relationship Officer, or a `customer-file.all-owners.read` holder
 * (Placement/Manager/Executive) working the whole book.
 */
@Injectable()
export class RfqService {
  private readonly logger = new Logger(RfqService.name);

  constructor(
    private readonly rfqs: RfqRepository,
    private readonly opportunities: OpportunityRepository,
    private readonly programs: InsuranceProgramRepository,
    private readonly customers: CustomerRepository,
    private readonly audit: AuditService,
    private readonly workflow: WorkflowTransitionService,
    // Module 0 item (h). A REPOSITORY across the module boundary — this codebase's one
    // established cross-module shape — for the line's own `category`, which the role-scope
    // decision needs and this module has no other way to know.
    private readonly lines: InsuranceLineRepository,
    /* DOOR FOUR. Local to this module on purpose — see that service's header: if it lived in
     * `common/` the next service wanting cross-owner reach would import it, and the widening
     * this design refused would arrive one import at a time. */
    private readonly anchors: CustomerFileAnchorService,
    private readonly licenseGate: LicenseGateService,
    /* ART. 15/d. A SERVICE across the module boundary rather than a repository, which is the
     * same shape `licenseGate` above already takes — and for the same reason: what is needed
     * here is not rows but a RULE, and reimplementing "how many insurers is enough, and what
     * exempts a request from it" inside this module would be the second answer to a legal
     * question. One gate, two callers, exactly as the licence gate is. */
    private readonly article15D: Article15DService,
    /* The caller's granted codes, for the declaration's own permission. ⛔ Checked in the
     * BRANCH rather than by a route decorator: the route is `POST /rfqs` and its code is
     * `rfq.create`, so a decorator would demand the declaration permission of every quote
     * request — including the 84.3% that never meet art. 15/d. */
    private readonly permissions: PermissionsService,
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
    /*
     * 🔴 OWNER DECISION 200 — whose working days this service's deadlines count on.
     * ⚠️ LAST, deliberately: a parameter added in the MIDDLE of a constructor silently
     * re-points every positional argument in every spec that builds this service by hand,
     * and `tsc` only notices when two of them happen to have different types.
     */
    private readonly calendars: WorkingCalendarService,
    /*
     * 🔴 OWNER DECISION 211 ANSWER 5 (module 5) — the office's GENERAL figure for an insurer's
     * answer to a request for quotes, read from the durations table. LAST, for the reason the two
     * parameters above give. A REPOSITORY across the module boundary (`SlaModule` is `@Global`
     * and exports it), because what is needed is one row, not the timer machinery.
     */
    private readonly slaPolicies: SlaPolicyRepository,
    /* MODULE 16 item 15 — the responsible employee's NAME on the record. LAST, as above. */
    private readonly users: UserRepository,
    /* MODULE 18 item 7 — the consecutive years behind a renewal, for art. 15/د/2. LAST. */
    private readonly renewalChains: RenewalChainReader,
  ) {}

  /**
   * MODULE 18 ITEM 7 — how many renewals in a row may still rest on the group-medical exemption,
   * where this opportunity is the renewal of a policy of this office. NULL for anything else,
   * which leaves art. 15/د exactly as it was for every request that is not such a renewal.
   */
  private async groupMedicalYearsLeft(
    opportunityId: string,
  ): Promise<number | null> {
    const chain = await this.renewalChains.forOpportunity(opportunityId);
    return chain?.groupMedicalYearsLeft ?? null;
  }

  /**
   * The follow-up threshold a NEW request starts on.
   *
   * It WAS the schema's `@default(9)` — one number, in the database's own DDL, for every company
   * and every office. Her answer: «يبقى ٩، ويخرج من الكود إلى جدول المُدد، ولا يُسمّى قانونياً.»
   * So:
   *
   *   1. a figure the REQUEST names wins, exactly as before;
   *   2. otherwise the office's row in force for `rfq_quote_response` answers;
   *   3. ⛔ otherwise the request is REFUSED BY NAME — never a number from this file. That is
   *      module 2's quality criterion 5 («ولا رقمَ مهلةٍ في الكود») applied to the one deadline
   *      that was still a literal, and message 74 row 9's reasoning: a refusal is a thing somebody
   *      fixes, and a silently-defaulted figure is one nobody questions.
   *
   * Every brokerage office holds the row: `db:seed` writes it for the default office, migration
   * `20270120130000` for every office that existed, and office registration for a new one. So
   * (3) fires only for an office that RETIRED its row without a replacement.
   *
   * ⚠️ The row must be in BUSINESS DAYS, which is what the column has always been counted in
   * (`listPendingFollowUp`, on the insurer's own week). A row re-entered in another unit has no
   * honest conversion — «2 months» is not a count of working days — so it is refused the same
   * way rather than read as a number of a different thing.
   *
   * ⛔ NOT BUILT HERE: a company's OWN agreed figure (`InsurerAgreement.quoteResponseDays`)
   * replacing this one. That is module 6's wiring (module 5 Part 3), recorded in module 6's paper.
   */
  /**
   * 🔴 MODULE 6 ITEM 4 — WHAT EACH COMPANY'S LINE STARTS ON.
   *
   * The response time is the company's own (`InsurerAgreement.quoteResponseDays`, owner
   * decision 211), and only where its agreement names none does the request's figure apply —
   * which is the office's `rfq_quote_response` row unless the employee named one. So three
   * companies on one request may carry three numbers, and each is counted on its own week.
   *
   * ⚠️ Written ONCE, when the company is put on the request. Nothing recomputes a line later, so
   * an agreement changed tomorrow does not move a request sent today.
   *
   * The form version is pinned in the same read (owner decision 204 ruling 2).
   */
  private async lineTermsFor(
    rfq: {
      followUpThresholdDays: number;
      insuranceLineId: string | null;
      officeInsuranceLineId: string | null;
    },
    insurerIds: readonly string[],
  ): Promise<
    Map<
      string,
      { followUpThresholdDays: number; formTemplateId: string | null }
    >
  > {
    const agreements = await this.rfqs.agreementTermsFor(insurerIds);
    const forms = await this.rfqs.currentFormTemplateIds(insurerIds, rfq);
    return new Map(
      insurerIds.map((insurerId) => {
        const own = agreements.get(insurerId)?.quoteResponseDays ?? null;
        return [
          insurerId,
          {
            followUpThresholdDays:
              own !== null && own >= 1 ? own : rfq.followUpThresholdDays,
            formTemplateId: forms.get(insurerId) ?? null,
          },
        ];
      }),
    );
  }

  private async followUpThresholdFor(dto: CreateRfqDto): Promise<number> {
    if (dto.followUpThresholdDays !== undefined) {
      return dto.followUpThresholdDays;
    }
    const policy = await this.slaPolicies.findActiveFor(
      RFQ_QUOTE_RESPONSE_SLA_WORKFLOW,
      null,
    );
    if (policy === null || policy.durationUnit !== 'BUSINESS_DAYS') {
      throw new UnprocessableEntityException(
        refusal(
          'SLA_POLICY_NOT_IN_FORCE',
          `No duration in working days is in force for "${RFQ_QUOTE_RESPONSE_SLA_WORKFLOW}", so this request for quotes has no follow-up period to start on. This system does not fall back to a figure in its own code (module 2, quality criterion 5; owner decision 211 answer 5). Set the general quote-response period on the durations screen, or name one on the request.`,
        ),
      );
    }
    return policy.durationValue;
  }

  private canReachAnyCustomer(actor: AuthenticatedUser): boolean {
    return canReadAllCustomerFileOwners(actor);
  }

  /** Logged, not thrown — the real write already committed. */
  private async safeAudit(
    input: Parameters<AuditService['record']>[0],
  ): Promise<void> {
    try {
      await this.audit.record(input);
    } catch (err) {
      this.logger.error(
        `RFQ audit record (${input.action} ${input.entityType} ${input.entityId}) failed after the operation already committed`,
        err as Error,
      );
    }
  }

  /** NotFoundException whether the customer is missing or just not visible —
   * no existence oracle (same pattern as OpportunityService). */
  private async assertCustomerVisible(
    customerId: string,
    actor: AuthenticatedUser,
  ): Promise<void> {
    const customer = await this.customers.findById(customerId);
    if (
      !customer ||
      (!this.canReachAnyCustomer(actor) && customer.ownerUserId !== actor.id)
    ) {
      throw new NotFoundException('Customer not found');
    }
  }

  /** Loads an Opportunity and enforces the caller's visibility on its
   * Customer; every failure mode collapses to one NotFoundException with the
   * given label. */
  private async assertOpportunityVisible(
    opportunityId: string,
    actor: AuthenticatedUser,
    label: string,
  ): Promise<{
    id: string;
    customerId: string;
    status: OpportunityStatus;
    insuranceProgramId: string | null;
  }> {
    const opportunity = await this.opportunities.findById(opportunityId);
    if (!opportunity) {
      throw new NotFoundException(label);
    }
    try {
      await this.assertCustomerVisible(opportunity.customerId, actor);
    } catch {
      throw new NotFoundException(label);
    }
    return {
      id: opportunity.id,
      customerId: opportunity.customerId,
      status: opportunity.status,
      insuranceProgramId: opportunity.insuranceProgramId,
    };
  }

  /** An RFQ can only be worked (shortlist broadened, responses recorded)
   * while its Opportunity is still in the market phase. Modelled ahead of
   * #16-17, which add the CLOSED_LOST / PLACEMENT moves that make this
   * meaningful. */
  private assertOpportunityInMarketPhase(status: OpportunityStatus): void {
    if (!isReadyForRfq(status)) {
      throw new UnprocessableEntityException(
        refusal(
          'RFQ_PARENT_OPPORTUNITY_IS_CLOSED',
          `The parent Opportunity is ${status}; its RFQs can no longer be changed.`,
        ),
      );
    }
  }

  private async findVisibleRfq(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<{
    rfq: RfqWithSubmissions;
    opportunityStatus: OpportunityStatus;
    opportunityCustomerId: string;
  }> {
    const rfq = await this.rfqs.findRfqById(id);
    if (!rfq) {
      throw new NotFoundException('RFQ not found');
    }
    const opportunity = await this.assertOpportunityVisible(
      rfq.opportunityId,
      actor,
      'RFQ not found',
    );
    return {
      rfq,
      opportunityStatus: opportunity.status,
      opportunityCustomerId: opportunity.customerId,
    };
  }

  /**
   * DOOR FOUR — the READ path, and the only place an anchor is consulted.
   *
   * Everything `findVisibleRfq` admits, this admits. It additionally admits a caller who owns no
   * part of this customer's file but holds an OPEN piece of work on that customer assigned to them
   * — an open DSR they are handling, or an open screening case assigned to them. See
   * `customer-file-anchor.service.ts` for why that is not a permission code.
   *
   * IT IS A SEPARATE METHOD RATHER THAN A FLAG, deliberately. `findVisibleRfq` has four callers and
   * THREE of them are writes (`addInsurers`, `logCommunication`, `attachArticle15DEvidence`); the
   * fourth is OWNER DECISION 143's evidence picker, a read that takes the strict policy because it
   * feeds one of those writes. ⚠️ CORRECTED 2026-11-16: this said «two of them are writes» and
   * named two, which stopped being true when decision 139's attach landed on 2026-11-15 — a count
   * in prose is a count that goes stale silently, which is why the spec beside it pins the figure.
   * A boolean parameter defaulting to
   * "no anchors" is precisely how a write path acquires cross-owner reach from somebody being
   * helpful. Writes keep the owner-only policy by construction, not by remembering.
   *
   * The returned `anchor` is non-null ONLY when the ownership filter would have refused — which is
   * exactly the condition the audit rule keys on, so the caller cannot get that wrong either.
   */
  private async findReadableRfq(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<{
    rfq: RfqWithSubmissions;
    opportunityCustomerId: string;
    anchor: CustomerFileAnchor | null;
  }> {
    const rfq = await this.rfqs.findRfqById(id);
    if (!rfq) {
      throw new NotFoundException('RFQ not found');
    }
    const opportunity = await this.opportunities.findById(rfq.opportunityId);
    if (!opportunity) {
      throw new NotFoundException('RFQ not found');
    }
    /*
     * ONE DECISION FOR THE LIST AND THE DETAIL. `resolveCustomerReadAccess` is the only place that
     * compares an actor against a customer file and falls back to an anchor; two copies would be
     * two answers to one question, and the list is the copy that would drift.
     *
     * The sentence is re-thrown as "RFQ not found" rather than "Customer not found" because that
     * is what the caller asked for — and both are the same refusal, deliberately: a 403 here would
     * confirm that another officer's record exists.
     */
    let anchor: CustomerFileAnchor | null;
    try {
      anchor = await this.resolveCustomerReadAccess(
        opportunity.customerId,
        actor,
      );
    } catch {
      throw new NotFoundException('RFQ not found');
    }
    return { rfq, opportunityCustomerId: opportunity.customerId, anchor };
  }

  /**
   * THE AUDIT ROW IS HALF OF DOOR FOUR, NOT A DECORATION ON IT.
   *
   * An anchored visibility can be abused by opening a sham DSR or a sham screening case. Nothing
   * prevents that. What makes it better than a blanket grant is that the read is tied to a NAMED
   * record at a NAMED time, so five cases opened in a day on unconnected customers are VISIBLE —
   * and a blanket grant leaves no trace at all.
   *
   * SO IT IS NOT `safeAudit`. If the row cannot be written the read fails, and the blast radius of
   * that is bounded to anchored reads alone: the owner of a file and a whole-book reader never
   * reach this method, so an audit outage cannot break ordinary work.
   *
   * ONLY WHEN THE OWNERSHIP FILTER WOULD HAVE REFUSED. A one-person office owns every customer
   * file, so it produces ZERO of these rows — which is the point, and why the rule is keyed on the
   * anchor rather than on the role: logging every page an owner opens on his own files is noise,
   * and under the retention decision its volume is the office's own cost.
   */
  private async auditAnchoredRead(
    actor: AuthenticatedUser,
    entity: { type: 'RFQ' | 'Customer'; id: string },
    customerId: string,
    view: 'rfq' | 'communications' | 'rfq-list',
    anchor: CustomerFileAnchor,
    extra: Record<string, string | number> = {},
  ): Promise<void> {
    await this.audit.record({
      userId: actor.id,
      action: 'READ',
      entityType: entity.type,
      /*
       * THE ENTITY IS THE THING READ, and for the LIST that is the CUSTOMER rather than any one
       * RFQ. A list read is not a read of an RFQ, and recording it against one id would make the
       * audit trail answer "who read RFQ X" with somebody who read a chain X happened to be in.
       * The count goes in `afterValue` instead — a count is not a set, and copying the ids of what
       * was read into the log duplicates the thing being searched (the `/internal-controls`
       * precedent).
       */
      entityId: entity.id,
      // A cross-owner read of a customer's commercial file. The RFQ header names which customer is
      // in the market for what cover; the correspondence carries loss history and sums insured.
      isSensitiveDataAccess: true,
      afterValue: {
        view,
        // THE ANCHOR, by type and id — so "why was this allowed" is answerable from the log alone
        // rather than by re-running a query whose answer has since changed.
        anchorType: anchor.type,
        anchorId: anchor.id,
        customerId,
        ...extra,
      },
    });
    // The ROLE the read came under is on the row already: `AuditService.record` stamps
    // `actorRoleNames` from the request's own resolved roles, so it is not restated here. A second
    // copy would be a second answer to one question.
  }

  private async mustFindRfq(id: string): Promise<RfqWithSubmissions> {
    const rfq = await this.rfqs.findRfqById(id);
    if (!rfq) {
      throw new NotFoundException(`RFQ ${id} not found`);
    }
    return rfq;
  }

  /**
   * Every shortlisted insurer must be one this office still deals with.
   *
   * Two refusals, not one, because they mean different things to whoever hits
   * them. An unknown id is a client bug. A DEACTIVATED insurer is a decision the
   * office made deliberately and can undo, so the message names the insurers and
   * says what to do — refusing with "does not exist" for a company sitting in the
   * office's own list would send someone hunting for a bug that is not there.
   *
   * This is the chokepoint for starting new business with an insurer: a quotation
   * must be on an RFQ's shortlist, and a policy is placed from a quotation. So
   * guarding the shortlist is what stops a deactivated insurer being taken to
   * market at all.
   */
  private async assertInsurersSelectable(insurerIds: string[]): Promise<void> {
    if (insurerIds.length === 0) {
      throw new UnprocessableEntityException(
        refusal(
          'SHORTLIST_IS_EMPTY',
          'Select at least one insurer for the shortlist.',
        ),
      );
    }
    const { inactiveIds, unknownIds, suspendedIds } =
      await this.rfqs.classifyInsurersByIds(insurerIds);
    if (unknownIds.length > 0) {
      throw new UnprocessableEntityException(
        refusal(
          'SHORTLISTED_INSURERS_DO_NOT_EXIST',
          'One or more shortlisted insurers do not exist.',
        ),
      );
    }
    if (inactiveIds.length > 0) {
      throw new UnprocessableEntityException(
        refusal(
          'INSURER_IS_DEACTIVATED_FOR_SHORTLIST',
          `Cannot shortlist a deactivated insurer (${inactiveIds.join(', ')}). Reactivate it from the insurer screen, or choose another — its existing policies, claims and invoices are unaffected either way.`,
        ),
      );
    }
    if ((suspendedIds ?? []).length > 0) {
      throw new UnprocessableEntityException(
        refusal(
          'INSURER_COMPANY_IS_SUSPENDED',
          'This registered insurance company is suspended on the platform, so no new request can be sent to it. Its earlier policies and claims are unaffected.',
        ),
      );
    }
  }

  /** The RFQ line must be one of the canonical `insuranceLine` strings on the
   * designed Insurance Program (Process 7) the Opportunity was taken to
   * market from — a typo or an off-programme line would otherwise seed a
   * first-class RFQ that #13 (Quotation) / #14 (Comparison) / #16
   * (Recommendation) all key off. Skipped only when the Opportunity has no
   * programme (not reachable in this backlog item — `POST /opportunities`
   * always sets one — but modelled ahead of new-business Opportunities). */
  private async assertLineInProgramme(
    opportunity: { id: string; insuranceProgramId: string | null },
    insuranceLine: string,
  ): Promise<{
    insuranceLineId: string | null;
    officeInsuranceLineId: string | null;
  }> {
    const { insuranceProgramId } = opportunity;
    if (!insuranceProgramId) {
      /*
       * MODULE 18 ITEM 1 — a renewal opportunity has no programme; its line is the old policy's.
       * A request on any other line is refused, as an off-programme line is: the renewal is of
       * ONE policy, and a second line would be new business under a renewal's name.
       */
      const renewal = await this.opportunities.findRenewalLine(opportunity.id);
      if (renewal !== null) {
        if (renewal.insuranceLine !== insuranceLine) {
          throw new UnprocessableEntityException(
            refusal(
              'LINE_NOT_ON_THE_RENEWAL',
              'This opportunity is the renewal of one policy, and the request is on another line. Ask for quotations on the line of the policy being renewed.',
            ),
          );
        }
        return {
          insuranceLineId: renewal.insuranceLineId,
          officeInsuranceLineId: renewal.officeInsuranceLineId,
        };
      }
    }
    // RETURNS the matched programme line's managed-line reference rather than void, and that is
    // the change: the RFQ INHERITS its line identity from the programme line it was taken to
    // market from. "A programme line becomes an RFQ" then means the same line by construction,
    // instead of two independent lookups from the same string that have to agree forever.
    //
    // No programme, or no programme found: no identity to inherit. Reported as nulls rather than
    // resolved from the string here, because a second resolution path is the defect.
    const none = { insuranceLineId: null, officeInsuranceLineId: null };
    if (!insuranceProgramId) return none;
    const programme = await this.programs.findById(insuranceProgramId);
    if (!programme) return none;

    const matched = programme.lines.find(
      (l) => l.insuranceLine === insuranceLine,
    );
    if (!matched) {
      const lines = programme.lines.map((l) => l.insuranceLine);
      throw new UnprocessableEntityException(
        refusal(
          'LINE_NOT_ON_THE_PROGRAM',
          `"${insuranceLine}" is not a line on this Opportunity's Insurance Program. Designed lines: ${lines.join(', ') || '(none)'}.`,
        ),
      );
    }
    return {
      insuranceLineId: matched.insuranceLineId,
      officeInsuranceLineId: matched.officeInsuranceLineId,
    };
  }

  /**
   * MODULE 0 ITEM (h) — the role scope, on the line this RFQ inherits.
   *
   * Re-checked here even though the programme line was checked when it was designed, and that is
   * the point rather than belt-and-braces: a different person with a different scope takes the
   * programme to market, and a scope that was only ever checked upstream would let a LIFE-scoped
   * officer raise a general RFQ from a programme somebody else designed.
   *
   * A line this office cannot resolve (both ids null — an Opportunity with no programme) is not
   * refused: there is no line to be outside of, and refusing would block a path the RFQ module
   * already models deliberately.
   */
  private async assertLineWithinScope(
    inherited: {
      insuranceLineId: string | null;
      officeInsuranceLineId: string | null;
    },
    actor: AuthenticatedUser,
  ): Promise<void> {
    const lineId =
      inherited.insuranceLineId ?? inherited.officeInsuranceLineId ?? null;
    if (lineId === null) return;
    const category = await this.lines.findCategory(
      inherited.insuranceLineId,
      inherited.officeInsuranceLineId,
    );
    if (!category) return;
    assertWithinRoleScope(
      actor,
      { category, lineId },
      'take this line to market',
    );
  }

  /** Inserts the RFQ row, mapping the `@@unique([opportunityId,
   * insuranceLine])` violation (a concurrent createRfq for the same line
   * lost the race) to the same 409 the pre-check raises. */
  private async insertRfqRow(
    dto: CreateRfqDto,
    actorId: string,
    inheritedLine: {
      insuranceLineId: string | null;
      officeInsuranceLineId: string | null;
    },
    /** 🔴 OWNER DECISION 128 — the stamp the gate returned when it permitted this request.
     *  Passed IN rather than re-derived here: the gate ran before the row existed, and asking
     *  the licence again now would read it at a second instant. */
    stamp: IssuanceStamp,
  ): Promise<RfqWithSubmissions> {
    try {
      const created = await this.rfqs.createRfq({
        /*
         * 🔴 OWNER DECISION 124 — THE BRANCH THIS RECORD IS ISSUED FROM, stamped here and frozen by
         * `transaction_branch_stamp_is_frozen`. Owner decision 173 row 23 prints it.
         *
         * ⚠️ NULL IS A REAL AND CURRENTLY UNIVERSAL ANSWER: measured on dev, 0 of 41 employees carry
         * a branch. Her criterion 3 permits «يُرفَض أو يُسجَّل ناقصاً صريحاً» and refusing would stop
         * every issuance in the product, so it is recorded absent and the screen says so. ⛔ And never
         * a default — «ولا يُكتَب فرعٌ افتراضيٌّ من عندِ النظام».
         */
        /*
         * ⚠️ `actorId`, NOT `actor.id` — `insertRfqRow` takes the id rather than the session, and the
         * compiler said so («Cannot find name 'actor'»). Worth keeping as a note: the stamp must be
         * resolved from whatever the WRITE path actually holds, and a helper one level down from the
         * controller may hold less than the service above it.
         */
        branchId: await this.branchStamp.forActor(actorId),
        opportunityId: dto.opportunityId,
        insuranceLine: dto.insuranceLine,
        // Copied from the programme line, not resolved from the string above.
        insuranceLineId: inheritedLine.insuranceLineId,
        officeInsuranceLineId: inheritedLine.officeInsuranceLineId,
        followUpThresholdDays: await this.followUpThresholdFor(dto),
        issuedByUserId: actorId,
        issuedUnderStudyLicenseId: stamp.issuedUnderStudyLicenseId,
      });
      return await this.mustFindRfq(created.id);
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new ConflictException(
          `Opportunity ${dto.opportunityId} already has an RFQ for "${dto.insuranceLine}" — add insurers to it instead of creating another.`,
        );
      }
      throw err;
    }
  }

  /** Best-effort NEEDS_CONFIRMED -> RFQ_ISSUED on the first RFQ. The RFQ is
   * already committed + audited by the time this runs, so a concurrent
   * create() that moved the Opportunity first (ConflictException), or any
   * other transition hiccup (including a swallowed audit-write failure inside
   * transition()), is logged — never surfaced as a failure of the RFQ
   * creation (same philosophy as WorkflowTransitionService's own sideEffect
   * catch).
   *
   * Consequence for Process 12+: `Opportunity.status` is NOT a reliable "has
   * RFQs" signal — an RFQ can exist while its Opportunity is still
   * NEEDS_CONFIRMED (this move lost a race or hit a transient error). Derive
   * "the Opportunity has been to market" from the RFQ table, not the status
   * column. The next createRfq for another line retries this move. */
  private async markOpportunityRfqIssued(
    opportunityId: string,
    actorUserId: string,
  ): Promise<void> {
    try {
      await this.workflow.transition({
        entityType: 'Opportunity',
        entityId: opportunityId,
        toStatus: 'RFQ_ISSUED',
        actorUserId,
      });
    } catch (err) {
      this.logger.warn(
        `RFQ issued for Opportunity ${opportunityId} but the NEEDS_CONFIRMED -> RFQ_ISSUED transition did not apply: ${(err as Error).message}`,
      );
    }
  }

  async createRfq(
    dto: CreateRfqDto,
    actor: AuthenticatedUser,
    /** The caller's network address, threaded from the controller by `clientIpForRecord`. An
     *  art. 15/d declaration records it; NULL when there genuinely is none. */
    networkAddress: string | null = null,
  ): Promise<RfqForWire> {
    /*
     * ز.١ — A NEW QUOTE REQUEST TO INSURERS. Blocked FIRST, before the visibility read, because the
     * licence is the thing the caller cannot change by editing the request — art. 3/a's own
     * ordering argument, reused.
     */
    const stamp = await this.licenseGate.assertMayPractise(
      'REQUEST_QUOTES',
      async () => {
        // Art. 21/b/5 — LAZY, so the licence check keeps its documented place ahead of the
        // reads and costs no extra query unless the office actually has a partial suspension.
        const scoped = await this.assertOpportunityVisible(
          dto.opportunityId,
          actor,
          'Opportunity not found',
        );
        return this.assertLineInProgramme(scoped, dto.insuranceLine);
      },
      undefined,
      undefined,
      {
        entity: 'Opportunity',
        entityId: dto.opportunityId,
        actorUserId: actor.id,
      },
    );
    const opportunity = await this.assertOpportunityVisible(
      dto.opportunityId,
      actor,
      'Opportunity not found',
    );

    /* ⚠️ ONE DECLARATION — `OPPORTUNITY_STATUSES_READY_FOR_RFQ`, which `GET /opportunities?
       readyForRfq=true` also reads when it OFFERS one. ⛔ Two copies of this condition is a
       screen offering an opportunity this line then refuses (walk finding P2). */
    if (!isReadyForRfq(opportunity.status)) {
      /*
       * OWNER DECISION 157 ruling 1 — the refusal carries a STABLE CODE and the status that
       * caused it, so the screen can render her ratified sentence naming the stage by name.
       *
       * ⛔ The English sentence is unchanged: 157's English section says the server's own
       * English may stay as the English text, and it is what a developer reads in a log.
       */
      throw new UnprocessableEntityException({
        code: OPPORTUNITY_NOT_OPEN_FOR_RFQ,
        message: `Opportunity ${opportunity.id} is ${opportunity.status}; an RFQ can only be issued while it is NEEDS_CONFIRMED or RFQ_ISSUED.`,
        opportunityStatus: opportunity.status,
      });
    }

    const inheritedLine = await this.assertLineInProgramme(
      opportunity,
      dto.insuranceLine,
    );

    // Item (h): the role scope, on the line just inherited — before the insurer shortlist is
    // validated, so a scoped officer gets the scope refusal rather than an insurer error about a
    // line they were never allowed to take to market.
    await this.assertLineWithinScope(inheritedLine, actor);

    const insurerIds = [...new Set(dto.insurerIds)];
    await this.assertInsurersSelectable(insurerIds);

    // The `@@unique([opportunityId, insuranceLine])` is the real enforcement
    // — insertRfqRow() maps its violation to 409. This pre-check is the fast
    // path: a descriptive 409 naming the existing RFQ when there is no race.
    const existing = await this.rfqs.findRfqByOpportunityAndLine(
      dto.opportunityId,
      dto.insuranceLine,
    );
    if (existing) {
      throw new ConflictException(
        `Opportunity ${dto.opportunityId} already has an RFQ for "${dto.insuranceLine}" (${existing.id}) — add insurers to it instead.`,
      );
    }

    /*
     * ART. 15/d — «التواصل مع ثلاث شركات تأمين». OWNER DECISIONS 126, 129, 130 and 133.
     *
     * ## 🔴 EVALUATED BEFORE THE ROW, APPLIED AFTER IT — AND THE SPLIT IS A DEFECT THE e2e FOUND
     *
     * Both records point AT the request, so the WRITES cannot come before it exists. The
     * REFUSALS can, and the first version did not separate them. The consequence was real: a
     * refused request left the RFQ row behind, and the employee's corrected second attempt got
     * **409 Conflict** from `@@unique([opportunityId, insuranceLine])` — told that a request
     * they could not see already existed, with no way to proceed on that line.
     *
     * ⟶ So `evaluate` refuses, then the row is inserted, then `apply` writes a plan that cannot
     *   fail for anything the caller could have fixed.
     *
     * ## AND IT IS ALL BEFORE THE SHORTLIST INSERT
     *
     * The count art. 15/d cares about is the shortlist the request is GOING to — the owner's
     * reading of 9 October, carried forward by decision 129 §3: it is the SENDING, not the
     * replies — so the count is known from `insurerIds` and needs no rows. A refused request has
     * therefore gone nowhere at all, which is the honest state.
     *
     * ⚠️ THE LICENCE CHECK STAYS AHEAD OF EVERYTHING HERE. `license-gate.e2e-spec.ts` asserts
     * the refusal message names `21/a/9`, so a licence failure must not be pre-empted by an art.
     * 15/d one — a suspended office being told about insurer counts would be the wrong answer to
     * the more serious question.
     */
    const article15DPlan = await this.article15D.evaluate({
      // The STANDARD line's code, which is what the exemptions are decided against. NULL for an
      // office-defined line, and that is the answer: such a line is not in the 32-row catalogue
      // art. 15/d's exemptions name, so only the two ungated ones are offered.
      lineCode: await this.lines.findStandardCode(
        inheritedLine.insuranceLineId,
      ),
      insurerCount: insurerIds.length,
      customerId: opportunity.customerId ?? null,
      choice: dto.article15D ?? {},
      grantedCodes: await this.permissions.getCodesForUser(actor),
      actorUserId: actor.id,
      networkAddress,
      // The REQUEST's own moment, so decision 129's criterion 4 holds: change the ceiling row
      // with a new effective date and this request keeps the value it was sent under.
      at: new Date(),
      groupMedicalYearsLeft: await this.groupMedicalYearsLeft(opportunity.id),
    });

    const rfq = await this.insertRfqRow(dto, actor.id, inheritedLine, stamp);

    await this.article15D.apply(article15DPlan, rfq.id);

    // Audit CREATE BEFORE the shortlist insert: a crash in between still
    // leaves a CREATE trail, and the resulting zero-insurer RFQ is
    // recoverable via addInsurers() (same ordering as
    // InsuranceProgramService.assemble).
    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'RFQ',
      entityId: rfq.id,
      afterValue: {
        opportunityId: dto.opportunityId,
        insuranceLine: dto.insuranceLine,
        followUpThresholdDays: rfq.followUpThresholdDays,
        shortlistInsurerIds: insurerIds,
      },
    });

    const lineTerms = await this.lineTermsFor(rfq, insurerIds);
    for (const insurerId of insurerIds) {
      try {
        await this.rfqs.createInsurerSubmission(
          rfq.id,
          insurerId,
          lineTerms.get(insurerId) as {
            followUpThresholdDays: number;
            formTemplateId: string | null;
          },
        );
      } catch (err) {
        if (isUniqueViolation(err)) continue;
        throw err;
      }
    }

    if (opportunity.status === 'NEEDS_CONFIRMED') {
      await this.markOpportunityRfqIssued(opportunity.id, actor.id);
    }

    return rfqForWire(await this.mustFindRfq(rfq.id));
  }

  /**
   * ART. 15/d's QUESTION, answered for a request that does not exist yet.
   *
   * Resolves the line through the opportunity's own designed programme — the SAME call
   * `createRfq` makes — so the answer the screen is given and the rule the server will apply
   * cannot disagree. A screen told one set of exemptions and then refused a different one is
   * worse than no screen.
   *
   * ⚠️ VISIBILITY FIRST. A caller who cannot see the opportunity gets the same 404 every other
   * RFQ route gives them, before any figure is read: otherwise this route would answer questions
   * about another owner's opportunity, which is what `assertOpportunityVisible` exists to stop.
   */
  async article15DOptions(
    query: Article15DOptionsQueryDto,
    actor: AuthenticatedUser,
  ): Promise<Article15DOptions> {
    const opportunity = await this.assertOpportunityVisible(
      query.opportunityId,
      actor,
      'Opportunity not found',
    );
    const inherited = await this.assertLineInProgramme(
      opportunity,
      query.insuranceLine,
    );
    return this.article15D.optionsFor({
      lineCode: await this.lines.findStandardCode(inherited.insuranceLineId),
      insurerCount: query.insurerCount,
      customerId: opportunity.customerId ?? null,
      grantedCodes: await this.permissions.getCodesForUser(actor),
      at: new Date(),
      groupMedicalYearsLeft: await this.groupMedicalYearsLeft(opportunity.id),
    });
  }

  /**
   * 🔴 THE LINES THIS OPPORTUNITY CAN STILL BE TAKEN TO MARKET ON — §P3.
   *
   * ## What was measured on the owner's demo-path walk, 2026-11-17
   *
   * `insuranceLine` was a FREE-TEXT box. The server matches it byte-for-byte against the
   * programme's own line strings (`assertLineInProgramme`), which are the English programme
   * vocabulary — and the form's own hint offered two ARABIC examples, so a placement officer who
   * followed the screen's advice was refused by the server every time. The placeholder did the
   * same thing. ⟶ There is exactly one correct value per line and the system knows all of them,
   * which makes this a CHOICE rather than a field.
   *
   * ## The two things it excludes, and why each is the server's to decide
   *
   * 1. **A line not on the programme** — `assertLineInProgramme` refuses it, so offering it would
   *    be a screen contradicting its own server.
   * 2. **A line that already has an RFQ** — `@@unique([opportunityId, insuranceLine])` refuses
   *    the second one with a 409, and the walk found exactly that: an employee told a request they
   *    could not see already existed.
   *
   * ⛔ The SERVER's checks are NOT removed. This narrows what can be asked for; it does not
   * become the thing that enforces it. A directly-posted request still meets both.
   *
   * ⚠️ VISIBILITY FIRST, on the same `assertOpportunityVisible` every other RFQ route uses:
   * otherwise this would enumerate another owner's designed programme to anybody who guessed an
   * opportunity id.
   */
  async availableLines(
    opportunityId: string,
    actor: AuthenticatedUser,
  ): Promise<{ insuranceLine: string; insuranceLineAr: string | null }[]> {
    const opportunity = await this.assertOpportunityVisible(
      opportunityId,
      actor,
      'Opportunity not found',
    );
    if (!opportunity.insuranceProgramId) {
      // Module 18 item 1 — a renewal's one line, until its request exists.
      const renewal = await this.opportunities.findRenewalLine(opportunityId);
      if (renewal === null) return [];
      const asked = await this.rfqs.findRfqsByOpportunityId(opportunityId);
      return asked.some((r) => r.insuranceLine === renewal.insuranceLine)
        ? []
        : [
            {
              insuranceLine: renewal.insuranceLine,
              insuranceLineAr: renewal.insuranceLineAr,
            },
          ];
    }
    const programme = await this.programs.findById(
      opportunity.insuranceProgramId,
    );
    if (!programme) return [];

    /*
     * The lines already taken to market, read from the RFQs themselves rather than from any
     * cached flag — the unique constraint is on this exact pair, so this is the same question
     * the database will be asked.
     */
    const taken = new Set(
      (await this.rfqs.findRfqsByOpportunityId(opportunityId)).map(
        (r) => r.insuranceLine,
      ),
    );
    return programme.lines
      .filter((l) => !taken.has(l.insuranceLine))
      .map((l) => ({
        insuranceLine: l.insuranceLine,
        insuranceLineAr: insuranceLineNameAr(l),
      }));
  }

  async addInsurers(
    rfqId: string,
    dto: AddRfqInsurersDto,
    actor: AuthenticatedUser,
  ): Promise<RfqForWire> {
    /*
     * AND ADDING AN INSURER IS THE SAME ACT, which is why it is gated too rather than left to the
     * creation check. The owner's words name the act as "a new quote request TO INSURERS" — an RFQ
     * carrying no insurers has gone nowhere, so the moment a request reaches the market is the
     * moment an insurer is added. Without this, an office could create the RFQ while licensed and
     * then solicit the market after its licence ended.
     *
     * Two call sites, ONE gate — which is what the gate is for. It is not two answers.
     */
    /*
     * ART. 21/b/5 — the RFQ is read ONCE, here, and its branch handed to the gate.
     *
     * Unlike `createRfq`, this site made no "before the reads" argument — its own comment is about
     * the ACT (soliciting the market is the same act as creating the request), not about ordering.
     * So the read is hoisted rather than duplicated in a thunk: one query instead of two, and
     * `customer-file-anchor.inventory.spec.ts` counts `findVisibleRfq(` occurrences to prove each
     * write path keeps the owner-only policy. A second textual call inside ONE write path does not
     * weaken that, and a bare count cannot tell the two apart — so the count is kept honest by not
     * adding one.
     */
    const visible = await this.findVisibleRfq(rfqId, actor);
    await this.licenseGate.assertMayPractise(
      'REQUEST_QUOTES',
      visible.rfq,
      undefined,
      undefined,
      { entity: 'RFQ', entityId: rfqId, actorUserId: actor.id },
    );
    const { opportunityStatus } = visible;
    this.assertOpportunityInMarketPhase(opportunityStatus);

    const insurerIds = [...new Set(dto.insurerIds)];
    await this.assertInsurersSelectable(insurerIds);

    const alreadyOn = new Set(
      await this.rfqs.findExistingShortlistInsurerIds(rfqId, insurerIds),
    );
    const added: string[] = [];
    const lineTerms = await this.lineTermsFor(visible.rfq, insurerIds);
    for (const insurerId of insurerIds) {
      if (alreadyOn.has(insurerId)) continue;
      try {
        await this.rfqs.createInsurerSubmission(
          rfqId,
          insurerId,
          lineTerms.get(insurerId) as {
            followUpThresholdDays: number;
            formTemplateId: string | null;
          },
        );
        added.push(insurerId);
      } catch (err) {
        if (isUniqueViolation(err)) continue;
        throw err;
      }
    }

    if (added.length > 0) {
      await this.safeAudit({
        userId: actor.id,
        action: 'UPDATE',
        entityType: 'RFQ',
        entityId: rfqId,
        afterValue: { addedShortlistInsurerIds: added },
      });
    }

    return rfqForWire(await this.mustFindRfq(rfqId));
  }

  /**
   * 🔴 OWNER DECISION 167/11 — «وضع علامة أُرسل», ONE INSURER AT A TIME.
   *
   * Her ruling: «حالة طلب العرض الأولى "جاهز للإرسال"، والموظف يحوّلها "أُرسل" بيده؛ الإرسال
   * الفعلي بالبريد مع مديوله». And decision 180 ruling 5 settled the grain — «زرّ "وضع علامة
   * أُرسل" **لكل شركة** داخل الطلب» — a button PER COMPANY inside the request.
   *
   * ## WHY PER INSURER AND NOT PER REQUEST
   *
   * An officer does not send one request to four companies in one act. They send it to each, by
   * whatever means that company accepts, and finish at different times. A single «mark the request
   * sent» control would stamp four companies with one time, three of them wrong — and the
   * follow-up clock, the response-time figure and the insurer-performance report all read exactly
   * that time. The per-company grain is what makes those figures true rather than approximate.
   *
   * ## ⛔ NOT THROUGH THE GENERIC TRANSITION ROUTE, DELIBERATELY
   *
   * `transitionInsurer` records what an INSURER did (viewed, quoted, declined, silent). This
   * records what the OFFICE did, and it stamps `sentAt` — so it is its own act with its own
   * audit row. Folding it into the generic route would mean `SENT` became a target status there,
   * and a caller could then move a row to SENT without a send time, which is the state the
   * nullable column exists to make impossible.
   *
   * ## THE ENGINE IS STILL THE GATE
   *
   * `WORKFLOW_TRANSITIONS.RFQInsurer` has exactly one edge out of READY_TO_SEND, so marking an
   * already-sent row refuses through the engine's own illegal-move path rather than through a
   * second check here.
   */
  /** One company line the actor may see, or 404 — the door every per-line read goes through. */
  async findVisibleSubmission(
    submissionId: string,
    actor: AuthenticatedUser,
  ): Promise<RfqInsurerWithParents> {
    const submission = await this.rfqs.findInsurerSubmissionById(submissionId);
    if (!submission) throw new NotFoundException('RFQ submission not found');
    try {
      await this.assertCustomerVisible(
        submission.rfq.opportunity.customerId,
        actor,
      );
    } catch {
      throw new NotFoundException('RFQ submission not found');
    }
    return submission;
  }

  /**
   * 🔴 THE ONE CONSENT CHECK, for everything that puts this customer's data in front of this
   * company: the send (decision 218 ruling 3), the package DOWNLOAD (module 19 part 0 item 1 —
   * the file is the data, so downloading it without consent was the send without the refusal),
   * the portal send, and an answer to the company's «information required».
   *
   * Same read, same code, same sentence. Returns the line and the consent it rests on.
   */
  async requireDisclosureConsent(
    submissionId: string,
    actor: AuthenticatedUser,
  ): Promise<{
    submission: RfqInsurerWithParents;
    customerId: string;
    consentRecordId: string;
  }> {
    const submission = await this.rfqs.findInsurerSubmissionById(submissionId);
    if (!submission) {
      throw new NotFoundException('RFQ submission not found');
    }
    try {
      await this.assertCustomerVisible(
        submission.rfq.opportunity.customerId,
        actor,
      );
    } catch {
      throw new NotFoundException('RFQ submission not found');
    }
    const customerId = submission.rfq.opportunity.customerId;
    const consent = (
      await this.rfqs.activeDisclosureConsents(customerId, [
        submission.insurerId,
      ])
    ).get(submission.insurerId);
    if (consent === undefined) {
      throw new UnprocessableEntityException(
        refusal(
          'RFQ_SEND_HELD_NO_CONSENT',
          'The customer has not consented to sharing data with this insurer, so the request is not sent to it (owner decision 218 ruling 3).',
        ),
      );
    }
    return { submission, customerId, consentRecordId: consent.id };
  }

  async markInsurerSent(
    submissionId: string,
    actor: AuthenticatedUser,
    options: {
      /** The labels of the boxes that left — never their values (module 19 part 0 item 2). */
      sentBoxLabels?: readonly string[];
      /** `PORTAL` when the company reads the request inside this system (module 19 item 10). */
      channel?: 'DOWNLOADED_BY_EMPLOYEE' | 'PORTAL';
      /** The application whose answers were among the boxes, so that its own page says where they went. */
      filledFormId?: string | null;
      /** Further writes that must commit or fail WITH the send — the portal's gate row. */
      alsoInTransaction?: (
        tx: TenantTransactionClient,
        sent: { sentAt: Date; consentRecordId: string },
      ) => Promise<void>;
    } = {},
  ): Promise<RfqInsurerWithParents> {
    const channel = options.channel ?? 'DOWNLOADED_BY_EMPLOYEE';
    const submission = await this.rfqs.findInsurerSubmissionById(submissionId);
    if (!submission) {
      throw new NotFoundException('RFQ submission not found');
    }
    try {
      await this.assertCustomerVisible(
        submission.rfq.opportunity.customerId,
        actor,
      );
    } catch {
      // The same conflation every read on this service uses: a submission in
      // somebody else's book is indistinguishable from one that does not exist.
      throw new NotFoundException('RFQ submission not found');
    }

    /*
     * ⛔ THE SEND TIME IS STAMPED IN THE SAME WRITE AS THE STATUS.
     *
     * Two writes would leave a window in which a row reads SENT with no send time — and the
     * follow-up sweep selects on STATUS, so it would pick that row up and have no clock to run.
     * The engine's `data` passthrough is what makes the pair atomic, and it is the same mechanism
     * `transitionInsurer` uses for `respondedAt`.
     */
    /*
     * 🔴 OWNER DECISION 218 RULING 3 — «شركةٌ لم يوافق العميلُ عليها لا تستلمُ بياناتِه».
     *
     * A NEW REFUSAL BY THE OWNER, and it is enforced HERE, in the api, on the one route that
     * sends: no screen state can get around it. The consent read is for THIS customer and THIS
     * insurer by id — a consent that names another company, or names none, opens nothing.
     * ⛔ ONLY THIS COMPANY IS HELD. The route acts on one line, so the others are untouched by
     * construction and are sent by their own calls.
     */
    const customerId = submission.rfq.opportunity.customerId;
    const consent = (
      await this.rfqs.activeDisclosureConsents(customerId, [
        submission.insurerId,
      ])
    ).get(submission.insurerId);
    if (consent === undefined) {
      throw new UnprocessableEntityException(
        refusal(
          'RFQ_SEND_HELD_NO_CONSENT',
          'The customer has not consented to sharing data with this insurer, so the request is not sent to it (owner decision 218 ruling 3). Record the consent for this insurer, then send. The other insurers on the request are not affected.',
        ),
      );
    }

    /*
     * 🔴 ITEM 3 — «Every send writes one data-transfer row in the same transaction … No row, no
     * send». The row is written INSIDE the transition's transaction, so the two commit or fail
     * together; and a deferred constraint trigger on `RFQInsurer` refuses any commit that moved
     * a line to SENT without one, so the rule holds for a writer that is not this method.
     */
    const sentAt = new Date();
    await this.workflow.transition({
      entityType: 'RFQInsurer',
      entityId: submissionId,
      toStatus: 'SENT',
      actorUserId: actor.id,
      data: {
        sentAt,
        sendChannel: channel,
        filledFormId: options.filledFormId ?? null,
      },
      inTransaction: async (tx) => {
        if (
          options.filledFormId &&
          !(await staysFinished(tx, options.filledFormId))
        )
          throw new ConflictException(
            refusal(
              'RFQ_APPLICATION_REOPENED_MEANWHILE',
              'The application this request carries was opened for correction since it was read.',
            ),
          );
        await tx.dataTransferRecord.create({
          data: {
            rfqInsurerId: submissionId,
            filledFormId: options.filledFormId ?? null,
            insurerId: submission.insurerId,
            customerId,
            purpose: 'SHARING_WITH_INSURER',
            consentRecordId: consent.id,
            dataCategories: [...RFQ_PACKAGE_DATA_CATEGORIES],
            sentBoxLabels: [...(options.sentBoxLabels ?? [])],
            channel,
            sentByUserId: actor.id,
            sentAt,
          },
        });
        await options.alsoInTransaction?.(tx, {
          sentAt,
          consentRecordId: consent.id,
        });
      },
    });

    await this.safeAudit({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'RFQInsurer',
      entityId: submissionId,
      beforeValue: { status: submission.status, sentAt: null },
      afterValue: { status: 'SENT', sentAtRecorded: true },
    });

    const updated = await this.rfqs.findInsurerSubmissionById(submissionId);
    if (!updated) {
      throw new NotFoundException('RFQ submission not found');
    }
    return updated;
  }

  async transitionInsurer(
    submissionId: string,
    dto: TransitionRfqInsurerDto,
    actor: AuthenticatedUser,
  ): Promise<RfqInsurerWithParents> {
    const submission = await this.rfqs.findInsurerSubmissionById(submissionId);
    if (!submission) {
      throw new NotFoundException('RFQ submission not found');
    }
    try {
      await this.assertCustomerVisible(
        submission.rfq.opportunity.customerId,
        actor,
      );
    } catch {
      throw new NotFoundException('RFQ submission not found');
    }

    // Deliberately NOT gated on the Opportunity's market phase (unlike
    // createRfq / addInsurers): recording what an insurer actually did is a
    // factual log — a late QUOTED or DECLINED that lands after the business
    // was placed elsewhere is still worth capturing. The workflow engine's
    // own legal-move map (WORKFLOW_TRANSITIONS.RFQInsurer) is the only gate.

    // A terminal response stamps respondedAt alongside the status, in the
    // same write; VIEWED / NO_RESPONSE do not (an insurer can still respond
    // after either).
    /*
     * 🔴 MESSAGE 74 ROW 7h — THE REASON RIDES IN THE SAME WRITE AS THE STATUS.
     *
     * ⛔ NEVER A SECOND UPDATE AFTERWARDS. A decline and its reason are one fact, and two writes
     * is a window in which a submission is DECLINED with no reason — which the database's own
     * `RFQInsurer_decline_reason_needs_a_decline` would not even catch, because the second write
     * would be the one that sets it.
     *
     * ⚠️ AND THE REASON IS CARRIED ONLY ON A DECLINE, which is a guard against the CALLER rather
     * than against the register: a `QUOTED` payload that happens to carry `declineReasonCode`
     * would otherwise reach a CHECK constraint as a 500 with no named code — the `@IsOptional()`
     * lesson message 73 paid for one DTO over.
     */
    const declined = dto.toStatus === 'DECLINED';
    const data =
      dto.toStatus === 'QUOTED' || declined
        ? {
            respondedAt: new Date(),
            ...(declined
              ? {
                  declineReasonCode: dto.declineReasonCode ?? null,
                  declineNote: dto.declineNote ?? null,
                }
              : {}),
          }
        : undefined;

    await this.workflow.transition({
      entityType: 'RFQInsurer',
      entityId: submissionId,
      toStatus: dto.toStatus,
      actorUserId: actor.id,
      data,
    });

    const updated = await this.rfqs.findInsurerSubmissionById(submissionId);
    if (!updated) {
      throw new NotFoundException('RFQ submission not found');
    }
    return updated;
  }

  /**
   * 🔴 OWNER DECISION 150 RULING 1 — THE LIST OPENS FROM THE SIDEBAR NOW, AND DOOR FOUR IS
   * UNCHANGED BY IT.
   *
   * This route used to refuse "neither filter" outright, so `/rfqs` reached from the navigation
   * rendered one sentence and nothing else. The refusal was not arbitrary: an UNFILTERED list
   * handed to a reader admitted by a CUSTOMER-FILE ANCHOR would be the blanket key the anchor
   * design refused.
   *
   * ⟶ IT IS STILL REFUSED, AND BY THE FILTER RATHER THAN BY A 422. The book-wide branch is
   *   scoped by OWNERSHIP, exactly as `/policies` and `/claims` are: a caller holding
   *   `customer-file.all-owners.read` reaches the whole book, everybody else is pinned to
   *   Customers they own. ⚠️ An anchored reader holds neither — measured 2026-11-18, that code
   *   is PLACEMENT + MANAGER + EXEC and the Compliance Officer and DPO hold none of it — and
   *   owns no customer, so their book-wide list is EMPTY. The anchor is consultable on the
   *   `customerId` branch and nowhere else, which is what it was always for.
   *
   * ⛔ The anchor is NOT consulted here, and must never be: an anchor is per customer, and a
   * list it widened would be a list whose scope the anchor does not bound.
   */
  async list(
    query: ListRfqsQueryDto,
    actor: AuthenticatedUser,
  ): Promise<Paginated<RfqListRowForWire>> {
    const { opportunityId, customerId } = query;
    if (opportunityId && customerId) {
      throw new UnprocessableEntityException(
        refusal(
          'POLICY_FILTER_OPPORTUNITY_OR_CUSTOMER',
          'Provide at most one of opportunityId or customerId.',
        ),
      );
    }
    if (!opportunityId && !customerId) {
      const filter = {
        ownerUserId: this.canReachAnyCustomer(actor) ? null : actor.id,
        search: query.search,
      };
      const window = pageWindow(query.page, query.pageSize);
      const [rows, total] = await Promise.all([
        this.rfqs.findManyForActor(filter, window),
        this.rfqs.countForActor(filter),
      ]);
      return {
        items: rows.map(rfqListRowForWire),
        total,
        page: window.page,
        pageSize: window.pageSize,
      };
    }
    if (opportunityId) {
      /*
       * THE OPPORTUNITY FILTER IS NOT ANCHORED, DELIBERATELY, and it already refuses an
       * anchored-only reader through `assertCustomerVisible` below it. That is the right answer
       * rather than an oversight: an anchor is per CUSTOMER, and an Opportunity is a placement-path
       * object whose own id a reader outside that path has no way to know. Anchoring it would also
       * reopen the thing the design refused — a filter whose scope the anchor does not bound.
       */
      await this.assertOpportunityVisible(
        opportunityId,
        actor,
        'Opportunity not found',
      );
      return wholeSet(
        (await this.rfqs.findRfqsByOpportunityId(opportunityId)).map(
          rfqListRowForWire,
        ),
      );
    }

    /*
     * DOOR FOUR ON THE LIST. `customerId` is REQUIRED here by the refusal at the top of this
     * method — exactly one of the two filters, never neither — so an UNFILTERED list is not a
     * thing this route can produce. That matters more for an anchored reader than for anybody
     * else: an unfiltered list handed to a reader whose anchor is one customer would be the
     * blanket key the whole design refused.
     */
    const anchor = await this.resolveCustomerReadAccess(
      customerId as string,
      actor,
    );
    const rows = await this.rfqs.findRfqsByCustomerId(customerId as string);
    if (anchor) {
      await this.auditAnchoredRead(
        actor,
        { type: 'Customer', id: customerId as string },
        customerId as string,
        'rfq-list',
        anchor,
        { rfqCount: rows.length },
      );
    }
    return wholeSet(rows.map(rfqListRowForWire));
  }

  /**
   * DOOR FOUR's visibility decision, factored out so the LIST and the DETAIL cannot disagree.
   *
   * Returns `null` when the ownership filter admits the caller — the ordinary path, costing no
   * anchor query and writing no audit row — and the anchor when it is the anchor that admitted
   * them. Throws the same NotFound the ownership filter throws when neither does, because a 403
   * would confirm that another officer's record exists.
   */
  private async resolveCustomerReadAccess(
    customerId: string,
    actor: AuthenticatedUser,
  ): Promise<CustomerFileAnchor | null> {
    const customer = await this.customers.findById(customerId);
    if (!customer) throw new NotFoundException('Customer not found');
    if (this.canReachAnyCustomer(actor) || customer.ownerUserId === actor.id) {
      return null;
    }
    const anchor = await this.anchors.resolve(customerId, actor);
    if (!anchor) throw new NotFoundException('Customer not found');
    return anchor;
  }

  /** `opportunity.customerId` is resolved for the web RFQ detail page's
   * consent-capture control (Part D §5.1 touchpoint #4, RFQ/market
   * placement) — RFQ itself has no direct customerId, only via its parent
   * Opportunity, which `findVisibleRfq` already resolves for the visibility
   * check. */
  async get(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<
    RfqForWire & {
      opportunity: { customerId: string };
      responsibleName: string | null;
      article15DExemption:
        | (RfqArticle15DExemption & {
            lacksEvidence: boolean;
            /** 🔴 OWNER DECISION 159 RULING 4 — the attached message, by its date and its
             *  means. `null` for exemptions 1-4 (no evidence by CHECK) and for an exemption 5
             *  still carrying the mark. */
            evidence: { channel: InteractionChannel; sentAt: Date } | null;
            /** ⛔ The relation itself does not travel. Named here as `undefined` so the
             *  compiler keeps it off the wire rather than letting the raw join ride along. */
            evidenceCommunicationLog: undefined;
          })
        | null;
      article15DAlerts: Article15DPremiumAlert[];
    }
  > {
    const { rfq, opportunityCustomerId, anchor } = await this.findReadableRfq(
      id,
      actor,
    );
    if (anchor) {
      await this.auditAnchoredRead(
        actor,
        { type: 'RFQ', id: rfq.id },
        opportunityCustomerId,
        'rfq',
        anchor,
      );
    }
    /*
     * ART. 15/d ON THE RECORD — decision 129's criterion 7 and the owner's own flow.
     *
     * «الإعفاء يُخزَّن مع الطلب، و«اختاره:» واسم الموظف» — the exemption is stored WITH the
     * request, and the record names who chose it. A row nobody can see is not a record: the
     * whole value of the exemption is that an inspector, and the office itself, can read what
     * the request was sent under.
     *
     * The ALERTS come with it. An art. 15/d/4 warning that lives only in a table is a warning
     * nobody receives, which reads exactly like no breach — and OWNER DECISION 126's shape is
     * that the system WARNS, which is a thing somebody has to be able to see.
     *
     * ⚠️ Both reads are tenant-scoped and both return NULL/empty for the overwhelming majority
     * of requests, which is the point: 84.3% of them rest on nothing because they reached three.
     */
    const [article15DExemption, article15DAlerts] = await Promise.all([
      this.article15D.findExemptionForRfq(rfq.id),
      this.article15D.findAlertsForRfq(rfq.id),
    ]);
    /* MODULE 16 item 15 — whoever the request was handed to, else whoever issued it. */
    const responsibleUserId = rfq.responsibleUserId ?? rfq.issuedByUserId;
    const names = await this.users.displayNamesForUserIds([responsibleUserId]);
    return {
      ...rfqForWire(rfq),
      opportunity: { customerId: opportunityCustomerId },
      responsibleName:
        responsibleUserId === null
          ? null
          : (names.get(responsibleUserId) ?? null),
      /*
       * 🔴 OWNER DECISION 139 ruling 2 — THE MARK «بلا إثبات», DERIVED HERE AND SENT.
       *
       * «الإعفاء موسوم «بلا إثبات» على الطلب، وفي دفتر الأفعال المعلَنة للتفتيش، حتى تُرفَق
       * المراسلة.»
       *
       * Computed by `exemptionLacksEvidence` and put ON THE WIRE rather than left for the
       * screen to work out. The screen HAS the facts — `evidenceCommunicationLogId` is in
       * this payload — so deriving it there would compile and be right today, and would be
       * a SECOND HOME for the rule the moment either half changes. The web cannot import
       * the api's config, so the only way to keep one home is to send the answer.
       */
      article15DExemption:
        article15DExemption === null
          ? null
          : {
              ...article15DExemption,
              lacksEvidence: exemptionLacksEvidence(article15DExemption),
              /*
               * 🔴 OWNER DECISION 159 RULING 4 — THE ATTACHED MESSAGE, NAMED.
               *
               * «موافقة على كلمات قائمة الاختيار نفسها» — her ruling names the words the
               * CANDIDATE ROW already prints, so the screen needs no new word: the same date
               * and the same means, now beside the evidence label instead of beside a radio.
               *
               * ⛔ AND THE JOIN ITSELF LEAVES THE WIRE. `evidenceCommunicationLog` is set
               * `undefined` so the relation's own key cannot ride along beside the resolved
               * one — the raw-join-as-payload shape message 45 §2 caught its own author
               * committing. `null` is exemptions 1-4 and an unattached exemption 5 alike, and
               * the screen tells them apart by `lacksEvidence`, which is already derived.
               */
              evidence: article15DExemption.evidenceCommunicationLog,
              evidenceCommunicationLog: undefined,
            },
      article15DAlerts,
    };
  }

  listSelectableInsurers(): Promise<SelectableInsurer[]> {
    return this.rfqs.findSelectableInsurers();
  }

  /**
   * Process 12 — log one broker<->insurer exchange on an RFQ (an insurer's
   * query, or the broker's answer / additional-information note). A factual
   * log: no workflow status, no maker/checker, and deliberately NOT gated on
   * the Opportunity's market phase — a late clarification after the business
   * was placed elsewhere is still worth recording (same reasoning as
   * `transitionInsurer`). `customerId` is backfilled from the RFQ's
   * Opportunity so the row also surfaces on that customer's file.
   */
  /**
   * 🔴 OWNER DECISION 139 ruling 4 — attach the evidence to an exemption that has none.
   *
   * THIS METHOD'S ONLY JOB IS VISIBILITY AND THE CUSTOMER. `findVisibleRfq` is what makes a
   * request for somebody else's customer a 404 rather than a refusal that confirms the record
   * exists, and it is where the opportunity's OWN customer comes from — which is the fact
   * `Article15DService` needs and must never take from the caller, or the wrong-customer refusal
   * could be defeated by naming a different one.
   *
   * Everything about what counts as evidence is decided in `Article15DService.attachEvidence`,
   * through the same `resolveEvidence` the original choice went through.
   */
  /**
   * 🔴 OWNER DECISION 143 — WHAT THE «إرفاق المراسلة» BUTTON OFFERS.
   *
   * THE SAME VISIBILITY RULE AS THE ATTACH ITSELF, and that is the whole reason this is here
   * rather than on the compliance service. `findVisibleRfq` makes a request for somebody else's
   * customer a 404 rather than an empty list — an empty list is an answer, and answering "this
   * customer has no approved inbound correspondence" about a customer the caller may not see is
   * a disclosure dressed as nothing.
   *
   * It is also where the customer comes from, for the reason the attach records: taken from the
   * caller, a picker could be made to list ANY customer's correspondence.
   */
  async listArticle15DEvidenceOptions(
    rfqId: string,
    actor: AuthenticatedUser,
  ): Promise<{ id: string; channel: InteractionChannel; sentAt: Date }[]> {
    const { opportunityCustomerId } = await this.findVisibleRfq(rfqId, actor);
    return this.article15D.evidenceOptionsFor(opportunityCustomerId);
  }

  async attachArticle15DEvidence(
    rfqId: string,
    dto: AttachArticle15DEvidenceDto,
    actor: AuthenticatedUser,
  ): Promise<{ attached: true }> {
    const { opportunityCustomerId } = await this.findVisibleRfq(rfqId, actor);
    return this.article15D.attachEvidence({
      rfqId,
      customerId: opportunityCustomerId,
      evidenceCommunicationLogId: dto.evidenceCommunicationLogId,
    });
  }

  async logCommunication(
    rfqId: string,
    dto: LogRfqCommunicationDto,
    actor: AuthenticatedUser,
  ): Promise<CommunicationLog> {
    const { rfq, opportunityCustomerId } = await this.findVisibleRfq(
      rfqId,
      actor,
    );

    if (
      dto.rfqInsurerId !== undefined &&
      !rfq.insurerSubmissions.some((s) => s.id === dto.rfqInsurerId)
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'SUBMISSION_NOT_ON_THIS_REQUEST',
          `Submission ${dto.rfqInsurerId} is not on RFQ ${rfqId} — omit rfqInsurerId to address the whole panel, or pass one of this RFQ's shortlisted insurers.`,
        ),
      );
    }

    const sentAt =
      dto.occurredAt !== undefined
        ? parseHistoricalInstant(dto.occurredAt, 'occurredAt')
        : undefined;

    const row = await this.rfqs.createCommunication({
      rfqId,
      rfqInsurerId: dto.rfqInsurerId,
      customerId: opportunityCustomerId,
      direction: dto.direction,
      channel: dto.channel,
      subject: dto.subject,
      body: dto.body,
      loggedByUserId: actor.id,
      sentAt,
    });

    // Structural metadata only — the free-text `subject` / `body` are
    // Confidential (loss history, sums insured) and never go into an
    // AuditLogEntry (ibms-brain/meta/lex/sensitive-data-handling.md), exactly
    // like CRM's interaction audit which logs channel/occurredAt but not the
    // `summary`.
    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'RfqCommunication',
      entityId: row.id,
      customerId: opportunityCustomerId,
      afterValue: {
        rfqId,
        rfqInsurerId: dto.rfqInsurerId ?? null,
        direction: dto.direction,
        channel: dto.channel,
        sentAt: row.sentAt.toISOString(),
      },
    });

    return row;
  }

  async listCommunications(
    rfqId: string,
    actor: AuthenticatedUser,
  ): Promise<RfqCommunicationRow[]> {
    const { opportunityCustomerId, anchor } = await this.findReadableRfq(
      rfqId,
      actor,
    );
    if (anchor) {
      await this.auditAnchoredRead(
        actor,
        { type: 'RFQ', id: rfqId },
        opportunityCustomerId,
        'communications',
        anchor,
      );
    }
    return this.rfqs.findCommunicationsByRfqId(rfqId);
  }

  /**
   * The nightly follow-up sweep (also runnable on demand from a test). For
   * each still-open submission (SENT / VIEWED) whose RFQ's business-day
   * `followUpThresholdDays` has elapsed since `sentAt`:
   *   1. stamp `followUpAlertSentAt` + write an audit row (race-safe —
   *      `stampFollowUpAlert` is conditional on it still being null, so a
   *      re-run / concurrent sweep does not re-alert);
   *   2. (backlog Part C #12) move it SENT/VIEWED -> NO_RESPONSE through the
   *      workflow engine. The engine's status-conditional write is the
   *      race backstop: a concurrent manual QUOTED/DECLINED makes this a
   *      no-op (ConflictException, or an illegal-move 422 from a terminal
   *      state) — caught and counted as `transitionSkipped`, not `failed`.
   *      `respondedAt` is left null — NO_RESPONSE means no response.
   *
   * A submission whose `(rfqId, insurerId)` already has a current
   * `Quotation` (backlog Part C #13) is dropped up front — an insurer that
   * quoted is not "silent" even if its best-effort `RFQInsurer -> QUOTED`
   * move failed on capture, so it must not be auto-marked NO_RESPONSE
   * (ibms-brain/meta/context/policy-lifecycle.md § RFQ follow-up:
   * `RFQInsurer.status` is not the authoritative "has this insurer quoted?"
   * signal — the `Quotation` table is).
   *
   * Per-row isolation so one bad row does not abandon the rest of the run
   * (same shape as CrossSellDetectionScheduler).
   */
  async runFollowUpScan(actorUserId: string): Promise<FollowUpScanResult> {
    const now = new Date();
    const candidates = await this.rfqs.findOpenSubmissionsForFollowUp();

    // One query for every candidate RFQ: which (rfqId, insurerId) pairs
    // already have a current Quotation. Cheap at Domain B's current volume;
    // revisit alongside `findOpenSubmissionsForFollowUp`'s own pagination
    // TODO if real RFQ traffic arrives.
    const quotedKeys = new Set(
      (
        await this.rfqs.findCurrentQuotationKeys([
          ...new Set(candidates.map((c) => c.rfqId)),
        ])
      ).map((k) => `${k.rfqId}::${k.insurerId}`),
    );

    let due = 0;
    let alerted = 0;
    /*
     * OWNER DECISION 167/11 — A ROW THAT WAS NEVER SENT HAS NO CLOCK TO RUN.
     *
     * `findOpenSubmissionsForFollowUp` selects SENT/VIEWED only, so a READY_TO_SEND row cannot
     * reach here today — but `sentAt` is nullable now and the COMPILER is what found this: it
     * refused `isFollowUpDue(submission.sentAt, …)` by name. Counted rather than silently
     * `continue`d, because if this figure is ever non-zero the selection has been widened and the
     * sweep is looking at requests that never left the office.
     */
    let notSentYet = 0;
    let autoNoResponse = 0;
    let transitionSkipped = 0;
    let skippedQuoted = 0;
    let failed = 0;

    for (const submission of candidates) {
      if (quotedKeys.has(`${submission.rfqId}::${submission.insurerId}`)) {
        skippedQuoted += 1;
        continue;
      }
      if (submission.sentAt === null) {
        notSentYet += 1;
        continue;
      }
      /*
       * 🔴 THIS COMPANY'S WEEK — owner decision 200 ruling 2, and this is the case her own words
       * describe: *«ايمتى بترد حتى ولو هما مختلقين بس بنحسب ع كل منظمة ايمتى بتعطل»*. One RFQ goes
       * to several insurers; each had the same number of working days and they do not end on the
       * same date.
       */
      const calendar = businessDayOptionsFor(
        await this.calendars.forCounterparty(submission.insurerId ?? null, now),
      );
      if (
        !isFollowUpDue(
          submission.sentAt,
          submission.followUpThresholdDays ??
            submission.rfq.followUpThresholdDays,
          now,
          calendar,
        )
      ) {
        continue;
      }
      due += 1;
      try {
        const stamped = await this.rfqs.stampFollowUpAlert(submission.id, now);
        if (stamped === 1) {
          alerted += 1;
          await this.safeAudit({
            userId: actorUserId,
            action: 'UPDATE',
            entityType: 'RFQInsurer',
            entityId: submission.id,
            afterValue: {
              followUpAlert: true,
              rfqId: submission.rfqId,
              insurerId: submission.insurerId,
              followUpThresholdDays:
                submission.followUpThresholdDays ??
                submission.rfq.followUpThresholdDays,
              sentAt: submission.sentAt?.toISOString() ?? null,
            },
          });
        }

        try {
          await this.workflow.transition({
            entityType: 'RFQInsurer',
            entityId: submission.id,
            toStatus: 'NO_RESPONSE',
            actorUserId,
          });
          autoNoResponse += 1;
        } catch (err) {
          if (
            err instanceof ConflictException ||
            err instanceof UnprocessableEntityException
          ) {
            transitionSkipped += 1;
            this.logger.log(
              `RFQ follow-up sweep: submission ${submission.id} not moved to NO_RESPONSE (${(err as Error).message}) — the insurer responded concurrently.`,
            );
          } else {
            throw err;
          }
        }
      } catch (err) {
        failed += 1;
        this.logger.error(
          `RFQ follow-up sweep: submission ${submission.id} failed (${(err as Error).message}) — continuing; next run will retry.`,
        );
      }
    }

    return {
      candidates: candidates.length,
      due,
      alerted,
      autoNoResponse,
      transitionSkipped,
      skippedQuoted,
      notSentYet,
      failed,
    };
  }
}
