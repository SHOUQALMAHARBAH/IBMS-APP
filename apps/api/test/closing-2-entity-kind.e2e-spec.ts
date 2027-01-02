import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import type { RoleName } from '@ibms/db';
import { ensureRole, prisma } from './tenant-prisma';
import { createTestApp } from './utils/test-app';
import { uploadPaper } from './paper-fixture';
import { freshTotp } from './utils/totp';
import {
  incompleteFileWhere,
  missingFileFields,
} from '../src/modules/customer/customer-completeness.config';

/**
 * CLOSING 2, REQUEST 185 — a government body, a non-profit and any other entity beside the company,
 * through the real routes: what each is asked for before «اعرف عميلك» is approved, its papers, its
 * owners, and a kind put right afterwards.
 */
const PASSPHRASE = 'Correct-Horse-Battery-Staple-9';
const run = () => `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const TAG = `C2K${run()}`;

interface Body {
  id: string;
  code?: string;
  message?: unknown;
  params?: Record<string, string>;
  entityKind?: string | null;
  missingFields?: { field: string; owner: string | null }[];
  items?: Body[];
  total?: number;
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
    .send({ fullName: 'Entity Kind User', email, password: PASSPHRASE })
    .expect(201);
  const session = (
    await request(server)
      .post('/auth/login')
      .send({ email, password: PASSPHRASE })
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
  return session.accessToken;
}

async function call(
  method: 'get' | 'post' | 'patch',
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

const entity = (over: object = {}) => ({
  customerType: 'CORPORATE',
  legalName: `جهة ${TAG} ${run()}`,
  registeredAddress: 'عمّان',
  natureOfBusiness: 'خدمة عامة',
  nationality: 'JO',
  contactPhone: '+962790000000',
  contactEmail: `e-${run()}@example.test`,
  languagePreference: 'AR',
  ...over,
});
const company = (over: object = {}) =>
  entity({ registrationNumber: `CR-${run()}`, ...over });
const government = (over: object = {}) =>
  entity({ entityKind: 'GOVERNMENT', ...over });
const nonProfit = (over: object = {}) =>
  entity({
    entityKind: 'NON_PROFIT',
    registrationNumber: `NP-${run()}`,
    ...over,
  });
const other = (over: object = {}) =>
  entity({
    entityKind: 'OTHER',
    entityDescription: 'صندوق تكافل لموظفي مصنع',
    ...over,
  });

const SHARED = ['relationshipPurpose', 'country'];
const lacking = (customer: Body) =>
  customer.missingFields!.map((m) => m.field).sort();

async function addPaper(customerId: string, kind: string): Promise<void> {
  await call('post', `/customers/${customerId}/documents`, sales, 201, {
    classification: 'CONFIDENTIAL',
    paperId: await uploadPaper(app, sales, `${kind}.pdf`),
    kind,
  });
}

/** A KYC file sent and screened: what is left is the decision. */
async function readyToDecide(customerId: string): Promise<string> {
  const kyc = await call('post', `/customers/${customerId}/kyc`, sales, 201);
  await call('post', `/kyc-records/${kyc.id}/submit`, sales, 201);
  await call('post', `/kyc-records/${kyc.id}/run-screening`, compliance, 201);
  return kyc.id;
}
const approve = (kycId: string, status: number) =>
  call('post', `/kyc-records/${kycId}/approve`, compliance, status, {});

const owner = (familyName: string) => ({
  givenName: 'خالد',
  familyName,
  nationality: 'LB',
  passportNumber: `N${run().slice(-9)}`,
  dateOfBirth: '1975-05-05',
  address: 'بيروت',
  isPep: false,
});

async function publishAListOfNobody(): Promise<void> {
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
      version: `OFAC_SDN@c2k-${run()}`,
      recordCount: 1,
      downloadedAt: new Date(),
      validatedAt: new Date(),
      publishedAt: new Date(),
      syncRunId: sync.id,
    },
  });
  await prisma.watchlistEntry.create({
    data: {
      source: 'OFAC_SDN',
      sourceRecordId: `c2k-${run()}`,
      fullName: 'Zzz Nobody Anywhere',
      normalizedName: 'zzz nobody anywhere',
      canonicalTokens: ['anywhere', 'nobody', 'zzz'],
      syncRunId: sync.id,
      datasetVersionId: version.id,
    },
  });
}

beforeAll(async () => {
  app = await createTestApp();
  sales = await login('c2k-sales', 'SALES_RELATIONSHIP_OFFICER');
  compliance = await login('c2k-compliance', 'COMPLIANCE_OFFICER');
  await publishAListOfNobody();
}, 120_000);
afterAll(async () => {
  await app?.close();
});

describe('each kind is asked for what it has', () => {
  it('a government body: what created it and who signs for it, no registration and no capital', async () => {
    const made = await call('post', '/customers', sales, 201, government());
    expect(made.entityKind).toBe('GOVERNMENT');
    expect(lacking(made)).toEqual(
      [
        'foundingInstrument',
        'authorizedSignatory',
        'FOUNDING_INSTRUMENT',
        'SIGNATORY_AUTHORISATION',
        ...SHARED,
      ].sort(),
    );
  });

  it('a non-profit: who registered it, who founded it and where its money comes from', async () => {
    const made = await call('post', '/customers', sales, 201, nonProfit());
    expect(lacking(made)).toEqual(
      [
        'registrationAuthority',
        'registrationDate',
        'seniorManagementNames',
        'fundingSources',
        'authorizedSignatory',
        'REGISTRATION_CERTIFICATE',
        'SIGNATORY_AUTHORISATION',
        ...SHARED,
      ].sort(),
    );
  });

  it('any other entity says what it is before it is saved', async () => {
    const refused = await call('post', '/customers', sales, 400, {
      ...other(),
      entityDescription: '  ',
    });
    expect(JSON.stringify(refused.message)).toContain('entityDescription');
    const made = await call('post', '/customers', sales, 201, other());
    expect(made.entityDescription).toBe('صندوق تكافل لموظفي مصنع');
    expect(lacking(made)).toEqual(
      [
        'foundingInstrument',
        'authorizedSignatory',
        'PROOF_OF_EXISTENCE',
        'SIGNATORY_AUTHORISATION',
        ...SHARED,
      ].sort(),
    );
  });

  it('a company is asked for what it always was, whether its kind was sent or not', async () => {
    const asked = [
      'legalForm',
      'capitalAmount',
      'registrationDate',
      'establishmentNationalNumber',
      'seniorManagementNames',
      ...SHARED,
    ].sort();
    for (const over of [{}, { entityKind: 'COMPANY' }]) {
      const made = await call('post', '/customers', sales, 201, company(over));
      expect(made.entityKind).toBe('COMPANY');
      expect(lacking(made)).toEqual(asked);
    }
    await call('post', '/customers', sales, 400, {
      ...company(),
      registrationNumber: undefined,
    });
  });

  it('refuses a field the kind has no place for, and a kind on a person', async () => {
    await call(
      'post',
      '/customers',
      sales,
      400,
      government({ registrationNumber: 'CR-1' }),
    );
    await call(
      'post',
      '/customers',
      sales,
      400,
      company({ fundingSources: 'تبرعات' }),
    );
    await call(
      'post',
      '/customers',
      sales,
      400,
      company({ entityKind: 'EMBASSY' }),
    );
    const person = {
      ...entity(),
      customerType: 'INDIVIDUAL',
      legalName: undefined,
      registeredAddress: undefined,
      natureOfBusiness: undefined,
      givenName: 'رنا',
      familyName: TAG,
      nationality: 'EG',
      dateOfBirth: '1990-01-01',
    };
    await call('post', '/customers', sales, 400, {
      ...person,
      entityKind: 'GOVERNMENT',
    });
    const made = await call('post', '/customers', sales, 201, person);
    expect(made.entityKind).toBeNull();
  });
});

describe('«اعرف عميلك» of each kind', () => {
  it('a government body is approved with no owner, once its papers are on the file', async () => {
    const made = await call('post', '/customers', sales, 201, government());
    const kycId = await readyToDecide(made.id);
    await call('patch', `/customers/${made.id}/file-details`, sales, 200, {
      foundingInstrument: 'قانون البلديات رقم 41 لسنة 2015',
      authorizedSignatory: 'سامر الخطيب، مدير الدائرة المالية',
      relationshipPurpose: 'تأمين مركبات البلدية',
      country: 'JO',
    });
    const refused = await approve(kycId, 422);
    expect(refused.code).toBe('KYC_FILE_INCOMPLETE');
    expect(refused.params).toMatchObject({
      missing: 'FOUNDING_INSTRUMENT\nSIGNATORY_AUTHORISATION',
      kind: 'GOVERNMENT',
    });
    await addPaper(made.id, 'FOUNDING_INSTRUMENT');
    await addPaper(made.id, 'SIGNATORY_AUTHORISATION');
    await approve(kycId, 201);
    const after = await call('get', `/customers/${made.id}`, sales, 200);
    expect(after).toMatchObject({ status: 'ACTIVE', missingFields: [] });
  });

  it('a non-profit is approved with no owner and no reason; any other entity is not', async () => {
    const society = await call('post', '/customers', sales, 201, nonProfit());
    const societyKyc = await readyToDecide(society.id);
    await call('patch', `/customers/${society.id}/file-details`, sales, 200, {
      registrationAuthority: 'وزارة التنمية الاجتماعية',
      registrationDate: '2011-06-01',
      seniorManagementNames: ['هند النابلسي', 'سامر الخطيب'],
      fundingSources: 'اشتراكات الأعضاء',
      authorizedSignatory: 'هند النابلسي، رئيسة الجمعية',
      relationshipPurpose: 'تأمين صحي للعاملين',
      country: 'JO',
    });
    await addPaper(society.id, 'REGISTRATION_CERTIFICATE');
    await addPaper(society.id, 'SIGNATORY_AUTHORISATION');
    await approve(societyKyc, 201);

    const fund = await call('post', '/customers', sales, 201, other());
    const fundKyc = await readyToDecide(fund.id);
    await call('patch', `/customers/${fund.id}/file-details`, sales, 200, {
      foundingInstrument: 'النظام الداخلي للصندوق لسنة 2019',
      authorizedSignatory: 'ريم النجار، أمينة الصندوق',
      relationshipPurpose: 'تأمين حياة للمشتركين',
      country: 'JO',
    });
    await addPaper(fund.id, 'PROOF_OF_EXISTENCE');
    await addPaper(fund.id, 'SIGNATORY_AUTHORISATION');
    const refused = await approve(fundKyc, 422);
    expect(refused.code).toBe('KYC_COMPANY_NEEDS_OWNER_OR_REASON');
    await call(
      'post',
      `/customers/${fund.id}/no-beneficial-owner-reason`,
      sales,
      201,
      { reason: 'الصندوق ملك لمشتركيه جميعاً ولا يسيطر عليه أحد منهم' },
    );
    await approve(fundKyc, 201);
  });

  it('no owner is recorded on a government body, by the route or by the database', async () => {
    const made = await call('post', '/customers', sales, 201, government());
    const refused = await call(
      'post',
      `/customers/${made.id}/ubos`,
      sales,
      422,
      owner(`مالك ${TAG}`),
    );
    expect(refused.code).toBe('CUSTOMER_GOVERNMENT_BODY_HAS_NO_OWNERS');
    const reason = await call(
      'post',
      `/customers/${made.id}/no-beneficial-owner-reason`,
      sales,
      422,
      { reason: 'جهة حكومية لا مالك لها' },
    );
    expect(reason.code).toBe('CUSTOMER_GOVERNMENT_BODY_HAS_NO_OWNERS');
    await expect(
      prisma.ultimateBeneficialOwner.create({
        data: {
          customerId: made.id,
          fullName: 'خالد العبدالله',
          givenName: 'خالد',
          familyName: 'العبدالله',
        },
      }),
    ).rejects.toThrow('Customer_government_body_has_no_owner');
  });
});

describe('a kind chosen by mistake', () => {
  it('is put right, and what the new kind has no place for leaves the file with it', async () => {
    const made = await call(
      'post',
      '/customers',
      sales,
      201,
      company({ capitalAmount: '50000', registrationDate: '2010-01-01' }),
    );
    const changed = await call(
      'patch',
      `/customers/${made.id}/file-details`,
      sales,
      200,
      {
        entityKind: 'GOVERNMENT',
        foundingInstrument: 'قرار مجلس الوزراء رقم 12 لسنة 2008',
      },
    );
    expect(changed).toMatchObject({
      entityKind: 'GOVERNMENT',
      registrationNumber: null,
      capitalAmount: null,
      registrationDate: null,
      foundingInstrument: 'قرار مجلس الوزراء رقم 12 لسنة 2008',
    });
    const row = await prisma.auditLogEntry.findFirst({
      where: {
        entityType: 'Customer',
        entityId: made.id,
        action: 'UPDATE',
      },
      orderBy: { occurredAt: 'desc' },
    });
    expect(JSON.stringify(row?.afterValue)).toContain('GOVERNMENT');
    expect(JSON.stringify(row?.afterValue)).not.toContain('مجلس الوزراء');
  });

  it('a field of the old kind sent with the new one is refused, and nothing is written', async () => {
    const made = await call('post', '/customers', sales, 201, company());
    const refused = await call(
      'patch',
      `/customers/${made.id}/file-details`,
      sales,
      422,
      { entityKind: 'GOVERNMENT', capitalAmount: '10' },
    );
    expect(refused.code).toBe('CUSTOMER_FIELD_NOT_FOR_THIS_KIND');
    const after = await call('get', `/customers/${made.id}`, sales, 200);
    expect(after.entityKind).toBe('COMPANY');
  });

  it('a company with a recorded owner does not become a government body, in the route or the database', async () => {
    const made = await call('post', '/customers', sales, 201, company());
    await call(
      'post',
      `/customers/${made.id}/ubos`,
      sales,
      201,
      owner('العبدالله'),
    );
    const refused = await call(
      'patch',
      `/customers/${made.id}/file-details`,
      sales,
      422,
      { entityKind: 'GOVERNMENT' },
    );
    expect(refused.code).toBe('CUSTOMER_KIND_CHANGE_HAS_OWNERS');
    expect(refused.params?.name).toBe('خالد العبدالله');
    await expect(
      prisma.customer.update({
        where: { id: made.id },
        data: { entityKind: 'GOVERNMENT' },
      }),
    ).rejects.toThrow('Customer_government_body_has_no_owner');
  });
});

describe('the book reads the kind', () => {
  it('one number may be a company’s and a society’s, and not two societies’', async () => {
    const number = `77${run()}`;
    await call(
      'post',
      '/customers',
      sales,
      201,
      company({ registrationNumber: number }),
    );
    const society = await call(
      'post',
      '/customers',
      sales,
      201,
      nonProfit({ registrationNumber: number }),
    );
    const refused = await call(
      'post',
      '/customers',
      sales,
      409,
      nonProfit({ registrationNumber: number }),
    );
    expect(refused.code).toBe('CUSTOMER_REGISTRATION_NUMBER_ALREADY_RECORDED');
    // Neither does the society become a second company of that number.
    const change = await call(
      'patch',
      `/customers/${society.id}/file-details`,
      sales,
      409,
      { entityKind: 'COMPANY' },
    );
    expect(change.code).toBe('CUSTOMER_REGISTRATION_NUMBER_ALREADY_RECORDED');
  });

  it('the list is narrowed to one kind', async () => {
    await call('post', '/customers', sales, 201, government());
    const page = await call(
      'get',
      '/customers?customerType=CORPORATE&entityKind=GOVERNMENT&pageSize=100',
      sales,
      200,
    );
    expect(page.items!.length).toBeGreaterThan(0);
    expect(new Set(page.items!.map((c) => c.entityKind))).toEqual(
      new Set(['GOVERNMENT']),
    );
    await call('get', '/customers?entityKind=EMBASSY', sales, 400);
  });

  it('the «ملفه ناقص» filter and the file agree about every kind', async () => {
    const rows = await prisma.customer.findMany({
      include: { ubos: true, documents: true },
    });
    const byDatabase = await prisma.customer.findMany({
      where: incompleteFileWhere(),
      select: { id: true },
    });
    const byRule = rows.filter(
      (c) => missingFileFields(c, c.ubos, c.documents).length > 0,
    );
    expect(byRule.length).toBeLessThan(rows.length);
    expect(byRule.map((c) => c.id).sort()).toEqual(
      byDatabase.map((c) => c.id).sort(),
    );
  });

  it('a row written with no kind is a company, and a person never has one', async () => {
    const ownerUserId = (
      await prisma.customer.findFirstOrThrow({
        where: { legalName: { contains: TAG } },
      })
    ).ownerUserId;
    const firm = await prisma.customer.create({
      data: {
        customerType: 'CORPORATE',
        legalName: `صف ${TAG}`,
        ownerUserId,
      },
    });
    expect(firm.entityKind).toBe('COMPANY');
    const person = await prisma.customer.create({
      data: {
        customerType: 'INDIVIDUAL',
        entityKind: 'OTHER',
        legalName: `شخص ${TAG}`,
        ownerUserId,
      },
    });
    expect(person.entityKind).toBeNull();
  });
});
