/**
 * THE SEVEN WEEKDAYS, IN THE READER'S OWN LANGUAGE — message 73, owner decision 200.
 *
 * ## ⛔ A DICTIONARY KEY PER DAY, NOT `Intl.DateTimeFormat`
 *
 * The platform knows the day names and reading them from it would need no dictionary entry at all.
 * Two reasons it is not done here.
 *
 * `check:date-formatting` holds `toLocaleDateString(`/`toLocaleString(` at ZERO under `apps/web`
 * outside declared formatters, because a full region tag (`'ar-JO'`) switches every numeral to
 * Eastern Arabic-Indic against decision 146 ruling 1-أ. A weekday-only format carries no numeral
 * and would be safe — and it would also be the first call in the product that the gate's reasoning
 * does not cover, which is how an exemption becomes a habit.
 *
 * ⚠️ And the office's week is read in the dark by somebody deciding whether a deadline is right.
 * A day name that comes from the browser is a day name nobody in this repository can change, pin
 * or test against; the dictionary is where every other word a reader meets already lives.
 *
 * ## ⚠️ THE ORDER IS `Date#getUTCDay()`, NOT THE READING ORDER
 *
 * Index 0 is Sunday because that is what the api stores, what `isBusinessDay` compares against and
 * what `SlaPolicy.customWeekendDays` has always held. ⛔ Re-ordering for display would make the
 * INDEX a display concern, and the index is the value — the one place a Friday could silently
 * become a Thursday is a translation layer between the number and the word.
 */
export const WEEKDAY_KEYS = [
  'calDaySunday',
  'calDayMonday',
  'calDayTuesday',
  'calDayWednesday',
  'calDayThursday',
  'calDayFriday',
  'calDaySaturday',
] as const;

export type WeekdayKey = (typeof WEEKDAY_KEYS)[number];

/**
 * ⚠️ KEYED ON `WeekdayKey`, NOT `string`. `useLanguage().t` takes the dictionary's own key UNION,
 * and a helper declaring `(key: string) => string` is not something that function can be passed —
 * `tsc` named all three call sites. Narrowing the parameter is what makes it assignable
 * (a function taking a wider argument satisfies one taking a narrower), and it also means a typo
 * in `WEEKDAY_KEYS` is a compile error rather than an empty cell.
 */
type Translate = (key: WeekdayKey) => string;

/**
 * ⚠️ SORTED BY DAY NUMBER rather than in the order the office ticked them, so «Friday, Saturday»
 * and «Saturday, Friday» cannot be two readings of one week.
 */
function words(days: readonly number[], t: Translate): string {
  return [...days]
    .filter((d) => d >= 0 && d < WEEKDAY_KEYS.length)
    .sort((a, b) => a - b)
    .map((d) => t(WEEKDAY_KEYS[d] as WeekdayKey))
    .join('، ');
}

/** The days the office rests. */
export function restDayWords(days: readonly number[], t: Translate): string {
  return words(days, t);
}

/**
 * The days it works — the complement.
 *
 * 🔴 DERIVED HERE rather than stored or passed. The office declares what it RESTS on, and a second
 * list of working days would be the same fact twice, free to disagree the moment one of them is
 * edited — which is the private-`Stat` class this product has closed six times.
 */
export function workingDayWords(
  restDays: readonly number[],
  t: Translate,
): string {
  const rest = new Set(restDays);
  return words(
    WEEKDAY_KEYS.map((_, day) => day).filter((day) => !rest.has(day)),
    t,
  );
}
