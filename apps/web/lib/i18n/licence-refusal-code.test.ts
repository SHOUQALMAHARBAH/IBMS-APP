import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  DOMAIN_REFUSAL_SENTENCE,
  RATIFIED_REFUSAL_SENTENCES,
} from './domain-refusal';
import { lookupOptional } from './translations';

/**
 * 🔴 MESSAGE 67-B §3 — THE LICENCE GATE'S FIVE SENTENCES, AND THE ONE THAT IS HERS.
 *
 * ## Why this file exists
 *
 * `apps/web` does not depend on `apps/api`, so nothing in the type system connects a code thrown
 * on the server to the sentence shown on the client. `check:error-sentences` compares the two code
 * LISTS; what it cannot do is read the api's own ratified Arabic and prove the web is carrying it
 * byte for byte. That is what this does — the `email-gap-code.test.ts` pattern.
 *
 * ## 🔴 AND IT GUARDS A SENTENCE THAT HAD SILENTLY STOPPED REACHING ANYBODY
 *
 * `RENEWAL_AWAITING_DECLARATION_REFUSAL_AR` is decision 136(ب)'s own Arabic. The api serves it as
 * the refusal `message` precisely so the person being refused would read it — and message 62, which
 * took the api's prose off every screen, stopped it reaching anyone while every gate stayed green.
 * A ratified string removed from the product by a repair two modules away.
 *
 * ⛔ So the web's copy is SLICED from the api's constant here rather than retyped: a second
 * hand-typed home for her words is free to drift from the first.
 */

const REPO = join(__dirname, '..', '..', '..', '..');
const GATE = join(
  REPO,
  'apps',
  'api',
  'src',
  'modules',
  'compliance-risk',
  'license-gate.service.ts',
);
const CODES = join(
  REPO,
  'apps',
  'api',
  'src',
  'common',
  'domain-refusal-codes.ts',
);

/** Her sentence, read out of the api's own constant. */
function ratifiedSentence(): string {
  const src = readFileSync(GATE, 'utf8');
  const m = /RENEWAL_AWAITING_DECLARATION_REFUSAL_AR =\s*\n?\s*'([^']+)'/.exec(
    src,
  );
  expect(
    m,
    'the api must still declare RENEWAL_AWAITING_DECLARATION_REFUSAL_AR — if it does not, the ' +
      'comparison below would be reading nothing and would pass against anything',
  ).not.toBeNull();
  const sentence = m![1];
  expect(sentence.length).toBeGreaterThan(30);
  return sentence;
}

/**
 * The licence codes the api declares.
 *
 * ⚠️ COMMENTS STRIPPED FIRST. That file EXPLAINS each code in prose above it and quotes code names
 * inside those explanations — the comment-quotes-the-pattern class, which this repo has hit
 * repeatedly, most recently inside the very test written to prove a removal.
 */
function apiLicenceCodes(): string[] {
  const raw = readFileSync(CODES, 'utf8');
  const stripped = raw
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');
  const found = [...stripped.matchAll(/'(LICENCE_[A-Z_]+)'/g)].map((m) => m[1]);
  // NON-VACUITY: a stripper that ate the whole file would yield zero and make every comparison
  // below vacuously true.
  expect(
    found.length,
    'the api must declare some LICENCE_* codes',
  ).toBeGreaterThan(0);
  return [...new Set(found)].sort();
}

/*
 * 🔴 AND THE `LICENCE_` PREFIX IS RESERVED TO THIS FAMILY, WHICH THIS TEST FOUND OUT THE ONE WAY
 * IT COULD — BY REFUSING A BATCH THAT REUSED IT.
 *
 * Message 68 §2 coded 391 refusal groups and four of its first names began `LICENCE_`:
 * `LICENCE_SCOPE_NAME_EXACTLY_ONE_LINE`, `LICENCE_NATURAL_PERSON_ONE_TYPE`,
 * `LICENCE_BOTH_TYPES_NEED_TWO_APPROVED` and `LICENCE_FILING_PROOF_NEEDS_BOTH`. All four are real
 * and all four are about the office's licence SCOPE — which branches it may write, whether a
 * filing proof is complete — raised in `broker-license-scope.service.ts` and
 * `broker-license.service.ts`. ⛔ NONE is a refusal of the licence GATE, which is decision 126
 * criterion 4's five and is what this file is about.
 *
 * ⟶ The four were RENAMED to `BROKER_*`, and the pin was NOT widened. The reason is this test's
 * own second half: it asserts the set EXACTLY, in both directions, so «a sixth licence refusal
 * must fail here until somebody words it». A prefix shared by two families makes that assertion
 * unable to mean anything — it would be satisfied by any five of nine. The prefix is the family.
 */
/*
 * ⚠️ FIVE → SEVEN IN MESSAGE 74 ROW 9b, which is this pin working rather than being relaxed.
 *
 * Art. 21/b carries TWO partial sanctions: (5) by INSURANCE branch, already here, and (6) by
 * GEOGRAPHIC branch, which row 9b built. Each needs the same pair — «you are stopped in this
 * one» and «the request does not say which one» — because the second says the OPPOSITE thing
 * about the office and folding them would tell an office it is suspended when nobody said so.
 *
 * ⛔ THE SET IS STILL EXACT IN BOTH DIRECTIONS, which is the half that matters: «an eighth
 * licence refusal must fail here until somebody words it» is unchanged, and the two new codes
 * arrived WITH their Arabic in the same commit.
 */
const EXPECTED = [
  'LICENCE_BLOCKED_IN_THIS_GEOGRAPHIC_BRANCH',
  'LICENCE_BLOCKED_IN_THIS_INSURANCE_BRANCH',
  'LICENCE_GEOGRAPHIC_BRANCH_UNRESOLVED',
  'LICENCE_INSURANCE_BRANCH_UNRESOLVED',
  'LICENCE_NOT_IN_FORCE',
  'LICENCE_RENEWAL_AWAITING_DECLARATION',
  'LICENCE_SUSPENDED_OR_CANCELLED_BY_CBJ',
] as const;

describe('the licence gate speaks Arabic (message 67-B §3)', () => {
  it('the api declares exactly the seven licence codes the web maps', () => {
    expect(apiLicenceCodes()).toEqual([...EXPECTED]);
    for (const code of EXPECTED) {
      expect(
        DOMAIN_REFUSAL_SENTENCE[code],
        `${code} has no sentence key on the web`,
      ).toBeTruthy();
    }
  });

  it('every one of the five resolves to a real sentence in BOTH languages', () => {
    for (const code of EXPECTED) {
      for (const language of ['AR', 'EN'] as const) {
        const text = lookupOptional(language, DOMAIN_REFUSAL_SENTENCE[code]);
        expect(text, `${code} in ${language}`).toBeTruthy();
        // ⛔ A sentence must not be the generic line in disguise, and must not be a bare token.
        expect((text as string).length).toBeGreaterThan(20);
      }
    }
  });

  it('her decision-136(ب) sentence is carried BYTE FOR BYTE from the api', () => {
    expect(
      lookupOptional(
        'AR',
        DOMAIN_REFUSAL_SENTENCE.LICENCE_RENEWAL_AWAITING_DECLARATION,
      ),
    ).toBe(ratifiedSentence());
  });

  it('and it is declared RATIFIED, so the engineer register cannot claim it', () => {
    expect(RATIFIED_REFUSAL_SENTENCES).toContain(
      'LICENCE_RENEWAL_AWAITING_DECLARATION',
    );
    // ⛔ AND THE OTHER FOUR ARE NOT, because they are the engineer's. A list that claimed all five
    // would make `docs/arabic-written-by-engineer.md` wrong in the direction that hides authorship.
    for (const code of EXPECTED) {
      if (code === 'LICENCE_RENEWAL_AWAITING_DECLARATION') continue;
      expect(RATIFIED_REFUSAL_SENTENCES).not.toContain(code);
    }
  });

  it('the per-branch sentence has the branch slot the api fills, and the others do not', () => {
    const blocked = lookupOptional(
      'AR',
      DOMAIN_REFUSAL_SENTENCE.LICENCE_BLOCKED_IN_THIS_INSURANCE_BRANCH,
    );
    // The api passes `{ branch: <the branch's nameAr> }`, and `translate` fills «{الفرع}».
    expect(blocked).toContain('{الفرع}');
    // ⛔ And a sentence with a slot nothing fills renders its own token at a reader, so the four
    // that take no params must carry none.
    for (const code of [
      'LICENCE_INSURANCE_BRANCH_UNRESOLVED',
      'LICENCE_NOT_IN_FORCE',
      'LICENCE_SUSPENDED_OR_CANCELLED_BY_CBJ',
      'LICENCE_RENEWAL_AWAITING_DECLARATION',
    ] as const) {
      expect(
        lookupOptional('AR', DOMAIN_REFUSAL_SENTENCE[code]),
        `${code} must not carry an unfilled slot`,
      ).not.toMatch(/\{[^}]+\}/);
    }
  });

  it('the two whole-licence sentences differ in WHAT TO DO, which is why they are two codes', () => {
    const fixable = lookupOptional(
      'AR',
      DOMAIN_REFUSAL_SENTENCE.LICENCE_NOT_IN_FORCE,
    ) as string;
    const notFixable = lookupOptional(
      'AR',
      DOMAIN_REFUSAL_SENTENCE.LICENCE_SUSPENDED_OR_CANCELLED_BY_CBJ,
    ) as string;
    expect(fixable).not.toBe(notFixable);
    // The office's own way out is naming the term; the CBJ's decision has none inside the product.
    expect(fixable).toContain('سجّل');
    expect(notFixable).not.toContain('سجّل');
  });

  it('the api still serves her Arabic in `message` too, so the one path that reads it is intact', () => {
    // ⛔ §3 ADDED a code; it did not REPLACE the served sentence. `refusal()` returns her Arabic
    // early and the coded body carries it as `message` — asserted because "add a code" is exactly
    // the change that would tempt someone to drop the string it made redundant on most paths.
    const src = readFileSync(GATE, 'utf8');
    expect(src).toContain('RENEWAL_AWAITING_DECLARATION_REFUSAL_AR');
    expect(src).toMatch(
      /codedRefusal\(\s*\n?\s*'LICENCE_RENEWAL_AWAITING_DECLARATION',\s*\n?\s*refusal\(act, standing\),/,
    );
  });
});
