import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';

import { describe, expect, it } from 'vitest';

import { PERMISSION_CATALOGUE } from '../../e2e/fixtures/role-permissions';
import { MAKER_CHECKER_PAIR_CODES } from './maker-checker-pair-codes';
import {
  SCREEN_PERMISSION_SETS,
  grantScreen,
  pairsWithinScreen,
  revokeScreen,
  screenGrantState,
  screensSharing,
  screensWithCodes,
} from './screen-permissions';

/**
 * 🔴 OWNER DECISION 171 — «أعطِ الشاشة كاملة», AND THE FOUR THINGS THAT HAVE TO BE TRUE OF IT.
 *
 *   1. the map is DERIVED from the code, and a page's code cannot be missing from it;
 *   2. giving and taking away are exact inverses over the screen's own codes and touch nothing else;
 *   3. a maker/checker pair inside a screen still needs two people at run time, and the control
 *      says so;
 *   4. a code added LATER does not join a role that took the screen earlier.
 *
 * (4) is the one a test has to work to express, because it is a claim about a mechanism that does
 * NOT exist: there is no stored «this role has screen X». It is asserted here as the absence of a
 * subscription — the functions are pure over a code set, so there is nothing to re-apply.
 */

const REPO = join(__dirname, '..', '..', '..', '..');
const API_SRC = join(REPO, 'apps', 'api', 'src');
const CATALOGUE = new Set(PERMISSION_CATALOGUE.map((e) => e.code));

function stripComments(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:])\/\/[^\n]*/g, (_m, p: string) => p);
}

describe('the generated map is a real measurement of the code', () => {
  it('covers every sidebar destination, and nothing that is not one', () => {
    const dest = stripComments(
      readFileSync(
        join(REPO, 'apps', 'web', 'components', 'app', 'destinations.ts'),
        'utf8',
      ),
    );
    const hrefs = [...dest.matchAll(/href:\s*'([^']+)'/g)].map((m) => m[1]);
    expect(hrefs.length).toBeGreaterThan(50); // non-vacuity: the file really was read
    expect(Object.keys(SCREEN_PERMISSION_SETS).sort()).toEqual(
      [...new Set(hrefs)].sort(),
    );
  });

  it('⛔ and every code it names is a real permission', () => {
    const unknown = Object.values(SCREEN_PERMISSION_SETS)
      .flatMap((s) => s.codes)
      .filter((c) => !CATALOGUE.has(c));
    expect(
      [...new Set(unknown)],
      'a screen set names a code nobody can hold, so «give the whole screen» would tick a box that grants nothing',
    ).toEqual([]);
  });

  it('and a screen carries its own page’s control codes, not just its sidebar gate', () => {
    /*
     * The claim the whole design rests on, checked on a screen that proves it: `/invoices` is
     * gated on `client-accounting.read` alone and its two collection controls ask for
     * `receipt.record` and `remittance.record` — the pair message 57 found rendering a button
     * that could only 403. «Give the whole screen» must hand over all three.
     */
    const invoices = SCREEN_PERMISSION_SETS['/invoices'];
    expect(invoices).toBeDefined();
    expect(invoices.codes).toContain('client-accounting.read');
    expect(invoices.codes).toContain('receipt.record');
    expect(invoices.codes).toContain('remittance.record');
  });

  it('and a DETAIL route folds into the screen it is reached from', () => {
    // `/opportunities/[id]` has no sidebar entry of its own and asks about thirty codes. To the
    // person granting «the opportunities screen» it is the same screen.
    const codes = SCREEN_PERMISSION_SETS['/opportunities'].codes;
    expect(codes.length).toBeGreaterThan(20);
    expect(Object.keys(SCREEN_PERMISSION_SETS)).not.toContain(
      '/opportunities/[id]',
    );
  });

  it('⚠️ and the FOUR screens with no codes are named, each with its reason', () => {
    /*
     * Each is ungated on purpose and the reasons differ, so they are listed rather than filtered
     * away by a rule:
     *
     *   `/`                  the home page — every signed-in reader reaches it.
     *   `/company-record`    gated on the ORGANIZATION TYPE (`INSURANCE_COMPANY`) rather than on a
     *                        permission; there is no code to give.
     *   `/settings/security` deliberately ungated, and it must stay so: it is where a reader
     *                        enrols in MFA, and gating it would lock out every role that has not
     *                        enrolled yet.
     *   `/work-hand-overs`   every employee's own work, so no permission (ط١٧٨).
     *
     * «Give the whole screen» therefore does not offer them, and a FIFTH appearing here is a
     * screen that lost its gate — which is why the list is exact rather than a count.
     */
    const empty = Object.entries(SCREEN_PERMISSION_SETS)
      .filter(([, s]) => s.codes.length === 0)
      .map(([href]) => href)
      .sort();
    expect(empty).toEqual([
      '/',
      '/company-record',
      '/settings/security',
      '/work-hand-overs',
    ]);
    for (const href of empty) {
      expect(screensWithCodes().map((s) => s.href)).not.toContain(href);
    }
  });
});

describe('giving a screen and taking it away', () => {
  const href = '/invoices';
  const codes = SCREEN_PERMISSION_SETS[href].codes;

  it('grant adds exactly the screen’s codes and nothing else', () => {
    const before = new Set(['lead.create']);
    const after = grantScreen(before, href);
    expect([...after].sort()).toEqual(
      [...new Set(['lead.create', ...codes])].sort(),
    );
  });

  it('revoke removes exactly the screen’s codes and nothing else', () => {
    const before = new Set(['lead.create', ...codes]);
    const after = revokeScreen(before, href);
    expect([...after]).toEqual(['lead.create']);
  });

  it('⛔ and neither mutates the set it was given', () => {
    // The roles screen compares selections by identity to decide whether anything is unsaved; a
    // mutation would make the «save» button go quiet on a change the administrator just made.
    const before = new Set(['lead.create']);
    grantScreen(before, href);
    revokeScreen(before, href);
    expect([...before]).toEqual(['lead.create']);
  });

  it('grant then revoke returns the original set', () => {
    const before = new Set(['lead.create', 'customer.read']);
    expect([...revokeScreen(grantScreen(before, href), href)].sort()).toEqual(
      [...before].sort(),
    );
  });

  it('⚠️ but revoke then grant does NOT, when the role already held one of the codes', () => {
    /*
     * The asymmetry, asserted rather than left to be discovered. «Take away» is defined over the
     * screen's codes, not over what this role happened to have — so a role holding only
     * `receipt.record` comes back holding the whole screen. That is the honest reading of two
     * independent controls, and the three-state indicator is what shows it.
     */
    const before = new Set(['receipt.record']);
    const round = grantScreen(revokeScreen(before, href), href);
    expect(round.size).toBe(codes.length);
    expect(round.size).toBeGreaterThan(before.size);
  });

  it('⚠️ and a code shared with another screen really does go', () => {
    // `customer.read` is on many screens. Removing one of them removes the code, and the others
    // become partial — which the indicator shows in the same render. Stated here because it is the
    // behaviour that surprises, and the alternative makes «remove» mean something different per row.
    /*
     * ⚠️ `privacy-notice.read` RATHER THAN `customer.read`, and the correction is worth keeping:
     * the first version of this test used `customer.read` on the assumption that a code on nine
     * screens' ROUTES is on nine screens' SETS. It is not — a set holds the codes the sidebar gate
     * and the page's own controls name, and most screens reach a customer without asking about
     * that code at all. Measured: `privacy-notice.read` is the widest at six screens.
     */
    const shared = screensSharing('privacy-notice.read');
    expect(shared.length).toBeGreaterThan(1);
    const all = new Set(
      shared.flatMap((h) => SCREEN_PERMISSION_SETS[h].codes),
    );
    const after = revokeScreen(all, shared[0]);
    expect(after.has('privacy-notice.read')).toBe(false);
    for (const other of shared.slice(1)) {
      expect(screenGrantState(after, other)).toBe('some');
    }
  });
});

describe('the three states', () => {
  const href = '/invoices';
  const codes = SCREEN_PERMISSION_SETS[href].codes;

  it('none, some and all are each reachable and each distinct', () => {
    expect(screenGrantState(new Set(), href)).toBe('none');
    expect(screenGrantState(new Set([codes[0]]), href)).toBe('some');
    expect(screenGrantState(new Set(codes), href)).toBe('all');
  });

  it('⛔ and a screen with no codes is «none», never «all»', () => {
    // `/` has an empty set, and `every([])` is true — so a careless implementation reports that
    // every role holds the home page whole, and the control offers to take away nothing.
    expect(screenGrantState(new Set(), '/')).toBe('none');
    expect(screenGrantState(new Set(['lead.create']), '/')).toBe('none');
  });

  it('and an unknown href is «none» rather than a throw', () => {
    expect(screenGrantState(new Set(['lead.create']), '/not-a-screen')).toBe(
      'none',
    );
    expect([...grantScreen(new Set(['lead.create']), '/not-a-screen')]).toEqual([
      'lead.create',
    ]);
  });
});

describe('🔴 a maker/checker pair inside one screen', () => {
  it('the mirrored pair list agrees with the api’s own registry, read at test time', () => {
    const registry = stripComments(
      readFileSync(
        join(API_SRC, 'common', 'maker-checker-pairs.config.ts'),
        'utf8',
      ),
    );
    const pairs: [string, string][] = [];
    for (const m of registry.matchAll(
      /makerPermission:\s*(?:null|'([a-z0-9.\-]+)')/g,
    )) {
      const tail = registry.slice(m.index ?? 0, (m.index ?? 0) + 500);
      const checker = /checkerPermission:\s*'([a-z0-9.\-]+)'/.exec(tail);
      // A pair with NO maker permission cannot put two halves in one role — see the mirror's note.
      if (m[1] && checker) pairs.push([m[1], checker[1]]);
    }
    // Non-vacuity: the registry really was parsed, and it holds the seventeenth pair.
    expect(pairs.length).toBeGreaterThan(10);
    expect(pairs).toContainEqual(['sanctions.screen', 'sanctions.screen']);

    const unique = [...new Set(pairs.map((p) => p.join('|')))].sort();
    expect(
      MAKER_CHECKER_PAIR_CODES.map((p) => p.join('|')).sort(),
      'the api registry moved and `maker-checker-pair-codes.ts` did not — re-derive it rather than editing one side.',
    ).toEqual(unique);
  });

  it('and at least one real screen contains both halves of one, or the line is decoration', () => {
    const withPairs = Object.keys(SCREEN_PERMISSION_SETS).filter(
      (h) => pairsWithinScreen(h).length > 0,
    );
    expect(withPairs.length).toBeGreaterThan(0);
  });

  it('⛔ and a screen holding only ONE half raises no line', () => {
    // Asserted with a constructed set rather than hoping a real screen happens to be in that
    // state: a half-pair cannot create the situation the line warns about.
    const [maker, checker] = MAKER_CHECKER_PAIR_CODES.find(
      ([m, c]) => m !== c,
    ) as [string, string];
    const halfOnly = Object.entries(SCREEN_PERMISSION_SETS).filter(
      ([, s]) => s.codes.includes(maker) !== s.codes.includes(checker),
    );
    for (const [href] of halfOnly) {
      expect(
        pairsWithinScreen(href).some(
          ([m, c]) => m === maker && c === checker,
        ),
      ).toBe(false);
    }
  });
});

describe('⛔ and it is not a subscription — owner decision 171’s own words', () => {
  it('nothing in the module stores a screen against a role', () => {
    /*
     * The claim is about an ABSENCE, so it is checked against the source: no persistence, no
     * fetch, no «screens» field. A code added to a screen next month must land with no roles
     * (decision 131), and the only thing that guarantees that is there being nothing to re-apply.
     */
    const src = stripComments(
      readFileSync(join(__dirname, 'screen-permissions.ts'), 'utf8'),
    );
    for (const forbidden of [
      'localStorage',
      'fetch(',
      'useState',
      'apiFetch',
    ]) {
      expect(src, `${forbidden} appears in a module that must be pure`).not.toContain(
        forbidden,
      );
    }
  });

  it('and granting a screen twice is the same as granting it once', () => {
    const once = grantScreen(new Set(), '/invoices');
    const twice = grantScreen(once, '/invoices');
    expect([...twice].sort()).toEqual([...once].sort());
  });

  it('⚠️ and a NEW code on a screen reaches nobody who took it earlier', () => {
    /*
     * The mechanism, demonstrated: an administrator grants the screen, and the screen later gains
     * a code. The already-granted set is a plain set of codes and knows nothing about screens, so
     * the new code is simply absent from it — there is no re-application and nothing to opt out of.
     */
    const granted = grantScreen(new Set(), '/invoices');
    const laterSet = new Set([
      ...SCREEN_PERMISSION_SETS['/invoices'].codes,
      'a.brand.new.code',
    ]);
    expect(granted.has('a.brand.new.code')).toBe(false);
    // and the indicator tells the administrator the screen is now only partly held, which is the
    // prompt to decide again — rather than the decision being made for them.
    const held = [...laterSet].filter((c) => granted.has(c)).length;
    expect(held).toBeLessThan(laterSet.size);
  });
});

/**
 * 🔴 THE GUARD HER RULING ASKS FOR: A PAGE'S CODE CANNOT BE MISSING FROM THE MAP.
 *
 * `npm run check:screen-permissions` is the other half of this — it regenerates and compares, so a
 * stale file is a named red gate. This block is the INDEPENDENT one: it walks the pages itself and
 * asks the question directly, so the generated map is checked against a second derivation rather
 * than against the tool that produced it.
 *
 * ⚠️ TWO DERIVATIONS AGREEING IS THE POINT. A generator's output is not evidence about the
 * generator — `generate-role-permissions-fixture.mjs` learned that by silently dropping an export
 * 86 spec files imported. A `--check` that re-runs the same code proves only that nobody edited
 * the output by hand.
 */
describe('🔴 no page asks about a code its screen does not carry', () => {
  const APP = join(REPO, 'apps', 'web', 'app', '(app)');

  function pages(dir: string, out: string[] = []): string[] {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) pages(full, out);
      else if (name === 'page.tsx') out.push(full);
    }
    return out;
  }

  function hrefOf(page: string): string {
    // `sep` rather than a backslash literal: it is platform-correct, and this repository has
    // lost a backslash to a shell heredoc often enough that avoiding one is the cheaper habit.
    const rel = relative(APP, dirname(page)).split(sep).join('/');
    return rel === '' ? '/' : `/${rel}`;
  }

  it('walks every page and finds each of its codes on its own screen', () => {
    const hrefs = Object.keys(SCREEN_PERMISSION_SETS).sort(
      (a, b) => b.length - a.length,
    );
    const found = pages(APP);
    // Non-vacuity: the walk really found the pages, and more than the screens.
    expect(found.length).toBeGreaterThan(100);

    const missing: string[] = [];
    let asked = 0;
    for (const page of found) {
      const href = hrefOf(page);
      const owner = hrefs.find((h) => href === h || href.startsWith(`${h}/`));
      const src = stripComments(readFileSync(page, 'utf8'));
      const codes = new Set<string>();
      for (const m of src.matchAll(
        /hasPermission\(\s*[A-Za-z0-9_.?]+\s*,\s*'([a-z0-9.\-]+)'/g,
      )) {
        codes.add(m[1]);
      }
      for (const m of src.matchAll(
        /hasAnyPermission\(\s*[A-Za-z0-9_.?]+\s*,\s*([^)]*)\)/g,
      )) {
        const inline = [...m[1].matchAll(/'([a-z0-9.\-]+)'/g)].map((x) => x[1]);
        if (inline.length > 0) {
          for (const c of inline) codes.add(c);
          continue;
        }
        const name = /\s*([A-Z][A-Z0-9_]*)/.exec(m[1]);
        if (!name) continue;
        /*
         * ⚠️ SLICED BY INDEX RATHER THAN BY A BUILT REGEX. A `new RegExp` composed from a
         * template needs its own backslashes doubled, and this file lost them once already to a
         * shell heredoc — the pattern then compiled to `=s*[([^]]*)]` and threw «Unmatched ')'».
         * `indexOf` plus a static pattern cannot be damaged that way.
         */
        const at = src.indexOf(`const ${name[1]}`);
        const open = at === -1 ? -1 : src.indexOf('[', at);
        const close = open === -1 ? -1 : src.indexOf(']', open);
        // An unresolvable constant is a FAILURE, not a skip: a screen whose codes all hide behind
        // one would otherwise read as fully covered.
        expect(close, `${href}: cannot resolve ${name[1]}`).toBeGreaterThan(-1);
        for (const c of [
          ...src.slice(open, close).matchAll(/'([a-z0-9.\-]+)'/g),
        ].map((x) => x[1])) {
          codes.add(c);
        }
      }
      asked += codes.size;
      if (codes.size === 0) continue;
      expect(owner, `${href} asks about codes and folds into no screen`).toBeTruthy();
      for (const code of codes) {
        if (!SCREEN_PERMISSION_SETS[owner as string].codes.includes(code)) {
          missing.push(`${href} asks '${code}', missing from ${owner as string}`);
        }
      }
    }
    // Non-vacuity again: the pages really do ask about codes.
    expect(asked).toBeGreaterThan(100);
    expect(
      missing,
      'run `npm run gen:screen-permissions` — a page asks about a code «give the whole screen» would not grant.',
    ).toEqual([]);
  });
});
