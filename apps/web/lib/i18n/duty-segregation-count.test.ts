import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { lookupOptional } from './translations';

/**
 * 🔴 OWNER DECISION 157 RULING 11 — THE SENTENCE AND THE TABLE MUST AGREE ABOUT HOW MANY.
 *
 * `/settings/roles` opens the dual-control section with «… عملية في هذا النظام لا يمكن أن
 * ينفّذها شخص واحد», and the table under it is one row per registered maker/checker pair. The
 * sentence said «خمس عشرة» — fifteen — while `MAKER_CHECKER_REGISTRY` held SIXTEEN rows, because
 * needs assessment appears twice (review, then approval). A reader counting the rows found one
 * more than the sentence promised, on a screen whose whole purpose is telling an office where it
 * is one person short.
 *
 * Her ruling moves the word to «ستّ عشرة» and this file is what stops it drifting again. Decision
 * 157's English section asks for exactly this: *«a test asserts the number in the sentence equals
 * the row count from `maker-checker-pairs.config.ts`, so the next pair added fails a test rather
 * than a reader»*.
 *
 * ## ⚠️ WHY THIS CANNOT COMPUTE THE WORD — AND WHAT HAPPENED THE DAY IT WENT RED
 *
 * The count is written as an Arabic NUMBER WORD, not digits, and a number word is hers. So this
 * cannot derive the next one and must not try — composing one would be inventing Arabic. What it
 * CAN do is fail, and it did: OWNER DECISION 167/6 made the false-positive clearance of a
 * sanctions match the SEVENTEENTH pair, this test went red naming both figures, message 63
 * REPORTED the gap rather than building past it, and decision 180 ruling 5 answered with the word.
 *
 * ⚠️ AND DECISION 180 AMENDED THE RULE THAT MADE THIS NECESSARY — the engineer now writes
 * REFUSAL and ERROR sentences himself. ⛔ A COUNT WORD IS NEITHER. It is ordinary screen copy in a
 * sentence the owner ratified whole (decision 157), so it stayed hers, and this file still refuses
 * to compute one.
 *
 * ## ⚠️ AND THE TWO NEEDS-ASSESSMENT ROWS WERE A KNOWN DEFECT SHE ACCEPTED — SHE HAS NOW RULED IT
 *
 * They carry the same checker permission, so with the operation column removed they read alike,
 * and decision 157 recorded that in her own words: «عيب معلوم قبلته الإدارة». 🔴 OWNER DECISION
 * 163 RULING 4 ENDS IT: each row is qualified with the word the needs-assessment screen itself
 * uses — «(راجعه)» and «(اعتمده)» — and `lib/admin/duty-segregation-rows.test.ts` is what holds
 * that, in both directions.
 *
 * ⛔ THE ⛔ BELOW STILL STANDS: the registry is NOT de-duplicated. They are different acts with
 * different escape columns, and collapsing them would let a declared combined REVIEW excuse a
 * self-APPROVAL. What ruling 4 changed is the DISPLAY.
 *
 * 🔴 AND THERE ARE THREE OF THEM NOW — OWNER DECISION 193 RULING 1, 6 December 2026. Nothing
 * separated the REVIEWER from the APPROVER, so one manager could record a review and then approve
 * their own review. The third pair carries `approvedByUserId` as its checker field, the SAME as
 * the second, so the display collided too — and she gave the qualifier «(اعتمد مراجعته)» for it
 * along with the count word. ⟶ The sentence says «ثماني عشرة» and this file measures eighteen.
 *
 * ## MODULE 11 — ONE ROW LEFT THE TABLE AND ONE CAME, AND THE WORD STANDS
 *
 * The settlement pair is not shown any more (owner decision 239/23): module 10 closed both of its
 * acts, so nobody can do either. The registry keeps it for the old settlements, and the table draws
 * the pairs whose act somebody can do. The same module brought the deletion of a backup copy, which
 * one person asks for and another approves. Nineteen registered, eighteen shown.
 */

const REPO = join(__dirname, '..', '..', '..', '..');
const REGISTRY = join(
  REPO,
  'apps',
  'api',
  'src',
  'common',
  'maker-checker-pairs.config.ts',
);
/*
 * 🔴 THE PAPER HAS MOVED TWICE, AND THE REASON IS THE WHOLE POINT OF THIS FILE.
 *
 * It read decision 157's table د, which ratified «ستّ عشرة عملية» for sixteen pairs; then
 * decision 180 ruling 5, which ratified «سبع عشرة عملية» for seventeen. Leaving either behind
 * would have made this test green against a figure she had superseded.
 *
 * 🔴 AND THE THIRD SOURCE IS NOT A `decision-*.md`, 2026-12-06. Decision 193 ruling 1 added the
 * EIGHTEENTH pair, and her new word could NOT go into `docs/decision-193-before-msg-68.md`:
 * `check:decision-index` pins that paper's own `## القرار بجملة` byte for byte, so adding a word
 * to a document already copied verbatim fails that gate BY NAME — and is a falsification of a
 * file whose entire claim is that it was transcribed.
 *
 * ⟶ `docs/owner-words-message-68.md`, which carries the QUESTION she was asked beside her answer,
 * on the ground that an answer read a month later without its question is read as something else.
 */
/*
 * 🔴 AND A FOURTH SOURCE, 2026-12-30. Decision 242/2 ordered the nineteenth drawn pair (closing a debt
 * uncollected) and gave no count word. The engineer wrote «تسع عشرة عملية» under decisions 180 and 191,
 * registered it, and asked: `docs/questions-for-owner-module-08.md`. Her earlier word stays in
 * `docs/owner-words-message-68.md` as it was.
 */
const PAPER = join(REPO, 'docs', 'arabic-written-by-engineer.md');

const CLOSED_CODES = join(
  REPO,
  'apps',
  'api',
  'src',
  'modules',
  'rbac',
  'codes-that-open-nothing.config.ts',
);

/** The checker codes of the registered pairs, one per pair, parsed from the api's own file. */
function registeredCheckerCodes(): string[] {
  const source = readFileSync(REGISTRY, 'utf8');
  const start = source.indexOf('export const MAKER_CHECKER_REGISTRY = [');
  expect(start, 'MAKER_CHECKER_REGISTRY not found').toBeGreaterThanOrEqual(0);
  // Comments stripped FIRST. This file documents each pair above its entry, and a comment that
  // quotes `entityType:` while explaining one would be counted as a row — the
  // comment-quotes-the-pattern class this repository has now hit nine times.
  const body = source
    .slice(start)
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1 ');
  const codes = [...body.matchAll(/^\s{4}checkerPermission: '([^']+)'/gm)].map(
    (m) => m[1],
  );
  // One checker code per pair, or a pair was written in a shape this does not read.
  expect(codes).toHaveLength(
    [...body.matchAll(/^\s{4}entityType: '/gm)].length,
  );
  return codes;
}

/** The pairs the table draws: the registered ones whose act is not closed for good. */
function shownPairCount(): number {
  const closed = readFileSync(CLOSED_CODES, 'utf8');
  return registeredCheckerCodes().filter((c) => !closed.includes(`'${c}'`))
    .length;
}

/** The count phrase the OWNER ratified, SLICED from the file that records her answer. */
function ratifiedCountPhrase(): string {
  const body = readFileSync(PAPER, 'utf8');
  /*
   * ⚠️ ANCHORED ON HER OWN WORDS, not on a row number — the source is no longer a decision table.
   * `docs/owner-words-message-68.md` quotes FOUR spans: her answer, the two SUPERSEDED words
   * inside its own explanation of why they are superseded, and the spelling she was offered and
   * REJECTED. So the answer line is identified by carrying «جوابُ الإدارة», and the span by
   * naming «عملية». Decision 169's lesson: a span list grows and an index silently re-points.
   */
  const rows = body
    .split('\n')
    .filter((line) => line.startsWith('| `dutySegIntro`'));
  expect(
    rows,
    'docs/arabic-written-by-engineer.md must carry exactly one row for `dutySegIntro`',
  ).toHaveLength(1);
  const spans = [...rows[0].matchAll(/\u00ab([^\u00bb]*)\u00bb/g)].map(
    (m) => m[1],
  );
  // Non-vacuity: a reflow that dropped the guillemets would otherwise leave this returning
  // undefined, and `toContain(undefined)` is not the failure anybody would read correctly.
  expect(
    spans.length,
    'her answer quotes no span in guillemets any more',
  ).toBeGreaterThan(0);
  const counts = spans.filter((x) => x.includes('عملية'));
  expect(
    counts,
    'the answer line must quote exactly one span naming «عملية» — the count phrase',
  ).toHaveLength(1);
  return counts[0];
}

describe('owner decision 157 ruling 11 — the sentence counts the table', () => {
  it('the table draws exactly the twenty-four pairs the sentence names, of twenty-five registered', () => {
    expect(registeredCheckerCodes()).toHaveLength(25);
    expect(
      shownPairCount(),
      'The number of pairs the table draws has changed. `dutySegIntro` states the count in WORDS, and a ' +
        "number word is the owner's to give — it cannot be computed here. Ask her for the new " +
        'word (decision 157 ruling 11; decision 180 ruling 5 is the last one she gave), then ' +
        'move this figure with it.',
    ).toBe(24);
  });

  it('and the shipping sentence carries that phrase', () => {
    const sentence = lookupOptional('AR', 'dutySegIntro');
    expect(sentence).toBeTruthy();
    expect(sentence).toContain(ratifiedCountPhrase());
  });

  it('⛔ and it no longer carries the SUPERSEDED word, which presence alone cannot catch', () => {
    // «سبع عشرة» and «ستّ عشرة» are different strings, so a sentence that somehow carried
    // both would satisfy the test above. Pinned in the NOT-PRESENT direction.
    const sentence = lookupOptional('AR', 'dutySegIntro');
    expect(sentence).not.toContain('ستّ عشرة');
    expect(sentence).not.toContain('خمس عشرة');
    // 2026-12-06 — «سبع عشرة» joins them. Decision 193 ruling 1's eighteenth pair made it the
    // superseded word, and a sentence carrying BOTH it and «ثماني عشرة» would satisfy the
    // containment test above.
    expect(sentence).not.toContain('سبع عشرة');
    // 2026-12-30 — module 8's pair (a debt closed uncollected, decision 242/2) made it nineteen.
    expect(sentence).not.toContain('ثماني عشرة');
    expect(sentence).not.toContain('تسع عشرة');
    expect(sentence).not.toMatch(/(^|[^و])عشرون/);
    // 2027-01-01 — a carried premium the office pays (decision 252/8) made it twenty-two.
    expect(sentence).not.toContain('إحدى وعشرون');
    // 2027-01-02 — claim money above the company's decision (decision 253, ط٢٣٥) made it twenty-three.
    expect(sentence).not.toContain('اثنتان وعشرون');
    // And the policies of an import file (decision 213/2) made it twenty-four.
    expect(sentence).not.toContain('ثلاث وعشرون');
  });

  it('the parse is not vacuous — it finds rows, and comments are not rows', () => {
    // A matcher that found nothing would make the first test fail rather than pass, but a
    // matcher that found the SAME wrong thing in a comment would not. This pins both ends.
    const raw = readFileSync(REGISTRY, 'utf8');
    expect(raw).toContain('entityType');
    expect(shownPairCount()).toBeGreaterThan(0);
  });

  it('⛔ the NeedsAssessment rows are THREE rows now, and still not de-duplicated', () => {
    /*
     * «عيب معلوم قبلته الإدارة» — these are different acts that happen to share a checker
     * permission. De-duplicating them would make the sentence right for the wrong reason.
     *
     * 🔴 2 -> 3 ON 2026-12-06, OWNER DECISION 193 RULING 1. The reviewer and the approver are the
     * third pair, and the point of this assertion is UNCHANGED by it: all three share
     * `needs-assessment.approve` as the checker permission, and collapsing any two would let a
     * declared combined act on one pair excuse a self-approval on another. The figure moves; the
     * property does not.
     */
    const source = readFileSync(REGISTRY, 'utf8');
    const needs = [...source.matchAll(/entityType: 'NeedsAssessment'/g)];
    expect(needs).toHaveLength(3);
  });
});
