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
  removeGateFixture,
  roleWith,
  runTag,
  standUpOffice,
  userIn,
} from './utils/gate-fixture';

/**
 * MODULE 11 item 10 — a breach is counted from its discovery: 24 hours for the people concerned and
 * 72 for the Unit, when serious harm is likely. The notices, the refusals, and the old rows.
 */
const RUN = runTag();
const A = `zz-m11b-a-${RUN}`;
const B = `zz-m11b-b-${RUN}`;
const HOUR = 3_600_000;
const ago = (hours: number) =>
  new Date(Date.now() - hours * HOUR).toISOString();

let app: INestApplication<App>;
let officer: Actor;
let reporter: Actor;
let other: Actor;

interface Clock {
  hours: number | null;
  dueAt: string | null;
  givenAt: string | null;
  standing: string;
}
interface View {
  id: string;
  status: string;
  discoveredAt: string | null;
  seriousHarmLikely: boolean | null;
  notifiedRegulators: string[];
  affectedDataSubjectsNotifiedAt: string | null;
  notices: {
    party: string;
    channel: string;
    text: string;
    recordedByName: string | null;
  }[];
  breachClocks: { state: string; people: Clock; unit: Clock };
}

const send = (
  method: 'get' | 'post',
  path: string,
  as: Actor,
  body?: object,
) => {
  const req = request(app.getHttpServer())
    [method](`/incidents${path}`)
    .set(bearer(as.accessToken));
  return body === undefined ? req : req.send(body);
};
async function ok(
  method: 'get' | 'post',
  path: string,
  as: Actor,
  body?: object,
): Promise<View> {
  const res = await send(method, path, as, body);
  if (res.status >= 300) {
    throw new Error(
      `${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 400)}`,
    );
  }
  return res.body as View;
}
async function refused(
  path: string,
  as: Actor,
  body: object,
  status: number,
  code: string,
) {
  const res = await send('post', path, as, body);
  expect([res.status, (res.body as { code?: string }).code]).toEqual([
    status,
    code,
  ]);
}

const report = (hours: number) =>
  ok('post', '', reporter, {
    title: `بريد أُرسل إلى غير صاحبه ${RUN}`,
    description: 'كشف أقساط أُرسل إلى عنوان خاطئ',
    severity: 'medium',
    discoveredAt: ago(hours),
  });
const notice = (party: string, hours: number) => ({
  party,
  givenAt: ago(hours),
  channel: 'بريد إلكتروني',
  text: 'ما الذي حدث، وما الذي فعله المكتب',
});
const HARM = { likely: true, reason: 'كشف يحمل أرقاماً وطنية لثلاثة عملاء' };

/** The way a report written before the field existed stands in the table. */
async function oldReport(over: object = {}): Promise<string> {
  const row = await rawPrisma.incidentReport.create({
    data: {
      organizationId: A,
      title: 'تبليغ قديم',
      description: 'كُتب قبل الخانة',
      severity: 'low',
      notifiedRegulators: [],
      ...over,
    },
  });
  return row.id;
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
  officer = await userIn(app, A, await roleWith(A, 'M11B_OFF', all), 'm11bo');
  reporter = await userIn(
    app,
    A,
    await roleWith(A, 'M11B_REP', ['incident.report']),
    'm11br',
  );
  other = await userIn(app, B, await roleWith(B, 'M11B_OTH', all), 'm11bx');
}, 180_000);

afterAll(async () => {
  await removeGateFixture([A, B]);
  await app?.close();
}, 180_000);

describe('the discovery', () => {
  it('is asked for with its hour, and never in the future', async () => {
    const body = { title: 'x', description: 'y', severity: 'low' };
    expect((await send('post', '', reporter, body)).status).toBe(400);
    await refused(
      '',
      reporter,
      { ...body, discoveredAt: ago(48).slice(0, 10) },
      422,
      'INCIDENT_MOMENT_NEEDS_THE_HOUR',
    );
    await refused(
      '',
      reporter,
      { ...body, discoveredAt: ago(-2) },
      422,
      'INSTANT_CANNOT_BE_IN_THE_FUTURE',
    );
  });

  it('an old report says it has none, and is given one, once', async () => {
    const id = await oldReport({
      reportedAt: new Date(ago(10)),
      notifiedRegulators: ['Personal_Data_Protection_Council'],
    });
    const old = await ok('get', `/${id}`, officer);
    expect(old.breachClocks.state).toBe('NO_DISCOVERY_TIME');
    // The word it was written with, unchanged.
    expect(old.notifiedRegulators).toEqual([
      'Personal_Data_Protection_Council',
    ]);
    await ok('post', `/${id}/notices`, officer, notice('CBJ', 20));
    await refused(
      `/${id}/discovery`,
      officer,
      { discoveredAt: ago(9) },
      422,
      'INCIDENT_DISCOVERY_AFTER_REPORT',
    );
    await refused(
      `/${id}/discovery`,
      officer,
      { discoveredAt: ago(19) },
      422,
      'INCIDENT_DISCOVERY_AFTER_NOTICE',
    );
    const set = await ok('post', `/${id}/discovery`, officer, {
      discoveredAt: ago(21),
    });
    expect(set.breachClocks.state).toBe('WAITING_FOR_ANSWER');
    await refused(
      `/${id}/discovery`,
      officer,
      { discoveredAt: ago(22) },
      409,
      'INCIDENT_DISCOVERY_ALREADY_RECORDED',
    );
  });
});

describe('the clocks', () => {
  it('wait for the answer on serious harm, and take their hours from the register', async () => {
    const v = await report(30);
    expect(v.seriousHarmLikely).toBeNull();
    expect(v.breachClocks.state).toBe('WAITING_FOR_ANSWER');
    expect([v.breachClocks.people.hours, v.breachClocks.unit.hours]).toEqual([
      24, 72,
    ]);
    const short = await send('post', `/${v.id}/serious-harm`, officer, {
      likely: true,
      reason: 'قصير',
    });
    expect(short.status).toBe(400);
    const yes = await ok('post', `/${v.id}/serious-harm`, officer, HARM);
    expect(yes.breachClocks).toMatchObject({
      state: 'RUNNING',
      people: { standing: 'OVERDUE' },
      unit: { standing: 'OPEN' },
    });
    const no = await ok('post', `/${v.id}/serious-harm`, officer, {
      likely: false,
      reason: 'العنوان الخاطئ لزميل في المكتب نفسه',
    });
    expect(no.breachClocks.state).toBe('NOT_LIKELY');
  });

  it('late is said and never held; in time on the other side of the same hour', async () => {
    const v = await report(30);
    await ok('post', `/${v.id}/serious-harm`, officer, HARM);
    const late = await ok(
      'post',
      `/${v.id}/notices`,
      officer,
      notice('PEOPLE_CONCERNED', 5.9),
    );
    expect(late.breachClocks.people.standing).toBe('GIVEN_LATE');
    // A second notice, given earlier than the first one recorded, is the one that counts.
    const inTime = await ok(
      'post',
      `/${v.id}/notices`,
      officer,
      notice('PEOPLE_CONCERNED', 6.1),
    );
    expect(inTime.breachClocks.people.standing).toBe('GIVEN_IN_TIME');
    expect(inTime.notices).toHaveLength(2);
    expect(inTime.notices[0]).toMatchObject({
      channel: 'بريد إلكتروني',
      text: 'ما الذي حدث، وما الذي فعله المكتب',
    });
    expect(inTime.notices[0].recordedByName).not.toBeNull();
  });
});

describe('a notice', () => {
  it('is not before the discovery nor in the future, needs its hour, and is never edited', async () => {
    const v = await report(2);
    await refused(
      `/${v.id}/notices`,
      officer,
      notice('DATA_PROTECTION_UNIT', 3),
      422,
      'INCIDENT_NOTICE_BEFORE_DISCOVERY',
    );
    await refused(
      `/${v.id}/notices`,
      officer,
      notice('DATA_PROTECTION_UNIT', -1),
      422,
      'INSTANT_CANNOT_BE_IN_THE_FUTURE',
    );
    await refused(
      `/${v.id}/notices`,
      officer,
      { ...notice('CBJ', 0), givenAt: ago(0).slice(0, 10) },
      422,
      'INCIDENT_MOMENT_NEEDS_THE_HOUR',
    );
    for (const bad of [{ text: ' ' }, { channel: ' ' }, { party: 'COUNCIL' }]) {
      const res = await send('post', `/${v.id}/notices`, officer, {
        ...notice('DATA_PROTECTION_UNIT', 1),
        ...bad,
      });
      expect(res.status).toBe(400);
    }
    await ok(
      'post',
      `/${v.id}/notices`,
      officer,
      notice('DATA_PROTECTION_UNIT', 1),
    );
    const direct = await asAppRole(A, [
      `UPDATE "IncidentNotice" SET "text" = 'x' WHERE "incidentReportId" = '${v.id}' RETURNING id`,
    ]);
    expect(direct.error).not.toBeNull();
  });

  it('is what the step names: a body without one is refused, and the people likewise', async () => {
    const v = await report(4);
    const step = (path: string, body?: object) =>
      ok('post', `/${v.id}/${path}`, officer, body);
    await step('contain', { description: 'سُحب البريد من صندوق المستلم' });
    await step('assess-impact', {
      touchesPersonalData: true,
      dataCategoriesAffected: 'أرقام وطنية',
      subjectsAffectedEstimate: 3,
    });
    await step('classify', {
      classification: 'NON_MATERIAL',
      reason: 'وصل البريد إلى زميل في المكتب وحُذف',
    });
    await refused(
      `/${v.id}/notify-affected-subjects`,
      officer,
      {},
      422,
      'INCIDENT_SUBJECTS_HAVE_NO_NOTICE',
    );
    await step('notices', notice('DATA_PROTECTION_UNIT', 1));
    await refused(
      `/${v.id}/notify-regulators`,
      officer,
      { regulators: ['Personal_Data_Protection_Unit', 'CBJ'] },
      422,
      'INCIDENT_REGULATOR_HAS_NO_NOTICE',
    );
    // The Council is no body this office tells any more.
    expect(
      (
        await send('post', `/${v.id}/notify-regulators`, officer, {
          regulators: ['Personal_Data_Protection_Council'],
        })
      ).status,
    ).toBe(400);
    const done = await step('notify-regulators', {
      regulators: ['Personal_Data_Protection_Unit'],
    });
    expect([done.status, done.notifiedRegulators]).toEqual([
      'NOTIFIED',
      ['Personal_Data_Protection_Unit'],
    ]);
    const people = notice('PEOPLE_CONCERNED', 0.5);
    await step('notices', people);
    const told = await step('notify-affected-subjects');
    expect(told.affectedDataSubjectsNotifiedAt).toBe(people.givenAt);
  });
});

describe('who may, and what is kept', () => {
  it('the three acts ask for the notifying code, and another office reaches none of it', async () => {
    const v = await report(1);
    const acts = [
      ['discovery', { discoveredAt: ago(2) }],
      ['serious-harm', HARM],
      ['notices', notice('CBJ', 0.5)],
    ] as const;
    for (const [path, body] of acts) {
      expect(
        (await send('post', `/${v.id}/${path}`, reporter, body)).status,
      ).toBe(403);
      expect((await send('post', `/${v.id}/${path}`, other, body)).status).toBe(
        404,
      );
    }
    const { rows } = await asAppRole(B, [
      `SELECT count(*)::int AS n FROM "IncidentNotice" WHERE "organizationId" = '${A}'`,
    ]);
    expect(rows[0].n).toBe(0);
  });

  it('the trail names the act and never what was typed (decision 240/1)', async () => {
    const v = await report(1);
    await ok('post', `/${v.id}/serious-harm`, officer, HARM);
    await ok('post', `/${v.id}/notices`, officer, notice('CBJ', 0.5));
    const rows = await rawPrisma.auditLogEntry.findMany({
      where: { organizationId: A, entityId: v.id },
      select: { action: true, beforeValue: true, afterValue: true },
    });
    expect(rows.length).toBeGreaterThan(2);
    const kept = JSON.stringify(rows);
    expect(kept).not.toContain(HARM.reason);
    expect(kept).not.toContain('ما الذي حدث');
  });
});
