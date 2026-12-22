import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { authenticator } from 'otplib';
import { ensureRole, prisma, rawPrisma } from './tenant-prisma';
import { createTestApp } from './utils/test-app';
import { INSURER_DIRECTORY_COLUMNS } from '../src/repositories/insurer-directory.repository';
import { canonicalNameKey } from '../src/common/company-name.util';
import { freshTotp } from './utils/totp';

/**
 * The cross-office insurer directory, and the boundary it must never cross.
 *
 * These are competing brokerages on one platform. The company is public knowledge; the
 * panel is not. So this file's job is less "does the list work" than "can anything about
 * another office leak through it", and the tests are ordered accordingly:
 *
 *  1. **The view's COLUMNS are exactly the allow-list.** The guard that outlives everyone
 *     here: the app role can read this view, so a column added to it next year is
 *     readable by anything that can run a query, whatever the service chooses to map. A
 *     new column has to fail a test rather than quietly appear.
 *  2. **The app role cannot read another office's `Insurer` row at all**, while the same
 *     role reads the whole directory. That asymmetry IS the mechanism — a SECURITY
 *     DEFINER view over an RLS-protected table — and it is measured here rather than
 *     assumed from the migration.
 *  3. **Nothing office-scoped appears in a response**, checked against planted values: a
 *     credit term, a financial-strength rating, a named relationship contact and the
 *     other office's id, none of which may appear anywhere in the serialised body.
 *  4. Aggregation as decided: one entry per company grouped by normalised name, lines
 *     unioned across offices, first non-null contact.
 *  5. Presence depends on having been REGISTERED, never on whether anyone currently deals
 *     with them.
 */

const PASSWORD = 'Correct-Horse-Battery-Staple-9';
const tag = Math.random().toString(36).slice(2, 8);

/**
 * A second Organization, because a cross-office directory cannot be tested from one
 * office. Fixed id and swept at BOTH ends, for the reason this suite has now learned
 * three times: a leaked Organization makes `signup` fail in every later spec file, and a
 * teardown that misses one RESTRICT child leaves the whole office behind.
 */
const ORG_B_ID = '00000000-0000-0000-0000-0000000005d1';
const FIXTURE_PREFIX = 'Directory Fixture';
/** The company both offices register, under two spellings that canonicalise to one key. */
const SHARED_EN = `${FIXTURE_PREFIX} Al Yarmouk Insurance`;
const SHARED_EN_B = `${FIXTURE_PREFIX}   al-yarmouk   insurance`;
const SHARED_AR = `${FIXTURE_PREFIX} شركة اليرموك للتأمين`;

/**
 * A company recorded ONLY against a line the office invented, and the filter's honest
 * boundary.
 *
 * The line's name is canonically distinct from every catalogue line ON PURPOSE — an
 * office-added line that MEANT a catalogue line is refused at both write paths and asserted
 * absent by `insurer-schema-constraints.e2e-spec.ts`, so a fixture creating one would
 * violate an invariant this suite's sibling proves. What is left is the genuine residual
 * gap: private vocabulary for cover the catalogue does name. "Ride-hailing fleet cover" is
 * motor cover, and no key-fold will ever say so, because `canonical_name_key` folds
 * orthography and never meaning.
 *
 * So this company is UNREACHABLE by any code filter, and the test below asserts exactly
 * that rather than pretending otherwise. It is the reason the line filter is one axis and
 * not the only way to read the directory: the unfiltered list still shows it.
 */
const LOCAL_LINE_COMPANY = `${FIXTURE_PREFIX} Local Line Only`;
const LOCAL_LINE_NAME_EN = 'Ride-Hailing Fleet Cover';
const LOCAL_LINE_NAME_AR = 'تغطية أساطيل النقل الذكي';
const OTHER_LINE_COMPANY = `${FIXTURE_PREFIX} Marine Only`;

const APP_DB_URL =
  process.env.APP_DATABASE_URL ??
  'postgresql://ibms_app:ibms_app_dev@localhost:5434/ibms_test?schema=public';

/** Runs SQL as `ibms_app` — the role the API itself uses — optionally with an office
 *  context. Without one, RLS leaves every tenant-scoped table empty, which is exactly the
 *  condition that makes the view's behaviour meaningful. */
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
      return await tx.$queryRawUnsafe<T[]>(sql);
    });
  } finally {
    await client.$disconnect();
  }
}

async function removeFixtures(): Promise<void> {
  // Children before parents, every foreign key here being RESTRICT. Office B's rows are
  // removed by organization; this office's by name prefix.
  await rawPrisma.insurerOfferedLine.deleteMany({
    where: {
      OR: [
        { organizationId: ORG_B_ID },
        { insurer: { legalName: { startsWith: FIXTURE_PREFIX } } },
      ],
    },
  });
  await rawPrisma.insurer.deleteMany({
    where: {
      OR: [
        { organizationId: ORG_B_ID },
        { legalName: { startsWith: FIXTURE_PREFIX } },
      ],
    },
  });
  await rawPrisma.officeInsuranceLine.deleteMany({
    // Office B's by organization; THIS office's by name. db-test is cumulative, so an
    // office line left behind is not a cosmetic leak — the next run's
    // `OfficeInsuranceLine_organizationId_canonicalEn_key` refuses the same fixture.
    where: {
      OR: [{ organizationId: ORG_B_ID }, { nameEn: LOCAL_LINE_NAME_EN }],
    },
  });
  await rawPrisma.userRoleAssignment.deleteMany({
    where: { organizationId: ORG_B_ID },
  });
  await rawPrisma.rolePermission.deleteMany({
    where: { organizationId: ORG_B_ID },
  });
  await rawPrisma.role.deleteMany({ where: { organizationId: ORG_B_ID } });
  await rawPrisma.user.deleteMany({ where: { organizationId: ORG_B_ID } });
  await rawPrisma.organization.deleteMany({ where: { id: ORG_B_ID } });
}

interface DirectoryEntry {
  directoryKey: string;
  name: string | null;
  nameAr: string | null;
  structure: string | null;
  companyPhone: string | null;
  companyEmail: string | null;
  companyWebsite: string | null;
  companyCorrespondenceAddress: string | null;
  lines: { code: string | null; nameEn: string; nameAr: string }[];
}

interface DirectoryPage {
  items: DirectoryEntry[];
  total: number;
  page: number;
  pageSize: number;
}

let app: INestApplication<App> | null = null;
/** Office A, holding the directory permission. */
let officeA: { accessToken: string; userId: string };
/** Holds `insurer.read` but NOT `insurer.directory.read` — Compliance, deliberately. */
let noDirectory: { accessToken: string };

function bearer(token: string) {
  return { Authorization: `Bearer ${token}` };
}

async function makeUser(
  label: string,
  roleName: string,
): Promise<{ accessToken: string; userId: string }> {
  const email = `${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@ibms.test`;
  await request(app!.getHttpServer())
    .post('/auth/signup')
    .send({ fullName: `Directory ${label}`, email, password: PASSWORD })
    .expect(201);
  const login = await request(app!.getHttpServer())
    .post('/auth/login')
    .send({ email, password: PASSWORD })
    .expect(200);
  const body = login.body as { accessToken: string; user: { id: string } };

  const enroll = await request(app!.getHttpServer())
    .post('/auth/mfa/totp/enroll')
    .set(bearer(body.accessToken))
    .expect(201);
  const enrollBody = enroll.body as {
    credentialId: string;
    otpAuthUri: string;
  };
  const secret = /[?&]secret=([^&]+)/.exec(enrollBody.otpAuthUri)![1];
  await request(app!.getHttpServer())
    .post('/auth/mfa/totp/enroll/verify')
    .set(bearer(body.accessToken))
    .send({
      credentialId: enrollBody.credentialId,
      code: await freshTotp(secret),
    })
    .expect(200);

  const role = await ensureRole(roleName);
  await prisma.userRoleAssignment.create({
    data: { userId: body.user.id, roleId: role.id },
  });
  return { accessToken: body.accessToken, userId: body.user.id };
}

/** The canonical key the application would compute — the real function, statically
 *  imported. The view groups by what the app STORED, so a second normaliser written here
 *  would be testing something other than the thing that runs. */
function canonicalOf(name: string): string {
  return canonicalNameKey(name);
}

/** The directory filtered by a platform line code, with no name term at all — the query a
 *  person asking "who writes this cover" actually sends. */
function filterByLine(code: string, token = officeA.accessToken) {
  return request(app!.getHttpServer())
    .get(`/insurer-directory?lineCode=${encodeURIComponent(code)}&pageSize=200`)
    .set(bearer(token));
}

function searchDirectory(term: string, token = officeA.accessToken) {
  return request(app!.getHttpServer())
    .get(`/insurer-directory?search=${encodeURIComponent(term)}`)
    .set(bearer(token));
}

beforeAll(async () => {
  await removeFixtures();
  app = await createTestApp();
  officeA = await makeUser(`dir-a-${tag}`, 'SALES_RELATIONSHIP_OFFICER');
  noDirectory = await makeUser(`dir-none-${tag}`, 'COMPLIANCE_OFFICER');

  // Office A registers the company, with office-scoped values that must never surface.
  const motor = await rawPrisma.insuranceLine.findFirstOrThrow({
    where: { code: 'MOTOR_COMPREHENSIVE' },
  });
  const travel = await rawPrisma.insuranceLine.findFirstOrThrow({
    where: { code: 'TRAVEL' },
  });
  const insurerA = await prisma.insurer.create({
    data: {
      legalName: SHARED_EN,
      legalNameAr: SHARED_AR,
      structure: 'TAKAFUL',
      companyPhone: '+962 6 500 7000',
      companyEmail: 'contact@yarmouk.test',
      // Office-scoped, all of it. Planted so a leak has something recognisable to find.
      creditTermsDays: 45,
      financialStrengthRating: 'A-(office-A-only)',
      // MODULE 0-ب ITEM (e) — `Insurer_rating_carries_its_date` refuses a rating with no date, in
      // both directions. A direct Prisma write meets the CHECK itself; the readable message is for
      // the API path.
      financialStrengthRatingAsOf: new Date('2026-01-15T00:00:00.000Z'),
      rfqContactName: 'Office A Private Contact',
      claimsContactEmail: 'office-a-claims@yarmouk.test',
    },
  });
  await prisma.insurerOfferedLine.create({
    data: { insurerId: insurerA.id, insuranceLineId: motor.id },
  });

  // --- Office B, stood up as the OWNER. Registering the SAME company under a different
  // --- spelling that canonicalises to the same key, with its own contact gaps and its own
  // --- extra line, so the aggregation rules have something to resolve.
  await rawPrisma.organization.create({
    data: {
      id: ORG_B_ID,
      legalName: 'Directory Office B',
      legalNameAr: 'مكتب الدليل ب',
      subdomain: `directory-office-b-${tag}`,
      // Brokerage office, not an insurance company. `OrganizationType` carries NO default:
      // neither kind is a safe fallback for the other, so every creator states which it is.
      type: 'BROKERAGE_OFFICE',
      // Required for a brokerage office by the `Organization_broker_kind_matches_type`
      // CHECK. The compiler cannot ask for it — a nullable column is optional in
      // Prisma's CreateInput — so the database is what refuses its absence.
      brokerKind: 'CORPORATE',
    },
  });
  const insurerB = await rawPrisma.insurer.create({
    data: {
      organizationId: ORG_B_ID,
      legalName: SHARED_EN_B,
      legalNameAr: SHARED_AR,
      // The same key from a different spelling — extra spaces, a hyphen, lower case. Not
      // written: the generated column derives it from `legalName`, which is the property
      // under test. The office-B row existing at all is what proves the two spellings merge.
      structure: 'TAKAFUL',
      // No phone: office A's fills the gap. A website office A lacks: B's fills that one.
      companyEmail: 'b-side@yarmouk.test',
      companyWebsite: 'yarmouk.test',
      creditTermsDays: 90,
      financialStrengthRating: 'BBB(office-B-only)',
      // MODULE 0-ب ITEM (e) — `Insurer_rating_carries_its_date` refuses a rating with no date, in
      // both directions. A direct Prisma write meets the CHECK itself; the readable message is for
      // the API path.
      financialStrengthRatingAsOf: new Date('2026-01-15T00:00:00.000Z'),
      rfqContactName: 'Office B Private Contact',
    },
  });
  await rawPrisma.insurerOfferedLine.create({
    data: {
      organizationId: ORG_B_ID,
      insurerId: insurerB.id,
      insuranceLineId: travel.id,
    },
  });

  // --- Two more companies in office A, so the LINE filter has something to leave out. A
  // --- filter proven only by what it returns is not proven: "return everything" passes.
  const marine = await rawPrisma.insuranceLine.findFirstOrThrow({
    where: { code: 'MARINE_CARGO' },
  });
  const marineOnly = await prisma.insurer.create({
    data: {
      legalName: OTHER_LINE_COMPANY,
      legalNameAr: `${FIXTURE_PREFIX} البحرية فقط`,
      structure: 'CONVENTIONAL',
      companyEmail: 'marine-only@example.test',
    },
  });
  await prisma.insurerOfferedLine.create({
    data: { insurerId: marineOnly.id, insuranceLineId: marine.id },
  });

  // The office's OWN line type, for cover the catalogue names differently. Created through
  // the repository shape the service uses, canonical keys and all, so the row is the one the
  // application would have written.
  const officeLine = await prisma.officeInsuranceLine.create({
    data: {
      nameEn: LOCAL_LINE_NAME_EN,
      nameAr: LOCAL_LINE_NAME_AR,
      canonicalEn: canonicalOf(LOCAL_LINE_NAME_EN),
      canonicalAr: canonicalOf(LOCAL_LINE_NAME_AR),
      category: 'GENERAL',
      createdByUserId: officeA.userId,
    },
  });
  const localOnly = await prisma.insurer.create({
    data: {
      legalName: LOCAL_LINE_COMPANY,
      legalNameAr: `${FIXTURE_PREFIX} خط محلي فقط`,
      structure: 'CONVENTIONAL',
      companyEmail: 'local-line@example.test',
    },
  });
  await prisma.insurerOfferedLine.create({
    data: {
      insurerId: localOnly.id,
      officeInsuranceLineId: officeLine.id,
    },
  });
}, 600_000);

afterAll(async () => {
  await removeFixtures();
  await app?.close();
  app = null;
});

/*
 * 🔴 FIRST, BECAUSE EVERY REFUSAL BELOW IT DEPENDS ON IT — added 2026-11-11.
 *
 * `asAppRole` exists in this file precisely because the suite's own client is not the role the API
 * uses. But nothing asserted that the connection it opens IS that role: `APP_DB_URL` falls back to
 * a literal when `APP_DATABASE_URL` is unset, and a variable pointing at the table OWNER would
 * leave every assertion here green while proving nothing — Postgres exempts a table's owner from
 * its own policies.
 *
 * MEASURED 2026-11-11: on db-test the suite's own role `ibms` is `rolsuper = t, rolbypassrls = t`,
 * and on dev the same name is `f, f`. A superuser bypasses RLS entirely, even under FORCE ROW
 * LEVEL SECURITY. The question is which role this connection actually is, so it is asked of
 * `current_user`.
 *
 * Rule 12: assert the PRESENCE of what the proof needs, never the absence of what it fears.
 */
describe('the connection these assertions travel on is not exempt', () => {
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
      `this spec is connected as ${who[0].u}, which is a SUPERUSER — RLS does not apply to it, so "nothing office-scoped reaches a caller" would pass with every policy dropped`,
    ).toBe(false);
    expect(
      who[0].b,
      `this spec is connected as ${who[0].u}, which holds BYPASSRLS`,
    ).toBe(false);
    expect(
      Number(who[0].owned),
      `${who[0].u} owns tables in \`public\`, and a table's owner is exempt from its own policies unless the table is FORCED`,
    ).toBe(0);
  }, 120_000);
});

describe('the view exposes exactly the allow-list', () => {
  it('has these columns and no others', async () => {
    // THE guard. The app role can read this view, so any column on it is readable by
    // anything that can run a query — the service's mapping is a second line of defence,
    // not the boundary. Enumerated from `information_schema` rather than from a list in
    // this file, so it describes the database and not somebody's intention.
    const columns = await rawPrisma.$queryRawUnsafe<{ column_name: string }[]>(
      `SELECT column_name FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'InsurerDirectory'
        ORDER BY column_name`,
    );
    expect(
      columns.map((c) => c.column_name).sort(),
      'a column added to the directory view is readable by every office — add it to INSURER_DIRECTORY_COLUMNS only if it is genuinely public company data',
    ).toEqual([...INSURER_DIRECTORY_COLUMNS].sort());
  }, 120_000);

  it('is not writable, so the directory cannot be edited into a channel', async () => {
    // An aggregating view is not auto-updatable in Postgres. Asserted because the default
    // privileges in this database grant INSERT/UPDATE/DELETE on new relations, so "the
    // grant says SELECT only" is not by itself the whole reason.
    //
    // ## THIS TEST PASSES FOR AN INCIDENTAL REASON, AND THAT IS WHY IT MUST NOT BE DELETED
    //
    // Read-only here is a property of the view's SHAPE, not something anybody designed. A
    // materialized view would keep it by accident again; a real `Company` table — the
    // successor IMPROVEMENTS.md § 1.21 contemplates — would lose it SILENTLY, on the exact
    // day somebody is thinking about query plans rather than tenancy.
    //
    // So this assertion follows the directory to whatever replaces it, and the replacement
    // re-establishes the guarantee EXPLICITLY. A test that passes for an incidental reason
    // keeps passing right up until the moment it should have failed.
    await expect(
      asAppRole(null, `DELETE FROM "InsurerDirectory"`),
    ).rejects.toThrow(/cannot delete from view|not automatically updatable/i);
  }, 120_000);

  it('returns entries to the app role that cannot see the underlying rows', async () => {
    // The mechanism, measured. With no office context RLS leaves `Insurer` empty for this
    // role — and the same role, in the same transaction, reads the whole directory.
    const rows = await asAppRole<{ n: bigint }>(
      null,
      `SELECT count(*)::bigint AS n FROM "Insurer"`,
    );
    expect(Number(rows[0].n)).toBe(0);
    const entries = await asAppRole<{ n: bigint }>(
      null,
      `SELECT count(*)::bigint AS n FROM "InsurerDirectory"`,
    );
    expect(Number(entries[0].n)).toBeGreaterThan(0);
  }, 120_000);
});

describe('nothing office-scoped reaches a caller', () => {
  it('never returns a credit term, a rating, a relationship contact or an office id', async () => {
    const response = await searchDirectory(SHARED_EN).expect(200);
    const body = JSON.stringify(response.body);

    // DISTINCTIVE planted values, each from a column that must not cross, searched in the
    // WHOLE serialised body so a leak through an unexpected key is caught too.
    //
    // ## Why there are no numeric sentinels here, so nobody re-adds them
    //
    // `creditTermsDays` is 45 and 90, and "45" turns up in phone numbers and page totals —
    // scanning a serialised body for it fails for reasons that are not leaks, and a test
    // that cries wolf is a test somebody deletes.
    //
    // It is also not the load-bearing check for a numeric column, and never was. A number
    // can only reach this response by being ON THE VIEW, and the `information_schema`
    // allow-list above catches it there under ANY name — including aliased to something
    // innocent, because that list is POSITIVE: an unexpected column fails as an unknown
    // name, so the rename case needs no line written for it. This body scan earns its place
    // for string values only, where an unmistakable sentinel cannot collide with real
    // content.
    for (const planted of [
      'A-(office-A-only)',
      'BBB(office-B-only)',
      'Office A Private Contact',
      'Office B Private Contact',
      'office-a-claims@yarmouk.test',
      ORG_B_ID,
    ]) {
      expect(
        body,
        `${planted} must not appear in a directory response`,
      ).not.toContain(planted);
    }

    // And no office-scoped FIELD, by name — what catches a numeric or boolean leak that a
    // value scan cannot tell from a coincidence.
    for (const field of [
      'creditTermsDays',
      'financialStrengthRating',
      'rfqContact',
      'claimsContact',
      'underwriterContact',
      'isActive',
      'organizationId',
      'insurerMasterId',
    ]) {
      expect(
        body,
        `${field} must not be a key in a directory response`,
      ).not.toContain(field);
    }
  }, 300_000);

  it('gives every entry exactly the allow-listed keys', async () => {
    const response = await searchDirectory(SHARED_EN).expect(200);
    const page = response.body as DirectoryPage;
    expect(page.items.length).toBeGreaterThan(0);
    for (const entry of page.items) {
      expect(Object.keys(entry).sort()).toEqual(
        [...INSURER_DIRECTORY_COLUMNS].sort(),
      );
    }
  }, 300_000);

  it('is gated on its own permission, which insurer.read does not imply', async () => {
    // Compliance holds `insurer.read` — its own office's panel — and deliberately not the
    // directory: the two answer opposite questions, and one code for both would mean an
    // office could not be given the market without also being given its own panel.
    await searchDirectory(SHARED_EN, noDirectory.accessToken).expect(403);
  }, 300_000);
});

describe('one entry per company', () => {
  it('merges two offices under one normalised name, unions their lines, fills contact gaps', async () => {
    const response = await searchDirectory(SHARED_EN).expect(200);
    const page = response.body as DirectoryPage;
    const entries = page.items.filter((e) => e.name?.includes('Yarmouk'));

    // ONE entry, though two offices registered it under different spellings.
    expect(entries).toHaveLength(1);
    const entry = entries[0];
    expect(entry.directoryKey).toBe(canonicalOf(SHARED_EN));

    // First non-null, earliest registration first — so office A's name and phone win,
    // and office B fills the website office A never supplied.
    expect(entry.name).toBe(SHARED_EN);
    expect(entry.companyPhone).toBe('+962 6 500 7000');
    expect(entry.companyEmail).toBe('contact@yarmouk.test');
    expect(entry.companyWebsite).toBe('yarmouk.test');
    expect(entry.structure).toBe('TAKAFUL');

    // The UNION of what both offices say the company writes, with no hint of which said
    // what.
    expect(entry.lines.map((l) => l.code).sort()).toEqual([
      'MOTOR_COMPREHENSIVE',
      'TRAVEL',
    ]);
  }, 300_000);

  it('finds a company by its ARABIC name too', async () => {
    const response = await searchDirectory('شركة اليرموك').expect(200);
    const page = response.body as DirectoryPage;
    expect(page.items.map((e) => e.nameAr)).toContain(SHARED_AR);
  }, 300_000);

  it('returns the standard page envelope', async () => {
    const response = await request(app!.getHttpServer())
      .get('/insurer-directory?pageSize=5')
      .set(bearer(officeA.accessToken))
      .expect(200);
    const page = response.body as DirectoryPage;
    expect(page.items).toHaveLength(5);
    expect(page).toMatchObject({ page: 0, pageSize: 5 });
    // `count(*)` is a bigint in Postgres; a total that reached the wire as one would
    // throw on serialisation rather than arriving as a number.
    expect(typeof page.total).toBe('number');
    expect(page.total).toBeGreaterThan(5);
  }, 300_000);
});

describe('presence depends on registration, not on anyone still dealing with them', () => {
  it('keeps a company whose ONLY office has deactivated it', async () => {
    // The rule, and the reasoning: a company vanishing once the last office stopped
    // dealing with it would be a weakened form of exactly the disclosure the boundary
    // forbids — the disappearance itself is a signal about other offices' behaviour.
    const name = `${FIXTURE_PREFIX} Retired Everywhere ${tag}`;
    const insurer = await prisma.insurer.create({
      data: {
        legalName: name,
        legalNameAr: `${FIXTURE_PREFIX} متروك تماما ${tag}`,
        structure: 'CONVENTIONAL',
        companyPhone: '+962 6 500 8000',
        companyEmail: 'still-listed@example.test',
        isActive: false,
      },
    });
    expect(insurer.isActive).toBe(false);

    const response = await searchDirectory('Retired Everywhere').expect(200);
    const page = response.body as DirectoryPage;
    expect(page.items.map((e) => e.name)).toContain(name);
    // And the entry says nothing about the deactivation — `isActive` is an office-scoped
    // fact and is not in the allow-list at all.
    expect(JSON.stringify(page.items)).not.toContain('isActive');
  }, 300_000);

  it('lists a company with no lines recorded rather than hiding it', async () => {
    // An office often registers a company before it knows the product list. A directory
    // that dropped those would be least useful for exactly the newest entries.
    const name = `${FIXTURE_PREFIX} No Lines Yet ${tag}`;
    await prisma.insurer.create({
      data: {
        legalName: name,
        legalNameAr: `${FIXTURE_PREFIX} بلا خطوط ${tag}`,
        structure: 'CONVENTIONAL',
        companyPhone: '+962 6 500 9000',
        companyEmail: 'no-lines@example.test',
      },
    });

    const response = await searchDirectory('No Lines Yet').expect(200);
    const entry = (response.body as DirectoryPage).items.find(
      (e) => e.name === name,
    );
    expect(entry).toBeDefined();
    expect(entry!.lines).toEqual([]);
  }, 300_000);
});

/**
 * Filtering by LINE — the question the directory exists to answer.
 *
 * It shipped searchable by company name only, which answers "is this company on the
 * platform" and never "who writes this cover". These tests are written around the failure
 * mode that matters most for a lead list: not a wrong row returned, but a company SILENTLY
 * MISSING — because an empty page looks like an answer, and an office that reads "nobody
 * writes engineering cover" stops looking.
 */
describe('filtering the directory by insurance line', () => {
  it('returns the companies that write the line and leaves out the ones that do not', async () => {
    const response = await filterByLine('MOTOR_COMPREHENSIVE').expect(200);
    const page = response.body as DirectoryPage;
    const names = page.items.map((e) => e.name);

    // The shared company: office A recorded motor against it.
    expect(names).toContain(SHARED_EN);

    // EVERY entry carries the line, which is the assertion that cannot pass vacuously.
    // Planting a neutered predicate proved why it is written this way: with no filter the
    // page fills with 200 unrelated companies and the fixture rows fall off it entirely, so
    // a bare `not.toContain(...)` went GREEN on a filter that filtered nothing. An
    // exclusion assertion cannot tell "correctly excluded" from "never on the page".
    expect(page.items.length).toBeGreaterThan(0);
    const withoutTheLine = page.items.filter(
      (e) => !e.lines.some((l) => l.code === 'MOTOR_COMPREHENSIVE'),
    );
    expect(
      withoutTheLine.map((e) => e.name),
      'every entry the line filter returns must record that line',
    ).toEqual([]);

    // And the named exclusions, kept because they are the two cases the fixtures exist for:
    // a company on a different catalogue line, and one on an office-invented line.
    expect(names).not.toContain(OTHER_LINE_COMPANY);
    expect(names).not.toContain(LOCAL_LINE_COMPANY);
  }, 300_000);

  it('reaches a line only ANOTHER office recorded', async () => {
    // Travel was registered by office B and by nobody else. Office A asking "who writes
    // travel" gets the company — which is the entire purpose of a cross-office directory,
    // and the property a per-office filter could not have.
    const response = await filterByLine('TRAVEL').expect(200);
    const entry = (response.body as DirectoryPage).items.find(
      (e) => e.name === SHARED_EN,
    );
    expect(entry).toBeDefined();
    // Still nothing about WHICH office recorded it: the response is the same allow-list.
    expect(Object.keys(entry!).sort()).toEqual(
      [...INSURER_DIRECTORY_COLUMNS].sort(),
    );
  }, 300_000);

  it('REFUSES a code the catalogue does not have, rather than answering with an empty page', async () => {
    // The most dangerous shape of the hiding risk: `[]` is indistinguishable from "nobody
    // writes this", so a retired or mistyped code must be refused and NAMED.
    const response = await request(app!.getHttpServer())
      .get('/insurer-directory?lineCode=MOTOR_COMPREHENSIVE_TYPO')
      .set(bearer(officeA.accessToken))
      .expect(422);
    const body = response.body as { message: string };
    expect(body.message).toContain('MOTOR_COMPREHENSIVE_TYPO');
    expect(body.message).toContain('/insurance-lines');
  }, 300_000);

  it('rejects a line NAME where a code belongs', async () => {
    // A name is not a filter axis, and the 400 comes from the DTO before any lookup — a
    // 200-character search phrase must not reach the database as a candidate code.
    const response = await request(app!.getHttpServer())
      .get('/insurer-directory?lineCode=Motor%20Comprehensive')
      .set(bearer(officeA.accessToken))
      .expect(400);
    expect(JSON.stringify(response.body)).toContain('MOTOR_COMPREHENSIVE');
  }, 300_000);

  it('counts the FILTERED set, so the total never describes a page the caller cannot reach', async () => {
    // The page and the count run the same predicate. If they ever stop doing so this is
    // the test that notices: an unfiltered count beside a filtered page would show up here
    // as a total larger than the set.
    const all = await filterByLine('MARINE_CARGO').expect(200);
    const allPage = all.body as DirectoryPage;
    expect(allPage.items.map((e) => e.name)).toContain(OTHER_LINE_COMPANY);

    const paged = await request(app!.getHttpServer())
      .get('/insurer-directory?lineCode=MARINE_CARGO&pageSize=1')
      .set(bearer(officeA.accessToken))
      .expect(200);
    const onePage = paged.body as DirectoryPage;
    expect(onePage.items).toHaveLength(1);
    expect(onePage.total).toBe(allPage.total);
    expect(onePage.total).toBe(allPage.items.length);
  }, 300_000);

  it('combines with the name search as AND, not OR', async () => {
    // A company that matches the name and not the line must not come back. An OR here
    // would make the line filter decorative while looking like it worked.
    const both = await request(app!.getHttpServer())
      .get(
        `/insurer-directory?lineCode=MARINE_CARGO&search=${encodeURIComponent('Local Line Only')}`,
      )
      .set(bearer(officeA.accessToken))
      .expect(200);
    const page = both.body as DirectoryPage;
    expect(page.items).toEqual([]);
    expect(page.total).toBe(0);
  }, 300_000);

  it('cannot reach a company recorded only against an office-invented line type, and the unfiltered list still shows it', async () => {
    // The filter's honest boundary, asserted rather than left to be discovered. An office
    // that invented "Ride-Hailing Fleet Cover" for motor cover has described its panel in
    // private vocabulary; `canonical_name_key` folds orthography, never meaning, so no code
    // reaches it. Documented here because the remedy is the line screen refusing the
    // duplicate — never the directory guessing at synonyms.
    for (const code of ['MOTOR_COMPREHENSIVE', 'MOTOR_TPL_COMPULSORY']) {
      const filtered = await filterByLine(code).expect(200);
      expect(
        (filtered.body as DirectoryPage).items.map((e) => e.name),
      ).not.toContain(LOCAL_LINE_COMPANY);
    }

    // But it is NOT hidden from the directory — only from the code filter. The entry is
    // there, carrying the office's own line name with a null code, which is what tells a
    // reader the company writes something the catalogue does not name the same way.
    const unfiltered = await searchDirectory('Local Line Only').expect(200);
    const entry = (unfiltered.body as DirectoryPage).items.find(
      (e) => e.name === LOCAL_LINE_COMPANY,
    );
    expect(entry).toBeDefined();
    expect(entry!.lines).toEqual([
      { code: null, nameEn: LOCAL_LINE_NAME_EN, nameAr: LOCAL_LINE_NAME_AR },
    ]);
  }, 300_000);

  it('is gated on the same permission as the rest of the directory', async () => {
    // A filter is not a second endpoint, but it is a new query string, and a guard read
    // from the route rather than the handler is exactly where that distinction gets lost.
    await filterByLine('MOTOR_COMPREHENSIVE', noDirectory.accessToken).expect(
      403,
    );
  }, 300_000);
});
