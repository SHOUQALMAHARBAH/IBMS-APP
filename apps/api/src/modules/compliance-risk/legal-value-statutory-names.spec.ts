import { describe, expect, it } from 'vitest';

import { legalValueNameAr } from './legal-value-names.config';
import { STATUTORY_DEADLINE_PLACES } from '../sla/statutory-deadline-places.config';

/**
 * 🔴 WALK 2 ROW 54 — A FIGURE'S ARABIC NAME DISAPPEARED THE MOMENT IT WAS ENTERED.
 *
 *   > «بعد إدخال القيمة القانونية يختفي اسمها العربي، ويظهر مكانه رقم المادة («المادة ١٥/ي/١»)»
 *
 * And it had not disappeared — it had never been asked for. `/provider-legal-values` lists the
 * four statutory places from `STATUTORY_DEADLINE_PLACES`, each under a `nameAr` transcribed from
 * the printed page; entering a figure turns a place into a `LegalValue` row, which leaves that
 * list and is named by `legalValueNameAr` — a function that knew nothing about those four codes
 * and fell through to the article, exactly as its own paragraph says it should.
 *
 * ⚠️ SO THE TEST IS ABOUT A SEAM, NOT ABOUT A STRING: two registers of names, one handover, and
 * nothing that made them meet. ⛔ And the fix is a LOOKUP rather than a copy — a second home for
 * one Arabic sentence is this repository's most repeated defect, and the assertions below are
 * written so a copy would fail them (they compare against the places register at run time).
 */

describe('a statutory place keeps its name once its figure is entered', () => {
  it('🔴 names every one of the four from the places register, never the article', () => {
    expect(STATUTORY_DEADLINE_PLACES.length).toBeGreaterThan(0);
    for (const place of STATUTORY_DEADLINE_PLACES) {
      /*
       * ⚠️ THE ARTICLE IS PASSED, which is what makes this non-vacuous: the old behaviour
       * RETURNED it, so a test calling with `null` would have passed over the defect.
       */
      expect(
        legalValueNameAr(place.code, 'المادة ١٥/ي/١'),
        `${place.code} is named by its article rather than by its own name`,
      ).toBe(place.nameAr);
    }
  });

  it('⛔ still falls through to the article for a code nothing names', () => {
    /*
     * The fallback's own paragraph is unchanged and so is its behaviour. An office row citing only
     * its own reference has no article either, and the code is then the last answer available —
     * «a poor answer beats a blank cell on a screen an operator acts from».
     */
    expect(legalValueNameAr('NO_SUCH_CODE', 'المادة ٤/أ')).toBe('المادة ٤/أ');
    expect(legalValueNameAr('NO_SUCH_CODE', null)).toBe('NO_SUCH_CODE');
  });

  it('⚠️ and no place name is a Latin string, which is what the Arabic column forbids', () => {
    // Decision 160 ruling 2 — «الجملة العربية لا تحمل … كلمة لاتينية».
    for (const place of STATUTORY_DEADLINE_PLACES) {
      expect(
        /[A-Za-z]/.test(place.nameAr),
        `${place.code}'s nameAr carries Latin letters`,
      ).toBe(false);
    }
  });
});

describe('the unit the instrument states, as a kind the entry form can select', () => {
  /**
   * ⚠️ THE TWO FIELDS MUST AGREE AND NEITHER IS DERIVED FROM THE OTHER.
   *
   * `unitFromThePaper` is a transcription for a person to read; `kindFromThePaper` is what the
   * `<select>` selects. ⛔ A string match between them cannot be the implementation — «ساعة
   * سنوياً» is hours PER YEAR, a unit and a period in one phrase — so the pairing is stated and
   * this is what keeps it honest.
   */
  const EXPECTED_PAIRS: Readonly<Record<string, string>> = {
    'أيام عمل': 'WORKING_DAYS',
    أيام: 'CALENDAR_DAYS',
    شهر: 'MONTHS',
    'ساعة سنوياً': 'HOURS',
  };

  it('🔴 every place states a kind, and it matches the unit transcribed beside it', () => {
    for (const place of STATUTORY_DEADLINE_PLACES) {
      if (place.unitFromThePaper === null) {
        /*
         * ⛔ A PAPER THAT STATES NO UNIT STATES NO KIND. Message 74 row 8 recorded that absence
         * rather than inheriting a neighbour's unit, and nothing here changes it — the screen
         * opens on its own first option in that case.
         */
        expect(place.kindFromThePaper).toBeNull();
        continue;
      }
      const want = EXPECTED_PAIRS[place.unitFromThePaper];
      expect(
        want,
        `${place.code} transcribes «${place.unitFromThePaper}», which this test does not know. ` +
          'Add the pairing here deliberately rather than letting a new unit go unchecked.',
      ).toBeDefined();
      expect(place.kindFromThePaper).toBe(want);
    }
  });

  it('⚠️ and all four are stated today — the floor that makes the row above mean something', () => {
    const stated = STATUTORY_DEADLINE_PLACES.filter(
      (p) => p.kindFromThePaper !== null,
    );
    expect(stated.length).toBe(STATUTORY_DEADLINE_PLACES.length);
    /*
     * ⛔ NOT ONE OF THEM IS `MONEY_JOD`, which is the defect the owner read: the panel opened on
     * the select's first option whatever row she pressed, and every one of these four is a
     * duration.
     */
    for (const place of stated) {
      expect(place.kindFromThePaper).not.toBe('MONEY_JOD');
    }
  });
});
