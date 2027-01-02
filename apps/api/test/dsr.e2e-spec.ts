import { afterAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { ensureRole, prisma, rawPrisma } from './tenant-prisma';
import { type RoleName } from '@ibms/db';
import { createTestApp } from './utils/test-app';
import { freshTotp } from './utils/totp';
import { jordanDay } from './utils/transfer';

/*
 * The transcribed request, shared by every create below.
 *
 * `requestText` and `intakeChannel` are REQUIRED by `CreateDsrDto` since 2026-10-28, and
 * completing EVERY body here is not bookkeeping: three of these creates expect a 422, a 404
 * and a 403, and an incomplete body turns each into a 400 — so the test would still pass and
 * would be proving the DTO rather than the owner rule, the unknown customer or the missing
 * permission it was written for.
 */
/** How he was identified. */
const SEEN = { verificationMeans: 'His identity card was seen.' };
const told = () => ({ noticeSentOn: jordanDay(), noticeChannel: 'POST' });
const REQUEST_TEXT = 'A copy of everything you hold about me.';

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
interface DsrBody {
  id: string;
  customerId: string | null;
  insuredPersonId: string | null;
  type: string;
  requestText: string | null;
  intakeChannel: string | null;
  status: string;
  receivedAt: string;
  identityVerifiedAt: string | null;
  slaDueAt: string;
  accessExtensionAppliedAt: string | null;
  extensionReason: string | null;
  retentionScheduleReference: string | null;
  partialFulfilmentJustification: string | null;
  closedAt: string | null;
  dpoHandlerUserId: string | null;
  processedByUserId: string | null;
  closedByUserId: string | null;
  rejectionReason: string | null;
  noOpenRetentionHoldConfirmedAt: string | null;
  isOverdue: boolean;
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
    .send({ fullName: 'DSR E2E User', email, password: PASSWORD })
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
 * The mark the erasure function leaves on a customer. Written past the triggers because this file is
 * about the request; the erasure itself is `module-11-erasure.e2e-spec.ts`.
 */
async function markErased(customerId: string): Promise<void> {
  await rawPrisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SET LOCAL session_replication_role = replica');
    await tx.$executeRawUnsafe(
      'UPDATE "Customer" SET "identityErasedAt" = now() WHERE "id" = $1',
      customerId,
    );
  });
}

describe('Data Subject Request Management (e2e) — backlog Part D, Process #52 / M04', () => {
  afterAll(async () => {
    if (sharedApp) await sharedApp.close();
    sharedApp = undefined;
  });

  /*
   * THE TWO INTAKE FIELDS ARE REQUIRED, AND THE DTO IS THE ONLY THING THAT ENFORCES THEM.
   *
   * The columns are NULLABLE — the requests that predate them are not backfilled, because
   * inventing what a data subject asked for is the one thing this record must never contain, and a
   * `NOT VALID` CHECK fires on UPDATE so it would refuse the CLOSURE of those requests (measured:
   * 18 on db-test, 14 of them OPEN). Migration `20261214100000` asserts the absence of both.
   *
   * ITS OWN TEST, NOT A BLOCK INSIDE THE LIFECYCLE WALK — and that is a correction from running
   * the plants. With all three refusals inside the walk, each plant killed the SAME test with the
   * same `expected 400, got 201`: the first failing assertion stops the block, so the other two
   * were never reached and the message named no field. One-at-a-time is pointless if the failure
   * cannot say WHICH, so the status is asserted with the field in its own message and the blank
   * case stands apart — a blank is a different failure from an omission.
   */
  it('refuses an intake with no request text, and one with no channel, separately', async () => {
    const app = await boot();
    const sales = await makeUser(
      app,
      'dsr-req-floor',
      'SALES_RELATIONSHIP_OFFICER',
    );
    const customer = await prisma.customer.create({
      data: {
        customerType: 'INDIVIDUAL',
        legalName: `DSR E2E ${Math.random().toString(36).slice(2, 8)}`,
        ownerUserId: sales.userId,
      },
    });

    for (const [body, missing] of [
      [
        {
          customerId: customer.id,
          type: 'ACCESS',
          intakeChannel: 'WEBSITE_FORM',
        },
        'requestText',
      ],
      [
        { customerId: customer.id, type: 'ACCESS', requestText: REQUEST_TEXT },
        'intakeChannel',
      ],
    ] as const) {
      const refused = await request(app.getHttpServer())
        .post('/dsr')
        .set(bearer(sales.accessToken))
        .send(body);
      expect(
        refused.status,
        `omitting ${missing} must be refused — the DTO is the only guard, because the column is nullable for the requests that predate it`,
      ).toBe(400);
      expect(JSON.stringify(refused.body)).toContain(missing);
    }
  }, 300_000);

  /*
   * A BLANK REQUEST IS NOT A SHORT ONE — and this was a real defect my own test caught.
   *
   * The trim used to live in the SERVICE, after validation, so `@Length(3, …)` counted three
   * SPACES as length 3, the body passed, and the trim then stored an EMPTY request. The transform
   * is on the DTO now, BEFORE the length check — which is what `trimIfString`'s own comment says
   * it is for — and the service does not trim at all, because two places that trim are two
   * answers about what was stored.
   */
  it('refuses a request of nothing but whitespace', async () => {
    const app = await boot();
    const sales = await makeUser(
      app,
      'dsr-req-blank',
      'SALES_RELATIONSHIP_OFFICER',
    );
    const customer = await prisma.customer.create({
      data: {
        customerType: 'INDIVIDUAL',
        legalName: `DSR E2E ${Math.random().toString(36).slice(2, 8)}`,
        ownerUserId: sales.userId,
      },
    });
    await request(app.getHttpServer())
      .post('/dsr')
      .set(bearer(sales.accessToken))
      .send({
        customerId: customer.id,
        type: 'ACCESS',
        requestText: '   ',
        intakeChannel: 'WEBSITE_FORM',
      })
      .expect(400);
  }, 300_000);

  it('walks an ACCESS request through the full lifecycle with the extension, SLA timers, and mandatory DPO sign-off', async () => {
    const app = await boot();
    const sales = await makeUser(
      app,
      'dsr-sales',
      'SALES_RELATIONSHIP_OFFICER',
    );
    const dpo1 = await makeUser(app, 'dsr-dpo1', 'DATA_PROTECTION_OFFICER');
    const dpo2 = await makeUser(app, 'dsr-dpo2', 'DATA_PROTECTION_OFFICER');

    const customer = await prisma.customer.create({
      data: {
        customerType: 'INDIVIDUAL',
        legalName: `DSR E2E ${Math.random().toString(36).slice(2, 8)}`,
        ownerUserId: sales.userId,
      },
    });

    // exactly one of customerId / insuredPersonId — both, or neither, is 422
    await request(app.getHttpServer())
      .post('/dsr')
      .set(bearer(sales.accessToken))
      .send({
        type: 'ACCESS',
        requestText: REQUEST_TEXT,
        intakeChannel: 'WEBSITE_FORM',
      })
      .expect(422);

    // unknown customer -> 404
    await request(app.getHttpServer())
      .post('/dsr')
      .set(bearer(sales.accessToken))
      .send({
        customerId: '11111111-1111-4111-8111-111111111111',
        type: 'ACCESS',
        requestText: REQUEST_TEXT,
        intakeChannel: 'WEBSITE_FORM',
      })
      .expect(404);

    // a role without dsr.log cannot create
    const outsider = await makeUser(
      app,
      'dsr-outsider',
      'PLACEMENT_TECHNICAL_OFFICER',
    );
    await request(app.getHttpServer())
      .post('/dsr')
      .set(bearer(outsider.accessToken))
      .send({
        customerId: customer.id,
        type: 'ACCESS',
        requestText: REQUEST_TEXT,
        intakeChannel: 'WEBSITE_FORM',
      })
      .expect(403);

    // create — logged the same business day (receivedAt is stamped, not
    // caller-suppliable); SLA due date computed for ACCESS (15 business days)
    const created = await request(app.getHttpServer())
      .post('/dsr')
      .set(bearer(sales.accessToken))
      .send({
        customerId: customer.id,
        type: 'ACCESS',
        requestText: REQUEST_TEXT,
        intakeChannel: 'WEBSITE_FORM',
      })
      .expect(201);
    const dsr = created.body as DsrBody;
    expect(dsr.status).toBe('RECEIVED');
    expect(dsr.slaDueAt).not.toBeNull();
    expect(dsr.identityVerifiedAt).toBeNull();

    /*
     * WHAT WAS ASKED FOR, AND HOW IT ARRIVED — on the RESPONSE BODY, which is the layer no type
     * can reach: `apps/web/lib/pdpl/dsr-api.ts` declares its own copy of this shape over HTTP.
     *
     * The request text is asserted as the TRIMMED words rather than merely present, because the
     * service trims and a reader of this log needs the person's words and not their whitespace.
     */
    expect(dsr.requestText).toBe(REQUEST_TEXT);
    expect(dsr.intakeChannel).toBe('WEBSITE_FORM');

    // the generic SlaTimer rows exist — TWO stages for the DSR workflows
    // (DPO at T-3 business days, General Manager at the due date itself)
    const timers = await prisma.slaTimer.findMany({
      where: { entityType: 'DataSubjectRequest', entityId: dsr.id },
    });
    expect(timers).toHaveLength(2);
    expect(timers.map((t) => t.escalatedTo).sort()).toEqual(
      ['DATA_PROTECTION_OFFICER', 'GENERAL_MANAGER'].sort(),
    );

    // a non-DPO (dsr.handle) actor cannot work it
    await request(app.getHttpServer())
      .post(`/dsr/${dsr.id}/verify-identity`)
      .set(bearer(sales.accessToken))
      .expect(403);

    // start before verify-identity -> 422 (engine enforces the order)
    await request(app.getHttpServer())
      .post(`/dsr/${dsr.id}/start`)
      .set(bearer(dpo1.accessToken))
      .expect(422);

    // verify-identity, then start
    const verified = await request(app.getHttpServer())
      .post(`/dsr/${dsr.id}/verify-identity`)
      .set(bearer(dpo1.accessToken))
      .send(SEEN)
      .expect(201);
    expect((verified.body as DsrBody).status).toBe('IDENTITY_VERIFIED');
    expect((verified.body as DsrBody).identityVerifiedAt).not.toBeNull();

    const started = await request(app.getHttpServer())
      .post(`/dsr/${dsr.id}/start`)
      .set(bearer(dpo1.accessToken))
      .expect(201);
    expect((started.body as DsrBody).status).toBe('IN_PROGRESS');

    // GET :id — exercises the per-read audit row (DSR reads are audited,
    // unlike the Confidential-tier #33/#34/#41/#44/#45/#46/#51 no-audit
    // precedent — see dsr.service.ts's own header comment)
    const got = await request(app.getHttpServer())
      .get(`/dsr/${dsr.id}`)
      .set(bearer(dpo1.accessToken))
      .expect(200);
    expect((got.body as DsrBody).id).toBe(dsr.id);

    // assign the DPO handler
    const assigned = await request(app.getHttpServer())
      .post(`/dsr/${dsr.id}/assign`)
      .set(bearer(dpo1.accessToken))
      .send({ dpoHandlerUserId: dpo1.userId })
      .expect(201);
    expect((assigned.body as DsrBody).dpoHandlerUserId).toBe(dpo1.userId);

    // apply the ACCESS-only +15 business-day extension
    const extended = await request(app.getHttpServer())
      .post(`/dsr/${dsr.id}/apply-extension`)
      .set(bearer(dpo1.accessToken))
      .send({
        reason: 'Complex request spanning multiple systems.',
        ...told(),
      })
      .expect(201);
    const extendedBody = extended.body as DsrBody;
    expect(extendedBody.accessExtensionAppliedAt).not.toBeNull();
    expect(new Date(extendedBody.slaDueAt).getTime()).toBeGreaterThan(
      new Date(dsr.slaDueAt).getTime(),
    );

    // review-fix regression: the SLA re-basing (start-the-new-pair, THEN
    // resolve-the-old-pair, gated on a createdBefore cutoff so resolve()'s
    // own startsWith match can't also catch the rows startTimer() just
    // created) must leave the entity with exactly 2 OPEN timers — never 0
    // (a silent coverage gap) and never 4 (both old and new left open).
    const timersAfterExtension = await prisma.slaTimer.findMany({
      where: { entityType: 'DataSubjectRequest', entityId: dsr.id },
    });
    expect(timersAfterExtension).toHaveLength(4); // 2 resolved (old) + 2 open (new)
    expect(
      timersAfterExtension.filter((t) => t.resolvedAt === null),
    ).toHaveLength(2);
    expect(
      timersAfterExtension.filter((t) => t.resolvedAt !== null),
    ).toHaveLength(2);

    // the extension is write-once
    await request(app.getHttpServer())
      .post(`/dsr/${dsr.id}/apply-extension`)
      .set(bearer(dpo1.accessToken))
      .send({ reason: 'trying again', ...told() })
      .expect(422);

    // fulfil (ACCESS — no confirmation flag required)
    const fulfilled = await request(app.getHttpServer())
      .post(`/dsr/${dsr.id}/fulfil`)
      .set(bearer(dpo1.accessToken))
      // Owner decision 242/7: his copy was not downloaded here, so how it reached him is written.
      .send({
        reason: 'Answered in writing.',
        copyHandedOverNote: 'Handed to him on paper, in person.',
      })
      .expect(201);
    expect((fulfilled.body as DsrBody).status).toBe('FULFILLED');
    expect((fulfilled.body as DsrBody).processedByUserId).toBe(dpo1.userId);

    await request(app.getHttpServer())
      .post(`/dsr/${dsr.id}/answer`)
      .set(bearer(dpo1.accessToken))
      .send({ answeredOn: jordanDay(), answeredChannel: 'POST' })
      .expect(201);

    // close by the SAME DPO officer who processed it -> 403 (mandatory sign-off)
    await request(app.getHttpServer())
      .post(`/dsr/${dsr.id}/close`)
      .set(bearer(dpo1.accessToken))
      .expect(403);

    // a role without dsr.close cannot close either
    await request(app.getHttpServer())
      .post(`/dsr/${dsr.id}/close`)
      .set(bearer(sales.accessToken))
      .expect(403);

    // close by a DIFFERENT DPO officer succeeds
    const closed = await request(app.getHttpServer())
      .post(`/dsr/${dsr.id}/close`)
      .set(bearer(dpo2.accessToken))
      .expect(201);
    const closedBody = closed.body as DsrBody;
    expect(closedBody.status).toBe('CLOSED');
    expect(closedBody.closedByUserId).toBe(dpo2.userId);
    expect(closedBody.closedAt).not.toBeNull();

    // idempotent re-close
    await request(app.getHttpServer())
      .post(`/dsr/${dsr.id}/close`)
      .set(bearer(dpo2.accessToken))
      .expect(201);

    // audit: CREATE + several UPDATEs + READ rows, all present
    const audit = await prisma.auditLogEntry.findMany({
      where: { entityType: 'DataSubjectRequest', entityId: dsr.id },
    });
    const actions = audit.map((a) => a.action);
    expect(actions).toContain('CREATE');
    expect(actions).toContain('UPDATE');
    expect(actions).toContain('READ');
  });

  it('a DELETION request must confirm no open retention hold before it can be FULFILLED (or use partially-fulfil instead)', async () => {
    const app = await boot();
    const sales = await makeUser(
      app,
      'dsr-del-sales',
      'SALES_RELATIONSHIP_OFFICER',
    );
    const dpo = await makeUser(app, 'dsr-del-dpo', 'DATA_PROTECTION_OFFICER');

    const customer = await prisma.customer.create({
      data: {
        customerType: 'INDIVIDUAL',
        legalName: `DSR Deletion E2E ${Math.random().toString(36).slice(2, 8)}`,
        ownerUserId: sales.userId,
      },
    });

    // Case 1: DELETION fulfilled with no retention hold — requires the
    // explicit confirmation flag.
    const del1 = (
      await request(app.getHttpServer())
        .post('/dsr')
        .set(bearer(sales.accessToken))
        .send({
          customerId: customer.id,
          type: 'DELETION',
          requestText: REQUEST_TEXT,
          intakeChannel: 'WEBSITE_FORM',
        })
        .expect(201)
    ).body as DsrBody;
    await request(app.getHttpServer())
      .post(`/dsr/${del1.id}/verify-identity`)
      .set(bearer(dpo.accessToken))
      .send(SEEN)
      .expect(201);
    await request(app.getHttpServer())
      .post(`/dsr/${del1.id}/start`)
      .set(bearer(dpo.accessToken))
      .expect(201);

    // fulfil with no confirmation -> 422
    await request(app.getHttpServer())
      .post(`/dsr/${del1.id}/fulfil`)
      .set(bearer(dpo.accessToken))
      .send({ reason: 'Answered in writing.' })
      .expect(422);

    // the +15 extension is ACCESS-only — DELETION cannot use it
    await request(app.getHttpServer())
      .post(`/dsr/${del1.id}/apply-extension`)
      .set(bearer(dpo.accessToken))
      .send({ reason: 'trying anyway', ...told() })
      .expect(422);

    // Module 11: his file is still here, so the request is not «done» on a word alone.
    const standing = await request(app.getHttpServer())
      .post(`/dsr/${del1.id}/fulfil`)
      .set(bearer(dpo.accessToken))
      .send({
        confirmNoOpenRetentionHold: true,
        reason: 'Answered in writing.',
      })
      .expect(422);
    expect((standing.body as { code: string }).code).toBe(
      'DSR_ERASURE_NOT_DONE_YET',
    );
    await markErased(customer.id);

    const fulfilled1 = await request(app.getHttpServer())
      .post(`/dsr/${del1.id}/fulfil`)
      .set(bearer(dpo.accessToken))
      .send({
        confirmNoOpenRetentionHold: true,
        reason: 'Answered in writing.',
      })
      .expect(201);
    expect((fulfilled1.body as DsrBody).status).toBe('FULFILLED');
    // review-fix regression: the attestation must be persisted, not just
    // checked in-memory and discarded.
    expect(
      (fulfilled1.body as DsrBody).noOpenRetentionHoldConfirmedAt,
    ).not.toBeNull();

    // Nothing more is asked about a man whose identity was erased.
    const again = await request(app.getHttpServer())
      .post('/dsr')
      .set(bearer(sales.accessToken))
      .send({
        customerId: customer.id,
        type: 'DELETION',
        requestText: REQUEST_TEXT,
        intakeChannel: 'WEBSITE_FORM',
      })
      .expect(409);
    expect((again.body as { code: string }).code).toBe(
      'CUSTOMER_IDENTITY_ERASED',
    );
    const kept = await prisma.customer.create({
      data: {
        customerType: 'INDIVIDUAL',
        legalName: `DSR Kept E2E ${Math.random().toString(36).slice(2, 8)}`,
        ownerUserId: sales.userId,
      },
    });

    // Case 2: DELETION with an open retention hold — partially-fulfil
    const del2 = (
      await request(app.getHttpServer())
        .post('/dsr')
        .set(bearer(sales.accessToken))
        .send({
          customerId: kept.id,
          type: 'DELETION',
          requestText: REQUEST_TEXT,
          intakeChannel: 'WEBSITE_FORM',
        })
        .expect(201)
    ).body as DsrBody;
    await request(app.getHttpServer())
      .post(`/dsr/${del2.id}/verify-identity`)
      .set(bearer(dpo.accessToken))
      .send(SEEN)
      .expect(201);
    await request(app.getHttpServer())
      .post(`/dsr/${del2.id}/start`)
      .set(bearer(dpo.accessToken))
      .expect(201);

    const partial = await request(app.getHttpServer())
      .post(`/dsr/${del2.id}/partially-fulfil`)
      .set(bearer(dpo.accessToken))
      .send({
        retentionScheduleReference: 'RSI-2026-CLAIMS-7YR',
        partialFulfilmentJustification:
          '7-year statutory claims-file retention period has not elapsed.',
      })
      .expect(201);
    const partialBody = partial.body as DsrBody;
    expect(partialBody.status).toBe('PARTIALLY_FULFILLED');
    expect(partialBody.retentionScheduleReference).toBe('RSI-2026-CLAIMS-7YR');

    await request(app.getHttpServer())
      .post(`/dsr/${del2.id}/answer`)
      .set(bearer(dpo.accessToken))
      .send({ answeredOn: jordanDay(), answeredChannel: 'POST' })
      .expect(201);

    // this DSR can never be closed as if it were fully fulfilled — its
    // status is, and stays, PARTIALLY_FULFILLED right up to closure; the
    // mandatory sign-off still blocks the same DPO who processed it from
    // also being the one who closes it
    await request(app.getHttpServer())
      .post(`/dsr/${del2.id}/close`)
      .set(bearer(dpo.accessToken))
      .expect(403);
  });

  it('an active Legal Hold naming the same data subject blocks FULFILLED outright — the attestation cannot override a real, live hold', async () => {
    const app = await boot();
    const sales = await makeUser(
      app,
      'dsr-hold-sales',
      'SALES_RELATIONSHIP_OFFICER',
    );
    const dpo = await makeUser(app, 'dsr-hold-dpo', 'DATA_PROTECTION_OFFICER');

    const customer = await prisma.customer.create({
      data: {
        customerType: 'INDIVIDUAL',
        legalName: `DSR Legal Hold E2E ${Math.random().toString(36).slice(2, 8)}`,
        ownerUserId: sales.userId,
      },
    });

    const del = (
      await request(app.getHttpServer())
        .post('/dsr')
        .set(bearer(sales.accessToken))
        .send({
          customerId: customer.id,
          type: 'DELETION',
          requestText: REQUEST_TEXT,
          intakeChannel: 'WEBSITE_FORM',
        })
        .expect(201)
    ).body as DsrBody;
    await request(app.getHttpServer())
      .post(`/dsr/${del.id}/verify-identity`)
      .set(bearer(dpo.accessToken))
      .send(SEEN)
      .expect(201);
    await request(app.getHttpServer())
      .post(`/dsr/${del.id}/start`)
      .set(bearer(dpo.accessToken))
      .expect(201);

    const hold = (
      await request(app.getHttpServer())
        .post('/legal-holds')
        .set(bearer(dpo.accessToken))
        .send({
          scope: `Litigation hold on customer ${customer.id}`,
          reason: 'Active litigation pending discovery.',
          customerId: customer.id,
        })
        .expect(201)
    ).body as { id: string };

    // The staff attestation alone is no longer sufficient — the live hold
    // check runs first and blocks it, even with the checkbox ticked.
    const blocked = await request(app.getHttpServer())
      .post(`/dsr/${del.id}/fulfil`)
      .set(bearer(dpo.accessToken))
      .send({
        confirmNoOpenRetentionHold: true,
        reason: 'Answered in writing.',
      })
      .expect(422);
    expect((blocked.body as { message: string }).message).toContain(
      'active Legal Hold',
    );

    // partially-fulfil remains available regardless of the hold
    const partial = await request(app.getHttpServer())
      .post(`/dsr/${del.id}/partially-fulfil`)
      .set(bearer(dpo.accessToken))
      .send({
        // Deliberately the RAW uuid, and load-bearing as such.
        // `retentionScheduleReference` is guarded by NO_FULL_ACCOUNT_NUMBER,
        // and under the old 9+-digit rule this line failed about one run in 32
        // — 3.11% of v4 uuids contain a run of 9+ digits — which is very
        // likely the "non-reproducing dsr failure" the workspace history
        // records more than once. The guard now exempts canonical uuids, so
        // this is deterministic; keeping a real id here is what proves that
        // exemption end to end, through the DTO, rather than only in a unit
        // test of the regex.
        retentionScheduleReference: hold.id,
        partialFulfilmentJustification: 'Active Legal Hold on this file.',
      })
      .expect(201);
    expect((partial.body as DsrBody).status).toBe('PARTIALLY_FULFILLED');

    // Once released, a fresh DELETION request for the same customer can
    // fulfil normally — the check is live, not cached from the earlier call.
    await request(app.getHttpServer())
      .post(`/legal-holds/${hold.id}/release`)
      .set(bearer(dpo.accessToken))
      .expect(201);

    const del2 = (
      await request(app.getHttpServer())
        .post('/dsr')
        .set(bearer(sales.accessToken))
        .send({
          customerId: customer.id,
          type: 'DELETION',
          requestText: REQUEST_TEXT,
          intakeChannel: 'WEBSITE_FORM',
        })
        .expect(201)
    ).body as DsrBody;
    await request(app.getHttpServer())
      .post(`/dsr/${del2.id}/verify-identity`)
      .set(bearer(dpo.accessToken))
      .send(SEEN)
      .expect(201);
    await request(app.getHttpServer())
      .post(`/dsr/${del2.id}/start`)
      .set(bearer(dpo.accessToken))
      .expect(201);
    // Module 11: his file is still here, so the request is not «done» on a word alone.
    const standing = await request(app.getHttpServer())
      .post(`/dsr/${del2.id}/fulfil`)
      .set(bearer(dpo.accessToken))
      .send({
        confirmNoOpenRetentionHold: true,
        reason: 'Answered in writing.',
      })
      .expect(422);
    expect((standing.body as { code: string }).code).toBe(
      'DSR_ERASURE_NOT_DONE_YET',
    );
    await markErased(customer.id);

    const fulfilled = await request(app.getHttpServer())
      .post(`/dsr/${del2.id}/fulfil`)
      .set(bearer(dpo.accessToken))
      .send({
        confirmNoOpenRetentionHold: true,
        reason: 'Answered in writing.',
      })
      .expect(201);
    expect((fulfilled.body as DsrBody).status).toBe('FULFILLED');
  });

  it('rejects a request (from RECEIVED, before identity is even verified) with a mandatory reason, and lists/filters book-wide', async () => {
    const app = await boot();
    const sales = await makeUser(
      app,
      'dsr-rej-sales',
      'SALES_RELATIONSHIP_OFFICER',
    );
    const dpo = await makeUser(app, 'dsr-rej-dpo', 'DATA_PROTECTION_OFFICER');
    const dpo2 = await makeUser(app, 'dsr-rej-dpo2', 'DATA_PROTECTION_OFFICER');

    const customer = await prisma.customer.create({
      data: {
        customerType: 'INDIVIDUAL',
        legalName: `DSR Reject E2E ${Math.random().toString(36).slice(2, 8)}`,
        ownerUserId: sales.userId,
      },
    });

    const correction = (
      await request(app.getHttpServer())
        .post('/dsr')
        .set(bearer(sales.accessToken))
        .send({
          customerId: customer.id,
          type: 'CORRECTION',
          requestText: REQUEST_TEXT,
          intakeChannel: 'WEBSITE_FORM',
        })
        .expect(201)
    ).body as DsrBody;

    // NO FALSE CLOSURE, end to end against the real database. The owner's requirement 4.
    //
    // A CORRECTION request could be marked FULFILLED on the DPO's word alone, with nothing able to verify
    // the data changed — and until this week nothing COULD change it (IMPROVEMENTS § 3.14). Proven here
    // rather than only in the unit spec because the gate is one query against a real table, and a unit
    // mock of that query would be asserting the mock.
    // Its OWN customer, deliberately. The list assertion further down counts this test's requests for
    // `customer` and expects exactly one; adding a second request there would have made a correct
    // assertion fail, and weakening it to accommodate a new fixture is how a count stops meaning
    // anything. (It did fail, once, which is how this comment came to be here.)
    const gatedCustomer = await prisma.customer.create({
      data: {
        customerType: 'INDIVIDUAL',
        legalName: `DSR Correction Gate E2E ${Math.random().toString(36).slice(2, 8)}`,
        ownerUserId: sales.userId,
      },
    });
    const gated = (
      await request(app.getHttpServer())
        .post('/dsr')
        .set(bearer(sales.accessToken))
        .send({
          customerId: gatedCustomer.id,
          type: 'CORRECTION',
          requestText: REQUEST_TEXT,
          intakeChannel: 'WEBSITE_FORM',
        })
        .expect(201)
    ).body as DsrBody;
    await request(app.getHttpServer())
      .post(`/dsr/${gated.id}/verify-identity`)
      .set(bearer(dpo.accessToken))
      .send(SEEN)
      .expect(201);
    await request(app.getHttpServer())
      .post(`/dsr/${gated.id}/start`)
      .set(bearer(dpo.accessToken))
      .expect(201);

    // Nothing has been corrected against it: refused.
    await request(app.getHttpServer())
      .post(`/dsr/${gated.id}/fulfil`)
      .set(bearer(dpo.accessToken))
      .send({ reason: 'Answered in writing.' })
      .expect(422);

    // Correct the customer's phone, naming this request. `PATCH /customers/:id` records the correction
    // with the request's id, which is the only link the gate can read — an audit row is not queryable as
    // "was this request answered".
    await request(app.getHttpServer())
      .patch(`/customers/${gatedCustomer.id}`)
      .set(bearer(sales.accessToken))
      .send({
        contactPhone: '+962-7-9444-4444',
        reason: 'Data subject asked for the number on file to be corrected.',
        answersRequestType: 'dsr',
        answersRequestId: gated.id,
      })
      .expect(200);

    // Now it closes.
    const nowFulfilled = await request(app.getHttpServer())
      .post(`/dsr/${gated.id}/fulfil`)
      .set(bearer(dpo.accessToken))
      .send({ reason: 'Answered in writing.' })
      .expect(201);
    expect((nowFulfilled.body as DsrBody).status).toBe('FULFILLED');

    // reject straight from RECEIVED — legal per WORKFLOW_TRANSITIONS
    const rejected = await request(app.getHttpServer())
      .post(`/dsr/${correction.id}/reject`)
      .set(bearer(dpo.accessToken))
      .send({
        reason: 'Requester could not be identified as the data subject.',
      })
      .expect(201);
    const rejectedBody = rejected.body as DsrBody;
    expect(rejectedBody.status).toBe('REJECTED');
    expect(rejectedBody.rejectionReason).toBe(
      'Requester could not be identified as the data subject.',
    );

    await request(app.getHttpServer())
      .post(`/dsr/${correction.id}/answer`)
      .set(bearer(dpo.accessToken))
      .send({ answeredOn: jordanDay(), answeredChannel: 'POST' })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/dsr/${correction.id}/close`)
      .set(bearer(dpo2.accessToken))
      .expect(201);

    // list filters: this customer's book, scoped by this test's own ids
    // (db-test is cumulative across specs — never assume a clean slate)
    const byCustomer = await request(app.getHttpServer())
      .get(`/dsr?customerId=${customer.id}`)
      .set(bearer(dpo.accessToken))
      .expect(200);
    expect((byCustomer.body as DsrBody[]).map((d) => d.id)).toEqual([
      correction.id,
    ]);

    const byType = await request(app.getHttpServer())
      .get(`/dsr?customerId=${customer.id}&type=CORRECTION`)
      .set(bearer(dpo.accessToken))
      .expect(200);
    expect((byType.body as DsrBody[]).map((d) => d.id)).toEqual([
      correction.id,
    ]);

    const byWrongType = await request(app.getHttpServer())
      .get(`/dsr?customerId=${customer.id}&type=OBJECTION`)
      .set(bearer(dpo.accessToken))
      .expect(200);
    expect(byWrongType.body as DsrBody[]).toEqual([]);
  });

  it("lets the DPO stop and restart a request's clock, and refuses a Sales Officer", async () => {
    /*
     * IMPROVEMENTS § 1.61, and the crux is the GATE rather than the button.
     *
     * `sla.timer.pause` is held by the Manager, Compliance and the DPO — and the DPO does
     * NOT hold `sla-dashboard.view`, so the capability was unreachable for the one role
     * whose own statutory clocks are the likeliest thing anybody would legitimately pause.
     * The owner's decision moved the control to the request. This proves a real DPO token
     * can reach it, which no screen test can: a Playwright mock cannot refuse you.
     *
     * Gated on `sla.timer.pause`, deliberately NOT on `dsr.handle` — stopping a compliance
     * clock is the same act here as anywhere else, and a route that let anyone who can
     * handle a request also stop its clock would quietly widen who may pause a statutory
     * deadline.
     */
    const app = await boot();
    const dpo = await makeUser(app, 'dsr-clock-dpo', 'DATA_PROTECTION_OFFICER');
    const sales = await makeUser(
      app,
      'dsr-clock-sales',
      'SALES_RELATIONSHIP_OFFICER',
    );
    const customer = await prisma.customer.create({
      data: {
        customerType: 'INDIVIDUAL',
        legalName: `DSR Clock ${Math.random().toString(36).slice(2, 8)}`,
        ownerUserId: dpo.userId,
      },
    });

    const created = await request(app.getHttpServer())
      .post('/dsr')
      .set(bearer(dpo.accessToken))
      .send({
        customerId: customer.id,
        type: 'ACCESS',
        requestText: REQUEST_TEXT,
        intakeChannel: 'WEBSITE_FORM',
      })
      .expect(201);
    const dsrId = (created.body as { id: string }).id;

    // A Sales Officer holds neither `sla.timer.pause` nor `dsr.handle`.
    await request(app.getHttpServer())
      .post(`/dsr/${dsrId}/sla/pause`)
      .set(bearer(sales.accessToken))
      .send({ reason: 'Trying to stop a clock I may not stop' })
      .expect(403);

    // The floor is server-side: nine characters, not zero, so the assertion cannot pass
    // against a non-empty check.
    await request(app.getHttpServer())
      .post(`/dsr/${dsrId}/sla/pause`)
      .set(bearer(dpo.accessToken))
      .send({ reason: 'Nine char' })
      .expect(400);

    const REASON =
      'Waiting for the identity documents the subject was asked for';
    const paused = await request(app.getHttpServer())
      .post(`/dsr/${dsrId}/sla/pause`)
      .set(bearer(dpo.accessToken))
      .send({ reason: REASON })
      .expect(201);
    const pausedBody = paused.body as {
      paused: number;
      alreadyPaused: number;
      open: number;
    };
    // EVERY open clock on the request, not one — a request carries several timers, and
    // pausing one looks exactly like a control that worked while it still escalates.
    expect(pausedBody.open).toBeGreaterThan(0);
    expect(pausedBody.paused).toBe(pausedBody.open);

    // The detail read reports it, which is what the screen offers the control from.
    const detail = await request(app.getHttpServer())
      .get(`/dsr/${dsrId}`)
      .set(bearer(dpo.accessToken))
      .expect(200);
    const clock = (
      detail.body as {
        slaClock: { open: number; paused: number; pauseReason: string | null };
      }
    ).slaClock;
    expect(clock.paused).toBe(clock.open);
    expect(clock.pauseReason).toBe(REASON);

    // Every pause is audited, per timer — the stated basis IS the control.
    const audit = await prisma.auditLogEntry.findMany({
      where: { entityType: 'DataSubjectRequest', entityId: dsrId },
    });
    // Module 11: the row names the fields and carries no sentence, because nobody can erase the trail.
    // What was typed is kept beside it, sealed, one per clock that stopped.
    const stops = audit.filter((a) =>
      Object.hasOwn((a.afterValue ?? {}) as object, 'pausedAt'),
    );
    expect(stops).toHaveLength(pausedBody.paused);
    expect(JSON.stringify(audit)).not.toContain(REASON);
    const kept = await prisma.recordHistoryText.count({
      where: {
        auditLogEntryId: { in: stops.map((a) => a.id) },
        field: 'reason',
        textEnc: { not: null },
      },
    });
    expect(kept).toBe(pausedBody.paused);

    // And it restarts.
    const resumed = await request(app.getHttpServer())
      .post(`/dsr/${dsrId}/sla/resume`)
      .set(bearer(dpo.accessToken))
      .expect(201);
    expect((resumed.body as { resumed: number }).resumed).toBe(
      pausedBody.paused,
    );

    // THE SECOND HALF OF THE ACCEPTANCE: the DPO still cannot read the deadlines
    // dashboard. A test that only proved the pause works would pass equally on the
    // version that also handed this role the whole office's dashboard.
    await request(app.getHttpServer())
      .get('/sla-dashboard/timers')
      .set(bearer(dpo.accessToken))
      .expect(403);
    await request(app.getHttpServer())
      .get('/sla-dashboard/summary')
      .set(bearer(dpo.accessToken))
      .expect(403);
  });
});
