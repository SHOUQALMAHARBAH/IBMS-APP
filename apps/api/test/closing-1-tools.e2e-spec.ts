import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { rawPrisma } from './tenant-prisma';
import {
  type Actor,
  bearer,
  removeGateFixture,
  roleWith,
  runTag,
  standUpOffice,
  userIn,
} from './utils/gate-fixture';
import { createTestApp } from './utils/test-app';
import { readZip } from '../src/modules/insurer/word-form/zip-reader';

const LIMITS = { maxEntries: 50, maxUnpackedBytes: 50_000_000 };

/** CLOSING STAGE 1, «الأدوات» — every field of the system and of the office's own forms, and its grade. */
let app: INestApplication<App>;
const run = runTag();
const A = `c1ta-${run}`;
const B = `c1tb-${run}`;
let reader: Actor;
let reporter: Actor;
let nobody: Actor;
let readerB: Actor;

interface Row {
  id: string;
  source: 'SYSTEM' | 'FORM';
  of: string;
  ofAr: string;
  nameAr: string;
  grade: string;
}
interface Listed {
  items: Row[];
  total: number;
  page: number;
  pageSize: number;
  counts: Record<string, number>;
  choices: { of: string; source: string; nameAr: string }[];
}

async function grades(
  who: Actor,
  query: Record<string, string> = {},
): Promise<Listed> {
  const res = await request(app.getHttpServer())
    .get('/field-grades')
    .query(query)
    .set(bearer(who.accessToken));
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body as Listed;
}

beforeAll(async () => {
  app = await createTestApp();
  for (const id of [A, B]) {
    await standUpOffice(id, id);
    await rawPrisma.$queryRaw`SELECT "plant_office_forms"(${id}) AS "planted"`;
  }
  const person = async (office: string, code: string, codes: string[]) =>
    userIn(
      app,
      office,
      await roleWith(office, code, codes),
      `${code.toLowerCase()}-${run}`,
    );
  reader = await person(A, 'GRADES', ['field-grade.read']);
  reporter = await person(A, 'REPORTER', [
    'field-grade.read',
    'suspicion.manage',
  ]);
  nobody = await person(A, 'NOBODY', ['customer.read']);
  readerB = await person(B, 'GRADES', ['field-grade.read']);
}, 180_000);

afterAll(async () => {
  await removeGateFixture([A, B]);
  await app?.close();
}, 120_000);

describe('the table of every field and its grade', () => {
  it('holds the system’s fields and the office’s forms, 25 to a page, and every row has one of the four', async () => {
    const first = await grades(reader);
    expect(first.items).toHaveLength(25);
    expect(first.pageSize).toBe(25);
    const { ALL, ...four } = first.counts;
    expect(Object.values(four).reduce((a, b) => a + b, 0)).toBe(ALL);
    expect(ALL).toBe(first.total);
    expect(first.choices.filter((c) => c.source === 'FORM')).toHaveLength(14);
    expect(
      first.choices.filter((c) => c.source === 'SYSTEM').length,
    ).toBeGreaterThan(250);
  });

  it('is searched without minding the hamza, and filtered by grade and by record', async () => {
    const found = await grades(reader, { q: 'الرقم الوطني', of: 'Customer' });
    expect(found.items.map((r) => r.id)).toContain('Customer.nationalIdEnc');
    expect(found.items.every((r) => r.of === 'Customer')).toBe(true);
    const top = await grades(reader, { grade: 'HIGHLY_CONFIDENTIAL' });
    expect(top.items.every((r) => r.grade === 'HIGHLY_CONFIDENTIAL')).toBe(
      true,
    );
    expect(top.total).toBe(top.counts.HIGHLY_CONFIDENTIAL);
    expect((await grades(reader, { q: 'قلعه زززز' })).total).toBe(0);
  });

  it('reads a form’s field from the version in use, and a changed grade is there once it is put in use', async () => {
    const motor = await rawPrisma.officeForm.findFirstOrThrow({
      where: { organizationId: A, defaultKey: 'MOTOR' },
      select: { id: true, name: true },
    });
    const before = await grades(reader, { of: motor.id });
    expect(before.total).toBeGreaterThan(5);
    expect(before.items.every((r) => r.ofAr === motor.name)).toBe(true);
    const next = await rawPrisma.officeFormVersion.create({
      data: {
        organizationId: A,
        formId: motor.id,
        version: 2,
        title: 'نسخة جديدة',
        items: {
          create: [
            {
              key: 'a',
              position: 1,
              kind: 'FIELD',
              dataType: 'TEXT',
              label: 'خانة للاختبار',
              grade: 'PUBLIC',
              organizationId: A,
            },
            {
              key: 'b',
              position: 2,
              kind: 'FIELD',
              dataType: 'TEXT',
              label: 'خانة مخفية',
              grade: 'PUBLIC',
              hidden: true,
              organizationId: A,
            },
          ],
        },
      },
    });
    expect((await grades(reader, { of: motor.id })).total).toBe(before.total);
    await rawPrisma.$transaction([
      rawPrisma.officeFormVersion.updateMany({
        where: { formId: motor.id, state: 'ACTIVE' },
        data: { state: 'RETIRED' },
      }),
      rawPrisma.officeFormVersion.update({
        where: { id: next.id },
        data: { state: 'ACTIVE', activatedAt: new Date() },
      }),
    ]);
    const after = await grades(reader, { of: motor.id });
    expect(after.items.map((r) => [r.nameAr, r.grade])).toEqual([
      ['خانة للاختبار', 'PUBLIC'],
    ]);
  });

  it('shows one office nothing of another office’s forms', async () => {
    const mine = (await grades(reader)).choices.filter(
      (c) => c.source === 'FORM',
    );
    const theirs = (await grades(readerB)).choices
      .filter((c) => c.source === 'FORM')
      .map((c) => c.of);
    expect(theirs).toHaveLength(14);
    expect(mine.some((c) => theirs.includes(c.of))).toBe(false);
    expect((await grades(readerB, { of: mine[0].of })).total).toBe(0);
  });

  it('names the suspicion report to its own readers only (art. 16/ج)', async () => {
    expect((await grades(reader, { of: 'SuspicionReport' })).total).toBe(0);
    expect(
      (await grades(reader)).choices.some((c) => c.of === 'SuspicionReport'),
    ).toBe(false);
    expect(
      (await grades(reporter, { of: 'SuspicionReport' })).total,
    ).toBeGreaterThan(0);
  });

  it('is downloaded as Excel with the same filters', async () => {
    const res = await request(app.getHttpServer())
      .get('/field-grades/file')
      .query({ of: 'Customer', grade: 'CONFIDENTIAL' })
      .set(bearer(reader.accessToken))
      .buffer(true)
      .parse((r, done) => {
        const parts: Buffer[] = [];
        r.on('data', (c: Buffer) => parts.push(c));
        r.on('end', () => done(null, Buffer.concat(parts)));
      });
    expect(res.status).toBe(200);
    const sheet = readZip(res.body as Buffer, LIMITS)
      .get('xl/worksheets/sheet1.xml')!
      .toString('utf8');
    const expected = await grades(reader, {
      of: 'Customer',
      grade: 'CONFIDENTIAL',
    });
    expect(sheet).toContain('<oddFooter>&amp;Cمستوى التصنيف: داخلي');
    expect(sheet.match(/✓/g)).toHaveLength(expected.total);
    expect(sheet).toContain('الرقم الوطني');
  });

  it('refuses whoever does not hold the code, and a grade that is not one of the four', async () => {
    for (const path of ['/field-grades', '/field-grades/file']) {
      await request(app.getHttpServer())
        .get(path)
        .set(bearer(nobody.accessToken))
        .expect(403);
    }
    await request(app.getHttpServer())
      .get('/field-grades?grade=SECRET')
      .set(bearer(reader.accessToken))
      .expect(400);
  });
});
