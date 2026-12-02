import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { lookupOptional } from './translations';

/**
 * 🔴 OWNER DECISION 173 — THE CLOSURE-A SCREENS' WORDS, RE-SLICED FROM HER PAPER.
 *
 * Her paper is six tables of «وين · الجملة المقترحة · المصدر», numbered 1–29 across them, and
 * message 67 builds two of the six screens from rows 1–12 plus the two notification sentences.
 *
 * ## ⛔ NOTHING HERE IS RETYPED
 *
 * Every expected string is read out of `docs/decision-173-closure-a-screens.md` AT TEST TIME. A
 * test holding its own copy of her Arabic is a second home for it, free to agree with a dictionary
 * that drifted the same way — which is how a hand-spelled anchor drifted by one shadda on
 * 2026-11-17 and reported zero occurrences of a span plainly in the file.
 *
 * ## ⚠️ AND THE SLICE IS ON HER GUILLEMETS, NOT ON THE WHOLE CELL
 *
 * Her «الجملة المقترحة» column wraps each string in `**«…»**` and sometimes carries a trailing
 * gloss in the same cell — row 17 ends «— مثلاً «قيام مكتب ناصر للتأمينات»», and row 11 carries
 * TWO strings in one cell («لم يُعبَّأ بعد» and «عبّئه الآن»). So the slicer takes every
 * guillemet-delimited span in the cell and the test names which one it wants by INDEX.
 *
 * 🔴 THAT INDEXING IS THE ONE RISK, and message 62 paid for it: her decision 176 row ١ quoted FOUR
 * spans and the FIRST was the phrase the ruling REMOVED, so a positional slice pinned the shipped
 * label to the old text. ⟶ Every expectation below is therefore asserted to be NON-EMPTY and to
 * MATCH A DICTIONARY VALUE, and the cell's full span list is asserted to have the length this test
 * expects — so a reworded cell fails loudly instead of silently cutting the wrong half.
 */

const REPO = join(__dirname, '..', '..', '..', '..');
const PAPER = join(REPO, 'docs', 'decision-173-closure-a-screens.md');
const DECISION_123 = join(
  REPO,
  'docs',
  'decision-123-office-supplies-value-system-attributes-it.md',
);

/**
 * Every guillemet-delimited span in the «الجملة المقترحة» cell of one numbered row.
 *
 * ⚠️ FOUR CELLS — `| # | وين | الجملة المقترحة | المصدر |`. The length is part of the filter and
 * not incidental: the paper also carries a two-cell «الأحكام»-style line and a three-option
 * question list, and keying on the number alone would pick whichever came first.
 *
 * ⚠️ AND THE NUMBERS ARE EASTERN ARABIC DIGITS in her tables, which is why the argument is a
 * string rather than a number: `١٧` is not `17` to any matcher, and converting would be one more
 * place for the mapping to be wrong.
 */
function ratifiedSpans(number: string): string[] {
  const body = readFileSync(PAPER, 'utf8');
  expect(
    body.length,
    'decision 173 read as implausibly short — the slicer is reading the wrong file, and every ' +
      'assertion below would then pass over an empty set',
  ).toBeGreaterThan(3000);

  const rows = [...body.matchAll(/^\|([^\n]*)\|\s*$/gm)]
    .map((m) => m[1].split('|').map((c) => c.trim()))
    .filter((cells) => cells.length === 4 && cells[0] === number);
  expect(
    rows,
    `decision 173 must carry exactly one four-cell row numbered ${number} — if it does not, the ` +
      'comparison below is reading the wrong table and would pass against anything',
  ).toHaveLength(1);

  /*
   * LAZY TO THE CLOSING GUILLEMET, and that matters: message 61 recorded that a `[^»]*` class
   * finds ZERO spans on a row that quotes its own placeholder in guillemets, and her rows 5, 6
   * and 19 all carry `{…}` slots inside the quoted sentence.
   */
  const spans = [...rows[0][2].matchAll(/«(.+?)»/g)].map((m) => m[1]);
  expect(
    spans.length,
    `row ${number} carries no guillemet-delimited string — her column shape changed`,
  ).toBeGreaterThan(0);
  return spans;
}

/**
 * The dictionary's value for a key, in Arabic. `lookupOptional` so a missing key is `undefined`
 * rather than a throw — a missing key must fail the ASSERTION that names it, not the whole file.
 *
 * ⚠️ `undefined` AND NOT `null`, AND `next build` IS WHAT SAID SO: the first version declared
 * `string | null` and the build refused with «TS2322 — Type 'string | undefined' is not assignable
 * to type 'string | null'».
 *
 * 🔴 AND THE FIRST EXPLANATION WRITTEN HERE WAS FALSE, which is worth more than the fix. It said
 * the web tsconfig's `tsc` and `next build` «do not type-check the same file set» — a tidy story,
 * and checkable: `apps/web/tsconfig.json` includes every `.ts` and `.tsx` under the workspace and
 * excludes `node_modules` alone, so test files ARE in `tsc`'s set and the two tools see the same
 * files.
 *
 * ⚠️ AND WRITING THAT CORRECTION BROKE THE FILE, which is its own small lesson: the first draft
 * quoted the tsconfig glob literally, and a glob containing a star-slash CLOSES a block comment.
 * `tsc` answered with five parse errors on the line after it, none of which mentioned a comment.
 *
 * ⟶ The real cause is plainer and is mine: I never ran `tsc` after writing this file. Every
 *   earlier typecheck in the batch predated it, so a green `tsc` was green about a different tree.
 *   ⛔ Message 66 §22 is a DIFFERENT fact (a regex flag `vitest` compiled and the build refused),
 *   and reaching for it here was a reader's own measurement replaced by a remembered one — which
 *   is the class this repository keeps recording: a comment asserting a mechanism nobody checked.
 */
function ar(key: string): string | undefined {
  return lookupOptional('AR', key as never);
}

describe('owner decision 173 §أ — the provider screen (rows 1-4)', () => {
  it('row 1 — the screen title is «الأرقام القانونية», byte for byte', () => {
    const [title] = ratifiedSpans('١');
    expect(title).toBe('الأرقام القانونية');
    expect(ar('legalValuesHeading')).toBe(title);
    /*
     * AND THE NAV ENTRY CARRIES THE SAME WORDS. A nav label that differs from the heading it leads
     * to is two names for one screen — the defect decision 153 ruling 1 removed from the
     * opportunity card, in the place a reader meets it first.
     */
    expect(ar('navProviderLegalValues')).toBe(title);
  });

  it('row 2 — all five column headings, and the count is asserted', () => {
    const spans = ratifiedSpans('٢');
    /*
     * ⚠️ FIVE, ASSERTED. Her cell lists them separated by «·» inside one pair of guillemets per
     * heading, so a sixth column added to her table — or one removed — changes this length before
     * it changes any single expectation. Without it a reworded cell could drop a heading and every
     * surviving comparison would still pass.
     */
    expect(spans).toHaveLength(5);
    expect(ar('legalValuesColFigure')).toBe(spans[0]);
    expect(ar('legalValuesColArticle')).toBe(spans[1]);
    expect(ar('legalValuesColPage')).toBe(spans[2]);
    expect(ar('legalValuesColEffectiveFrom')).toBe(spans[3]);
    expect(ar('legalValuesColEffectiveTo')).toBe(spans[4]);
  });

  it('row 3 — both buttons', () => {
    const spans = ratifiedSpans('٣');
    expect(spans).toHaveLength(2);
    expect(ar('legalValuesAdd')).toBe(spans[0]);
    expect(ar('legalValuesCorrect')).toBe(spans[1]);
  });

  it('row 4 — the correction mark, with her slots turned into placeholders and nothing else', () => {
    const [mark] = ratifiedSpans('٤');
    /*
     * ⚠️ HER SLOTS ARE ARABIC AND BECOME ENGLISH PLACEHOLDER NAMES, which is the ONE
     * transformation this comparison permits — exactly as `notifNewPermissionSentence` treats
     * decision 133's. Everything outside the braces must be hers, byte for byte.
     *
     * ⛔ So the comparison is made by substituting her slot names back in, rather than by
     * stripping both sides: a strip would let a reworded sentence pass as long as its slots
     * matched.
     */
    const shipped = ar('legalValuesCorrectedMark');
    expect(shipped).not.toBeUndefined();
    const rehydrated = (shipped as string)
      .replace('{date}', '{التاريخ}')
      .replace('{name}', '{الاسم}');
    expect(rehydrated).toBe(mark);
  });
});

describe('owner decision 173 §ب — the office screen (rows 7-12)', () => {
  it('row 7 — the screen title is «أرقام يقرّرها مكتبك»', () => {
    const [title] = ratifiedSpans('٧');
    expect(title).toBe('أرقام يقرّرها مكتبك');
    expect(ar('officeValuesHeading')).toBe(title);
    expect(ar('navOfficeLegalValues')).toBe(title);
  });

  it('row 8 — the paragraph under it, which her own source column marks «شغّالة»', () => {
    const [para] = ratifiedSpans('٨');
    expect(ar('officeValuesIntro')).toBe(para);
  });

  it('row 10 — the reminder heading', () => {
    const [heading] = ratifiedSpans('١٠');
    expect(heading).toBe('على مكتبك أن يقرّر هذه بنفسه');
    expect(ar('officeValuesReminderHeading')).toBe(heading);
  });

  it('row 11 — the empty mark AND its button, both from one cell', () => {
    const spans = ratifiedSpans('١١');
    expect(spans).toHaveLength(2);
    expect(ar('officeValuesNotFilled')).toBe(spans[0]);
    expect(ar('officeValuesFillNow')).toBe(spans[1]);
  });

  it('row 12 — the small line beneath, which is why the screen blocks nothing', () => {
    const [note] = ratifiedSpans('١٢');
    expect(ar('officeValuesReminderNote')).toBe(note);
  });

  it('🔴 row 9 — the three figure names come from decision 123, and NOT from this paper', () => {
    /*
     * Her row 9 is an INSTRUCTION rather than a string: «أسماء الأرقام الثلاثة **تُؤخَذ بحرفها من
     * ورقة القرار ١٢٣** (العمولة · المسؤولية المهنية · قائمة العقود محدَّدة المنافع)، **ولا
     * يُركَّب اسم جديد**».
     *
     * ⟶ So the three names are sliced from THAT paper, and the parenthetical here is her shorthand
     *   for which three — ⛔ not the names themselves. A test that pinned the dictionary to «العمولة»
     *   would be pinning it to an abbreviation, which is the «واقف»-versus-«راكد» mistake: a
     *   paper's gloss is not its ruling.
     */
    const paper = readFileSync(DECISION_123, 'utf8').replace(/[*`]/g, '');
    expect(paper.length).toBeGreaterThan(2000);

    for (const key of [
      'officeValueCommission',
      'officeValueProfessionalIndemnity',
      'officeValueDefinedBenefit',
    ]) {
      const name = ar(key);
      expect(name, `${key} has no Arabic value`).not.toBeUndefined();
      expect(
        paper.includes(name as string),
        `${key} is not a span of decision 123's paper — it was composed rather than sliced: ${name}`,
      ).toBe(true);
    }

    /*
     * AND THE api's OWN COPY AGREES, which is the cross-workspace half. Both files mirror the
     * catalogue because neither workspace can import it; `legal-value-names.config.spec.ts` checks
     * the api side against the same paper, and this asserts the web's three are the same three
     * STRINGS rather than merely also valid slices of it.
     */
    const apiConfig = readFileSync(
      join(REPO, 'apps', 'api', 'src', 'modules', 'compliance-risk', 'legal-value-names.config.ts'),
      'utf8',
    );
    for (const key of [
      'officeValueCommission',
      'officeValueProfessionalIndemnity',
      'officeValueDefinedBenefit',
    ]) {
      expect(
        apiConfig.includes(ar(key) as string),
        `the api's LEGAL_VALUE_NAME_AR does not carry the same string as ${key} — the two mirrors ` +
          'of decision 123 have drifted from each other',
      ).toBe(true);
    }
  });
});

describe('owner decision 173 §أ — the two notification sentences (rows 5 and 6)', () => {
  it('row 5 — a figure that CHANGED, with all five of her slots', () => {
    const [sentence] = ratifiedSpans('٥');
    const shipped = ar('notifLegalValueChangedSentence');
    expect(shipped).not.toBeUndefined();
    const rehydrated = (shipped as string)
      .replace('{name}', '{اسم الرقم}')
      .replace('{newValue}', '{الجديد}')
      .replace('{oldValue}', '{القديم}')
      .replace('{date}', '{التاريخ}')
      .replace('{article}', '{المادة}')
      .replace('{page}', '{الصفحة}');
    expect(rehydrated).toBe(sentence);
  });

  it('row 6 — a figure that was CORRECTED, which names no predecessor', () => {
    const [sentence] = ratifiedSpans('٦');
    const shipped = ar('notifLegalValueCorrectedSentence');
    expect(shipped).not.toBeUndefined();
    const rehydrated = (shipped as string)
      .replace('{name}', '{اسم الرقم}')
      .replace('{value}', '{القيمة}')
      .replace('{date}', '{التاريخ}');
    expect(rehydrated).toBe(sentence);
  });

  it('⛔ and row 6 does NOT name what the figure replaced, which is why there are two sentences', () => {
    /*
     * The property, asserted rather than left to the two comparisons above: a corrected figure was
     * never the law for one minute, so «بدل {القديم}» has nothing true to put in it. Collapsing
     * her two sentences into one with an optional clause would make the product assert there used
     * to be a figure nobody ever owed — the same false statement migration `20270102100000` keeps
     * `correctedAt` separate from `effectiveTo` to avoid.
     */
    const corrected = ar('notifLegalValueCorrectedSentence') as string;
    expect(corrected).not.toContain('{oldValue}');
    expect(corrected).not.toContain('بدل');
    // And the CHANGED one does, or the contrast above is vacuous.
    expect(ar('notifLegalValueChangedSentence')).toContain('بدل');
  });

  it('the bell label is the opening clause of her row 5, so the two cannot drift', () => {
    const [sentence] = ratifiedSpans('٥');
    const label = ar('notifLegalValueChanged') as string;
    expect(label).toBe('تغيّر رقم في التعليمات');
    expect(
      sentence.startsWith(label),
      "the bell's label is no longer the opening of the sentence it expands into",
    ).toBe(true);
  });
});
