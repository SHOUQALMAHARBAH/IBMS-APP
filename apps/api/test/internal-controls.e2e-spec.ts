import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import {
  ensureRole,
  prisma,
  rawPrisma,
  TEST_ORGANIZATION_ID,
} from './tenant-prisma';
import { ISSUANCE_EXPIRY, ISSUANCE_RULES } from './issuance-fixture';
import { type RoleName } from '@ibms/db';
import { createTestApp } from './utils/test-app';
import { makeInsurer } from './insurer-fixture';
import { freshTotp } from './utils/totp';
import { MAKER_CHECKER_REGISTRY } from '../src/common/maker-checker-pairs.config';
import { opensNothing } from '../src/modules/rbac/codes-that-open-nothing.config';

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
}
interface AuditReportBody {
  generatedAt: string;
  pairsScanned: number;
  totalRowsChecked: number;
  violations: Array<{
    entityType: string;
    pairLabel: string;
    entityId: string;
    makerField: string;
    checkerField: string;
    userId: string;
    dbCheckConstraint: string | null;
  }>;
  byPair: Array<{
    entityType: string;
    pairLabel: string;
    rowsChecked: number;
    violationCount: number;
    dbCheckConstraint: string | null;
    dormant: boolean;
    truncated: boolean;
  }>;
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
    .send({ fullName: 'Internal Controls E2E User', email, password: PASSWORD })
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

/** A minimal Opportunity ready for a Quotation, built directly via Prisma —
 * the policy.e2e-spec.ts `buildOpportunity` shape. */
async function buildOpportunity(
  ownerUserId: string,
  tag: string,
): Promise<{ opportunityId: string; rfqId: string; insurerId: string }> {
  const rand = Math.random().toString(36).slice(2, 8);
  const customer = await prisma.customer.create({
    data: {
      customerType: 'CORPORATE',
      legalName: `Internal Controls E2E ${tag} ${rand}`,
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
  const insurer = await makeInsurer(`Internal Controls E2E ${tag} ins ${rand}`);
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

/** Places a policy with `placerToken`, then issues it with a DIFFERENT
 * officer's `issuerToken` — deliberately, so `issuedByUserId !==
 * placedByUserId` and the eventual planted violation below (checker ==
 * issuer) does not also collide with the DB CHECK that already guards
 * checker vs placer. */
async function issuedPolicyWithDistinctIssuer(
  app: INestApplication<App>,
  placerToken: string,
  placerUserId: string,
  issuerToken: string,
  tag: string,
): Promise<string> {
  const { opportunityId, rfqId, insurerId } = await buildOpportunity(
    placerUserId,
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
    .send({ opportunityId, inceptionDate: '2026-10-01' })
    .expect(201);
  const policyId = (placed.body as PolicyBody).id;
  const policyNumber = `POL-IC-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  await request(app.getHttpServer())
    .post(`/policies/${policyId}/issuance`)
    .set(bearer(issuerToken))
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

/** One person on both sides of a KYC file, with the act an office of combined duties writes for it. */
async function declaredKycApproval(
  policyId: string,
  userId: string,
): Promise<{ kycRecordId: string; actId: string }> {
  const { customerId } = await prisma.policy.findUniqueOrThrow({
    where: { id: policyId },
    select: { customerId: true },
  });
  const setMode = (dutySegregationMode: 'COMBINED' | 'SEGREGATED') =>
    rawPrisma.organization.update({
      where: { id: TEST_ORGANIZATION_ID },
      data: { dutySegregationMode },
    });
  const kycRecordId = randomUUID();
  await setMode('COMBINED');
  try {
    const act = await prisma.combinedDutyAct.create({
      data: {
        entity: 'KYCRecord',
        entityId: kycRecordId,
        constraintName: 'KYCRecord_maker_checker_distinct',
        actorUserId: userId,
        reason: 'موظف واحد في المكتب يقوم بالأمرين.',
      },
    });
    await prisma.kYCRecord.create({
      data: {
        id: kycRecordId,
        customerId,
        createdByUserId: userId,
        approvedByUserId: userId,
        combinedDutyActId: act.id,
      },
    });
    return { kycRecordId, actId: act.id };
  } finally {
    await setMode('SEGREGATED');
  }
}

describe('Internal Controls — self-approval audit (e2e) — backlog Part C #56', () => {
  afterAll(async () => {
    if (sharedApp) await sharedApp.close();
    sharedApp = undefined;
  });

  /*
   * 🔴 SEVENTEEN PAIRS SINCE 2026-11-30 (owner decision 167/6) — and the TITLE is corrected with
   * the figure, because a name that contradicts its body is a false record where a reader looks
   * first. «مطابقة خاطئة» follows the office's duty-segregation setting, so clearing a sanctions
   * match as a false positive is the seventeenth pair.
   */
  it('gates the report behind internal-controls.view and returns the full registry shape', async () => {
    const app = await boot();
    const auditor = await makeUser(app, 'ic-auditor', 'EXTERNAL_AUDITOR');
    const outsider = await makeUser(
      app,
      'ic-outsider',
      'SALES_RELATIONSHIP_OFFICER',
    );

    await request(app.getHttpServer())
      .get('/internal-controls/self-approval-audit')
      .set(bearer(outsider.accessToken))
      .expect(403);

    const res = await request(app.getHttpServer())
      .get('/internal-controls/self-approval-audit')
      .set(bearer(auditor.accessToken))
      .expect(200);
    const body = res.body as AuditReportBody;

    /*
     * 16 same-table registry pairs + the one cross-table PolicyChecking/Policy pair this process's
     * own build discovered. 16 -> 17 when module 0 close decision 3 registered the retention
     * schedule as the sixteenth same-table pair.
     *
     * CI CAUGHT THIS, which is the third time this session my blast radius was wrong in the same
     * way: I ran the specs that TOUCH retention and not the specs that COUNT the registry. The
     * registry is a shared list, so adding to it reaches every spec that counts it.
     */
    /*
     * 🔴 17 -> 18 BY OWNER DECISION 167/6, and the arithmetic is worth stating because it is
     * not the registry's own length: `pairResults` is `MAKER_CHECKER_REGISTRY` PLUS
     * `scanPolicyCheckingIssuerPair()`, the pair whose maker is the ISSUING officer rather than a
     * permission holder. So 17 registry entries scan as 18.
     *
     * 🔴 AND 18 -> 19 BY OWNER DECISION 193 RULING 1 (6 December 2026) — the needs assessment's
     * REVIEWER and its APPROVER, the eighteenth registry entry and the third pair on that one
     * table. ⚠️ Both figures below move together for the reason the note under the first one
     * already records, and that note is why this edit took one pass rather than two.
     */
    // 20 -> 21 BY MODULE 8 — a debt nobody will collect, the twentieth registry entry.
    // 21 -> 23 BY MODULE 14 — a voucher that is cancelled, and an entry of the ledger written by hand.
    // 23 -> 24 BY THE CLOSING STAGE — a carried premium the office pays the insurer itself.
    // ⚠️ A pair whose act was closed for good is listed only where records of it exist, so its
    // presence depends on what other files wrote before this one: it is allowed to be absent, and
    // it is the only one that is.
    const inTheRegistry = MAKER_CHECKER_REGISTRY.length + 1;
    expect(inTheRegistry).toBe(24);
    const absent = MAKER_CHECKER_REGISTRY.filter(
      (pair) =>
        !body.byPair.some(
          (p) =>
            p.entityType === pair.entityType && p.pairLabel === pair.pairLabel,
        ),
    );
    expect(absent.filter((p) => !opensNothing(p.checkerPermission))).toEqual(
      [],
    );
    expect(body.pairsScanned).toBe(inTheRegistry - absent.length);
    // ⚠️ AND `byPair` IS THE SAME FIGURE. I moved only the first figure once, reasoning that `byPair`
    // listed the REGISTRY; it lists what was SCANNED, which is the registry plus the issuer pair
    // — so the two are the same number by construction and always were.
    expect(body.byPair).toHaveLength(body.pairsScanned);
    expect(typeof body.generatedAt).toBe('string');
    // DisposalBatch/DataSharingApproval/DataProcessingAgreement all gained a
    // real writer this session (M06/M07/M08) — none of the registry's pairs
    // remain dormant today.
    expect(
      body.byPair.some(
        (p) => p.entityType === 'DisposalBatch' && p.dormant === false,
      ),
    ).toBe(true);
    expect(
      body.byPair.some(
        (p) =>
          p.entityType === 'PolicyChecking' &&
          p.pairLabel.includes('issuedByUserId') &&
          p.dbCheckConstraint === null,
      ),
    ).toBe(true);
  });

  it('detects a self-approval planted directly in Postgres, bypassing assertDifferentActors — the one pair no DB CHECK can express', async () => {
    const app = await boot();
    const placer = await makeUser(
      app,
      'ic-placer',
      'PLACEMENT_TECHNICAL_OFFICER',
      'SALES_RELATIONSHIP_OFFICER',
    );
    const issuer = await makeUser(
      app,
      'ic-issuer',
      'PLACEMENT_TECHNICAL_OFFICER',
    );
    const checker = await makeUser(
      app,
      'ic-checker',
      'POLICY_CHECKING_OFFICER',
    );
    const compliance = await makeUser(
      app,
      'ic-compliance',
      'COMPLIANCE_OFFICER',
    );

    const policyId = await issuedPolicyWithDistinctIssuer(
      app,
      placer.accessToken,
      placer.userId,
      issuer.accessToken,
      'plant',
    );

    // A legitimate check — checkedByUserId = checker, distinct from both
    // placer and issuer. This passes assertDifferentActors AND the
    // PolicyChecking_maker_checker_distinct CHECK.
    await request(app.getHttpServer())
      .post(`/policies/${policyId}/checking`)
      .set(bearer(checker.accessToken))
      .send({ requestedCoverage: ISSUED_SCHEDULE })
      .expect(201);
    const policyCheckingId = (
      await prisma.policyChecking.findUniqueOrThrow({ where: { policyId } })
    ).id;

    // Plant the violation directly via Prisma — no service call, no
    // assertDifferentActors — the same "a bug or raw SQL still reaches the
    // table" scenario the DB CHECK constraints defend the OTHER 15 pairs
    // against. checkedByUserId <> placedByUserId still holds (issuer !==
    // placer), so Postgres accepts this write; only the cross-table
    // comparison against Policy.issuedByUserId would have caught it, which
    // is exactly the gap this scan exists to cover.
    await prisma.policyChecking.update({
      where: { policyId },
      data: { checkedByUserId: issuer.userId },
    });

    let restored = false;
    try {
      const res = await request(app.getHttpServer())
        .get('/internal-controls/self-approval-audit')
        .set(bearer(compliance.accessToken))
        .expect(200);
      const body = res.body as AuditReportBody;

      const found = body.violations.find(
        (v) =>
          v.entityType === 'PolicyChecking' && v.entityId === policyCheckingId,
      );
      expect(found).toBeTruthy();
      expect(found?.userId).toBe(issuer.userId);
      expect(found?.dbCheckConstraint).toBeNull();

      const pairRow = body.byPair.find(
        (p) =>
          p.entityType === 'PolicyChecking' &&
          p.pairLabel.includes('issuedByUserId'),
      );
      expect(pairRow?.violationCount).toBeGreaterThanOrEqual(1);

      // one CREATE InternalControlsViolation audit row was written for it
      const violationAudit = await prisma.auditLogEntry.findFirst({
        where: {
          entityType: 'InternalControlsViolation',
          entityId: `PolicyChecking:${policyCheckingId}`,
        },
        orderBy: { occurredAt: 'desc' },
      });
      expect(violationAudit).toBeTruthy();
      expect(violationAudit?.action).toBe('CREATE');

      // WALK 3, PART 2, ROW 1 — in the SAME office, one person approved a file he opened himself
      // and declared it with his reason. That is not a violation; the declared-acts report has it.
      const declared = await declaredKycApproval(policyId, compliance.userId);
      const second = await request(app.getHttpServer())
        .get('/internal-controls/self-approval-audit')
        .set(bearer(compliance.accessToken))
        .expect(200);
      const ids = (second.body as AuditReportBody).violations.map(
        (v) => v.entityId,
      );
      expect(ids).toContain(policyCheckingId);
      expect(ids).not.toContain(declared.kycRecordId);
      const acts = await request(app.getHttpServer())
        .get('/internal-controls/combined-duty-acts')
        .set(bearer(compliance.accessToken))
        .expect(200);
      expect(
        (acts.body as { rows: { id: string }[] }).rows.map((r) => r.id),
      ).toContain(declared.actId);

      // And the violation, found by both runs, is written down once.
      expect(
        await prisma.auditLogEntry.count({
          where: {
            entityType: 'InternalControlsViolation',
            entityId: `PolicyChecking:${policyCheckingId}`,
          },
        }),
      ).toBe(1);
    } finally {
      // Restore a clean state so this deliberately-planted row doesn't
      // linger as a false positive for any later run against this same
      // (cumulative) db-test database — the #51 BrokerLicense-singleton
      // restore-before-finishing precedent, scaled down to one row.
      await prisma.policyChecking
        .update({
          where: { policyId },
          data: { checkedByUserId: checker.userId },
        })
        .then(() => {
          restored = true;
        });
    }
    expect(restored).toBe(true);
  });
});
