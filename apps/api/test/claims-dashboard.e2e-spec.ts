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
function uniqueLabel(base: string): string {
  return `${base} ${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
function bearer(token: string) {
  return { Authorization: `Bearer ${token}` };
}
function secretFromOtpAuthUri(uri: string): string {
  const match = /[?&]secret=([^&]+)/.exec(uri);
  if (!match) throw new Error('No secret in otpauth URI');
  return match[1];
}
function daysAgo(n: number): Date {
  return new Date(Date.now() - n * 24 * 60 * 60 * 1000);
}

interface IssuedSessionBody {
  accessToken: string;
  user: { id: string };
}
interface MfaEnrollBody {
  credentialId: string;
  otpAuthUri: string;
}
interface ClaimsDashboardBody {
  asOf: string;
  openClaimsCount: number;
  closedClaimsCount: number;
  outstandingClaimsValueJod: string;
  ageing: Record<string, { count: number; valueJod: string }>;
  lossRatioByClient: { key: string; label: string; ratio: string }[];
  lossRatioByLine: { key: string; label: string; ratio: string }[];
  lossRatioByInsurer: { key: string; label: string; ratio: string }[];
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
    .send({ fullName: 'Claims Dashboard E2E User', email, password: PASSWORD })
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

describe('Claims Dashboard (e2e) — backlog Part E / Process #64', () => {
  afterAll(async () => {
    if (sharedApp) await sharedApp.close();
    sharedApp = undefined;
  });

  it('gates the summary behind dashboard.claims.view', async () => {
    const app = await boot();
    const outsider = await makeUser(
      app,
      'cd-outsider',
      'PLACEMENT_TECHNICAL_OFFICER',
    );
    await request(app.getHttpServer())
      .get('/dashboards/claims')
      .set(bearer(outsider.accessToken))
      .expect(403);
  });

  it('400s a malformed asOf', async () => {
    const app = await boot();
    const claims = await makeUser(app, 'cd-claims-bad-date', 'CLAIMS_OFFICER');
    await request(app.getHttpServer())
      .get('/dashboards/claims?asOf=not-a-date')
      .set(bearer(claims.accessToken))
      .expect(400);
  });

  it('422s a future asOf', async () => {
    const app = await boot();
    const claims = await makeUser(
      app,
      'cd-claims-future-date',
      'CLAIMS_OFFICER',
    );
    const future = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    await request(app.getHttpServer())
      .get(`/dashboards/claims?asOf=${future}`)
      .set(bearer(claims.accessToken))
      .expect(422);
  });

  it('computes open/closed counts, outstanding value, ageing buckets, and loss ratio by client/line/insurer', async () => {
    const app = await boot();
    const claims = await makeUser(app, 'cd-claims-walk', 'CLAIMS_OFFICER');
    // A fresh Insurer isolates this test's figures from db-test's cumulative
    // history — there is no lower bound on `createdAt` for this dashboard
    // (unlike a period-range filter), so a historical date window alone
    // cannot isolate; insurerId scoping does.
    const insurer = await makeInsurer(
      uniqueLabel('Claims Dashboard E2E Insurer'),
    );
    const customer = await prisma.customer.create({
      data: {
        customerType: 'CORPORATE',
        legalName: uniqueLabel('Claims Dashboard E2E Co'),
        ownerUserId: claims.userId,
      },
    });
    const opportunity = await prisma.opportunity.create({
      data: { customerId: customer.id },
    });
    const policy = await prisma.policy.create({
      data: {
        opportunityId: opportunity.id,
        customerId: customer.id,
        insurerId: insurer.id,
        insuranceLine: 'motor',
        status: 'ACTIVE',
        requestedPremium: '40000.000',
        issuedPremium: '40000.000',
        placedByUserId: claims.userId,
      },
    });

    /*
     * MODULE 10 («قرارات ٩ تشرين الأول» رقم ٤٣ and owner decision 223) — THE SAME FIGURES, FROM WHAT THE OFFICE NOW RECORDS.
     *
     * The office no longer settles a claim, so this fixture no longer plants settlements to make
     * its figures. The amount the dashboard reads is the amount THE COMPANY APPROVED, recorded
     * with its decision — and, for a claim settled before the change, the old settlement row,
     * which is still counted. Both are here on purpose: one closed claim whose amount comes from
     * a company decision recorded over HTTP, and one claim whose ONLY amount is a pre-module-10
     * settlement row, so the fallback is proved rather than assumed.
     */

    // Open claim, with the company and undecided -> outstanding value uses estimatedLoss,
    // 10 days open -> bucket d0_30.
    await prisma.claim.create({
      data: {
        policyId: policy.id,
        customerId: customer.id,
        status: 'SENT_TO_COMPANY',
        sentToCompanyOn: daysAgo(9),
        lossDate: daysAgo(12),
        estimatedLoss: '1000.000',
        createdAt: daysAgo(10),
      },
    });

    // 🔴 THE PRE-MODULE-10 CLAIM, planted as the migration left such a row: it was SETTLED, so
    // it reads «company decided» now, keeps its old word beside it, and carries its settlement
    // and NO company decision. Still open (not CLOSED) -> outstanding value uses the old
    // netSettlement (4200), 45 days open -> bucket d31_60. And the loss ratio still counts it.
    const settledBeforeTheChange = await prisma.claim.create({
      data: {
        policyId: policy.id,
        customerId: customer.id,
        status: 'COMPANY_DECIDED',
        statusBeforeModule10: 'SETTLED',
        lossDate: daysAgo(50),
        estimatedLoss: '5000.000',
        createdAt: daysAgo(45),
      },
    });
    await prisma.settlement.create({
      data: {
        claimId: settledBeforeTheChange.id,
        estimatedLoss: '5000.000',
        approvedAmount: '4200.000',
        deductible: '0.000',
        netSettlement: '4200.000',
      },
    });

    // Open claim, the company asked for papers, 100 days open -> bucket d90_plus.
    await prisma.claim.create({
      data: {
        policyId: policy.id,
        customerId: customer.id,
        status: 'COMPANY_ASKED_FOR_PAPERS',
        sentToCompanyOn: daysAgo(99),
        lossDate: daysAgo(105),
        estimatedLoss: '300.000',
        createdAt: daysAgo(100),
      },
    });

    // Closed claim, contributes to the loss-ratio breakdown — through the LIGHT flow, over
    // HTTP: the company approved 20,000, the customer was told, the claim was closed. No
    // settlement row exists for it. It stacks with the old settled claim above:
    // (20000 + 4200) / 40000 premium -> ratio 0.6050.
    const closedClaim = await prisma.claim.create({
      data: {
        policyId: policy.id,
        customerId: customer.id,
        status: 'SENT_TO_COMPANY',
        sentToCompanyOn: daysAgo(189),
        lossDate: daysAgo(200),
        estimatedLoss: '20000.000',
        createdAt: daysAgo(190),
      },
    });
    await request(app.getHttpServer())
      .post(`/claims/${closedClaim.id}/company-decisions`)
      .set(bearer(claims.accessToken))
      .send({
        decision: 'APPROVED',
        moneyThroughOffice: false,
        decidedOn: daysAgo(150).toISOString().slice(0, 10),
        approvedAmount: '20000.000',
      })
      .expect(201);
    await request(app.getHttpServer())
      .post(`/claims/${closedClaim.id}/customer-notices`)
      .set(bearer(claims.accessToken))
      .send({
        toldAt: daysAgo(140).toISOString(),
        channel: 'PHONE',
        whatWasTold: 'The company approved the claim in full.',
      })
      .expect(201);
    const closed = await request(app.getHttpServer())
      .post(`/claims/${closedClaim.id}/closure`)
      .set(bearer(claims.accessToken))
      .send({})
      .expect(201);
    expect((closed.body as { status: string }).status).toBe('CLOSED');
    // The amount really did come from the decision: this claim has no settlement at all.
    expect(
      await prisma.settlement.count({ where: { claimId: closedClaim.id } }),
    ).toBe(0);

    const res = (
      await request(app.getHttpServer())
        .get(`/dashboards/claims?insurerId=${insurer.id}`)
        .set(bearer(claims.accessToken))
        .expect(200)
    ).body as ClaimsDashboardBody;

    expect(res.openClaimsCount).toBe(3);
    expect(res.closedClaimsCount).toBe(1);
    expect(res.outstandingClaimsValueJod).toBe('5500.000'); // 1000 + 4200 + 300
    expect(res.ageing.d0_30).toEqual({ count: 1, valueJod: '1000.000' });
    expect(res.ageing.d31_60).toEqual({ count: 1, valueJod: '4200.000' });
    expect(res.ageing.d61_90).toEqual({ count: 0, valueJod: '0.000' });
    expect(res.ageing.d90_plus).toEqual({ count: 1, valueJod: '300.000' });

    const byClient = res.lossRatioByClient.find((r) => r.key === customer.id);
    expect(byClient).toMatchObject({ ratio: '0.6050' });
    const byLine = res.lossRatioByLine.find((r) => r.key === 'motor');
    expect(byLine).toMatchObject({ ratio: '0.6050' });
    const byInsurer = res.lossRatioByInsurer.find((r) => r.key === insurer.id);
    expect(byInsurer).toMatchObject({ label: insurer.name, ratio: '0.6050' });
  });

  it('scopes to one branch when branchId is given', async () => {
    const app = await boot();
    const manager = await makeUser(
      app,
      'cd-manager-branch',
      'BRANCH_DEPARTMENT_MANAGER',
    );
    const branch = await prisma.branch.create({
      data: { name: uniqueLabel('Claims Dashboard E2E Branch') },
    });
    const officer = await makeUser(app, 'cd-branch-officer', 'CLAIMS_OFFICER');
    await prisma.user.update({
      where: { id: officer.userId },
      data: { branchId: branch.id },
    });

    const insurer = await makeInsurer(
      uniqueLabel('Claims Dashboard E2E Branch Insurer'),
    );
    const customer = await prisma.customer.create({
      data: {
        customerType: 'CORPORATE',
        legalName: uniqueLabel('Claims Dashboard E2E Branch Co'),
        ownerUserId: officer.userId,
      },
    });
    const opportunity = await prisma.opportunity.create({
      data: { customerId: customer.id },
    });
    const policy = await prisma.policy.create({
      data: {
        opportunityId: opportunity.id,
        customerId: customer.id,
        insurerId: insurer.id,
        insuranceLine: 'property',
        status: 'ACTIVE',
        requestedPremium: '10000.000',
        issuedPremium: '10000.000',
        placedByUserId: officer.userId,
      },
    });
    await prisma.claim.create({
      data: {
        policyId: policy.id,
        customerId: customer.id,
        status: 'UNDER_ASSESSMENT',
        lossDate: daysAgo(5),
        estimatedLoss: '500.000',
        createdAt: daysAgo(3),
      },
    });

    const scoped = (
      await request(app.getHttpServer())
        .get(`/dashboards/claims?branchId=${branch.id}&insurerId=${insurer.id}`)
        .set(bearer(manager.accessToken))
        .expect(200)
    ).body as ClaimsDashboardBody;
    expect(scoped.openClaimsCount).toBe(1);

    const otherBranch = await prisma.branch.create({
      data: { name: uniqueLabel('Claims Dashboard E2E Other Branch') },
    });
    const emptyScoped = (
      await request(app.getHttpServer())
        .get(
          `/dashboards/claims?branchId=${otherBranch.id}&insurerId=${insurer.id}`,
        )
        .set(bearer(manager.accessToken))
        .expect(200)
    ).body as ClaimsDashboardBody;
    expect(emptyScoped.openClaimsCount).toBe(0);
  });
  /*
   * ROW 81 — THE TWO COUNTERS AGREE ABOUT WITHDRAWN CLAIMS. Added 2026-11-06 (module 0-c batch 6).
   *
   * `findOpenClaimsForAgeing` has always carried `discardedAt: null` and says why. `countClosed` did
   * not — and the two are rendered as the two halves of ONE proportion: `/dashboards/claims` draws a
   * `Ring` whose total is `openClaimsCount + closedClaimsCount`, under the owner's caption
   * «{open} مطالبة مفتوحة من {total}». Two filters that disagree about which claims exist cannot be
   * the two halves of one total.
   *
   * ## THE STATE UNDER TEST CANNOT BE REACHED THROUGH THE PRODUCT, AND THAT IS THE POINT
   *
   * A claim is discardable only while `status === 'NOTIFIED'` (`discard.config.ts`), and
   * `WorkflowTransitionService` refuses to advance a discarded record — so a discarded claim is
   * NOTIFIED forever and the API has no path to a discarded CLOSED one. Measured on dev
   * 2026-11-06: 31 claims, 0 discarded, 0 closed, 0 both. The asymmetry is therefore LATENT, it
   * changes no figure today, and the fix is a guard against a change somewhere else.
   *
   * So this writes the row DIRECTLY, which is the only way to exercise a guard whose trigger the
   * product declines to produce. The three discard columns are written together because
   * `Claim_discard_all_or_nothing` refuses any other combination, and the reason must be at least
   * ten trimmed characters — the database enforcing the rule `assertDiscardable` states.
   */
  it('row 81 — a withdrawn claim is excluded from the CLOSED count too, not just the open one', async () => {
    const app = await boot();
    const claims = await makeUser(app, 'cd-row81', 'CLAIMS_OFFICER');
    const insurer = await makeInsurer(uniqueLabel('Row81 Insurer'));
    const customer = await prisma.customer.create({
      data: {
        customerType: 'CORPORATE',
        legalName: uniqueLabel('Row81 Co'),
        ownerUserId: claims.userId,
      },
    });
    const opportunity = await prisma.opportunity.create({
      data: { customerId: customer.id },
    });
    const policy = await prisma.policy.create({
      data: {
        placedByUserId: claims.userId,
        opportunityId: opportunity.id,
        customerId: customer.id,
        insurerId: insurer.id,
        insuranceLine: uniqueLabel('row81-line'),
        requestedPremium: '1000.000',
        issuedPremium: '1000.000',
      },
    });

    // An ordinary closed claim — this one MUST be counted.
    await prisma.claim.create({
      data: {
        policyId: policy.id,
        customerId: customer.id,
        status: 'CLOSED',
        lossDate: daysAgo(40),
        estimatedLoss: '1000.000',
        createdAt: daysAgo(30),
      },
    });

    const beforeWithdrawal = (
      await request(app.getHttpServer())
        .get(`/dashboards/claims?insurerId=${insurer.id}`)
        .set(bearer(claims.accessToken))
        .expect(200)
    ).body as ClaimsDashboardBody;
    expect(beforeWithdrawal.closedClaimsCount).toBe(1);
    expect(beforeWithdrawal.openClaimsCount).toBe(0);

    // A WITHDRAWN closed claim. Under the old filter this made the count 2.
    await prisma.claim.create({
      data: {
        policyId: policy.id,
        customerId: customer.id,
        status: 'CLOSED',
        lossDate: daysAgo(40),
        estimatedLoss: '9000.000',
        createdAt: daysAgo(30),
        discardedAt: new Date(),
        discardedByUserId: claims.userId,
        discardedReason: 'raised against the wrong policy by mistake',
      },
    });

    const afterWithdrawal = (
      await request(app.getHttpServer())
        .get(`/dashboards/claims?insurerId=${insurer.id}`)
        .set(bearer(claims.accessToken))
        .expect(200)
    ).body as ClaimsDashboardBody;

    // THE ASSERTION: unchanged. A withdrawn claim is not a closed claim.
    expect(afterWithdrawal.closedClaimsCount).toBe(1);
    // And the open half still excludes it, as it always did — so the ring's denominator is now a
    // consistent set rather than two filters disagreeing.
    expect(afterWithdrawal.openClaimsCount).toBe(0);
    expect(
      afterWithdrawal.openClaimsCount + afterWithdrawal.closedClaimsCount,
    ).toBe(1);
  });
});
