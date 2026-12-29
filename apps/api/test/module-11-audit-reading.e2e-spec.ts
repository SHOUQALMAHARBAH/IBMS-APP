import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type {
  AuditCustomerView,
  AuditEntryDetailView,
  AuditLogEntryView,
} from '../src/modules/audit-trail/audit-trail.config';
import { officeDefaultDurationRows } from '../src/modules/sla/rfq-quote-response-baseline';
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

/**
 * OWNER DECISION 240/4 — THE AUDIT SCREEN'S OWN READING.
 *
 * The row says whose record it is, from the live file; the texts are opened one entry at a time, by the
 * reader's own codes, and the opening is itself recorded; after the erasure the number stays and nothing
 * else does.
 */
const RUN = runTag();
const A = `zz-m11r-a-${RUN}`;
const B = `zz-m11r-b-${RUN}`;
const OLD_ADDRESS = `شارع الجامعة ${RUN}`;
const NEW_ADDRESS = `شارع المدينة ${RUN}`;
const REASON = `طلب العميل ذلك ${RUN}`;

const PHONE = '962798123456';

let app: INestApplication<App>;
/** Works on the customer, and reads the trail with every code there is. */
let everything: Actor;
/** `audit-log.read` and nothing about customers. */
let bare: Actor;
/** What the external auditor holds: the trail and the customer's file, and no identity number. */
let auditor: Actor;
let otherOffice: Actor;
let customer: { id: string; customerNumber: number };
let correction: AuditLogEntryView;

type Page = {
  items: AuditLogEntryView[];
  total: number;
  customer?: AuditCustomerView | null;
};

async function get<T>(as: Actor, path: string, status = 200): Promise<T> {
  const res = await request(app.getHttpServer())
    .get(path)
    .set(bearer(as.accessToken));
  expect(res.status, JSON.stringify(res.body)).toBe(status);
  return res.body as T;
}
const browse = (as: Actor, query: string) =>
  get<Page>(as, `/audit-trail?pageSize=200&${query}`);
const entry = (as: Actor, id: string) =>
  get<AuditEntryDetailView>(as, `/audit-trail/entries/${id}`);

async function write<T = { id: string }>(
  verb: 'post' | 'put' | 'patch',
  path: string,
  body: object,
): Promise<T> {
  const res = await request(app.getHttpServer())
    [verb](path)
    .set(bearer(everything.accessToken))
    .send(body);
  expect(res.status, JSON.stringify(res.body)).toBeLessThan(300);
  return res.body as T;
}

const shown = (detail: AuditEntryDetailView, field: string) =>
  detail.changes.find((c) => c.field === field);
const his = () => `customerNumber=${customer.customerNumber}`;

beforeAll(async () => {
  app = await createTestApp();
  await standUpOffice(A, A);
  await standUpOffice(B, B);
  const codes = (
    await rawPrisma.permission.findMany({
      where: { NOT: [{ scope: 'PLATFORM' }, { scope: 'INSURANCE_COMPANY' }] },
      select: { code: true },
    })
  ).map((p) => p.code);
  const actor = async (office: string, label: string, held: string[]) =>
    userIn(app, office, await roleWith(office, label, held), `m11r-${label}`);
  everything = await actor(A, 'ALL', codes);
  bare = await actor(A, 'BARE', ['audit-log.read']);
  auditor = await actor(A, 'AUDITOR', ['audit-log.read', 'customer.read']);
  otherOffice = await actor(B, 'ALL', codes);

  await rawPrisma.slaPolicy.createMany({
    data: officeDefaultDurationRows().map(({ escalations, ...row }) => {
      void escalations;
      return {
        ...row,
        organizationId: A,
        createdByUserId: everything.userId,
        effectiveFrom: new Date('2025-01-01'),
      };
    }),
    skipDuplicates: true,
  });

  const made = await write('post', '/customers', {
    customerType: 'CORPORATE',
    legalName: `سامر وشركاه ${RUN}`,
    registrationNumber: `CR-${RUN}`,
    natureOfBusiness: 'تجارة',
    nationality: 'JO',
    contactPhone: PHONE,
    contactEmail: `samer${RUN}@post.test`,
    languagePreference: 'AR',
    registeredAddress: OLD_ADDRESS,
  });
  customer = await rawPrisma.customer.findUniqueOrThrow({
    where: { id: made.id },
    select: { id: true, customerNumber: true },
  });
  await write('patch', `/customers/${customer.id}`, {
    registeredAddress: NEW_ADDRESS,
    reason: REASON,
  });
  const page = await browse(everything, `${his()}&action=UPDATE`);
  const found = page.items.find((i) =>
    i.changedFields.includes('registeredAddress'),
  );
  if (!found) throw new Error(JSON.stringify(page.items));
  correction = found;
}, 120_000);

afterAll(async () => {
  await app.close();
  await removeGateFixture([A, B]);
}, 120_000);

describe('whose record a row is about', () => {
  it('the number and the name of the live file, on the page and on every row of his', async () => {
    const page = await browse(bare, his());
    const him = {
      id: customer.id,
      customerNumber: customer.customerNumber,
      name: expect.stringContaining('سامر') as string,
      erased: false,
    };
    expect(page.customer).toEqual(him);
    expect(page.total).toBeGreaterThan(1);
    for (const item of page.items) expect(item.customer).toEqual(him);
  });

  it('an act on another record of his is found by his number too', async () => {
    const survey = await write('post', '/risk-profiles', {
      customerId: customer.id,
      siteLabel: `فرع ${RUN}`,
    });
    const page = await browse(bare, `${his()}&entityType=RiskProfile`);
    expect(page.items.map((i) => i.entityId)).toEqual([survey.id]);
    expect(page.items[0].customer?.id).toBe(customer.id);
  });

  it('a number nobody has answers nobody and no rows, not the whole log', async () => {
    const page = await browse(bare, 'customerNumber=2147483647');
    expect(page).toMatchObject({ customer: null, total: 0, items: [] });
  });

  it.each(['0', '-1', '1.5', 'سامر', '2147483648'])(
    'a customer number of «%s» is refused',
    async (typed) => {
      const said = await get<{ code: string }>(
        bare,
        `/audit-trail?customerNumber=${encodeURIComponent(typed)}`,
        400,
      );
      expect(said.code).toBe('VALIDATION_FAILED');
    },
  );

  it('another office finds neither him nor his rows', async () => {
    const page = await browse(otherOffice, his());
    expect(page).toMatchObject({ customer: null, total: 0 });
    await get(otherOffice, `/audit-trail/entries/${correction.id}`, 404);
  });

  it('what he told the office about a disability names him to nobody without that code', async () => {
    const person = await write('post', '/customers', {
      customerType: 'INDIVIDUAL',
      givenName: 'هالة',
      familyName: RUN,
      nationalId: '9871234506',
      dateOfBirth: '1984-05-06',
      nationality: 'JO',
      languagePreference: 'AR',
      contactPhone: PHONE,
      contactEmail: `hala${RUN}@post.test`,
    });
    const { customerNumber } = await rawPrisma.customer.findUniqueOrThrow({
      where: { id: person.id },
      select: { customerNumber: true },
    });
    await write('put', `/customers/${person.id}/disability`, {
      answer: 'NONE',
    });
    const hers = `customerNumber=${customerNumber}`;
    const kind = 'entityType=CustomerDisability';
    expect((await browse(bare, `${kind}&${hers}`)).total).toBe(0);
    const unnamed = await browse(bare, kind);
    expect(unnamed.total).toBeGreaterThan(0);
    for (const item of unnamed.items) expect(item.customer).toBeNull();
    const named = await browse(everything, `${kind}&${hers}`);
    expect(named.total).toBe(unnamed.total);
    expect(named.items[0].customer?.id).toBe(person.id);
  });

  it('a suspicion report is beside nobody’s name, whoever reads', async () => {
    await write('post', '/suspicion-reports', {
      customerId: customer.id,
      description: `اشتباه بمصدر المال ${RUN}`,
    });
    const page = await browse(everything, his());
    expect(page.items.filter((i) => /Suspicion/.test(i.entityType))).toEqual(
      [],
    );
    for (const item of (await browse(everything, '')).items)
      if (/Suspicion/.test(item.entityType)) expect(item.customer).toBeNull();
  });
});

describe('what stood in the fields', () => {
  it('the list carries the names of the fields and no text', async () => {
    const all = JSON.stringify(await browse(everything, ''));
    for (const text of [OLD_ADDRESS, NEW_ADDRESS, REASON, PHONE])
      expect(all).not.toContain(text);
    expect(correction.changedFields).toEqual(
      expect.arrayContaining(['registeredAddress']),
    );
  });

  it('one entry shows both sides to whoever may read them in his file, and the opening is recorded', async () => {
    const detail = await entry(auditor, correction.id);
    expect(shown(detail, 'registeredAddress')).toEqual({
      field: 'registeredAddress',
      before: [{ kind: 'TEXT', value: OLD_ADDRESS }],
      after: [{ kind: 'TEXT', value: NEW_ADDRESS }],
    });
    const [opening] = await rawPrisma.auditLogEntry.findMany({
      where: { userId: auditor.userId, entityId: correction.id },
    });
    expect(opening).toMatchObject({
      action: 'READ',
      entityType: 'AuditLogEntry',
      isSensitiveDataAccess: true,
    });
    expect(
      (opening.afterValue as { fieldsOpened: string[] }).fieldsOpened,
    ).toEqual(expect.arrayContaining(['registeredAddress']));
  });

  it('a reader without the customer’s file is told there was an address, and not what it was', async () => {
    const detail = await entry(bare, correction.id);
    expect(shown(detail, 'registeredAddress')).toMatchObject({
      before: [{ kind: 'NOT_PERMITTED' }],
      after: [{ kind: 'NOT_PERMITTED' }],
    });
    expect(JSON.stringify(detail)).not.toContain(OLD_ADDRESS);
  });

  it('without the code of the trail nothing opens', async () => {
    const role = await roleWith(A, 'NONE', ['customer.read']);
    const none = await userIn(app, A, role, 'm11r-none');
    await get(none, '/audit-trail', 403);
    await get(none, `/audit-trail/entries/${correction.id}`, 403);
  });
});

describe('after his identity is erased', () => {
  it('the number stays; the name and the address before and after are gone', async () => {
    await rawPrisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_org_id', ${A}, true)`;
      await tx.$queryRaw`SELECT "erasure_private"."overwrite_customer"(${A}, ${customer.id})`;
    });
    const page = await browse(everything, his());
    const him = {
      customerNumber: customer.customerNumber,
      name: null,
      erased: true,
    };
    expect(page.customer).toMatchObject(him);
    expect(page.items[0].customer).toMatchObject(him);
    const detail = await entry(everything, correction.id);
    expect(shown(detail, 'registeredAddress')).toMatchObject({
      before: [{ kind: 'ERASED' }],
      after: [{ kind: 'ERASED' }],
    });
    for (const text of [OLD_ADDRESS, NEW_ADDRESS, REASON, 'سامر'])
      expect(JSON.stringify([page, detail])).not.toContain(text);
  });
});
