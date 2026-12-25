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

  it('notifies a claim at REPORTED and resolves the coverage version in force on the loss date — not the current one', async () => {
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
    // MODULE 10 — the light word for the same moment: reported to the office, sent to nobody.
    expect(before.status).toBe('REPORTED');
    expect(before.classification).toBe('HIGHLY_CONFIDENTIAL');
    expect(before.isLargeClaim).toBe(false);
    expect(before.coverage?.scheduleId).toBe(scheduleId);
    expect(before.coverageResolvedAtLossDate).toBe(true);
    expect(before.statusHistory).toHaveLength(1);
    expect(before.statusHistory[0]).toMatchObject({
      fromStatus: null,
      toStatus: 'REPORTED',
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

    // no direct .status writes — the claim was created at @default(REPORTED)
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

  /*
   * ─────────────────────────────────────────────────────────────────────────────────────────────
   * MODULE 10 («قرارات ٩ تشرين الأول» رقم ٤٣ and owner decision 223) — «المطالبات مش شغل الوسيط».
   *
   * The office FOLLOWS a claim: it does not register, assess, approve or settle one. The six
   * tests below used to drive NOTIFIED → REGISTERED → DOCUMENTATION_IN_PROGRESS →
   * UNDER_ASSESSMENT → APPROVED → SETTLED → CLOSED. They now drive the light states over HTTP,
   * keep every assertion that is still true (the engine moves the status, every move leaves a
   * history row, the audit trail carries no narrative, the loss ratio is recomputed), and for
   * each of the six CLOSED routes assert the NAMED refusal and that nothing was written.
   * ─────────────────────────────────────────────────────────────────────────────────────────────
   */

  /** What a refused write must leave exactly as it found it. */
  async function footprint(claimId: string) {
    const claim = await prisma.claim.findUniqueOrThrow({
      where: { id: claimId },
      select: {
        status: true,
        updatedAt: true,
        insurerClaimReference: true,
        claimNumber: true,
      },
    });
    return {
      status: claim.status,
      updatedAt: claim.updatedAt.toISOString(),
      insurerClaimReference: claim.insurerClaimReference,
      claimNumber: claim.claimNumber,
      historyRows: await prisma.claimStatusHistory.count({
        where: { claimId },
      }),
      transitions: await prisma.auditLogEntry.count({
        where: { entityType: 'Claim', entityId: claimId, action: 'TRANSITION' },
      }),
      settlements: await prisma.settlement.count({ where: { claimId } }),
      adjuster: JSON.stringify(
        await prisma.adjuster.findUnique({ where: { claimId } }),
      ),
    };
  }

  async function notifyClaim(
    app: INestApplication<App>,
    token: string,
    policyId: string,
    lossDate: string,
    estimatedLoss: string,
    causeOfLoss: string,
  ): Promise<string> {
    const n = await request(app.getHttpServer())
      .post('/claims')
      .set(bearer(token))
      .send({ policyId, lossDate, causeOfLoss, estimatedLoss })
      .expect(201);
    expect((n.body as ClaimBody).status).toBe('REPORTED');
    return (n.body as ClaimBody).id;
  }

  /** REPORTED → SENT_TO_COMPANY, on a named day so later dates have a floor that is not «today». */
  async function sendToCompany(
    app: INestApplication<App>,
    token: string,
    claimId: string,
    sentOn: string,
    insurerClaimReference?: string,
  ): Promise<ClaimBody> {
    const res = await request(app.getHttpServer())
      .post(`/claims/${claimId}/sent`)
      .set(bearer(token))
      .send({ sentOn, insurerClaimReference })
      .expect(201);
    return res.body as ClaimBody;
  }

  it('#24 — the old registration route answers its named refusal and writes nothing; «sent to the company» is the move (REPORTED -> SENT_TO_COMPANY via the engine)', async () => {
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

    const claimId = await notifyClaim(
      app,
      clm.accessToken,
      policyId,
      '2026-04-02',
      '14500.000',
      'Water ingress after a burst riser main.',
    );

    // Sales can neither register (the retired code still gates the closed route) nor send.
    await request(app.getHttpServer())
      .post(`/claims/${claimId}/registration`)
      .set(bearer(sales.accessToken))
      .send({
        insurerClaimReference: insurerRef,
        adjuster: { name: 'Cunningham Lindsey' },
      })
      .expect(403);
    await request(app.getHttpServer())
      .post(`/claims/${claimId}/sent`)
      .set(bearer(sales.accessToken))
      .send({ insurerClaimReference: insurerRef })
      .expect(403);

    // 🔴 THE CLOSED ROUTE: a holder of `claim.register` is refused BY NAME, and nothing is
    // written — no reference, no broker number, no adjuster, no history row, no transition.
    const before = await footprint(claimId);
    const refused = await request(app.getHttpServer())
      .post(`/claims/${claimId}/registration`)
      .set(bearer(clm.accessToken))
      .send({
        insurerClaimReference: insurerRef,
        claimNumber: brokerNumber,
        adjuster: { name: 'Cunningham Lindsey', firm: 'CL Loss Adjusters' },
      })
      .expect(422);
    expect((refused.body as { code?: string }).code).toBe(
      'CLAIM_REGISTRATION_REPLACED_BY_SEND',
    );
    expect(await footprint(claimId)).toEqual(before);
    expect(before.status).toBe('REPORTED');
    expect(before.adjuster).toBe('null');

    // The move that replaced it.
    const sBody = await sendToCompany(
      app,
      clm.accessToken,
      claimId,
      '2026-04-05',
      insurerRef,
    );
    expect(sBody.status).toBe('SENT_TO_COMPANY');
    expect(sBody.insurerClaimReference).toBe(insurerRef);
    expect(sBody.statusHistory.map((h) => h.toStatus)).toEqual([
      'REPORTED',
      'SENT_TO_COMPANY',
    ]);
    expect(sBody.statusHistory[1].changedByUserId).toBe(clm.userId);

    // exactly one engine TRANSITION row for the claim (a direct .status = write
    // anywhere would drop it)
    const transitions = await prisma.auditLogEntry.count({
      where: { entityType: 'Claim', entityId: claimId, action: 'TRANSITION' },
    });
    expect(transitions).toBe(1);

    // a re-call is refused by name — a claim is sent once — and does not re-transition
    const again = await request(app.getHttpServer())
      .post(`/claims/${claimId}/sent`)
      .set(bearer(clm.accessToken))
      .send({ sentOn: '2026-04-06', insurerClaimReference: 'A-DIFFERENT-REF' })
      .expect(422);
    expect((again.body as { code?: string }).code).toBe(
      'CLAIM_ALREADY_SENT_TO_COMPANY',
    );
    const afterRecall = await prisma.claim.findUniqueOrThrow({
      where: { id: claimId },
      select: { insurerClaimReference: true, sentToCompanyOn: true },
    });
    // never a silently-applied change of the detail
    expect(afterRecall.insurerClaimReference).toBe(insurerRef);
    expect(afterRecall.sentToCompanyOn?.toISOString().slice(0, 10)).toBe(
      '2026-04-05',
    );

    // still exactly one TRANSITION row (the re-call did not re-transition)
    const transitionsAfter = await prisma.auditLogEntry.count({
      where: { entityType: 'Claim', entityId: claimId, action: 'TRANSITION' },
    });
    expect(transitionsAfter).toBe(1);

    // The loss adjuster is a light record of its own now, under its own code.
    const withAdjuster = await request(app.getHttpServer())
      .put(`/claims/${claimId}/adjuster`)
      .set(bearer(clm.accessToken))
      .send({ name: 'Cunningham Lindsey', firm: 'CL Loss Adjusters' })
      .expect(200);
    expect((withAdjuster.body as ClaimBody).adjuster).toMatchObject({
      name: 'Cunningham Lindsey',
      firm: 'CL Loss Adjusters',
    });
    // ...and recording him moved no state.
    expect((withAdjuster.body as ClaimBody).status).toBe('SENT_TO_COMPANY');
  });

  it('#25 — files claim documentation from the day the claim is reported, moves no state, and tracks the mandatory checklist', async () => {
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

    const claimId = await notifyClaim(
      app,
      clm.accessToken,
      policyId,
      '2026-04-02',
      '18000.000',
      'Storm ripped roofing sheets off the warehouse.',
    );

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
    const medical = await request(app.getHttpServer())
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
    expect((medical.body as { code?: string }).code).toBe(
      'CLAIM_MEDICAL_REPORT_NEEDS_TOP_CLASSIFICATION',
    );

    // MODULE 10 — a paper may be noted from the day the claim is REPORTED (the customer often
    // brings papers before the office sends anything). This used to be a 422 «register first».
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
    // ⛔ ATTACHING A PAPER MOVES NO STATE — there is no «documentation in progress» any more.
    expect(fBody.status).toBe('REPORTED');
    expect(fBody.documents.map((d) => d.docType).sort()).toEqual([
      'claim_form',
      'photo',
    ]);
    expect(fBody.documentChecklist).toHaveLength(8);
    expect(fBody.documentationComplete).toBe(false);
    expect(fBody.missingMandatoryDocuments).toEqual(['repair_estimate']);
    expect(fBody.statusHistory.map((h) => h.toStatus)).toEqual(['REPORTED']);

    // no TRANSITION row at all: the attach did not go near the engine
    const claimTransitions = await prisma.auditLogEntry.count({
      where: { entityType: 'Claim', entityId: claimId, action: 'TRANSITION' },
    });
    expect(claimTransitions).toBe(0);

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

    // a paper is also accepted once the claim is with the company
    await sendToCompany(app, clm.accessToken, claimId, '2026-04-05');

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
    // a complete checklist moved nothing either: the one TRANSITION is the send
    expect(sBody.status).toBe('SENT_TO_COMPANY');
    const claimTransitions2 = await prisma.auditLogEntry.count({
      where: { entityType: 'Claim', entityId: claimId, action: 'TRANSITION' },
    });
    expect(claimTransitions2).toBe(1);

    // ...and a CLOSED claim takes no new paper, by name.
    await request(app.getHttpServer())
      .post(`/claims/${claimId}/closure`)
      .set(bearer(clm.accessToken))
      .send({ reason: 'The customer withdrew the claim in writing.' })
      .expect(201);
    const onClosed = await request(app.getHttpServer())
      .post(`/claims/${claimId}/documents`)
      .set(bearer(clm.accessToken))
      .send({
        documents: [
          {
            docType: 'correspondence',
            classification: 'CONFIDENTIAL',
            fileName: `late-${tag}.pdf`,
            storageRef: `s3://claims/${tag}/late`,
          },
        ],
      })
      .expect(422);
    expect((onClosed.body as { code?: string }).code).toBe(
      'CLAIM_CLOSED_TAKES_NO_CHANGE',
    );
    expect(await prisma.claimDocument.count({ where: { claimId } })).toBe(3);
  });

  it('#26 — the three assessment routes answer their named refusal and write nothing; the company’s decision is recorded as it arrived, via the engine', async () => {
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

    const claimId = await notifyClaim(
      app,
      clm.accessToken,
      policyId,
      '2026-04-02',
      '18000.000',
      'Storm ripped the roof sheeting off.',
    );
    await sendToCompany(app, clm.accessToken, claimId, '2026-04-05');

    // a Placement officer holds no claim.assess — the retired code still gates the route
    await request(app.getHttpServer())
      .post(`/claims/${claimId}/assessment/adjuster-progress`)
      .set(bearer(plc.accessToken))
      .send({ surveyCompletedAt: '2026-04-10T00:00:00.000Z' })
      .expect(403);

    // 🔴 EACH OF THE THREE, for a holder of `claim.assess`: the named refusal, nothing written.
    const before = await footprint(claimId);
    const closedRoutes: { path: string; body: object }[] = [
      {
        path: 'assessment/adjuster-progress',
        body: {
          surveyCompletedAt: '2026-04-10T00:00:00.000Z',
          investigationCompletedAt: '2026-04-14T00:00:00.000Z',
        },
      },
      { path: 'assessment/submit', body: {} },
      { path: 'assessment/decision', body: { outcome: 'PARTIALLY_APPROVED' } },
    ];
    for (const route of closedRoutes) {
      const res = await request(app.getHttpServer())
        .post(`/claims/${claimId}/${route.path}`)
        .set(bearer(clm.accessToken))
        .send(route.body)
        .expect(422);
      expect((res.body as { code?: string }).code, route.path).toBe(
        'CLAIM_ASSESSMENT_NOT_THE_OFFICES_WORK',
      );
      expect(await footprint(claimId), route.path).toEqual(before);
    }
    expect(before.status).toBe('SENT_TO_COMPANY');
    // nothing was stamped as the office's own verdict
    const untouched = (
      await request(app.getHttpServer())
        .get(`/claims/${claimId}`)
        .set(bearer(clm.accessToken))
        .expect(200)
    ).body as ClaimBody;
    expect(untouched.assessment.outcome).toBeNull();
    expect(untouched.assessment.surveyCompletedAt).toBeNull();

    // What the office DOES record: the decision the company made, as it arrived.
    const decided = await request(app.getHttpServer())
      .post(`/claims/${claimId}/company-decisions`)
      .set(bearer(clm.accessToken))
      .send({
        decision: 'PARTIALLY_APPROVED',
        decidedOn: '2026-04-20',
        approvedAmount: '12000.000',
        companyReason:
          'The roof cladding was partly excluded as wear and tear.',
      })
      .expect(201);
    const decBody = decided.body as ClaimBody & {
      follow: {
        decisionInForce: {
          decision: string;
          approvedAmount: string | null;
        } | null;
      };
    };
    expect(decBody.status).toBe('COMPANY_DECIDED');
    expect(decBody.follow.decisionInForce).toMatchObject({
      decision: 'PARTIALLY_APPROVED',
      approvedAmount: '12000.000',
    });
    expect(decBody.statusHistory.map((h) => h.toStatus)).toEqual([
      'REPORTED',
      'SENT_TO_COMPANY',
      'COMPANY_DECIDED',
    ]);

    // every Claim status move went through the engine
    let transitions = await prisma.auditLogEntry.count({
      where: { entityType: 'Claim', entityId: claimId, action: 'TRANSITION' },
    });
    expect(transitions).toBe(2); // SENT_TO_COMPANY, COMPANY_DECIDED

    // a different decision once one is recorded is a CORRECTION and is refused without its
    // written reason — never a silent overwrite
    const second = await request(app.getHttpServer())
      .post(`/claims/${claimId}/company-decisions`)
      .set(bearer(clm.accessToken))
      .send({
        decision: 'REFUSED',
        decidedOn: '2026-04-21',
        companyReason: 'The company refused the whole claim after review.',
      })
      .expect(422);
    expect((second.body as { code?: string }).code).toBe(
      'CLAIM_DECISION_CORRECTION_NEEDS_REASON',
    );
    expect(
      await prisma.claimCompanyDecision.count({ where: { claimId } }),
    ).toBe(1);
    transitions = await prisma.auditLogEntry.count({
      where: { entityType: 'Claim', entityId: claimId, action: 'TRANSITION' },
    });
    expect(transitions).toBe(2);

    // the audit trail of the decision carries the figure and never the company's words
    const decisionRow = await prisma.claimCompanyDecision.findFirstOrThrow({
      where: { claimId },
    });
    const decisionAudits = await prisma.auditLogEntry.findMany({
      where: { entityType: 'ClaimCompanyDecision', entityId: decisionRow.id },
    });
    expect(decisionAudits).toHaveLength(1);
    expect(JSON.stringify(decisionAudits)).toContain('12000.000');
    expect(JSON.stringify(decisionAudits)).not.toContain('wear and tear');
  });

  it('#27 — the follow-up sweep raises an alert on an overdue claim the company has not answered, and auto-resolves it once the company decides; a manual resolve also works', async () => {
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

    // report + send — the claim is now SENT_TO_COMPANY, awaiting the insurer.
    const claimId = await notifyClaim(
      app,
      clm.accessToken,
      policyId,
      '2026-04-02',
      '18000.000',
      'Roof torn off in a gale.',
    );
    await sendToCompany(app, clm.accessToken, claimId, '2026-04-05');

    // MODULE 10 item 8 — the period is no longer a per-line figure in the code. This company has
    // no agreement, so the claim began with the OFFICE's own figure: the durations row.
    const officeRow = await prisma.slaPolicy.findFirstOrThrow({
      where: {
        processType: 'claim_followup_insurer_response',
        workflowState: null,
        status: 'ACTIVE',
        effectiveTo: null,
      },
      select: { durationValue: true },
    });
    const stored = await prisma.claim.findUniqueOrThrow({
      where: { id: claimId },
      select: { followUpAlertThresholdDays: true, responsePeriodSource: true },
    });
    expect(stored.followUpAlertThresholdDays).toBe(officeRow.durationValue);
    expect(stored.responsePeriodSource).toBe('OFFICE');

    // The clock starts the day the claim went to the company. Backdate THAT day so the whole
    // window has elapsed (it used to be the REGISTERED history row).
    const longAgo = new Date(
      Date.now() - (officeRow.durationValue * 3 + 30) * 24 * 60 * 60 * 1000,
    );
    await prisma.claim.update({
      where: { id: claimId },
      data: { sentToCompanyOn: longAgo },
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
    ).body as ClaimBody & { follow: { late: boolean } };
    expect(view.followUp.followUpAlertOpen).toBe(true);
    expect(view.followUp.followUpAlertThresholdDays).toBe(
      officeRow.durationValue,
    );
    expect(view.followUp.awaitingInsurerResponse).toBe(true);
    // «لم يتم الرد في الوقت المحدد» — the sweep stamped it; an alert, never a block.
    expect(view.follow.late).toBe(true);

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

    // The company answers. No raw status write any more: the decision is recorded over HTTP —
    // which a LATE claim accepts like any other — and the sweep's resolve pass sees the claim
    // is no longer waiting on the company.
    await request(app.getHttpServer())
      .post(`/claims/${claimId}/company-decisions`)
      .set(bearer(clm.accessToken))
      .send({
        decision: 'REFUSED',
        decidedOn: new Date().toISOString().slice(0, 10),
        companyReason: 'The company refused: the loss is outside the cover.',
      })
      .expect(201);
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
    const claim2 = await notifyClaim(
      app,
      clm.accessToken,
      policyId,
      '2026-05-02',
      '9000.000',
      'Flood in the basement store.',
    );
    await sendToCompany(app, clm.accessToken, claim2, '2026-05-05');
    await prisma.claim.update({
      where: { id: claim2 },
      data: { sentToCompanyOn: longAgo },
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
    ).body as ClaimBody & { follow: { late: boolean } };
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

  it('#28 — the two settlement routes answer their named refusal and write nothing; a settlement recorded before the change stays readable with its four figures', async () => {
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

    // A claim the company has approved — the furthest a claim gets before money, now.
    const decidedClaim = await notifyClaim(
      app,
      clm.accessToken,
      policyId,
      '2026-04-02',
      '18000.000',
      'Storm damage to the warehouse.',
    );
    await sendToCompany(app, clm.accessToken, decidedClaim, '2026-04-05');
    await request(app.getHttpServer())
      .post(`/claims/${decidedClaim}/company-decisions`)
      .set(bearer(clm.accessToken))
      .send({
        decision: 'APPROVED',
        decidedOn: '2026-04-20',
        approvedAmount: '17500.000',
      })
      .expect(201);

    // Sales cannot reach the settlement route at all (the retired code still gates it)...
    await request(app.getHttpServer())
      .post(`/claims/${decidedClaim}/settlement`)
      .set(bearer(sales.accessToken))
      .send({ approvedAmount: '15000.000', deductible: '2500.000' })
      .expect(403);
    // ...and the Claims Officer holds no second-approve code.
    await request(app.getHttpServer())
      .post(`/claims/${decidedClaim}/settlement/second-approve`)
      .set(bearer(clm.accessToken))
      .expect(403);

    // 🔴 BOTH CLOSED ROUTES, each for a holder of its own code: the named refusal, and no
    // Settlement row, no status move, no history row.
    const before = await footprint(decidedClaim);
    const record = await request(app.getHttpServer())
      .post(`/claims/${decidedClaim}/settlement`)
      .set(bearer(clm.accessToken))
      .send({ approvedAmount: '17500.000', deductible: '2500.000' })
      .expect(422);
    expect((record.body as { code?: string }).code).toBe(
      'CLAIM_SETTLEMENT_NOT_THE_OFFICES_WORK',
    );
    expect(await footprint(decidedClaim)).toEqual(before);

    const second = await request(app.getHttpServer())
      .post(`/claims/${decidedClaim}/settlement/second-approve`)
      .set(bearer(mgr.accessToken))
      .send({})
      .expect(422);
    expect((second.body as { code?: string }).code).toBe(
      'CLAIM_SETTLEMENT_NOT_THE_OFFICES_WORK',
    );
    expect(await footprint(decidedClaim)).toEqual(before);
    expect(before.settlements).toBe(0);
    expect(before.status).toBe('COMPANY_DECIDED');
    // the view of a claim the office never settled carries no settlement
    const neverSettled = (
      await request(app.getHttpServer())
        .get(`/claims/${decidedClaim}`)
        .set(bearer(clm.accessToken))
        .expect(200)
    ).body as ClaimBody;
    expect(neverSettled.settlement).toBeNull();

    // --- A SETTLEMENT RECORDED BEFORE THE CHANGE STAYS READABLE ---
    // Planted as the migration left such a claim: it was SETTLED, so it reads «company
    // decided», keeps its old word beside it, and its Settlement row is untouched.
    const customerId = (
      await prisma.policy.findUniqueOrThrow({
        where: { id: policyId },
        select: { customerId: true },
      })
    ).customerId;
    const old = await prisma.claim.create({
      data: {
        policyId,
        customerId,
        status: 'COMPANY_DECIDED',
        statusBeforeModule10: 'SETTLED',
        lossDate: new Date('2026-03-02T00:00:00.000Z'),
        estimatedLoss: '18000.000',
      },
    });
    await prisma.settlement.create({
      data: {
        claimId: old.id,
        estimatedLoss: '18000.000',
        approvedAmount: '17500.000',
        deductible: '2500.000',
        netSettlement: '15000.000',
        approvedByUserId: clm.userId,
      },
    });
    const oldView = (
      await request(app.getHttpServer())
        .get(`/claims/${old.id}`)
        .set(bearer(clm.accessToken))
        .expect(200)
    ).body as ClaimBody;
    expect(oldView.status).toBe('COMPANY_DECIDED');
    expect(oldView.settlement).toMatchObject({
      estimatedLoss: '18000.000',
      approvedAmount: '17500.000',
      deductible: '2500.000',
      netSettlement: '15000.000',
      approvedByUserId: clm.userId,
      secondApproverUserId: null,
    });

    // ...and the closed route refuses on that claim too, leaving the old row byte for byte.
    const oldRow = await prisma.settlement.findUniqueOrThrow({
      where: { claimId: old.id },
    });
    const onOld = await request(app.getHttpServer())
      .post(`/claims/${old.id}/settlement`)
      .set(bearer(clm.accessToken))
      .send({ approvedAmount: '1.000', deductible: '0.000' })
      .expect(422);
    expect((onOld.body as { code?: string }).code).toBe(
      'CLAIM_SETTLEMENT_NOT_THE_OFFICES_WORK',
    );
    expect(
      await prisma.settlement.findUniqueOrThrow({ where: { claimId: old.id } }),
    ).toEqual(oldRow);
  });

  it('#29/#30 — closes a claim only after the customer is told of the company’s decision (Loss Ratio recompute), and the aggregate loss-ratio breakdown reflects the approved amount', async () => {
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
    // Give the policy an open RenewalCase so the Loss Ratio recompute
    // actually computes + upserts (exercising loadPolicyForRecompute /
    // computeLossRatio / upsertLossRatio against a real DB), rather than the
    // logged no-op the renewal-not-built path takes.
    await prisma.renewalCase.create({ data: { policyId } });

    const driveToDecision = async (
      lossDate: string,
      estimatedLoss: string,
      decision:
        | { decision: 'APPROVED'; approvedAmount: string }
        | {
            decision: 'REFUSED';
            companyReason: string;
          },
    ): Promise<string> => {
      const cid = await notifyClaim(
        app,
        clm.accessToken,
        policyId,
        lossDate,
        estimatedLoss,
        'Storm damage to the warehouse.',
      );
      const day = (offset: number) =>
        new Date(
          new Date(`${lossDate}T00:00:00.000Z`).getTime() + offset * 86400000,
        )
          .toISOString()
          .slice(0, 10);
      await sendToCompany(app, clm.accessToken, cid, day(3));
      await request(app.getHttpServer())
        .post(`/claims/${cid}/company-decisions`)
        .set(bearer(clm.accessToken))
        .send({ ...decision, decidedOn: day(20) })
        .expect(201);
      return cid;
    };

    // --- COMPANY_DECIDED -> CUSTOMER_TOLD -> CLOSED ---
    // The company approved 15,000: that is the amount the figures read.
    const approvedClaim = await driveToDecision('2026-04-02', '18000.000', {
      decision: 'APPROVED',
      approvedAmount: '15000.000',
    });

    // Sales cannot close a claim
    await request(app.getHttpServer())
      .post(`/claims/${approvedClaim}/closure`)
      .set(bearer(sales.accessToken))
      .send({})
      .expect(403);

    // closing a DECIDED claim needs the customer told first — it used to need a confirmed
    // client payment receipt, which is module 8's now. A written reason does not stand in.
    for (const body of [
      {},
      { reason: 'A reason long enough to be accepted.' },
    ]) {
      const early = await request(app.getHttpServer())
        .post(`/claims/${approvedClaim}/closure`)
        .set(bearer(clm.accessToken))
        .send(body)
        .expect(422);
      expect((early.body as { code?: string }).code).toBe(
        'CLAIM_CLOSURE_NEEDS_CUSTOMER_TOLD',
      );
    }

    // ... and the telling cannot predate the decision
    const tooEarly = await request(app.getHttpServer())
      .post(`/claims/${approvedClaim}/customer-notices`)
      .set(bearer(clm.accessToken))
      .send({
        toldAt: '2026-01-01T00:00:00.000Z',
        channel: 'PHONE',
        whatWasTold: 'The company approved the claim.',
      })
      .expect(422);
    expect((tooEarly.body as { code?: string }).code).toBe(
      'CLAIM_DATE_BEFORE_PREVIOUS_STEP',
    );

    await request(app.getHttpServer())
      .post(`/claims/${approvedClaim}/customer-notices`)
      .set(bearer(clm.accessToken))
      .send({
        toldAt: '2026-05-01T09:30:00.000Z',
        channel: 'PHONE',
        whatWasTold: 'The company approved fifteen thousand dinars.',
      })
      .expect(201);

    const closed = await request(app.getHttpServer())
      .post(`/claims/${approvedClaim}/closure`)
      .set(bearer(clm.accessToken))
      .send({})
      .expect(201);
    const cBody = closed.body as ClaimBody;
    expect(cBody.status).toBe('CLOSED');
    expect(cBody.closedAt).not.toBeNull();
    // the office settled nothing and confirmed no payment
    expect(cBody.settlement).toBeNull();
    expect(cBody.statusHistory.map((h) => h.toStatus)).toEqual([
      'REPORTED',
      'SENT_TO_COMPANY',
      'COMPANY_DECIDED',
      'CUSTOMER_TOLD',
      'CLOSED',
    ]);

    // every Claim status move went through the engine: SENT_TO_COMPANY,
    // COMPANY_DECIDED, CUSTOMER_TOLD, CLOSED = 4
    const transitionRows = await prisma.auditLogEntry.findMany({
      where: {
        entityType: 'Claim',
        entityId: approvedClaim,
        action: 'TRANSITION',
      },
    });
    expect(transitionRows).toHaveLength(4);

    // a real Loss Ratio recompute ran: one LossRatio row for
    // THIS policy's RenewalCase (db-test is cumulative — scope every query to
    // this policy / renewal case, never a global findMany), periodClaims = the
    // amount the company approved, periodPremium = the policy premium, ratio =
    // claims / premium at 4 dp.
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
    // the recompute wrote UPDATE LossRatio audit rows for THIS row — figures
    // only, no claim narrative. MODULE 10: the figure is read from the moment the company's
    // decision is on record, so the recompute runs when the decision is recorded AND when
    // the claim closes.
    const lossRatioAudits = await prisma.auditLogEntry.findMany({
      where: {
        entityType: 'LossRatio',
        action: 'UPDATE',
        entityId: lossRatioRows[0].id,
      },
    });
    expect(lossRatioAudits.length).toBeGreaterThanOrEqual(1);
    for (const row of lossRatioAudits) {
      expect((row.afterValue as Record<string, unknown>).trigger).toBe(
        'claim-closed',
      );
    }
    expect(JSON.stringify(lossRatioAudits)).not.toContain('warehouse');

    // a re-close is an idempotent 201
    const reclosed = await request(app.getHttpServer())
      .post(`/claims/${approvedClaim}/closure`)
      .set(bearer(clm.accessToken))
      .send({})
      .expect(201);
    expect((reclosed.body as ClaimBody).status).toBe('CLOSED');
    expect(
      await prisma.auditLogEntry.count({
        where: {
          entityType: 'Claim',
          entityId: approvedClaim,
          action: 'TRANSITION',
        },
      }),
    ).toBe(4);

    // --- a REFUSED claim: told, then closed; it has no amount at all ---
    const refusedClaim = await driveToDecision('2026-06-02', '9000.000', {
      decision: 'REFUSED',
      companyReason: 'The company refused: the loss is outside the cover.',
    });
    await request(app.getHttpServer())
      .post(`/claims/${refusedClaim}/customer-notices`)
      .set(bearer(clm.accessToken))
      .send({
        toldAt: '2026-07-01T10:00:00.000Z',
        channel: 'IN_PERSON',
        whatWasTold: 'The company refused the claim; the reason was read out.',
      })
      .expect(201);
    const refusedClosed = await request(app.getHttpServer())
      .post(`/claims/${refusedClaim}/closure`)
      .set(bearer(clm.accessToken))
      .send({})
      .expect(201);
    expect((refusedClosed.body as ClaimBody).status).toBe('CLOSED');
    expect((refusedClosed.body as ClaimBody).closedAt).not.toBeNull();

    // --- #30: the aggregate loss-ratio breakdown reflects the approved claim ---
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

    // by policy, scoped to this policy: one row, 15,000 approved over the
    // policy premium (the REFUSED-then-CLOSED claim contributes 0)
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
