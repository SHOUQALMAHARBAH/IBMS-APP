import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import type { RoleName } from '@ibms/db';
import { ensureRole, prisma } from './tenant-prisma';
import { createTestApp } from './utils/test-app';
import { freshTotp } from './utils/totp';
import {
  incompleteFileWhere,
  missingFileFields,
} from '../src/modules/customer/customer-completeness.config';
import { nationalNumber } from './utils/national-number';

/**
 * MODULE 3 PART 1 — the customer file is complete (owner decisions 208-أ, 213/1, 232/3), through the
 * real routes: the new fields, the passport in place of the national number, KYC approval that names
 * what is missing, the insured person, and the five list filters.
 */
const PASSWORD = 'Correct-Horse-Battery-Staple-9';
const run = () => `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const TAG = `M3F${run()}`;

interface Body {
  id: string;
  code?: string;
  message?: string;
  params?: Record<string, string>;
  nationalId?: string | null;
  passportNumber?: string | null;
  missingFields?: { field: string; owner: string | null }[];
  updatedAt?: string;
  capitalAmount?: string | null;
  countryNameAr?: string | null;
  legalFormNameAr?: string | null;
  address?: string | null;
  rescreened?: boolean;
  [key: string]: unknown;
}

let app: INestApplication<App>;
let sales: string;
let compliance: string;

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
const passport = () => `N${run().slice(-9)}`;

async function publishListEntry(entry: {
  fullName: string;
  remarks: string | null;
}): Promise<void> {
  await prisma.watchlistDatasetVersion.deleteMany({
    where: { source: 'OFAC_SDN' },
  });
  await prisma.watchlistEntry.deleteMany({ where: { source: 'OFAC_SDN' } });
  const sync = await prisma.watchlistSyncRun.create({
    data: {
      source: 'OFAC_SDN',
      status: 'succeeded',
      startedAt: new Date(),
      completedAt: new Date(),
    },
  });
  const version = await prisma.watchlistDatasetVersion.create({
    data: {
      source: 'OFAC_SDN',
      status: 'PUBLISHED',
      version: `OFAC_SDN@m3-${run()}`,
      recordCount: 1,
      downloadedAt: new Date(),
      validatedAt: new Date(),
      publishedAt: new Date(),
      syncRunId: sync.id,
    },
  });
  const normalized = entry.fullName.toLowerCase();
  await prisma.watchlistEntry.create({
    data: {
      source: 'OFAC_SDN',
      sourceRecordId: `m3-${run()}`,
      fullName: entry.fullName,
      normalizedName: normalized,
      canonicalTokens: normalized.split(' ').sort(),
      remarks: entry.remarks,
      syncRunId: sync.id,
      datasetVersionId: version.id,
    },
  });
}

beforeAll(async () => {
  app = await createTestApp();
  sales = await login('m3-sales', 'SALES_RELATIONSHIP_OFFICER');
  compliance = await login('m3-compliance', 'COMPLIANCE_OFFICER');
}, 120_000);
afterAll(async () => {
  await app?.close();
});

describe('items 2 and 3 — the passport, and what is mandatory at saving', () => {
  it('saves a non-Jordanian with a passport and no national number, masked for the reader', async () => {
    const number = passport();
    const made = await call('post', '/customers', sales, 201, {
      ...person({ nationality: 'EG', passportNumber: number }),
      nationalId: undefined,
    });
    expect(made.nationalId).toBeNull();
    expect(made.passportNumber).not.toContain(number);
    expect(JSON.stringify(made)).not.toContain('passportNumberEnc');
    expect(JSON.stringify(made)).not.toContain('passportNumberKey');

    // Stored encrypted, and revealed only to the holder of the reveal code.
    const row = await prisma.customer.findUniqueOrThrow({
      where: { id: made.id },
    });
    expect(row.passportNumberEnc).not.toContain(number);
    const reveal = {
      field: 'passportNumber',
      reason: 'Checking the passport copy on file.',
    };
    await call(
      'post',
      `/customers/${made.id}/reveal-field`,
      sales,
      403,
      reveal,
    );
    const shown = await call(
      'post',
      `/customers/${made.id}/reveal-field`,
      compliance,
      201,
      reveal,
    );
    expect(JSON.stringify(shown)).toContain(number);
  });

  it('refuses a Jordanian with only a passport, and a file without a birth date or a nationality', async () => {
    for (const [body, field] of [
      [
        { ...person({ passportNumber: passport() }), nationalId: undefined },
        'nationalId',
      ],
      [{ ...person(), dateOfBirth: undefined }, 'dateOfBirth'],
      [{ ...person(), nationality: undefined }, 'nationality'],
      [{ ...company(), nationality: undefined }, 'nationality'],
    ] as const) {
      const refused = await call('post', '/customers', sales, 400, body);
      expect(JSON.stringify(refused.message)).toContain(field);
    }
  });

  it('none of the other new fields blocks a save', async () => {
    const made = await call('post', '/customers', sales, 201, person());
    expect(made.missingFields?.map((m) => m.field).sort()).toEqual([
      'country',
      'currentAddress',
      'permanentAddress',
      'placeOfBirth',
      'relationshipPurpose',
    ]);
  });

  it('a foreigner with neither number is saved, and the file says the passport is missing', async () => {
    const made = await call('post', '/customers', sales, 201, {
      ...person({ nationality: 'EG' }),
      nationalId: undefined,
    });
    const fields = made.missingFields?.map((m) => m.field);
    expect(fields).toContain('passportNumber');
    expect(fields).not.toContain('nationalId');
  });

  it('refuses a second customer with the same passport, however it is typed, and names the first', async () => {
    const number = passport();
    const foreigner = (passportNumber: string, familyName: string) => ({
      ...person({ nationality: 'SY', passportNumber, familyName }),
      nationalId: undefined,
    });
    await call(
      'post',
      '/customers',
      sales,
      201,
      foreigner(number, `أول ${TAG}`),
    );
    const typed = ` ${number.slice(0, 3).toLowerCase()}-${number.slice(3)} `;
    const refused = await call(
      'post',
      '/customers',
      sales,
      409,
      foreigner(typed, `ثانٍ ${TAG}`),
    );
    expect(refused.code).toBe('CUSTOMER_PASSPORT_ALREADY_RECORDED');
    expect(refused.params?.name).toContain('أول');
    // The same number under ANOTHER country is another document.
    await call('post', '/customers', sales, 201, {
      ...foreigner(number, `ثالث ${TAG}`),
      nationality: 'IQ',
    });
  });

  it('two people saving the same passport at once: one is saved, one is refused', async () => {
    const body = {
      ...person({ nationality: 'SD', passportNumber: passport() }),
      nationalId: undefined,
    };
    const answers = await Promise.all(
      [1, 2].map((n) =>
        request(app.getHttpServer())
          .post('/customers')
          .set({ Authorization: `Bearer ${sales}` })
          .send({ ...body, familyName: `${TAG} ${n}` }),
      ),
    );
    expect(answers.map((a) => a.status).sort()).toEqual([201, 409]);
  });

  it('refuses a country or a nationality the countries table does not hold', async () => {
    const refused = await call(
      'post',
      '/customers',
      sales,
      422,
      person({ nationality: 'ZZ' }),
    );
    expect(refused.code).toBe('COUNTRY_NOT_KNOWN');
    const lists = (await call(
      'get',
      '/customers/form-lists',
      sales,
      200,
    )) as unknown as {
      countries: { code: string; nameAr: string }[];
      legalForms: unknown[];
    };
    expect(lists.countries.length).toBeGreaterThan(200);
    expect(lists.countries.find((c) => c.code === 'JO')?.nameAr).toBeTruthy();
    expect(lists.legalForms.length).toBeGreaterThan(0);
  });
});

describe('item 1 — the file is completed after saving, and KYC approval waits for it', () => {
  it('a company: approval names what is missing, owners included; completing it through the routes lets it pass', async () => {
    await publishListEntry({ fullName: 'Zzz Nobody Anywhere', remarks: null });
    const made = await call('post', '/customers', sales, 201, company());
    const owner = await call('post', `/customers/${made.id}/ubos`, sales, 201, {
      givenName: 'خالد',
      familyName: 'العبدالله',
      nationality: 'LB',
      passportNumber: passport(),
      dateOfBirth: '1975-05-05',
      isPep: false,
    });
    const kyc = await call('post', `/customers/${made.id}/kyc`, sales, 201);
    await call('post', `/kyc-records/${kyc.id}/submit`, sales, 201);
    await call('post', `/kyc-records/${kyc.id}/run-screening`, compliance, 201);

    const refused = await call(
      'post',
      `/kyc-records/${kyc.id}/approve`,
      compliance,
      422,
      {},
    );
    expect(refused.code).toBe('KYC_FILE_INCOMPLETE');
    const missing = refused.params!.missing.split('\n');
    expect(missing).toContain('capitalAmount');
    expect(missing).toContain('seniorManagementNames');
    expect(missing).toContain('address@خالد العبدالله');

    const lists = (await call(
      'get',
      '/customers/form-lists',
      sales,
      200,
    )) as unknown as { legalForms: { code: string; nameAr: string }[] };
    const saved = await call(
      'patch',
      `/customers/${made.id}/file-details`,
      sales,
      200,
      {
        legalFormCode: lists.legalForms[0].code,
        capitalAmount: '125000.5',
        registrationDate: '2012-03-04',
        establishmentNationalNumber: '200098765',
        seniorManagementNames: ['سامر الخطيب', '  ', 'هند النابلسي'],
        relationshipPurpose: 'تأمين المستودعات',
        country: 'JO',
      },
    );
    expect(saved).toMatchObject({
      capitalAmount: '125000.500',
      legalFormNameAr: lists.legalForms[0].nameAr,
      seniorManagementNames: ['سامر الخطيب', 'هند النابلسي'],
    });
    expect(saved.countryNameAr).toBeTruthy();
    expect(saved.missingFields).toEqual([
      { field: 'address', owner: 'خالد العبدالله' },
    ]);

    const filled = await call(
      'patch',
      `/customers/${made.id}/ubos/${owner.id}`,
      sales,
      200,
      { address: 'بيروت، شارع الحمراء' },
    );
    expect(filled.address).toBe('بيروت، شارع الحمراء');
    // An address is not a screening attribute, so nothing was re-screened for it.
    expect(filled.rescreened).toBe(false);
    await call('post', `/kyc-records/${kyc.id}/approve`, compliance, 201, {});
  });

  it('fills an identity number only where there is none, and never changes one on record', async () => {
    const made = await call('post', '/customers', sales, 201, person());
    const refused = await call(
      'patch',
      `/customers/${made.id}/file-details`,
      sales,
      409,
      { nationalId: nationalNumber('0000') },
    );
    expect(refused.code).toBe('CUSTOMER_IDENTIFIER_ALREADY_RECORDED');
    // The state an import leaves behind.
    await prisma.customer.update({
      where: { id: made.id },
      data: { nationalIdEnc: null, nationalIdKey: null },
    });
    const filled = await call(
      'patch',
      `/customers/${made.id}/file-details`,
      sales,
      200,
      { nationalId: nationalNumber('0000') },
    );
    expect(filled.nationalId).toBeTruthy();
    expect(filled.nationalId).not.toMatch(/\d{5}/);
  });

  it('two people editing one file: the second is told, and nothing of theirs is written', async () => {
    const made = await call('post', '/customers', sales, 201, person());
    const opened = (await call('get', `/customers/${made.id}`, sales, 200))
      .updatedAt;
    await call('patch', `/customers/${made.id}/file-details`, sales, 200, {
      placeOfBirth: 'السلط',
      openedAt: opened,
    });
    const refused = await call(
      'patch',
      `/customers/${made.id}/file-details`,
      sales,
      409,
      { placeOfBirth: 'الكرك', openedAt: opened },
    );
    expect(refused.code).toBe('CUSTOMER_FILE_CHANGED_MEANWHILE');
    const after = await call('get', `/customers/${made.id}`, sales, 200);
    expect(after.placeOfBirth).toBe('السلط');
  });

  it("refuses the other kind's fields, an empty save, a future registration date, and a reader without the code", async () => {
    const made = await call('post', '/customers', sales, 201, person());
    const firm = await call('post', '/customers', sales, 201, company());
    const path = `/customers/${made.id}/file-details`;
    expect(
      (await call('patch', path, sales, 422, { capitalAmount: '5' })).code,
    ).toBe('CUSTOMER_FIELD_NOT_FOR_THIS_KIND');
    expect((await call('patch', path, sales, 422, {})).code).toBe(
      'CUSTOMER_FILE_NOTHING_TO_SAVE',
    );
    expect(
      (
        await call('patch', `/customers/${firm.id}/file-details`, sales, 422, {
          registrationDate: '2090-01-01',
        })
      ).code,
    ).toBe('CUSTOMER_REGISTRATION_DATE_IN_FUTURE');
    await call('patch', path, compliance, 403, { placeOfBirth: 'عمّان' });
  });
});

describe('items 2 and 4 — screening reads the passport, and an insured person is screened', () => {
  it('matches a listed passport under a completely different name', async () => {
    const number = passport();
    await publishListEntry({
      fullName: 'Qwerty Unrelated Spelling',
      remarks: `DOB 1970; Passport ${number} (Syria).`,
    });
    const made = await call('post', '/customers', sales, 201, {
      ...person({ nationality: 'SY', passportNumber: number }),
      nationalId: undefined,
    });
    const kyc = await call('post', `/customers/${made.id}/kyc`, sales, 201);
    await call('post', `/kyc-records/${kyc.id}/submit`, sales, 201);
    await call('post', `/kyc-records/${kyc.id}/run-screening`, compliance, 201);
    const matches = await prisma.screeningMatch.findMany({
      where: { kycRecordId: kyc.id },
    });
    expect(matches.map((m) => m.matchType)).toEqual(['passport']);
  });

  it('an insured person needs a nationality, and joins the screening of the file', async () => {
    const listed = `Insured Listed ${run()}`;
    await publishListEntry({ fullName: listed, remarks: null });
    const made = await call('post', '/customers', sales, 201, person());
    const kyc = await call('post', `/customers/${made.id}/kyc`, sales, 201);
    await call('post', `/kyc-records/${kyc.id}/submit`, sales, 201);
    await call('post', `/kyc-records/${kyc.id}/run-screening`, compliance, 201);
    expect(
      await prisma.screeningMatch.count({ where: { kycRecordId: kyc.id } }),
    ).toBe(0);

    const path = `/customers/${made.id}/insured-persons`;
    const insured = {
      fullName: listed,
      role: 'driver_motor_fleet',
      dateOfBirth: '1988-08-08',
      nationality: 'JO',
      nationalId: nationalNumber('0101'),
    };
    const refused = await call('post', path, sales, 400, {
      ...insured,
      nationality: undefined,
    });
    expect(JSON.stringify(refused.message)).toContain('nationality');
    const added = await call('post', path, sales, 201, insured);
    expect(added.rescreened).toBe(true);
    expect(added.nationalId).not.toContain('9881010101');
    expect(
      await prisma.screeningMatch.count({ where: { kycRecordId: kyc.id } }),
    ).toBe(1);
    const people = (await call('get', path, sales, 200)) as unknown as Body[];
    expect(people.map((p) => p.fullName)).toEqual([listed]);
    expect(people[0].nationalityNameAr).toBeTruthy();
  });
});

describe('item 6-b — five filters, answered by the server and surviving paging', () => {
  const list = async (query: string) =>
    (await call(
      'get',
      `/customers?search=${encodeURIComponent(TAG)}&${query}`,
      sales,
      200,
    )) as unknown as { items: Body[]; total: number };

  it('type, nationality, country, KYC state and incomplete each narrow the rows, on every page', async () => {
    const all = await list('pageSize=100');
    expect(all.total).toBeGreaterThan(8);
    for (const [query, holds] of [
      ['customerType=CORPORATE', (c: Body) => c.customerType === 'CORPORATE'],
      ['nationality=SY', (c: Body) => c.nationality === 'SY'],
      ['country=JO', (c: Body) => c.country === 'JO'],
      ['kycStatus=NONE', (c: Body) => c.kycStatus === null],
      ['kycStatus=APPROVED', (c: Body) => c.kycStatus === 'APPROVED'],
      ['incomplete=true', (c: Body) => c.isFileIncomplete === true],
      ['incomplete=false', (c: Body) => c.isFileIncomplete === false],
    ] as const) {
      const expected = all.items.filter(holds).length;
      expect(expected, `${query}: nothing to find`).toBeGreaterThan(0);
      expect(expected, `${query}: narrows nothing`).toBeLessThan(all.total);
      const seen: string[] = [];
      for (let page = 0; seen.length < expected; page += 1) {
        const part = await list(`${query}&pageSize=2&page=${page}`);
        expect(part.total, query).toBe(expected);
        expect(part.items.length).toBeGreaterThan(0);
        expect(part.items.every(holds), query).toBe(true);
        seen.push(...part.items.map((c) => c.id));
      }
      expect(new Set(seen).size).toBe(expected);
    }
    await call('get', '/customers?nationality=Jordan', sales, 400);
    await call('get', '/customers?kycStatus=whatever', sales, 400);
  });

  it('the list filter and the file agree about every customer in the office', async () => {
    const rows = await prisma.customer.findMany({
      include: { ubos: true, documents: true },
    });
    const byDatabase = new Set(
      (
        await prisma.customer.findMany({
          where: incompleteFileWhere(),
          select: { id: true },
        })
      ).map((c) => c.id),
    );
    const byRule = rows.filter(
      (c) => missingFileFields(c, c.ubos, c.documents).length > 0,
    );
    expect(byRule.length).toBeGreaterThan(0);
    expect(byRule.length).toBeLessThan(rows.length);
    expect(byRule.map((c) => c.id).sort()).toEqual([...byDatabase].sort());
  });
});
