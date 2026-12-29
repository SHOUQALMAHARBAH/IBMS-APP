import { Test, type TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import type { App } from 'supertest/types';
import { AppModule } from '../../src/app.module';
import { rawPrisma } from '../tenant-prisma';
import { watchTheTrail } from './audit-watch';
import { securityHeaders } from '../../src/common/security-headers.middleware';
import { validationExceptionFactory } from '../../src/common/validation-failures';

/**
 * Mirrors src/main.ts's bootstrap (cookie parsing + global ValidationPipe) —
 * e2e/contract tests build the Nest app directly from AppModule and never
 * run main.ts, so anything registered there has to be repeated here or the
 * test environment silently diverges from production behavior.
 */
/**
 * Fails fast, and legibly, when a previous spec left an Organization behind.
 *
 * ## The failure this converts
 *
 * `POST /auth/signup` refuses once more than one Organization exists — it has no
 * subdomain to resolve against until Phase 4 — and it refuses by throwing a bare
 * `Error`, so the HTTP answer is a generic 500 (IMPROVEMENTS.md § 1.11). Every spec
 * that provisions a user therefore fails with `expected 201, got 500` and nothing
 * anywhere says why.
 *
 * Observed twice. The second time cost a real investigation: eleven tests in
 * `kyc-screening-hold.e2e-spec.ts` failed together and passed on re-run, which looks
 * like a flake and was not one. Four spec files create a second Organization in
 * `beforeAll` and remove it in `afterAll`; a run KILLED mid-flight — by a CI limit, a
 * tool timeout, Ctrl-C — never reaches `afterAll`, so the office survives into the next
 * run and poisons whichever file signs a user up first.
 *
 * Those four files each sweep in `beforeAll` as well, so they self-heal. The victim
 * cannot: it has no reason to know about an office it never created. So the check lives
 * HERE, where every spec passes through, and it names the cause instead of leaving eleven
 * 500s to be traced back to a process that was killed ten minutes earlier.
 *
 * Safe to run before the four legitimate creators: every one of them calls
 * `createTestApp()` BEFORE standing its second office up.
 *
 * ## It REFUSES. It does not clean up. Do not make it clean up.
 *
 * The convenience version of this function deletes the extra Organization and carries on —
 * "it is only a test database". Do not write it.
 *
 * A cleanup that runs automatically runs against the wrong database exactly once: a
 * mistyped `DATABASE_URL`, a `.env` copied from the wrong template, a CI job pointed at a
 * shared instance, a developer who ran the e2e suite with the dev env-file loaded. What it
 * deletes there is not a fixture — it is a real brokerage office, and every user, policy,
 * claim and invoice hanging off it. There is no version of that trade that is worth the
 * keystrokes it saves.
 *
 * Refusing costs one person one minute and tells them exactly which spec to re-run.
 * Deleting costs somebody an office. The guard is allowed to be inconvenient; that is the
 * feature, not a rough edge to be filed off.
 *
 * (`apps/api/test/tenant-prisma.ts` is pointed at `.env.test` by the e2e config, so the
 * accident is not likely here today. It does not need to be likely. It needs to be
 * impossible, and the way to make it impossible is to not write the delete.)
 */
/**
 * The database this process is actually pointed at, host and name only — never the
 * credentials, which is why this builds the string by hand rather than printing the URL.
 * Falls back to naming the variable when it is unset, because "undefined" in an error
 * message is worse than saying so.
 */
function describeDatabase(): string {
  const url = process.env.DATABASE_URL;
  if (!url) return 'the database (DATABASE_URL is not set)';
  try {
    const parsed = new URL(url);
    const name =
      parsed.pathname.replace(/^\//, '') ||
      '(no database name in DATABASE_URL)';
    return `the database "${name}" on ${parsed.host}`;
  } catch {
    return 'the database DATABASE_URL points at (unparseable)';
  }
}

async function assertOneOrganization(): Promise<void> {
  /*
   * ONE BROKERAGE OFFICE, since Module 0 item (j)'s gap closure — not one Organization.
   *
   * The invariant this guards is "anonymous signup can resolve the office", which is what
   * `OrganizationRepository.soleOrganizationIdOrThrow` answers; that query now excludes every type
   * but BROKERAGE_OFFICE, because nobody signs up into the PROVIDER organization.
   *
   * Narrowed here rather than in the seed, and that direction matters: the alternative was to stop
   * seeding the provider in db-test, which would have left the four provider-boundary tests unable
   * to run at all — a harness invariant deciding what the product may contain.
   *
   * A leaked BROKERAGE OFFICE still fails exactly as loudly as before; only the provider (and an
   * insurance company, for the same reason) is now permitted beside it.
   */
  const orgs = await rawPrisma.organization.findMany({
    where: { type: 'BROKERAGE_OFFICE' },
    select: { id: true, legalName: true, subdomain: true },
    orderBy: { createdAt: 'asc' },
  });
  if (orgs.length <= 1) return;
  const extra = orgs
    .slice(1)
    .map((o) => `${o.legalName} (${o.subdomain}, ${o.id})`)
    .join('; ');
  throw new Error(
    [
      // WHICH database, not "the test database". This message used to assert the test
      // database while reading whatever `DATABASE_URL` pointed at, and the first person to
      // hit it was running the demo seed against DEV — so the one fact she needed in order
      // to understand the refusal was the one fact the sentence got wrong.
      `${orgs.length} Organizations exist in ${describeDatabase()}, so POST /auth/signup will`,
      'refuse with a bare 500 and every spec that provisions a user will fail for no visible',
      'reason. A previous spec leaked one, by one of TWO routes: its afterAll never ran (a',
      'killed run), or its afterAll ran and EXCEEDED ITS BUDGET — vitest aborts a hook at 10s',
      'by default and the sweep is then half-done, which is what actually happened the first',
      "time this message fired. Check the owning spec's teardown budget before assuming a",
      `crash. Leftover: ${extra}.`,
      'FIX (engineer): re-run the spec that owns that id — it sweeps on entry, BEFORE',
      'createTestApp, so it heals itself — or remove the row, then run again. See',
      'docs/findings-register.md § 1.11, § 1.22 and § 1.31.',
      // The second line the first real reader needed and did not get. NEITHER demo-database
      // script routes here any more — `seed-demo.script.ts` and `seed-demo-topup.script.ts`
      // both pass `multipleOrganizationsAreExpected` — so this is a backstop rather than her
      // likely path. ⚠️ It was her path twice: once for the seed, and again on 2026-12-07 for
      // the top-up, which is why this paragraph names both commands rather than the first one
      // somebody happened to hit. A shared entry point should never hand a non-engineer a
      // remedy only an engineer can perform.
      'IF YOU WERE RUNNING THE DEMO SEED OR ITS TOP-UP (`npm run seed:demo -w api` or',
      '`npm run seed:demo:topup -w api`) AND SEE THIS: you have',
      'hit a bug, not a mistake of your own, and there is nothing safe for you to do here —',
      'the row named above may be real data. Do not delete anything. Send this whole message',
      'to an engineer.',
    ].join(' '),
  );
}

export interface CreateTestAppOptions {
  /**
   * Skips the one-Organization check. The legitimate callers are the TWO scripts that run
   * against the demo database, where two brokerage offices are the designed state:
   * `scripts/seed-demo.script.ts`, whose whole purpose is two offices, and
   * `scripts/seed-demo-topup.script.ts`, which runs after it and therefore meets both.
   *
   * ⚠️ **This said «exactly ONE legitimate caller» until 2026-12-07, and the top-up was the
   * second one arriving.** It called `createTestApp()` bare and the owner's first run of
   * `npm run seed:demo:topup -w api` died here in 246ms on her own freshly seeded database,
   * naming office B as a «Leftover». The refusal was correct; the caller asked the wrong
   * question. `scripts/demo-seed-boot-guard.spec.ts` is what stops a third script repeating it,
   * because a count in a sentence cannot enforce itself.
   *
   * It is safe there for a specific reason, not as a favour: the guard exists to catch a
   * caller that will hit `POST /auth/signup`, and neither script ever does — both create
   * Office B and every account through `rawPrisma`, deliberately, BECAUSE signup refuses once
   * a second Organization exists (see `seed-demo-core.ts`'s own comment on direct-Prisma
   * account creation, which both scripts route through). The guard's premise is simply absent
   * there.
   *
   * Without this the demo seed was a ONE-SHOT: the first run created Office B and every run
   * after it was refused by its own bootstrap, which is how the owner's first attempt at
   * `npm run seed:demo -w api` died. The README's "safe to just run it again" had been true of
   * the seeding logic and false of the thing that boots it.
   *
   * **An e2e spec must never pass this.** The four specs that legitimately stand up a second
   * office do not need it — each calls `createTestApp()` BEFORE creating theirs, and each
   * sweeps on entry so it heals itself. A spec that passes this is asking to be the victim in
   * the eleven-failures-for-no-reason story the guard was written for.
   */
  multipleOrganizationsAreExpected?: boolean;
}

export async function createTestApp(
  options: CreateTestAppOptions = {},
): Promise<INestApplication<App>> {
  if (!options.multipleOrganizationsAreExpected) await assertOneOrganization();
  const moduleFixture: TestingModule = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  const app = moduleFixture.createNestApplication();
  // Every spec is a test of decision 240/1. The demo scripts are not specs and are not watched.
  if (!options.multipleOrganizationsAreExpected) watchTheTrail(app);
  app.use(cookieParser());
  // No-ops here (NODE_ENV isn't 'production' under vitest) — registered
  // anyway so a test that sets NODE_ENV=production mid-run gets the real
  // behavior instead of a silent gap.
  app.use(securityHeaders());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      // OWNER DECISION 172. Mirrors `main.ts` — see the note there, and
      // `src/common/validation-pipe-parity.spec.ts`, which fails if the two drift apart.
      exceptionFactory: validationExceptionFactory,
    }),
  );
  // ⚠️ ONE SERVER, OPEN UNTIL THE SPEC CLOSES IT. Given a server that is not listening, supertest opens
  // it for one request and closes it after: with several requests in flight, the first to end resets
  // the others (measured: 174 of 3,600). «Two employees at once» then failed by the clock.
  await app.listen(0, '127.0.0.1');
  return app;
}
