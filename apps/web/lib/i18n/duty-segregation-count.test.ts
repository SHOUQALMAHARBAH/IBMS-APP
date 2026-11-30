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
 * ⛔ THE ⛔ BELOW STILL STANDS, AND IS WHY THIS COUNT DID NOT MOVE: the registry is NOT
 * de-duplicated. They are two different acts with two different escape columns, and collapsing
 * them would let a declared combined REVIEW excuse a self-APPROVAL. What ruling 4 changed is the
 * DISPLAY, so the sentence still says «ستّ عشرة» and this file still measures sixteen.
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
 * 🔴 THE PAPER MOVED, AND THE REASON IS THE WHOLE POINT OF THIS FILE.
 *
 * It read decision 157's table د, which ratified «ستّ عشرة عملية» for sixteen pairs. Decision
 * 180 ruling 5 ratifies the seventeenth's word, so THAT is the paper the sentence must now agree
 * with. Leaving the old one would have made this test green against a figure she has superseded.
 */
const PAPER = join(
  REPO,
  'docs',
  'decision-180-engineer-writes-arabic-big-batches.md',
);

/** The number of pairs the api registers, parsed from the file that declares them. */
function registeredPairCount(): number {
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
  return [...body.matchAll(/^\s{4}entityType: '/gm)].length;
}

/**
 * The phrase decision 180 ruling 5 ratified for the sentence, SLICED from its own row.
 *
 * ⚠️ ANCHORED ON THE RULING NUMBER AND ON HER GUILLEMETS, never on a position. That row quotes
 * TWO spans — the count phrase and «وضع علامة أُرسل», which is ١٦٧/١١'s button — so the
 * count is identified by CONTAINING «عملية» rather than by being the first of them. Decision
 * 169's lesson: a row's span list grows, and an index silently re-points.
 */
function ratifiedCountPhrase(): string {
  const body = readFileSync(PAPER, 'utf8');
  const rows = body
    .split('\n')
    .filter((line) => line.startsWith('| ٥ |'));
  expect(rows, 'decision 180 must carry exactly one ruling 5 row').toHaveLength(
    1,
  );
  const spans = [...rows[0].matchAll(/\u00ab([^\u00bb]*)\u00bb/g)].map(
    (m) => m[1],
  );
  // Non-vacuity: a reflow that dropped the guillemets would otherwise leave this returning
  // undefined, and `toContain(undefined)` is not the failure anybody would read correctly.
  expect(
    spans.length,
    'ruling 5 quotes no span in guillemets any more',
  ).toBeGreaterThan(0);
  const counts = spans.filter((x) => x.includes('عملية'));
  expect(
    counts,
    'ruling 5 must quote exactly one span naming «عملية» — the count phrase',
  ).toHaveLength(1);
  return counts[0];
}

describe('owner decision 157 ruling 11 — the sentence counts the table', () => {
  it('the registry holds exactly the seventeen pairs her word names', () => {
    expect(
      registeredPairCount(),
      'MAKER_CHECKER_REGISTRY has changed size. `dutySegIntro` states the count in WORDS, and a ' +
        'number word is the owner\'s to give — it cannot be computed here. Ask her for the new ' +
        'word (decision 157 ruling 11; decision 180 ruling 5 is the last one she gave), then ' +
        'move this figure with it.',
    ).toBe(17);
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
  });

  it('the parse is not vacuous — it finds rows, and comments are not rows', () => {
    // A matcher that found nothing would make the first test fail rather than pass, but a
    // matcher that found the SAME wrong thing in a comment would not. This pins both ends.
    const raw = readFileSync(REGISTRY, 'utf8');
    expect(raw).toContain('entityType');
    expect(registeredPairCount()).toBeGreaterThan(0);
  });

  it('⛔ the two NeedsAssessment rows are still two rows, as she ruled', () => {
    // «عيب معلوم قبلته الإدارة» — review and approval are different acts that happen to share a
    // checker permission. De-duplicating them would make the sentence right for the wrong reason.
    const source = readFileSync(REGISTRY, 'utf8');
    const needs = [...source.matchAll(/entityType: 'NeedsAssessment'/g)];
    expect(needs).toHaveLength(2);
  });
});
