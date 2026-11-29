import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  RULES_WITHOUT_THEIR_OWN_SENTENCE,
  SENTENCES_WITH_NO_RULE_YET,
} from './field-error';
import { lookupOptional } from './translations';

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════════
 * EVERY ARABIC ERROR SENTENCE IS RE-SLICED FROM HER OWN PAPER — OWNER DECISION 172.
 *
 * `docs/decision-172-arabic-errors.md` is her ratified text, copied byte for byte. This test reads
 * it from disk and compares each shipped value against the span inside her own guillemets, so a
 * value edited in `translations/errors.ts` fails BY NAME rather than drifting away from what she
 * approved. ⛔ Her paper is never edited to make a test pass.
 *
 * ## THE SLICE IS SCOPED TO ITS ROW, AND THE ROW IS FOUND BY ITS NUMBER
 *
 * Her two tables are numbered ٣–٢٥ (section ب) and ٢٦–٣٦ (section ج), and the sentence sits in the
 * THIRD cell of its row, wrapped in `**«…»**`. Scoping to the row matters: «اختر من القائمة» occurs
 * inside row ٩'s sentence AND as row ٨'s whole sentence, and «{الخانة} لا تزيد على {العدد} حرفاً»
 * (row ٦) differs from row ١٣'s «{الخانة} لا تزيد على {الأعلى}.» only in its token and its unit.
 * A whole-file search for either would find two spans — the recorded hazard from message 54, where
 * one sentence occurred in four places in one paper.
 *
 * ## AND NON-VACUITY COMES FIRST
 *
 * A row number that does not match makes the slice `undefined`, and a key typo makes the shipped
 * value `undefined` — and `undefined === undefined` passes. The recorded failure
 * `provider-standing-words.test.ts` carries. So both sides are asserted to be non-empty strings
 * before anything is compared.
 */

const PAPER = join(__dirname, '..', '..', '..', '..', 'docs', 'decision-172-arabic-errors.md');
const paper = readFileSync(PAPER, 'utf8');

/** Eastern-Arabic numerals, which is how her tables number their rows. */
const EASTERN = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

function eastern(n: number): string {
  return String(n)
    .split('')
    .map((d) => EASTERN[Number(d)])
    .join('');
}

/**
 * The sentence her row `n` ratifies: the span inside `**«…»**` in that row's third cell.
 *
 * The row is located by its leading `| ٣ |` cell rather than by position, so a table that gains a
 * row above this one does not re-point every slice — decision 157's lesson, where a row number
 * alone was not enough and the section had to be named too.
 */
function ratified(n: number): string {
  const rowStart = paper.indexOf(`\n| ${eastern(n)} | `);
  expect(rowStart, `decision 172 has no row ${eastern(n)}`).toBeGreaterThan(-1);
  const rowEnd = paper.indexOf('\n', rowStart + 1);
  const row = paper.slice(rowStart + 1, rowEnd);

  /*
   * ⚠️ LAZY UP TO `»**`, NOT "ANY RUN OF NON-`»`". Row ٣١ is «لا يمكن تنفيذ هذا الإجراء والحالة
   * «{الحالة}».» — her sentence QUOTES its own placeholder in guillemets, so the span contains a
   * `»` that is not its end. A `[^»]*` class stops at the inner one and finds no match at all,
   * which is how the non-vacuity assertion below caught it: the slicer reported ZERO spans on that
   * row rather than a truncated one. ⟶ Matching lazily to the first `»` that is followed by `**`
   * reads the whole sentence, because an inner guillemet is never bold-closed.
   */
  const spans = [...row.matchAll(/\*\*«([\s\S]*?)»\*\*/g)].map((m) => m[1]);
  expect(spans.length, `row ${eastern(n)} carries ${spans.length} bold guillemet spans, expected 1`).toBe(1);

  const span = spans[0];
  expect(span.length, `row ${eastern(n)}'s ratified span is empty`).toBeGreaterThan(0);
  return span;
}

function shipped(key: string): { ar: string; en: string } {
  const ar = lookupOptional('AR', key);
  const en = lookupOptional('EN', key);
  expect(typeof ar, `${key} has no Arabic value`).toBe('string');
  expect(typeof en, `${key} has no English value`).toBe('string');
  expect((ar as string).length, `${key}'s Arabic is empty`).toBeGreaterThan(0);
  expect((en as string).length, `${key}'s English is empty`).toBeGreaterThan(0);
  return { ar: ar as string, en: en as string };
}

/**
 * Her row number → the key that ships it.
 *
 * ⛔ #26 and #32 are ABSENT FROM THIS TABLE, deliberately. Her own «المصدر» column marks both
 * «شغّالة» and names the shipping key — #26 is the `permissionRefusal` template and #32 is
 * `authGenericError` — so neither gets a second home. Both are asserted separately below, in the
 * NOT-COPIED direction, which is the assertion that catches somebody adding a duplicate.
 */
const ROW_TO_KEY: ReadonlyArray<readonly [number, string]> = [
  [3, 'errRequired'],
  [4, 'errInvalidValue'],
  [5, 'errTooShort'],
  [6, 'errTooLong'],
  [7, 'errLengthBetween'],
  [8, 'errChooseFromList'],
  [9, 'errValueNotAvailable'],
  [10, 'errMoneyShape'],
  [11, 'errWholeNumber'],
  [12, 'errBelowMinimum'],
  [13, 'errAboveMaximum'],
  [14, 'errNumberBetween'],
  [15, 'errDigitsOnly'],
  [16, 'errExactDigits'],
  [17, 'errFormat'],
  [18, 'errEmail'],
  [19, 'errDate'],
  [20, 'errPastEventDate'],
  [21, 'errEndBeforeStart'],
  [22, 'errDateOfBirth'],
  [23, 'errChooseAtLeastOne'],
  [24, 'errChooseAtMost'],
  [25, 'errUrl'],
  [27, 'errSelfApproval'],
  [28, 'errRecordGone'],
  [29, 'errChangedMeanwhile'],
  [30, 'errDuplicate'],
  [31, 'errWrongState'],
  [33, 'errNetwork'],
  [34, 'errSessionExpired'],
  [35, 'errNoMarketingConsent'],
  [36, 'errRecommendationRationaleTooShort'],
];

describe('every shipped Arabic error sentence is her ratified span, byte for byte', () => {
  it.each(ROW_TO_KEY)('row %i is `%s`', (row, key) => {
    expect(shipped(key).ar).toBe(ratified(row));
  });

  it('covers 32 of her 34 rows, the other two being the two she marked as already shipping', () => {
    // The denominator, asserted rather than trusted: 34 sentences, #26 and #32 shipping already.
    expect(ROW_TO_KEY).toHaveLength(32);
    const rows = ROW_TO_KEY.map(([row]) => row);
    expect(rows).not.toContain(26);
    expect(rows).not.toContain(32);
    // And the paper really does have rows 3 through 36 with none missing in between.
    for (let n = 3; n <= 36; n += 1) {
      expect(paper, `her paper lost row ${eastern(n)}`).toContain(`| ${eastern(n)} | `);
    }
  });
});

describe('⛔ the two sentences she marked «شغّالة» are NOT copied into the error namespace', () => {
  it('#32 uses the shipping `authGenericError` and her row repeats it exactly', () => {
    /*
     * The one case where a duplicate would be invisible: her row ٣٢ text and `authGenericError` are
     * BYTE-IDENTICAL, so a second key holding the same string would pass any text comparison. What
     * catches it is that the error namespace must not define one.
     */
    expect(shipped('authGenericError').ar).toBe(ratified(32));
    expect(lookupOptional('AR', 'errGeneric')).toBeUndefined();
    expect(lookupOptional('AR', 'errSomethingWentWrong')).toBeUndefined();
  });

  it('#26 uses the shipping `permissionRefusal` template, whose text is NOT her row ٢٦', () => {
    const template = shipped('permissionRefusal');

    /*
     * ⚠️ AND THE TWO TEXTS GENUINELY DIFFER, WHICH IS WHY THIS IS WORTH PINNING. Her row ٢٦ reads
     * «لا يمكنك {الفعل} — اطلب ذلك ممن يدير الصلاحيات في مكتبك.» and the shipping template reads
     * «ليست لديك صلاحية {act} — اطلبها ممن يدير الصلاحيات في مكتبك. ({name})». Her «المصدر» column
     * says «شغّالة (قالب `permissionRefusal`)» — the SOURCE is that template — and message 61 §2
     * item 6 resolves it in as many words: «#26, the existing `permissionRefusal` template».
     *
     * ⛔ SO THE TEMPLATE IS NOT REWORDED TO MATCH HER COLUMN-3 PARAPHRASE. It is cited at 132 call
     * sites across 89 files, it carries the permission NAME her decision 127 put there, and
     * rewording it would be editing ratified text to match a paraphrase of itself.
     */
    expect(template.ar).not.toBe(ratified(26));
    expect(template.ar).toContain('ممن يدير الصلاحيات في مكتبك');
    expect(ratified(26)).toContain('ممن يدير الصلاحيات في مكتبك');
    // And no second permission sentence was minted in the error namespace.
    expect(lookupOptional('AR', 'errNoPermission')).toBeUndefined();
  });

  it('#20 is HER singular, and the shipping dual it came from is unchanged', () => {
    /*
     * Her table marks #20 «شغّالة بصيغة المفرد» and names the source. The shipping text is
     * `empdCorrectNote`, which carries the DUAL — «التاريخان … يكونا» — inside a longer sentence.
     * She wrote the singular out herself, so #20 is hers and takes its own key; and her spelling
     * «سجلّ» carries a shadda the shipping dual's «سجل» does not.
     */
    const note = shipped('empdCorrectNote');
    expect(note.ar).toContain('التاريخان سجل لما وقع فعلاً');
    expect(note.ar).not.toContain(shipped('errPastEventDate').ar);
    expect(shipped('errPastEventDate').ar).toContain('سجلّ');
  });

  it('#27 is HER refusal form, and the shipping table intro it came from is unchanged', () => {
    /*
     * `dutySegIntro` carries «من يسجّل الإجراء لا يمكن أن يكون من يعتمده» — the PRESENT
     * tense, inside a sentence about a sixteen-row table. Hers is «من سجّل», the past, which is what
     * a refusal says, plus a second sentence the intro has no equivalent of.
     */
    const intro = shipped('dutySegIntro');
    expect(intro.ar).toContain('من يسجّل الإجراء لا يمكن أن يكون من يعتمده');
    expect(shipped('errSelfApproval').ar).toContain('من سجّل هذا الإجراء');
    expect(intro.ar).not.toContain(shipped('errSelfApproval').ar);
  });
});

describe('the English halves are the engineer\'s, and they carry HER placeholder tokens', () => {
  it.each(ROW_TO_KEY)('row %i `%s` has an English half that is not the Arabic', (_row, key) => {
    const { ar, en } = shipped(key);
    expect(en).not.toBe(ar);
    // Decision 172's engineer note: «English halves are yours to write». So no Arabic letter may
    // appear in one, EXCEPT inside a placeholder token — which the next test is about.
    expect(en.replace(/\{[^}]*\}/g, '')).not.toMatch(/[؀-ۿ]/);
  });

  it('a sentence with a placeholder uses the SAME token in both languages', () => {
    /*
     * One params object has to serve both halves. English tokens in the English half would make the
     * caller's params depend on the active language, which is a second source of truth for
     * something that must agree with itself.
     */
    for (const [, key] of ROW_TO_KEY) {
      const { ar, en } = shipped(key);
      const tokens = (text: string) => [...text.matchAll(/\{([^}]*)\}/g)].map((m) => m[1]).sort();
      expect(tokens(en), `${key}'s halves use different placeholder tokens`).toEqual(tokens(ar));
    }
  });

  it('⛔ AND NO SENTENCE WRITES A NUMBER IN EASTERN DIGITS', () => {
    // `check:eastern-digits` is a budget-zero gate (decision 146 ruling 1-أ). Her own #36 writes
    // its «10» in Western digits, so her text already agrees with the gate.
    for (const [, key] of ROW_TO_KEY) {
      expect(shipped(key).ar, `${key} carries an Eastern digit`).not.toMatch(/[٠-٩۰-۹]/);
    }
  });
});

describe('the gaps are STATED rather than silent', () => {
  it('every rule without a sentence of its own carries a written reason', () => {
    for (const [rule, reason] of Object.entries(RULES_WITHOUT_THEIR_OWN_SENTENCE)) {
      expect(reason.length, `${rule}'s reason is too short to be one`).toBeGreaterThan(40);
    }
    // The denominator, so a rule added without a reason is visible as a change to this number.
    expect(Object.keys(RULES_WITHOUT_THEIR_OWN_SENTENCE)).toHaveLength(11);
  });

  it('every sentence no rule reaches yet carries a written reason', () => {
    for (const [key, reason] of Object.entries(SENTENCES_WITH_NO_RULE_YET)) {
      expect(reason.length, `${key}'s reason is too short to be one`).toBeGreaterThan(40);
      // ⛔ And the sentence still SHIPS — it is hers, and an unreachable sentence is a build
      // waiting to happen rather than a key to delete.
      expect(typeof lookupOptional('AR', key)).toBe('string');
    }
    expect(Object.keys(SENTENCES_WITH_NO_RULE_YET)).toHaveLength(5);
  });
});
