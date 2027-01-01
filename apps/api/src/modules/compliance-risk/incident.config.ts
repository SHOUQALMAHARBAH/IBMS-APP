import type { CombinedDutyAct } from '@ibms/db';
import {
  combinedDutyActView,
  type CombinedDutyActView,
} from '../../common/duty-segregation.view';
import type {
  IncidentClassification,
  IncidentNoticeParty,
  IncidentStatus,
  Prisma,
} from '@ibms/db';
import {
  breachClocks,
  type BreachClocksView,
  type BreachHoursAt,
} from './breach-clocks.config';

/**
 * Process 55/Part 6.2/Part 7.4 — the unified security + personal-data breach
 * workflow (backlog Part C #55's three checkboxes: the full state machine,
 * senior-management notification within 1 hour of Material classification,
 * and independent multi-regulator notification). The pure, deterministic
 * core: the severity/regulator domains, the containment-overdue check, and
 * the view/audit-snapshot builders.
 *
 * `IncidentReport` (Part 6.2/7.4 core schema), `IncidentStatus` /
 * `IncidentClassification`, and `WORKFLOW_TRANSITIONS.IncidentReport`
 * (a strictly linear `REPORTED -> CONTAINED -> IMPACT_ASSESSED -> CLASSIFIED
 * -> NOTIFIED -> RECOVERED -> CLOSED` chain, cited verbatim from
 * `workflow-state-transitions.md`) all pre-existed before this module — this
 * is their first real consumer. `SLA_REGISTRY`'s `incident_containment` (4
 * hours) and `incident_senior_management_notification` (1 hour) entries also
 * pre-existed. **No migration widens the model** — the maker/checker pair
 * (`classifiedByDpoUserId` / `seniorManagementCoSignUserId`) already had
 * both columns; the one migration this process adds
 * (`20260906120000_add_incident_maker_checker_check`) only adds the missing
 * DB-layer CHECK constraint backstop, the `Complaint`/`DataSubjectRequest`
 * shape. **No seed change** — `incident.report` / `incident.contain` /
 * `incident.classify` / `incident.notify-regulator` were all pre-seeded
 * ahead of time.
 *
 * This model is ALSO Part D's M09 (Incident & Breach Management) —
 * `pcms-privacy-modules.md`'s own one-line summary ("detection ->
 * containment -> notification -> RCA") and governing-document citation
 * (`Governing Policy §12`, `PRIV-SOP-09`) match this model's own doc comment
 * verbatim. Building backlog #55 is, in effect, also building M09 — see
 * `ibms-brain/meta/context/incident-management.md` for the full
 * cross-reference.
 *
 * `ibms-brain/meta/context/incident-management.md`.
 */

export const INCIDENT_SEVERITIES = [
  'low',
  'medium',
  'high',
  'critical',
] as const;
export type IncidentSeverity = (typeof INCIDENT_SEVERITIES)[number];

/** The three bodies an incident may be notified to — one incident may trigger more
 * than one, so this is a set (`IncidentReport.notifiedRegulators: String[]`).
 *
 * MODULE 11 item 10: the data-protection body is the UNIT (Central Bank session, day two,
 * page 29). The code named the Council. A row stored before keeps the word it was written
 * with: the web still words `RETIRED_INCIDENT_REGULATOR`, and nothing writes it any more. */
export const INCIDENT_REGULATORS = [
  'CBJ',
  'NCSC',
  'Personal_Data_Protection_Unit',
] as const;
export type IncidentRegulator = (typeof INCIDENT_REGULATORS)[number];
export const RETIRED_INCIDENT_REGULATOR = 'Personal_Data_Protection_Council';

/** One register of notices: a regulator is «notified» when a notice to it is recorded. */
export const REGULATOR_NOTICE_PARTY: Record<
  IncidentRegulator,
  IncidentNoticeParty
> = {
  CBJ: 'CBJ',
  NCSC: 'NCSC',
  Personal_Data_Protection_Unit: 'DATA_PROTECTION_UNIT',
};

export function regulatorsWithANotice(
  notices: readonly { party: IncidentNoticeParty }[],
): IncidentRegulator[] {
  return INCIDENT_REGULATORS.filter((r) =>
    notices.some((n) => n.party === REGULATOR_NOTICE_PARTY[r]),
  );
}

/** Cap on a book-wide `IncidentReport` list. */
export const INCIDENT_READ_LIMIT = 5000;

/** Only `critical` severity carries the 4-hour containment target (the
 * backlog's own wording: "4-hour target for critical"). */
export function requiresContainmentSla(severity: string): boolean {
  return CONTAINMENT_SLA_SEVERITIES.includes(severity);
}

/** Whether a critical-severity incident's containment is overdue **right
 * now** — pure, `now` injected so the view and its tests share one clock.
 * The generic `SlaTimer` (`incident_containment`) is the durable, dashboard-
 * visible record of this same fact; this is a cheap, live-recomputed
 * at-a-glance convenience on the incident's own read view, the
 * `BrokerLicense.isCurrentlyLapsed` / `ComplianceCalendarItem.isOverdue`
 * shape. */
/**
 * 🔴 WALK FINDING A14 · Q7 — ONE NUMBER FOR INCIDENTS OVERDUE.
 *
 * The containment window, as a single exported figure. It was a literal inside
 * `isContainmentOverdue` and nowhere else, which was fine while one function asked the question
 * — and the count now has to be asked of the DATABASE as well, over rows nobody loaded.
 *
 * ⛔ TWO EXPRESSIONS OF ONE RULE IS WHAT THIS CONSTANT PREVENTS. A `where` clause carrying its
 * own `4 * 60 * 60 * 1000` would be a second home for the window, and the first one somebody
 * changed would leave the tile and the row disagreeing about the same incident.
 */
export const CONTAINMENT_WINDOW_MS = 4 * 60 * 60 * 1000;

/** The severities the containment SLA applies to — the same set `requiresContainmentSla` asks
 *  about, exported so a query can express it. */
export const CONTAINMENT_SLA_SEVERITIES: readonly string[] = ['critical'];

/**
 * 🔴 «AWAITING CONTAINMENT», AS ONE PREDICATE — WALK 2 ROW 26.
 *
 * The home screen and `/incidents` both report how many incidents still need containing, and they
 * reported it from two independently written `where` clauses. ⛔ Two expressions of one rule is
 * what `CONTAINMENT_WINDOW_MS` was extracted to prevent one row above this; the same argument
 * applies to the rule that decides the POPULATION, and it had not been made.
 *
 * ⚠️ IT IS DELIBERATELY NOT FILTERED BY SEVERITY. An incident of any severity still has to be
 * contained; what only `critical` carries is a DEADLINE (see `CONTAINMENT_SLA_SEVERITIES`). ⟶ So
 * «awaiting» and «overdue» are two populations and the narrower one is a subset — which is why
 * `/incidents` draws both figures rather than one.
 */
export const AWAITING_CONTAINMENT = { containedAt: null } as const;

export function isContainmentOverdue(
  incident: { severity: string; containedAt: Date | null; reportedAt: Date },
  now: Date,
): boolean {
  if (!requiresContainmentSla(incident.severity) || incident.containedAt) {
    return false;
  }
  return now.getTime() - incident.reportedAt.getTime() > CONTAINMENT_WINDOW_MS;
}

/** «2026/3» — the office's own number for the record, one series a year. */
export function recordNumberOf(row: {
  serialYear: number | null;
  serialNumber: number | null;
}): string | null {
  return row.serialYear === null || row.serialNumber === null
    ? null
    : `${row.serialYear}/${row.serialNumber}`;
}

/** What PRIV-FRM-06 asks for and the table has no column for: `incident-kept-facts.repository.ts`. */
export interface IncidentKeptFacts {
  reporterPhone: string | null;
  /** Why the lighter answer was given. Null on a material one and on one classified before. */
  classificationReason: string | null;
  officerToldAt: string | null;
  technicalToldAt: string | null;
}
export const NO_KEPT_FACTS: IncidentKeptFacts = {
  reporterPhone: null,
  classificationReason: null,
  officerToldAt: null,
  technicalToldAt: null,
};

export interface IncidentReportRow {
  id: string;
  title: string;
  description: string;
  severity: string;
  status: IncidentStatus;
  reportedAt: Date;
  containedAt: Date | null;
  impactAssessedAt: Date | null;
  classification: IncidentClassification;
  classifiedByDpoUserId: string | null;
  seniorManagementCoSignUserId: string | null;
  seniorManagementNotifiedAt: Date | null;
  notifiedRegulators: string[];
  notifiedAt: Date | null;
  affectedDataSubjectsNotifiedAt: Date | null;
  rootCauseAnalysis: string | null;
  recoveredAt: Date | null;
  closedAt: Date | null;
  classificationCombinedDutyAct: CombinedDutyAct | null;
  /** Owner decision 56 — PRIV-SRS-02's `containment_actions` log. REQUIRED on the
   *  row type rather than optional, which is what makes the compiler name every
   *  read path: an optional field would leave one of them projecting an empty log
   *  while the others carried it, and the screen could not tell that apart from an
   *  incident nobody has contained. */
  containmentActions: IncidentContainmentActionRow[];
  touchesPersonalData: boolean | null;
  dataCategoriesAffected: string | null;
  subjectsAffectedEstimate: number | null;
  occurredAt: Date | null;
  reportedByUserId: string | null;
  reportedByUser: {
    department: { name: string | null; nameAr: string | null } | null;
  } | null;
  serialYear: number | null;
  serialNumber: number | null;
  classifiedInDoubt: boolean;
  eradicationNote: string | null;
  correctiveActions: string | null;
  /** MODULE 11 item 10 — null only on a report written before the field existed. */
  discoveredAt: Date | null;
  seriousHarmLikely: boolean | null;
  seriousHarmReason: string | null;
  notices: IncidentNoticeRow[];
}

/** One notice given, as it was recorded. Never edited: a second one is a second row. */
export interface IncidentNoticeRow {
  id: string;
  party: IncidentNoticeParty;
  givenAt: Date;
  channel: string;
  text: string;
  recordedByUserId: string;
  recordedAt: Date;
}

/** One entry of PRIV-SRS-02's **Text (log)** — «Timestamped containment actions».
 *  WHO and WHEN are part of the entry because the dictionary says timestamped and the
 *  procedure assigns the step to a function; a plain string could carry neither. */
export interface IncidentContainmentActionRow {
  id: string;
  description: string;
  actionTakenByUserId: string;
  takenAt: Date;
}

export interface IncidentReportView {
  id: string;
  title: string;
  description: string;
  severity: string;
  status: string;
  reportedAt: string;
  containedAt: string | null;
  impactAssessedAt: string | null;
  classification: string;
  classifiedByDpoUserId: string | null;
  seniorManagementCoSignUserId: string | null;
  /**
   * Part 4 step 5 — present when ONE person both classified the incident and co-signed that
   * classification, in an office that declared COMBINED. The co-sign stamp reads as filled either way.
   */
  classificationCombinedDutyAct: CombinedDutyActView | null;
  seniorManagementNotifiedAt: string | null;
  notifiedRegulators: string[];
  notifiedAt: string | null;
  affectedDataSubjectsNotifiedAt: string | null;
  rootCauseAnalysis: string | null;
  recoveredAt: string | null;
  closedAt: string | null;
  /** Derived — see `isContainmentOverdue`. */
  isContainmentOverdue: boolean;
  /**
   * OWNER DECISION 56 — WHAT WAS ACTUALLY DONE, newest first.
   *
   * Her words were «بس بغيّر الحالة إلى تم احتوائه»: the status changed and nothing
   * else existed to show. This array is the answer, and the NAME is deliberately
   * absent — `actionTakenByUserId` is a uuid, resolved to a person by decision 48's
   * resolver where a screen needs one, and resolving it here would put a second
   * answer to *who did this* in a config file.
   */
  containmentActions: {
    id: string;
    description: string;
    actionTakenByUserId: string;
    /**
     * WHO, BY NAME — decision 48, through `UserRepository.displayNamesForUserIds`.
     *
     * REQUIRED on this shape rather than optional, which is what makes the compiler
     * name every projection path. NULL means NO NAME and must never be filled from
     * the uuid beside it: the id stays on the wire because the list is keyed on
     * `id`, and what may not reach a reader is the id in place of a person.
     *
     * A log that showed only descriptions would discard the two facts the dictionary
     * types — timestamped, and attributable — which is the whole reason this is a
     * child table rather than a text column.
     */
    actionTakenByName: string | null;
    takenAt: string;
  }[];
  /** PRIV-SOP-09 step 4's three outputs. All three or none — the row-level CHECK
   *  `IncidentReport_impact_assessment_complete` makes any other combination
   *  unrepresentable once `impactAssessedAt` is set. */
  touchesPersonalData: boolean | null;
  dataCategoriesAffected: string | null;
  subjectsAffectedEstimate: number | null;
  /** `occurred_date` — distinct from `reportedAt`, which is `detected_date`. */
  occurredAt: string | null;
  reportedByUserId: string | null;
  recordNumber: string | null;
  reportedByName: string | null;
  reporterDepartment: string | null;
  reporterDepartmentAr: string | null;
  reporterPhone: string | null;
  officerToldAt: string | null;
  technicalToldAt: string | null;
  /** MATERIAL because nobody was sure (PRIV-SOP-09, exception 2): it may be settled later. */
  classifiedInDoubt: boolean;
  classificationReason: string | null;
  eradicationNote: string | null;
  correctiveActions: string | null;
  discoveredAt: string | null;
  seriousHarmLikely: boolean | null;
  seriousHarmReason: string | null;
  /** Newest first. */
  notices: {
    id: string;
    party: IncidentNoticeParty;
    givenAt: string;
    channel: string;
    text: string;
    recordedByName: string | null;
    recordedAt: string;
  }[];
  breachClocks: BreachClocksView;
}

export function deriveIncidentReportView(
  row: IncidentReportRow,
  now: Date,
  /**
   * Decision 48's resolved names, keyed by user id. REQUIRED rather than optional:
   * an optional argument would leave one call path projecting a nameless log while
   * the others carried names — a name after a CONTAIN and none after a LIST, which is
   * the `IncidentReport.load()` defect and is invisible to a test that only reads.
   * The compiler names every site instead.
   */
  actorNames: ReadonlyMap<string, string>,
  /** REQUIRED for the same reason: a register without the clocks would look like one with none due. */
  hoursAt: BreachHoursAt,
  facts: ReadonlyMap<string, IncidentKeptFacts>,
): IncidentReportView {
  const kept = facts.get(row.id) ?? NO_KEPT_FACTS;
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    severity: row.severity,
    status: row.status,
    reportedAt: row.reportedAt.toISOString(),
    containedAt: row.containedAt ? row.containedAt.toISOString() : null,
    impactAssessedAt: row.impactAssessedAt
      ? row.impactAssessedAt.toISOString()
      : null,
    classification: row.classification,
    classifiedByDpoUserId: row.classifiedByDpoUserId,
    seniorManagementCoSignUserId: row.seniorManagementCoSignUserId,
    classificationCombinedDutyAct: combinedDutyActView(
      row.classificationCombinedDutyAct,
    ),
    seniorManagementNotifiedAt: row.seniorManagementNotifiedAt
      ? row.seniorManagementNotifiedAt.toISOString()
      : null,
    // The stored set and the notices are one answer: a body told after the step is told too.
    notifiedRegulators: [
      ...new Set([
        ...row.notifiedRegulators,
        ...regulatorsWithANotice(row.notices),
      ]),
    ],
    notifiedAt: row.notifiedAt ? row.notifiedAt.toISOString() : null,
    affectedDataSubjectsNotifiedAt: row.affectedDataSubjectsNotifiedAt
      ? row.affectedDataSubjectsNotifiedAt.toISOString()
      : null,
    rootCauseAnalysis: row.rootCauseAnalysis,
    recoveredAt: row.recoveredAt ? row.recoveredAt.toISOString() : null,
    closedAt: row.closedAt ? row.closedAt.toISOString() : null,
    isContainmentOverdue: isContainmentOverdue(row, now),
    containmentActions: row.containmentActions.map((a) => ({
      id: a.id,
      description: a.description,
      actionTakenByUserId: a.actionTakenByUserId,
      // A MISSING KEY IS NO NAME, never the uuid — decision 48's rule in the one
      // place it can be broken quietly.
      actionTakenByName: actorNames.get(a.actionTakenByUserId) ?? null,
      takenAt: a.takenAt.toISOString(),
    })),
    touchesPersonalData: row.touchesPersonalData,
    dataCategoriesAffected: row.dataCategoriesAffected,
    subjectsAffectedEstimate: row.subjectsAffectedEstimate,
    occurredAt: row.occurredAt ? row.occurredAt.toISOString() : null,
    reportedByUserId: row.reportedByUserId,
    recordNumber: recordNumberOf(row),
    reportedByName:
      row.reportedByUserId === null
        ? null
        : (actorNames.get(row.reportedByUserId) ?? null),
    reporterDepartment: row.reportedByUser?.department?.name ?? null,
    reporterDepartmentAr: row.reportedByUser?.department?.nameAr ?? null,
    reporterPhone: kept.reporterPhone,
    officerToldAt: kept.officerToldAt,
    technicalToldAt: kept.technicalToldAt,
    classifiedInDoubt: row.classifiedInDoubt,
    classificationReason: kept.classificationReason,
    eradicationNote: row.eradicationNote,
    correctiveActions: row.correctiveActions,
    discoveredAt: row.discoveredAt?.toISOString() ?? null,
    seriousHarmLikely: row.seriousHarmLikely,
    seriousHarmReason: row.seriousHarmReason,
    notices: row.notices.map((n) => ({
      id: n.id,
      party: n.party,
      givenAt: n.givenAt.toISOString(),
      channel: n.channel,
      text: n.text,
      recordedByName: actorNames.get(n.recordedByUserId) ?? null,
      recordedAt: n.recordedAt.toISOString(),
    })),
    breachClocks: breachClocks(row, now, hoursAt),
  };
}

/** CREATE/UPDATE audit `afterValue`. `title`/`description`/
 * `rootCauseAnalysis` are internal incident narratives — a security/privacy
 * breach report is exactly the kind of content
 * `ibms-brain/meta/lex/sensitive-data-handling.md` has in mind, so
 * `NO_FULL_ACCOUNT_NUMBER` is applied at the DTO layer (not here) — included
 * verbatim in the audit row regardless, since Compliance/Security staff
 * author this content about the broker's own incident response, not a
 * customer's own free text. */
export function incidentReportAuditSnapshot(
  input: IncidentReportRow,
): Prisma.InputJsonObject {
  return {
    incidentReportId: input.id,
    title: input.title,
    description: input.description,
    severity: input.severity,
    status: input.status,
    reportedAt: input.reportedAt.toISOString(),
    containedAt: input.containedAt ? input.containedAt.toISOString() : null,
    impactAssessedAt: input.impactAssessedAt
      ? input.impactAssessedAt.toISOString()
      : null,
    classification: input.classification,
    classifiedByDpoUserId: input.classifiedByDpoUserId,
    seniorManagementCoSignUserId: input.seniorManagementCoSignUserId,
    seniorManagementNotifiedAt: input.seniorManagementNotifiedAt
      ? input.seniorManagementNotifiedAt.toISOString()
      : null,
    notifiedRegulators: input.notifiedRegulators,
    notifiedAt: input.notifiedAt ? input.notifiedAt.toISOString() : null,
    affectedDataSubjectsNotifiedAt: input.affectedDataSubjectsNotifiedAt
      ? input.affectedDataSubjectsNotifiedAt.toISOString()
      : null,
    rootCauseAnalysis: input.rootCauseAnalysis,
    eradicationNote: input.eradicationNote,
    correctiveActions: input.correctiveActions,
    classifiedInDoubt: input.classifiedInDoubt,
    occurredAt: input.occurredAt?.toISOString() ?? null,
    recoveredAt: input.recoveredAt ? input.recoveredAt.toISOString() : null,
    closedAt: input.closedAt ? input.closedAt.toISOString() : null,
    discoveredAt: input.discoveredAt?.toISOString() ?? null,
    seriousHarmLikely: input.seriousHarmLikely,
    seriousHarmReason: input.seriousHarmReason,
    notices: input.notices.map((n) => ({
      party: n.party,
      givenAt: n.givenAt.toISOString(),
      channel: n.channel,
      text: n.text,
    })),
  };
}
