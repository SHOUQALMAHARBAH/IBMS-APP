import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { lookupOptional } from './translations';

/**
 * 🔴 OWNER DECISION 125, ANSWERED PER SITE BY DECISION 144 §٥ — THE FOUR DASH SITES.
 *
 * ## Why this file exists
 *
 * Decision 125 is «no dash — a word per field, by its screen». A bare «—» in a data cell is
 * not an absence, it is a refusal to say WHICH absence: the reader cannot tell «nothing has
 * happened yet» from «we do not know» from «this does not apply». Decision 144 §٥ names the
 * four places on module 1's screens and gives each its own word.
 *
 * ⛔ NOTHING HERE IS RETYPED. Every expected string is read out of
 * `docs/decision-144-ratified-strings.md` at test time, because a test holding its own copy of
 * her Arabic is a second home for it — free to agree with a dictionary that drifted the same
 * way. This is `decision-152.strings.test.ts`'s pattern.
 *
 * ## And site ٢ is THREE keys, which is her own closing line
 *
 * One `fmt` helper served the three date columns on `/rfqs/[id]` with one dash. §٥ ends
 * «**الموضع ٢ اليوم دالّة واحدة (`fmt`، السطر ٩٠) تخدم الأعمدة الثلاثة بشرطة واحدة.** القرار:
 * كلمة لكل عمود» — a word per column. So the helper TAKES the word now, as a REQUIRED
 * argument: a default would have put the shared dash back behind a parameter, and the next
 * column added would have inherited it silently.
 */

const REPO = join(__dirname, '..', '..', '..', '..');
const PAPER = join(REPO, 'docs', 'decision-144-ratified-strings.md');

/**
 * §٥'s own three-column table, keyed on her site numbers. Scoped to the section between the
 * §٥ and §٦ headings — the file holds five other tables and a positional slice would read
 * whichever one moved.
 */
function ratifiedWords(): Record<string, string> {
  const body = readFileSync(PAPER, 'utf8');
  const after = body.split('## ٥ —');
  expect(
    after,
    'decision 144 must still have a §٥ heading — if it does not, every expectation below ' +
      'would be reading the wrong table',
  ).toHaveLength(2);
  const section = after[1].split('## ٦ —')[0];

  const out: Record<string, string> = {};
  for (const m of section.matchAll(
    /^\|\s*([^|\n]+?)\s*\|\s*([^|\n]+?)\s*\|\s*([^|\n]+?)\s*\|\s*$/gm,
  )) {
    const site = m[1].trim();
    if (site.includes('---') || site === '#') continue;
    out[site] = m[3].trim();
  }

  // NON-VACUITY FIRST. Six rows is the shape; a matcher that read zero would make every
  // `toBe(undefined)` below pass, which is the empty-dictionary defect this repo keeps
  // re-learning.
  expect(Object.keys(out).sort()).toEqual(
    ['١', '٢-أ', '٢-ب', '٢-ج', '٣', '٤'].sort(),
  );
  for (const [site, word] of Object.entries(out)) {
    expect(word.length, `site ${site} must carry a real word`).toBeGreaterThan(2);
    expect(word, `site ${site} must not still be a dash`).not.toBe('—');
  }
  return out;
}

describe('owner decision 144 §٥ — a word instead of the dash', () => {
  it('site ١ — the status picker offers her instruction, not a dash', () => {
    expect(lookupOptional('AR', 'rfqInsurerStatusChoose')).toBe(ratifiedWords()['١']);
  });

  it('site ٢ — the three date columns each carry their OWN word', () => {
    const w = ratifiedWords();
    expect(lookupOptional('AR', 'rfqInsurerNotSentYet')).toBe(w['٢-أ']);
    expect(lookupOptional('AR', 'rfqInsurerNoResponseYet')).toBe(w['٢-ب']);
    expect(lookupOptional('AR', 'rfqInsurerNoAlertSent')).toBe(w['٢-ج']);
  });

  it('and those three words are DIFFERENT from each other, which is the whole ruling', () => {
    const w = ratifiedWords();
    const three = [w['٢-أ'], w['٢-ب'], w['٢-ج']];
    // A helper that printed one shared word for all three would satisfy every assertion
    // above. This is the one that refuses it.
    expect(new Set(three).size).toBe(3);
  });

  it('site ٣ — the machine name says what to type', () => {
    expect(lookupOptional('AR', 'roleMachineNameAwaitingEnglish')).toBe(
      ratifiedWords()['٣'],
    );
  });

  it('site ٤ — the MFA column says the role does not demand it', () => {
    expect(lookupOptional('AR', 'roleMfaNotAlwaysLabel')).toBe(ratifiedWords()['٤']);
  });

  it('site ٤ is the NEGATIVE of the label beside it, and not that label', () => {
    const no = lookupOptional('AR', 'roleMfaNotAlwaysLabel');
    const yes = lookupOptional('AR', 'roleMfaAlwaysLabel');
    expect(yes).toBeTruthy();
    expect(no).not.toBe(yes);
    // NON-VACUOUS: her word for «does not» is the «does» label with a negation in front, so
    // an assertion that merely looked for «المصادقة» would pass against the wrong one.
    expect(no).toContain(yes as string);
  });

  it('every one of the six has an English half, so no reader meets a blank cell', () => {
    for (const key of [
      'rfqInsurerStatusChoose',
      'rfqInsurerNotSentYet',
      'rfqInsurerNoResponseYet',
      'rfqInsurerNoAlertSent',
      'roleMachineNameAwaitingEnglish',
      'roleMfaNotAlwaysLabel',
    ] as const) {
      const en = lookupOptional('EN', key);
      expect(en, `${key} must have an English value`).toBeTruthy();
      expect(en).not.toBe('—');
    }
  });
});

describe('owner decision 144 §٥ — the dashes are GONE from the two screens', () => {
  /**
   * ⚠️ READ AS TEXT, which is the only thing that can say the SITE moved rather than that a
   * key exists. Six keys can be present and correct while the screen still renders `'—'`
   * beside them — that is exactly the state message 67 measured and reported.
   */
  /*
   * ⚠️ THE SECOND PATH MOVED ON 2026-12-11 AND THE PIN MOVED WITH IT, which is the whole reason a
   * length floor sits under the read below. Message 70 §5 merged `/settings/users`,
   * `/settings/roles` and `/settings/duty-segregation` onto one page (her own instruction), so the
   * roles screen's body is `components/admin/RoleAdminScreen.tsx` and the route is a one-line
   * mount. ⟶ The old path still EXISTS and still reads — 770 bytes of it — so without the floor
   * this test would have gone on passing against a file that no longer contains the screen.
   *
   * 🔴 That floor was written for exactly this and it fired: «expected 770 to be greater than
   * 1000». A text-reading test whose file can be replaced by a stub is a test that silently stops
   * testing, and the only thing standing between the two is a non-vacuity assertion.
   */
  const SCREENS = [
    join(REPO, 'apps', 'web', 'app', '(app)', 'rfqs', '[id]', 'page.tsx'),
    join(REPO, 'apps', 'web', 'components', 'admin', 'RoleAdminScreen.tsx'),
  ];

  it('neither screen holds a literal dash placeholder any more', () => {
    for (const file of SCREENS) {
      const src = readFileSync(file, 'utf8');
      expect(src.length, `${file} must be readable`).toBeGreaterThan(1000);
      const placeholders = src.match(/['"`]—['"`]|>—</g) ?? [];
      expect(
        placeholders,
        `${file} still renders a bare dash where decision 144 §٥ names a word`,
      ).toHaveLength(0);
    }
  });

  it('`fmt` takes its empty word as a REQUIRED third argument', () => {
    const src = readFileSync(SCREENS[0], 'utf8');
    // The signature, not a call: a default parameter (`whenEmpty = '—'`) would re-create the
    // shared dash behind a parameter and every other assertion here would still pass.
    expect(src).toMatch(
      /function fmt\(\s*value: string \| null,\s*language: Language,\s*whenEmpty: string,?\s*\)/,
    );
    expect(src).not.toMatch(/whenEmpty: string = /);
    expect(src).not.toMatch(/whenEmpty = /);
  });

  it('and all three of its callers pass a DIFFERENT key', () => {
    const src = readFileSync(SCREENS[0], 'utf8');
    /*
     * ⚠️ THE TRAILING COMMA AND THE WHITESPACE ARE LOAD-BEARING IN THIS PATTERN — THIRD
     * INSTANCE OF PRETTIER'S WRAPPING DEFEATING A MATCHER OF OURS.
     *
     * It was `t\('([A-Za-z]+)'\)\)`, which requires the closing paren to touch. Message 70 §5 put
     * `/rfqs/[id]`'s table two indentation levels deeper (the screen wears `RecordPage` and the
     * table sits inside a pane), prettier re-wrapped all three calls across five lines each WITH
     * a trailing comma, and this read **0 of 3** on code that is exactly right. The two recorded
     * siblings are `dbCheckConstraint` (message 68) and the four-line `.slice(` the date gate
     * could not see (message 70 §5).
     *
     * ⛔ THE CLAIM IS UNCHANGED: three callers, three DIFFERENT keys — which is decision 144 §٥'s
     * own «كلمة لكل عمود», and one `fmt` serving three date columns with ONE dash is the
     * defect it closed.
     */
    const keys = [...src.matchAll(/fmt\([^)]*?t\('([A-Za-z]+)'\)\s*,?\s*\)/g)].map(
      (m) => m[1],
    );
    expect(keys).toHaveLength(3);
    expect(new Set(keys).size).toBe(3);
  });
});
