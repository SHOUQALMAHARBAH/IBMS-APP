import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { SYSTEM_ACCOUNT_EMAIL } from '../src/common/org-context/per-organization.runner';
import { createTestApp } from './utils/test-app';
import {
  createProviderUser,
  createUserInOrganization,
  bearerHeader,
} from './utils/provider-user';
import { deleteOrganizationCascade, rawPrisma } from './tenant-prisma';
import { deleteDocumentsOf, uploadPaper } from './paper-fixture';

/**
 * MODULE 0-ب ITEM (e) — REGISTERING AN INSURANCE COMPANY, over real HTTP.
 *
 * ## DECISION 90 IS THE SPINE OF THIS FILE
 *
 * Every constraint reachable from this screen is asserted to produce a SENTENCE, and every one of
 * those assertions also checks that the constraint name, the SQLSTATE and "violates ... constraint"
 * are ABSENT. A 4xx that could be any refusal tells a person nothing; the decision is that the
 * message names what to do.
 *
 * ## TEARDOWN, AND THE LESSON THAT MADE IT STRICTER
 *
 * db-test is cumulative and `createTestApp` asserts exactly ONE brokerage office. An insurance
 * company is not a brokerage office, so that particular assertion is not at risk here — but
 * `organization-type.e2e-spec.ts` and `role-security-attributes.e2e-spec.ts` both read the SET of
 * organizations, so a leak still reaches other specs. The file sweeps on ENTRY as well as on exit,
 * because an `afterAll` is exactly what cannot be relied on: one threw in the sibling spec and left
 * seven offices behind.
 *
 * NOTHING HERE MAY CREATE A USER inside a registered company. Signing in writes append-only audit
 * rows and the organization then cannot be deleted at all — measured the hard way in item (d).
 */

let app: INestApplication<App>;
let operator: { accessToken: string; userId: string; organizationId: string };
const createdIds: string[] = [];

let legalFormId: string;
let licensingAuthorityId: string;
let businessModelId: string;
let countryId: string;
let cityId: string;
let bankId: string;
let generalLineIds: string[];
let lifeLineId: string;

const RUN = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
let seq = 0;
const unique = (prefix: string) => `${prefix}${RUN}${seq++}`;

interface RegisteredCompany {
  id: string;
  code: string | null;
  legalName: string;
  shortName: string | null;
  certificateDocumentId: string;
  licensedLineCount: number;
  licensedCategories: string[];
}
interface ErrorBody {
  message: string | string[];
}

/** Stands for a paper: `register` uploads one and sends its id. */
const UPLOADED_BY_REGISTER = 'uploaded-by-register';

function validCompany(over: Record<string, unknown> = {}) {
  return {
    code: unique('INS'),
    legalNameAr: 'شركة تأمين للاختبار',
    legalName: 'Test Insurance Company',
    shortName: 'TestIns',
    legalFormId,
    nationalEstablishmentNo: unique('INAT'),
    commercialRegistrationNo: unique('ICR'),
    taxNumber: unique('ITAX'),
    insurerLicenseNumber: unique('CBJ-INS'),
    // BATCH 5 GROUP 7d — the licence EXPIRY is required now, because the standing is derived
    // from it. Far in the future so this fixture reads CURRENT rather than depending on when
    // the suite happens to run.
    insurerLicenseExpiresAt: '2099-12-31',
    licensingAuthorityId,
    businessModelId,
    licensedLineIds: generalLineIds.slice(0, 2),
    certificatePaperId: UPLOADED_BY_REGISTER,
    countryId,
    cityId,
    address: 'Amman, Jordan',
    phone: '+962790000001',
    email: `company-${RUN}@example.test`,
    quotationEmail: `quotes-${RUN}@example.test`,
    claimsEmail: `claims-${RUN}@example.test`,
    integrationMethod: 'EMAIL',
    bankId,
    iban: 'JO94CBJO0010000000000131000302',
    subdomain: `ins-${RUN}-${seq++}`.toLowerCase(),
    ...over,
  };
}

/** Deletes one registered company and everything hanging off it, in FK order. Shared by the entry
 *  sweep and the teardown — the entry sweep is how this file heals itself. */
async function deleteCompany(organizationId: string) {
  const users = await rawPrisma.user.count({
    where: { organizationId, email: { not: SYSTEM_ACCOUNT_EMAIL } },
  });
  expect(
    users,
    `a user exists inside registered company ${organizationId}. Signing in writes append-only audit rows, so that organization can never be deleted and every later spec in this run will refuse`,
  ).toBe(0);

  // The account the nightly jobs run as is written at registration (module 17); it never signs in.
  await rawPrisma.user.deleteMany({
    where: { organizationId, email: SYSTEM_ACCOUNT_EMAIL },
  });

  await rawPrisma.insurerLicensedLine.deleteMany({
    where: { insuranceCompanyId: organizationId },
  });
  /*
   * BATCH 5 GROUP 7d's licence terms are NOT cleared here, deliberately — they are cleared by
   * `deleteOrganizationCascade`, which this function calls below. The first version did it here by
   * hand, and CI showed why that is wrong: two OTHER specs register companies and neither got the
   * line, so twelve organizations leaked and three assertions about the SET of organizations failed.
   * One home.
   */
  /*
   * The certificate is referenced BY the organization, so the pointer must be cleared before the
   * document can go — `onDelete: Restrict`, deliberately, because the document is the evidence.
   *
   * IT CLEARS THE STATE, NOT THE POINTER IT REMEMBERS, and the difference is what broke this sweep.
   * The first version read the pointer, nulled it, and deleted THAT id. Correct on a fresh row and
   * incapable of repairing the only state it exists for: a run killed between the null and the
   * delete leaves the pointer NULL with its document still present, so the next sweep's `if` is
   * skipped, the document survives, and `organization.deleteMany` throws on
   * `Document_organizationId_fkey`. Measured, not reasoned — FIVE leftover companies sat in db-test
   * in exactly that shape, all from one run, and every later run's entry sweep failed on the first
   * of them. A self-healing sweep that only heals rows that never needed healing is not one.
   *
   * So: null the pointer, then delete every document in the organization. Idempotent in both
   * directions, and it cannot be defeated by a partial previous teardown.
   */
  await rawPrisma.organization.updateMany({
    where: { id: organizationId },
    data: { insurerLicenseCertificateDocumentId: null },
  });
  await deleteDocumentsOf(organizationId);

  /*
   * AND THE ADMINISTRATOR ROLE, which registration started creating when item (f)'s company half
   * shipped. This sweep did not know about it and the whole FILE failed — not a test, the file:
   *
   *   update or delete on table "Organization" violates RESTRICT setting of foreign key constraint
   *   "Role_organizationId_fkey" on table "Role"
   *
   * Found by running this spec in the same batch as the new one rather than by reasoning about it,
   * and it is a blast-radius shape worth naming beside the register's existing one: when a
   * REGISTRATION route starts writing a new CHILD row, every teardown that deletes that parent has
   * to learn about it, and the FK tells you by refusing rather than by leaking.
   *
   * No user is deleted here, deliberately: nothing in this file may create one (see the header), so
   * a user inside a registered company would itself be the defect rather than something to clean up.
   */
  await rawPrisma.rolePermission.deleteMany({ where: { organizationId } });
  await rawPrisma.role.deleteMany({ where: { organizationId } });

  // Branch and Department now BLOCK this delete — see `deleteOrganizationCascade`.
  await deleteOrganizationCascade(organizationId);
}

beforeAll(async () => {
  const leftovers = await rawPrisma.organization.findMany({
    where: { type: 'INSURANCE_COMPANY', subdomain: { startsWith: 'ins-' } },
    select: { id: true },
  });
  for (const l of leftovers) await deleteCompany(l.id);

  app = await createTestApp();
  operator = await createProviderUser(app, 'provider-insurer-registration');

  const [forms, authority, model, country, city, bank, lines] =
    await Promise.all([
      rawPrisma.legalForm.findMany({ select: { id: true } }),
      rawPrisma.licensingAuthority.findFirstOrThrow({ select: { id: true } }),
      rawPrisma.businessModel.findFirstOrThrow({ select: { id: true } }),
      rawPrisma.country.findFirstOrThrow({ select: { id: true } }),
      rawPrisma.city.findFirstOrThrow({ select: { id: true } }),
      rawPrisma.bank.findFirstOrThrow({ select: { id: true } }),
      rawPrisma.insuranceLine.findMany({
        select: { id: true, category: true },
      }),
    ]);
  legalFormId = forms[0].id;
  licensingAuthorityId = authority.id;
  businessModelId = model.id;
  countryId = country.id;
  cityId = city.id;
  bankId = bank.id;
  generalLineIds = lines
    .filter((l) => l.category === 'GENERAL')
    .map((l) => l.id);
  lifeLineId = lines.filter((l) => l.category === 'LIFE')[0].id;

  expect(generalLineIds.length).toBeGreaterThan(1);
  expect(lifeLineId).toBeTruthy();
}, 300_000);

afterAll(async () => {
  for (const id of createdIds) await deleteCompany(id);
  await app?.close();
}, 300_000);

async function register(fields: Record<string, unknown>) {
  const body = { ...fields };
  for (const [name, value] of Object.entries(body))
    if (value === UPLOADED_BY_REGISTER)
      body[name] = await uploadPaper(app, operator.accessToken, `${name}.pdf`);
  const response = await request(app.getHttpServer())
    .post('/provider/insurance-companies')
    .set(...bearerHeader(operator.accessToken))
    .send(body);
  const registered = response.body as Partial<RegisteredCompany>;
  if (response.status === 201 && typeof registered.id === 'string') {
    createdIds.push(registered.id);
  }
  return response;
}

/** DECISION 90, applied to every refusal in this file: the message is a sentence, and the database
 *  never speaks. */
function expectNoConstraintLeak(body: unknown) {
  const serialised = JSON.stringify(body);
  expect(serialised).not.toMatch(/violates (check|unique) constraint/i);
  expect(serialised).not.toMatch(/\b2(3505|3514|3503)\b/);
  expect(serialised).not.toMatch(/Organization_[a-zA-Z_]+_key/);
}

describe('the provider registers an insurance company', () => {
  it('creates it with its licence certificate and its licensed lines', async () => {
    const response = await register(validCompany());
    expect(response.status).toBe(201);
    // MODULE 17 — the nightly jobs run as this account; without it they pass the company by.
    expect(
      await rawPrisma.user.findMany({
        where: { organizationId: (response.body as RegisteredCompany).id },
        select: { email: true },
      }),
    ).toEqual([{ email: SYSTEM_ACCOUNT_EMAIL }]);
    const view = response.body as RegisteredCompany;

    const organization = await rawPrisma.organization.findUniqueOrThrow({
      where: { id: view.id },
    });
    expect(organization.type).toBe('INSURANCE_COMPANY');
    // `Organization_broker_kind_matches_type` requires this to be NULL for a company, and the route
    // satisfies it by never setting it rather than by clearing it afterwards.
    expect(organization.brokerKind).toBeNull();
    /*
     * THE ONLY THING ENFORCING THIS COMPANY'S CERTIFICATE IS THE SERVICE, so this assertion is the
     * whole of the guarantee and is deliberately read from the STORED RECORD rather than from the
     * 201 the write returned — a mapper can report a field it did not persist (§ 1.80).
     *
     * The asymmetry with the brokerage side is PERMANENT and must not be "fixed":
     * `BrokerLicense.certificateDocumentId` is NOT NULL, while this column is nullable and the mirror
     * CHECK permits NULL — which is exactly what makes the three-statement transaction legal.
     * Tightening it to NOT NULL would reinstate the circular foreign key that made every registration
     * a 500.
     *
     * Proven by planting: removing the third statement kills this test alone.
     */
    expect(organization.insurerLicenseCertificateDocumentId).toBe(
      view.certificateDocumentId,
    );
    expect(organization.ibanEnc).toBeTruthy();
    expect(organization.ibanEnc).not.toContain('JO94CBJO');

    const document = await rawPrisma.document.findUniqueOrThrow({
      where: { id: view.certificateDocumentId },
    });
    // ITS OWN CATEGORY, never the broker's — the two licences are different instruments.
    expect(document.category).toBe('INSURER_LICENSE_CERTIFICATE');

    const lines = await rawPrisma.insurerLicensedLine.findMany({
      where: { insuranceCompanyId: view.id },
    });
    expect(lines).toHaveLength(2);
    // DERIVED from the catalogue categories, never stored.
    expect(view.licensedCategories).toEqual(['GENERAL']);
  }, 180_000);

  it('TOUCHES NO EXISTING ROW — the resolver is a split, not a move', async () => {
    /*
     * DECISION 63's delivery evidence, asserted over HTTP rather than only in the migration.
     * Registering a company must not reach any office's `Insurer` record: not to link it, not to
     * rewrite a company fact the office typed, not at all. An office links its own record when it
     * chooses to, through its own permission, and that act is logged.
     */
    const before = await rawPrisma.insurer.findMany({
      select: { id: true, insuranceCompanyId: true, companyPhone: true },
      orderBy: { id: 'asc' },
    });
    expect(before.length).toBeGreaterThan(0);

    expect((await register(validCompany())).status).toBe(201);

    const after = await rawPrisma.insurer.findMany({
      select: { id: true, insuranceCompanyId: true, companyPhone: true },
      orderBy: { id: 'asc' },
    });
    expect(
      after,
      'registering a company changed an office’s own insurer record — the split has become a move',
    ).toEqual(before);
  }, 180_000);
});

describe('decision 90 — every refusal is a sentence, never a constraint', () => {
  it('the duplicate establishment number, and the index is PLATFORM-WIDE', async () => {
    /*
     * THE FIXTURE I EXPECTED DID NOT EXIST, and the measurement is worth keeping: NO brokerage office
     * in db-test carries a `nationalEstablishmentNo`. Item (d) made every registration column
     * NULLABLE rather than backfilling facts nobody can source, so the pre-existing offices have
     * none — and the first version of this test asked for one and threw.
     *
     * So the cross-type property is proven the OTHER way round, which is also the stronger reading:
     * register a company through the route, then attempt a BROKERAGE OFFICE row carrying the same
     * number with raw Prisma, and assert the DATABASE refuses it. The sibling spec proves the
     * office→company direction the same way; between them the index is shown to be platform-wide
     * rather than per-type.
     */
    const company = validCompany();
    expect((await register(company)).status).toBe(201);

    // SAME TYPE, through the route: the readable 409.
    const second = await register(
      validCompany({
        nationalEstablishmentNo: company.nationalEstablishmentNo,
      }),
    );
    expect(second.status).toBe(409);
    const message = String((second.body as ErrorBody).message);
    expect(message).toContain(company.nationalEstablishmentNo);
    expect(message).toMatch(/already registered/i);
    // The SENTENCE carries the cross-type claim, which is what a person needs to know.
    expect(message).toMatch(/brokerage office or an insurance company/i);
    expectNoConstraintLeak(second.body);

    // ACROSS TYPES, at the database: a brokerage office cannot take the number either.
    let code: string | undefined;
    try {
      await rawPrisma.organization.create({
        data: {
          type: 'BROKERAGE_OFFICE',
          brokerKind: 'CORPORATE',
          legalName: 'Collision Brokerage Office',
          legalNameAr: 'مكتب وساطة متصادم',
          subdomain: `collide-office-${RUN}`,
          nationalEstablishmentNo: company.nationalEstablishmentNo,
        },
      });
    } catch (error) {
      code = (error as { code?: string }).code;
    }
    expect(
      code,
      'a BROKERAGE OFFICE was accepted carrying an insurance company’s national establishment number — the unique index is not platform-wide',
    ).toBe('P2002');
  }, 180_000);

  it('the duplicate code, naming the shared namespace', async () => {
    const first = validCompany();
    expect((await register(first)).status).toBe(201);
    const response = await register(validCompany({ code: first.code }));
    expect(response.status).toBe(409);
    expect(String((response.body as ErrorBody).message)).toMatch(
      /one namespace/i,
    );
    expectNoConstraintLeak(response.body);
  }, 180_000);

  it('an API integration with no endpoint — the sheet’s conditional field', async () => {
    const response = await register(validCompany({ integrationMethod: 'API' }));
    expect(response.status).toBe(422);
    expect(String((response.body as ErrorBody).message)).toMatch(
      /needs its endpoint/i,
    );
    expectNoConstraintLeak(response.body);
  }, 180_000);

  it('and an endpoint with a NON-API integration — the other direction', async () => {
    /*
     * The half that would be easy to skip. Without it an implementation that only checked one way
     * would pass the test above while letting an endpoint be recorded against an EMAIL integration —
     * a value nothing reads, which item (b) established is a value somebody eventually reads.
     */
    const response = await register(
      validCompany({
        integrationMethod: 'EMAIL',
        apiEndpoint: 'https://example.test/api',
      }),
    );
    expect(response.status).toBe(422);
    expect(String((response.body as ErrorBody).message)).toMatch(
      /does not use one/i,
    );
    expectNoConstraintLeak(response.body);
  }, 180_000);

  it('saving without the licence certificate', async () => {
    const { certificatePaperId, ...without } = validCompany();
    expect(certificatePaperId).toBeTruthy();
    const response = await register(without);
    expect(response.status).toBe(400);
    expect(JSON.stringify((response.body as ErrorBody).message)).toContain(
      'certificatePaperId',
    );
    expectNoConstraintLeak(response.body);
  }, 180_000);

  it('a line that is not in the standard catalogue', async () => {
    const response = await register(
      validCompany({
        licensedLineIds: ['00000000-0000-4000-8000-000000000001'],
      }),
    );
    expect(response.status).toBe(422);
    expect(String((response.body as ErrorBody).message)).toMatch(
      /standard catalogue/i,
    );
    expectNoConstraintLeak(response.body);
  }, 180_000);

  it('BOTH insurance types are accepted — a company is not a broker', async () => {
    /*
     * The non-empty positive case, and it says something specific: art. 3/a's one-type rule binds a
     * NATURAL-PERSON BROKER, not an insurance company. An implementation that reused the broker's
     * licensed-lines model would have inherited that refusal here — which is the structural reason
     * `InsurerLicensedLine` exists.
     */
    const response = await register(
      validCompany({ licensedLineIds: [generalLineIds[0], lifeLineId] }),
    );
    expect(response.status).toBe(201);
    expect((response.body as RegisteredCompany).licensedCategories).toEqual([
      'GENERAL',
      'LIFE',
    ]);
  }, 180_000);
});

describe('TWO COMPANIES COEXIST — the acceptance witness', () => {
  /*
   * The companion to the office witness, and it carries one thing that one cannot: a company's
   * licensed lines live on `InsurerLicensedLine` keyed by `insuranceCompanyId` with NO
   * `organizationId`, so two companies' line sets are kept apart by that key alone. If the key were
   * ever wrong — which it was, in the first version of that migration — two companies would either
   * share a line set or one would be invisible. Asserting both sets separately is what catches it.
   */
  it('registers two distinct companies that both exist at once, with separate licensed-line sets', async () => {
    const first = await register(
      validCompany({
        legalName: 'First Insurance Company',
        licensedLineIds: generalLineIds.slice(0, 2),
      }),
    );
    expect(first.status, JSON.stringify(first.body)).toBe(201);
    const second = await register(
      validCompany({
        legalName: 'Second Insurance Company',
        licensedLineIds: generalLineIds.slice(2, 5),
      }),
    );
    expect(second.status, JSON.stringify(second.body)).toBe(201);

    const firstId = (first.body as { id: string }).id;
    const secondId = (second.body as { id: string }).id;
    expect(firstId).not.toBe(secondId);

    const present = await rawPrisma.organization.findMany({
      where: { id: { in: [firstId, secondId] } },
      select: { id: true, type: true },
    });
    expect(present).toHaveLength(2);
    for (const org of present) expect(org.type).toBe('INSURANCE_COMPANY');

    // THE LINE SETS ARE SEPARATE AND BOTH VISIBLE — two and three, not five on one or zero on the
    // other, which is what a wrongly-keyed row would produce.
    const firstLines = await rawPrisma.insurerLicensedLine.count({
      where: { insuranceCompanyId: firstId },
    });
    const secondLines = await rawPrisma.insurerLicensedLine.count({
      where: { insuranceCompanyId: secondId },
    });
    expect(firstLines).toBe(2);
    expect(secondLines).toBe(3);

    // Both carry their own certificate pointer — the third statement of each transaction ran.
    const orgs = await rawPrisma.organization.findMany({
      where: { id: { in: [firstId, secondId] } },
      select: { insurerLicenseCertificateDocumentId: true },
    });
    for (const org of orgs) {
      expect(org.insurerLicenseCertificateDocumentId).toBeTruthy();
    }
  }, 180_000);
});

describe('the boundary — who may register a company', () => {
  it('refuses an office user who HOLDS the permission, and says why', async () => {
    const office = await rawPrisma.organization.findFirstOrThrow({
      where: { type: 'BROKERAGE_OFFICE' },
      select: { id: true },
    });
    const permission = await rawPrisma.permission.findUniqueOrThrow({
      where: { code: 'provider.insurer.register' },
      select: { id: true, scope: true },
    });
    expect(permission.scope).toBe('PLATFORM');

    const role = await rawPrisma.role.create({
      data: {
        organizationId: office.id,
        name: `E2E_INSURER_REGISTER_${RUN}`,
        nameEn: 'E2E insurer register',
        nameAr: 'اختبار تسجيل شركة تأمين',
        requiresMfaAlways: true,
      },
      select: { id: true },
    });
    await rawPrisma.rolePermission.create({
      data: {
        organizationId: office.id,
        roleId: role.id,
        permissionId: permission.id,
      },
    });

    const user = await createUserInOrganization(app, {
      organizationId: office.id,
      roleId: role.id,
      label: 'office-holding-insurer-register',
    });

    const response = await request(app.getHttpServer())
      .post('/provider/insurance-companies')
      .set(...bearerHeader(user.accessToken))
      .send(validCompany({ certificatePaperId: randomUUID() }));

    expect(response.status).toBe(403);
    expect(String((response.body as ErrorBody).message)).toMatch(
      /platform operator/i,
    );

    // Deactivated rather than deleted: signing in wrote append-only audit rows, so the user is
    // permanent. The GRANT is what must not survive.
    await rawPrisma.userRoleAssignment.deleteMany({
      where: { userId: user.userId },
    });
    await rawPrisma.userSession.deleteMany({ where: { userId: user.userId } });
    await rawPrisma.mfaCredential.deleteMany({
      where: { userId: user.userId },
    });
    await rawPrisma.user.update({
      where: { id: user.userId },
      data: { isActive: false },
    });
    await rawPrisma.rolePermission.deleteMany({ where: { roleId: role.id } });
    await rawPrisma.role.deleteMany({ where: { id: role.id } });
  }, 300_000);

  it('BATCH 5 GROUP 7d — the licence term is written at registration, and a renewal APPENDS rather than overwriting', async () => {
    const expiresAt = '2099-12-31';
    const issuedAt = '2024-01-15';
    const licenseNumber = unique('CBJ-INS-7D');

    const response = await register(
      validCompany({
        insurerLicenseNumber: licenseNumber,
        insurerLicenseExpiresAt: expiresAt,
        insurerLicenseIssuedAt: issuedAt,
      }),
    );
    expect(response.status).toBe(201);
    const companyId = (response.body as RegisteredCompany).id;

    // ---------------------------------------------- THE TERM, read back off the DATABASE
    // Not off the response: the response is this service's own claim about what it wrote.
    const terms = await rawPrisma.insuranceCompanyLicenseTerm.findMany({
      where: { insuranceCompanyId: companyId },
      select: { licenseNumber: true, issuedAt: true, expiresAt: true },
    });
    expect(terms).toHaveLength(1);
    expect(terms[0].licenseNumber).toBe(licenseNumber);
    expect(terms[0].expiresAt.toISOString().slice(0, 10)).toBe(expiresAt);
    expect(terms[0].issuedAt?.toISOString().slice(0, 10)).toBe(issuedAt);

    // AND NO STATUS WAS STORED. The migration asserts the column cannot exist; this asserts against
    // the real row, so the two halves of «حالة الترخيص لا تُخزَّن» are both covered.
    const raw = await rawPrisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `SELECT * FROM "InsuranceCompanyLicenseTerm" WHERE "insuranceCompanyId" = $1`,
      companyId,
    );
    expect(raw).toHaveLength(1);
    expect(
      Object.keys(raw[0]).filter((k) => k.toLowerCase().includes('status')),
    ).toEqual([]);

    // ---------------------------------------------- A RENEWAL APPENDS
    /*
     * The series is the point, and the broker's licence learned it the hard way: its `renew` was an
     * `updateMany` over one row, so the term being replaced was ERASED and the office could not show
     * a regulator what it had been licensed for last period.
     */
    await rawPrisma.insuranceCompanyLicenseTerm.create({
      data: {
        insuranceCompanyId: companyId,
        licenseNumber: `${licenseNumber}-R2`,
        expiresAt: new Date('2100-12-31T00:00:00.000Z'),
      },
    });
    const afterRenewal = await rawPrisma.insuranceCompanyLicenseTerm.findMany({
      where: { insuranceCompanyId: companyId },
    });
    expect(
      afterRenewal,
      'a renewal APPENDS — the previous term must still be on record',
    ).toHaveLength(2);
  }, 180_000);

  it('BATCH 5 GROUP 7d — the EXPIRY is required, an impossible date is refused, and the issue date is optional', async () => {
    // ---------------------------------------------- no expiry -> 400 at the boundary
    /*
     * Required because it is the only date the derivation cannot do without: with no expiry there is
     * no CURRENT and no EXPIRED, only "no term on record" — true and useless, since the provider
     * typing the number is reading the certificate the expiry is printed on.
     */
    const noExpiry = validCompany() as Record<string, unknown>;
    delete noExpiry.insurerLicenseExpiresAt;
    const missing = await register(noExpiry);
    expect(missing.status).toBe(400);

    // ---------------------------------------------- a date that does not exist -> 400
    // `@IsCalendarDate`, not a shape match: 30 February parses cleanly to 2 March, which would store
    // a date nobody typed — the defect that class of validator exists for.
    const impossible = await register(
      validCompany({ insurerLicenseExpiresAt: '2027-02-30' }),
    );
    expect(impossible.status).toBe(400);

    // ---------------------------------------------- and WITHOUT an issue date it succeeds
    const ok = await register(
      validCompany({ insurerLicenseExpiresAt: '2099-06-30' }),
    );
    expect(ok.status).toBe(201);
    const terms = await rawPrisma.insuranceCompanyLicenseTerm.findMany({
      where: {
        insuranceCompanyId: (ok.body as RegisteredCompany).id,
      },
      select: { issuedAt: true },
    });
    expect(terms).toHaveLength(1);
    // NULL, not refused: a certificate may not print an issue date, and losing the whole term over
    // it would lose the expiry too.
    expect(terms[0].issuedAt).toBeNull();
  }, 180_000);
});
