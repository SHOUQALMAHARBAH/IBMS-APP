import { afterAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { textsKeptWith } from './utils/history-text';
import type { App } from 'supertest/types';
import { ensureRole, prisma } from './tenant-prisma';
import { type RoleName } from '@ibms/db';
import { createTestApp } from './utils/test-app';
import { freshTotp } from './utils/totp';

const PASSWORD = 'Correct-Horse-Battery-Staple-9';
const DAY = 24 * 60 * 60 * 1000;

function uniqueEmail(label: string): string {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@ibms.test`;
}
function bearer(token: string) {
  return { Authorization: `Bearer ${token}` };
}
function secretFromOtpAuthUri(uri: string): string {
  const match = /[?&]secret=([^&]+)/.exec(uri);
  if (!match) throw new Error('No secret in otpauth URI');
  return match[1];
}

interface IssuedSessionBody {
  accessToken: string;
  user: { id: string };
}
interface MfaEnrollBody {
  credentialId: string;
  otpAuthUri: string;
}

interface SlaTimerRow {
  id: string;
  entityType: string;
  entityId: string;
  workflowName: string;
  baseWorkflowName: string;
  label: string;
  drafted: boolean;
  state: string;
  dueAt: string;
  resolvedAt: string | null;
  overdueDays: number | null;
  ageDays: number;
  slaStatus: string;
  effectiveDueAt: string;
  pausedAt: string | null;
  pauseReason: string | null;
  isRegulatory: boolean;
}
interface SlaWorkflowRow {
  workflowName: string;
  label: string;
  entityType: string;
  drafted: boolean;
  configuredDuration: { value: number; unit: string } | null;
  total: number;
  onTrack: number;
  dueSoon: number;
  breached: number;
  escalated: number;
  resolvedOnTime: number;
  resolvedLate: number;
  openBreached: number;
  entityCount: number;
  oldestOverdueDays: number | null;
}
interface SlaDashboardSummary {
  generatedAt: string;
  dueSoonWindow: { value: number; unit: string };
  totals: { total: number; openBreached: number; breachRate: string };
  byWorkflow: SlaWorkflowRow[];
  byEntityType: Array<{
    entityType: string;
    total: number;
    entityCount: number;
  }>;
}

let sharedApp: INestApplication<App> | undefined;
async function boot(): Promise<INestApplication<App>> {
  if (!sharedApp) sharedApp = await createTestApp();
  return sharedApp;
}

async function makeUser(
  app: INestApplication<App>,
  label: string,
  ...roles: RoleName[]
): Promise<{ accessToken: string; userId: string }> {
  const email = uniqueEmail(label);
  await request(app.getHttpServer())
    .post('/auth/signup')
    .send({ fullName: 'SLA Dash E2E User', email, password: PASSWORD })
    .expect(201);
  const login = await request(app.getHttpServer())
    .post('/auth/login')
    .send({ email, password: PASSWORD })
    .expect(200);
  const { accessToken, user } = login.body as IssuedSessionBody;

  const enroll = await request(app.getHttpServer())
    .post('/auth/mfa/totp/enroll')
    .set(bearer(accessToken))
    .expect(201);
  const enrollBody = enroll.body as MfaEnrollBody;
  await request(app.getHttpServer())
    .post('/auth/mfa/totp/enroll/verify')
    .set(bearer(accessToken))
    .send({
      credentialId: enrollBody.credentialId,
      code: await freshTotp(secretFromOtpAuthUri(enrollBody.otpAuthUri)),
    })
    .expect(200);

  for (const roleName of roles) {
    const role = await ensureRole(roleName);
    // Partial UNIQUE `UserRoleAssignment_one_active_per_user_role` (migration
    // 20260920140000) means a revoked grant is HISTORY and a new grant is a
    // new row — so this creates one only when no active grant exists, rather
    // than resurrecting a revoked one and erasing its audit trail.
    const activeGrant = await prisma.userRoleAssignment.findFirst({
      where: { userId: user.id, roleId: role.id, revokedAt: null },
    });
    if (!activeGrant) {
      await prisma.userRoleAssignment.create({
        data: { userId: user.id, roleId: role.id },
      });
    }
  }
  return { accessToken, userId: user.id };
}

describe('SLA Management dashboard (e2e) — backlog Part C #43', () => {
  afterAll(async () => {
    if (sharedApp) await sharedApp.close();
    sharedApp = undefined;
  });

  /*
   * STOPPING A STATUTORY CLOCK, END TO END.
   *
   * `POST /sla/timers/:id/pause` and `/resume` had NO e2e coverage and no web
   * caller (IMPROVEMENTS § 1.44): the only way to reach them was to construct
   * the request by hand, and nothing proved they worked. Pausing a compliance
   * deadline is close to the definition of an act that must be visible and
   * audited, so this asserts the route, the refusal, the audit row AND what the
   * dashboard then says about the row — because the dashboard was pause-blind,
   * and a paused clock reported as BREACHED is a breach that did not happen.
   */
  it('pauses and resumes a timer, refuses a bare reason, and stops reporting a paused clock as breached', async () => {
    const app = await boot();
    const compliance = await makeUser(app, 'sp-comp', 'COMPLIANCE_OFFICER');
    const sales = await makeUser(app, 'sp-sales', 'SALES_RELATIONSHIP_OFFICER');

    const tag = Math.random().toString(36).slice(2, 10);
    const ENTITY_TYPE = `SlaPauseE2E_${tag}`;
    const WORKFLOW = `e2e_sla_pause_${tag}`;
    const now = Date.now();

    // Already past its deadline, so it reads `breached` before the pause. That
    // is what makes the state change observable rather than a no-op.
    const timer = await prisma.slaTimer.create({
      data: {
        entityType: ENTITY_TYPE,
        entityId: 'e-pause',
        workflowName: WORKFLOW,
        dueAt: new Date(now - 4 * DAY),
        createdAt: new Date(now - 20 * DAY),
      },
    });

    const readRow = async (): Promise<SlaTimerRow> => {
      const res = await request(app.getHttpServer())
        .get(`/sla-dashboard/timers?entityType=${ENTITY_TYPE}`)
        .set(bearer(compliance.accessToken))
        .expect(200);
      const rows = res.body as SlaTimerRow[];
      const row = rows.find((r) => r.id === timer.id);
      if (!row) throw new Error(`timer ${timer.id} absent from the drill-down`);
      return row;
    };

    const before = await readRow();
    expect(before.state).toBe('breached');
    expect(before.overdueDays).toBe(4);
    expect(before.pausedAt).toBeNull();

    // THE FLOOR IS SERVER-SIDE. Nine characters, not zero: a test that only
    // sends nothing cannot tell a ten-character floor from a non-empty check.
    await request(app.getHttpServer())
      .post(`/sla/timers/${timer.id}/pause`)
      .set(bearer(compliance.accessToken))
      .send({ reason: 'Nine char' })
      .expect(400);

    // AND THE PERMISSION IS THE GATE, not the screen hiding the button. A Sales
    // officer holds neither `sla.timer.pause` nor the dashboard view.
    await request(app.getHttpServer())
      .post(`/sla/timers/${timer.id}/pause`)
      .set(bearer(sales.accessToken))
      .send({ reason: 'Trying to stop a clock I may not stop' })
      .expect(403);

    const REASON = 'Awaiting the loss adjuster report the insurer asked for';
    await request(app.getHttpServer())
      .post(`/sla/timers/${timer.id}/pause`)
      .set(bearer(compliance.accessToken))
      .send({ reason: REASON })
      .expect(201);

    // Pausing twice is a 409, not a silent restart of the accumulator.
    await request(app.getHttpServer())
      .post(`/sla/timers/${timer.id}/pause`)
      .set(bearer(compliance.accessToken))
      .send({ reason: REASON })
      .expect(409);

    const paused = await readRow();
    // THE ASSERTION THIS WHOLE PIECE EXISTS FOR: not `breached`.
    expect(paused.state).toBe('paused');
    expect(paused.slaStatus).toBe('PAUSED');
    // And it is not charged overdue days for a deadline it has not passed.
    expect(paused.overdueDays).toBeNull();
    // The stated basis reaches the reader, which is the only thing that makes a
    // mandatory reason worth collecting.
    expect(paused.pauseReason).toBe(REASON);
    expect(paused.pausedAt).not.toBeNull();

    // The act is audited, carrying the reason.
    const pauseAudit = await prisma.auditLogEntry.findMany({
      // Found by the timer: this spec's invented record type is not one of our own words, so since
      // decision 240 it does not stand in the row.
      where: {
        userId: compliance.userId,
        afterValue: { path: ['slaTimerId'], equals: timer.id },
      },
    });
    expect(pauseAudit.length).toBeGreaterThan(0);
    const payloads = pauseAudit.map((a) => JSON.stringify(a.afterValue));
    expect(payloads.some((p) => p.includes('SLA_PAUSED'))).toBe(true);
    // Decision 240: the reason is no longer in the row; it is kept, encrypted, beside it.
    expect(payloads.some((p) => p.includes(REASON))).toBe(false);
    expect((await textsKeptWith(app, pauseAudit)).map((t) => t.text)).toContain(
      REASON,
    );

    // RESUME puts it back, and a second resume is a 409 rather than banking the
    // same pause twice.
    await request(app.getHttpServer())
      .post(`/sla/timers/${timer.id}/resume`)
      .set(bearer(compliance.accessToken))
      .expect(201);
    await request(app.getHttpServer())
      .post(`/sla/timers/${timer.id}/resume`)
      .set(bearer(compliance.accessToken))
      .expect(409);

    const resumed = await readRow();
    expect(resumed.pausedAt).toBeNull();
    expect(resumed.pauseReason).toBeNull();
    // Breached again — the obligation really is late — but the deadline it is
    // measured against has moved by the time the clock spent stopped, so
    // `effectiveDueAt` is now later than the original `dueAt`.
    expect(resumed.state).toBe('breached');
    expect(new Date(resumed.effectiveDueAt).getTime()).toBeGreaterThanOrEqual(
      new Date(resumed.dueAt).getTime(),
    );
  });

  /*
   * THE PERMANENT ONE, THROUGH HTTP. `resolved_late` never changes again and
   * feeds `breachRate` forever, so a timer resolved inside the deadline it
   * actually had must not be recorded late. Seeded with a banked pause rather
   * than by pausing in real time, because a pause measured in milliseconds
   * cannot move a day-grained figure.
   */
  it('does not report a timer resolved within its pause-adjusted deadline as late', async () => {
    const app = await boot();
    const compliance = await makeUser(app, 'sl-comp', 'COMPLIANCE_OFFICER');

    const tag = Math.random().toString(36).slice(2, 10);
    const ENTITY_TYPE = `SlaLateE2E_${tag}`;
    const now = Date.now();

    // Due 6 days ago, paused for 5 of them, resolved 2 days after the original
    // deadline — so 3 days INSIDE the deadline it actually had.
    const timer = await prisma.slaTimer.create({
      data: {
        entityType: ENTITY_TYPE,
        entityId: 'e-late',
        workflowName: `e2e_sla_late_${tag}`,
        dueAt: new Date(now - 6 * DAY),
        createdAt: new Date(now - 20 * DAY),
        pausedTotalMs: 5 * DAY,
        resolvedAt: new Date(now - 4 * DAY),
      },
    });

    const res = await request(app.getHttpServer())
      .get(`/sla-dashboard/timers?state=resolved&entityType=${ENTITY_TYPE}`)
      .set(bearer(compliance.accessToken))
      .expect(200);
    const row = (res.body as SlaTimerRow[]).find((r) => r.id === timer.id);
    expect(row).toBeDefined();
    expect(row!.state).toBe('resolved_on_time');
    expect(row!.overdueDays).toBeNull();
  });

  it('aggregates SlaTimer rows across states, gates on sla-dashboard.view, and filters the drill-down list', async () => {
    const app = await boot();
    const compliance = await makeUser(app, 'sd-comp', 'COMPLIANCE_OFFICER');
    const sales = await makeUser(app, 'sd-sales', 'SALES_RELATIONSHIP_OFFICER');

    // A tag unique to this run so the book-wide reads can be scoped back to
    // exactly the rows this test seeded. An unregistered workflow name also
    // exercises the registry fallback (label = raw name, no configuredDuration).
    const tag = Math.random().toString(36).slice(2, 10);
    const ENTITY_TYPE = `SlaDashE2E_${tag}`;
    const WORKFLOW = `e2e_sla_dash_${tag}`;
    const now = Date.now();

    const seed = [
      { entityId: 'e-on', dueAt: now + 30 * DAY }, // on_track
      { entityId: 'e-soon', dueAt: now + 1 * DAY }, // due_soon
      { entityId: 'e-br', dueAt: now - 2 * DAY }, // breached
      {
        entityId: 'e-esc',
        dueAt: now - 10 * DAY,
        escalatedAt: now - 3 * DAY,
      }, // escalated
      {
        entityId: 'e-ot',
        dueAt: now - 5 * DAY,
        resolvedAt: now - 6 * DAY,
      }, // resolved_on_time
      {
        entityId: 'e-lt',
        dueAt: now - 5 * DAY,
        resolvedAt: now - 3 * DAY,
      }, // resolved_late (2 days late)
    ];
    for (const s of seed) {
      await prisma.slaTimer.create({
        data: {
          entityType: ENTITY_TYPE,
          entityId: s.entityId,
          workflowName: WORKFLOW,
          dueAt: new Date(s.dueAt),
          escalatedAt: s.escalatedAt ? new Date(s.escalatedAt) : null,
          escalatedTo: 'BRANCH_DEPARTMENT_MANAGER',
          resolvedAt: s.resolvedAt ? new Date(s.resolvedAt) : null,
        },
      });
    }

    // a role without sla-dashboard.view is refused both endpoints
    await request(app.getHttpServer())
      .get('/sla-dashboard/summary')
      .set(bearer(sales.accessToken))
      .expect(403);
    await request(app.getHttpServer())
      .get('/sla-dashboard/timers')
      .set(bearer(sales.accessToken))
      .expect(403);

    // summary — find this run's workflow row and assert the per-state tally
    const summaryRes = await request(app.getHttpServer())
      .get('/sla-dashboard/summary')
      .set(bearer(compliance.accessToken))
      .expect(200);
    const summary = summaryRes.body as SlaDashboardSummary;
    expect(summary.dueSoonWindow).toEqual({ value: 3, unit: 'calendarDays' });

    const wf = summary.byWorkflow.find((w) => w.workflowName === WORKFLOW);
    expect(wf).toBeDefined();
    expect(wf).toMatchObject({
      label: WORKFLOW, // registry fallback — raw name
      drafted: false,
      configuredDuration: null,
      total: 6,
      onTrack: 1,
      dueSoon: 1,
      breached: 1,
      escalated: 1,
      resolvedOnTime: 1,
      resolvedLate: 1,
      openBreached: 2,
      entityCount: 6,
    });
    expect(wf?.oldestOverdueDays).toBeGreaterThanOrEqual(9); // the escalated row

    const et = summary.byEntityType.find((e) => e.entityType === ENTITY_TYPE);
    expect(et).toMatchObject({ total: 6, entityCount: 6 });

    // drill-down: default (no ?state=) is the "open" group, worst-first
    const openRes = await request(app.getHttpServer())
      .get(`/sla-dashboard/timers?entityType=${ENTITY_TYPE}`)
      .set(bearer(compliance.accessToken))
      .expect(200);
    const openRows = openRes.body as SlaTimerRow[];
    expect(openRows.map((r) => r.entityId)).toEqual([
      'e-esc',
      'e-br',
      'e-soon',
      'e-on',
    ]);
    expect(openRows.every((r) => r.workflowName === WORKFLOW)).toBe(true);

    // open_breached group → escalated + breached only
    const obRes = await request(app.getHttpServer())
      .get(
        `/sla-dashboard/timers?entityType=${ENTITY_TYPE}&state=open_breached`,
      )
      .set(bearer(compliance.accessToken))
      .expect(200);
    expect((obRes.body as SlaTimerRow[]).map((r) => r.entityId)).toEqual([
      'e-esc',
      'e-br',
    ]);

    // resolved_late leaf → the one late close, with its lateness in days
    const ltRes = await request(app.getHttpServer())
      .get(
        `/sla-dashboard/timers?entityType=${ENTITY_TYPE}&state=resolved_late`,
      )
      .set(bearer(compliance.accessToken))
      .expect(200);
    const ltRows = ltRes.body as SlaTimerRow[];
    expect(ltRows).toHaveLength(1);
    expect(ltRows[0]).toMatchObject({
      entityId: 'e-lt',
      state: 'resolved_late',
    });
    expect(ltRows[0].overdueDays).toBe(2);

    // resolved group → both closed rows
    const rRes = await request(app.getHttpServer())
      .get(`/sla-dashboard/timers?entityType=${ENTITY_TYPE}&state=resolved`)
      .set(bearer(compliance.accessToken))
      .expect(200);
    expect(
      new Set((rRes.body as SlaTimerRow[]).map((r) => r.entityId)),
    ).toEqual(new Set(['e-ot', 'e-lt']));

    // an unknown state value is a 400
    await request(app.getHttpServer())
      .get(`/sla-dashboard/timers?state=not_a_state`)
      .set(bearer(compliance.accessToken))
      .expect(400);

    // a best-effort READ audit row was written for this reader
    const audit = await prisma.auditLogEntry.findMany({
      where: { entityType: 'SlaDashboard', userId: compliance.userId },
    });
    expect(audit.length).toBeGreaterThan(0);
    expect(audit.every((a) => a.action === 'READ')).toBe(true);
    expect(new Set(audit.map((a) => a.entityId))).toEqual(
      new Set(['summary', 'timers']),
    );
  });
});
