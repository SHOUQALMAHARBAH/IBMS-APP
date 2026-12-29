import { afterAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { ensureRole, prisma } from './tenant-prisma';
import { ISSUANCE_RULES } from './issuance-fixture';
import { type RoleName } from '@ibms/db';
import { createTestApp } from './utils/test-app';
import { textsKeptWith } from './utils/history-text';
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
interface AgreementBody {
  id: string;
  insurerId: string;
  insuranceLine: string;
  ratePercent: string;
  vatRatePercent: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  isOpen: boolean;
}
interface EntryBody {
  id: string;
  policyId: string;
  commissionAgreementId: string | null;
  amount: string;
  vatRatePercent: string;
  vatAmount: string;
  grossAmount: string;
  overrideAmount: string | null;
  effectiveAmount: string;
  status: string;
  isManualOverride: boolean;
  overrideReason: string | null;
  overrideRequestedByUserId: string | null;
  overrideApprovedByUserId: string | null;
  overridePending: boolean;
  paidAmount: string | null;
  paidAt: string | null;
  paymentReference: string | null;
  reversedAmount: string | null;
  reversedAt: string | null;
  reversalReason: string | null;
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
): Promise<{ accessToken: string; userId: string }> {
  const email = uniqueEmail(label);
  await request(app.getHttpServer())
    .post('/auth/signup')
    .send({ fullName: 'Commission E2E User', email, password: PASSWORD })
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

/** An issued policy: line "Property All Risks", issuedPremium 120000.000,
 * inceptionDate 2026-10-01. Returns its id + insurer id. */
async function issuedPolicy(
  app: INestApplication<App>,
  placerToken: string,
  checkerToken: string,
  ownerUserId: string,
  tag: string,
): Promise<{ policyId: string; insurerId: string }> {
  const rand = Math.random().toString(36).slice(2, 8);
  const customer = await prisma.customer.create({
    data: {
      customerType: 'CORPORATE',
      legalName: `Commission E2E ${tag} ${rand}`,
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
  const insurer = await makeInsurer(`Commission E2E ${tag} ins ${rand}`);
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

  const quote = await request(app.getHttpServer())
    .post('/quotations')
    .set(bearer(placerToken))
    .send({
      rfqId: rfq.id,
      insurerId: insurer.id,
      premium: '120000.000',
      commissionRatePercent: '12',
    })
    .expect(201);
  const drafted = await request(app.getHttpServer())
    .post('/recommendations')
    .set(bearer(placerToken))
    .send({
      opportunityId: opportunity.id,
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
      opportunityId: opportunity.id,
      decision: 'ACCEPT',
      evidenceType: 'e-signature',
      evidenceRef: `com-${tag}`,
    })
    .expect(201);

  const placed = await request(app.getHttpServer())
    .post('/policies')
    .set(bearer(placerToken))
    .send({
      opportunityId: opportunity.id,
      inceptionDate: '2026-10-01',
      expiryDate: '2027-10-01',
    })
    .expect(201);
  const policyId = (placed.body as { id: string }).id;
  await request(app.getHttpServer())
    .post(`/policies/${policyId}/issuance`)
    .set(bearer(placerToken))
    .send({
      policyNumber: `POL-COM-${Date.now()}-${rand}`,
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

  return { policyId, insurerId: insurer.id };
}

describe('Commission Calculation (e2e) — backlog Part C #35', () => {
  afterAll(async () => {
    if (sharedApp) await sharedApp.close();
    sharedApp = undefined;
  });

  it('applies the governed rate, records one entry per policy, and runs the override maker/checker', async () => {
    const app = await boot();
    const plc = await makeUser(
      app,
      'com-plc',
      'PLACEMENT_TECHNICAL_OFFICER',
      'SALES_RELATIONSHIP_OFFICER',
    );
    const chk = await makeUser(app, 'com-chk', 'POLICY_CHECKING_OFFICER');
    const fin = await makeUser(app, 'com-fin', 'FINANCE_COLLECTIONS_OFFICER');
    const comp = await makeUser(app, 'com-comp', 'COMPLIANCE_OFFICER');
    const mgr = await makeUser(app, 'com-mgr', 'BRANCH_DEPARTMENT_MANAGER');
    // a dual-hatted user: can raise (Finance) AND approve (Manager) — used to
    // exercise assertDifferentActors, not just the permission guard
    const finMgr = await makeUser(
      app,
      'com-finmgr',
      'FINANCE_COLLECTIONS_OFFICER',
      'BRANCH_DEPARTMENT_MANAGER',
    );

    const { policyId, insurerId } = await issuedPolicy(
      app,
      plc.accessToken,
      chk.accessToken,
      plc.userId,
      'main',
    );

    // no agreement yet -> calculate is a 422
    await request(app.getHttpServer())
      .post('/commission/entries')
      .set(bearer(fin.accessToken))
      .send({ policyId })
      .expect(422);

    // Finance cannot alter the rate table
    await request(app.getHttpServer())
      .post('/commission/agreements')
      .set(bearer(fin.accessToken))
      .send({
        insurerId,
        insuranceLine: 'Property All Risks',
        ratePercent: '15',
      })
      .expect(403);

    // The MANAGER opens a governed window covering the policy's inception
    /*
     * 🔴 OWNER DECISION 167/7 — THE ACTOR CHANGED, AND THE TEST IS CORRECTED RATHER THAN RELAXED.
     *
     * This opened the governed window as the COMPLIANCE OFFICER, which was right until her
     * ruling: «"فتح نافذة نسبة العمولة" تُشال من الدور الجاهز للالتزام؛ الالتزام يرى النسب ولا
     * يغيّرها». `commission-rate.manage` is `[MANAGER]` now, so Compliance answers 403 here —
     * which is the ruling working, not a regression.
     *
     * ⛔ The assertion was NOT loosened to accept a 403. A rate window still has to be openable
     * by somebody, or every test downstream of one would be measuring an empty table.
     */
    const ag = await request(app.getHttpServer())
      .post('/commission/agreements')
      .set(bearer(mgr.accessToken))
      .send({
        insurerId,
        insuranceLine: 'Property All Risks',
        ratePercent: '15',
        vatRatePercent: '16',
        effectiveFrom: '2026-01-01',
      })
      .expect(201);
    expect((ag.body as AgreementBody).ratePercent).toBe('15.00');
    expect((ag.body as AgreementBody).vatRatePercent).toBe('16.00');
    expect((ag.body as AgreementBody).isOpen).toBe(true);

    // a non-Finance actor cannot calculate
    await request(app.getHttpServer())
      .post('/commission/entries')
      .set(bearer(plc.accessToken))
      .send({ policyId })
      .expect(403);

    // Finance applies the governed rate: 120000 x 15% = 18000
    const calc = await request(app.getHttpServer())
      .post('/commission/entries')
      .set(bearer(fin.accessToken))
      .send({ policyId })
      .expect(201);
    const entry = calc.body as EntryBody;
    expect(entry.amount).toBe('18000.000');
    expect(entry.effectiveAmount).toBe('18000.000');
    expect(entry.commissionAgreementId).toBe((ag.body as AgreementBody).id);
    expect(entry.isManualOverride).toBe(false);
    expect(entry.status).toBe('outstanding');
    // Process 36 — VAT snapshotted from the agreement (16%): 18000 x 16% = 2880
    expect(entry.vatRatePercent).toBe('16.00');
    expect(entry.vatAmount).toBe('2880.000');
    expect(entry.grossAmount).toBe('20880.000');
    expect(entry.paidAmount).toBeNull();
    expect(entry.reversedAmount).toBeNull();

    // write-once: a re-calc returns the same entry
    const recalc = await request(app.getHttpServer())
      .post('/commission/entries')
      .set(bearer(fin.accessToken))
      .send({ policyId })
      .expect(201);
    expect((recalc.body as EntryBody).id).toBe(entry.id);

    // the dual-hatted user raises a manual override
    const reason = 'Negotiated a lower book rate for this key account renewal.';
    const raised = await request(app.getHttpServer())
      .post(`/commission/entries/${entry.id}/override`)
      .set(bearer(finMgr.accessToken))
      .send({ overrideAmount: '12000.000', reason })
      .expect(201);
    const pending = raised.body as EntryBody;
    expect(pending.isManualOverride).toBe(true);
    expect(pending.overrideAmount).toBe('12000.000');
    expect(pending.amount).toBe('18000.000'); // governed still governs
    expect(pending.effectiveAmount).toBe('18000.000');
    expect(pending.overridePending).toBe(true);
    expect(pending.overrideApprovedByUserId).toBeNull();

    // the raiser cannot approve their own override — 403 from assertDifferentActors
    await request(app.getHttpServer())
      .post(`/commission/entries/${entry.id}/override/approve`)
      .set(bearer(finMgr.accessToken))
      .expect(403);
    // a Finance-only actor cannot approve at all (missing the permission)
    await request(app.getHttpServer())
      .post(`/commission/entries/${entry.id}/override/approve`)
      .set(bearer(fin.accessToken))
      .expect(403);

    // a distinct Manager approves: overrideAmount becomes the effective amount
    const approved = await request(app.getHttpServer())
      .post(`/commission/entries/${entry.id}/override/approve`)
      .set(bearer(mgr.accessToken))
      .expect(201);
    const done = approved.body as EntryBody;
    expect(done.overrideApprovedByUserId).toBe(mgr.userId);
    expect(done.amount).toBe('12000.000');
    expect(done.effectiveAmount).toBe('12000.000');
    expect(done.overridePending).toBe(false);
    // Process 36 — VAT recomputed against the frozen 16% rate: 12000 x 16%
    expect(done.vatAmount).toBe('1920.000');
    expect(done.grossAmount).toBe('13920.000');

    // idempotent: the same approver again is a no-op 201
    await request(app.getHttpServer())
      .post(`/commission/entries/${entry.id}/override/approve`)
      .set(bearer(mgr.accessToken))
      .expect(201);

    // reads (financial-report.view — Manager holds it)
    const listed = await request(app.getHttpServer())
      .get(`/commission/entries?policyId=${policyId}`)
      .set(bearer(mgr.accessToken))
      .expect(200);
    expect((listed.body as EntryBody[]).map((e) => e.id)).toEqual([entry.id]);
    const got = await request(app.getHttpServer())
      .get(`/commission/entries/${entry.id}`)
      .set(bearer(mgr.accessToken))
      .expect(200);
    expect((got.body as EntryBody).effectiveAmount).toBe('12000.000');

    // --- Process 36: reconcile the entry against an insurer statement -----

    // a non-Finance actor cannot reconcile
    await request(app.getHttpServer())
      .post(`/commission/entries/${entry.id}/settle`)
      .set(bearer(plc.accessToken))
      .send({ statementAmount: '12000.000', paymentReference: 'STMT-COM-1' })
      .expect(403);

    // a statement figure that does not match the recorded commission -> 422
    await request(app.getHttpServer())
      .post(`/commission/entries/${entry.id}/settle`)
      .set(bearer(fin.accessToken))
      .send({ statementAmount: '11000.000', paymentReference: 'STMT-COM-1' })
      .expect(422);

    // Finance reconciles at the exact (override) amount -> paid
    const settled = await request(app.getHttpServer())
      .post(`/commission/entries/${entry.id}/settle`)
      .set(bearer(fin.accessToken))
      .send({ statementAmount: '12000.000', paymentReference: 'STMT-COM-1' })
      .expect(201);
    const paid = settled.body as EntryBody;
    expect(paid.status).toBe('paid');
    expect(paid.paidAmount).toBe('12000.000');
    expect(paid.paymentReference).toBe('STMT-COM-1');
    expect(paid.paidAt).not.toBeNull();

    // idempotent: the same statement figure + reference resumes
    const reSettled = await request(app.getHttpServer())
      .post(`/commission/entries/${entry.id}/settle`)
      .set(bearer(fin.accessToken))
      .send({ statementAmount: '12000.000', paymentReference: 'STMT-COM-1' })
      .expect(201);
    expect((reSettled.body as EntryBody).status).toBe('paid');

    // a raised-override on a paid entry is refused
    await request(app.getHttpServer())
      .post(`/commission/entries/${entry.id}/override`)
      .set(bearer(fin.accessToken))
      .send({ overrideAmount: '9000.000', reason: 'too late to change this' })
      .expect(422);

    // audit: CREATE + APPROVE + the settle UPDATE row for this entry
    const auditRows = await prisma.auditLogEntry.findMany({
      where: { entityType: 'CommissionLedgerEntry', entityId: entry.id },
    });
    const actions = auditRows.map((r) => r.action).sort();
    expect(actions).toContain('CREATE');
    expect(actions).toContain('APPROVE');
    expect(actions).toContain('UPDATE');
    const approveRow = auditRows.find((r) => r.action === 'APPROVE');
    // What somebody typed is kept beside the trail, not in it (owner decision 240).
    const typed = async (row: { id: string } | undefined) =>
      (await textsKeptWith(app, row ? [row] : [])).map((t) => t.text);
    expect(await typed(approveRow)).toContain(reason);
    const updated = await Promise.all(
      auditRows.filter((r) => r.action === 'UPDATE').map(typed),
    );
    expect(updated.flat()).toContain('STMT-COM-1');

    // supersede: a new window closes the '15' one
    await request(app.getHttpServer())
      .post('/commission/agreements')
      .set(bearer(mgr.accessToken))
      .send({
        insurerId,
        insuranceLine: 'Property All Risks',
        ratePercent: '10',
        effectiveFrom: '2026-06-01',
      })
      .expect(201);
    const agreements = await request(app.getHttpServer())
      .get(`/commission/agreements?insurerId=${insurerId}`)
      .set(bearer(mgr.accessToken))
      .expect(200);
    const rows = agreements.body as AgreementBody[];
    expect(rows).toHaveLength(2);
    const open = rows.filter((r) => r.isOpen);
    expect(open).toHaveLength(1);
    expect(open[0]?.ratePercent).toBe('10.00');
    const closed = rows.find((r) => !r.isOpen);
    expect(closed?.ratePercent).toBe('15.00');
    expect(closed?.effectiveTo).toBe('2026-06-01T00:00:00.000Z');

    // the insurer helper list includes our insurer
    const insurers = await request(app.getHttpServer())
      .get('/commission/insurers')
      .set(bearer(mgr.accessToken))
      .expect(200);
    expect(
      (insurers.body as { id: string }[]).some((i) => i.id === insurerId),
    ).toBe(true);

    /*
     * ✅ OWNER DECISION 181 RULING 1 — «الالتزام يرى النسب ولا يغيّرها» IS TRUE ON THE WIRE NOW.
     *
     * 🔴 THIS BLOCK ASSERTED TWO 403s UNTIL 2026-12-01, AND SAYING SO IS THE POINT. Its own note
     * read: *«whether that is what she meant turns on one word … if it refers only to the manage
     * code, the seed row wants `roles: [COMPLIANCE, MANAGER]` and this assertion flips»*, and
     * *«both directions of this test fail loudly the day she rules»*. She ruled, and it did.
     *
     * Decision 181 ruling 1 grants the ready-made compliance role `commission-rate.read` and NOT
     * `commission-rate.manage`. So both GETs answer, and the one word her ruling turns on is
     * settled in the direction the read clause asked for.
     */
    await request(app.getHttpServer())
      .get('/commission/insurers')
      .set(bearer(comp.accessToken))
      .expect(200);
    const compAgreements = await request(app.getHttpServer())
      .get(`/commission/agreements?insurerId=${insurerId}`)
      .set(bearer(comp.accessToken))
      .expect(200);
    /*
     * ⚠️ AND THE BODY IS READ, NOT ONLY THE STATUS. «يرى النسب» is about seeing the figures: a 200
     * carrying an empty list would satisfy a status-only assertion and would not be her ruling.
     * The two rows the manager just read above are the two Compliance must now see.
     */
    expect(compAgreements.body as AgreementBody[]).toHaveLength(2);
    expect(
      (compAgreements.body as AgreementBody[]).map((r) => r.ratePercent).sort(),
    ).toEqual(['10.00', '15.00']);

    /*
     * ⛔ AND THE OTHER HALF OF HER SENTENCE — «ولا يغيّرها». The grant is a READ. A test that only
     * proved the reading works would pass against a seed that had handed Compliance the manage
     * code back, which is the ruling 167/7 removed.
     */
    await request(app.getHttpServer())
      .post('/commission/agreements')
      .set(bearer(comp.accessToken))
      .send({
        insurerId,
        insuranceLine: 'Motor',
        ratePercent: '12.00',
        effectiveFrom: '2026-07-01T00:00:00.000Z',
      })
      .expect(403);
  });
});
