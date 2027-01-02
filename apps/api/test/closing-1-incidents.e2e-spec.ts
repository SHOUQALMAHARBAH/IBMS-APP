import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { rawPrisma } from './tenant-prisma';
import { officeDefaultDurationRows } from '../src/modules/sla/rfq-quote-response-baseline';
import { createTestApp } from './utils/test-app';
import {
  type Actor,
  bearer,
  removeGateFixture,
  roleWith,
  runTag,
  standUpOffice,
  userIn,
} from './utils/gate-fixture';

/**
 * CLOSING STAGE 1 — PRIV-SOP-09 and PRIV-FRM-06: the lighter road, the doubt, the cause dealt with,
 * and every field of the report.
 */
const RUN = runTag();
const A = `zz-c1i-a-${RUN}`;
const B = `zz-c1i-b-${RUN}`;
const ago = (hours: number) =>
  new Date(Date.now() - hours * 3_600_000).toISOString();

let app: INestApplication<App>;
let officer: Actor;
let manager: Actor;
let reporter: Actor;
let other: Actor;

interface View {
  id: string;
  status: string;
  classification: string;
  recordNumber: string | null;
  occurredAt: string | null;
  reportedByName: string | null;
  reporterDepartmentAr: string | null;
  reporterPhone: string | null;
  officerToldAt: string | null;
  technicalToldAt: string | null;
  classifiedInDoubt: boolean;
  classificationReason: string | null;
  eradicationNote: string | null;
  correctiveActions: string | null;
  dataCategoriesAffected: string | null;
  subjectsAffectedEstimate: number | null;
}

const post = (path: string, as: Actor, body: object = {}) =>
  request(app.getHttpServer())
    .post(`/incidents${path}`)
    .set(bearer(as.accessToken))
    .send(body);
async function ok(path: string, as: Actor, body?: object): Promise<View> {
  const res = await post(path, as, body);
  if (res.status >= 300) {
    throw new Error(
      `${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 400)}`,
    );
  }
  return res.body as View;
}
async function read(id: string, as = officer): Promise<View> {
  const res = await request(app.getHttpServer())
    .get(`/incidents/${id}`)
    .set(bearer(as.accessToken))
    .expect(200);
  return res.body as View;
}
async function refused(
  path: string,
  as: Actor,
  body: object,
  status: number,
  code: string,
) {
  const res = await post(path, as, body);
  expect([res.status, (res.body as { code?: string }).code]).toEqual([
    status,
    code,
  ]);
}

const REPORT = {
  title: `كشف أُرسل إلى غير صاحبه ${RUN}`,
  description: 'كشف أقساط أُرسل إلى عنوان خاطئ',
  severity: 'medium',
};
const REASON = 'وصل البريد إلى زميل في المكتب وحُذف';
const CLOSE = {
  rootCauseAnalysis: 'عنوان محفوظ لعميل سابق',
  correctiveActions: 'العنوان يُراجَع قبل كل إرسال',
};

async function assessed(): Promise<string> {
  const { id } = await ok('', reporter, { ...REPORT, discoveredAt: ago(5) });
  await ok(`/${id}/contain`, officer, {
    description: 'سُحب البريد من صندوق المستلم',
  });
  await ok(`/${id}/assess-impact`, officer, {
    touchesPersonalData: true,
    dataCategoriesAffected: 'أرقام وطنية وأقساط',
    subjectsAffectedEstimate: 3,
  });
  return id;
}

beforeAll(async () => {
  app = await createTestApp();
  for (const org of [A, B]) await standUpOffice(org, org);
  const all = [
    'incident.report',
    'incident.contain',
    'incident.classify',
    'incident.notify-regulator',
  ] as const;
  officer = await userIn(app, A, await roleWith(A, 'C1I_OFF', all), 'c1io');
  manager = await userIn(
    app,
    A,
    await roleWith(A, 'C1I_MAN', [
      'incident.report',
      'incident.classification.co-sign',
    ]),
    'c1im',
  );
  reporter = await userIn(
    app,
    A,
    await roleWith(A, 'C1I_REP', ['incident.report']),
    'c1ir',
  );
  other = await userIn(app, B, await roleWith(B, 'C1I_OTH', all), 'c1ix');
  await rawPrisma.organizationWorkingWeek.create({
    data: {
      organizationId: A,
      restDays: [5, 6],
      effectiveFrom: new Date('2020-01-01'),
      declaredByUserId: officer.userId,
    },
  });
  for (const { escalations, ...row } of officeDefaultDurationRows()) {
    await rawPrisma.slaPolicy.create({
      data: {
        ...row,
        organizationId: A,
        createdByUserId: officer.userId,
        effectiveFrom: new Date(ago(24 * 365)),
        escalations: {
          create: escalations.map((e) => ({ organizationId: A, ...e })),
        },
      },
    });
  }
  const department = await rawPrisma.department.create({
    data: { organizationId: A, name: 'Claims', nameAr: 'المطالبات' },
  });
  await rawPrisma.user.update({
    where: { id: reporter.userId },
    data: { departmentId: department.id },
  });
}, 180_000);

afterAll(async () => {
  await rawPrisma.user.updateMany({
    where: { organizationId: A },
    data: { departmentId: null },
  });
  await rawPrisma.department.deleteMany({ where: { organizationId: A } });
  await removeGateFixture([A, B]);
  await app?.close();
}, 180_000);

describe('the report (PRIV-FRM-06)', () => {
  it('keeps every field of the paper, the phone encrypted, and has its own number', async () => {
    const body = {
      ...REPORT,
      discoveredAt: ago(5),
      occurredAt: ago(30),
      reporterPhone: '0791234567',
      dataCategoriesAffected: 'بريد قسم المطالبات',
      subjectsAffectedEstimate: 4,
      officerToldAt: ago(4),
    };
    const first = await ok('', reporter, body);
    const seen = await read(first.id);
    expect(seen).toMatchObject({
      occurredAt: body.occurredAt,
      reporterPhone: '0791234567',
      reporterDepartmentAr: 'المطالبات',
      dataCategoriesAffected: 'بريد قسم المطالبات',
      subjectsAffectedEstimate: 4,
      officerToldAt: body.officerToldAt,
      technicalToldAt: null,
    });
    expect(seen.reportedByName).not.toBeNull();
    const second = await ok('', reporter, { ...REPORT, discoveredAt: ago(1) });
    const serial = (v: View) => Number(v.recordNumber?.split('/')[1]);
    expect(first.recordNumber).toMatch(/^20\d\d\/\d+$/);
    expect(serial(second)).toBe(serial(first) + 1);

    const trail = await rawPrisma.auditLogEntry.findMany({
      where: { entityType: 'IncidentReport', entityId: first.id },
    });
    expect(JSON.stringify(trail)).not.toContain('0791234567');
  });

  it('refuses a moment that could not have been', async () => {
    const at = { ...REPORT, discoveredAt: ago(5) };
    await refused(
      '',
      reporter,
      { ...at, occurredAt: ago(4) },
      422,
      'INCIDENT_OCCURRED_AFTER_DISCOVERY',
    );
    await refused(
      '',
      reporter,
      { ...at, technicalToldAt: ago(6) },
      422,
      'INCIDENT_TOLD_BEFORE_DISCOVERY',
    );
    await refused(
      '',
      reporter,
      { ...at, occurredAt: ago(30).slice(0, 10) },
      422,
      'INCIDENT_MOMENT_NEEDS_THE_HOUR',
    );
  });

  it('who was told inside the office is recorded later, once each', async () => {
    const { id } = await ok('', reporter, { ...REPORT, discoveredAt: ago(5) });
    const body = { toldWhom: 'TECHNICAL', toldAt: ago(3) };
    await post(`/${id}/told-inside`, reporter, body).expect(403);
    const told = await ok(`/${id}/told-inside`, officer, body);
    expect([told.technicalToldAt, told.officerToldAt]).toEqual([
      body.toldAt,
      null,
    ]);
    await refused(
      `/${id}/told-inside`,
      officer,
      { ...body, toldAt: ago(2) },
      409,
      'INCIDENT_TOLD_ALREADY_RECORDED',
    );
  });
});

describe('an incident that is not material (PRIV-SOP-09, exception 1)', () => {
  it('is recovered and closed with no notice to any body, and its reason is kept', async () => {
    const id = await assessed();
    await refused(
      `/${id}/classify`,
      officer,
      { classification: 'NON_MATERIAL' },
      422,
      'INCIDENT_LIGHTER_ANSWER_NEEDS_REASON',
    );
    await ok(`/${id}/classify`, officer, {
      classification: 'NON_MATERIAL',
      reason: REASON,
    });
    await ok(`/${id}/eradication`, officer, {
      eradicationNote: 'حُذف العنوان القديم من دفتر العناوين',
    });
    await refused(
      `/${id}/recover`,
      officer,
      {},
      422,
      'INCIDENT_HARM_NEEDS_AN_ANSWER',
    );
    await ok(`/${id}/serious-harm`, officer, {
      likely: false,
      reason: 'لم يطّلع على الكشف أحد من خارج المكتب',
    });
    expect((await ok(`/${id}/recover`, officer)).status).toBe('RECOVERED');
    await post(`/${id}/close`, officer, {
      rootCauseAnalysis: CLOSE.rootCauseAnalysis,
    }).expect(400);
    await ok(`/${id}/close`, officer, CLOSE);
    expect(await read(id)).toMatchObject({
      status: 'CLOSED',
      classificationReason: REASON,
      eradicationNote: 'حُذف العنوان القديم من دفتر العناوين',
      correctiveActions: CLOSE.correctiveActions,
    });
  });

  it('waits for the Unit and the people concerned to be told when serious harm is likely', async () => {
    const id = await assessed();
    await ok(`/${id}/serious-harm`, officer, {
      likely: true,
      reason: 'الكشف يحمل أرقاماً وطنية',
    });
    await ok(`/${id}/classify`, officer, {
      classification: 'NON_MATERIAL',
      reason: REASON,
    });
    await refused(
      `/${id}/recover`,
      officer,
      {},
      422,
      'INCIDENT_HARM_LIKELY_NEEDS_NOTICE',
    );
    const tell = (party: string) =>
      ok(`/${id}/notices`, officer, {
        party,
        givenAt: ago(1),
        channel: 'بريد إلكتروني',
        text: 'ما الذي حدث، وما الذي فعله المكتب',
      });
    await tell('DATA_PROTECTION_UNIT');
    await refused(
      `/${id}/recover`,
      officer,
      {},
      422,
      'INCIDENT_PEOPLE_CONCERNED_NOT_TOLD',
    );
    await tell('PEOPLE_CONCERNED');
    expect((await ok(`/${id}/recover`, officer)).status).toBe('RECOVERED');
  });

  it('is not closed when harm was found likely after its recovery, until both are told', async () => {
    const id = await assessed();
    const harm = (likely: boolean) =>
      ok(`/${id}/serious-harm`, officer, {
        likely,
        reason: 'الكشف يحمل أرقاماً وطنية',
      });
    await harm(false);
    await ok(`/${id}/classify`, officer, {
      classification: 'NON_MATERIAL',
      reason: REASON,
    });
    await ok(`/${id}/recover`, officer);
    await harm(true);
    for (const [party, code] of [
      ['DATA_PROTECTION_UNIT', 'INCIDENT_HARM_LIKELY_NEEDS_NOTICE'],
      ['PEOPLE_CONCERNED', 'INCIDENT_PEOPLE_CONCERNED_NOT_TOLD'],
    ]) {
      await refused(`/${id}/close`, officer, CLOSE, 422, code);
      await ok(`/${id}/notices`, officer, {
        party,
        givenAt: ago(1),
        channel: 'بريد إلكتروني',
        text: 'ما الذي حدث، وما الذي فعله المكتب',
      });
    }
    expect((await ok(`/${id}/close`, officer, CLOSE)).status).toBe('CLOSED');
  });
});

describe('a doubt (PRIV-SOP-09, exception 2)', () => {
  it('stands as material, keeps the longer road, and is settled once', async () => {
    const id = await assessed();
    await refused(
      `/${id}/classify`,
      officer,
      { classification: 'NON_MATERIAL', inDoubt: true, reason: REASON },
      422,
      'INCIDENT_IN_DOUBT_IS_MATERIAL',
    );
    const held = await ok(`/${id}/classify`, officer, {
      classification: 'MATERIAL',
      inDoubt: true,
    });
    expect([held.classification, held.classifiedInDoubt]).toEqual([
      'MATERIAL',
      true,
    ]);
    await refused(
      `/${id}/recover`,
      officer,
      {},
      422,
      'INCIDENT_MATERIAL_NEEDS_NOTICE',
    );
    // Two officers settle it at once: one answer stands.
    const both = await Promise.all([
      post(`/${id}/classify`, officer, {
        classification: 'NON_MATERIAL',
        reason: REASON,
      }),
      post(`/${id}/classify`, officer, { classification: 'MATERIAL' }),
    ]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
    const settled = await read(id);
    expect(settled.classifiedInDoubt).toBe(false);
    const timer = await rawPrisma.slaTimer.findFirstOrThrow({
      where: {
        entityId: id,
        workflowName: 'incident_senior_management_notification',
      },
    });
    expect(timer.resolvedAt !== null).toBe(
      settled.classification === 'NON_MATERIAL',
    );
  });

  it('is not settled after management has co-signed', async () => {
    const id = await assessed();
    await ok(`/${id}/classify`, officer, {
      classification: 'MATERIAL',
      inDoubt: true,
    });
    await ok(`/${id}/co-sign`, manager);
    await refused(
      `/${id}/classify`,
      officer,
      { classification: 'NON_MATERIAL', reason: REASON },
      409,
      'INCIDENT_CLASSIFICATION_IS_SETTLED',
    );
  });
});

describe('dealing with the cause, and who may', () => {
  it('waits for the containment, asks for its code, and another office reaches none of it', async () => {
    const { id } = await ok('', reporter, { ...REPORT, discoveredAt: ago(5) });
    const body = { eradicationNote: 'أُغلقت الثغرة في خادم البريد' };
    await refused(
      `/${id}/eradication`,
      officer,
      body,
      422,
      'INCIDENT_ERADICATION_OUT_OF_ORDER',
    );
    await post(`/${id}/eradication`, reporter, body).expect(403);
    await post(`/${id}/eradication`, other, body).expect(404);
    await post(`/${id}/told-inside`, other, {
      toldWhom: 'OFFICER',
      toldAt: ago(1),
    }).expect(404);
  });
});
