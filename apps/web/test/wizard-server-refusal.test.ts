import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { asIdentifierCode } from '../lib/provider/identifier-code';
import { lookupOptional } from '../lib/i18n/translations';

/**
 * 🔴 WALK 2 ROW 53 — A SERVER REFUSAL ON STEP 1, READ FROM STEP 8.
 *
 *   > «تسجيل المكتب يُرفَض ولا يقول شيئاً: رمز المكتب بحروف صغيرة ← الخادم يرفض (٤٠٠)، والمستخدم
 *   >  في الخطوة ٨ والجملة مخفية في الخطوة ١، والخطوة ١ عليها «تمّت». والجملة نفسها غلط: «أكمل
 *   >  هذه الخانة» والخانة مليانة؛ المطلوب حروف كبيرة»
 *
 * FOUR defects in one press, and they are four different mechanisms:
 *
 *   1. the code was left to the server to upper-case;
 *   2. the sentence said «أكمل هذه الخانة» because `useFieldErrors` held TWO labels of twenty-six
 *      and `fieldSentence` falls to `errRequiredUnnamed` when a sentence needing «{الخانة}» has
 *      no label;
 *   3. `FormWizard` reveals the step holding an invalid control from the browser's `invalid`
 *      EVENT, and a 400 fires none — so the sentence rendered inside a `hidden` subtree;
 *   4. `Stepper`'s state was positional, so the refused step read «تمّت».
 *
 * ⚠️ READ FROM THE SOURCE for the three that are structural. `form-wizard.test.ts` is the same
 * shape and says why: the defect is a missing line, not a wrong output — and a rendered test of a
 * wizard cannot produce a 400.
 */

const WIZARD = join(__dirname, '..', 'components', 'ui', 'FormWizard.tsx');
const OFFICE = join(
  __dirname, '..', 'app', '(app)', 'provider-register-office', 'page.tsx',
);
const INSURER = join(
  __dirname, '..', 'app', '(app)', 'provider-register-insurer', 'page.tsx',
);

function code(path: string): string {
  return readFileSync(path, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(?<![:'"\\])\/\/[^\n]*/g, '');
}

describe('the code a reader types', () => {
  it('🔴 is upper-cased as it is typed, on BOTH wizards', () => {
    expect(asIdentifierCode('walk-two-office')).toBe('WALK-TWO-OFFICE');
    for (const page of [OFFICE, INSURER]) {
      expect(code(page)).toMatch(/key === 'code' \? asIdentifierCode\(value\)/);
    }
  });

  it('⛔ changes nothing else about what the reader wrote', () => {
    /*
     * The pattern admits digits, `-` and `_`, and `toUpperCase` is identity on all three. ⛔ A
     * space or an Arabic letter is still refused by `pattern` and by the server: inventing a
     * transliteration here would be the screen deciding what an office's code IS.
     */
    expect(asIdentifierCode('A1_B-2')).toBe('A1_B-2');
    expect(asIdentifierCode('مكتب تجربة')).toBe('مكتب تجربة');
    expect(asIdentifierCode(' x ')).toBe(' X ');
  });

  it('⚠️ and it is locale-independent — a Turkish machine must not decide what is legal', () => {
    // `toLocaleUpperCase('tr')` maps «i» to «İ», which `/^[A-Z0-9][A-Z0-9_-]*$/` refuses.
    expect(asIdentifierCode('ibms')).toBe('IBMS');
    expect(code(join(__dirname, '..', 'lib', 'provider', 'identifier-code.ts'))).not.toContain(
      'toLocaleUpperCase',
    );
  });
});

describe('a wizard that is refused by the server', () => {
  it('🔴 reveals the step holding a marked control, not only one the browser refused', () => {
    const source = code(WIZARD);
    // The browser path — kept, and asserted so this test cannot pass by its removal.
    expect(source).toContain("form.addEventListener('invalid', onInvalid, true)");
    // The server path: `aria-invalid` is the only trace a 400 leaves in the DOM.
    expect(source).toContain('[aria-invalid="true"]');
    /*
     * ⚠️ AN OBSERVER ON THE ATTRIBUTE, not a sweep on every render — which is what the linter
     * asked for and what makes this fire when a refusal ARRIVES rather than when anything
     * re-renders. Both halves are asserted: the watch and the reveal.
     */
    expect(source).toContain('new MutationObserver(sweep)');
    expect(source).toContain("attributeFilter: ['aria-invalid']");
    expect(source).toMatch(
      /marked\.length > 0 &&\s*!marked\.includes\(current\) &&[^;]*\? marked\[0\]/,
    );
    // And not away from the step the browser's own refusal has just opened.
    expect(source).toContain("querySelector(':invalid')");
  });

  it('⛔ does not drag a reader off a step they are already correcting', () => {
    expect(code(WIZARD)).toMatch(/!marked\.includes\(current\)/);
  });

  it('🔴 a step holding a marked control is never «done»', () => {
    const source = code(WIZARD);
    expect(source).toMatch(/invalidSteps\.includes\(index\) && index !== clamped/);
    expect(source).toContain('labels.needsCorrecting');
  });

  it('⚠️ and its mark is the shipped sentence with its subject dropped', () => {
    /*
     * ⛔ Not a new sentence: «بعض الخانات **تحتاج تصحيحاً**.» already ships as the summary line
     * `Form` writes above a form with two or more failing fields.
     */
    const summary = lookupOptional('AR', 'errSomeFieldsNeedCorrecting') ?? '';
    const mark = lookupOptional('AR', 'errStepNeedsCorrecting') ?? '';
    expect(mark).toBeTruthy();
    expect(summary).toContain(mark);
  });
});

describe('one label map per wizard', () => {
  /**
   * 🔴 TWO MAPS WERE THE CAUSE OF «أكمل هذه الخانة» ON A FILLED FIELD. `Form` got twenty-six
   * labels for the browser's refusals and `useFieldErrors` got two for the server's, so
   * twenty-four fields the api refused fell through `fieldSentence`'s no-label branch.
   */
  it('🔴 hands the SAME map to `Form` and to `useFieldErrors`', () => {
    for (const page of [OFFICE, INSURER]) {
      const source = code(page);
      expect(source).toContain('useFieldErrors(fieldLabels)');
      expect(source).toContain('labels={fieldLabels}');
      // And the server's resolver reaches `Field`, which is what orders the two stores.
      expect(source).toContain('serverError={errors.fieldError}');
    }
  });

  it('⚠️ and the map names every field the form draws', () => {
    /*
     * The population is the screen's own `text(name, …)` call sites, so a field added through
     * that helper and not named here is a field whose refusal has no label — which is the defect
     * itself, one field at a time.
     */
    for (const page of [OFFICE, INSURER]) {
      const source = code(page);
      const drawn = [...source.matchAll(/\btext\('(\w+)'/g)].map((m) => m[1]);
      expect(drawn.length).toBeGreaterThan(10);

      const start = source.indexOf('const fieldLabels = useMemo(');
      expect(start, `${page} has no hoisted label map`).toBeGreaterThan(-1);
      const map = source.slice(start, source.indexOf('[t],', start));

      const missing = drawn.filter((name) => !new RegExp(`\\b${name}:`).test(map));
      expect(missing, `${page} draws fields its label map does not name`).toEqual([]);
    }
  });
});
