import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';

import { createTestApp } from './utils/test-app';
import { createUserInOrganization, bearerHeader } from './utils/provider-user';
import { TEST_ORGANIZATION_ID, rawPrisma } from './tenant-prisma';
import {
  brokerageOfficeCount,
  removeSecondOffice,
  standUpSecondOffice,
} from './utils/second-office';

/**
 * «نقل العميل لموظف آخر» — OWNER DECISIONS 185 AND 187, owner message 66 §7.
 *
 * ## WHAT ONLY THIS SPEC CAN PROVE
 *
 * `transfer.service.spec.ts` (9 tests) proves the four refusals in the right order and that the
 * audit row names the right column. What it cannot prove is the thing the whole ruling is about:
 *
 *   «transfer moves visibility — the old officer without all-owners can no longer open the file;
 *    the new one can.»
 *
 * ⟶ That is `rbac-visibility.util.ts` reading `Customer.ownerUserId` on a REAL row, through two
 *   real sessions, across two real reads. A unit test with a stubbed repository asserts that one
 *   column changed; only this can assert that the CONSEQUENCE followed, which is her ruling 3's
 *   whole claim («وكل ما للعميل ينتقل معه»).
 *
 * ⛔ AND IT STANDS UP ITS OWN SECOND OFFICE rather than sampling two from the fixture — the
 * recorded message 65 §14 lesson. db-test holds ONE brokerage office, and a spec that samples two
 * fails on its own precondition with every assertion behind it skipped.
 *
 * ⚠️ WRITTEN AS THE OWNER, with `organizationId` SPELLED OUT on every row: the column's default is
 * `dbgenerated()` reading `app.current_org_id`, and the owner connection sets no tenant context.
 */
/*
 * ⚠️ A CONSTANT, NEVER TIMESTAMPED — `removeSecondOffice` in `beforeAll` is what sweeps a leftover
 * from a crashed run, and it can only sweep an id it knows. A timestamped office is one nothing
 * will ever clean up, which breaks `createTestApp` for every spec that follows.
 */
const ORG_B_ID = 'owner-transfer-e2e-office-b';
/* The ROWS may be unique per run: db-test is cumulative and `registrationNumber` is not. */
const SUFFIX = `${Date.now()}`;

const REASON = 'The officer has left the branch and the file needs an owner';

describe('«نقل العميل لموظف آخر»', () => {
  let app: INestApplication<App>;
  /** Holds `customer.owner.transfer` — the MANAGER, the one seeded holder. */
  let manager: { accessToken: string; userId: string; organizationId: string };
  /** The old owner: a sales officer with NO all-owners code, so visibility really narrows. */
  let oldOwner: { accessToken: string; userId: string; organizationId: string };
  /** The new owner: the same role, so the only difference between them is the column. */
  let newOwner: { accessToken: string; userId: string; organizationId: string };
  /** A deactivated user of this office. */
  let inactiveUserId = '';
  /** A user of office B. */
  let foreignUserId = '';

  let customerId = '';
  let leadId = '';

  beforeAll(async () => {
    /*
     * ⚠️ THE SWEEP COMES FIRST, BEFORE `createTestApp()`. That call refuses to boot while two
     * Organizations exist, so with the order the other way round the guard fires before this
     * self-heal can run and a crashed previous run leaves the suite unable to recover.
     */
    await removeSecondOffice(ORG_B_ID);

    app = await createTestApp();

    const salesRole = await rawPrisma.role.findFirstOrThrow({
      where: {
        organizationId: TEST_ORGANIZATION_ID,
        name: 'SALES_RELATIONSHIP_OFFICER',
        status: 'ACTIVE',
      },
      select: { id: true },
    });
    /*
     * ⚠️ THE SEEDED ROLE, LOOKED UP — ⛔ never `ensureRole`, which upserts a role with NO grants.
     * `BRANCH_DEPARTMENT_MANAGER` is the one seeded role holding `customer.owner.transfer`
     * (measured over all 12 roles: it and EXECUTIVE_MANAGEMENT hold all four reads this act
     * implies, and 181 ruling 1's precedent is that the second grant does not ship without a
     * word behind it).
     */
    const managerRole = await rawPrisma.role.findFirstOrThrow({
      where: {
        organizationId: TEST_ORGANIZATION_ID,
        name: 'BRANCH_DEPARTMENT_MANAGER',
        status: 'ACTIVE',
      },
      select: { id: true },
    });

    /*
     * ⚠️ EVERY ACCOUNT IN THIS OFFICE IS PROVISIONED WHILE ONE OFFICE EXISTS — the recorded
     * protocol. `POST /auth/signup` refuses to guess which office an account belongs to, and
     * `createUserInOrganization` goes through it.
     */
    manager = await createUserInOrganization(app, {
      organizationId: TEST_ORGANIZATION_ID,
      roleId: managerRole.id,
      label: 'xfer-manager',
    });
    oldOwner = await createUserInOrganization(app, {
      organizationId: TEST_ORGANIZATION_ID,
      roleId: salesRole.id,
      label: 'xfer-old',
    });
    newOwner = await createUserInOrganization(app, {
      organizationId: TEST_ORGANIZATION_ID,
      roleId: salesRole.id,
      label: 'xfer-new',
    });
    const inactive = await createUserInOrganization(app, {
      organizationId: TEST_ORGANIZATION_ID,
      roleId: salesRole.id,
      label: 'xfer-inactive',
    });
    inactiveUserId = inactive.userId;
    /*
     * ⚠️ DEACTIVATED AFTER PROVISIONING, not created inactive: `createUserInOrganization` logs in,
     * and a user who cannot sign in has no session to create. The column is what the refusal
     * reads, so flipping it afterwards is the same state by the time the test runs.
     */
    await rawPrisma.user.update({
      where: { id: inactiveUserId },
      data: { isActive: false },
    });

    /* THE RECORDS, OWNED BY THE OLD OWNER — `rbac-visibility.util.ts` gates a commercial file on
     * exactly `Customer.ownerUserId`, and it is the USER id, never the Employee id. */
    const customer = await rawPrisma.customer.create({
      data: {
        organizationId: TEST_ORGANIZATION_ID,
        customerType: 'CORPORATE',
        legalName: `Transfer Customer ${SUFFIX}`,
        registrationNumber: `XFER-${SUFFIX}`,
        registeredAddress: 'عمّان، الأردن',
        natureOfBusiness: 'تجارة عامة',
        languagePreference: 'AR',
        ownerUserId: oldOwner.userId,
      },
    });
    customerId = customer.id;

    const lead = await rawPrisma.lead.create({
      data: {
        organizationId: TEST_ORGANIZATION_ID,
        fullName: `Transfer Lead ${SUFFIX}`,
        source: 'REFERRAL',
        ownerUserId: oldOwner.userId,
      },
    });
    leadId = lead.id;

    /*
     * ⚠️ THE SECOND OFFICE IS STOOD UP **LAST**, after every account above exists. The recorded
     * order: `createTestApp()` refuses to boot while two Organizations exist, and signup refuses
     * to guess an office — so provisioning after this point breaks a dozen unrelated files.
     */
    await standUpSecondOffice(ORG_B_ID, `Owner Transfer Office B ${SUFFIX}`);
    const foreignRole = await rawPrisma.role.create({
      data: {
        organizationId: ORG_B_ID,
        name: `XFER_B_${SUFFIX}`,
        nameAr: 'دور مكتب ب',
        nameEn: 'Office B role',
        status: 'ACTIVE',
      },
    });
    const bcrypt = await import('bcryptjs');
    const foreign = await rawPrisma.user.create({
      data: {
        organizationId: ORG_B_ID,
        email: `xfer-foreign-${SUFFIX}@ibms.test`,
        fullName: 'Office B officer',
        passwordHash: await bcrypt.hash('not-used-by-this-spec', 12),
        isActive: true,
        mustChangePassword: false,
      },
    });
    foreignUserId = foreign.id;
    await rawPrisma.userRoleAssignment.create({
      data: {
        organizationId: ORG_B_ID,
        userId: foreign.id,
        roleId: foreignRole.id,
      },
    });
  }, 120_000);

  afterAll(async () => {
    /* Children first — every FK here is RESTRICT, which is the point: nothing cascades. */
    await rawPrisma.ownerTransfer.deleteMany({
      where: { recordId: { in: [customerId, leadId].filter(Boolean) } },
    });
    if (leadId) await rawPrisma.lead.deleteMany({ where: { id: leadId } });
    if (customerId) {
      await rawPrisma.customer.deleteMany({ where: { id: customerId } });
    }
    await removeSecondOffice(ORG_B_ID);
    await app?.close();
  }, 120_000);

  it('⚠️ and the office count is 2 while this spec runs, which is the contract it bends', async () => {
    expect(await brokerageOfficeCount()).toBe(2);
  });

  it('🔴 moves visibility: the old officer loses the file and the new one gains it', async () => {
    const server = app.getHttpServer();

    /*
     * ⚠️ NON-VACUITY FIRST. Without this the test below would pass against a customer the old
     * owner could never read — which is the exact shape of a green test that measures nothing.
     */
    const before = await request(server)
      .get(`/customers/${customerId}`)
      .set(...bearerHeader(oldOwner.accessToken));
    expect(before.status).toBe(200);

    const newBefore = await request(server)
      .get(`/customers/${customerId}`)
      .set(...bearerHeader(newOwner.accessToken));
    /*
     * 404 AND NOT 403 — `CustomerService` folds «not yours» into «does not exist» so the response
     * cannot be used as an existence oracle for another officer's customer id.
     */
    expect(newBefore.status).toBe(404);

    const moved = await request(server)
      .post(`/owner-transfers/CUSTOMER/${customerId}`)
      .set(...bearerHeader(manager.accessToken))
      .send({ toUserId: newOwner.userId, reason: REASON });
    expect(moved.status).toBe(201);
    expect(moved.body.fromUserId).toBe(oldOwner.userId);
    expect(moved.body.toUserId).toBe(newOwner.userId);

    /* AND BOTH DIRECTIONS AFTERWARDS, which is what «moves» means. */
    const oldAfter = await request(server)
      .get(`/customers/${customerId}`)
      .set(...bearerHeader(oldOwner.accessToken));
    expect(oldAfter.status).toBe(404);

    const newAfter = await request(server)
      .get(`/customers/${customerId}`)
      .set(...bearerHeader(newOwner.accessToken));
    expect(newAfter.status).toBe(200);
  }, 60_000);

  it('writes ONE audit row carrying the actor, both owners and the reason', async () => {
    const rows = await rawPrisma.auditLogEntry.findMany({
      where: { entityType: 'Customer', entityId: customerId, action: 'TRANSFER' },
    });
    expect(rows).toHaveLength(1);
    const row = rows[0];
    expect(row.userId).toBe(manager.userId);
    expect(
      (row.beforeValue as Record<string, unknown>).ownerUserId,
    ).toBe(oldOwner.userId);
    const after = row.afterValue as Record<string, unknown>;
    expect(after.ownerUserId).toBe(newOwner.userId);
    expect(after.reason).toBe(REASON);
  });

  it('and ONE notification, to the NEW owner only', async () => {
    const server = app.getHttpServer();

    const toNew = await request(server)
      .get('/notifications')
      .set(...bearerHeader(newOwner.accessToken));
    expect(toNew.status).toBe(200);
    const mine = (toNew.body.items as { kind: string; count: number }[]).filter(
      (i) => i.kind === 'owner_transfer_received',
    );
    expect(mine).toHaveLength(1);
    expect(mine[0].count).toBe(1);

    /*
     * ⛔ THE OLD OWNER IS NOT NOTIFIED — §7's own instruction and her ruling 3's wording
     * («يُشعَر الموظف الجديد وحده»). A book they no longer hold is something they discover on
     * their own screen; this asserts the absence rather than leaving it to the comment.
     */
    const toOld = await request(server)
      .get('/notifications')
      .set(...bearerHeader(oldOwner.accessToken));
    expect(
      (toOld.body.items as { kind: string }[]).filter(
        (i) => i.kind === 'owner_transfer_received',
      ),
    ).toHaveLength(0);

    /* AND IT CLEARS when the reader acknowledges it — the one event source in the bell. */
    const ack = await request(server)
      .post('/owner-transfers/acknowledge')
      .set(...bearerHeader(newOwner.accessToken))
      .send({});
    expect(ack.status).toBe(201);
    expect(ack.body.acknowledged).toBe(1);

    const after = await request(server)
      .get('/notifications')
      .set(...bearerHeader(newOwner.accessToken));
    expect(
      (after.body.items as { kind: string }[]).filter(
        (i) => i.kind === 'owner_transfer_received',
      ),
    ).toHaveLength(0);
  }, 60_000);

  it('🔴 a user of ANOTHER OFFICE is refused', async () => {
    const res = await request(app.getHttpServer())
      .post(`/owner-transfers/LEAD/${leadId}`)
      .set(...bearerHeader(manager.accessToken))
      .send({ toUserId: foreignUserId, reason: REASON });

    expect(res.status).toBe(422);
    expect(res.body.code).toBe('TRANSFER_TARGET_IS_ANOTHER_OFFICE');

    /* AND THE LEAD DID NOT MOVE — a refusal that still wrote would be the worst outcome. */
    const lead = await rawPrisma.lead.findUniqueOrThrow({ where: { id: leadId } });
    expect(lead.ownerUserId).toBe(oldOwner.userId);
  });

  it('a DEACTIVATED user is refused', async () => {
    const res = await request(app.getHttpServer())
      .post(`/owner-transfers/LEAD/${leadId}`)
      .set(...bearerHeader(manager.accessToken))
      .send({ toUserId: inactiveUserId, reason: REASON });

    expect(res.status).toBe(422);
    expect(res.body.code).toBe('TRANSFER_TARGET_IS_INACTIVE');
  });

  it('no reason is refused, as a FIELD failure and not as prose', async () => {
    const res = await request(app.getHttpServer())
      .post(`/owner-transfers/LEAD/${leadId}`)
      .set(...bearerHeader(manager.accessToken))
      .send({ toUserId: newOwner.userId, reason: '' });

    expect(res.status).toBe(400);
    /*
     * ⚠️ DECISION 172's SHAPE: a validation failure travels as the DECORATOR'S name plus the
     * field, never as a sentence. Asserting the code AND the field is what makes this about the
     * reason rather than about any 400.
     */
    expect(res.body.code).toBe('VALIDATION_FAILED');
    expect(
      (res.body.fields as { field: string; rule: string }[]).some(
        (f) => f.field === 'reason',
      ),
    ).toBe(true);

    /* AND A REASON SHORTER THAN THE FLOOR IS THE SAME REFUSAL — not a different one. */
    const short = await request(app.getHttpServer())
      .post(`/owner-transfers/LEAD/${leadId}`)
      .set(...bearerHeader(manager.accessToken))
      .send({ toUserId: newOwner.userId, reason: 'too short' });
    expect(short.status).toBe(400);
    expect(short.body.code).toBe('VALIDATION_FAILED');
  });

  it('🔴 and WITHOUT the code the endpoint refuses — 403, not a quiet no-op', async () => {
    /*
     * The old owner is a SALES_RELATIONSHIP_OFFICER, which does not hold
     * `customer.owner.transfer`. ⚠️ They own the lead, so this is the strongest form of the test:
     * a reader acting on their OWN record is still refused, because the permission is about the
     * ACT and not about whose record it is.
     */
    const res = await request(app.getHttpServer())
      .post(`/owner-transfers/LEAD/${leadId}`)
      .set(...bearerHeader(oldOwner.accessToken))
      .send({ toUserId: newOwner.userId, reason: REASON });

    expect(res.status).toBe(403);

    const lead = await rawPrisma.lead.findUniqueOrThrow({ where: { id: leadId } });
    expect(lead.ownerUserId).toBe(oldOwner.userId);
  });

  it('and the history reads back the one transfer that happened', async () => {
    const res = await request(app.getHttpServer())
      .get(`/owner-transfers/CUSTOMER/${customerId}`)
      .set(...bearerHeader(manager.accessToken));

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].fromUserId).toBe(oldOwner.userId);
    expect(res.body[0].toUserId).toBe(newOwner.userId);
    expect(res.body[0].transferredByUserId).toBe(manager.userId);
    expect(res.body[0].reason).toBe(REASON);
  });
});
