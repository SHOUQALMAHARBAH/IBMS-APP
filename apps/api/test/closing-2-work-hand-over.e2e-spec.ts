import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { rawPrisma } from './tenant-prisma';
import {
  type Actor,
  removeGateFixture,
  roleWith,
  userIn,
} from './utils/gate-fixture';
import { MoneyOffice } from './utils/money-fixture';
import { createTestApp } from './utils/test-app';
import { jordanDay } from './utils/transfer';

/** ط١٧٨ (owner decision 253) — work handed to a colleague for an absence, from one day to another. */
let app: INestApplication<App>;
let o: MoneyOffice;
let away: Actor;
let colleague: Actor;
let third: Actor;
let manager: Actor;
let weak: Actor;
const customers: string[] = [];
let lead: string;
let ofThird: string;
let request: string;

const SALES = [
  'customer.read',
  'customer.360-view.read',
  'lead.list.read',
  'lead.transition',
  'kyc.capture',
  'policy.read',
  'claim.read',
  'needs-assessment.read',
];

interface Listed {
  given: View[];
  received: View[];
  others: View[];
}
interface View {
  id: string;
  state: string;
  counts: Record<string, number>;
  work: Record<string, { id: string; label: string | null }[]>;
}

const day = (from: number, to: number) => ({
  startsOn: jordanDay(from),
  endsOn: jordanDay(to),
});

beforeAll(async () => {
  app = await createTestApp();
  o = await new MoneyOffice(app, 'c2h').open();
  const sales = await roleWith(o.id, 'SAL', SALES);
  away = await userIn(app, o.id, sales, 'away');
  colleague = await userIn(app, o.id, sales, 'coll');
  third = await userIn(app, o.id, sales, 'thir');
  manager = await userIn(
    app,
    o.id,
    await roleWith(o.id, 'MGR', ['employee.hand-over']),
    'mgr',
  );
  weak = await userIn(
    app,
    o.id,
    await roleWith(o.id, 'WEA', ['employee.read']),
    'weak',
  );
  const customer = async (ownerUserId: string, legalName: string) =>
    (
      await rawPrisma.customer.create({
        data: {
          organizationId: o.id,
          customerType: 'CORPORATE',
          legalName,
          ownerUserId,
        },
      })
    ).id;
  for (const name of ['مصنع السلام', 'شركة الفجر', 'مخبز النور']) {
    customers.push(await customer(away.userId, `${name} ${o.run}`));
  }
  ofThird = await customer(third.userId, `عميل الثالث ${o.run}`);
  lead = (
    await rawPrisma.lead.create({
      data: {
        organizationId: o.id,
        fullName: `سعاد ${o.run}`,
        source: 'REFERRAL',
        ownerUserId: away.userId,
      },
    })
  ).id;
  request = (
    await rawPrisma.serviceRequest.create({
      data: {
        organizationId: o.id,
        customerId: customers[2],
        requestType: 'copy',
        detail: 'نسخة من الوثيقة',
        assignedToUserId: away.userId,
      },
    })
  ).id;
}, 180_000);
afterAll(async () => {
  await removeGateFixture([o.id]);
  await app?.close();
}, 120_000);

const give = (body: object, as = away) => o.post('/work-hand-overs', body, as);
const all = (days: object, to = colleague) => ({
  toUserId: to.userId,
  everything: true,
  ...days,
});
const opens = async (id: string, as: Actor) =>
  (await o.get(`/customers/${id}`, as)).status;
const listed = async (as: Actor) =>
  (await o.read<{ items: { id: string }[] }>('/customers', as)).items.map(
    (c) => c.id,
  );
const endAll = async () => {
  for (const row of (await o.read<Listed>('/work-hand-overs', away)).given) {
    if (row.state !== 'ENDED') {
      await o.post(`/work-hand-overs/${row.id}/end`, {}, away).expect(200);
    }
  }
};

describe('ط١٧٨ — work in a colleague’s hand for an absence', () => {
  it('🔴 from its first day he reads and works on all of it, in his own name, and it returns by itself', async () => {
    expect(await opens(customers[0], colleague)).toBe(404);
    await give(all(day(0, 5))).expect(201);

    expect(await opens(customers[0], colleague)).toBe(200);
    expect(await listed(colleague)).toEqual(expect.arrayContaining(customers));
    expect(await listed(colleague)).not.toContain(ofThird);
    // And finds it where he works: the list of leads, and the boxes that search.
    const leads = await o.read<{ items: { id: string }[] }>(
      '/leads',
      colleague,
    );
    expect(leads.items.map((l) => l.id)).toEqual([lead]);
    const found = await o.read<{ id: string }[]>(
      `/leads/search?q=${encodeURIComponent('سعاد')}`,
      colleague,
    );
    expect(found.map((l) => l.id)).toEqual([lead]);
    await o
      .post(`/leads/${lead}/transition`, { toStatus: 'CONTACTED' }, colleague)
      .expect((res) => expect(res.status).toBeLessThan(300));
    // In the name of who did it, and the lead is still the absent one's.
    const moved = await rawPrisma.auditLogEntry.findFirstOrThrow({
      where: { entityType: 'Lead', entityId: lead },
      orderBy: { occurredAt: 'desc' },
    });
    expect(moved.userId).toBe(colleague.userId);
    expect(
      (await rawPrisma.lead.findUniqueOrThrow({ where: { id: lead } }))
        .ownerUserId,
    ).toBe(away.userId);
    // The absent one reads his own as before, and it goes no further than the colleague.
    expect(await opens(customers[0], away)).toBe(200);
    expect(await opens(customers[0], third)).toBe(404);

    // The last day passes: nothing runs, and it is as it was.
    await rawPrisma.$executeRaw`ALTER TABLE "WorkHandOver" DISABLE TRIGGER USER`;
    try {
      await rawPrisma.workHandOver.updateMany({
        where: { organizationId: o.id },
        data: {
          startsOn: new Date(jordanDay(-5)),
          endsOn: new Date(jordanDay(-1)),
        },
      });
    } finally {
      await rawPrisma.$executeRaw`ALTER TABLE "WorkHandOver" ENABLE TRIGGER USER`;
    }
    expect(await opens(customers[0], colleague)).toBe(404);
    expect(await listed(colleague)).toEqual([]);
  });

  it('not before its first day; and whoever is back early takes it back', async () => {
    await give(all(day(2, 5))).expect(201);
    expect(await opens(customers[0], colleague)).toBe(404);
    await endAll();
    await give(all(day(0, 5))).expect(201);
    expect(await opens(customers[0], colleague)).toBe(200);
    const [row] = (await o.read<Listed>('/work-hand-overs', colleague))
      .received;
    await o.post(`/work-hand-overs/${row.id}/end`, {}, colleague).expect(403);
    await endAll();
    expect(await opens(customers[0], colleague)).toBe(404);
  });

  it('the records he chooses, and no others; the customer of a request comes with it', async () => {
    await give({
      toUserId: colleague.userId,
      everything: false,
      records: [
        { kind: 'customers', recordId: customers[0] },
        { kind: 'serviceRequests', recordId: request },
      ],
      ...day(0, 3),
    }).expect(201);
    expect(await opens(customers[0], colleague)).toBe(200);
    expect(await opens(customers[2], colleague)).toBe(200);
    expect(await opens(customers[1], colleague)).toBe(404);
    expect((await listed(colleague)).sort()).toEqual(
      [customers[0], customers[2]].sort(),
    );
    const [row] = (await o.read<Listed>('/work-hand-overs', colleague))
      .received;
    expect(row.counts).toMatchObject({ customers: 2, serviceRequests: 1 });
    const { work } = await o.read<View>(
      `/work-hand-overs/${row.id}`,
      colleague,
    );
    expect(work.serviceRequests.map((r) => r.id)).toEqual([request]);
    await o.get(`/work-hand-overs/${row.id}`, third).expect(404);
    const bell = await o.read<{ items: { kind: string; count: number }[] }>(
      '/notifications',
      colleague,
    );
    expect(bell.items).toContainEqual(
      expect.objectContaining({ kind: 'work_in_hand', count: 1 }),
    );
    // A file that went to a third employee meanwhile is his, and not in the colleague's hand.
    const owner = (ownerUserId: string) =>
      rawPrisma.customer.update({
        where: { id: customers[0] },
        data: { ownerUserId },
      });
    await owner(third.userId);
    expect(await opens(customers[0], colleague)).toBe(404);
    expect(await opens(customers[2], colleague)).toBe(200);
    await owner(away.userId);
    await endAll();
  });

  it('⛔ it gives no permission: who may not open customers opens none of them', async () => {
    await give(all(day(0, 3), weak)).expect(201);
    expect(await opens(customers[0], weak)).toBe(403);
    // And whoever hands over was told so before he saved.
    const offered = (await o.get('/work-hand-overs/options', away).expect(200))
      .body as { colleagues: { id: string; cannotOpen: string[] }[] };
    const closedTo = (who: Actor) =>
      offered.colleagues.find((c) => c.id === who.userId)?.cannotOpen;
    expect(closedTo(weak)).toContain('customers');
    expect(closedTo(colleague)).not.toContain('customers');
    await endAll();
  });

  it('🔴 and nobody approves through it what he prepared himself', async () => {
    const checker = await userIn(
      app,
      o.id,
      await roleWith(o.id, 'CHK', [...SALES, 'kyc.approve']),
      'chk',
    );
    await give(all(day(0, 3), checker)).expect(201);
    const kyc = await rawPrisma.kYCRecord.create({
      data: {
        organizationId: o.id,
        customerId: customers[1],
        createdByUserId: away.userId,
      },
    });
    await o.post(`/kyc-records/${kyc.id}/submit`, {}, checker).expect((res) => {
      expect([200, 201]).toContain(res.status);
    });
    const res = await o.post(`/kyc-records/${kyc.id}/approve`, {}, checker);
    expect(res.status).toBe(403);
    await endAll();
  });

  it('refuses what cannot be: the days, the colleague, a record that is not his, another’s work', async () => {
    const code = async (body: object, as = away) => {
      const res = await give(body, as);
      return (res.body as { code?: string }).code ?? res.status;
    };
    expect(await code(all(day(3, 1)))).toBe('HAND_OVER_ENDS_BEFORE_IT_BEGINS');
    expect(await code(all(day(-3, -1)))).toBe('HAND_OVER_IS_OVER');
    expect(await code(all(day(0, 400)))).toBe('HAND_OVER_TOO_LONG');
    expect(await code(all(day(0, 3), away))).toBe(
      'HAND_OVER_NEEDS_A_COLLEAGUE',
    );
    expect(
      await code({
        toUserId: colleague.userId,
        everything: false,
        records: [{ kind: 'customers', recordId: ofThird }],
        ...day(0, 3),
      }),
    ).toBe('HAND_OVER_RECORD_IS_NOT_HIS');
    const forThird = { ...all(day(0, 3)), fromUserId: third.userId };
    expect(await code(forThird)).toBe('PERMISSION_IS_NOT_HELD');
    // Somebody who may do it for him writes it when he cannot.
    await give(forThird, manager).expect(201);
    expect(await opens(ofThird, colleague)).toBe(200);
    // And nobody hands work to a colleague who is away himself.
    expect(await code(all(day(1, 2), third))).toBe(
      'HAND_OVER_COLLEAGUE_IS_AWAY',
    );
  });

  it('the database keeps who had what: it is ended, and never rewritten', async () => {
    const row = await rawPrisma.workHandOver.findFirstOrThrow({
      where: { organizationId: o.id, endedAt: null },
    });
    await expect(
      rawPrisma.workHandOver.update({
        where: { id: row.id },
        data: { toUserId: weak.userId },
      }),
    ).rejects.toThrow(/never changed/);
    await expect(
      rawPrisma.workHandOver.delete({ where: { id: row.id } }),
    ).rejects.toThrow(/never changed/);
  });
});
