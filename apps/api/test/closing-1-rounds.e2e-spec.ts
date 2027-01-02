import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { PrivacyProgramScheduler } from '../src/modules/privacy-program/privacy-program.scheduler';
import { rawPrisma } from './tenant-prisma';
import {
  type Actor,
  removeGateFixture,
  roleWith,
  userIn,
} from './utils/gate-fixture';
import { RoundsOffice } from './utils/closing-1-office';
import { codeOf } from './utils/money-fixture';
import { createTestApp } from './utils/test-app';
import { jordanDay } from './utils/transfer';

/** CLOSING STAGE 1, PART 3 — what an office does again and again for its privacy, and its random samples. */
let app: INestApplication<App>;
let o: RoundsOffice;
let other: RoundsOffice;
let dpo: Actor;
let dpo2: Actor;
let otherDpo: Actor;
let nobody: Actor;
let amman = '';
let irbid = '';
let sales = '';

interface Place {
  id: string | null;
  name: string | null;
  last: { doneOn: string; result: string; by: string } | null;
  dueOn: string | null;
  state: string;
}
interface Rounds {
  due: number;
  rounds: { kind: string; state: string; dueOn: string; places: Place[] }[];
  branches: { id: string }[];
  departments: { id: string }[];
}
interface Item {
  id: string;
  thing: {
    type: string;
    id?: string;
    number?: string;
    customer?: { number: number; name: string | null };
  };
  result: string | null;
  note: string | null;
  checkedBy: string | null;
}
interface Samples {
  total: number;
  nextOn: string | null;
  hasPeriod: boolean;
  mayDraw: boolean;
  waiting: number;
  year: { clean: number; faults: number };
  items: {
    periodStart: string;
    periodEnd: string;
    outOf: number;
    items: Item[];
  }[];
}
interface Bell {
  items: { kind: string; count: number; href: string | null }[];
}

const roundOf = async (kind: string) =>
  (await o.read<Rounds>('/privacy-rounds', dpo)).rounds.find(
    (r) => r.kind === kind,
  )!;
const samplesOf = (kind: string, who = dpo, office = o) =>
  office.read<Samples>(`/privacy-rounds/samples?kind=${kind}`, who);
const rung = async (kind: string, who: Actor, office = o) =>
  (await office.read<Bell>('/notifications', who)).items.find(
    (i) => i.kind === kind,
  );

async function form(office: RoundsOffice, by: Actor, data: object = {}) {
  const sheet = await rawPrisma.officeForm.create({
    data: {
      organizationId: office.id,
      name: 'طلب تأمين مركبة',
      origin: 'BUILT',
      purpose: 'APPLICATION',
    },
  });
  const version = await rawPrisma.officeFormVersion.create({
    data: {
      organizationId: office.id,
      formId: sheet.id,
      version: 1,
      title: 'طلب تأمين مركبة',
      state: 'ACTIVE',
    },
  });
  const customer = await rawPrisma.customer.create({
    data: {
      organizationId: office.id,
      customerType: 'CORPORATE',
      legalName: 'شركة النور للتجارة',
      ownerUserId: by.userId,
    },
  });
  const line = await rawPrisma.insuranceLine.findFirstOrThrow();
  return rawPrisma.filledForm.create({
    data: {
      organizationId: office.id,
      formId: sheet.id,
      versionId: version.id,
      applicationKind: 'NEW',
      customerId: customer.id,
      insuranceLineId: line.id,
      createdByUserId: by.userId,
      ...data,
    },
  });
}

/** The last sample is moved back, as if it was drawn that many days ago. */
async function sampleAged(kind: 'APPLICATION_FORMS', days: number) {
  await rawPrisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`SET LOCAL session_replication_role = replica`);
    const rows = await tx.privacySample.findMany({
      where: { organizationId: o.id, kind },
    });
    for (const row of rows) {
      await tx.privacySample.update({
        where: { id: row.id },
        data: {
          periodStart: new Date(row.periodStart.getTime() - days * 86_400_000),
          periodEnd: new Date(row.periodEnd.getTime() - days * 86_400_000),
          drawnAt: new Date(row.drawnAt.getTime() - days * 86_400_000),
        },
      });
    }
  });
}

beforeAll(async () => {
  app = await createTestApp();
  o = await new RoundsOffice(app, 'rounds').open();
  other = await new RoundsOffice(app, 'rounds2').open();
  const role = await roleWith(o.id, 'DPO', ['privacy-round.record']);
  dpo = await userIn(app, o.id, role, 'dpo');
  dpo2 = await userIn(app, o.id, role, 'dpo2');
  otherDpo = await userIn(
    app,
    other.id,
    await roleWith(other.id, 'DPO', ['privacy-round.record']),
    'dpo3',
  );
  nobody = await userIn(
    app,
    o.id,
    await roleWith(o.id, 'NONE', ['customer.read']),
    'nobody',
  );
  await o.durations(dpo, 40);
  await other.durations(otherDpo, 0);
  const branch = (nameAr: string, deactivatedAt: Date | null = null) =>
    rawPrisma.branch.create({
      data: { organizationId: o.id, nameAr, deactivatedAt },
    });
  amman = (await branch('فرع عمّان')).id;
  irbid = (await branch('فرع إربد')).id;
  await branch('فرع أُغلق', new Date());
  sales = (
    await rawPrisma.department.create({
      data: {
        organizationId: o.id,
        nameAr: 'المبيعات',
        createdAt: new Date(Date.now() - 40 * 86_400_000),
      },
    })
  ).id;
}, 120_000);

afterAll(async () => {
  await removeGateFixture([o.id, other.id]);
  await app?.close();
}, 120_000);

describe('the rounds', () => {
  it('shows the eight, the late ones first, each counted from the day it was first asked', async () => {
    const list = await o.read<Rounds>('/privacy-rounds', dpo);
    expect(list.rounds).toHaveLength(8);
    expect(list.rounds[0].kind).toBe('CABINET_INSPECTION');
    expect(list.rounds[0].state).toBe('LATE');
    expect(list.rounds[0].places.map((p) => p.name).sort()).toEqual([
      'فرع إربد',
      'فرع عمّان',
    ]);
    expect(list.due).toBe(2);
    expect(
      (await roundOf('ELECTRONIC_RECORDS_REVIEW')).places[0],
    ).toMatchObject({ name: 'المبيعات', last: null, state: 'COMING' });
    // An office that opened today is late in nothing.
    expect((await other.read<Rounds>('/privacy-rounds', otherDpo)).due).toBe(0);
  });

  it('rings for whoever holds the code, and for nobody else', async () => {
    expect(await rung('privacy_round_due', dpo)).toMatchObject({
      count: 2,
      href: '/privacy-rounds',
    });
    expect(await rung('privacy_round_due', nobody)).toBeUndefined();
  });

  it('refuses a day to come, a fault with no words, and an inspection of no branch', async () => {
    const entry = {
      kind: 'CABINET_INSPECTION',
      doneOn: jordanDay(),
      branchId: amman,
      result: 'IN_ORDER',
    };
    const refused = async (body: object) =>
      codeOf(await o.post('/privacy-rounds', dpo, body).expect(422));
    expect(await refused({ ...entry, doneOn: jordanDay(1) })).toBe(
      'REGULATORY_DATE_IN_FUTURE',
    );
    expect(await refused({ ...entry, result: 'FAULT_FOUND' })).toBe(
      'PRIVACY_ROUND_FAULT_NEEDS_FINDINGS',
    );
    expect(await refused({ ...entry, branchId: undefined })).toBe(
      'PRIVACY_ROUND_NEEDS_A_BRANCH',
    );
    expect(
      await refused({
        kind: 'PAPER_RECORDS_REVIEW',
        doneOn: jordanDay(),
        result: 'IN_ORDER',
      }),
    ).toBe('PRIVACY_ROUND_NEEDS_A_DEPARTMENT');
    // Another office's branch is no branch here.
    expect(
      codeOf(
        await other
          .post('/privacy-rounds', otherDpo, {
            ...entry,
            branchId: undefined,
          })
          .expect(201),
      ),
    ).toBeUndefined();
    await o.post('/privacy-rounds', nobody, entry).expect(403);
  });

  it('records each branch by itself and counts the next day from the day it was done', async () => {
    await o
      .post('/privacy-rounds', dpo, {
        kind: 'CABINET_INSPECTION',
        doneOn: jordanDay(),
        branchId: amman,
        result: 'FAULT_FOUND',
        findings: 'خزانة الطابق الثاني بلا قفل',
        actionTaken: 'طُلب قفل جديد',
      })
      .expect(201);
    const round = await roundOf('CABINET_INSPECTION');
    const done = round.places.find((p) => p.id === amman)!;
    expect(done.last).toMatchObject({
      doneOn: jordanDay(),
      result: 'FAULT_FOUND',
    });
    expect(done.state).toBe('COMING');
    expect(round.places[0].id).toBe(irbid);
    expect(round.state).toBe('LATE');
    expect((await o.read<Rounds>('/privacy-rounds', dpo)).due).toBe(1);

    const history = await o.read<{
      total: number;
      items: { place: string; findings: string }[];
    }>('/privacy-rounds/history?kind=CABINET_INSPECTION', dpo);
    expect(history.total).toBe(1);
    expect(history.items[0]).toMatchObject({
      place: 'فرع عمّان',
      findings: 'خزانة الطابق الثاني بلا قفل',
    });
  });

  it('is never edited', async () => {
    await expect(
      rawPrisma.privacyRound.updateMany({
        where: { organizationId: o.id },
        data: { findings: 'شيء آخر' },
      }),
    ).rejects.toThrow();
  });

  it('gives no day when the office has no row for the round', async () => {
    await o.retire('standards_review');
    expect(await roundOf('STANDARDS_REVIEW')).toMatchObject({
      dueOn: null,
      state: 'NO_PERIOD',
    });
  });

  it('records a round for a department, and for the office once', async () => {
    await o
      .post('/privacy-rounds', dpo, {
        kind: 'ELECTRONIC_RECORDS_REVIEW',
        doneOn: jordanDay(-1),
        departmentId: sales,
        result: 'IN_ORDER',
      })
      .expect(201);
    expect(
      (await roundOf('ELECTRONIC_RECORDS_REVIEW')).places[0].last?.doneOn,
    ).toBe(jordanDay(-1));
    await o
      .post('/privacy-rounds', dpo, {
        kind: 'NOTICES_REVIEW',
        doneOn: jordanDay(),
        result: 'IN_ORDER',
      })
      .expect(201);
    expect((await roundOf('NOTICES_REVIEW')).places).toHaveLength(1);
  });
});

describe('the samples', () => {
  it('draws five of the forms that count, and two at once draw one sample', async () => {
    await Promise.all(Array.from({ length: 7 }, () => form(o, dpo)));
    await form(o, dpo, {
      state: 'CANCELLED',
      cancelledAt: new Date(),
      cancelledByUserId: dpo.userId,
      cancelReason: 'كُتب مرّتين',
    });
    await form(other, otherDpo);

    const both = await Promise.all([
      o.post('/privacy-rounds/samples', dpo, { kind: 'APPLICATION_FORMS' }),
      o.post('/privacy-rounds/samples', dpo2, { kind: 'APPLICATION_FORMS' }),
    ]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(codeOf(both.find((r) => r.status === 409)!)).toBe(
      'PRIVACY_SAMPLE_ALREADY_DRAWN',
    );

    const list = await samplesOf('APPLICATION_FORMS');
    expect(list.total).toBe(1);
    expect(list.items[0].outOf).toBe(7);
    expect(list.items[0].items).toHaveLength(5);
    expect(new Set(list.items[0].items.map((i) => i.thing.id)).size).toBe(5);
    expect(list.waiting).toBe(5);
    expect(list.mayDraw).toBe(false);
    expect(list.nextOn).toBe(jordanDay(7));
    expect(await rung('privacy_sample_to_check', dpo)).toMatchObject({
      count: 5,
    });
  });

  it('checks each once: a fault needs its note, and a second answer is refused', async () => {
    const [first, second] = (await samplesOf('APPLICATION_FORMS')).items[0]
      .items;
    const check = (id: string, body: object, who = dpo) =>
      o.post(`/privacy-rounds/samples/items/${id}/check`, who, body);
    expect(
      codeOf(await check(first.id, { result: 'FAULT_FOUND' }).expect(422)),
    ).toBe('PRIVACY_SAMPLE_FAULT_NEEDS_A_NOTE');
    await check(first.id, {
      result: 'FAULT_FOUND',
      note: 'بلا إشعار خصوصية',
    }).expect(200);
    const both = await Promise.all([
      check(second.id, { result: 'IN_ORDER' }),
      check(second.id, { result: 'IN_ORDER' }, dpo2),
    ]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(codeOf(both.find((r) => r.status === 409)!)).toBe(
      'PRIVACY_SAMPLE_ITEM_ALREADY_CHECKED',
    );
    const after = await samplesOf('APPLICATION_FORMS');
    expect(after.year).toEqual({ clean: 1, faults: 1 });
    expect(after.waiting).toBe(3);
    // Another office finds nothing here.
    await other
      .post(`/privacy-rounds/samples/items/${first.id}/check`, otherDpo, {
        result: 'IN_ORDER',
      })
      .expect(404);
    await check(first.id, { result: 'IN_ORDER' }, nobody).expect(403);
  });

  it('names a customer whose file was closed after the draw by his number alone', async () => {
    const [{ id: itemId }] = (await samplesOf('APPLICATION_FORMS')).items[0]
      .items;
    const { filledForm } = await rawPrisma.privacySampleItem.findUniqueOrThrow({
      where: { id: itemId },
      select: { filledForm: { select: { customer: true } } },
    });
    const {
      id,
      customerNumber: number,
      legalName: name,
    } = filledForm!.customer!;
    const named = async () =>
      (await samplesOf('APPLICATION_FORMS')).items[0].items.find(
        (i) => i.id === itemId,
      )?.thing.customer;
    const blocked = (blockedOn: Date | null) =>
      rawPrisma.customer.update({ where: { id }, data: { blockedOn } });
    expect(await named()).toEqual({ number, name });
    await blocked(new Date());
    expect(await named()).toEqual({ number, name: null });
    await blocked(null);
  });

  it('opens an application that was drawn for whoever checks it, and no other', async () => {
    const drawn = (await samplesOf('APPLICATION_FORMS')).items[0].items;
    const { filledFormId } = await rawPrisma.privacySampleItem.findFirstOrThrow(
      { where: { id: drawn[0].id } },
    );
    const sampled = await rawPrisma.privacySampleItem.findMany({
      where: { organizationId: o.id },
      select: { filledFormId: true },
    });
    const left = await rawPrisma.filledForm.findFirst({
      where: {
        organizationId: o.id,
        id: { notIn: sampled.flatMap((r) => r.filledFormId ?? []) },
      },
    });
    const elsewhere = left ?? (await form(o, nobody, { state: 'DRAFT' }));
    const open = (id: string | null, who: Actor, office = o) =>
      office.get(`/application-forms/${id}`, who);
    const whole = await open(filledFormId, dpo).expect(200);
    expect((whole.body as { mayOpenTopGrade: boolean }).mayOpenTopGrade).toBe(
      false,
    );
    await open(elsewhere.id, dpo).expect(404);
    await open(filledFormId, nobody).expect(403);
    await open(filledFormId, otherDpo, other).expect(404);
    await rawPrisma.filledForm.deleteMany({
      where: { id: left ? '' : elsewhere.id },
    });
  });

  it('is drawn by the night when its period has passed, once, even when two nights meet', async () => {
    const night = app.get(PrivacyProgramScheduler);
    await night.runSweep();
    expect((await samplesOf('APPLICATION_FORMS')).total).toBe(1);

    await sampleAged('APPLICATION_FORMS', 7);
    await form(o, dpo);
    await Promise.all([night.runSweep(), night.runSweep()]);
    const list = await samplesOf('APPLICATION_FORMS');
    expect(list.total).toBe(2);
    expect(list.items[0].periodEnd).toBe(jordanDay());
    expect(list.items[0].periodStart).toBe(jordanDay(-6));
  }, 120_000);

  it('writes a row that says none was made, when none was', async () => {
    await sampleAged('APPLICATION_FORMS', 20);
    await rawPrisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        `SET LOCAL session_replication_role = replica`,
      );
      await tx.filledForm.updateMany({
        where: { organizationId: o.id },
        data: { createdAt: new Date(Date.now() - 60 * 86_400_000) },
      });
    });
    await o
      .post('/privacy-rounds/samples', dpo, { kind: 'APPLICATION_FORMS' })
      .expect(201);
    expect((await samplesOf('APPLICATION_FORMS')).items[0]).toMatchObject({
      outOf: 0,
      items: [],
    });
  });

  it('samples the shares of data, and leaves out a declined one', async () => {
    const share = (data: object) =>
      rawPrisma.dataSharingApproval.create({
        data: {
          organizationId: o.id,
          description: 'كشف عملاء للمدقّق الخارجي',
          classification: 'CONFIDENTIAL',
          channel: 'ENCRYPTED_EMAIL',
          requestedByUserId: dpo2.userId,
          slaDueAt: new Date(),
          decidedAt: new Date(),
          ...data,
        },
      });
    await share({ approvedByUserId: dpo.userId });
    await share({});
    await o
      .post('/privacy-rounds/samples', dpo, { kind: 'DATA_SHARES' })
      .expect(201);
    const list = await samplesOf('DATA_SHARES');
    expect(list.items[0].outOf).toBe(1);
    expect(list.items[0].items[0].thing.type).toBe('APPROVAL');
  });

  it('is not drawn when the office has no row for it', async () => {
    await o.retire('data_share_sample');
    expect(await samplesOf('DATA_SHARES')).toMatchObject({
      hasPeriod: false,
      mayDraw: false,
      nextOn: null,
    });
    expect(
      codeOf(
        await o
          .post('/privacy-rounds/samples', dpo, { kind: 'DATA_SHARES' })
          .expect(422),
      ),
    ).toBe('PRIVACY_SAMPLE_HAS_NO_PERIOD');
  });
});
