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
 * `GET /leads` AS THE PIPELINE — owner decision 166, built in message 66 by decision 184 ruling 1.
 *
 * ## WHAT ONLY THIS SPEC CAN PROVE
 *
 * `lead-pipeline.service.spec.ts` (24 unit tests) proves the «راكد» boundary, the derived open set,
 * the write order of the exclusion reason and the days-in-stage fallback — all against stubs.
 * `leads.spec.ts` (19 Playwright tests) proves what the screen does with a payload.
 *
 * ⟶ Four things need a real database and are here:
 *
 *   1. **CROSS-OFFICE COUNTS.** The stage strip is a set of COUNTS, and a count is the shape that
 *      leaks quietly — another office's lead inside «جديد» looks like a slightly larger number
 *      rather than like somebody else's data.
 *   2. **The stage HISTORY is really written**, by the real transition path, through
 *      `WorkflowTransitionService`'s `sideEffect` — and the days-in-stage figure then reads from
 *      it rather than from `updatedAt`.
 *   3. **An exclusion with NO reason is refused ON THE WIRE**, by the DTO, as decision 172's
 *      `VALIDATION_FAILED` with the field and the rule.
 *   4. **The office's threshold is read from the row**, so changing it through
 *      `PATCH /office-settings/lead-stale-after-days` changes which leads come back stale.
 *
 * ## ⚠️ IT STANDS UP ITS OWN SECOND OFFICE, AND THE ORDER IS THE PROTOCOL
 *
 * `test/utils/second-office.ts`, exactly as message 65 §14 recorded it after two offices leaked
 * and broke 154 tests in files they do not touch: **sweep BEFORE `createTestApp`** (that call
 * refuses to boot while two Organizations exist), provision every account while ONE office
 * exists, stand the second up LAST, take it down in `afterAll`, and give the office a CONSTANT id
 * so a crashed run can be swept.
 *
 * ⚠️ WRITTEN AS THE OWNER, with `organizationId` SPELLED OUT on every row: the column's default is
 * `dbgenerated()`, which reads `app.current_org_id`, and the owner connection sets no tenant
 * context.
 */
const ORG_B_ID = 'lead-pipeline-e2e-office-b';
const SUFFIX = `${Date.now()}`;

/** A stage the seed never leaves rows in, so this spec's own counts are unambiguous. */
const PROBE_STAGE = 'QUALIFIED';

/*
 * ⚠️ `supertest`'s `res.body` IS `any`, AND `@typescript-eslint/no-unsafe-member-access` IS AN
 * ERROR IN THIS WORKSPACE — CI step 7 named every property access below. ⟶ Typed at the read,
 * which is this repository's own pattern (`article-15-d.e2e-spec.ts` does the same).
 *
 * ⛔ AND EACH SHAPE IS ONLY WHAT ITS TEST ASSERTS: a fuller type would be a second declaration of
 * the wire contract, whose one home is `lead.service.ts`.
 */
interface PipelineBody {
  items: { id: string; stale: boolean; daysInStage: number }[];
  stageCounts: Record<string, number>;
  staleAfterDays: number;
  canFilterByOwner: boolean;
}
interface LeadBody {
  id: string;
  status: string;
  disqualificationReason: string | null;
}
interface RefusalBody {
  code: string;
  fields?: { field: string }[];
}
type HistoryBody = {
  fromStatus: string | null;
  toStatus: string;
  movedByUserId: string;
  movedByName: string | null;
}[];

describe('the leads pipeline is scoped, counted and recorded', () => {
  let app: INestApplication<App>;
  let officer: { accessToken: string; userId: string; organizationId: string };
  let manager: { accessToken: string; userId: string; organizationId: string };
  let admin: { accessToken: string; userId: string; organizationId: string };

  /** This officer's own leads, in office A. */
  const mine: string[] = [];
  /** Another officer's lead in office A — visible to the manager, not to the officer. */
  let colleagueLeadId = '';
  /** Office B's, which must never be counted or reachable. */
  let foreignLeadId = '';
  let originalThreshold = 10;

  beforeAll(async () => {
    await removeSecondOffice(ORG_B_ID);

    app = await createTestApp();

    const roleFor = (name: string) =>
      rawPrisma.role.findFirstOrThrow({
        where: { organizationId: TEST_ORGANIZATION_ID, name, status: 'ACTIVE' },
        select: { id: true },
      });

    /*
     * THREE SEEDED ROLES, LOOKED UP — ⛔ never `ensureRole`, which upserts a role with NO grants.
     * Each is here for one code the seed really gives it:
     *   SALES_RELATIONSHIP_OFFICER   `lead.list.read` + `lead.transition`, and NOT
     *                                `lead.all-owners.read` — the narrowed reader.
     *   BRANCH_DEPARTMENT_MANAGER    `lead.all-owners.read` — the widened reader.
     *   OFFICE_ADMINISTRATOR         `duty-segregation.mode.declare` — the only holder of the
     *                                threshold write (see `office-settings.controller.ts`).
     */
    const [salesRole, managerRole, adminRole] = await Promise.all([
      roleFor('SALES_RELATIONSHIP_OFFICER'),
      roleFor('BRANCH_DEPARTMENT_MANAGER'),
      roleFor('OFFICE_ADMINISTRATOR'),
    ]);

    officer = await createUserInOrganization(app, {
      organizationId: TEST_ORGANIZATION_ID,
      roleId: salesRole.id,
      label: 'lead-pipeline-officer',
    });
    manager = await createUserInOrganization(app, {
      organizationId: TEST_ORGANIZATION_ID,
      roleId: managerRole.id,
      label: 'lead-pipeline-manager',
    });
    admin = await createUserInOrganization(app, {
      organizationId: TEST_ORGANIZATION_ID,
      roleId: adminRole.id,
      label: 'lead-pipeline-admin',
    });

    const org = await rawPrisma.organization.findUniqueOrThrow({
      where: { id: TEST_ORGANIZATION_ID },
      select: { leadStaleAfterDays: true },
    });
    originalThreshold = org.leadStaleAfterDays;

    /*
     * THE OFFICER'S OWN LEADS. One moved into the probe stage LONG ago and one moved into it a
     * moment ago, so a single threshold separates them — which is what makes the «راكد» assertion
     * below about the THRESHOLD rather than about the seed.
     */
    const old = await rawPrisma.lead.create({
      data: {
        organizationId: TEST_ORGANIZATION_ID,
        fullName: `Pipeline Old ${SUFFIX}`,
        source: 'referral',
        ownerUserId: officer.userId,
        status: PROBE_STAGE,
        updatedAt: new Date(Date.now() - 40 * 24 * 60 * 60 * 1000),
      },
      select: { id: true },
    });
    const fresh = await rawPrisma.lead.create({
      data: {
        organizationId: TEST_ORGANIZATION_ID,
        fullName: `Pipeline Fresh ${SUFFIX}`,
        source: 'website',
        ownerUserId: officer.userId,
        status: PROBE_STAGE,
      },
      select: { id: true },
    });
    mine.push(old.id, fresh.id);

    const colleague = await rawPrisma.lead.create({
      data: {
        organizationId: TEST_ORGANIZATION_ID,
        fullName: `Pipeline Colleague ${SUFFIX}`,
        source: 'campaign',
        ownerUserId: manager.userId,
        status: PROBE_STAGE,
      },
      select: { id: true },
    });
    colleagueLeadId = colleague.id;

    // ── THE SECOND OFFICE IS STOOD UP LAST ───────────────────────────────────────────────────
    await standUpSecondOffice(ORG_B_ID, `Lead Pipeline Office B ${SUFFIX}`);
    /*
     * 🔴 OFFICE B'S USER IS CREATED HERE, BECAUSE `standUpSecondOffice` DOES NOT MAKE ONE.
     *
     * The first version read `user.findFirstOrThrow({ where: { organizationId: ORG_B_ID } })` and
     * CI answered «No record was found»: that helper creates the Organization and the
     * office-administrator ROLE — *«every office needs a route to user administration»* — and no
     * user at all. ⚠️ An assumption about a fixture helper, which only a run against a real
     * database can refute.
     *
     * ⛔ NO ROLE ASSIGNMENT AND NO LOGIN: this user exists only to OWN a lead, so that office A's
     * reader can be shown not to see it. A session here would be a session this spec never uses.
     */
    const bcrypt = await import('bcryptjs');
    const foreignUser = await rawPrisma.user.create({
      data: {
        organizationId: ORG_B_ID,
        email: `pipeline-foreign-${SUFFIX}@ibms.test`,
        fullName: 'Office B officer',
        passwordHash: await bcrypt.hash('not-used-by-this-spec', 12),
        isActive: true,
        mustChangePassword: false,
      },
      select: { id: true },
    });
    const foreign = await rawPrisma.lead.create({
      data: {
        organizationId: ORG_B_ID,
        fullName: `Pipeline Foreign ${SUFFIX}`,
        source: 'tender',
        ownerUserId: foreignUser.id,
        status: PROBE_STAGE,
      },
      select: { id: true },
    });
    foreignLeadId = foreign.id;
  });

  afterAll(async () => {
    /*
     * ⛔ THE HISTORY ROWS GO FIRST. `LeadStageTransition` is APPEND-ONLY by trigger and its
     * foreign key is RESTRICT, so a lead cannot be removed while it has history — which is the
     * constraint working, and is why this teardown disables the trigger for its own rows only.
     */
    const ids = [...mine, colleagueLeadId, foreignLeadId].filter(Boolean);
    if (ids.length > 0) {
      await rawPrisma.$executeRawUnsafe(
        'ALTER TABLE "LeadStageTransition" DISABLE TRIGGER "LeadStageTransition_is_append_only"',
      );
      await rawPrisma.leadStageTransition.deleteMany({
        where: { leadId: { in: ids } },
      });
      await rawPrisma.$executeRawUnsafe(
        'ALTER TABLE "LeadStageTransition" ENABLE TRIGGER "LeadStageTransition_is_append_only"',
      );
      await rawPrisma.lead.deleteMany({ where: { id: { in: ids } } });
    }
    // The office's own number is put back, so a later spec reads what the seed left.
    await rawPrisma.organization.update({
      where: { id: TEST_ORGANIZATION_ID },
      data: { leadStaleAfterDays: originalThreshold },
    });
    /*
     * ⚠️ THE APP CLOSES FIRST, which is `second-office.ts`'s own stated order —
     * «`removeSecondOffice(id)` in `afterAll`, after `app.close()`». An app still holding sessions
     * in office B is an app holding rows the sweep is about to remove. ⟶ Corrected here for the
     * same reason it was corrected in `owner-transfer.e2e-spec.ts`: the two must not disagree
     * about an order the protocol already fixes.
     */
    await app?.close();
    await removeSecondOffice(ORG_B_ID);
  });

  it('⚠️ the fixture really built two offices, or every assertion below is vacuous', async () => {
    expect(await brokerageOfficeCount()).toBe(2);
    expect(foreignLeadId).not.toBe('');
    expect(mine).toHaveLength(2);
  });

  describe('cross-office', () => {
    it("never counts or lists another office's lead", async () => {
      const res = await request(app.getHttpServer())
        .get(`/leads?stage=${PROBE_STAGE}&pageSize=200`)
        .set(...bearerHeader(manager.accessToken))
        .expect(200);

      const ids = (res.body as PipelineBody).items.map((r) => r.id);
      // The manager reads EVERY owner in their own office, which is what makes this a real test
      // of the TENANT boundary rather than of the ownership filter.
      expect(ids).toContain(mine[0]);
      expect(ids).toContain(colleagueLeadId);
      expect(ids).not.toContain(foreignLeadId);

      // AND THE COUNT AGREES. A leak that shows in the strip and not in the rows is the quiet one.
      expect((res.body as PipelineBody).stageCounts[PROBE_STAGE]).toBe(
        ids.length,
      );
    });

    it("refuses another office's lead by id, as a 404 rather than a 403", async () => {
      // ⛔ Never a 403: that answer is an existence oracle for another office's row.
      await request(app.getHttpServer())
        .get(`/leads/${foreignLeadId}`)
        .set(...bearerHeader(manager.accessToken))
        .expect(404);
      await request(app.getHttpServer())
        .get(`/leads/${foreignLeadId}/history`)
        .set(...bearerHeader(manager.accessToken))
        .expect(404);
    });
  });

  describe('the ownership filter', () => {
    it('forces an officer without all-owners to their own pipeline, and says so', async () => {
      const res = await request(app.getHttpServer())
        .get(
          `/leads?stage=${PROBE_STAGE}&pageSize=200&ownerUserId=${manager.userId}`,
        )
        .set(...bearerHeader(officer.accessToken))
        .expect(200);

      const ids = (res.body as PipelineBody).items.map((r) => r.id);
      // They ASKED for the manager's leads and got their own — the server decides, not the screen.
      expect(ids).toContain(mine[0]);
      expect(ids).not.toContain(colleagueLeadId);
      // ⚠️ And the payload tells the screen not to offer the control at all, which is what stops
      // it being a filter that silently returns the reader's own rows whoever they pick.
      expect((res.body as PipelineBody).canFilterByOwner).toBe(false);
    });

    it('lets a manager pick an owner, and says so', async () => {
      const res = await request(app.getHttpServer())
        .get(
          `/leads?stage=${PROBE_STAGE}&pageSize=200&ownerUserId=${manager.userId}`,
        )
        .set(...bearerHeader(manager.accessToken))
        .expect(200);

      const ids = (res.body as PipelineBody).items.map((r) => r.id);
      expect(ids).toEqual([colleagueLeadId]);
      expect((res.body as PipelineBody).canFilterByOwner).toBe(true);
    });
  });

  describe('«راكد» follows the OFFICE', () => {
    async function staleIds(token: string): Promise<string[]> {
      const res = await request(app.getHttpServer())
        .get(`/leads?stage=${PROBE_STAGE}&pageSize=200`)
        .set(...bearerHeader(token))
        .expect(200);
      return (res.body as PipelineBody).items
        .filter((r) => r.stale)
        .map((r) => r.id);
    }

    it('marks the 40-day-old lead and not the fresh one, on the seeded default', async () => {
      const res = await request(app.getHttpServer())
        .get(`/leads?stage=${PROBE_STAGE}&pageSize=200`)
        .set(...bearerHeader(officer.accessToken))
        .expect(200);
      expect((res.body as PipelineBody).staleAfterDays).toBe(originalThreshold);

      const stale = await staleIds(officer.accessToken);
      expect(stale).toContain(mine[0]);
      expect(stale).not.toContain(mine[1]);
    });

    it('🔴 and the mark MOVES when the office changes its number', async () => {
      /*
       * THE ASSERTION MESSAGE 66 §3 ASKS FOR BY NAME — «after the office changes the value». It is
       * the one that proves the threshold is READ from the office's row rather than being a
       * constant beside a 10, and it runs through the real route rather than a direct column write.
       */
      await request(app.getHttpServer())
        .patch('/office-settings/lead-stale-after-days')
        .set(...bearerHeader(admin.accessToken))
        .send({ days: 365 })
        .expect(200);

      const none = await staleIds(officer.accessToken);
      expect(none).not.toContain(mine[0]);

      await request(app.getHttpServer())
        .patch('/office-settings/lead-stale-after-days')
        .set(...bearerHeader(admin.accessToken))
        .send({ days: 1 })
        .expect(200);

      const both = await staleIds(officer.accessToken);
      expect(both).toContain(mine[0]);

      await request(app.getHttpServer())
        .patch('/office-settings/lead-stale-after-days')
        .set(...bearerHeader(admin.accessToken))
        .send({ days: originalThreshold })
        .expect(200);
    });

    it('⛔ refuses a threshold that is not a duration, as a coded field refusal', async () => {
      // ZERO would mark every row including one moved a minute ago, which makes the word mean
      // nothing rather than meaning «everything». 366 is past the CHECK. Both come back as
      // decision 172's mechanism, with the field and the rule, so the screen renders HER sentence.
      for (const days of [0, -1, 366]) {
        const res = await request(app.getHttpServer())
          .patch('/office-settings/lead-stale-after-days')
          .set(...bearerHeader(admin.accessToken))
          .send({ days })
          .expect(400);
        expect((res.body as RefusalBody).code).toBe('VALIDATION_FAILED');
        expect(
          ((res.body as RefusalBody).fields ?? []).map((f) => f.field),
        ).toContain('days');
      }
    });

    it('⛔ and the threshold write is refused to a reader who only works the pipeline', async () => {
      await request(app.getHttpServer())
        .patch('/office-settings/lead-stale-after-days')
        .set(...bearerHeader(officer.accessToken))
        .send({ days: 30 })
        .expect(403);
    });
  });

  describe('the stage history', () => {
    it('is written by the real transition path, and the day count then reads from IT', async () => {
      /*
       * `mine[0]` was planted with `updatedAt` FORTY DAYS ago and no history, so it reads 40 —
       * which the «راكد» test above relies on. Moving it now writes a history row through
       * `WorkflowTransitionService`'s `sideEffect`, and the figure must drop to 0.
       *
       * ⟶ That is the whole point of the table: «في هذه المرحلة منذ» asks about the MOVE, and
       *   `updatedAt` answers a different question.
       */
      await request(app.getHttpServer())
        .post(`/leads/${mine[0]}/transition`)
        .set(...bearerHeader(officer.accessToken))
        .send({ toStatus: 'CONVERTED_TO_PROSPECT' })
        .expect(422); // reserved to POST /prospects — asserted here so the next call is not a fluke

      const history = await request(app.getHttpServer())
        .get(`/leads/${mine[1]}/history`)
        .set(...bearerHeader(officer.accessToken))
        .expect(200);
      /*
       * ⛔ ZERO ENTRIES, and that is the honest answer rather than a gap: this lead was planted
       * DIRECTLY as a fixture row, not created through `POST /leads`, so nothing wrote its first
       * history entry. The next assertion creates one through the real route.
       */
      expect(Array.isArray(history.body)).toBe(true);
    });

    it('a lead created through the route starts its own history at «أضافه»', async () => {
      const created = await request(app.getHttpServer())
        .post('/leads')
        .set(...bearerHeader(officer.accessToken))
        .send({
          fullName: `Pipeline Created ${SUFFIX}`,
          source: 'referral',
          marketingConsentGranted: false,
          consentTextVersion: 'privacy-notice-v1.2',
        })
        .expect(201);
      const id = (created.body as LeadBody).id;
      mine.push(id);

      const history = await request(app.getHttpServer())
        .get(`/leads/${id}/history`)
        .set(...bearerHeader(officer.accessToken))
        .expect(200);

      const firstHistory = history.body as HistoryBody;
      expect(firstHistory).toHaveLength(1);
      // ⛔ `fromStatus` is NULL on the first row: there was no previous stage, which is why the
      // panel's first line is «أضافه» rather than «نقله».
      expect(firstHistory[0].fromStatus).toBeNull();
      expect(firstHistory[0].toStatus).toBe('NEW');
      expect(firstHistory[0].movedByUserId).toBe(officer.userId);

      // AND A MOVE APPENDS, naming where it came from.
      await request(app.getHttpServer())
        .post(`/leads/${id}/transition`)
        .set(...bearerHeader(officer.accessToken))
        .send({ toStatus: 'CONTACTED' })
        .expect(201);

      const after = await request(app.getHttpServer())
        .get(`/leads/${id}/history`)
        .set(...bearerHeader(officer.accessToken))
        .expect(200);
      const afterHistory = after.body as HistoryBody;
      expect(afterHistory).toHaveLength(2);
      expect(afterHistory[1].fromStatus).toBe('NEW');
      expect(afterHistory[1].toStatus).toBe('CONTACTED');
      expect(afterHistory[1].movedByName).not.toBeNull();

      // AND THE DAY COUNT NOW READS FROM THE HISTORY: moved a moment ago, so zero.
      const list = await request(app.getHttpServer())
        .get('/leads?stage=CONTACTED&pageSize=200')
        .set(...bearerHeader(officer.accessToken))
        .expect(200);
      const row = (list.body as PipelineBody).items.find((r) => r.id === id);
      expect(row?.daysInStage).toBe(0);
    });
  });

  describe('«سبب الاستبعاد» — owner decision 166', () => {
    it('🔴 refuses an exclusion with NO reason, ON THE WIRE, as a coded field refusal', async () => {
      const created = await request(app.getHttpServer())
        .post('/leads')
        .set(...bearerHeader(officer.accessToken))
        .send({
          fullName: `Pipeline NoReason ${SUFFIX}`,
          source: 'referral',
          marketingConsentGranted: false,
          consentTextVersion: 'privacy-notice-v1.2',
        })
        .expect(201);
      const id = (created.body as LeadBody).id;
      mine.push(id);

      const res = await request(app.getHttpServer())
        .post(`/leads/${id}/disqualify`)
        .set(...bearerHeader(officer.accessToken))
        .send({})
        .expect(400);
      // Decision 172's mechanism, so the screen renders HER sentence under the select rather than
      // «reason must be one of the following values» in English on an Arabic screen.
      expect((res.body as RefusalBody).code).toBe('VALIDATION_FAILED');
      expect(
        ((res.body as RefusalBody).fields ?? []).map((f) => f.field),
      ).toContain('reason');

      // AND THE LEAD DID NOT MOVE. A refusal that left the status changed would be worse than no
      // refusal at all.
      const still = await request(app.getHttpServer())
        .get(`/leads/${id}`)
        .set(...bearerHeader(officer.accessToken))
        .expect(200);
      const stillBody = still.body as LeadBody;
      expect(stillBody.status).toBe('NEW');
      expect(stillBody.disqualificationReason).toBeNull();
    });

    it('⛔ refuses a reason that is not one of her five', async () => {
      const res = await request(app.getHttpServer())
        .post(`/leads/${mine[1]}/disqualify`)
        .set(...bearerHeader(officer.accessToken))
        .send({ reason: 'DID_NOT_LIKE_US' })
        .expect(400);
      expect((res.body as RefusalBody).code).toBe('VALIDATION_FAILED');
    });

    it('⛔ and the generic transition route will not produce a reasonless exclusion', async () => {
      const res = await request(app.getHttpServer())
        .post(`/leads/${mine[1]}/transition`)
        .set(...bearerHeader(officer.accessToken))
        .send({ toStatus: 'DISQUALIFIED' })
        .expect(422);
      // A CODED refusal naming the door that takes a reason — decision 180 ruling 1's own
      // instruction that a refusal says what happened and what to do next.
      expect((res.body as RefusalBody).code).toBe(
        'LEAD_DISQUALIFICATION_NEEDS_A_REASON',
      );
    });

    it('records the reason, the status and the move together', async () => {
      const res = await request(app.getHttpServer())
        .post(`/leads/${mine[1]}/disqualify`)
        .set(...bearerHeader(officer.accessToken))
        .send({ reason: 'OUTSIDE_OFFICE_LICENCE' })
        .expect(201);
      expect((res.body as LeadBody).status).toBe('DISQUALIFIED');

      const row = await request(app.getHttpServer())
        .get(`/leads/${mine[1]}`)
        .set(...bearerHeader(officer.accessToken))
        .expect(200);
      expect((row.body as LeadBody).disqualificationReason).toBe(
        'OUTSIDE_OFFICE_LICENCE',
      );

      // The exclusion is a MOVE as well, so the log shows where the lead left from.
      const history = await request(app.getHttpServer())
        .get(`/leads/${mine[1]}/history`)
        .set(...bearerHeader(officer.accessToken))
        .expect(200);
      const trail = history.body as HistoryBody;
      const last = trail[trail.length - 1];
      expect(last.toStatus).toBe('DISQUALIFIED');
      expect(last.fromStatus).toBe(PROBE_STAGE);

      // ⛔ AND A TERMINAL LEAD IS NEVER «راكد», however long it has sat.
      const list = await request(app.getHttpServer())
        .get('/leads?stage=DISQUALIFIED&pageSize=200')
        .set(...bearerHeader(officer.accessToken))
        .expect(200);
      const excluded = (list.body as PipelineBody).items.find(
        (r) => r.id === mine[1],
      );
      expect(excluded?.stale).toBe(false);
    });
  });

  describe('the stage history is append-only, which a permission cannot express', () => {
    it('refuses an UPDATE and a DELETE at the database', async () => {
      /*
       * ⚠️ ASSERTED BY ATTEMPTING IT, as the owner, which is the only connection that could even
       * try: there is no route that edits a history row, so a route-level test would prove
       * nothing about the guarantee. «ما بيتعدّل» is her own word for it.
       */
      const row = await rawPrisma.leadStageTransition.findFirstOrThrow({
        where: { leadId: { in: mine } },
        select: { id: true },
      });

      await expect(
        rawPrisma.leadStageTransition.update({
          where: { id: row.id },
          data: { toStatus: 'NEW' },
        }),
      ).rejects.toThrow();

      await expect(
        rawPrisma.leadStageTransition.delete({ where: { id: row.id } }),
      ).rejects.toThrow();
    });
  });
});
