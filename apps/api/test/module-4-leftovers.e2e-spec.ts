import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import type { RoleName } from '@ibms/db';
import { NationalNumberBackfillService } from '../src/modules/customer/national-number-backfill.service';
import { SYSTEM_ACCOUNT_EMAIL } from '../src/common/org-context/per-organization.runner';
import { OrgContextService } from '../src/common/org-context/org-context.service';
import { ensureRole, prisma } from './tenant-prisma';
import { nationalNumber } from './utils/national-number';
import { createTestApp } from './utils/test-app';
import { freshTotp } from './utils/totp';

/**
 * OWNER DECISION 234 — what was left of the customer file: one customer per national number, ten
 * digits for a Jordanian, and the correction request chosen from a list.
 */
const PASSWORD = 'Correct-Horse-Battery-Staple-9';
const run = () => `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const TAG = `M4L${run()}`;

interface Body {
  id: string;
  code?: string;
  message?: string;
  params?: Record<string, string>;
  nationalId?: string | null;
  countries?: { code: string; nameAr: string }[];
  [key: string]: unknown;
}

let app: INestApplication<App>;
let sales: string;
let privacy: string;

async function login(label: string, role: RoleName): Promise<string> {
  const email = `${label}-${run()}@ibms.test`;
  const server = app.getHttpServer();
  await request(server)
    .post('/auth/signup')
    .send({ fullName: 'Module Three User', email, password: PASSWORD })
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
    .send({
      credentialId: enroll.credentialId,
      code: await freshTotp(secret),
    })
    .expect(200);
  const r = await ensureRole(role);
  await prisma.userRoleAssignment.create({
    data: { userId: session.user.id, roleId: r.id },
  });
  return session.accessToken;
}

type Method = 'get' | 'post' | 'patch';
async function call(
  method: Method,
  path: string,
  token: string,
  status: number,
  body?: object,
): Promise<Body> {
  const res = await request(app.getHttpServer())
    [method](path)
    .set({ Authorization: `Bearer ${token}` })
    .send(body);
  expect(res.status, `${method} ${path} → ${JSON.stringify(res.body)}`).toBe(
    status,
  );
  return res.body as Body;
}

const person = (over: object = {}) => ({
  customerType: 'INDIVIDUAL',
  givenName: 'رنا',
  familyName: `${TAG}`,
  nationalId: nationalNumber('2345'),
  dateOfBirth: '1990-01-01',
  nationality: 'JO',
  contactPhone: '+962790000000',
  contactEmail: `p-${run()}@example.test`,
  languagePreference: 'AR',
  ...over,
});
const company = (over: object = {}) => ({
  customerType: 'CORPORATE',
  legalName: `شركة ${TAG} ${run()}`,
  registrationNumber: `CR-${run()}`,
  registeredAddress: 'عمّان',
  natureOfBusiness: 'تجارة',
  nationality: 'JO',
  contactPhone: '+962790000000',
  contactEmail: `c-${run()}@example.test`,
  languagePreference: 'AR',
  ...over,
});

beforeAll(async () => {
  app = await createTestApp();
  sales = await login('m4-sales', 'SALES_RELATIONSHIP_OFFICER');
  privacy = await login('m4-dpo', 'DATA_PROTECTION_OFFICER');
}, 60_000);

afterAll(async () => {
  await app.close();
});

describe('question 1 — one customer of the office per national number', () => {
  it('refuses the second by the first one’s name, on opening a file and on completing one', async () => {
    const number = nationalNumber();
    const first = await call(
      'post',
      '/customers',
      sales,
      201,
      person({ nationalId: number, givenName: 'الأولى' }),
    );
    // Written another way it is the same number.
    const second = await call(
      'post',
      '/customers',
      sales,
      409,
      person({ nationalId: ` ${number} ` }),
    );
    expect(second.code).toBe('CUSTOMER_NATIONAL_NUMBER_ALREADY_RECORDED');
    expect(second.params?.name).toContain('الأولى');
    expect(JSON.stringify(second)).not.toContain(number);

    const other = await call('post', '/customers', sales, 201, person());
    await prisma.customer.update({
      where: { id: other.id },
      data: { nationalIdEnc: null, nationalIdKey: null },
    });
    const filled = await call(
      'patch',
      `/customers/${other.id}/file-details`,
      sales,
      409,
      { nationalId: number },
    );
    expect(filled.code).toBe('CUSTOMER_NATIONAL_NUMBER_ALREADY_RECORDED');
    // Nothing about the stored number travels, and the search does not find by it.
    const read = await call('get', `/customers/${first.id}`, sales, 200);
    expect(JSON.stringify(read)).not.toContain('nationalIdKey');
    expect(JSON.stringify(read)).not.toContain(number);
    const found = await call(
      'get',
      `/customers/search?q=${number}`,
      sales,
      200,
    );
    expect(JSON.stringify(found)).not.toContain(first.id);
  });

  it('two people at the same moment leave one customer', async () => {
    const number = nationalNumber();
    const answers = await Promise.all(
      [1, 2, 3].map(() =>
        request(app.getHttpServer())
          .post('/customers')
          .set({ Authorization: `Bearer ${sales}` })
          .send(person({ nationalId: number })),
      ),
    );
    expect(answers.map((a) => a.status).sort()).toEqual([201, 409, 409]);
  });

  it('fills older customers, counts a pair that already shares one and leaves both', async () => {
    const number = nationalNumber();
    const a = await call(
      'post',
      '/customers',
      sales,
      201,
      person({ nationalId: number }),
    );
    const b = await call('post', '/customers', sales, 201, person());
    const sealed = await prisma.customer.findUniqueOrThrow({
      where: { id: a.id },
    });
    await prisma.customer.updateMany({
      where: { id: { in: [a.id, b.id] } },
      data: { nationalIdEnc: sealed.nationalIdEnc, nationalIdKey: null },
    });
    const system = await prisma.user.findFirstOrThrow({
      where: {
        email: SYSTEM_ACCOUNT_EMAIL,
        organizationId: sealed.organizationId,
      },
    });
    const backfill = app.get(NationalNumberBackfillService);
    const fill = () =>
      app
        .get(OrgContextService)
        .runAs(sealed.organizationId, () =>
          backfill.fillOffice(system.id, sealed.organizationId),
        );
    const done = await fill();
    expect(done.sharedBefore).toBe(1);
    expect(done.filled).toBeGreaterThanOrEqual(2);
    expect(await fill()).toEqual({
      filled: 0,
      sharedBefore: 0,
      unreadable: 0,
    });
    const rows = await prisma.customer.findMany({
      where: { id: { in: [a.id, b.id] } },
    });
    expect(rows).toHaveLength(2);
    expect(rows.map((r) => r.nationalNumberSharedBefore).sort()).toEqual([
      false,
      true,
    ]);
    const entry = await prisma.auditLogEntry.findFirstOrThrow({
      where: { entityType: 'Organization', userId: system.id },
      orderBy: { occurredAt: 'desc' },
    });
    expect(JSON.stringify(entry)).toContain('sharedBefore');
    expect(JSON.stringify(entry)).not.toContain(number);
    // One row that cannot be read is counted, and the office's others are still filled.
    const [first, last] = [a.id, b.id].sort();
    await prisma.customer.update({
      where: { id: first },
      data: { nationalIdEnc: 'cannot be read', nationalIdKey: null },
    });
    await prisma.customer.update({
      where: { id: last },
      data: { nationalIdKey: null, nationalNumberSharedBefore: false },
    });
    expect(await fill()).toEqual({
      filled: 1,
      sharedBefore: 0,
      unreadable: 1,
    });
    // A third one is still refused.
    await call(
      'post',
      '/customers',
      sales,
      409,
      person({ nationalId: number }),
    );
    // Left as it was, the unreadable row would be counted by the next run on this database.
    await prisma.customer.update({
      where: { id: first },
      data: { nationalIdEnc: null },
    });
  });
});

it('question 14 — a Jordanian’s number is ten digits, for the customer, an owner and an insured person', async () => {
  for (const nationalId of ['123456789', '12345678901', '99010123A5']) {
    const refused = await call(
      'post',
      '/customers',
      sales,
      422,
      person({ nationalId }),
    );
    expect(refused.code).toBe('NATIONAL_NUMBER_NOT_TEN_DIGITS');
  }
  const made = await call('post', '/customers', sales, 201, company());
  const owner = await call('post', `/customers/${made.id}/ubos`, sales, 422, {
    givenName: 'مالك',
    familyName: TAG,
    ownershipPercent: 60,
    isPep: false,
    nationality: 'JO',
    dateOfBirth: '1980-01-01',
    nationalId: '12345678',
  });
  expect(owner.code).toBe('NATIONAL_NUMBER_NOT_TEN_DIGITS');
  const insured = await call(
    'post',
    `/customers/${made.id}/insured-persons`,
    sales,
    422,
    {
      fullName: `سائق ${TAG}`,
      role: 'driver_motor_fleet',
      nationality: 'JO',
      dateOfBirth: '1980-01-01',
      nationalId: '12345678',
    },
  );
  expect(insured.code).toBe('NATIONAL_NUMBER_NOT_TEN_DIGITS');
});

it('question 24 — a correction names one of the customer’s own open correction requests', async () => {
  const mine = await call('post', '/customers', sales, 201, person());
  const other = await call('post', '/customers', sales, 201, person());
  const ask = (customerId: string, type: string) =>
    call('post', '/dsr', privacy, 201, {
      type,
      customerId,
      requestText: 'تاريخ ميلادي مسجَّل خطأ، أرجو تصحيحه.',
      intakeChannel: 'WEBSITE_FORM',
    });
  const request1 = await ask(mine.id, 'CORRECTION');
  const access = await ask(mine.id, 'ACCESS');
  const theirs = await ask(other.id, 'CORRECTION');

  const list = (await call(
    'get',
    `/customers/${mine.id}/correction-requests`,
    sales,
    200,
  )) as unknown as object[];
  // Its date and its state only: the request itself stays with who may read requests.
  expect(list).toEqual([
    {
      id: request1.id,
      status: 'RECEIVED',
      receivedAt: expect.any(String) as string,
    },
  ]);

  for (const wrong of [theirs.id, access.id]) {
    const refused = await call(
      'patch',
      `/customers/${mine.id}/identifiers`,
      sales,
      422,
      {
        dateOfBirth: '1991-02-02',
        reason: 'خطأ في تاريخ الميلاد كما ورد في الهوية',
        answersRequestType: 'dsr',
        answersRequestId: wrong,
      },
    );
    expect(refused.code).toBe('CORRECTION_REQUEST_NOT_THIS_CUSTOMERS');
  }
  const untouched = await prisma.customer.findUniqueOrThrow({
    where: { id: mine.id },
  });
  expect(untouched.dateOfBirth?.toISOString()).toContain('1990-01-01');
  await call('patch', `/customers/${mine.id}/identifiers`, sales, 200, {
    dateOfBirth: '1991-02-02',
    reason: 'خطأ في تاريخ الميلاد كما ورد في الهوية',
    answersRequestType: 'dsr',
    answersRequestId: request1.id,
  });
});

it('item 3 — Jordan is the first country of every list, and the rest follow in Arabic order', async () => {
  const { countries } = await call('get', '/customers/form-lists', sales, 200);
  const names = countries!.map((c) => c.nameAr);
  expect(countries![0].code).toBe('JO');
  expect(names.slice(1)).toEqual(
    [...names.slice(1)].sort((a, b) => a.localeCompare(b, 'ar')),
  );
});
