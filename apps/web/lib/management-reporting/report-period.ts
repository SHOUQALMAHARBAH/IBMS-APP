const two = (n: number) => String(n).padStart(2, '0');
/** `yyyy-mm-dd` of a day held at midnight UTC: what a date box and the api take, never what is drawn. */
const writtenDay = (d: Date) =>
  `${d.getUTCFullYear()}-${two(d.getUTCMonth() + 1)}-${two(d.getUTCDate())}`;

/** The day after a written day, in the calendar and with no clock in it. */
export function dayAfter(day: string): string {
  return writtenDay(new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000));
}

/** The api keeps a period's end as the day after it; this is the last day a reader counts. */
export function lastDayOf(periodEnd: string): string {
  return new Date(Date.parse(periodEnd) - 86_400_000).toISOString();
}

/** The first and the last day of a month written `yyyy-mm`; empty for anything else. */
export function daysOfMonth(month: string): { first: string; last: string } {
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  if (!m) return { first: '', last: '' };
  const last = new Date(Date.UTC(Number(m[1]), Number(m[2]), 0));
  return { first: `${month}-01`, last: writtenDay(last) };
}

/**
 * What the api takes for a period a reader chose: its two days, the last one counted, and a name. A period
 * that is a whole month carries the month's own name; any other is named by its days.
 */
export function reportPeriod(
  first: string,
  last: string,
): { periodLabel: string; periodStart: string; periodEnd: string } | null {
  if (!first || !last) return null;
  const month = first.slice(0, 7);
  const whole = daysOfMonth(month);
  return {
    periodLabel:
      whole.first === first && whole.last === last
        ? month
        : `${first} – ${last}`,
    periodStart: first,
    periodEnd: dayAfter(last),
  };
}
