import { describe, expect, it } from 'vitest';
import { LANGUAGES, lookupOptional } from './translations';

/**
 * 🔴 CLOSURE B ITEM 22 (decision 191) — «لا شاشة تسرد شركات التأمين المسجّلة».
 *
 * ⚠️ MEASURED, and the row is half right in a way that decided the fix. `/provider-offices` DOES
 * list the registered insurance companies — it branches on `organizationType` and renders
 * `providerOfficesLicenceNotApplicable` for them, deliberately, so a company is never reported as
 * being in regulatory default. What was missing was any way to TELL which rows those were: the
 * table had no type column, so a company was distinguishable only by dashes in four licence cells.
 *
 * ⛔ AND NEITHER WORD IS WRITTEN. Both are SLICED from text already shipping, and this file is what
 * holds them to their sources — the same mechanism decision 144's strings use, for the same
 * reason: a copy is free to stop agreeing with the thing it was copied from.
 */

function value(language: 'AR' | 'EN', key: Parameters<typeof lookupOptional>[1]): string {
  const v = lookupOptional(language, key);
  expect(v, `${String(key)} has no ${language} half`).toBeTruthy();
  return String(v);
}

describe('closure B item 22 — the two organization-type words are sliced, never written', () => {
  it('«مكتب وساطة» is a run out of this screen’s OWN licence-not-applicable sentence', () => {
    const word = value('AR', 'providerOfficesTypeBrokerageOffice');
    const source = value('AR', 'providerOfficesLicenceNotApplicable');
    expect(
      source.includes(word),
      'The brokerage-office word must be a run of `providerOfficesLicenceNotApplicable`, which ' +
        'reads «لا ينطبق — ليست مكتب وساطة». If this fails, one of the two was reworded and the ' +
        'screen now has two ways of naming the same kind of organization.',
    ).toBe(true);
    // Non-vacuity: the word is a PART of that sentence, not the whole of it.
    expect(word).not.toBe(source);
    expect(word.length).toBeLessThan(source.length);
  });

  it('«شركة تأمين» is `vendTypeInsurer`’s whole value, byte for byte', () => {
    expect(value('AR', 'providerOfficesTypeInsuranceCompany')).toBe(
      value('AR', 'vendTypeInsurer'),
    );
  });

  it('all three keys resolve in both languages', () => {
    for (const key of [
      'providerOfficesColType',
      'providerOfficesTypeBrokerageOffice',
      'providerOfficesTypeInsuranceCompany',
    ] as const) {
      for (const language of LANGUAGES) {
        expect(lookupOptional(language, key), `${key} / ${language}`).toBeTruthy();
      }
    }
  });

  it('⛔ and the two type words are DIFFERENT — a column that says one thing is not a column', () => {
    for (const language of LANGUAGES) {
      expect(value(language, 'providerOfficesTypeBrokerageOffice')).not.toBe(
        value(language, 'providerOfficesTypeInsuranceCompany'),
      );
    }
  });
});
