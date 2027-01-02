import { Injectable, NotFoundException } from '@nestjs/common';

import type { AuthenticatedUser } from '../auth/auth.types';
import { PermissionsService } from '../rbac/services/permissions.service';
import { RecordFileRepository } from '../../repositories/record-file.repository';
import { CustomerRepository } from '../../repositories/customer.repository';
import { UserRepository } from '../../repositories/user.repository';
import {
  buildJourney,
  CUSTOMER_FILE_TABS,
  JOURNEY_CREATE_PERMISSION,
  nextStep,
  OPPORTUNITY_FILE_TABS,
  NEEDS_ASSESSMENT_FILE_TABS,
  RFQ_FILE_TABS,
  type FileTab,
  type FileTabKind,
  type FileTabSpec,
  type JourneyStage,
  type JourneyStep,
} from './customer-file.config';

function holdsAny(
  granted: ReadonlySet<string>,
  codes: readonly string[],
): boolean {
  return codes.some((code) => granted.has(code));
}

export interface RecordFile {
  /**
   * The responsible employee's NAME — owner decision 183 ruling 2: *«يظهر باسمه (لا برمز)»*.
   *
   * ⛔ The ID IS NOT SENT. `Customer.ownerUserId` already reaches the wire on the customer
   * payload and is needed there (the owner filter posts it back), but this field is the one the
   * HEADER renders, and a screen holding both would eventually print the wrong one —
   * `check:rendered-identifiers` exists because that has happened.
   *
   * `null` when the owner's user row is gone, which is a real state: a `User` can be deactivated
   * while the customers they signed up keep their `ownerUserId`. ⚠️ The screen shows nothing
   * then rather than an id — an absence is honest and an id is noise.
   */
  ownerName: string | null;
  tabs: FileTab[];
  journey: JourneyStep[];
  /** The ONE primary act, or null. Owner decision 182 ruling 5. */
  nextStep: JourneyStage | null;
}

/**
 * A customer's file and an opportunity's file — owner decisions 182 and 183.
 *
 * ## THE GATING, WHICH IS `home.service.ts`'s SHAPE
 *
 * The route is gated on the screen's own permission; each TAB is gated on the permission that
 * guards the screen its records live on, and a reader without it does not get the tab
 * (182 ruling 6: «التبويب الذي لا يملك قراءته لا يظهر»). ⛔ No permission code is minted.
 *
 * ## ⚠️ AND A TAB THE READER CANNOT SEE IS NOT COUNTED EITHER
 *
 * The filter runs BEFORE the count, not after. A count that runs and is then discarded is still
 * a read of the office's book on behalf of somebody who may not have it — and on a customer's
 * file that read is about one named person, which makes the distinction sharper here than on the
 * home screen.
 */
@Injectable()
export class RecordFileService {
  constructor(
    private readonly repo: RecordFileRepository,
    private readonly customers: CustomerRepository,
    private readonly users: UserRepository,
    private readonly permissions: PermissionsService,
  ) {}

  async forCustomer(
    user: AuthenticatedUser,
    customerId: string,
  ): Promise<RecordFile> {
    const customer = await this.customers.findById(customerId);
    /*
     * ⚠️ 404 RATHER THAN AN EMPTY FILE. The read is tenant-scoped, so a customer in another
     * office is already invisible here — and answering with empty tabs would tell a reader the
     * customer exists and has nothing, which is a different and false fact.
     */
    if (!customer) throw new NotFoundException();

    const granted = await this.permissions.getCodesForRoles(user.roleIds);
    const tabs: FileTab[] = [];
    for (const tab of CUSTOMER_FILE_TABS) {
      if (!holdsAny(granted, tab.permission)) continue;
      tabs.push({
        kind: tab.kind,
        count: await this.countCustomerTab(tab.kind, customerId),
        href: tab.href(customerId, customerId),
      });
    }

    /*
     * THE JOURNEY. ⚠️ Its stage counts are read REGARDLESS of the tab gating, deliberately: the
     * journey says whether a stage HAPPENED, which is a fact about the record rather than a list
     * of records — and a reader who cannot open the RFQ screen can still legitimately be told
     * this customer has reached that stage. What they get instead of a link is PLAIN TEXT, which
     * is 182 ruling 6's own answer and is what `journeyHref` returns null for.
     *
     * ⚠️ AND IT IS THE SHARED HELPER, which message 66 §6 is what forced: the needs assessment's
     * file shows the SAME customer journey, and two copies of it would disagree the first time
     * one of them gained a stage.
     */
    const journey = await this.customerJourney(granted, customerId);

    return {
      ownerName: await this.users.displayNameForUserId(customer.ownerUserId),
      tabs,
      journey,
      nextStep: nextStep(journey, (stage) =>
        holdsAny(granted, JOURNEY_CREATE_PERMISSION[stage]),
      ),
    };
  }

  async forOpportunity(
    user: AuthenticatedUser,
    opportunityId: string,
  ): Promise<RecordFile> {
    const ownerUserId = await this.repo.ownerOfOpportunity(opportunityId);
    if (ownerUserId === null) throw new NotFoundException();

    const granted = await this.permissions.getCodesForRoles(user.roleIds);
    const tabs: FileTab[] = [];
    for (const tab of OPPORTUNITY_FILE_TABS) {
      if (!holdsAny(granted, tab.permission)) continue;
      tabs.push({
        kind: tab.kind,
        count: await this.countOpportunityTab(tab.kind, opportunityId),
        href: tab.href(opportunityId, opportunityId),
      });
    }

    /* The shared helper — the RFQ's file shows this same opportunity journey. */
    const journey = await this.opportunityJourney(granted, opportunityId);

    return {
      /* Owner decision 183 ruling 1: the opportunity's responsible employee IS its customer's. */
      ownerName: await this.users.displayNameForUserId(ownerUserId),
      tabs,
      journey,
      nextStep: nextStep(journey, (stage) =>
        holdsAny(granted, JOURNEY_CREATE_PERMISSION[stage]),
      ),
    };
  }

  /**
   * `GET /needs-assessments/:id/file` — owner message 66 §6, decision 182 ruling 8.
   *
   * ⚠️ THE JOURNEY IS THE CUSTOMER'S, read from the assessment's own position on it. An
   * assessment is a STAGE of one customer's path, not a path of its own, so building a second
   * journey here would be a second answer to «where has this customer got to» — and the two would
   * disagree the first time one of them gained a stage.
   *
   * ⛔ AND THE CUSTOMER IS REACHED THROUGH THE RISK PROFILE. `NeedsAssessment` carries no
   * `customerId`; see `customerOfNeedsAssessment`.
   */
  async forNeedsAssessment(
    user: AuthenticatedUser,
    needsAssessmentId: string,
  ): Promise<RecordFile> {
    const customerId =
      await this.repo.customerOfNeedsAssessment(needsAssessmentId);
    /*
     * ⚠️ 404 RATHER THAN AN EMPTY FILE, and the read is tenant-scoped, so an assessment in
     * another office is already invisible — answering with empty tabs would tell a reader it
     * exists and holds nothing, which is a different and false fact.
     */
    if (customerId === null) throw new NotFoundException();
    const customer = await this.customers.findById(customerId);
    if (!customer) throw new NotFoundException();

    const granted = await this.permissions.getCodesForRoles(user.roleIds);
    const tabs = await this.tabsFor(
      NEEDS_ASSESSMENT_FILE_TABS,
      granted,
      needsAssessmentId,
      (kind) =>
        this.countNeedsAssessmentTab(kind, needsAssessmentId, customerId),
      /* Two of the three tabs count the CUSTOMER's records, so that is where they must link. */
      customerId,
    );

    const journey = await this.customerJourney(granted, customerId);
    return {
      ownerName: await this.users.displayNameForUserId(customer.ownerUserId),
      tabs,
      journey,
      nextStep: nextStep(journey, (stage) =>
        holdsAny(granted, JOURNEY_CREATE_PERMISSION[stage]),
      ),
    };
  }

  /**
   * `GET /rfqs/:id/file` — owner message 66 §6.
   *
   * The journey is its OPPORTUNITY's, for the same reason the assessment's is its customer's: an
   * RFQ is a stage of one opportunity's path.
   */
  async forRfq(user: AuthenticatedUser, rfqId: string): Promise<RecordFile> {
    const context = await this.repo.contextOfRfq(rfqId);
    if (context === null) throw new NotFoundException();
    const customer = await this.customers.findById(context.customerId);
    if (!customer) throw new NotFoundException();

    const granted = await this.permissions.getCodesForRoles(user.roleIds);
    const tabs = await this.tabsFor(RFQ_FILE_TABS, granted, rfqId, (kind) =>
      this.countRfqTab(kind, rfqId),
    );

    const journey = await this.opportunityJourney(
      granted,
      context.opportunityId,
    );
    return {
      /* Owner decision 183 ruling 1: an RFQ's responsible employee is its customer's. */
      ownerName: await this.users.displayNameForUserId(customer.ownerUserId),
      tabs,
      journey,
      nextStep: nextStep(journey, (stage) =>
        holdsAny(granted, JOURNEY_CREATE_PERMISSION[stage]),
      ),
    };
  }

  /**
   * The gated, counted tab list for one record.
   *
   * ⚠️ THE FILTER RUNS BEFORE THE COUNT, which is this service's own stated rule: a count that
   * runs and is then discarded is still a read of the office's book on behalf of somebody who may
   * not have it, and on a record's file that read is about one named customer.
   */
  private async tabsFor(
    specs: readonly FileTabSpec[],
    granted: ReadonlySet<string>,
    recordId: string,
    count: (kind: FileTabKind) => Promise<number>,
    /*
     * The record a tab's COUNT is about, where that is not this record — the customer, for the
     * needs assessment's two tabs that count the customer's opportunities and interactions
     * (owner decision 197 ruling 1). ⚠️ It DEFAULTS to `recordId`, so every spec whose href
     * ignores the second argument is unchanged by construction rather than by review.
     */
    relatedId?: string,
  ): Promise<FileTab[]> {
    const tabs: FileTab[] = [];
    for (const spec of specs) {
      if (!holdsAny(granted, spec.permission)) continue;
      tabs.push({
        kind: spec.kind,
        count: await count(spec.kind),
        href: spec.href(recordId, relatedId ?? recordId),
      });
    }
    return tabs;
  }

  private countNeedsAssessmentTab(
    kind: FileTabKind,
    needsAssessmentId: string,
    customerId: string,
  ): Promise<number> {
    switch (kind) {
      case 'insurance_programs':
        return this.repo.countProgramsForNeedsAssessment(needsAssessmentId);
      case 'opportunities':
        return this.repo.countOpportunitiesFor(customerId);
      case 'activity':
        return this.repo.countInteractionsFor(customerId);
      default:
        /*
         * ⛔ UNREACHABLE BY CONSTRUCTION — `NEEDS_ASSESSMENT_FILE_TABS` declares exactly three
         * kinds and this switch covers all three. It throws rather than returning 0, because a
         * zero for a tab nobody meant to add reads as «none of those exist» and is the quietest
         * possible wrong answer.
         */
        throw new Error(`no count for needs-assessment tab ${kind}`);
    }
  }

  private countRfqTab(kind: FileTabKind, rfqId: string): Promise<number> {
    switch (kind) {
      case 'insurers':
        return this.repo.countInsurersForRfq(rfqId);
      case 'quotations':
        return this.repo.countQuotationsForRfq(rfqId);
      case 'activity':
        /*
         * ⚠️ AN RFQ HAS NO `Interaction` ROWS OF ITS OWN — `Interaction` hangs off a CUSTOMER
         * (Process 10's CRM timeline). Its activity tab therefore counts the QUOTATIONS that came
         * back, which is what «what has happened on this request» means for an RFQ, and is
         * reported here rather than left as a 0 somebody would read as «nothing happened».
         */
        return this.repo.countQuotationsForRfq(rfqId);
      default:
        throw new Error(`no count for rfq tab ${kind}`);
    }
  }

  /** The customer's journey, shared by the customer file and the needs assessment's. */
  private async customerJourney(
    granted: ReadonlySet<string>,
    customerId: string,
  ): Promise<JourneyStep[]> {
    const [assessments, opportunities, rfqs, quotations, leadId] =
      await Promise.all([
        this.repo.countNeedsAssessmentsFor(customerId),
        this.repo.countOpportunitiesFor(customerId),
        this.repo.countRfqsForCustomer(customerId),
        this.repo.countQuotationsForCustomer(customerId),
        this.repo.leadIdForCustomer(customerId),
      ]);
    /*
     * ⚠️ A SECOND ROUND TRIP, AND DELIBERATELY NOT FOLDED INTO THE ONE ABOVE. The five above
     * are what every caller of this journey already needed; these three are walk finding M19's
     * new tail, counted in parallel WITH EACH OTHER — so the file gains one round trip, not
     * three.
     */
    const [reached, policies, claims, renewals] = await Promise.all([
      this.repo.countReachedFor({ customerId }),
      this.repo.countPoliciesForCustomer(customerId),
      this.repo.countClaimsForCustomer(customerId),
      this.repo.countRenewalCasesForCustomer(customerId),
    ]);
    const comparisons =
      quotations > 0 ? await this.anyComparisonFor(customerId) : 0;
    return buildJourney(
      {
        lead: leadId !== null,
        customer: true,
        needs_assessment: assessments > 0,
        opportunity: opportunities > 0,
        rfq: rfqs > 0,
        quotations: quotations > 0,
        comparison: comparisons > 0,
        // A policy is issued only on a recommendation the customer decided on.
        recommendation: reached.recommendations > 0 || policies > 0,
        decision: reached.answers > 0 || policies > 0,
        /* Walk finding M19's three. */
        policy: policies > 0,
        claim: claims > 0,
        renewal: renewals > 0,
      },
      (stage) =>
        this.journeyHref(stage, granted, customerId, undefined, leadId),
      /*
       * 🔴 OWNER DECISION 204 RULING 4 — «العميل الذي أُضيف مباشرة: خانة «عميل محتمل» رمادية
       * ومكتوب فيها «أُضيف مباشرة»».
       *
       * ⛔ NO LEAD MEANS SKIPPED, NEVER `todo`. A customer entered straight into the book was
       * never a lead and never will be: `todo` promises a future that cannot arrive, and with
       * `lead` first in the chain it would make «find the lead» the next step of every directly
       * added customer.
       */
      leadId === null ? new Set<JourneyStage>(['lead']) : undefined,
    );
  }

  /** The opportunity's journey, shared by the opportunity file and the RFQ's. */
  private async opportunityJourney(
    granted: ReadonlySet<string>,
    opportunityId: string,
  ): Promise<JourneyStep[]> {
    const [assessment, rfqs, quotations, comparisons] = await Promise.all([
      this.repo.countNeedsAssessmentsForOpportunity(opportunityId),
      this.repo.countRfqsForOpportunity(opportunityId),
      this.repo.countQuotationsForOpportunity(opportunityId),
      this.repo.countComparisonsForOpportunity(opportunityId),
    ]);
    /* Walk finding M19's tail, reached through `Policy.opportunityId`, which is `@unique`. */
    const [reached, policies, claims, renewals] = await Promise.all([
      this.repo.countReachedFor({ id: opportunityId }),
      this.repo.countPoliciesForOpportunity(opportunityId),
      this.repo.countClaimsForOpportunity(opportunityId),
      this.repo.countRenewalCasesForOpportunity(opportunityId),
    ]);
    return buildJourney(
      {
        /*
         * ⚠️ THE OPPORTUNITY'S JOURNEY DOES NOT CLAIM TO KNOW ABOUT A LEAD, and says so by
         * SKIPPING the stage rather than by reporting it absent. An opportunity hangs off a
         * customer; reaching its lead would be a second join this file does not make, and
         * `lead: false` would paint «no lead» on a customer who had one.
         */
        lead: false,
        customer: true,
        needs_assessment: assessment > 0,
        opportunity: true,
        rfq: rfqs > 0,
        quotations: quotations > 0,
        comparison: comparisons > 0,
        // A policy is issued only on a recommendation the customer decided on.
        recommendation: reached.recommendations > 0 || policies > 0,
        decision: reached.answers > 0 || policies > 0,
        /* Walk finding M19's three, from the counts above. */
        policy: policies > 0,
        claim: claims > 0,
        renewal: renewals > 0,
      },
      (stage) => this.journeyHref(stage, granted, null, opportunityId),
      new Set<JourneyStage>(['lead']),
    );
  }

  /** Any comparison across this customer's opportunities. */
  private async anyComparisonFor(customerId: string): Promise<number> {
    const rfqs = await this.repo.countRfqsForCustomer(customerId);
    if (rfqs === 0) return 0;
    return this.repo.countComparisonsForCustomer(customerId);
  }

  /**
   * Where a journey stage opens for THIS reader, or null.
   *
   * ⛔ `null` IS NOT «no link exists» — it is «this reader may not open it», which owner decision
   * 182 ruling 6 renders as plain text so they never press a control and get refused.
   */
  private journeyHref(
    stage: JourneyStage,
    granted: ReadonlySet<string>,
    customerId: string | null,
    opportunityId?: string,
    /** The lead this record came from, or `null` when it came from none. */
    leadId?: string | null,
  ): string | null {
    const READ: Record<JourneyStage, readonly string[]> = {
      /*
       * ⚠️ `lead.list.read`, MEASURED — there is no `lead.read`. `LeadController` gates its
       * reads on `lead.list.read` and the catalogue carries `lead.create`, `lead.list.read` and
       * `lead.transition`; naming a fourth would be the defect `JOURNEY_CREATE_PERMISSION`'s own
       * comment records («the first version of this map named a code that DOES NOT EXIST»).
       */
      lead: ['lead.list.read'],
      customer: ['customer.360-view.read'],
      needs_assessment: ['needs-assessment.read'],
      opportunity: ['opportunity.read'],
      rfq: ['rfq.read'],
      quotations: ['quotation.read'],
      comparison: ['comparison.read'],
      recommendation: ['recommendation.read'],
      decision: ['client-decision.read'],
      /* Walk finding M19's three, each the code its own list screen enforces. */
      policy: ['policy.read'],
      claim: ['claim.read'],
      renewal: ['renewal.read'],
    };
    if (!holdsAny(granted, READ[stage])) return null;
    const q = customerId
      ? `customerId=${customerId}`
      : `opportunityId=${opportunityId ?? ''}`;
    switch (stage) {
      /*
       * 🔴 THE LEAD OPENS WHERE IT IS, which is 182 ruling 6's own shape: a stage is a link to
       * the RECORD, not to the register it sits in. ⛔ `null` when there is no lead — a
       * `skipped` stage must not be pressable, and a reader who clicked through to `/leads` would
       * be looking for a row that does not exist.
       */
      case 'lead':
        return leadId ? `/leads/${leadId}` : null;
      case 'customer':
        return customerId ? `/customers/${customerId}` : null;
      case 'needs_assessment':
        return `/needs-assessments?${q}`;
      case 'opportunity':
        return opportunityId
          ? `/opportunities/${opportunityId}`
          : `/opportunities?${q}`;
      case 'rfq':
        return `/rfqs?${q}`;
      /*
       * Walk finding M19's three. ⚠️ `/renewal-cases`, MEASURED — there is no `/renewals`
       * route, and pointing a stage at one would be the dead link decision 197 and walk finding
       * S3 each cost a row to fix.
       */
      case 'policy':
        return `/policies?${q}`;
      case 'claim':
        return `/claims?${q}`;
      case 'renewal':
        return `/renewal-cases?${q}`;
      /*
       * 🔴 CORRECTED — BOTH OF THESE POINTED AT SCREENS THAT DO NOT EXIST.
       *
       * They read `/quotations?…` and `/comparisons?…`, and `apps/web/app/(app)/` has never had
       * a `quotations` or a `comparisons` directory: a quotation is read inside
       * `/opportunities/[id]`'s own `QuotationsSection`, and a comparison inside its
       * `ComparisonSection`. Measured 2026-12-02 over 112 screens by
       * `scripts/measurements/api-hrefs-resolve.py`, which exists because of this.
       *
       * ⚠️ AND NOTHING CAUGHT IT FOR A WEEK, STRUCTURALLY. `check:unreachable-routes` asks the
       * OPPOSITE question — is every api route reached by some screen — and the failure is silent
       * in the product: a reader presses a journey stage and gets Next's 404, which reads as a
       * MISSING RECORD rather than a missing screen, so nobody reports it as a bug in the journey
       * bar that produced the link.
       *
       * ⟶ Both now go where the record actually is. On an OPPORTUNITY's file that is its own
       *   screen; on a CUSTOMER's file there is no single opportunity, so it is the opportunities
       *   list filtered to that customer — which is exactly what the `opportunity` stage above
       *   already does, and is the honest answer rather than picking one of several.
       *
       * ⛔ AND NO SCREEN WAS BUILT TO SATISFY THE OLD LINK. `/quotations` would be a new screen
       *   with a nav destination and a gating decision; owner message 66 §6 asks for existing
       *   screens to wear the record-file frame, not for a new one.
       */
      case 'quotations':
      case 'comparison':
        return opportunityId
          ? `/opportunities/${opportunityId}`
          : `/opportunities?${q}`;
      case 'recommendation':
      case 'decision':
        return opportunityId
          ? `/opportunities/${opportunityId}?pane=${stage}`
          : `/opportunities?${q}`;
    }
  }

  private countCustomerTab(
    kind: (typeof CUSTOMER_FILE_TABS)[number]['kind'],
    customerId: string,
  ): Promise<number> {
    switch (kind) {
      case 'opportunities':
        return this.repo.countOpportunitiesFor(customerId);
      case 'needs_assessments':
        return this.repo.countNeedsAssessmentsFor(customerId);
      case 'rfqs':
        return this.repo.countRfqsForCustomer(customerId);
      case 'quotations':
        return this.repo.countQuotationsForCustomer(customerId);
      case 'consents':
        return this.repo.countConsentsFor(customerId);
      case 'documents':
        return this.repo.countDocumentsForCustomer(customerId);
      case 'activity':
        return this.repo.countInteractionsFor(customerId);
      /* Walk finding M19's four. */
      case 'policies':
        return this.repo.countPoliciesForCustomer(customerId);
      case 'claims':
        return this.repo.countClaimsForCustomer(customerId);
      case 'invoices':
        return this.repo.countInvoicesForCustomer(customerId);
      case 'complaints':
        return this.repo.countComplaintsForCustomer(customerId);
    }
  }

  private countOpportunityTab(
    kind: (typeof OPPORTUNITY_FILE_TABS)[number]['kind'],
    opportunityId: string,
  ): Promise<number> {
    switch (kind) {
      case 'needs_assessment':
        return this.repo.countNeedsAssessmentsForOpportunity(opportunityId);
      case 'rfqs':
        return this.repo.countRfqsForOpportunity(opportunityId);
      case 'quotations':
        return this.repo.countQuotationsForOpportunity(opportunityId);
      case 'comparison':
        return this.repo.countComparisonsForOpportunity(opportunityId);
      /*
       * ⛔ `activity` IS NO LONGER A TAB HERE, and this branch went with it (owner decision 197
       * ruling 1). It read `Promise.resolve(0)` — a literal — under a comment recording that an
       * opportunity has no interaction log of its own, `Interaction.customerId` being the only
       * link. That comment was right and is kept at the spec: what it describes is a tab that
       * could never show anything but «0», which is why the tab is gone rather than re-pointed.
       *
       * ⚠️ The switch is exhaustive over the four surviving kinds, so a kind added back without
       * a count is a COMPILE error rather than a silent zero.
       */
    }
  }
}
