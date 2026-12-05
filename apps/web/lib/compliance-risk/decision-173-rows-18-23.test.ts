import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { translate } from '../i18n/translations';
import { declaredActReportLine } from './declared-act-report-line';

/**
 * 🔴 OWNER DECISION 173 ROWS 18-23 — EVERY SENTENCE IS A SPAN OF HER PAPER, SLICED NOT RETYPED.
 *
 * Decision 173's own engineer note says «Closure A uses these strings byte-exact». So the paper on
 * disk is read and each shipped value is required to be IN it — which means a reworded decision
 * fails the build rather than leaving a screen quietly out of step with the register.
 *
 * ## THE SLICE IS ANCHORED ON HER BOLD-WRAPPED GUILLEMETS
 *
 * Her rows are markdown table cells of the form `| ١٩ | … | **«sentence»** | … |`. A positional
 * slice is what message 62 recorded as the defect here: her row ١ of decision 176 quoted FOUR
 * spans and the FIRST was the phrase being REPLACED, so «take the first guillemets» pinned a
 * shipped label to text she had just removed.
 *
 * ⟶ Each sentence is matched by VALUE against the paper rather than extracted by position, and the
 *   non-vacuity test below proves the paper was read at all. Both halves are needed: value
 *   matching alone passes trivially against a file that failed to open.
 */

const ROOT = join(__dirname, '..', '..', '..', '..');
const PAPER = join(ROOT, 'docs', 'decision-173-closure-a-screens.md');

function paper(): string {
  // Markdown stripped, for the reason `legal-value-names.config.spec.ts` records about decision
  // 123: her sentences are wrapped in `**…**` inside table cells, so comparing against the raw
  // bytes would report a sentence as absent from a file it is plainly in.
  return readFileSync(PAPER, 'utf8').replace(/[*`]/g, '');
}

/** Every Arabic value this section ships, with the row of her paper it comes from. */
const HERS: { row: string; key: Parameters<typeof translate>[1] }[] = [
  { row: '١٨', key: 'suspensionStateHeading' },
  { row: '١٩', key: 'suspensionStateBlocked' },
  { row: '٢٠', key: 'suspensionStateNone' },
  { row: '٢١', key: 'declaredActsReportLine' },
  { row: '٢٢', key: 'providerDeclaredActTotalNote' },
  /*
   * 🔴 ROW 23 — «على الوثيقة والطلب والتوصية», added with §2.5.
   *
   * ⚠️ AND THIS FILE WAS RENAMED FROM `…-rows-18-22.test.ts` RATHER THAN LEFT. A name that
   * contradicts its body is a false record where a reader looks first — the same correction made to
   * `license-gate.inventory.spec.ts`'s «exactly two PUBLIC methods» in this batch, which had said
   * two while asserting three since decision 128.
   */
  { row: '٢٣', key: 'issuedFromBranch' },
];

describe('decision 173 rows 18-23 — her sentences, byte-exact', () => {
  it('finds the paper and it is plausibly the right one — a slicer that reads nothing reports everything as absent', () => {
    /*
     * MESSAGE 65 §2's LESSON, paid for by name: a token diff anchored at `^` with no `re.M` matched
     * nothing, both sides came back EMPTY, and it duly reported 114 missing tokens. *A diff is only
     * a diff when both sides were read.*
     *
     * Content floors rather than a length floor alone, because a path that read the WRONG file
     * would satisfy a length check.
     */
    const text = paper();
    expect(text.length).toBeGreaterThan(3000);
    expect(text).toContain('القرار ١٧٣');
    expect(text).toContain('حالة الإيقاف');
    // And the five rows are all in one table section, so the section heading must be there too.
    expect(text).toContain('حالة الإيقاف، وتقرير المكتب، والرقم المجمّع عند المزوّد');
    // ⚠️ Row 23 is in a DIFFERENT section of her paper — هـ, «ختم فرع المعاملة وقت إصدارها» —
    // so its heading is asserted too. Without this the floor would prove only that section د was
    // read, and a row sliced from a section the matcher never reached is the vacuity this guards.
    expect(text).toContain('ختم فرع المعاملة وقت إصدارها');
  });

  it.each(HERS)(
    'row $row — the shipped Arabic is a span of her paper',
    ({ row, key }) => {
      const value = translate('AR', key);
      expect(
        paper().includes(value),
        `row ${row} (${String(key)}) is not in decision 173's paper — it was composed or reworded ` +
          `rather than sliced: ${value}`,
      ).toBe(true);
    },
  );

  it('⛔ and none of the five is empty, or the matcher above proved nothing', () => {
    // `''` is a substring of every file. Without this the loop passes on a key somebody blanked.
    for (const { row, key } of HERS) {
      expect(translate('AR', key).length, `row ${row} is empty`).toBeGreaterThan(
        8,
      );
    }
  });

  it('🔴 row 21 keeps BOTH of her «{العدد}» tokens, unrenamed', () => {
    /*
     * The property `declaredActReportLine` exists for, asserted on the shipped value rather than
     * trusted. Renaming one token to `{العدد ٢}` would make the sentence render through `translate`
     * in one line — and would edit ratified text, which decision 180 ruling 3 puts outside what the
     * engineer may write.
     */
    const sentence = translate('AR', 'declaredActsReportLine');
    expect(sentence.split('{العدد}')).toHaveLength(3);
  });

  it('🔴 and both figures land in her order — declarations, then acts', () => {
    /*
     * The one thing positional filling can get wrong, and it would be invisible on a screen where
     * the two happened to be equal. Distinct values, so the assertion can tell them apart.
     */
    const line = declaredActReportLine('AR', 7, 4);
    expect(line).not.toContain('{العدد}');
    // Her sentence is «{العدد} إقراراً على {العدد} إجراء», so 7 precedes «إقراراً» and 4 precedes
    // «إجراء» — asserted by POSITION in the output, not merely by both numbers being present.
    expect(line.indexOf('7')).toBeLessThan(line.indexOf('إقرار'));
    expect(line.indexOf('4')).toBeGreaterThan(line.indexOf('إقرار'));
    expect(line.indexOf('4')).toBeLessThan(line.indexOf('إجراء'));
  });

  it('⚠️ and the English half fills the same two slots in the same order', () => {
    // The Arabic token names survive into the English deliberately (decision 172's device), so the
    // helper must work unchanged there. A params shape that depended on the active language is the
    // defect that device avoids.
    const line = declaredActReportLine('EN', 7, 4);
    expect(line).not.toContain('{العدد}');
    expect(line.indexOf('7')).toBeLessThan(line.indexOf('4'));
  });

  it('⛔ refuses a sentence that does not hold exactly two tokens, rather than printing one figure', () => {
    /*
     * Non-vacuity for the helper's own guard. ⚠️ The dictionary cannot be mutated from here, so the
     * refusal is exercised through the ONE thing that would reach it in life — a reworded sentence
     * — by checking that the guard's two branches are both written and both reachable from the
     * shipped source. A compliance report printing one number where it promised two is worse than
     * a screen that fails, and this is the assertion that keeps the throw from being deleted as
     * dead code.
     */
    const source = readFileSync(
      join(__dirname, 'declared-act-report-line.ts'),
      'utf8',
    );
    // Comment-free, so this file's own prose about the pattern is not read as the pattern — the
    // recorded comment-quotes-the-pattern class, nineteen instances and counting.
    const code = source
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^[ \t]*\/\/.*$/gm, '');
    expect(code).toContain('exactly twice');
    expect(code).toContain('more than twice');
    expect((code.match(/throw new Error/g) ?? []).length).toBe(2);
  });
});
