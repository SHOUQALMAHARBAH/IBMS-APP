import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { rawPrisma } from './tenant-prisma';
import { createTestApp } from './utils/test-app';
import {
  type Actor,
  asAppRole,
  bearer,
  insurerIn,
  removeGateFixture,
  roleWith,
  runTag,
  standUpOffice,
  userIn,
} from './utils/gate-fixture';

/**
 * MODULE 11 items 1 and 8 — the nine records of art. 17/أ with life and general apart, the contracts
 * kept beyond the period and why, the documents nothing names with the guard that lets no more in, and
 * the request to delete a backup.
 */
const RUN = runTag();
const A = `zz-m11o-a-${RUN}`;
const B = `zz-m11o-b-${RUN}`;
const READ = ['retention-schedule.read'];

let app: INestApplication<App>;
const http = () => request(app.getHttpServer());
let reader: Actor;
let asker: Actor;
let manager: Actor;
let both: Actor;
let other: Actor;
let motor: string;
let life: string;
let insurerId: string;
let lifeCustomer: { id: string; customerNumber: number };
let motorCustomer: { id: string; customerNumber: number };
const codeOf = (res: { body: unknown }) => (res.body as { code?: string }).code;

interface Part {
  part: string;
  total: number;
  life: number;
  general: number;
  unsorted: number;
}
interface Nine {
  clause: number;
  gaps: string[];
  parts: Part[];
  periods: { category: string; months: number | null; confirmed: boolean }[];
}
const nine = async (as: Actor): Promise<Nine[]> =>
  (
    await http()
      .get('/office-records/nine')
      .set(bearer(as.accessToken))
      .expect(200)
  ).body as Nine[];
const part = async (as: Actor, name: string): Promise<Part> =>
  (await nine(as)).flatMap((r) => r.parts).find((p) => p.part === name)!;
interface Row {
  id: string;
  reference: string | null;
  customerName: string | null;
  customerNumber: number;
  customerBlocked: boolean;
}
const rows = async (as: Actor, name: string, type?: string) =>
  (
    await http()
      .get('/office-records/nine/rows')
      .query({ part: name, ...(type ? { type } : {}) })
      .set(bearer(as.accessToken))
      .expect(200)
  ).body as { items: Row[]; total: number };

const customer = (org: string, name: string, owner: string) =>
  rawPrisma.customer.create({
    data: {
      organizationId: org,
      customerType: 'INDIVIDUAL',
      legalName: name,
      ownerUserId: owner,
    },
    select: { id: true, customerNumber: true },
  });
const policy = async (
  customerId: string,
  lineId: string | null,
  number: string,
) => {
  const opportunity = await rawPrisma.opportunity.create({
    data: { organizationId: A, customerId },
    select: { id: true },
  });
  return rawPrisma.policy.create({
    data: {
      organizationId: A,
      opportunityId: opportunity.id,
      customerId,
      insurerId,
      insuranceLine: 'x',
      insuranceLineId: lineId,
      policyNumber: number,
      status: 'ACTIVE',
      requestedPremium: '1.000',
      issuedPremium: '1.000',
      inceptionDate: new Date('2025-07-01'),
      expiryDate: new Date('2026-06-30'),
      placedByUserId: reader.userId,
    },
    select: { id: true },
  });
};

beforeAll(async () => {
  app = await createTestApp();
  for (const org of [A, B]) await standUpOffice(org, org);
  reader = await userIn(app, A, await roleWith(A, 'M11O_R', READ), 'm11o-r');
  asker = await userIn(
    app,
    A,
    await roleWith(A, 'M11O_ASK', ['backup-deletion.request']),
    'm11o-a',
  );
  manager = await userIn(
    app,
    A,
    await roleWith(A, 'M11O_MGR', ['backup-deletion.approve']),
    'm11o-m',
  );
  both = await userIn(
    app,
    A,
    await roleWith(A, 'M11O_BOTH', [
      'backup-deletion.request',
      'backup-deletion.approve',
    ]),
    'm11o-both',
  );
  other = await userIn(
    app,
    B,
    await roleWith(B, 'M11O_R', [
      ...READ,
      'backup-deletion.request',
      'backup-deletion.approve',
    ]),
    'm11o-o',
  );
  const lineOf = async (category: 'LIFE' | 'GENERAL') =>
    (
      await rawPrisma.insuranceLine.findFirstOrThrow({
        where: { category },
        orderBy: { code: 'asc' },
        select: { id: true },
      })
    ).id;
  [motor, life] = [await lineOf('GENERAL'), await lineOf('LIFE')];
  insurerId = await insurerIn(A, `insurer ${RUN}`, null);
  lifeCustomer = await customer(A, `سامر الحياة ${RUN}`, reader.userId);
  motorCustomer = await customer(A, `ليث المركبات ${RUN}`, reader.userId);
  await customer(A, `بلا وثيقة ${RUN}`, reader.userId);
  await policy(lifeCustomer.id, life, `L-${RUN}`);
  await policy(motorCustomer.id, motor, `G1-${RUN}`);
  await policy(motorCustomer.id, motor, `G2-${RUN}`);
  await policy(motorCustomer.id, null, `N-${RUN}`);
}, 120_000);

afterAll(async () => {
  await removeGateFixture([A, B]);
  await app.close();
}, 120_000);

describe('item 1 — the nine records of art. 17/أ', () => {
  it('are nine, in the article’s order; the vouchers and the bank statements have a home', async () => {
    const all = await nine(reader);
    expect(all.map((r) => r.clause)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    const bank = all[7];
    expect(bank.parts.map((p) => p.part)).toEqual(['BANK_STATEMENT']);
    expect(all[6].parts.map((p) => p.part)).toContain('VOUCHER');
    expect([...all[6].gaps, ...bank.gaps]).toEqual([]);
    // Every other clause has a home, and every clause has a row in the retention table to name.
    for (const r of all) {
      expect(r.parts.length).toBeGreaterThan(0);
      expect(r.periods.length).toBeGreaterThan(0);
    }
  });

  it('life and general are apart, and what nothing sorts is counted by itself', async () => {
    expect(await part(reader, 'POLICY')).toEqual({
      part: 'POLICY',
      total: 4,
      life: 1,
      general: 2,
      unsorted: 1,
    });
    expect(await part(reader, 'CUSTOMER')).toEqual({
      part: 'CUSTOMER',
      total: 3,
      life: 1,
      general: 1,
      unsorted: 1,
    });
  });

  it('a number opens exactly the records it counted', async () => {
    const all = await nine(reader);
    for (const p of all.flatMap((r) => r.parts)) {
      expect((await rows(reader, p.part)).total, p.part).toBe(p.total);
      for (const [type, n] of [
        ['LIFE', p.life],
        ['GENERAL', p.general],
        ['UNSORTED', p.unsorted],
      ] as const) {
        expect(
          (await rows(reader, p.part, type)).total,
          `${p.part} ${type}`,
        ).toBe(n);
      }
    }
    const lifeRows = await rows(reader, 'POLICY', 'LIFE');
    expect(lifeRows.items.map((r) => r.reference)).toEqual([`L-${RUN}`]);
    expect(lifeRows.items[0].customerNumber).toBe(lifeCustomer.customerNumber);
  });

  it('a blocked customer is his number and not his name', async () => {
    await rawPrisma.customer.update({
      where: { id: lifeCustomer.id },
      data: { blockedOn: new Date('2026-01-01') },
    });
    try {
      const [row] = (await rows(reader, 'POLICY', 'LIFE')).items;
      expect(row).toMatchObject({
        customerName: null,
        customerBlocked: true,
        customerNumber: lifeCustomer.customerNumber,
      });
    } finally {
      await rawPrisma.customer.update({
        where: { id: lifeCustomer.id },
        data: { blockedOn: null },
      });
    }
  });

  it('is refused to whoever may not read the retention table, and another office reads its own', async () => {
    for (const path of [
      '/office-records/nine',
      '/office-records/nine/rows?part=POLICY',
      '/office-records/kept-longer',
      '/office-records/documents-without-an-owner',
    ]) {
      await http().get(path).set(bearer(asker.accessToken)).expect(403);
    }
    expect((await part(other, 'POLICY')).total).toBe(0);
    expect((await rows(other, 'POLICY')).items).toEqual([]);
  });
});

describe('item 8 — the contracts kept beyond the period, with the reason', () => {
  interface Kept {
    cause: string;
    policyNumber: string | null;
    reason: string;
    basis: string | null;
    keptUntil: string | null;
  }
  const kept = async (as: Actor) =>
    (
      await http()
        .get('/office-records/kept-longer')
        .set(bearer(as.accessToken))
        .expect(200)
    ).body as Kept[];

  it('one line per contract: an extension with its basis and last day, a court hold with neither; an ended one leaves', async () => {
    expect(await kept(reader)).toEqual([]);
    const until = new Date(Date.now() + 400 * 86_400_000);
    await rawPrisma.retentionExtension.create({
      data: {
        organizationId: A,
        recordCategory: 'CustomerFile',
        recordId: motorCustomer.id,
        extendedUntil: until,
        basis: 'LEGISLATIVE_PROVISION',
        note: 'بطلب من مدقق الحسابات',
        legislativeInstrument: 'x',
        legislativeArticle: '1',
        extendedByUserId: reader.userId,
      },
    });
    const hold = await rawPrisma.legalHold.create({
      data: {
        organizationId: A,
        scope: 'قضية',
        reason: 'كتاب محكمة',
        nextReviewDueAt: until,
        customerId: lifeCustomer.id,
      },
    });
    const list = await kept(reader);
    expect(
      list
        .filter((k) => k.cause === 'EXTENSION')
        .map((k) => k.policyNumber)
        .sort(),
    ).toEqual([`G1-${RUN}`, `G2-${RUN}`, `N-${RUN}`].sort());
    expect(list.filter((k) => k.cause === 'COURT_HOLD')).toMatchObject([
      { policyNumber: `L-${RUN}`, reason: 'كتاب محكمة', keptUntil: null },
    ]);
    expect(await kept(other)).toEqual([]);
    await rawPrisma.legalHold.update({
      where: { id: hold.id },
      data: { releasedAt: new Date() },
    });
    expect((await kept(reader)).some((k) => k.cause === 'COURT_HOLD')).toBe(
      false,
    );
  });
});

describe('item 8 — a document that belongs to nothing', () => {
  const insert = (id: string, category: string, extra = '') =>
    asAppRole(A, [
      `INSERT INTO "Document" ("id","organizationId","category","classification","fileName","storageRef","uploadedByUserId"${extra ? ',"customerId"' : ''})
       VALUES ('${id}','${A}','${category}','INTERNAL','f.pdf','x','${reader.userId}'${extra ? `,'${extra}'` : ''})`,
      // The guard looks when the transaction ends; asking for it now is the same check.
      `SET CONSTRAINTS "Document_belongs_to_something" IMMEDIATE`,
    ]);

  it('is refused by the database, and the same document with a customer is let in', async () => {
    const refused = await insert(`orphan-${RUN}`, 'OTHER');
    expect(refused.error).toMatch(/Document_belongs_to_something/);
    const kept = await insert(`owned-${RUN}`, 'OTHER', motorCustomer.id);
    expect(kept.error ?? null).toBeNull();
  });

  it('a paper stored before the record that will name it is listed, with who stored it, until it is named', async () => {
    await rawPrisma.document.create({
      data: {
        id: `loose-${RUN}`,
        organizationId: A,
        category: 'EMPLOYEE_FILE_PAPER',
        classification: 'INTERNAL',
        fileName: 'شهادة.pdf',
        storageRef: 'x',
        uploadedByUserId: reader.userId,
      },
    });
    const list = async (as: Actor) =>
      (
        await http()
          .get('/office-records/documents-without-an-owner')
          .set(bearer(as.accessToken))
          .expect(200)
      ).body as { id: string; uploadedByName: string | null }[];
    expect((await list(reader)).map((d) => d.id)).toEqual([`loose-${RUN}`]);
    expect((await list(reader))[0].uploadedByName).not.toBeNull();
    expect(await list(other)).toEqual([]);
    await rawPrisma.document.update({
      where: { id: `loose-${RUN}` },
      data: { customerId: motorCustomer.id },
    });
    expect(await list(reader)).toEqual([]);

    // A paper sent by itself (module 7) is given a day: the form it was chosen for may still be open.
    const DAY = 24 * 60 * 60 * 1000;
    for (const [id, age] of [
      [`sent-today-${RUN}`, DAY - 60_000],
      [`left-behind-${RUN}`, DAY + 60_000],
    ] as const)
      await rawPrisma.document.create({
        data: {
          id,
          organizationId: A,
          category: 'UNFILED_PAPER',
          classification: 'HIGHLY_CONFIDENTIAL',
          fileName: 'هوية.pdf',
          storageRef: 'x',
          uploadedByUserId: reader.userId,
          createdAt: new Date(Date.now() - age),
        },
      });
    expect((await list(reader)).map((d) => d.id)).toEqual([
      `left-behind-${RUN}`,
    ]);
  });
});

describe('item 8 — deleting a backup is a request the office manager answers', () => {
  const ask = (as: Actor, body: object = {}) =>
    http()
      .post('/backup-deletions')
      .set(bearer(as.accessToken))
      .send({
        backupReference: `نسخة ${RUN}`,
        backupTakenOn: '2026-01-31',
        reason: 'انتهت مدة حفظها عندنا',
        ...body,
      });
  const answer = (as: Actor, id: string, body: object) =>
    http()
      .post(`/backup-deletions/${id}/decision`)
      .set(bearer(as.accessToken))
      .send(body);
  const list = async (as: Actor) =>
    (
      await http()
        .get('/backup-deletions')
        .set(bearer(as.accessToken))
        .expect(200)
    ).body as { id: string; decision: string | null; decisionReason: string }[];

  it('refuses a day that has not come, a short reason, and whoever may not ask', async () => {
    const future = await ask(asker, { backupTakenOn: '2099-01-01' });
    expect(future.status).toBe(422);
    expect(codeOf(future)).toBe('BACKUP_DATE_IN_THE_FUTURE');
    await ask(asker, { reason: 'قصير' }).expect(400);
    await ask(manager).expect(403);
    await ask(reader).expect(403);
  });

  it('a refusal needs its reason; one answer stands; whoever asked may not answer', async () => {
    const { id } = (await ask(asker).expect(201)).body as { id: string };
    await answer(asker, id, { decision: 'APPROVED' }).expect(403);
    const bare = await answer(manager, id, { decision: 'REFUSED' });
    expect(codeOf(bare)).toBe('BACKUP_REFUSAL_NEEDS_A_REASON');
    await answer(manager, id, {
      decision: 'REFUSED',
      reason: 'هذه آخر نسخة عندنا',
    }).expect(201);
    const again = await answer(manager, id, { decision: 'APPROVED' });
    expect(again.status).toBe(409);
    expect(codeOf(again)).toBe('BACKUP_REQUEST_ALREADY_DECIDED');
    expect((await list(asker)).find((r) => r.id === id)).toMatchObject({
      decision: 'REFUSED',
      decisionReason: 'هذه آخر نسخة عندنا',
    });
    expect(await list(other)).toEqual([]);
    await answer(other, id, { decision: 'APPROVED' }).expect(404);
  });

  it('one person in both halves: refused in a separated office, recorded with a reason in a combined one', async () => {
    const { id } = (await ask(both).expect(201)).body as { id: string };
    expect(
      codeOf(await answer(both, id, { decision: 'APPROVED' }).expect(403)),
    ).toBe('SECOND_PERSON_REQUIRED');
    await rawPrisma.organization.update({
      where: { id: A },
      data: {
        dutySegregationMode: 'COMBINED',
        dutySegregationModeDeclaredAt: new Date(),
        dutySegregationModeDeclaredByUserId: both.userId,
      },
    });
    await answer(both, id, {
      decision: 'APPROVED',
      combinedDutyReason: 'مكتب من شخص واحد',
    }).expect(201);
    const row = (await list(both)).find((r) => r.id === id) as unknown as {
      decision: string;
      combinedDutyAct: { reason: string };
    };
    expect(row.decision).toBe('APPROVED');
    expect(row.combinedDutyAct.reason).toBe('مكتب من شخص واحد');
  });
});

describe('item 3 — what the anti-money-laundering instructions keep, five years at least', () => {
  interface Kind {
    kind: string;
    months: number;
    confirmed: boolean;
    counts: { noClock: number; keeping: number; past: number } | null;
  }
  const kinds = async (as: Actor) =>
    Object.fromEntries(
      (
        (
          await http()
            .get('/office-records/aml')
            .set(bearer(as.accessToken))
            .expect(200)
        ).body as Kind[]
      ).map((k) => [k.kind, k]),
    );
  let traineeId: string | undefined;
  const course = async (
    endsOn: string | null,
    kind: 'AML' | 'PROFESSIONAL',
  ) => {
    traineeId ??= (
      await rawPrisma.employee.create({
        data: {
          organizationId: A,
          fullName: `متدرب ${RUN}`,
          nationalIdEnc: `not-a-real-id-${RUN}`,
        },
        select: { id: true },
      })
    ).id;
    await rawPrisma.trainingCourse.create({
      data: {
        organizationId: A,
        employeeId: traineeId,
        kind,
        title: `دورة ${RUN}`,
        endsOn: endsOn === null ? null : new Date(endsOn),
      },
    });
  };

  it('each kind counts from its own start; without an end nothing is counted', async () => {
    const leaver = await customer(A, `قديم ${RUN}`, reader.userId);
    const kyc = (customerId: string) =>
      rawPrisma.kYCRecord.create({
        data: { organizationId: A, customerId, createdByUserId: reader.userId },
      });
    const before = await kinds(reader);
    const today = new Date();
    const yearsAgo = (years: number, days: number) => {
      const d = new Date(
        Date.UTC(
          today.getUTCFullYear() - years,
          today.getUTCMonth(),
          today.getUTCDate() + days,
        ),
      );
      return d.toISOString().slice(0, 10);
    };
    // Two sides of the five years, one with no end, and a course that is not about this law.
    await course(yearsAgo(5, 3), 'AML');
    await course(yearsAgo(5, -3), 'AML');
    await course(null, 'AML');
    await course(yearsAgo(6, 0), 'PROFESSIONAL');
    // A customer who is still served has no clock, whenever his file was opened.
    await kyc(leaver.id);
    const mid = await kinds(reader);
    expect(mid.TRAINING.counts).toEqual({ noClock: 1, keeping: 1, past: 1 });
    expect(mid.DUE_DILIGENCE.counts!.noClock).toBe(
      before.DUE_DILIGENCE.counts!.noClock + 1,
    );
    // He leaves: his papers begin on that day, and his neighbour's do not.
    await rawPrisma.customerDeparture.create({
      data: {
        organizationId: A,
        customerId: leaver.id,
        leftOn: new Date(yearsAgo(1, 0)),
        recordedByUserId: reader.userId,
      },
    });
    const after = await kinds(reader);
    expect(after.DUE_DILIGENCE.counts).toEqual({
      noClock: before.DUE_DILIGENCE.counts!.noClock,
      keeping: before.DUE_DILIGENCE.counts!.keeping + 1,
      past: before.DUE_DILIGENCE.counts!.past,
    });
    // How many reports went to the Unit is nobody's here.
    expect(after.UNIT_REPORTS.counts).toBeNull();
    expect(Object.values(after).every((k) => k.months >= 60)).toBe(true);
  });

  it('the office may keep longer, and only a confirmed period counts', async () => {
    const row = await rawPrisma.retentionScheduleItem.create({
      data: {
        organizationId: A,
        recordCategory: 'AmlTraining',
        retentionPeriodMonths: 84,
        legalBasis: 'x',
      },
      select: { id: true },
    });
    expect((await kinds(reader)).TRAINING).toMatchObject({
      months: 60,
      confirmed: false,
    });
    await rawPrisma.retentionScheduleItem.update({
      where: { id: row.id },
      data: {
        confirmedByLegalCounselAt: new Date(),
        confirmedByLegalCounselByUserId: reader.userId,
      },
    });
    const longer = (await kinds(reader)).TRAINING;
    expect([longer.months, longer.confirmed]).toEqual([84, true]);
    expect(longer.counts).toEqual({ noClock: 1, keeping: 2, past: 0 });
  });

  it('is refused without the retention table’s codes, and another office reads its own', async () => {
    await http()
      .get('/office-records/aml')
      .set(bearer(asker.accessToken))
      .expect(403);
    expect((await kinds(other)).TRAINING.counts).toEqual({
      noClock: 0,
      keeping: 0,
      past: 0,
    });
  });
});
