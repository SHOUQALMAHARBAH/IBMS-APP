import { heldWhere, ownedBy, type WorkScope } from '../common/work-cover';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { OPEN_REFUSED_ROW } from './legacy-import-batch.repository';
import { classifyTimer } from '../modules/sla-dashboard/sla-dashboard.config';

/**
 * The counts behind the notification bell.
 *
 * COUNTS, never rows, and that is the whole design. Reading a screening match
 * or a claim is an `isSensitiveDataAccess` audit event in this codebase —
 * `screening.controller.ts` already keeps a separate `matches/pending-count`
 * endpoint for exactly this reason, "without pulling Highly Confidential rows
 * (and so without an `isSensitiveDataAccess` read)". A bell that rendered on
 * every page load would otherwise write a sensitive-read row per navigation,
 * per user, and put customer names and claim narratives into a payload whose
 * only job is to say how many things need attention.
 *
 * So every method here returns a number. The notification centre says "3
 * claims are awaiting an insurer response" and links to the screen that
 * already enforces its own permissions and writes its own audit row when the
 * reader actually opens it.
 */
@Injectable()
export class NotificationRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * SLA timers past their deadline and not yet resolved — breached or escalated. `escalatedTo` is
   * free text (a role name or a function that has no RBAC role at all), so the caller decides who
   * may see these.
   *
   * ## 🔴 WALK 2 ROW 3 — THREE SURFACES, THREE NUMBERS, AND NONE OF THEM AGREED
   *
   *   > «الجرس: «المتجاوزة ٨»، ولوحة المهل: «تجاوزت المهلة ٠» و«مصعّدة ١٩»»
   *   > … «المتجاوزة: ١ لهذا الدور، ٨ للمدير، ٠ على اللوحة»
   *
   * Both halves were right about what they measured and the two measurements were DIFFERENT
   * QUESTIONS, which is why no reader could reconcile them:
   *
   *   · this method asked `dueAt < now AND pausedAt IS NULL` — a raw-`dueAt` comparison, so it is
   *     PAUSE-BLIND: a timer that was paused for a week and resumed has `dueAt` unmoved and
   *     `pausedTotalMs` of a week, and this counted it overdue while its adjusted deadline had
   *     not arrived. That is the exact over-reporting-against-the-brokerage class
   *     `classifyTimer`'s own header records fixing for the dashboard;
   *   · the dashboard's «تجاوزت المهلة» tile shows the LEAF state `breached`, and `classifyTimer`
   *     puts `escalated` ahead of it — so every one of the 19 past-due timers had been escalated
   *     by the sweep and the leaf count was correctly ZERO.
   *
   * ⟶ ONE DEFINITION AND ONE IMPLEMENTATION: this counts through `classifyTimer`, the fold the
   *   dashboard already publishes, and «overdue» is its `breached` and `escalated` states together
   *   — which is `openBreached`, a figure the dashboard has computed since it was written and did
   *   not draw. The tile is drawn now (`/sla-dashboard`), so the bell's number is a SUBSET of a
   *   figure on screen rather than a fourth answer.
   *
   * ⚠️ IT READS ROWS AND COUNTS THEM, WHICH THIS FILE'S OWN HEADER WOULD SEEM TO FORBID. It does
   * not: the header's rule is about the PAYLOAD — «every method here returns a number» — and this
   * returns a number. What it may not do is put a claim narrative or a customer name on a page
   * rendered on every navigation, and an `SlaTimer` carries neither. ⛔ A `count()` could not
   * express the rule at all: the adjusted deadline is `dueAt + pausedTotalMs`, a column added to a
   * timestamp, which Prisma cannot write in a `where` — so the alternatives were raw SQL carrying a
   * SECOND copy of the rule, or this.
   *
   * ⚠️ AND THE SELECT IS NARROW ON PURPOSE: exactly the eight columns `classifyTimer` reads.
   */
  async countOverdueSlaTimers(
    now: Date,
    escalatedTo?: string[],
  ): Promise<number> {
    const rows = await this.prisma.client.slaTimer.findMany({
      where: {
        resolvedAt: null,
        ...(escalatedTo && escalatedTo.length > 0
          ? { escalatedTo: { in: escalatedTo } }
          : {}),
      },
      select: {
        id: true,
        entityType: true,
        entityId: true,
        workflowName: true,
        dueAt: true,
        createdAt: true,
        resolvedAt: true,
        pausedAt: true,
        pausedTotalMs: true,
        breachedAt: true,
        escalatedAt: true,
        escalatedTo: true,
      },
    });
    /*
     * ⚠️ `dueSoonCutoff` IS `now`, AND THAT IS NOT A SHORTCUT. `classifyTimer` only consults it to
     * tell `due_soon` from `on_track`, and both are states this count discards — so passing `now`
     * makes the window empty and the two collapse into one, which is exactly what «is this overdue»
     * needs. ⛔ Inventing a window here would be this gate's own subject: a second figure deciding
     * a question the dashboard already decides.
     */
    return rows.filter((row) => {
      const state = classifyTimer(row, now, now);
      return state === 'breached' || state === 'escalated';
    }).length;
  }

  /** Claims where the insurer has not responded past the per-line threshold
   *  (Process 27). An open alert is one that has not been resolved. */
  countOpenClaimFollowUps(): Promise<number> {
    return this.prisma.client.claimFollowUpAlert.count({
      where: { resolvedAt: null },
    });
  }

  /** AML pattern hits still open (Process 48). */
  countOpenTransactionMonitoringAlerts(): Promise<number> {
    return this.prisma.client.transactionMonitoringAlert.count({
      where: { status: 'open' },
    });
  }

  /** Sanctions/PEP matches still awaiting a reviewer's decision. */
  countPendingScreeningMatches(): Promise<number> {
    return this.prisma.client.screeningMatch.count({
      where: { status: 'pending' },
    });
  }

  /**
   * MODULE 15 item 13 — suspicion reports the notification officer has not decided.
   *
   * 🔴 A COUNT, and the only read of `SuspicionReport` outside `aml-program.repository.ts`
   * (art. 16/ج): no column of the report is selected here.
   */
  countSuspicionReportsAwaitingDecision(): Promise<number> {
    return this.prisma.client.suspicionReport.count({
      where: { decision: null },
    });
  }

  /** Service requests assigned to THIS user and not yet finished. */
  countOpenServiceRequestsAssignedTo(whose: WorkScope): Promise<number> {
    return this.prisma.client.serviceRequest.count({
      where: {
        ...heldWhere(whose, 'assignedToUserId'),
        status: { notIn: ['fulfilled', 'cancelled'] },
      },
    });
  }

  /**
   * KYC files waiting for somebody to DECIDE them — book-wide.
   *
   * The counterpart to `countOwnedCustomersPendingKyc` below, and the two are not alternatives: that
   * one is scoped to the customer's OWNER, which is the Sales officer who captured the file, and it
   * tells them something true about their own book. It is the only pending-KYC notification that
   * existed, and the consequence was measured in `docs/kyc-path.md` as defect 2 — **a clean file
   * waiting for approval announced itself to nobody who could approve it**, so the only thing that ever
   * summoned a Compliance Officer was a match already raised. A customer could sit in PENDING_KYC
   * indefinitely: work stopped, not work annoyed.
   *
   * ## The four statuses, and why not the other four
   *
   * `SUBMITTED` — screening has not been run; somebody has to run it.
   * `SCREENING` / `EDD` — mid-flight and awaiting the next human step.
   * `COMPLIANCE_REVIEW` — screened, awaiting the approve-or-reject.
   *
   * `DRAFT` is excluded: the capturing officer has not finished, and nothing is owed to a reviewer yet.
   * `APPROVED` and `REJECTED` are decided. `PERIODIC_REVIEW_DUE` is excluded deliberately — it is a
   * RE-review on its own cadence rather than onboarding work, and folding it in here would make a
   * steady background number out of a count whose whole purpose is that it should reach zero.
   */
  countKycRecordsAwaitingDecision(): Promise<number> {
    return this.prisma.client.kYCRecord.count({
      where: {
        status: { in: ['SUBMITTED', 'SCREENING', 'EDD', 'COMPLIANCE_REVIEW'] },
      },
    });
  }

  /** Customers this user owns whose KYC has not been approved — the
   *  onboarding work sitting on their own desk. */
  countOwnedCustomersPendingKyc(whose: WorkScope): Promise<number> {
    return this.prisma.client.customer.count({
      where: { ...ownedBy(whose), status: 'PENDING_KYC' },
    });
  }

  /**
   * 🔴 OWNER DECISION 218 RULING 7 — «يُشعَر الموظّف». The applications THIS employee recorded
   * whose fourteenth working day passed with no written refusal (the daily sweep stamps that)
   * and which the company has not since accepted in writing.
   */
  countDeemedAcceptedApplicationsFor(userIds: string[]): Promise<number> {
    return this.prisma.client.insuranceApplication.count({
      where: {
        recordedByUserId: { in: userIds },
        deemedAcceptanceNotifiedAt: { not: null },
        responses: { none: { kind: 'ACCEPTED' } },
      },
    });
  }

  /** Module 3 item 11 — imported FILES with a refused row that still waits for somebody. By file: one
   * long file would otherwise drown every other thing the bell counts. */
  countImportsWithRefusedRows(): Promise<number> {
    return this.prisma.client.legacyImportBatch.count({
      where: { issues: { some: OPEN_REFUSED_ROW } },
    });
  }

  /** Files whose policies wait for a second person (decision 213/2). */
  countPoliciesBroughtInWaiting(): Promise<number> {
    return this.prisma.client.broughtInPolicyRequest.count({
      where: { decision: null },
    });
  }

  /** Module 4 item 7 — requests still waiting whose link was closed by five wrong answers and has no
   * newer open link. */
  countMandateLinksClosedByWrongAnswers(): Promise<number> {
    return this.prisma.client.mandate.count({
      where: {
        events: { none: {} },
        links: {
          some: { closeReason: 'WRONG_ATTEMPTS' },
          none: { closedAt: null },
        },
      },
    });
  }

  /**
   * MODULE 6 ITEM 14 — «Alert before it ends». The cover notes THIS employee recorded that end
   * inside the alert window, have not ended, and are not yet replaced by a policy.
   */
  countCoverNotesEndingFor(
    userIds: string[],
    now: Date,
    until: Date,
  ): Promise<number> {
    return this.prisma.client.coverNote.count({
      where: {
        recordedByUserId: { in: userIds },
        policyId: null,
        expiresAt: { gt: now, lte: until },
      },
    });
  }

  /**
   * OWNER DECISION 167/10 — claims NOTIFIED and not yet registered.
   *
   * `NOTIFIED` alone, which is the whole point: it is the state a claim is in between somebody
   * reporting it and the claims officer taking it on. ⛔ Every later status is work already picked
   * up, and counting those would make this item never reach zero.
   */
  countNewClaims(): Promise<number> {
    return this.prisma.client.claim.count({ where: { status: 'REPORTED' } });
  }

  /**
   * OWNER DECISION 167/10 — issued policies whose quality check has not been recorded.
   *
   * ⚠️ TWO STATUSES, and the second is the one a careless version drops. `ISSUED` is a policy
   * nobody has opened the check on; `CHECKING_IN_PROGRESS` is one where `recordIssuance` has moved
   * it but no `PolicyChecking` row carries a verdict yet. Both are awaiting the checker, and
   * `WORKFLOW_TRANSITIONS.Policy` reaches `DISCREPANCY`/`VERIFIED` only through a recorded check.
   *
   * ⛔ `DISCREPANCY` is NOT counted: that policy has been checked and the discrepancy is somebody
   * else's work (it files a professional-indemnity risk event and blocks delivery structurally —
   * message 60). A bell item a reader cannot clear is the noise that teaches them to ignore it.
   */
  countPoliciesAwaitingCheck(): Promise<number> {
    return this.prisma.client.policy.count({
      where: { status: { in: ['ISSUED', 'CHECKING_IN_PROGRESS'] } },
    });
  }

  /**
   * OWNER DECISION 167/10 — recommendations stopped for a conflict-of-interest disclosure.
   *
   * The same three conditions `blockedFromSend` applies, in the database rather than in TypeScript:
   * flagged, no disclosure, not yet sent. ⚠️ The `sentToClientAt` clause is what keeps this from
   * counting history — a recommendation that went out is not waiting on anything, whatever its
   * flag says.
   */
  countRecommendationsAwaitingDisclosure(): Promise<number> {
    return this.prisma.client.recommendation.count({
      where: {
        conflictOfInterestFlagged: true,
        conflictOfInterestDisclosure: null,
        sentToClientAt: null,
      },
    });
  }
}
