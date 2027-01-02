import { heldWhere, ownedBy, type WorkScope } from '../common/work-cover';
import {
  LEGAL_VALUE_NAME_AR,
  OFFICE_OWNED_LEGAL_VALUE_CODES,
} from '../modules/compliance-risk/legal-value-names.config';
import {
  invoiceNumberOf,
  type InvoiceNumberColumns,
} from '../modules/finance/finance.config';
import { Injectable } from '@nestjs/common';
import { claimNumberOrReference } from '../modules/claim/claim.config';
import type {
  ComplaintStatus,
  DsrStatus,
  OpportunityStatus,
  Prisma,
} from '@ibms/db';
import { AWAITING_CONTAINMENT } from '../modules/compliance-risk/incident.config';
import { nextAssessmentDue } from '../modules/aml-program/aml-program.config';
import type { HomeWorkKind } from '../modules/home/home.config';
import type { HomeWorkRecord } from '../modules/home/home-work-records.config';
import { PrismaService } from '../prisma/prisma.service';
import { waitingForInsurer } from './waiting-for-insurer';
import { SYSTEM_ACCOUNT_EMAIL } from '../common/org-context/per-organization.runner';
import { WORKFLOW_TRANSITIONS } from '../modules/workflow/workflow-transitions.config';
import { CLAIM_OPEN_STATUSES } from '../modules/claim/claim.config';
import { jordanDayOf } from './money-paper';

/**
 * Owner message 66 §8 — «open» is DERIVED for each of these, exactly as
 * `OPPORTUNITY_TERMINAL_STATUSES` below is: a status with no outgoing edge in `WORKFLOW_TRANSITIONS`
 * is terminal, and everything else is open.
 *
 * ⛔ NEVER HAND-WRITTEN. Message 57 §31's `OPEN_INVOICE_STATUSES` defect: five literals standing in
 * for «all but one», where a new enum member is treated as closed by default and its rows vanish
 * from the screen with nothing failing. The derivation makes a new member OPEN by default, which is
 * the safe direction — a new status appearing in a count is noticed; one disappearing is not.
 *
 * ⚠️ AND THE CLAIM SET IS **IMPORTED** rather than derived a second time here, because §4 already
 * derived it for the `/claims` pipeline's «كل المفتوحين». Two derivations of one set is two answers
 * the day one of them gains a filter.
 */
const COMPLAINT_OPEN_STATUSES = Object.entries(WORKFLOW_TRANSITIONS.Complaint)
  .filter(([, next]) => next.length > 0)
  .map(([status]) => status as ComplaintStatus);

const DSR_OPEN_STATUSES = Object.entries(
  WORKFLOW_TRANSITIONS.DataSubjectRequest,
)
  .filter(([, next]) => next.length > 0)
  .map(([status]) => status as DsrStatus);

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
interface OutstandingInvoiceRecordRow extends InvoiceNumberColumns {
  id: string;
  customerLegalName: string;
}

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

/*
 * MODULE 10 — the `where` of each claim row, read by its COUNT and by its RECORDS alike.
 */
function claimsDecidedNotToldWhere(
  ownerUserId: WorkScope | null,
): Prisma.ClaimWhereInput {
  return {
    status: 'COMPANY_DECIDED',
    discardedAt: null,
    /*
     * DECISION 229 ANSWER 2 — a claim SETTLED before module 10 is not day-home work. The
     * migration put it at «company decided» because no stamp says the customer was told; that
     * is a fact about an old record, not a customer waiting to hear. It stays in the list under
     * its old word. The moment the office records a decision on it, it is an ordinary claim.
     */
    NOT: {
      statusBeforeModule10: 'SETTLED',
      companyDecisions: { none: {} },
    },
    ...(ownerUserId ? { customer: ownedBy(ownerUserId) } : {}),
  };
}

function claimsResponsibleForWhere(whose: WorkScope): Prisma.ClaimWhereInput {
  return {
    status: { in: [...CLAIM_OPEN_STATUSES] },
    discardedAt: null,
    ...heldWhere(whose, 'responsibleUserId'),
  };
}

function claimsCompanyLateWhere(
  ownerUserId: WorkScope | null,
): Prisma.ClaimWhereInput {
  return {
    status: 'SENT_TO_COMPANY',
    lateSince: { not: null },
    discardedAt: null,
    ...(ownerUserId ? { customer: ownedBy(ownerUserId) } : {}),
  };
}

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
  countMyUnansweredInsurers(ownerUserId: WorkScope | null): Promise<number> {
    return this.prisma.client.rFQInsurer.count({
      where: {
        status: { in: ['SENT', 'VIEWED'] },
        sentAt: { not: null },
        respondedAt: null,
        ...(ownerUserId
          ? { rfq: { opportunity: { customer: ownedBy(ownerUserId) } } }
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
    ownerUserId: WorkScope | null,
  ): Promise<Date | null> {
    const row = await this.prisma.client.rFQInsurer.findFirst({
      where: {
        status: { in: ['SENT', 'VIEWED'] },
        sentAt: { not: null },
        respondedAt: null,
        ...(ownerUserId
          ? { rfq: { opportunity: { customer: ownedBy(ownerUserId) } } }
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
    ownerUserId: WorkScope | null,
  ): Promise<number | null> {
    const row = await this.prisma.client.rFQInsurer.findFirst({
      where: {
        status: { in: ['SENT', 'VIEWED'] },
        sentAt: { not: null },
        respondedAt: null,
        ...(ownerUserId
          ? { rfq: { opportunity: { customer: ownedBy(ownerUserId) } } }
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
    ownerUserId: WorkScope | null,
  ): Promise<number> {
    return this.prisma.client.quotation.count({
      where: {
        isCurrentVersion: true,
        rfq: {
          comparisonMatrix: { is: null },
          ...(ownerUserId
            ? { opportunity: { customer: ownedBy(ownerUserId) } }
            : {}),
        },
      },
    });
  }

  /** A needs assessment of mine still in draft. */
  countMyDraftNeedsAssessments(ownerUserId: WorkScope | null): Promise<number> {
    return this.prisma.client.needsAssessment.count({
      where: {
        status: 'DRAFT',
        ...(ownerUserId
          ? { riskProfile: { customer: ownedBy(ownerUserId) } }
          : {}),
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
    ownerUserId: WorkScope | null,
  ): Promise<number> {
    return this.prisma.client.customer.count({
      where: {
        status: 'ACTIVE',
        ...ownedBy(ownerUserId),
        consentRecords: {
          none: { purpose: 'KYC_AML', granted: true, withdrawnAt: null },
        },
      },
    });
  }

  /* ---- owner message 66 §8 — five more sources ---------------------------------------- */

  /**
   * A claim that is not closed.
   *
   * ⚠️ «OPEN» IS **DERIVED** FROM `WORKFLOW_TRANSITIONS.Claim` — a status with no outgoing edge is
   * terminal. ⛔ Never a hand-written list: that is message 57 §31's `OPEN_INVOICE_STATUSES`
   * defect, where five literals stood in for «all but one» and a NEW member was treated as closed
   * by default, so its rows vanished from the screen with nothing failing.
   *
   * ⚠️ AND THE SAME `CLAIM_OPEN_STATUSES` THE `/claims` PIPELINE FILTERS ON — §4's own constant,
   * imported rather than re-derived, so the home count and the stage strip's «كل المفتوحين»
   * cannot come to disagree about which claims are open.
   */
  countOpenClaims(ownerUserId: WorkScope | null): Promise<number> {
    return this.prisma.client.claim.count({
      where: {
        status: { in: [...CLAIM_OPEN_STATUSES] },
        ...(ownerUserId ? { customer: ownedBy(ownerUserId) } : {}),
      },
    });
  }

  /**
   * MODULE 10 item 6 — the company has decided and nobody has told the customer. The state IS
   * the fact: a claim leaves `COMPANY_DECIDED` only by a stamped notice, and a corrected decision
   * brings it back here.
   */
  countClaimsDecidedCustomerNotTold(
    ownerUserId: WorkScope | null,
  ): Promise<number> {
    return this.prisma.client.claim.count({
      where: claimsDecidedNotToldWhere(ownerUserId),
    });
  }

  /** MODULE 10 item 7 — open claims this employee is responsible for (decision 223/3). */
  countOpenClaimsResponsibleFor(whose: WorkScope): Promise<number> {
    return this.prisma.client.claim.count({
      where: claimsResponsibleForWhere(whose),
    });
  }

  /** MODULE 10 item 8 — at the company and past that company's own period. An alert, not a block. */
  countClaimsCompanyLate(ownerUserId: WorkScope | null): Promise<number> {
    return this.prisma.client.claim.count({
      where: claimsCompanyLateWhere(ownerUserId),
    });
  }

  /**
   * A complaint that is not closed.
   *
   * ⚠️ `ESCALATED` IS OPEN, and that is the member a careless reading drops: it is further ALONG
   * than `IN_PROGRESS`, not finished. Derived from `WORKFLOW_TRANSITIONS.Complaint` so the
   * question is never asked by hand.
   *
   * ⛔ NO OWNER FILTER IS OFFERED. `complaint.service.ts` has none either — measured, zero
   * mentions of `ownerUserId` — so this takes a `null` and the signature says so, rather than
   * accepting an id it would silently ignore.
   */
  countOpenComplaints(): Promise<number> {
    return this.prisma.client.complaint.count({
      where: { status: { in: [...COMPLAINT_OPEN_STATUSES] } },
    });
  }

  /**
   * A data-subject request still running — owner message 66 §8.
   *
   * ⛔ OFFICE-WIDE BY THE RECORD'S OWN SHAPE, not only by its screen's: `customerId` is NULLABLE,
   * so a data subject need not be a customer at all. An owner filter would make exactly those
   * requests invisible to everybody — the ones with no file for anyone to notice them on, while
   * their clock is statutory (`pdpl-sla-timers.md`).
   */
  countOpenDataSubjectRequests(): Promise<number> {
    return this.prisma.client.dataSubjectRequest.count({
      where: { status: { in: [...DSR_OPEN_STATUSES] } },
    });
  }

  /**
   * An issued policy whose quality check is not recorded.
   *
   * ⚠️ TWO STATUSES, AND THE SAME TWO `NotificationRepository.countPoliciesAwaitingCheck` USES —
   * `ISSUED` is a policy nobody has opened the check on, `CHECKING_IN_PROGRESS` is one moved by
   * `recordIssuance` with no verdict yet. ⛔ `DISCREPANCY` is NOT counted: that policy HAS been
   * checked and the discrepancy is somebody else's work now.
   *
   * ⛔ AND THE PAIR IS NOT DERIVED FROM `WORKFLOW_TRANSITIONS`, deliberately, because «awaiting a
   * check» is not «not terminal»: `ACTIVE` and `DELIVERED` are both non-terminal and both past
   * the check. ⟶ So the two are named, and `home.config.spec.ts` asserts they are exactly the
   * two the bell already uses — which is the guard a derivation would have given for free.
   */
  countPoliciesAwaitingCheck(ownerUserId: WorkScope | null): Promise<number> {
    return this.prisma.client.policy.count({
      where: {
        status: { in: ['ISSUED', 'CHECKING_IN_PROGRESS'] },
        ...(ownerUserId ? { customer: ownedBy(ownerUserId) } : {}),
      },
    });
  }

  /**
   * An invoice with an instalment past its due date and not collected in full (module 7 item 5).
   *
   * 🔴 RAW SQL, FOR THE REASON `loadOutstandingReceivables` IS: «collected in full» is a
   * CROSS-ROW AGGREGATE (`SUM(receipts) < totalAmount`), which Prisma cannot express in a
   * `where` — and a part-paid invoice IS still owed. Counting `status != 'COLLECTED'` instead
   * would be a different question with a different answer, because a client who pays half and
   * stops leaves a row that is permanently outstanding and permanently not `COLLECTED`.
   *
   * ⚠️ AND THE DUE-DATE COMPARISON IS AT **UTC MIDNIGHT OF THE OFFICE'S OWN DAY**, matching `daysOverdue` in
   * `finance.config.ts` — `Invoice.dueDate` is already UTC midnight (`parseDueDateInstant`), so
   * `dueDate < today-at-UTC-midnight` is «at least one whole day late» and an invoice due TODAY
   * is not yet overdue. A naive `dueDate < now()` would call a same-day invoice late for every
   * hour after midnight, which is a figure that changes meaning during the working day.
   *
   * ⛔ OFFICE-WIDE: the receivables ledger is the office's, which `invoice.repository.ts` states
   * in its own words («Book-wide … a cross-book reporting permission»).
   */
  async countOverdueCollections(asOf: Date): Promise<number> {
    const todayUtcMidnight = jordanDayOf(asOf);
    /*
     * ⚠️ THE `HAVING` IS WHY THIS IS A SUBQUERY RATHER THAN A `COUNT(*)` WITH A `GROUP BY`:
     * `COUNT(*)` over grouped rows returns one row PER GROUP, so the count has to be taken of
     * the groups themselves. The outer `COUNT(*)` is what does that.
     *
     * ⚠️ And the receipt predicate is in the JOIN rather than the WHERE — a WHERE on a LEFT
     * JOIN's right-hand side turns it into an inner join and silently drops every NEVER-PAID
     * invoice, which is the recorded trap in the sibling query and the rows that matter most.
     */
    const rows = await this.prisma.client.$queryRaw<{ n: bigint }[]>`
      SELECT COUNT(*)::bigint AS n FROM (
        SELECT DISTINCT i.id
        FROM "Invoice" i
        JOIN "InvoiceInstalment" n ON n."invoiceId" = i.id
        LEFT JOIN "Receipt" r ON r."instalmentId" = n.id
        WHERE n."dueDate" < ${todayUtcMidnight}
          AND i.status <> 'CANCELLED'
          AND NOT instalment_owed_no_more(n.id, now()::timestamp)
        GROUP BY i.id, n.id
        HAVING COALESCE(SUM(r.amount), 0) < n.amount
      ) AS overdue
    `;
    return Number(rows[0]?.n ?? 0);
  }

  /**
   * 🔴 AN OPPORTUNITY READY FOR ITS FIRST QUOTE REQUEST, WITH NONE ISSUED — WALK FINDING P1.
   *
   * ⛔ `NEEDS_CONFIRMED` ALONE, not `OPPORTUNITY_STATUSES_READY_FOR_RFQ`. That constant admits
   * `RFQ_ISSUED` too, because one opportunity takes an RFQ per insurance line and a second request
   * is legitimate — but a row that says «waiting for a quote request» must not count one that
   * already has three. ⟶ `rfqs: { none: {} }` is what makes the sentence true, and the status is
   * asserted beside it so a future status rename cannot quietly widen the row.
   */
  countOpportunitiesAwaitingRfq(
    ownerUserId: WorkScope | null,
  ): Promise<number> {
    return this.prisma.client.opportunity.count({
      where: {
        status: 'NEEDS_CONFIRMED',
        rfqs: { none: {} },
        ...(ownerUserId ? { customer: ownedBy(ownerUserId) } : {}),
      },
    });
  }

  /**
   * 🔴 AN INVOICE NOT YET DUE AND NOT COLLECTED IN FULL — WALK FINDING F1.
   *
   * ⛔ IT EXCLUDES THE OVERDUE ONES, which is the whole reason it can stand beside
   * `countOverdueCollections`: the two rows PARTITION the uncollected book rather than counting one
   * invoice twice. `>=` on today's UTC midnight is the exact complement of the sibling's `<`, so no
   * invoice falls in both and none falls in neither.
   *
   * ⚠️ AND THE RECEIPT PREDICATE IS IN THE JOIN, not the WHERE — the recorded trap, and the sibling
   * query carries the same warning: a WHERE on a LEFT JOIN's right-hand side turns it into an inner
   * join and silently drops every NEVER-PAID invoice, which is exactly this row's population.
   */
  async countInvoicesAwaitingCollection(asOf: Date): Promise<number> {
    const todayUtcMidnight = jordanDayOf(asOf);
    const rows = await this.prisma.client.$queryRaw<{ n: bigint }[]>`
      SELECT COUNT(*)::bigint AS n FROM (
        SELECT i.id
        FROM "Invoice" i
        JOIN (
          SELECT n."invoiceId", n."dueDate"
          FROM "InvoiceInstalment" n
          LEFT JOIN "Receipt" r ON r."instalmentId" = n.id
          WHERE NOT instalment_owed_no_more(n.id, now()::timestamp)
          GROUP BY n.id
          HAVING COALESCE(SUM(r.amount), 0) < n.amount
        ) AS owed ON owed."invoiceId" = i.id
        WHERE i.status <> 'CANCELLED'
        GROUP BY i.id
        HAVING MIN(owed."dueDate") >= ${todayUtcMidnight}
      ) AS awaiting
    `;
    return Number(rows[0]?.n ?? 0);
  }

  /** A bank-reconciliation exception still open — walk finding F1. */
  countOpenReconciliationExceptions(): Promise<number> {
    return this.prisma.client.reconciliationException.count({
      where: { status: 'open' },
    });
  }

  /**
   * 🔴 A PREMIUM COLLECTED FROM A CUSTOMER WITH NO REMITTANCE TO THE INSURER AGAINST IT — F1.
   *
   * ⚠️ MEASURED ZERO ON THE WALK DATABASE — 8 receipts, 8 remittances, none unmatched — and the row
   * is built anyway: the source is right and the SEEDER is what is thin. A source that exists and
   * reads zero is honest; the ABSENCE of the source is what made the officer's home empty.
   *
   * ⛔ AND IT CLAIMS NO DEADLINE. Art. 15's premium-remittance figure is one of the four statutory
   * places whose value the owner has not entered (message 77 row 4) and `SLA_REGISTRY` carries no
   * entry for it — so this counts what is outstanding and does NOT say it is late.
   */
  async countInstalmentsNotRemitted(): Promise<number> {
    return (await waitingForInsurer(this.prisma.client)).length;
  }

  /* ---- the records behind a row's count — walk 2 rows 25 and 35 ------------------------ */

  /**
   * 🔴 THE RECORDS A WORK ROW COUNTED, not the whole book.
   *
   *   > «بنود الرئيسية تفتح القائمة كلها لا المعدود: «١ فرصة تنتظر» تفتح ٢٠ فرصة»
   *
   * ⚠️ EVERY BRANCH REPEATS ITS COUNT'S OWN `where`, AND THAT IS WHAT THE SPEC IS FOR. Prisma's
   * `where` types are per-model, so one shared map cannot hold sixteen of them without erasing
   * the types that make each one checkable; `home-work-records.spec.ts` drives both halves of
   * every kind over one fake client and asserts the filters are byte-identical.
   *
   * ⛔ AND THE TWO AGGREGATE SOURCES ARE THE SAME SQL WITHOUT THE OUTER `COUNT(*)`. Their inner
   * `SELECT i.id … GROUP BY … HAVING` is already the id query — which is the reason this shape
   * works for all sixteen and a per-route filter could not have covered these two at all.
   */
  /** One claim row of a work list: its number, or the customer's name where it has none. */
  private async claimWorkRecords(
    where: Prisma.ClaimWhereInput,
    take: number,
  ): Promise<HomeWorkRecord[]> {
    const rows = await this.prisma.client.claim.findMany({
      where,
      select: {
        id: true,
        claimNumber: true,
        insurerClaimReference: true,
        customer: { select: { legalName: true } },
      },
      // The longest wait first: the day the claim went to the company, then the day it began.
      orderBy: [
        { sentToCompanyOn: { sort: 'asc', nulls: 'last' } },
        { createdAt: 'asc' },
        { id: 'asc' },
      ],
      take,
    });
    return rows.map((row) => {
      const number = claimNumberOrReference(row);
      return {
        id: row.id,
        title: number ?? row.customer.legalName,
        subtitle: number ? row.customer.legalName : undefined,
        href: `/claims/${row.id}`,
      };
    });
  }

  async workRecordsFor(
    kind: HomeWorkKind,
    ownerUserId: WorkScope | null,
    asOf: Date,
    take: number,
  ): Promise<HomeWorkRecord[]> {
    switch (kind) {
      case 'opportunity_awaiting_rfq':
        return (
          await this.prisma.client.opportunity.findMany({
            where: {
              status: 'NEEDS_CONFIRMED',
              rfqs: { none: {} },
              ...(ownerUserId ? { customer: ownedBy(ownerUserId) } : {}),
            },
            select: { id: true, customer: { select: { legalName: true } } },
            orderBy: { createdAt: 'asc' },
            take,
          })
        ).map((row) => ({
          id: row.id,
          title: row.customer.legalName,
          href: `/opportunities/${row.id}`,
        }));

      case 'rfq_awaiting_insurer':
        /*
         * ⚠️ THE COUNT IS OF `RFQInsurer` ROWS — one per insurer that has not answered — so a
         * request sent to three insurers counts three. ⟶ The records are those rows, titled by
         * the insurer who has not replied and linked to the REQUEST, which is where a reader
         * acts. ⛔ Titling them by the request would make three rows read identically.
         */
        return (
          await this.prisma.client.rFQInsurer.findMany({
            where: {
              status: { in: ['SENT', 'VIEWED'] },
              sentAt: { not: null },
              respondedAt: null,
              ...(ownerUserId
                ? { rfq: { opportunity: { customer: ownedBy(ownerUserId) } } }
                : {}),
            },
            select: {
              id: true,
              rfqId: true,
              rfq: {
                select: {
                  opportunity: {
                    select: { customer: { select: { legalName: true } } },
                  },
                },
              },
            },
            orderBy: { sentAt: 'asc' },
            take,
          })
        ).map((row) => ({
          id: row.id,
          /*
           * ⚠️ THE CUSTOMER, NOT THE INSURER, and that is measured rather than chosen for
           * brevity: `Insurer` carries no name of its own — the names live on `InsurerMaster`
           * and `InsuranceCompany`, resolved by `InsurerRepository.namesForInsurerIds` through a
           * three-source fallback — so titling by the insurer here would be a second, thinner
           * copy of that resolution on the home screen.
           *
           * ⛔ AND THE ROW IS STILL THE UNANSWERED SEND, which is what the count counts: three
           * insurers who have not replied to one request are three rows, each with the same
           * customer and the same destination. The request's own page is where the insurer
           * names are.
           */
          title: row.rfq.opportunity.customer.legalName,
          href: `/rfqs/${row.rfqId}`,
        }));

      case 'quotation_awaiting_comparison':
        return (
          await this.prisma.client.quotation.findMany({
            where: {
              isCurrentVersion: true,
              rfq: {
                comparisonMatrix: { is: null },
                ...(ownerUserId
                  ? { opportunity: { customer: ownedBy(ownerUserId) } }
                  : {}),
              },
            },
            select: {
              id: true,
              rfq: {
                select: {
                  opportunityId: true,
                  opportunity: {
                    select: { customer: { select: { legalName: true } } },
                  },
                },
              },
            },
            /* ⚠️ `receivedAt` — `Quotation` has no `createdAt`; the date it ARRIVED is the one
               that makes «oldest first» mean anything here. */
            orderBy: { receivedAt: 'asc' },
            take,
          })
        ).map((row) => ({
          id: row.id,
          title: row.rfq.opportunity.customer.legalName,
          href: `/opportunities/${row.rfq.opportunityId}`,
        }));

      case 'needs_assessment_draft':
        return (
          await this.prisma.client.needsAssessment.findMany({
            where: {
              status: 'DRAFT',
              ...(ownerUserId
                ? { riskProfile: { customer: ownedBy(ownerUserId) } }
                : {}),
            },
            select: {
              id: true,
              riskProfile: {
                select: { customer: { select: { legalName: true } } },
              },
            },
            orderBy: { createdAt: 'asc' },
            take,
          })
        ).map((row) => ({
          id: row.id,
          title: row.riskProfile.customer.legalName,
          href: `/needs-assessments/${row.id}`,
        }));

      case 'customer_missing_consent':
        return (
          await this.prisma.client.customer.findMany({
            where: {
              status: 'ACTIVE',
              ...ownedBy(ownerUserId),
              consentRecords: {
                none: { purpose: 'KYC_AML', granted: true, withdrawnAt: null },
              },
            },
            select: { id: true, legalName: true },
            orderBy: { createdAt: 'asc' },
            take,
          })
        ).map((row) => ({
          id: row.id,
          title: row.legalName,
          href: `/customers/${row.id}`,
        }));

      case 'claim_open':
        return (
          await this.prisma.client.claim.findMany({
            where: {
              status: { in: [...CLAIM_OPEN_STATUSES] },
              ...(ownerUserId ? { customer: ownedBy(ownerUserId) } : {}),
            },
            select: {
              id: true,
              claimNumber: true,
              insurerClaimReference: true,
              customer: { select: { legalName: true } },
            },
            orderBy: { createdAt: 'asc' },
            take,
          })
        ).map((row) => ({
          id: row.id,
          /*
           * ⛔ NEVER THE UUID. A claim notified and not yet registered has no number — the state
           * `/claims/[id]`'s own heading records as reachable — so the customer's name is what
           * identifies it to a person, which is the same answer that heading reaches.
           */
          title: claimNumberOrReference(row) ?? row.customer.legalName,
          subtitle: claimNumberOrReference(row)
            ? row.customer.legalName
            : undefined,
          href: `/claims/${row.id}`,
        }));

      /*
       * MODULE 10 — the three claim rows open the claims they COUNT. Each reads the `where` its
       * count reads, from one function, so the two cannot come to disagree.
       */
      case 'claim_decided_customer_not_told':
        return this.claimWorkRecords(
          claimsDecidedNotToldWhere(ownerUserId),
          take,
        );
      case 'claim_mine_open':
        // `scope: 'mine'` — the id is the reader's own; with none there is nothing of theirs.
        return ownerUserId === null
          ? []
          : this.claimWorkRecords(claimsResponsibleForWhere(ownerUserId), take);
      case 'claim_company_late':
        return this.claimWorkRecords(claimsCompanyLateWhere(ownerUserId), take);
      case 'complaint_open':
        return (
          await this.prisma.client.complaint.findMany({
            where: { status: { in: [...COMPLAINT_OPEN_STATUSES] } },
            select: { id: true, issue: true },
            orderBy: { createdAt: 'asc' },
            take,
          })
        ).map((row) => ({
          id: row.id,
          title: row.issue,
          href: '/complaints',
        }));

      case 'dsr_open':
        return (
          await this.prisma.client.dataSubjectRequest.findMany({
            where: { status: { in: [...DSR_OPEN_STATUSES] } },
            select: {
              id: true,
              type: true,
              customer: { select: { legalName: true } },
              insuredPerson: { select: { fullName: true } },
            },
            orderBy: { receivedAt: 'asc' },
            take,
          })
        ).map((row) => ({
          id: row.id,
          /*
           * ⚠️ A DATA SUBJECT NEED NOT BE A CUSTOMER — `customerId` is NULLABLE, which this
           * source's own count paragraph records as the reason it is office-wide. ⟶ The customer,
           * else the insured person, else the REQUEST TYPE: a stored enum member the web already
           * has a word for, and never the uuid.
           */
          title:
            row.customer?.legalName ?? row.insuredPerson?.fullName ?? row.type,
          href: '/dsr',
        }));

      case 'policy_awaiting_check':
        return (
          await this.prisma.client.policy.findMany({
            where: {
              status: { in: ['ISSUED', 'CHECKING_IN_PROGRESS'] },
              ...(ownerUserId ? { customer: ownedBy(ownerUserId) } : {}),
            },
            select: {
              id: true,
              policyNumber: true,
              customer: { select: { legalName: true } },
            },
            orderBy: { createdAt: 'asc' },
            take,
          })
        ).map((row) => ({
          id: row.id,
          title: row.policyNumber ?? row.customer.legalName,
          subtitle: row.policyNumber ? row.customer.legalName : undefined,
          href: `/policies/${row.id}`,
        }));

      case 'collection_overdue':
      case 'invoice_awaiting_collection':
        return this.outstandingInvoiceRecords(kind, asOf, take);

      case 'reconciliation_exception_open':
        return (
          await this.prisma.client.reconciliationException.findMany({
            where: { status: 'open' },
            select: { id: true, varianceAmount: true },
            orderBy: { createdAt: 'asc' },
            take,
          })
        ).map((row) => ({
          id: row.id,
          /*
           * ⚠️ THE VARIANCE IS WHAT IDENTIFIES AN EXCEPTION TO A FINANCE OFFICER — it has no name
           * and no number of its own. ⛔ `toFixed(3)` and not a formatted amount: the web renders
           * money in the reader's own locale, and a pre-formatted figure here would be the second
           * place this product decides what money looks like.
           */
          title: row.varianceAmount.toFixed(3),
          href: '/bank-reconciliation',
        }));

      case 'premium_collected_not_remitted':
        return (await waitingForInsurer(this.prisma.client))
          .slice(0, take)
          .map((row) => ({
            id: row.id,
            title: row.invoice.customer.legalName,
            invoiceNumber: invoiceNumberOf(row.invoice),
            // What is left of the insurer's share: premium, tax and fees (module 8).
            subtitle: row.left.toFixed(3),
            href: `/invoices/${row.invoice.id}`,
          }));

      case 'user_without_role':
        return (
          await this.prisma.client.user.findMany({
            where: {
              roles: { none: {} },
              email: { not: SYSTEM_ACCOUNT_EMAIL },
            },
            select: { id: true, fullName: true, email: true },
            orderBy: { createdAt: 'asc' },
            take,
          })
        ).map((row) => ({
          id: row.id,
          title: row.fullName,
          subtitle: row.email,
          href: '/settings/users',
        }));

      case 'employee_awaiting_deprovisioning':
        return (
          await this.prisma.client.accessDeprovisioningChecklist.findMany({
            where: { completedAt: null },
            select: {
              id: true,
              employeeId: true,
              employee: { select: { fullName: true } },
            },
            orderBy: { triggeredAt: 'asc' },
            take,
          })
        ).map((row) => ({
          id: row.id,
          title: row.employee.fullName,
          href: `/employees/${row.employeeId}`,
        }));

      case 'incident_awaiting_containment':
        return (
          await this.prisma.client.incidentReport.findMany({
            where: { ...AWAITING_CONTAINMENT },
            select: { id: true, title: true },
            orderBy: { reportedAt: 'asc' },
            take,
          })
        ).map((row) => ({
          id: row.id,
          title: row.title,
          href: '/incidents',
        }));
      /* MODULE 12 — counted by their own services; the row opens the screen that lists them. */
      case 'training_hours_alert':
      case 'regulator_submission_overdue':
      case 'licensed_line_idle':
      case 'insurer_violation_unreported':
      case 'staff_vacancy_clock':
      case 'staff_expiry_alert':
      case 'renewal_open': // MODULE 18 — listed by `HomeService`, from the work list's service.
        return [];
      case 'rfq_exemption_without_evidence':
        return (
          await this.prisma.client.rfqArticle15DExemption.findMany({
            where: this.exemptionsWithoutEvidence(ownerUserId),
            select: {
              id: true,
              rfqId: true,
              rfq: {
                select: {
                  requestNumber: true,
                  opportunity: {
                    select: { customer: { select: { legalName: true } } },
                  },
                },
              },
            },
            orderBy: { recordedAt: 'asc' },
            take,
          })
        ).map((row) => ({
          id: row.id,
          title: row.rfq.opportunity.customer.legalName,
          subtitle: row.rfq.requestNumber,
          href: `/rfqs/${row.rfqId}`,
        }));
      case 'office_values_undecided':
        return (await this.undecidedOfficeValues(asOf)).map((code) => ({
          id: code,
          title: LEGAL_VALUE_NAME_AR[code] ?? '',
          href: '/office-legal-values',
        }));
      case 'office_durations_unreviewed':
        return (await this.untouchedDurations()).slice(0, take).map((row) => ({
          id: row.id,
          // The screen names the process (`slaProcessName`): the stored name is not the reader's language.
          title: row.processType,
          href: '/sla-policies',
        }));
      case 'aml_assessment_due': {
        // The last assessment on record — the one whose period the next one follows. Its title
        // is its period, which is how `/aml-program` names an assessment too.
        const last = await this.amlAssessmentAlert(asOf);
        return last
          ? [
              {
                id: last.id,
                title: `${isoDay(last.periodFrom)} – ${isoDay(last.periodTo)}`,
                href: '/aml-program',
              },
            ]
          : [];
      }
    }
  }

  /** The api's one definition of «بلا إثبات» (`exemptionLacksEvidence`), as a query. */
  private exemptionsWithoutEvidence(ownerUserId: WorkScope | null) {
    return {
      exemption: 'AT_CUSTOMER_REQUEST' as const,
      evidenceCommunicationLogId: null,
      ...(ownerUserId
        ? { rfq: { opportunity: { customer: ownedBy(ownerUserId) } } }
        : {}),
    };
  }

  countExemptionsWithoutEvidence(
    ownerUserId: WorkScope | null,
  ): Promise<number> {
    return this.prisma.client.rfqArticle15DExemption.count({
      where: this.exemptionsWithoutEvidence(ownerUserId),
    });
  }

  /** Decision 138 — the codes the office supplies itself that have no value in force today. */
  async undecidedOfficeValues(asOf: Date): Promise<string[]> {
    const inForce = await this.prisma.client.legalValue.findMany({
      where: {
        code: { in: [...OFFICE_OWNED_LEGAL_VALUE_CODES] },
        correctedAt: null,
        effectiveFrom: { lte: asOf },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: asOf } }],
      },
      select: { code: true },
    });
    const decided = new Set(inForce.map((row) => row.code));
    return OFFICE_OWNED_LEGAL_VALUE_CODES.filter((code) => !decided.has(code));
  }

  /**
   * Decision 138/ب — the durations as they came with the office, while nobody has changed a single
   * one. The first one somebody saves says that they were looked at, and the row leaves.
   */
  async untouchedDurations(): Promise<{ id: string; processType: string }[]> {
    const touched = await this.prisma.client.slaPolicy.count({
      where: { updatedByUserId: { not: null } },
    });
    if (touched > 0) return [];
    return this.prisma.client.slaPolicy.findMany({
      where: { status: 'ACTIVE' },
      select: { id: true, processType: true },
      orderBy: { policyName: 'asc' },
    });
  }

  /**
   * MODULE 12 leftovers (decision 235/22) — the last assessment, when the next one is due within
   * the alert window or overdue; null otherwise, and null when none was ever recorded (which
   * `/aml-program` says in its own words and does not alert on).
   *
   * ⛔ `nextAssessmentDue` IS THE ONE DEFINITION of the alert. The programme's screen calls it
   * with the same newest `periodTo`; a second rule here would let the two disagree.
   */
  async amlAssessmentAlert(
    asOf: Date,
  ): Promise<{ id: string; periodFrom: Date; periodTo: Date } | null> {
    const last = await this.prisma.client.amlRiskAssessment.findFirst({
      select: { id: true, periodFrom: true, periodTo: true },
      orderBy: [{ periodTo: 'desc' }, { recordedAt: 'desc' }, { id: 'asc' }],
    });
    if (last === null) return null;
    return nextAssessmentDue(last.periodTo, asOf).alert ? last : null;
  }

  /**
   * 🔴 THE TWO AGGREGATE SOURCES — the same SQL their counts use, without the outer
   * `COUNT(*)`.
   *
   * ⚠️ «Collected in full» is `SUM(receipts) < totalAmount`, a CROSS-ROW aggregate Prisma cannot
   * put in a `where`, which is why both counts are raw. ⛔ And the receipt predicate stays in the
   * JOIN: a WHERE on a LEFT JOIN's right-hand side turns it into an inner join and silently drops
   * every NEVER-PAID invoice — the recorded trap, and the rows that matter most.
   *
   * ⚠️ AND ONE COMPARISON IS THE WHOLE PARTITION: an invoice is overdue when any instalment still owed
   * is past its day (module 7 item 5), and awaiting when none is — so no invoice falls in both.
   */
  private async outstandingInvoiceRecords(
    kind: 'collection_overdue' | 'invoice_awaiting_collection',
    asOf: Date,
    take: number,
  ): Promise<HomeWorkRecord[]> {
    const todayUtcMidnight = jordanDayOf(asOf);
    // One row per invoice, on the earliest instalment still owed.
    const rows = await this.prisma.client.$queryRaw<
      OutstandingInvoiceRecordRow[]
    >`
      SELECT i.id, c."legalName" AS "customerLegalName",
             i."numberSeries", i."numberYear", i."numberInSeries"
      FROM "Invoice" i
      JOIN "Customer" c ON c.id = i."customerId"
      JOIN (
        SELECT n."invoiceId", n."dueDate"
        FROM "InvoiceInstalment" n
        LEFT JOIN "Receipt" r ON r."instalmentId" = n.id
        WHERE NOT instalment_owed_no_more(n.id, now()::timestamp)
        GROUP BY n.id
        HAVING COALESCE(SUM(r.amount), 0) < n.amount
      ) AS owed ON owed."invoiceId" = i.id
      WHERE i.status <> 'CANCELLED'
      GROUP BY i.id, c.id
      HAVING (MIN(owed."dueDate") < ${todayUtcMidnight}) = ${kind === 'collection_overdue'}
      ORDER BY MIN(owed."dueDate") ASC, i.id ASC
      LIMIT ${take}
    `;
    return rows.map((row) => ({
      id: row.id,
      // An opening balance has no number of the series, so it is named by its customer.
      title: row.customerLegalName,
      invoiceNumber: invoiceNumberOf(row),
      href: `/invoices/${row.id}`,
    }));
  }

  /* ---- the figures -------------------------------------------------------------------- */

  countOpenOpportunities(ownerUserId: WorkScope | null): Promise<number> {
    return this.prisma.client.opportunity.count({
      where: {
        // «Open» = not at a terminal state, and the terminal states are DERIVED. See
        // `OPPORTUNITY_TERMINAL_STATUSES` below for why they are not written out here.
        status: { notIn: [...OPPORTUNITY_TERMINAL_STATUSES] },
        ...(ownerUserId ? { customer: ownedBy(ownerUserId) } : {}),
      },
    });
  }

  countRfqsAwaitingReply(ownerUserId: WorkScope | null): Promise<number> {
    return this.prisma.client.rFQInsurer.count({
      where: {
        status: { in: ['SENT', 'VIEWED'] },
        sentAt: { not: null },
        respondedAt: null,
        ...(ownerUserId
          ? { rfq: { opportunity: { customer: ownedBy(ownerUserId) } } }
          : {}),
      },
    });
  }

  countActiveCustomers(ownerUserId: WorkScope | null): Promise<number> {
    return this.prisma.client.customer.count({
      where: { status: 'ACTIVE', ...ownedBy(ownerUserId) },
    });
  }
  /*
   * ────────────────────────────────────────────────────────────────────────────────────────
   * OWNER DECISION 199 RULING 2, ITEM 5 — THE OFFICE ADMINISTRATOR'S OWN WORK.
   *
   * 🔴 «For an office administrator it must not be near-empty.» Measured against the generated
   * permission fixture: that role holds 48 codes and NOT ONE of them gates any of the nine
   * sources above, so their queue was empty by construction -- nine rows about selling, placing,
   * claiming and collecting, which is not what an administrator does.
   *
   * ⛔ ALL THREE ARE OFFICE-WIDE AND TAKE NO OWNER FILTER, which is a fact about the work rather
   * than a shortcut: an account with no role, a departing employee's access and an uncontained
   * incident belong to the OFFICE, and "my accounts with no role" is not a question anybody asks.
   * ────────────────────────────────────────────────────────────────────────────────────────
   */

  /**
   * An account that can sign in and do nothing.
   *
   * ⚠️ `none` RATHER THAN A COUNT OF ZERO, because Prisma expresses "has no related row" as a
   * relation filter and a `_count` comparison is not available in a `where`. ⛔ And it is the
   * ASSIGNMENT that is counted, not the role: a user holding only a RETIRED role still reaches
   * nothing, but that is `Role.status`'s question and the Role screen's row -- counting it here
   * would make one figure answer two questions and be wrong about both.
   */
  countUsersWithoutRole(): Promise<number> {
    return this.prisma.client.user.count({
      where: {
        roles: { none: {} },
        /*
         * 🔴 THE INTERNAL SERVICE ACCOUNT IS NOT A PROVISIONING JOB — WALK FINDING S4.
         *
         * The system and security administrator opened home on 22 December and read «حسابات بلا
         * دور: 1 ← أسنِد دوراً». The account was `IBMS System (scheduled jobs)` — the row every
         * `@Cron` job attributes its writes to, which exists BECAUSE `AuditLogEntry.userId` is a
         * FK to `User` and holds no role BY DESIGN. ⟶ The one item on that administrator's home
         * screen was a task that must never be done.
         *
         * ⛔ AND IT IS EXCLUDED BY ADDRESS, NOT BY «has no role and never signs in». A rule about
         * behaviour would also hide a real account somebody provisioned and abandoned, which is
         * exactly what this row exists to surface.
         */
        email: { not: SYSTEM_ACCOUNT_EMAIL },
      },
    });
  }

  /**
   * A de-provisioning checklist still open.
   *
   * ⚠️ THE DEADLINE IS REAL. `termination_access_revocation` is in `SLA_REGISTRY` at two business
   * days, so the bar this row draws measures something the office is actually held to -- unlike a
   * threshold invented to give a row a bar.
   */
  countOpenDeprovisioningChecklists(): Promise<number> {
    return this.prisma.client.accessDeprovisioningChecklist.count({
      where: { completedAt: null },
    });
  }

  /**
   * The oldest open de-provisioning, in whole HOURS, or null when there is none.
   *
   * 🔴 HOURS, NOT DAYS, AND THE REGISTRY IS WHY. `termination_access_revocation` is
   * `{ value: 0, unit: 'hours' }` -- «same business day as trigger» -- escalating to IT management
   * at 24 hours. My first version returned DAYS and the comment beside it claimed a two-business-
   * day target, which is the VENDOR entry (`vendor_termination_access_revocation`). A day-grained
   * age against an hour-grained obligation renders every fresh row as 0, and a bar that reads
   * zero for the whole of the day it is due is worse than no bar.
   */
  async oldestOpenDeprovisioningAgeHours(asOf: Date): Promise<number | null> {
    const row =
      await this.prisma.client.accessDeprovisioningChecklist.findFirst({
        where: { completedAt: null },
        orderBy: { triggeredAt: 'asc' },
        select: { triggeredAt: true },
      });
    if (!row) return null;
    return Math.floor(
      (asOf.getTime() - row.triggeredAt.getTime()) / (60 * 60 * 1000),
    );
  }

  /**
   * An incident reported and not yet contained.
   *
   * ⛔ `containedAt: null` AND NOT a status check. `IncidentReport.containedAt` is the instant the
   * FIRST containment action was taken, and the schema's own constraint
   * (`IncidentReport_contained_needs_an_action`) refuses a contained report with no action -- so
   * the timestamp is the fact, where a status can be moved by hand.
   */
  /**
   * ⚠️ THE PREDICATE IS SHARED WITH `/incidents` — WALK 2 ROW 26.
   *
   * This clause was written here and an equivalent one in `IncidentRepository`, so the home screen
   * and the screen it OPENS each decided for themselves what «awaiting containment» means. They
   * agreed, and nothing was keeping them agreeing. ⟶ `AWAITING_CONTAINMENT`, one declaration, with
   * the reasoning for why severity is NOT part of it on the constant itself.
   */
  countIncidentsAwaitingContainment(): Promise<number> {
    return this.prisma.client.incidentReport.count({
      where: { ...AWAITING_CONTAINMENT },
    });
  }

  /**
   * The oldest uncontained incident, in whole HOURS, or null when there is none.
   *
   * ⚠️ HOURS because `incident_containment` is `{ value: 4, unit: 'hours' }`. Reported in days,
   * every incident inside its own target would read 0 against a limit of 0.
   */
  async oldestUncontainedIncidentAgeHours(asOf: Date): Promise<number | null> {
    const row = await this.prisma.client.incidentReport.findFirst({
      where: { containedAt: null },
      orderBy: { reportedAt: 'asc' },
      select: { reportedAt: true },
    });
    if (!row) return null;
    return Math.floor(
      (asOf.getTime() - row.reportedAt.getTime()) / (60 * 60 * 1000),
    );
  }
}

/** A calendar day as `YYYY-MM-DD`. */
function isoDay(value: Date): string {
  return value.toISOString().slice(0, 10);
}
