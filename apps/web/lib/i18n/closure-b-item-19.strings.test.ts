import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { lookupOptional } from './translations';

/**
 * 🔴 CLOSURE B ITEM 19 (OWNER DECISION 190 RULING 2) — «لا يوجد عملاء» ⟵ «لا يوجد عملاء مسندون
 * إليك».
 *
 * ## Why this file exists
 *
 * Her wording lives in `docs/closure-b-41-items-text.md`, which decision 190 ruling 3 put in the
 * repository for exactly this reason — «فلا يضيع نصّ بند مرّة أخرى». ⛔ So the expected string is
 * READ FROM THAT FILE at test time rather than retyped: a test holding its own copy of her Arabic
 * is a second home for it, free to agree with a dictionary that drifted the same way.
 *
 * ## And the defect was a FALSE CLAIM, not a vague one
 *
 * `/customers` rendered one empty state for every reader. Without `customer.all-owners.read` the
 * api forces `ownerUserId` to the caller's own id — the screen's own comment says so — so a sales
 * officer in an office of nine hundred customers, none of them theirs, was told «there are no
 * customers yet»: a claim about the OFFICE, made to somebody shown a slice of it.
 */

const REPO = join(__dirname, '..', '..', '..', '..');
const LIST = join(REPO, 'docs', 'closure-b-41-items-text.md');
const SCREEN = join(REPO, 'apps', 'web', 'app', '(app)', 'customers', 'page.tsx');

/** Item 19's own row, and only its REPLACEMENT half — the text after «⟵». */
function ratifiedSentence(): string {
  const body = readFileSync(LIST, 'utf8');
  const m = /^19\. «لا يوجد عملاء» لمدير المكتب ⟵ «([^»]+)»\.$/m.exec(body);
  expect(
    m,
    'item 19 must still be in her list in that shape — if it is not, the comparison below ' +
      'would be reading nothing and would pass against anything',
  ).not.toBeNull();
  const sentence = m![1];
  expect(sentence.length).toBeGreaterThan(10);
  return sentence;
}

describe('closure B item 19 — the empty state says WHOSE list is empty', () => {
  it('carries her sentence, byte for byte', () => {
    expect(lookupOptional('AR', 'customersNoneAssignedToYou')).toBe(
      ratifiedSentence(),
    );
  });

  it('and the OFFICE-WIDE sentence is kept, because it is true for a different reader', () => {
    // ⛔ Not replaced. For a holder of `customer.all-owners.read` the list really is the office's,
    // so «بعد» is accurate and the new sentence would be the false one.
    expect(lookupOptional('AR', 'customersNoneYet')).toBe('لا يوجد عملاء بعد.');
    expect(lookupOptional('AR', 'customersNoneAssignedToYou')).not.toBe(
      lookupOptional('AR', 'customersNoneYet'),
    );
  });

  it('both have an English half, so neither reader meets a blank', () => {
    for (const key of ['customersNoneYet', 'customersNoneAssignedToYou'] as const) {
      expect(lookupOptional('EN', key), key).toBeTruthy();
    }
  });

  /**
   * ⚠️ READ AS TEXT, because that is the only thing that can say the SITE moved. The key can be
   * present and correct while the screen still renders the office-wide sentence to everybody —
   * which is precisely the state message 67 measured.
   */
  it('the screen chooses between them on the all-owners code, and on nothing else', () => {
    const src = readFileSync(SCREEN, 'utf8');
    expect(src.length).toBeGreaterThan(1000);
    expect(src).toContain('customersNoneAssignedToYou');
    // The branch is on `canFilterByOwner`, the single answer the screen already derives from
    // `customer.all-owners.read`. A second `hasPermission` call for the same code would be a
    // second answer to one question.
    expect(src).toMatch(
      /canFilterByOwner[\s\S]{0,120}customersNoneYet[\s\S]{0,120}customersNoneAssignedToYou/,
    );
    // ⚠️ COMMENTS STRIPPED FIRST. This screen EXPLAINS the all-owners rule twice in prose, so a
    // raw count over the source reads 3 and the first version of this assertion failed on its own
    // documentation — the comment-quotes-the-pattern class, which this repo keeps re-learning.
    const code = src
      .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*/g, '');
    expect(code.length, 'the stripper must not have eaten the file').toBeGreaterThan(1000);
    expect(
      (code.match(/customer\.all-owners\.read/g) ?? []).length,
      'the code should be READ once and the answer reused',
    ).toBe(1);
  });
});
