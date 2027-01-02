import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { rawPrisma } from './tenant-prisma';
import { createTestApp } from './utils/test-app';
import {
  type Actor,
  asAppRole,
  bearer,
  removeGateFixture,
  roleWith,
  runTag,
  standUpOffice,
  userIn,
} from './utils/gate-fixture';
import { OrgContextService } from '../src/common/org-context/org-context.service';
import { SlaTimerService } from '../src/modules/sla/sla-timer.service';
import { officeDefaultDurationRows } from '../src/modules/sla/rfq-quote-response-baseline';

/**
 * OWNER DECISION 137, rules 5 and أ, and §6 — a changed duration is a link in a chain: what it was
 * stays with its last day and who changed it, and a deadline keeps the value it began with.
 */
const RUN = runTag();
const A = `c2d-a-${RUN}`;
const B = `c2d-b-${RUN}`;
const WORKFLOW = 'consent_withdrawal';
const DAY_MS = 86_400_000;

interface Link {
  id: string;
  durationValue: number;
  effectiveFrom: string;
  effectiveTo: string;
  fromTheBeginning: boolean;
  stopped: boolean;
  endedByName: string | null;
}
interface Row {
  id: string;
  processType: string;
  status: string;
  durationValue: number;
  effectiveFrom: string;
  fromTheBeginning: boolean;
  chain: Link[];
}

describe('closing 2 — a changed duration is a link in a chain (e2e)', () => {
  let app: INestApplication<App>;
  let manager: Actor;
  let other: Actor;
  let rowId = '';

  const http = () => request(app.getHttpServer());
  const rows = async (as: Actor = manager) =>
    (await http().get('/sla/policies').set(bearer(as.accessToken)).expect(200))
      .body as Row[];
  const row = async (as: Actor = manager) =>
    (await rows(as)).filter((r) => r.processType === WORKFLOW);
  const change = (durationValue: number, as: Actor = manager, id = rowId) =>
    http()
      .patch(`/sla/policies/${id}`)
      .set(bearer(as.accessToken))
      .send({ durationValue });
  const inA = <T>(act: (sla: SlaTimerService) => Promise<T>) =>
    app
      .get(OrgContextService)
      .runAs(A, () => act(app.get(SlaTimerService, { strict: false })));
  /** In whole days, with the policy counted around the clock so no weekend can move it. */
  const daysFor = (began: Date) =>
    inA(async (sla) =>
      Math.round(
        ((await sla.computeDueAt(WORKFLOW, began)).getTime() -
          began.getTime()) /
          DAY_MS,
      ),
    );
  const stored = () =>
    rawPrisma.slaPolicy.findMany({
      where: { organizationId: A, processType: WORKFLOW },
      orderBy: { effectiveFrom: 'asc' },
    });

  beforeAll(async () => {
    app = await createTestApp();
    for (const org of [A, B]) await standUpOffice(org, org);
    const codes = [
      'sla.policy.read',
      'sla.policy.update',
      'sla.policy.deactivate',
    ];
    manager = await userIn(app, A, await roleWith(A, 'MGR', codes), 'mgr');
    other = await userIn(app, B, await roleWith(B, 'MGR', codes), 'oth');
    for (const [org, by] of [
      [A, manager],
      [B, other],
    ] as const) {
      await rawPrisma.slaPolicy.createMany({
        data: officeDefaultDurationRows().map(({ escalations, ...r }) => {
          void escalations;
          return {
            ...r,
            organizationId: org,
            createdByUserId: by.userId,
            ...(r.processType === WORKFLOW && {
              durationValue: 9,
              durationUnit: 'CALENDAR_DAYS' as const,
              calendarType: 'CONTINUOUS_24_7' as const,
            }),
          };
        }),
      });
    }
    rowId = (await row())[0].id;
  }, 120_000);
  afterAll(async () => {
    await removeGateFixture([A, B]);
    await app?.close();
  }, 120_000);

  it('a row nobody changed stands from the beginning, and a matter older than it goes by it', async () => {
    expect((await row())[0]).toMatchObject({
      durationValue: 9,
      fromTheBeginning: true,
      chain: [],
    });
    expect(await daysFor(new Date('2024-03-01T12:30:00.000Z'))).toBe(9);
  });

  it('a change keeps the old figure with its last day and who changed it, and the deadline that began before keeps its value', async () => {
    const began = new Date();
    const [timer] = await inA(async (sla) =>
      sla.startTimer({
        entityType: 'ConsentRecord',
        entityId: `c2d-${RUN}`,
        workflowName: WORKFLOW,
        dueAt: await sla.computeDueAt(WORKFLOW, began),
        baseDate: began,
        actorUserId: manager.userId,
      }),
    );
    // The office's own row names no stage of escalation, and its deadline is tracked all the same.
    expect(timer.escalatedTo).toBeNull();
    const answer = (await change(7).expect(200)).body as Row;
    expect(answer).toMatchObject({ id: rowId, durationValue: 7 });

    const shown = await row();
    // One row a duration on the screen, with what it was under it.
    expect(shown).toHaveLength(1);
    expect(shown[0]).toMatchObject({
      id: rowId,
      status: 'ACTIVE',
      durationValue: 7,
      fromTheBeginning: false,
    });
    expect(shown[0].chain).toHaveLength(1);
    expect(shown[0].chain[0]).toMatchObject({
      durationValue: 9,
      fromTheBeginning: true,
      stopped: false,
      endedByName: (
        await rawPrisma.user.findUniqueOrThrow({
          where: { id: manager.userId },
        })
      ).fullName,
    });
    expect(shown[0].chain[0].effectiveTo).toBe(shown[0].effectiveFrom);

    expect(await daysFor(began)).toBe(9);
    expect(await daysFor(new Date())).toBe(7);
    const kept = await rawPrisma.slaTimer.findUniqueOrThrow({
      where: { id: timer.id },
      include: { slaPolicy: true },
    });
    expect(kept.dueAt).toEqual(timer.dueAt);
    expect(kept.slaPolicy).toMatchObject({
      status: 'SUPERSEDED',
      durationValue: 9,
    });
  });

  it('a matter dated today by its day alone goes by today’s figure, and one dated yesterday by yesterday’s', async () => {
    await rawPrisma.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL session_replication_role = replica`;
      await tx.$executeRaw`UPDATE "SlaPolicy" SET "effectiveFrom" = now() AT TIME ZONE 'UTC' - interval '90 days'
        WHERE "organizationId" = ${A} AND "processType" = ${WORKFLOW} AND "status" = 'SUPERSEDED'`;
    });
    const today = new Date(new Date().toISOString().slice(0, 10));
    expect(await daysFor(today)).toBe(7);
    expect(await daysFor(new Date(today.getTime() - 2 * DAY_MS))).toBe(9);
  });

  it('two changes at once leave two links that end where the next begins', async () => {
    const both = await Promise.all([change(5), change(6)]);
    expect(both.map((r) => r.status)).toEqual([200, 200]);
    const links = await stored();
    expect(links.map((l) => l.status)).toEqual([
      'SUPERSEDED',
      'SUPERSEDED',
      'SUPERSEDED',
      'ACTIVE',
    ]);
    links
      .slice(0, -1)
      .forEach((l, i) =>
        expect(l.effectiveTo).toEqual(links[i + 1].effectiveFrom),
      );
  });

  it('a change of the name alone is no new link', async () => {
    const before = (await stored()).length;
    await http()
      .patch(`/sla/policies/${rowId}`)
      .set(bearer(manager.accessToken))
      .send({ policyName: 'Consent withdrawal, renamed' })
      .expect(200);
    expect((await stored()).length).toBe(before);
  });

  it('stopped, it answers for nothing that begins after; started again, the days between are a gap', async () => {
    const began = new Date();
    await http()
      .post(`/sla/policies/${rowId}/deactivate`)
      .set(bearer(manager.accessToken))
      .expect(201);
    await expect(daysFor(new Date())).rejects.toMatchObject({
      response: { code: 'SLA_POLICY_NOT_IN_FORCE' },
    });
    const value = (await row())[0].durationValue;
    expect(await daysFor(began)).toBe(value);
    await http()
      .post(`/sla/policies/${rowId}/activate`)
      .set(bearer(manager.accessToken))
      .expect(201);
    const [again] = await row();
    expect(again).toMatchObject({ id: rowId, status: 'ACTIVE' });
    expect(again.chain[0]).toMatchObject({
      durationValue: value,
      stopped: true,
    });
    expect(await daysFor(new Date())).toBe(value);
  });

  it('⛔ a closed link is never rewritten and no link is deleted, on the screen’s route or at the database', async () => {
    const closed = (await stored())[0];
    const refused = await change(3, manager, closed.id).expect(409);
    expect((refused.body as { code: string }).code).toBe(
      'DURATION_LINK_IS_CLOSED',
    );
    const atTheDatabase = async (sql: string) =>
      (await asAppRole(A, [sql])).error;
    expect(
      await atTheDatabase(
        `UPDATE "SlaPolicy" SET "durationValue" = 1 WHERE "id" = '${closed.id}'`,
      ),
    ).toContain('never rewritten');
    expect(
      await atTheDatabase(
        `DELETE FROM "SlaPolicy" WHERE "id" = '${closed.id}'`,
      ),
    ).toContain('never deleted');
    expect(
      await atTheDatabase(`DELETE FROM "SlaPolicy" WHERE "id" = '${rowId}'`),
    ).toContain('never deleted');
    expect(
      await atTheDatabase(
        `UPDATE "SlaPolicy" SET "status" = 'SUPERSEDED', "effectiveTo" = now() + interval '1 day' WHERE "id" = '${rowId}'`,
      ),
    ).toContain('never closed by hand');
  });

  it('another office sees its own chain and reaches none of this one', async () => {
    expect((await row(other))[0]).toMatchObject({
      durationValue: 9,
      chain: [],
    });
    await change(3, other).expect(404);
  });
});
