import { afterAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { ensureRole, prisma } from './tenant-prisma';
import { type RoleName } from '@ibms/db';
import { createTestApp } from './utils/test-app';
import { freshTotp } from './utils/totp';
import { deletePaper, PAPER_PDF, uploadPaper } from './paper-fixture';

/*
 * MODULE 18, WHAT WAS LEFT OF MODULE 11 — OWNER DECISION 242 — TWO DOCUMENTS THAT WERE AN ID.
 *
 * 8a  A business-continuity plan's document. `BcpDrPlan.planDocumentId` took a raw document id
 *     that no screen ever sent. The document is UPLOADED now (`POST /papers`) and the plan names
 *     the paper (`planPaperId`); it is opened from the plan (`GET /bcp-dr-plans/:id/document`).
 *
 * 8b  The proof that the office filed for the renewal of ITS OWN LICENCE with the Central Bank
 *     («تجديد الترخيص» — never a policy's renewal). The proof was looked up in the document
 *     register by id; it is uploaded now (`proofPaperId`), opened from the licence
 *     (`GET /broker-license/terms/:id/renewal-proof`), and a filing noted WITHOUT a proof can
 *     take one later, once (`POST /broker-license/renewal-proof`).
 *
 * Every refusal below is asserted by its CODE, and each boundary has a fixture on each side.
 */

const PASSWORD = 'Correct-Horse-Battery-Staple-9';
const RUN = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

function uniqueEmail(label: string): string {
  return `${label}-${RUN}@ibms.test`;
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
interface Actor {
  accessToken: string;
  userId: string;
}
interface PlanDocumentBody {
  id: string;
  fileName: string;
  storageRef: string;
}
interface PlanBody {
  id: string;
  scenario: string;
  planDocumentId: string | null;
  planDocument: PlanDocumentBody | null;
  rtoHours: number | null;
}
interface CoverageEntry {
  scenario: string;
  plans: PlanBody[];
}
interface SeriesBody {
  current: {
    id: string;
    renewalRequestedAt: string | null;
  } | null;
  renewalProof: {
    document: PlanDocumentBody;
    referenceNumber: string;
  } | null;
}
interface RefusalBody {
  code?: string;
}

let sharedApp: INestApplication<App> | undefined;
async function boot(): Promise<INestApplication<App>> {
  if (!sharedApp) sharedApp = await createTestApp();
  return sharedApp;
}

/** COPIED from `license-renewal-awaiting-declaration.e2e-spec.ts`, not paraphrased. */
async function makeUser(
  app: INestApplication<App>,
  label: string,
  ...roles: RoleName[]
): Promise<Actor> {
  const email = uniqueEmail(label);
  await request(app.getHttpServer())
    .post('/auth/signup')
    .send({
      fullName: 'Module Eighteen Left C E2E User',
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
    const active = await prisma.userRoleAssignment.findFirst({
      where: { userId: user.id, roleId: role.id, revokedAt: null },
    });
    if (!active) {
      await prisma.userRoleAssignment.create({
        data: { userId: user.id, roleId: role.id },
      });
    }
  }
  return { accessToken, userId: user.id };
}

/** A streamed file, read whole — the bytes are what is asserted, not the status alone. */
function download(app: INestApplication<App>, path: string, as: Actor) {
  return request(app.getHttpServer())
    .get(path)
    .set(bearer(as.accessToken))
    .buffer(true)
    .parse((res, done) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => done(null, Buffer.concat(chunks)));
    });
}

const codeOf = (body: unknown): string | undefined =>
  (body as RefusalBody).code;

describe('module 18, left from module 11 (C) — owner decision 242', () => {
  afterAll(async () => {
    if (sharedApp) await sharedApp.close();
    sharedApp = undefined;
  });

  // ------------------------------------------------------------------------------ 8a
  it('8a — a plan saved with its document keeps it, and the document opens for whoever may read the plan', async () => {
    const app = await boot();
    const admin = await makeUser(
      app,
      'm18c-bcp-admin',
      'SYSTEM_SECURITY_ADMINISTRATOR',
    );
    const other = await makeUser(
      app,
      'm18c-bcp-other',
      'SYSTEM_SECURITY_ADMINISTRATOR',
    );
    const outsider = await makeUser(
      app,
      'm18c-bcp-outsider',
      'SALES_RELATIONSHIP_OFFICER',
    );
    const fileName = `office-site-loss-plan-${RUN}.pdf`;
    const paperId = await uploadPaper(app, admin.accessToken, fileName);

    // -------------------------------------------- a paper that is NOT this person's
    // `other` holds the same code and did not upload it. The store's own refusal, and no plan
    // is written: the paper is still unfiled afterwards, which the very next step depends on.
    const refused = await request(app.getHttpServer())
      .post('/bcp-dr-plans')
      .set(bearer(other.accessToken))
      .send({ scenario: 'office_site_loss', planPaperId: paperId, rtoHours: 4 })
      .expect(422);
    expect(codeOf(refused.body)).toBe('PAPER_NOT_UPLOADED_OR_ALREADY_FILED');
    expect(
      await prisma.bcpDrPlan.count({ where: { planDocumentId: paperId } }),
    ).toBe(0);

    // ------------------------------------------------------ the uploader's own plan
    const created = (
      await request(app.getHttpServer())
        .post('/bcp-dr-plans')
        .set(bearer(admin.accessToken))
        .send({
          scenario: 'office_site_loss',
          planPaperId: paperId,
          rtoHours: 4,
        })
        .expect(201)
    ).body as PlanBody;
    expect(created.planDocumentId).toBe(paperId);
    expect(created.planDocument?.fileName).toBe(fileName);

    // Read back through the route the SCREEN draws from, as somebody else who holds the code.
    const coverage = (
      await request(app.getHttpServer())
        .get('/bcp-dr-plans/coverage')
        .set(bearer(other.accessToken))
        .expect(200)
    ).body as CoverageEntry[];
    const row = coverage
      .flatMap((entry) => entry.plans)
      .find((plan) => plan.id === created.id);
    expect(row?.planDocument).toEqual({
      id: paperId,
      fileName,
      storageRef: expect.stringMatching(/^db:documentContent\//) as string,
    });

    // It OPENS, with the bytes that were uploaded — for the other holder, not only the uploader.
    const opened = await download(
      app,
      `/bcp-dr-plans/${created.id}/document`,
      other,
    ).expect(200);
    expect(Buffer.compare(opened.body as Buffer, PAPER_PDF)).toBe(0);
    expect(opened.headers['cache-control']).toBe('no-store');

    // ...and not for somebody who does not hold the plan's code.
    const closed = await request(app.getHttpServer())
      .get(`/bcp-dr-plans/${created.id}/document`)
      .set(bearer(outsider.accessToken))
      .expect(403);
    expect(codeOf(closed.body)).toBe('PERMISSION_IS_NOT_HELD');

    // A paper is filed ONCE: the same id cannot become a second plan's document.
    const again = await request(app.getHttpServer())
      .post('/bcp-dr-plans')
      .set(bearer(admin.accessToken))
      .send({ scenario: 'system_outage', planPaperId: paperId })
      .expect(422);
    expect(codeOf(again.body)).toBe('PAPER_NOT_UPLOADED_OR_ALREADY_FILED');

    // ------------------------------------- the other side: a plan with NO document
    const bare = (
      await request(app.getHttpServer())
        .post('/bcp-dr-plans')
        .set(bearer(admin.accessToken))
        .send({ scenario: 'key_staff_unavailability', rtoHours: 12 })
        .expect(201)
    ).body as PlanBody;
    expect(bare.planDocument).toBeNull();
    await request(app.getHttpServer())
      .get(`/bcp-dr-plans/${bare.id}/document`)
      .set(bearer(admin.accessToken))
      .expect(404);

    // ...which takes one LATER, by the same upload, and keeps its figures.
    const laterName = `key-staff-plan-${RUN}.pdf`;
    const laterPaperId = await uploadPaper(app, admin.accessToken, laterName);
    const updated = (
      await request(app.getHttpServer())
        .patch(`/bcp-dr-plans/${bare.id}`)
        .set(bearer(admin.accessToken))
        .send({ planPaperId: laterPaperId })
        .expect(200)
    ).body as PlanBody;
    expect(updated.planDocument?.fileName).toBe(laterName);
    expect(updated.rtoHours).toBe(12);

    // The raw id this route used to take is not a field any more.
    await request(app.getHttpServer())
      .post('/bcp-dr-plans')
      .set(bearer(admin.accessToken))
      .send({ scenario: 'system_outage', planDocumentId: paperId })
      .expect(400);
  }, 120_000);

  // ------------------------------------------------------------------------------ 8b
  it('8b — the proof of the licence renewal filing is uploaded, held and opened; one noted without a proof takes it later, once', async () => {
    const app = await boot();
    const compliance = await makeUser(
      app,
      'm18c-licence-compliance',
      'COMPLIANCE_OFFICER',
    );
    const colleague = await makeUser(
      app,
      'm18c-licence-colleague',
      'COMPLIANCE_OFFICER',
    );
    const outsider = await makeUser(
      app,
      'm18c-licence-outsider',
      'SALES_RELATIONSHIP_OFFICER',
    );

    const series = async (): Promise<SeriesBody> =>
      (
        await request(app.getHttpServer())
          .get('/broker-license')
          .set(bearer(compliance.accessToken))
          .expect(200)
      ).body as SeriesBody;

    // NON-VACUITY FLOOR: the shared office's current term must start with nothing filed, or
    // every «filed» assertion below would be reading an earlier spec's leftovers.
    const start = await series();
    expect(start.current).not.toBeNull();
    expect(
      start.current!.renewalRequestedAt,
      'an earlier spec left a renewal filing on the current term',
    ).toBeNull();
    expect(start.renewalProof).toBeNull();
    const termId = start.current!.id;

    const paperIds: string[] = [];
    const paper = async (as: Actor, name: string): Promise<string> => {
      const id = await uploadPaper(app, as.accessToken, name);
      paperIds.push(id);
      return id;
    };
    /** The term as an earlier spec would find it: nothing filed, nothing held. */
    const clearFiling = () =>
      prisma.brokerLicense.update({
        where: { id: termId },
        data: {
          renewalRequestedAt: null,
          renewalProofDocumentId: null,
          renewalReferenceNumber: null,
        },
      });

    let testError: unknown = null;
    try {
      // ====================================================== FILED WITH ITS PROOF
      const firstName = `licence-renewal-filing-${RUN}.pdf`;
      const firstRef = `CBJ-IN-M18C-1-${RUN}`;
      const firstPaper = await paper(compliance, firstName);

      await request(app.getHttpServer())
        .post('/broker-license/renewal-requested')
        .set(bearer(compliance.accessToken))
        .send({ proofPaperId: firstPaper, referenceNumber: firstRef })
        .expect(201);

      const filed = await series();
      expect(filed.current!.renewalRequestedAt).not.toBeNull();
      expect(filed.renewalProof).toEqual({
        document: {
          id: firstPaper,
          fileName: firstName,
          storageRef: expect.stringMatching(/^db:documentContent\//) as string,
        },
        referenceNumber: firstRef,
      });

      // It opens, with the uploaded bytes, for another holder of the licence's code...
      const opened = await download(
        app,
        `/broker-license/terms/${termId}/renewal-proof`,
        colleague,
      ).expect(200);
      expect(Buffer.compare(opened.body as Buffer, PAPER_PDF)).toBe(0);
      // ...and not for somebody without it.
      const closed = await request(app.getHttpServer())
        .get(`/broker-license/terms/${termId}/renewal-proof`)
        .set(bearer(outsider.accessToken))
        .expect(403);
      expect(codeOf(closed.body)).toBe('PERMISSION_IS_NOT_HELD');

      // A term that HOLDS a proof takes no second one — by name, and the first stays.
      const spare = await paper(compliance, `licence-renewal-spare-${RUN}.pdf`);
      const second = await request(app.getHttpServer())
        .post('/broker-license/renewal-proof')
        .set(bearer(compliance.accessToken))
        .send({
          proofPaperId: spare,
          referenceNumber: `CBJ-IN-M18C-X-${RUN}`,
        })
        .expect(409);
      expect(codeOf(second.body)).toBe('BROKER_RENEWAL_PROOF_ALREADY_HELD');
      expect((await series()).renewalProof?.document.id).toBe(firstPaper);

      // ================================================ NOTED WITHOUT A PROOF
      await clearFiling();

      // Before any filing there is nothing to prove: refused by ITS name, not by «already held».
      const early = await request(app.getHttpServer())
        .post('/broker-license/renewal-proof')
        .set(bearer(compliance.accessToken))
        .send({ proofPaperId: spare, referenceNumber: `CBJ-IN-M18C-E-${RUN}` })
        .expect(422);
      expect(codeOf(early.body)).toBe('BROKER_RENEWAL_NOT_FILED_YET');

      await request(app.getHttpServer())
        .post('/broker-license/renewal-requested')
        .set(bearer(compliance.accessToken))
        .send({})
        .expect(201);
      const bare = await series();
      expect(bare.current!.renewalRequestedAt).not.toBeNull();
      expect(bare.renewalProof).toBeNull();
      await request(app.getHttpServer())
        .get(`/broker-license/terms/${termId}/renewal-proof`)
        .set(bearer(compliance.accessToken))
        .expect(404);

      // A paper somebody ELSE uploaded: the store's own refusal, and the term still holds none —
      // so the «once» below is not spent by a refused attempt.
      const colleaguesPaper = await paper(
        colleague,
        `licence-renewal-colleague-${RUN}.pdf`,
      );
      const notMine = await request(app.getHttpServer())
        .post('/broker-license/renewal-proof')
        .set(bearer(compliance.accessToken))
        .send({
          proofPaperId: colleaguesPaper,
          referenceNumber: `CBJ-IN-M18C-N-${RUN}`,
        })
        .expect(422);
      expect(codeOf(notMine.body)).toBe('PAPER_NOT_UPLOADED_OR_ALREADY_FILED');
      expect((await series()).renewalProof).toBeNull();

      // Half of it is not accepted either: the number is required with the paper.
      await request(app.getHttpServer())
        .post('/broker-license/renewal-proof')
        .set(bearer(compliance.accessToken))
        .send({ proofPaperId: spare })
        .expect(400);

      // ---------------------------------------------------- attached later, ONCE
      const laterRef = `CBJ-IN-M18C-2-${RUN}`;
      const filingDay = bare.current!.renewalRequestedAt;
      await request(app.getHttpServer())
        .post('/broker-license/renewal-proof')
        .set(bearer(compliance.accessToken))
        .send({ proofPaperId: spare, referenceNumber: laterRef })
        .expect(201);

      const attached = await series();
      expect(attached.renewalProof?.document.id).toBe(spare);
      expect(attached.renewalProof?.referenceNumber).toBe(laterRef);
      // The filing date is what art. 11 measures lateness from: attaching a proof never moves it.
      expect(attached.current!.renewalRequestedAt).toBe(filingDay);
      const openedLater = await download(
        app,
        `/broker-license/terms/${termId}/renewal-proof`,
        compliance,
      ).expect(200);
      expect(Buffer.compare(openedLater.body as Buffer, PAPER_PDF)).toBe(0);

      // The second attach is refused by its code, and the held proof is not replaced.
      const replacement = await paper(
        compliance,
        `licence-renewal-replacement-${RUN}.pdf`,
      );
      const twice = await request(app.getHttpServer())
        .post('/broker-license/renewal-proof')
        .set(bearer(compliance.accessToken))
        .send({
          proofPaperId: replacement,
          referenceNumber: `CBJ-IN-M18C-3-${RUN}`,
        })
        .expect(409);
      expect(codeOf(twice.body)).toBe('BROKER_RENEWAL_PROOF_ALREADY_HELD');
      expect((await series()).renewalProof?.document.id).toBe(spare);

      // The raw document id the filing used to take is not a field any more.
      await clearFiling();
      await request(app.getHttpServer())
        .post('/broker-license/renewal-requested')
        .set(bearer(compliance.accessToken))
        .send({ proofDocumentId: spare, referenceNumber: laterRef })
        .expect(400);
    } catch (err) {
      testError = err;
    }

    // ---------------------------------------------------------------------- RESTORE
    // Unconditional, and NOT in a `finally`: a throw there swallows a genuine assertion failure.
    // The shared office's term goes back to «nothing filed», then every paper this run stored.
    let restoreError: unknown = null;
    try {
      await clearFiling();
      for (const id of paperIds) await deletePaper(id);
      const after = await series();
      expect(after.current!.renewalRequestedAt).toBeNull();
      expect(after.renewalProof).toBeNull();
    } catch (err) {
      restoreError = err;
    }

    if (testError instanceof Error) throw testError;
    if (testError) throw new Error(JSON.stringify(testError));
    if (restoreError instanceof Error) throw restoreError;
    if (restoreError) throw new Error(JSON.stringify(restoreError));
  }, 180_000);
});
