import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { rawPrisma } from './tenant-prisma';
import { createTestApp } from './utils/test-app';
import {
  bearer,
  chainIn,
  insurerIn,
  removeGateFixture,
  roleWith,
  runTag,
  standUpOffice,
  userIn,
  type Actor,
} from './utils/gate-fixture';

/**
 * CLOSING, FIRST MESSAGE, ITEM 8 (owner decision 252 item 2) — one search, by a name or a number, where every kind
 * is found only for whoever may open it.
 */
interface Answer {
  found: {
    kind: string;
    more: boolean;
    rows: { id: string; customerName: string; reference: string | null }[];
  }[];
  nationalNumber: boolean;
}
const ALL = [
  'customer.360-view.read',
  'policy.read',
  'claim.read',
  'client-accounting.read',
  'rfq.read',
  'insurance-application.read',
  'opportunity.read',
];
const SEES_ALL = [
  'customer.all-owners.read',
  'customer-file.all-owners.read',
  'policy.all-owners.read',
  'claim.all-owners.read',
];

describe('closing 1 · item 8 — one search above every screen (e2e)', () => {
  let app: INestApplication<App>;
  const office = `c1s-${runTag()}`;
  const other = `c1s-${runTag()}`;
  // Letters only: a number in the name would be found by the number.
  const family = `الشّريدة${'أبتثجحخدذرزسشصضطظعغ'[new Date().getSeconds() % 19]}ي`;
  const name = `مؤسّسة أحمد ${family} للتجارة`;
  let manager: Actor;
  let owner: Actor;
  let colleague: Actor;
  let finance: Actor;
  let stranger: Actor;
  let customerId = '';
  let policyId = '';
  const policyNumber = `PLC-${runTag()}-77`;

  beforeAll(async () => {
    app = await createTestApp();
    for (const id of [office, other]) await standUpOffice(id, id);
    const actor = async (org: string, label: string, codes: string[]) =>
      userIn(app, org, await roleWith(org, label, codes), label.toLowerCase());
    manager = await actor(office, 'MGR', [...ALL, ...SEES_ALL]);
    owner = await actor(office, 'OWN', ALL);
    colleague = await actor(office, 'COL', ALL);
    finance = await actor(office, 'FIN', ['client-accounting.read']);
    stranger = await actor(other, 'OTH', [...ALL, ...SEES_ALL]);
    const chain = await chainIn(office, owner.userId, name);
    customerId = chain.customerId;
    const insurerId = await insurerIn(office, `شركة ${runTag()}`, null);
    const policy = await rawPrisma.policy.create({
      data: {
        organizationId: office,
        customerId,
        insurerId,
        opportunityId: chain.opportunityId,
        insuranceLine: 'Motor Comprehensive',
        policyNumber,
        status: 'ACTIVE',
        requestedPremium: '1000.000',
        placedByUserId: owner.userId,
      },
    });
    policyId = policy.id;
    await rawPrisma.claim.create({
      data: {
        organizationId: office,
        customerId,
        policyId,
        claimNumber: `CLM-${policyNumber}`,
        lossDate: new Date('2026-12-01T00:00:00Z'),
        estimatedLoss: '100.000',
      },
    });
  });
  afterAll(async () => {
    await removeGateFixture([office, other]);
    await app?.close();
  }, 120_000);

  const search = async (who: Actor, term: string) =>
    (
      await request(app.getHttpServer())
        .post('/office-search')
        .set(bearer(who.accessToken))
        .send({ term })
        .expect(200)
    ).body as Answer;
  const kinds = (a: Answer) => a.found.map((f) => f.kind);

  it.each([
    ['without its marks', () => `مؤسسة احمد ${family.replace('ّ', '')}`],
    ['with the words in another order', () => `${family} مؤسّسه`],
    ['by one word', () => family],
  ])('finds a name %s, and says what each thing is', async (_how, typed) => {
    const found = await search(manager, typed());
    expect(kinds(found)).toEqual(['CUSTOMER', 'POLICY', 'CLAIM']);
    expect(found.found[0].rows[0]).toMatchObject({
      id: customerId,
      customerName: name,
    });
  });

  it('finds a policy by a part of its number, and by digits typed on an Arabic keyboard', async () => {
    const byNumber = await search(
      manager,
      policyNumber.toLowerCase().replace('77', '٧٧'),
    );
    expect(kinds(byNumber)).toEqual(['POLICY', 'CLAIM']);
    expect(byNumber.found[0].rows[0]).toMatchObject({
      id: policyId,
      reference: policyNumber,
    });
  });

  it('finds a customer by the whole of his number in the office', async () => {
    const { customerNumber } = await rawPrisma.customer.findUniqueOrThrow({
      where: { id: customerId },
      select: { customerNumber: true },
    });
    const found = await search(manager, String(customerNumber));
    expect(found.found.find((f) => f.kind === 'CUSTOMER')?.rows[0].id).toBe(
      customerId,
    );
  });

  it('⛔ finds for each person only what he may open: his own customers, his own kinds, his own office', async () => {
    expect(kinds(await search(owner, family))).toEqual([
      'CUSTOMER',
      'POLICY',
      'CLAIM',
    ]);
    expect((await search(colleague, family)).found).toEqual([]);
    expect((await search(finance, family)).found).toEqual([]);
    expect((await search(stranger, family)).found).toEqual([]);
    const nobody = await userIn(
      app,
      office,
      await roleWith(office, 'NONE', ['training.read']),
      'none',
    );
    await request(app.getHttpServer())
      .post('/office-search')
      .set(bearer(nobody.accessToken))
      .send({ term: family })
      .expect(403);
  });

  it('⛔ a national number is not searched from here, and a name nobody typed is not listed', async () => {
    expect(await search(manager, '9871234560')).toEqual({
      found: [],
      nationalNumber: true,
    });
    expect((await search(manager, 'مؤ')).found).toEqual([]);
    // Tatweel and vowel marks alone are no word, and no word is in every name.
    expect((await search(manager, 'ــــ')).found).toEqual([]);
    expect((await search(manager, 'َُِّ')).found).toEqual([]);
  });

  it('⛔ a customer whose file is closed is found by none of it, and every search is recorded', async () => {
    await rawPrisma.customer.update({
      where: { id: customerId },
      data: { blockedOn: new Date() },
    });
    expect((await search(manager, family)).found).toEqual([]);
    await rawPrisma.customer.update({
      where: { id: customerId },
      data: { blockedOn: null },
    });
    expect(
      await rawPrisma.auditLogEntry.count({
        where: { userId: manager.userId, entityType: 'OfficeSearch' },
      }),
    ).toBeGreaterThan(4);
  });
});
