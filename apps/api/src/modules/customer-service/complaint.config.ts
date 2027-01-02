import { timerWasExtended } from '../calendar/deadline-extension.service';
import type { CombinedDutyAct } from '@ibms/db';
import {
  combinedDutyActView,
  type CombinedDutyActView,
} from '../../common/duty-segregation.view';
import { Prisma } from '@ibms/db';

/**
 * Process 42 — Complaints Management (backlog Part C #42, Domain E). The pure,
 * deterministic core: the `category` / `escalatedTo` domains, the SLA workflow
 * name, and the view / audit-snapshot shapes.
 *
 * `Complaint.status` IS a `WorkflowTransitionService` entity (unlike Process
 * 41's plain-string `ServiceRequest`) — `WORKFLOW_TRANSITIONS.Complaint` owns
 * the legal moves; every move goes through `WorkflowTransitionService.transition`.
 *
 * `ibms-brain/meta/context/customer-service-lifecycle.md` § "Complaints
 * Management (Process 42)".
 */

/** `Complaint.category` — the schema comment's controlled list. Optional on a
 * complaint (triage may not classify it immediately). */
export const COMPLAINT_CATEGORIES = [
  'denied_claim',
  'delayed_issuance',
  'premium_dispute',
  'unanswered_claim',
  'other',
] as const;
export type ComplaintCategory = (typeof COMPLAINT_CATEGORIES)[number];

/** `EscalationRecord.escalatedTo` — where an internally-unresolved complaint
 * goes. `dispute_resolution_committee` (the CBJ Insurance Dispute Resolution
 * Committee) is the backlog line's named target and the default. */
export const COMPLAINT_ESCALATION_TARGETS = [
  'management',
  'regulator',
  'dispute_resolution_committee',
] as const;
export type ComplaintEscalationTarget =
  (typeof COMPLAINT_ESCALATION_TARGETS)[number];

export const DEFAULT_ESCALATION_TARGET: ComplaintEscalationTarget =
  'dispute_resolution_committee';

/** The `ComplaintStatus` enum values, as strings, for query validation. */
export const COMPLAINT_STATUSES = [
  'LOGGED',
  'ASSIGNED',
  'IN_PROGRESS',
  'RESOLVED',
  'CLOSED',
  'ESCALATED',
] as const;

/** Only `CLOSED` is terminal — `RESOLVED` is "awaiting supervisor sign-off". */
export function isTerminalComplaintStatus(status: string): boolean {
  return status === 'CLOSED';
}

/** The `SLA_REGISTRY` workflow this complaint's resolution deadline is tracked
 * under (a DRAFTED 10-business-day default — see `sla-registry.config.ts`). */
export const COMPLAINT_SLA_WORKFLOW = 'complaint_resolution';

/** Cap on a book-wide `Complaint` list. */
export const COMPLAINT_READ_LIMIT = 5000;

export interface ComplaintSlaTimerRow {
  id: string;
  dueAt: Date;
  escalatedAt: Date | null;
  escalatedTo: string | null;
  resolvedAt: Date | null;
  extendedByOfficeHolidays: string[];
}

export interface ComplaintActionRow {
  id: string;
  actionText: string;
  takenByUserId: string;
  takenAt: Date;
}

export interface EscalationRecordRow {
  id: string;
  escalatedTo: string;
  escalatedByUserId: string | null;
  reason: string | null;
  escalatedAt: Date;
}

export interface ComplaintRow {
  id: string;
  customerId: string;
  /**
   * RULE 2 — the customer's name, resolved in the repository's include.
   *
   * REQUIRED on this interface rather than optional, deliberately: `ComplaintRow` is hand-written
   * and every read path that builds one must therefore supply it, so a path that forgets is a
   * compile error rather than a screen that silently renders nothing. That is the strict-payload
   * argument this repository already relies on — an optional field here would have let the
   * `IncidentReport.load()` class of defect through.
   */
  customer: { legalName: string };
  claimId: string | null;
  policyId: string | null;
  issue: string;
  category: string | null;
  status: string;
  slaTimerId: string | null;
  slaTimer: ComplaintSlaTimerRow | null;
  responsibleEmployeeUserId: string | null;
  resolution: string | null;
  resolvedByUserId: string | null;
  resolvedAt: Date | null;
  closureApprovedByUserId: string | null;
  closureCombinedDutyAct: CombinedDutyAct | null;
  closedAt: Date | null;
  createdAt: Date;
  actions: ComplaintActionRow[];
  escalations: EscalationRecordRow[];
}

export interface ComplaintSlaView {
  timerId: string;
  dueAt: string;
  escalatedAt: string | null;
  escalatedTo: string | null;
  resolvedAt: string | null;
  /** Overdue AND not yet resolved as at `now` (the sweep may not have run). */
  breached: boolean;
  /** Owner decision 200/5 — a holiday the office declared moved this day. */
  extendedByOfficeHoliday: boolean;
}

export interface ComplaintView {
  id: string;
  customerId: string;
  /** RULE 2 — the name the screen renders where it used to render eight characters of a uuid. */
  customerName: string;
  claimId: string | null;
  policyId: string | null;
  issue: string;
  category: string | null;
  status: string;
  isClosed: boolean;
  responsibleEmployeeUserId: string | null;
  /**
   * WHO IS HANDLING IT, BY NAME — decision 48, resolved through
   * `UserRepository.displayNamesForUserIds` and never `User.fullName`.
   *
   * The owner's example is this field: «Laila logs a complaint about a delayed claim and must assign
   * it to Samer.» The screen used to type Samer's uuid into a free-text box and then render nothing
   * back, so a register a regulator reads could not say who was answering the customer.
   *
   * `null` is a real state — a complaint at LOGGED has nobody assigned yet — and is distinct from a
   * name that failed to resolve, which `displayNameForUserId` also returns as `null`. The screen
   * renders the house em dash for both, because a reader cannot act on the difference.
   */
  responsibleEmployeeName: string | null;
  resolution: string | null;
  resolvedByUserId: string | null;
  resolvedAt: string | null;
  closureApprovedByUserId: string | null;
  /**
   * Part 4 step 5 — present when ONE person both resolved the complaint and approved its closure, in an
   * office that declared COMBINED. The status reads CLOSED either way.
   */
  closureCombinedDutyAct: CombinedDutyActView | null;
  closedAt: string | null;
  sla: ComplaintSlaView | null;
  actions: Array<{
    id: string;
    actionText: string;
    takenByUserId: string;
    takenAt: string;
  }>;
  escalations: Array<{
    id: string;
    escalatedTo: string;
    escalatedByUserId: string | null;
    reason: string | null;
    escalatedAt: string;
  }>;
  createdAt: string;
}

export function deriveComplaintView(
  row: ComplaintRow,
  /**
   * REQUIRED rather than optional, and positioned BEFORE `now` so it cannot be forgotten.
   *
   * An optional parameter here would let a read path omit it and ship `undefined`, which
   * `JSON.stringify` DROPS — the exact defect message 56 §30 recorded, where four columns reached a
   * constant and the SELECT still named eighteen, and the payload simply had no field: no error, no
   * 500, a missing key that reads exactly like a field nobody added. Required means a path that
   * forgets is a compile error.
   *
   * ⛔ Resolved by the CALLER, never here: this function is pure and synchronous, and making it
   *   async would turn the list's `rows.map` into one name query per complaint — the N+1 message 51
   *   §5 recorded for `displayNameForUserId`. `ComplaintService.viewOf` is the single-row home and
   *   the list uses the bulk map.
   */
  responsibleEmployeeName: string | null,
  now: Date = new Date(),
): ComplaintView {
  return {
    id: row.id,
    customerId: row.customerId,
    customerName: row.customer.legalName,
    claimId: row.claimId,
    policyId: row.policyId,
    issue: row.issue,
    category: row.category,
    status: row.status,
    isClosed: isTerminalComplaintStatus(row.status),
    responsibleEmployeeUserId: row.responsibleEmployeeUserId,
    responsibleEmployeeName,
    resolution: row.resolution,
    resolvedByUserId: row.resolvedByUserId,
    resolvedAt: row.resolvedAt ? row.resolvedAt.toISOString() : null,
    closureApprovedByUserId: row.closureApprovedByUserId,
    closureCombinedDutyAct: combinedDutyActView(row.closureCombinedDutyAct),
    closedAt: row.closedAt ? row.closedAt.toISOString() : null,
    sla: row.slaTimer
      ? {
          timerId: row.slaTimer.id,
          dueAt: row.slaTimer.dueAt.toISOString(),
          escalatedAt: row.slaTimer.escalatedAt
            ? row.slaTimer.escalatedAt.toISOString()
            : null,
          escalatedTo: row.slaTimer.escalatedTo,
          resolvedAt: row.slaTimer.resolvedAt
            ? row.slaTimer.resolvedAt.toISOString()
            : null,
          breached:
            row.slaTimer.resolvedAt === null &&
            row.slaTimer.dueAt.getTime() <= now.getTime(),
          extendedByOfficeHoliday: timerWasExtended(row.slaTimer),
        }
      : null,
    actions: [...row.actions]
      .sort((a, b) => a.takenAt.getTime() - b.takenAt.getTime())
      .map((a) => ({
        id: a.id,
        actionText: a.actionText,
        takenByUserId: a.takenByUserId,
        takenAt: a.takenAt.toISOString(),
      })),
    escalations: [...row.escalations]
      .sort((a, b) => a.escalatedAt.getTime() - b.escalatedAt.getTime())
      .map((e) => ({
        id: e.id,
        escalatedTo: e.escalatedTo,
        escalatedByUserId: e.escalatedByUserId,
        reason: e.reason,
        escalatedAt: e.escalatedAt.toISOString(),
      })),
    createdAt: row.createdAt.toISOString(),
  };
}

/** CREATE audit `afterValue` — ids + issue + category + status. `issue` is a
 * Confidential business note (not personal data by policy), carried verbatim. */
export function complaintAuditSnapshot(input: {
  complaintId: string;
  customerId: string;
  claimId: string | null;
  policyId: string | null;
  issue: string;
  category: string | null;
  status: string;
  responsibleEmployeeUserId: string | null;
}): Prisma.InputJsonObject {
  return {
    complaintId: input.complaintId,
    customerId: input.customerId,
    claimId: input.claimId,
    policyId: input.policyId,
    issue: input.issue,
    category: input.category,
    status: input.status,
    responsibleEmployeeUserId: input.responsibleEmployeeUserId,
  };
}

/** UPDATE audit `afterValue` — the new status + who + the verbatim
 * resolution / closure trail. */
export function complaintUpdateAuditSnapshot(input: {
  complaintId: string;
  customerId: string;
  status: string;
  responsibleEmployeeUserId: string | null;
  resolution: string | null;
  resolvedByUserId: string | null;
  closureApprovedByUserId: string | null;
  closedAt: Date | null;
}): Prisma.InputJsonObject {
  return {
    complaintId: input.complaintId,
    customerId: input.customerId,
    status: input.status,
    responsibleEmployeeUserId: input.responsibleEmployeeUserId,
    resolution: input.resolution,
    resolvedByUserId: input.resolvedByUserId,
    closureApprovedByUserId: input.closureApprovedByUserId,
    closedAt: input.closedAt ? input.closedAt.toISOString() : null,
  };
}

/** CREATE audit `afterValue` for a `ComplaintAction` — the verbatim action
 * text + who. */
export function complaintActionAuditSnapshot(input: {
  complaintActionId: string;
  complaintId: string;
  actionText: string;
  takenByUserId: string;
}): Prisma.InputJsonObject {
  return {
    complaintActionId: input.complaintActionId,
    complaintId: input.complaintId,
    actionText: input.actionText,
    takenByUserId: input.takenByUserId,
  };
}

/** CREATE audit `afterValue` for an `EscalationRecord`. */
export function escalationAuditSnapshot(input: {
  escalationRecordId: string;
  complaintId: string;
  escalatedTo: string;
  escalatedByUserId: string | null;
  reason: string | null;
}): Prisma.InputJsonObject {
  return {
    escalationRecordId: input.escalationRecordId,
    complaintId: input.complaintId,
    escalatedTo: input.escalatedTo,
    escalatedByUserId: input.escalatedByUserId,
    reason: input.reason,
  };
}
