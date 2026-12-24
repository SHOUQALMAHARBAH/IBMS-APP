import type { TranslationKey } from '../i18n/translations';

/**
 * 🔴 «٧ ماذا؟» — WHAT A LEGAL FIGURE IS COUNTED IN. WALK 2 ROW 55, 24 DECEMBER 2026.
 *
 *   > «القيمة القانونية بلا وحدة (٧ ماذا؟)، والنوع يبدأ على «مبلغ بالدينار» حتى لو فُتحت من مهلة»
 *
 * The register printed `formatNumber(numericValue)` and nothing else, so art. 15/ي/١'s seven
 * WORKING days, art. 15/ن's one month and art. 15/ل's fifteen hours all read as a bare numeral on
 * the one screen whose whole subject is what the instrument states. ⚠️ And the `kind` was on the
 * row the entire time: `LegalValue.kind` is a column, `LegalValueRow.kind` is on the wire, and the
 * screen drew the figure without it.
 *
 * ## ⛔ THE UNIT WORDS ARE THE SHIPPED ONES, AND THEY ARE NOT THE SELECT'S WORDS
 *
 * The entry form's own options are `legalValueKindWorkingDays` «عدد أيام عمل», `legalValueKindHours`
 * «عدد ساعات» — a question of the form «how many …», which is right above a box and wrong after a
 * figure: «٧ عدد أيام عمل» is not a sentence.
 *
 * ⟶ `SLA_UNIT_LABEL_KEY`'s five words are the bare units — «أيام عمل» · «أيام» · «أشهر» · «ساعات»
 *   · «دقائق» — and `/sla-policies` already prints `${value} ${slaUnitWord(...)}` for the same
 *   shape. ⛔ So no Arabic is written for four of the ten kinds, and the two screens that state a
 *   duration state it the same way.
 *
 * ## ⚠️ IT IS A TOTAL `Record`, WHICH IS THE WHOLE POINT
 *
 * `LegalValueKind` grew by three in message 77 (`WORKING_DAYS`, `MONTHS`, `HOURS`) precisely
 * because art. 15's units could not be expressed. A map keyed on the union makes the COMPILER
 * demand an answer for the eleventh — which is the mechanism `NOTIFICATION_LABEL_KEY` has caught a
 * missing word with five times.
 *
 * ⛔ AND `null` IS A DECLARED ANSWER, not a hole. Four kinds carry no unit word and each says why.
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

/**
 * The word that follows the figure, or `null` where none should.
 *
 * ⚠️ `MONEY_JOD` IS `null` AND IS NOT UNIT-LESS. A money figure goes through `formatMoney`, which
 * writes the currency itself — so a word here would be the second one, and «JOD 5,000.000 دينار»
 * is what that looks like. The caller branches on the kind before it reaches this map.
 */
export const LEGAL_VALUE_UNIT_KEY: Record<
  LegalValueKindName,
  TranslationKey | null
> = {
  /** See the note above: the currency travels with the number. */
  MONEY_JOD: null,
  /**
   * ⛔ A COUNT HAS NO UNIT BY DEFINITION. `MIN_INSURERS_PER_REQUEST` is «3», and «3 عدد» says
   * less than «3» does. What it is a count OF is the row's NAME, which is the column beside it.
   */
  COUNT: null,
  CALENDAR_DAYS: 'slapUnitCalendarDays',
  WORKING_DAYS: 'slapUnitBusinessDays',
  MONTHS: 'slapUnitMonths',
  HOURS: 'slapUnitHours',
  /**
   * ⚠️ THE ONE WORD `SLA_UNIT_LABEL_KEY` DOES NOT CARRY — an SLA duration is never in years.
   * `legalValuesUnitYears` is «سنوات», the run of characters `legalValueKindYears` («عدد سنوات»)
   * already ships with its «عدد » dropped, which is the same move `statusContainmentOverdueTile`
   * made with its brackets. `legal-value-unit.test.ts` asserts it is a suffix of that value
   * rather than a second spelling free to drift.
   */
  YEARS: 'legalValuesUnitYears',
  /**
   * ⚠️ A SYMBOL, NOT A WORD, and `%` is the same symbol in both languages — `formatLossRatio`
   * writes it for every ratio in the product. ⛔ Spelling «نسبة مئوية» after a figure would make
   * this screen the only one that does.
   */
  PERCENT: null,
  /** A date is rendered by `formatDate`; there is no figure for a unit to qualify. */
  DATE: null,
  /** Not a figure at all — `TEXT_LIST` stores the office's own list. */
  TEXT_LIST: null,
};

/**
 * The figure with its unit, as a reader reads it.
 *
 * ⛔ THE CALLER SUPPLIES `t` AND THE FORMATTERS rather than this module importing them: it is a
 * pure mapping, so it is testable without a language context, and that is what lets
 * `legal-value-unit.test.ts` assert the whole ten-member table.
 */
export function figureWithUnit(
  figure: string,
  kind: string,
  t: (key: TranslationKey) => string,
): string {
  const key = LEGAL_VALUE_UNIT_KEY[kind as LegalValueKindName];
  /*
   * ⚠️ AN UNKNOWN KIND RETURNS THE FIGURE UNCHANGED rather than throwing. `kind` arrives as a
   * string on the wire, and a row written under a member this build does not know about must
   * still show its number — the same reasoning `vendorTypeWord`'s fallback records, one defect
   * later: an unknown enum value rendered an EMPTY cell and read as a product fault.
   */
  if (key === undefined || key === null) return figure;
  return `${figure} ${t(key)}`;
}
