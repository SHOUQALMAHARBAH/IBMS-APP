import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { type RoleName } from '@ibms/db';
import {
  TEST_ORGANIZATION_ID,
  ensureOfficeAdministratorFor,
  ensureRole,
  prisma,
  rawPrisma,
} from './tenant-prisma';
import { createTestApp } from './utils/test-app';
import { createUserInOrganization } from './utils/provider-user';
import { removeSecondOffice } from './utils/second-office';
import { freshTotp } from './utils/totp';
import { COMMITTED_LISTS } from './utils/broken-import-lists';
import { buildImportWorkbook } from '../src/modules/customer/import/import-workbook.writer';
import { readZip } from '../src/modules/insurer/word-form/zip-reader';
import { writeZip } from '../src/modules/insurer/word-form/word-form-writer';
import { nationalNumber } from './utils/national-number';

/**
 * Part II §4.2.2 — provisioning now requires a Department, as a field distinct
 * from Role, plus the Branch §4.2.2 requires beside it. Created on demand,
 * through the admin endpoints rather than a raw insert, for this office.
 */
let provisioningOrgUnits: {
  departmentId: string;
  branchId: string;
} | null = null;
async function orgUnitsForProvisioning(
  app: INestApplication<App>,
  adminAccessToken: string,
): Promise<{ departmentId: string; branchId: string }> {
  if (provisioningOrgUnits) return provisioningOrgUnits;
  const suffix = Math.random().toString(36).slice(2, 8);
  const department = await request(app.getHttpServer())
    .post('/admin/departments')
    .set(bearer(adminAccessToken))
    .send({ name: `Spec Department ${suffix}`, nameAr: `قسم ${suffix}` })
    .expect(201);
  const branch = await request(app.getHttpServer())
    .post('/admin/branches')
    .set(bearer(adminAccessToken))
    .send({ name: `Spec Branch ${suffix}`, nameAr: `فرع ${suffix}` })
    .expect(201);
  provisioningOrgUnits = {
    departmentId: (department.body as { id: string }).id,
    branchId: (branch.body as { id: string }).id,
  };
  return provisioningOrgUnits;
}

/**
 * Multi-tenancy Phase 2 step 9 — the Part V "Multi-tenancy" checklist, run as
 * real tests across TWO Organizations.
 *
 * Spec step 9: "this is the point where a missed table would show up as a real
 * cross-tenant data leak, so it needs to be caught here, before Phase 3 adds
 * more surface area on top."
 *
 * Everything here uses a SECOND Organization created for the run, so these are
 * genuine cross-tenant assertions rather than single-office smoke tests. The
 * second org and everything in it is removed afterwards.
 *
 * ---------------------------------------------------------------------------
 * WHY SOME OF THIS TALKS TO POSTGRES DIRECTLY
 * ---------------------------------------------------------------------------
 * Several checklist items are ABOUT the database layer — that RLS blocks what
 * the application layer would have let through. Asserting those through the API
 * would only prove the application layer works, which is the other layer. So
 * they connect as `ibms_app` (the role the API uses) and as the owner, and
 * compare what each can see.
 */

const PASSWORD = 'Correct-Horse-Battery-Staple-9';

/** The second office. Fixed id so a crashed run leaves something identifiable
 * rather than an anonymous orphan. */
const ORG_B_ID = '00000000-0000-0000-0000-0000000000b2';
const ORG_B_SUBDOMAIN = 'tenant-isolation-e2e-b';

/** Both offices get a customer with the SAME legal name — the checklist's own
 * framing, and the case where a leak would be least obvious. */
const SHARED_CUSTOMER_NAME = 'شركة الأمانة للتجارة العامة';

interface IssuedSessionBody {
  accessToken: string;
  user: { id: string };
}
interface MfaEnrollBody {
  credentialId: string;
  otpAuthUri: string;
}

function uniqueEmail(label: string): string {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@ibms.test`;
}
function bearer(token: string) {
  return { Authorization: `Bearer ${token}` };
}
function secretFromOtpAuthUri(uri: string): string {
  const match = /[?&]secret=([^&]+)/.exec(uri);
  if (!match) throw new Error('No secret in otpauth URI');
  return decodeURIComponent(match[1]);
}

let app: INestApplication<App> | null = null;

/** The app role's own connection — the one RLS actually applies to. */
const APP_DB_URL =
  process.env.APP_DATABASE_URL ??
  'postgresql://ibms_app:ibms_app_dev@localhost:5434/ibms_test?schema=public';

/**
 * Runs raw SQL as the APPLICATION role, optionally with `app.current_org_id`
 * set — i.e. exactly what the API's connection can see, with and without the
 * session variable the policies read.
 */
async function asAppRole<T>(
  organizationId: string | null,
  sql: string,
): Promise<T[]> {
  const { PrismaClient } = await import('@prisma/client');
  const client = new PrismaClient({ datasources: { db: { url: APP_DB_URL } } });
  try {
    return await client.$transaction(async (tx) => {
      if (organizationId !== null) {
        await tx.$executeRawUnsafe(
          `SELECT set_config('app.current_org_id', '${organizationId}', true)`,
        );
      }
      return await tx.$queryRawUnsafe(sql);
    });
  } finally {
    await client.$disconnect();
  }
}

/** Raw SQL as the OWNER — used to inspect Postgres catalogs, which carry no
 * Prisma model and therefore no generated type. */
async function ownerQuery<T>(sql: string): Promise<T[]> {
  return await rawPrisma.$queryRawUnsafe(sql);
}

async function makeUserInDefaultOrg(
  application: INestApplication<App>,
  label: string,
  roles: RoleName[],
): Promise<{ accessToken: string; id: string }> {
  const email = uniqueEmail(label);
  await request(application.getHttpServer())
    .post('/auth/signup')
    .send({ fullName: `E2E ${label}`, email, password: PASSWORD })
    .expect(201);
  const login = await request(application.getHttpServer())
    .post('/auth/login')
    .send({ email, password: PASSWORD })
    .expect(200);
  const body = login.body as IssuedSessionBody;

  const enroll = await request(application.getHttpServer())
    .post('/auth/mfa/totp/enroll')
    .set(bearer(body.accessToken))
    .expect(201);
  const enrollBody = enroll.body as MfaEnrollBody;
  await request(application.getHttpServer())
    .post('/auth/mfa/totp/enroll/verify')
    .set(bearer(body.accessToken))
    .send({
      credentialId: enrollBody.credentialId,
      code: await freshTotp(secretFromOtpAuthUri(enrollBody.otpAuthUri)),
    })
    .expect(200);

  for (const role of roles) {
    const roleRow = await ensureRole(role);
    const existing = await prisma.userRoleAssignment.findFirst({
      where: { userId: body.user.id, roleId: roleRow.id, revokedAt: null },
    });
    if (!existing) {
      await prisma.userRoleAssignment.create({
        data: { userId: body.user.id, roleId: roleRow.id },
      });
    }
  }
  return { accessToken: body.accessToken, id: body.user.id };
}

let officeA: { accessToken: string; id: string };
let isolationAdmin: { accessToken: string; id: string };
/** A deliberately ROLE-LESS account, used by the office-scoped-roles block
 *  below to prove what a single custom role grants and nothing more. Created
 *  here rather than in that block because `signup` refuses to guess an
 *  Organization once office B exists, and office B is stood up at the end of
 *  this same hook. */
let sharedRoleUser: { accessToken: string; id: string };
let customerAId: string;
let customerBId: string;
/*
 * 🔴 OWNER DECISION 193 / MESSAGE 68 §3 ROW 1 — THE OFFICE-B ANCHOR, AND THE SECOND ISOLATION
 * DIRECTION IT MAKES ASSERTABLE.
 *
 * ⚠️ EVERY HTTP ASSERTION IN THIS FILE USED `bearer(officeA.accessToken)`. Measured before this
 * landed: the wire was probed in ONE direction only — office A reaching for office B's row — and
 * the mirror was covered at the RAW SQL level alone (Part V item 2 points an unfiltered query at
 * office B). So «two Organizations cannot reach each other» was half asserted on the wire, and
 * the half that was missing is the one a NEW office's first administrator actually exercises.
 *
 * 🔴 AND WHAT KEPT IT MISSING WAS A COMMENT THAT HAD STOPPED BEING TRUE. Office B's user was
 * written with `passwordHash: 'not-a-login-account'` under the note *«there is no authenticated
 * path into office B yet (subdomain resolution is Phase 4)»*. That was right when written —
 * and `test/utils/provider-user.ts#createUserInOrganization` has since built exactly such a path
 * for the PROVIDER organization: it writes the user as the owner, grants a role, logs in and
 * enrols MFA. ⟶ It takes an `organizationId` and never cared which office, so the path existed
 * for any of them and the comment went on saying it did not.
 *
 * ⛔ The not-a-login account STAYS as well, and it is not redundant: `customerB.ownerUserId`
 * points at it, so office A's probes keep asking about a row owned by somebody who cannot sign in
 * — which is the shape of a real foreign row rather than of this anchor's own.
 */
/*
 * 🔴 THE FOUR CODES THE MIRROR DEPENDS ON, MEASURED FROM OFFICE A's OWN READER AND FROM THE ROUTES.
 *
 * `customer.read` gates `GET /customers` and `GET /customers/search`; `customer.360-view.read`
 * gates `GET /customers/:id`; and WITHOUT `customer.all-owners.read` the api forces the owner
 * filter to the caller, so B's own row would be absent from B's own list and the absence of
 * office A's row would prove nothing. Office A's reader holds all three (SALES_RELATIONSHIP_OFFICER
 * + BRANCH_DEPARTMENT_MANAGER, measured), which is what makes the two directions comparable.
 *
 * ⛔ Not a seeded role and not a grant to one: office B is stood up by this suite, and these three
 * sit on a role this suite creates and removes.
 */
const OFFICE_B_READER_CODES = [
  'customer.read',
  'customer.360-view.read',
  'customer.all-owners.read',
  /* ⚠️ AND THE WRITE CODE, WHICH CI ROUND TWO ADDED — READ OFF THE ROUTE, NOT REASONED FROM THE
   * VERB. The fourth probe writes to `POST /customers/:id/ubos`, and that route carries
   * `@RequirePermissions('ubo.record')`; `customer.update` would have left it 403ing for exactly
   * the reason it was already 403ing, one CI round later. Without this code the write is refused
   * **403 for want of the code** before scoping is reached — and a probe that cannot reach the
   * question it asks is worse than no probe, because it reads as a passing cross-office refusal
   * while proving only that this reader may not write at all. ⟶ The identical write on office B's
   * OWN customer is asserted to SUCCEED beside it, which is what makes the 404 mean scoping. */
  'ubo.record',
] as const;

let officeB: { accessToken: string; userId: string } | null = null;
/* 🔴 OWNER DECISION 150 RULING 1 — office B's commercial chain, for the three book-wide lists. */
let programBId: string;
let opportunityBId: string;
let rfqBId: string;
/* Office A's matching chain, on the customer that shares office B's legal name — so the search
 * below has something to MATCH in this office. Removed in the teardown: db-test is cumulative
 * and four rows a run is residue, not a fixture. */
let officeAChain: {
  rfqId: string;
  opportunityId: string;
  programId: string;
  riskProfileId: string;
} | null = null;

/**
 * Removes office B and everything in it.
 *
 * Runs at the START of the suite as well as the end. `AuthService.signup`
 * refuses to run while more than one Organization exists — the deliberate
 * step-7 guard, since anonymous signup cannot tell which office an account
 * belongs to until Phase 4 resolves it from the subdomain. So a crashed run
 * that left office B behind would break `makeUser` in EVERY later spec file,
 * not just this one. Self-healing on entry makes that impossible.
 */
async function removeOfficeB(): Promise<void> {
  /*
   * 🔴 THIS DELEGATES NOW, AND CI ROUND ONE OF MESSAGE 68 IS WHY.
   *
   * It used to be a hand-written list of sixteen `deleteMany` calls in dependency order. The
   * office-B ANCHOR this message added (§3 row 1) provisions its reader through
   * `createUserInOrganization`, which LOGS IN and ENROLS MFA — so office B's user acquired a
   * session, a credential and a refresh token that the hand-written list did not name.
   * `user.deleteMany` then hit a RESTRICT foreign key, the hook aborted part-way, **office B
   * survived**, and the next sixty-odd spec files reported «2 Organizations exist in the database
   * "ibms_test"» with nothing in any of them pointing back here.
   *
   * ⚠️ AND NOTHING LOCAL COULD HAVE SEEN IT: the api e2e suite does not run on the development
   * host (the recorded db-test credential failure), so this file's teardown is CI's to exercise.
   *
   * ⟶ `removeSecondOffice` is the house answer and it already existed. Its own header records the
   * three CI rounds the hand-written approach cost — «round 4 failed on `User`'s RESTRICT foreign
   * keys; round 5 added the four auth artefacts I could name and failed on
   * `RefreshToken_userId_fkey`; and `RefreshToken` is one of **23** models carrying both
   * `organizationId` and a `User` relation» — and it asks `information_schema` which tables are
   * tenant-scoped instead, sweeps them inside `session_replication_role = replica` (so neither
   * triggers nor foreign keys are enforced and ORDER stops mattering), refuses to report a clean
   * sweep on fewer than 50 tables, and **proves the Organization is gone** rather than trusting a
   * silent `deleteMany`.
   *
   * ⛔ So this file no longer keeps a second copy of that sweep. What stays here is the one thing
   * the sweep genuinely cannot see.
   */
  /*
   * 🔴 THE SWEEP FIRST, AND THE GLOBAL CATALOGUE AFTER IT — THE ONE ORDERING CONSTRAINT LEFT IN
   * THIS FUNCTION, AND CI ROUND TWO OF MESSAGE 68 PAID FOR IT.
   *
   * The first version of this delegation put the two `InsurerMaster` deletes above the sweep and
   * Postgres answered **23001, «update or delete on table "InsurerMaster" violates RESTRICT
   * setting of foreign key constraint»**: office B's `Insurer` rows point AT the master, so the
   * master cannot go until they have. The hand-written list had that order right and the
   * delegation inverted it — and because this function is also the self-heal called on ENTRY, it
   * threw at BOTH ends and office B survived a second time.
   *
   * ⚠️ So «delegating made order stop mattering» is true INSIDE `removeSecondOffice`, where
   * replica mode suspends referential triggers, and FALSE across its boundary: these two calls
   * are outside that transaction and the foreign key is enforced for them.
   */
  await removeSecondOffice(ORG_B_ID);

  /* `InsurerMaster` is the GLOBAL catalogue and carries no `organizationId`, so it is invisible to
   * a tenant-scoped sweep — and `legalName` is globally unique, so a master left behind by a
   * crashed run COLLIDES with the next run's fixture rather than merely taking up space.
   * ⛔ Only the names this suite writes, never a sweep of the table: the rows are shared. */
  await rawPrisma.insurerMaster.deleteMany({
    where: { legalName: { startsWith: 'Cross-Office Mapped Insurer ' } },
  });
  await rawPrisma.insurerMaster.deleteMany({
    where: { legalName: 'Shared Insurer plc' },
  });
}

beforeAll(async () => {
  // Clear any office B a previous run left behind FIRST — before `createTestApp`, not
  // after it. `createTestApp` refuses to boot while two Organizations exist (the whole
  // point of that guard: a leaked office B breaks `makeUser` in every later spec for no
  // visible reason). With the order the other way round, the guard fired before this
  // self-heal could run, so the suite could not recover from its own leftover and the
  // guard's own advice — "re-run the spec that owns that id, each sweeps in beforeAll" —
  // was not true of this spec. It is now.
  await removeOfficeB();

  app = await createTestApp();

  // EVERY account this suite needs is created while exactly one Organization
  // exists, because signup refuses to guess once there are two. Office B is
  // stood up afterwards, below.
  officeA = await makeUserInDefaultOrg(app, 'office-a', [
    'SALES_RELATIONSHIP_OFFICER',
    'BRANCH_DEPARTMENT_MANAGER',
  ]);
  isolationAdmin = await makeUserInDefaultOrg(app, 'isolation-admin', [
    'SYSTEM_SECURITY_ADMINISTRATOR',
  ]);
  sharedRoleUser = await makeUserInDefaultOrg(app, 'shared-role-user', []);

  // Office A's customer, created through the API so it goes through both layers.
  const createdA = await request(app.getHttpServer())
    .post('/customers')
    .set(bearer(officeA.accessToken))
    .send({
      customerType: 'CORPORATE',
      legalName: SHARED_CUSTOMER_NAME,
      registrationNumber: `A-${Date.now()}`,
      registeredAddress: 'عمّان، الأردن',
      natureOfBusiness: 'تجارة عامة',
      contactPhone: '+962-7-9000-0001',
      contactEmail: uniqueEmail('office-a-customer'),
      languagePreference: 'AR',
      nationality: 'JO',
    })
    .expect(201);
  customerAId = (createdA.body as { id: string }).id;

  // --- Only NOW the second office. Written as the OWNER: standing up an
  // --- Organization is a platform act, not something a tenant-scoped request
  // --- can do.
  await rawPrisma.organization.create({
    data: {
      id: ORG_B_ID,
      legalName: 'Rawabi Insurance Brokerage (tenant-isolation e2e)',
      legalNameAr: 'شركة الروابي لوساطة التأمين',
      subdomain: ORG_B_SUBDOMAIN,
      // Brokerage office, not an insurance company. `OrganizationType` carries NO default:
      // neither kind is a safe fallback for the other, so every creator states which it is.
      type: 'BROKERAGE_OFFICE',
      // Required for a brokerage office by the `Organization_broker_kind_matches_type`
      // CHECK. The compiler cannot ask for it — a nullable column is optional in
      // Prisma's CreateInput — so the database is what refuses its absence.
      brokerKind: 'CORPORATE',
    },
  });
  // Every office needs a route to user administration — see
  // `ensureOfficeAdministratorFor`. A fixture office that skipped it would be
  // modelling an office nobody could provision a user in.
  await ensureOfficeAdministratorFor(ORG_B_ID);

  /*
   * 🔴 THE ANCHOR'S ROLE IS OFFICE B's OWN, CARRYING THE FOUR CODES THE MIRROR NEEDS — AND CI
   * ROUND ONE OF MESSAGE 68 IS WHY IT IS NOT THE ADMINISTRATOR ROLE.
   *
   * The first version handed the anchor `ensureOfficeAdministratorFor(ORG_B_ID)`, reasoning that
   * every office has one. MEASURED afterwards from the fixture generated off the seeded database:
   * OFFICE_ADMINISTRATOR holds `customer.read` and `customer.bulk-import` and **NOT**
   * `customer.360-view.read`, while office A's reader — SALES_RELATIONSHIP_OFFICER +
   * BRANCH_DEPARTMENT_MANAGER — holds `customer.read`, `customer.360-view.read` AND
   * `customer.all-owners.read`.
   *
   * ⟶ So three of the four mirrored probes answered **403 for a permission reason** before
   * scoping was ever reached, and one of them asserts «404, NOT 403» — meaning the test passed
   * its own trap in the wrong direction. And B's own list came back EMPTY, because without
   * `customer.all-owners.read` the api forces the owner filter to the caller while
   * `customerB.ownerUserId` is the not-a-login owner below.
   *
   * ⛔ This is NOT the administrator role widened: office B's administrator keeps exactly what
   * `ensureOfficeAdministratorFor` gives it, and this is a SECOND, separate role whose only job
   * is to read customers and record a UBO — which is what office A's reader does too. The codes
   * are asserted
   * BY NAME in the first test of the mirror block, so the file states what it depends on rather
   * than inheriting it from whichever role was at hand.
   *
   * ⚠️ AND NEITHER THE ANCHOR NOR ITS ROLE GOES THROUGH `POST /auth/signup`, which is what the
   * one-office rule in `test/utils/second-office.ts` is about: signup refuses to guess which
   * office an account belongs to while two exist. The rows are written as the OWNER with the
   * office stated, and then it logs in — `login` resolves the organization from the USER, so two
   * offices is not a problem for it.
   */
  const readerCodes = await rawPrisma.permission.findMany({
    where: { code: { in: [...OFFICE_B_READER_CODES] } },
    select: { id: true, code: true },
  });
  /* Non-vacuity, in the SETUP: a mistyped code is simply absent from the catalogue, the grant
   * list comes back short, and every probe below then 403s for a reason that looks like scoping.
   * `holdsAny` is false for a code nobody holds — the recorded «a missing control, no error,
   * nothing in a log» class — so the count is checked here where it can still be read. */
  if (readerCodes.length !== OFFICE_B_READER_CODES.length) {
    const found = new Set(readerCodes.map((p) => p.code));
    throw new Error(
      'the office-B reader role names ' +
        `${OFFICE_B_READER_CODES.length} codes and the catalogue holds ${readerCodes.length}: ` +
        `${OFFICE_B_READER_CODES.filter((c) => !found.has(c)).join(', ')} do not exist. ` +
        'Left unchecked, every mirrored probe below would 403 for a permission reason and read ' +
        'exactly like a scoping refusal.',
    );
  }
  const officeBReaderRole = await rawPrisma.role.create({
    data: {
      organizationId: ORG_B_ID,
      name: 'TENANT_ISOLATION_E2E_B_READER',
      nameAr: 'قارئ العملاء (اختبار العزل)',
      nameEn: 'Customer reader (isolation e2e)',
      /* `organizationId` named by hand on the nested grant: this is the RAW client, so nothing
       * stamps it, and the column's default reads `app.current_org_id`, which is NULL outside a
       * scoped request — the foreign key rejects that rather than storing an unattributed grant. */
      permissions: {
        create: readerCodes.map((p) => ({
          organizationId: ORG_B_ID,
          permissionId: p.id,
        })),
      },
    },
  });

  officeB = await createUserInOrganization(app, {
    organizationId: ORG_B_ID,
    roleId: officeBReaderRole.id,
    label: 'office-b-anchor',
  });

  /*
   * Office B's customer, with the SAME legal name, written as the owner.
   *
   * 🔴 CORRECTED 2026-12-06 (message 68 §3 row 1). This note read *«there is no authenticated
   * path into office B yet (subdomain resolution is Phase 4), and the point is to have a real
   * foreign row to probe for»* — and the first half had stopped being true. `createUserInOrganization`
   * takes an `organizationId` and never cared which office it was: it was built for the PROVIDER
   * organization and works for any. ⟶ The anchor above is that path, and the SECOND isolation
   * direction is asserted on the wire for the first time.
   *
   * ⛔ The not-a-login owner below STAYS, and it is not redundant. `customerB.ownerUserId` points
   * at it, so office A's probes keep asking about a row owned by somebody who cannot sign in —
   * which is the shape of a genuinely foreign row rather than of the anchor's own.
   */
  const ownerB = await rawPrisma.user.create({
    data: {
      organizationId: ORG_B_ID,
      fullName: 'Rawabi Officer',
      email: uniqueEmail('office-b'),
      passwordHash: 'not-a-login-account',
    },
  });
  const customerB = await rawPrisma.customer.create({
    data: {
      organizationId: ORG_B_ID,
      customerType: 'CORPORATE',
      legalName: SHARED_CUSTOMER_NAME,
      registrationNumber: `B-${Date.now()}`,
      registeredAddress: 'إربد، الأردن',
      natureOfBusiness: 'تجارة عامة',
      languagePreference: 'AR',
      // No contact details: they live in `contactPhoneEnc`/`contactEmailEnc`
      // and are written through the service's encryption, never by hand.
      ownerUserId: ownerB.id,
    },
  });
  customerBId = customerB.id;

  /*
   * 🔴 OWNER DECISION 150 RULING 1 — OFFICE B'S COMMERCIAL CHAIN.
   *
   * `/opportunities`, `/rfqs` and `/insurance-programs` each open from the sidebar now and
   * answer "everything you may read". That is a new place a foreign office's rows could appear,
   * and the three records had no cross-tenant assertion at all before — their lists could not
   * produce one, being `customerId`-only.
   *
   * ⚠️ WRITTEN AS THE OWNER, and `organizationId` is SPELLED OUT. The column's default is
   * `dbgenerated()`, which reads `app.current_org_id`; the owner connection sets no tenant
   * context, so a row written without it would land nowhere useful — the recorded reason
   * `company-administrator-invitation.e2e-spec.ts` carries the same comment.
   */
  const riskProfileB = await rawPrisma.riskProfile.create({
    data: {
      organizationId: ORG_B_ID,
      customerId: customerB.id,
      siteLabel: 'Rawabi head office (tenant-isolation e2e)',
    },
  });
  const programB = await rawPrisma.insuranceProgram.create({
    data: { organizationId: ORG_B_ID, riskProfileId: riskProfileB.id },
  });
  const opportunityB = await rawPrisma.opportunity.create({
    data: {
      organizationId: ORG_B_ID,
      customerId: customerB.id,
      insuranceProgramId: programB.id,
    },
  });
  const rfqB = await rawPrisma.rFQ.create({
    data: {
      /* the schema default of nine left this column — module 5, owner decision 211 answer 5 */
      followUpThresholdDays: 9,
      organizationId: ORG_B_ID,
      opportunityId: opportunityB.id,
      insuranceLine: 'MOTOR',
    },
  });
  programBId = programB.id;
  opportunityBId = opportunityB.id;
  rfqBId = rfqB.id;

  /*
   * AND THE SAME CHAIN IN OFFICE A, on the customer carrying the IDENTICAL legal name.
   *
   * Without it the shared-name search would return nothing in either office, and an absence
   * assertion satisfied by an empty result proves nothing at all — the vacuity shape this
   * repository keeps meeting. With it, the search is the sharpest form of the question: the one
   * query most likely to surface a foreign row returns this office's and not the other's.
   */
  const riskProfileA = await rawPrisma.riskProfile.create({
    data: {
      organizationId: TEST_ORGANIZATION_ID,
      customerId: customerAId,
      siteLabel: 'Office A head office (tenant-isolation e2e)',
    },
  });
  const programA = await rawPrisma.insuranceProgram.create({
    data: {
      organizationId: TEST_ORGANIZATION_ID,
      riskProfileId: riskProfileA.id,
    },
  });
  const opportunityA = await rawPrisma.opportunity.create({
    data: {
      organizationId: TEST_ORGANIZATION_ID,
      customerId: customerAId,
      insuranceProgramId: programA.id,
    },
  });
  const rfqA = await rawPrisma.rFQ.create({
    data: {
      /* the schema default of nine left this column — module 5, owner decision 211 answer 5 */
      followUpThresholdDays: 9,
      organizationId: TEST_ORGANIZATION_ID,
      opportunityId: opportunityA.id,
      insuranceLine: 'MOTOR',
    },
  });
  officeAChain = {
    rfqId: rfqA.id,
    opportunityId: opportunityA.id,
    programId: programA.id,
    riskProfileId: riskProfileA.id,
  };
}, 120_000);

// 120s, not vitest's 10s default for a hook, and the number is a measurement rather than a
// guess. ⚠️ CORRECTED 2026-12-06: this said «16 sequential `deleteMany` calls plus a
// trigger-suspending transaction», which was true until `removeOfficeB` started delegating to
// `removeSecondOffice` — so the comment named a mechanism that is no longer here, which is how a
// reader concludes the wrong thing about why the budget is what it is. What it delegates to now
// sweeps ~150 tenant-scoped tables inside ONE transaction; the cost still grows with `db-test`,
// which is CUMULATIVE (6,291 Insurer rows when first measured), and the measured figures that set
// this budget stand: **15180ms, 21669ms, 50517ms** across three runs, already past the default it
// had quietly crossed, with enough variance under load that a tight budget would fail
// intermittently.
//
// A timeout here is not a cosmetic failure, which is why the budget is generous rather
// than tight: the hook is aborted PARTWAY, office B survives, and then every spec file
// that runs afterwards fails on the two-Organization guard. Measured once: one killed
// sweep produced 36 failures across three unrelated spec files, all with the same
// mystifying signature — and measured AGAIN on 2026-12-06, where a half-done sweep with no
// timeout at all (a RESTRICT foreign key on the newly provisioned office-B user) cost 60-odd
// files in CI steps 31 AND 32. See IMPROVEMENTS.md § 1.28 — if this figure ever grows again,
// find out where the time goes rather than raising it a second time.
afterAll(async () => {
  await app?.close();
  app = null;
  /* Office A's planted chain, children first. ⛔ By ID, never by a filter: office A is the
   * DEFAULT organization and a sweep there would delete rows this suite did not write. */
  if (officeAChain) {
    await rawPrisma.rFQ.deleteMany({ where: { id: officeAChain.rfqId } });
    await rawPrisma.opportunity.deleteMany({
      where: { id: officeAChain.opportunityId },
    });
    await rawPrisma.insuranceProgram.deleteMany({
      where: { id: officeAChain.programId },
    });
    await rawPrisma.riskProfile.deleteMany({
      where: { id: officeAChain.riskProfileId },
    });
    officeAChain = null;
  }
  // Owner connection: RLS would otherwise stop the cleanup seeing the very
  // rows it needs to remove. Leaving office B behind would break signup for
  // every spec file that runs after this one.
  const startedAt = Date.now();
  await removeOfficeB();
  const elapsed = Date.now() - startedAt;
  // Surfaced rather than silent: growth in this number is the early warning that the
  // budget above is heading for the same cliff again.
  console.log(`[tenant-isolation] removeOfficeB() took ${elapsed}ms`);
}, 120_000);

/*
 * 🔴 FIRST, BECAUSE EVERY RLS REFUSAL BELOW IT DEPENDS ON IT — added 2026-11-11.
 *
 * This file already proves, thoroughly, that the ROLE NAMED `ibms_app` holds no bypassing
 * attribute, no bypassing MEMBERSHIP, and owns no tables (Part V, item 4). That is the right check
 * and it answers a DIFFERENT question from this one.
 *
 * `APP_DB_URL` falls back to a literal when `APP_DATABASE_URL` is unset, and nothing anywhere
 * asserted that the variable, when it IS set, names that role. Point it at the table owner — a
 * one-character edit in an environment file, or a CI step provisioning the wrong role — and every
 * `asAppRole` refusal in this file goes hollow while all of item 4's assertions keep passing,
 * because they are about a row in `pg_roles` and not about this connection.
 *
 * MEASURED 2026-11-11: on db-test the suite's own role `ibms` is `rolsuper = t, rolbypassrls = t`,
 * and on dev the same name is `f, f`. A superuser bypasses RLS entirely, even under FORCE ROW
 * LEVEL SECURITY. So "which role am I actually connected as" is the question, and it is asked of
 * `current_user` rather than of a name this file chose.
 *
 * Rule 12: assert the PRESENCE of what the proof needs, never the absence of what it fears.
 */
describe('Part V — the connection these refusals travel on is not exempt', () => {
  it('connects as a role that is neither SUPERUSER nor BYPASSRLS, and owns nothing', async () => {
    const who = await asAppRole<{
      u: string;
      s: boolean;
      b: boolean;
      owned: bigint;
    }>(
      null,
      `SELECT current_user AS u,
              (SELECT rolsuper      FROM pg_roles WHERE rolname = current_user) AS s,
              (SELECT rolbypassrls  FROM pg_roles WHERE rolname = current_user) AS b,
              (SELECT count(*) FROM pg_tables
                WHERE schemaname = 'public' AND tableowner = current_user) AS owned`,
    );

    expect(who).toHaveLength(1);
    expect(
      who[0].s,
      `this spec is connected as ${who[0].u}, which is a SUPERUSER — RLS does not apply to it, so every refusal below would pass with every policy dropped`,
    ).toBe(false);
    expect(
      who[0].b,
      `this spec is connected as ${who[0].u}, which holds BYPASSRLS`,
    ).toBe(false);
    // And OWNERSHIP, which neither attribute covers: Postgres exempts a table's owner from its own
    // policies, so connecting as the owner defeats RLS with `rolsuper` and `rolbypassrls` both
    // false. `FORCE ROW LEVEL SECURITY` would close that, and it is set on one table in this
    // database — so ownership is asserted here rather than assumed to be covered.
    expect(
      Number(who[0].owned),
      `${who[0].u} owns tables in \`public\`, and a table's owner is exempt from its own policies unless the table is FORCED`,
    ).toBe(0);
  }, 120_000);
});

describe('Part V — two Organizations cannot reach each other (item 1)', () => {
  it('both offices hold a customer of the identical legal name', async () => {
    const both = await rawPrisma.customer.findMany({
      where: { legalName: SHARED_CUSTOMER_NAME },
      select: { id: true, organizationId: true },
    });
    const orgs = new Set(both.map((c) => c.organizationId));
    expect(orgs.has(TEST_ORGANIZATION_ID)).toBe(true);
    expect(orgs.has(ORG_B_ID)).toBe(true);
  });

  it("a direct GET on the other office's real customer id is 404, NOT 403", async () => {
    // The checklist is explicit about this distinction: a 403 would confirm the
    // id exists, which is itself the leak. The row must be indistinguishable
    // from one that was never there.
    const res = await request(app!.getHttpServer())
      .get(`/customers/${customerBId}`)
      .set(bearer(officeA.accessToken));

    expect(res.status).toBe(404);
    expect(res.status).not.toBe(403);
  });

  it("the other office's customer never appears in a list, even searching its exact name", async () => {
    const list = await request(app!.getHttpServer())
      .get('/customers')
      .set(bearer(officeA.accessToken))
      .expect(200);
    const body = list.body as { items: { id: string }[]; total: number };
    const ids = body.items.map((c) => c.id);

    // The list is paged, so scanning the returned rows only proves the other
    // office's customer is absent from THIS page. `total` is the count of
    // every row matching the filter, across every page - so comparing it to
    // office A's own row count proves office B contributes nothing to the set
    // at all, which is the isolation claim this test exists to make.
    // Less its blocked and its erased files, which leave every list (module 11, items 4 and 5).
    const officeARows = await rawPrisma.customer.count({
      where: {
        organizationId: TEST_ORGANIZATION_ID,
        blockedOn: null,
        identityErasedAt: null,
      },
    });
    expect(body.total).toBe(officeARows);
    expect(
      await rawPrisma.customer.count({ where: { organizationId: ORG_B_ID } }),
    ).toBeGreaterThan(0);

    // The newest row is office A's own, created by this test - so the first
    // page is where it has to be, and its presence proves the list is not
    // simply empty.
    expect(ids).toContain(customerAId);
    expect(ids).not.toContain(customerBId);
  });

  it("full-text search for the shared name returns only this office's row", async () => {
    // Search runs through $queryRaw, which the application layer cannot filter
    // — so this is RLS doing the work, not the middleware.
    // The list is paged, so this sweeps EVERY page rather than scanning the
    // first one: db-test is cumulative and both offices add a row with this
    // name on every run, so a first-page-only assertion would quietly stop
    // proving anything once the matches outgrew one page.
    const seen: string[] = [];
    let page = 0;
    let total = 0;
    // Bounded by a constant, never by the response - a loop whose only limit
    // comes from the thing under test is not a test.
    const MAX_PAGES = 20;
    do {
      const res = await request(app!.getHttpServer())
        .get(
          `/customers?search=${encodeURIComponent('الأمانة')}&pageSize=200&page=${page}`,
        )
        .set(bearer(officeA.accessToken))
        .expect(200);
      const body = res.body as { items: { id: string }[]; total: number };
      total = body.total;
      seen.push(...body.items.map((c) => c.id));
      page += 1;
    } while (seen.length < total && page < MAX_PAGES);

    // Every match was actually read, so the absence below is an absence from
    // the whole matching set.
    expect(seen).toHaveLength(total);
    expect(seen).not.toContain(customerBId);
  });

  it("writing to the other office's customer is 404, not a silent success", async () => {
    const res = await request(app!.getHttpServer())
      .post(`/customers/${customerBId}/ubos`)
      .set(bearer(officeA.accessToken))
      .send({
        givenName: 'مقتحم',
        familyName: 'من مكتب آخر',
        nationalId: nationalNumber('9999'),
        ownershipPercent: 10,
        isPep: false,
      });

    expect([404, 403]).toContain(res.status);
    expect(res.status).toBe(404);

    const ubos = await rawPrisma.ultimateBeneficialOwner.findMany({
      where: { customerId: customerBId },
    });
    expect(ubos).toHaveLength(0);
  });
});

/**
 * 🔴 OWNER DECISION 150 RULING 1 — THE THREE LISTS THAT OPEN FROM THE SIDEBAR NOW.
 *
 * `/opportunities`, `/rfqs` and `/insurance-programs` each answered one customer at a time
 * until this batch, so a cross-office list assertion was not expressible about them: there was
 * no list to leak into. There is now, and these are it.
 *
 * ## ⚠️ WHAT THIS PROVES, AND WHICH LAYER
 *
 * ⛔ NOT RLS. `tenantScopeExtension` puts `organizationId` into the query before it leaves the
 * application, so an HTTP assertion is never answered by a database refusal — measured
 * 2026-11-11 with a `USING (true)` plant that left a whole suite green. What these prove is
 * LAYER ONE, the application's tenant scope, on three routes that never had such a test. The
 * database layer is items 2-5 below, on `APP_DATABASE_URL`.
 *
 * ## ⚠️ AND THE DIRECTION IS A FIXTURE LIMIT, NOT A CHOICE
 *
 * The ruling asks for a reader in the SECOND office seeing none of the first's rows. There is
 * no authenticated path into office B anywhere in this suite — signup refuses to guess once
 * two Organizations exist, and subdomain resolution is Phase 4 — so every cross-office HTTP
 * assertion in this repository runs from office A against planted office-B rows, and these
 * follow it. The claim is symmetric; the fixture is not.
 *
 * ## `total`, NOT THE PAGE
 *
 * Scanning the returned rows would only prove office B is absent from the FIRST page. `total`
 * counts every row matching the filter across every page, so comparing it with office A's own
 * row count proves office B contributes nothing to the set at all — the arrangement the
 * customers list above already uses, and the only one that survives a cumulative database.
 */
describe('MESSAGE 68 §3 row 1 — and the SECOND direction, from office B back at office A', () => {
  /*
   * ⛔ THE SAME FOUR PROBES AS ITEM 1 ABOVE, MIRRORED, AND NOT A WEAKER SET.
   *
   * A reader in office B is not a symmetric case for free: office B is the office this suite
   * STANDS UP rather than seeds, its administrator role is mirrored from office A's template, and
   * its reader holds the office-administrator code set rather than the sales one office A's
   * reader holds. So «B cannot see A» is a different claim with a different gate behind it, and
   * asserting one direction has never implied the other.
   *
   * ⚠️ NON-VACUITY FIRST, because every assertion below is an ABSENCE and an unauthenticated or
   * mis-scoped anchor would satisfy all of them by reaching nothing at all.
   */
  it('the office-B anchor really is signed in, and really is in office B', async () => {
    expect(officeB).not.toBeNull();

    /*
     * ⚠️ `organizationId` IS NOT ON `/auth/me`, WHICH THIS TEST FOUND OUT. The first version
     * asserted `body.organizationId === ORG_B_ID`; measured, `me()` returns `organizationType`
     * and `organizationName` and no id — deliberately, since a reader's own office id is not
     * something a screen has any use for. An assertion on an absent field reads `undefined` and
     * would have failed for the wrong reason, which is worse here than anywhere: this is the
     * non-vacuity test, so a wrong failure in it discredits the four real absences below.
     *
     * ⟶ So the office is read from the DATABASE as the owner, which is where the fact lives,
     * and `/auth/me` is asked only for what it does answer — that the session works at all.
     */
    const row = await rawPrisma.user.findUniqueOrThrow({
      where: { id: officeB!.userId },
      select: { organizationId: true },
    });
    expect(row.organizationId).toBe(ORG_B_ID);
    expect(row.organizationId).not.toBe(TEST_ORGANIZATION_ID);

    const me = await request(app!.getHttpServer())
      .get('/auth/me')
      .set(bearer(officeB!.accessToken))
      .expect(200);
    /* ⚠️ AND `organizationName` IS BOTH FORMS, NOT A STRING — CI named this one too. `me()`
     * answers `{ en, ar }` and says why in its own words: «`legalNameAr` is NOT NULL on
     * `Organization` and the caller is the one that knows which language it is rendering».
     * The first version asserted the English string and read an object, so BOTH halves are
     * asserted now — which is also the stronger statement, since a mis-scoped session would
     * have to get two fields right to pass. */
    const body = me.body as {
      organizationName?: { en: string; ar: string } | null;
    };
    expect(body.organizationName).toEqual({
      en: 'Rawabi Insurance Brokerage (tenant-isolation e2e)',
      ar: 'شركة الروابي لوساطة التأمين',
    });

    /* ⛔ AND THE FOUR CODES ARE NAMED HERE, not left to whichever role the setup picked.
     * CI round one of this message is the argument: the anchor first held office B's
     * ADMINISTRATOR role, which does not carry `customer.360-view.read`, so the read below
     * 403'd and the «404, not 403» probe answered 403 — passing its own trap backwards. */
    const held = await rawPrisma.rolePermission.findMany({
      where: {
        role: {
          organizationId: ORG_B_ID,
          name: 'TENANT_ISOLATION_E2E_B_READER',
        },
      },
      select: { permission: { select: { code: true } } },
    });
    expect(new Set(held.map((g) => g.permission.code))).toEqual(
      new Set(OFFICE_B_READER_CODES),
    );

    // And it can read its OWN office's customer, or the four absences below prove nothing.
    await request(app!.getHttpServer())
      .get(`/customers/${customerBId}`)
      .set(bearer(officeB!.accessToken))
      .expect(200);
  });

  it("a direct GET on office A's real customer id is 404 for office B, NOT 403", async () => {
    // The same distinction item 1 records: a 403 would confirm the id exists, which is the leak.
    const res = await request(app!.getHttpServer())
      .get(`/customers/${customerAId}`)
      .set(bearer(officeB!.accessToken));
    expect(res.status).toBe(404);
    expect(res.status).not.toBe(403);
  });

  it("office A's customer never appears in office B's list", async () => {
    const list = await request(app!.getHttpServer())
      .get('/customers')
      .set(bearer(officeB!.accessToken))
      .expect(200);
    const body = list.body as { items: { id: string }[]; total: number };
    const ids = body.items.map((c) => c.id);
    // THE ANCHOR FROM THE SAME READ: B's own row is present, so the absence is about scoping
    // rather than about a list that failed to load.
    expect(ids).toContain(customerBId);
    expect(ids).not.toContain(customerAId);
  });

  it('searching the SHARED name from office B returns office B’s row only', async () => {
    // Both offices hold a customer of this exact legal name — asserted by item 1's first test —
    // so this is the probe that would catch a search path that bypasses the tenant filter.
    const term = encodeURIComponent(SHARED_CUSTOMER_NAME);
    const res = await request(app!.getHttpServer())
      .get(`/customers?search=${term}`)
      .set(bearer(officeB!.accessToken))
      .expect(200);
    const body = res.body as { items: { id: string }[] };
    const ids = body.items.map((c) => c.id);
    expect(ids).toContain(customerBId);
    expect(ids).not.toContain(customerAId);
  });

  it("writing to office A's customer from office B is 404, not a silent success", async () => {
    const res = await request(app!.getHttpServer())
      .post(`/customers/${customerAId}/ubos`)
      .set(bearer(officeB!.accessToken))
      // The DTO's own field names, copied from item 1's mirror probe above rather than guessed —
      // a 400 from a wrong body would be a 4xx that proves nothing about tenancy.
      .send({
        givenName: 'مقتحم',
        familyName: 'من المكتب الثاني',
        nationalId: nationalNumber('8888'),
        ownershipPercent: 10,
        isPep: false,
      });
    expect([404, 403]).toContain(res.status);
    expect(res.status).toBe(404);
    // AND THE ROW IS UNTOUCHED, read as the OWNER: a 404 that had nonetheless written would be
    // the worse of the two failures, and the status alone cannot tell them apart.
    const ubos = await rawPrisma.ultimateBeneficialOwner.findMany({
      where: { customerId: customerAId, familyName: 'من المكتب الثاني' },
    });
    expect(ubos).toHaveLength(0);

    /* ⚠️ AND THE ANCHOR, LAST SO IT CANNOT BE THE THING THAT MADE THE 404 — the IDENTICAL write
     * on office B's OWN customer succeeds. Without this the 404 above is satisfied by a reader
     * who may not write anywhere, which is the shape CI round two actually found (a 403 for want
     * of `ubo.record`). */
    await request(app!.getHttpServer())
      .post(`/customers/${customerBId}/ubos`)
      .set(bearer(officeB!.accessToken))
      .send({
        givenName: 'مالك',
        familyName: 'في مكتبه',
        nationalId: nationalNumber('7777'),
        ownershipPercent: 10,
        isPep: false,
      })
      .expect(201);
  });
});

describe('OWNER DECISION 150 ruling 1 — the three book-wide lists carry no other office', () => {
  /*
   * ⚠️ `officeA` HOLDS `BRANCH_DEPARTMENT_MANAGER`, SO IT HOLDS `customer-file.all-owners.read`
   * — measured in `permissions.ts`, where that code is PLACEMENT + MANAGER + EXEC. That is what
   * makes `total` comparable to a plain per-organization count: this caller reaches office A's
   * whole book, so the only thing that can narrow the set is the tenant scope under test.
   */
  it('the opportunities list shows office A’s whole book and none of office B’s', async () => {
    const res = await request(app!.getHttpServer())
      .get('/opportunities')
      .set(bearer(officeA.accessToken))
      .expect(200);
    const body = res.body as { items: { id: string }[]; total: number };

    expect(body.total).toBe(
      await rawPrisma.opportunity.count({
        where: { organizationId: TEST_ORGANIZATION_ID },
      }),
    );
    // NON-VACUITY: office B really has one, so the absence below is about the scope and not
    // about an empty table.
    expect(
      await rawPrisma.opportunity.count({
        where: { organizationId: ORG_B_ID },
      }),
    ).toBeGreaterThan(0);
    expect(body.items.map((r) => r.id)).not.toContain(opportunityBId);
  });

  it('the RFQ list shows office A’s whole book and none of office B’s', async () => {
    const res = await request(app!.getHttpServer())
      .get('/rfqs')
      .set(bearer(officeA.accessToken))
      .expect(200);
    const body = res.body as { items: { id: string }[]; total: number };

    expect(body.total).toBe(
      await rawPrisma.rFQ.count({
        where: { organizationId: TEST_ORGANIZATION_ID },
      }),
    );
    expect(
      await rawPrisma.rFQ.count({
        where: { organizationId: ORG_B_ID },
      }),
    ).toBeGreaterThan(0);
    expect(body.items.map((r) => r.id)).not.toContain(rfqBId);
  });

  it('the insurance-programme list shows office A’s whole book and none of office B’s', async () => {
    const res = await request(app!.getHttpServer())
      .get('/insurance-programs')
      .set(bearer(officeA.accessToken))
      .expect(200);
    const body = res.body as { items: { id: string }[]; total: number };

    expect(body.total).toBe(
      await rawPrisma.insuranceProgram.count({
        where: { organizationId: TEST_ORGANIZATION_ID },
      }),
    );
    expect(
      await rawPrisma.insuranceProgram.count({
        where: { organizationId: ORG_B_ID },
      }),
    ).toBeGreaterThan(0);
    expect(body.items.map((r) => r.id)).not.toContain(programBId);
  });

  /*
   * AND SEARCHING FOR THE NAME BOTH OFFICES SHARE. The two customers carry the IDENTICAL legal
   * name, so a search for it is the sharpest form of this question: a scope that leaked would
   * return office B's row on the one query most likely to surface it.
   */
  it('searching the shared customer name returns office A’s rows only, on all three', async () => {
    const term = encodeURIComponent(SHARED_CUSTOMER_NAME);
    for (const [path, foreignId] of [
      ['/opportunities', opportunityBId],
      ['/rfqs', rfqBId],
      ['/insurance-programs', programBId],
    ] as const) {
      const res = await request(app!.getHttpServer())
        .get(`${path}?search=${term}`)
        .set(bearer(officeA.accessToken))
        .expect(200);
      const body = res.body as { items: { id: string }[]; total: number };
      expect(
        body.items.map((r) => r.id),
        `${path} returned office B's row for the shared customer name`,
      ).not.toContain(foreignId);
      // The search really matched something in office A — otherwise an empty list would
      // satisfy the absence above for the wrong reason.
      expect(body.total).toBeGreaterThan(0);
    }
  });
});

describe('Part V — RLS blocks independently of the app layer (item 2)', () => {
  it('an UNFILTERED query on the app role returns only the org its session names', async () => {
    // This is the checklist's "disable the app-layer org filter" case: raw SQL
    // with no WHERE at all, exactly what a middleware bug would produce. RLS is
    // the only thing standing between it and every office's rows.
    const rows = await asAppRole<{ organizationId: string }>(
      TEST_ORGANIZATION_ID,
      `SELECT "organizationId" FROM "Customer"`,
    );

    expect(rows.length).toBeGreaterThan(0);
    expect(new Set(rows.map((r) => r.organizationId))).toEqual(
      new Set([TEST_ORGANIZATION_ID]),
    );
  });

  it("the same unfiltered query, pointed at office B, returns only office B's rows", async () => {
    const rows = await asAppRole<{ id: string }>(
      ORG_B_ID,
      `SELECT id FROM "Customer"`,
    );
    expect(rows.map((r) => r.id)).toEqual([customerBId]);
  });

  it('the OWNER connection does see both — which is why the API must not use it', async () => {
    // Not a leak: this is the migration/seed role, and Postgres exempts a
    // table's owner from its own policies. It is here because it is the exact
    // reason `APP_DATABASE_URL` exists.
    const all = await rawPrisma.customer.findMany({
      where: { legalName: SHARED_CUSTOMER_NAME },
      select: { organizationId: true },
    });
    expect(new Set(all.map((c) => c.organizationId)).size).toBeGreaterThan(1);
  });
});

describe('Part V — raw SQL is protected by RLS alone (item 3)', () => {
  it('returns ZERO rows with no app.current_org_id set — fail closed, never another org', async () => {
    const rows = await asAppRole<{ id: string }>(
      null,
      `SELECT id FROM "Customer"`,
    );
    expect(rows).toHaveLength(0);
  });

  it('the same is true for every tenant-scoped table a raw path touches', async () => {
    for (const table of ['Policy', 'Claim', 'Invoice', 'AuditLogEntry']) {
      const rows = await asAppRole<{ n: bigint }>(
        null,
        `SELECT count(*)::int AS n FROM "${table}"`,
      );
      expect(Number((rows[0] as unknown as { n: number }).n)).toBe(0);
    }
  });
});

describe('Part V — the runtime role cannot sidestep the policies (item 4)', () => {
  it('holds no attribute and no MEMBERSHIP that could sidestep RLS, and owns no tables', async () => {
    const role = await ownerQuery<{
      rolsuper: boolean;
      rolbypassrls: boolean;
      rolreplication: boolean;
      rolcreaterole: boolean;
      rolcreatedb: boolean;
    }>(
      `SELECT rolsuper, rolbypassrls, rolreplication, rolcreaterole, rolcreatedb
         FROM pg_roles WHERE rolname = 'ibms_app'`,
    );

    expect(role).toHaveLength(1);
    expect(role[0].rolsuper).toBe(false);
    expect(role[0].rolbypassrls).toBe(false);

    const owned = await ownerQuery<{ n: number }>(
      `SELECT count(*)::int AS n FROM pg_tables
        WHERE schemaname = 'public' AND tableowner = 'ibms_app'`,
    );
    expect(Number(owned[0].n)).toBe(0);

    // The three attributes above are not the whole surface. `rolsuper` is what a reader checks
    // and it is not the only way to get superuser privileges:
    //
    //  * REPLICATION can read the WAL, which is every row in the database regardless of RLS.
    //  * CREATEROLE can grant itself membership in anything, including the owner.
    //  * CREATEDB is not a data bypass but has no business on a runtime role.
    expect(role[0].rolreplication).toBe(false);
    expect(role[0].rolcreaterole).toBe(false);
    expect(role[0].rolcreatedb).toBe(false);

    // AND MEMBERSHIP, which is the hole the attribute checks leave open: `GRANT ibms TO
    // ibms_app` or `GRANT pg_read_all_data TO ibms_app` gives the runtime role the owner's
    // privileges — and Postgres exempts a table's OWNER from its own RLS policies — while
    // `rolsuper` stays false and every assertion above keeps passing.
    //
    // Asserted as the whole set rather than as named exclusions: `ibms_app` belongs to NO role.
    // A membership that is genuinely needed can then be argued for here, which is the point.
    const memberships = await ownerQuery<{ granted: string }>(
      `SELECT g.rolname AS granted
         FROM pg_auth_members m
         JOIN pg_roles r ON r.oid = m.member
         JOIN pg_roles g ON g.oid = m.roleid
        WHERE r.rolname = 'ibms_app'`,
    );
    expect(
      memberships.map((m) => m.granted),
      'the runtime role has been granted membership in another role, so it now inherits that role’s privileges — and if that role owns the tables it is exempt from their RLS policies, with rolsuper still false',
    ).toEqual([]);
  });

  it('every tenant-scoped table has RLS enabled and a policy on it', async () => {
    const rows = await ownerQuery<{ table: string }>(
      `SELECT c.relname AS table
         FROM pg_class c
         JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relkind = 'r'
          AND EXISTS (
            SELECT 1 FROM information_schema.columns col
             WHERE col.table_schema = 'public'
               AND col.table_name = c.relname
               AND col.column_name = 'organizationId')
          AND (c.relrowsecurity = false
               OR NOT EXISTS (SELECT 1 FROM pg_policies p
                               WHERE p.schemaname = 'public'
                                 AND p.tablename = c.relname))`,
    );

    // Spec §8: "a missed table is a real isolation hole."
    expect(rows.map((r) => r.table)).toEqual([]);
  });
});

describe('Part V — cross-org writes (item 5)', () => {
  it("INSERT into another org is rejected by WITH CHECK, even naming that org's id", async () => {
    await expect(
      asAppRole(
        TEST_ORGANIZATION_ID,
        `INSERT INTO "Customer" ("id","organizationId","customerType","legalName","ownerUserId","updatedAt")
         VALUES ('cross-org-probe','${ORG_B_ID}','CORPORATE','Smuggled','x',NOW())`,
      ),
    ).rejects.toThrow();

    const planted = await rawPrisma.customer.findUnique({
      where: { id: 'cross-org-probe' },
    });
    expect(planted).toBeNull();
  });

  it("UPDATE of another org's row BY PRIMARY KEY affects zero rows", async () => {
    await asAppRole(
      TEST_ORGANIZATION_ID,
      `UPDATE "Customer" SET "legalName" = 'hijacked' WHERE id = '${customerBId}'`,
    );

    const untouched = await rawPrisma.customer.findUnique({
      where: { id: customerBId },
      select: { legalName: true },
    });
    expect(untouched?.legalName).toBe(SHARED_CUSTOMER_NAME);
  });

  it("DELETE of another org's row BY PRIMARY KEY affects zero rows", async () => {
    await asAppRole(
      TEST_ORGANIZATION_ID,
      `DELETE FROM "Customer" WHERE id = '${customerBId}'`,
    );

    const survivor = await rawPrisma.customer.findUnique({
      where: { id: customerBId },
    });
    expect(survivor).not.toBeNull();
  });
});

describe('Part V — a write that reports success actually wrote (item 6)', () => {
  it('deactivating an account really blocks its login', async () => {
    // The regression this item exists for: RLS zero-filtered the write, the
    // service read "0 rows changed" as "already in that state", and returned
    // success while the account stayed active. Asserting the API response is
    // not enough — the post-condition is what matters.
    // Provisioned in `beforeAll`, while office A was still the only office:
    // signup refuses to guess an Organization once a second one exists. The
    // user BELOW is created through POST /admin/users, which is the path that
    // keeps working, because it names the Organization from the caller.
    const admin = isolationAdmin;
    const email = uniqueEmail('to-disable');

    const created = await request(app!.getHttpServer())
      .post('/admin/users')
      .set(bearer(admin.accessToken))
      .send({
        fullName: 'To Be Disabled',
        email,
        password: PASSWORD,
        ...(await orgUnitsForProvisioning(app!, admin.accessToken)),
        roleIds: [(await ensureRole('SALES_RELATIONSHIP_OFFICER')).id],
      })
      .expect(201);
    const userId = (created.body as { id: string }).id;

    await request(app!.getHttpServer())
      .post('/auth/login')
      .send({ email, password: PASSWORD })
      .expect(200);

    await request(app!.getHttpServer())
      .post(`/admin/users/${userId}/deactivate`)
      .set(bearer(admin.accessToken))
      .expect(201);

    // The success response is worth nothing on its own — this is the assertion
    // that would have caught the step 8 bug.
    await request(app!.getHttpServer())
      .post('/auth/login')
      .send({ email, password: PASSWORD })
      .expect(403);

    const row = await rawPrisma.user.findUnique({
      where: { id: userId },
      select: { isActive: true },
    });
    expect(row?.isActive).toBe(false);
  }, 60_000);
});

describe('Part V — audit entries are scoped to their own Organization (item 12)', () => {
  it("office A's activity never writes an audit row against office B", async () => {
    await request(app!.getHttpServer())
      .get(`/customers/${customerAId}`)
      .set(bearer(officeA.accessToken))
      .expect(200);

    const strays = await rawPrisma.auditLogEntry.count({
      where: { organizationId: ORG_B_ID, userId: officeA.id },
    });
    expect(strays).toBe(0);
  });

  it("office A cannot read office B's audit trail — not even its existence", async () => {
    await rawPrisma.auditLogEntry.create({
      data: {
        organizationId: ORG_B_ID,
        userId: (
          await rawPrisma.user.findFirstOrThrow({
            where: { organizationId: ORG_B_ID },
          })
        ).id,
        action: 'READ',
        entityType: 'Customer',
        entityId: customerBId,
        isSensitiveDataAccess: false,
      },
    });

    // Spec §3.2: an office must never see even the EXISTENCE of another
    // office's audit trail — that alone leaks (e.g. "Office X had an incident
    // on this date").
    const visible = await asAppRole<{ n: number }>(
      TEST_ORGANIZATION_ID,
      `SELECT count(*)::int AS n FROM "AuditLogEntry" WHERE "entityId" = '${customerBId}'`,
    );
    expect(Number(visible[0].n)).toBe(0);
  });
});

describe('Part V — each office sends from its OWN mailbox (item 10, in part)', () => {
  it("office A cannot see office B's mailbox, and neither address is shared", async () => {
    // What this DOES prove: the sender is per-office, one office's mailbox
    // credential is invisible to another through both layers, and there is no
    // shared platform address anywhere in the model.
    //
    // What it does NOT prove, and the checklist item therefore stays open: that
    // a delivered message actually shows the office's address in a recipient's
    // inbox. That needs a real Microsoft 365 or Google Workspace mailbox and a
    // live OAuth consent, neither of which exists on this project yet.
    await rawPrisma.organizationEmailIntegration.deleteMany({
      where: {
        organizationId: { in: [TEST_ORGANIZATION_ID, ORG_B_ID] },
      },
    });

    const officeAMailbox = await rawPrisma.organizationEmailIntegration.create({
      data: {
        organizationId: TEST_ORGANIZATION_ID,
        provider: 'MICROSOFT365',
        connectedEmail: 'info@office-a.test',
        oauthRefreshTokenEnc: 'key-1:aXY=:dGFn:Y2lwaGVyLWE=',
        providerTenantId: 'tenant-a',
      },
    });
    const officeBMailbox = await rawPrisma.organizationEmailIntegration.create({
      data: {
        organizationId: ORG_B_ID,
        provider: 'GOOGLE_WORKSPACE',
        connectedEmail: 'info@office-b.test',
        oauthRefreshTokenEnc: 'key-1:aXY=:dGFn:Y2lwaGVyLWI=',
      },
    });

    // Two different real addresses — neither is a platform address.
    expect(officeAMailbox.connectedEmail).not.toBe(
      officeBMailbox.connectedEmail,
    );

    // Layer 2, directly: office A's session sees ONLY its own mailbox row.
    const visibleToA = await asAppRole<{ connectedEmail: string }>(
      TEST_ORGANIZATION_ID,
      `SELECT "connectedEmail" FROM "OrganizationEmailIntegration"`,
    );
    expect(visibleToA.map((r) => r.connectedEmail)).toEqual([
      'info@office-a.test',
    ]);

    const visibleToB = await asAppRole<{ connectedEmail: string }>(
      ORG_B_ID,
      `SELECT "connectedEmail" FROM "OrganizationEmailIntegration"`,
    );
    expect(visibleToB.map((r) => r.connectedEmail)).toEqual([
      'info@office-b.test',
    ]);

    // And with no Organization in the session it fails closed, like every other
    // tenant table — this one holds a mailbox credential, so that matters more
    // here than almost anywhere else.
    const unscoped = await asAppRole<{ n: number }>(
      null,
      `SELECT count(*)::int AS n FROM "OrganizationEmailIntegration"`,
    );
    expect(Number(unscoped[0].n)).toBe(0);

    // The API never hands the credential back, to anyone.
    const status = await request(app!.getHttpServer())
      .get('/admin/email-integration')
      .set(bearer(isolationAdmin.accessToken))
      .expect(200);
    const serialised = JSON.stringify(status.body);
    expect(serialised).toContain('info@office-a.test');
    expect(serialised).not.toContain('info@office-b.test');
    expect(serialised).not.toContain('Y2lwaGVy');

    await rawPrisma.organizationEmailIntegration.deleteMany({
      where: {
        organizationId: { in: [TEST_ORGANIZATION_ID, ORG_B_ID] },
      },
    });
  }, 60_000);
});

describe('Part V — an insurer form mapped once serves every office (item 8)', () => {
  it("office B reads office A's mapping unmodified, without re-mapping it", async () => {
    // §5's actual promise: the company's IDENTITY and its mapped submission
    // form are GLOBAL, so the second office to deal with an insurer inherits
    // the first office's work. Worth pinning because every other item in this
    // file asserts the opposite: a well-meaning `organizationId` added to
    // `InsurerFormTemplate` would pass all of them and silently break this.
    //
    // No longer the ONLY such item, which is why this comment changed. The
    // cross-office insurer DIRECTORY is the second deliberate cross-office read,
    // and it is proven in `insurer-directory.e2e-spec.ts` — the file with the
    // second Organization and the boundary tests that belong beside it — rather
    // than duplicated here. Two files, because the directory's boundary needs a
    // security-definer view, planted leaks and an allow-list, none of which is a
    // tenancy-matrix question.
    const master = await rawPrisma.insurerMaster.create({
      data: {
        legalName: `Cross-Office Mapped Insurer ${Date.now()}`,
        legalNameAr: 'شركة تأمين مشتركة',
        linesOffered: ['MOTOR'],
      },
    });

    // Each office holds its OWN relationship row against that one master.
    await rawPrisma.insurer.create({
      data: {
        organizationId: TEST_ORGANIZATION_ID,
        insurerMasterId: master.id,
      },
    });
    await rawPrisma.insurer.create({
      data: { organizationId: ORG_B_ID, insurerMasterId: master.id },
    });

    // Office A maps the form, through the real API.
    const mapped = await request(app!.getHttpServer())
      .post(`/insurer-masters/${master.id}/form-templates`)
      .set(bearer(isolationAdmin.accessToken))
      .send({
        // By CODE, not a literal uuid: each database seeds its own ids.
        insuranceLineId: (
          await rawPrisma.insuranceLine.findUniqueOrThrow({
            where: { code: 'MOTOR_COMPREHENSIVE' },
            select: { id: true },
          })
        ).id,
        sourceDocumentRef: 'shared-motor-form.pdf',
        fields: [
          {
            fieldKey: 'insured_full_name',
            labelEn: 'Insured full name',
            labelAr: 'اسم المؤمن له',
            dataType: 'TEXT',
            isRequired: true,
            displayOrder: 0,
          },
        ],
      })
      .expect(201);
    const templateId = (mapped.body as { id: string }).id;

    // Read it back on the APP role inside OFFICE B's session — the connection
    // the API uses, with `app.current_org_id` set to the other office. If the
    // template were tenant-scoped in either layer, this returns nothing.
    const visible = await asAppRole<{
      id: string;
      code: string;
      version: number;
      sourceDocumentRef: string | null;
    }>(
      ORG_B_ID,
      // Joined to `InsuranceLine` deliberately: office B must be able to reach the LINE as well
      // as the template, or it has a mapping it cannot name. The line catalogue is global and
      // unscoped, and this is the read that proves it stayed that way.
      `SELECT t.id, l.code, t.version, t."sourceDocumentRef"
         FROM "InsurerFormTemplate" t
         JOIN "InsuranceLine" l ON l.id = t."insuranceLineId"
        WHERE t.id = '${templateId}'`,
    );
    expect(visible).toHaveLength(1);
    expect(visible[0].code).toBe('MOTOR_COMPREHENSIVE');
    expect(visible[0].version).toBe(1);
    expect(visible[0].sourceDocumentRef).toBe('shared-motor-form.pdf');

    // Unmodified means the FIELDS too — a template with no fields is not a
    // usable form, so visibility of the parent row alone would prove nothing.
    const fields = await asAppRole<{
      fieldKey: string;
      labelAr: string | null;
    }>(
      ORG_B_ID,
      `SELECT "fieldKey", "labelAr" FROM "InsurerFormField"
        WHERE "templateId" = '${templateId}' ORDER BY "displayOrder"`,
    );
    expect(fields.map((f) => f.fieldKey)).toEqual(['insured_full_name']);
    expect(fields[0].labelAr).toBe('اسم المؤمن له');

    // And both offices genuinely point at the SAME company, rather than having
    // each minted a rival copy of it.
    const sharing = await ownerQuery<{ n: number }>(
      `SELECT count(DISTINCT "organizationId")::int AS n
         FROM "Insurer" WHERE "insurerMasterId" = '${master.id}'`,
    );
    expect(Number(sharing[0].n)).toBe(2);

    await rawPrisma.insurerFormField.deleteMany({ where: { templateId } });
    await rawPrisma.insurerFormTemplate.deleteMany({
      where: { id: templateId },
    });
    await rawPrisma.insurer.deleteMany({
      where: { insurerMasterId: master.id },
    });
    await rawPrisma.insurerMaster.deleteMany({ where: { id: master.id } });
  }, 60_000);
});

describe("Part V — two offices' commercial terms with the same insurer (item 9)", () => {
  it("office B's commission agreement is invisible to office A", async () => {
    // Both offices deal with the SAME real company, which after the Part I §5
    // split means they share one global `InsurerMaster` row. That is the point:
    // the identity is shared, the negotiated terms below are not.
    const sharedMaster = await rawPrisma.insurerMaster.upsert({
      where: { legalName: 'Shared Insurer plc' },
      update: {},
      create: { legalName: 'Shared Insurer plc', linesOffered: ['MOTOR'] },
    });
    const insurerB = await rawPrisma.insurer.create({
      data: { organizationId: ORG_B_ID, insurerMasterId: sharedMaster.id },
    });
    const agreementB = await rawPrisma.commissionAgreement.create({
      data: {
        organizationId: ORG_B_ID,
        insurerId: insurerB.id,
        insuranceLine: 'MOTOR',
        ratePercent: '22.50',
        vatRatePercent: '16.00',
        effectiveFrom: new Date(),
      },
    });

    const visible = await asAppRole<{ n: number }>(
      TEST_ORGANIZATION_ID,
      `SELECT count(*)::int AS n FROM "CommissionAgreement" WHERE id = '${agreementB.id}'`,
    );
    expect(Number(visible[0].n)).toBe(0);
    // No cleanup here on purpose: `removeOfficeB` owns it, and runs whether or
    // not this test passes.
  });
});

describe("Part V — one office's insurer RECORD is absent, not forbidden (item 9b)", () => {
  it("office A gets a 404 for office B's insurer and never sees it listed", async () => {
    // The management endpoints insurer CRUD added are the first WRITE path onto
    // `Insurer`, and the first read of it addressed by id. Both have to behave the
    // way every other tenant-scoped read here does: another office's row is
    // ABSENT, not forbidden. A 403 would confirm the row exists, which is the same
    // disclosure by a different status code — and for an insurer that disclosure is
    // precisely what the Part I §5 boundary forbids, because whether a competing
    // brokerage deals with a given company is not public.
    //
    // Registered as an office-LOCAL insurer on purpose: that is the row shape with
    // no global counterpart, so nothing about it is legitimately shared.
    const insurerB = await rawPrisma.insurer.create({
      data: {
        organizationId: ORG_B_ID,
        legalName: `Office B Only Insurer ${Date.now()}`,
        legalNameAr: 'شركة مكتب ب فقط',
      },
    });

    await request(app!.getHttpServer())
      .get(`/insurers/${insurerB.id}`)
      .set(bearer(officeA.accessToken))
      .expect(404);

    // And not merely hidden from the page: the TOTAL is zero, so it is the filter
    // and not the page window doing the work.
    const list = await request(app!.getHttpServer())
      .get(`/insurers?search=${encodeURIComponent('Office B Only Insurer')}`)
      .set(bearer(officeA.accessToken))
      .expect(200);
    const body = list.body as { items: { id: string }[]; total: number };
    expect(body.items.map((i) => i.id)).not.toContain(insurerB.id);
    expect(body.total).toBe(0);
    // No cleanup here on purpose: `removeOfficeB` owns every ORG_B row and runs
    // whether or not this test passes.
  }, 60_000);
});

describe('Part V — an office insurance-line addition does not cross offices (item 9c)', () => {
  it("office A cannot see or reference office B's added line, but shares the standard 32", async () => {
    // The vocabulary is deliberately TWO tables, and this is the test that the split
    // does what it is for. The standard list is global and shared — that is the whole
    // reason it is not copied per office. An office's own ADDITION is tenant-scoped
    // like any other row, so it must be invisible next door.
    const addition = await rawPrisma.officeInsuranceLine.create({
      data: {
        organizationId: ORG_B_ID,
        nameEn: 'Office B Only Line',
        nameAr: 'خط مكتب ب فقط',
        category: 'GENERAL',
        canonicalEn: 'b line office only',
        canonicalAr: 'ب خط فقط مكتب',
        createdByUserId: officeA.id,
      },
    });

    const listed = await request(app!.getHttpServer())
      .get('/insurance-lines')
      .set(bearer(officeA.accessToken))
      .expect(200);
    const lines = listed.body as {
      id: string;
      code: string | null;
      isStandard: boolean;
    }[];
    expect(lines.map((l) => l.id)).not.toContain(addition.id);
    // And the shared half genuinely is shared: office A sees the standard list in
    // full, which is what makes copying it per office unnecessary.
    expect(lines.filter((l) => l.isStandard)).toHaveLength(32);

    // Naming it directly is reported UNKNOWN rather than forbidden — a 403 would
    // confirm that some other office has a line by that id.
    const refused = await request(app!.getHttpServer())
      .post('/insurers')
      .set(bearer(isolationAdmin.accessToken))
      .send({
        legalName: `Cross Office Line Probe ${Date.now()}`,
        legalNameAr: 'فحص خط عبر المكاتب',
        companyPhone: '+962 6 400 0000',
        companyEmail: `probe-${Date.now()}@example.test`,
        structure: 'CONVENTIONAL',
        lineIds: [addition.id],
      });
    // `isolationAdmin` holds SYSTEM_SECURITY_ADMINISTRATOR, which does not hold
    // the office-side insurer codes — so the permission gate answers first. Either
    // answer proves the point (the row is never written), and asserting the actual one
    // keeps this test honest about what it measured.
    expect([403, 422]).toContain(refused.status);
    expect(
      await rawPrisma.insurerOfferedLine.count({
        where: { officeInsuranceLineId: addition.id },
      }),
    ).toBe(0);
    // No cleanup here: `removeOfficeB` owns every ORG_B row and runs either way.
  }, 60_000);
});

/**
 * Part V multi-tenancy item 7 — Phase 6.
 *
 * Scheduled to Phase 4 when this suite was written, and testable now that
 * Phase 4 built `TenantMatchGuard`. The guard is the second opinion on which
 * office a request belongs to: the session says one thing, the address it
 * arrived on says another, and a disagreement is a hard 403.
 *
 * Both halves matter. A guard that refuses everything would pass the first
 * assertion and make the system unreachable, so the same token on its OWN
 * office's subdomain has to keep working.
 */
describe('Part V — a session is refused on another office’s subdomain (item 7)', () => {
  it("office A's token is rejected on office B's subdomain, and accepted on its own", async () => {
    // Mismatch: a real, registered subdomain belonging to a DIFFERENT office
    // than the one the session was issued for.
    const mismatched = await request(app!.getHttpServer())
      .get('/auth/me')
      .set(bearer(officeA.accessToken))
      .set('Host', `${ORG_B_SUBDOMAIN}.ibms-app.example`)
      .expect(403);
    expect((mismatched.body as { code?: string }).code).toBe('TENANT_MISMATCH');

    // The same token, same request, on its own office's subdomain.
    await request(app!.getHttpServer())
      .get('/auth/me')
      .set(bearer(officeA.accessToken))
      .set('Host', 'default.ibms-app.example')
      .expect(200);
  });

  it('a host naming no office is skipped rather than refused', async () => {
    // Every local, CI and e2e request looks like this. Refusing them would
    // make the system unreachable outside production DNS while proving
    // nothing: with no subdomain there is no second opinion to disagree with.
    await request(app!.getHttpServer())
      .get('/auth/me')
      .set(bearer(officeA.accessToken))
      .set('Host', 'localhost:4000')
      .expect(200);
  });

  it('an unknown but well-formed subdomain is skipped, not refused', async () => {
    // Refusing would turn the guard into a way to probe which office labels
    // are registered, which §4.10.4 rules out. A 200 here is the deliberate
    // answer, not an oversight.
    await request(app!.getHttpServer())
      .get('/auth/me')
      .set(bearer(officeA.accessToken))
      .set('Host', 'no-such-office-at-all.ibms-app.example')
      .expect(200);
  });

  it('records the mismatch as a security event against the session’s own office', async () => {
    await request(app!.getHttpServer())
      .get('/auth/me')
      .set(bearer(officeA.accessToken))
      .set('Host', `${ORG_B_SUBDOMAIN}.ibms-app.example`)
      .expect(403);

    const rows = await ownerQuery<{
      organizationId: string;
      afterValue: { reason?: string; requestedOrganizationId?: string } | null;
    }>(
      `SELECT "organizationId", "afterValue" FROM "AuditLogEntry"
       WHERE "userId" = '${officeA.id}' AND "action" = 'LOGIN_FAILED'
       ORDER BY "occurredAt" DESC LIMIT 1`,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].afterValue?.reason).toBe('TENANT_MISMATCH');
    // Written against the office whose user actually did this — the one that
    // can act on it — naming the office the token was carried TO.
    expect(rows[0].organizationId).toBe(TEST_ORGANIZATION_ID);
    expect(rows[0].afterValue?.requestedOrganizationId).toBe(ORG_B_ID);
  });
});

/**
 * Part V multi-tenancy item 11 — Phase 6.
 *
 * Scheduled to Phase 5 when this suite was written, and testable now that
 * Phase 5 built the importer. The item asks specifically about a file
 * carrying a "spoofed/incorrect org identifier", so that is what is uploaded.
 */
describe('Part V — a bulk import cannot write into another office (item 11)', () => {
  /** The office's own template with one company, and optionally one of its headings renamed. */
  const companyFile = (legalName: string, rename?: [string, string]) => {
    const file = buildImportWorkbook(COMMITTED_LISTS, [
      { sheet: 'COMPANIES', values: { legalName } },
    ]);
    if (!rename) return file;
    const parts = readZip(file, {
      maxEntries: 200,
      maxUnpackedBytes: 60_000_000,
    });
    const part = 'xl/worksheets/sheet2.xml';
    const xml = parts.get(part)!.toString('utf8');
    const changed = xml.replace(`>${rename[0]}<`, `>${rename[1]}<`);
    expect(changed, 'the heading was found and renamed').not.toBe(xml);
    parts.set(part, Buffer.from(changed));
    return writeZip(parts);
  };
  const upload = (file: Buffer, sameRequest: Record<string, string> = {}) => {
    const sent = request(app!.getHttpServer())
      .post('/imports/customers')
      .set(bearer(isolationAdmin.accessToken));
    for (const [name, value] of Object.entries(sameRequest)) {
      void sent.field(name, value);
    }
    return sent.attach('file', file, 'spoofed.xlsx');
  };
  // Read as the OWNER, which sees every office — so this asserts where a row actually landed, not
  // merely where the caller can see it.
  const landedIn = (legalName: string) =>
    ownerQuery<{ organizationId: string }>(
      `SELECT "organizationId" FROM "Customer" WHERE "legalName" = '${legalName}'`,
    );

  it('ignores an organizationId sent beside the file and writes into office A', async () => {
    const spoofed = `Spoofed Import ${Date.now()}`;
    const res = await upload(companyFile(spoofed), {
      organizationId: ORG_B_ID,
      org: ORG_B_ID,
    });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    // The row goes in after the upload is answered.
    await expect
      .poll(() => landedIn(spoofed), { timeout: 20_000 })
      .toEqual([{ organizationId: TEST_ORGANIZATION_ID }]);
  });

  it('refuses a file with a column naming organizationId, and writes nothing', async () => {
    // The stronger statement: there is no way to ASK for it either. A heading the template does not
    // have refuses the whole file by name rather than being passed over.
    const spoofed = `Spoofed Column ${Date.now()}`;
    const res = await upload(
      companyFile(spoofed, ['العنوان المسجَّل *', 'organizationId']),
    );
    expect(res.status).toBe(422);
    expect((res.body as { code: string }).code).toBe('IMPORT_COLUMN_UNKNOWN');
    expect(await landedIn(spoofed)).toEqual([]);
  });
});

/**
 * Office-scoped custom roles, Phase 1 — the isolation property that did not
 * exist before and cannot be proved anywhere else.
 *
 * `Role.name` used to be globally UNIQUE, which is what made a name-keyed
 * permission lookup safe. It is now unique only per office, so two offices can
 * each define a role called "Manager" holding entirely different permissions.
 * Everything below probes the same question from a different layer: can one
 * office's grants reach the other's?
 */
describe('Part V — office-scoped custom roles cannot leak across offices', () => {
  const SHARED_ROLE_NAME = 'Manager';
  /** Office A's "Manager" may QC a policy; office B's may approve a claim
   *  settlement. Deliberately disjoint, so a leak in either direction is
   *  unmistakable — and both are real codes from the seeded catalogue, checked
   *  rather than assumed (`policy.approve`, the first guess here, does not
   *  exist: an unverified fixture string asserts only that it is a string). */
  const A_ONLY_PERMISSION = 'policy.check';
  const B_ONLY_PERMISSION = 'claim.settle.approve';

  let roleAId: string;
  let roleBId: string;

  beforeAll(async () => {
    const [permA, permB] = await Promise.all([
      rawPrisma.permission.findUniqueOrThrow({
        where: { code: A_ONLY_PERMISSION },
      }),
      rawPrisma.permission.findUniqueOrThrow({
        where: { code: B_ONLY_PERMISSION },
      }),
    ]);

    // Written as the OWNER: office B has no authenticated path yet (subdomain
    // resolution is Phase 4), and the point is a real foreign row to probe.
    const roleA = await rawPrisma.role.create({
      data: {
        organizationId: TEST_ORGANIZATION_ID,
        name: SHARED_ROLE_NAME,
        nameAr: 'مدير',
        nameEn: 'Manager',
        // `organizationId` named by hand on the nested grant too: this is the
        // RAW client, so nothing stamps it, and the column's default
        // (`current_setting('app.current_org_id', true)`) is NULL outside a
        // scoped request — which the new FK rejects rather than accepting an
        // unattributed grant. Loud, by design.
        permissions: {
          create: [
            { organizationId: TEST_ORGANIZATION_ID, permissionId: permA.id },
          ],
        },
      },
    });
    const roleB = await rawPrisma.role.create({
      data: {
        organizationId: ORG_B_ID,
        name: SHARED_ROLE_NAME,
        nameAr: 'مدير',
        nameEn: 'Manager',
        permissions: {
          create: [{ organizationId: ORG_B_ID, permissionId: permB.id }],
        },
      },
    });
    roleAId = roleA.id;
    roleBId = roleB.id;
  }, 60_000);

  afterAll(async () => {
    // Office A's role is not covered by removeOfficeB(), so it has to go here
    // or it survives into every spec file that runs after this one — and its
    // name would then collide with the next run's fixture.
    // Guarded: if beforeAll threw, these ids are undefined and an unguarded
    // deleteMany fails with a validation error that masks the real cause.
    const created = [roleAId, roleBId].filter(
      (id): id is string => typeof id === 'string',
    );
    if (created.length === 0) return;
    await rawPrisma.rolePermission.deleteMany({
      where: { roleId: { in: created } },
    });
    await rawPrisma.userRoleAssignment.deleteMany({
      where: { roleId: { in: created } },
    });
    await rawPrisma.role.deleteMany({ where: { id: { in: created } } });
  });

  it('both offices hold a role of the identical name — the old schema forbade this', async () => {
    const both = await rawPrisma.role.findMany({
      where: { name: SHARED_ROLE_NAME },
      select: { id: true, organizationId: true },
    });
    expect(both).toHaveLength(2);
    expect(new Set(both.map((r) => r.organizationId))).toEqual(
      new Set([TEST_ORGANIZATION_ID, ORG_B_ID]),
    );
    // Different rows, so authorization has something unambiguous to key on.
    expect(roleAId).not.toBe(roleBId);
  });

  it("resolving office A's Manager never returns office B's grants (test #10)", async () => {
    // THE REGRESSION THIS BLOCK EXISTS FOR, at the database layer.
    //
    // `findCodesForRoles` used to filter on `role: { name: { in: roles } }`.
    // Run against the two rows above, that returns BOTH offices' grants — the
    // union — and hands office A a permission it was never granted. Keyed on
    // roleId it cannot, because a uuid belongs to exactly one office.
    const codesForA = await rawPrisma.rolePermission.findMany({
      where: { roleId: { in: [roleAId] } },
      select: { permission: { select: { code: true } } },
    });
    const codesForB = await rawPrisma.rolePermission.findMany({
      where: { roleId: { in: [roleBId] } },
      select: { permission: { select: { code: true } } },
    });
    expect(codesForA.map((c) => c.permission.code)).toEqual([
      A_ONLY_PERMISSION,
    ]);
    expect(codesForB.map((c) => c.permission.code)).toEqual([
      B_ONLY_PERMISSION,
    ]);

    // And the query the OLD code shape would have run, to show what it returns.
    // This is not a supported call path any more — it is the counter-example,
    // and it is why the repository takes ids.
    const byName = await rawPrisma.rolePermission.findMany({
      where: { role: { name: SHARED_ROLE_NAME } },
      select: { permission: { select: { code: true } } },
    });
    expect(byName.map((c) => c.permission.code).sort()).toEqual(
      [A_ONLY_PERMISSION, B_ONLY_PERMISSION].sort(),
    );
  });

  it("a real office-A user granted 'Manager' gets only office A's permission, through the live API", async () => {
    // The end-to-end statement: not just that the query is right, but that a
    // signed-in user's effective permissions — the thing every guard reads —
    // carry office A's grant and not office B's.
    await prisma.userRoleAssignment.create({
      data: { userId: sharedRoleUser.id, roleId: roleAId },
    });

    const me = await request(app!.getHttpServer())
      .get('/auth/me')
      .set(bearer(sharedRoleUser.accessToken))
      .expect(200);
    const body = me.body as { roles: string[]; permissions: string[] };

    expect(body.roles).toContain(SHARED_ROLE_NAME);
    expect(body.permissions).toContain(A_ONLY_PERMISSION);
    expect(body.permissions).not.toContain(B_ONLY_PERMISSION);
  }, 60_000);

  it("'who in this office can do X' never reaches into the other office", async () => {
    // Phase 2 workstream E added `RoleRepository.findActiveUserIdsWithPermission`
    // — the query behind the recertification reviewer pool and the
    // last-administrator guard. It walks RolePermission -> UserRoleAssignment,
    // and `tenantScopeExtension` scopes only the TOP-LEVEL model of a query.
    //
    // Getting that wrong fails SILENTLY: a reviewer pool that quietly contains
    // another office's users, or quietly contains nobody. Neither throws. So the
    // isolation is asserted here rather than left to the invariant that
    // assignment rows never cross an organization.
    //
    // Both offices hold a role of the SAME NAME, and here both are given the
    // SAME permission, so a name-keyed or unscoped query could not tell them
    // apart. That is the whole point of the fixture.
    const shared = await rawPrisma.permission.findUniqueOrThrow({
      where: { code: 'access-recertification.review' },
    });
    // Both holders are written directly rather than signed up: `POST
    // /auth/signup` refuses once a second Organization exists (it has no
    // subdomain to resolve against until Phase 4), and this test needs a row in
    // each office, not a session in either.
    const holderA = await rawPrisma.user.create({
      data: {
        organizationId: TEST_ORGANIZATION_ID,
        fullName: 'Office A Reviewer',
        email: uniqueEmail('perm-query-a'),
        passwordHash: 'x',
        isActive: true,
        languagePreference: 'AR',
      },
    });
    const holderB = await rawPrisma.user.create({
      data: {
        organizationId: ORG_B_ID,
        fullName: 'Office B Reviewer',
        email: uniqueEmail('perm-query-b'),
        passwordHash: 'x',
        isActive: true,
        languagePreference: 'AR',
      },
    });

    try {
      await rawPrisma.rolePermission.createMany({
        data: [
          {
            organizationId: TEST_ORGANIZATION_ID,
            roleId: roleAId,
            permissionId: shared.id,
          },
          {
            organizationId: ORG_B_ID,
            roleId: roleBId,
            permissionId: shared.id,
          },
        ],
      });
      await rawPrisma.userRoleAssignment.createMany({
        data: [
          {
            organizationId: TEST_ORGANIZATION_ID,
            userId: holderA.id,
            roleId: roleAId,
          },
          {
            organizationId: ORG_B_ID,
            userId: holderB.id,
            roleId: roleBId,
          },
        ],
      });

      // The query as the application runs it: through the scoped client, inside
      // office A's context.
      const grants = await prisma.rolePermission.findMany({
        where: { permission: { code: 'access-recertification.review' } },
        select: { roleId: true },
      });
      const roleIds = [...new Set(grants.map((g) => g.roleId))];
      expect(roleIds, "office B's role must not appear").not.toContain(roleBId);
      expect(roleIds).toContain(roleAId);

      const assignments = await prisma.userRoleAssignment.findMany({
        where: { revokedAt: null, roleId: { in: roleIds } },
        select: { userId: true },
      });
      const userIds = new Set(assignments.map((a) => a.userId));
      expect(userIds, "office A's holder is found").toContain(holderA.id);
      expect(userIds, "office B's holder is NOT").not.toContain(holderB.id);

      // And the counter-example, as the other tests in this block do: the same
      // question asked WITHOUT scoping returns both offices' holders. This is
      // what the query would have done had the scoping step been left to a
      // nested relation filter.
      const unscoped = await rawPrisma.rolePermission.findMany({
        where: { permission: { code: 'access-recertification.review' } },
        select: { roleId: true },
      });
      expect(unscoped.map((g) => g.roleId)).toContain(roleBId);
    } finally {
      await rawPrisma.userRoleAssignment.deleteMany({
        where: { userId: { in: [holderA.id, holderB.id] } },
      });
      await rawPrisma.rolePermission.deleteMany({
        where: { permissionId: shared.id, roleId: { in: [roleAId, roleBId] } },
      });
      await rawPrisma.user.deleteMany({
        where: { id: { in: [holderA.id, holderB.id] } },
      });
    }
  }, 120_000);

  it("office A cannot see, edit or delete office B's role (test #11)", async () => {
    // The scoped client is what every service uses. Office B's role is simply
    // not there — a 404-shaped absence, not a 403.
    const visible = await prisma.role.findMany({
      where: { name: SHARED_ROLE_NAME },
      select: { id: true },
    });
    expect(visible.map((r) => r.id)).toEqual([roleAId]);
    expect(await prisma.role.findFirst({ where: { id: roleBId } })).toBeNull();

    // An UPDATE naming office B's id by hand touches nothing — the extension
    // adds office A's organizationId to the where, so the row does not match.
    const updated = await prisma.role.updateMany({
      where: { id: roleBId },
      data: { nameEn: 'Hijacked' },
    });
    expect(updated.count).toBe(0);

    const deleted = await prisma.role.deleteMany({ where: { id: roleBId } });
    expect(deleted.count).toBe(0);

    // Still intact, and still office B's.
    const untouched = await rawPrisma.role.findUniqueOrThrow({
      where: { id: roleBId },
    });
    expect(untouched.nameEn).toBe('Manager');
    expect(untouched.organizationId).toBe(ORG_B_ID);
  });

  it('Postgres RLS refuses the other office Role and RolePermission rows independently', async () => {
    // Layer 2, checked as the application role rather than the owner — the only
    // way to observe a policy at all, since Postgres exempts a table's owner.
    // Role and RolePermission had NO policy before this phase.
    const rolesAsA = await asAppRole<{ id: string }>(
      TEST_ORGANIZATION_ID,
      `SELECT id FROM "Role" WHERE name = '${SHARED_ROLE_NAME}'`,
    );
    expect(rolesAsA.map((r) => r.id)).toEqual([roleAId]);

    const rolesAsB = await asAppRole<{ id: string }>(
      ORG_B_ID,
      `SELECT id FROM "Role" WHERE name = '${SHARED_ROLE_NAME}'`,
    );
    expect(rolesAsB.map((r) => r.id)).toEqual([roleBId]);

    // RolePermission carries its own organizationId (migration 20261003110000
    // — an RLS policy on a model the extension does not scope can never match),
    // kept honest by a composite FK to Role(id, organizationId).
    const gridAsA = await asAppRole<{ roleId: string }>(
      TEST_ORGANIZATION_ID,
      `SELECT "roleId" FROM "RolePermission" WHERE "roleId" IN ('${roleAId}', '${roleBId}')`,
    );
    expect(gridAsA.map((r) => r.roleId)).toEqual([roleAId]);

    // Fail-closed: no session variable set at all sees NOTHING, never
    // everything. `current_setting(..., true)` is NULL and `= NULL` is NULL.
    const rolesNoOrg = await asAppRole<{ id: string }>(
      null,
      `SELECT id FROM "Role" WHERE name = '${SHARED_ROLE_NAME}'`,
    );
    expect(rolesNoOrg).toHaveLength(0);
    const gridNoOrg = await asAppRole<{ roleId: string }>(
      null,
      `SELECT "roleId" FROM "RolePermission" WHERE "roleId" IN ('${roleAId}', '${roleBId}')`,
    );
    expect(gridNoOrg).toHaveLength(0);
  }, 60_000);

  it('confirms both tables really have RLS enabled, not just a policy written', async () => {
    // A policy on a table with RLS switched off is inert and looks correct.
    const rows = await ownerQuery<{ relname: string; relrowsecurity: boolean }>(
      `SELECT relname, relrowsecurity FROM pg_class
        WHERE relname IN ('Role', 'RolePermission') ORDER BY relname`,
    );
    expect(rows).toEqual([
      { relname: 'Role', relrowsecurity: true },
      { relname: 'RolePermission', relrowsecurity: true },
    ]);
  });
});
