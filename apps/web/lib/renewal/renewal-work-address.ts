/**
 * MODULE 18 ITEM 10 — the address of the renewal work list, in ONE place.
 *
 * The rate screen says «every figure opens exactly the cases it counts». That is only true while
 * the screen that WRITES the link and the screen that READS it agree on its words, so both go
 * through this file: `renewalWorkHref` writes, `readRenewalWorkAddress` reads.
 *
 * ⛔ Nothing here is typed by a person. Each id arrives in a link the product wrote itself, and
 * a value that is not an id of the api's own shape is dropped rather than sent — the api would
 * answer a list of field rules, which is no sentence for a reader.
 */
import type { RenewalOutcome, RenewalRateBy } from './renewal-api';

export type RenewalWorkView = 'open' | 'ended';
export type RenewalOutcomeFilter = RenewalOutcome | 'NONE';

export interface RenewalWorkAddress {
  view: RenewalWorkView;
  /** Ended renewals only: the office's own year the renewal ended in. */
  year?: number;
  /** Ended renewals only. `NONE` — ended, and nobody recorded how. */
  outcome?: RenewalOutcomeFilter;
  insurerId?: string;
  insuranceLineId?: string;
  officeInsuranceLineId?: string;
  responsibleUserId?: string;
  customerId?: string;
}

const OUTCOME_FILTERS: readonly RenewalOutcomeFilter[] = [
  'RENEWED_SAME_INSURER',
  'RENEWED_OTHER_INSURER',
  'LOST',
  'NOT_WANTED',
  'NONE',
];

/** The api's own shape for an id (`ID_SHAPE` in `renewal-module-18.dto.ts`). */
const ID_SHAPE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ID_KEYS = [
  'insurerId',
  'insuranceLineId',
  'officeInsuranceLineId',
  'responsibleUserId',
  'customerId',
] as const;

const isOutcomeFilter = (value: string | null): value is RenewalOutcomeFilter =>
  OUTCOME_FILTERS.some((known) => known === value);

/** What the address asks for. Anything it does not recognise is left out. */
export function readRenewalWorkAddress(
  get: (key: string) => string | null,
): RenewalWorkAddress {
  const view: RenewalWorkView = get('view') === 'ended' ? 'ended' : 'open';
  const address: RenewalWorkAddress = { view };

  // The year and the outcome describe a renewal that ENDED: on the open list they match nothing.
  if (view === 'ended') {
    const year = Number(get('year'));
    if (Number.isInteger(year) && year >= 2000 && year <= 2200) {
      address.year = year;
    }
    const outcome = get('outcome');
    if (isOutcomeFilter(outcome)) address.outcome = outcome;
  }
  for (const key of ID_KEYS) {
    const value = get(key);
    if (value !== null && ID_SHAPE.test(value)) address[key] = value;
  }
  return address;
}

/** Does the address narrow the list to less than a whole view? */
export function isRenewalWorkNarrowed(address: RenewalWorkAddress): boolean {
  return (
    address.year !== undefined ||
    address.outcome !== undefined ||
    ID_KEYS.some((key) => address[key] !== undefined)
  );
}

/** The address of the list, with exactly what `address` names. */
export function renewalWorkHref(address: RenewalWorkAddress): string {
  const qs = new URLSearchParams();
  if (address.view === 'ended') {
    qs.set('view', 'ended');
    if (address.year !== undefined) qs.set('year', String(address.year));
    if (address.outcome !== undefined) qs.set('outcome', address.outcome);
  }
  for (const key of ID_KEYS) {
    const value = address[key];
    if (value !== undefined) qs.set(key, value);
  }
  const query = qs.toString();
  return query ? `/renewal-cases?${query}` : '/renewal-cases';
}

/**
 * The filter that names ONE group of the rate, as the list takes it.
 *
 * `null` where the list has no filter for the group — «nobody is recorded» and «no line from
 * the list of lines» — so its figures are drawn without a link rather than with one that opens
 * more than they count.
 */
export function rateGroupFilter(
  by: RenewalRateBy,
  key: string,
): Partial<RenewalWorkAddress> | null {
  if (key === 'NONE') return null;
  if (by === 'insurer') return { insurerId: key };
  if (by === 'employee') return { responsibleUserId: key };
  if (key.startsWith('office:')) {
    return { officeInsuranceLineId: key.slice('office:'.length) };
  }
  if (key.startsWith('std:')) {
    return { insuranceLineId: key.slice('std:'.length) };
  }
  return null;
}

/**
 * Where ONE figure of the rate opens: the renewals that ended in `year` with `outcome`, in the
 * whole office (`group` left out) or in one group of it. `null` when the group cannot be named.
 */
export function rateFigureHref(
  year: number,
  outcome: RenewalOutcomeFilter,
  group?: { by: RenewalRateBy; key: string },
): string | null {
  const filter =
    group === undefined ? {} : rateGroupFilter(group.by, group.key);
  if (filter === null) return null;
  return renewalWorkHref({ view: 'ended', year, outcome, ...filter });
}
