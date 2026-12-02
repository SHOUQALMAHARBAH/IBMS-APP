import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  DOMAIN_REFUSAL_CODES,
  DOMAIN_REFUSAL_SENTENCE,
} from '../lib/i18n/domain-refusal';
import { translate } from '../lib/i18n/translations';

/**
 * THE TWO MIRRORED REFUSAL-CODE LISTS AGREE — AND 🔴 UNTIL MESSAGE 66 §4 NOTHING CHECKED THAT.
 *
 * ## What happened, which is the only reason this file exists
 *
 * `apps/web/lib/i18n/domain-refusal.ts` carries a copy of the api's `DOMAIN_REFUSAL_CODES`,
 * because `apps/web` does not depend on `apps/api` and there is no shared package. Its comment
 * said, in as many words, *«`domain-refusal-codes.test.ts` compares the two lists at test time»*.
 *
 * **There was no such file anywhere in the repository.** The mirror had been unchecked since
 * decision 168's five codes landed in message 64 — a comment asserting a guard that does not
 * exist, which is the most expensive kind of false statement in this tree because it stops the
 * next reader looking.
 *
 * ⚠️ AND IT WAS LUCKY RATHER THAN TRUE. Measured when it was found: **42 codes on the api, 36
 * here**, and the six missing were exactly the six message 66 had just added upstream (§3's two
 * exclusion refusals and §7's four transfer refusals). So nothing had silently drifted — and
 * nothing would have told anybody if it had.
 *
 * ## Why a drift does not fail loudly on its own
 *
 * A code the api sends and the web does not know falls through `refusalSentence` to the generic
 * «حدث خطأ ما» — the exact defect message 62 spent a whole section removing from 123 screens. It
 * renders, it is grammatical, and it says nothing. ⟶ There is no stack trace and no red test; the
 * reader simply loses the reason, which is what decision 180 ruling 1 is about.
 *
 * ⚠️ THE api's FILE IS READ AS TEXT, not imported: this runs in the web workspace, whose
 * `tsconfig` does not reach `apps/api/src`. That is what
 * `insurance-company-directory-code.test.ts` and `email-gap-code.test.ts` already do, and the
 * matcher below is ASSERTED NON-VACUOUS — a regex that matched nothing would otherwise report
 * perfect agreement between two empty lists, which is the recorded empty-dictionary defect.
 */
const API_FILE = join(
  __dirname,
  '..',
  '..',
  'api',
  'src',
  'common',
  'domain-refusal-codes.ts',
);

function apiCodes(): string[] {
  const src = readFileSync(API_FILE, 'utf8');
  /*
   * ⚠️ `[\s\S]` RATHER THAN THE `s` FLAG. `next build` typechecks this file against the web
   * workspace's own target, which predates `es2018`, and refused the flag BY NAME: «TS1501: This
   * regular expression flag is only available when targeting 'es2018' or later». ⚠️ `vitest`
   * compiled it happily, so the test passed and the BUILD failed — the same split message 60
   * recorded in the other direction.
   *
   * ⛔ The target was NOT raised to suit one regex: the character class is the identical match,
   * and a compilation target is a property of every file in the workspace.
   */
  const block = /export const DOMAIN_REFUSAL_CODES = \[([\s\S]*?)\n\] as const;/.exec(
    src,
  );
  expect(block, 'the api DOMAIN_REFUSAL_CODES block was not found — the matcher is stale').not.toBeNull();

  /*
   * ⛔ COMMENTS ARE STRIPPED FIRST. This file's own declarations QUOTE codes inside their
   * explanations (*«⛔ The short-reason case is NOT here»* names one), and a matcher that read
   * those would report codes the api does not actually declare. **The comment-quotes-the-pattern
   * class, nineteenth instance** — and this time it would have made the gate over-report rather
   * than under-report, which is the safe direction and still wrong.
   */
  const body = (block as RegExpExecArray)[1]
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');
  /* `exec` in a loop rather than `matchAll`, for the same target reason as the flag above. */
  const found: string[] = [];
  const code = /'([A-Z0-9_]+)'/g;
  let m: RegExpExecArray | null;
  while ((m = code.exec(body)) !== null) found.push(m[1]);
  return found;
}

describe('the api and the web agree on every domain refusal code', () => {
  it('⚠️ reads a plausible number from both sides before comparing them', () => {
    // A diff is only a diff when both sides were read. Message 65 §2's token gate reported 114
    // missing values over two empty dictionaries, and its lesson is this assertion.
    expect(apiCodes().length).toBeGreaterThan(30);
    expect(DOMAIN_REFUSAL_CODES.length).toBeGreaterThan(30);
  });

  it('🔴 every code the api can SEND has a sentence here', () => {
    // The direction that costs a reader their reason: an unknown code falls through to the
    // generic «حدث خطأ ما».
    const missing = apiCodes().filter(
      (c) => !(DOMAIN_REFUSAL_CODES as readonly string[]).includes(c),
    );
    expect(
      missing,
      'these codes reach a screen with no sentence, so the reader gets «حدث خطأ ما» — add each to apps/web/lib/i18n/domain-refusal.ts with its sentence',
    ).toEqual([]);
  });

  it('⚠️ and every code here is one the api can actually send', () => {
    // The other direction, which costs nothing at runtime and is still worth failing on: a
    // sentence for a code nothing sends is dead copy that a reader of this file will trust.
    const api = apiCodes();
    const orphaned = DOMAIN_REFUSAL_CODES.filter((c) => !api.includes(c));
    expect(
      orphaned,
      'these have a sentence but nothing sends them — the api removed the code, or it was never there',
    ).toEqual([]);
  });

  it('⛔ and the two lists are the SAME SET, which neither direction alone proves', () => {
    expect([...DOMAIN_REFUSAL_CODES].sort()).toEqual(apiCodes().sort());
  });

  it('every sentence key resolves in BOTH languages, so no code renders a blank', () => {
    /*
     * `DOMAIN_REFUSAL_SENTENCE` is a TOTAL `Record`, so the compiler already refuses a code with
     * no KEY. What it cannot see is a key with no VALUE in one language — which renders empty,
     * and which is the blank cell decision 148 is about.
     */
    for (const code of DOMAIN_REFUSAL_CODES) {
      const key = DOMAIN_REFUSAL_SENTENCE[code];
      for (const lang of ['AR', 'EN'] as const) {
        /*
         * ⚠️ THROUGH `translate`, NOT THE RAW DICTIONARY. `translations` is module-private and the
         * resolver is the thing a screen actually calls — so this asserts what a reader gets
         * rather than what a map happens to hold. A key missing from one language resolves to
         * `undefined`, which renders as an empty line.
         */
        const value = translate(lang, key);
        expect(value, `${code} -> ${key} is missing in ${lang}`).toBeTruthy();
        expect(
          (value ?? '').trim().length,
          `${code} -> ${key} is blank in ${lang}`,
        ).toBeGreaterThan(0);
      }
    }
  });
});
