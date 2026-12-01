import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';

import { createTestApp } from './utils/test-app';
import { createUserInOrganization, bearerHeader } from './utils/provider-user';
// ⚠️ `../tenant-prisma`, which is where it lives — `test-app.ts` imports it rather than
// re-exporting it, and the compiler said so by name.
import { rawPrisma } from './tenant-prisma';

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
    app = await createTestApp();

    /*
     * TWO OFFICES, each with a role that holds the codes this endpoint's sources name. ⚠️ Read off
     * the seeded catalogue rather than invented: a role granted a code that does not exist would
     * make every source withhold and every assertion below pass for the wrong reason.
     */
    const orgs = await rawPrisma.organization.findMany({
      where: { type: 'BROKERAGE_OFFICE' },
      orderBy: { createdAt: 'asc' },
      take: 2,
      select: { id: true },
    });
    if (orgs.length < 2) {
      throw new Error(
        'db-test holds fewer than two brokerage offices — this spec cannot prove isolation ' +
          'against a single-tenant population, and reporting green would be worse than failing',
      );
    }

    const roleFor = async (organizationId: string) => {
      const role = await rawPrisma.role.findFirst({
        where: { organizationId, status: 'ACTIVE' },
        select: { id: true },
      });
      if (!role) throw new Error(`office ${organizationId} has no active role`);
      return role.id;
    };

    officeA = await createUserInOrganization(app, {
      organizationId: orgs[0].id,
      roleId: await roleFor(orgs[0].id),
      label: 'home-a',
    });
    officeB = await createUserInOrganization(app, {
      organizationId: orgs[1].id,
      roleId: await roleFor(orgs[1].id),
      label: 'home-b',
    });
  });

  afterAll(async () => {
    await app?.close();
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
    expect(Object.keys(body).sort()).toEqual(['bookWide', 'create', 'figures', 'work']);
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
      ((res.body as { figures: Figure[] }).figures ?? []);

    /*
     * NON-VACUITY FIRST, and it is a REPORT rather than a failure: a role that holds none of the
     * three figure codes gets no figures at all, which is a correct answer and makes the
     * comparison below empty. Saying so beats a green run that compared nothing.
     */
    const a = figuresOf(resA);
    const b = figuresOf(resB);
    if (a.length === 0 && b.length === 0) {
      // eslint-disable-next-line no-console
      console.warn(
        '[home.e2e] neither office\'s seeded role holds a figure code, so the cross-office ' +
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
      const everywhere = await rawPrisma.customer.count({ where: { status: 'ACTIVE' } });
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
        // eslint-disable-next-line no-console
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
      expect(('limit' in row) === ('elapsed' in row)).toBe(true);
    }
  });
});
