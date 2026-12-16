import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

/*
 * AN EXPLICIT PER-FILE TIMEOUT. This spec READS SOURCE from disk, and the cost of that under a
 * parallel run is already measured in `common/role-scope.inventory.spec.ts`: 6915ms for one such
 * pass against vitest's 5000ms default. FILE-SCOPED, never global.
 */
vi.setConfig({ testTimeout: 30_000 });

/*
 * 🔴 EVERY ROUTE AND MODEL `seed-demo-part-c.ts` NAMES REALLY EXISTS — message 71 items 10-12.
 *
 * ## WHY A SOURCE-READING SPEC IS THE ONLY TEST THIS FILE CAN HAVE
 *
 * `seed-demo-core.ts` THROWS AT MODULE SCOPE WITHOUT `DEMO_PASSWORD` — recorded in message 69 §4,
 * which is why `scripts/seed-draw.ts` exists — and `seed-demo-part-c.ts` imports it. So a test
 * cannot import Part C at all, and ⛔ setting a credential to make one possible is the single
 * thing forbidden around that variable: `ensureActor` re-hashes every demo password on every run.
 *
 * ⟶ So this reads BOTH SIDES AS TEXT and compares. That is weaker than driving the routes and it
 * is not nothing: the defects it catches are the two that actually happened while this was being
 * written, and both were silent against `tsc`.
 *
 *   1. A ROUTE THAT DOES NOT EXIST. The first version posted
 *      `/consent-records/:id/withdraw`, and withdrawal is `request-withdrawal` then
 *      `confirm-withdrawal` — the two-step statutory flow Part D M03 built. `postAs` takes a
 *      STRING, so `tsc` had nothing to say and the failure would have been a 404 inside
 *      `attempt`, counted as one more line in the run's error tally on the owner's machine.
 *
 *   2. A PRISMA MODEL UNDER THE WRONG NAME. `rawPrisma.piRiskEvent` does not exist — the model is
 *      `ProfessionalIndemnityRiskEvent`. ⚠️ THAT one `tsc` did catch, which is exactly why it is
 *      worth pinning: the typed half is safe and the STRING half is not, so a test that only
 *      covered what the compiler covers would be covering the wrong half.
 *
 * ⛔ IT ASSERTS NO ROW COUNT AND NO DATABASE STATE. Those are properties of a run the owner
 * performs, and this file is about whether the run can reach the routes it names.
 */

const HERE = __dirname;
/**
 * 🔴 EVERY SEEDER PART, FOUND BY GLOB — NOT `seed-demo-part-c.ts` BY NAME.
 *
 * This constant was one file. Message 72 item 15 added `seed-demo-part-d.ts` for the four screens
 * that held zero rows on the owner's own database, and a new file would have sat OUTSIDE every
 * property this spec enforces: its routes unchecked, its models unchecked, and «a top-up never
 * deletes» unasserted on the newest code in the directory.
 *
 * ⚠️ That is this repository's own recorded class for the FIFTH time — *«a sweep is only as wide
 * as the population it opens»* — previously a directory (`apps/api/scripts/`), a spec file named
 * after a primitive, a file that did not exist on the other side of a diff, and an api e2e file.
 * ⟶ Closed BY CONSTRUCTION rather than by remembering: a sixth part is read the day it is written.
 */
const PARTS = fs
  .readdirSync(HERE)
  .filter((n) => /^seed-demo-part-[a-z]\.ts$/.test(n))
  .sort()
  .map((n) => path.join(HERE, n));
const API_SRC = path.join(HERE, '..', 'src');
const SCHEMA = path.join(
  HERE,
  '..',
  '..',
  '..',
  'packages',
  'db',
  'prisma',
  'schema.prisma',
);

function read(file: string): string {
  return fs.readFileSync(file, 'utf8');
}

/** Every `.ts` under a directory, so the controller sweep reads all of them. */
function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (entry.name.endsWith('.controller.ts')) out.push(full);
  }
  return out;
}

/**
 * The source with its COMMENTS STRIPPED, newlines kept.
 *
 * 🔴 THE FIRST VERSION OF THIS SPEC ACCUSED ITS OWN SUBJECT'S DOCSTRING. Part C's header
 * says, in as many words, «There is no `delete` and no `deleteMany` in this file» — and the
 * delete-nothing test read that SENTENCE and refused a file that is entirely correct.
 *
 * ⟶ Fixed STRUCTURALLY rather than by rewording the comment, which is what this repository has
 * done for `check:raw-controls`, `check:css-properties` and `template-adoption.py` after paying
 * per-site for the same class five times. The next comment to mention a forbidden word costs
 * nothing.
 *
 * ⚠️ NEWLINES ARE KEPT, because a reader of a failure wants a line number and because the
 * route matcher below reads `postAs(` calls that span lines.
 */
function stripComments(src: string): string {
  const NOT_NEWLINE = /[^\n]/g;
  return src
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(NOT_NEWLINE, ' '))
    .replace(
      /(^|[^:])\/\/.*$/gm,
      (line, lead: string) => lead + ' '.repeat(line.length - lead.length),
    );
}

/*
 * ⚠️ THE PARTS ARE CONCATENATED WITH NEWLINES BETWEEN THEM, which matters for the two matchers
 * that are anchored per line: a join on '' would glue the last line of one file to the first of
 * the next and could read a route out of two halves that are not one.
 */
const source = PARTS.map((p) => stripComments(read(p))).join('\n');

/**
 * The paths Part C posts to, as `postAs(app, token, '<path>', …)` — with the id segments
 * generalised, because a template literal carries `${…}` where a route carries `:id`.
 */
function postedPaths(src: string): string[] {
  const found = new Set<string>();
  for (const m of src.matchAll(/postAs\([^,]+,[^,]+,\s*[`']([^`']+)[`']/g)) {
    found.add(m[1].replace(/\$\{[^}]+\}/g, ':id'));
  }
  return [...found].sort();
}

/**
 * Every `@Controller('x')` prefix plus every `@Post('y')` under it, as `/x/y`.
 *
 * 🔴 AND A BARE `@Controller()` COUNTS, WHICH IT DID NOT UNTIL PART F. The pattern required a
 * QUOTED prefix, so a controller that declares none was skipped whole — and five of them do,
 * carrying about twenty POST routes between them: `/sales-targets`, `/kyc-records/:id/approve`,
 * `/refunds/:id/approve`, every `/endorsements/:id/*` and every
 * `/vendors/:vendorId/data-processing-agreements`. Those routes name their full path on the
 * method precisely because the controller groups several resources.
 *
 * ⚠️ THE FAILURE WAS THE WRONG WAY ROUND, which is why it survived. A route missing from this set
 * does not make the spec silent — it makes it REFUSE a seeder that posts to a route that exists,
 * reported as «not a declared @Post route». So the first seeder to need one of those twenty would
 * have been told the api had no such endpoint, and the obvious response is to go looking for a
 * missing controller. Found by `seedSalesTargets`, which posts to `/sales-targets`.
 */
function declaredPostRoutes(): Set<string> {
  const routes = new Set<string>();
  for (const file of walk(API_SRC)) {
    const src = read(file);
    const prefix = /@Controller\(\s*(?:'([^']*)')?\s*\)/.exec(src);
    if (!prefix) continue;
    const base = `/${prefix[1] ?? ''}`.replace(/\/$/, '');
    for (const m of src.matchAll(/@Post\(\s*(?:'([^']*)')?\s*\)/g)) {
      const tail = m[1] ?? '';
      routes.add(tail === '' ? base : `${base}/${tail}`);
    }
  }
  return routes;
}

describe('every seeder part names only routes and models that exist', () => {
  /*
   * 🔴 THE POPULATION FIRST, BECAUSE A GLOB THAT MATCHES NOTHING MAKES EVERY TEST BELOW PASS.
   * `source` would be the empty string, so «every path exists» and «it deletes nothing» would
   * both be satisfied by a spec that is reading no code at all — the vacuity shape this
   * repository has paid for repeatedly, and the one a by-name constant could not have.
   */
  it('⚠️ reads every seed-demo-part-*.ts in this directory', () => {
    expect(
      PARTS.map((p) => path.basename(p)),
      'the seeder-part glob found an unexpected set. A new part must be READ by this spec the ' +
        'day it is written, which is why the population is a glob and not a name.',
      // ⚠️ A THIRD ON 2026-12-14 — `seed-demo-part-e.ts`, owner decision 200's calendar
      // (message 73 row 18). The glob found it the day it was written, which is the whole
      // reason the population is a glob and this list is a PIN rather than the source.
      //
      // ⚠️ AND A FOURTH ON 2026-12-16 — `seed-demo-part-f.ts`, the three tables no seeder had
      // ever written (`salesTarget`, `legalHold`, `disposalBatch`). It failed this pin on its
      // first run and passed the other four assertions, which is the behaviour this shape is for:
      // a new part is REVIEWED rather than admitted, and its routes and models were already held.
    ).toEqual([
      'seed-demo-part-c.ts',
      'seed-demo-part-d.ts',
      'seed-demo-part-e.ts',
      'seed-demo-part-f.ts',
    ]);
    expect(
      source.length,
      'the parts read as (almost) empty — `stripComments` or the glob broke, and every ' +
        'assertion below would then pass against nothing',
    ).toBeGreaterThan(10_000);
  });

  it('🔴 every path it POSTs to is a declared @Post route', () => {
    const posted = postedPaths(source);

    /*
     * NON-VACUITY FIRST. A matcher that stops matching reports an EMPTY list, which satisfies
     * «every path exists» and reads exactly like a clean result. This repository has paid for that
     * shape repeatedly, so a short list is a refusal rather than a pass.
     */
    expect(
      posted.length,
      'the `postAs` matcher found almost no paths, which is not a small seeder — it means this ' +
        'spec broke. Fix it before trusting it.',
    ).toBeGreaterThanOrEqual(8);

    const declared = declaredPostRoutes();
    expect(
      declared.size,
      'the controller sweep found almost no @Post routes — the matcher broke',
    ).toBeGreaterThan(100);

    const missing = posted.filter((p) => !declared.has(p));
    expect(
      missing,
      'a seed-demo-part-*.ts POSTs to a path no controller declares. `postAs` takes a STRING, so ' +
        '`tsc` cannot see this: the failure would be a 404 inside `attempt`, counted as one more ' +
        "line in the run's error tally on the owner's machine. The first version of that file " +
        'posted `/consent-records/:id/withdraw`, and withdrawal is `request-withdrawal` then ' +
        '`confirm-withdrawal`.',
    ).toEqual([]);
  });

  it('⚠️ every Prisma model it reads is in the schema', () => {
    const models = [...source.matchAll(/rawPrisma\.(\w+)\./g)].map((m) => m[1]);

    expect(
      new Set(models).size,
      'the `rawPrisma` matcher found almost no models — it broke',
    ).toBeGreaterThanOrEqual(6);

    const schema = read(SCHEMA);
    /* Prisma's client property is the model name with a lower-cased first letter. */
    const declared = new Set(
      [...schema.matchAll(/^model\s+(\w+)\s*\{/gm)].map(
        (m) => m[1][0].toLowerCase() + m[1].slice(1),
      ),
    );
    expect(declared.size, 'the schema sweep found no models').toBeGreaterThan(
      100,
    );

    const missing = [...new Set(models)].filter((m) => !declared.has(m)).sort();
    expect(
      missing,
      'a seed-demo-part-*.ts reads a Prisma model that is not in the schema. `rawPrisma.piRiskEvent` ' +
        'was one — the model is `ProfessionalIndemnityRiskEvent`.',
    ).toEqual([]);
  });

  it('⛔ and it deletes, resets and empties nothing', () => {
    /*
     * OWNER DECISION 197 RULING 5, made structural. The one thing a top-up must not do is cost the
     * owner the database she has already seeded — and this is the property that makes a re-run
     * safe, so it is asserted rather than described.
     */
    for (const forbidden of [
      'deleteMany',
      '.delete(',
      'truncate',
      'TRUNCATE',
      'migrate reset',
    ]) {
      expect(
        source.includes(forbidden),
        `a seed-demo-part-*.ts contains \`${forbidden}\`. A top-up adds; it never removes. The ` +
          'owner had already seeded her database when this was written, and ruling 5 is «ما كان ' +
          'موجودًا يُترَك».',
      ).toBe(false);
    }
  });

  it('⚠️ and every step reads before it writes, so a second run adds nothing', () => {
    /*
     * The mechanism ruling 5 asks for, asserted by SHAPE. Every exported seeding step must consult
     * the database before it posts — a `count` or a `findMany`/`findFirst` — because a step that
     * writes blind is the one that duplicates part B on the owner's second run.
     *
     * ⚠️ A STEP THAT NEVER POSTS IS EXEMPT, BY SHAPE RATHER THAN BY NAME. A reporter writes
     * nothing, so it cannot duplicate anything on a second run — `reportAgeingReach` and
     * `reportCalendarReach` are both of them.
     *
     * 🔴 AND THE NAMED FORM WAS WRONG THE FIRST TIME A SECOND REPORTER ARRIVED: this check
     * refused `reportCalendarReach` for «posting without reading first» when it posts nothing at
     * all. A per-name exemption answers for the writers that existed when it was written.
     */
    const exported = [...source.matchAll(/export async function (\w+)\(/g)].map(
      (m) => m[1],
    );
    expect(
      exported.length,
      'no exported steps found — the matcher broke',
    ).toBeGreaterThanOrEqual(7);

    const blind: string[] = [];
    for (const name of exported) {
      const start = source.indexOf(`export async function ${name}(`);
      const next = exported
        .map((n) => source.indexOf(`export async function ${n}(`))
        .filter((i) => i > start);
      const end = next.length > 0 ? Math.min(...next) : source.length;
      const body = source.slice(start, end);
      // A step that never posts writes nothing, so «read before you write» has nothing to guard.
      if (!body.includes('postAs(')) continue;
      if (!body.includes('rawPrisma.')) blind.push(name);
    }

    expect(
      blind,
      'these steps post without reading the database first, so a second run would duplicate what ' +
        'they wrote. Owner decision 197 ruling 5: read what exists and add only what is missing.',
    ).toEqual([]);
  });
});
