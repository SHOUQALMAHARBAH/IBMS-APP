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
  type FileTab,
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
        href: tab.href(customerId),
      });
    }

    /*
     * THE JOURNEY. ⚠️ Its stage counts are read REGARDLESS of the tab gating, deliberately: the
     * journey says whether a stage HAPPENED, which is a fact about the record rather than a list
     * of records — and a reader who cannot open the RFQ screen can still legitimately be told
     * this customer has reached that stage. What they get instead of a link is PLAIN TEXT, which
     * is 182 ruling 6's own answer and is what `hrefFor` below returns null for.
     */
    const [assessments, opportunities, rfqs, quotations] = await Promise.all([
      this.repo.countNeedsAssessmentsFor(customerId),
      this.repo.countOpportunitiesFor(customerId),
      this.repo.countRfqsForCustomer(customerId),
      this.repo.countQuotationsForCustomer(customerId),
    ]);
    // ⚠️ The comparison is per OPPORTUNITY; on a customer's file «has a comparison» means any of
    // their opportunities has one, which is what a reader of this screen is asking.
    const comparisons =
      quotations > 0 ? await this.anyComparisonFor(customerId) : 0;

    const present = {
      // The file exists, so the customer stage happened. See `buildJourney`'s own note.
      customer: true,
      needs_assessment: assessments > 0,
      opportunity: opportunities > 0,
      rfq: rfqs > 0,
      quotations: quotations > 0,
      comparison: comparisons > 0,
    } as const;

    const journey = buildJourney(present, (stage) =>
      this.journeyHref(stage, granted, customerId),
    );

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
        href: tab.href(opportunityId),
      });
    }

    const [assessment, rfqs, quotations, comparisons] = await Promise.all([
      this.repo.countNeedsAssessmentsForOpportunity(opportunityId),
      this.repo.countRfqsForOpportunity(opportunityId),
      this.repo.countQuotationsForOpportunity(opportunityId),
      this.repo.countComparisonsForOpportunity(opportunityId),
    ]);

    const present = {
      customer: true,
      needs_assessment: assessment > 0,
      // The opportunity's own file exists, so that stage happened too.
      opportunity: true,
      rfq: rfqs > 0,
      quotations: quotations > 0,
      comparison: comparisons > 0,
    } as const;

    const journey = buildJourney(present, (stage) =>
      this.journeyHref(stage, granted, null, opportunityId),
    );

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
  ): string | null {
    const READ: Record<JourneyStage, readonly string[]> = {
      customer: ['customer.360-view.read'],
      needs_assessment: ['needs-assessment.read'],
      opportunity: ['opportunity.read'],
      rfq: ['rfq.read'],
      quotations: ['quotation.read'],
      comparison: ['comparison.read'],
    };
    if (!holdsAny(granted, READ[stage])) return null;
    const q = customerId
      ? `customerId=${customerId}`
      : `opportunityId=${opportunityId ?? ''}`;
    switch (stage) {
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
      case 'quotations':
        return `/quotations?${q}`;
      case 'comparison':
        return `/comparisons?${q}`;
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
      case 'activity':
        /*
         * ⚠️ AN OPPORTUNITY HAS NO INTERACTION LOG OF ITS OWN — `Interaction.customerId` is the
         * only link, and there is no `opportunityId`. ⟶ Reported as 0 rather than silently
         * counting the CUSTOMER's interactions, which would put every touchpoint on the
         * customer's whole book behind a tab labelled «this opportunity's activity».
         */
        return Promise.resolve(0);
    }
  }
}
