import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { ensureRole, prisma, TEST_ORGANIZATION_ID } from './tenant-prisma';
import { OrgContextService } from '../src/common/org-context/org-context.service';
import { brokenImportRows } from './utils/broken-import-file';
import { createTestApp } from './utils/test-app';
import { freshTotp } from './utils/totp';
import { ImportListsService } from '../src/modules/customer/import/import-lists.service';
import {
  reasonText,
  type ImportReason,
} from '../src/modules/customer/import/import-row.config';
import { ImportRowsService } from '../src/modules/customer/import/import-rows.service';
import { readImportWorkbook } from '../src/modules/customer/import/import-workbook.reader';
import {
  buildImportWorkbook,
  type RowForFile,
} from '../src/modules/customer/import/import-workbook.writer';
import type { ImportLists } from '../src/modules/customer/import/import-template.config';
import type {
  ImportBatchReport,
  ImportRowForm,
  ImportRowView,
} from '../src/modules/customer/import/import-report.service';
import { nationalNumber } from './utils/national-number';

/**
 * MODULE 3, ITEMS 7–12 — the Excel template, the import, its report, and the correction of a refused
 * row, through the real routes (owner decisions 208, 213 and 232).
 */
const PASSWORD = 'Correct-Horse-Battery-Staple-9';
const run = () => `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const TAG = run();

let app: INestApplication<App>;
/** Brings files in, and corrects nothing. */
let importer: Actor;
/** Corrects: the correction code and `customer.create`. */
let corrector: Actor;
let lists: ImportLists;

interface Actor {
  token: string;
  id: string;
}

async function login(label: string, roleName: string): Promise<Actor> {
  const email = `${label}-${run()}@ibms.test`;
  const server = app.getHttpServer();
  await request(server)
    .post('/auth/signup')
    .send({ fullName: `Import ${label}`, email, password: PASSWORD })
    .expect(201);
  const session = (
    await request(server)
      .post('/auth/login')
      .send({ email, password: PASSWORD })
      .expect(200)
  ).body as { accessToken: string; user: { id: string } };
  const auth = { Authorization: `Bearer ${session.accessToken}` };
  const enroll = (
    await request(server).post('/auth/mfa/totp/enroll').set(auth).expect(201)
  ).body as { credentialId: string; otpAuthUri: string };
  const secret = /[?&]secret=([^&]+)/.exec(enroll.otpAuthUri)![1];
  await request(server)
    .post('/auth/mfa/totp/enroll/verify')
    .set(auth)
    .send({ credentialId: enroll.credentialId, code: await freshTotp(secret) })
    .expect(200);
  const role = await ensureRole(roleName);
  await prisma.userRoleAssignment.create({
    data: { userId: session.user.id, roleId: role.id },
  });
  return { token: session.accessToken, id: session.user.id };
}

async function call<T>(
  method: 'get' | 'post',
  path: string,
  actor: Actor,
  status: number,
  body?: object,
): Promise<T> {
  const res = await request(app.getHttpServer())
    [method](path)
    .set({ Authorization: `Bearer ${actor.token}` })
    .send(body);
  expect(res.status, `${method} ${path} → ${JSON.stringify(res.body)}`).toBe(
    status,
  );
  return res.body as T;
}

async function download(path: string, actor: Actor, status = 200) {
  const res = await request(app.getHttpServer())
    .get(path)
    .set({ Authorization: `Bearer ${actor.token}` })
    .buffer(true)
    .parse((stream, done) => {
      const chunks: Buffer[] = [];
      stream.on('data', (chunk: Buffer) => chunks.push(chunk));
      stream.on('end', () => done(null, Buffer.concat(chunks)));
    });
  expect(res.status).toBe(status);
  return { bytes: res.body as Buffer, headers: res.headers };
}

async function upload<T = { id: string }>(
  file: Buffer,
  actor: Actor,
  status = 201,
  name = 'عملاء المكتب.xlsx',
): Promise<T> {
  const res = await request(app.getHttpServer())
    .post('/imports/customers')
    .set({ Authorization: `Bearer ${actor.token}` })
    .attach('file', file, name);
  expect(res.status, JSON.stringify(res.body)).toBe(status);
  return res.body as T;
}

const at = (id: string) => `/imports/customers/batches/${id}`;
/** The rows go in after the upload is answered; the report says when the last one is in. */
const ended = async (id: string) => {
  for (let i = 0; i < 300; i++) {
    if ((await report(id)).state !== 'RUNNING') return id;
    await new Promise((done) => setTimeout(done, 200));
  }
  throw new Error(`import ${id} is still running after a minute`);
};
const importRows = async (rows: RowForFile[]) =>
  ended((await upload(buildImportWorkbook(lists, rows), importer)).id);
const report = (id: string) =>
  call<ImportBatchReport>('get', at(id), importer, 200);
const rowsOf = async (id: string, group: string, actor = importer) =>
  (
    await call<{ items: ImportRowView[]; total: number }>(
      'get',
      `${at(id)}/rows?group=${group}&pageSize=100`,
      actor,
      200,
    )
  ).items;

const person = (given: string, more: Record<string, string> = {}) => ({
  sheet: 'INDIVIDUALS' as const,
  values: {
    givenName: given,
    fatherName: 'خالد',
    familyName: `استيراد ${TAG}`,
    ...more,
  },
});

beforeAll(async () => {
  app = await createTestApp();
  importer = await login('importer', 'SYSTEM_SECURITY_ADMINISTRATOR');
  corrector = await login('corrector', 'SALES_RELATIONSHIP_OFFICER');
  ({ lists } = await app
    .get(OrgContextService)
    .runAs(TEST_ORGANIZATION_ID, () => app.get(ImportListsService).load()));
});
afterAll(async () => {
  await app?.close();
});

describe('the template', () => {
  it('is one Excel file, offers the office’s own lists, and is not for everybody', async () => {
    const { bytes, headers } = await download(
      '/imports/customers/template',
      importer,
    );
    expect(headers['content-type']).toContain('spreadsheetml.sheet');
    expect(decodeURIComponent(headers['content-disposition'])).toContain(
      'قالب استيراد العملاء.xlsx',
    );
    expect(bytes.subarray(0, 2).toString()).toBe('PK');
    expect(lists.countries.length).toBeGreaterThan(200);
    expect(lists.employees.map((e) => e.value)).toContain(importer.id);
    await download('/imports/customers/template', corrector, 403);
  });
});

describe('a deliberately broken file of forty rows', () => {
  const rows = () =>
    brokenImportRows({
      tag: TAG,
      insurer: lists.insurers[0]?.ar ?? 'شركة تأمين',
      line: lists.lines[0].ar,
    });
  let id: string;

  beforeAll(async () => {
    id = await importRows(rows());
  });

  it('always says both numbers, and they add up to the file', async () => {
    const landed = rows().filter(
      (r) => r.sheet !== 'POLICIES' && r.refusedFor.length === 0,
    ).length;
    const view = await report(id);
    expect(view).toMatchObject({
      fileName: 'عملاء المكتب.xlsx',
      importedBy: 'Import importer',
      totalDataRows: 40,
      imported: landed,
      refused: 40 - landed,
      customersWaiting: 40 - landed,
      policiesRead: 4,
      policiesWithErrors: lists.insurers.length > 0 ? 3 : 4,
    });
    expect(landed).toBe(7);
  });

  it('names every refused row by its sheet, its line and its reason in Arabic', async () => {
    const refused = await rowsOf(id, 'REFUSED');
    const expected = rows().filter(
      (r) => r.sheet !== 'POLICIES' && r.refusedFor.length > 0,
    );
    expect(refused).toHaveLength(expected.length);
    const line = new Map<string, number>();
    for (const row of rows()) {
      const number = (line.get(row.sheet) ?? 1) + 1;
      line.set(row.sheet, number);
      if (row.sheet === 'POLICIES' || row.refusedFor.length === 0) continue;
      const stored = await prisma.legacyImportIssue.findFirstOrThrow({
        where: { batchId: id, sheet: row.sheet, lineNumber: number },
      });
      const reasons = stored.reasons as unknown as ImportReason[];
      expect(
        reasons.map((r) => r.code).sort(),
        `${row.sheet} line ${number}`,
      ).toEqual([...row.refusedFor].sort());
      const shown = refused.find((r) => r.id === stored.id);
      expect(shown?.reasons).toEqual(
        reasons.map((r) => reasonText(row.sheet, r)),
      );
      expect(shown?.correctable).toBe(true);
    }
  });

  it('keeps no identity number in the clear', async () => {
    const issues = await prisma.legacyImportIssue.findMany({
      where: { batchId: id },
    });
    const text = JSON.stringify(issues);
    const numbers = rows().flatMap((r) =>
      [r.values.nationalId, r.values.passportNumber].filter(
        (v): v is string => (v ?? '').length > 5,
      ),
    );
    expect(numbers.length).toBeGreaterThan(5);
    for (const number of numbers) expect(text).not.toContain(number);
  });

  it('lands an incomplete row and says what it lacks', async () => {
    const incomplete = await rowsOf(id, 'INCOMPLETE');
    const rami = incomplete.find((r) => r.rowName?.startsWith('رامي'));
    expect(rami?.missing.map((m) => m.field)).toEqual(
      expect.arrayContaining(['nationality', 'dateOfBirth', 'placeOfBirth']),
    );
    expect(rami?.settled).toBe(false);
    // The complete person and the complete company are not in the list.
    expect(incomplete.some((r) => r.rowName?.startsWith('ميساء'))).toBe(false);
    expect(incomplete.some((r) => r.rowName?.includes('الأخضر'))).toBe(false);

    const customer = await prisma.customer.findUniqueOrThrow({
      where: { id: rami?.customer?.id },
      include: { kycRecords: true, consentRecords: true, disability: true },
    });
    expect(customer).toMatchObject({
      source: 'LEGACY_IMPORT',
      status: 'PENDING_KYC',
      ownerUserId: importer.id,
      consentRecords: [],
      disability: null,
    });
    expect(customer.kycRecords).toHaveLength(1);
  });

  it('lands the owner on the company the same file brought in', async () => {
    const company = await prisma.customer.findFirstOrThrow({
      where: { legalName: { contains: `الأخضر للتجارة ${TAG}` } },
      include: { ubos: true, legalForm: true },
    });
    expect(company.legalForm?.code).toBe('LIMITED_LIABILITY');
    expect(company.seniorManagementNames).toHaveLength(2);
    expect(company.capitalAmount?.toFixed(3)).toBe('50000.000');
    expect(company.ubos).toHaveLength(1);
    expect(company.ubos[0]).toMatchObject({
      isAuthorizedSignatory: true,
      isPep: false,
    });
  });

  it('lands a row whose employee is unknown, and says who it is with', async () => {
    const [basel, ...others] = await rowsOf(id, 'NEEDS_EMPLOYEE');
    expect(others).toEqual([]);
    expect(basel.withEmployee).toBe('Import importer');
    expect(basel.reasons[0].ar).toContain('موظف ترك العمل');
  });

  it('creates no policy by itself, and names the policy rows that are wrong', async () => {
    expect(
      await prisma.policy.count({ where: { policyNumber: { contains: TAG } } }),
    ).toBe(0);
    const policies = await rowsOf(id, 'POLICIES');
    expect(policies.length).toBeGreaterThanOrEqual(3);
    // Decision 213/2: a policy that was refused is corrected like a customer.
    expect(policies.every((p) => p.correctable)).toBe(true);
  });

  it('tells the holders of the correction code, and nobody else', async () => {
    type Bell = { items: { kind: string; count: number; href: string }[] };
    const mine = (bell: Bell) =>
      bell.items.find((i) => i.kind === 'import_rows_refused');
    const told = mine(
      await call<Bell>('get', '/notifications', corrector, 200),
    );
    expect(told?.href).toBe('/settings/customer-import');
    // Files, not rows: one long file must not drown the rest of the bell.
    expect(told?.count).toBeGreaterThanOrEqual(1);
    expect(told?.count).toBeLessThan(33);
    expect(
      mine(await call<Bell>('get', '/notifications', importer, 200)),
    ).toBeUndefined();
  });

  it('gives back the refused rows alone, and closes them when the file returns', async () => {
    const { bytes, headers } = await download(`${at(id)}/refused`, importer);
    expect(headers['cache-control']).toBe('no-store');
    const back = readImportWorkbook(bytes);
    expect(back.filter((row) => row.sheet !== 'POLICIES')).toHaveLength(33);
    expect(back.every((row) => row.reference)).toBe(true);
    const exported = await prisma.auditLogEntry.findFirstOrThrow({
      where: { entityId: id, action: 'EXPORT' },
    });
    expect(exported.isSensitiveDataAccess).toBe(true);

    // Two of them, one corrected in Excel and one left as it was.
    const pick = back.filter(
      (r) => r.cells.givenName === 'دانا' || r.cells.givenName === 'فارس',
    );
    const second = await importRows(
      pick.map((r) => ({
        sheet: r.sheet,
        values: {
          ...r.cells,
          ...(r.cells.givenName === 'دانا'
            ? { contactEmail: 'dana@example.com' }
            : {}),
        },
        refused: { reason: 'كما كان', reference: r.reference as string },
      })),
    );
    expect(await report(second)).toMatchObject({
      totalDataRows: 2,
      imported: 1,
      refused: 1,
      waiting: 1,
    });
    expect(await report(id)).toMatchObject({
      refused: 33,
      customersWaiting: 31,
      returned: 2,
    });
  });

  it('imports the same file again without one customer twice', async () => {
    const again = await report(await importRows(rows()));
    // The two people with nothing but a name are refused by it; so is everybody else.
    expect(again.imported).toBe(0);
    expect(again.refused).toBe(40);
  });
});

describe('correcting a refused row on screen', () => {
  const open = (rowId: string, actor = corrector, status = 200) =>
    call<ImportRowForm>(
      'get',
      `/imports/customers/rows/${rowId}`,
      actor,
      status,
    );
  type Answer =
    | { landed: true; customerId: string }
    | { landed: false; row: ImportRowForm };
  const correct = (rowId: string, body: object, status = 200) =>
    call<Answer>(
      'post',
      `/imports/customers/rows/${rowId}/correct`,
      corrector,
      status,
      body,
    );
  const valuesOf = (form: ImportRowForm) =>
    Object.fromEntries(form.columns.map((c) => [c.field, c.value]));
  const refusedRow = async (row: RowForFile) => {
    const id = await importRows([row]);
    const [refused] = await rowsOf(id, 'REFUSED');
    return { id, rowId: refused.id };
  };

  it('decision 234 — a national number another customer holds is refused by that name, in the file and in its correction', async () => {
    const number = nationalNumber();
    await importRows([person('ماجد', { nationalId: number })]);
    const { rowId } = await refusedRow(person('وائل', { nationalId: number }));
    const form = await open(rowId);
    const said = form.columns.find((c) => c.field === 'nationalId')?.problems;
    expect(said).toHaveLength(1);
    expect(JSON.stringify(said)).toContain('ماجد');
    const still = await correct(rowId, { values: valuesOf(form) });
    expect(still.landed).toBeFalsy();
    const done = await correct(rowId, {
      values: { ...valuesOf(form), nationalId: nationalNumber() },
    });
    expect(done.landed).toBeTruthy();
  });

  it('shows what was typed beside what is wrong, keeps a second mistake, then lands', async () => {
    const { id, rowId } = await refusedRow(
      person('سيرين', {
        nationality: 'الأردن',
        nationalId: '12345',
        dateOfBirth: 'لا أعرف',
      }),
    );
    const form = await open(rowId);
    const field = (f: ImportRowForm, name: string) =>
      f.columns.find((c) => c.field === name);
    expect(field(form, 'nationalId')).toMatchObject({ value: '12345' });
    expect(field(form, 'nationalId')?.problems).toHaveLength(1);
    expect(field(form, 'dateOfBirth')?.problems).toHaveLength(1);
    expect(field(form, 'nationality')?.options?.length).toBeGreaterThan(200);

    const number = nationalNumber('2345');
    const still = await correct(rowId, {
      values: { ...valuesOf(form), nationalId: number },
    });
    if (still.landed) throw new Error('the row landed with an unread date');
    expect(field(still.row, 'nationalId')).toMatchObject({
      value: number,
      problems: [],
    });
    expect((await report(id)).waiting).toBe(1);

    const done = await correct(rowId, {
      values: { ...valuesOf(still.row), dateOfBirth: '1991-03-02' },
    });
    if (!done.landed) throw new Error('the corrected row did not land');
    const customer = await prisma.customer.findUniqueOrThrow({
      where: { id: done.customerId },
      include: { kycRecords: true },
    });
    expect(customer.dateOfBirth?.toISOString().slice(0, 10)).toBe('1991-03-02');
    // Nobody was named, so the customer is with the one who corrected the row, who can open the file.
    expect(customer.ownerUserId).toBe(corrector.id);
    expect(customer.kycRecords[0].createdByUserId).toBe(corrector.id);
    expect(await report(id)).toMatchObject({ waiting: 0, corrected: 1 });
    const kept = await prisma.legacyImportIssue.findUniqueOrThrow({
      where: { id: rowId },
    });
    expect(kept).toMatchObject({
      resolution: 'CORRECTED',
      rowDataEnc: null,
      customerId: done.customerId,
      resolvedByUserId: corrector.id,
    });
    // It still lacks fields, and the report says so exactly as for a row that landed at once.
    const [mine] = await rowsOf(id, 'INCOMPLETE', corrector);
    expect(mine.customer).toMatchObject({ id: customer.id, mayOpen: true });
    const [seen] = await rowsOf(id, 'INCOMPLETE', importer);
    expect(seen.customer?.mayOpen).toBe(false);
  });

  it('has its «اعرف عميلك» file sent by the responsible employee, who then is its maker', async () => {
    const email = (
      await prisma.user.findUniqueOrThrow({ where: { id: corrector.id } })
    ).email;
    const id = await importRows([
      person('ميرفت', { responsibleEmployee: email }),
    ]);
    const [row] = await rowsOf(id, 'INCOMPLETE');
    const customerId = row.customer!.id;
    const kyc = await prisma.kYCRecord.findFirstOrThrow({
      where: { customerId },
    });
    expect(kyc).toMatchObject({
      status: 'DRAFT',
      createdByUserId: importer.id,
    });

    // Without a birth date and a nationality it is refused by name, and stays where it was.
    const refused = await call<{ code: string }>(
      'post',
      `/kyc-records/${kyc.id}/submit`,
      corrector,
      422,
    );
    expect(refused.code).toBe('KYC_INDIVIDUAL_NEEDS_IDENTIFIERS');
    await prisma.customer.update({
      where: { id: customerId },
      data: { dateOfBirth: new Date('1990-02-03'), nationality: 'JO' },
    });
    await call('post', `/kyc-records/${kyc.id}/submit`, corrector, 201);
    expect(
      await prisma.kYCRecord.findUniqueOrThrow({ where: { id: kyc.id } }),
    ).toMatchObject({ status: 'SUBMITTED', createdByUserId: corrector.id });
  });

  it('leaves a corrected row with the importer, and listed, when the employee it names is not here', async () => {
    const { id, rowId } = await refusedRow(
      person('غيث', { contactEmail: 'خطأ', responsibleEmployee: 'لا أحد' }),
    );
    const values = { ...valuesOf(await open(rowId)), contactEmail: '' };
    const done = await correct(rowId, { values });
    if (!done.landed) throw new Error('the corrected row did not land');
    const customer = await prisma.customer.findUniqueOrThrow({
      where: { id: done.customerId },
    });
    expect(customer.ownerUserId).toBe(importer.id);
    expect((await report(id)).needsEmployee).toBe(1);
  });

  it('makes one customer when two people correct one row at once', async () => {
    const { rowId } = await refusedRow(person('جود', { contactEmail: 'خطأ' }));
    const values = { ...valuesOf(await open(rowId)), contactEmail: '' };
    const answers = await Promise.all(
      [1, 2].map(() =>
        request(app.getHttpServer())
          .post(`/imports/customers/rows/${rowId}/correct`)
          .set({ Authorization: `Bearer ${corrector.token}` })
          .send({ values }),
      ),
    );
    expect(answers.map((a) => a.status).sort()).toEqual([200, 409]);
    expect(
      await prisma.customer.count({
        where: { legalName: `جود خالد استيراد ${TAG}` },
      }),
    ).toBe(1);
  });

  it('lets a person who shares a name be confirmed as another, and records who said so', async () => {
    await importRows([person('شهد')]);
    const { rowId } = await refusedRow(person('شهد'));
    const form = await open(rowId);
    expect(form.mayBeAnotherPerson).toBe(true);
    const values = valuesOf(form);
    expect((await correct(rowId, { values })).landed).toBe(false);
    const done = await correct(rowId, { values, differentPerson: true });
    if (!done.landed) throw new Error('the second person did not land');
    expect(
      await prisma.duplicateNameWarning.findFirst({
        where: { createdCustomerId: done.customerId },
      }),
    ).toMatchObject({ actorUserId: corrector.id, samePerson: false });
  });

  it('forgets the name and the cells of a row that is dropped, and keeps the count', async () => {
    const { id, rowId } = await refusedRow(
      person('غسان', { contactPhone: '1' }),
    );
    const drop = `/imports/customers/rows/${rowId}/drop`;
    await call('post', drop, corrector, 204);
    await call('post', drop, corrector, 409);
    expect(
      await prisma.legacyImportIssue.findUniqueOrThrow({
        where: { id: rowId },
      }),
    ).toMatchObject({ resolution: 'DROPPED', rowName: null, rowDataEnc: null });
    expect(await report(id)).toMatchObject({
      refused: 1,
      waiting: 0,
      dropped: 1,
    });
    await download(`${at(id)}/refused`, importer, 409);
  });

  it('needs BOTH codes: the correction code alone opens nothing', async () => {
    const { rowId } = await refusedRow(person('نبال', { contactPhone: '1' }));
    await open(rowId, importer, 403);

    const role = await prisma.role.create({
      data: {
        name: `CORRECT_ONLY_${TAG}`,
        nameAr: 'تصحيح فقط',
        nameEn: 'Correct only',
      },
    });
    const permission = await prisma.permission.findUniqueOrThrow({
      where: { code: 'customer-import.correct' },
    });
    await prisma.rolePermission.create({
      data: { roleId: role.id, permissionId: permission.id },
    });
    const half = await login('half', role.name);
    // The report opens — it is the row that does not.
    await call('get', '/imports/customers/batches', half, 200);
    const refused = await request(app.getHttpServer())
      .get(`/imports/customers/rows/${rowId}`)
      .set({ Authorization: `Bearer ${half.token}` });
    expect(refused.status).toBe(403);
    expect((refused.body as { code: string }).code).toBe(
      'IMPORT_CORRECTION_NEEDS_CUSTOMER_PERMISSION',
    );
    await call('post', `/imports/customers/rows/${rowId}/drop`, half, 403);
  });
});

describe('an import that is still going, or stopped before its end', () => {
  const people = (n: number, word: string) =>
    Array.from({ length: n }, (_, i) =>
      person(`${word}${i}`, i % 2 ? { contactEmail: 'خطأ' } : {}),
    );

  it('answers the upload before the rows are in, and the report counts as they go', async () => {
    const { id } = await upload(
      buildImportWorkbook(lists, people(60, 'سائر')),
      importer,
    );
    const seen = await report(id);
    expect(seen).toMatchObject({ state: 'RUNNING', totalDataRows: 60 });
    expect(seen.imported + seen.refused).toBeLessThan(60);
    await ended(id);
    expect(await report(id)).toMatchObject({
      state: 'FINISHED',
      imported: 30,
      refused: 30,
      screened: 30,
      incomplete: 30,
    });
    expect(await rowsOf(id, 'REFUSED')).toHaveLength(30);
  });

  it('a fault in the middle keeps what was read, says it stopped, and the same file finishes the work', async () => {
    const rows = people(10, 'منقطع');
    const landing = app.get(ImportRowsService);
    const land = landing.land.bind(landing) as ImportRowsService['land'];
    let read = 0;
    const fault = vi.spyOn(landing, 'land').mockImplementation((...asked) => {
      read += 1;
      if (read === 5) throw new Error('the database went away');
      return land(...asked);
    });
    const file = buildImportWorkbook(lists, rows);
    const id = await ended((await upload(file, importer)).id);
    fault.mockRestore();
    expect(await report(id)).toMatchObject({
      state: 'STOPPED',
      totalDataRows: 10,
      imported: 2,
      refused: 2,
    });
    expect(await rowsOf(id, 'REFUSED')).toHaveLength(2);

    const again = await ended((await upload(file, importer)).id);
    expect(await report(again)).toMatchObject({
      state: 'FINISHED',
      imported: 3,
      refused: 7,
    });
  });

  it('a server that went away is not «running» for ever', async () => {
    const id = await importRows(people(1, 'صامت'));
    await prisma.legacyImportBatch.update({
      where: { id },
      data: { finishedAt: null, lastProgressAt: new Date() },
    });
    expect((await report(id)).state).toBe('RUNNING');
    await prisma.legacyImportBatch.update({
      where: { id },
      data: { lastProgressAt: new Date(Date.now() - 4 * 60_000) },
    });
    expect((await report(id)).state).toBe('STOPPED');
  });
});

describe('what is refused whole, and who may ask', () => {
  it('a file that is not the template, or no file, with nothing written', async () => {
    const before = await prisma.legacyImportBatch.count();
    const codeOf = async (file: Buffer, name?: string) =>
      (await upload<{ code: string }>(file, importer, 422, name)).code;
    expect(await codeOf(Buffer.from('الاسم\nليلى'), 'عملاء.csv')).toBe(
      'IMPORT_NOT_EXCEL',
    );
    expect(await codeOf(buildImportWorkbook(lists))).toBe(
      'IMPORT_FILE_HAS_NO_DATA_ROWS',
    );
    const none = await call<{ code: string }>(
      'post',
      '/imports/customers',
      importer,
      422,
    );
    expect(none.code).toBe('IMPORT_FILE_NOT_ATTACHED');
    expect(await prisma.legacyImportBatch.count()).toBe(before);
  });

  it('somebody with neither code reads no report', async () => {
    const outsider = await login('outsider', 'CLAIMS_OFFICER');
    await call('get', '/imports/customers/batches', outsider, 403);
    await upload(buildImportWorkbook(lists), outsider, 403);
  });

  it('an unknown batch is not an empty report', async () => {
    const unknown = '00000000-0000-4000-8000-000000000000';
    await call('get', at(unknown), importer, 404);
    await call('get', `${at(unknown)}/rows?group=REFUSED`, importer, 404);
  });

  it('lists the imports, newest first, a page at a time', async () => {
    const page = await call<{ items: { id: string }[]; total: number }>(
      'get',
      '/imports/customers/batches?page=1&pageSize=2',
      importer,
      200,
    );
    const first = await call<{ items: { id: string }[] }>(
      'get',
      '/imports/customers/batches?page=0&pageSize=2',
      importer,
      200,
    );
    expect(page.total).toBeGreaterThan(4);
    expect(page.items.map((b) => b.id)).not.toContain(first.items[0].id);
  });
});
