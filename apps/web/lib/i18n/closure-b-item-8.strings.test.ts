import { describe, expect, it } from 'vitest';
import { LANGUAGES, lookupOptional } from './translations';

/**
 * 🔴 CLOSURE B ITEM 8 (decision 191) — «وعنوان يفصل قسمَي شاشة الترخيص».
 *
 * MEASURED on `/regulatory-compliance`: under its single `rcLicenseHeading` h2,
 * `rcActionsHeading` names the REGULATOR's recorded decisions, and the renewal-FILING form sat
 * directly beneath it with no heading of its own. Two subjects under one heading — what the Central
 * Bank decided about this office, and what the office itself filed.
 *
 * THIS FILE EXISTS BECAUSE A COMMENT MADE A CHECKABLE CLAIM. The heading is taken from her own
 * shipped `rcRecordRenewalButton` rather than written, and the first version of that comment called
 * it «a contiguous SLICE» — which is FALSE at byte level, because the heading carries the
 * diacritics its sibling heading carries and her button does not.
 *
 * ⟶ So the relationship is pinned in the terms that are actually true: the heading is the button's
 *   text minus its leading verbal noun, compared with diacritics removed from BOTH sides. A claim
 *   a test can check is worth more than a claim a reader has to trust.
 */

/** Unicode combining marks — the Arabic diacritics. Removing them compares the LETTERS. */
function withoutDiacritics(text: string): string {
  return text.replace(/[ً-ْٰـ]/g, '');
}

function ar(key: 'rcRenewalFilingHeading' | 'rcRecordRenewalButton' | 'rcActionsHeading'): string {
  const value = lookupOptional('AR', key);
  expect(value, `${key} has no Arabic half`).toBeTruthy();
  return String(value);
}

describe('closure B item 8 — the licence screen gains ONE heading, taken from her own button', () => {
  it('the heading is the renewal button’s own words, once diacritics are set aside', () => {
    const heading = ar('rcRenewalFilingHeading');
    const button = ar('rcRecordRenewalButton');

    // The honest statement of the relationship.
    expect(
      withoutDiacritics(button).includes(withoutDiacritics(heading)),
      'The heading must be a run of the button’s own letters. If this fails, somebody has ' +
        'reworded one of the two and the section now has a different name from the control ' +
        'that acts on it.',
    ).toBe(true);

    // And the NON-vacuity of that: the two are not simply identical.
    expect(heading).not.toBe(button);
    expect(withoutDiacritics(heading).length).toBeLessThan(
      withoutDiacritics(button).length,
    );
  });

  it('⛔ and it is NOT a byte-level substring — the comment beside it says so for this reason', () => {
    /*
     * Pinned in the NEGATIVE direction deliberately. If somebody later strips the heading's
     * diacritics to make the containment literal, this fails and they have to decide knowingly —
     * because the diacritics are what match its SIBLING heading, `rcActionsHeading`, and a heading
     * without them beside one with them is the inconsistency this item is about.
     */
    expect(ar('rcRecordRenewalButton').includes(ar('rcRenewalFilingHeading'))).toBe(
      false,
    );
    expect(ar('rcRenewalFilingHeading')).toMatch(/[ً-ْ]/);
    expect(ar('rcActionsHeading')).toMatch(/[ً-ْ]/);
  });

  it('resolves in both languages, and the English is the button’s words too', () => {
    for (const language of LANGUAGES) {
      expect(
        lookupOptional(language, 'rcRenewalFilingHeading'),
        `rcRenewalFilingHeading is missing its ${language} half`,
      ).toBeTruthy();
    }
    const en = String(lookupOptional('EN', 'rcRenewalFilingHeading'));
    const enButton = String(lookupOptional('EN', 'rcRecordRenewalButton'));
    expect(enButton.toLowerCase()).toContain(en.toLowerCase());
  });

  it('⛔ and it is a DIFFERENT heading from the regulator-decisions one it separates from', () => {
    for (const language of LANGUAGES) {
      expect(lookupOptional(language, 'rcRenewalFilingHeading')).not.toBe(
        lookupOptional(language, 'rcActionsHeading'),
      );
    }
  });
});
