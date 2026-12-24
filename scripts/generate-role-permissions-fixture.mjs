#!/usr/bin/env node
/**
 * Regenerates `apps/web/e2e/fixtures/role-permissions.ts` from the SEEDED DATABASE.
 *
 * ## Why this script exists
 *
 * That fixture is the THIRD copy of the role -> permission grid (the seed is the source, the
 * API resolves the second at runtime, and Playwright mocks `/auth/me` with this one). Its own
 * header has said "GENERATED from permissions.ts — regenerate rather than hand-edit" since it
 * was written, and **no generator existed**: the instruction named a tool nobody had built, so
 * the only way to follow it was to hand-edit and hope. A stale copy has already broken four
 * Playwright tests across three files, because a mock missing a permission renders an empty
 * nav and the sidebar helpers fail CLOSED by design.
 *
 * ## Why the database and not `permissions.ts`
 *
 * Because the database is what `/auth/me` actually answers from, and this fixture exists to
 * imitate `/auth/me`. `permissions.ts` is the seed's INPUT; reading it would reproduce the
 * grid as declared rather than as granted, and those differ precisely when something has gone
 * wrong — a code added after an office was created, a grant the seed upserts but never
 * removes. Reading the database makes this a measurement of the deployed grid.
 *
 * Roles are per-office since RBAC Phase 1, so this reads the DEFAULT organization's roles —
 * the ones the seed grants to, and the ones the fixture's legacy machine names refer to.
 *
 * ## A GENERATOR'S OUTPUT IS NOT EVIDENCE ABOUT THE GENERATOR
 *
 * The rule this script exists to illustrate as much as to serve. Its first run produced a file
 * that looked right, was valid TypeScript, passed `tsc`, and had **silently dropped
 * `permissionsForRoles()` — an export 86 Playwright spec files import.** Every gate a generated
 * file normally passes would have passed. The whole web suite would have failed on the next run,
 * in files with no connection to the change.
 *
 * It was caught by reading `git diff` on the generated file, and nothing else could have caught
 * it: a green typecheck says the output is well-formed, never that it is complete. **Read the
 * first diff of anything you generate, line by line, before you trust the tool that made it** —
 * and read it again the first time the template changes.
 *
 * So `permissionsForRoles()` is part of the emitted template rather than something a human
 * re-adds afterwards. If the fixture grows another export, it belongs HERE.
 *
 * ## And why the instruction now names something real
 *
 * The fixture's header said "GENERATED from permissions.ts — regenerate rather than hand-edit"
 * while no generator existed. That is an instruction pointing at a tool nobody built, the same
 * shape as a refusal message naming an endpoint that was never implemented: the only way to
 * follow it was to do the opposite and hope. An instruction that cannot be followed is worse
 * than none, because it reads as a process that is being observed. `--check` is what makes this
 * one enforceable rather than aspirational — `verify.sh` runs it, so a stale copy is a named red
 * gate instead of four confusing Playwright failures somewhere else.
 *
 * Usage:  node scripts/generate-role-permissions-fixture.mjs [--check]
 *         npm run db:fixture:permissions
 *
 * `--check` writes nothing and exits non-zero if the file is out of date, so CI or
 * `verify.sh` can gate on it rather than trusting a developer to remember.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { PrismaClient } from '@prisma/client';

const OUT = 'apps/web/e2e/fixtures/role-permissions.ts';
const CHECK_ONLY = process.argv.includes('--check');

const prisma = new PrismaClient();

/** The office whose roles the seed grants to. Matches `seed.ts`'s own default. */
const DEFAULT_SUBDOMAIN = 'default';

async function main() {
  const org = await prisma.organization.findFirst({
    where: { subdomain: DEFAULT_SUBDOMAIN },
    select: { id: true },
  });
  if (org === null) {
    throw new Error(
      `No Organization with subdomain "${DEFAULT_SUBDOMAIN}". Run \`npm run db:seed\` first — this script reads the granted grid, not the declared one, so it needs a seeded database.`,
    );
  }

  // SEEDED roles only — `isSystem`, and in the default office.
  //
  // Without the `isSystem` filter this gate is unsatisfiable on any database where somebody has used
  // the Role screen, which is the screen's whole purpose. Measured: the write variant reads the DEV
  // database and the `verify.sh` check reads DB-TEST, and dev's default office carried two roles the
  // owner had created by hand while testing ("LOL123", "SHOUQ") — 14 roles / 467 grants against
  // db-test's 12 / 445. The 22-grant difference was exactly those two roles: the seeded grid itself
  // agreed to the grant. So the gate reported STALE forever, and regenerating would have baked a
  // stranger's experimental role into the web e2e fixture.
  //
  // An office's own roles are data. The fixture mirrors what the SEED grants, which is what every
  // Playwright spec mocks `/auth/me` with.
  const roles = await prisma.role.findMany({
    where: { organizationId: org.id, isSystem: true },
    select: {
      name: true,
      permissions: { select: { permission: { select: { code: true } } } },
    },
    orderBy: { name: 'asc' },
  });
  if (roles.length === 0) {
    throw new Error(
      `The default office has no SYSTEM roles. Run \`npm run db:seed\`; an empty grid here would generate a fixture that makes every Playwright nav assertion fail closed.`,
    );
  }

  // The whole catalogue, not just the granted codes: the Role screen's matrix renders EVERY
  // permission, and the test that pins its shape (13 five-state families / 27 codes / 159 toggles)
  // has to run against the real 186 rather than the union of what happens to be granted. Emitting it
  // here keeps one generated source of truth and makes `--check` fail when a permission is added.
  const catalogue = await prisma.permission.findMany({
    // `scope` since Module 0 item (j)'s gap closure: the matrix must not offer a PLATFORM code
    // in the OFFICE role builder, and it decides that from the entry rather than from a list.
    select: { code: true, module: true, description: true, scope: true },
    orderBy: [{ module: 'asc' }, { code: 'asc' }],
  });
  if (catalogue.length === 0) {
    throw new Error(
      'The permission catalogue is empty. Run `npm run db:seed`; an empty catalogue would generate a matrix fixture that hides every permission.',
    );
  }
  const catalogueBody = catalogue
    .map(
      (perm) =>
        `  { code: '${perm.code}', module: '${perm.module}', description: ${JSON.stringify(perm.description ?? '')}, scope: '${perm.scope}' },`,
    )
    .join('\n');

  const body = roles
    .map((role) => {
      const codes = role.permissions
        .map((grant) => grant.permission.code)
        .sort((a, b) => a.localeCompare(b, 'en'));
      const lines = codes.map((code) => `    '${code}',`).join('\n');
      // QUOTED via JSON.stringify: the API accepts ANY 1-100 character string as a machine name
      // today, so a role named with spaces or non-Latin characters emits an invalid object key and
      // breaks this fixture for every spec that imports it. Measured — one such role existed and did
      // exactly that, taking the whole web unit suite down with a parse error.
      return `  ${JSON.stringify(role.name)}: [
${lines}
  ],`;
    })
    .join('\n');

  const total = roles.reduce((n, r) => n + r.permissions.length, 0);
  const generated = `/*
 * The seeded role -> permission grid, mirrored for Playwright.
 *
 * These specs mock \`/auth/me\` rather than signing in for real, so the mock
 * has to return the same \`permissions\` array the live endpoint would — the
 * sidebar and every §10.4 control render from that field, and a mock without
 * it silently renders an empty nav (the helpers fail CLOSED by design).
 *
 * DO NOT HAND-EDIT. Regenerate with:
 *
 *     npm run db:fixture:permissions
 *
 * which reads the SEEDED DATABASE — what \`/auth/me\` actually answers from —
 * rather than \`permissions.ts\`, which is the seed's input and would reproduce
 * the grid as declared instead of as granted. \`--check\` fails without writing,
 * so a stale copy is a red gate rather than four confusing Playwright failures.
 *
 * ${roles.length} seeded (\`isSystem\`) roles, ${total} grants, from the default office. An office's own
 * custom roles are deliberately EXCLUDED — see the comment in the generator.
 */
export const ROLE_PERMISSIONS: Record<string, readonly string[]> = {
${body}
};

/** The union of every given role's codes, sorted — the shape \`/auth/me\`
 *  returns. */
export function permissionsForRoles(roles: readonly string[]): string[] {
  const set = new Set<string>();
  for (const role of roles) {
    for (const code of ROLE_PERMISSIONS[role] ?? []) set.add(code);
  }
  return [...set].sort();
}

/**
 * The WHOLE catalogue — every permission the platform defines, not only the granted ones.
 *
 * The Role screen's matrix renders all of it, so the test that pins the matrix's shape runs against
 * this rather than a hand-written sample: ${catalogue.length} codes across ${
    new Set(catalogue.map((c) => c.module)).size
  } modules at generation time.
 */
export const PERMISSION_CATALOGUE: readonly {
  code: string;
  module: string;
  description: string;
  /** Module 0 item (j). PLATFORM codes reach across offices and the matrix never offers them. */
  scope: 'OFFICE' | 'PLATFORM' | 'INSURANCE_COMPANY';
}[] = [
${catalogueBody}
];
`;

  if (CHECK_ONLY) {
    const current = readFileSync(OUT, 'utf8');
    if (current === generated) {
      console.log(
        `role-permissions fixture: up to date (${roles.length} roles, ${total} grants).`,
      );
      return;
    }
    console.error(
      `role-permissions fixture: STALE. ${OUT} does not match the seeded grid (${roles.length} roles, ${total} grants).\n\nRegenerate it:  npm run db:fixture:permissions\n\nThis is the third copy of the grid; a stale one makes Playwright render an empty nav and fail in files that have nothing to do with the change.`,
    );
    process.exitCode = 1;
    return;
  }

  writeFileSync(OUT, generated);
  console.log(
    `role-permissions fixture: wrote ${OUT} (${roles.length} roles, ${total} grants).`,
  );
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
