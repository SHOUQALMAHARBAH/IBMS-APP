/**
 * MODULE 13 part 1 — customers moving between brokers, co-brokerage, and the contracts served
 * after a licence is suspended or cancelled.
 *
 * Owner decision 224/1: no data moves between two offices inside the system. Nothing in this
 * module reads or writes another office's rows, and the other broker is text this office typed.
 */

import { workScope, type WorkScope } from '../../common/work-cover';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import {
  canReadAllCustomerOwners,
  type VisibilityActor,
} from '../../common/rbac-visibility.util';

export const BROKER_MOVE_READ = 'broker-move.read';
export const BROKER_MOVE_MANAGE = 'broker-move.manage';
export const CO_BROKERAGE_READ = 'co-brokerage.read';
export const CO_BROKERAGE_MANAGE = 'co-brokerage.manage';
export const LICENSE_WIND_DOWN_READ = 'license.wind-down.read';
export const LICENSE_WIND_DOWN_MANAGE = 'license.wind-down.manage';

/**
 * The ONE kind of authorization an arrival accepts: a written authorization the customer signed,
 * with which he tells the company himself. ⛔ A letter from the new office is never accepted —
 * accepting it would let any office move another office's customers by writing a letter.
 */
export const ARRIVAL_AUTHORIZATION_KIND = 'CUSTOMER_SIGNED_AUTHORIZATION';

/**
 * Whose customers a list of this module is read for: `null` for a reader of every customer of
 * the office, otherwise this reader's own and what he has in hand. It is `isCustomerVisibleTo` said as a filter — the
 * row is visible when its customer is owned by the reader, or the reader holds the all-owners
 * code — so it can go into the query and a page can be counted. The two are held together by
 * `broker-relations.config.spec.ts`.
 */
export function customerOwnerScope(actor: VisibilityActor): WorkScope | null {
  return canReadAllCustomerOwners(actor) ? null : workScope(actor, 'customers');
}

/** A written reason is ten characters at least — the floor every written reason here has. */
export const WRITTEN_REASON_MIN = 10;

// MODULE 18 ITEM 2 — how long before its end a policy held through another broker raises a renewal
// opportunity is the OFFICE's own renewal window now (`RenewalService.window`). The ninety days
// that stood here are that window's first value.

/** The legal-values row of art. 22/ي: six months at most. */
export const WIND_DOWN_MAX_MONTHS_CODE =
  'LICENSE_END_CONTRACT_SERVICE_MAX_MONTHS';

export function isoDay(value: Date): string {
  return value.toISOString().slice(0, 10);
}

/**
 * The office's own day `value` falls on, as midnight UTC — the way a day is stored. A stored day
 * is itself; an instant after midnight in Jordan is already tomorrow there (module 18: a held
 * policy's days are counted beside the renewals', on one day).
 */
export function startOfDay(value: Date): Date {
  return todayInJordan(value);
}

export function addMonths(value: Date, months: number): Date {
  const out = new Date(value);
  out.setUTCMonth(out.getUTCMonth() + months);
  return out;
}

export function daysBetween(from: Date, to: Date): number {
  return Math.round(
    (startOfDay(to).getTime() - startOfDay(from).getTime()) / 86_400_000,
  );
}

/**
 * Art. 22/ي — a contract made before the licence was suspended or cancelled is served until it
 * ends, or for the legal maximum from the act's date, WHICHEVER IS FIRST.
 */
export function windDownServiceEnd(input: {
  since: Date;
  maxMonths: number;
  policyEndsOn: Date | null;
}): { servedUntil: Date; endsBy: 'POLICY_END' | 'LEGAL_MAXIMUM' } {
  const legal = addMonths(startOfDay(input.since), input.maxMonths);
  if (input.policyEndsOn !== null && input.policyEndsOn < legal) {
    return {
      servedUntil: startOfDay(input.policyEndsOn),
      endsBy: 'POLICY_END',
    };
  }
  return { servedUntil: legal, endsBy: 'LEGAL_MAXIMUM' };
}

/**
 * Item 5 — when the relationship with a customer who left ENDS, which is when the retention
 * clock starts: not at the leaving note, but when the last policy the office goes on serving
 * for him ends. While he still holds a policy on a line he did not leave, it has not ended.
 */
export function relationshipEnd(input: {
  leftOn: Date;
  servedPolicyEnds: (Date | null)[];
  remainingPolicies: number;
}):
  | { state: 'CONTINUES' }
  | { state: 'UNKNOWN_POLICY_END' }
  | { state: 'ENDS'; on: Date } {
  if (input.remainingPolicies > 0) return { state: 'CONTINUES' };
  if (input.servedPolicyEnds.some((end) => end === null))
    return { state: 'UNKNOWN_POLICY_END' };
  const latest = input.servedPolicyEnds.reduce<Date>(
    (acc, end) => (end !== null && end > acc ? end : acc),
    startOfDay(input.leftOn),
  );
  return { state: 'ENDS', on: startOfDay(latest) };
}

/** MODULE 13 part 2 item 4 — both above zero, and together exactly a hundred. */
export function splitIsWhole(
  ours: string | null,
  theirs: string | null,
): boolean {
  if (ours === null || theirs === null) return false;
  const [a, b] = [Number(ours), Number(theirs)];
  // Two decimals at most, so a hundredth is the unit that is counted.
  return a > 0 && b > 0 && Math.round(a * 100) + Math.round(b * 100) === 10_000;
}

/** The same words as the database's `policy_is_issued`. */
export function isIssued(policy: {
  issuedOn: Date | null;
  status: string;
}): boolean {
  return policy.issuedOn !== null || policy.status !== 'PLACEMENT_CONFIRMED';
}
