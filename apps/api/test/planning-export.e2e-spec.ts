import { afterAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { ensureRole, prisma } from './tenant-prisma';
import { type RoleName } from '@ibms/db';
import { createTestApp } from './utils/test-app';
import { makeInsurer } from './insurer-fixture';
import { freshTotp } from './utils/totp';

const PASSWORD = 'Correct-Horse-Battery-Staple-9';

function uniqueEmail(label: string): string {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@ibms.test`;
}
function uniqueLabel(label: string): string {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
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
interface PlanningExportBreakdownRowBody {
  key: string;
  policyCount: number;
  totalIssuedPremiumJod: string;
}
interface MarketRowBody {
  id: string;
  insurerId: string;
  periodLabel: string;
  quoteResponseScore: string;
  claimsServiceScore: string;
  priceScore: string;
  serviceQualityScore: string;
  computedAt: string;
}
interface PlanningExportSummaryBody {
  generatedAt: string;
  periodLabel: string;
  portfolio: {
    byLine: PlanningExportBreakdownRowBody[];
    byInsurer: PlanningExportBreakdownRowBody[];
    byClientSegment: PlanningExportBreakdownRowBody[];
    byGeography: PlanningExportBreakdownRowBody[];
  };
  market: MarketRowBody[];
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
): Promise<{ accessToken: string; userId: string; totpSecret: string }> {
  const email = uniqueEmail(label);
  await request(app.getHttpServer())
    .post('/auth/signup')
    .send({
      fullName: 'Planning Export E2E User',
      email,
      password: PASSWORD,
    })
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
  /* Kept so a test can STEP UP — a route carrying `@RequireStepUp()` (module 0-c batch 6b)
   * needs a live MFA code as well as the password. */
  const totpSecret = secretFromOtpAuthUri(enrollBody.otpAuthUri);
  await request(app.getHttpServer())
    .post('/auth/mfa/totp/enroll/verify')
    .set(bearer(accessToken))
    .send({
      credentialId: enrollBody.credentialId,
      code: await freshTotp(totpSecret),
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
  return { accessToken, userId: user.id, totpSecret };
}

function findRow(
  rows: PlanningExportBreakdownRowBody[],
  key: string,
): PlanningExportBreakdownRowBody | undefined {
  return rows.find((r) => r.key === key);
}

/**
 * ROW 68 — `POST /planning-export` carries `@RequireStepUp()` since module 0-c batch 6b: it is one
 * of the two routes that write `AuditAction.EXPORT`, which is this product's own definition of an
 * export, and `require-step-up.decorator.ts` has always named "data export" as one of its three
 * cases.
 *
 * A step-up is a PASSWORD re-entry plus a live MFA code — re-proving the first factor, not just the
 * second — so a bystander at an unlocked machine cannot generate an export.
 */
async function stepUp(
  app: INestApplication<App>,
  actor: { accessToken: string; totpSecret: string },
): Promise<void> {
  await request(app.getHttpServer())
    .post('/auth/step-up')
    .set(bearer(actor.accessToken))
    .send({
      password: PASSWORD,
      code: await freshTotp(actor.totpSecret),
    })
    .expect(200);
}

describe('Strategic Planning Inputs (e2e) — backlog Part C #65', () => {
  afterAll(async () => {
    if (sharedApp) await sharedApp.close();
    sharedApp = undefined;
  });

  it('gates the export behind planning-export.generate', async () => {
    const app = await boot();
    const outsider = await makeUser(
      app,
      'pe-outsider',
      'SALES_RELATIONSHIP_OFFICER',
    );
    /*
     * ROW 68 — STEP UP FIRST, OR THIS ASSERTION PROVES NOTHING. Added 2026-11-06 (batch 6b).
     *
     * `POST /planning-export` carries `@RequireStepUp()` now, and `StepUpGuard` ran BEFORE
     * `PermissionsGuard`. (Since module 7 the step-up guard runs AFTER `PermissionsGuard`; the text is what was true then.)
     * It was stated in `rbac.module.ts`, where `PermissionsGuard` is registered
     * after the auth guards. Both refuse with **403**. So a user who lacks the permission AND has
     * not re-authenticated is refused by the STEP-UP, and this test would pass with the permission
     * check deleted.
     *
     * Stepping up first makes the remaining 403 unambiguously the permission refusal, which is the
     * only thing this test is for.
     */
    await stepUp(app, outsider);
    await stepUp(app, outsider);
    await request(app.getHttpServer())
      .post('/planning-export')
      .set(bearer(outsider.accessToken))
      .send({})
      .expect(403);
  });

  it('is the narrowest Domain G grant — NOT Manager, NOT Finance, unlike #58-63', async () => {
    const app = await boot();
    const manager = await makeUser(
      app,
      'pe-manager',
      'BRANCH_DEPARTMENT_MANAGER',
    );
    const finance = await makeUser(
      app,
      'pe-finance',
      'FINANCE_COLLECTIONS_OFFICER',
    );
    // Both step up first, for the reason stated on the test above: otherwise the 403 is the
    // step-up guard's and says nothing about whether these two roles hold the grant.
    await stepUp(app, manager);
    await stepUp(app, finance);
    await request(app.getHttpServer())
      .post('/planning-export')
      .set(bearer(manager.accessToken))
      .send({})
      .expect(403);
    await request(app.getHttpServer())
      .post('/planning-export')
      .set(bearer(finance.accessToken))
      .send({})
      .expect(403);
  });

  it('resolves the default period to the previous UTC calendar month when no override is given', async () => {
    const app = await boot();
    const exec = await makeUser(app, 'pe-exec-default', 'EXECUTIVE_MANAGEMENT');
    await stepUp(app, exec);
    const res = await request(app.getHttpServer())
      .post('/planning-export')
      .set(bearer(exec.accessToken))
      .send({})
      .expect(201);
    const body = res.body as PlanningExportSummaryBody;
    expect(body.periodLabel).toMatch(/^\d{4}-\d{2}$/);
  });

  it('composes real portfolio and market data for an explicit period', async () => {
    const app = await boot();
    const exec = await makeUser(app, 'pe-exec', 'EXECUTIVE_MANAGEMENT');

    // Uniquely-named fixtures so byLine/byInsurer/market can be asserted
    // EXACTLY even against db-test's cumulative book, the #62/#63 precedent.
    const insurer = await makeInsurer(
      uniqueLabel('Planning Export E2E Insurer'),
    );
    const line = uniqueLabel('planning-export-e2e-line');
    const customer = await prisma.customer.create({
      data: {
        customerType: 'CORPORATE',
        legalName: uniqueLabel('Planning Export E2E Corp Co'),
        ownerUserId: exec.userId,
      },
    });
    const opportunity = await prisma.opportunity.create({
      data: { customerId: customer.id },
    });
    await prisma.policy.create({
      data: {
        placedByUserId: exec.userId,
        opportunityId: opportunity.id,
        customerId: customer.id,
        insurerId: insurer.id,
        insuranceLine: line,
        status: 'ISSUED',
        requestedPremium: '5000.000',
        issuedPremium: '5000.000',
      },
    });

    // A fixed, far-future period label is safe here — `@@unique([insurerId,
    // periodLabel])` is scoped to insurerId, and `insurer` above is always
    // freshly created per test run, so it can never collide with another
    // test's row for this same period.
    const periodLabel = '2031-01';
    await prisma.insurerPerformanceScore.create({
      data: {
        insurerId: insurer.id,
        periodLabel,
        quoteResponseScore: '90.00',
        claimsServiceScore: '80.00',
        priceScore: '70.00',
        serviceQualityScore: '60.00',
      },
    });

    await stepUp(app, exec);
    const res = await request(app.getHttpServer())
      .post('/planning-export')
      .set(bearer(exec.accessToken))
      .send({ periodLabel })
      .expect(201);
    const body = res.body as PlanningExportSummaryBody;

    expect(body.periodLabel).toBe(periodLabel);

    const lineRow = findRow(body.portfolio.byLine, line);
    /*
     * ⚠️ `keyAr` IS THE FOURTH KEY, AND THE CLAIM IS UNCHANGED — walk finding ن6. A line row
     * now carries the Arabic name the database already held, which four screens were printing
     * the Latin half of. ⛔ `null` HERE and not a word: this fixture's line is created with no
     * Arabic name, and `unanimousGroupName` answers `null` rather than guessing — which is the
     * property worth pinning, so a future change that invented one fails here.
     */
    expect(lineRow).toEqual({
      key: line,
      keyAr: null,
      policyCount: 1,
      totalIssuedPremiumJod: '5000.000',
    });

    const insurerRow = findRow(body.portfolio.byInsurer, insurer.name);
    expect(insurerRow).toEqual({
      /* The same fourth key, resolved from the insurer master, which this fixture leaves unset. */
      key: insurer.name,
      keyAr: null,
      policyCount: 1,
      totalIssuedPremiumJod: '5000.000',
    });

    const marketRow = body.market.find((m) => m.insurerId === insurer.id);
    expect(marketRow).toMatchObject({
      insurerId: insurer.id,
      periodLabel,
      quoteResponseScore: '90.00',
      claimsServiceScore: '80.00',
      priceScore: '70.00',
      serviceQualityScore: '60.00',
    });
  });
});
