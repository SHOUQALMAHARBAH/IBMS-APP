import { formatNumber, formatWholeDay } from '../i18n/format';
import { legalFigureText } from '../legal-value/legal-value-unit';
import type { Language, TranslationKey } from '../i18n/translations';
import type { LegalValueChangeNotice } from './notification-api';

/**
 * OWNER DECISION 135's NOTIFICATION, composed from her own ratified sentences (decision 173).
 *
 * Row 5 — a figure that CHANGED:
 *   «تغيّر رقم في التعليمات: {اسم الرقم} صار {الجديد} بدل {القديم}، ويُعمَل به من {التاريخ}
 *    (المادة {المادة}، صفحة {الصفحة}).»
 *
 * Row 6 — a figure that was CORRECTED:
 *   «صُحِّح رقم في التعليمات: {اسم الرقم} صار {القيمة}، ويُعمَل به من {التاريخ}.»
 *
 * ⛔ TWO SENTENCES, NOT ONE WITH AN OPTIONAL CLAUSE, because she wrote two and they say different
 * things. Row 5 names what the figure REPLACED; row 6 does not, because a corrected figure was
 * never the law for one minute — it was a typo. Collapsing them would make the product assert
 * «بدل {القديم}» about a figure nobody ever owed, which is the same false statement migration
 * `20270102100000` keeps `correctedAt` separate from `effectiveTo` to avoid.
 *
 * ⚠️ AND ROW 5 IS ALSO UNUSABLE FOR A FIGURE THAT IS **NEW** rather than changed — there was no
 * previous value, so «بدل {القديم}» has nothing to put in it. That case takes row 6's shape, which
 * states the figure and its date and claims nothing about a predecessor. ⟶ Stated rather than
 * glossed: row 6's opening verb is «صُحِّح», so a brand-new figure is announced with the
 * correction's wording. ⛔ The alternative was to compose a third sentence, which is inventing
 * Arabic, or to print «بدل —», which asserts there used to be a figure. Both are worse, and this
 * is an EMPTY CELL to report rather than a defect to hide: her table has no row for a figure the
 * instrument states for the first time.
 *
 * Nothing here is authored. Every word comes from `nav.ts`, which carries her rows verbatim.
 */

/**
 * Which of her two sentences this notice takes, and the slots filled.
 *
 * ## ⚠️ THE FIGURES GO THROUGH `formatNumber`, AND THE DATE GOES THROUGH `formatWholeDay`
 *
 * A legal figure is a NUMBER a reader reads, so it takes the reader's own digits — the same call
 * every other figure on every other screen makes.
 *
 * 🔴 AND THE DATE WAS PASSED STRAIGHT THROUGH UNTIL 22 DECEMBER 2026 — WALK FINDING S6. The
 * security administrator read thirteen notices saying «يُعمَل به من 2026-06-24»: a computer's date
 * shape on an Arabic screen, which decision 156 ruling 1 forbids.
 *
 * ⚠️ AND THE OLD COMMENT HERE WAS RIGHT ABOUT THE DANGER AND WRONG ABOUT THE REMEDY. It read: *«it
 * is a calendar day the api already resolved, and re-parsing it here with `new Date(...)` is the
 * recorded defect that moves a date by one day west of Greenwich»* — true, and `formatDate` would
 * indeed do that. But `formatWholeDay` exists for exactly this class of value and has since closure
 * B item 14: it pins `timeZone: 'UTC'`, so the day cannot shift, AND renders the reader's shape.
 * ⟶ Both halves. The ISO slice was a correct diagnosis that stopped one step short of the fix, and
 * `SlaHolidayCalendar` had already made and corrected the same mistake.
 *
 * ## AND A NULL FIGURE IS RENDERED AS THE ABSENCE IT IS
 *
 * `value` is null for a `TEXT_LIST` or `DATE` figure, which carries no `numericValue`. Printing
 * «صار .» would be a sentence with a hole in it, so the notice falls back to naming the figure
 * and its date without asserting a value — which is row 6's shape with its own slot empty, and is
 * REPORTED as the second empty cell in this file rather than papered over.
 */
export function legalValueSentence(
  notice: LegalValueChangeNotice,
  t: (key: TranslationKey, vars?: Record<string, string>) => string,
  language: Language,
): string {
  const name = notice.nameAr;
  const value =
    notice.value === null
      ? ''
      : inSentence(notice.value, notice.kind, language);
  const previous =
    notice.previousValue === null
      ? null
      : inSentence(notice.previousValue, notice.kind, language);

  /*
   * Her row 5 needs ALL FIVE of its slots. A notice missing the article or the page cannot render
   * it — and both are mandatory on a provider row by CHECK, so this branch is about a shape the
   * database refuses rather than one anybody will meet. It is written out because the alternative
   * is `article ?? ''`, which would render «(المادة ، صفحة )» and look like a rendering bug in
   * her ratified text.
   */
  const canSayWhatItReplaced =
    !notice.isCorrection &&
    previous !== null &&
    notice.article !== null &&
    notice.printedPage !== null;

  if (canSayWhatItReplaced) {
    return t('notifLegalValueChangedSentence', {
      name,
      newValue: value,
      oldValue: previous,
      date: formatWholeDay(notice.effectiveFrom, language),
      article: notice.article ?? '',
      page: formatNumber(notice.printedPage ?? 0, language),
    });
  }
  return t('notifLegalValueCorrectedSentence', {
    name,
    value,
    date: formatWholeDay(notice.effectiveFrom, language),
  });
}

/** «صار شهرين بدل شهر واحد»: after her two words the dual takes its other ending. */
const inSentence = (value: string, kind: string, language: Language): string =>
  legalFigureText(value, kind, language)
    .replace(/ان$/, 'ين')
    .replace(/^يوما عمل$/, 'يومي عمل');
