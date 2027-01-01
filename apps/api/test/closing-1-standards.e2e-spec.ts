import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { todayInJordan } from '../src/modules/regulatory-returns/regulatory-shared';
import { rawPrisma } from './tenant-prisma';
import {
  type Actor,
  asPerson,
  removeGateFixture,
  roleWith,
  runTag,
  standUpOffice,
  userIn,
} from './utils/gate-fixture';
import { createTestApp } from './utils/test-app';

/** CLOSING STAGE 1 — the office's standards and procedures: issued, read, acknowledged, reminded. */
let app: INestApplication<App>;
const run = runTag();
const A = `c1sa-${run}`;
const B = `c1sb-${run}`;
let manager: Actor;
let reader: Actor;
let nobody: Actor;
let managerB: Actor;

const KEY = 'PRIV-SOP-05';
const shifted = (days: number) =>
  new Date(todayInJordan().getTime() + days * 86_400_000)
    .toISOString()
    .slice(0, 10);
const today = shifted(0);
const approvers = [
  { name: 'رنا العبدالله', title: 'مسؤولة حماية البيانات' },
  { name: 'سامر الخطيب', title: 'مدير الامتثال' },
  { name: 'هالة النجار', title: 'المديرة العامة' },
];

interface Row {
  key: string;
  inForce: { id: string; version: number; issuedOn: string } | null;
  acknowledgedAt: string | null;
  readers: { acknowledged: number; of: number } | null;
}
interface Listed {
  mayManage: boolean;
  lastReviewOn: string | null;
  items: Row[];
}

const get = (who: Actor, path: string) =>
  request(app.getHttpServer()).get(path).set(asPerson(who));
const post = (who: Actor, path: string, body: object) =>
  request(app.getHttpServer()).post(path).set(asPerson(who)).send(body);
const list = async (who: Actor): Promise<Listed> => {
  const res = await get(who, '/office-standards');
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body as Listed;
};
const rowOf = async (who: Actor, key = KEY): Promise<Row> =>
  (await list(who)).items.find((r) => r.key === key) as Row;
const issue = (who: Actor, key: string, afterVersion: number, on = today) =>
  post(who, '/office-standards/versions', {
    papers: [{ key, afterVersion }],
    issuedOn: on,
    approvers,
  });
const acknowledge = (who: Actor, standardId: string) =>
  post(who, `/office-standards/${KEY}/acknowledgements`, { standardId });
const toRead = async (who: Actor): Promise<number> => {
  const res = await get(who, '/notifications');
  return (
    (res.body as { items: { kind: string; count: number }[] }).items.find(
      (i) => i.kind === 'office_standard_to_read',
    )?.count ?? 0
  );
};

beforeAll(async () => {
  app = await createTestApp();
  for (const id of [A, B]) await standUpOffice(id, id);
  const person = async (office: string, code: string, codes: string[]) =>
    userIn(
      app,
      office,
      await roleWith(office, code, codes),
      `${code.toLowerCase()}-${run}`,
    );
  const both = ['office-standard.manage', 'office-standard.read'];
  manager = await person(A, 'STDMANAGER', both);
  reader = await person(A, 'STDREADER', ['office-standard.read']);
  nobody = await person(A, 'STDNOBODY', ['customer.read']);
  managerB = await person(B, 'STDMANAGER', both);
}, 180_000);

afterAll(async () => {
  await removeGateFixture([A, B]);
  await app?.close();
}, 120_000);

describe('the office’s standards and procedures', () => {
  it('are the fourteen papers, readable before the office issues them and not printable', async () => {
    const all = await list(reader);
    expect(all.items).toHaveLength(14);
    expect(all.mayManage).toBe(false);
    expect(all.items.every((r) => r.inForce === null && !r.readers)).toBe(true);
    const one = await get(reader, `/office-standards/${KEY}`);
    expect(one.status).toBe(200);
    expect((one.body as { page: string }).page).toContain('أصحاب البيانات');
    const file = await get(reader, `/office-standards/${KEY}/file`);
    expect(file.status).toBe(409);
    expect(file.body).toMatchObject({ code: 'OFFICE_STANDARD_NOT_ISSUED' });
    expect(await toRead(reader)).toBe(0);
  });

  it('are issued with a day and three people, and printed in the office’s name', async () => {
    const res = await issue(manager, KEY, 0, shifted(-3));
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    const row = await rowOf(manager);
    expect(row.inForce).toMatchObject({ version: 1, issuedOn: shifted(-3) });
    expect(row.readers).toEqual({ acknowledged: 0, of: 2 });
    const page = (
      (await get(reader, `/office-standards/${KEY}`)).body as { page: string }
    ).page;
    for (const person of approvers) expect(page).toContain(person.name);
    const file = await get(reader, `/office-standards/${KEY}/file`);
    expect(file.status).toBe(200);
    expect(file.headers['content-type']).toContain('application/pdf');
    expect(
      await rawPrisma.auditLogEntry.count({
        where: { organizationId: A, entityType: 'OfficeStandard' },
      }),
    ).toBe(1);
  });

  it('are acknowledged once for each version, and the bell reminds until then', async () => {
    const first = (await rowOf(reader)).inForce as { id: string };
    expect(await toRead(reader)).toBe(1);
    expect((await acknowledge(reader, first.id)).status).toBe(200);
    expect((await acknowledge(reader, first.id)).status).toBe(200);
    expect(
      await rawPrisma.officeStandardAcknowledgement.count({
        where: { standardId: first.id },
      }),
    ).toBe(1);
    expect(await toRead(reader)).toBe(0);
    expect((await rowOf(reader)).acknowledgedAt).not.toBeNull();

    expect((await issue(manager, KEY, 1)).status).toBe(201);
    expect(await toRead(reader)).toBe(1);
    expect((await rowOf(reader)).acknowledgedAt).toBeNull();
    const old = await acknowledge(reader, first.id);
    expect(old.status).toBe(409);
    expect(old.body).toMatchObject({ code: 'OFFICE_STANDARD_NOT_IN_FORCE' });

    const readers = (
      await get(manager, `/office-standards/${KEY}/acknowledgements`)
    ).body as {
      inForce: number;
      people: { id: string; version: number | null; upToDate: boolean }[];
    };
    expect(readers.inForce).toBe(2);
    expect(readers.people.find((p) => p.id === reader.userId)).toMatchObject({
      version: 1,
      upToDate: false,
    });
    expect(
      readers.people.find((p) => p.id === manager.userId)?.version,
    ).toBeNull();
  });

  it('keep every version, and the earlier one still prints', async () => {
    const print = (version: number) =>
      get(reader, `/office-standards/${KEY}/file?version=${version}`);
    expect((await print(1)).status).toBe(200);
    expect((await print(9)).status).toBe(404);
  });

  it('refuse a day to come, a day before the last version, and a form that is out of date', async () => {
    const ahead = await issue(manager, 'PRIV-STD-01', 0, shifted(1));
    expect(ahead.status).toBe(422);
    expect(ahead.body).toMatchObject({
      code: 'OFFICE_STANDARD_DAY_STILL_TO_COME',
    });
    const before = await issue(manager, KEY, 2, shifted(-1));
    expect(before.status).toBe(422);
    expect(before.body).toMatchObject({
      code: 'OFFICE_STANDARD_DAY_BEFORE_THE_LAST',
    });
    const stale = await issue(manager, KEY, 1);
    expect(stale.status).toBe(409);
    expect(stale.body).toMatchObject({
      code: 'OFFICE_STANDARD_CHANGED_MEANWHILE',
    });
  });

  it('are issued by one of two who press at once', async () => {
    const both = await Promise.all([
      issue(manager, 'PRIV-STD-02', 0),
      issue(manager, 'PRIV-STD-02', 0),
    ]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
    expect((await rowOf(manager, 'PRIV-STD-02')).inForce?.version).toBe(1);
  });

  it('show the day of the last yearly review', async () => {
    expect((await list(reader)).lastReviewOn).toBeNull();
    await rawPrisma.privacyRound.create({
      data: {
        organizationId: A,
        kind: 'STANDARDS_REVIEW',
        doneOn: todayInJordan(),
        result: 'IN_ORDER',
        recordedByUserId: manager.userId,
      },
    });
    expect((await list(reader)).lastReviewOn).toBe(today);
  });

  it('belong to one office, and to whoever holds the code', async () => {
    expect((await rowOf(managerB)).inForce).toBeNull();
    const other = (await rowOf(manager)).inForce as { id: string };
    expect((await acknowledge(managerB, other.id)).status).toBe(409);
    expect((await get(nobody, '/office-standards')).status).toBe(403);
    expect((await issue(reader, KEY, 2)).status).toBe(403);
    expect(
      (await get(reader, `/office-standards/${KEY}/acknowledgements`)).status,
    ).toBe(403);
    expect((await get(reader, '/office-standards/PRIV-FRM-01')).status).toBe(
      400,
    );
  });
});
