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

interface IssuedSessionBody {
  accessToken: string;
  user: { id: string };
}
interface MfaEnrollBody {
  credentialId: string;
  otpAuthUri: string;
}
interface Board {
  leads: { newLeadsCount: number };
  premiumWritten: { newJod: string };
  commissionIncomeJod: string;
  crossSell: { totalCount: number };
  upSell: { totalCount: number };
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
    .send({ fullName: 'Month Edge User', email, password: PASSWORD })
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

/**
 * OWNER DECISION 252/13 — «الشهر في اللوحات يبدأ عند منتصف الليل بتوقيت عمّان»: half past twelve at night on the
 * first of a month in Jordan. In universal time it is still the month before, and that is where every board put it.
 * Each board is read before and after for BOTH months, so what another test left there does not matter.
 */
const EDGE = new Date('2017-05-31T21:30:00.000Z');
const MAY = { label: '2017-05', start: '2017-05-01', end: '2017-06-01' };
const JUNE = { label: '2017-06', start: '2017-06-01', end: '2017-07-01' };
type Month = typeof MAY;

const query = (m: Month) =>
  `periodLabel=${m.label}&periodStart=${m.start}&periodEnd=${m.end}`;

describe('a month on the boards begins at midnight in Amman (252/13)', () => {
  afterAll(async () => {
    if (sharedApp) await sharedApp.close();
    sharedApp = undefined;
  });

  it('counts what was recorded at half past twelve on the first in the month that began', async () => {
    const app = await boot();
    const officer = await makeUser(
      app,
      'edge-officer',
      'SALES_RELATIONSHIP_OFFICER',
      'BRANCH_DEPARTMENT_MANAGER',
      'PLACEMENT_TECHNICAL_OFFICER',
    );
    const read = async <T>(path: string): Promise<T> =>
      (
        await request(app.getHttpServer())
          .get(path)
          .set(bearer(officer.accessToken))
          .expect(200)
      ).body as T;
    const figures = async (m: Month) => {
      const sales = await read<Board>(`/dashboards/sales?${query(m)}`);
      const policies = await read<{ newPoliciesIssuedCount: number }>(
        `/dashboards/policy?${query(m)}`,
      );
      return {
        leads: sales.leads.newLeadsCount,
        premium: Number(sales.premiumWritten.newJod),
        commission: Number(sales.commissionIncomeJod),
        crossSell: sales.crossSell.totalCount,
        upSell: sales.upSell.totalCount,
        policies: policies.newPoliciesIssuedCount,
      };
    };
    const before = { may: await figures(MAY), june: await figures(JUNE) };

    await prisma.lead.create({
      data: {
        fullName: uniqueLabel('Edge Lead'),
        source: 'referral',
        ownerUserId: officer.userId,
        status: 'NEW',
        createdAt: EDGE,
      },
    });
    const prospect = await prisma.prospect.create({
      data: {
        companyName: uniqueLabel('Edge Prospect'),
        salesOwnerUserId: officer.userId,
        createdAt: EDGE,
      },
    });
    const customer = await prisma.customer.create({
      data: {
        customerType: 'CORPORATE',
        prospectId: prospect.id,
        legalName: uniqueLabel('Edge Co'),
        ownerUserId: officer.userId,
        createdAt: EDGE,
      },
    });
    const opportunity = await prisma.opportunity.create({
      data: { customerId: customer.id, isRenewal: false },
    });
    const insurer = await makeInsurer(uniqueLabel('Edge Insurer'));
    const policy = await prisma.policy.create({
      data: {
        opportunityId: opportunity.id,
        customerId: customer.id,
        insurerId: insurer.id,
        insuranceLine: 'property',
        requestedPremium: '1000.000',
        issuedPremium: '1000.000',
        placedByUserId: officer.userId,
        status: 'ACTIVE',
        createdAt: EDGE,
      },
    });
    await prisma.commissionLedgerEntry.create({
      data: { policyId: policy.id, amount: '150.000', createdAt: EDGE },
    });
    await prisma.crossSellOpportunity.create({
      data: {
        customerId: customer.id,
        gapLine: uniqueLabel('Marine'),
        status: 'CONVERTED',
        detectedAt: EDGE,
        resolvedAt: EDGE,
      },
    });
    await prisma.upSellRecommendation.create({
      data: {
        customerId: customer.id,
        currentSumInsured: '10000.000',
        currentAssetValue: '15000.000',
        status: 'OPEN',
        detectedAt: EDGE,
      },
    });
    await prisma.claim.create({
      data: {
        policyId: policy.id,
        customerId: customer.id,
        lossDate: EDGE,
        estimatedLoss: '5000.000',
        createdAt: EDGE,
      },
    });

    expect(await figures(MAY)).toEqual(before.may);
    expect(await figures(JUNE)).toEqual({
      leads: before.june.leads + 1,
      premium: before.june.premium + 1000,
      commission: before.june.commission + 150,
      crossSell: before.june.crossSell + 1,
      upSell: before.june.upSell + 1,
      policies: before.june.policies + 1,
    });

    // The two boards of performance, each computed for the two months.
    const employee = await prisma.employee.create({
      data: { fullName: 'Month Edge Employee', nationalIdEnc: 'enc' },
    });
    await prisma.user.update({
      where: { id: officer.userId },
      data: { employeeId: employee.id },
    });
    const compute = async <T>(
      path: string,
      who: Record<string, string>,
      m: Month,
    ): Promise<T> =>
      (
        await request(app.getHttpServer())
          .post(path)
          .set(bearer(officer.accessToken))
          .send({
            ...who,
            periodLabel: m.label,
            periodStart: m.start,
            periodEnd: m.end,
          })
          .expect(201)
      ).body as T;
    interface Person {
      newClients: number;
      premiumWrittenJod: string;
      commissionEarnedJod: string;
    }
    const person = (m: Month) =>
      compute<Person>(
        '/employee-performance/compute',
        { employeeId: employee.id },
        m,
      );
    expect(await person(JUNE)).toMatchObject({
      newClients: 1,
      premiumWrittenJod: '1000.000',
      commissionEarnedJod: '150.000',
    });
    expect((await person(MAY)).newClients).toBe(0);

    const company = (m: Month) =>
      compute<{ claimsServiceScore: string }>(
        '/insurer-performance/compute',
        { insurerId: insurer.id },
        m,
      );
    // One claim with no late answer scores a hundred; a month with no claim scores the middle.
    expect((await company(JUNE)).claimsServiceScore).toBe('100.00');
    expect((await company(MAY)).claimsServiceScore).toBe('50.00');
  });
});
