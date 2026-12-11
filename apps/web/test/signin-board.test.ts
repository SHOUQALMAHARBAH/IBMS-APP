import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { translate } from '../lib/i18n/translations';

/*
 * THE SIGN-IN SCREEN AGAINST ITS OWN APPROVED BOARD — owner decision 195 ruling 1.
 *
 * `docs/design-system/templates/Login.dc.html` is one of the five boards the owner approved, and
 * decision 195 ruling 1 makes it «شكل كل شاشة» for this screen rather than a picture of it. Her
 * instruction in message 70 was «the animated sign-in and MFA enrolment exactly as Login.dc.html».
 *
 * ## ⛔ WHY THE SENTENCE IS SLICED RATHER THAN RETYPED
 *
 * The board's closing line is HERS. Typing it into the dictionary and asserting the typed copy
 * would prove only that two of my own keystrokes agree, which is the defect every ratified-string
 * test in this repository is shaped to avoid: the authority is the file, so the file is read.
 *
 * ## ⚠️ AND THE ONE DEPARTURE IS PINNED AS A DEPARTURE, IN THE DIRECTION THAT CATCHES A REGRESSION
 *
 * A board is a draft, and one of its details loses to a ruling: the code box's placeholder «٦
 * أرقام» writes its digits in EASTERN form, which decision 146 ruling 1-أ forbids in system text
 * and `check:eastern-digits` refuses at a budget of zero. ⟶ The shipped box carries NO placeholder,
 * and it needs none because `authMfaPrompt` says «6 أرقام» one line above it — so a placeholder
 * would also be the same fact twice in one viewport (decision 153 ruling 1). Asserting the board
 * still carries the Eastern form is what keeps somebody from «finishing» the board later and
 * reintroducing both problems at once.
 */
const BOARD = readFileSync(
  join(
    __dirname,
    '..',
    '..',
    '..',
    'docs',
    'design-system',
    'templates',
    'Login.dc.html',
  ),
  'utf8',
);

describe('the sign-in screen carries its board', () => {
  it('the board is the file this test thinks it is', () => {
    /*
     * ⚠️ THE NON-VACUITY FLOOR, AND IT IS NOT DECORATION HERE: every assertion below is a match
     * against this string, so an empty or moved file would make them pass or fail for a reason
     * that has nothing to do with the screen.
     *
     * ⚠️ And the markers are its own CLASS NAMES rather than the word «Login», which my first
     * version used and which is nowhere in the file: the board's title is «تسجيل الدخول — وسيط
     * 360», so the only Latin «Login» is in the FILENAME.
     */
    expect(BOARD.length).toBeGreaterThan(3000);
    expect(BOARD).toContain('class="rise"');
    expect(BOARD).toContain('class="orbit"');
    expect(BOARD).toContain('logo-draw');
  });

  it("the closing line is the board's own, byte for byte", () => {
    const m = /animation-delay: 720ms">([^<]+)<\/p>/.exec(BOARD);
    expect(
      m,
      'the board must still carry its footnote at the 720ms slot',
    ).not.toBeNull();
    const sentence = (m as RegExpExecArray)[1].trim();

    // It is a sentence and not a fragment — a one-word match would satisfy the comparison below.
    expect(sentence.length).toBeGreaterThan(20);
    expect(translate('AR', 'authSignInFootnote')).toBe(sentence);
  });

  it('the English half says the same two things, and is the engineer’s', () => {
    /*
     * ⛔ The Arabic is hers and has no row in `docs/arabic-written-by-engineer.md`. The English is
     * mine, and that register covers Arabic only — which is why this test states the CONTENT
     * instead: who the system is for, and that the act is recorded.
     */
    const en = translate('EN', 'authSignInFootnote');
    expect(en).toMatch(/licensed/i);
    expect(en).toMatch(/recorded/i);
  });

  it('the stagger slots are the board’s five figures', () => {
    for (const ms of ['300ms', '420ms', '520ms', '620ms', '720ms']) {
      expect(BOARD, `the board declares a ${ms} slot`).toContain(
        `animation-delay: ${ms}`,
      );
    }
  });

  it('the two orbit rings are the board’s own durations and directions', () => {
    expect(BOARD).toMatch(/\.orbit\{[^}]*spin 38s linear infinite\}/);
    expect(BOARD).toMatch(/\.orbit2\{[^}]*spin 60s linear infinite reverse\}/);
  });

  it("the board's code placeholder is Eastern-digit, which is why none ships", () => {
    expect(BOARD, 'the board still writes it in Eastern digits').toMatch(
      /placeholder="[٠-٩]/,
    );
  });

  it('the prompt is why the placeholder is not missed, and it writes its 6 in Western digits', () => {
    expect(translate('AR', 'authMfaPrompt')).toContain('6');
    expect(translate('EN', 'authMfaPrompt')).toContain('6');
  });
});
