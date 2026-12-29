import type { Language } from './translations';

// Part F — Bilingual UI (backlog Part 11), item #5: "Locale-aware number/
// date/currency formatting." Scoped to number/date formatting only — Hijri
// calendar support and real multi-currency (JOD base + reinsurance) are
// explicitly deferred, separate future work (see
// ibms-brain/meta/context/bilingual-ui.md's "What item #5 covers/does NOT
// cover"). This is the shared primitive every previously-duplicated
// `money()`/`fmtMoney()`/date formatter across ~25 files now routes through
// (the same "fix the shared primitive once" precedent items #2/#3 used for
// `app.styles.ts`/`ProfileField`), replacing every `toLocaleString(undefined,
// ...)`/`toLocaleDateString()` call that silently deferred to the browser's
// own runtime locale instead of this app's own `LanguagePreference`.
//
// Locale tags empirically verified against Node's ICU (the same engine web
// unit tests run on) before choosing them — see the two constants below.

/** Bare `'ar'`, not `'ar-JO'` — a full region tag switches to Eastern
 *  Arabic-Indic numerals (٠١٢٣...), a real visual change from the Western
 *  digits this app uses everywhere else (reference numbers, policy numbers).
 *  Both give Gregorian-calendar dates; neither defaults to Hijri.
 *
 *  🔴 OWNER DECISION 146 RULING 1 RATIFIES THIS, AND MAKES IT THE ONLY ANSWER.
 *  «كل رقم مكتوب في نصوص النظام غربي» — every figure the system writes is in Western digits.
 *  What was a defensible choice is now a ruling, so a site that passes `'ar-JO'` of its own is
 *  not a stylistic difference: it prints digits the owner has ruled against, on the same screen
 *  as digits that obey her. ⛔ Do not "restore" the region tag here. */
const AR_LOCALE = 'ar';

/** `'en-GB'`, not `'en'`/`'en-US'` — gives DD/MM/YYYY dates, matching this
 *  codebase's own existing precedent (`audit-anomaly-detection.service.ts`
 *  already uses `'en-GB'`) and the convention a Jordan/CBJ-regulated
 *  business context expects, rather than US-style MM/DD/YYYY. */
const EN_LOCALE = 'en-GB';

/** Exported so `./plurals.ts` selects its CLDR category against the SAME
 *  locale tags this file formats numbers and dates with. Two copies of
 *  'ar' vs 'ar-JO' would eventually disagree, and the disagreement would
 *  show up as a plural form that does not match the numeral beside it. */
export const LOCALE_BY_LANGUAGE: Record<Language, string> = {
  AR: AR_LOCALE,
  EN: EN_LOCALE,
};

/** Formats a JOD-fils-precision (3dp) amount for DISPLAY, locale-aware.
 *  Mirrors the exact null/non-finite handling every duplicated `money()`
 *  implementation already had (`null` → em dash, a non-numeric string
 *  passed through raw with the currency prefix) — a behavior-preserving
 *  consolidation, not a new contract. Not for persistence/logging — that's
 *  `apps/api`'s own `money.util.ts#formatMoney()`, a separate concern. */
export function formatMoney(
  value: string | null,
  language: Language,
  currency = 'JOD',
): string {
  if (value === null) return '—';
  const n = Number(value);
  // A space that does not break: in a narrow column the currency stood on a line above its figure.
  const prefix = `${currency}\u00A0`;
  return Number.isFinite(n)
    ? `${prefix}${n.toLocaleString(LOCALE_BY_LANGUAGE[language], {
        minimumFractionDigits: 3,
        maximumFractionDigits: 3,
      })}`
    : `${prefix}${value}`;
}

/** A term of a policy's cover: a sum is grouped as every other sum is, and the office's own words
 *  stay as they were typed. No currency, because the term's name beside it carries the meaning. */
export function formatCoverTerm(value: unknown, language: Language): string {
  const text = String(value);
  return /^\d+(\.\d{1,3})?$/.test(text)
    ? Number(text).toLocaleString(LOCALE_BY_LANGUAGE[language], {
        minimumFractionDigits: text.includes('.') ? 3 : 0,
      })
    : text;
}

/**
 * A plain number, grouped for the locale.
 *
 * Arabic resolves to `'ar'` rather than `'ar-JO'` (see the note on
 * LOCALE_BY_LANGUAGE), so the digits stay Western and only the grouping
 * separators follow the locale — which is what every other figure in this app
 * does and what the placeholders deliberately do not fight.
 */
/**
 * A LOSS RATIO AS A PERCENTAGE — the one home, and it was not the first home.
 *
 * THREE screens render a loss ratio and before this they rendered it TWO ways: `/claims-analytics`
 * held this function privately and read `50.0%`, while `/dashboards/claims` and `/renewal-cases`
 * printed the raw `0.5000` the api sends. The considered treatment already existed; what was
 * missing was one place to keep it.
 *
 * NO LANGUAGE ARGUMENT, and that is deliberate rather than an omission: `AR_LOCALE` is `'ar'` and
 * not `'ar-JO'` — see `formatNumber`'s own note — specifically so every figure in this product
 * renders in Western digits, which is what `toFixed` already gives.
 *
 * A NON-FINITE VALUE FALLS BACK TO THE STORED STRING rather than to a dash: the api sends a
 * `Decimal` as text, and printing an em dash for something it DID send would report "no ratio
 * recorded" about a ratio that is on the wire.
 *
 * IT SAYS NOTHING ABOUT CLAMPING. Owner decision 55's `statusRatioCapped` marker is the caller's,
 * because only the caller knows whether its own view carries `ratioCapped` — `/renewal-cases` does
 * not, which is why that screen is still raw and is recorded as owed rather than converted.
 */
export function formatLossRatio(value: string): string {
  const n = Number(value);
  return Number.isFinite(n) ? `${(n * 100).toFixed(1)}%` : value;
}

/** Several names in one sentence: «رنا وسامر وهالة», «Rana, Samer, and Hala». */
export function formatList(
  names: readonly string[],
  language: Language,
): string {
  return new Intl.ListFormat(language === 'AR' ? 'ar' : 'en').format(names);
}

export function formatNumber(value: number, language: Language): string {
  return value.toLocaleString(LOCALE_BY_LANGUAGE[language]);
}

/**
 * `'ar-JO-u-nu-latn'` — THE LEVANTINE MONTH NAMES, WITH THIS APP'S WESTERN DIGITS.
 *
 * Deliberately NOT `AR_LOCALE`, and deliberately not a change to it. Measured:
 *
 *   `ar`                 October -> «أكتوبر»          (Gregorian-Arabic, wrong dialect)
 *   `ar-JO`              October -> «تشرين الأول»      (right, but the YEAR renders ٢٠٢٦)
 *   `ar-JO-u-nu-latn`    October -> «تشرين الأول 2026» (right, and Western digits)
 *
 * The owner's own example for decision 58 is «خلال تشرين الأول», and only THREE of
 * the twelve Levantine month names exist anywhere in this product's source — so ICU
 * under the Jordan tag is what supplies her vocabulary instead of nine Arabic words
 * being typed, which decision 94 reserves to her.
 *
 * `AR_LOCALE` is untouched on purpose: its own note records that a full region tag
 * switches every numeral in the app to Eastern Arabic-Indic. This tag is used for
 * ONE job — naming a month — and the `-u-nu-latn` extension is what keeps the year
 * in the same digits as every reference number on every other screen.
 */
const AR_MONTH_LOCALE = 'ar-JO-u-nu-latn';

/**
 * `'2026-10'` -> «تشرين الأول 2026» / `October 2026`.
 *
 * Takes the api's own `periodLabel` so there is no second idea of what period a
 * figure belongs to. A label that is not `YYYY-MM` is returned UNCHANGED rather than
 * guessed at: this is read straight off the wire, and a malformed one should be
 * visible as itself instead of silently becoming January.
 */
export function formatPeriodLabel(
  periodLabel: string,
  language: Language,
): string {
  const m = /^(\d{4})-(\d{2})$/.exec(periodLabel);
  if (!m) return periodLabel;
  const month = Number(m[2]);
  if (month < 1 || month > 12) return periodLabel;
  const at = new Date(Date.UTC(Number(m[1]), month - 1, 1));
  return new Intl.DateTimeFormat(
    language === 'AR' ? AR_MONTH_LOCALE : EN_LOCALE,
    { month: 'long', year: 'numeric', timeZone: 'UTC' },
  ).format(at);
}

/** Locale-aware `Date.prototype.toLocaleDateString()` replacement. */
export function formatDate(value: string | Date, language: Language): string {
  const d = typeof value === 'string' ? new Date(value) : value;
  return d.toLocaleDateString(LOCALE_BY_LANGUAGE[language]);
}

/**
 * 🔴 THE FINAL WALK §ب-١٠ — THE LAST DAY *INSIDE* A HALF-OPEN PERIOD.
 *
 * «من 1/11/2026 إلى 1/12/2026» for November: every period in this product is `[start, end)` —
 * `currentUtcMonthRange` and `previousUtcMonthRange` both return the first instant of the NEXT
 * month, and every repository query depends on that being exclusive. So the bound is right and
 * printing it beside «إلى» is what is wrong: a reader is told the month ran to the 1st of the
 * following one.
 *
 * ⛔ THE api IS NOT CHANGED. The exclusive bound is read by every `gte`/`lt` pair behind these
 * figures, and making it inclusive to tidy a label would move what the numbers count.
 *
 * ⟶ One day back, in UTC, because the bound is a UTC calendar instant (`Date.UTC(y, m + 1, 1)`)
 *   and so is the day being named. Then through `formatDate` like every other date on a screen
 *   (decision 156 ruling 1), so the shape is the one shape.
 */
export function periodEndInclusive(value: string | Date): Date {
  const exclusive = typeof value === 'string' ? new Date(value) : value;
  const inclusive = new Date(exclusive.getTime());
  inclusive.setUTCDate(inclusive.getUTCDate() - 1);
  return inclusive;
}

/**
 * The same day, formatted — for a screen that prints it itself.
 *
 * Two exports rather than one because `ReportProvenance` takes an ISO STRING and formats it, so
 * the sales dashboard needs the Date and the policy dashboard needs the words. ⛔ One home for
 * the arithmetic either way: the subtraction happens in exactly one function.
 */
export function formatPeriodEndInclusive(
  value: string | Date,
  language: Language,
): string {
  return formatDate(periodEndInclusive(value), language);
}

/** Locale-aware `Date.prototype.toLocaleString()` replacement (date + time). */
export function formatDateTime(
  value: string | Date,
  language: Language,
): string {
  const d = typeof value === 'string' ? new Date(value) : value;
  return d.toLocaleString(LOCALE_BY_LANGUAGE[language]);
}

/**
 * 🔴 OWNER DECISION 191 — closure B item 25: the SECONDS in «صُدِّر في».
 *
 * A bare `toLocaleString()` includes seconds, so a report's provenance line read «صُدِّر في
 * 5/12/2026, 4:31:07 PM». The second a report was generated in is not a fact anybody acts on, and
 * it reads as a precision the figure above it does not have.
 *
 * ⛔ `formatDateTime` IS NOT CHANGED, AND THAT IS THE WHOLE DESIGN HERE. It has 50 call sites in
 * 20+ files, and one of them is `/audit-trail` — where the subject IS «what happened and when»,
 * where two acts a few seconds apart are a sequence somebody is reconciling, and where closure B
 * item 35 has just moved that column onto this very helper. Dropping seconds globally to tidy one
 * provenance line would take them off the one screen that needs them.
 *
 * ⟶ A SIBLING, used by `ReportProvenance` alone. Explicit fields rather than `timeStyle: 'short'`
 *   so the absence of `second` is visible in the source: a reader asking "where did the seconds
 *   go" can answer from this object.
 */
export function formatDateTimeToMinute(
  value: string | Date,
  language: Language,
): string {
  const d = typeof value === 'string' ? new Date(value) : value;
  return d.toLocaleString(LOCALE_BY_LANGUAGE[language], {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/**
 * 🔴 A WHOLE UTC DAY, in the reader's shape — closure B item 14, for the one class of value where
 * `formatDate` would be WRONG rather than merely different.
 *
 * `formatDate` does `new Date(value).toLocaleDateString(locale)`, which converts to the BROWSER's
 * zone. For an instant that is correct and wanted. For a value that IS a whole day — a public
 * holiday, a stored `date`-only column — it is an off-by-one waiting for a reader west of
 * Greenwich: `'2026-12-05'` parses as midnight UTC, and in any negative offset
 * `toLocaleDateString` renders the FOURTH.
 *
 * `SlaHolidayCalendar`'s own comment had already named this hazard and answered it by printing the
 * ISO slice — correct about the danger, and leaving the screen with an ISO date decision 156
 * ruling 1 forbids. ⟶ This is both halves: the reader's shape AND no zone conversion.
 *
 * ⚠️ `timeZone: 'UTC'` is the whole function. `formatPeriodLabel` above already pins a month the
 * same way and for the same reason.
 */
export function formatWholeDay(value: string, language: Language): string {
  return new Date(value).toLocaleDateString(LOCALE_BY_LANGUAGE[language], {
    timeZone: 'UTC',
  });
}

/** A stored whole day as the value a date BOX takes. Not a way to show a date: `formatDate` is. */
export function dateBoxValue(stored: string | null | undefined): string {
  return stored ? stored.slice(0, 10) : '';
}
