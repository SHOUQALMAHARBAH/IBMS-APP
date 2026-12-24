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
interface RecommendationBody {
  id: string;
  /** F8 — the recommendation must NAME the insurer it recommends. The view
   *  returned the raw Prisma join, so `insurer.name` was undefined and
   *  `RecommendationSection.tsx` rendered a blank name on the one screen whose
   *  job is telling a client which insurer to go with. */
  recommendedQuotation: {
    insurerId: string;
    insurer: { name?: string; nameAr?: string | null };
  };
  approvalRequired: boolean;
  conflictOfInterestFlagged: boolean;
  coiCompetingQuotationId: string | null;
  coiCommissionDiffPercent: string | null;
  approvedByUserId: string | null;
  sentToClientAt: string | null;
  /** OWNER DECISION 178/180 — CODES, never prose. */
  blockedFromSend: string[];
  conflictOfInterestDisclosure: { id: string } | null;
}

/*
 * 🔴 SIX READY REASONS, NOT SIX SENTENCES — owner decision 167 ruling 12, built in message 74
 * row 7k. The obligation to address all six is unchanged; what changed is HOW each is answered.
 *
 * ⚠️ THE CODE IS CHECKED PER FACTOR: «LOWEST_OFFERED» is the DEDUCTIBLE's reason and is refused
 * under `coverage`, deliberately — a single union over all six would accept it there.
 *
 * ⛔ No `note`: the optional one is optional, and a fixture that always sent one would stop this
 * suite from exercising the shape a broker who picks a reason and says nothing more produces.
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
    .send({ fullName: 'Recommendation E2E User', email, password: PASSWORD })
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

/** Build a COMPARISON_BUILT Opportunity owned by `ownerUserId` with an RFQ
 * and the given insurers shortlisted. Returns ids to hang quotes / a
 * recommendation off. */
async function buildOpportunity(
  ownerUserId: string,
  insurerCount: number,
  tag: string,
  languagePreference?: 'AR' | 'EN',
): Promise<{
  opportunityId: string;
  rfqId: string;
  insurerIds: string[];
  customerId: string;
}> {
  const customer = await prisma.customer.create({
    data: {
      customerType: 'CORPORATE',
      legalName: `Rec E2E ${tag} ${Math.random().toString(36).slice(2, 8)}`,
      ownerUserId,
      ...(languagePreference ? { languagePreference } : {}),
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
  const insurerIds: string[] = [];
  for (let i = 0; i < insurerCount; i += 1) {
    const insurer = await makeInsurer(
      `Rec E2E ${tag} ins ${i} ${Math.random().toString(36).slice(2, 6)}`,
    );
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
    insurerIds.push(insurer.id);
  }
  return {
    opportunityId: opportunity.id,
    rfqId: rfq.id,
    insurerIds,
    customerId: customer.id,
  };
}

async function captureQuote(
  app: INestApplication<App>,
  token: string,
  rfqId: string,
  insurerId: string,
  premium: string,
  commissionRatePercent: string,
): Promise<string> {
  const res = await request(app.getHttpServer())
    .post('/quotations')
    .set(bearer(token))
    .send({ rfqId, insurerId, premium, commissionRatePercent })
    .expect(201);
  return (res.body as QuotationChainBody).current.id;
}

describe('Broker Recommendation (e2e) — backlog Part C #16', () => {
  afterAll(async () => {
    if (sharedApp) await sharedApp.close();
    sharedApp = undefined;
  });

  it('runs the full gated path: threshold -> draft -> approval -> COI disclosure -> send', async () => {
    const app = await boot();
    const placement = await makeUser(
      app,
      'rec-plc',
      'PLACEMENT_TECHNICAL_OFFICER',
    );
    const manager = await makeUser(app, 'rec-mgr', 'BRANCH_DEPARTMENT_MANAGER');
    const compliance = await makeUser(app, 'rec-cmp', 'COMPLIANCE_OFFICER');

    const { opportunityId, rfqId, insurerIds } = await buildOpportunity(
      placement.userId,
      2,
      'full',
    );
    // recommended: higher premium, much higher commission
    const recommendedQuotationId = await captureQuote(
      app,
      placement.accessToken,
      rfqId,
      insurerIds[0],
      '260000.000',
      '17.5',
    );
    // comparable competitor (within 10% band) on far less commission
    await captureQuote(
      app,
      placement.accessToken,
      rfqId,
      insurerIds[1],
      '255000.000',
      '10',
    );

    // 1. Manager sets the approval threshold below the recommended premium.
    await request(app.getHttpServer())
      .patch(`/opportunities/${opportunityId}/target-premium-threshold`)
      .set(bearer(manager.accessToken))
      .send({ targetPremiumThreshold: '250000.000' })
      .expect(200);
    // A Placement Officer cannot set it.
    await request(app.getHttpServer())
      .patch(`/opportunities/${opportunityId}/target-premium-threshold`)
      .set(bearer(placement.accessToken))
      .send({ targetPremiumThreshold: '1.000' })
      .expect(403);

    // 2. Draft — both gate flags snapshot true.
    // Part V cross-cutting item 3 (Phase 6) — "submitting a Recommendation
    // with an empty rationale is rejected by the API even if a valid
    // comparison matrix exists". Everything needed for a valid submission is
    // in place at this point, so the ONLY reason each of these is refused is
    // the rationale itself — which is what makes the assertion meaningful
    // rather than a restatement of DTO validation.
    //
    // §10.3's rule is that the officer must always say WHY in their own words,
    // even when they are simply agreeing with the system's own suggestion. A
    // whitespace-only string is the interesting case: it is non-empty until
    // something trims it, and it carries no rationale at all.
    for (const emptyish of ['', '   ', '\n\t ']) {
      await request(app.getHttpServer())
        .post('/recommendations')
        .set(bearer(placement.accessToken))
        .send({
          opportunityId,
          recommendedQuotationId,
          rationale: emptyish,
          rationaleFactors: FACTORS,
        })
        .expect(400);
    }

    const drafted = await request(app.getHttpServer())
      .post('/recommendations')
      .set(bearer(placement.accessToken))
      .send({
        opportunityId,
        recommendedQuotationId,
        rationale:
          'Insurer A on balance of coverage breadth and claims service despite the premium.',
        rationaleFactors: FACTORS,
      })
      .expect(201);
    const rec = drafted.body as RecommendationBody;
    expect(rec.approvalRequired).toBe(true);
    expect(rec.conflictOfInterestFlagged).toBe(true);
    expect(rec.coiCommissionDiffPercent).toBe('7.50');
    expect(rec.blockedFromSend).toHaveLength(2);

    // 3. Send refused — both gates stand.
    await request(app.getHttpServer())
      .post(`/recommendations/${rec.id}/send`)
      .set(bearer(placement.accessToken))
      .expect(422);

    // 4. Placement has no recommendation.approve grant.
    await request(app.getHttpServer())
      .post(`/recommendations/${rec.id}/approve`)
      .set(bearer(placement.accessToken))
      .expect(403);

    // 5. Manager (≠ drafter) approves.
    const approved = await request(app.getHttpServer())
      .post(`/recommendations/${rec.id}/approve`)
      .set(bearer(manager.accessToken))
      .expect(201);
    expect(
      (approved.body as RecommendationBody).approvedByUserId,
    ).not.toBeNull();
    /*
     * 🔴 OWNER DECISION 178/180 — THIS ASSERTED THE api's OWN ENGLISH SENTENCE ON THE WIRE, which
     * the screen then rendered one bullet per line to an underwriter. Corrected to the CODE; what
     * the test is ABOUT — that approving clears one blocker and leaves the other — is unchanged,
     * and the code is a STRONGER assertion besides, because a reworded sentence used to be
     * indistinguishable from a changed rule.
     */
    expect((approved.body as RecommendationBody).blockedFromSend).toEqual([
      'COI_DISCLOSURE_REQUIRED',
    ]);

    // 6. Still blocked — COI disclosure outstanding.
    await request(app.getHttpServer())
      .post(`/recommendations/${rec.id}/send`)
      .set(bearer(placement.accessToken))
      .expect(422);

    // 7. Compliance records the disclosure (≠ drafter).
    const disclosed = await request(app.getHttpServer())
      .post(`/recommendations/${rec.id}/conflict-of-interest-disclosure`)
      .set(bearer(compliance.accessToken))
      .send({
        disclosureText:
          'Insurer A pays 7.5 percentage points more commission than the comparable Insurer B quote; disclosed to the client in writing.',
      })
      .expect(201);
    expect(
      (disclosed.body as RecommendationBody).conflictOfInterestDisclosure,
    ).not.toBeNull();
    expect((disclosed.body as RecommendationBody).blockedFromSend).toHaveLength(
      0,
    );

    // 8. Send succeeds; the Opportunity advances.
    const sent = await request(app.getHttpServer())
      .post(`/recommendations/${rec.id}/send`)
      .set(bearer(placement.accessToken))
      .expect(201);
    expect((sent.body as RecommendationBody).sentToClientAt).not.toBeNull();
    // The recommended insurer is named on the wire — asserted here rather than
    // only through the UI, because the web mocks this endpoint with the flattened
    // shape it wishes for and a mismatch would pass on both sides.
    const recommended = (sent.body as RecommendationBody).recommendedQuotation;
    expect(
      recommended.insurer.name,
      'a recommendation must name the insurer it recommends',
    ).toBeTruthy();

    const opp = await request(app.getHttpServer())
      .get(`/opportunities/${opportunityId}`)
      .set(bearer(placement.accessToken))
      .expect(200);
    expect((opp.body as { status: string }).status).toBe('SENT_TO_CLIENT');

    // A second send is a 409.
    await request(app.getHttpServer())
      .post(`/recommendations/${rec.id}/send`)
      .set(bearer(placement.accessToken))
      .expect(409);
  });

  it('refuses a self-approval (maker/checker) and a disclosure on an unflagged recommendation', async () => {
    const app = await boot();
    const manager = await makeUser(
      app,
      'rec2-mgr',
      'BRANCH_DEPARTMENT_MANAGER',
    );
    const compliance = await makeUser(app, 'rec2-cmp', 'COMPLIANCE_OFFICER');
    // dual-hatted: can BOTH draft (Placement) and approve (Manager)
    const dual = await makeUser(
      app,
      'rec2-dual',
      'PLACEMENT_TECHNICAL_OFFICER',
      'BRANCH_DEPARTMENT_MANAGER',
    );

    const { opportunityId, rfqId, insurerIds } = await buildOpportunity(
      dual.userId,
      1,
      'mc',
    );
    const quotationId = await captureQuote(
      app,
      dual.accessToken,
      rfqId,
      insurerIds[0],
      '300000.000',
      '12',
    );
    await request(app.getHttpServer())
      .patch(`/opportunities/${opportunityId}/target-premium-threshold`)
      .set(bearer(manager.accessToken))
      .send({ targetPremiumThreshold: '100000.000' })
      .expect(200);

    const drafted = await request(app.getHttpServer())
      .post('/recommendations')
      .set(bearer(dual.accessToken))
      .send({
        opportunityId,
        recommendedQuotationId: quotationId,
        rationale: 'A long enough written summary to pass the length check.',
        rationaleFactors: FACTORS,
      })
      .expect(201);
    const rec = drafted.body as RecommendationBody;
    expect(rec.approvalRequired).toBe(true);
    expect(rec.conflictOfInterestFlagged).toBe(false); // only one quote

    // the dual-hatted DRAFTER holds recommendation.approve but is the maker —
    // assertDifferentActors (+ the CHECK constraint) refuse the self-approval.
    await request(app.getHttpServer())
      .post(`/recommendations/${rec.id}/approve`)
      .set(bearer(dual.accessToken))
      .expect(403);

    // an unflagged recommendation needs no COI disclosure.
    await request(app.getHttpServer())
      .post(`/recommendations/${rec.id}/conflict-of-interest-disclosure`)
      .set(bearer(compliance.accessToken))
      .send({ disclosureText: 'x'.repeat(25) })
      .expect(422);
  });

  it('re-derives the approval gate from live data — a threshold set AFTER the draft still blocks the send', async () => {
    const app = await boot();
    const placement = await makeUser(
      app,
      'rec3-plc',
      'PLACEMENT_TECHNICAL_OFFICER',
    );
    const manager = await makeUser(
      app,
      'rec3-mgr',
      'BRANCH_DEPARTMENT_MANAGER',
    );

    const { rfqId, insurerIds, opportunityId } = await buildOpportunity(
      placement.userId,
      1,
      'live',
    );
    const quotationId = await captureQuote(
      app,
      placement.accessToken,
      rfqId,
      insurerIds[0],
      '400000.000',
      '10',
    );

    // Draft with NO threshold configured — snapshot says no approval needed.
    const drafted = await request(app.getHttpServer())
      .post('/recommendations')
      .set(bearer(placement.accessToken))
      .send({
        opportunityId,
        recommendedQuotationId: quotationId,
        rationale: 'A long enough written summary to pass the length check.',
        rationaleFactors: FACTORS,
      })
      .expect(201);
    const rec = drafted.body as RecommendationBody;
    expect(rec.approvalRequired).toBe(false);
    expect(rec.blockedFromSend).toHaveLength(0);

    // A Manager now sets the bar below the recommended premium.
    await request(app.getHttpServer())
      .patch(`/opportunities/${opportunityId}/target-premium-threshold`)
      .set(bearer(manager.accessToken))
      .send({ targetPremiumThreshold: '250000.000' })
      .expect(200);

    // The send is now blocked even though the stored snapshot still says false.
    await request(app.getHttpServer())
      .post(`/recommendations/${rec.id}/send`)
      .set(bearer(placement.accessToken))
      .expect(422);
    const reread = await request(app.getHttpServer())
      .get(`/recommendations/${rec.id}`)
      .set(bearer(placement.accessToken))
      .expect(200);
    expect((reread.body as RecommendationBody).approvalRequired).toBe(true);
    expect((reread.body as RecommendationBody).blockedFromSend).toHaveLength(1);

    // Manager approves; send now succeeds.
    await request(app.getHttpServer())
      .post(`/recommendations/${rec.id}/approve`)
      .set(bearer(manager.accessToken))
      .expect(201);
    await request(app.getHttpServer())
      .post(`/recommendations/${rec.id}/send`)
      .set(bearer(placement.accessToken))
      .expect(201);
  });

  // Part F item #7 — bilingual recommendation-report PDF. Proves the
  // document endpoint inherits BOTH the existing visibility rule AND a
  // NEW, deliberate, user-confirmed business-state gate: it must 422
  // with the exact same blockedFromSend CODES send() uses while a
  // required approval or COI disclosure is still outstanding — a
  // recommendation "retained as professional-indemnity evidence" must
  // never leave the system as a document before it has actually cleared
  // send()'s own maker/checker + COI safeguards.
  it('generates a bilingual recommendation-report PDF only once send-blocking gates clear, and respects recommendation visibility', async () => {
    const app = await boot();
    const placement = await makeUser(
      app,
      'rec-doc-plc',
      'PLACEMENT_TECHNICAL_OFFICER',
    );
    const manager = await makeUser(
      app,
      'rec-doc-mgr',
      'BRANCH_DEPARTMENT_MANAGER',
    );
    const compliance = await makeUser(app, 'rec-doc-cmp', 'COMPLIANCE_OFFICER');
    const otherSales = await makeUser(
      app,
      'rec-doc-sales-other',
      'SALES_RELATIONSHIP_OFFICER',
    );
    const noPerm = await makeUser(app, 'rec-doc-none', 'CLAIMS_OFFICER');

    const { opportunityId, rfqId, insurerIds } = await buildOpportunity(
      placement.userId,
      2,
      'doc',
      'AR',
    );
    const recommendedQuotationId = await captureQuote(
      app,
      placement.accessToken,
      rfqId,
      insurerIds[0],
      '260000.000',
      '17.5',
    );
    await captureQuote(
      app,
      placement.accessToken,
      rfqId,
      insurerIds[1],
      '255000.000',
      '10',
    );
    await request(app.getHttpServer())
      .patch(`/opportunities/${opportunityId}/target-premium-threshold`)
      .set(bearer(manager.accessToken))
      .send({ targetPremiumThreshold: '250000.000' })
      .expect(200);

    const drafted = await request(app.getHttpServer())
      .post('/recommendations')
      .set(bearer(placement.accessToken))
      .send({
        opportunityId,
        recommendedQuotationId,
        rationale: 'Best overall balance despite the higher premium.',
        rationaleFactors: FACTORS,
      })
      .expect(201);
    const rec = drafted.body as RecommendationBody;
    expect(rec.blockedFromSend.length).toBeGreaterThan(0);

    // forbidden without recommendation.read
    await request(app.getHttpServer())
      .get(`/recommendations/${rec.id}/document`)
      .set(bearer(noPerm.accessToken))
      .expect(403);

    // unknown recommendation -> 404
    await request(app.getHttpServer())
      .get('/recommendations/11111111-1111-4111-8111-111111111111/document')
      .set(bearer(placement.accessToken))
      .expect(404);

    // a Sales Officer who does NOT own the customer -> 404, even though
    // they hold recommendation.read — visibility, not just the flat
    // permission, gates this.
    await request(app.getHttpServer())
      .get(`/recommendations/${rec.id}/document`)
      .set(bearer(otherSales.accessToken))
      .expect(404);

    // still blocked (approval AND COI outstanding) -> 422, not a PDF
    await request(app.getHttpServer())
      .get(`/recommendations/${rec.id}/document`)
      .set(bearer(placement.accessToken))
      .expect(422);

    // approve; still blocked on the COI disclosure alone -> 422
    await request(app.getHttpServer())
      .post(`/recommendations/${rec.id}/approve`)
      .set(bearer(manager.accessToken))
      .expect(201);
    await request(app.getHttpServer())
      .get(`/recommendations/${rec.id}/document`)
      .set(bearer(placement.accessToken))
      .expect(422);

    // disclose; now genuinely unblocked
    await request(app.getHttpServer())
      .post(`/recommendations/${rec.id}/conflict-of-interest-disclosure`)
      .set(bearer(compliance.accessToken))
      .send({
        disclosureText:
          'Insurer A pays materially more commission than the comparable Insurer B quote; disclosed to the client in writing.',
      })
      .expect(201);

    // default: AR customer -> a real PDF, no explicit language needed
    const arDefault = await request(app.getHttpServer())
      .get(`/recommendations/${rec.id}/document`)
      .set(bearer(placement.accessToken))
      .expect(200);
    expect(arDefault.headers['content-type']).toContain('application/pdf');
    const arBuffer = arDefault.body as Buffer;
    expect(arBuffer.subarray(0, 5).toString('latin1')).toBe('%PDF-');

    // explicit override
    const overridden = await request(app.getHttpServer())
      .get(`/recommendations/${rec.id}/document?language=EN`)
      .set(bearer(placement.accessToken))
      .expect(200);
    expect((overridden.body as Buffer).subarray(0, 5).toString('latin1')).toBe(
      '%PDF-',
    );

    // DUAL renders genuinely more content than either single-language
    // document (two full sections, not one) — a real size proof.
    const dual = await request(app.getHttpServer())
      .get(`/recommendations/${rec.id}/document?language=DUAL`)
      .set(bearer(placement.accessToken))
      .expect(200);
    const dualBuffer = dual.body as Buffer;
    expect(dualBuffer.subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(dualBuffer.length).toBeGreaterThan(arBuffer.length);

    // an invalid language value 400s (class-validator @IsIn)
    await request(app.getHttpServer())
      .get(`/recommendations/${rec.id}/document?language=FR`)
      .set(bearer(placement.accessToken))
      .expect(400);

    // a cross-owner Manager can also reach it, regardless of ownership
    await request(app.getHttpServer())
      .get(`/recommendations/${rec.id}/document`)
      .set(bearer(manager.accessToken))
      .expect(200);
  }, 45000);
});
