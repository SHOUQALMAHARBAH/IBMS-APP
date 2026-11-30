import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { lookupOptional } from './translations';
import { COMBINED_DECLARATION_REASON_MIN_LENGTH } from '../admin/dpo-designation-api';

/**
 * 🔴 OWNER DECISION 167/2, WITH DECISION 179 ROW ٣ — THE YELLOW WARNING IS HERS, AND «واكتب السبب»
 * REVERSES A JUDGEMENT THIS CODEBASE HAD RECORDED.
 *
 * `dpo-designation.config.ts` argued, in full, that a reason box here would be answered «I am one
 * person» every time and become wallpaper. It was a good argument. Her ruling is «مسموح بتنبيه
 * أصفر **وسبب يُسجَّل**» and her ratified sentence ends «**واكتب السبب**», so the reason ships.
 *
 * ## WHAT THIS FILE HOLDS, AND EACH PART IS A DIFFERENT KIND OF CLAIM
 *
 *  1. HER SENTENCE IS HERS — re-sliced from decision 179 row ٣ rather than compared to a retyped
 *     copy. A retyped copy of her Arabic is a second source of truth, and this one is short enough
 *     that a wrong diacritic would never be spotted by eye.
 *  2. THE STORED RECORD CARRIES IT. `noticeShown` is the sentence the office was SHOWN, verbatim
 *     (decision 28's rule) — so a line added ABOVE the notice on screen has to reach the stored
 *     text too, or the register holds a sentence nobody was shown and omits the one they read
 *     first.
 *  3. THE TWO FLOORS AGREE — the web's mirrored constant, the api's own, and the database CHECK.
 *     A screen more lenient than the service shows an enabled button and then a refusal; a screen
 *     stricter than it refuses what the server would accept.
 *  4. THE ENGINEER'S THREE SENTENCES EXIST IN BOTH LANGUAGES and name no field.
 */

const REPO = join(__dirname, '..', '..', '..', '..');
const D179 = join(REPO, 'docs', 'decision-179-rules-words.md');
const API_CONFIG = join(
  REPO,
  'apps',
  'api',
  'src',
  'modules',
  'duty-segregation',
  'dpo-designation.config.ts',
);
const MIGRATION = join(
  REPO,
  'packages',
  'db',
  'prisma',
  'migrations',
  '20261229140000_dpo_manager_combined_reason',
  'migration.sql',
);

/** Her ratified sentence, from row ٣'s own BOLD-WRAPPED guillemets. */
function ratifiedWarning(): string {
  const rows = readFileSync(D179, 'utf8')
    .split('\n')
    .filter((line) => line.startsWith('| ٣ |'));
  expect(rows, 'decision 179 must carry exactly one row ٣').toHaveLength(1);
  // Her BOLD is the anchor (decision 169's lesson, message 46's bold rule) — row ٣ also names
  // «١٦٧/٢» and its source column carries prose, and a positional index would silently re-point
  // the day the row gains a word.
  const spans = [...rows[0].matchAll(/\*\*«([^»]*)»\*\*/g)].map((m) => m[1]);
  expect(
    spans,
    'row ٣ must quote exactly one span in her own bold — the sentence',
  ).toHaveLength(1);
  return spans[0];
}

describe('owner decision 179 row ٣ — the yellow warning is hers', () => {
  it('the shipped Arabic IS her sentence, byte for byte', () => {
    expect(lookupOptional('AR', 'dpoAssignCombinedWarning')).toBe(
      ratifiedWarning(),
    );
  });

  it('and it is a WARNING rather than a restatement of the notice', () => {
    // Non-vacuity with teeth: her sentence and the long notice are different strings, so a screen
    // that rendered the notice twice would not satisfy this.
    const warning = lookupOptional('AR', 'dpoAssignCombinedWarning');
    const notice = lookupOptional('AR', 'dpoAssignNotice');
    expect(warning).not.toBe(notice);
    expect(notice).not.toContain(warning);
  });

  it('⛔ and it carries her own «واكتب السبب», which is why the reason box exists', () => {
    // The three words that reversed the engineer's recorded judgement. Pinned, so a future reword
    // of her sentence that drops them makes the reason box look arbitrary rather than ruled.
    expect(ratifiedWarning()).toContain('واكتب السبب');
  });

  it('the stored record carries the warning ABOVE the notice, in reading order', () => {
    /*
     * `noticeShown` is built on the screen as warning + notice + acknowledgement and sent verbatim.
     * This asserts the ORDER rather than the presence of three strings, because the order is the
     * claim: a register whose stored text begins with the long legal paragraph does not record
     * what the reader met first.
     */
    const src = readFileSync(
      join(
        REPO,
        'apps',
        'web',
        'components',
        'admin',
        'DpoAssignmentSection.tsx',
      ),
      'utf8',
    );
    const built = src.match(/const notice = `([^`]*)`/);
    expect(built, 'the screen no longer builds `notice` from a template').toBeTruthy();
    const template = built![1];
    const w = template.indexOf('dpoAssignCombinedWarning');
    const n = template.indexOf('dpoAssignNotice');
    const a = template.indexOf('dpoAssignAcknowledge');
    // ⚠️ EACH INDEX IS CHECKED PRESENT FIRST. `indexOf` returns −1, and −1 is less than
    // everything — an ordering assertion over three absent keys passes while proving nothing
    // (message 63's recorded lesson, found the same way).
    expect(w, 'the warning is not in the stored sentence').toBeGreaterThan(-1);
    expect(n, 'the notice is not in the stored sentence').toBeGreaterThan(-1);
    expect(a, 'the acknowledgement is not in the stored sentence').toBeGreaterThan(-1);
    expect(w).toBeLessThan(n);
    expect(n).toBeLessThan(a);
  });
});

describe('owner decision 167/2 — the reason floor has ONE value in three places', () => {
  it('the web mirror equals the api constant', () => {
    const src = readFileSync(API_CONFIG, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, ' ')
      .replace(/(^|[^:])\/\/[^\n]*/g, '$1 ');
    const m = src.match(
      /COMBINED_DECLARATION_REASON_MIN_LENGTH\s*=\s*(\d+)/,
    );
    expect(
      m,
      'the api no longer declares COMBINED_DECLARATION_REASON_MIN_LENGTH — the web mirror below ' +
        'has nothing to agree with',
    ).toBeTruthy();
    expect(Number(m![1])).toBe(COMBINED_DECLARATION_REASON_MIN_LENGTH);
  });

  it('and the DATABASE CHECK enforces the same number', () => {
    // 🔴 The third home, and the one that decides: a service more lenient than the constraint
    // behind it does not soften the refusal, it moves it to a 500 with no code and no sentence.
    const sql = readFileSync(MIGRATION, 'utf8');
    const m = sql.match(
      /length\(btrim\("dpoManagerCombinedReason"\)\)\s*>=\s*(\d+)/,
    );
    expect(
      m,
      'the migration no longer puts a length floor on dpoManagerCombinedReason',
    ).toBeTruthy();
    expect(Number(m![1])).toBe(COMBINED_DECLARATION_REASON_MIN_LENGTH);
  });
});

describe('owner decision 180 — the engineer’s three sentences for this flow', () => {
  for (const key of [
    'dpoAssignReasonLabel',
    'dpoAssignReasonHint',
    'dpoAssignReasonRequired',
    'dpoAssignReasonOnRecord',
  ] as const) {
    it(`${key} exists in both languages and names no field`, () => {
      const ar = lookupOptional('AR', key);
      const en = lookupOptional('EN', key);
      expect(ar, `${key} has no Arabic`).toBeTruthy();
      expect(en, `${key} has no English`).toBeTruthy();
      expect(ar).not.toBe(en);
      expect(ar).toMatch(/[؀-ۿ]/);
      // Decision 180 ruling 1: never an id or a field name.
      expect(ar).not.toContain('dpoManagerCombined');
      expect(ar).not.toContain('_');
    });
  }

  it('⚠️ and the HINT does not simply repeat her instruction', () => {
    /*
     * The engineer's superseded argument was that the box becomes wallpaper. A hint reading «write
     * the reason» under a warning that already says «واكتب السبب» would be the first brick of
     * exactly that. This asserts the hint adds something — it names WHO READS IT — rather than
     * echoing her.
     */
    const hint = lookupOptional('AR', 'dpoAssignReasonHint') ?? '';
    expect(hint).not.toContain(ratifiedWarning());
    expect(hint).toContain('المستشار');
  });
});
