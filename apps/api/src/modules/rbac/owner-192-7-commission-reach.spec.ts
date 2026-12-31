import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * 🔴 OWNER DECISION 192/7 (closure B item 39) — THE FINANCE OFFICER REACHES «حساب العمولة».
 *
 * «باب شاشة `/commission` يفتح أيضاً لحامل `commission.calculate` أو `commission.reconcile`.
 * **لا صلاحية جديدة ولا منح**؛ مجموعة الأدوار تُثبَت بالاسم في اختبار.»
 *
 * Her item 39 reads «حساب المالية: … لا يصل وحده إلى «حساب العمولة»» — the finance account alone
 * does not reach the commission-calculation screen.
 *
 * ## WHY THE ROLE SET IS ASSERTED BY NAME, WHICH HER RULING ASKS FOR
 *
 * «it widens» is trivially checkable and says nothing about who arrives. The thing that can go
 * wrong is a GRANT: adding `commission-rate.read` to the finance role would also make the screen
 * open, and every assertion about the route would still pass. So this file asserts BOTH halves —
 * the route admits three named roles, AND not one of the four codes gained a holder. Decision 170
 * ruling 2 is the rule: a route widening, never a grant.
 *
 * ## AND THE WRITE IS ASSERTED UNCHANGED
 *
 * `roles-and-segregation-of-duties.md`: Finance «Cannot alter commission rate tables without
 * approval». A widening that reached `POST /commission/agreements` would hand the role that
 * computes commission the power to set the rate it computes at — which is the one thing the split
 * between `commission.calculate` and `commission-rate.manage` exists to prevent.
 */

const REPO = join(__dirname, '..', '..', '..', '..', '..');

/** Comment-free source. These files QUOTE codes and role names inside their own explanations. */
function code(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:])\/\/[^\n]*/g, (_m, p: string) => p);
}

function readSrc(...parts: string[]): string {
  return code(readFileSync(join(REPO, ...parts), 'utf8'));
}

const CONTROLLER = readSrc(
  'apps',
  'api',
  'src',
  'modules',
  'commission',
  'commission.controller.ts',
);

/**
 * The fixture GENERATED FROM THE SEEDED DATABASE — what `/auth/me` answers from.
 *
 * ⛔ Not `permissions.ts`, which is the seed's INPUT. The two differ precisely when something has
 * gone wrong, and closure B item 39's own fix surfaced one of those: the fixture carried
 * `commission-rate.manage` on COMPLIANCE_OFFICER, a grant decision 167/7 removed on 30 November,
 * because it had been generated from a dev database the upsert-only seed can never revoke from.
 */
const FIXTURE = readFileSync(
  join(REPO, 'apps', 'web', 'e2e', 'fixtures', 'role-permissions.ts'),
  'utf8',
);

/** Every seeded role holding one code, read off the generated grid. */
function holdersOf(permissionCode: string): string[] {
  const out: string[] = [];
  let role: string | null = null;
  for (const raw of FIXTURE.split('\n')) {
    const roleLine = /^ {2}"([A-Z_]+)": \[$/.exec(raw);
    if (roleLine) {
      role = roleLine[1];
      continue;
    }
    if (raw === '  ],') {
      role = null;
      continue;
    }
    if (role !== null && raw.trim() === `'${permissionCode}',`) out.push(role);
  }
  return out.sort();
}

/** The codes one `@RequirePermissions(...)` above a given route names. */
function anyOfAbove(route: string): string[] {
  const at = CONTROLLER.indexOf(route);
  expect(at, `${route} is not in the commission controller`).toBeGreaterThan(
    -1,
  );
  const before = CONTROLLER.slice(0, at);
  const decoratorAt = before.lastIndexOf('@RequirePermissions(');
  expect(
    decoratorAt,
    `${route} has no @RequirePermissions above it — an UNGATED commission route`,
  ).toBeGreaterThan(-1);
  const block = before.slice(decoratorAt);
  return [...block.matchAll(/'([a-z0-9.-]+)'/g)].map((m) => m[1]).sort();
}

const READ_CODES = [
  'commission-rate.manage',
  'commission-rate.read',
  'commission.calculate',
  'commission.reconcile',
].sort();

describe('OWNER DECISION 192/7 — the two commission READ routes', () => {
  it('is not vacuous — the controller and the generated grid are both really being read', () => {
    expect(
      CONTROLLER.length,
      'the commission controller is unreadable',
    ).toBeGreaterThan(1000);
    expect(FIXTURE.length, 'the role fixture is unreadable').toBeGreaterThan(
      1000,
    );
    // A code nobody holds would make every `holdersOf` assertion below pass on an empty array.
    expect(holdersOf('commission.calculate').length).toBeGreaterThan(0);
  });

  it('`GET agreements` accepts all four codes', () => {
    expect(anyOfAbove("@Get('agreements')")).toEqual(READ_CODES);
  });

  it('and `GET insurers` — the picker that fills the form — accepts exactly the same four', () => {
    // Decision 170 ruling 1: a picker that refuses the reader of the screen it fills is the defect
    // that ruling exists for. The two lists must not drift.
    expect(anyOfAbove("@Get('insurers')")).toEqual(READ_CODES);
  });

  it('🔴 SO THE SCREEN OPENS FOR EXACTLY THESE THREE ROLES, BY NAME', () => {
    const admitted = [
      ...new Set(READ_CODES.flatMap((c) => holdersOf(c))),
    ].sort();
    expect(admitted).toEqual([
      'BRANCH_DEPARTMENT_MANAGER',
      'COMPLIANCE_OFFICER',
      'FINANCE_COLLECTIONS_OFFICER',
    ]);
  });

  it('⛔ AND NOT ONE ROLE GAINED A CODE — a widening, never a grant (decision 170 ruling 2)', () => {
    // The whole point. Granting `commission-rate.read` to the finance role would open the screen
    // too and would pass every assertion above.
    expect(holdersOf('commission-rate.read')).toEqual(['COMPLIANCE_OFFICER']);
    expect(holdersOf('commission-rate.manage')).toEqual([
      'BRANCH_DEPARTMENT_MANAGER',
    ]);
    expect(holdersOf('commission.calculate')).toEqual([
      'FINANCE_COLLECTIONS_OFFICER',
    ]);
    expect(holdersOf('commission.reconcile')).toEqual([
      'FINANCE_COLLECTIONS_OFFICER',
    ]);
  });

  it('⛔ AND THE WRITE IS STILL `commission-rate.manage` ALONE', () => {
    expect(anyOfAbove("@Post('agreements')")).toEqual([
      'commission-rate.manage',
    ]);
  });

  it('⛔ AND FINANCE STILL CANNOT ALTER A RATE, stated as the consequence rather than the rule', () => {
    const writeHolders = anyOfAbove("@Post('agreements')").flatMap((c) =>
      holdersOf(c),
    );
    expect(writeHolders).not.toContain('FINANCE_COLLECTIONS_OFFICER');
  });

  it('and the SCREEN names the same four codes, and beside them the one that opens the statement', () => {
    const destinations = readSrc(
      'apps',
      'web',
      'components',
      'app',
      'destinations.ts',
    );
    const at = destinations.indexOf("href: '/commission'");
    expect(at).toBeGreaterThan(-1);
    const block = destinations.slice(at, destinations.indexOf('},', at));
    /*
     * 🔴 THE `permissions:` ARRAY, NOT EVERY QUOTED TOKEN IN THE BLOCK.
     *
     * This read `matchAll(/'([a-z0-9.-]+)'/g)` and filtered the href back out — so it was
     * measuring «every lowercase string that happens to sit near this destination», and owner
     * decision 199 ruling 2 item 2 gave every destination its own `icon`. `icon: 'coins'` matched
     * the pattern, landed in the list, and this spec reported that `/commission` names a
     * permission called «coins».
     *
     * ⟶ Reading the named field is right by construction: a destination gaining a THIRD property
     * tomorrow cannot be mistaken for a code, which is what the filter was trying and failing to
     * do by enumeration.
     */
    const list = /permissions:\s*\[([^\]]*)\]/.exec(block);
    expect(
      list,
      'the `/commission` destination declares no `permissions:` array, so this assertion would ' +
        'compare an empty list against the decided codes and pass for the wrong reason',
    ).not.toBeNull();
    const declared = [...list![1].matchAll(/'([a-z0-9.-]+)'/g)]
      .map((m) => m[1])
      .sort();
    /*
     * MODULE 9 — the page is the statement and the settlements too, whose routes answer whoever reads
     * the office's money (`financial-report.view`). The rates tab is offered to the four alone, and the
     * two routes above are untouched by it.
     */
    expect(declared).toEqual([...READ_CODES, 'financial-report.view'].sort());
  });
});
