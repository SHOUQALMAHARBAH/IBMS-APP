import type { WatchlistSource } from '@ibms/db';

/**
 * MODULE 15 item 5 (owner decision 224/3) — HOW OLD A LIST WAS WHEN A SCREENING USED IT.
 *
 * Each office sets how old a sanctions list may be: days for the lists that update themselves,
 * months for the national list, which arrives as a file somebody imports by hand. A screening
 * that ran against an older list is not refused and not hidden — the RESULT ITSELF says so.
 *
 * ⛔ These two numbers are the office's own. They are not legal values and cite nothing.
 */
export const LIST_AGE_DEFAULT_DAYS_AUTOMATIC = 7;
export const LIST_AGE_DEFAULT_MONTHS_NATIONAL = 6;

export const AUTOMATIC_SOURCES: readonly WatchlistSource[] = [
  'OFAC_SDN',
  'UN_CONSOLIDATED',
];
export const NATIONAL_SOURCE: WatchlistSource = 'JO_NATIONAL';
export const EVERY_LIST_SOURCE: readonly WatchlistSource[] = [
  ...AUTOMATIC_SOURCES,
  NATIONAL_SOURCE,
];

export type ListAgeState = 'WITHIN' | 'OLDER' | 'NOT_LOADED';

export interface ListAgeFinding {
  source: WatchlistSource;
  /** The generation consulted, or null when this list was not loaded at all. */
  version: string | null;
  /** The day the list is as of: its publication here for an automatic list, its ISSUE date for
   * the national one. `YYYY-MM-DD`, or null when not loaded. */
  asOf: string | null;
  ageDays: number | null;
  /** The office's limit that applied, in the unit the office sets it in. */
  limit: { unit: 'DAYS' | 'MONTHS'; value: number };
  state: ListAgeState;
}

export interface ListAgeLimits {
  daysAutomatic: number;
  monthsNational: number;
}

export interface PublishedListFact {
  source: WatchlistSource;
  version: string;
  publishedAt: Date | null;
  issuedOn: Date | null;
}

const DAY_MS = 86_400_000;

function utcDay(d: Date): number {
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

function isoDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** `from` plus `months` calendar months, clamped to the month's last day. */
export function addMonthsUtc(from: Date, months: number): Date {
  const y = from.getUTCFullYear();
  const m = from.getUTCMonth() + months;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(from.getUTCDate(), last)));
}

/**
 * One finding per list, in a fixed order, so a result always says the same three things:
 * which generation, as of which day, and whether that was older than the office allows.
 *
 * The boundary: a list is OLDER on the first day AFTER the limit — an automatic list published
 * exactly `daysAutomatic` days ago is within; a national list is within through the same day of
 * the month `monthsNational` months after its issue date.
 */
export function listAgeFindings(
  published: readonly PublishedListFact[],
  limits: ListAgeLimits,
  now: Date,
): ListAgeFinding[] {
  const today = utcDay(now);
  return EVERY_LIST_SOURCE.map((source) => {
    const national = source === NATIONAL_SOURCE;
    const limit = national
      ? ({ unit: 'MONTHS', value: limits.monthsNational } as const)
      : ({ unit: 'DAYS', value: limits.daysAutomatic } as const);
    const fact = published.find((p) => p.source === source);
    const asOfDate = fact
      ? national
        ? fact.issuedOn
        : fact.publishedAt
      : null;
    if (!fact || asOfDate === null) {
      return {
        source,
        version: fact?.version ?? null,
        asOf: null,
        ageDays: null,
        limit,
        state: 'NOT_LOADED',
      };
    }
    const ageDays = Math.max(
      0,
      Math.round((today - utcDay(asOfDate)) / DAY_MS),
    );
    const older = national
      ? today > utcDay(addMonthsUtc(asOfDate, limits.monthsNational))
      : ageDays > limits.daysAutomatic;
    return {
      source,
      version: fact.version,
      asOf: isoDay(asOfDate),
      ageDays,
      limit,
      state: older ? 'OLDER' : 'WITHIN',
    };
  });
}
