import { afterAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { ensureRole, prisma } from './tenant-prisma';
import { Prisma, type RoleName } from '@ibms/db';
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
  }[];
}
interface ClaimBody {
  id: string;
  policyId: string;
  status: string;
  estimatedLoss: string;
  isThirdPartyInvolved: boolean;
  isLargeClaim: boolean;
  classification: string;
  thirdParty: {
    fullName: string | null;
    subrogationRecoveryFlag: boolean;
  } | null;
  coverage: {
    scheduleId: string;
    effectiveFrom: string;
    effectiveTo: string | null;
  } | null;
  coverageResolvedAtLossDate: boolean;
  claimNumber: string | null;
  insurerClaimReference: string | null;
  adjuster: {
    name: string;
    firm: string | null;
    assignedAt: string;
    surveyCompletedAt: string | null;
    investigationCompletedAt: string | null;
  } | null;
  documents: {
    id: string;
    docType: string;
    category: string;
    classification: string;
    fileName: string;
    versionNumber: number;
    uploadedByUserId: string;
  }[];
  documentChecklist: { docType: string; required: boolean; present: boolean }[];
  documentationComplete: boolean;
  missingMandatoryDocuments: string[];
  assessment: {
    surveyCompletedAt: string | null;
    investigationCompletedAt: string | null;
    adjusterWorkComplete: boolean;
    readyForAssessment: boolean;
    outcome: string | null;
  };
  followUp: {
    followUpAlerts: {
      id: string;
      triggeredAt: string;
      resolvedAt: string | null;
    }[];
    followUpAlertOpen: boolean;
    followUpAlertThresholdDays: number;
    awaitingInsurerResponse: boolean;
    awaitingInsurerSince: string | null;
  };
  settlement: {
    estimatedLoss: string;
    approvedAmount: string | null;
    deductible: string | null;
    netSettlement: string | null;
    brokerProcessedPayment: boolean;
    approvedByUserId: string | null;
    secondApproverUserId: string | null;
    secondApproverRequired: boolean;
    settled: boolean;
    clientPaymentConfirmedAt: string | null;
  } | null;
  closedAt: string | null;
  statusHistory: {
    fromStatus: string | null;
    toStatus: string;
    changedByUserId: string;
  }[];
}

interface FollowUpScanBody {
  awaiting: number;
  due: number;
  raised: number;
  skippedAlreadyAlerted: number;
  autoResolved: number;
  failed: number;
}

const ISSUED_SCHEDULE = {
  limits: { buildings: '5000000.000' },
  sumsInsured: { total: '5000000.000' },
  namedPerils: ['fire', 'flood'],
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
    .send({ fullName: 'Claim E2E User', email, password: PASSWORD })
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

/** Place + issue a policy (a coverage schedule now exists) with an explicit
 * period — enough for a Process 23 claim notification. */
async function issuedPolicy(
  app: INestApplication<App>,
  placerToken: string,
  ownerUserId: string,
  tag: string,
  period: { inceptionDate: string; expiryDate: string },
): Promise<{ policyId: string; scheduleId: string }> {
  const rand = Math.random().toString(36).slice(2, 8);
  const customer = await prisma.customer.create({
    data: {
      customerType: 'CORPORATE',
      legalName: `Claim E2E ${tag} ${rand}`,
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
  const insurer = await makeInsurer(`Claim E2E ${tag} ins ${rand}`);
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
      evidenceRef: `env-${tag}`,
    })
    .expect(201);

  const placed = await request(app.getHttpServer())
    .post('/policies')
    .set(bearer(placerToken))
    .send({ opportunityId: opportunity.id, ...period })
    .expect(201);
  const policyId = (placed.body as PolicyBody).id;
  await request(app.getHttpServer())
    .post(`/policies/${policyId}/issuance`)
    .set(bearer(placerToken))
    .send({
      policyNumber: `POL-CLM-${Date.now()}-${rand}`,
      issuedPremium: '120000.000',
      schedule: { ...ISSUED_SCHEDULE, effectiveFrom: period.inceptionDate },
      documents: [],
    })
    .expect(201);

  const policy = await request(app.getHttpServer())
    .get(`/policies/${policyId}`)
    .set(bearer(placerToken))
    .expect(200);
  const scheduleId = (policy.body as PolicyBody).schedules[0].id;
  return { policyId, scheduleId };
}

describe('Claim Notification + Registration + Documentation + Assessment + Follow-up + Settlement + Closure + Analytics (e2e) — backlog Part C #23-30', () => {
  afterAll(async () => {
    if (sharedApp) await sharedApp.close();
    sharedApp = undefined;
  });

  it('notifies a claim at NOTIFIED and resolves the coverage version in force on the loss date — not the current one', async () => {
    const app = await boot();
    const plc = await makeUser(app, 'clm-plc', 'PLACEMENT_TECHNICAL_OFFICER');
    // a pure Claims Officer — no PLACEMENT role. Notifies + reads via
    // claim.notify / claim.read and the policy.read grant added at #23.
    const clm = await makeUser(app, 'clm-officer', 'CLAIMS_OFFICER');

    const { policyId, scheduleId } = await issuedPolicy(
      app,
      plc.accessToken,
      plc.userId,
      'resolve',
      { inceptionDate: '2026-01-01', expiryDate: '2027-01-01' },
    );

    // Simulate a mid-term endorsement: close v1 at 2026-06-01, open v2.
    const boundary = new Date('2026-06-01T00:00:00.000Z');
    await prisma.policySchedule.update({
      where: { id: scheduleId },
      data: { effectiveTo: boundary },
    });
    const v2 = await prisma.policySchedule.create({
      data: {
        policyId,
        effectiveFrom: boundary,
        limits: { buildings: '6000000.000' },
        sumsInsured: { total: '6000000.000' },
        namedPerils: ['fire', 'flood'],
        extensions: ['debris removal'],
      },
    });

    // Loss BEFORE the endorsement -> resolves to the (now closed) v1.
    const beforeRes = await request(app.getHttpServer())
      .post('/claims')
      .set(bearer(clm.accessToken))
      .send({
        policyId,
        lossDate: '2026-03-15',
        causeOfLoss: 'Storm damage to the warehouse roof.',
        lossLocation: 'Unit 4, Sahab Industrial Estate',
        estimatedLoss: '18000.000',
      })
      .expect(201);
    const before = beforeRes.body as ClaimBody;
    expect(before.status).toBe('NOTIFIED');
    expect(before.classification).toBe('HIGHLY_CONFIDENTIAL');
    expect(before.isLargeClaim).toBe(false);
    expect(before.coverage?.scheduleId).toBe(scheduleId);
    expect(before.coverageResolvedAtLossDate).toBe(true);
    expect(before.statusHistory).toHaveLength(1);
    expect(before.statusHistory[0]).toMatchObject({
      fromStatus: null,
      toStatus: 'NOTIFIED',
      changedByUserId: clm.userId,
    });

    // Loss AFTER the endorsement -> resolves to v2.
    const afterRes = await request(app.getHttpServer())
      .post('/claims')
      .set(bearer(clm.accessToken))
      .send({
        policyId,
        lossDate: '2026-08-01',
        causeOfLoss: 'Fire in the packing hall.',
        estimatedLoss: '30000.000',
      })
      .expect(201);
    const after = afterRes.body as ClaimBody;
    expect(after.coverage?.scheduleId).toBe(v2.id);
    expect(after.isLargeClaim).toBe(true); // >= 25000 drafted threshold

    // no direct .status writes — the claim was created at @default(NOTIFIED)
    const notifiedHistory = await prisma.claimStatusHistory.count({
      where: { claimId: before.id },
    });
    expect(notifiedHistory).toBe(1);

    const list = await request(app.getHttpServer())
      .get(`/claims?policyId=${policyId}`)
      .set(bearer(clm.accessToken))
      .expect(200);
    // `GET /claims` returns the same paged envelope on every branch —
    // scoped or queue — so the client has one shape per endpoint.
    expect((list.body as { items: ClaimBody[] }).items.length).toBe(2);

    // reads of a HIGHLY_CONFIDENTIAL Claim are audited as sensitive-data
    // access (Part 10.3 / sensitive-data-handling.md) — one for the list, one
    // for a subsequent GET /:id.
    await request(app.getHttpServer())
      .get(`/claims/${before.id}`)
      .set(bearer(clm.accessToken))
      .expect(200);
    const sensitiveReads = await prisma.auditLogEntry.findMany({
      where: {
        action: 'READ',
        entityType: { in: ['Claim', 'Policy'] },
        isSensitiveDataAccess: true,
        userId: clm.userId,
      },
    });
    expect(sensitiveReads.length).toBeGreaterThanOrEqual(2);
    // never the claim narrative
    expect(JSON.stringify(sensitiveReads)).not.toContain('warehouse roof');
  });

  it('the claims QUEUE: a Claims Officer can list its own book with no policy or customer in hand', async () => {
    // The gap this closes. `GET /claims` used to demand exactly one of
    // policyId/customerId, so the one role whose entire job is this book had
    // no way to ask "what am I responsible for" — and the only screen that
    // listed claims sat behind an `opportunity.read` a CLAIMS_OFFICER does
    // not hold. Structurally the Policy Checking Officer gap again.
    const app = await boot();
    const plc = await makeUser(
      app,
      'clm-queue-plc',
      'PLACEMENT_TECHNICAL_OFFICER',
      'CLAIMS_OFFICER',
    );
    const clm = await makeUser(app, 'clm-queue-officer', 'CLAIMS_OFFICER');
    const { policyId } = await issuedPolicy(
      app,
      plc.accessToken,
      plc.userId,
      'queue',
      { inceptionDate: '2026-01-01', expiryDate: '2027-01-01' },
    );

    const created = await request(app.getHttpServer())
      .post('/claims')
      .set(bearer(clm.accessToken))
      .send({
        policyId,
        lossDate: '2026-08-02',
        causeOfLoss: 'Queue fixture loss.',
        estimatedLoss: '1200.000',
      })
      .expect(201);
    const claimId = (created.body as ClaimBody).id;

    // Unscoped: a 200 with the paged envelope, not the old 422.
    const queue = await request(app.getHttpServer())
      .get('/claims')
      .set(bearer(clm.accessToken))
      .expect(200);
    const body = queue.body as {
      items: ClaimBody[];
      total: number;
      page: number;
      pageSize: number;
    };
    expect(Array.isArray(body.items)).toBe(true);
    expect(typeof body.total).toBe('number');
    // Scope by THIS test's own id — db-test is cumulative, so a global count
    // would be answering a different question on every run.
    expect(body.items.some((c) => c.id === claimId)).toBe(true);

    // Supplying both scopes is still refused.
    await request(app.getHttpServer())
      .get(
        `/claims?policyId=${policyId}&customerId=${'00000000-0000-4000-8000-000000000000'}`,
      )
      .set(bearer(clm.accessToken))
      .expect(422);

    // A status filter that excludes the row removes it from BOTH the page and
    // the total — the count runs on the same where the page does.
    const settled = await request(app.getHttpServer())
      .get('/claims?status=SETTLED')
      .set(bearer(clm.accessToken))
      .expect(200);
    expect(
      (settled.body as { items: ClaimBody[] }).items.some(
        (c) => c.id === claimId,
      ),
    ).toBe(false);

    // An unknown status is a 400 from the DTO, never a silently empty page.
    await request(app.getHttpServer())
      .get('/claims?status=NOT_A_STATUS')
      .set(bearer(clm.accessToken))
      .expect(400);

    // The queue read is audited as sensitive access, naming the SCOPE rather
    // than a row, and carrying no claim narrative.
    const queueReads = await prisma.auditLogEntry.findMany({
      where: {
        action: 'READ',
        entityType: 'Claim',
        userId: clm.userId,
        entityId: 'queue:book-wide',
      },
    });
    expect(queueReads.length).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(queueReads)).not.toContain('Queue fixture loss');
  });

  it('rejects a loss outside the coverage period', async () => {
    const app = await boot();
    const plc = await makeUser(
      app,
      'clm-outside',
      'PLACEMENT_TECHNICAL_OFFICER',
      'CLAIMS_OFFICER',
    );
    const { policyId } = await issuedPolicy(
      app,
      plc.accessToken,
      plc.userId,
      'outside',
      { inceptionDate: '2026-02-01', expiryDate: '2026-08-01' },
    );

    // before inception
    await request(app.getHttpServer())
      .post('/claims')
      .set(bearer(plc.accessToken))
      .send({
        policyId,
        lossDate: '2026-01-15',
        causeOfLoss: 'Loss predating cover.',
        estimatedLoss: '5000.000',
      })
      .expect(422);

    // on/after expiry (open schedule row is still open — the period is the bound)
    await request(app.getHttpServer())
      .post('/claims')
      .set(bearer(plc.accessToken))
      .send({
        policyId,
        lossDate: '2026-08-15',
        causeOfLoss: 'Loss after cover ended.',
        estimatedLoss: '5000.000',
      })
      .expect(422);
  });

  it('records a third party with encrypted contact details that never reach the response or the audit trail', async () => {
    const app = await boot();
    const plc = await makeUser(
      app,
      'clm-tp',
      'PLACEMENT_TECHNICAL_OFFICER',
      'CLAIMS_OFFICER',
    );
    const { policyId } = await issuedPolicy(
      app,
      plc.accessToken,
      plc.userId,
      'tp',
      { inceptionDate: '2026-01-01', expiryDate: '2027-01-01' },
    );

    const secretPhone = '+962 7 9123 4567';
    const res = await request(app.getHttpServer())
      .post('/claims')
      .set(bearer(plc.accessToken))
      .send({
        policyId,
        lossDate: '2026-05-20',
        causeOfLoss:
          'Vehicle collision at the depot gate; third party injured.',
        estimatedLoss: '12000.000',
        isThirdPartyInvolved: true,
        thirdParty: {
          fullName: 'Mr Sami Haddad',
          contactDetails: secretPhone,
          subrogationRecoveryFlag: true,
        },
      })
      .expect(201);
    const claim = res.body as ClaimBody;
    expect(claim.isThirdPartyInvolved).toBe(true);
    expect(claim.thirdParty?.fullName).toBe('Mr Sami Haddad');
    expect(claim.thirdParty?.subrogationRecoveryFlag).toBe(true);
    expect(JSON.stringify(claim)).not.toContain(secretPhone);
    expect(JSON.stringify(claim)).not.toContain('9123 4567');

    const tp = await prisma.thirdPartyClaimant.findUniqueOrThrow({
      where: { claimId: claim.id },
    });
    expect(tp.contactDetailsEnc).toBeTruthy();
    expect(tp.contactDetailsEnc).not.toContain(secretPhone);
    // ciphertext shape: keyId:iv:authTag:ciphertext
    expect(tp.contactDetailsEnc?.split(':').length).toBe(4);

    const auditRows = await prisma.auditLogEntry.findMany({
      where: {
        OR: [
          { entityType: 'Claim', entityId: claim.id },
          { entityType: 'ThirdPartyClaimant', entityId: tp.id },
        ],
      },
    });
    expect(JSON.stringify(auditRows)).not.toContain(secretPhone);
    expect(JSON.stringify(auditRows)).not.toContain('Sami Haddad');
    // the field-level-encryption key use was logged
    const keyUse = await prisma.auditLogEntry.count({
      where: {
        entityType: 'ThirdPartyClaimant',
        entityId: tp.id,
        action: 'ENCRYPTION_KEY_USED',
      },
    });
    expect(keyUse).toBe(1);
  });

  it('is forbidden without claim.notify', async () => {
    const app = await boot();
    const plc = await makeUser(
      app,
      'clm-plc-only',
      'PLACEMENT_TECHNICAL_OFFICER',
      'CLAIMS_OFFICER',
    );
    // Compliance holds neither claim.notify nor claim.read.
    const comp = await makeUser(app, 'clm-comp', 'COMPLIANCE_OFFICER');
    const { policyId } = await issuedPolicy(
      app,
      plc.accessToken,
      plc.userId,
      'rbac',
      { inceptionDate: '2026-01-01', expiryDate: '2027-01-01' },
    );

    await request(app.getHttpServer())
      .post('/claims')
      .set(bearer(comp.accessToken))
      .send({
        policyId,
        lossDate: '2026-05-20',
        causeOfLoss: 'Attempted by an unauthorised role.',
        estimatedLoss: '1000.000',
      })
      .expect(403);
  });

  it('#24 — registers a NOTIFIED claim with the insurer and assigns the loss adjuster (NOTIFIED -> REGISTERED via the engine)', async () => {
    const app = await boot();
    const plc = await makeUser(app, 'clm24-plc', 'PLACEMENT_TECHNICAL_OFFICER');
    const clm = await makeUser(app, 'clm24-officer', 'CLAIMS_OFFICER');
    // Sales holds claim.notify but NOT claim.register.
    const sales = await makeUser(
      app,
      'clm24-sales',
      'SALES_RELATIONSHIP_OFFICER',
    );

    const { policyId } = await issuedPolicy(
      app,
      plc.accessToken,
      plc.userId,
      'reg',
      {
        inceptionDate: '2026-01-01',
        expiryDate: '2027-01-01',
      },
    );
    // the db-test DB is cumulative — any @unique value must be fresh per run
    const tag = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const insurerRef = `INS-CLM-${tag}`;
    const brokerNumber = `BRK-${tag}`;

    const notified = await request(app.getHttpServer())
      .post('/claims')
      .set(bearer(clm.accessToken))
      .send({
        policyId,
        lossDate: '2026-04-02',
        causeOfLoss: 'Water ingress after a burst riser main.',
        estimatedLoss: '14500.000',
      })
      .expect(201);
    const claimId = (notified.body as ClaimBody).id;

    // Sales cannot register.
    await request(app.getHttpServer())
      .post(`/claims/${claimId}/registration`)
      .set(bearer(sales.accessToken))
      .send({
        insurerClaimReference: insurerRef,
        adjuster: { name: 'Cunningham Lindsey' },
      })
      .expect(403);

    const registered = await request(app.getHttpServer())
      .post(`/claims/${claimId}/registration`)
      .set(bearer(clm.accessToken))
      .send({
        insurerClaimReference: insurerRef,
        claimNumber: brokerNumber,
        adjuster: { name: 'Cunningham Lindsey', firm: 'CL Loss Adjusters' },
      })
      .expect(201);
    const rBody = registered.body as ClaimBody;
    expect(rBody.status).toBe('REGISTERED');
    expect(rBody.insurerClaimReference).toBe(insurerRef);
    expect(rBody.claimNumber).toBe(brokerNumber);
    expect(rBody.adjuster).toMatchObject({
      name: 'Cunningham Lindsey',
      firm: 'CL Loss Adjusters',
    });
    expect(rBody.statusHistory.map((h) => h.toStatus)).toEqual([
      'NOTIFIED',
      'REGISTERED',
    ]);
    expect(rBody.statusHistory[1].changedByUserId).toBe(clm.userId);

    // exactly one engine TRANSITION row for the claim (a direct .status = write
    // anywhere would drop it)
    const transitions = await prisma.auditLogEntry.count({
      where: { entityType: 'Claim', entityId: claimId, action: 'TRANSITION' },
    });
    expect(transitions).toBe(1);

    // a byte-identical re-call (network retry) is an idempotent no-op 201
    const again = await request(app.getHttpServer())
      .post(`/claims/${claimId}/registration`)
      .set(bearer(clm.accessToken))
      .send({
        insurerClaimReference: insurerRef,
        claimNumber: brokerNumber,
        adjuster: { name: 'Cunningham Lindsey', firm: 'CL Loss Adjusters' },
      })
      .expect(201);
    expect((again.body as ClaimBody).status).toBe('REGISTERED');

    // any change to the registration detail — here just the adjuster firm — is
    // a 409, never a silently-discarded no-op
    await request(app.getHttpServer())
      .post(`/claims/${claimId}/registration`)
      .set(bearer(clm.accessToken))
      .send({
        insurerClaimReference: insurerRef,
        claimNumber: brokerNumber,
        adjuster: { name: 'Cunningham Lindsey', firm: 'A Different Firm' },
      })
      .expect(409);

    // and a different adjuster is likewise a 409
    await request(app.getHttpServer())
      .post(`/claims/${claimId}/registration`)
      .set(bearer(clm.accessToken))
      .send({
        insurerClaimReference: insurerRef,
        adjuster: { name: 'Somebody Else' },
      })
      .expect(409);

    // still exactly one TRANSITION row (the re-calls did not re-transition)
    const transitionsAfter = await prisma.auditLogEntry.count({
      where: { entityType: 'Claim', entityId: claimId, action: 'TRANSITION' },
    });
    expect(transitionsAfter).toBe(1);
  });

  it('#25 — files claim documentation, advances to DOCUMENTATION_IN_PROGRESS, and tracks the mandatory checklist', async () => {
    const app = await boot();
    const plc = await makeUser(app, 'clm25-plc', 'PLACEMENT_TECHNICAL_OFFICER');
    const clm = await makeUser(app, 'clm25-officer', 'CLAIMS_OFFICER');

    const { policyId } = await issuedPolicy(
      app,
      plc.accessToken,
      plc.userId,
      'doc',
      {
        inceptionDate: '2026-01-01',
        expiryDate: '2027-01-01',
      },
    );
    const tag = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const notified = await request(app.getHttpServer())
      .post('/claims')
      .set(bearer(clm.accessToken))
      .send({
        policyId,
        lossDate: '2026-04-02',
        causeOfLoss: 'Storm ripped roofing sheets off the warehouse.',
        estimatedLoss: '18000.000',
      })
      .expect(201);
    const claimId = (notified.body as ClaimBody).id;

    // must register before documenting
    await request(app.getHttpServer())
      .post(`/claims/${claimId}/documents`)
      .set(bearer(clm.accessToken))
      .send({
        documents: [
          {
            docType: 'claim_form',
            classification: 'CONFIDENTIAL',
            fileName: 'f',
            storageRef: 's',
          },
        ],
      })
      .expect(422);

    await request(app.getHttpServer())
      .post(`/claims/${claimId}/registration`)
      .set(bearer(clm.accessToken))
      .send({
        insurerClaimReference: `INS-${tag}`,
        adjuster: { name: 'Cunningham Lindsey' },
      })
      .expect(201);

    // a Placement officer holds no claim.document
    await request(app.getHttpServer())
      .post(`/claims/${claimId}/documents`)
      .set(bearer(plc.accessToken))
      .send({
        documents: [
          {
            docType: 'photo',
            classification: 'CONFIDENTIAL',
            fileName: 'p',
            storageRef: 's',
          },
        ],
      })
      .expect(403);

    // a medical_report must be HIGHLY_CONFIDENTIAL
    await request(app.getHttpServer())
      .post(`/claims/${claimId}/documents`)
      .set(bearer(clm.accessToken))
      .send({
        documents: [
          {
            docType: 'medical_report',
            classification: 'CONFIDENTIAL',
            fileName: 'm.pdf',
            storageRef: 's3://x/m',
          },
        ],
      })
      .expect(422);

    // first attach: claim_form + photo (property line still needs repair_estimate).
    // db-test is cumulative — fileNames/refs must be fresh per run.
    const photoName = `roof-damage-${tag}.jpg`;
    const photoRef = `s3://claims/${tag}/photo`;
    const first = await request(app.getHttpServer())
      .post(`/claims/${claimId}/documents`)
      .set(bearer(clm.accessToken))
      .send({
        documents: [
          {
            docType: 'claim_form',
            classification: 'CONFIDENTIAL',
            fileName: `claim-form-${tag}.pdf`,
            storageRef: `s3://claims/${tag}/cf`,
          },
          {
            docType: 'photo',
            classification: 'CONFIDENTIAL',
            fileName: photoName,
            storageRef: photoRef,
          },
        ],
      })
      .expect(201);
    const fBody = first.body as ClaimBody;
    expect(fBody.status).toBe('DOCUMENTATION_IN_PROGRESS');
    expect(fBody.documents.map((d) => d.docType).sort()).toEqual([
      'claim_form',
      'photo',
    ]);
    expect(fBody.documentChecklist).toHaveLength(8);
    expect(fBody.documentationComplete).toBe(false);
    expect(fBody.missingMandatoryDocuments).toEqual(['repair_estimate']);
    expect(fBody.statusHistory.map((h) => h.toStatus)).toEqual([
      'NOTIFIED',
      'REGISTERED',
      'DOCUMENTATION_IN_PROGRESS',
    ]);

    // exactly one NOTIFIED->... plus REGISTERED plus DOCUMENTATION_IN_PROGRESS
    // TRANSITION rows — every status move went through the engine
    const claimTransitions = await prisma.auditLogEntry.count({
      where: { entityType: 'Claim', entityId: claimId, action: 'TRANSITION' },
    });
    expect(claimTransitions).toBe(2); // REGISTERED, DOCUMENTATION_IN_PROGRESS

    // the Document is CLAIM category, NOT linked to a Policy (the ClaimDocument
    // join is the canonical link)
    const linkRows = await prisma.claimDocument.findMany({
      where: { claimId },
      include: { document: true },
    });
    expect(linkRows).toHaveLength(2);
    const photoLink = linkRows.find((l) => l.docType === 'photo');
    expect(photoLink?.document.category).toBe('CLAIM');
    expect(photoLink?.document.policyId).toBeNull();
    expect(photoLink?.document.fileName).toBe(photoName);

    // the audit trail for THIS claim's ClaimDocument rows carries no
    // fileName / storageRef
    const docAudits = await prisma.auditLogEntry.findMany({
      where: {
        entityType: 'ClaimDocument',
        entityId: { in: linkRows.map((l) => l.id) },
      },
    });
    expect(docAudits).toHaveLength(2);
    expect(JSON.stringify(docAudits)).not.toContain(photoName);
    expect(JSON.stringify(docAudits)).not.toContain(photoRef);

    // second attach completes the mandatory checklist
    const second = await request(app.getHttpServer())
      .post(`/claims/${claimId}/documents`)
      .set(bearer(clm.accessToken))
      .send({
        documents: [
          {
            docType: 'repair_estimate',
            classification: 'CONFIDENTIAL',
            fileName: `quote-${tag}.pdf`,
            storageRef: `s3://claims/${tag}/q`,
          },
        ],
      })
      .expect(201);
    const sBody = second.body as ClaimBody;
    expect(sBody.documentationComplete).toBe(true);
    expect(sBody.missingMandatoryDocuments).toEqual([]);
    // a later attach did NOT re-transition
    const claimTransitions2 = await prisma.auditLogEntry.count({
      where: { entityType: 'Claim', entityId: claimId, action: 'TRANSITION' },
    });
    expect(claimTransitions2).toBe(2);
  });

  it('#26 — tracks adjuster survey/investigation, gates the submission on the checklist, and records the verdict via the engine', async () => {
    const app = await boot();
    const plc = await makeUser(app, 'clm26-plc', 'PLACEMENT_TECHNICAL_OFFICER');
    const clm = await makeUser(app, 'clm26-officer', 'CLAIMS_OFFICER');

    const { policyId } = await issuedPolicy(
      app,
      plc.accessToken,
      plc.userId,
      'assess',
      { inceptionDate: '2026-01-01', expiryDate: '2027-01-01' },
    );
    const tag = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    // helper: notify -> register -> attach the given docTypes
    const setUpClaim = async (
      lossDate: string,
      docTypes: string[],
    ): Promise<string> => {
      const n = await request(app.getHttpServer())
        .post('/claims')
        .set(bearer(clm.accessToken))
        .send({
          policyId,
          lossDate,
          causeOfLoss: 'Storm ripped the roof sheeting off.',
          estimatedLoss: '18000.000',
        })
        .expect(201);
      const cid = (n.body as ClaimBody).id;
      await request(app.getHttpServer())
        .post(`/claims/${cid}/registration`)
        .set(bearer(clm.accessToken))
        .send({
          insurerClaimReference: `INS-${tag}-${cid.slice(0, 6)}`,
          adjuster: { name: 'Cunningham Lindsey' },
        })
        .expect(201);
      if (docTypes.length > 0) {
        await request(app.getHttpServer())
          .post(`/claims/${cid}/documents`)
          .set(bearer(clm.accessToken))
          .send({
            documents: docTypes.map((docType, i) => ({
              docType,
              classification: 'CONFIDENTIAL',
              fileName: `${docType}-${tag}-${i}.pdf`,
              storageRef: `s3://claims/${tag}/${cid.slice(0, 6)}/${docType}`,
            })),
          })
          .expect(201);
      }
      return cid;
    };

    // property line mandatory set: claim_form + photo + repair_estimate
    const claimId = await setUpClaim('2026-04-02', ['claim_form', 'photo']);

    // submit is BLOCKED while the mandatory checklist is incomplete (safety gate)
    await request(app.getHttpServer())
      .post(`/claims/${claimId}/assessment/submit`)
      .set(bearer(clm.accessToken))
      .expect(422);

    // a Placement officer holds no claim.assess
    await request(app.getHttpServer())
      .post(`/claims/${claimId}/assessment/adjuster-progress`)
      .set(bearer(plc.accessToken))
      .send({ surveyCompletedAt: '2026-04-10T00:00:00.000Z' })
      .expect(403);

    // stamp the adjuster's survey + investigation
    const prog = await request(app.getHttpServer())
      .post(`/claims/${claimId}/assessment/adjuster-progress`)
      .set(bearer(clm.accessToken))
      .send({
        surveyCompletedAt: '2026-04-10T00:00:00.000Z',
        investigationCompletedAt: '2026-04-14T00:00:00.000Z',
      })
      .expect(201);
    expect((prog.body as ClaimBody).assessment.adjusterWorkComplete).toBe(true);

    // the survey stamp is write-once — a different value is a 409
    await request(app.getHttpServer())
      .post(`/claims/${claimId}/assessment/adjuster-progress`)
      .set(bearer(clm.accessToken))
      .send({ surveyCompletedAt: '2026-04-11T00:00:00.000Z' })
      .expect(409);

    // complete the checklist
    await request(app.getHttpServer())
      .post(`/claims/${claimId}/documents`)
      .set(bearer(clm.accessToken))
      .send({
        documents: [
          {
            docType: 'repair_estimate',
            classification: 'CONFIDENTIAL',
            fileName: `re-${tag}.pdf`,
            storageRef: `s3://claims/${tag}/re`,
          },
        ],
      })
      .expect(201);

    // now the submission is allowed
    const submitted = await request(app.getHttpServer())
      .post(`/claims/${claimId}/assessment/submit`)
      .set(bearer(clm.accessToken))
      .expect(201);
    const subBody = submitted.body as ClaimBody;
    expect(subBody.status).toBe('UNDER_ASSESSMENT');
    expect(subBody.statusHistory.map((h) => h.toStatus)).toEqual([
      'NOTIFIED',
      'REGISTERED',
      'DOCUMENTATION_IN_PROGRESS',
      'UNDER_ASSESSMENT',
    ]);

    // every Claim status move went through the engine
    let transitions = await prisma.auditLogEntry.count({
      where: { entityType: 'Claim', entityId: claimId, action: 'TRANSITION' },
    });
    expect(transitions).toBe(3); // REGISTERED, DOCUMENTATION_IN_PROGRESS, UNDER_ASSESSMENT

    // a re-submit is an idempotent no-op — no extra TRANSITION row
    await request(app.getHttpServer())
      .post(`/claims/${claimId}/assessment/submit`)
      .set(bearer(clm.accessToken))
      .expect(201);
    transitions = await prisma.auditLogEntry.count({
      where: { entityType: 'Claim', entityId: claimId, action: 'TRANSITION' },
    });
    expect(transitions).toBe(3);

    // record the insurer's verdict
    const decided = await request(app.getHttpServer())
      .post(`/claims/${claimId}/assessment/decision`)
      .set(bearer(clm.accessToken))
      .send({ outcome: 'PARTIALLY_APPROVED' })
      .expect(201);
    const decBody = decided.body as ClaimBody;
    expect(decBody.status).toBe('PARTIALLY_APPROVED');
    expect(decBody.assessment.outcome).toBe('PARTIALLY_APPROVED');
    expect(decBody.statusHistory.map((h) => h.toStatus)).toEqual([
      'NOTIFIED',
      'REGISTERED',
      'DOCUMENTATION_IN_PROGRESS',
      'UNDER_ASSESSMENT',
      'PARTIALLY_APPROVED',
    ]);
    transitions = await prisma.auditLogEntry.count({
      where: { entityType: 'Claim', entityId: claimId, action: 'TRANSITION' },
    });
    expect(transitions).toBe(4);

    // a different verdict once one is recorded is a 409
    await request(app.getHttpServer())
      .post(`/claims/${claimId}/assessment/decision`)
      .set(bearer(clm.accessToken))
      .send({ outcome: 'DECLINED' })
      .expect(409);

    // adjuster progress can no longer be recorded once the verdict is in
    await request(app.getHttpServer())
      .post(`/claims/${claimId}/assessment/adjuster-progress`)
      .set(bearer(clm.accessToken))
      .send({ investigationCompletedAt: '2026-04-20T00:00:00.000Z' })
      .expect(422);

    // a second claim, fully documented + submitted but with NO adjuster work,
    // cannot be decided — the survey/investigation gate
    const claim2 = await setUpClaim('2026-05-02', [
      'claim_form',
      'photo',
      'repair_estimate',
    ]);
    await request(app.getHttpServer())
      .post(`/claims/${claim2}/assessment/submit`)
      .set(bearer(clm.accessToken))
      .expect(201);
    await request(app.getHttpServer())
      .post(`/claims/${claim2}/assessment/decision`)
      .set(bearer(clm.accessToken))
      .send({ outcome: 'APPROVED' })
      .expect(422);
  });

  it('#27 — the follow-up sweep raises an alert on an overdue pre-verdict claim, and auto-resolves it once the claim progresses; a manual resolve also works', async () => {
    const app = await boot();
    const plc = await makeUser(app, 'clm27-plc', 'PLACEMENT_TECHNICAL_OFFICER');
    const clm = await makeUser(app, 'clm27-officer', 'CLAIMS_OFFICER');
    // Sales holds claim.notify but NOT claim.followup.manage.
    const sales = await makeUser(
      app,
      'clm27-sales',
      'SALES_RELATIONSHIP_OFFICER',
    );

    const { policyId } = await issuedPolicy(
      app,
      plc.accessToken,
      plc.userId,
      'followup',
      { inceptionDate: '2026-01-01', expiryDate: '2027-01-01' },
    );
    const tag = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    // notify + register — the claim is now REGISTERED, awaiting the insurer.
    const notified = await request(app.getHttpServer())
      .post('/claims')
      .set(bearer(clm.accessToken))
      .send({
        policyId,
        lossDate: '2026-04-02',
        causeOfLoss: 'Roof torn off in a gale.',
        estimatedLoss: '18000.000',
      })
      .expect(201);
    const claimId = (notified.body as ClaimBody).id;
    await request(app.getHttpServer())
      .post(`/claims/${claimId}/registration`)
      .set(bearer(clm.accessToken))
      .send({
        insurerClaimReference: `INS-${tag}`,
        adjuster: { name: 'Cunningham Lindsey' },
      })
      .expect(201);

    // property line -> a 10-business-day threshold (drafted). Backdate the
    // REGISTERED history row so the whole window has elapsed.
    const fortyDaysAgo = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000);
    await prisma.claimStatusHistory.updateMany({
      where: { claimId, toStatus: 'REGISTERED' },
      data: { changedAt: fortyDaysAgo },
    });

    // Sales cannot run the sweep.
    await request(app.getHttpServer())
      .post('/claims/follow-up-sweep')
      .set(bearer(sales.accessToken))
      .expect(403);

    const sweep1 = await request(app.getHttpServer())
      .post('/claims/follow-up-sweep')
      .set(bearer(clm.accessToken))
      .expect(201);
    expect((sweep1.body as FollowUpScanBody).raised).toBeGreaterThanOrEqual(1);

    const alerts = await prisma.claimFollowUpAlert.findMany({
      where: { claimId },
    });
    expect(alerts).toHaveLength(1);
    expect(alerts[0].resolvedAt).toBeNull();
    const alertId = alerts[0].id;

    let view = (
      await request(app.getHttpServer())
        .get(`/claims/${claimId}`)
        .set(bearer(clm.accessToken))
        .expect(200)
    ).body as ClaimBody;
    expect(view.followUp.followUpAlertOpen).toBe(true);
    expect(view.followUp.followUpAlertThresholdDays).toBe(10);
    expect(view.followUp.awaitingInsurerResponse).toBe(true);

    // a second sweep does NOT raise a duplicate for this claim (partial UNIQUE
    // + P2002 path). db-test is cumulative, so assert per-claim, not on the
    // global `raised` count.
    await request(app.getHttpServer())
      .post('/claims/follow-up-sweep')
      .set(bearer(clm.accessToken))
      .expect(201);
    expect(await prisma.claimFollowUpAlert.count({ where: { claimId } })).toBe(
      1,
    );

    // the audit trail carries no claim narrative
    const alertAudits = await prisma.auditLogEntry.findMany({
      where: { entityType: 'ClaimFollowUpAlert', entityId: alertId },
    });
    expect(JSON.stringify(alertAudits)).not.toContain('gale');

    // The claim progresses past the pre-verdict stage — the insurer responded.
    // DELIBERATE test shortcut: a raw status write instead of driving the full
    // register -> docs -> adjuster-progress -> submit -> decision chain (the
    // #26 e2e already covers that). The auto-resolve pass only reads
    // `claim.status`, so this exercises exactly what it needs.
    await prisma.claim.update({
      where: { id: claimId },
      data: { status: 'DECLINED' },
    });
    const sweep3 = await request(app.getHttpServer())
      .post('/claims/follow-up-sweep')
      .set(bearer(clm.accessToken))
      .expect(201);
    expect(
      (sweep3.body as FollowUpScanBody).autoResolved,
    ).toBeGreaterThanOrEqual(1);
    const resolved = await prisma.claimFollowUpAlert.findUniqueOrThrow({
      where: { id: alertId },
    });
    expect(resolved.resolvedAt).not.toBeNull();

    // --- manual resolve on a fresh overdue claim ---
    const n2 = await request(app.getHttpServer())
      .post('/claims')
      .set(bearer(clm.accessToken))
      .send({
        policyId,
        lossDate: '2026-05-02',
        causeOfLoss: 'Flood in the basement store.',
        estimatedLoss: '9000.000',
      })
      .expect(201);
    const claim2 = (n2.body as ClaimBody).id;
    await request(app.getHttpServer())
      .post(`/claims/${claim2}/registration`)
      .set(bearer(clm.accessToken))
      .send({
        insurerClaimReference: `INS-${tag}-2`,
        adjuster: { name: 'Crawford & Co' },
      })
      .expect(201);
    await prisma.claimStatusHistory.updateMany({
      where: { claimId: claim2, toStatus: 'REGISTERED' },
      data: { changedAt: fortyDaysAgo },
    });
    await request(app.getHttpServer())
      .post('/claims/follow-up-sweep')
      .set(bearer(clm.accessToken))
      .expect(201);
    const a2 = await prisma.claimFollowUpAlert.findFirstOrThrow({
      where: { claimId: claim2, resolvedAt: null },
    });

    // Sales cannot resolve.
    await request(app.getHttpServer())
      .post(`/claims/${claim2}/follow-up-alerts/${a2.id}/resolve`)
      .set(bearer(sales.accessToken))
      .expect(403);

    view = (
      await request(app.getHttpServer())
        .post(`/claims/${claim2}/follow-up-alerts/${a2.id}/resolve`)
        .set(bearer(clm.accessToken))
        .expect(201)
    ).body as ClaimBody;
    expect(view.followUp.followUpAlertOpen).toBe(false);
    expect(
      (
        await prisma.claimFollowUpAlert.findUniqueOrThrow({
          where: { id: a2.id },
        })
      ).resolvedAt,
    ).not.toBeNull();

    // a wrong alert id on this claim is a 404
    await request(app.getHttpServer())
      .post(`/claims/${claim2}/follow-up-alerts/${alertId}/resolve`)
      .set(bearer(clm.accessToken))
      .expect(404);
  });

  it('#28 — records the four settlement figures, settles small claims straight through, and requires a distinct second approver for large / broker-processed ones', async () => {
    const app = await boot();
    const plc = await makeUser(app, 'clm28-plc', 'PLACEMENT_TECHNICAL_OFFICER');
    const clm = await makeUser(app, 'clm28-officer', 'CLAIMS_OFFICER');
    const mgr = await makeUser(app, 'clm28-mgr', 'BRANCH_DEPARTMENT_MANAGER');
    // Sales holds claim.notify but NOT claim.settle.approve.
    const sales = await makeUser(
      app,
      'clm28-sales',
      'SALES_RELATIONSHIP_OFFICER',
    );

    const { policyId } = await issuedPolicy(
      app,
      plc.accessToken,
      plc.userId,
      'settle',
      { inceptionDate: '2026-01-01', expiryDate: '2027-01-01' },
    );
    const tag = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    // drive a claim to a verdict: notify -> register -> docs -> adjuster -> submit -> decision
    const approvedClaim = async (
      lossDate: string,
      estimatedLoss: string,
      outcome: 'APPROVED' | 'PARTIALLY_APPROVED',
    ): Promise<string> => {
      const n = await request(app.getHttpServer())
        .post('/claims')
        .set(bearer(clm.accessToken))
        .send({
          policyId,
          lossDate,
          causeOfLoss: 'Storm damage to the warehouse.',
          estimatedLoss,
        })
        .expect(201);
      const cid = (n.body as ClaimBody).id;
      await request(app.getHttpServer())
        .post(`/claims/${cid}/registration`)
        .set(bearer(clm.accessToken))
        .send({
          insurerClaimReference: `INS-${tag}-${cid.slice(0, 6)}`,
          adjuster: { name: 'Cunningham Lindsey' },
        })
        .expect(201);
      await request(app.getHttpServer())
        .post(`/claims/${cid}/documents`)
        .set(bearer(clm.accessToken))
        .send({
          documents: ['claim_form', 'photo', 'repair_estimate'].map(
            (docType, i) => ({
              docType,
              classification: 'CONFIDENTIAL',
              fileName: `${docType}-${tag}-${i}.pdf`,
              storageRef: `s3://claims/${tag}/${cid.slice(0, 6)}/${docType}`,
            }),
          ),
        })
        .expect(201);
      // adjuster stamps must be >= the loss date and <= now
      const surveyAt = new Date(
        new Date(`${lossDate}T00:00:00.000Z`).getTime() + 8 * 86400000,
      ).toISOString();
      const investigationAt = new Date(
        new Date(`${lossDate}T00:00:00.000Z`).getTime() + 12 * 86400000,
      ).toISOString();
      await request(app.getHttpServer())
        .post(`/claims/${cid}/assessment/adjuster-progress`)
        .set(bearer(clm.accessToken))
        .send({
          surveyCompletedAt: surveyAt,
          investigationCompletedAt: investigationAt,
        })
        .expect(201);
      await request(app.getHttpServer())
        .post(`/claims/${cid}/assessment/submit`)
        .set(bearer(clm.accessToken))
        .expect(201);
      await request(app.getHttpServer())
        .post(`/claims/${cid}/assessment/decision`)
        .set(bearer(clm.accessToken))
        .send({ outcome })
        .expect(201);
      return cid;
    };

    // --- small settlement: straight through to SETTLED ---
    const small = await approvedClaim('2026-04-02', '18000.000', 'APPROVED');

    // Sales cannot record a settlement
    await request(app.getHttpServer())
      .post(`/claims/${small}/settlement`)
      .set(bearer(sales.accessToken))
      .send({ approvedAmount: '15000.000', deductible: '2500.000' })
      .expect(403);

    // approved > estimated -> 422
    await request(app.getHttpServer())
      .post(`/claims/${small}/settlement`)
      .set(bearer(clm.accessToken))
      .send({ approvedAmount: '20000.001', deductible: '0.000' })
      .expect(422);

    const settled = await request(app.getHttpServer())
      .post(`/claims/${small}/settlement`)
      .set(bearer(clm.accessToken))
      .send({ approvedAmount: '17500.000', deductible: '2500.000' })
      .expect(201);
    const sBody = settled.body as ClaimBody;
    expect(sBody.status).toBe('SETTLED');
    expect(sBody.settlement).toMatchObject({
      estimatedLoss: '18000.000',
      approvedAmount: '17500.000',
      deductible: '2500.000',
      netSettlement: '15000.000', // computed
      secondApproverRequired: false,
      settled: true,
      approvedByUserId: clm.userId,
      secondApproverUserId: null,
    });
    expect(sBody.statusHistory.map((h) => h.toStatus)).toContain('SETTLED');

    // a second settlement post is a 409 (write-once)
    await request(app.getHttpServer())
      .post(`/claims/${small}/settlement`)
      .set(bearer(clm.accessToken))
      .send({ approvedAmount: '1.000', deductible: '0.000' })
      .expect(409);

    // every Claim status move went through the engine: REGISTERED,
    // DOCUMENTATION_IN_PROGRESS, UNDER_ASSESSMENT, APPROVED, SETTLED = 5
    const transitionRows = await prisma.auditLogEntry.findMany({
      where: { entityType: 'Claim', entityId: small, action: 'TRANSITION' },
    });
    expect(transitionRows).toHaveLength(5);

    // the Settlement audit rows carry the figures but no claim narrative
    const settlementRow = await prisma.settlement.findUniqueOrThrow({
      where: { claimId: small },
    });
    const settlementAudits = await prisma.auditLogEntry.findMany({
      where: { entityType: 'Settlement', entityId: settlementRow.id },
    });
    expect(JSON.stringify(settlementAudits)).not.toContain('warehouse');
    expect(JSON.stringify(settlementAudits)).toContain('17500.000');

    // --- large settlement: needs a distinct second approver ---
    const large = await approvedClaim(
      '2026-05-02',
      '40000.000',
      'PARTIALLY_APPROVED',
    );
    const largeRes = await request(app.getHttpServer())
      .post(`/claims/${large}/settlement`)
      .set(bearer(clm.accessToken))
      .send({ approvedAmount: '30000.000', deductible: '5000.000' })
      .expect(201);
    const lBody = largeRes.body as ClaimBody;
    expect(lBody.status).toBe('PARTIALLY_APPROVED'); // NOT settled yet
    expect(lBody.settlement).toMatchObject({
      approvedAmount: '30000.000',
      deductible: '5000.000',
      netSettlement: '25000.000',
      secondApproverRequired: true,
      secondApproverUserId: null,
      settled: false,
    });

    // the first approver cannot second-approve their own settlement
    await request(app.getHttpServer())
      .post(`/claims/${large}/settlement/second-approve`)
      .set(bearer(clm.accessToken))
      .expect(403);

    // a Manager (distinct user) second-approves -> SETTLED
    const secondApproved = await request(app.getHttpServer())
      .post(`/claims/${large}/settlement/second-approve`)
      .set(bearer(mgr.accessToken))
      .expect(201);
    const s2 = secondApproved.body as ClaimBody;
    expect(s2.status).toBe('SETTLED');
    expect(s2.settlement?.secondApproverUserId).toBe(mgr.userId);
    expect(s2.settlement?.settled).toBe(true);

    // the DB CHECK / app guard held: maker != checker
    const largeSettlement = await prisma.settlement.findUniqueOrThrow({
      where: { claimId: large },
    });
    expect(largeSettlement.approvedByUserId).toBe(clm.userId);
    expect(largeSettlement.secondApproverUserId).toBe(mgr.userId);
    expect(largeSettlement.approvedByUserId).not.toBe(
      largeSettlement.secondApproverUserId,
    );
  });

  it('#29/#30 — closes a SETTLED claim (Loss Ratio recompute) + a DECLINED claim, and the aggregate loss-ratio breakdown reflects the settled claim', async () => {
    const app = await boot();
    const plc = await makeUser(app, 'clm29-plc', 'PLACEMENT_TECHNICAL_OFFICER');
    const clm = await makeUser(app, 'clm29-officer', 'CLAIMS_OFFICER');
    // Sales holds claim.notify but NOT claim.close.
    const sales = await makeUser(
      app,
      'clm29-sales',
      'SALES_RELATIONSHIP_OFFICER',
    );

    const { policyId } = await issuedPolicy(
      app,
      plc.accessToken,
      plc.userId,
      'close',
      {
        inceptionDate: '2026-01-01',
        expiryDate: '2027-01-01',
      },
    );
    // Give the policy an open RenewalCase so the closure's Loss Ratio recompute
    // actually computes + upserts (exercising loadPolicyForRecompute /
    // computeLossRatio / upsertLossRatio against a real DB), rather than the
    // logged no-op the renewal-not-built path takes.
    await prisma.renewalCase.create({ data: { policyId } });
    const tag = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const driveToVerdict = async (
      lossDate: string,
      estimatedLoss: string,
      outcome: 'APPROVED' | 'DECLINED',
    ): Promise<string> => {
      const n = await request(app.getHttpServer())
        .post('/claims')
        .set(bearer(clm.accessToken))
        .send({
          policyId,
          lossDate,
          causeOfLoss: 'Storm damage to the warehouse.',
          estimatedLoss,
        })
        .expect(201);
      const cid = (n.body as ClaimBody).id;
      await request(app.getHttpServer())
        .post(`/claims/${cid}/registration`)
        .set(bearer(clm.accessToken))
        .send({
          insurerClaimReference: `INS-${tag}-${cid.slice(0, 6)}`,
          adjuster: { name: 'Cunningham Lindsey' },
        })
        .expect(201);
      await request(app.getHttpServer())
        .post(`/claims/${cid}/documents`)
        .set(bearer(clm.accessToken))
        .send({
          documents: ['claim_form', 'photo', 'repair_estimate'].map(
            (docType, i) => ({
              docType,
              classification: 'CONFIDENTIAL',
              fileName: `${docType}-${tag}-${i}.pdf`,
              storageRef: `s3://claims/${tag}/${cid.slice(0, 6)}/${docType}`,
            }),
          ),
        })
        .expect(201);
      const surveyAt = new Date(
        new Date(`${lossDate}T00:00:00.000Z`).getTime() + 8 * 86400000,
      ).toISOString();
      const investigationAt = new Date(
        new Date(`${lossDate}T00:00:00.000Z`).getTime() + 12 * 86400000,
      ).toISOString();
      await request(app.getHttpServer())
        .post(`/claims/${cid}/assessment/adjuster-progress`)
        .set(bearer(clm.accessToken))
        .send({
          surveyCompletedAt: surveyAt,
          investigationCompletedAt: investigationAt,
        })
        .expect(201);
      await request(app.getHttpServer())
        .post(`/claims/${cid}/assessment/submit`)
        .set(bearer(clm.accessToken))
        .expect(201);
      await request(app.getHttpServer())
        .post(`/claims/${cid}/assessment/decision`)
        .set(bearer(clm.accessToken))
        .send({ outcome })
        .expect(201);
      return cid;
    };

    // --- SETTLED -> CLOSED (after confirming the client payment receipt) ---
    const settledClaim = await driveToVerdict(
      '2026-04-02',
      '18000.000',
      'APPROVED',
    );
    await request(app.getHttpServer())
      .post(`/claims/${settledClaim}/settlement`)
      .set(bearer(clm.accessToken))
      .send({ approvedAmount: '17500.000', deductible: '2500.000' })
      .expect(201);

    // Sales cannot close a claim
    await request(app.getHttpServer())
      .post(`/claims/${settledClaim}/closure`)
      .set(bearer(sales.accessToken))
      .send({})
      .expect(403);

    // closing a SETTLED claim needs a confirmed client payment receipt
    await request(app.getHttpServer())
      .post(`/claims/${settledClaim}/closure`)
      .set(bearer(clm.accessToken))
      .send({})
      .expect(422);

    // ... and it cannot predate the loss
    await request(app.getHttpServer())
      .post(`/claims/${settledClaim}/closure`)
      .set(bearer(clm.accessToken))
      .send({ clientPaymentConfirmedAt: '2026-01-01T00:00:00.000Z' })
      .expect(422);

    const closed = await request(app.getHttpServer())
      .post(`/claims/${settledClaim}/closure`)
      .set(bearer(clm.accessToken))
      .send({ clientPaymentConfirmedAt: '2026-05-01T00:00:00.000Z' })
      .expect(201);
    const cBody = closed.body as ClaimBody;
    expect(cBody.status).toBe('CLOSED');
    expect(cBody.closedAt).not.toBeNull();
    expect(cBody.settlement?.clientPaymentConfirmedAt).toBe(
      '2026-05-01T00:00:00.000Z',
    );
    expect(cBody.statusHistory.map((h) => h.toStatus)).toContain('CLOSED');

    // every Claim status move went through the engine: REGISTERED,
    // DOCUMENTATION_IN_PROGRESS, UNDER_ASSESSMENT, APPROVED, SETTLED, CLOSED = 6
    const transitionRows = await prisma.auditLogEntry.findMany({
      where: {
        entityType: 'Claim',
        entityId: settledClaim,
        action: 'TRANSITION',
      },
    });
    expect(transitionRows).toHaveLength(6);

    // the closure triggered a real Loss Ratio recompute: one LossRatio row for
    // THIS policy's RenewalCase (db-test is cumulative — scope every query to
    // this policy / renewal case, never a global findMany), periodClaims = the
    // net settlement, periodPremium = the policy premium, ratio = claims /
    // premium at 4 dp.
    const policyRow = await prisma.policy.findUniqueOrThrow({
      where: { id: policyId },
    });
    const premium = policyRow.issuedPremium ?? policyRow.requestedPremium;
    const renewalCase = await prisma.renewalCase.findUniqueOrThrow({
      where: { policyId },
    });
    const lossRatioRows = await prisma.lossRatio.findMany({
      where: { renewalCaseId: renewalCase.id },
    });
    expect(lossRatioRows).toHaveLength(1);
    expect(lossRatioRows[0].periodClaims.toString()).toBe('15000');
    expect(lossRatioRows[0].periodPremium.toString()).toBe(premium.toString());
    expect(lossRatioRows[0].ratio.toString()).toBe(
      new Prisma.Decimal('15000')
        .div(premium)
        .toDecimalPlaces(4, Prisma.Decimal.ROUND_HALF_UP)
        .toString(),
    );
    // the recompute wrote an UPDATE LossRatio audit row for THIS row — figures
    // only, no claim narrative
    const lossRatioAudits = await prisma.auditLogEntry.findMany({
      where: {
        entityType: 'LossRatio',
        action: 'UPDATE',
        entityId: lossRatioRows[0].id,
      },
    });
    expect(lossRatioAudits).toHaveLength(1);
    expect(
      (lossRatioAudits[0].afterValue as Record<string, unknown>).trigger,
    ).toBe('claim-closed');
    expect(JSON.stringify(lossRatioAudits[0])).not.toContain('warehouse');

    // a byte-identical re-close is an idempotent 200
    const reclosed = await request(app.getHttpServer())
      .post(`/claims/${settledClaim}/closure`)
      .set(bearer(clm.accessToken))
      .send({ clientPaymentConfirmedAt: '2026-05-01T00:00:00.000Z' })
      .expect(201);
    expect((reclosed.body as ClaimBody).status).toBe('CLOSED');

    // --- DECLINED -> CLOSED directly (no payment to confirm) ---
    const declined = await driveToVerdict('2026-06-02', '9000.000', 'DECLINED');
    await request(app.getHttpServer())
      .post(`/claims/${declined}/closure`)
      .set(bearer(clm.accessToken))
      .send({ clientPaymentConfirmedAt: '2026-06-10T00:00:00.000Z' })
      .expect(422); // a declined claim has no payment
    const declinedClosed = await request(app.getHttpServer())
      .post(`/claims/${declined}/closure`)
      .set(bearer(clm.accessToken))
      .send({})
      .expect(201);
    expect((declinedClosed.body as ClaimBody).status).toBe('CLOSED');
    expect((declinedClosed.body as ClaimBody).closedAt).not.toBeNull();

    // --- #30: the aggregate loss-ratio breakdown reflects the settled claim ---
    interface BreakdownRow {
      key: string;
      label: string;
      periodClaims: string;
      periodPremium: string;
      ratio: string;
      claimCount: number;
      policyCount: number;
    }
    interface Breakdown {
      groupBy: string;
      rows: BreakdownRow[];
      totals: Omit<BreakdownRow, 'key' | 'label'>;
    }
    const ratioOf = (claims: string, premium: Prisma.Decimal) =>
      new Prisma.Decimal(claims)
        .div(premium)
        .toDecimalPlaces(4, Prisma.Decimal.ROUND_HALF_UP)
        .toFixed(4);

    // Sales holds no claims-analytics.view
    await request(app.getHttpServer())
      .get('/claims-analytics/loss-ratio?groupBy=policy')
      .set(bearer(sales.accessToken))
      .expect(403);

    // by policy, scoped to this policy: one row, 15,000 paid net over the
    // policy premium (the DECLINED-then-CLOSED claim contributes 0)
    const byPolicy = (
      await request(app.getHttpServer())
        .get(`/claims-analytics/loss-ratio?groupBy=policy&policyId=${policyId}`)
        .set(bearer(clm.accessToken))
        .expect(200)
    ).body as Breakdown;
    expect(byPolicy.rows).toHaveLength(1);
    expect(byPolicy.rows[0]).toMatchObject({
      key: policyId,
      periodClaims: '15000.000',
      periodPremium: premium.toFixed(3),
      ratio: ratioOf('15000', premium),
      claimCount: 1,
      policyCount: 1,
    });

    // by customer, scoped to this customer: same figures, one customer row
    const byCustomer = (
      await request(app.getHttpServer())
        .get(
          `/claims-analytics/loss-ratio?groupBy=customer&customerId=${policyRow.customerId}`,
        )
        .set(bearer(clm.accessToken))
        .expect(200)
    ).body as Breakdown;
    expect(byCustomer.rows).toHaveLength(1);
    expect(byCustomer.rows[0].periodClaims).toBe('15000.000');
    expect(byCustomer.totals.claimCount).toBe(1);

    // the read was audited (READ / ClaimsAnalytics, no figures in the payload)
    const analyticsReads = await prisma.auditLogEntry.findMany({
      where: {
        entityType: 'ClaimsAnalytics',
        action: 'READ',
        userId: clm.userId,
      },
    });
    expect(analyticsReads.length).toBeGreaterThanOrEqual(2);
    expect(JSON.stringify(analyticsReads)).not.toContain('15000.000');
    expect(analyticsReads.some((r) => r.isSensitiveDataAccess)).toBe(true);

    // a bad groupBy is a 400
    await request(app.getHttpServer())
      .get('/claims-analytics/loss-ratio?groupBy=nonsense')
      .set(bearer(clm.accessToken))
      .expect(400);
  });
});
