import { AGREEMENT_CLAUSES } from '../src/modules/supporting-operations/vendor.config';
import { uploadPaper } from './paper-fixture';
import { jordanDay } from './utils/transfer';
import { afterAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { ensureRole, prisma } from './tenant-prisma';
import { type RoleName } from '@ibms/db';
import { createTestApp } from './utils/test-app';
import { freshTotp } from './utils/totp';

const PASSWORD = 'Correct-Horse-Battery-Staple-9';

function uniqueEmail(label: string): string {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@ibms.test`;
}
function uniqueLabel(label: string): string {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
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
interface VendorBody {
  id: string;
  name: string;
  vendorType: string;
  riskTier: string | null;
  annualReviewDueAt: string | null;
  terminationDataReturnConfirmedAt: string | null;
  accessRevokedAt: string | null;
}
interface DpaBody {
  id: string;
  vendorId: string;
  signedAt: string | null;
  assessedByUserId: string | null;
  dpoApprovedByUserId: string | null;
}
interface ReadinessBody {
  vendorId: string;
  riskTier: string | null;
  ready: boolean;
  reasons: string[];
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
    .send({ fullName: 'Vendor E2E User', email, password: PASSWORD })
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

const REVIEW = () => ({
  reviewedOn: jordanDay(),
  result: 'CONTINUE',
  refusedUpdatedAgreement: false,
});

describe('Procurement / Vendor Management (e2e) — backlog Part C #67 / #71', () => {
  afterAll(async () => {
    if (sharedApp) await sharedApp.close();
    sharedApp = undefined;
  });

  it('gates every route behind its own vendor.* code', async () => {
    const app = await boot();
    const outsider = await makeUser(
      app,
      'vendor-outsider',
      'SALES_RELATIONSHIP_OFFICER',
    );
    await request(app.getHttpServer())
      .post('/vendors')
      .set(bearer(outsider.accessToken))
      .send({ name: 'Nobody Supplies', vendorType: 'other' })
      .expect(403);
    await request(app.getHttpServer())
      .get('/vendors')
      .set(bearer(outsider.accessToken))
      .expect(403);
  });

  it('rejects a vendorType outside the documented 7-value set', async () => {
    const app = await boot();
    const manager = await makeUser(
      app,
      'vendor-manager-bad',
      'BRANCH_DEPARTMENT_MANAGER',
    );
    await request(app.getHttpServer())
      .post('/vendors')
      .set(bearer(manager.accessToken))
      .send({ name: 'Bad Type Co', vendorType: 'something_else' })
      .expect(400);
  });

  it('walks create -> list (filtered) -> get -> update for a procurement vendor', async () => {
    const app = await boot();
    const manager = await makeUser(
      app,
      'vendor-manager',
      'BRANCH_DEPARTMENT_MANAGER',
    );

    const name = uniqueLabel('Acme Office Supplies');
    const created = (
      await request(app.getHttpServer())
        .post('/vendors')
        .set(bearer(manager.accessToken))
        .send({ name, vendorType: 'other' })
        .expect(201)
    ).body as VendorBody;
    expect(created.vendorType).toBe('other');

    const list = (
      await request(app.getHttpServer())
        .get('/vendors?vendorType=other')
        .set(bearer(manager.accessToken))
        .expect(200)
    ).body as VendorBody[];
    expect(list.find((v) => v.id === created.id)).toBeTruthy();

    const fetched = (
      await request(app.getHttpServer())
        .get(`/vendors/${created.id}`)
        .set(bearer(manager.accessToken))
        .expect(200)
    ).body as VendorBody;
    expect(fetched.name).toBe(name);

    const renamed = uniqueLabel('Acme Office Supplies Renamed');
    const updated = (
      await request(app.getHttpServer())
        .patch(`/vendors/${created.id}`)
        .set(bearer(manager.accessToken))
        .send({ name: renamed })
        .expect(200)
    ).body as VendorBody;
    expect(updated.name).toBe(renamed);
    expect(updated.vendorType).toBe('other'); // untouched by a name-only patch
  });

  // Part F item #6 — bilingual full-text search over name. Same "prove
  // real stemming, not substring luck" discipline as customer.e2e-spec.ts's
  // own search tests.
  it('finds a vendor via a stemmed English search term ("trade" -> "Trading")', async () => {
    const app = await boot();
    const manager = await makeUser(
      app,
      'vendor-search-en',
      'BRANCH_DEPARTMENT_MANAGER',
    );
    const name = uniqueLabel('Al-Ufuq Trading Co.');
    const created = (
      await request(app.getHttpServer())
        .post('/vendors')
        .set(bearer(manager.accessToken))
        .send({ name, vendorType: 'other' })
        .expect(201)
    ).body as VendorBody;

    const res = await request(app.getHttpServer())
      .get('/vendors?search=trade')
      .set(bearer(manager.accessToken))
      .expect(200);
    const ids = (res.body as VendorBody[]).map((v) => v.id);
    expect(ids).toContain(created.id);
  });

  it('finds a vendor via a stemmed Arabic search term (singular matches a stored plural)', async () => {
    const app = await boot();
    const manager = await makeUser(
      app,
      'vendor-search-ar',
      'BRANCH_DEPARTMENT_MANAGER',
    );
    const name = uniqueLabel('شركة الأفق للسيارات');
    const created = (
      await request(app.getHttpServer())
        .post('/vendors')
        .set(bearer(manager.accessToken))
        .send({ name, vendorType: 'other' })
        .expect(201)
    ).body as VendorBody;

    const res = await request(app.getHttpServer())
      .get(`/vendors?search=${encodeURIComponent('سيارة')}`)
      .set(bearer(manager.accessToken))
      .expect(200);
    const ids = (res.body as VendorBody[]).map((v) => v.id);
    expect(ids).toContain(created.id);
  });

  // Part F item #6 remainder — curated synonym-table fuzzy transliteration
  // matching (name-transliteration.config.ts). Same "the base tsvector
  // query alone could not find this" proof as customer.e2e-spec.ts's own
  // transliteration tests.
  it('finds a vendor via a known Arabic name variant when searching its Latin spelling', async () => {
    const app = await boot();
    const manager = await makeUser(
      app,
      'vendor-search-translit-latin',
      'BRANCH_DEPARTMENT_MANAGER',
    );
    const name = uniqueLabel('شركة أحمد للتجارة');
    const created = (
      await request(app.getHttpServer())
        .post('/vendors')
        .set(bearer(manager.accessToken))
        .send({ name, vendorType: 'other' })
        .expect(201)
    ).body as VendorBody;

    const res = await request(app.getHttpServer())
      .get('/vendors?search=Ahmad')
      .set(bearer(manager.accessToken))
      .expect(200);
    const ids = (res.body as VendorBody[]).map((v) => v.id);
    expect(ids).toContain(created.id);
  });

  it('finds a vendor via a known Latin name variant when searching its Arabic spelling', async () => {
    const app = await boot();
    const manager = await makeUser(
      app,
      'vendor-search-translit-arabic',
      'BRANCH_DEPARTMENT_MANAGER',
    );
    const name = uniqueLabel('Khaled Trading Co.');
    const created = (
      await request(app.getHttpServer())
        .post('/vendors')
        .set(bearer(manager.accessToken))
        .send({ name, vendorType: 'other' })
        .expect(201)
    ).body as VendorBody;

    const res = await request(app.getHttpServer())
      .get(`/vendors?search=${encodeURIComponent('خالد')}`)
      .set(bearer(manager.accessToken))
      .expect(200);
    const ids = (res.body as VendorBody[]).map((v) => v.id);
    expect(ids).toContain(created.id);
  });

  it('an empty search param behaves like no search param at all', async () => {
    const app = await boot();
    const manager = await makeUser(
      app,
      'vendor-search-empty',
      'BRANCH_DEPARTMENT_MANAGER',
    );
    const name = uniqueLabel('Empty Search Co.');
    const created = (
      await request(app.getHttpServer())
        .post('/vendors')
        .set(bearer(manager.accessToken))
        .send({ name, vendorType: 'other' })
        .expect(201)
    ).body as VendorBody;

    const res = await request(app.getHttpServer())
      .get('/vendors?search=')
      .set(bearer(manager.accessToken))
      .expect(200);
    const ids = (res.body as VendorBody[]).map((v) => v.id);
    expect(ids).toContain(created.id);
  });

  it('a nonsense search term matches nothing', async () => {
    const app = await boot();
    const manager = await makeUser(
      app,
      'vendor-search-nomatch',
      'BRANCH_DEPARTMENT_MANAGER',
    );
    const nonsense = `zzznomatch${Date.now()}${Math.random().toString(36).slice(2)}`;

    const res = await request(app.getHttpServer())
      .get(`/vendors?search=${nonsense}`)
      .set(bearer(manager.accessToken))
      .expect(200);
    expect(res.body as VendorBody[]).toHaveLength(0);
  });

  it('404s getting or updating an unknown vendor', async () => {
    const app = await boot();
    const admin = await makeUser(
      app,
      'vendor-admin',
      'SYSTEM_SECURITY_ADMINISTRATOR',
    );
    await request(app.getHttpServer())
      .get('/vendors/00000000-0000-0000-0000-000000000000')
      .set(bearer(admin.accessToken))
      .expect(404);
    await request(app.getHttpServer())
      .patch('/vendors/00000000-0000-0000-0000-000000000000')
      .set(bearer(admin.accessToken))
      .send({ name: 'Nope' })
      .expect(404);
  });

  it('#71 — risk tiering auto-schedules the annual review, and a re-review re-bases it +12 months', async () => {
    const app = await boot();
    const manager = await makeUser(
      app,
      'vendor-tier-manager',
      'BRANCH_DEPARTMENT_MANAGER',
    );
    const created = (
      await request(app.getHttpServer())
        .post('/vendors')
        .set(bearer(manager.accessToken))
        .send({ name: uniqueLabel('Tiered Vendor'), vendorType: 'it_cloud' })
        .expect(201)
    ).body as VendorBody;
    expect(created.riskTier).toBeNull();

    // no annual review scheduled yet — 422.
    await request(app.getHttpServer())
      .post(`/vendors/${created.id}/annual-review`)
      .set(bearer(manager.accessToken))
      .send(REVIEW())
      .expect(422);

    const tiered = (
      await request(app.getHttpServer())
        .patch(`/vendors/${created.id}/risk-tier`)
        .set(bearer(manager.accessToken))
        .send({ riskTier: 'medium' })
        .expect(200)
    ).body as VendorBody;
    expect(tiered.riskTier).toBe('medium');
    expect(tiered.annualReviewDueAt).not.toBeNull();

    const reviewed = (
      await request(app.getHttpServer())
        .post(`/vendors/${created.id}/annual-review`)
        .set(bearer(manager.accessToken))
        .send(REVIEW())
        .expect(201)
        .then(() =>
          request(app.getHttpServer())
            .get(`/vendors/${created.id}`)
            .set(bearer(manager.accessToken)),
        )
    ).body as VendorBody;
    expect(reviewed.annualReviewDueAt).not.toBeNull();
    expect(new Date(reviewed.annualReviewDueAt!).getTime()).toBeGreaterThan(
      new Date(tiered.annualReviewDueAt!).getTime() - 1000,
    );

    // an out-of-set riskTier 400s.
    await request(app.getHttpServer())
      .patch(`/vendors/${created.id}/risk-tier`)
      .set(bearer(manager.accessToken))
      .send({ riskTier: 'critical' })
      .expect(400);
  });

  it('#71 — walks the full DPA maker/checker lifecycle and the data-share readiness gate for a High-tier vendor', async () => {
    const app = await boot();
    const compliance = await makeUser(
      app,
      'vendor-dpa-compliance',
      'COMPLIANCE_OFFICER',
    );
    const dpo = await makeUser(
      app,
      'vendor-dpa-dpo',
      'DATA_PROTECTION_OFFICER',
    );
    const outsider = await makeUser(
      app,
      'vendor-dpa-outsider',
      'SALES_RELATIONSHIP_OFFICER',
    );

    const vendor = (
      await request(app.getHttpServer())
        .post('/vendors')
        .set(bearer(compliance.accessToken))
        .send({
          name: uniqueLabel('High Risk Cloud Vendor'),
          vendorType: 'it_cloud',
        })
        .expect(201)
    ).body as VendorBody;

    await request(app.getHttpServer())
      .patch(`/vendors/${vendor.id}/risk-tier`)
      .set(bearer(compliance.accessToken))
      .send({ riskTier: 'high' })
      .expect(200);

    const notReadyYet = (
      await request(app.getHttpServer())
        .get(`/vendors/${vendor.id}/data-share-readiness`)
        .set(bearer(compliance.accessToken))
        .expect(200)
    ).body as ReadinessBody;
    expect(notReadyYet.ready).toBe(false);

    const dpa = (
      await request(app.getHttpServer())
        .post(`/vendors/${vendor.id}/data-processing-agreements`)
        .set(bearer(compliance.accessToken))
        .expect(201)
    ).body as DpaBody;
    expect(dpa.assessedByUserId).toBe(compliance.userId);

    // outsider holds none of the vendor.* codes, nor dpa.approve.
    await request(app.getHttpServer())
      .post(`/data-processing-agreements/${dpa.id}/sign`)
      .set(bearer(outsider.accessToken))
      .expect(403);

    const signed = (
      await request(app.getHttpServer())
        .post(`/data-processing-agreements/${dpa.id}/sign`)
        .set(bearer(compliance.accessToken))
        .send({
          paperId: await uploadPaper(app, compliance.accessToken),
          signedOn: jordanDay(),
          clauses: [...AGREEMENT_CLAUSES],
        })
        .expect(201)
    ).body as DpaBody;
    expect(signed.signedAt).not.toBeNull();

    const stillNotReady = (
      await request(app.getHttpServer())
        .get(`/vendors/${vendor.id}/data-share-readiness`)
        .set(bearer(compliance.accessToken))
        .expect(200)
    ).body as ReadinessBody;
    expect(stillNotReady.ready).toBe(false); // High tier still needs DPO approval

    // the assessor cannot also be the DPO approver (maker/checker).
    await request(app.getHttpServer())
      .post(`/data-processing-agreements/${dpa.id}/dpo-approve`)
      .set(bearer(compliance.accessToken))
      .expect(403);

    /*
     * THE OWNER-APPROVED GRANT, ASSERTED IN BOTH DIRECTIONS. Added 2026-11-07 (module 0-c batch 6b).
     *
     * `vendor.read` was granted to the DPO on 2026-11-07 as an explicit, recorded exception to the
     * owner's standing rule that a role is never handed a permission to make a screen work. The
     * reason: `dpa.approve` is the DPO's alone and the approval lives on `/vendors/[id]`, which the
     * DPO could not open — so the only role permitted to approve a data-processing agreement could
     * not reach the screen the approval is on.
     *
     * FIRST DIRECTION — the grant works: the DPO can now READ the vendor.
     */
    const dpoCanRead = await request(app.getHttpServer())
      .get(`/vendors/${vendor.id}`)
      .set(bearer(dpo.accessToken))
      .expect(200);
    expect((dpoCanRead.body as { id: string }).id).toBe(vendor.id);

    /*
     * SECOND DIRECTION — the grant did NOT widen, and this half is what stops the exception
     * becoming a precedent. `vendor.read` only: the DPO approves an agreement, the DPO does not
     * administer vendors. Both of these would be 200/201 if the grant had been written as
     * "whatever the screen needs".
     */
    await request(app.getHttpServer())
      .patch(`/vendors/${vendor.id}`)
      .set(bearer(dpo.accessToken))
      // A payload `UpdateVendorDto` ACCEPTS, so the 403 can only be the permission guard. With an
      // invalid field the widened case answers 400 and the assertion would still fail, but for the
      // wrong reason — and a test that fails for the wrong reason is not evidence.
      .send({ name: 'The DPO must not be able to rename a vendor' })
      .expect(403);
    await request(app.getHttpServer())
      .post(`/vendors/${vendor.id}/terminate`)
      .set(bearer(dpo.accessToken))
      .send({ confirmDataReturnOrDestruction: true })
      .expect(403);

    const approved = (
      await request(app.getHttpServer())
        .post(`/data-processing-agreements/${dpa.id}/dpo-approve`)
        .set(bearer(dpo.accessToken))
        .expect(201)
    ).body as DpaBody;
    expect(approved.dpoApprovedByUserId).toBe(dpo.userId);

    // a second approval attempt 409s.
    await request(app.getHttpServer())
      .post(`/data-processing-agreements/${dpa.id}/dpo-approve`)
      .set(bearer(dpo.accessToken))
      .expect(409);

    const nowReady = (
      await request(app.getHttpServer())
        .get(`/vendors/${vendor.id}/data-share-readiness`)
        .set(bearer(compliance.accessToken))
        .expect(200)
    ).body as ReadinessBody;
    expect(nowReady.ready).toBe(true);
    expect(nowReady.reasons).toEqual([]);

    const list = (
      await request(app.getHttpServer())
        .get(`/vendors/${vendor.id}/data-processing-agreements`)
        .set(bearer(compliance.accessToken))
        .expect(200)
    ).body as DpaBody[];
    expect(list.find((d) => d.id === dpa.id)).toBeTruthy();
  });

  /*
   * CORRECTED — 🔴 OWNER DECISION 167/14. Was:
   * `it('#71 — Low tier is data-share ready with no DPA at all')`, asserting
   * `readiness.ready === true` on the wire. True of the api then, and this is the THIRD place
   * that behaviour was pinned (the other two being `vendor.config.spec.ts` and
   * `vendor.service.spec.ts`).
   *
   * ⚠️ AND THIS ONE COULD ONLY HAVE BEEN FOUND BY `git grep`, NOT BY RUNNING ANYTHING. The api
   * e2e cannot run on this host — the recorded db-test credential failure — so CI step 27 is
   * where it would have gone red, after the branch looked green locally. Message 57's rule
   * applied over `apps/api/test` as well as `apps/web/e2e`, which is the half that was skipped
   * the time it cost a red run.
   */
  it('#71 — Low tier is NOT data-share ready with no DPA (167/14)', async () => {
    const app = await boot();
    const manager = await makeUser(
      app,
      'vendor-low-manager',
      'BRANCH_DEPARTMENT_MANAGER',
    );
    const vendor = (
      await request(app.getHttpServer())
        .post('/vendors')
        .set(bearer(manager.accessToken))
        .send({
          name: uniqueLabel('Low Risk Printer'),
          vendorType: 'printing_archiving',
        })
        .expect(201)
    ).body as VendorBody;
    await request(app.getHttpServer())
      .patch(`/vendors/${vendor.id}/risk-tier`)
      .set(bearer(manager.accessToken))
      .send({ riskTier: 'low' })
      .expect(200);

    const readiness = (
      await request(app.getHttpServer())
        .get(`/vendors/${vendor.id}/data-share-readiness`)
        .set(bearer(manager.accessToken))
        .expect(200)
    ).body as ReadinessBody;
    expect(readiness.ready).toBe(false);
    /*
     * 🔴 THE REASON IS A CODE NOW, BY OWNER DECISION 180 — and this assertion's own sentence had
     * predicted the half it got wrong.
     *
     * It said: «so a sentence reworded in the service fails here rather than leaving a screen
     * matching on prose that no longer exists». Exactly right about the hazard, and it was pinning
     * the PROSE — which `/vendors/[id]` rendered through an Arabic frame, the api's own ENGLISH on
     * an Arabic screen. ⚠️ And `check:error-sentences` read ZERO for it, because that census hunts
     * `.message` and these reasons ride a **200 BODY**.
     *
     * ⟶ `DataShareReadiness.reasons` is a CLOSED UNION of three codes, and the web keys its own
     * three sentences on them. ⛔ The field KEPT ITS NAME, because a rename makes the 422 builder
     * and the screen both a compile error somebody fixes with `.toString()`.
     *
     * The assertion is STRONGER for it: a code cannot be reworded, so this now pins the thing the
     * screen actually discriminates on.
     */
    expect(readiness.reasons).toEqual(['NO_SIGNED_DPA']);
  });

  it('#71 — walks termination -> access revocation, guarding order and double-execution', async () => {
    const app = await boot();
    const manager = await makeUser(
      app,
      'vendor-term-manager',
      'BRANCH_DEPARTMENT_MANAGER',
    );
    const vendor = (
      await request(app.getHttpServer())
        .post('/vendors')
        .set(bearer(manager.accessToken))
        .send({ name: uniqueLabel('Vendor To Terminate'), vendorType: 'other' })
        .expect(201)
    ).body as VendorBody;

    // access revocation before termination 422s.
    await request(app.getHttpServer())
      .post(`/vendors/${vendor.id}/revoke-access`)
      .set(bearer(manager.accessToken))
      .expect(422);

    // termination without the explicit attestation 422s.
    await request(app.getHttpServer())
      .post(`/vendors/${vendor.id}/terminate`)
      .set(bearer(manager.accessToken))
      .send({})
      .expect(422);

    const terminated = (
      await request(app.getHttpServer())
        .post(`/vendors/${vendor.id}/terminate`)
        .set(bearer(manager.accessToken))
        .send({ confirmDataReturnOrDestruction: true })
        .expect(201)
    ).body as VendorBody;
    expect(terminated.terminationDataReturnConfirmedAt).not.toBeNull();

    // a second termination 409s.
    await request(app.getHttpServer())
      .post(`/vendors/${vendor.id}/terminate`)
      .set(bearer(manager.accessToken))
      .send({ confirmDataReturnOrDestruction: true })
      .expect(409);

    const revoked = (
      await request(app.getHttpServer())
        .post(`/vendors/${vendor.id}/revoke-access`)
        .set(bearer(manager.accessToken))
        .expect(201)
    ).body as VendorBody;
    expect(revoked.accessRevokedAt).not.toBeNull();

    // a second revocation 409s.
    await request(app.getHttpServer())
      .post(`/vendors/${vendor.id}/revoke-access`)
      .set(bearer(manager.accessToken))
      .expect(409);
  });
});
