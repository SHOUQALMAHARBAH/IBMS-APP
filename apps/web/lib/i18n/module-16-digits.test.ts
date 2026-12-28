import { describe, expect, it } from 'vitest';
import { MODULE11_STAFF } from './translations/module11-staff';
import { MODULE16_EMPLOYEE } from './translations/module16-employee';
import { MODULE16_OFFICE } from './translations/module16-office';

/**
 * Owner decision 146 — every number the system writes is Western («المادة 7», never «المادة ٧»).
 *
 * The words of an article are the exception: they are quoted as the paper prints them. A key that
 * quotes one is named here with its article; today no key of these dictionaries does, because the
 * staff screens take the quoted text from the api.
 */
const QUOTED_FROM_THE_LAW: readonly string[] = [];

const ARABIC_INDIC = /[\u0660-\u0669]/;

const DICTIONARIES = { MODULE11_STAFF, MODULE16_EMPLOYEE, MODULE16_OFFICE };

describe('the staff dictionaries write Western digits', () => {
  it.each(Object.entries(DICTIONARIES))('%s', (_name, dictionary) => {
    const found = Object.values(dictionary).flatMap((side) =>
      Object.entries(side as Record<string, string>)
        .filter(([key]) => !QUOTED_FROM_THE_LAW.includes(key))
        .filter(([, text]) => ARABIC_INDIC.test(text))
        .map(([key]) => key),
    );
    expect(found).toEqual([]);
  });

  it('the pattern sees one when it is there', () => {
    expect(ARABIC_INDIC.test('المادة ٧/أ/٢')).toBe(true);
    expect(ARABIC_INDIC.test('المادة 7/أ/2')).toBe(false);
  });
});
