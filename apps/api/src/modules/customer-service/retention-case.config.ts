import type { Prisma, RenewalStatus } from '@ibms/db';

/**
 * Process 46 — Customer Retention (backlog Part C #46, Domain E — closes the
 * domain). The pure, deterministic core: the "should this open a retention
 * case" classifier, the `status` domain, and the view / audit-snapshot
 * shapes.
 *
 * `RetentionCase` pre-existed (Part 4 core schema) and needs no widening —
 * `customerId`, `reason`, `status`, `createdAt`, `closedAt` are already
 * everything a retention log needs. `RenewalCase.retentionEscalatedAt`
 * (Part 3.9 core schema) also pre-existed — a nullable timestamp clearly
 * provisioned for exactly this purpose, so it is the sweep's race-safe
 * "already escalated" guard; no migration.
 *
 * `ibms-brain/meta/context/customer-service-lifecycle.md` § "Customer
 * Retention (Process 46)".
 */

export const RETENTION_CASE_REASONS = [
  'renewal_inactivity',
  'lapse_risk',
] as const;
export type RetentionCaseReason = (typeof RETENTION_CASE_REASONS)[number];

export function isRetentionCaseReason(v: string): v is RetentionCaseReason {
  return (RETENTION_CASE_REASONS as readonly string[]).includes(v);
}

export const RETENTION_CASE_STATUSES = ['open', 'closed'] as const;
export type RetentionCaseStatus = (typeof RETENTION_CASE_STATUSES)[number];

export function isTerminalRetentionCaseStatus(status: string): boolean {
  return status === 'closed';
}

/** Cap on a book-wide `RetentionCase` list. */
export const RETENTION_CASE_READ_LIMIT = 5000;

/**
 * MODULE 18 ITEM 2 — how long an open renewal case may sit before it goes to retention is the
 * OFFICE's own figure: the `renewal_idle` row of its durations table. The thirty working days that
 * stood here are that row's first value, and no figure is left in this file.
 */
export const RENEWAL_IDLE_WORKFLOW = 'renewal_idle';

/** A `RenewalCase` whose renewal cycle has concluded (successfully or not,
 * outside a retention signal) — never a candidate for escalation. `LAPSED`
 * is deliberately excluded from this set: it is not "concluded", it is the
 * `lapse_risk` trigger itself. */
const RENEWAL_CASE_CONCLUDED_STATUSES: readonly RenewalStatus[] = [
  'RENEWED',
  'CANCELLED',
];

export function isRenewalCaseConcluded(status: RenewalStatus): boolean {
  return RENEWAL_CASE_CONCLUDED_STATUSES.includes(status);
}

/**
 * Whether a `RenewalCase` should escalate to a `RetentionCase` right now,
 * and under which of the two documented reasons. Pure — no DB, `now`
 * injected so the sweep and its tests share one clock.
 *
 * Precedence: `LAPSED` (the renewal cycle already failed to convert) always
 * wins over inactivity — a lapsed case is a stronger, more urgent signal
 * than mere staleness, and the two are mutually exclusive by construction
 * (`LAPSED` is not in `RENEWAL_CASE_CONCLUDED_STATUSES`, so it always falls
 * through to the lapse check before the inactivity check runs).
 */
/*
 * 🔴 THE CALENDAR IS THE OFFICE'S HERE, NOT A COUNTERPARTY'S — owner decision 200.
 *
 * ⚠️ AND THAT IS A JUDGEMENT WORTH WRITING DOWN, because this function shares a helper with two
 * deadlines that ARE a counterparty's. What «inactivity on a renewal case» measures is the
 * OFFICE's own silence — nobody here has moved it along — so the days that count are the days the
 * office was open. An insurer's week has nothing to do with it.
 */
export function classifyRenewalCaseForRetention(
  renewalCase: { status: RenewalStatus; triggeredAt: Date },
  now: Date,
  /**
   * When a case opened at this instant becomes idle, by the office's own setting and on its own
   * working days. NULL where the office has no such row in force: nothing is then called idle,
   * because no figure in the code stands in for the office's.
   */
  idleFrom: (triggeredAt: Date) => Date | null,
): RetentionCaseReason | null {
  if (renewalCase.status === 'LAPSED') return 'lapse_risk';
  if (isRenewalCaseConcluded(renewalCase.status)) return null;
  const idleAt = idleFrom(renewalCase.triggeredAt);
  if (idleAt !== null && now.getTime() >= idleAt.getTime()) {
    return 'renewal_inactivity';
  }
  return null;
}

export interface RetentionCaseRow {
  id: string;
  customerId: string;
  /** RULE 2 — required rather than optional, so a read path that forgets it is a compile error. */
  customer: { legalName: string };
  reason: string;
  status: string;
  createdAt: Date;
  closedAt: Date | null;
}

export interface RetentionCaseView {
  id: string;
  customerId: string;
  /** RULE 2 — the name the screen renders where it used to render eight characters of a uuid. */
  customerName: string;
  reason: string;
  status: string;
  isClosed: boolean;
  createdAt: string;
  closedAt: string | null;
}

export function deriveRetentionCaseView(
  row: RetentionCaseRow,
): RetentionCaseView {
  return {
    id: row.id,
    customerId: row.customerId,
    customerName: row.customer.legalName,
    reason: row.reason,
    status: row.status,
    isClosed: isTerminalRetentionCaseStatus(row.status),
    createdAt: row.createdAt.toISOString(),
    closedAt: row.closedAt ? row.closedAt.toISOString() : null,
  };
}

/** CREATE audit `afterValue` — ids + `reason` + `status`. No free text
 * exists on the model to guard or exclude either way. */
export function retentionCaseAuditSnapshot(input: {
  retentionCaseId: string;
  customerId: string;
  reason: string;
  status: string;
}): Prisma.InputJsonObject {
  return {
    retentionCaseId: input.retentionCaseId,
    customerId: input.customerId,
    reason: input.reason,
    status: input.status,
  };
}
