import type { PluralKey } from '../i18n/plurals';
import { translatePlural } from '../i18n/plurals';
import { formatMoney, formatNumber } from '../i18n/format';
import { ltrIsolate } from '../i18n/bidi';
import type { Language } from '../i18n/translations';

/**
 * 🔴 «الأرقام القانونية معها وحدتها: «٤ أشهر» لا «٤»» — OWNER DECISION 252/12, and walk 2 row 55 before it
 * («القيمة القانونية بلا وحدة (٧ ماذا؟)»).
 *
 * ONE implementation for every screen that shows a figure of the legal-values register: the two registers, the
 * durations page, training, renewals, the Central Bank's five tabs, net equity and the bell. The unit agrees with
 * its number as Arabic asks («شهر واحد»، «شهران»، «4 أشهر»، «45 يوماً»), so a figure and its unit are one string.
 *
 * ⚠️ IT IS A TOTAL `Record`: a new member of the enum does not compile until it says what it is counted in, and
 * `null` is an answer, not a hole.
 */

/** Every `LegalValueKind`, mirrored from `packages/db`'s enum. */
export type LegalValueKindName =
  | 'MONEY_JOD'
  | 'COUNT'
  | 'CALENDAR_DAYS'
  | 'WORKING_DAYS'
  | 'MONTHS'
  | 'HOURS'
  | 'YEARS'
  | 'PERCENT'
  | 'DATE'
  | 'TEXT_LIST';

/** The counted unit, or `null` where the figure is not a length of time. */
export const LEGAL_VALUE_UNIT: Record<LegalValueKindName, PluralKey | null> = {
  CALENDAR_DAYS: 'm7PeriodDays',
  WORKING_DAYS: 'm7PeriodWorkingDays',
  MONTHS: 'legalUnitMonths',
  HOURS: 'm7PeriodHours',
  YEARS: 'legalUnitYears',
  /** `formatMoney` writes the currency with it. */
  MONEY_JOD: null,
  /** Written with its sign. */
  PERCENT: null,
  /** What it is a count of is the name of its row, beside it. */
  COUNT: null,
  /** Not figures: a day, and the office's own list. */
  DATE: null,
  TEXT_LIST: null,
};

/** The figure and what it is counted in, as a reader reads it. */
export function legalFigureText(
  value: number | string,
  kind: string,
  language: Language,
): string {
  const figure = Number(value);
  if (kind === 'MONEY_JOD') return formatMoney(String(value), language);
  if (kind === 'PERCENT') {
    return ltrIsolate(`${formatNumber(figure, language)}%`);
  }
  // `kind` is a word of the wire: one this build does not know still shows its number.
  const unit = LEGAL_VALUE_UNIT[kind as LegalValueKindName] ?? null;
  return unit === null
    ? formatNumber(figure, language)
    : translatePlural(language, unit, figure);
}
