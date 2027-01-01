import type { CombinedDutyActOnRecord } from "../../components/ui/CombinedDutyOnRecord";
// Process 55/Part 6.2/Part 7.4 — Incident Management (backlog Part C #55).
// Reads/writes apps/api's /incidents endpoints. incident.report (broad)
// gates create+read; incident.contain (Admin/Compliance) gates the
// operational response; incident.classify (DPO + Executive Management)
// gates classify/co-sign/notify-senior-management; incident.notify-regulator
// (DPO/Compliance) gates the external filings.

import { apiGet, apiPost } from "../auth/api-client";

export const INCIDENT_SEVERITIES = [
  "low",
  "medium",
  "high",
  "critical",
] as const;
/*
 * 🔴 CLOSURE B ITEM 6 (OWNER DECISION 190 RULING 2) — `as const`, SO THE LABEL MAP IS TOTAL.
 *
 * The incidents screen rendered these three AS STORED — «Personal_Data_Protection_Council», with
 * its underscores, on the control that notifies a regulator of a privacy incident, and in that
 * checkbox's `aria-label` too. Decision 144 §٦ ratifies all three Arabic names.
 *
 * ⛔ The widening to `as const` is the load-bearing half: as `string[]` a label map could only be
 * `Record<string, …>`, which the compiler cannot check for coverage — so a FOURTH regulator would
 * have rendered its raw code again with nothing failing. Now it is a compile error.
 */
export const INCIDENT_REGULATORS = [
  "CBJ",
  "NCSC",
  // MODULE 11 item 10 — the Unit is the body told (Central Bank session, day two, page 29).
  "Personal_Data_Protection_Unit",
] as const;

/** What an incident stored before module 11 may still hold. Shown by its own name, never written. */
export const RETIRED_INCIDENT_REGULATOR = "Personal_Data_Protection_Council";

export type IncidentRegulator =
  | (typeof INCIDENT_REGULATORS)[number]
  | typeof RETIRED_INCIDENT_REGULATOR;

/** Who a recorded notice was given to. */
export const INCIDENT_NOTICE_PARTIES = [
  "PEOPLE_CONCERNED",
  "DATA_PROTECTION_UNIT",
  "CBJ",
  "NCSC",
] as const;
export type IncidentNoticeParty = (typeof INCIDENT_NOTICE_PARTIES)[number];

export interface IncidentNotice {
  id: string;
  party: IncidentNoticeParty;
  givenAt: string;
  channel: string;
  text: string;
  recordedByName: string | null;
  recordedAt: string;
}

export type BreachClockStanding =
  "NOT_COUNTED" | "OPEN" | "OVERDUE" | "GIVEN_IN_TIME" | "GIVEN_LATE";

export interface BreachClock {
  hours: number | null;
  dueAt: string | null;
  givenAt: string | null;
  standing: BreachClockStanding;
}

/** The two notice periods, counted by the api from the legal-values register. */
export interface BreachClocks {
  state: "NO_DISCOVERY_TIME" | "WAITING_FOR_ANSWER" | "NOT_LIKELY" | "RUNNING";
  people: BreachClock;
  unit: BreachClock;
}

export type IncidentSeverity = "low" | "medium" | "high" | "critical";

export type IncidentStatus =
  | "REPORTED"
  | "CONTAINED"
  | "IMPACT_ASSESSED"
  | "CLASSIFIED"
  | "NOTIFIED"
  | "RECOVERED"
  | "CLOSED";

export type IncidentClassification =
  "NOT_YET_CLASSIFIED" | "MATERIAL" | "NON_MATERIAL";

export interface IncidentReport {
  id: string;
  title: string;
  description: string;
  severity: IncidentSeverity;
  status: IncidentStatus;
  reportedAt: string;
  containedAt: string | null;
  impactAssessedAt: string | null;
  classification: IncidentClassification;
  classifiedByDpoUserId: string | null;
  seniorManagementCoSignUserId: string | null;
  /**
   * Part 4 step 5 — present when ONE person both classified this incident and co-signed that
   * classification, in an office that declared COMBINED. A classification is the decision that a regulator
   * and the affected data subjects either do or do not get told, and the co-sign stamp reads as filled
   * either way.
   */
  classificationCombinedDutyAct: CombinedDutyActOnRecord | null;
  seniorManagementNotifiedAt: string | null;
  notifiedRegulators: IncidentRegulator[];
  notifiedAt: string | null;
  affectedDataSubjectsNotifiedAt: string | null;
  rootCauseAnalysis: string | null;
  recoveredAt: string | null;
  closedAt: string | null;
  isContainmentOverdue: boolean;
  /**
   * OWNER DECISION 56 — PRIV-SRS-02's `containment_actions`, newest first.
   *
   * WHAT WAS ACTUALLY DONE. Her words were «بس بغيّر الحالة إلى تم احتوائه»: the status
   * changed and there was nothing else to show, because the route took no body. This is
   * the answer, and the api sends it on every read.
   *
   * WHO AND WHEN, PER ACTION — the two facts the dictionary types, and the whole reason
   * this is a child table rather than a text column. A log rendered as a joined string
   * of descriptions would discard both.
   *
   * `actionTakenByUserId` is a UUID and stays on the wire, NOT on the screen: decision
   * 48's resolver answers *who did this* and the api sends the resolved name beside it.
   * `actionTakenByName` is null when the id did not resolve — that column carries no FK
   * (the schema's dominant pattern, 96 of 115 `*UserId` columns), so a deleted account
   * is representable. NULL IS NO NAME and must never be filled from the id.
   */
  containmentActions: {
    id: string;
    description: string;
    actionTakenByUserId: string;
    actionTakenByName: string | null;
    takenAt: string;
  }[];
  /** PRIV-SOP-09 step 4's three outputs. All three or none — enforced by a row-level
   *  CHECK once `impactAssessedAt` is set. */
  touchesPersonalData: boolean | null;
  dataCategoriesAffected: string | null;
  subjectsAffectedEstimate: number | null;
  /** `occurred_date` — distinct from `reportedAt`, which is `detected_date`. */
  occurredAt: string | null;
  reportedByUserId: string | null;
  /** «2026/3». */
  recordNumber: string | null;
  reportedByName: string | null;
  reporterDepartment: string | null;
  reporterDepartmentAr: string | null;
  reporterPhone: string | null;
  officerToldAt: string | null;
  technicalToldAt: string | null;
  /** Held MATERIAL because nobody was sure. */
  classifiedInDoubt: boolean;
  /** Why it is NON_MATERIAL. */
  classificationReason: string | null;
  eradicationNote: string | null;
  correctiveActions: string | null;
  /** MODULE 11 item 10 — null only on a report written before the field existed. */
  discoveredAt: string | null;
  /** Null is «nobody answered», never «no». */
  seriousHarmLikely: boolean | null;
  seriousHarmReason: string | null;
  /** Newest first. */
  notices: IncidentNotice[];
  breachClocks: BreachClocks;
}

/**
 * 🔴 WALK FINDING A14 · Q7 — one number for incidents overdue, for any screen that wants it.
 *
 * ⚠️ COUNTED IN THE DATABASE over every matching row. The incidents screen used to count the
 * flag across the rows it had LOADED, and that list is truncated at a read limit with nothing
 * but a server log line — so the figure was taken from a subset, silently and always too low.
 */
/**
 * 🔴 WALK 2 ROW 26 — BOTH FIGURES, FROM THE ONE READ THAT ANSWERS THEM.
 *
 * «Awaiting containment» is what the HOME screen counts and `/incidents` drew only «overdue», so
 * the number she pressed existed nowhere on the screen it opened. ⛔ Not two calls: two requests
 * are two instants, and two tiles on one board must be as at one.
 */
export async function getContainmentCounts(): Promise<{
  overdue: number;
  awaiting: number;
}> {
  const answer = await apiGet<{ overdue: number; awaiting: number }>(
    '/incidents/containment-overdue-count',
  );
  return { overdue: answer.overdue, awaiting: answer.awaiting };
}

export function listIncidents(
  opts: { status?: string; severity?: string; classification?: string } = {},
): Promise<IncidentReport[]> {
  const params = new URLSearchParams();
  if (opts.status) params.set("status", opts.status);
  if (opts.severity) params.set("severity", opts.severity);
  if (opts.classification) params.set("classification", opts.classification);
  const qs = params.toString();
  return apiGet(`/incidents${qs ? `?${qs}` : ""}`);
}

export function createIncident(body: {
  title: string;
  description: string;
  severity: string;
  /** Day AND hour: the two notice periods are counted from it. */
  discoveredAt: string;
  occurredAt?: string;
  dataCategoriesAffected?: string;
  subjectsAffectedEstimate?: number;
  reporterPhone?: string;
  officerToldAt?: string;
  technicalToldAt?: string;
}): Promise<IncidentReport> {
  return apiPost("/incidents", body);
}

export type IncidentToldInside = "OFFICER" | "TECHNICAL";

export function recordIncidentToldInside(
  id: string,
  body: { toldWhom: IncidentToldInside; toldAt: string },
): Promise<IncidentReport> {
  return apiPost(`/incidents/${id}/told-inside`, body);
}

export function recordIncidentEradication(
  id: string,
  eradicationNote: string,
): Promise<IncidentReport> {
  return apiPost(`/incidents/${id}/eradication`, { eradicationNote });
}

export function recordIncidentDiscovery(
  id: string,
  discoveredAt: string,
): Promise<IncidentReport> {
  return apiPost(`/incidents/${id}/discovery`, { discoveredAt });
}

export function answerIncidentSeriousHarm(
  id: string,
  body: { likely: boolean; reason: string },
): Promise<IncidentReport> {
  return apiPost(`/incidents/${id}/serious-harm`, body);
}

export function recordIncidentNotice(
  id: string,
  body: {
    party: IncidentNoticeParty;
    givenAt: string;
    channel: string;
    text: string;
  },
): Promise<IncidentReport> {
  return apiPost(`/incidents/${id}/notices`, body);
}

/**
 * OWNER DECISION 56 — both acts take a MANDATORY body now. They posted `{}`, which is
 * why pressing either changed the status and recorded nothing.
 *
 * The shapes are PRIV-SRS-02's and PRIV-SOP-09 step 4's rather than this file's; the api
 * DTOs carry the transcription and the reasoning.
 */
/**
 * Mirrors the api's `DECLARATION_REASON_MIN_LENGTH` (`common/declaration-reason.ts`),
 * which is the one home for the floor a DECLARATION's free text must clear. The server
 * is the authority; this only gates the button, so the screen does not send a request
 * it already knows will be refused.
 *
 * Deliberately NOT `COMBINED_DUTY_MIN_LENGTH`, which is the same number today: that
 * constant is named after the combined-duty reason, and a containment description
 * silently following it if the two ever diverge is a 400 nobody predicted.
 */
export const CONTAINMENT_DESCRIPTION_MIN_LENGTH = 10;

export interface ContainIncidentInput {
  description: string;
}

export interface AssessIncidentImpactInput {
  touchesPersonalData: boolean;
  dataCategoriesAffected: string;
  subjectsAffectedEstimate: number;
  occurredAt?: string;
}

export function containIncident(
  id: string,
  body: ContainIncidentInput,
): Promise<IncidentReport> {
  return apiPost(`/incidents/${id}/contain`, body);
}

export function assessIncidentImpact(
  id: string,
  body: AssessIncidentImpactInput,
): Promise<IncidentReport> {
  return apiPost(`/incidents/${id}/assess-impact`, body);
}

export function classifyIncident(
  id: string,
  body:
    | { classification: "MATERIAL"; inDoubt?: boolean }
    | { classification: "NON_MATERIAL"; reason: string },
): Promise<IncidentReport> {
  return apiPost(`/incidents/${id}/classify`, body);
}

export function coSignIncident(
  id: string,
  /**
   * Part 4 — sent only when the approver IS the maker and the office has declared COMBINED mode. Omitted on
   * every ordinary two-person approval, which sends the same body it always did.
   */
  combinedDutyReason?: string,
): Promise<IncidentReport> {
  return apiPost(
    `/incidents/${id}/co-sign`,
    combinedDutyReason ? { combinedDutyReason } : {},
  );
}

export function notifyIncidentSeniorManagement(
  id: string,
): Promise<IncidentReport> {
  return apiPost(`/incidents/${id}/notify-senior-management`, {});
}

export function notifyIncidentRegulators(
  id: string,
  regulators: string[],
): Promise<IncidentReport> {
  return apiPost(`/incidents/${id}/notify-regulators`, { regulators });
}

export function notifyIncidentAffectedSubjects(
  id: string,
): Promise<IncidentReport> {
  return apiPost(`/incidents/${id}/notify-affected-subjects`, {});
}

export function recoverIncident(id: string): Promise<IncidentReport> {
  return apiPost(`/incidents/${id}/recover`, {});
}

export function closeIncident(
  id: string,
  body: { rootCauseAnalysis: string; correctiveActions: string },
): Promise<IncidentReport> {
  return apiPost(`/incidents/${id}/close`, body);
}
