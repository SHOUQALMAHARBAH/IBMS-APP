import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════════
 * THE TWO `ValidationPipe` REGISTRATIONS SAY THE SAME THING — OWNER DECISION 172.
 *
 * `main.ts` configures the pipe for the running api and `test/utils/test-app.ts` mirrors it for
 * every api e2e, deliberately: its own header says it mirrors bootstrap. So a pipe option added to
 * one and not the other produces a whole class of green that means nothing — 40-odd e2e specs
 * asserting a refusal body no browser ever receives, or the reverse.
 *
 * ⚠️ AND THAT IS NOT HYPOTHETICAL FOR THIS BATCH. `exceptionFactory` is what puts the rule codes on
 * the wire. On `main.ts` alone, the api e2e would keep seeing the stock body and every assertion
 * about `fields` would have to be written against a shape the tests could not produce. On
 * `test-app.ts` alone, the e2e would pass and the product would ship the English.
 *
 * ## WHY THIS READS SOURCE TEXT RATHER THAN BOOTING TWO APPS
 *
 * `ValidationPipe` keeps its options private, so there is nothing to compare on a constructed
 * instance. Booting the real `main.ts` needs a database and a port. ⟶ The two option blocks are
 * read as TEXT and compared, which is also the only form that catches an option added to one file
 * in a commit that never runs the other.
 *
 * ## ⛔ AND IT ASSERTS ITS OWN PREMISE
 *
 * A matcher that found no pipe in either file would pass by vacuity and read exactly like two files
 * in agreement. So the extraction is asserted to have found a non-empty block in each, and to have
 * found `exceptionFactory` in both — the option this batch adds, which is what a future reader will
 * be checking when they come here.
 */

const API_SRC = join(__dirname, '..');
const API_ROOT = join(API_SRC, '..');

function readPipeOptions(
  path: string,
  label: string,
): { raw: string; options: string[] } {
  const source = readFileSync(path, 'utf8');
  const start = source.indexOf('new ValidationPipe({');
  expect(
    start,
    `${label} declares no ValidationPipe — this guard would be vacuous`,
  ).toBeGreaterThan(-1);

  // The options object ends at the first `})` that closes it. Nested braces do not occur in either
  // block today; a nested object would show up as a missing closing brace and fail loudly below.
  const end = source.indexOf('}),', start);
  expect(
    end,
    `${label}'s ValidationPipe block is not closed where expected`,
  ).toBeGreaterThan(start);

  const raw = source.slice(start, end);

  /*
   * The option NAMES only. Comments are stripped first, because both blocks now carry a block
   * comment explaining the factory and one of them quotes the option name inside it — which is the
   * comment-quotes-the-pattern shape this repo keeps finding, here in the guard written to compare
   * the two. Newlines are kept so the two line counts stay comparable.
   */
  const withoutComments = raw
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ' '))
    /*
     * ⚠️ BOTH CALLBACK PARAMETERS ARE ANNOTATED. `String.prototype.replace` types its replacer as
     * `(substring: string, ...args: any[])`, so an un-annotated capture group is an `any` and every
     * read off it is an `@typescript-eslint/no-unsafe-member-access` error. The rule is right: the
     * group is only a `string` because the pattern says so, and writing it down is the assertion.
     */
    .replace(
      /(^|[^:])\/\/[^\n]*/g,
      (match: string, lead: string) =>
        lead + ' '.repeat(Math.max(0, match.length - lead.length)),
    );

  const options = [...withoutComments.matchAll(/^\s*([A-Za-z][A-Za-z0-9]*):/gm)]
    .map((m) => m[1])
    .sort();
  expect(
    options.length,
    `${label}: no options parsed out of the pipe block`,
  ).toBeGreaterThan(0);
  return { raw, options };
}

describe('the two ValidationPipe registrations do not diverge', () => {
  const bootstrap = readPipeOptions(join(API_SRC, 'main.ts'), 'main.ts');
  const testApp = readPipeOptions(
    join(API_ROOT, 'test', 'utils', 'test-app.ts'),
    'test-app.ts',
  );

  it('configures the SAME option names in both places', () => {
    expect(testApp.options).toEqual(bootstrap.options);
  });

  it('⛔ AND BOTH CARRY `exceptionFactory` — the option decision 172 depends on', () => {
    /*
     * Named rather than left to the set comparison above, because that comparison is satisfied by
     * the factory being absent from BOTH — which is the state before this batch and is exactly the
     * regression a later reader would introduce by "simplifying" one of the two files.
     */
    expect(bootstrap.options).toContain('exceptionFactory');
    expect(testApp.options).toContain('exceptionFactory');
  });

  it('⛔ AND BOTH STILL WHITELIST, WHICH IS A SECURITY OPTION AND NOT A STYLE ONE', () => {
    // `whitelist` strips undeclared properties and `forbidNonWhitelisted` refuses them. A DTO is
    // the only thing standing between a request body and a Prisma write; these two are why.
    for (const { options } of [bootstrap, testApp]) {
      expect(options).toContain('whitelist');
      expect(options).toContain('forbidNonWhitelisted');
      expect(options).toContain('transform');
    }
  });

  it('names the same factory function in both, not merely some factory', () => {
    // Two different factories would satisfy every assertion above and produce two different bodies.
    expect(bootstrap.raw).toContain(
      'exceptionFactory: validationExceptionFactory',
    );
    expect(testApp.raw).toContain(
      'exceptionFactory: validationExceptionFactory',
    );
  });
});
