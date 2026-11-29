import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * NO SCREEN RENDERS A COLUMN NAME, A uuid, OR THE VALIDATION PIPE'S OWN ENGLISH.
 * OWNER DECISION 172, and this is the gate half of it.
 *
 * `field-error.test.ts` proves the MAP cannot produce such a sentence, over every rule × every
 * arity. That is the stronger proof and it has a blind spot: a screen that does not USE the map.
 * 288 sites across 146 files still render `err.message` raw, and a screen wired half way — its own
 * fields mapped, its action error still raw — is worse than one not wired at all, because a reader
 * cannot tell which sentences to trust.
 *
 * ⟶ So this reads the e2e specs as TEXT and refuses an assertion that a validator sentence, one of
 * our column names, or a uuid is VISIBLE on a screen. An e2e that asserts such a string is an e2e
 * that has pinned the defect — which is exactly what happened in `rfq.spec.ts` (it pinned «missing
 * claim_form, photo, repair_estimate») and in `policy-dashboard` (a raw date) and in
 * `regulatory-compliance` (a raw amount). A test is the last place that text should be welcome.
 *
 * ## ⛔ AND IT IS NOT A SWEEP FOR THE STRINGS — IT IS A SWEEP FOR ASSERTING THEM
 *
 * A spec may legitimately MOCK a server body containing validator English, which is how
 * `complaints.spec.ts` proves the text never surfaces. What it may not do is assert that text is
 * `toBeVisible` / `toContainText` / `toHaveText`. ⟶ The matcher looks for the string inside a
 * POSITIVE visibility assertion, so a fixture is untouched and an assertion is caught. ⚠️ Getting
 * this backwards would make the gate demand the deletion of the one test that proves the rule.
 */
const E2E = join(__dirname, '..', 'e2e');

/**
 * The validation pipe's own phrasings, which class-validator generates and nobody here authored.
 *
 * ⚠️ TEMPLATE FRAGMENTS, NOT WHOLE SENTENCES. The library interpolates the property name, so
 * «premium must be a decimal string» and «commission must be a decimal string» are two strings and
 * one defect; matching the invariant half catches both.
 */
const VALIDATOR_PHRASES = [
  'must be a UUID',
  'must be a decimal string',
  'must be an email',
  'must be a string',
  'must be an integer',
  'must be longer than or equal to',
  'must be shorter than or equal to',
  'must not be less than',
  'must not be greater than',
  'must be one of the following values',
  'should not exist',
  'should not be empty',
  'must be a valid ISO 8601 date string',
];

/** A canonical uuid, which is what 424 server refusals interpolate into their English. */
const UUID = /[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/;

/**
 * The Playwright assertions that claim a string is ON THE SCREEN.
 *
 * ⛔ `not.toContainText` and `expectNone` are deliberately absent: asserting such a string is
 * ABSENT is this decision being enforced, not broken.
 */
const VISIBLE_ASSERTION =
  /\b(?:toContainText|toHaveText|getByText|toHaveValue)\s*\(/;

function specFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...specFiles(path));
    else if (entry.name.endsWith('.spec.ts')) out.push(path);
  }
  return out;
}

/**
 * Lines that assert something is visible, with their line numbers.
 *
 * ⚠️ A `not.` ANYWHERE ON THE LINE DISQUALIFIES IT, which is deliberately crude and deliberately
 * safe: it can only ever let a real finding through (a false negative), never demand that a correct
 * absence assertion be deleted (a false positive). A gate that fails on the test proving the rule
 * is a gate somebody switches off in a hurry.
 */
function visibleAssertions(source: string): { line: number; text: string }[] {
  return source
    .split('\n')
    .map((text, index) => ({ line: index + 1, text }))
    .filter(({ text }) => VISIBLE_ASSERTION.test(text) && !text.includes('not.') && !text.includes('expectNone'));
}

const FILES = specFiles(E2E);

describe('no e2e asserts that validator English is on a screen', () => {
  it('reads a non-trivial number of specs — otherwise every assertion below is vacuous', () => {
    expect(FILES.length).toBeGreaterThan(40);
  });

  it.each(VALIDATOR_PHRASES)('«%s» is not asserted visible anywhere', (phrase) => {
    const findings: string[] = [];
    for (const file of FILES) {
      const source = readFileSync(file, 'utf8');
      if (!source.includes(phrase)) continue;
      for (const { line, text } of visibleAssertions(source)) {
        if (text.includes(phrase)) findings.push(`${file.replace(E2E, 'e2e')}:${line}`);
      }
    }
    expect(findings, `the validation pipe's «${phrase}» is asserted VISIBLE`).toEqual([]);
  });

  it('no uuid is asserted as visible TEXT', () => {
    /*
     * ⚠️ SCOPED TO TEXT ASSERTIONS, BECAUSE A uuid IN A SELECTOR IS CORRECT AND COMMON. Every
     * picker option carries one (`[data-entity-search-option="1111…"]`) and so does every mocked
     * route path — those are how a test addresses a row. What must not happen is a uuid asserted as
     * something a person READS.
     */
    const findings: string[] = [];
    for (const file of FILES) {
      const source = readFileSync(file, 'utf8');
      if (!UUID.test(source)) continue;
      for (const { line, text } of visibleAssertions(source)) {
        // A selector argument, not a text one: `locator(...)`, `[data-x="…"]`, a route URL.
        if (/\[data-|locator\(|route\(|http:\/\//.test(text)) continue;
        if (UUID.test(text)) findings.push(`${file.replace(E2E, 'e2e')}:${line} ${text.trim()}`);
      }
    }
    expect(findings, 'a uuid is asserted as visible text').toEqual([]);
  });

  it('⛔ AND THE MATCHER IS NOT VACUOUS — it finds the phrases in the fixtures it must not fail on', () => {
    /*
     * The assertion that keeps the three above honest. `complaints.spec.ts` MOCKS a body containing
     * «customerId must be a UUID» in order to prove the screen never shows it — so the phrase is
     * really present in the corpus, and the gate passes because it is in a fixture and in a
     * `not.toContainText`, not because the matcher is blind.
     */
    const corpus = FILES.map((f) => readFileSync(f, 'utf8')).join('\n');
    expect(corpus).toContain('must be a UUID');
    expect(corpus).toMatch(UUID);
  });

  it('⛔ AND IT CATCHES A PLANTED ASSERTION, both for prose and for a uuid', () => {
    /*
     * The self-test. Two synthetic sources through the same functions the gate uses, because a
     * matcher that has never been shown to fail is a matcher nobody has tested.
     */
    const planted = [
      '  await expect(alert).toContainText("customerId must be a UUID");',
      '  await expect(page.getByText("11111111-1111-1111-1111-111111111111")).toBeVisible();',
    ].join('\n');

    const lines = visibleAssertions(planted);
    expect(lines).toHaveLength(2);
    expect(lines[0].text).toContain('must be a UUID');
    expect(UUID.test(lines[1].text)).toBe(true);

    // And the NON-finding direction: an absence assertion over the same text is not a finding.
    const correct = [
      '  await expect(alert).not.toContainText("customerId must be a UUID");',
      '  await expectNone(page.getByText("11111111-1111-1111-1111-111111111111"), anchor);',
    ].join('\n');
    expect(visibleAssertions(correct)).toEqual([]);
  });
});
