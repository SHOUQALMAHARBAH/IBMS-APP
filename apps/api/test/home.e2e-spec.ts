import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';

import { createTestApp } from './utils/test-app';
import { createUserInOrganization, bearerHeader } from './utils/provider-user';
// ⚠️ `../tenant-prisma`, which is where it lives — `test-app.ts` imports it rather than
// re-exporting it, and the compiler said so by name.
import { TEST_ORGANIZATION_ID, rawPrisma } from './tenant-prisma';
import {
  brokerageOfficeCount,
  removeSecondOffice,
  standUpSecondOffice,
} from './utils/second-office';

/*
 * ⚠️ A CONSTANT, NEVER TIMESTAMPED — `removeSecondOffice` in `beforeAll` sweeps a leftover from a
 * crashed run, and it can only sweep an id it knows.
 */
const ORG_B_ID = 'home-e2e-office-b';

/*
 * OWNER MESSAGE 66 §8 — one OPEN complaint in EACH office, planted and removed by id.
 *
 * ⚠️ PLANTED RATHER THAN READ. The cross-office figure test above reads whatever db-test happens
 * to hold and guards its own non-vacuity; that works for `active_customers`, which the fixture
 * populates. ⛔ It does not work for a complaint in office B, which nothing else creates — and a
 * test that skipped itself when B had none would be the recorded vacuity-in-a-quieter-costume
 * defect (message 65 §14) in the one assertion that can detect a cross-office leak.
 *
 * ⚠️ And the SUFFIX is unique per run while the OFFICE id is a constant: db-test is cumulative, so
 * a row must not collide — but an office nothing can sweep breaks every later spec.
 */
const PLANT_SUFFIX = `${Date.now()}`;
const plantedComplaintIds: string[] = [];
const plantedRequestIds: string[] = [];
const plantedCustomerIds: string[] = [];

/**
 * `GET /home` — owner decisions 182 and 183, owner message 65 §4.
 *
 * ## WHY THIS SPEC EXISTS AND WHAT ONLY IT CAN PROVE
 *
 * `home.service.spec.ts` (20 tests) proves the GATING over a spy repository: a source reaches only
 * a holder of its own code, and «not one query ran» is assertable there.
 * `home-three-layers.spec.ts` (16 tests) proves the SCREEN over a mocked payload.
 *
 * ⟶ Neither can prove the two things that need a real database and a real HTTP boundary, which
 *   message 65's own standing rule for §4-§5 names:
 *
 *     1. **TENANT SCOPE.** *«is tenant-scoped like every other read (RLS forced). A cross-office
 *        test is written for each new endpoint.»* Every count here runs through
 *        `tenantScopeExtension`, and a count is exactly the shape that leaks quietly: a figure is
 *        a number, so a cross-office leak looks like a slightly larger number rather than like
 *        another office's customer name.
 *     2. **THE ROUTE ANSWERS AT ALL.** It is deliberately ungated, which no unit test exercises.
 *
 * ⚠️ AND IT CANNOT RUN ON THE AUTHORING MACHINE — the recorded db-test credential failure — so CI
 * step 29 is the authority for it, which is why the assertions are written to fail loudly rather
 * than to be read by somebody watching.
 */
describe('GET /home — owner decisions 182 and 183', () => {
  let app: INestApplication<App>;
  let officeA: { accessToken: string; userId: string; organizationId: string };
  let officeB: { accessToken: string; userId: string; organizationId: string };

  beforeAll(async () => {
    /*
     * ⚠️ THE SWEEP COMES FIRST, BEFORE `createTestApp()`, which refuses to boot while two
     * Organizations exist — so with the order reversed the guard fires before this self-heal can
     * run and the suite cannot recover from its own leftover.
     */
    await removeSecondOffice(ORG_B_ID);

    app = await createTestApp();

    /*
     * TWO OFFICES — AND THE SECOND ONE IS BUILT HERE, which the first version of this spec got
     * wrong in a way CI step 29 named twice.
     *
     * 🔴 FIRST IT SAMPLED the two oldest `BROKERAGE_OFFICE` rows and threw when it found fewer
     * than two, saying «reporting green would be worse than failing». The refusal was right and
     * the premise was wrong: **db-test holds ONE brokerage office**, so the spec failed on its own
     * guard rather than on the product.
     *
     * 🔴 THEN IT STOOD ONE UP AND LEFT IT THERE, which failed **154 tests across a dozen
     * unrelated files**: `createTestApp()` refuses to boot while two Organizations exist and
     * signup refuses to guess which office an account belongs to. `second-office.ts` carries the
     * protocol, and ⚠️ **the ORDER below is the half that matters** — every account is provisioned
     * while exactly ONE Organization exists, and office B is stood up only afterwards.
     *
     * ⚠️ Office A is the SEEDED default office, because its twelve roles carry real grants: a
     * fresh office gets `OFFICE_ADMINISTRATOR` alone (decision 131), and a reader holding no
     * figure code makes every assertion about a tile pass for the wrong reason.
     */
    const roleFor = async (organizationId: string, name?: string) => {
      const role = await rawPrisma.role.findFirst({
        where: { organizationId, status: 'ACTIVE', ...(name ? { name } : {}) },
        select: { id: true },
      });
      if (!role) throw new Error(`office ${organizationId} has no active role`);
      return role.id;
    };

    officeA = await createUserInOrganization(app, {
      organizationId: TEST_ORGANIZATION_ID,
      roleId: await roleFor(TEST_ORGANIZATION_ID, 'SALES_RELATIONSHIP_OFFICER'),
      label: 'home-a',
    });

    // --- Only NOW the second office, and it comes down again in `afterAll`.
    await standUpSecondOffice(ORG_B_ID, 'Home');

    /*
     * ⚠️ AND OFFICE B'S READER IS CREATED AFTER IT, which is safe where a SIGNUP would not be:
     * `createUserInOrganization` writes the row directly and then calls `POST /auth/login`, and
     * login resolves the office from the ACCOUNT rather than having to guess it.
     */
    officeB = await createUserInOrganization(app, {
      organizationId: ORG_B_ID,
      roleId: await roleFor(ORG_B_ID),
      label: 'home-b',
    });

    /*
     * OWNER MESSAGE 66 §8's office-wide sources — ONE OPEN COMPLAINT IN EACH OFFICE.
     *
     * ⚠️ LAST, after BOTH readers exist: `Customer.ownerUserId` is required, so each office's
     * customer needs an owner from its OWN office — a cross-office owner would be a row no
     * tenant scope could make sense of.
     *
     * ⚠️ And `organizationId` is SPELLED OUT on every row, because the column's default reads
     * `app.current_org_id` and this owner connection sets no tenant context.
     */
    for (const office of [
      { organizationId: TEST_ORGANIZATION_ID, ownerUserId: officeA.userId },
      { organizationId: ORG_B_ID, ownerUserId: officeB.userId },
    ]) {
      const customer = await rawPrisma.customer.create({
        data: {
          organizationId: office.organizationId,
          ownerUserId: office.ownerUserId,
          customerType: 'CORPORATE',
          legalName: `Home s8 Complaint Customer ${office.organizationId} ${PLANT_SUFFIX}`,
          registrationNumber: `H8-${office.organizationId}-${PLANT_SUFFIX}`,
          registeredAddress: 'عمّان، الأردن',
          natureOfBusiness: 'تجارة عامة',
          languagePreference: 'AR',
        },
      });
      plantedCustomerIds.push(customer.id);
      const complaint = await rawPrisma.complaint.create({
        data: {
          organizationId: office.organizationId,
          customerId: customer.id,
          issue: `Home s8 fixture complaint ${PLANT_SUFFIX}`,
          // ⛔ LOGGED and not CLOSED: a closed complaint is not open work, which is the whole
          // thing `COMPLAINT_OPEN_STATUSES` decides.
          status: 'LOGGED',
        },
      });
      plantedComplaintIds.push(complaint.id);

      /*
       * 🔴 AND AN OPEN DATA-SUBJECT REQUEST, PLANTED HERE — THE TEST BELOW HAD NONE OF ITS OWN.
       *
       * Measured 24 December (module 5). «a reader without a source’s code does not get that
       * source» asserts `dsr_open` is PRESENT for the office-A reader, and this file never created
       * a request: the assertion held only when some EARLIER spec file had left one open in the
       * default office. On a test database rebuilt from nothing, with this file running fourth,
       * it read «expected [ 'complaint_open' ] to include 'dsr_open'» — and then passed untouched
       * on a re-run, after the rest of the suite had run. Order-dependent, not flaky: the product
       * was right both times.
       *
       * ⟶ In the DEFAULT office only. Office B's reader is not asserted to see one, and a second
       * request there would be a fixture with no test reading it.
       */
      if (office.organizationId === TEST_ORGANIZATION_ID) {
        const request = await rawPrisma.dataSubjectRequest.create({
          data: {
            organizationId: office.organizationId,
            customerId: customer.id,
            type: 'ACCESS',
            requestText: `Home s8 fixture request ${PLANT_SUFFIX}`,
            intakeChannel: 'WEBSITE_FORM',
            // RECEIVED is open work — `DSR_OPEN_STATUSES` is every status with a way forward.
            status: 'RECEIVED',
            slaDueAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
          },
        });
        plantedRequestIds.push(request.id);
      }
    }
  });

  afterAll(async () => {
    await app?.close();
    /*
     * ⚠️ CHILDREN FIRST, AND BEFORE THE OFFICE COMES DOWN. `Complaint.customerId` is a
     * RESTRICT reference and `removeSecondOffice` cannot delete an office whose customer still
     * has a complaint on it — so the order here is what keeps the sweep able to run.
     */
    if (plantedRequestIds.length > 0) {
      await rawPrisma.dataSubjectRequest.deleteMany({
        where: { id: { in: plantedRequestIds } },
      });
    }
    if (plantedComplaintIds.length > 0) {
      /*
       * MODULE 12 item 4 — the database refuses to delete a complaint before its retention
       * period has passed (`Complaint_kept_for_its_period`), which is the rule working. A
       * fixture is removed the way every fixture sweep removes rows a trigger guards: inside
       * one transaction that suspends triggers for itself alone.
       */
      await rawPrisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(
          `SET LOCAL session_replication_role = replica`,
        );
        await tx.complaint.deleteMany({
          where: { id: { in: plantedComplaintIds } },
        });
      });
    }
    if (plantedCustomerIds.length > 0) {
      await rawPrisma.customer.deleteMany({
        where: { id: { in: plantedCustomerIds } },
      });
    }
    // ⛔ Office B comes down, or every later spec file pays for it.
    await removeSecondOffice(ORG_B_ID);
  }, 120_000);

  it('⚠️ and db-test holds exactly TWO offices while this file runs', async () => {
    /*
     * The contract, asserted INSIDE the file that bends it: db-test must hold exactly one
     * Organization for `createTestApp` to boot and for signup to resolve an office, and this spec
     * stands up a second for the length of its own run. ⛔ THREE would mean an earlier file leaked
     * one, and the failure belongs to THAT file rather than to the next twelve that cannot
     * provision a user.
     */
    expect(await brokerageOfficeCount()).toBe(2);
  });

  it('answers for any signed-in reader — the route is ungated on purpose', async () => {
    /*
     * ⛔ A HOME SCREEN THAT 403s IS NOT A HOME SCREEN, which is `NotificationController`'s own
     * rule one surface over. This reader's role may grant very little; the answer is still 200
     * with four arrays, and what is IN them depends on what they may already open.
     *
     * ⚠️ AND THIS IS THE ASSERTION NO UNIT TEST MAKES. `home.service.spec.ts` calls the service
     * directly, so it never passes through the guard stack that would 403.
     */
    const res = await request(app.getHttpServer())
      .get('/home')
      .set(...bearerHeader(officeA.accessToken))
      .expect(200);

    const body = res.body as Record<string, unknown>;
    // The EXACT key set, which is the shape that catches a field ADDED to this payload without an
    // argument — a pile of `toHaveProperty` calls cannot.
    expect(Object.keys(body).sort()).toEqual([
      'bookWide',
      'create',
      'figures',
      'work',
    ]);
    expect(Array.isArray(body.work)).toBe(true);
    expect(Array.isArray(body.figures)).toBe(true);
    expect(Array.isArray(body.create)).toBe(true);
    expect(Array.isArray(body.bookWide)).toBe(true);
  });

  it('⛔ refuses a caller with no session at all', async () => {
    // Ungated is not public. The route carries no `@Public()`, so the JWT guard still applies —
    // and `unguarded-routes.py` declares it as SELF-SERVICE, which is a different thing from open.
    await request(app.getHttpServer()).get('/home').expect(401);
  });

  it('🔴 a figure counts THIS office only — the cross-office test §4-§5 requires', async () => {
    /*
     * A COUNT IS THE SHAPE THAT LEAKS QUIETLY. Another office's customer NAME in a payload is
     * obvious; another office's customer in a TOTAL is a slightly larger number, and nothing about
     * reading it looks wrong.
     *
     * ⟶ So this compares each office's own answer against the row count its own tenant scope can
     *   see, rather than asserting a fixed figure: the populations differ between runs on a
     *   cumulative db-test (the recorded gotcha — never a global count in an e2e), and a hard
     *   figure would be a test that fails when somebody else's spec adds a customer.
     */
    const [resA, resB] = await Promise.all([
      request(app.getHttpServer())
        .get('/home')
        .set(...bearerHeader(officeA.accessToken))
        .expect(200),
      request(app.getHttpServer())
        .get('/home')
        .set(...bearerHeader(officeB.accessToken))
        .expect(200),
    ]);

    type Figure = { kind: string; value: number; scope: string };
    const figuresOf = (res: { body: unknown }) =>
      (res.body as { figures: Figure[] }).figures ?? [];

    /*
     * NON-VACUITY FIRST, and it is a REPORT rather than a failure: a role that holds none of the
     * three figure codes gets no figures at all, which is a correct answer and makes the
     * comparison below empty. Saying so beats a green run that compared nothing.
     */
    const a = figuresOf(resA);
    const b = figuresOf(resB);
    if (a.length === 0 && b.length === 0) {
      console.warn(
        "[home.e2e] neither office's seeded role holds a figure code, so the cross-office " +
          'comparison below is vacuous. The ISOLATION assertion that follows is not.',
      );
    }

    for (const figure of [...a, ...b]) {
      // A count is never negative, and an office-wide figure is only ever office-wide when the
      // reader holds the dashboard code — both are cheap and both have failed elsewhere.
      expect(figure.value).toBeGreaterThanOrEqual(0);
      expect(['mine', 'office']).toContain(figure.scope);
    }

    /*
     * THE ISOLATION ITSELF, measured rather than inferred: office A's `active_customers` figure
     * must equal the number of ACTIVE customers in office A, counted directly — so a read that
     * had escaped its tenant scope would be strictly larger than its own office's population.
     */
    const aFigure = a.find((f) => f.kind === 'active_customers');
    if (aFigure) {
      const own = await rawPrisma.customer.count({
        where: { organizationId: officeA.organizationId, status: 'ACTIVE' },
      });
      const everywhere = await rawPrisma.customer.count({
        where: { status: 'ACTIVE' },
      });
      expect(
        aFigure.value,
        'the figure counts more than this office has — the read escaped its tenant scope',
      ).toBeLessThanOrEqual(own);
      /*
       * ⚠️ AND THE OTHER DIRECTION, which is what makes the assertion above mean anything: if
       * every ACTIVE customer in db-test happens to belong to office A, then `own === everywhere`
       * and `<= own` would pass against a completely unscoped read. Reported rather than failed,
       * because it is a property of the test DATABASE and not of the code.
       */
      if (own === everywhere) {
        console.warn(
          '[home.e2e] every ACTIVE customer in db-test belongs to office A, so the <= assertion ' +
            'above cannot distinguish a scoped read from an unscoped one. The isolation claim is ' +
            'carried by the RLS suite, not by this line.',
        );
      }
    }
  });

  it('⛔ and no work row carries a record — counts only', async () => {
    /*
     * `home.repository.ts`'s own rule and its reason: reading a claim or a screening match is an
     * `isSensitiveDataAccess` audit event here, so a surface that renders on every sign-in must
     * not pull rows. A row on the wire would put a customer name into a payload whose only job is
     * to say how many things are waiting — and would write an audit row per navigation.
     *
     * Asserted as the EXACT key set of every row, which is the only shape that catches a field
     * added later: `toHaveProperty` passes however much else is there.
     */
    const res = await request(app.getHttpServer())
      .get('/home')
      .set(...bearerHeader(officeA.accessToken))
      .expect(200);

    type Row = Record<string, unknown>;
    for (const row of (res.body as { work: Row[] }).work) {
      const keys = Object.keys(row).sort();
      for (const key of keys) {
        expect(
          ['kind', 'count', 'href', 'elapsed', 'limit', 'severity'],
          `work row carries an undeclared field: ${key}`,
        ).toContain(key);
      }
      // ⛔ And a row with a limit has an age, and one without has neither. Both or neither.
      expect('limit' in row === 'elapsed' in row).toBe(true);
    }
  });

  /* ── OWNER MESSAGE 66 §8 — the five more sources ─────────────────────────────────────── */

  it('\u{1f534} §8 — the OFFICE-WIDE sources count THIS office only, which is the one way they could leak', async () => {
    /*
     * 🔴 THE ASSERTION §8 MOST NEEDS, AND THE ONLY ONE A UNIT TEST CANNOT MAKE.
     *
     * Three of §8's five sources are OFFICE-WIDE by design (`/complaints`, `/dsr` and
     * `/invoices` have no owner filter at all — measured). So the ownership filter is NOT what
     * keeps office B's records out of office A's home screen: `tenantScopeExtension` is, and
     * nothing else. ⟶ An office-wide count is exactly the shape where a missing tenant scope is
     * invisible, because somebody else's complaint reads as a slightly larger number.
     *
     * ⚠️ AND THE NON-VACUITY COMES FIRST: office B's rows are asserted to EXIST before office
     * A's count is read, or this passes against a database where B has nothing.
     */
    const res = await request(app.getHttpServer())
      .get('/home')
      .set(...bearerHeader(officeA.accessToken))
      .expect(200);

    const work = (res.body as { work: { kind: string; count: number }[] }).work;

    /*
     * Office B's complaint exists — written as the owner, with `organizationId` spelled out,
     * because the column's default reads `app.current_org_id` and the owner connection sets none.
     */
    const bComplaints = await rawPrisma.complaint.count({
      where: { organizationId: ORG_B_ID },
    });
    expect(
      bComplaints,
      'office B has no complaint, so this test cannot detect a leak',
    ).toBeGreaterThan(0);

    const aComplaints = await rawPrisma.complaint.count({
      where: {
        organizationId: TEST_ORGANIZATION_ID,
        status: { not: 'CLOSED' },
      },
    });

    const row = work.find((w) => w.kind === 'complaint_open');
    if (aComplaints === 0) {
      // ⛔ An empty source is OMITTED, never reported as zero — which is itself the assertion.
      expect(row).toBeUndefined();
    } else {
      expect(row?.count).toBe(aComplaints);
      // ⚠️ AND STRICTLY LESS THAN BOTH OFFICES TOGETHER, which is what «this office only» means.
      expect(row!.count).toBeLessThan(aComplaints + bComplaints);
    }
  });

  it('\u{1f534} F1 — the two receivables rows PARTITION the uncollected book, never double-count', async () => {
    /*
     * 🔴 WALK FINDING F1, AND THE ONE ASSERTION A UNIT TEST CANNOT MAKE. `collection_overdue` and
     * `invoice_awaiting_collection` are two rows over one table, and the failure that matters is
     * not a wrong number — it is ONE INVOICE COUNTED TWICE, which a mocked repository cannot show
     * because each count is a separate stub returning whatever it was told to.
     *
     * ⟶ So this reads BOTH counts out of the real database through the real queries and asserts
     *   that together they equal the uncollected book exactly — not at most it, and not at least
     *   it. An invoice in both rows makes the sum too big; one in neither makes it too small.
     *
     * ⚠️ AND IT IS SCOPED TO THIS OFFICE'S OWN INVOICES. db-test is cumulative and holds two
     * offices, so a global count would be a number about somebody else's ledger as well.
     */
    const asOf = new Date();
    const todayUtcMidnight = new Date(
      Date.UTC(asOf.getUTCFullYear(), asOf.getUTCMonth(), asOf.getUTCDate()),
    );

    /*
     * ⚠️ THE COLUMN IS CAST, NOT THE PARAMETER — AND CI IS WHAT SAID SO. `${id}::uuid` reads as a
     * cast on the bound value and Postgres answered *«operator does not exist: text = uuid»*:
     * Prisma binds the parameter and the cast lands on the wrong side of the comparison. ⟶
     * `"organizationId"::text = $1` compares two texts and needs no cast on the value at all.
     */
    const uncollected = await rawPrisma.$queryRaw<{ n: bigint }[]>`
      SELECT COUNT(*)::bigint AS n FROM (
        SELECT i.id
        FROM "Invoice" i
        LEFT JOIN "Receipt" r ON r."invoiceId" = i.id
        WHERE i."organizationId"::text = ${TEST_ORGANIZATION_ID}
        AND i."status" <> 'CANCELLED'
        GROUP BY i.id
        HAVING COALESCE(SUM(r.amount), 0) < i."totalAmount"
      ) AS x
    `;
    const total = Number(uncollected[0]?.n ?? 0);

    const late = await rawPrisma.$queryRaw<{ n: bigint }[]>`
      SELECT COUNT(*)::bigint AS n FROM (
        SELECT i.id
        FROM "Invoice" i
        LEFT JOIN "Receipt" r ON r."invoiceId" = i.id
        WHERE i."organizationId"::text = ${TEST_ORGANIZATION_ID}
          AND i."status" <> 'CANCELLED'
          AND i."dueDate" < ${todayUtcMidnight}
        GROUP BY i.id
        HAVING COALESCE(SUM(r.amount), 0) < i."totalAmount"
      ) AS x
    `;
    const notYetDue = await rawPrisma.$queryRaw<{ n: bigint }[]>`
      SELECT COUNT(*)::bigint AS n FROM (
        SELECT i.id
        FROM "Invoice" i
        LEFT JOIN "Receipt" r ON r."invoiceId" = i.id
        WHERE i."organizationId"::text = ${TEST_ORGANIZATION_ID}
          AND i."status" <> 'CANCELLED'
          AND i."dueDate" >= ${todayUtcMidnight}
        GROUP BY i.id
        HAVING COALESCE(SUM(r.amount), 0) < i."totalAmount"
      ) AS x
    `;

    /* ⚠️ NON-VACUITY FIRST: with no uncollected invoice at all, 0 + 0 === 0 passes and proves
       nothing about a partition. */
    expect(
      total,
      'this office has no uncollected invoice, so the partition cannot be observed',
    ).toBeGreaterThan(0);

    expect(Number(late[0]?.n ?? 0) + Number(notYetDue[0]?.n ?? 0)).toBe(total);
  });

  it('⚠️ §8 — a reader without a source’s code does not get that source', async () => {
    /*
     * `home.config.ts`'s rule, on the five new sources specifically: every one names the
     * permission guarding its own screen, and `HomeService` filters BEFORE any query runs.
     *
     * The office-A reader is a SALES_RELATIONSHIP_OFFICER, who holds neither `policy.check` nor
     * any `dsr.*` code — asserted against the payload rather than against the config, because the
     * config is what this is testing.
     */
    const res = await request(app.getHttpServer())
      .get('/home')
      .set(...bearerHeader(officeA.accessToken))
      .expect(200);

    const kinds = (res.body as { work: { kind: string }[] }).work.map(
      (w) => w.kind,
    );
    /*
     * 🔴 CORRECTED. This asserted the reader lacks `dsr_open` TOO, and it was written from
     * memory against a table I had already measured: a SALES_RELATIONSHIP_OFFICER **HOLDS
     * `dsr.log`** — `home-role-coverage.spec.ts` prints exactly that — so the source reaches them
     * correctly and the assertion was false about the product. CI step 29 said so by name:
     * «expected [ 'complaint_open', 'dsr_open' ] to not include 'dsr_open'».
     *
     * ⟶ The two this reader genuinely lacks are `policy_awaiting_check` (`policy.check` is the
     *   checker's) and `collection_overdue` (neither invoice code), both measured off the same
     *   generated fixture. ⚠️ And `dsr_open` is asserted PRESENT now, which is the stronger
     *   statement: §8's whole point is that a source reaches whoever holds its screen's code.
     */
    expect(kinds).not.toContain('policy_awaiting_check');
    expect(kinds).not.toContain('collection_overdue');
    expect(kinds).toContain('dsr_open');
    /*
     * ⚠️ AND A NON-VACUITY ASSERTION BESIDE IT: this reader DOES get at least one source, so
     * the two absences above are not a payload that failed to build.
     */
    expect(kinds.length).toBeGreaterThan(0);
  });
});
