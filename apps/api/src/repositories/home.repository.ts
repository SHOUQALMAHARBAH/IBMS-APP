import { Injectable } from '@nestjs/common';
import type { OpportunityStatus } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import { WORKFLOW_TRANSITIONS } from '../modules/workflow/workflow-transitions.config';

/**
 * The counts behind the home screen's «شغلي اليوم» and its figures — owner decisions 182/183.
 *
 * ## COUNTS, NEVER ROWS, WHICH IS `notification.repository.ts`'s RULE AND ITS REASON
 *
 * That file's header states it: reading a screening match or a claim is an
 * `isSensitiveDataAccess` audit event here, so a surface that renders on every page load would
 * write a sensitive-read row per navigation and put customer names into a payload whose only job
 * is to say how many things are waiting.
 *
 * ⟶ Every method below returns a NUMBER. The home screen says «three quotations are waiting to
 *   be compared» and links to the screen, which enforces its own permissions and writes its own
 *   audit row when the reader actually opens it.
 *
 * ## «MINE» IS THE CUSTOMER'S OWNER, WHICH IS OWNER DECISION 183 RULING 1
 *
 * *«كل ما للعميل (فرصه، تقييماته، طلبات عروضه، عروضه) يتبع مسؤوله، وهي القاعدة نفسها التي يحكم
 * بها النظام من يرى ماذا»* — and the second half matters more than the first: this is NOT a new
 * rule, it is the rule `rbac-visibility.util.ts` already enforces for who may see a commercial
 * file. So an ownership filter here narrows a reader to a subset of what they could already open,
 * and ⛔ it can never widen anything.
 *
 * ⚠️ AND EVERY QUERY REACHES THE CUSTOMER THROUGH ITS OWN CHAIN rather than through a denormalised
 * column, because there is no owner column on `Opportunity`, `RFQ`, `Quotation` or
 * `NeedsAssessment` — decision 183 ruling 1 is explicit that none is ADDED. The chains are:
 *
 *     RFQInsurer  -> rfq -> opportunity -> customer.ownerUserId
 *     Quotation   -> rfq -> opportunity -> customer.ownerUserId
 *     NeedsAssessment -> riskProfile -> customer.ownerUserId
 *     Customer    -> ownerUserId
 *
 * ⛔ Nothing here writes, and every query runs through `tenantScopeExtension`, so «in this
 * office» is the tenant scope the whole api has rather than a clause anybody had to remember.
 */
/**
 * The opportunity statuses nothing can move out of — DERIVED from the transition map.
 *
 * 🔴 WRITTEN OUT BY HAND THIS WOULD BE THE `OPEN_INVOICE_STATUSES` DEFECT AGAIN. Message 57 §31
 * found five hand-written literals standing in for «all but one» of a six-member enum, and
 * recorded the cost: a seventh member would have been treated as CLOSED by default and its rows
 * would simply not have appeared on the finance screen.
 *
 * ⟶ A terminal state is one with NO outgoing transitions, which `WORKFLOW_TRANSITIONS` already
 *   says. Reading it means an eleventh opportunity status is counted as open the day it is added
 *   — correctly, since a status that can still move is work in progress — and a new TERMINAL one
 *   stops being counted without anybody having to remember this file.
 *
 * ⚠️ MEASURED when this was written: `PLACEMENT` and `CLOSED_LOST`, both with `[]`.
 */
export const OPPORTUNITY_TERMINAL_STATUSES = (
  Object.entries(WORKFLOW_TRANSITIONS.Opportunity) as [
    OpportunityStatus,
    readonly string[],
  ][]
)
  .filter(([, next]) => next.length === 0)
  .map(([status]) => status);

@Injectable()
export class HomeRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * An insurer that has not replied to one of my RFQs, past that RFQ's own follow-up threshold.
   *
   * ⚠️ THE THRESHOLD IS PER RFQ (`RFQ.followUpThresholdDays`, default 9) and cannot be compared
   * in SQL against a per-row date without a raw query, so this counts the SENT-and-unanswered
   * rows and the AGE is reported separately by `oldestUnansweredRfqAgeDays`. ⛔ A single
   * hard-coded threshold here would be a second, drifting copy of a number the office sets.
   *
   * ⚠️ AND `sentAt: { not: null }` IS LOAD-BEARING SINCE MESSAGE 64. A shortlisted insurer now
   * starts at `READY_TO_SEND` with a NULL `sentAt`, so a status-only filter would count a
   * request that never left the office as one an insurer is sitting on.
   */
  countMyUnansweredInsurers(ownerUserId: string | null): Promise<number> {
    return this.prisma.client.rFQInsurer.count({
      where: {
        status: { in: ['SENT', 'VIEWED'] },
        sentAt: { not: null },
        respondedAt: null,
        ...(ownerUserId
          ? { rfq: { opportunity: { customer: { ownerUserId } } } }
          : {}),
      },
    });
  }

  /**
   * The oldest unanswered send, in whole days, or null when there is none.
   *
   * ⚠️ CALENDAR DAYS, AND SAID SO. The follow-up sweep counts WORKING days through the office's
   * own holiday calendar; this is the age of a date and is used only to draw a bar. Reporting it
   * as working days would mean loading the calendar on every home page load to make a progress
   * bar slightly more accurate, and would make the figure disagree with itself if the two
   * calculations ever drifted.
   */
  async oldestUnansweredSentAt(
    ownerUserId: string | null,
  ): Promise<Date | null> {
    const row = await this.prisma.client.rFQInsurer.findFirst({
      where: {
        status: { in: ['SENT', 'VIEWED'] },
        sentAt: { not: null },
        respondedAt: null,
        ...(ownerUserId
          ? { rfq: { opportunity: { customer: { ownerUserId } } } }
          : {}),
      },
      // Oldest first, with `id` as the tie-break: two rows sent in the same millisecond must not
      // make this answer flip between requests (the under-specified-selection defect).
      orderBy: [{ sentAt: 'asc' }, { id: 'asc' }],
      select: { sentAt: true },
    });
    return row?.sentAt ?? null;
  }

  /** The RFQ follow-up threshold in force for the oldest unanswered one, for the limit bar. */
  async thresholdForOldestUnanswered(
    ownerUserId: string | null,
  ): Promise<number | null> {
    const row = await this.prisma.client.rFQInsurer.findFirst({
      where: {
        status: { in: ['SENT', 'VIEWED'] },
        sentAt: { not: null },
        respondedAt: null,
        ...(ownerUserId
          ? { rfq: { opportunity: { customer: { ownerUserId } } } }
          : {}),
      },
      orderBy: [{ sentAt: 'asc' }, { id: 'asc' }],
      select: { rfq: { select: { followUpThresholdDays: true } } },
    });
    return row?.rfq.followUpThresholdDays ?? null;
  }

  /**
   * A quotation of mine received and not yet compared.
   *
   * ⚠️ «NOT YET COMPARED» IS A PROPERTY OF ITS RFQ, not of the quotation: the comparison matrix
   * hangs off `RFQ.comparisonMatrix`. So this counts CURRENT-version quotations on an RFQ with
   * no matrix — ⛔ and `isCurrentVersion` is what stops a superseded version being counted as a
   * second thing waiting.
   */
  countMyQuotationsAwaitingComparison(
    ownerUserId: string | null,
  ): Promise<number> {
    return this.prisma.client.quotation.count({
      where: {
        isCurrentVersion: true,
        rfq: {
          comparisonMatrix: { is: null },
          ...(ownerUserId
            ? { opportunity: { customer: { ownerUserId } } }
            : {}),
        },
      },
    });
  }

  /** A needs assessment of mine still in draft. */
  countMyDraftNeedsAssessments(ownerUserId: string | null): Promise<number> {
    return this.prisma.client.needsAssessment.count({
      where: {
        status: 'DRAFT',
        ...(ownerUserId ? { riskProfile: { customer: { ownerUserId } } } : {}),
      },
    });
  }

  /**
   * An ACTIVE customer of mine with no granted onboarding consent — owner decision 167/8.
   *
   * ⚠️ `purpose: 'KYC_AML'` AND `granted: true` TOGETHER, and `withdrawnAt: null` as well: a
   * consent that was granted and then withdrawn is not a consent on file. ⛔ Counting rows that
   * merely EXIST would make a withdrawal invisible, which is the opposite of what a privacy
   * warning is for.
   *
   * ⚠️ MEASURED IN MESSAGE 64 §2.4: 697 active customers on dev and 0 with a granted `KYC_AML`
   * consent — all 82 consent rows are MARKETING (81) and UNDERWRITING (1). So this fires on
   * every active file in the demo, which is it working.
   */
  countMyActiveCustomersMissingConsent(
    ownerUserId: string | null,
  ): Promise<number> {
    return this.prisma.client.customer.count({
      where: {
        status: 'ACTIVE',
        ...(ownerUserId ? { ownerUserId } : {}),
        consentRecords: {
          none: { purpose: 'KYC_AML', granted: true, withdrawnAt: null },
        },
      },
    });
  }

  /* ---- the figures -------------------------------------------------------------------- */

  countOpenOpportunities(ownerUserId: string | null): Promise<number> {
    return this.prisma.client.opportunity.count({
      where: {
        // «Open» = not at a terminal state, and the terminal states are DERIVED. See
        // `OPPORTUNITY_TERMINAL_STATUSES` below for why they are not written out here.
        status: { notIn: [...OPPORTUNITY_TERMINAL_STATUSES] },
        ...(ownerUserId ? { customer: { ownerUserId } } : {}),
      },
    });
  }

  countRfqsAwaitingReply(ownerUserId: string | null): Promise<number> {
    return this.prisma.client.rFQInsurer.count({
      where: {
        status: { in: ['SENT', 'VIEWED'] },
        sentAt: { not: null },
        respondedAt: null,
        ...(ownerUserId
          ? { rfq: { opportunity: { customer: { ownerUserId } } } }
          : {}),
      },
    });
  }

  countActiveCustomers(ownerUserId: string | null): Promise<number> {
    return this.prisma.client.customer.count({
      where: { status: 'ACTIVE', ...(ownerUserId ? { ownerUserId } : {}) },
    });
  }
}
