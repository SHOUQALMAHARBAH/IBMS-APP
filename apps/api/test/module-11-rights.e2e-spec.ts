import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { rawPrisma } from './tenant-prisma';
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
import { PROVIDER_E2E_PASSWORD } from './utils/provider-user';
import { freshTotp } from './utils/totp';
import { jordanDay } from './utils/transfer';
import { readZip } from '../src/modules/insurer/word-form/zip-reader';
import { officeDefaultDurationRows } from '../src/modules/sla/rfq-quote-response-baseline';
import { COPY_SECTIONS } from '../src/modules/pdpl/customer-copy.config';

/**
 * MODULE 11 ITEM 12, AND THE CONSENT TO LONGER KEEPING — over HTTP, in offices of its own.
 *
 * Each kind of request a person may make about his data is walked to its outcome, and each refusal is
 * asserted by its code with the case that passes beside it.
 */
const RUN = runTag();
const A = `zz-m11r-a-${RUN}`;
const B = `zz-m11r-b-${RUN}`;
const REASON = 'سبب مكتوب للاختبار يتجاوز عشرة أحرف';
const NINE = 'تسعة أحر';

const OFFICER = [
  'dsr.log',
  'dsr.handle',
  'dsr.close',
  'consent.manage',
  'retention.extend',
  'legal-hold.manage',
] as const;
const CLERK = [
  'customer.create',
  'customer.read',
  'customer.update',
  'customer.360-view.read',
  'customer.all-owners.read',
  'dsr.log',
] as const;

type Person = Actor & { totpSecret: string };
let app: INestApplication<App>;
const http = () => request(app.getHttpServer());
let officer: Person;
let second: Person;
let clerk: Person;
let reader: Person; // reads customers, and holds nothing about anybody's rights
let officerB: Person;

type Method = 'get' | 'post' | 'patch';
const codeOf = (res: { body: unknown }) => (res.body as { code?: string }).code;
function call(method: Method, path: string, as: Actor, body?: object) {
  const req = http()[method](path).set(bearer(as.accessToken));
  return body === undefined ? req : req.send(body);
}
async function ok<T>(
  method: Method,
  path: string,
  as: Actor,
  body?: object,
): Promise<T> {
  const res = await call(method, path, as, body);
  if (res.status >= 300) {
    throw new Error(
      `${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 500)}`,
    );
  }
  return res.body as T;
}
async function refused(
  method: Method,
  path: string,
  as: Actor,
  body: object | undefined,
  status: number,
  code: string,
): Promise<void> {
  const res = await call(method, path, as, body);
  expect([res.status, codeOf(res)]).toEqual([status, code]);
}
function file(path: string, as: Actor) {
  return call('get', path, as)
    .buffer(true)
    .parse((res, done) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));
      res.on('end', () => done(null, Buffer.concat(chunks)));
    });
}
const workbookText = (bytes: Buffer): string =>
  [
    ...readZip(bytes, {
      maxEntries: 500,
      maxUnpackedBytes: 20 * 1024 * 1024,
    }).values(),
  ]
    .map((part) => part.toString('utf8'))
    .join('\n');
async function stepUp(as: Person): Promise<void> {
  await http()
    .post('/auth/step-up')
    .set(bearer(as.accessToken))
    .send({
      password: PROVIDER_E2E_PASSWORD,
      code: await freshTotp(as.totpSecret),
    })
    .expect(200);
}

/** A day counted from today, as the office writes one. */
function dayFromNow(days: number): string {
  const d = new Date(
    new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Amman' }),
  );
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
async function asOwner(sql: string, ...params: unknown[]): Promise<void> {
  await rawPrisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`SET LOCAL session_replication_role = replica`);
    await tx.$executeRawUnsafe(sql, ...params);
  });
}
async function customerIn(
  org: string,
  ownerUserId: string,
  name: string,
): Promise<string> {
  const row = await rawPrisma.customer.create({
    data: {
      organizationId: org,
      customerType: 'INDIVIDUAL',
      legalName: name,
      ownerUserId,
    },
  });
  return row.id;
}
/** One policy of his, which ended (or will end) on `day`. */
async function policyEnded(customerId: string, day: string): Promise<string> {
  const opportunity = await rawPrisma.opportunity.create({
    data: { organizationId: A, customerId },
  });
  const insurer = await rawPrisma.insurer.upsert({
    where: { id: `${A}-insurer` },
    update: {},
    create: {
      id: `${A}-insurer`,
      organizationId: A,
      legalName: `شركة ${RUN}`,
      isActive: true,
    },
  });
  const { ownerUserId: placedByUserId } =
    await rawPrisma.customer.findUniqueOrThrow({
      where: { id: customerId },
      select: { ownerUserId: true },
    });
  const policy = await rawPrisma.policy.create({
    data: {
      organizationId: A,
      customerId,
      opportunityId: opportunity.id,
      insurerId: insurer.id,
      insuranceLine: 'Motor Comprehensive',
      requestedPremium: '10.000',
      placedByUserId,
      expiryDate: new Date(day),
    },
  });
  if (new Date(day) < new Date()) {
    await asOwner(
      `UPDATE "Policy" SET "status" = 'EXPIRED' WHERE "id" = $1`,
      policy.id,
    );
  }
  return policy.id;
}
/** The relationship ended `days` days ago, and the file is blocked the way the night does it. */
async function endedAndBlocked(id: string, days: number): Promise<void> {
  await asOwner(
    `UPDATE "Customer" SET "blockedOn" = CURRENT_DATE - $2::int WHERE "id" = $1`,
    id,
    days,
  );
}

interface Handling {
  id: string;
  status: string;
  customer: {
    customerNumber: number;
    legalName: string;
    erased: boolean;
  } | null;
  insuredPersonName: string | null;
  outcomes: {
    outcome: string;
    reason: string;
    touched: string[];
    recordedByName: string | null;
  }[];
  copy: {
    sections: string[];
    takenAt: string | null;
    handedOverNote: string | null;
  } | null;
  correctionsRecorded: number | null;
  erasure: { answer: string; keptYears: number } | null;
  consents: { id: string; purpose: string; stands: boolean }[] | null;
}
async function requestOf(
  subject: { customerId: string } | { insuredPersonId: string },
  type: string,
  verified = true,
): Promise<string> {
  const { id } = await ok<{ id: string }>('post', '/dsr', officer, {
    ...subject,
    type,
    requestText: 'نصّ طلب صاحب البيانات كما ورد',
    intakeChannel: 'IN_PERSON',
  });
  if (verified) {
    await ok('post', `/dsr/${id}/verify-identity`, officer, {
      verificationMeans: 'البطاقة الشخصية',
    });
    await ok('post', `/dsr/${id}/start`, officer);
  }
  return id;
}
const handling = (id: string) =>
  ok<Handling>('get', `/dsr/${id}/handling`, officer);
const consentOf = (customerId: string, purpose: string, more: object = {}) =>
  ok<{ id: string; statedPurpose: string | null; validUntil: string | null }>(
    'post',
    '/consent-records',
    officer,
    { customerId, purpose, granted: true, channel: 'IN_PERSON', ...more },
  );

beforeAll(async () => {
  app = await createTestApp();
  for (const org of [A, B]) await standUpOffice(org, org);
  const officerRole = await roleWith(A, 'M11R_OFFICER', OFFICER);
  officer = (await userIn(app, A, officerRole, 'm11ro')) as Person;
  second = (await userIn(app, A, officerRole, 'm11rs')) as Person;
  clerk = (await userIn(
    app,
    A,
    await roleWith(A, 'M11R_CLERK', CLERK),
    'm11rc',
  )) as Person;
  reader = (await userIn(
    app,
    A,
    await roleWith(A, 'M11R_READER', [
      'customer.read',
      'customer.all-owners.read',
    ]),
    'm11rr',
  )) as Person;
  officerB = (await userIn(
    app,
    B,
    await roleWith(B, 'M11R_OFFICER', OFFICER),
    'm11rb',
  )) as Person;
  for (const [org, by] of [
    [A, officer],
    [B, officerB],
  ] as const) {
    // Every kind of record the fixture's customers hold: a kind with no period is never due.
    await rawPrisma.retentionScheduleItem.createMany({
      data: ['CustomerFile', 'AmlOperation', 'InsuranceContract'].map((c) => ({
        organizationId: org,
        recordCategory: c,
        retentionPeriodMonths: 84,
        confirmedByLegalCounselAt: new Date(),
        confirmedByLegalCounselByUserId: by.userId,
      })),
    });
    await rawPrisma.consentTextVersion.create({
      data: {
        organizationId: org,
        versionNumber: 1,
        purposeAr: 'نصّ الاختبار',
        dataCategoriesAr: 'نصّ الاختبار',
        sharingPartiesAr: 'نصّ الاختبار',
        publishedByUserId: by.userId,
        publishedByNameShown: 'موظف الاختبار',
      },
    });
    await rawPrisma.slaPolicy.createMany({
      data: officeDefaultDurationRows().map(({ escalations, ...row }) => {
        void escalations;
        return {
          ...row,
          organizationId: org,
          createdByUserId: by.userId,
          effectiveFrom: new Date(Date.now() - 365 * 86_400_000),
        };
      }),
    });
  }
}, 120_000);

afterAll(async () => {
  await removeGateFixture([A, B]);
  await app?.close();
}, 120_000);

describe('consent to longer keeping — a purpose, a period, and nothing else', () => {
  let customerId = '';
  beforeAll(async () => {
    customerId = await customerIn(A, clerk.userId, `سامر الموافقة ${RUN}`);
  });
  const base = {
    purpose: 'KEEPING_RECORDS_LONGER',
    granted: true,
    channel: 'IN_PERSON',
  };

  it('refuses it without a purpose, without a period, and with a last day that is not ahead', async () => {
    const send = (more: object, code: string) =>
      refused(
        'post',
        '/consent-records',
        officer,
        { customerId, ...base, ...more },
        422,
        code,
      );
    await send(
      { validUntil: dayFromNow(1) },
      'CONSENT_LONGER_KEEPING_NEEDS_A_PURPOSE',
    );
    await send(
      { statedPurpose: NINE, validUntil: dayFromNow(1) },
      'CONSENT_LONGER_KEEPING_NEEDS_A_PURPOSE',
    );
    await send(
      { statedPurpose: REASON },
      'CONSENT_LONGER_KEEPING_NEEDS_A_PERIOD',
    );
    // Today is not ahead. Tomorrow is, and is the record of the next test.
    await send(
      { statedPurpose: REASON, validUntil: dayFromNow(0) },
      'CONSENT_LONGER_KEEPING_NEEDS_A_PERIOD',
    );
  });

  it('keeps both and shows them, and takes neither on another kind of consent', async () => {
    const row = await consentOf(customerId, 'KEEPING_RECORDS_LONGER', {
      statedPurpose: REASON,
      validUntil: dayFromNow(1),
    });
    expect(row).toMatchObject({
      statedPurpose: REASON,
      validUntil: dayFromNow(1),
    });
    await refused(
      'post',
      '/consent-records',
      officer,
      {
        customerId,
        purpose: 'MARKETING',
        granted: true,
        channel: 'IN_PERSON',
        validUntil: dayFromNow(9),
      },
      422,
      'CONSENT_PERIOD_ONLY_FOR_LONGER_KEEPING',
    );
  });

  it('is only a customer’s to give', async () => {
    const lead = await rawPrisma.lead.create({
      data: {
        organizationId: A,
        fullName: `عميل محتمل ${RUN}`,
        source: 'REFERRAL',
        ownerUserId: clerk.userId,
      },
    });
    await refused(
      'post',
      '/consent-records',
      officer,
      {
        leadId: lead.id,
        ...base,
        statedPurpose: REASON,
        validUntil: dayFromNow(9),
      },
      422,
      'CONSENT_LONGER_KEEPING_IS_FOR_A_CUSTOMER',
    );
  });
});

describe('longer keeping of a customer’s file on his own consent', () => {
  let mine = '';
  let other = '';
  let consent = '';
  const extend = (body: object) => ({
    recordCategory: 'CustomerFile',
    recordIds: [mine],
    basis: 'CUSTOMER_EXPLICIT_CONSENT',
    note: REASON,
    ...body,
  });
  beforeAll(async () => {
    mine = await customerIn(A, clerk.userId, `هالة التمديد ${RUN}`);
    other = await customerIn(A, clerk.userId, `عمر الآخر ${RUN}`);
    consent = (
      await consentOf(mine, 'KEEPING_RECORDS_LONGER', {
        statedPurpose: REASON,
        validUntil: dayFromNow(400),
      })
    ).id;
  });

  it('lists the consents that stand, and another office sees none of them', async () => {
    const list = await ok<{ id: string; customerName: string }[]>(
      'get',
      '/retention-notices/keeping-consents',
      officer,
    );
    expect(list.map((c) => c.id)).toContain(consent);
    expect(
      await ok('get', '/retention-notices/keeping-consents', officerB),
    ).toEqual([]);
    await call('get', '/retention-notices/keeping-consents', clerk).expect(403);
  });

  it('refuses a marketing consent, another customer’s file and a period past the consent', async () => {
    const marketing = (await consentOf(mine, 'MARKETING')).id;
    await refused(
      'post',
      '/retention-notices/extend',
      officer,
      extend({ consentRecordId: marketing }),
      422,
      'EXTENSION_CONSENT_NOT_USABLE',
    );
    await refused(
      'post',
      '/retention-notices/extend',
      officer,
      extend({ consentRecordId: consent, recordIds: [other] }),
      422,
      'EXTENSION_CONSENT_OF_ANOTHER_CUSTOMER',
    );
    await refused(
      'post',
      '/retention-notices/extend',
      officer,
      extend({
        basis: 'LEGISLATIVE_PROVISION',
        instrument: 'Law',
        article: '1',
      }),
      400,
      'EXTENSION_NEEDS_MONTHS',
    );
    await refused(
      'post',
      '/retention-notices/extend',
      officer,
      extend({ consentRecordId: consent, months: 24 }),
      422,
      'EXTENSION_BEYOND_CONSENT',
    );
  });

  it('runs to the consent’s last day, the database honours it, and a withdrawal ends it', async () => {
    const done = await ok<{ extended: number; extendedUntil: string }>(
      'post',
      '/retention-notices/extend',
      officer,
      extend({ consentRecordId: consent }),
    );
    expect(done.extended).toBe(1);
    const until = new Date(done.extendedUntil).toLocaleDateString('en-CA', {
      timeZone: 'Asia/Amman',
    });
    expect(until).toBe(dayFromNow(400));

    // Eight years after the end, with a seven-year period: due, but for his consent.
    await policyEnded(mine, '2018-01-01');
    const standing = async () =>
      (
        await rawPrisma.$queryRawUnsafe<{ standing: string }[]>(
          `SELECT "standing" FROM "customer_erasure_standing"($1, $2)`,
          A,
          mine,
        )
      )[0].standing;
    expect(await standing()).toBe('NOT_DUE');
    await ok('post', `/consent-records/${consent}/confirm-withdrawal`, officer);
    expect(await standing()).toBe('DUE');
    await refused(
      'post',
      '/retention-notices/extend',
      officer,
      extend({ consentRecordId: consent }),
      422,
      'EXTENSION_CONSENT_NOT_USABLE',
    );
  });
});

describe('a copy of his data', () => {
  const NATIONAL = `99${String(Date.now()).slice(-8)}`;
  const FAMILY = `النسخة${RUN}`;
  let customerId = '';
  let id = '';
  beforeAll(async () => {
    const created = await ok<{ id: string }>('post', '/customers', clerk, {
      customerType: 'INDIVIDUAL',
      givenName: 'ليلى',
      familyName: FAMILY,
      nationalId: NATIONAL,
      nationality: 'JO',
      dateOfBirth: '1990-05-04',
      contactPhone: '+962795000111',
      contactEmail: `layla-${RUN}@ibms.test`,
      languagePreference: 'AR',
    });
    customerId = created.id;
    id = await requestOf({ customerId }, 'ACCESS', false);
  });

  it('is refused before the second proof, before the identity check, and for another kind of request', async () => {
    await call('get', `/dsr/${id}/copy`, officer).expect(403);
    await stepUp(officer);
    await refused(
      'get',
      `/dsr/${id}/copy`,
      officer,
      undefined,
      422,
      'DSR_IDENTITY_NOT_VERIFIED_YET',
    );
    await ok('post', `/dsr/${id}/verify-identity`, officer, {
      verificationMeans: 'البطاقة الشخصية',
    });
    await ok('post', `/dsr/${id}/start`, officer);
    const objection = await requestOf({ customerId }, 'OBJECTION');
    await refused(
      'get',
      `/dsr/${objection}/copy`,
      officer,
      undefined,
      422,
      'DSR_COPY_IS_FOR_ACCESS_ONLY',
    );
    // The clerk who logged the request does not hand out the file.
    await call('get', `/dsr/${id}/copy`, clerk).expect(403);
  });

  it('holds his own data in full, on the same sheets as everybody’s, and is recorded before it leaves', async () => {
    const before = await handling(id);
    expect(before.copy).toEqual({
      sections: [...COPY_SECTIONS],
      takenAt: null,
      handedOverNote: null,
    });

    const res = await file(`/dsr/${id}/copy`, officer);
    expect(res.status).toBe(200);
    const text = workbookText(res.body as Buffer);
    expect(text).toContain(FAMILY);
    expect(text).toContain(NATIONAL);
    expect(text).toContain('+962795000111');
    expect(text).toContain(`layla-${RUN}@ibms.test`);
    for (const section of COPY_SECTIONS) expect(text).toContain(section);
    // No other customer of the office is in it.
    expect(text).not.toContain('هالة التمديد');

    const rows = await rawPrisma.auditLogEntry.findMany({
      where: { organizationId: A, entityId: id, action: 'EXPORT' },
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].userId).toBe(officer.userId);
    expect(rows[0].isSensitiveDataAccess).toBe(true);
    expect((await handling(id)).copy?.takenAt).not.toBeNull();
  });

  it('closes with its outcome and reason, by a second person', async () => {
    await refused(
      'post',
      `/dsr/${id}/fulfil`,
      officer,
      { reason: NINE },
      422,
      'DSR_OUTCOME_NEEDS_A_REASON',
    );
    await ok('post', `/dsr/${id}/fulfil`, officer, { reason: REASON });
    const [outcome] = (await handling(id)).outcomes;
    expect(outcome).toMatchObject({
      outcome: 'DONE',
      reason: REASON,
      touched: ['COPY_GIVEN'],
    });
    await ok('post', `/dsr/${id}/answer`, officer, {
      answeredOn: jordanDay(),
      answeredChannel: 'IN_PERSON',
    });
    await call('post', `/dsr/${id}/close`, officer).expect(403);
    await ok('post', `/dsr/${id}/close`, second);
  });

  it('is not made for a person insured on somebody else’s file', async () => {
    const policyId = await policyEnded(customerId, '2099-01-01');
    const person = await rawPrisma.insuredPerson.create({
      data: {
        organizationId: A,
        customerId,
        policyId,
        role: 'Insured',
        fullName: `مؤمَّن عليه ${RUN}`,
      },
    });
    const his = await requestOf({ insuredPersonId: person.id }, 'ACCESS');
    await refused(
      'get',
      `/dsr/${his}/copy`,
      officer,
      undefined,
      422,
      'DSR_COPY_NEEDS_A_CUSTOMER',
    );
    const page = await handling(his);
    expect(page.customer).toBeNull();
    expect(page.insuredPersonName).toBe(`مؤمَّن عليه ${RUN}`);
  });

  it('belongs to one office: another cannot open the request nor its copy', async () => {
    await stepUp(officerB);
    await call('get', `/dsr/${id}/handling`, officerB).expect(404);
    await call('get', `/dsr/${id}/copy`, officerB).expect(404);
  });
});

describe('erasure — the answer is the law’s period, and it says nothing more', () => {
  it('answers «not due», «court hold» and «erased», and marks nothing done while his file stands', async () => {
    const customerId = await customerIn(A, clerk.userId, `رنا المحو ${RUN}`);
    const id = await requestOf({ customerId }, 'DELETION');
    // The years are this office's own period, 84 months. No date and no reason stand beside them.
    expect((await handling(id)).erasure).toEqual({
      answer: 'NOT_DUE',
      keptYears: 7,
    });
    await refused(
      'post',
      `/dsr/${id}/fulfil`,
      officer,
      { confirmNoOpenRetentionHold: true, reason: REASON },
      422,
      'DSR_ERASURE_NOT_DONE_YET',
    );
    const hold = await ok<{ id: string }>('post', '/legal-holds', officer, {
      scope: `قضية ${RUN}`,
      reason: REASON,
      customerId,
    });
    expect((await handling(id)).erasure?.answer).toBe('COURT_HOLD');
    await ok('post', `/legal-holds/${hold.id}/release`, officer);

    await ok('post', `/dsr/${id}/partially-fulfil`, officer, {
      retentionScheduleReference: 'CustomerFile',
      partialFulfilmentJustification: REASON,
    });
    expect((await handling(id)).outcomes[0]).toMatchObject({
      outcome: 'PARTLY_DONE',
      touched: [],
    });
    await asOwner(
      `UPDATE "Customer" SET "identityErasedAt" = now() WHERE "id" = $1`,
      customerId,
    );
    const after = await handling(id);
    expect(after.erasure?.answer).toBe('ERASED');
    expect(after.customer?.erased).toBe(true);
  });
});

describe('objection, hiding and withdrawal', () => {
  it.each(['OBJECTION', 'RESTRICTION'])(
    '%s stops marketing through the consent register, and is not done before that',
    async (type) => {
      const customerId = await customerIn(
        A,
        clerk.userId,
        `نادر ${type} ${RUN}`,
      );
      const marketing = (await consentOf(customerId, 'MARKETING')).id;
      const id = await requestOf({ customerId }, type);
      expect((await handling(id)).consents).toMatchObject([
        { id: marketing, purpose: 'MARKETING', stands: true },
      ]);
      await refused(
        'post',
        `/dsr/${id}/fulfil`,
        officer,
        { reason: REASON },
        422,
        'DSR_MARKETING_CONSENT_STANDS',
      );
      await ok('post', `/dsr/${id}/consents/${marketing}/withdraw`, officer);
      const stored = await rawPrisma.consentRecord.findUniqueOrThrow({
        where: { id: marketing },
      });
      expect(stored.withdrawnAt).not.toBeNull();
      await ok('post', `/dsr/${id}/fulfil`, officer, { reason: REASON });
      expect((await handling(id)).outcomes[0].touched).toEqual([
        'MARKETING_CONSENT',
      ]);
      await refused(
        'post',
        `/dsr/${id}/consents/${marketing}/withdraw`,
        officer,
        undefined,
        422,
        'DSR_STATE_FORBIDS_THAT_STEP',
      );
    },
  );

  it('a withdrawal takes back the consent he names, and only his own', async () => {
    const customerId = await customerIn(A, clerk.userId, `سناء السحب ${RUN}`);
    const stranger = await customerIn(A, clerk.userId, `غريب ${RUN}`);
    const consent = (await consentOf(customerId, 'UNDERWRITING')).id;
    const foreign = (await consentOf(stranger, 'UNDERWRITING')).id;
    const id = await requestOf({ customerId }, 'CONSENT_WITHDRAWAL');
    await refused(
      'post',
      `/dsr/${id}/fulfil`,
      officer,
      { reason: REASON },
      422,
      'DSR_NO_CONSENT_WITHDRAWN',
    );
    await refused(
      'post',
      `/dsr/${id}/consents/${foreign}/withdraw`,
      officer,
      undefined,
      422,
      'DSR_CONSENT_NOT_OF_THIS_REQUEST',
    );
    await ok('post', `/dsr/${id}/consents/${consent}/withdraw`, officer);
    await ok('post', `/dsr/${id}/fulfil`, officer, { reason: REASON });
    expect((await handling(id)).outcomes[0].touched).toEqual(['OTHER_CONSENT']);
  });

  it('a refusal keeps its reason, and an outcome is never rewritten — not by the api’s own role', async () => {
    const customerId = await customerIn(A, clerk.userId, `فادي الرفض ${RUN}`);
    const id = await requestOf({ customerId }, 'OBJECTION', false);
    await refused(
      'post',
      `/dsr/${id}/reject`,
      officer,
      { reason: NINE },
      422,
      'DSR_OUTCOME_NEEDS_A_REASON',
    );
    await ok('post', `/dsr/${id}/reject`, officer, { reason: REASON });
    expect((await handling(id)).outcomes).toMatchObject([
      { outcome: 'REFUSED', reason: REASON, touched: [] },
    ]);
    await expect(
      rawPrisma.dataSubjectRequestOutcome.updateMany({
        where: { dsrId: id },
        data: { reason: 'سبب آخر تماماً' },
      }),
    ).rejects.toThrow();
  });
});

describe('correction', () => {
  it('is done through the customer’s own file, naming the request', async () => {
    const customerId = await customerIn(A, clerk.userId, `هدى التصحيح ${RUN}`);
    const id = await requestOf({ customerId }, 'CORRECTION');
    await refused(
      'post',
      `/dsr/${id}/fulfil`,
      officer,
      { reason: REASON },
      422,
      'DSR_CORRECTION_NOT_RECORDED',
    );
    await ok('patch', `/customers/${customerId}`, clerk, {
      contactPhone: '+962795000222',
      reason: REASON,
      answersRequestType: 'dsr',
      answersRequestId: id,
    });
    expect((await handling(id)).correctionsRecorded).toBe(1);
    await ok('post', `/dsr/${id}/fulfil`, officer, { reason: REASON });
    expect((await handling(id)).outcomes[0].touched).toEqual([
      'CUSTOMER_DETAILS',
    ]);
  });
});

describe('a former customer keeps his rights', () => {
  it('is found by the two screens that need him and by no other search, and his request is logged', async () => {
    // Letters only: a run's digits glued to a word are cut differently by the search's own words.
    const tag = RUN.replace(/\d/g, (d) => 'abcdefghij'[Number(d)]);
    const name = `كريم السابق ${tag}`;
    const customerId = await customerIn(A, clerk.userId, name);
    await endedAndBlocked(customerId, 10);
    const found = async (as: Actor, purpose = '') =>
      (
        await ok<{ id: string; maskedIdentity: string | null }[]>(
          'get',
          `/customers/search?q=${encodeURIComponent(name)}${purpose}`,
          as,
        )
      ).map((c) => c.id);
    const RIGHTS = '&purpose=data-rights';
    expect(await found(clerk)).toEqual([]);
    expect(await found(clerk, RIGHTS)).toEqual([customerId]);
    // The word opens nothing for somebody who holds neither screen.
    expect(await found(reader, RIGHTS)).toEqual([]);
    await call('get', `/customers/search?q=abc&purpose=all`, clerk).expect(400);

    const id = await requestOf({ customerId }, 'ACCESS');
    expect((await handling(id)).customer?.legalName).toBe(name);
    expect((await file(`/dsr/${id}/copy`, officer)).status).toBe(200);

    // On a blocked file only one consent is taken: to keep it longer.
    await refused(
      'post',
      '/consent-records',
      officer,
      {
        customerId,
        purpose: 'MARKETING',
        granted: true,
        channel: 'IN_PERSON',
      },
      409,
      'BLOCKED_RECORD_IS_NOT_CHANGED',
    );
    await consentOf(customerId, 'KEEPING_RECORDS_LONGER', {
      statedPurpose: REASON,
      validUntil: dayFromNow(30),
    });
  });
});
