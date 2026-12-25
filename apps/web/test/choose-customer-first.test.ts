import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * 🔴 WALK 2 ROW 2 — `{link}` WAS PRINTED AS TEXT ON FOUR SCREENS, AND ONE COMPONENT IS ALL FOUR.
 *
 *   > «`{link}` مطبوعة كما هي في `/crm` · `/cross-sell` · `/up-sell` · `/risk-profiles`»
 *
 * All four render `ChooseCustomerFirst`, which put `{t(sentenceKey)}` straight into a `<p>`. The
 * four sentences each carry a `{link}` marker and `SentenceWithLink` — the primitive written for
 * exactly this — was never called from it.
 *
 * ⚠️ AND THE DICTIONARY WAS NEVER WRONG: `/needs-assessments/new` and `/prospects/new` render the
 * same sentence family correctly, through the primitive. ⛔ So the repair was not to delete the
 * marker from four strings.
 *
 * ## WHY THIS TEST READS THE SOURCE
 *
 * `scripts/measurements/unreplaced-placeholders.py` exempts the `sentenceKey` PROP from its refusal
 * — a marker-bearing key may be handed to this component precisely because this component
 * substitutes it — and that exemption is a claim about this file. The gate's own declaration names
 * this test, and the gate fails if it is not on disk. ⟶ So this is the other half of a pair: the
 * gate refuses every undeclared route to a reader, and this is what makes the one declared route
 * true. A rendered test could not state it, because the defect is a MISSING CALL.
 */

const COMPONENT = join(
  __dirname,
  '..',
  'components',
  'customer',
  'ChooseCustomerFirst.tsx',
);

const SCREENS = [
  join(__dirname, '..', 'app', '(app)', 'crm', 'page.tsx'),
  join(__dirname, '..', 'app', '(app)', 'cross-sell', 'page.tsx'),
  join(__dirname, '..', 'app', '(app)', 'up-sell', 'page.tsx'),
  join(__dirname, '..', 'app', '(app)', 'risk-profiles', 'page.tsx'),
];

/*
 * ⚠️ TWO DICTIONARY FILES, AND THE FIRST DRAFT OF THIS TEST NAMED ONE. Three of the four keys are
 * in `detail-pages.ts` and `/risk-profiles`' is in `operations.ts` — which is the coordinator's own
 * row, naming four screens whose strings live in two namespaces. The test failed on
 * `rpNoCustomerSelected` and was right to.
 */
const DICTIONARIES = ['detail-pages.ts', 'operations.ts'].map((name) =>
  join(__dirname, '..', 'lib', 'i18n', 'translations', name),
);

/** Comments out. This file's own subject appears inside the docblocks that explain the repair. */
function code(path: string): string {
  return readFileSync(path, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(?<![:'"\\])\/\/[^\n]*/g, '');
}

describe('the screen that asks for a customer first', () => {
  it('🔴 renders its sentence through SentenceWithLink, marker and all', () => {
    const source = code(COMPONENT);

    expect(source).toContain('SentenceWithLink');
    /*
     * ⚠️ THE EXACT SHAPE THE GATE'S DECLARATION NAMES. `sentence={t(sentenceKey)}` is what lets
     * the key be resolved BARE and still be safe — the component splits the marker. Asserting the
     * import alone would pass over a file that imported the primitive and still printed the key.
     */
    expect(source).toMatch(/sentence=\{\s*t\(sentenceKey\)\s*\}/);
  });

  it('⛔ does not put the resolved key straight into an element', () => {
    const source = code(COMPONENT);
    /*
     * The defect, exactly as it shipped: `{t(sentenceKey)}` as an element's only child. ⛔ The
     * assertion is on the BRACED CHILD and not on the call, because the call still happens — it
     * happens inside the `sentence` attribute, which is the whole repair.
     */
    expect(source).not.toMatch(/>\s*\{\s*t\(sentenceKey\)\s*\}\s*</);
  });

  it('names a link destination and a shipped word for it', () => {
    const source = code(COMPONENT);
    // ⛔ Both already shipped — no word is written here (decision 180 ruling 1's boundary).
    expect(source).toContain("t('navCustomers')");
    expect(source).toContain("router.push('/customers')");
  });

  it('⚠️ and the four screens still hand it a marker-bearing key', () => {
    /*
     * The REVERSE direction. If a screen stopped passing `sentenceKey`, or the dictionary lost the
     * marker, this test would keep passing over a component that substitutes nothing — so the
     * population is asserted rather than assumed.
     */
    const dictionary = DICTIONARIES.map(code).join('\n');
    const keys = SCREENS.map((path) => {
      const match = /sentenceKey="(\w+)"/.exec(code(path));
      expect(match, `${path} passes no literal sentenceKey`).not.toBeNull();
      return match![1];
    });

    expect(new Set(keys).size).toBe(4);
    for (const key of keys) {
      const entry = new RegExp(`\\b${key}:[\\s\\S]{0,400}?',\\n`).exec(dictionary);
      expect(entry, `${key} is in neither dictionary`).not.toBeNull();
      expect(entry![0]).toContain('{link}');
    }
  });
});
