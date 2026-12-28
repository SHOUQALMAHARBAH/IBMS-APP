import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { OrgContextService } from '../src/common/org-context/org-context.service';
import { EncryptionService } from '../src/modules/security/encryption.service';
import type { App } from 'supertest/types';
import { ensureRole, prisma } from './tenant-prisma';
import { createTestApp } from './utils/test-app';
import { freshTotp } from './utils/totp';
import type { RoleName } from '@ibms/db';
import { nationalNumber } from './utils/national-number';

/**
 * MODULE 3 ITEM 5 — a customer's disability and its medical report, through the real routes
 * (owner decisions 213 rulings 3-4, 215, 232 ruling 6).
 */
const PASSWORD = 'Correct-Horse-Battery-Staple-9';
const run = () => `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const TWO_MB = 2 * 1024 * 1024;

const pdf = (text: string) => Buffer.from(`%PDF-1.7\n${text}`);
const png = (size: number) =>
  Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    Buffer.alloc(size - 8, 7),
  ]);

interface View {
  answer: string;
  kinds: { kind: string; duration: string }[];
  updatedAt: string | null;
  reportSeenByName: string | null;
  reportSeenAt: string | null;
  reportStoredAt: string | null;
  reportRequest: string;
  code?: string;
  params?: Record<string, string>;
}

let app: INestApplication<App>;
let sales: string;
let salesId: string;
let compliance: string;

async function login(
  label: string,
  role: RoleName,
): Promise<{ token: string; id: string }> {
  const email = `${label}-${run()}@ibms.test`;
  const server = app.getHttpServer();
  await request(server)
    .post('/auth/signup')
    .send({ fullName: `Disability ${label}`, email, password: PASSWORD })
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
  const r = await ensureRole(role);
  await prisma.userRoleAssignment.create({
    data: { userId: session.user.id, roleId: r.id },
  });
  return { token: session.accessToken, id: session.user.id };
}

async function call(
  method: 'get' | 'post' | 'put',
  path: string,
  token: string,
  status: number,
  body?: object,
): Promise<View> {
  const res = await request(app.getHttpServer())
    [method](path)
    .set({ Authorization: `Bearer ${token}` })
    .send(body);
  expect(res.status, `${method} ${path} → ${JSON.stringify(res.body)}`).toBe(
    status,
  );
  return res.body as View;
}

async function upload(
  id: string,
  file: Buffer,
  status: number,
  reason?: string,
): Promise<View> {
  const req = request(app.getHttpServer())
    .post(`/customers/${id}/disability/report`)
    .set({ Authorization: `Bearer ${sales}` });
  if (reason !== undefined) void req.field('correctionReason', reason);
  const res = await req.attach('file', file, 'سكري-وغسيل-كلى.pdf');
  expect(res.status, JSON.stringify(res.body)).toBe(status);
  return res.body as View;
}

async function customer(over: object = {}): Promise<string> {
  const body = (await call('post', '/customers', sales, 201, {
    customerType: 'INDIVIDUAL',
    givenName: 'سلمى',
    familyName: `إعاقة${run()}`,
    nationalId: nationalNumber('2345'),
    dateOfBirth: '1990-01-01',
    nationality: 'JO',
    contactPhone: '+962790000000',
    contactEmail: `d-${run()}@example.test`,
    languagePreference: 'AR',
    ...over,
  })) as unknown as { id: string };
  return body.id;
}

const at = (id: string) => `/customers/${id}/disability`;

const payload = (answer: string | string[], duration?: string) =>
  answer === 'NONE' || answer === 'NOT_ASKED'
    ? { answer }
    : {
        answer: 'RECORDED',
        kinds: [answer].flat().map((kind) => ({ kind, duration })),
      };

/** Records one kind, several, or an answer that names none, on the row as it stands. */
async function record(
  id: string,
  answer: string | string[],
  duration?: string,
): Promise<View> {
  const now = await call('get', at(id), sales, 200);
  return call('put', at(id), sales, 200, {
    ...payload(answer, duration),
    openedAt: now.updatedAt ?? undefined,
  });
}

beforeAll(async () => {
  app = await createTestApp();
  ({ token: sales, id: salesId } = await login(
    'sales',
    'SALES_RELATIONSHIP_OFFICER',
  ));
  ({ token: compliance } = await login('compliance', 'COMPLIANCE_OFFICER'));
}, 60_000);

afterAll(async () => {
  await app.close();
});

describe('module 3 item 5 — a disability and its medical report', () => {
  it('starts at «لم يُسأل», and nobody without its own code reaches any of it', async () => {
    const id = await customer();
    expect(await call('get', at(id), sales, 200)).toEqual({
      answer: 'NOT_ASKED',
      kinds: [],
      updatedAt: null,
      reportSeenByName: null,
      reportSeenAt: null,
      reportStoredAt: null,
      reportRequest: 'NONE',
      // Module 11: the days a replaced report is kept, the office's own row of the durations.
      replacedReportDays: 7,
    });
    // The compliance officer opens every customer's file and holds none of this.
    await call('get', `/customers/${id}`, compliance, 200);
    await call('get', at(id), compliance, 403);
    await call('put', at(id), compliance, 403, { answer: 'NONE' });
    await call('post', `${at(id)}/report-seen`, compliance, 403);
    await call('post', `${at(id)}/report`, compliance, 403);
    await call('get', `${at(id)}/report`, compliance, 403);
  });

  it('is stored encrypted, reaches no other answer about the customer, and is never in the audit trail', async () => {
    const id = await customer();
    const before = await call('get', `/customers/${id}`, compliance, 200);
    const missing = await call('put', at(id), sales, 422, {
      ...payload('MOBILITY'),
    });
    const unnamed = await call('put', at(id), sales, 422, {
      answer: 'RECORDED',
      kinds: [],
    });
    expect(unnamed.code).toBe('DISABILITY_KIND_MISSING');
    expect(missing.code).toBe('DISABILITY_DURATION_MISSING');
    const saved = await record(id, ['MOBILITY', 'HEARING'], 'PERMANENT');
    expect(saved).toMatchObject({
      answer: 'RECORDED',
      kinds: [
        { kind: 'MOBILITY', duration: 'PERMANENT' },
        { kind: 'HEARING', duration: 'PERMANENT' },
      ],
      reportRequest: 'ASK',
    });
    expect(await call('get', `/customers/${id}`, compliance, 200)).toEqual(
      before,
    );
    const row = await prisma.customerDisability.findUniqueOrThrow({
      where: { customerId: id },
    });
    expect(JSON.stringify(row)).not.toContain('MOBILITY');
    const trail = await prisma.auditLogEntry.findMany({
      where: { entityType: 'CustomerDisability', entityId: row.id },
    });
    expect(
      trail.some((a) => a.action === 'CREATE' && a.isSensitiveDataAccess),
    ).toBe(true);
    expect(JSON.stringify(trail)).not.toMatch(/MOBILITY|PERMANENT/);
  });

  it('records «اطّلعت على التقرير» under a name and a date, and never asks a permanent one again — a year later either', async () => {
    const id = await customer();
    expect((await call('post', `${at(id)}/report-seen`, sales, 422)).code).toBe(
      'DISABILITY_NOT_RECORDED',
    );
    await record(id, 'VISUAL', 'PERMANENT');
    const seen = await call('post', `${at(id)}/report-seen`, sales, 201);
    expect(seen).toMatchObject({
      reportSeenByName: 'Disability sales',
      reportRequest: 'NOT_AGAIN',
    });
    expect(seen.reportSeenAt).not.toBeNull();
    expect((await call('post', `${at(id)}/report-seen`, sales, 409)).code).toBe(
      'DISABILITY_REPORT_ALREADY_SEEN',
    );
    // At the renewal: the stamp is from the year before.
    const lastYear = new Date(Date.now() - 400 * 86_400_000);
    await prisma.customerDisability.update({
      where: { customerId: id },
      data: { reportSeenAt: lastYear, createdAt: lastYear },
    });
    expect((await call('get', at(id), sales, 200)).reportRequest).toBe(
      'NOT_AGAIN',
    );
  });

  it('stores the report encrypted, opens it only here, and writes each opening down first', async () => {
    const id = await customer();
    await record(id, 'HEARING', 'PERMANENT');
    const file = pdf('SECRET-DIAGNOSIS');
    const stored = await upload(id, file, 201);
    expect(stored.reportStoredAt).not.toBeNull();
    expect(stored.reportRequest).toBe('NOT_AGAIN');

    const row = await prisma.customerDisability.findUniqueOrThrow({
      where: { customerId: id },
      include: { reportDocument: { include: { content: true } } },
    });
    const document = row.reportDocument!;
    const content = document.content!;
    expect(content.encryptionKeyId).not.toBeNull();
    expect(Buffer.from(content.bytes).includes('SECRET-DIAGNOSIS')).toBe(false);
    expect(document.classification).toBe('HIGHLY_CONFIDENTIAL');
    // The sender's own file name names the illness; it is not kept.
    expect(document.fileName).toBe('medical-report.pdf');

    // Every generic door to a document answers as if it were not there, to its own uploader too.
    for (const token of [sales, compliance]) {
      for (const path of [
        `/documents/${document.id}`,
        `/documents/${document.id}/content`,
      ]) {
        const res = await request(app.getHttpServer())
          .get(path)
          .set({ Authorization: `Bearer ${token}` });
        expect([403, 404], path).toContain(res.status);
      }
    }

    const opened = await request(app.getHttpServer())
      .get(`${at(id)}/report`)
      .set({ Authorization: `Bearer ${sales}` })
      .buffer(true)
      .parse((res, done) => {
        const parts: Buffer[] = [];
        res.on('data', (c: Buffer) => parts.push(c));
        res.on('end', () => done(null, Buffer.concat(parts)));
      })
      .expect(200);
    expect((opened.body as Buffer).equals(file)).toBe(true);
    expect(opened.headers['cache-control']).toBe('no-store');
    const openings = await prisma.auditLogEntry.findMany({
      where: { entityType: 'CustomerMedicalReport', entityId: document.id },
    });
    expect(
      openings.filter((a) => a.action === 'READ' && a.userId === salesId),
    ).toHaveLength(1);
    expect(openings.every((a) => a.isSensitiveDataAccess)).toBe(true);
  });

  it('takes a second file for a permanent disability only as a correction with its reason', async () => {
    const id = await customer();
    await record(id, 'OTHER', 'PERMANENT');
    await upload(id, pdf('first'), 201);
    await call('post', `${at(id)}/report-seen`, sales, 201);
    for (const reason of [undefined, 'قصير']) {
      const refused = await upload(id, pdf('second'), 422, reason);
      expect(refused.code).toBe('DISABILITY_REPORT_NOT_ASKED_AGAIN');
    }
    const replaced = await upload(
      id,
      pdf('second'),
      201,
      'رُفع ملف عميل آخر بالخطأ',
    );
    // The stamp was about the file that is gone.
    expect(replaced.reportSeenAt).toBeNull();
    expect(replaced.reportStoredAt).not.toBeNull();
  });

  it('keeps a duration for each kind, and a row sealed before that keeps the one it has', async () => {
    const id = await customer();
    const body = {
      answer: 'RECORDED',
      kinds: [
        { kind: 'MOBILITY', duration: 'PERMANENT' },
        { kind: 'HEARING', duration: 'TEMPORARY' },
      ],
    };
    const twice = await call('put', at(id), sales, 400, {
      ...body,
      kinds: [body.kinds[0], body.kinds[0]],
    });
    expect(JSON.stringify(twice)).toContain('kinds');
    expect((await call('put', at(id), sales, 200, body)).kinds).toEqual(
      body.kinds,
    );
    expect((await call('get', at(id), sales, 200)).kinds).toEqual(body.kinds);
    // One of the two is temporary, so a newer report may be asked for.
    await call('post', `${at(id)}/report-seen`, sales, 201);
    expect((await call('get', at(id), sales, 200)).reportRequest).toBe(
      'MAY_ASK_AGAIN',
    );
    const row = await prisma.customerDisability.findUniqueOrThrow({
      where: { customerId: id },
    });
    const old = await app.get(OrgContextService).runAs(row.organizationId, () =>
      app.get(EncryptionService).encrypt(
        'pii',
        JSON.stringify({
          answer: 'RECORDED',
          kinds: ['VISUAL', 'HEARING'],
          duration: 'PERMANENT',
        }),
        {
          userId: salesId,
          entityType: 'CustomerDisability',
          entityId: row.id,
          field: 'payloadEnc',
        },
      ),
    );
    await prisma.customerDisability.update({
      where: { id: row.id },
      data: { payloadEnc: old },
    });
    expect((await call('get', at(id), sales, 200)).kinds).toEqual([
      { kind: 'VISUAL', duration: 'PERMANENT' },
      { kind: 'HEARING', duration: 'PERMANENT' },
    ]);
  });

  it('takes a newer report for a temporary disability', async () => {
    const id = await customer();
    await record(id, 'PSYCHOLOGICAL', 'TEMPORARY');
    expect((await upload(id, pdf('one'), 201)).reportRequest).toBe(
      'MAY_ASK_AGAIN',
    );
    await upload(id, pdf('two'), 201);
    await call('post', `${at(id)}/report-seen`, sales, 201);
    await call('post', `${at(id)}/report-seen`, sales, 201);
  });

  it('checks the file by its content and its size, on both sides of the limit', async () => {
    const id = await customer();
    await record(id, 'INTELLECTUAL', 'TEMPORARY');
    expect((await upload(id, Buffer.from('PK zip'), 422)).code).toBe(
      'MEDICAL_REPORT_NOT_PDF_OR_IMAGE',
    );
    expect((await upload(id, png(TWO_MB + 1), 422)).code).toBe(
      'MEDICAL_REPORT_TOO_LARGE',
    );
    expect((await call('post', `${at(id)}/report`, sales, 422)).code).toBe(
      'UPLOAD_FILE_NOT_ATTACHED',
    );
    expect((await call('get', at(id), sales, 200)).reportStoredAt).toBeNull();
    await call('get', `${at(id)}/report`, sales, 404);
    await upload(id, png(TWO_MB), 201);
  });

  it('lets go of the report when the answer becomes that there is none', async () => {
    const id = await customer();
    await record(id, 'MOBILITY', 'PERMANENT');
    await upload(id, pdf('mistake'), 201);
    const none = await record(id, 'NONE');
    expect(none).toMatchObject({
      answer: 'NONE',
      kinds: [],
      reportStoredAt: null,
      reportRequest: 'NONE',
    });
    await call('get', `${at(id)}/report`, sales, 404);
  });

  it('two people at once leave one answer and one refusal', async () => {
    const id = await customer();
    const opened = (await record(id, 'MOBILITY', 'PERMANENT')).updatedAt;
    await call('put', at(id), sales, 200, { answer: 'NONE', openedAt: opened });
    expect(
      (
        await call('put', at(id), sales, 409, {
          ...payload('VISUAL', 'TEMPORARY'),
          openedAt: opened,
        })
      ).code,
    ).toBe('CUSTOMER_FILE_CHANGED_MEANWHILE');
    // Nothing recorded yet, and both opened the empty form.
    const fresh = await customer();
    const both = await Promise.all(
      ['MOBILITY', 'VISUAL'].map((answer) =>
        request(app.getHttpServer())
          .put(at(fresh))
          .set({ Authorization: `Bearer ${sales}` })
          .send(payload(answer, 'PERMANENT')),
      ),
    );
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
  });

  it('does not apply to a company', async () => {
    const id = await customer({
      customerType: 'CORPORATE',
      givenName: undefined,
      familyName: undefined,
      nationalId: undefined,
      dateOfBirth: undefined,
      legalName: `شركة ${run()}`,
      registrationNumber: `CR-${run()}`,
      registeredAddress: 'عمّان',
      natureOfBusiness: 'تجارة',
    });
    expect((await call('get', at(id), sales, 422)).code).toBe(
      'CUSTOMER_FIELD_NOT_FOR_THIS_KIND',
    );
  });
});
