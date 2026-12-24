import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  COMPANY_WORDING,
  companyWording,
  declareWordingAudience,
} from './company-wording';
import { lookupOptional, translate, type TranslationKey } from './translations';
import {
  familyDisplayName,
  PERMISSION_FAMILY_NAMES,
  permissionNameAr,
} from '../admin/permission-names';

/**
 * 🔴 MODULE 19 ITEM 9 — «Its screens say «شركتك», not «مكتبك».»
 *
 * The table is a set of REWORDINGS, so every assertion here holds a rewording to the sentence it
 * replaces: it must replace something that exists, take the same `{placeholders}`, and actually
 * drop the word it was written to drop. And the two directions of the audience are both driven,
 * because the half that matters most is the one where nothing changes: a brokerage must read
 * exactly what it read before this file existed.
 */
const REPO = join(__dirname, '..', '..', '..', '..');

afterEach(() => {
  declareWordingAudience(undefined);
});

function original(language: 'AR' | 'EN', key: string): string | undefined {
  if (key.startsWith('family:')) {
    return language === 'AR'
      ? PERMISSION_FAMILY_NAMES[key.slice('family:'.length)]
      : undefined;
  }
  declareWordingAudience(undefined);
  return lookupOptional(language, key);
}
const placeholders = (text: string): string[] =>
  [...text.matchAll(/\{[^}]+\}/g)].map((m) => m[0]).sort();

describe('the company wording table', () => {
  it('rewords only sentences that exist, with the same placeholders', () => {
    for (const language of ['AR', 'EN'] as const) {
      for (const [key, sentence] of Object.entries(COMPANY_WORDING[language])) {
        const from = original(language, key);
        expect(from, `${language} ${key} rewords nothing`).toBeTypeOf('string');
        expect(placeholders(sentence), `${language} ${key}`).toEqual(
          placeholders(from as string),
        );
        expect(sentence).not.toBe(from);
      }
    }
    // Non-vacuity: the table is not empty in either language.
    expect(Object.keys(COMPANY_WORDING.AR).length).toBeGreaterThan(40);
    expect(Object.keys(COMPANY_WORDING.EN).length).toBeGreaterThan(25);
  });

  it('leaves no «مكتب» in the Arabic and no "office" in the English', () => {
    for (const [key, sentence] of Object.entries(COMPANY_WORDING.AR)) {
      expect(sentence, key).not.toContain('مكتب');
      expect(original('AR', key), `${key} never said «مكتب»`).toContain('مكتب');
    }
    for (const [key, sentence] of Object.entries(COMPANY_WORDING.EN)) {
      expect(sentence.toLowerCase(), key).not.toContain('office');
      expect((original('EN', key) as string).toLowerCase()).toContain('office');
    }
  });

  it('has an English rewording only where the Arabic has one', () => {
    const arabic = new Set(Object.keys(COMPANY_WORDING.AR));
    for (const key of Object.keys(COMPANY_WORDING.EN)) {
      expect(arabic.has(key), `${key} is reworded in English only`).toBe(true);
    }
  });

  it('is listed, sentence by sentence, in the register the owner reads', () => {
    const register = readFileSync(
      join(REPO, 'docs', 'arabic-written-by-engineer.md'),
      'utf8',
    );
    for (const [key, sentence] of Object.entries(COMPANY_WORDING.AR)) {
      expect(register, `«${key}» is not in the register`).toContain(
        `\`${key}\``,
      );
      // The register is a markdown table, so a pipe inside a sentence would be escaped there.
      expect(register, key).toContain(sentence.replaceAll('|', '\\|'));
    }
  });
});

describe('who reads which wording', () => {
  const KEY: TranslationKey = 'permissionRefusal';

  it('a brokerage, the operator and an unknown reader read the dictionary, unchanged', () => {
    for (const type of ['BROKERAGE_OFFICE', 'PROVIDER', undefined, null, '']) {
      declareWordingAudience(type);
      expect(companyWording('AR', KEY)).toBeUndefined();
      expect(translate('AR', KEY)).toContain('مكتبك');
      expect(translate('AR', 'roleIntro')).toContain('مكتبك');
      expect(familyDisplayName('branch', 'AR')).toBe('فروع المكتب');
      expect(permissionNameAr('branch.read')).toContain('فروع المكتب');
    }
  });

  it('an insurance company reads «شركتك», through the same calls', () => {
    declareWordingAudience('INSURANCE_COMPANY');
    expect(translate('AR', KEY)).toContain('شركتك');
    expect(translate('AR', KEY)).not.toContain('مكتب');
    expect(translate('EN', KEY)).toContain('your company');
    // Placeholders are still filled — the rewording goes through the same substitution.
    expect(translate('AR', KEY, { act: 'س', name: 'ص' })).toBe(
      'ليست لديك صلاحية س — اطلبها ممن يدير الصلاحيات في شركتك. (ص)',
    );
    expect(lookupOptional('AR', 'perm:role.read')).toBe(
      COMPANY_WORDING.AR['perm:role.read'],
    );
    expect(familyDisplayName('branch', 'AR')).toBe('فروع الشركة');
    expect(permissionNameAr('department.read')).toContain('أقسام الشركة');
    // A key the table does not hold is the dictionary's, for a company too.
    expect(translate('AR', 'commonSave')).toBe('حفظ');
  });

  it('and signing out puts the dictionary back', () => {
    declareWordingAudience('INSURANCE_COMPANY');
    declareWordingAudience(undefined);
    expect(translate('AR', KEY)).toContain('مكتبك');
  });
});
