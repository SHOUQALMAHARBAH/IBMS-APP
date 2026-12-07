import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * EVERY SCRIPT IN THIS DIRECTORY THAT BOOTS THE APP MUST EXPECT TWO OFFICES.
 *
 * ## The defect this exists to stop happening a third time
 *
 * `createTestApp()` refuses to boot while more than one `BROKERAGE_OFFICE` row exists, because a
 * leaked fixture office makes `POST /auth/signup` answer a bare 500 and every e2e spec that
 * provisions a user then fails for no visible reason. That guard is right for a SPEC.
 *
 * It is wrong for this directory. The demo database holds **two brokerage offices by design** —
 * `seed:demo` creates office A and office B (Al-Hayat) deliberately, and then puts office B's
 * licence past expiry on purpose: `expireOfficeLicenceAwaitingDeclaration`'s own refusal calls
 * that «the whole §2.2 demonstration». So a script here that boots the app bare asks a question
 * whose only correct answer refuses it.
 *
 * It has now happened twice, to the same person, on her own correctly-seeded database:
 *
 *   | | |
 *   |---|---|
 *   | `seed-demo.script.ts` | the first run created office B; every run after it was refused by its own bootstrap. Fixed by passing the option. |
 *   | `seed-demo-topup.script.ts` | **2026-12-07** — failed in 246ms at `createTestApp`, before writing anything, naming office B as a «Leftover». |
 *
 * ⛔ And the wrong repair is obvious and destructive: the refusal calls office B a «Leftover», so
 * the invited reading is to delete it. **Al-Hayat is the owner's demo office, not a leak.**
 *
 * ## Why a test and not a comment
 *
 * `CreateTestAppOptions`' own docstring said «there is exactly ONE legitimate caller» — true when
 * written, and the top-up was the second one arriving while the sentence still said one. A count
 * in a comment cannot enforce itself, and this repository's recorded lesson is that a stale
 * comment asserting a fact is how the next mistake survives review. This fails instead.
 *
 * ## What it does NOT assert
 *
 * It does not check that an e2e spec never passes the option — that is the opposite rule, it
 * belongs to `apps/api/test/`, and the four specs that legitimately stand up a second office are
 * governed by their own entry sweeps. This spec's subject is `apps/api/scripts/` alone.
 */

const SCRIPTS_DIR = __dirname;

/** Comments stripped: a sentence ABOUT booting the app is not a call. The house pattern, and
 *  load-bearing here — `seed-demo-core.ts` names `createTestApp()` in a comment explaining when
 *  an environment variable must be set, and reading that as a bare call site would make this
 *  guard fail on a file that boots nothing. Asserted in both directions below. */
function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
}

const CALL = 'createTestApp(';

/**
 * The text between a call's own parentheses, found by BALANCING them rather than by a regex.
 *
 * A lazy `\(([^)]*)\)` would stop at the first `)` inside the arguments, so a call whose option
 * object ever gains a nested call or a parenthesised expression would read as having no option at
 * all — a false FAILURE, which is the kind that gets a guard loosened rather than read.
 */
function callArguments(code: string, openParenIndex: number): string {
  let depth = 0;
  for (let i = openParenIndex; i < code.length; i += 1) {
    if (code[i] === '(') depth += 1;
    else if (code[i] === ')') {
      depth -= 1;
      if (depth === 0) return code.slice(openParenIndex + 1, i);
    }
  }
  // Unbalanced — report the remainder rather than silently returning '', which would read as
  // "called with no arguments" and accuse a file of the very defect this measures.
  return code.slice(openParenIndex + 1);
}

interface CallSite {
  file: string;
  args: string;
}

/** Every `createTestApp` CALL in one file's code, comments already removed. */
function callSitesIn(file: string, code: string): CallSite[] {
  const sites: CallSite[] = [];
  let from = 0;
  for (;;) {
    const at = code.indexOf(CALL, from);
    if (at === -1) return sites;
    const openParen = at + CALL.length - 1;
    sites.push({ file, args: callArguments(code, openParen) });
    from = openParen + 1;
  }
}

/*
 * THE POPULATION IS THE SCRIPTS, NOT THE SPECS ABOUT THEM — AND THIS FILE PROVED WHY.
 *
 * Its first version scanned every `.ts` here and FAILED on itself: the synthetic defect in the
 * last test below is a string containing `createTestApp(`, which the matcher duly read as two
 * bare call sites in `demo-seed-boot-guard.spec.ts`. A guard accusing itself is not a finding.
 *
 * ⛔ And the fix is not to special-case this filename, which would leave the next spec in this
 * directory to discover the same thing. The `.spec.ts` suffix is already the line this repository
 * draws between the two populations — `apps/api/vitest.config.ts` says so in its own words,
 * «⛔ The `.spec.ts` suffix is what keeps the seeders out» — because a spec runs in the unit suite
 * with no database while a `*.script.ts` makes hundreds of real round trips against `.env`.
 *
 * ⚠️ The two populations also take OPPOSITE rules, which is the substantive reason rather than a
 * convenience: a script here must expect two offices, and a spec must never claim to, because a
 * spec that passes the option is asking to be the victim the guard was written for.
 */
const SOURCES = readdirSync(SCRIPTS_DIR)
  .filter((name) => name.endsWith('.ts') && !name.endsWith('.spec.ts'))
  .map((name) => {
    const raw = readFileSync(join(SCRIPTS_DIR, name), 'utf8');
    return { name, raw, code: stripComments(raw) };
  });

const SITES = SOURCES.flatMap((s) => callSitesIn(s.name, s.code));

describe('apps/api/scripts — booting the app against the demo database', () => {
  /*
   * NON-VACUITY FIRST, AND IT IS THE REASON THIS GUARD CAN BE TRUSTED.
   *
   * Every assertion below is of the form «every call site passes the option». With zero call
   * sites found that is VACUOUSLY TRUE and prints as a clean pass — which is exactly what a
   * renamed helper, a moved directory or a broken matcher would produce. So the population is
   * asserted before it is judged.
   */
  it('reads the scripts directory and finds the calls it is about', () => {
    expect(SOURCES.length).toBeGreaterThanOrEqual(5);
    // Each file genuinely read, not an empty string that would strip to nothing.
    for (const s of SOURCES) expect(s.raw.length).toBeGreaterThan(200);

    // Two scripts boot the app today. A THIRD is fine — it just has to pass the option.
    expect(SITES.length).toBeGreaterThanOrEqual(2);
    expect(new Set(SITES.map((s) => s.file)).size).toBeGreaterThanOrEqual(2);
  });

  it('counts a call and not a comment that mentions one', () => {
    const core = SOURCES.find((s) => s.name === 'seed-demo-core.ts');
    expect(core, 'seed-demo-core.ts should exist').toBeDefined();
    if (!core) return;

    // Both directions: the string IS in the file, and it is NOT a call site. Without the first
    // half this test would pass against a file that had stopped mentioning it, proving nothing
    // about the stripper.
    expect(core.raw).toContain(CALL);
    expect(callSitesIn(core.name, core.code)).toEqual([]);
  });

  it('passes multipleOrganizationsAreExpected at every call', () => {
    const bare = SITES.filter(
      (s) => !s.args.includes('multipleOrganizationsAreExpected'),
    );
    expect(
      bare.map((s) => s.file),
      [
        'A script in apps/api/scripts/ boots the app without expecting two offices.',
        'The demo database holds TWO brokerage offices by design (office A and Al-Hayat,',
        'office B), so createTestApp() will refuse this script before it writes anything.',
        '',
        'FIX: createTestApp({ multipleOrganizationsAreExpected: true }), as',
        'seed-demo.script.ts and seed-demo-topup.script.ts both do.',
        '',
        '⛔ NOT by deleting office B. The refusal calls it a "Leftover"; it is the owner’s',
        'own demo office, and the seeder expires its licence deliberately to demonstrate the',
        'expired-licence state. Deleting it destroys demo data and fixes nothing.',
      ].join('\n'),
    ).toEqual([]);
  });

  it('passes it as true, because false type-checks and restores the defect', () => {
    /*
     * `multipleOrganizationsAreExpected: false` satisfies the assertion above and reinstates
     * exactly the refusal this guard exists to prevent — the option is optional and falsey by
     * default, so the compiler has nothing to say about it.
     */
    const notTrue = SITES.filter(
      (s) => !/multipleOrganizationsAreExpected\s*:\s*true/.test(s.args),
    );
    expect(notTrue.map((s) => s.file)).toEqual([]);
  });

  it('detects a bare call, so the matcher is known to be able to fail', () => {
    /*
     * THE DETECTOR TESTED AGAINST A SYNTHETIC DEFECT.
     *
     * Every assertion above reports an EMPTY list on success. This is the one that proves the
     * emptiness is a measurement rather than a matcher finding nothing: the same functions, run
     * over the exact shape that shipped on 2026-12-07, must see it.
     */
    const planted = callSitesIn(
      'planted.script.ts',
      stripComments(
        [
          '/* A comment mentioning createTestApp() must not count. */',
          'const app = await createTestApp();',
          'const other = await createTestApp({ multipleOrganizationsAreExpected: true });',
        ].join('\n'),
      ),
    );
    expect(planted).toHaveLength(2);
    expect(planted[0].args.trim()).toBe('');
    expect(
      planted.filter(
        (s) => !s.args.includes('multipleOrganizationsAreExpected'),
      ),
    ).toHaveLength(1);
  });
});
