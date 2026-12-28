/**
 * 🔴 THE STATUTORY RETENTION FLOOR, CITED IN THE LANGUAGE THE READER IS IN — 22 DECEMBER 2026.
 *
 * ## WHAT WAS ON THE SCREEN
 *
 * `/retention-disposal` renders a floor as `${instrument}, ${article} — ${operativeText}` and
 * `STATUTORY_RETENTION_FLOORS` carries all three in English, so a branch manager reading an Arabic
 * screen met:
 *
 *   > Anti-Money Laundering and Counter-Terrorism Financing Law No. 20 of 2021, art. 17/a
 *   > (المادة ١٧/أ) — customer due-diligence records and account files must be kept for at least
 *   > five years
 *
 * ⚠️ AND IT WAS LATENT UNTIL WALK FINDING M16 WAS FIXED. The floor renders in the cell where a
 * period would be, which only appears when no period is set — and row 3 unset **eight of the nine**
 * categories, because each is governed by a floor rather than by an office figure. So a cell almost
 * nobody had seen became a cell on eight rows, which is this repository's own recorded shape: *a
 * cell no reader has seen is a cell no gate has checked*.
 *
 * ## ⛔ AND NOT ONE ARABIC WORD HERE IS NEW
 *
 * Decision 180 ruling 3 keeps legal text outside the engineer's Arabic amendment, and an
 * instrument's title and operative clause are legal text. ⟶ Every Arabic string below is lifted
 * from `packages/db/prisma/seed-data/retention-template.ts`'s own `legalBasis` sentences, which are
 * registered in `docs/arabic-written-by-engineer.md` (rows for `retention-template.ts`). Nothing is
 * translated here and nothing is paraphrased.
 *
 * ## ⚠️ WHY A MAP ON THIS SIDE AND NOT TWO MORE COLUMNS ON THE PAYLOAD
 *
 * The api does not know the reader's language — it has no locale on the request — so a localised
 * citation can only be chosen where the language lives, which is here. This is the shape
 * `retentionCategoryName` already uses for the same screen and `ENUM_LABEL` uses for every enum:
 * the machine key travels, the words are resolved against it.
 *
 * ⛔ IT IS NOT A SECOND HOME FOR THE FLOOR. The floor itself — which article, how many months, what
 * it is counted from, and whether a period is refused — stays in `retention-floors.config.ts` and is
 * enforced there. What is here is only how two already-decided citations are spelled.
 */

import type { Language } from '../i18n/translations';

/** One floor's citation, in both languages. */
export interface StatutoryFloorCitation {
  /** The instrument and its article, as one phrase — the form both languages cite it in. */
  readonly instrumentAndArticle: string;
  /** The article's operative clause. */
  readonly operative: string;
}

/**
 * Keyed on `StatutoryRetentionFloor.key`, which the payload now carries.
 *
 * ⚠️ DELIBERATELY NOT TOTAL over the floor keys. A `satisfies` map would force a row the moment a
 * third floor is declared, which sounds right and is not: the row that would be forced is ARABIC
 * LEGAL TEXT, and this module's whole argument is that it may not be written here. ⟶ An unmapped
 * key falls back to the English the api sent, which is wrong-looking and therefore reported, rather
 * than blank or invented. See `statutoryFloorCitation`.
 */
export const STATUTORY_FLOOR_CITATION: Record<
  string,
  { ar: StatutoryFloorCitation; en: StatutoryFloorCitation }
> = {
  AML_CDD_FIVE_YEARS: {
    ar: {
      instrumentAndArticle:
        'قانون مكافحة غسل الأموال وتمويل الإرهاب رقم ٢٠ لسنة ٢٠٢١، المادة ١٧/أ',
      operative:
        'تُحفَظ سجلّات العناية الواجبة بالعميل وملفّات الحسابات خمس سنوات على الأقلّ',
    },
    en: {
      instrumentAndArticle:
        'Anti-Money Laundering and Counter-Terrorism Financing Law No. 20 of 2021, art. 17/a',
      operative:
        'customer due-diligence records and account files must be kept for at least five years',
    },
  },
  // Module 11 item 3 — lifted from `packages/db/src/retention-template.ts`, as the other two are.
  AML_INSTRUCTIONS_FIVE_YEARS: {
    ar: {
      instrumentAndArticle:
        'تعليمات مكافحة غسل الأموال وتمويل الإرهاب رقم 2 لسنة 2016، المادة 17/أ',
      operative:
        'تُحفَظ سجلات العمليات والإخطارات المرسلة إلى الوحدة وسجلات التدريب خمس سنوات على الأقل',
    },
    en: {
      instrumentAndArticle:
        'Anti-Money Laundering and Counter-Terrorism Financing Instructions No. 2 of 2016, art. 17/a',
      operative:
        'records of operations, notifications sent to the Unit and training records must be kept for at least five years',
    },
  },
  COMMERCIAL_TEN_YEARS: {
    ar: {
      instrumentAndArticle: 'قانون التجارة رقم ١٢ لسنة ١٩٦٦، المادة ١٩',
      operative:
        'تُحفَظ الدفاتر والسجلّات التجارية عشر سنوات من إقفال المعاملة',
    },
    en: {
      instrumentAndArticle: 'Commercial Law No. 12 of 1966, art. 19',
      operative: 'financial and commercial records must be kept for ten years',
    },
  },
};

/**
 * The citation for a floor, in `language`, or `null` when this module has no row for its key.
 *
 * ⛔ `null` RATHER THAN THE ENGLISH, so the caller decides what an unmapped floor looks like and
 * cannot silently print a Latin sentence into an Arabic cell by forgetting to check. The callers on
 * `/retention-disposal` fall back to the payload's own English wrapped in `machineTextStyle`, which
 * is how that screen already shows a value it cannot name.
 */
export function statutoryFloorCitation(
  key: string,
  language: Language,
): StatutoryFloorCitation | null {
  const row = STATUTORY_FLOOR_CITATION[key];
  if (!row) return null;
  return language === 'AR' ? row.ar : row.en;
}
