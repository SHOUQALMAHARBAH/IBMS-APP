/**
 * MODULE 15 part 3 — the office's anti-money-laundering programme: the notification officer and
 * his deputy (AML Instructions 2/2016 art. 15 as amended), the suspicion reports employees send
 * him (art. 15/ب/1, art. 16/أ–ب), the bar on tipping off (art. 16/ج), and the yearly risk
 * assessment (art. 13/د).
 *
 * ⛔ Nothing here blocks other work. A missing officer, deputy, non-objection or assessment is
 * DECLARED on the screen with the next step; it is never a gate on a customer, a policy or a
 * payment.
 */

import { DECLARATION_REASON_MIN_LENGTH } from '../../common/declaration-reason';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';

export const AML_PROGRAM_READ = 'aml.program.read';
export const AML_PROGRAM_MANAGE = 'aml.program.manage';
export const SUSPICION_MANAGE = 'suspicion.manage';

/**
 * A written reason or description is the shared declaration floor — the one the database holds
 * too. ⛔ Not a second ten: `check:declaration-floor` reads the SQL and asks for this home.
 */
export const WRITTEN_TEXT_MIN = DECLARATION_REASON_MIN_LENGTH;

/**
 * How many days before the next yearly assessment is due the office is alerted.
 *
 * ⚠️ A DEFAULT, NOT A LEGAL FIGURE: art. 13/د says «بشكل سنوي» and names no warning period. It
 * is one named constant so the day the owner answers, one line moves.
 */
export const ASSESSMENT_ALERT_DAYS = 30;

/** The events of the suspicion register's own trail (`SuspicionReportEvent.kind`). */
export const SUSPICION_EVENT_KINDS = [
  'REPORTED',
  'OPENED',
  'DECIDED',
  'UNIT_NOTIFIED',
  'FORM_OPENED',
] as const;
export type SuspicionEventKind = (typeof SUSPICION_EVENT_KINDS)[number];

export function isoDay(value: Date): string {
  return value.toISOString().slice(0, 10);
}

export function dayOrNull(value: Date | null): string | null {
  return value === null ? null : isoDay(value);
}

/** Midnight UTC of the day `value` falls on. */
export function startOfDay(value: Date): Date {
  return new Date(
    Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()),
  );
}

function addYears(value: Date, years: number): Date {
  const out = new Date(value);
  out.setUTCFullYear(out.getUTCFullYear() + years);
  return out;
}

function addDays(value: Date, days: number): Date {
  return new Date(value.getTime() + days * 86_400_000);
}

export type AssessmentDue =
  /** No assessment was ever recorded — said so, with no date invented. */
  | { state: 'NEVER_RECORDED'; dueOn: null; alert: false; overdue: false }
  | {
      state: 'DUE';
      /** One year after the end of the last assessed period. */
      dueOn: string;
      /** Inside the alert window before `dueOn`, or past it. */
      alert: boolean;
      overdue: boolean;
    };

/**
 * Art. 13/د — the assessment is yearly, so the next one is due one year after the END of the
 * last period assessed. `alert` is true from `ASSESSMENT_ALERT_DAYS` before that day onward,
 * and stays true once the day has passed (`overdue`).
 */
export function nextAssessmentDue(
  lastPeriodTo: Date | null,
  now: Date,
): AssessmentDue {
  if (lastPeriodTo === null) {
    return {
      state: 'NEVER_RECORDED',
      dueOn: null,
      alert: false,
      overdue: false,
    };
  }
  const due = addYears(startOfDay(lastPeriodTo), 1);
  const today = todayInJordan(now);
  return {
    state: 'DUE',
    dueOn: isoDay(due),
    alert: today >= addDays(due, -ASSESSMENT_ALERT_DAYS),
    overdue: today > due,
  };
}

/** What is not recorded yet for a designation in post — declared, never a gate. */
export type OfficerMissingFact =
  'NON_OBJECTION' | 'UNIT_NOTICE' | 'CENTRAL_BANK_NOTICE';

export function officerMissingFacts(row: {
  cbjNonObjectionOn: Date | null;
  unitNotifiedOn: Date | null;
  cbjNotifiedOn: Date | null;
}): OfficerMissingFact[] {
  const missing: OfficerMissingFact[] = [];
  if (row.cbjNonObjectionOn === null) missing.push('NON_OBJECTION');
  if (row.unitNotifiedOn === null) missing.push('UNIT_NOTICE');
  if (row.cbjNotifiedOn === null) missing.push('CENTRAL_BANK_NOTICE');
  return missing;
}

/**
 * What is not recorded yet for a designation that ENDED. The amended art. 15 extends the Central
 * Bank's non-objection to «إنهاء خدماتهما», and a change of either holder is notified to the Unit
 * and to the Central Bank.
 */
export type OfficerEndMissingFact =
  'END_NON_OBJECTION' | 'END_UNIT_NOTICE' | 'END_CENTRAL_BANK_NOTICE';

export function officerEndMissingFacts(row: {
  endedOn: Date | null;
  endNonObjectionOn: Date | null;
  endUnitNotifiedOn: Date | null;
  endCbjNotifiedOn: Date | null;
}): OfficerEndMissingFact[] {
  if (row.endedOn === null) return [];
  const missing: OfficerEndMissingFact[] = [];
  if (row.endNonObjectionOn === null) missing.push('END_NON_OBJECTION');
  if (row.endUnitNotifiedOn === null) missing.push('END_UNIT_NOTICE');
  if (row.endCbjNotifiedOn === null) missing.push('END_CENTRAL_BANK_NOTICE');
  return missing;
}

/** Where a suspicion report stands, derived — there is no stored status to drift. */
export type SuspicionState =
  'AWAITING_DECISION' | 'FILED' | 'TO_NOTIFY_UNIT' | 'UNIT_NOTIFIED';

export function suspicionState(row: {
  decision: 'NOTIFY_UNIT' | 'FILED' | null;
  unitNotifiedAt: Date | null;
}): SuspicionState {
  if (row.decision === null) return 'AWAITING_DECISION';
  if (row.decision === 'FILED') return 'FILED';
  return row.unitNotifiedAt === null ? 'TO_NOTIFY_UNIT' : 'UNIT_NOTIFIED';
}
