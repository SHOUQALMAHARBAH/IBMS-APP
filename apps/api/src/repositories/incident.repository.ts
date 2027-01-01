import { Injectable } from '@nestjs/common';
import {
  AWAITING_CONTAINMENT,
  CONTAINMENT_SLA_SEVERITIES,
  CONTAINMENT_WINDOW_MS,
} from '../modules/compliance-risk/incident.config';
import type { IncidentNoticeParty, IncidentReport, Prisma } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import type { TenantTransactionClient } from '../prisma/tenant-scope.extension';

/** The one terminal state; everything else is still open. */
const CLOSED_INCIDENT_STATUS = 'CLOSED' as IncidentReport['status'];

export interface CreateIncidentInput {
  title: string;
  description: string;
  severity: string;
  discoveredAt: Date;
  occurredAt: Date | null;
  reportedByUserId: string;
  dataCategoriesAffected: string | null;
  subjectsAffectedEstimate: number | null;
}

export interface IncidentScope {
  status?: string;
  severity?: string;
  classification?: string;
}

/**
 * Process 55 — owns `IncidentReport`. Status moves go through
 * `WorkflowTransitionService` (the `@Global()` `WorkflowModule`), not this
 * repository. The three non-status stamps below (co-sign, senior-management
 * notification, affected-subject notification) are all status-conditional/
 * write-once `updateMany` calls, the `race-safe-invariants.md` shape.
 */
/**
 * The combined-duty act, on every read and write that returns an incident.
 *
 * `IncidentReport_classification_maker_checker_distinct` requires that whoever CLASSIFIES an incident (the
 * DPO's judgement on whether it is a personal-data breach, which is what starts the statutory notification
 * clock) is not whoever co-signs that classification at senior-management level. **A classification is the
 * decision that a regulator and the affected data subjects either do or do not get told** — so whether two
 * people agreed is what the record exists to say, and the co-sign stamp reads as filled either way.
 *
 * Part 4 step 5: on the record, not only in the report at `/internal-controls`.
 */
/**
 * Owner decision 56 — the containment log travels with the incident on EVERY read,
 * because the screen that offers the contain button is the screen that must show what
 * was already done. Newest first: a reader opening a live incident wants the most
 * recent action, and the oldest is `containedAt` which the row already carries.
 */
const INCIDENT_INCLUDE = {
  classificationCombinedDutyAct: true,
  containmentActions: { orderBy: { takenAt: 'desc' } },
  notices: { orderBy: [{ givenAt: 'desc' }, { recordedAt: 'desc' }] },
  reportedByUser: {
    select: { department: { select: { name: true, nameAr: true } } },
  },
} satisfies Prisma.IncidentReportInclude;

export type IncidentReportWithAct = Prisma.IncidentReportGetPayload<{
  include: typeof INCIDENT_INCLUDE;
}>;

@Injectable()
export class IncidentRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** `alongside` commits or fails with the report. */
  create(
    input: CreateIncidentInput,
    alongside: (tx: TenantTransactionClient, id: string) => Promise<void>,
  ): Promise<IncidentReportWithAct> {
    return this.prisma.client.$transaction(async (tx) => {
      const row = await tx.incidentReport.create({
        include: INCIDENT_INCLUDE,
        data: input,
      });
      await alongside(tx, row.id);
      return row;
    });
  }

  /**
   * PRIV-SOP-09, exception 2 — what was held MATERIAL only because nobody was sure is settled. Once,
   * and never after management has co-signed it. False: somebody was there first.
   */
  settleDoubt(
    id: string,
    classification: 'MATERIAL' | 'NON_MATERIAL',
    byUserId: string,
    alongside: (tx: TenantTransactionClient) => Promise<void>,
  ): Promise<boolean> {
    return this.prisma.client.$transaction(async (tx) => {
      const { count } = await tx.incidentReport.updateMany({
        where: {
          id,
          status: 'CLASSIFIED',
          classifiedInDoubt: true,
          seniorManagementCoSignUserId: null,
        },
        data: {
          classification,
          classifiedInDoubt: false,
          classifiedByDpoUserId: byUserId,
        },
      });
      if (count === 0) return false;
      await alongside(tx);
      return true;
    });
  }

  /** From the containment until the close; written again, it replaces what was there. */
  recordEradication(
    id: string,
    eradicationNote: string,
  ): Promise<Prisma.BatchPayload> {
    return this.prisma.client.incidentReport.updateMany({
      where: { id, status: { notIn: ['REPORTED', 'CLOSED'] } },
      data: { eradicationNote },
    });
  }

  /** Runs `write` in one transaction of its own. */
  inTransaction(
    write: (tx: TenantTransactionClient) => Promise<void>,
  ): Promise<void> {
    return this.prisma.client.$transaction(write);
  }

  /** Once, on a report written before the field existed: both clocks count from it. */
  recordDiscovery(
    id: string,
    discoveredAt: Date,
  ): Promise<Prisma.BatchPayload> {
    return this.prisma.client.incidentReport.updateMany({
      where: { id, discoveredAt: null },
      data: { discoveredAt },
    });
  }

  /** The last answer stands; the audit trail keeps the one it replaced. */
  async answerSeriousHarm(
    id: string,
    likely: boolean,
    reason: string,
  ): Promise<void> {
    await this.prisma.client.incidentReport.update({
      where: { id },
      data: { seriousHarmLikely: likely, seriousHarmReason: reason },
      select: { id: true },
    });
  }

  /** A notice given. Appended: the table refuses a change and a deletion. */
  async appendNotice(input: {
    incidentReportId: string;
    party: IncidentNoticeParty;
    givenAt: Date;
    channel: string;
    text: string;
    recordedByUserId: string;
  }): Promise<void> {
    await this.prisma.client.incidentNotice.create({
      data: input,
      select: { id: true },
    });
  }

  /**
   * PRIV-SRS-02 `containment_actions` — **Text (log), REQUIRED**, «Timestamped
   * containment actions». APPEND, never update: the dictionary says log, and
   * `IncidentService.contain` writes one of these BEFORE the status transition
   * because `IncidentReport_contained_needs_an_action` refuses to stamp
   * `containedAt` with an empty log.
   *
   * `organizationId` is supplied by `tenantScopeExtension`, never by hand.
   */
  appendContainmentAction(input: {
    incidentReportId: string;
    description: string;
    actionTakenByUserId: string;
  }): Promise<{ id: string }> {
    return this.prisma.client.incidentContainmentAction.create({
      select: { id: true },
      data: {
        incidentReportId: input.incidentReportId,
        description: input.description,
        actionTakenByUserId: input.actionTakenByUserId,
      },
    });
  }

  findById(id: string): Promise<IncidentReportWithAct | null> {
    return this.prisma.client.incidentReport.findUnique({
      include: INCIDENT_INCLUDE,
      where: { id },
    });
  }

  /**
   * The open incident register (Part D §5.1 item #9) — same reasoning as
   * `DsrRepository.findOpenQueue`: filtered in SQL so an old unresolved
   * incident is never evicted by newer ones, ordered oldest first so a cap
   * truncates the least urgent tail rather than the most urgent head.
   */
  findOpenRegister(take: number): Promise<IncidentReportWithAct[]> {
    return this.prisma.client.incidentReport.findMany({
      include: INCIDENT_INCLUDE,
      where: { status: { not: CLOSED_INCIDENT_STATUS } },
      orderBy: { reportedAt: 'asc' },
      take,
    });
  }

  findMany(
    scope: IncidentScope,
    take: number,
  ): Promise<IncidentReportWithAct[]> {
    return this.prisma.client.incidentReport.findMany({
      include: INCIDENT_INCLUDE,
      where: {
        ...(scope.status ? { status: scope.status as never } : {}),
        ...(scope.severity ? { severity: scope.severity } : {}),
        ...(scope.classification
          ? { classification: scope.classification as never }
          : {}),
      },
      orderBy: { reportedAt: 'desc' },
      take,
    });
  }

  /**
   * 🔴 WALK FINDING A14 · Q7 — HOW MANY CONTAINMENTS ARE OVERDUE, OVER EVERY ROW.
   *
   * The incidents screen counted `isContainmentOverdue` across the rows it had LOADED, and
   * `IncidentService.list` truncates at `INCIDENT_READ_LIMIT` with nothing but a log line. So on
   * an office past that limit the one screen that reports overdue containments reported a number
   * taken from a subset — silently, and always too low.
   *
   * ⚠️ THE RULE IS THE SAME ONE `isContainmentOverdue` APPLIES, expressed as a query: a
   * severity the containment SLA covers, nothing recorded as contained, and a report older than
   * the window. ⛔ Both read `CONTAINMENT_WINDOW_MS` and `CONTAINMENT_SLA_SEVERITIES` — a
   * literal here would be a second home for the window, and the first one somebody changed would
   * leave the tile and the row disagreeing about the same incident.
   */
  countContainmentOverdue(scope: IncidentScope, now: Date): Promise<number> {
    return this.prisma.client.incidentReport.count({
      where: {
        ...(scope.status ? { status: scope.status as never } : {}),
        ...(scope.classification
          ? { classification: scope.classification as never }
          : {}),
        /*
         * ⚠️ AND `scope.severity` IS DELIBERATELY NOT SPREAD HERE — WALK 2 ROW 26's NEIGHBOUR.
         *
         * It was, immediately above a `severity: { in: … }` of this method's own, so the later key
         * won and a caller's severity filter was DISCARDED IN SILENCE. ⛔ `tsc` cannot see it: a
         * spread followed by a literal key is legal and later-wins is the defined behaviour.
         *
         * ⟶ The containment SLA covers `critical` and only `critical`, so a severity filter on
         *   this count is either that same value or an empty answer — and silently answering the
         *   wrong question is the worse of the two. Named rather than quietly dropped.
         */
        severity: { in: CONTAINMENT_SLA_SEVERITIES as string[] },
        containedAt: null,
        reportedAt: { lt: new Date(now.getTime() - CONTAINMENT_WINDOW_MS) },
      },
    });
  }

  /**
   * 🔴 WALK 2 ROW 26 — THE FIGURE THE HOME SCREEN COUNTS, ASKED OF THE SAME TABLE.
   *
   *   > «الرئيسية تقول ٤ تنتظر الاحتواء وأقدمها منذ ٤٢٤ يوم عمل والحد ٤، وشاشة الحوادث تقول
   *   >  «فات موعد الاحتواء ٠»»
   *
   * Both numbers were right and they answered DIFFERENT QUESTIONS: «how many still need
   * containing» (any severity, any age) against «how many have missed the containment deadline»
   * (`critical` only, past four hours). ⛔ The screen the home item OPENS drew only the second, so
   * a reader who pressed «٤ تنتظر الاحتواء» arrived at a board whose every figure disagreed with
   * the one they had just read.
   *
   * ⟶ Both figures come from here now, and `/incidents` draws both — so the home's number is on
   *   the screen it opens. ⛔ The populations are NOT merged: an incident below `critical` still
   *   needs containing and has no clock, and folding it into the overdue count would invent a
   *   deadline the backlog does not give it.
   *
   * ⚠️ `HomeRepository.countIncidentsAwaitingContainment` reads this same predicate, so the home
   * and this screen cannot drift about what «awaiting containment» means.
   */
  countAwaitingContainment(scope: IncidentScope): Promise<number> {
    return this.prisma.client.incidentReport.count({
      where: {
        ...(scope.status ? { status: scope.status as never } : {}),
        ...(scope.severity ? { severity: scope.severity } : {}),
        ...(scope.classification
          ? { classification: scope.classification as never }
          : {}),
        ...AWAITING_CONTAINMENT,
      },
    });
  }

  /** The Senior Management co-sign — write-once
   * (`seniorManagementCoSignUserId IS NULL`), legal only for a MATERIAL
   * incident. `assertDifferentActors` is enforced by the caller before this
   * write; the `IncidentReport_classification_maker_checker_distinct` CHECK
   * (migration 20260906120000) is the DB-layer backstop. */
  recordCoSign(
    id: string,
    seniorManagementCoSignUserId: string,
    /**
     * Part 4 — the declared combined-duty act, when the checker IS the maker in an office that has declared
     * COMBINED mode. Null on every ordinary two-person act. The column is what this pair's CHECK constraint
     * reads: with it null, a self-approval is refused by the database whatever the application decided.
     */
    combinedDutyActId: string | null = null,
  ): Promise<Prisma.BatchPayload> {
    return this.prisma.client.incidentReport.updateMany({
      where: {
        id,
        classification: 'MATERIAL',
        seniorManagementCoSignUserId: null,
      },
      data: {
        seniorManagementCoSignUserId,
        ...(combinedDutyActId === null
          ? {}
          : { classificationCombinedDutyActId: combinedDutyActId }),
      },
    });
  }

  /** Write-once — legal only for a MATERIAL incident. */
  recordSeniorManagementNotified(
    id: string,
    notifiedAt: Date,
  ): Promise<Prisma.BatchPayload> {
    return this.prisma.client.incidentReport.updateMany({
      where: {
        id,
        classification: 'MATERIAL',
        seniorManagementNotifiedAt: null,
      },
      data: { seniorManagementNotifiedAt: notifiedAt },
    });
  }

  /** Write-once — legal once a classification decision exists (Material or
   * Non-Material); not before, since a not-yet-classified incident hasn't
   * yet determined whether affected data subjects even need notifying. */
  recordAffectedSubjectsNotified(
    id: string,
    notifiedAt: Date,
  ): Promise<Prisma.BatchPayload> {
    return this.prisma.client.incidentReport.updateMany({
      where: {
        id,
        classification: { not: 'NOT_YET_CLASSIFIED' },
        affectedDataSubjectsNotifiedAt: null,
      },
      data: { affectedDataSubjectsNotifiedAt: notifiedAt },
    });
  }
}
