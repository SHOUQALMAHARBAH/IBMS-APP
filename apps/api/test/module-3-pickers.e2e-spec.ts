import { afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import type { RoleName } from '@ibms/db';
import { ensureRole, prisma } from './tenant-prisma';
import { createTestApp } from './utils/test-app';
import { freshTotp } from './utils/totp';

/**
 * Owner decision 232 ruling 2 — an insured person, a lead and a legal hold are chosen by name.
 *
 * Each case asserts a ROW comes back (a 200 with an empty list is how an owner filter hides), the
 * exact keys that leave, a role still refused, and the length floor.
 */
const PASSWORD = 'Correct-Horse-Battery-Staple-9';
let shared: INestApplication<App> | undefined;
const boot = async () => (shared ??= await createTestApp());
const uid = () => `${Date.now()}${Math.floor(Math.random() * 1e4)}`;
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

async function actor(role: RoleName): Promise<{ token: string; id: string }> {
  const http = (await boot()).getHttpServer();
  const email = `m3pick-${uid()}@ibms.test`;
  await request(http)
    .post('/auth/signup')
    .send({ fullName: 'M3 picker', email, password: PASSWORD })
    .expect(201);
  const login = await request(http)
    .post('/auth/login')
    .send({ email, password: PASSWORD })
    .expect(200);
  const { accessToken, user } = login.body as {
    accessToken: string;
    user: { id: string };
  };
  const enroll = await request(http)
    .post('/auth/mfa/totp/enroll')
    .set(bearer(accessToken))
    .expect(201);
  const { credentialId, otpAuthUri } = enroll.body as {
    credentialId: string;
    otpAuthUri: string;
  };
  const secret = new URL(otpAuthUri).searchParams.get('secret') ?? '';
  await request(http)
    .post('/auth/mfa/totp/enroll/verify')
    .set(bearer(accessToken))
    .send({ credentialId, code: await freshTotp(secret) })
    .expect(200);
  const { id: roleId } = await ensureRole(role);
  await prisma.userRoleAssignment.create({
    data: { userId: user.id, roleId },
  });
  return { token: accessToken, id: user.id };
}

async function find(path: string, token: string, q: string, status = 200) {
  const res = await request((await boot()).getHttpServer())
    .get(path)
    .query({ q })
    .set(bearer(token))
    .expect(status);
  return res.body as Record<string, unknown>[];
}

describe('decision 232 — chosen by name, never by an internal id', () => {
  afterAll(async () => {
    await shared?.close();
  });

  it('an insured person: the DPO finds them, a colleague who does not own the customer does not', async () => {
    const [owner, colleague, dpo, finance] = [
      await actor('SALES_RELATIONSHIP_OFFICER'),
      await actor('SALES_RELATIONSHIP_OFFICER'),
      await actor('DATA_PROTECTION_OFFICER'),
      await actor('FINANCE_COLLECTIONS_OFFICER'),
    ];
    const name = `مؤمَّن ${uid()}`;
    const customer = await prisma.customer.create({
      data: {
        customerType: 'CORPORATE',
        legalName: `شركة ${uid()}`,
        ownerUserId: owner.id,
      },
    });
    const person = await prisma.insuredPerson.create({
      data: { customerId: customer.id, role: 'other', fullName: name },
    });

    const path = '/insured-persons/search';
    for (const token of [dpo.token, owner.token]) {
      const rows = await find(path, token, name);
      expect(rows).toEqual([
        { id: person.id, fullName: name, customerName: customer.legalName },
      ]);
    }
    expect(await find(path, colleague.token, name)).toEqual([]);
    await find(path, finance.token, name, 403);
    await find(path, dpo.token, 'اب', 400);
    await find(path, dpo.token, '     ', 400);
  });

  it('a lead: the claims officer who records consent finds it, a colleague in sales does not', async () => {
    const [owner, colleague, claims, finance] = [
      await actor('SALES_RELATIONSHIP_OFFICER'),
      await actor('SALES_RELATIONSHIP_OFFICER'),
      await actor('CLAIMS_OFFICER'),
      await actor('FINANCE_COLLECTIONS_OFFICER'),
    ];
    const name = `محتمل ${uid()}`;
    const lead = await prisma.lead.create({
      data: {
        fullName: name,
        source: 'referral',
        ownerUserId: owner.id,
        contactPhone: '0790000000',
      },
    });
    const path = '/leads/search';
    for (const token of [claims.token, owner.token]) {
      expect(await find(path, token, name)).toEqual([
        { id: lead.id, fullName: name, status: 'NEW' },
      ]);
    }
    expect(await find(path, colleague.token, name)).toEqual([]);
    await find(path, finance.token, name, 403);
    await find(path, claims.token, 'اب', 400);
  });

  it('a legal hold: compliance is offered those in force, without whose records they cover', async () => {
    const http = (await boot()).getHttpServer();
    const [compliance, sales] = [
      await actor('COMPLIANCE_OFFICER'),
      await actor('SALES_RELATIONSHIP_OFFICER'),
    ];
    const hold = (releasedAt: Date | null) =>
      prisma.legalHold.create({
        data: {
          scope: `حجز ${uid()}`,
          reason: 'نزاع قائم',
          nextReviewDueAt: new Date(Date.now() + 1e10),
          releasedAt,
        },
      });
    const inForce = await hold(null);
    const released = await hold(new Date());
    const res = await request(http)
      .get('/legal-holds/choices')
      .set(bearer(compliance.token))
      .expect(200);
    const rows = res.body as Record<string, unknown>[];
    const row = rows.find((r) => r.id === inForce.id);
    expect(Object.keys(row ?? {}).sort()).toEqual(['id', 'placedAt', 'scope']);
    expect(rows.map((r) => r.id)).not.toContain(released.id);
    await request(http)
      .get('/legal-holds')
      .set(bearer(compliance.token))
      .expect(403);
    await request(http)
      .get('/legal-holds/choices')
      .set(bearer(sales.token))
      .expect(403);
    await prisma.legalHold.deleteMany({
      where: { id: { in: [inForce.id, released.id] } },
    });
  });
});
