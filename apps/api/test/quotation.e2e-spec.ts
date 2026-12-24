import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { ensureRole, prisma } from './tenant-prisma';
import { type RoleName } from '@ibms/db';
import { createTestApp } from './utils/test-app';
import { grantInsurerConsent } from './utils/insurer-consent';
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
interface NegotiationRoundBody {
  round: number;
  versionNumber: number;
  premium: string;
  premiumDeltaFromPrevious: string | null;
  changedTermFields: string[];
  negotiationNotes: string | null;
}
interface ChainBody {
  rfqId: string;
  insurerId: string;
  current: {
    id: string;
    versionNumber: number;
    negotiationNotes: string | null;
  };
  versions: { id: string; versionNumber: number; isCurrentVersion: boolean }[];
  history: NegotiationRoundBody[];
}

async function makeUser(
  app: INestApplication<App>,
  label: string,
  ...roles: RoleName[]
): Promise<{ accessToken: string; userId: string }> {
  const email = uniqueEmail(label);
  await request(app.getHttpServer())
    .post('/auth/signup')
    .send({ fullName: 'Quotation E2E User', email, password: PASSWORD })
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
 * Backlog Part C #15 — Negotiation. The headline guarantee ("every
 * negotiation round is a new version — never deleted or replaced") is
 * enforced by a DB trigger (migration 20260901180000), which a unit test
 * cannot exercise. This spec drives the real `revise` path against real
 * Postgres and then attacks the frozen history directly.
 *
 * The parent graph (Customer -> RiskProfile -> InsuranceProgram ->
 * Opportunity -> RFQ -> RFQInsurer) is built via Prisma rather than the full
 * HTTP onboarding chain — only `POST /quotations` and
 * `POST /quotations/:id/revise` are under test here.
 */
describe('Quotation negotiation & immutability (e2e) — backlog Part C #15', () => {
  let app: INestApplication<App>;
  let placementToken: string;
  let placementUserId: string;
  let rfqId: string;
  let insurerId: string;
  /* ADDED with the full walk §A item 6. The recommendation picker calls `?opportunityId=`, which
   * is a DIFFERENT repository method from the `?rfqId=` branch this file exercised, so proving one
   * said nothing about the other — and the picker's branch was the broken one. */
  let opportunityId: string;
  const suffix = Math.random().toString(36).slice(2, 8);

  beforeAll(async () => {
    app = await createTestApp();
    const placement = await makeUser(
      app,
      'quote-neg-plc',
      'PLACEMENT_TECHNICAL_OFFICER',
    );
    placementToken = placement.accessToken;
    placementUserId = placement.userId;

    const customer = await prisma.customer.create({
      data: {
        customerType: 'CORPORATE',
        legalName: `Negotiation Test Co ${suffix}`,
        ownerUserId: placementUserId,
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
        status: 'RFQ_ISSUED',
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
    const insurer = await makeInsurer(`Negotiation Test Insurer ${suffix}`);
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
    rfqId = rfq.id;
    insurerId = insurer.id;
    opportunityId = opportunity.id;
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  /*
   * 🔴 OWNER DECISION 167/11 — «جاهز للإرسال» IS THE FIRST STATE, AND A QUOTE IS AN ANSWER.
   *
   * ## WHY THIS LIVES HERE AND ONLY HERE
   *
   * The refusal is in `QuotationService.capture`, and the only way to reach it is over HTTP with a
   * real row in the real state — which this host cannot run (the recorded db-test credential
   * failure), so CI step 29 is its authority. The unit side is covered by
   * `rfq-insurer-ready.config.spec.ts`, which proves the transition table and the three readers;
   * what it CANNOT prove is that the refusal fires and that marking the request sent lifts it.
   *
   * ## AND IT USES ITS OWN ROW, NOT THE SUITE'S
   *
   * The shared fixture above is deliberately SENT with a send time, because every other test in
   * this file is about the quotation chain and not about this gate. A second row in the READY
   * state is what lets this test assert both directions without making the other tests perform a
   * send they are not about.
   */
  it('refuses a quote from a company the request was never marked sent to, then accepts it once it was', async () => {
    const insurer = await makeInsurer(`Ready To Send Insurer ${Date.now()}`);
    const submission = await prisma.rFQInsurer.create({
      // ⛔ NO status and NO sentAt: the column DEFAULT is what this asserts. A fixture naming
      // READY_TO_SEND explicitly would pass against a database whose default never moved.
      data: { rfqId, insurerId: insurer.id },
    });
    expect(submission.status).toBe('READY_TO_SEND');
    expect(submission.sentAt).toBeNull();

    const refused = await request(app!.getHttpServer())
      .post('/quotations')
      .set(bearer(placementToken))
      .send({ rfqId, insurerId: insurer.id, premium: '1000.000' })
      .expect(422);
    // ⚠️ THE CODE, not the prose. A screen recognising this by its English would silently stop
    // recognising it the day the sentence is reworded — `/settings/email`'s own defect.
    expect((refused.body as { code?: string }).code).toBe(
      'QUOTE_NEEDS_A_SENT_REQUEST',
    );
    // ⛔ And nothing was stored. Without this the test would pass against a service that refused
    // AFTER writing the quotation.
    expect(
      await prisma.quotation.count({
        where: { rfqId, insurerId: insurer.id },
      }),
    ).toBe(0);

    // Module 6: no send to a company the customer has not agreed to, by name.
    await grantInsurerConsent(rfqId, insurer.id);
    // «وضع علامة أُرسل» — one company, no body, and the server stamps the time.
    const marked = await request(app!.getHttpServer())
      .post(`/rfq-insurers/${submission.id}/mark-sent`)
      .set(bearer(placementToken))
      .expect(201);
    expect((marked.body as { status: string }).status).toBe('SENT');
    expect((marked.body as { sentAt: string | null }).sentAt).not.toBeNull();

    // ⛔ AND IT CANNOT BE MARKED TWICE. `WORKFLOW_TRANSITIONS.RFQInsurer` has one edge out of
    // READY_TO_SEND, so the second press is refused by the engine rather than re-stamping a send
    // time that the follow-up clock has already started from.
    await request(app!.getHttpServer())
      .post(`/rfq-insurers/${submission.id}/mark-sent`)
      .set(bearer(placementToken))
      .expect(422);

    // Now the quote lands, which is what makes the refusal above a gate rather than a wall.
    await request(app!.getHttpServer())
      .post('/quotations')
      .set(bearer(placementToken))
      .send({ rfqId, insurerId: insurer.id, premium: '1000.000' })
      .expect(201);

    const after = await prisma.rFQInsurer.findUniqueOrThrow({
      where: { id: submission.id },
    });
    // The capture advances the row to QUOTED, and the send time it was given is UNTOUCHED — that
    // instant is what the insurer-performance response figure measures from.
    expect(after.status).toBe('QUOTED');
    expect(after.sentAt).not.toBeNull();
  });

  it('captures an opening quote then records negotiation rounds as new immutable versions', async () => {
    const captured = await request(app.getHttpServer())
      .post('/quotations')
      .set(bearer(placementToken))
      .send({ rfqId, insurerId, premium: '125000.000', deductible: '1000.000' })
      .expect(201);
    const v1Chain = captured.body as ChainBody;
    expect(v1Chain.versions).toHaveLength(1);
    expect(v1Chain.current.versionNumber).toBe(1);
    const v1Id = v1Chain.current.id;

    // Round 1 — premium down, flood exclusion removed, with a rationale.
    const round1 = await request(app.getHttpServer())
      .post(`/quotations/${v1Id}/revise`)
      .set(bearer(placementToken))
      .send({
        premium: '119000.000',
        deductible: '1000.000',
        negotiationNotes: 'asked for 5% off and the flood exclusion struck',
      })
      .expect(201);
    const r1Chain = round1.body as ChainBody;
    expect(r1Chain.versions).toHaveLength(2);
    expect(r1Chain.current.versionNumber).toBe(2);
    expect(r1Chain.current.negotiationNotes).toBe(
      'asked for 5% off and the flood exclusion struck',
    );
    const v2Id = r1Chain.current.id;

    // The history projection: round 0 opening quote, round 1 with the delta.
    expect(r1Chain.history.map((r) => r.round)).toEqual([0, 1]);
    expect(r1Chain.history[0].premiumDeltaFromPrevious).toBeNull();
    expect(r1Chain.history[1].premiumDeltaFromPrevious).toBe('-6000.000');
    expect(r1Chain.history[1].changedTermFields).toContain('premium');

    // v1 is retained verbatim, no longer current.
    const v1After = r1Chain.versions.find((v) => v.id === v1Id);
    expect(v1After?.isCurrentVersion).toBe(false);

    // Round 2 — a second revise still succeeds off the current head, even
    // though a superseded predecessor (v1) already exists: the trigger only
    // inspects the row being updated.
    const round2 = await request(app.getHttpServer())
      .post(`/quotations/${v2Id}/revise`)
      .set(bearer(placementToken))
      .send({ premium: '121500.000', deductible: '1000.000' })
      .expect(201);
    const r2Chain = round2.body as ChainBody;
    expect(r2Chain.versions).toHaveLength(3);
    expect(r2Chain.current.versionNumber).toBe(3);
    expect(r2Chain.history.map((r) => r.round)).toEqual([0, 1, 2]);
    expect(r2Chain.history[2].premiumDeltaFromPrevious).toBe('2500.000');
    const v3Id = r2Chain.current.id;

    // --- the immutability guarantee: attack the frozen history directly ---
    await expect(
      prisma.$executeRaw`UPDATE "Quotation" SET "premium" = 1 WHERE id = ${v1Id}`,
    ).rejects.toThrow(/superseded|immutable|Part C #15/i);

    // A flip that also rewrites a term is rejected too (the column-freeze guard).
    await expect(
      prisma.$executeRaw`UPDATE "Quotation" SET "isCurrentVersion" = false, "premium" = 1 WHERE id = ${v3Id}`,
    ).rejects.toThrow(/only change isCurrentVersion|Part C #15/i);

    await expect(
      prisma.$executeRaw`DELETE FROM "Quotation" WHERE id = ${v1Id}`,
    ).rejects.toThrow(/never deleted|Part C #15/i);

    await expect(
      prisma.$executeRaw`DELETE FROM "Quotation" WHERE id = ${v3Id}`,
    ).rejects.toThrow(/never deleted|Part C #15/i);

    // Every version survived, premiums unchanged.
    const rows = await prisma.quotation.findMany({
      where: { rfqId, insurerId },
      orderBy: { versionNumber: 'asc' },
      select: {
        id: true,
        versionNumber: true,
        premium: true,
        isCurrentVersion: true,
      },
    });
    expect(rows.map((r) => r.premium.toFixed(3))).toEqual([
      '125000.000',
      '119000.000',
      '121500.000',
    ]);
    expect(rows.map((r) => r.isCurrentVersion)).toEqual([false, false, true]);

    // F8 — the chain must NAME its insurer.
    //
    // `GET /quotations?rfqId=` returned the raw Prisma join, so `insurer.name` was
    // undefined and `QuotationsSection.tsx` rendered a blank insurer on every
    // chain. Nothing caught it: no API test read this field, and the web e2e mocks
    // the endpoint with the flattened shape it wishes for. Asserted on the wire
    // now, so the mock can no longer be the authority.
    const chains = await request(app.getHttpServer())
      .get(`/quotations?rfqId=${rfqId}`)
      .set(bearer(placementToken))
      .expect(200);
    interface Insurer {
      name?: string;
      nameAr?: string | null;
      legalName?: string;
    }
    interface Chain {
      insurerId: string;
      insurer: Insurer;
      current: { insurer: Insurer };
      versions: { insurer: Insurer }[];
    }
    const chainRows = chains.body as Chain[];
    expect(chainRows.length).toBeGreaterThan(0);
    for (const chain of chainRows) {
      expect(
        chain.insurer.name,
        'a quotation chain must name the insurer that quoted',
      ).toBeTruthy();

      /*
       * 🔴 THE FULL WALK §A ITEM 6 — AND THE VERSIONS MUST NAME IT TOO, WHICH THE ASSERTION
       * ABOVE COULD NOT SEE.
       *
       * The chain's own `insurer` was flattened in message 45 §2. `current` and `versions[]` were
       * not — they went out as the raw Prisma join, carrying `legalName` and no `name`. So
       * `RecommendationSection.tsx`'s picker, which reads `chain.current.insurer`, printed
       * «— JOD 1,100.000 · 15% عمولة» with no insurer for months, with this very test green.
       *
       * ⛔ BOTH DIRECTIONS. The presence of `name` is asserted AND the absence of `legalName`,
       * because a spread that flattened on top of the raw row would satisfy the first half while
       * still shipping the office's internal column names to every caller.
       */
      expect(
        chain.current.insurer.name,
        'the CURRENT version must name its insurer — the recommendation picker reads this field',
      ).toBeTruthy();
      expect(
        chain.current.insurer.legalName,
        'the current version still carries the raw Prisma join; it must be flattened through insurerIdentity()',
      ).toBeUndefined();
      expect(chain.versions.length).toBeGreaterThan(0);
      for (const version of chain.versions) {
        expect(version.insurer.name).toBeTruthy();
        expect(version.insurer.legalName).toBeUndefined();
      }
    }

    /*
     * ⚠️ AND BY `?opportunityId=`, WHICH IS THE CALL THE PICKER ACTUALLY MAKES. The assertions
     * above run over `?rfqId=`, the only branch this file ever exercised — and
     * `listQuotationsForOpportunity` is what `RecommendationSection.tsx` calls. The two branches
     * are different repository methods, so proving one says nothing about the other.
     */
    const opportunityChains = await request(app.getHttpServer())
      .get(`/quotations?opportunityId=${opportunityId}`)
      .set(bearer(placementToken))
      .expect(200);
    const opportunityRows = opportunityChains.body as Chain[];
    expect(
      opportunityRows.length,
      'the opportunity branch returned nothing, so the assertions below are vacuous',
    ).toBeGreaterThan(0);
    for (const chain of opportunityRows) {
      expect(chain.insurer.name).toBeTruthy();
      expect(chain.current.insurer.name).toBeTruthy();
      expect(chain.current.insurer.legalName).toBeUndefined();
    }
  });

  it('rejects revising a superseded version (422) — the chain only grows from its head', async () => {
    const list = await request(app.getHttpServer())
      .get(`/quotations?rfqId=${rfqId}`)
      .set(bearer(placementToken))
      .expect(200);
    /*
     * 🔴 BY ITS INSURER, NEVER BY POSITION — and the position is why `main` went red on
     * `3f23908b` with every PR run before it green.
     *
     * This read was `const [chain] = list.body`, which assumed the RFQ carried exactly one
     * chain. It carried one until message 64 §1.2 added the «جاهز للإرسال» test above, which
     * shortlists a SECOND insurer on the same `rfqId` and captures a ONE-VERSION quote for it.
     * From then on this list had two members in an order nobody specifies, and `[0]` was a
     * coin toss between the revised chain and a chain with no superseded version at all — so
     * the failure reads «expected undefined to be defined» and names nothing about the rule
     * under test.
     *
     * ⚠️ It is the recorded db-test lesson one level over: never a figure or a row taken from
     *   a population this file does not fully control. The chain is addressed by the
     *   `insurerId` the revisions were performed against.
     */
    const chains = list.body as ChainBody[];
    const chain = chains.find((c) => c.insurerId === insurerId);
    expect(
      chain,
      "the revised chain is absent from its own RFQ's list — the assertions below would be vacuous",
    ).toBeDefined();
    const supersededId = chain!.versions.find((v) => !v.isCurrentVersion)?.id;
    expect(
      supersededId,
      'the revised chain carries no superseded version, so there is nothing to refuse a revision of',
    ).toBeDefined();

    await request(app.getHttpServer())
      .post(`/quotations/${supersededId}/revise`)
      .set(bearer(placementToken))
      .send({ premium: '100000.000' })
      .expect(422);
  });
});
