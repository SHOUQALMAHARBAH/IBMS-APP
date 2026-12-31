import { afterAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { ensureRole, prisma } from './tenant-prisma';
import { ISSUANCE_RULES } from './issuance-fixture';
import { type RoleName } from '@ibms/db';
import { createTestApp } from './utils/test-app';
import { makeInsurer } from './insurer-fixture';
import { freshTotp } from './utils/totp';

const PASSWORD = 'Correct-Horse-Battery-Staple-9';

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
interface QuotationChainBody {
  current: { id: string };
}
interface PolicyBody {
  id: string;
  status: string;
  schedules: {
    id: string;
    effectiveFrom: string;
    effectiveTo: string | null;
    sourceEndorsementId: string | null;
    sumsInsured: Record<string, unknown>;
  }[];
}
interface EndorsementBody {
  id: string;
  policyId: string;
  type: string;
  changeType: string;
  status: string;
  premiumAdjustment: string;
  requestedByUserId: string;
  cancellation: {
    reason: string;
    basis: string;
    returnPremium: string;
    clientNotifiedAt: string | null;
  } | null;
  refund: {
    id: string;
    amount: string;
    raisedByUserId: string;
    approvedByUserId: string | null;
    needsApproval: boolean;
  } | null;
  commissionReversal: { amount: string } | null;
  scheduleVersioned: boolean;
}

const ISSUED_SCHEDULE = {
  limits: { buildings: '5000000.000', contents: '1200000.000' },
  sumsInsured: { total: '6200000.000' },
  namedPerils: ['fire', 'flood', 'theft'],
  extensions: ['debris removal'],
};

/*
 * 🔴 SIX READY REASONS, NOT SIX SENTENCES — owner decision 167 ruling 12, built in message 74
 * row 7k: «قائمة جاهزة لكل عامل وملاحظة اختيارية». The obligation to address all six is
 * unchanged; what changed is HOW each is answered.
 *
 * ⚠️ THE CODE IS CHECKED PER FACTOR, which is why this fixture cannot share one. «LOWEST_OFFERED»
 * is the DEDUCTIBLE's reason and is refused under `coverage`, deliberately — a single union over
 * all six would accept it there and relocate the defect a ready list removes.
 *
 * ⛔ No `note`: the optional one is optional, and a fixture that always sent one would stop the
 * suite from ever exercising the shape a broker who picks a reason and says nothing more produces.
 */
const FACTORS = {
  coverage: { code: 'WIDER_COVER' },
  price: { code: 'LOWEST_COMPARABLE' },
  financialStrength: { code: 'RATED_STRONGEST' },
  claimsService: { code: 'SETTLES_PROMPTLY' },
  deductible: { code: 'LOWEST_OFFERED' },
  policyConditions: { code: 'FEWER_WARRANTIES' },
};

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
    .send({ fullName: 'Endorsement E2E User', email, password: PASSWORD })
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
  /* Kept so a test can STEP UP: `POST /refunds/:id/approve` carries `@RequireStepUp()`
   * since module 0-c batch 6b, and a step-up needs a live MFA code as well as the password. */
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

async function buildOpportunity(
  ownerUserId: string,
  tag: string,
): Promise<{ opportunityId: string; rfqId: string; insurerId: string }> {
  const rand = Math.random().toString(36).slice(2, 8);
  const customer = await prisma.customer.create({
    data: {
      customerType: 'CORPORATE',
      legalName: `Endorsement E2E ${tag} ${rand}`,
      ownerUserId,
    },
  });
  const riskProfile = await prisma.riskProfile.create({
    data: { customerId: customer.id, siteLabel: 'HQ' },
  });
  const program = await prisma.insuranceProgram.create({
    data: { riskProfileId: riskProfile.id, status: 'FINALIZED' },
  });
  const opportunity = await prisma.opportunity.create({
    data: {
      customerId: customer.id,
      insuranceProgramId: program.id,
      status: 'COMPARISON_BUILT',
    },
  });
  const rfq = await prisma.rFQ.create({
    data: {
      /* the schema default of nine left this column — module 5, owner decision 211 answer 5 */
      followUpThresholdDays: 9,
      opportunityId: opportunity.id,
      insuranceLine: 'Property All Risks',
    },
  });
  const insurer = await makeInsurer(`Endorsement E2E ${tag} ins ${rand}`);
  await prisma.rFQInsurer.create({
    data: {
      rfqId: rfq.id,
      insurerId: insurer.id,
      status: 'SENT',
      // OWNER DECISION 167/11 — a SENT row carries its send time, and
      // `RFQInsurer_sent_carries_its_time` refuses it otherwise. `sentAt` used to come from a
      // column DEFAULT; that default is gone, because the application stamps it when an officer
      // marks the request sent. A fixture naming the status has to name the time too.
      sentAt: new Date(),
    },
  });
  return {
    opportunityId: opportunity.id,
    rfqId: rfq.id,
    insurerId: insurer.id,
  };
}

/** Place + issue + check + deliver + acknowledge — an ACTIVE policy with an
 * explicit period, ready for a Process 22 endorsement. `commissionRatePercent`
 * on the placed quote is 12 (drives the commission reversal). */
async function activePolicy(
  app: INestApplication<App>,
  placerToken: string,
  checkerToken: string,
  ownerUserId: string,
  tag: string,
  period: { inceptionDate: string; expiryDate: string },
): Promise<{ policyId: string }> {
  const { opportunityId, rfqId, insurerId } = await buildOpportunity(
    ownerUserId,
    tag,
  );
  const quote = await request(app.getHttpServer())
    .post('/quotations')
    .set(bearer(placerToken))
    .send({
      rfqId,
      insurerId,
      premium: '120000.000',
      commissionRatePercent: '12',
    })
    .expect(201);
  const drafted = await request(app.getHttpServer())
    .post('/recommendations')
    .set(bearer(placerToken))
    .send({
      opportunityId,
      recommendedQuotationId: (quote.body as QuotationChainBody).current.id,
      rationale: 'A long enough written summary to pass the length check.',
      rationaleFactors: FACTORS,
    })
    .expect(201);
  await request(app.getHttpServer())
    .post(`/recommendations/${(drafted.body as { id: string }).id}/send`)
    .set(bearer(placerToken))
    .expect(201);
  await request(app.getHttpServer())
    .post('/client-decisions')
    .set(bearer(placerToken))
    .send({
      opportunityId,
      decision: 'ACCEPT',
      evidenceType: 'e-signature',
      evidenceRef: `env-${tag}`,
    })
    .expect(201);

  const placed = await request(app.getHttpServer())
    .post('/policies')
    .set(bearer(placerToken))
    .send({ opportunityId, ...period })
    .expect(201);
  const policyId = (placed.body as PolicyBody).id;
  const policyNumber = `POL-END-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  await request(app.getHttpServer())
    .post(`/policies/${policyId}/issuance`)
    .set(bearer(placerToken))
    .send({
      policyNumber,
      issuedPremium: '120000.000',
      schedule: ISSUED_SCHEDULE,
      documents: [],
      ...ISSUANCE_RULES,
    })
    .expect(201);
  await request(app.getHttpServer())
    .post(`/policies/${policyId}/checking`)
    .set(bearer(checkerToken))
    .send({ requestedCoverage: ISSUED_SCHEDULE })
    .expect(201);
  await request(app.getHttpServer())
    .post(`/policies/${policyId}/delivery`)
    .set(bearer(placerToken))
    .send({ method: 'courier', recipient: 'Acme Risk Dept' })
    .expect(201);
  const acked = await request(app.getHttpServer())
    .post(`/policies/${policyId}/delivery/acknowledge-receipt`)
    .set(bearer(placerToken))
    .send({})
    .expect(201);
  expect((acked.body as PolicyBody).status).toBe('ACTIVE');
  return { policyId };
}

async function advanceToInsurerConfirmed(
  app: INestApplication<App>,
  token: string,
  endorsementId: string,
): Promise<void> {
  await request(app.getHttpServer())
    .post(`/endorsements/${endorsementId}/advance`)
    .set(bearer(token))
    .send({})
    .expect(201);
  await request(app.getHttpServer())
    .post(`/endorsements/${endorsementId}/advance`)
    .set(bearer(token))
    .send({})
    .expect(201);
}

describe('Endorsement Management (e2e) — backlog Part C #22', () => {
  afterAll(async () => {
    if (sharedApp) await sharedApp.close();
    sharedApp = undefined;
  });

  it('positive endorsement: walks the lifecycle, applies the insurer-confirmed premium, and opens a NEW schedule version', async () => {
    const app = await boot();
    const plc = await makeUser(
      app,
      'end-plc',
      'PLACEMENT_TECHNICAL_OFFICER',
      'SALES_RELATIONSHIP_OFFICER',
    );
    const chk = await makeUser(app, 'end-chk', 'POLICY_CHECKING_OFFICER');

    const { policyId } = await activePolicy(
      app,
      plc.accessToken,
      chk.accessToken,
      plc.userId,
      'pos',
      { inceptionDate: '2026-10-01', expiryDate: '2027-10-01' },
    );

    const requested = await request(app.getHttpServer())
      .post(`/policies/${policyId}/endorsements`)
      .set(bearer(plc.accessToken))
      .send({
        type: 'POSITIVE',
        changeType: 'sum_insured_increase',
        premiumAmount: '2500.000',
        effectiveFrom: '2026-12-01',
        targetCoverage: {
          limits: { buildings: '6500000.000', contents: '1200000.000' },
          sumsInsured: { total: '7700000.000' },
          namedPerils: ['fire', 'flood', 'theft'],
          extensions: ['debris removal'],
        },
      })
      .expect(201);
    const endo = requested.body as EndorsementBody;
    expect(endo.status).toBe('REQUESTED');
    expect(endo.type).toBe('POSITIVE');
    expect(endo.premiumAdjustment).toBe('2500.000');
    expect(endo.requestedByUserId).toBe(plc.userId);

    await advanceToInsurerConfirmed(app, plc.accessToken, endo.id);

    // the insurer finally confirmed a slightly higher figure
    const calculated = await request(app.getHttpServer())
      .post(`/endorsements/${endo.id}/calculate-adjustment`)
      .set(bearer(plc.accessToken))
      .send({ premiumAmount: '2600.000' })
      .expect(201);
    const cBody = calculated.body as EndorsementBody;
    expect(cBody.status).toBe('FINANCIAL_ADJUSTMENT_CALCULATED');
    expect(cBody.premiumAdjustment).toBe('2600.000');
    expect(cBody.refund).toBeNull();
    expect(cBody.commissionReversal).toBeNull();

    const applied = await request(app.getHttpServer())
      .post(`/endorsements/${endo.id}/apply`)
      .set(bearer(plc.accessToken))
      .expect(201);
    expect((applied.body as EndorsementBody).status).toBe('APPLIED');
    expect((applied.body as EndorsementBody).scheduleVersioned).toBe(true);

    // the prior schedule is closed at the endorsement date, a new one opens
    const policy = await request(app.getHttpServer())
      .get(`/policies/${policyId}`)
      .set(bearer(plc.accessToken))
      .expect(200);
    const schedules = (policy.body as PolicyBody).schedules;
    expect(schedules).toHaveLength(2);
    const opened = schedules.find((s) => s.sourceEndorsementId === endo.id);
    const closed = schedules.find((s) => s.sourceEndorsementId === null);
    expect(opened).toBeDefined();
    expect(opened?.effectiveTo).toBeNull();
    expect(opened?.sumsInsured).toMatchObject({ total: '7700000.000' });
    expect(closed?.effectiveTo).not.toBeNull();

    await request(app.getHttpServer())
      .post(`/endorsements/${endo.id}/notify-client`)
      .set(bearer(plc.accessToken))
      .expect(201);

    // every status move went through the engine: REQUESTED->SUBMITTED_TO_INSURER
    // ->INSURER_CONFIRMED->FINANCIAL_ADJUSTMENT_CALCULATED->APPLIED->CLIENT_NOTIFIED
    const rows = await prisma.auditLogEntry.count({
      where: {
        entityType: 'Endorsement',
        entityId: endo.id,
        action: 'TRANSITION',
      },
    });
    expect(rows).toBe(5);
  });

  it('negative endorsement above the threshold: refund is maker/checker-gated; the raiser cannot self-approve', async () => {
    const app = await boot();
    const plc = await makeUser(
      app,
      'end-neg-plc',
      'PLACEMENT_TECHNICAL_OFFICER',
      'SALES_RELATIONSHIP_OFFICER',
    );
    const chk = await makeUser(app, 'end-neg-chk', 'POLICY_CHECKING_OFFICER');
    const mgr = await makeUser(app, 'end-neg-mgr', 'BRANCH_DEPARTMENT_MANAGER');

    const { policyId } = await activePolicy(
      app,
      plc.accessToken,
      chk.accessToken,
      plc.userId,
      'neg',
      { inceptionDate: '2026-10-01', expiryDate: '2027-10-01' },
    );

    const requested = await request(app.getHttpServer())
      .post(`/policies/${policyId}/endorsements`)
      .set(bearer(plc.accessToken))
      .send({
        type: 'NEGATIVE',
        changeType: 'remove_vehicle',
        premiumAmount: '9000.000',
        effectiveFrom: '2026-12-01',
      })
      .expect(201);
    const endo = requested.body as EndorsementBody;
    expect(endo.premiumAdjustment).toBe('-9000.000');

    await advanceToInsurerConfirmed(app, plc.accessToken, endo.id);

    // Module 9 item 2: the share is taken at the recorded rate of the day of issue, never the quotation's.
    const rated = await prisma.policy.findUniqueOrThrow({
      where: { id: policyId },
      select: { insurerId: true, insuranceLine: true },
    });
    const rates = await makeUser(
      app,
      'end-neg-rate',
      'BRANCH_DEPARTMENT_MANAGER',
    );
    await request(app.getHttpServer())
      .post('/commission/agreements')
      .set(bearer(rates.accessToken))
      .send({ ...rated, ratePercent: '12', effectiveFrom: '2020-01-01' })
      .expect(201);

    const calculated = await request(app.getHttpServer())
      .post(`/endorsements/${endo.id}/calculate-adjustment`)
      .set(bearer(plc.accessToken))
      .send({})
      .expect(201);
    const cBody = calculated.body as EndorsementBody;
    expect(cBody.status).toBe('REFUND_APPROVAL_PENDING');
    expect(cBody.refund?.needsApproval).toBe(true);
    expect(cBody.refund?.amount).toBe('9000.000');
    expect(cBody.refund?.raisedByUserId).toBe(plc.userId);
    // commission reversal tied 1:1: 9000.000 × 12% = 1080.000
    expect(cBody.commissionReversal?.amount).toBe('1080.000');

    // cannot apply directly while an approval is pending
    await request(app.getHttpServer())
      .post(`/endorsements/${endo.id}/apply`)
      .set(bearer(plc.accessToken))
      .expect(422);

    const refundId = cBody.refund?.id as string;

    /*
     * ROW 68 — STEP-UP ON THE REFUND APPROVAL, AND IT MADE THE ASSERTION BELOW AMBIGUOUS.
     * Re-pointed 2026-11-06 (module 0-c batch 6b).
     *
     * `@RequireStepUp()` refuses with **403**, which is the same status the maker/checker guard
     * uses. So "the officer who raised it cannot approve it" would have gone on passing even if
     * duty segregation were deleted — the step-up guard would have refused the raiser anyway,
     * because they had not stepped up. **A test that cannot distinguish the two controls is no
     * longer evidence for either**, and that is a defect this decoration introduced rather than
     * found.
     *
     * So the raiser STEPS UP FIRST. Their 403 is then unambiguously the segregation refusal, which
     * is the thing this test exists to prove.
     */
    await request(app.getHttpServer())
      .post('/auth/step-up')
      .set(bearer(plc.accessToken))
      .send({
        password: PASSWORD,
        code: await freshTotp(plc.totpSecret),
      })
      .expect(200);

    // maker/checker: the officer who raised it cannot approve it — and now that is the ONLY
    // control that can be refusing, because the step-up above is satisfied.
    await request(app.getHttpServer())
      .post(`/refunds/${refundId}/approve`)
      .set(bearer(plc.accessToken))
      .expect(403);

    // THE STEP-UP ITSELF, proven on the checker: a manager who may approve, and has not
    // re-authenticated, is refused. Remove `@RequireStepUp()` from the route and this fails,
    // because the approval goes through unchallenged.
    await request(app.getHttpServer())
      .post(`/refunds/${refundId}/approve`)
      .set(bearer(mgr.accessToken))
      .expect(403);

    await request(app.getHttpServer())
      .post('/auth/step-up')
      .set(bearer(mgr.accessToken))
      .send({
        password: PASSWORD,
        code: await freshTotp(mgr.totpSecret),
      })
      .expect(200);

    const approved = await request(app.getHttpServer())
      .post(`/refunds/${refundId}/approve`)
      .set(bearer(mgr.accessToken))
      .expect(201);
    const aBody = approved.body as EndorsementBody;
    expect(aBody.status).toBe('APPLIED');
    expect(aBody.refund?.approvedByUserId).toBe(mgr.userId);
    expect(aBody.scheduleVersioned).toBe(true);

    // a second approval is refused
    await request(app.getHttpServer())
      .post(`/refunds/${refundId}/approve`)
      .set(bearer(mgr.accessToken))
      .expect(422);
  });

  it('cancellation: pro-rata return premium, auto-clears below the threshold, applies and cancels the Policy', async () => {
    const app = await boot();
    const plc = await makeUser(
      app,
      'end-canc-plc',
      'PLACEMENT_TECHNICAL_OFFICER',
      'SALES_RELATIONSHIP_OFFICER',
    );
    const chk = await makeUser(app, 'end-canc-chk', 'POLICY_CHECKING_OFFICER');
    /*
     * ⚠️ NO COMPLIANCE OFFICER ANY MORE. `end-canc-comp` existed for ONE call — opening the
     * governed rate window — and owner decision 167/7 moved `commission-rate.manage` to the
     * manager. An unused actor would be a role this test claims to need and does not, which the
     * lint refused by name.
     */
    const fin = await makeUser(
      app,
      'end-canc-fin',
      'FINANCE_COLLECTIONS_OFFICER',
    );

    const { policyId } = await activePolicy(
      app,
      plc.accessToken,
      chk.accessToken,
      plc.userId,
      'canc',
      { inceptionDate: '2026-10-01', expiryDate: '2027-10-01' },
    );

    // Process 36 — a governed commission entry exists for this policy before
    // the cancellation, so the auto-flip has something to act on.
    const pol = await prisma.policy.findUniqueOrThrow({
      where: { id: policyId },
      select: { insurerId: true, insuranceLine: true },
    });
    /*
     * 🔴 OWNER DECISION 167/7 — THE ACTOR CHANGED. This opened the rate window as the COMPLIANCE
     * OFFICER, which was right until «"فتح نافذة نسبة العمولة" تُشال من الدور الجاهز للالتزام»:
     * `commission-rate.manage` is `[MANAGER]` now, so Compliance answers 403 here. ⛔ The
     * assertion is NOT loosened to accept the 403 — a rate window still has to be openable, or
     * everything downstream measures an empty table.
     */
    const rateMgr = await makeUser(
      app,
      'end-canc-rate-mgr',
      'BRANCH_DEPARTMENT_MANAGER',
    );
    await request(app.getHttpServer())
      .post('/commission/agreements')
      .set(bearer(rateMgr.accessToken))
      .send({
        insurerId: pol.insurerId,
        insuranceLine: pol.insuranceLine,
        ratePercent: '12',
        effectiveFrom: '2026-01-01',
      })
      .expect(201);
    const calcEntry = await request(app.getHttpServer())
      .post('/commission/entries')
      .set(bearer(fin.accessToken))
      .send({ policyId })
      .expect(201);
    const entryId = (calcEntry.body as { id: string; amount: string }).id;
    expect((calcEntry.body as { amount: string }).amount).toBe('14400.000'); // 120000 x 12%
    expect((calcEntry.body as { status: string }).status).toBe('outstanding');

    // cancel ~6 days before expiry -> 120000 × 6/365 ≈ 1972 (< 5000 threshold)
    const requested = await request(app.getHttpServer())
      .post(`/policies/${policyId}/cancellation`)
      .set(bearer(plc.accessToken))
      .send({
        reason: 'Client sold the insured premises and no longer needs cover.',
        basis: 'pro_rata',
        effectiveFrom: '2027-09-25',
      })
      .expect(201);
    const endo = requested.body as EndorsementBody;
    expect(endo.type).toBe('NEGATIVE');
    expect(endo.changeType).toBe('cancellation');
    expect(endo.cancellation?.basis).toBe('pro_rata');
    expect(Number(endo.cancellation?.returnPremium)).toBeGreaterThan(0);
    expect(Number(endo.cancellation?.returnPremium)).toBeLessThan(5000);
    expect(endo.premiumAdjustment.startsWith('-')).toBe(true);

    await advanceToInsurerConfirmed(app, plc.accessToken, endo.id);

    const calculated = await request(app.getHttpServer())
      .post(`/endorsements/${endo.id}/calculate-adjustment`)
      .set(bearer(plc.accessToken))
      .send({})
      .expect(201);
    const cBody = calculated.body as EndorsementBody;
    expect(cBody.status).toBe('FINANCIAL_ADJUSTMENT_CALCULATED');
    expect(cBody.refund?.needsApproval).toBe(false);
    expect(cBody.commissionReversal).not.toBeNull();

    // Process 36 — the commission reversal is reflected onto the ledger entry.
    // The pro-rata reversal (~6 days of a 12% book) is far below the 14400
    // earned commission, so this is a PARTIAL reversal: reversedAmount is
    // stamped but status stays 'outstanding'.
    const entryAfter = await request(app.getHttpServer())
      .get(`/commission/entries/${entryId}`)
      .set(bearer(fin.accessToken))
      .expect(200);
    const ea = entryAfter.body as {
      status: string;
      reversedAmount: string | null;
      reversedAt: string | null;
      reversalReason: string | null;
    };
    expect(ea.status).toBe('outstanding');
    expect(ea.reversedAmount).not.toBeNull();
    expect(Number(ea.reversedAmount)).toBeGreaterThan(0);
    expect(Number(ea.reversedAmount)).toBeLessThan(14400);
    expect(ea.reversedAt).not.toBeNull();
    expect(ea.reversalReason).toBeTruthy();

    const applied = await request(app.getHttpServer())
      .post(`/endorsements/${endo.id}/apply`)
      .set(bearer(plc.accessToken))
      .expect(201);
    expect((applied.body as EndorsementBody).status).toBe('APPLIED');
    // cover ends — no successor schedule
    expect((applied.body as EndorsementBody).scheduleVersioned).toBe(false);

    const policy = await request(app.getHttpServer())
      .get(`/policies/${policyId}`)
      .set(bearer(plc.accessToken))
      .expect(200);
    expect((policy.body as PolicyBody).status).toBe('CANCELLED');

    const notified = await request(app.getHttpServer())
      .post(`/endorsements/${endo.id}/notify-client`)
      .set(bearer(plc.accessToken))
      .expect(201);
    expect(
      (notified.body as EndorsementBody).cancellation?.clientNotifiedAt,
    ).not.toBeNull();

    const list = await request(app.getHttpServer())
      .get(`/policies/${policyId}/endorsements`)
      .set(bearer(plc.accessToken))
      .expect(200);
    expect(list.body as EndorsementBody[]).toHaveLength(1);
  });

  it('rejects an endorsement on a policy that is not ACTIVE', async () => {
    const app = await boot();
    const plc = await makeUser(
      app,
      'end-inactive-plc',
      'PLACEMENT_TECHNICAL_OFFICER',
      'SALES_RELATIONSHIP_OFFICER',
    );

    // build only as far as PLACEMENT_CONFIRMED (never issued / made ACTIVE)
    const { opportunityId, rfqId, insurerId } = await buildOpportunity(
      plc.userId,
      'inactive',
    );
    const quote = await request(app.getHttpServer())
      .post('/quotations')
      .set(bearer(plc.accessToken))
      .send({
        rfqId,
        insurerId,
        premium: '120000.000',
        commissionRatePercent: '12',
      })
      .expect(201);
    const drafted = await request(app.getHttpServer())
      .post('/recommendations')
      .set(bearer(plc.accessToken))
      .send({
        opportunityId,
        recommendedQuotationId: (quote.body as QuotationChainBody).current.id,
        rationale: 'A long enough written summary to pass the length check.',
        rationaleFactors: FACTORS,
      })
      .expect(201);
    await request(app.getHttpServer())
      .post(`/recommendations/${(drafted.body as { id: string }).id}/send`)
      .set(bearer(plc.accessToken))
      .expect(201);
    await request(app.getHttpServer())
      .post('/client-decisions')
      .set(bearer(plc.accessToken))
      .send({
        opportunityId,
        decision: 'ACCEPT',
        evidenceType: 'e-signature',
        evidenceRef: 'env-inactive',
      })
      .expect(201);
    const placed = await request(app.getHttpServer())
      .post('/policies')
      .set(bearer(plc.accessToken))
      .send({
        opportunityId,
        inceptionDate: '2026-10-01',
        expiryDate: '2027-10-01',
      })
      .expect(201);
    const policyId = (placed.body as PolicyBody).id;

    await request(app.getHttpServer())
      .post(`/policies/${policyId}/endorsements`)
      .set(bearer(plc.accessToken))
      .send({
        type: 'POSITIVE',
        changeType: 'address_change',
        premiumAmount: '0.000',
        effectiveFrom: '2026-12-01',
      })
      .expect(422);
  });
});
