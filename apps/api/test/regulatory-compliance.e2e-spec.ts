import { afterAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { ensureRole, prisma } from './tenant-prisma';
import { type RoleName } from '@ibms/db';
import { createTestApp } from './utils/test-app';
import { freshTotp } from './utils/totp';
import { uploadPaper } from './paper-fixture';

const PASSWORD = 'Correct-Horse-Battery-Staple-9';
const FAR_FUTURE = '2099-01-01';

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
interface BrokerLicenseBody {
  id: string;
  licenseNumber: string;
  // `status` IS GONE from the api view — the column was dropped with this batch. A hand-copied
  // interface carrying a field nothing sends is how an assertion starts comparing `undefined`.
  isCurrentlyLapsed: boolean;
  certificateDocumentId: string;
  renewalRequestedAt: string | null;
  expiresAt: string;
}
/** Module 0 item (d) — the derived term/renewal facts the SCREEN reads. */
interface BrokerLicenseDerivedBody {
  renewalDueBy: string;
  renewalFiledOnTime: boolean;
  validPendingRenewalDecision: boolean;
  expiryIsEndOfCalendarYear: boolean;
  expectedExpiryForThreeYearTerm: string | null;
  expiryMatchesThreeYearTerm: boolean | null;
}
/** Module 0 item (c): `GET /broker-license` answers the current term AND the series. */
interface BrokerLicenseSeriesBody {
  current: BrokerLicenseBody | null;
  terms: BrokerLicenseBody[];
}
interface ComplianceCalendarItemBody {
  id: string;
  obligationName: string;
  ownerUserId: string;
  dueDate: string;
  evidenceOfSubmissionRef: string | null;
  submittedAt: string | null;
  isSubmitted: boolean;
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
    .send({
      fullName: 'Regulatory Compliance E2E User',
      email,
      password: PASSWORD,
    })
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

describe('Regulatory Compliance (e2e) — backlog Part C #51', () => {
  afterAll(async () => {
    if (sharedApp) await sharedApp.close();
    sharedApp = undefined;
  });

  it('manages the office licence as a SERIES OF TERMS (renewal appends, certificate mandatory, filing date write-once), leaving an active term behind', async () => {
    const app = await boot();
    const compliance = await makeUser(
      app,
      'rc-lic-compliance',
      'COMPLIANCE_OFFICER',
    );
    const other = await makeUser(
      app,
      'rc-lic-other',
      'SALES_RELATIONSHIP_OFFICER',
    );

    // non-Compliance is forbidden on every route, including the new one
    await request(app.getHttpServer())
      .post('/broker-license')
      .set(bearer(other.accessToken))
      .send({ licenseNumber: 'X', expiresAt: FAR_FUTURE })
      .expect(403);
    await request(app.getHttpServer())
      .get('/broker-license')
      .set(bearer(other.accessToken))
      .expect(403);
    await request(app.getHttpServer())
      .post('/broker-license/renewal-requested')
      .set(bearer(other.accessToken))
      .send({})
      .expect(403);

    const RUN = Date.now().toString(36);
    // One paper is filed once, so each term is sent its own.
    const certificate = async () => ({
      certificatePaperId: await uploadPaper(
        app,
        compliance.accessToken,
        'cbj-licence-' + RUN + '.pdf',
      ),
    });

    /*
     * EXPIRIES ARE DERIVED FROM WHAT ALREADY EXISTS, not pinned.
     *
     * db-test is cumulative and every run of this spec appends terms, so a fixed `expiresAt` is
     * wrong twice over: `@@unique([organizationId, licenseNumber, expiresAt])` would collide on a
     * re-run, and -- worse -- several terms sharing one expiry makes "the current term" the
     * arbitrary winner of an id tie-break, so the restore at the end could not guarantee it had
     * left an ACTIVE term current. Going past the existing maximum makes each appended term
     * unambiguously the latest.
     */
    const before = await request(app.getHttpServer())
      .get('/broker-license')
      .set(bearer(compliance.accessToken))
      .expect(200);
    const beforeBody = before.body as BrokerLicenseSeriesBody;
    const highestYear = beforeBody.terms.reduce(
      (max, t) => Math.max(max, new Date(t.expiresAt).getUTCFullYear()),
      2030,
    );
    const expiryIn = (offset: number) => highestYear + offset + '-12-31';

    // The office already holds a term (the migration kept the pre-existing one; the seed gives a
    // fresh database one), so `create` is a 409 -- per OFFICE now, where the old 409 was
    // effectively per platform because the row was keyed by a global constant.
    await request(app.getHttpServer())
      .post('/broker-license')
      .set(bearer(compliance.accessToken))
      .send({
        licenseNumber: 'CBJ-' + RUN + '-X',
        expiresAt: expiryIn(1),
        ...(await certificate()),
      })
      .expect(409);

    // THE CERTIFICATE IS MANDATORY. Asserted here as well as by the NOT NULL column, because this
    // is the refusal a caller actually sees -- a 400 naming the field rather than a 500 from a
    // constraint violation.
    await request(app.getHttpServer())
      .post('/broker-license/renew')
      .set(bearer(compliance.accessToken))
      .send({ licenseNumber: 'CBJ-' + RUN + '-NOCERT', expiresAt: expiryIn(1) })
      .expect(400);

    let testError: unknown = null;
    try {
      // RENEWAL APPENDS. The old implementation was an `updateMany` over one global row, so the
      // term being replaced was erased.
      const renewed = await request(app.getHttpServer())
        .post('/broker-license/renew')
        .set(bearer(compliance.accessToken))
        .send({
          licenseNumber: 'CBJ-' + RUN + '-A',
          scopeOfAuthorization: 'General insurance brokerage',
          issuedAt: '2026-01-01',
          expiresAt: expiryIn(1),
          ...(await certificate()),
        })
        .expect(201);
      const renewedBody = renewed.body as BrokerLicenseBody;
      expect(renewedBody.licenseNumber).toBe('CBJ-' + RUN + '-A');
      // `status` IS GONE. What it asserted — a freshly renewed term is current — is now asserted
      // on the DERIVED answer instead, which is also the answer the gate refuses on.
      expect(renewedBody.isCurrentlyLapsed).toBe(false);
      // The certificate was filed and is pointed at -- not merely requested by the DTO.
      expect(renewedBody.certificateDocumentId).toBeTruthy();

      const got = await request(app.getHttpServer())
        .get('/broker-license')
        .set(bearer(compliance.accessToken))
        .expect(200);
      const series = got.body as BrokerLicenseSeriesBody;
      expect(series.current?.licenseNumber).toBe('CBJ-' + RUN + '-A');
      // THE PREVIOUS TERM SURVIVED. This is the claim the old overwrite could not satisfy, and the
      // reason an office can show a regulator what it held in an earlier period.
      expect(series.terms.length).toBeGreaterThan(beforeBody.terms.length);

      // THE FILING DATE IS WRITE-ONCE. Art. 11 measures lateness from it, so a second call must be
      // refused rather than allowed to move it.
      const filed = await request(app.getHttpServer())
        .post('/broker-license/renewal-requested')
        .set(bearer(compliance.accessToken))
        .send({ requestedAt: highestYear + 1 + '-11-01' })
        .expect(201);
      expect((filed.body as BrokerLicenseBody).renewalRequestedAt).toBe(
        highestYear + 1 + '-11-01T00:00:00.000Z',
      );
      await request(app.getHttpServer())
        .post('/broker-license/renewal-requested')
        .set(bearer(compliance.accessToken))
        .send({ requestedAt: highestYear + 1 + '-12-20' })
        .expect(409);

      /*
       * MODULE 0 ITEM (d) — THE DERIVED FACTS ARE ON THE WIRE.
       *
       * Asserted over real HTTP rather than trusted from the unit tests, because the screen reads
       * these five fields through a HAND-COPIED interface that TypeScript cannot check against an
       * HTTP response. If the api stopped sending one, nothing would fail at compile time and the
       * screen would render `undefined` — which is how the customer-import result panel broke.
       * The same reasoning as the duty-segregation wire-shape spec.
       */
      const derived = (
        await request(app.getHttpServer())
          .get('/broker-license')
          .set(bearer(compliance.accessToken))
          .expect(200)
      ).body as BrokerLicenseSeriesBody;
      const d = derived.current as unknown as BrokerLicenseDerivedBody;

      // Art. 11: 45 CALENDAR days before this term's expiry. The term expires 31 December of
      // highestYear+1, so the deadline is 16 November of that year.
      expect(d.renewalDueBy).toBe(highestYear + 1 + '-11-16T00:00:00.000Z');
      // Filed on 1 November, which is before that deadline.
      expect(d.renewalFiledOnTime).toBe(true);
      // Still inside the term, so nothing is being extended yet — the two are different states
      // and a screen needs to tell them apart.
      expect(d.validPendingRenewalDecision).toBe(false);
      // Art. 10/b: this spec's terms all expire on 31 December.
      expect(d.expiryIsEndOfCalendarYear).toBe(true);
      // Art. 10/b. Issued 2026-01-01, so a three-calendar-year term ends 2028-12-31.
      expect(d.expectedExpiryForThreeYearTerm).toBe('2028-12-31T00:00:00.000Z');
      /*
       * ASSERTED ON THE WIRE, and that is the whole reason this line exists. The screen reads
       * this field through a hand-copied interface in `apps/web/lib/compliance-risk/`, which
       * TypeScript cannot check against an HTTP response — dropping the field from the view is
       * invisible to `tsc` and to every unit test, and shows up only here.
       *
       * `toBeDefined` before the value: a dropped field is `undefined`, and `undefined` is not
       * `true`, so the equality alone would fail with a message about the wrong thing.
       */
      expect(d.expiryMatchesThreeYearTerm).toBeDefined();
      // This spec's terms expire 31 December of highestYear+1, derived from the existing maximum
      // rather than pinned, so whether they match art. 10/b's 2028-12-31 depends on the run.
      // Compared against the term's OWN expiry rather than asserted as a constant.
      expect(d.expiryMatchesThreeYearTerm).toBe(
        d.expectedExpiryForThreeYearTerm ===
          (derived.current as BrokerLicenseBody).expiresAt,
      );

      /*
       * RE-POINTED from `POST /broker-license/mark-lapsed`, which is GONE along with the column it
       * wrote. What that route asserted — Compliance can put the office out of practice — still
       * holds; what changed is that the act is now RECORDED rather than flagged, so it carries its
       * kind, its basis, the date it takes effect and the CBJ's own reference.
       *
       * The old "idempotent re-mark" case goes with it, deliberately: a second identical flip was
       * idempotent because the column had two values. `RegulatoryAction` is APPEND-ONLY by
       * design — two letters are two facts — so re-recording is not an idempotent no-op and
       * asserting that it is would be asserting the opposite of what the table is for.
       */
      const suspendRef = 'CBJ/RC-E2E/' + Date.now();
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
      const standing = lapsed.body as {
        status: string;
        mayPractise: boolean;
        standingActDecisionRef: string | null;
      };
      expect(standing.status).toBe('SUSPENDED');
      expect(standing.mayPractise).toBe(false);
      // CITABLE. The flag this replaced produced a suspension with a NULL reference, and the
      // derivation's own comment called that null "the finding".
      expect(standing.standingActDecisionRef).toBe(suspendRef);

      // AND IT IS CLEARED BY THE REGULATOR UNDOING ITS OWN ACT — art. 14/b. This is load-bearing
      // for the restore below: appending a later term does NOT clear a recorded suspension, which
      // is a fact about the OFFICE rather than a column on a term.
      const reinstated = await request(app.getHttpServer())
        .post('/broker-license/regulatory-actions')
        .set(bearer(compliance.accessToken))
        .send({
          kind: 'REINSTATEMENT',
          basis: 'SANCTION',
          effectiveFrom: new Date().toISOString().slice(0, 10),
          decisionRef: suspendRef + '/REINSTATE',
        })
        .expect(201);
      expect((reinstated.body as { mayPractise: boolean }).mayPractise).toBe(
        true,
      );
    } catch (err) {
      testError = err;
    }

    /*
     * ALWAYS RESTORE -- and it matters MORE than it did before. A leftover lapsed current term used
     * to 422 every Policy `place()` in every later e2e file; since Module 0 item (c) an office with
     * NO usable term is refused too, so this is the only thing standing between this test and every
     * subsequent placement failing.
     *
     * Restores by APPENDING a later term rather than by editing the lapsed one, because that is
     * what a renewal now is. Its expiry is past everything above, so it is unambiguously current.
     *
     * No `finally` (ESLint `no-unsafe-finally`): a throw there would swallow a genuine assertion
     * failure from the try block.
     */
    const restored = await request(app.getHttpServer())
      .post('/broker-license/renew')
      .set(bearer(compliance.accessToken))
      .send({
        licenseNumber: 'CBJ-' + RUN + '-RESTORE',
        expiresAt: expiryIn(3),
        ...(await certificate()),
      });
    if (restored.status !== 201) {
      throw new Error(
        'Broker license restore failed (status ' +
          restored.status +
          ': ' +
          JSON.stringify(restored.body) +
          ') -- every subsequent e2e file placing a Policy would now be blocked.' +
          (testError
            ? ' Also, the test body itself failed: ' +
              (testError as Error).message
            : ''),
      );
    }
    if ((restored.body as BrokerLicenseBody).isCurrentlyLapsed) {
      throw new Error(
        'Broker license restore did not clear isCurrentlyLapsed -- every subsequent e2e file placing a Policy would now be blocked.' +
          (testError
            ? ' Also, the test body itself failed: ' +
              (testError as Error).message
            : ''),
      );
    }
    if (testError instanceof Error) throw testError;
    if (testError) throw new Error(JSON.stringify(testError));
  });

  it('logs, filters, and records submission on compliance calendar items', async () => {
    const app = await boot();
    const compliance = await makeUser(
      app,
      'rc-cal-compliance',
      'COMPLIANCE_OFFICER',
    );
    const owner = await makeUser(app, 'rc-cal-owner', 'COMPLIANCE_OFFICER');
    const other = await makeUser(
      app,
      'rc-cal-other',
      'SALES_RELATIONSHIP_OFFICER',
    );

    await request(app.getHttpServer())
      .post('/compliance-calendar')
      .set(bearer(other.accessToken))
      .send({
        obligationName: 'x',
        ownerUserId: owner.userId,
        dueDate: '2026-12-01',
      })
      .expect(403);

    // unknown owner -> 404
    await request(app.getHttpServer())
      .post('/compliance-calendar')
      .set(bearer(compliance.accessToken))
      .send({
        obligationName: 'Quarterly CBJ prudential return',
        ownerUserId: '00000000-0000-0000-0000-000000000000',
        dueDate: '2026-12-01',
      })
      .expect(404);

    // one item already overdue (unsubmitted, due in the past)
    const overdueCreated = await request(app.getHttpServer())
      .post('/compliance-calendar')
      .set(bearer(compliance.accessToken))
      .send({
        obligationName: 'Annual AML training attestation',
        ownerUserId: owner.userId,
        dueDate: '2020-01-01',
      })
      .expect(201);
    const overdueId = (overdueCreated.body as ComplianceCalendarItemBody).id;
    expect((overdueCreated.body as ComplianceCalendarItemBody).isOverdue).toBe(
      true,
    );

    // one item due in the future, not overdue
    const futureCreated = await request(app.getHttpServer())
      .post('/compliance-calendar')
      .set(bearer(compliance.accessToken))
      .send({
        obligationName: 'Quarterly CBJ prudential return',
        ownerUserId: owner.userId,
        dueDate: '2099-01-01',
      })
      .expect(201);
    const futureId = (futureCreated.body as ComplianceCalendarItemBody).id;
    expect((futureCreated.body as ComplianceCalendarItemBody).isOverdue).toBe(
      false,
    );

    // GET :id
    await request(app.getHttpServer())
      .get(`/compliance-calendar/${overdueId}`)
      .set(bearer(compliance.accessToken))
      .expect(200);
    await request(app.getHttpServer())
      .get('/compliance-calendar/00000000-0000-0000-0000-000000000000')
      .set(bearer(compliance.accessToken))
      .expect(404);

    // list filtered by this run's owner + overdueOnly returns exactly the
    // one overdue item (book-wide reads see every prior run's rows too, so
    // scope by this test's own owner, the established db-test-is-cumulative
    // pattern).
    const overdueList = await request(app.getHttpServer())
      .get(`/compliance-calendar?ownerUserId=${owner.userId}&overdueOnly=true`)
      .set(bearer(compliance.accessToken))
      .expect(200);
    const overdueBodies = overdueList.body as ComplianceCalendarItemBody[];
    expect(overdueBodies.map((b) => b.id)).toEqual([overdueId]);

    const ownerList = await request(app.getHttpServer())
      .get(`/compliance-calendar?ownerUserId=${owner.userId}`)
      .set(bearer(compliance.accessToken))
      .expect(200);
    expect(
      (ownerList.body as ComplianceCalendarItemBody[]).map((b) => b.id).sort(),
    ).toEqual([overdueId, futureId].sort());

    // record-submission clears isOverdue
    const submitted = await request(app.getHttpServer())
      .post(`/compliance-calendar/${overdueId}/record-submission`)
      .set(bearer(compliance.accessToken))
      .send({ evidenceOfSubmissionRef: 'doc://cbj-training-2026' })
      .expect(201);
    const submittedBody = submitted.body as ComplianceCalendarItemBody;
    expect(submittedBody.isSubmitted).toBe(true);
    expect(submittedBody.isOverdue).toBe(false);
    expect(submittedBody.evidenceOfSubmissionRef).toBe(
      'doc://cbj-training-2026',
    );

    // write-once — a second submission attempt 409s
    await request(app.getHttpServer())
      .post(`/compliance-calendar/${overdueId}/record-submission`)
      .set(bearer(compliance.accessToken))
      .send({ evidenceOfSubmissionRef: 'doc://second-attempt' })
      .expect(409);

    // a CREATE audit row per item + an UPDATE on the submission
    const createRows = await prisma.auditLogEntry.count({
      where: {
        entityType: 'ComplianceCalendarItem',
        entityId: { in: [overdueId, futureId] },
        action: 'CREATE',
      },
    });
    expect(createRows).toBe(2);
    const updateRows = await prisma.auditLogEntry.count({
      where: {
        entityType: 'ComplianceCalendarItem',
        entityId: overdueId,
        action: 'UPDATE',
      },
    });
    expect(updateRows).toBe(1);
  });
});
