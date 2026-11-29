import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { fieldSummaryLine, focusFirstInvalidField } from './field-error';
import { lookupOptional } from './translations';

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════════
 * OWNER DECISION 176 — HER TWO RATIFIED SPANS, RE-SLICED FROM HER OWN PAPER AT TEST TIME.
 *
 * `docs/decision-176-three-answers-after-61.md` is her text, copied byte for byte. Both shipped
 * values are compared against the span inside her own guillemets, so an edit in `translations/`
 * fails BY NAME rather than drifting away from what she approved. ⛔ Her paper is never edited to
 * make a test pass.
 *
 * ## THE SLICE IS SCOPED TO ITS RULINGS ROW
 *
 * Decision 176's rulings table has rows ١, ٢ and ٣, and every slice is scoped to its ROW — located
 * by its leading `| ١ |` cell rather than by position, so a table gaining a row above does not
 * re-point the slices.
 *
 * ## 🔴 AND THE ANCHOR IS HER `**`, NEVER THE FIRST SPAN IN THE ROW — A MEASURED DEFECT
 *
 * The first version of this file took `spans(row(1))[0]`, and the non-vacuity assertion below
 * caught it immediately: **row ١ quotes FOUR spans and the FIRST is the OLD label** — «تاريخ تقديم
 * الخسارة», the phrase this ruling REPLACES, quoted in the question cell. The other two are «تاريخ»
 * and «الخسارة», the shipping words her ruling notes it is composed from. ⟶ So a positional slice
 * pinned the shipped value to the text being removed, and the comparison then failed in the only
 * direction that reads like a defect in the product rather than in the test.
 *
 * ⚠️ AND EXACTLY ONE SPAN PER ROW CARRIES HER BOLD. That is decision 169's lesson — its ruling row
 * quoted five spans and only one was bold — and message 46's rule that an anchor may carry her
 * inner bold. Slicing on `**«…»**` is both at once, and it survives a reflow that would move every
 * positional index. The span counts are asserted too, so a reworded row fails BY NAME.
 *
 * ⚠️ AND MY OWN FIGURE FOR ROW ٢ WAS WRONG BEFORE IT WAS MEASURED: this file first claimed four
 * spans there. It has ONE, which is also bold. Corrected from the paper rather than from memory.
 *
 * ## AND NON-VACUITY COMES FIRST
 *
 * A row number that does not match makes the slice `undefined`, and a key typo makes the shipped
 * value `undefined` — and `undefined === undefined` passes. The recorded failure
 * `provider-standing-words.test.ts` carries. So both sides are asserted non-empty before anything
 * is compared, and the span count per row is asserted too.
 */

const PAPER = join(__dirname, '..', '..', '..', '..', 'docs', 'decision-176-three-answers-after-61.md');
const paper = readFileSync(PAPER, 'utf8');

const EASTERN = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

function eastern(n: number): string {
  return String(n)
    .split('')
    .map((d) => EASTERN[Number(d)])
    .join('');
}

/** Her rulings row `n`, as one line of the table. */
function row(n: number): string {
  const start = paper.indexOf(`\n| ${eastern(n)} | `);
  expect(start, `decision 176 has no rulings row ${eastern(n)}`).toBeGreaterThan(-1);
  const end = paper.indexOf('\n', start + 1);
  return paper.slice(start + 1, end);
}

/** Every `«…»` span in one row, lazily to the next `»`. */
function spans(line: string): string[] {
  return Array.from(line.matchAll(/«(.+?)»/g)).map((m) => m[1]);
}

/**
 * The ONE span in a row that carries her bold — the ratified value.
 *
 * ⛔ Asserted to be exactly one, so a row that gains a second bold span (or loses this one) fails
 * by name instead of this function quietly returning a neighbour.
 */
function ratifiedIn(line: string, rowLabel: string): string {
  const bold = Array.from(line.matchAll(/\*\*«(.+?)»\*\*/g)).map((m) => m[1]);
  expect(bold, `exactly one span in ${rowLabel} carries her bold`).toHaveLength(1);
  return bold[0];
}

describe('owner decision 176 — the two ratified spans', () => {
  it('⛔ AND THE SLICER IS NOT VACUOUS — each row yields the span count it is read for', () => {
    /*
     * The assertion that keeps the two below honest: if her table is reflowed or reworded these
     * counts move and the test says so by name, rather than a slice silently re-pointing at a
     * neighbouring span while the comparison still passes.
     *
     * 🔴 FOUR SPANS IN ROW ١, AND THE FIRST IS THE PHRASE BEING REPLACED. Measured from her paper,
     * and this is the assertion that caught a positional slice pinning the shipped label to the old
     * text. Exactly ONE of the four is bold.
     */
    expect(spans(row(1)), 'row ١ of decision 176').toEqual([
      'تاريخ تقديم الخسارة',
      'تاريخ وقوع الخسارة',
      'تاريخ',
      'الخسارة',
    ]);
    expect(ratifiedIn(row(1), 'row ١')).toBe('تاريخ وقوع الخسارة');

    // Row ٢ quotes ONE span, which is also the bold one. ⚠️ This file first claimed four.
    expect(spans(row(2)), 'row ٢ of decision 176').toEqual(['بعض الخانات تحتاج تصحيحاً.']);
  });

  it('ruling 1 — `claimLossDueDateLabel` is «تاريخ وقوع الخسارة», sliced from her row', () => {
    const ratified = ratifiedIn(row(1), 'row ١');
    const shipped = lookupOptional('AR', 'claimLossDueDateLabel');

    expect(typeof ratified).toBe('string');
    expect(ratified.length).toBeGreaterThan(8);
    expect(typeof shipped).toBe('string');

    expect(shipped).toBe(ratified);
  });

  it('⛔ AND IT NO LONGER SAYS «تاريخ تقديم الخسارة», which named the wrong event', () => {
    /*
     * The NOT-CHANGED direction, pointed the other way. The old label said the date the loss was
     * SUBMITTED over an input whose value is the day it HAPPENED — and the api guards that very
     * field with `@IsNotFutureDate`, whose own words are «it is a record of something that already
     * happened». A presence-only test on the new value would pass against a dictionary that
     * somehow held both.
     */
    expect(lookupOptional('AR', 'claimLossDueDateLabel')).not.toContain('تقديم');
  });

  it('ruling 2 — the summary line is «بعض الخانات تحتاج تصحيحاً.», sliced from her row', () => {
    const quoted = spans(row(2));
    const ratified = ratifiedIn(row(2), 'row ٢');
    const shipped = lookupOptional('AR', 'errSomeFieldsNeedCorrecting');

    expect(typeof ratified).toBe('string');
    expect(ratified.length).toBeGreaterThan(20);
    expect(typeof shipped).toBe('string');

    expect(shipped).toBe(ratified);
    // And it really is in the row rather than the slicer having matched elsewhere.
    expect(quoted).toContain(ratified);
  });

  it('⛔ AND IT IS NOT THE PHRASE FROM HER OWN QUESTION, which differs three ways', () => {
    /*
     * 🔴 THE ASSERTION THAT RECORDS WHY REFUSING TO COMPOSE WAS RIGHT.
     *
     * Message 61 declined to build this line because «في خانات تحتاج تصحيح» appeared inside her
     * QUESTION rather than in the ratified table. Her sentence opens with «بعض», carries the
     * tanween on «تصحيحاً», and ends with a FULL STOP — three differences, in a sentence a broker
     * reads above every form in the product.
     *
     * ⛔ Pinned in the NOT-EQUAL direction, because that is the one that catches the tempting fix:
     * somebody "tidying" the sentence toward her question's phrasing would leave a presence-only
     * test green.
     */
    const shipped = lookupOptional('AR', 'errSomeFieldsNeedCorrecting') as string;
    expect(shipped).not.toBe('في خانات تحتاج تصحيح');
    expect(shipped.startsWith('بعض')).toBe(true);
    expect(shipped).toContain('تصحيحاً');
    expect(shipped.endsWith('.')).toBe(true);
  });

  it('⛔ AND NO FULL STOP IS APPENDED OR REMOVED — the English half ends in one too', () => {
    // The decision-145 lesson: a stop is part of the sentence, not punctuation to normalise.
    expect(lookupOptional('EN', 'errSomeFieldsNeedCorrecting')).toBe('Some fields need correcting.');
  });
});

describe('owner decision 176 ruling 2 — the line appears only above TWO OR MORE wrong fields', () => {
  const t = ((key: string) => `⟦${key}⟧`) as unknown as Parameters<typeof fieldSummaryLine>[1];

  it('no line for zero wrong fields', () => {
    expect(fieldSummaryLine({}, t)).toBeNull();
  });

  it('⛔ NO LINE FOR EXACTLY ONE — the sentence under that field already names it', () => {
    expect(fieldSummaryLine({ premium: 'x' }, t)).toBeNull();
  });

  it('the line for two, and for three', () => {
    expect(fieldSummaryLine({ a: 'x', b: 'y' }, t)).toBe('⟦errSomeFieldsNeedCorrecting⟧');
    expect(fieldSummaryLine({ a: 'x', b: 'y', c: 'z' }, t)).toBe('⟦errSomeFieldsNeedCorrecting⟧');
  });
});

describe('owner decision 176 ruling 2 — focus moves to the FIRST wrong field', () => {
  function build(html: string): HTMLElement {
    const host = document.createElement('div');
    host.innerHTML = html;
    document.body.appendChild(host);
    return host;
  }

  it('focuses the first control marked `aria-invalid="true"` in DOCUMENT order', () => {
    const host = build(`
      <input id="a" aria-invalid="false" />
      <input id="b" aria-invalid="true" />
      <input id="c" aria-invalid="true" />
    `);
    expect(focusFirstInvalidField(host)).toBe(true);
    expect(document.activeElement?.id).toBe('b');
    host.remove();
  });

  it('⛔ AND `aria-invalid="false"` IS NOT A MATCH — React serialises the boolean as that string', () => {
    /*
     * The direction that would silently break everything. `aria-invalid={Boolean(undefined)}`
     * renders `aria-invalid="false"`, which a selector of `[aria-invalid]` would match — focusing
     * the FIRST field of every form on every refusal, correct or not.
     */
    const host = build('<input id="only" aria-invalid="false" />');
    expect(focusFirstInvalidField(host)).toBe(false);
    expect(document.activeElement?.id).not.toBe('only');
    host.remove();
  });

  it('answers false, and throws nothing, when no field is marked at all', () => {
    const host = build('<input id="x" />');
    expect(focusFirstInvalidField(host)).toBe(false);
    host.remove();
  });
});
