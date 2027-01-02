import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';

import { createTestApp } from './utils/test-app';
import { createUserInOrganization, bearerHeader } from './utils/provider-user';
import { TEST_ORGANIZATION_ID, rawPrisma } from './tenant-prisma';
import {
  brokerageOfficeCount,
  removeSecondOffice,
  standUpSecondOffice,
} from './utils/second-office';

/**
 * `GET /customers/:id/file` AND `GET /opportunities/:id/file` — owner decisions 182 and 183,
 * owner message 65 §5: *«cross-office: a customer file never counts or lists another office's
 * records.»*
 *
 * ## WHAT ONLY THIS SPEC CAN PROVE
 *
 * `customer-file.config.spec.ts` (15 tests) proves the journey arithmetic, the next-step rule and
 * that every permission code these maps name exists in the seed. `record-file.spec.ts`
 * (13 Playwright tests) proves what the screen does with a payload.
 *
 * ⟶ Neither can prove the thing a real database is needed for: that a file about ONE named
 *   customer never counts another office's records. ⚠️ And a COUNT is the shape that leaks
 *   quietly — another office's opportunity in a tab's number looks like a slightly larger number,
 *   not like somebody else's data.
 *
 * ## 🔴 IT BUILDS BOTH OFFICES, AND THE FIRST VERSION REFUSED TO RUN INSTEAD
 *
 * That version SAMPLED the two oldest `BROKERAGE_OFFICE` rows and threw when it found fewer than
 * two, on the stated grounds that «reporting green would be worse than failing». The refusal was
 * right and the premise was wrong: **db-test holds ONE brokerage office**, so CI step 29 failed on
 * the spec's own guard rather than on the product — and every assertion below was skipped behind
 * `if (!customerId) return`, which is the same vacuity in a quieter costume.
 *
 * ⟶ So it STANDS UP its own second office, which is this repository's house pattern
 *   (`tenant-isolation.e2e-spec.ts`) and the only honest one: a cross-office test that depends on
 *   a database having two tenants is a test that reports whatever the fixture happens to contain.
 *
 * ⚠️ WRITTEN AS THE OWNER, with `organizationId` SPELLED OUT on every row. The column's default is
 *   `dbgenerated()`, which reads `app.current_org_id`; the owner connection sets no tenant
 *   context, so a row written without it lands nowhere useful.
 */
/*
 * ⚠️ A CONSTANT, NEVER TIMESTAMPED — `removeSecondOffice` in `beforeAll` is what sweeps a leftover
 * from a crashed run, and it can only sweep an id it knows. A timestamped office is one nothing
 * will ever clean up, which breaks `createTestApp` for every spec that follows.
 */
const ORG_B_ID = 'record-file-e2e-office-b';
/* The ROWS may be unique per run: db-test is cumulative and `registrationNumber` is not. */
const SUFFIX = `${Date.now()}`;

describe('a record file is scoped to its own office', () => {
  let app: INestApplication<App>;
  let reader: { accessToken: string; userId: string; organizationId: string };
  /** The reader's OWN customer, owned BY the reader — so the file is reachable at all. */
  let customerId = '';
  /** The reader's own opportunity on that customer. */
  let opportunityId = '';
  /** Office B's, which must never be reachable or counted. */
  let foreignCustomerId = '';
  let foreignOpportunityId = '';
  /** Office A's planted chain, removed BY ID in `afterAll`. */
  let plantedA: {
    customerId: string;
    riskProfileId: string;
    programId: string;
    opportunityId: string;
  } | null = null;

  beforeAll(async () => {
    /*
     * ⚠️ THE SWEEP COMES FIRST, BEFORE `createTestApp()`. That call refuses to boot while two
     * Organizations exist, so with the order the other way round the guard fires before this
     * self-heal can run and a crashed previous run leaves the suite unable to recover.
     */
    await removeSecondOffice(ORG_B_ID);

    app = await createTestApp();

    /*
     * ⚠️ THE SEEDED ROLE, LOOKED UP — ⛔ never `ensureRole`, which upserts a role with NO
     * grants. A reader holding no codes 403s on both routes, and the spec would then be asserting
     * that an ungranted user cannot read a file: true, and not what it is for. This role holds
     * `customer.360-view.read` and `opportunity.read` in the seeded catalogue, which is what the
     * two routes under test are gated on.
     */
    const role = await rawPrisma.role.findFirstOrThrow({
      where: {
        organizationId: TEST_ORGANIZATION_ID,
        name: 'SALES_RELATIONSHIP_OFFICER',
        status: 'ACTIVE',
      },
      select: { id: true },
    });
    reader = await createUserInOrganization(app, {
      organizationId: TEST_ORGANIZATION_ID,
      roleId: role.id,
      label: 'record-file',
    });

    /*
     * THE READER'S OWN FILE. `ownerUserId` is the READER'S, because `rbac-visibility.util.ts`
     * gates a commercial file on exactly that — a customer owned by somebody else would 404 for a
     * reader without an all-owners code, and the shape assertions would then prove nothing about
     * scoping. ⚠️ It is the USER id and never the Employee id, which is the recorded trap owner
     * decision 183 ruling 1 turns on.
     */
    const own = await rawPrisma.customer.create({
      data: {
        organizationId: TEST_ORGANIZATION_ID,
        customerType: 'CORPORATE',
        legalName: `Record File Own Customer ${SUFFIX}`,
        registrationNumber: `RF-A-${SUFFIX}`,
        registeredAddress: 'عمّان، الأردن',
        natureOfBusiness: 'تجارة عامة',
        languagePreference: 'AR',
        ownerUserId: reader.userId,
      },
    });
    customerId = own.id;

    const riskProfileA = await rawPrisma.riskProfile.create({
      data: {
        organizationId: TEST_ORGANIZATION_ID,
        customerId: own.id,
        siteLabel: `Record File A head office ${SUFFIX}`,
      },
    });
    const programA = await rawPrisma.insuranceProgram.create({
      data: {
        organizationId: TEST_ORGANIZATION_ID,
        riskProfileId: riskProfileA.id,
      },
    });
    const oppA = await rawPrisma.opportunity.create({
      data: {
        organizationId: TEST_ORGANIZATION_ID,
        customerId: own.id,
        insuranceProgramId: programA.id,
      },
    });
    opportunityId = oppA.id;
    plantedA = {
      customerId: own.id,
      riskProfileId: riskProfileA.id,
      programId: programA.id,
      opportunityId: oppA.id,
    };

    /*
     * --- ONLY NOW THE SECOND OFFICE, and it comes down again in `afterAll`.
     *
     * 🔴 db-test MUST HOLD EXACTLY ONE Organization: `createTestApp()` refuses to boot while two
     * exist and signup refuses to guess which office an account belongs to. Leaving this one
     * behind failed **154 tests across a dozen unrelated files** on CI's fourth reading of this
     * branch. `second-office.ts` carries the protocol and the measurement.
     */
    await standUpSecondOffice(ORG_B_ID, 'Record File');

    const ownerB = await rawPrisma.user.create({
      data: {
        organizationId: ORG_B_ID,
        fullName: 'Record File B Officer',
        email: `record-file-b-${SUFFIX}@example.test`,
        passwordHash: 'not-a-login-account',
      },
    });
    const foreign = await rawPrisma.customer.create({
      data: {
        organizationId: ORG_B_ID,
        customerType: 'CORPORATE',
        legalName: `Record File Foreign Customer ${SUFFIX}`,
        registrationNumber: `RF-B-${SUFFIX}`,
        registeredAddress: 'إربد، الأردن',
        natureOfBusiness: 'تجارة عامة',
        languagePreference: 'AR',
        ownerUserId: ownerB.id,
      },
    });
    foreignCustomerId = foreign.id;

    /*
     * AND A FOREIGN OPPORTUNITY ON A FOREIGN CUSTOMER, which is what makes the count bound below
     * mean anything: if office B held no opportunity, an UNSCOPED read would produce the same
     * figure as a scoped one and the assertion would pass on a defect.
     */
    const riskProfileB = await rawPrisma.riskProfile.create({
      data: {
        organizationId: ORG_B_ID,
        customerId: foreign.id,
        siteLabel: `Record File B head office ${SUFFIX}`,
      },
    });
    const programB = await rawPrisma.insuranceProgram.create({
      data: { organizationId: ORG_B_ID, riskProfileId: riskProfileB.id },
    });
    const oppB = await rawPrisma.opportunity.create({
      data: {
        organizationId: ORG_B_ID,
        customerId: foreign.id,
        insuranceProgramId: programB.id,
      },
    });
    foreignOpportunityId = oppB.id;
  });

  afterAll(async () => {
    await app?.close();
    /*
     * ⛔ OFFICE B COMES DOWN, OR EVERY LATER SPEC FILE PAYS FOR IT. And office A's planted chain
     * goes BY ID, never by a filter: office A is the DEFAULT organization and a sweep there would
     * delete rows this spec did not write.
     */
    if (plantedA) {
      await rawPrisma.opportunity.deleteMany({
        where: { id: plantedA.opportunityId },
      });
      await rawPrisma.insuranceProgram.deleteMany({
        where: { id: plantedA.programId },
      });
      await rawPrisma.riskProfile.deleteMany({
        where: { id: plantedA.riskProfileId },
      });
      await rawPrisma.customer.deleteMany({
        where: { id: plantedA.customerId },
      });
    }
    await removeSecondOffice(ORG_B_ID);
  }, 120_000);

  it('⚠️ non-vacuity: both offices really hold what this spec probes for', () => {
    /*
     * Without this every assertion below could pass against a `beforeAll` that silently created
     * nothing — which is exactly how the FIRST version of this spec reported green on cases it
     * had skipped. ⛔ Four ids, each named.
     */
    expect(customerId, 'the reader has no customer').not.toBe('');
    expect(opportunityId, 'the reader has no opportunity').not.toBe('');
    expect(foreignCustomerId, 'office B has no customer').not.toBe('');
    expect(foreignOpportunityId, 'office B has no opportunity').not.toBe('');
  });

  it("🔴 another office's customer is a 404, not an empty file", async () => {
    /*
     * ⛔ 404 AND NOT AN EMPTY FILE, which is the service's own stated choice. The read is
     * tenant-scoped so the row is already invisible — and answering with empty tabs would tell a
     * reader the customer EXISTS and has nothing, which is a different and false fact, and a way
     * to confirm that an id belongs to somebody.
     */
    await request(app.getHttpServer())
      .get(`/customers/${foreignCustomerId}/file`)
      .set(...bearerHeader(reader.accessToken))
      .expect(404);
  });

  it("a file in the reader's own office answers with its four parts", async () => {
    const res = await request(app.getHttpServer())
      .get(`/customers/${customerId}/file`)
      .set(...bearerHeader(reader.accessToken))
      .expect(200);

    const body = res.body as Record<string, unknown>;
    // The EXACT key set — the shape that catches a field ADDED without an argument.
    expect(Object.keys(body).sort()).toEqual([
      'journey',
      'nextStep',
      'ownerName',
      'tabs',
    ]);

    /* «الموظف المسؤول» (decision 183 ruling 1) — BY NAME, and ⛔ never an id. */
    expect(
      body.ownerName,
      'the file does not name the responsible employee',
    ).toBeTruthy();
    expect(body.ownerName).not.toBe(reader.userId);

    /* The journey is always her stages, in her order (decision 182 ruling 4). */
    const journey = body.journey as {
      stage: string;
      state: string;
      href: string | null;
    }[];
    /*
     * 🔴 OWNER DECISION 204 RULING 4 — the chain starts at «عميل محتمل», amending 182/4.
     * ⛔ The five behind it are unchanged, which is what this list is here to hold: an
     * amendment that reordered them would be a new ruling wearing an amendment's clothes.
     */
    expect(journey.map((s) => s.stage)).toEqual([
      'lead',
      'customer',
      'needs_assessment',
      'opportunity',
      'rfq',
      'quotations',
      'comparison',
      // The customer's own decision, between the comparison and the policy (the ledger of requests).
      'recommendation',
      'decision',
      /*
       * 🔴 WALK FINDING M19 ADDED THREE, AND THE SEVEN ABOVE DID NOT MOVE — which is what
       * this list is here to hold. The chain used to END at the comparison, so a customer who
       * already holds a policy opened a file whose last stage sat `current` for ever; the half
       * the office is actually paid for was not on the bar at all.
       *
       * ⛔ APPENDED, NEVER REORDERED: decision 204 ruling 4 amended the chain BACKWARD to the
       * lead and said nothing about its end, so extending it forward is the same kind of
       * amendment — and an amendment that shuffled the first seven would be a new ruling
       * wearing an amendment's clothes.
       */
      'policy',
      'claim',
      'renewal',
    ]);
    /*
     * ⚠️ AND THIS CUSTOMER WAS CREATED DIRECTLY BY THE FIXTURE, so its lead stage is
     * SKIPPED rather than `todo`: `todo` would make «find the lead» its next step, which is the
     * one step a directly created customer can never take.
     */
    expect(journey.find((s) => s.stage === 'lead')?.state).toBe('skipped');
    // ⛔ At most ONE current stage, or the bar has two «you are here» marks.
    expect(
      journey.filter((s) => s.state === 'current').length,
    ).toBeLessThanOrEqual(1);
    /*
     * 🔴 AND THE SKIPPED STAGE IS NOT GREEN, on real rows rather than in a pure function. This
     * customer has an OPPORTUNITY and no NEEDS ASSESSMENT, which is the ordinary shape owner
     * decision 182 ruling 4's bar must not lie about.
     */
    const byStage = Object.fromEntries(journey.map((s) => [s.stage, s.state]));
    expect(byStage.opportunity).toBe('done');
    expect(byStage.needs_assessment).not.toBe('done');

    /*
     * ⛔ AND NO TAB CARRIES A ROW. `record-file.repository.ts`'s rule: reading a claim or a
     * screening match is an `isSensitiveDataAccess` event, so a file that renders on every visit
     * must not pull records. A tab is a kind, a COUNT and an href.
     */
    for (const tab of body.tabs as Record<string, unknown>[]) {
      expect(Object.keys(tab).sort()).toEqual(['count', 'href', 'kind']);
      expect(typeof tab.count).toBe('number');
    }
  });

  it("🔴 every tab count is bounded by this office's own population", async () => {
    const res = await request(app.getHttpServer())
      .get(`/customers/${customerId}/file`)
      .set(...bearerHeader(reader.accessToken))
      .expect(200);

    const tabs = (res.body as { tabs: { kind: string; count: number }[] }).tabs;
    const opportunities = tabs.find((t) => t.kind === 'opportunities');
    expect(
      opportunities,
      'the opportunities tab is absent, so this role lost `opportunity.read` — the count ' +
        'comparison cannot run and the gating change is what needs reading',
    ).toBeDefined();

    /*
     * THE ISOLATION, MEASURED: the tab's number must equal what THIS customer actually has, read
     * directly. A read that had escaped its tenant scope would be strictly larger, because office
     * B holds an opportunity too — which the non-vacuity test above asserts.
     */
    const own = await rawPrisma.opportunity.count({ where: { customerId } });
    expect(own, 'the fixture customer has no opportunity').toBeGreaterThan(0);
    expect(
      opportunities?.count,
      'the tab counts more than this customer has — the read escaped its scope',
    ).toBe(own);
  });

  it('⛔ and an opportunity file refuses a caller with no session', async () => {
    // Ungated is not public; `GET /opportunities/:id/file` carries `opportunity.read` anyway.
    await request(app.getHttpServer())
      .get('/opportunities/does-not-exist/file')
      .expect(401);
  });

  it("the reader's own opportunity file answers, and names its owner", async () => {
    const res = await request(app.getHttpServer())
      .get(`/opportunities/${opportunityId}/file`)
      .set(...bearerHeader(reader.accessToken))
      .expect(200);
    const body = res.body as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual([
      'journey',
      'nextStep',
      'ownerName',
      'tabs',
    ]);
    /*
     * ⛔ `Opportunity` HAS NO OWNER COLUMN (owner message 65 §5's standing rule), so this name is
     * the CUSTOMER'S owner walked through the chain. A null here would mean that walk broke.
     */
    expect(body.ownerName).toBeTruthy();
  });

  it('⚠️ and db-test holds exactly TWO offices while this file runs', async () => {
    /*
     * The contract, asserted INSIDE the file that bends it. db-test must hold exactly one
     * Organization for `createTestApp` to boot and for signup to resolve an office; this spec
     * stands up a second for the length of its own run and takes it down in `afterAll`.
     *
     * ⟶ Two here means the fixture is what this spec thinks it is. ⛔ THREE would mean an earlier
     *   file leaked one, and the failure belongs to that file rather than to the next twelve that
     *   cannot provision a user.
     */
    expect(await brokerageOfficeCount()).toBe(2);
  });

  it("⛔ and another office's opportunity is a 404", async () => {
    const res = await request(app.getHttpServer())
      .get(`/opportunities/${foreignOpportunityId}/file`)
      .set(...bearerHeader(reader.accessToken));
    // ⚠️ 404 or 403 — 403 if this role lacks `opportunity.read` at all, which is also correct.
    // ⛔ What must never happen is a 200.
    expect([403, 404]).toContain(res.status);
  });
});
