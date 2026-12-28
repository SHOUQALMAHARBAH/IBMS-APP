import { afterAll, describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { ensureRole, prisma } from './tenant-prisma';
import { ISSUANCE_EXPIRY, ISSUANCE_RULES } from './issuance-fixture';
import { type RoleName } from '@ibms/db';
import { createTestApp } from './utils/test-app';
import { makeInsurer } from './insurer-fixture';
import { freshTotp } from './utils/totp';
import { uploadPaper } from './paper-fixture';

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
  insurerId: string;
  insuranceLine: string;
  policyNumber: string | null;
  requestedPremium: string;
  issuedPremium: string | null;
  premiumVariance: string | null;
  currency: string;
  placedByUserId: string | null;
  issuedByUserId: string | null;
  schedules: { id: string; effectiveFrom: string; namedPerils: string[] }[];
  documents: { id: string; category: string; classification: string }[];
  issuanceComplete: boolean;
  checkingComplete: boolean;
  deliveryComplete: boolean;
  checking: {
    placedByUserId: string;
    checkedByUserId: string | null;
    discrepancyFound: boolean;
    discrepancyLoggedAsPiRiskEvent: boolean;
    discrepancyDetail: string | null;
    /** Part 4 step 5 — the declared combined-duty act, or null on an ordinary two-person check. */
    combinedDutyAct: { reason: string; pair: string } | null;
  } | null;
  delivery: {
    deliveredAt: string;
    method: string;
    recipient: string;
    receiptAcknowledgedAt: string | null;
  } | null;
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
    .send({ fullName: 'Policy E2E User', email, password: PASSWORD })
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

/** A COMPARISON_BUILT Opportunity with one RFQ + one shortlisted insurer.
 * `languagePreference` defaults to `'AR'` (the schema's own default and
 * the 3 pre-existing call sites' implicit assumption) — optional and
 * additive, so none of them need updating. */
async function buildOpportunity(
  ownerUserId: string,
  tag: string,
  languagePreference: 'AR' | 'EN' = 'AR',
): Promise<{
  opportunityId: string;
  rfqId: string;
  insurerId: string;
  customerId: string;
}> {
  const rand = Math.random().toString(36).slice(2, 8);
  const customer = await prisma.customer.create({
    data: {
      customerType: 'CORPORATE',
      legalName: `Policy E2E ${tag} ${rand}`,
      ownerUserId,
      languagePreference,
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
  // The RFQ carries the MANAGED line, because a Policy inherits its line identity from the RFQ it
  // was placed off and a fixture without one could not tell a working writer from a broken one.
  // Looked up by CODE: the id differs per database, so hard-coding one would pass on this laptop
  // and fail in CI.
  const propertyLine = await prisma.insuranceLine.findFirstOrThrow({
    where: { code: 'PROPERTY_ALL_RISKS' },
    select: { id: true },
  });
  const rfq = await prisma.rFQ.create({
    data: {
      /* the schema default of nine left this column — module 5, owner decision 211 answer 5 */
      followUpThresholdDays: 9,
      opportunityId: opportunity.id,
      insuranceLine: 'Property All Risks',
      insuranceLineId: propertyLine.id,
    },
  });
  const insurer = await makeInsurer(`Policy E2E ${tag} ins ${rand}`);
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
    customerId: customer.id,
  };
}

/** Drive an Opportunity to SENT_TO_CLIENT (single quote -> no #16 gates). */
async function opportunityWithSentRecommendation(
  app: INestApplication<App>,
  token: string,
  ownerUserId: string,
  tag: string,
  languagePreference: 'AR' | 'EN' = 'AR',
): Promise<{ opportunityId: string; insurerId: string; customerId: string }> {
  const { opportunityId, rfqId, insurerId, customerId } =
    await buildOpportunity(ownerUserId, tag, languagePreference);
  const quote = await request(app.getHttpServer())
    .post('/quotations')
    .set(bearer(token))
    .send({
      rfqId,
      insurerId,
      premium: '120000.000',
      commissionRatePercent: '12',
    })
    .expect(201);
  const drafted = await request(app.getHttpServer())
    .post('/recommendations')
    .set(bearer(token))
    .send({
      opportunityId,
      recommendedQuotationId: (quote.body as QuotationChainBody).current.id,
      rationale: 'A long enough written summary to pass the length check.',
      rationaleFactors: FACTORS,
    })
    .expect(201);
  await request(app.getHttpServer())
    .post(`/recommendations/${(drafted.body as { id: string }).id}/send`)
    .set(bearer(token))
    .expect(201);
  return { opportunityId, insurerId, customerId };
}

/** ... plus a captured ACCEPT client decision, leaving the Opportunity ready
 * to place. */
async function acceptedOpportunity(
  app: INestApplication<App>,
  token: string,
  ownerUserId: string,
  tag: string,
  languagePreference: 'AR' | 'EN' = 'AR',
): Promise<{ opportunityId: string; insurerId: string; customerId: string }> {
  const { opportunityId, insurerId, customerId } =
    await opportunityWithSentRecommendation(
      app,
      token,
      ownerUserId,
      tag,
      languagePreference,
    );
  await request(app.getHttpServer())
    .post('/client-decisions')
    .set(bearer(token))
    .send({
      opportunityId,
      decision: 'ACCEPT',
      evidenceType: 'e-signature',
      evidenceRef: `env-${tag}`,
    })
    .expect(201);
  return { opportunityId, insurerId, customerId };
}

/** Place + issue a policy (with ISSUED_SCHEDULE coverage), leaving it at
 * ISSUED and ready for the Process 20 quality-control check. */
async function issuedPolicy(
  app: INestApplication<App>,
  token: string,
  ownerUserId: string,
  tag: string,
  languagePreference: 'AR' | 'EN' = 'AR',
): Promise<string> {
  const { opportunityId } = await acceptedOpportunity(
    app,
    token,
    ownerUserId,
    tag,
    languagePreference,
  );
  const placed = await request(app.getHttpServer())
    .post('/policies')
    .set(bearer(token))
    .send({ opportunityId, inceptionDate: '2026-10-01' })
    .expect(201);
  const policyId = (placed.body as PolicyBody).id;
  const policyNumber = `POL-CHK-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  await request(app.getHttpServer())
    .post(`/policies/${policyId}/issuance`)
    .set(bearer(token))
    .send({
      policyNumber,
      issuedPremium: '120000.000',
      schedule: ISSUED_SCHEDULE,
      documents: [],
      expiryDate: ISSUANCE_EXPIRY,
      ...ISSUANCE_RULES,
    })
    .expect(201);
  return policyId;
}

/** ... plus a clean Process 20 check by `checkerToken` (a different officer),
 * leaving the policy at VERIFIED and ready for Process 21 delivery. */
async function verifiedPolicy(
  app: INestApplication<App>,
  placerToken: string,
  checkerToken: string,
  ownerUserId: string,
  tag: string,
): Promise<string> {
  const policyId = await issuedPolicy(app, placerToken, ownerUserId, tag);
  await request(app.getHttpServer())
    .post(`/policies/${policyId}/checking`)
    .set(bearer(checkerToken))
    .send({ requestedCoverage: ISSUED_SCHEDULE })
    .expect(201);
  return policyId;
}

describe('Policy Placement & Issuance (e2e) — backlog Part C #18-19', () => {
  afterAll(async () => {
    if (sharedApp) await sharedApp.close();
    sharedApp = undefined;
  });

  it('places a policy from an accepted opportunity, records issuance, and attaches later documents', async () => {
    const app = await boot();
    const plc = await makeUser(
      app,
      'pol-plc',
      'PLACEMENT_TECHNICAL_OFFICER',
      'SALES_RELATIONSHIP_OFFICER',
    );

    const { opportunityId, insurerId } = await acceptedOpportunity(
      app,
      plc.accessToken,
      plc.userId,
      'happy',
    );
    // Policy.policyNumber is @unique across the whole shared db-test (no
    // per-file isolation, see vitest-e2e.config.ts) — unique it per run the
    // same way uniqueEmail() does for signups.
    const policyNumber = `POL-E2E-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    // #18 — place
    const placed = await request(app.getHttpServer())
      .post('/policies')
      .set(bearer(plc.accessToken))
      .send({
        opportunityId,
        inceptionDate: '2026-10-01',
        expiryDate: '2027-10-01',
      })
      .expect(201);
    const policy = placed.body as PolicyBody;
    expect(policy.status).toBe('PLACEMENT_CONFIRMED');
    expect(policy.insurerId).toBe(insurerId);
    expect(policy.insuranceLine).toBe('Property All Risks');
    expect(policy.requestedPremium).toBe('120000.000');
    expect(policy.issuedPremium).toBeNull();
    expect(policy.premiumVariance).toBeNull();
    expect(policy.placedByUserId).toBe(plc.userId);
    expect(policy.issuanceComplete).toBe(false);

    // The placed Policy INHERITED the RFQ's managed line — the second link in the chain the four
    // line-FK models exist for (programme line -> RFQ -> Policy). Asserted as "the SAME id the RFQ
    // holds" rather than "some id", because equality is the property: a commission agreement is
    // applied to a Policy by line, so a Policy whose line disagrees with its RFQ's would be priced
    // against the wrong rate. Read from the stored rows, not the response.
    const [storedPolicy, storedRfq] = await Promise.all([
      prisma.policy.findUniqueOrThrow({
        where: { id: policy.id },
        select: { insuranceLineId: true, officeInsuranceLineId: true },
      }),
      // By opportunity rather than by a threaded id: `acceptedOpportunity` does not return the
      // RFQ, and widening a helper four other tests call to prove one assertion is the wrong
      // trade. One RFQ per opportunity per line, and this fixture makes exactly one.
      prisma.rFQ.findFirstOrThrow({
        where: { opportunityId },
        select: { insuranceLineId: true },
      }),
    ]);
    expect(storedPolicy.insuranceLineId).toBe(storedRfq.insuranceLineId);
    expect(storedPolicy.insuranceLineId).not.toBeNull();
    expect(storedPolicy.officeInsuranceLineId).toBeNull();

    // one policy per opportunity
    await request(app.getHttpServer())
      .post('/policies')
      .set(bearer(plc.accessToken))
      .send({ opportunityId, inceptionDate: '2026-10-01' })
      .expect(409);

    // #19 — record issuance
    const issued = await request(app.getHttpServer())
      .post(`/policies/${policy.id}/issuance`)
      .set(bearer(plc.accessToken))
      .send({
        policyNumber,
        issuedPremium: '118500.000',
        schedule: {
          limits: { buildings: '5000000.000', contents: '1200000.000' },
          sumsInsured: { total: '6200000.000' },
          namedPerils: ['fire', 'flood', 'theft'],
          extensions: ['debris removal'],
        },
        documents: [
          {
            category: 'POLICY',
            classification: 'CONFIDENTIAL',
            paperId: await uploadPaper(app, plc.accessToken, 'wording.pdf'),
          },
          {
            category: 'INVOICE',
            classification: 'CONFIDENTIAL',
            paperId: await uploadPaper(
              app,
              plc.accessToken,
              'premium-invoice.pdf',
            ),
          },
        ],
        expiryDate: ISSUANCE_EXPIRY,
        ...ISSUANCE_RULES,
      })
      .expect(201);
    const issuedPolicy = issued.body as PolicyBody;
    expect(issuedPolicy.status).toBe('ISSUED');
    expect(issuedPolicy.policyNumber).toBe(policyNumber);
    expect(issuedPolicy.issuedPremium).toBe('118500.000');
    expect(issuedPolicy.premiumVariance).toBe('-1500.000');
    expect(issuedPolicy.issuedByUserId).toBe(plc.userId);
    expect(issuedPolicy.schedules).toHaveLength(1);
    expect(issuedPolicy.schedules[0].namedPerils).toEqual([
      'fire',
      'flood',
      'theft',
    ]);
    expect(issuedPolicy.documents).toHaveLength(2);
    expect(issuedPolicy.issuanceComplete).toBe(true);

    // issuance is recorded once
    await request(app.getHttpServer())
      .post(`/policies/${policy.id}/issuance`)
      .set(bearer(plc.accessToken))
      .send({
        policyNumber,
        issuedPremium: '118500.000',
        schedule: { limits: { buildings: '1' }, sumsInsured: { total: '1' } },
        documents: [],
        expiryDate: ISSUANCE_EXPIRY,
        ...ISSUANCE_RULES,
      })
      .expect(422);

    // a certificate arrives later — attach it to the electronic file
    const withCert = await request(app.getHttpServer())
      .post(`/policies/${policy.id}/documents`)
      .set(bearer(plc.accessToken))
      .send({
        documents: [
          {
            category: 'POLICY',
            classification: 'CONFIDENTIAL',
            paperId: await uploadPaper(
              app,
              plc.accessToken,
              'certificate-of-insurance.pdf',
            ),
          },
        ],
      })
      .expect(201);
    expect((withCert.body as PolicyBody).documents).toHaveLength(3);

    // read paths
    const list = await request(app.getHttpServer())
      .get(`/policies?opportunityId=${opportunityId}`)
      .set(bearer(plc.accessToken))
      .expect(200);
    expect((list.body as { items: PolicyBody[] }).items).toHaveLength(1);
    await request(app.getHttpServer())
      .get(`/policies/${policy.id}`)
      .set(bearer(plc.accessToken))
      .expect(200);

    // the ISSUED transition wrote a TRANSITION audit row
    const transitionRows = await prisma.auditLogEntry.count({
      where: {
        entityType: 'Policy',
        entityId: policy.id,
        action: 'TRANSITION',
      },
    });
    expect(transitionRows).toBe(1);
  });

  it('422s a placement with no ACCEPT decision, and validates the placement body', async () => {
    const app = await boot();
    const plc = await makeUser(
      app,
      'pol-plc2',
      'PLACEMENT_TECHNICAL_OFFICER',
      'SALES_RELATIONSHIP_OFFICER',
    );

    // sent recommendation but the client has NOT decided
    const { opportunityId } = await opportunityWithSentRecommendation(
      app,
      plc.accessToken,
      plc.userId,
      'nodecision',
    );
    await request(app.getHttpServer())
      .post('/policies')
      .set(bearer(plc.accessToken))
      .send({ opportunityId, inceptionDate: '2026-10-01' })
      .expect(422);

    // missing inceptionDate -> 400 (DTO validation)
    const accepted = await acceptedOpportunity(
      app,
      plc.accessToken,
      plc.userId,
      'badbody',
    );
    await request(app.getHttpServer())
      .post('/policies')
      .set(bearer(plc.accessToken))
      .send({ opportunityId: accepted.opportunityId })
      .expect(400);
  });

  it('Process 20 — a checker (not the placing officer) verifies a clean policy and rejects a discrepant one, logging a PI risk event', async () => {
    const app = await boot();
    // dual-hatted: holds policy.check too, so the 403 below is the
    // assertDifferentActors maker/checker rejection, not the RBAC guard
    const plc = await makeUser(
      app,
      'chk-plc',
      'PLACEMENT_TECHNICAL_OFFICER',
      'SALES_RELATIONSHIP_OFFICER',
      'POLICY_CHECKING_OFFICER',
    );
    const chk = await makeUser(app, 'chk-off', 'POLICY_CHECKING_OFFICER');

    // --- clean check -> VERIFIED ---
    const cleanId = await issuedPolicy(
      app,
      plc.accessToken,
      plc.userId,
      'clean',
    );

    // maker/checker: the officer who placed the cover cannot check it — even
    // though this user now holds policy.check, assertDifferentActors rejects
    // it because they are the placing officer
    await request(app.getHttpServer())
      .post(`/policies/${cleanId}/checking`)
      .set(bearer(plc.accessToken))
      .send({ requestedCoverage: ISSUED_SCHEDULE })
      .expect(403);

    const verified = await request(app.getHttpServer())
      .post(`/policies/${cleanId}/checking`)
      .set(bearer(chk.accessToken))
      .send({ requestedCoverage: ISSUED_SCHEDULE })
      .expect(201);
    const vBody = verified.body as PolicyBody;
    expect(vBody.status).toBe('VERIFIED');
    expect(vBody.checkingComplete).toBe(true);
    expect(vBody.checking?.discrepancyFound).toBe(false);
    expect(vBody.checking?.checkedByUserId).toBe(chk.userId);
    expect(vBody.checking?.placedByUserId).toBe(plc.userId);
    // Part 4 step 5 — the act is PROJECTED onto the policy, not only written to the escape column
    // and left for the report at `/internal-controls`.
    //
    // THIS ASSERTION CANNOT PROVE THE RELATION IS READ, and an earlier comment here claimed it
    // could. Planting `checking: true` back into `POLICY_INCLUDE` left this green: with the relation
    // absent the field is `undefined`, and `combinedDutyActView` normalises that to `null` — so the
    // ordinary two-person path gives the same answer either way. What would prove it is a
    // COMBINED-path case, where an act exists and must come back non-null; that is
    // `duty-segregation-combined.e2e-spec.ts`'s shape and this pair does not have one yet
    // (§ 1.77). Asserted anyway, because it pins the field's PRESENCE and its ordinary value.
    expect(vBody.checking?.combinedDutyAct).toBeNull();

    // --- discrepant check -> DISCREPANCY + a PI risk event ---
    const dirtyId = await issuedPolicy(
      app,
      plc.accessToken,
      plc.userId,
      'dirty',
    );
    const discrepant = await request(app.getHttpServer())
      .post(`/policies/${dirtyId}/checking`)
      .set(bearer(chk.accessToken))
      .send({
        requestedCoverage: {
          ...ISSUED_SCHEDULE,
          // requested JOD 5m buildings, but the insurer issued the same 5m —
          // so change a figure the checker believes was agreed higher
          limits: { buildings: '8000000.000', contents: '1200000.000' },
          namedPerils: ['fire', 'flood', 'theft', 'storm'],
        },
      })
      .expect(201);
    const dBody = discrepant.body as PolicyBody;
    expect(dBody.status).toBe('DISCREPANCY');
    expect(dBody.checking?.discrepancyFound).toBe(true);
    expect(dBody.checking?.discrepancyLoggedAsPiRiskEvent).toBe(true);
    expect(dBody.checking?.discrepancyDetail).toContain('limits.buildings');

    // the PI risk event exists and links back to this checking row
    const checkingRow = await prisma.policyChecking.findUnique({
      where: { policyId: dirtyId },
    });
    const piEvents = await prisma.professionalIndemnityRiskEvent.findMany({
      where: { sourcePolicyCheckingId: checkingRow?.id },
    });
    expect(piEvents).toHaveLength(1);
    expect(piEvents[0].description).toContain('Policy-checking discrepancy');

    // a re-check that still finds a discrepancy does not double-log — but if
    // the discrepancy detail materially changed, the existing PI risk event's
    // description is refreshed (it must not go stale)
    await request(app.getHttpServer())
      .post(`/policies/${dirtyId}/checking`)
      .set(bearer(chk.accessToken))
      .send({
        requestedCoverage: {
          ...ISSUED_SCHEDULE,
          limits: { buildings: '9500000.000', contents: '1200000.000' },
        },
      })
      .expect(201);
    const piEventsAfter = await prisma.professionalIndemnityRiskEvent.findMany({
      where: { sourcePolicyCheckingId: checkingRow?.id },
    });
    expect(piEventsAfter).toHaveLength(1);
    expect(piEventsAfter[0].description).toContain('9500000.000');

    // Delivery is structurally blocked from DISCREPANCY — the engine map has
    // no DISCREPANCY -> DELIVERED edge. A re-check with the correct requested
    // coverage clears it to VERIFIED.
    const cleared = await request(app.getHttpServer())
      .post(`/policies/${dirtyId}/checking`)
      .set(bearer(chk.accessToken))
      .send({ requestedCoverage: ISSUED_SCHEDULE })
      .expect(201);
    expect((cleared.body as PolicyBody).status).toBe('VERIFIED');
  });

  it('Process 21 — records delivery of a VERIFIED policy and the client receipt acknowledgement, driving it to ACTIVE', async () => {
    const app = await boot();
    const plc = await makeUser(
      app,
      'del-plc',
      'PLACEMENT_TECHNICAL_OFFICER',
      'SALES_RELATIONSHIP_OFFICER',
    );
    const chk = await makeUser(app, 'del-chk', 'POLICY_CHECKING_OFFICER');

    // delivery is refused before the policy is VERIFIED
    const issuedId = await issuedPolicy(
      app,
      plc.accessToken,
      plc.userId,
      'del-early',
    );
    await request(app.getHttpServer())
      .post(`/policies/${issuedId}/delivery`)
      .set(bearer(plc.accessToken))
      .send({ method: 'email', recipient: 'ops@acme.test' })
      .expect(422);

    const policyId = await verifiedPolicy(
      app,
      plc.accessToken,
      chk.accessToken,
      plc.userId,
      'del-happy',
    );

    const delivered = await request(app.getHttpServer())
      .post(`/policies/${policyId}/delivery`)
      .set(bearer(plc.accessToken))
      .send({ method: 'courier', recipient: 'Acme Risk Dept' })
      .expect(201);
    const dBody = delivered.body as PolicyBody;
    expect(dBody.status).toBe('DELIVERED');
    expect(dBody.delivery?.method).toBe('courier');
    expect(dBody.delivery?.recipient).toBe('Acme Risk Dept');
    expect(dBody.delivery?.receiptAcknowledgedAt).toBeNull();
    expect(dBody.deliveryComplete).toBe(false);

    // one delivery per policy
    await request(app.getHttpServer())
      .post(`/policies/${policyId}/delivery`)
      .set(bearer(plc.accessToken))
      .send({ method: 'email', recipient: 'x@y.test' })
      .expect(422);

    // an acknowledgement dated before the delivery is rejected
    await request(app.getHttpServer())
      .post(`/policies/${policyId}/delivery/acknowledge-receipt`)
      .set(bearer(plc.accessToken))
      .send({ acknowledgedAt: '2020-01-01T00:00:00Z' })
      .expect(422);

    const acked = await request(app.getHttpServer())
      .post(`/policies/${policyId}/delivery/acknowledge-receipt`)
      .set(bearer(plc.accessToken))
      .send({})
      .expect(201);
    const aBody = acked.body as PolicyBody;
    expect(aBody.status).toBe('ACTIVE');
    expect(aBody.delivery?.receiptAcknowledgedAt).not.toBeNull();
    expect(aBody.deliveryComplete).toBe(true);

    // a second acknowledgement is a 409
    await request(app.getHttpServer())
      .post(`/policies/${policyId}/delivery/acknowledge-receipt`)
      .set(bearer(plc.accessToken))
      .send({})
      .expect(409);

    // every Policy status move went through the engine and wrote a TRANSITION
    // audit row — PLACEMENT_CONFIRMED->ISSUED (#19), ISSUED->CHECKING_IN_PROGRESS
    // ->VERIFIED (#20), then VERIFIED->DELIVERED->ACTIVE (#21): 5 rows. A
    // direct `.status =` write anywhere in that chain would drop the count.
    const transitionRows = await prisma.auditLogEntry.count({
      where: { entityType: 'Policy', entityId: policyId, action: 'TRANSITION' },
    });
    expect(transitionRows).toBe(5);
  });

  it('generates a bilingual policy-schedule-summary PDF only once the policy is issued, respecting policy visibility, defaulting to the customer language, and honoring an explicit override', async () => {
    const app = await boot();
    const placement = await makeUser(
      app,
      'pol-doc-plc',
      'PLACEMENT_TECHNICAL_OFFICER',
    );
    const owningSales = await makeUser(
      app,
      'pol-doc-sales-owner',
      'SALES_RELATIONSHIP_OFFICER',
    );
    const otherSales = await makeUser(
      app,
      'pol-doc-sales-other',
      'SALES_RELATIONSHIP_OFFICER',
    );
    const manager = await makeUser(
      app,
      'pol-doc-mgr',
      'BRANCH_DEPARTMENT_MANAGER',
    );
    // DATA_PROTECTION_OFFICER holds no policy.read grant at all (unlike
    // CLAIMS_OFFICER, which this file's policy.read permission DOES
    // grant — see packages/db/prisma/seed-data/permissions.ts).
    const noPerm = await makeUser(
      app,
      'pol-doc-none',
      'DATA_PROTECTION_OFFICER',
    );

    // A placed-but-not-yet-issued policy has no coverage schedule yet —
    // the document endpoint 422s (a data-availability gate, not a
    // visibility one).
    const { opportunityId: blockedOpportunityId } = await acceptedOpportunity(
      app,
      placement.accessToken,
      owningSales.userId,
      'doc-blocked',
    );
    const placedOnly = await request(app.getHttpServer())
      .post('/policies')
      .set(bearer(placement.accessToken))
      .send({
        opportunityId: blockedOpportunityId,
        inceptionDate: '2026-10-01',
      })
      .expect(201);
    const blockedPolicyId = (placedOnly.body as PolicyBody).id;
    const blocked = await request(app.getHttpServer())
      .get(`/policies/${blockedPolicyId}/document`)
      .set(bearer(owningSales.accessToken))
      .expect(422);
    expect((blocked.body as { message: string }).message).toMatch(
      /has not yet been issued/i,
    );

    const arPolicyId = await issuedPolicy(
      app,
      placement.accessToken,
      owningSales.userId,
      'doc-ar',
      'AR',
    );
    const enPolicyId = await issuedPolicy(
      app,
      placement.accessToken,
      owningSales.userId,
      'doc-en',
      'EN',
    );

    // forbidden without policy.read
    await request(app.getHttpServer())
      .get(`/policies/${arPolicyId}/document`)
      .set(bearer(noPerm.accessToken))
      .expect(403);

    // unknown policy -> 404
    await request(app.getHttpServer())
      .get('/policies/11111111-1111-4111-8111-111111111111/document')
      .set(bearer(placement.accessToken))
      .expect(404);

    // a Sales Officer who does NOT own the customer -> 404, even though
    // they hold policy.read — visibility, not just the flat permission,
    // gates this (the whole point of routing through
    // PolicyService.getByIdWithCustomer instead of the repository).
    await request(app.getHttpServer())
      .get(`/policies/${arPolicyId}/document`)
      .set(bearer(otherSales.accessToken))
      .expect(404);

    // a Manager (cross-owner visibility) CAN reach it regardless of
    // ownership
    const managerRes = await request(app.getHttpServer())
      .get(`/policies/${arPolicyId}/document`)
      .set(bearer(manager.accessToken))
      .expect(200);
    expect((managerRes.body as Buffer).subarray(0, 5).toString('latin1')).toBe(
      '%PDF-',
    );

    // default: AR customer -> a real PDF, no explicit language needed
    const arDefault = await request(app.getHttpServer())
      .get(`/policies/${arPolicyId}/document`)
      .set(bearer(owningSales.accessToken))
      .expect(200);
    expect(arDefault.headers['content-type']).toContain('application/pdf');
    const arBuffer = arDefault.body as Buffer;
    expect(arBuffer.subarray(0, 5).toString('latin1')).toBe('%PDF-');

    // default: EN customer -> also a real PDF
    const enDefault = await request(app.getHttpServer())
      .get(`/policies/${enPolicyId}/document`)
      .set(bearer(owningSales.accessToken))
      .expect(200);
    expect((enDefault.body as Buffer).subarray(0, 5).toString('latin1')).toBe(
      '%PDF-',
    );

    // explicit override: EN customer, but ask for AR anyway
    const overridden = await request(app.getHttpServer())
      .get(`/policies/${enPolicyId}/document?language=AR`)
      .set(bearer(owningSales.accessToken))
      .expect(200);
    expect((overridden.body as Buffer).subarray(0, 5).toString('latin1')).toBe(
      '%PDF-',
    );

    // DUAL renders genuinely more content than either single-language
    // document (two full sections, not one) — a real size proof.
    const dual = await request(app.getHttpServer())
      .get(`/policies/${arPolicyId}/document?language=DUAL`)
      .set(bearer(owningSales.accessToken))
      .expect(200);
    const dualBuffer = dual.body as Buffer;
    expect(dualBuffer.subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(dualBuffer.length).toBeGreaterThan(arBuffer.length);

    // an invalid language value 400s (class-validator @IsIn)
    await request(app.getHttpServer())
      .get(`/policies/${arPolicyId}/document?language=FR`)
      .set(bearer(owningSales.accessToken))
      .expect(400);
  }, 45000);

  it('Part F item #7 — generates a bilingual certificate-of-insurance PDF, gated the same way as the schedule-summary document but with genuinely different content', async () => {
    const app = await boot();
    const placement = await makeUser(
      app,
      'pol-cert-plc',
      'PLACEMENT_TECHNICAL_OFFICER',
    );
    const owningSales = await makeUser(
      app,
      'pol-cert-sales-owner',
      'SALES_RELATIONSHIP_OFFICER',
    );
    const otherSales = await makeUser(
      app,
      'pol-cert-sales-other',
      'SALES_RELATIONSHIP_OFFICER',
    );
    const manager = await makeUser(
      app,
      'pol-cert-mgr',
      'BRANCH_DEPARTMENT_MANAGER',
    );
    const noPerm = await makeUser(
      app,
      'pol-cert-none',
      'DATA_PROTECTION_OFFICER',
    );

    // a placed-but-not-yet-issued policy has no coverage to certify —
    // same data-availability gate as the schedule-summary document
    const { opportunityId: blockedOpportunityId } = await acceptedOpportunity(
      app,
      placement.accessToken,
      owningSales.userId,
      'cert-blocked',
    );
    const placedOnly = await request(app.getHttpServer())
      .post('/policies')
      .set(bearer(placement.accessToken))
      .send({
        opportunityId: blockedOpportunityId,
        inceptionDate: '2026-10-01',
      })
      .expect(201);
    const blockedPolicyId = (placedOnly.body as PolicyBody).id;
    const blocked = await request(app.getHttpServer())
      .get(`/policies/${blockedPolicyId}/certificate`)
      .set(bearer(owningSales.accessToken))
      .expect(422);
    expect((blocked.body as { message: string }).message).toMatch(
      /no coverage to certify/i,
    );

    const arPolicyId = await issuedPolicy(
      app,
      placement.accessToken,
      owningSales.userId,
      'cert-ar',
      'AR',
    );

    // forbidden without policy.read
    await request(app.getHttpServer())
      .get(`/policies/${arPolicyId}/certificate`)
      .set(bearer(noPerm.accessToken))
      .expect(403);

    // unknown policy -> 404
    await request(app.getHttpServer())
      .get('/policies/11111111-1111-4111-8111-111111111111/certificate')
      .set(bearer(placement.accessToken))
      .expect(404);

    // a Sales Officer who does NOT own the customer -> 404 (same
    // visibility rule as the schedule-summary document)
    await request(app.getHttpServer())
      .get(`/policies/${arPolicyId}/certificate`)
      .set(bearer(otherSales.accessToken))
      .expect(404);

    // a Manager (cross-owner visibility) CAN reach it regardless of
    // ownership
    const managerRes = await request(app.getHttpServer())
      .get(`/policies/${arPolicyId}/certificate`)
      .set(bearer(manager.accessToken))
      .expect(200);
    expect((managerRes.body as Buffer).subarray(0, 5).toString('latin1')).toBe(
      '%PDF-',
    );

    // default: AR customer -> a real PDF
    const arDefault = await request(app.getHttpServer())
      .get(`/policies/${arPolicyId}/certificate`)
      .set(bearer(owningSales.accessToken))
      .expect(200);
    expect(arDefault.headers['content-type']).toContain('application/pdf');
    const arBuffer = arDefault.body as Buffer;
    expect(arBuffer.subarray(0, 5).toString('latin1')).toBe('%PDF-');

    /*
     * ─────────────────────────────────────────────────────────────────────────────────────
     * 🔴 OWNER DECISION 142 §٥ — AN ISSUED CERTIFICATE IS STORED. Its criteria are asserted
     * HERE, beside the act that performs them, rather than in a spec of their own: a separate
     * file would need a second copy of this suite's whole auth-and-opportunity chain, and a
     * second copy is a second thing to drift.
     *
     * Criterion 4 («another office sees neither the certificate nor its row») is NOT here and
     * cannot be: it is an RLS refusal, and `tenantScopeExtension` filters before the database
     * is ever asked. It is `certificate-stored.e2e-spec.ts`, over `APP_DATABASE_URL`.
     * ───────────────────────────────────────────────────────────────────────────────────── */

    // CRITERION 1 — one row in the documents table, linked to its policy, and the bytes stored.
    const stored = await prisma.document.findMany({
      where: { policyId: arPolicyId, category: 'CERTIFICATE_OF_INSURANCE' },
      include: { content: true },
    });
    expect(
      stored,
      'issuing a certificate did not create exactly one Document row — OWNER DECISION 142 §٥ criterion 1',
    ).toHaveLength(1);
    const certRow = stored[0];
    expect(certRow.policyId).toBe(arPolicyId);
    expect(certRow.content, 'the row has no stored bytes').not.toBeNull();

    /*
     * CRITERION 1, THE HALF THAT MATTERS — «ويُقرأ كما صدر».
     *
     * The digest is recomputed over what came BACK, and compared with the one stored beside the
     * bytes. A length check would pass against a truncation that happened to keep the length,
     * and comparing the stored digest to itself would prove nothing at all.
     */
    const storedBytes = Buffer.from(certRow.content!.bytes);
    expect(storedBytes.subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(certRow.content!.byteSize).toBe(storedBytes.byteLength);
    expect(
      createHash('sha256').update(storedBytes).digest('hex'),
      'the stored digest is not a digest of the stored bytes — «يُقرأ كما صدر» is not checkable',
    ).toBe(certRow.content!.sha256);

    // AND THE CAP IS HEADROOM THAT WAS MEASURED, not asserted: a real rendered certificate sits
    // well under 2 MiB, which is why that figure was chosen rather than inherited.
    expect(storedBytes.byteLength).toBeLessThan(2 * 1024 * 1024);

    /*
     * 🔴 OWNER DECISION 148 §٦ CRITERION 3 — A HUMAN REACHES THE FILE BY CLICKING, and what
     * comes back is byte-for-byte what was stored.
     *
     * `GET /documents/:id/content` is the route the screen's «تنزيل الملف» button calls. The
     * digest is computed over the DOWNLOADED body and compared with the stored one — so this
     * asserts the read path, not merely that a row exists.
     */
    const downloaded = await request(app.getHttpServer())
      .get(`/documents/${certRow.id}/content`)
      .set(bearer(placement.accessToken))
      .expect(200);
    expect(downloaded.headers['content-type']).toContain('application/pdf');
    const downloadedBytes = downloaded.body as Buffer;
    expect(
      createHash('sha256').update(downloadedBytes).digest('hex'),
      'the downloaded certificate is not byte-identical to the stored one',
    ).toBe(certRow.content!.sha256);
    expect(downloaded.headers['x-content-sha256']).toBe(
      certRow.content!.sha256,
    );

    // And an UPLOADED document has no bytes here — every other `Document` row is a pointer, and
    // 404 is what distinguishes «nothing stored» from «a zero-length file».
    const pointerRow = await prisma.document.findFirst({
      where: {
        policyId: arPolicyId,
        category: { not: 'CERTIFICATE_OF_INSURANCE' },
      },
    });
    if (pointerRow) {
      await request(app.getHttpServer())
        .get(`/documents/${pointerRow.id}/content`)
        .set(bearer(placement.accessToken))
        .expect(404);
    }

    /*
     * CRITERION 2 — this office is INSIDE its printed dates, so the correct stamp is NO stamp.
     * Asserted rather than skipped: a defect that stamped every certificate would otherwise
     * leave an inspector asking «what did you issue under study?» and being handed the whole
     * book. The stamped case is `renewal-under-study.criteria.spec.ts`'s subject.
     */
    expect(
      certRow.issuedUnderStudyLicenseId,
      'an ordinary issuance was stamped as issued-under-study',
    ).toBeNull();

    /*
     * CRITERION 5 — «لا مسار يحذف الشهادة». `deletionLocked` is true, and the delete route
     * refuses while it is. ⛔ The lock is never cleared on a certificate: retention is module
     * 11's question (decision 142 §٤) and until she rules it, nothing is destroyed.
     */
    expect(certRow.deletionLocked).toBe(true);
    /*
     * ⚠️ THE CALLER HOLDS `document.delete-override`, DELIBERATELY. `noPerm` is this test's
     * DATA_PROTECTION_OFFICER — named for lacking `policy.read`, which is irrelevant on a
     * document route — and the DPO is one of the two roles that may delete. So the 409 below
     * comes from THE LOCK and not from a missing permission, which a caller without the code
     * would have produced as a 403 while proving nothing about decision 142 §٥ criterion 5.
     */
    const refused = await request(app.getHttpServer())
      .delete(`/documents/${certRow.id}`)
      .set(bearer(noPerm.accessToken))
      .expect(409);
    expect((refused.body as { message: string }).message).toMatch(/locked/i);
    expect(
      await prisma.document.count({ where: { id: certRow.id } }),
      'the certificate was deleted',
    ).toBe(1);

    /*
     * 🔴 CRITERION 5, THE HALF THAT WAS MISSING — AND THE LOCK CANNOT BE LIFTED EITHER.
     *
     * The 409 above proves the delete refuses WHILE LOCKED. It says nothing about the route
     * whose whole purpose is to unlock, and that route is reached by the same code this caller
     * holds. Measured here on 2026-11-18 before the guard existed: it answered **201**, committed
     * `deletionLocked = false`, stamped `deletionOverrideByUserId`, and audited an UPDATE — and
     * the delete that followed answered **500**, from `DocumentContent_documentId_fkey`'s
     * `ON DELETE RESTRICT` (SQLSTATE 23001). The certificate itself survived, which is exactly
     * why this went unseen; what did not survive was «لا مسار يحذف الشهادة».
     *
     * ⚠️ THE CALLER IS THE SAME DPO AS ABOVE, DELIBERATELY — one of the two roles holding
     * `document.delete-override`. A caller without it would answer 403 and prove nothing.
     */
    const unlockRefused = await request(app.getHttpServer())
      .post(`/documents/${certRow.id}/deletion-override`)
      .set(bearer(noPerm.accessToken))
      .expect(409);
    expect(
      (unlockRefused.body as { message: string }).message,
      'the override refused for some OTHER reason than the stored file',
    ).toMatch(/stored in this system/i);

    /*
     * AND THE ROW DID NOT MOVE. A guard that threw after writing would still answer 409 here,
     * so the refusal is checked against the DATABASE and not against the status code.
     */
    const afterUnlockAttempt = await prisma.document.findUniqueOrThrow({
      where: { id: certRow.id },
      select: { deletionLocked: true, deletionOverrideByUserId: true },
    });
    expect(
      afterUnlockAttempt.deletionLocked,
      'the certificate was unlocked for deletion — decision 142 §٥ criterion 5',
    ).toBe(true);
    expect(
      afterUnlockAttempt.deletionOverrideByUserId,
      'somebody is on record as having overridden a certificate’s deletion lock',
    ).toBeNull();

    /* AND THE DELETE IS THEREFORE UNREACHABLE: it still refuses, and it refuses BY THE LOCK —
     * named, because the point is that the 500 above can no longer be reached at all. */
    const deleteStillRefused = await request(app.getHttpServer())
      .delete(`/documents/${certRow.id}`)
      .set(bearer(noPerm.accessToken))
      .expect(409);
    expect((deleteStillRefused.body as { message: string }).message).toMatch(
      /locked/i,
    );
    expect(
      await prisma.document.count({ where: { id: certRow.id } }),
      'the certificate was deleted',
    ).toBe(1);

    // explicit override: AR customer, ask for EN anyway
    const overridden = await request(app.getHttpServer())
      .get(`/policies/${arPolicyId}/certificate?language=EN`)
      .set(bearer(owningSales.accessToken))
      .expect(200);
    expect((overridden.body as Buffer).subarray(0, 5).toString('latin1')).toBe(
      '%PDF-',
    );

    // DUAL renders genuinely more content than a single-language document
    const dual = await request(app.getHttpServer())
      .get(`/policies/${arPolicyId}/certificate?language=DUAL`)
      .set(bearer(owningSales.accessToken))
      .expect(200);
    const dualBuffer = dual.body as Buffer;
    expect(dualBuffer.subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(dualBuffer.length).toBeGreaterThan(arBuffer.length);

    // an invalid language value 400s (class-validator @IsIn)
    await request(app.getHttpServer())
      .get(`/policies/${arPolicyId}/certificate?language=FR`)
      .set(bearer(owningSales.accessToken))
      .expect(400);

    // the certificate is genuinely smaller than the schedule-summary
    // document for the same policy — proof it is not the same content
    // under a different heading (no premium/tax/named-perils/extensions
    // breakdown)
    const scheduleDoc = await request(app.getHttpServer())
      .get(`/policies/${arPolicyId}/document?language=EN`)
      .set(bearer(owningSales.accessToken))
      .expect(200);
    const certDoc = await request(app.getHttpServer())
      .get(`/policies/${arPolicyId}/certificate?language=EN`)
      .set(bearer(owningSales.accessToken))
      .expect(200);
    expect((certDoc.body as Buffer).length).toBeLessThan(
      (scheduleDoc.body as Buffer).length,
    );

    // a `@code-reviewer` BLOCKER fix, verified directly: a CANCELLED or
    // EXPIRED policy — no exposed endpoint drives either transition yet,
    // so set directly, the same established e2e pattern this suite uses
    // to reach a state with no build endpoint (e.g. invoice.e2e-spec.ts
    // backdating dueDate) — refuses with 422 rather than issuing a
    // certificate that falsely attests coverage is "currently in force".
    await prisma.policy.update({
      where: { id: arPolicyId },
      data: { status: 'CANCELLED' },
    });
    const cancelledCert = await request(app.getHttpServer())
      .get(`/policies/${arPolicyId}/certificate`)
      .set(bearer(owningSales.accessToken))
      .expect(422);
    expect((cancelledCert.body as { message: string }).message).toMatch(
      /CANCELLED.*no longer in force/i,
    );

    await prisma.policy.update({
      where: { id: arPolicyId },
      data: { status: 'EXPIRED' },
    });
    const expiredCert = await request(app.getHttpServer())
      .get(`/policies/${arPolicyId}/certificate`)
      .set(bearer(owningSales.accessToken))
      .expect(422);
    expect((expiredCert.body as { message: string }).message).toMatch(
      /EXPIRED.*no longer in force/i,
    );

    // the schedule-summary document, by contrast, still renders a
    // cancelled/expired policy's coverage as an "as at" historical
    // snapshot — a DIFFERENT, deliberate gate than the certificate's,
    // not an oversight (see certificate-of-insurance-document.service.ts).
    await request(app.getHttpServer())
      .get(`/policies/${arPolicyId}/document`)
      .set(bearer(owningSales.accessToken))
      .expect(200);
  }, 45000);

  it('🔴 OWNER DECISION 149 §٥ — a certificate issued after the policy changed is stored too, beside the first', async () => {
    /* ─────────────────────────────────────────────────────────────────────────────────────
     * «كل شهادة تأمين سُلِّمت للعميل لها نسخة محفوظة: إذا تغيّرت الوثيقة ثم طُلبت شهادتها من
     *  جديد حُفظت الشهادة الجديدة بجانب القديمة، وإذا لم يتغيّر شيء بقيت نسخة واحدة.»
     *
     * Completes decision 142, which stored ONE copy per (policy, file name). All four criteria
     * are below, each named by its number.
     *
     * The fixture is this file's own proven one. ⛔ A fresh fixture was NOT invented for this:
     * message 44 lost time to an invented one that rendered a broken screen and looked like a
     * product defect, and `issuedPolicy` here is the shape the certificate route is already
     * known to accept.
     * ───────────────────────────────────────────────────────────────────────────────────── */
    const app = await boot();
    const placement = await makeUser(
      app,
      'pol-cert-149-plc',
      'PLACEMENT_TECHNICAL_OFFICER',
    );
    const owningSales = await makeUser(
      app,
      'pol-cert-149-sales',
      'SALES_RELATIONSHIP_OFFICER',
    );
    const policyId = await issuedPolicy(
      app,
      placement.accessToken,
      owningSales.userId,
      'cert-149',
      'AR',
    );

    const certificatesNow = () =>
      prisma.document.findMany({
        where: { policyId, category: 'CERTIFICATE_OF_INSURANCE' },
        include: { content: true },
        orderBy: { versionNumber: 'asc' },
      });

    /* ── CRITERION 1 — «تنزيلان بلا تغيّر في الوثيقة ⟵ سجلّ واحد» ───────────────────────── */
    await request(app.getHttpServer())
      .get(`/policies/${policyId}/certificate`)
      .set(bearer(owningSales.accessToken))
      .expect(200);
    await request(app.getHttpServer())
      .get(`/policies/${policyId}/certificate`)
      .set(bearer(owningSales.accessToken))
      .expect(200);

    const afterTwoDownloads = await certificatesNow();
    expect(
      afterTwoDownloads,
      'two downloads with NOTHING changed stored more than one certificate — decision 149 §٥ criterion 1. ' +
        'If this is two rows, the key is keyed on something that moves between renders: the PDF digest is ' +
        'not byte-stable, which §٤ rules out by name.',
    ).toHaveLength(1);
    const first = afterTwoDownloads[0];
    expect(first.versionNumber).toBe(1);
    expect(first.previousVersionId).toBeNull();
    expect(
      first.content?.issuedFactsSha256,
      'the stored certificate carries no facts digest, so no later certificate can be told apart from it',
    ).toMatch(/^[0-9a-f]{64}$/);

    /* ── CRITERION 2 — «تنزيل، ثم ملحق يغيّر ما تعرضه الشهادة، ثم تنزيل ⟵ سجلّان» ────────
     *
     * What the certificate SHOWS has to move. The sum insured is her own example (§٣).
     *
     * ⚠️ Written straight to the schedule rather than driven through the endorsement flow, and
     * the reason is scope rather than convenience: `POST /policies/:id/endorsements` is a
     * four-step maker/checker pipeline belonging to a different module, and routing through it
     * would make this test fail for reasons that have nothing to do with decision 149. What
     * this decision turns on is that a DISPLAYED FACT moved — not how it moved. The same
     * established pattern this file already uses for CANCELLED/EXPIRED above.
     */
    const schedule = await prisma.policySchedule.findFirst({
      where: { policyId },
      orderBy: { effectiveFrom: 'desc' },
    });
    expect(
      schedule,
      'the issued policy has no schedule to change',
    ).not.toBeNull();
    await prisma.policySchedule.update({
      where: { id: schedule!.id },
      data: { sumsInsured: { total: '9900000.000' } },
    });

    const afterChange = await request(app.getHttpServer())
      .get(`/policies/${policyId}/certificate`)
      .set(bearer(owningSales.accessToken))
      .expect(200);

    const bothCopies = await certificatesNow();
    expect(
      bothCopies,
      'the policy changed in what the certificate shows and the new certificate was NOT stored — ' +
        'decision 149 §٥ criterion 2. The customer holds a paper this system has no record of.',
    ).toHaveLength(2);
    const second = bothCopies[1];

    // «وكلٌّ يُقرأ كما صدر» — each copy reads back as the document it is, not as the other one.
    expect(second.content!.issuedFactsSha256).not.toBe(
      first.content!.issuedFactsSha256,
    );
    expect(
      createHash('sha256')
        .update(Buffer.from(second.content!.bytes))
        .digest('hex'),
      'the second copy’s stored digest is not a digest of its own stored bytes',
    ).toBe(second.content!.sha256);
    expect(
      createHash('sha256')
        .update(afterChange.body as Buffer)
        .digest('hex'),
      'the bytes handed to the customer are not the bytes stored for them',
    ).toBe(second.content!.sha256);

    // «بجانب القديمة» is recorded in the schema's own version chain, not left to `createdAt`.
    expect(second.versionNumber).toBe(2);
    expect(second.previousVersionId).toBe(first.id);

    /* ── CRITERION 3 — «النسخة الأولى لا تُعدَّل ولا تُحذَف بصدور الثانية» ────────────────── */
    const firstReread = bothCopies[0];
    expect(
      firstReread.id,
      'the first copy is gone — decision 149 §٥ criterion 3',
    ).toBe(first.id);
    expect(firstReread.fileName).toBe(first.fileName);
    expect(firstReread.content!.sha256).toBe(first.content!.sha256);
    expect(
      firstReread.content!.issuedFactsSha256,
      'the first copy’s facts digest was rewritten by the second issuance — criterion 3',
    ).toBe(first.content!.issuedFactsSha256);
    expect(firstReread.deletionLocked).toBe(true);
    expect(
      Buffer.from(firstReread.content!.bytes).equals(
        Buffer.from(first.content!.bytes),
      ),
      'the first copy’s BYTES changed when the second was issued — criterion 3',
    ).toBe(true);

    /* ── CRITERION 4 — «كل نسخة تحمل ختمها بحسب وقت صدورها» ─────────────────────────────
     *
     * The stamp is decided at each issuance by `assertMayPractise` and written once; there is no
     * update path for it anywhere. Asserted here as a PROPERTY of the two rows rather than by
     * moving the licence mid-test: the licence is a db-test-wide singleton, and the file's last
     * test is the one that owns moving it (see its header). What is checkable without touching
     * it is that each row carries its OWN value rather than inheriting the first's.
     */
    const stampedAtIssuance = await prisma.document.findMany({
      where: { policyId, category: 'CERTIFICATE_OF_INSURANCE' },
      select: {
        id: true,
        issuedUnderStudyLicenseId: true,
        versionNumber: true,
      },
      orderBy: { versionNumber: 'asc' },
    });
    expect(stampedAtIssuance).toHaveLength(2);
    for (const row of stampedAtIssuance) {
      // Each row's stamp is whatever the licence said at ITS issuance — today, not under study.
      expect(
        row.issuedUnderStudyLicenseId,
        `certificate v${row.versionNumber} carries a renewal stamp its issuance did not earn — criterion 4`,
      ).toBeNull();
    }

    /* ── AND BACK TO ONE: a further download with nothing changed adds nothing ───────────
     * Criterion 1 again, now that two copies exist — the case that distinguishes «store when it
     * changed» from «store every time», which is the defect this whole shape exists to avoid.
     */
    await request(app.getHttpServer())
      .get(`/policies/${policyId}/certificate`)
      .set(bearer(owningSales.accessToken))
      .expect(200);
    expect(
      await certificatesNow(),
      'a third download with nothing changed stored a third copy — criterion 1 fails once two exist',
    ).toHaveLength(2);

    /* ── THE SHAPE CHECK BITES, which the migration deliberately does not probe ───────────
     * `DocumentContent` has FOREIGN KEYS, so a parentless probe row inside the migration would
     * be refused by the FK and a handler counting any refusal as a pass would report the CHECK
     * proven on a run where it was never reached. Here the row is REAL, so the UPDATE below can
     * only fail on `DocumentContent_issuedFactsSha256_shape`.
     */
    await expect(
      prisma.documentContent.update({
        where: { documentId: first.id },
        data: { issuedFactsSha256: 'NOT-A-DIGEST' },
      }),
      'a malformed facts digest was accepted — the shape CHECK does not bite',
    ).rejects.toThrow();
  }, 60000);

  it('🔴 OWNER DECISION 153 §١ — the certificate handed over is named by the policy number, and its stored row is too', async () => {
    /* ─────────────────────────────────────────────────────────────────────────────────────
     * The owner's second demo walk downloaded one and read it (§U2). Its FILE NAME was
     * `certificate-of-insurance-ced189b0-6b28-4265-828b-9f1fdf0e9785-AR.pdf` — the policy's
     * internal id, which her §٦ criterion 2 rules out of what the customer receives.
     *
     * ⚠️ WHY THIS IS AN e2e AND THE CONTENT TEST IS NOT. The name is built in the service and
     * placed into an HTTP HEADER by the controller; a unit test on the template cannot see
     * either. `certificate-file-name.spec.ts` pins the function, this pins that the function
     * is what the route actually uses — and that the STORED row took the same name, which is
     * what an inspector reading the document register sees.
     *
     * The fixture is this file's own proven one. ⛔ No fresh fixture was invented: message 44
     * lost time to one that rendered a broken screen and looked like a product defect.
     * ───────────────────────────────────────────────────────────────────────────────────── */
    const app = await boot();
    const placement = await makeUser(
      app,
      'pol-cert-153-plc',
      'PLACEMENT_TECHNICAL_OFFICER',
    );
    const owningSales = await makeUser(
      app,
      'pol-cert-153-sales',
      'SALES_RELATIONSHIP_OFFICER',
    );
    const policyId = await issuedPolicy(
      app,
      placement.accessToken,
      owningSales.userId,
      'cert-153',
      'AR',
    );
    const policy = await prisma.policy.findUniqueOrThrow({
      where: { id: policyId },
      select: { policyNumber: true },
    });
    expect(
      policy.policyNumber,
      'the fixture produced a policy with no number, so the assertions below would be vacuous',
    ).toBeTruthy();

    const res = await request(app.getHttpServer())
      .get(`/policies/${policyId}/certificate`)
      .set(bearer(owningSales.accessToken))
      .expect(200);

    const disposition = String(res.headers['content-disposition']);
    expect(
      disposition,
      'the download is not named by the policy number — decision 153 ruling 1',
    ).toContain(policy.policyNumber!);
    expect(
      disposition,
      'the policy uuid is still in the file name the customer saves — §٦ criterion 2',
    ).not.toContain(policyId);
    expect(disposition).not.toMatch(
      /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i,
    );

    /*
     * AND THE STORED ROW CARRIES THE SAME NAME — decision 142's register is what an inspector
     * reads, and a register naming the uuid while the customer holds a differently-named file
     * is two names for one document.
     */
    const stored = await prisma.document.findMany({
      where: { policyId, category: 'CERTIFICATE_OF_INSURANCE' },
      select: { fileName: true, versionNumber: true },
      orderBy: { versionNumber: 'asc' },
    });
    expect(stored).toHaveLength(1);
    expect(stored[0].fileName).toContain(policy.policyNumber!);
    expect(stored[0].fileName).not.toContain(policyId);

    /*
     * ⚠️ AND A SECOND DOWNLOAD WITH NOTHING CHANGED STILL STORES NOTHING NEW — decision 149
     * criterion 1, re-asserted here because BOTH halves of its key moved in this change: the
     * file name (ruling 1) and the facts digest (the office, its licence and the Arabic names
     * are now part of the rendered HTML the digest is taken over). A certificate stored BEFORE
     * this shipped therefore matches nothing and is stored BESIDE the new one, which is
     * decision 149 working rather than a defect — but two downloads AFTER it must still be one
     * row, and that is what would break if the key had become unstable.
     */
    await request(app.getHttpServer())
      .get(`/policies/${policyId}/certificate`)
      .set(bearer(owningSales.accessToken))
      .expect(200);
    expect(
      await prisma.document.count({
        where: { policyId, category: 'CERTIFICATE_OF_INSURANCE' },
      }),
      'the key moved between two identical renders — decision 149 §٤ rules out exactly this',
    ).toBe(1);
  }, 60000);

  // Process 51 (backlog Part C #51's first checkbox) — "automatically block
  // new business issuance once the license lapses." `BrokerLicense` is a
  // SINGLETON shared by the whole real db-test database, not scoped to this
  // test's own ids — unlike every other fixture in this file. Two safety
  // rules follow directly from that and are both honoured below: (1) db-test
  // is cumulative across test runs (see project memory) — a prior run may
  // have already created the record, so setup tolerates a 409 rather than
  // assuming a clean slate; (2) this test is the LAST one in this file (and
  // wrapped in try/finally) so that whatever state it puts the license in
  // mid-test is ALWAYS restored to active + a far-future expiry before the
  // file ends — leaving it lapsed would silently 422 every Policy `place()`
  // call in every e2e spec file that runs afterward (`fileParallelism:
  // false` in vitest-e2e.config.ts means files run sequentially, so this
  // restore-before-finish is sufficient, not just best-effort).
  it('refuses to place a policy with an insurer the office has deactivated, and the existing policy with them is untouched', async () => {
    // Insurer management — `Insurer.isActive` had never been read by anything, so a
    // deactivate button would have been decorative. Placement is where the decision
    // bites: it is the moment the office commits money and obligation.
    //
    // The insurer is deactivated AFTER quoting and after the client accepted, which
    // is the case the shortlist guard cannot cover — that guard stops a deactivated
    // insurer being taken to market, not one deactivated mid-flight.
    const app = await boot();
    const plc = await makeUser(
      app,
      'pol-insdeact-plc',
      'PLACEMENT_TECHNICAL_OFFICER',
      'SALES_RELATIONSHIP_OFFICER',
    );
    const chk = await makeUser(
      app,
      'pol-insdeact-chk',
      'POLICY_CHECKING_OFFICER',
    );

    // First: a policy placed while the insurer was active, so the "existing
    // obligations continue" half can be asserted on a real row rather than argued.
    const before = await acceptedOpportunity(
      app,
      plc.accessToken,
      plc.userId,
      'insdeact-before',
    );
    const placed = await request(app.getHttpServer())
      .post('/policies')
      .set(bearer(plc.accessToken))
      .send({
        opportunityId: before.opportunityId,
        inceptionDate: '2026-03-01',
      })
      .expect(201);
    const placedId = (placed.body as PolicyBody).id;

    // Now a second opportunity, accepted, with the SAME insurer — then deactivate.
    const after = await acceptedOpportunity(
      app,
      plc.accessToken,
      plc.userId,
      'insdeact-after',
    );
    await prisma.insurer.update({
      where: { id: after.insurerId },
      data: { isActive: false },
    });

    try {
      const refused = await request(app.getHttpServer())
        .post('/policies')
        .set(bearer(plc.accessToken))
        .send({
          opportunityId: after.opportunityId,
          inceptionDate: '2026-03-01',
        })
        .expect(422);
      // The message names the insurer and says what to do. "Existing policies,
      // claims and invoices are unaffected" is in it deliberately: whoever hits
      // this needs to know deactivation did not break anything already placed.
      expect((refused.body as { message: string }).message).toContain(
        'deactivated insurer',
      );

      // EXISTING OBLIGATIONS CONTINUE. The policy placed a moment ago is still
      // readable, still carries its insurer, and the insurer's name still renders —
      // deactivation is not a delete, and nothing about the in-force book changes.
      const still = await request(app.getHttpServer())
        .get(`/policies/${placedId}`)
        .set(bearer(chk.accessToken))
        .expect(200);
      const body = still.body as PolicyBody & {
        insurer: { id: string; name: string } | null;
      };
      expect(body.id).toBe(placedId);
      expect(body.insurer?.name.length ?? 0).toBeGreaterThan(0);
    } finally {
      // Restore, because db-test is cumulative and a deactivated insurer would
      // change what a later spec's picker returns.
      await prisma.insurer.update({
        where: { id: after.insurerId },
        data: { isActive: true },
      });
    }
  });

  it('refuses a policy for an IMPORTED customer whose file is incomplete, naming what is missing, and only for an imported one (owner decision 208)', async () => {
    const app = await boot();
    const plc = await makeUser(
      app,
      'pol-imported',
      'PLACEMENT_TECHNICAL_OFFICER',
    );
    const { opportunityId, customerId } = await acceptedOpportunity(
      app,
      plc.accessToken,
      plc.userId,
      'imported',
    );
    const place = () =>
      request(app.getHttpServer())
        .post('/policies')
        .set(bearer(plc.accessToken))
        .send({ opportunityId, inceptionDate: '2026-10-01' });

    await prisma.customer.update({
      where: { id: customerId },
      data: { source: 'LEGACY_IMPORT' },
    });
    const refused = await place().expect(422);
    const body = refused.body as { code: string; params: { missing: string } };
    expect(body.code).toBe('POLICY_IMPORTED_FILE_INCOMPLETE');
    expect(body.params.missing.split('\n')).toContain('nationality');
    expect(await prisma.policy.count({ where: { customerId } })).toBe(0);

    // The same file on a customer the office registered itself is not what this rule is about.
    await prisma.customer.update({
      where: { id: customerId },
      data: { source: 'PLATFORM' },
    });
    await place().expect(201);
  });

  it('blocks new business (place) once the broker license has lapsed, and restores it before finishing (backlog Part C #51)', async () => {
    const app = await boot();
    const compliance = await makeUser(
      app,
      'pol-lic-compliance',
      'COMPLIANCE_OFFICER',
    );
    const plc = await makeUser(
      app,
      'pol-lic-plc',
      'PLACEMENT_TECHNICAL_OFFICER',
      'SALES_RELATIONSHIP_OFFICER',
    );
    interface BrokerLicenseBody {
      status: string;
      isCurrentlyLapsed: boolean;
      expiresAt: string;
    }
    interface BrokerLicenseSeriesBody {
      current: BrokerLicenseBody | null;
      terms: BrokerLicenseBody[];
    }

    /*
     * MODULE 0 ITEM (c) reshaped this setup, and the reasons are worth keeping.
     *
     * The licence is a SERIES OF TERMS now, so `renew` APPENDS rather than overwriting one global
     * row. That breaks fixed values twice over against the cumulative db-test:
     * `@@unique([organizationId, licenseNumber, expiresAt])` collides on a re-run, and several terms
     * sharing one expiry makes "the current term" an arbitrary id tie-break — so the restore at the
     * end could not guarantee it had left an ACTIVE term current, which is what every later e2e
     * file placing a Policy depends on.
     *
     * Each term below therefore gets a run-unique number and an expiry past everything already
     * recorded. And the certificate is MANDATORY on every term, so each send carries one.
     */
    const RUN = Date.now().toString(36);
    // One paper is filed once, so each term is sent its own.
    const certificate = async () => ({
      certificatePaperId: await uploadPaper(
        app,
        compliance.accessToken,
        'cbj-licence-' + RUN + '.pdf',
      ),
    });

    const existing = await request(app.getHttpServer())
      .get('/broker-license')
      .set(bearer(compliance.accessToken))
      .expect(200);
    const highestYear = (existing.body as BrokerLicenseSeriesBody).terms.reduce(
      (max, t) => Math.max(max, new Date(t.expiresAt).getUTCFullYear()),
      2030,
    );
    const expiryIn = (offset: number) => highestYear + offset + '-12-31';

    // Deterministically a 409: this office already holds a term — the migration kept the
    // pre-existing one and the seed gives a fresh database one. It used to tolerate 201-or-409
    // because the row was global and might not have existed.
    await request(app.getHttpServer())
      .post('/broker-license')
      .set(bearer(compliance.accessToken))
      .send({
        licenseNumber: 'CBJ-E2E-' + RUN,
        expiresAt: expiryIn(1),
        ...(await certificate()),
      })
      .expect(409);

    // No `finally` here (ESLint's `no-unsafe-finally` — a `throw` inside
    // `finally` would silently swallow a genuine assertion failure from the
    // `try` block below it, hiding the real cause). Instead the restore
    // runs unconditionally right after the try/catch, and whichever failed
    // — the test body, the restore, or both — is what actually throws.
    let testError: unknown = null;
    try {
      /*
       * A non-Compliance actor cannot touch the licence at all.
       *
       * RE-POINTED from `POST /broker-license/mark-lapsed`, which is GONE. That route took no body
       * and flipped a two-value column, so the office record of a CBJ suspension carried no basis,
       * no effective date, no decision reference and no letter. The permission being asserted is
       * the same (`license.manage`); what is asserted now is that the REPLACEMENT route is just as
       * closed.
       */
      await request(app.getHttpServer())
        .post('/broker-license/regulatory-actions')
        .set(bearer(plc.accessToken))
        .send({
          kind: 'SUSPENSION',
          basis: 'SANCTION',
          effectiveFrom: '2026-01-01',
          decisionRef: 'should-not-apply',
        })
        .expect(403);

      // Confirm the license reads as active + not lapsed before the block
      // scenario, whether this run created it or a prior run left it so.
      const renewedActive = await request(app.getHttpServer())
        .post('/broker-license/renew')
        .set(bearer(compliance.accessToken))
        .send({
          licenseNumber: 'CBJ-E2E-' + RUN + '-A',
          expiresAt: expiryIn(1),
          ...(await certificate()),
        })
        .expect(201);
      expect((renewedActive.body as BrokerLicenseBody).isCurrentlyLapsed).toBe(
        false,
      );

      // A normal placement succeeds while the license is active.
      const { opportunityId: okOpportunityId } = await acceptedOpportunity(
        app,
        plc.accessToken,
        plc.userId,
        'license-ok',
      );
      await request(app.getHttpServer())
        .post('/policies')
        .set(bearer(plc.accessToken))
        .send({ opportunityId: okOpportunityId, inceptionDate: '2026-10-01' })
        .expect(201);

      /*
       * THE CHAIN FOR THE BLOCKED CASE IS BUILT FIRST, WHILE THE LICENCE IS STILL CURRENT — and
       * that is a real consequence of module 0-ب's licence batch rather than test bookkeeping.
       *
       * It used to be built after the lapse, which was fine when `assertLicenseNotLapsed` gated
       * `place()` and nothing else. Five more acts are gated now, and `acceptedOpportunity` walks
       * through one of them: `POST /recommendations/:id/send` is `ISSUE_RECOMMENDATION`. So the
       * fixture for the blocked placement was itself refused by the gate it exists to test, and the
       * failure read `expected 201, got 422` on a RECOMMENDATION SEND — which looks like an
       * unrelated module until you know the gate widened.
       */
      const { opportunityId: blockedOpportunityId } = await acceptedOpportunity(
        app,
        plc.accessToken,
        plc.userId,
        'license-blocked',
      );

      /*
       * SUSPEND THE LICENCE, then confirm a NEW placement is blocked.
       *
       * RE-POINTED, and the reversal is worth stating: this used to flip `BrokerLicense.status` to
       * `'lapsed'` — a stored flag that was the THIRD of three answers to whether the office may
       * practise, and the one the derivation's six states replaced. The office is now made
       * unlicensed the way it happens in reality, by recording the CBJ decision, and the refusal
       * comes from `LicenseGateService` — the one answer, which this placement path consults
       * through `assertMayPractise('PLACE_POLICY')`.
       */
      const suspendRef = 'CBJ/POLICY-E2E/' + RUN;
      const lapsed = await request(app.getHttpServer())
        .post('/broker-license/regulatory-actions')
        .set(bearer(compliance.accessToken))
        .send({
          kind: 'SUSPENSION',
          basis: 'SANCTION',
          effectiveFrom: new Date().toISOString().slice(0, 10),
          decisionRef: suspendRef,
        })
        .expect(201);
      // The derived standing, not a stored flag — and CITABLE, which is the whole difference.
      expect(
        (lapsed.body as { status: string; mayPractise: boolean }).status,
      ).toBe('SUSPENDED');
      expect((lapsed.body as { mayPractise: boolean }).mayPractise).toBe(false);

      const blocked = await request(app.getHttpServer())
        .post('/policies')
        .set(bearer(plc.accessToken))
        .send({
          opportunityId: blockedOpportunityId,
          inceptionDate: '2026-10-01',
        })
        .expect(422);
      /*
       * The refusal is `LicenseGateService`'s now, so it NAMES THE ACT and cites the article — and
       * the old `/license.*lapsed/i` could not have caught either. It also names what is NOT
       * affected, which is asserted because an over-wide reading of the block is a worse defect
       * than the block missing.
       */
      expect((blocked.body as { message: string }).message).toMatch(
        /placing new business/i,
      );
      expect((blocked.body as { message: string }).message).toMatch(/21\/a\/9/);
      expect((blocked.body as { message: string }).message).toMatch(
        /collection/i,
      );
      // No Policy row was created for the blocked Opportunity.
      const noPolicy = await prisma.policy.findUnique({
        where: { opportunityId: blockedOpportunityId },
      });
      expect(noPolicy).toBeNull();
    } catch (err) {
      testError = err;
    }

    // ALWAYS restore — see this test's own header comment for why this is
    // load-bearing for every e2e file that runs after this one. A
    // @code-reviewer MAJOR on the first pass: only checking
    // isCurrentlyLapsed when restored.status === 201 misses the far more
    // likely failure mode (renew itself returning a non-201 — a transient
    // hiccup, an expired token, a real regression) — in that case the old
    // check silently did nothing, leaving the singleton lapsed with no
    // signal. Both conditions are asserted unconditionally now.
    /*
     * THE RESTORE NEEDED A SECOND HALF, and that is a real consequence of the change rather than
     * bookkeeping: appending a later TERM used to be enough, because the thing blocking placement
     * was a column on the old term. A recorded CBJ suspension is a fact about the OFFICE and
     * outlives the term, so it has to be cleared by the regulator undoing its own act — art. 14/b,
     * a recorded REINSTATEMENT.
     *
     * This runs FIRST, before the renewal, so that a failure here is reported as itself rather than
     * as a renewal that appeared to work and left every later e2e file blocked.
     */
    const reinstated = await request(app.getHttpServer())
      .post('/broker-license/regulatory-actions')
      .set(bearer(compliance.accessToken))
      .send({
        kind: 'REINSTATEMENT',
        basis: 'SANCTION',
        effectiveFrom: new Date().toISOString().slice(0, 10),
        decisionRef: 'CBJ/POLICY-E2E/' + RUN + '/REINSTATE',
      });
    if (reinstated.status !== 201) {
      throw new Error(
        `Broker licence reinstatement failed (status ${reinstated.status}: ${JSON.stringify(reinstated.body)}) — every subsequent e2e file placing a Policy would now be blocked.`,
      );
    }

    const restored = await request(app.getHttpServer())
      .post('/broker-license/renew')
      .set(bearer(compliance.accessToken))
      .send({
        licenseNumber: 'CBJ-E2E-' + RUN + '-RESTORE',
        expiresAt: expiryIn(3),
        ...(await certificate()),
      });
    if (restored.status !== 201) {
      throw new Error(
        `Broker license restore failed (status ${restored.status}: ${JSON.stringify(restored.body)}) — every subsequent e2e file placing a Policy would now be blocked.` +
          (testError
            ? ` Also, the test body itself failed: ${(testError as Error).message}`
            : ''),
      );
    }
    if ((restored.body as BrokerLicenseBody).isCurrentlyLapsed) {
      throw new Error(
        'Broker license restore did not clear isCurrentlyLapsed — every subsequent e2e file placing a Policy would now be blocked.' +
          (testError
            ? ` Also, the test body itself failed: ${(testError as Error).message}`
            : ''),
      );
    }
    if (testError instanceof Error) throw testError;
    if (testError) throw new Error(JSON.stringify(testError));
  });
});

/**
 * The book-wide `GET /policies` — added so a Policy Checking Officer has a
 * work surface at all. Before this, the endpoint refused any call that did
 * not name exactly one opportunity or customer, which left the role whose
 * whole job is Process 20 QC with no way to find a policy it had not already
 * been handed the id for.
 *
 * The assertions below are scoped to ids this test created. `db-test` is
 * cumulative, so a global count would be meaningless here.
 */
describe('Policy list (e2e) — book-wide GET /policies', () => {
  it('scopes an owner-limited role to its own book, and lets a cross-book role see both', async () => {
    const app = await boot();
    const plc = await makeUser(app, 'pl-plc', 'PLACEMENT_TECHNICAL_OFFICER');
    const salesA = await makeUser(app, 'pl-sa', 'SALES_RELATIONSHIP_OFFICER');
    const salesB = await makeUser(app, 'pl-sb', 'SALES_RELATIONSHIP_OFFICER');
    const checker = await makeUser(app, 'pl-chk', 'POLICY_CHECKING_OFFICER');

    // Two policies on two customers with two different owners. Both are
    // PLACED by the placement officer, who reaches the whole book — so
    // ownership comes from the Customer, never from who did the placing.
    const policyA = await issuedPolicy(
      app,
      plc.accessToken,
      salesA.userId,
      'own-a',
    );
    const policyB = await issuedPolicy(
      app,
      plc.accessToken,
      salesB.userId,
      'own-b',
    );

    const pageFor = async (token: string, qs = '') => {
      const res = await request(app.getHttpServer())
        .get(`/policies${qs}`)
        .set(bearer(token))
        .expect(200);
      return res.body as {
        items: PolicyBody[];
        total: number;
        pageSize: number;
      };
    };

    // An owner-limited caller's whole book has to fit on one page for a
    // `not.toContain` below to mean anything: otherwise the absence is only an
    // absence from the first 50 rows. These two users own one policy each, so
    // it does — and this asserts that rather than assuming it.
    const ownIdsFor = async (token: string): Promise<string[]> => {
      const page = await pageFor(token);
      expect(page.total).toBeLessThanOrEqual(page.pageSize);
      expect(page.total).toBe(page.items.length);
      return page.items.map((p) => p.id);
    };

    // Sales A sees its own and NOT Sales B's. Asserting BOTH halves matters:
    // "does not contain B" alone would also pass if the list came back empty.
    const seenByA = await ownIdsFor(salesA.accessToken);
    expect(seenByA).toContain(policyA);
    expect(seenByA).not.toContain(policyB);

    const seenByB = await ownIdsFor(salesB.accessToken);
    expect(seenByB).toContain(policyB);
    expect(seenByB).not.toContain(policyA);

    // The Policy Checking Officer works the whole book (Process 20 QC). No
    // single-page assertion here: this reads the accumulated test database, so
    // there genuinely are later pages — both policies were just created, and
    // the list is newest-first.
    const checkerPage = await pageFor(checker.accessToken);
    const seenByChecker = checkerPage.items.map((p) => p.id);
    expect(seenByChecker).toContain(policyA);
    expect(seenByChecker).toContain(policyB);
  });

  it('filters by status and by search, in the query rather than after the page', async () => {
    const app = await boot();
    const plc = await makeUser(app, 'pl-f-plc', 'PLACEMENT_TECHNICAL_OFFICER');
    const checker = await makeUser(app, 'pl-f-chk', 'POLICY_CHECKING_OFFICER');
    const policyId = await issuedPolicy(
      app,
      plc.accessToken,
      plc.userId,
      'filt',
    );

    const row = await prisma.policy.findUniqueOrThrow({
      where: { id: policyId },
      include: { customer: { select: { legalName: true } } },
    });
    expect(row.status).toBe('ISSUED');

    const ids = async (qs: string): Promise<string[]> => {
      const res = await request(app.getHttpServer())
        .get(`/policies?${qs}`)
        .set(bearer(checker.accessToken))
        .expect(200);
      return (res.body as { items: PolicyBody[] }).items.map((p) => p.id);
    };

    // Matching status includes it; a different status excludes it.
    expect(await ids('status=ISSUED')).toContain(policyId);
    expect(await ids('status=CANCELLED')).not.toContain(policyId);

    // Search hits the customer's legal name and the policy number.
    expect(
      await ids(`search=${encodeURIComponent(row.customer.legalName)}`),
    ).toContain(policyId);
    expect(
      await ids(`search=${encodeURIComponent(row.policyNumber as string)}`),
    ).toContain(policyId);
    expect(await ids('search=definitely-no-such-policy-xyz')).not.toContain(
      policyId,
    );

    // Status and search compose rather than overriding one another.
    expect(
      await ids(
        `status=ISSUED&search=${encodeURIComponent(row.customer.legalName)}`,
      ),
    ).toContain(policyId);
    expect(
      await ids(
        `status=CANCELLED&search=${encodeURIComponent(row.customer.legalName)}`,
      ),
    ).not.toContain(policyId);
  });

  it('still refuses two scopes at once, and still gates on policy.read', async () => {
    const app = await boot();
    const plc = await makeUser(app, 'pl-g-plc', 'PLACEMENT_TECHNICAL_OFFICER');
    const checker = await makeUser(app, 'pl-g-chk', 'POLICY_CHECKING_OFFICER');
    const policyId = await issuedPolicy(
      app,
      plc.accessToken,
      plc.userId,
      'gate',
    );
    const row = await prisma.policy.findUniqueOrThrow({
      where: { id: policyId },
      select: { customerId: true, opportunityId: true },
    });

    // Two scopes are two different questions — answering one silently would
    // be worse than refusing.
    const both = await request(app.getHttpServer())
      .get(
        `/policies?opportunityId=${row.opportunityId}&customerId=${row.customerId}`,
      )
      .set(bearer(checker.accessToken))
      .expect(422);
    expect(JSON.stringify(both.body)).toContain('at most one');

    // Each scope on its own still works, unchanged.
    await request(app.getHttpServer())
      .get(`/policies?customerId=${row.customerId}`)
      .set(bearer(checker.accessToken))
      .expect(200);

    // An unknown status is refused by the DTO rather than silently ignored.
    await request(app.getHttpServer())
      .get('/policies?status=NOT_A_STATUS')
      .set(bearer(checker.accessToken))
      .expect(400);

    // A role with no policy.read at all cannot reach the list.
    const dpo = await makeUser(app, 'pl-g-dpo', 'DATA_PROTECTION_OFFICER');
    await request(app.getHttpServer())
      .get('/policies')
      .set(bearer(dpo.accessToken))
      .expect(403);
  });
});
