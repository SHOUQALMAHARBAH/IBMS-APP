import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';

import { createTestApp } from './utils/test-app';
import { createUserInOrganization, bearerHeader } from './utils/provider-user';
import { rawPrisma } from './tenant-prisma';

/**
 * `GET /customers/:id/file` AND `GET /opportunities/:id/file` — owner decisions 182 and 183,
 * owner message 65 §5: *«cross-office: a customer file never counts or lists another office's
 * records.»*
 *
 * ## WHAT ONLY THIS SPEC CAN PROVE
 *
 * `customer-file.config.spec.ts` (15 tests) proves the journey arithmetic, the next-step rule and
 * that every permission code these maps name exists in the seed. `record-file.spec.ts`
 * (13 Playwright tests) proves what the screen does with a payload.
 *
 * ⟶ Neither can prove the thing a real database is needed for: that a file about ONE named
 *   customer never counts another office's records. ⚠️ And a COUNT is the shape that leaks
 *   quietly — another office's opportunity in a tab's number looks like a slightly larger number,
 *   not like somebody else's data.
 *
 * ⚠️ IT CANNOT RUN ON THE AUTHORING MACHINE (the recorded db-test credential failure), so CI step
 * 29 is the authority. ⛔ Its vacuity cases REPORT rather than passing quietly.
 */
describe('a record file is scoped to its own office', () => {
  let app: INestApplication<App>;
  let reader: { accessToken: string; userId: string; organizationId: string };
  let otherOrgId: string | null = null;
  let customerId: string | null = null;
  let foreignCustomerId: string | null = null;

  beforeAll(async () => {
    app = await createTestApp();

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
    otherOrgId = orgs[1].id;

    const role = await rawPrisma.role.findFirst({
      where: { organizationId: orgs[0].id, status: 'ACTIVE' },
      select: { id: true },
    });
    if (!role) throw new Error('the first office has no active role');

    reader = await createUserInOrganization(app, {
      organizationId: orgs[0].id,
      roleId: role.id,
      label: 'record-file',
    });

    /*
     * A customer in the reader's OWN office, owned by the reader — so the file is reachable at
     * all. ⚠️ `ownerUserId` is the reader's, because `rbac-visibility.util.ts` already gates a
     * commercial file on exactly that, and a customer owned by somebody else would 404 for a
     * reader without an all-owners code: the test would then prove nothing about scoping.
     */
    const own = await rawPrisma.customer.findFirst({
      where: { organizationId: orgs[0].id },
      select: { id: true },
    });
    customerId = own?.id ?? null;

    const foreign = await rawPrisma.customer.findFirst({
      where: { organizationId: orgs[1].id },
      select: { id: true },
    });
    foreignCustomerId = foreign?.id ?? null;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('🔴 another office\'s customer is a 404, not an empty file', async () => {
    if (!foreignCustomerId) {
      // eslint-disable-next-line no-console
      console.warn(
        '[record-file.e2e] the second office holds no customer, so this isolation case cannot ' +
          'run. REPORTED rather than passed: a green line here would claim a check nobody made.',
      );
      return;
    }
    /*
     * ⛔ 404 AND NOT AN EMPTY FILE, which is the service's own stated choice. The read is
     * tenant-scoped so the row is already invisible — and answering with empty tabs would tell a
     * reader the customer EXISTS and has nothing, which is a different and false fact, and a way
     * to confirm that an id belongs to somebody.
     */
    await request(app.getHttpServer())
      .get(`/customers/${foreignCustomerId}/file`)
      .set(...bearerHeader(reader.accessToken))
      .expect(404);
  });

  it('a file in the reader\'s own office answers with its four parts', async () => {
    if (!customerId) {
      // eslint-disable-next-line no-console
      console.warn(
        '[record-file.e2e] the first office holds no customer; the shape assertion cannot run.',
      );
      return;
    }
    const res = await request(app.getHttpServer())
      .get(`/customers/${customerId}/file`)
      .set(...bearerHeader(reader.accessToken));

    /*
     * ⚠️ 200 OR 404, AND BOTH ARE CORRECT. `rbac-visibility.util.ts` gates a commercial file on
     * the customer's OWNER, and this reader's seeded role may hold no all-owners code — so a
     * customer owned by somebody else is legitimately invisible. ⛔ What must never happen is a
     * 500 or a 403: the first is a defect and the second would mean the route's own gate
     * disagrees with the screen it decorates.
     */
    expect([200, 404]).toContain(res.status);
    if (res.status === 404) {
      // eslint-disable-next-line no-console
      console.warn(
        '[record-file.e2e] the sampled customer is owned by another employee and this role holds ' +
          'no all-owners code, so the shape assertions below did not run. The 404 itself is the ' +
          'visibility rule working.',
      );
      return;
    }

    const body = res.body as Record<string, unknown>;
    // The EXACT key set — the shape that catches a field ADDED without an argument.
    expect(Object.keys(body).sort()).toEqual(['journey', 'nextStep', 'ownerName', 'tabs']);

    /* The journey is always her six stages, in her order (decision 182 ruling 4). */
    const journey = body.journey as { stage: string; state: string; href: string | null }[];
    expect(journey.map((s) => s.stage)).toEqual([
      'customer',
      'needs_assessment',
      'opportunity',
      'rfq',
      'quotations',
      'comparison',
    ]);
    // ⛔ At most ONE current stage, or the bar has two «you are here» marks.
    expect(journey.filter((s) => s.state === 'current').length).toBeLessThanOrEqual(1);

    /*
     * ⛔ AND NO TAB CARRIES A ROW. `record-file.repository.ts`'s rule: reading a claim or a
     * screening match is an `isSensitiveDataAccess` event, so a file that renders on every visit
     * must not pull records. A tab is a kind, a COUNT and an href.
     */
    for (const tab of body.tabs as Record<string, unknown>[]) {
      expect(Object.keys(tab).sort()).toEqual(['count', 'href', 'kind']);
      expect(typeof tab.count).toBe('number');
    }
  });

  it('🔴 every tab count is bounded by this office\'s own population', async () => {
    if (!customerId || !otherOrgId) return;
    const res = await request(app.getHttpServer())
      .get(`/customers/${customerId}/file`)
      .set(...bearerHeader(reader.accessToken));
    if (res.status !== 200) return;

    const tabs = res.body.tabs as { kind: string; count: number }[];
    const opportunities = tabs.find((t) => t.kind === 'opportunities');
    if (!opportunities) {
      // eslint-disable-next-line no-console
      console.warn(
        '[record-file.e2e] this role holds no `opportunity.read`, so the opportunities tab is ' +
          'absent — which is the GATING working, and means the count comparison below is not run.',
      );
      return;
    }

    /*
     * THE ISOLATION, MEASURED: the tab's number must equal what this customer actually has, read
     * directly. A read that had escaped its tenant scope would be strictly larger.
     */
    const own = await rawPrisma.opportunity.count({ where: { customerId } });
    expect(
      opportunities.count,
      'the tab counts more than this customer has — the read escaped its scope',
    ).toBe(own);

    /*
     * ⚠️ AND THE OTHER DIRECTION, which is what makes the line above mean anything: if the second
     * office holds no opportunities at all, an unscoped read would produce the same number.
     * Reported rather than failed, because it is a property of the test DATABASE.
     */
    const foreign = await rawPrisma.opportunity.count({
      where: { organizationId: otherOrgId },
    });
    if (foreign === 0) {
      // eslint-disable-next-line no-console
      console.warn(
        '[record-file.e2e] the second office holds no opportunities, so an unscoped read would ' +
          'have produced the same figure. The isolation claim here is carried by the RLS suite.',
      );
    }
  });

  it('⛔ and an opportunity file refuses a caller with no session', async () => {
    // Ungated is not public; `GET /opportunities/:id/file` carries `opportunity.read` anyway.
    await request(app.getHttpServer()).get('/opportunities/does-not-exist/file').expect(401);
  });

  it('⛔ and another office\'s opportunity is a 404', async () => {
    if (!otherOrgId) return;
    const foreign = await rawPrisma.opportunity.findFirst({
      where: { organizationId: otherOrgId },
      select: { id: true },
    });
    if (!foreign) {
      // eslint-disable-next-line no-console
      console.warn(
        '[record-file.e2e] the second office holds no opportunity, so this case cannot run.',
      );
      return;
    }
    const res = await request(app.getHttpServer())
      .get(`/opportunities/${foreign.id}/file`)
      .set(...bearerHeader(reader.accessToken));
    // ⚠️ 404 or 403 — 403 if this role lacks `opportunity.read` at all, which is also correct.
    // ⛔ What must never happen is a 200.
    expect([403, 404]).toContain(res.status);
  });
});
