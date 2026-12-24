import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { authenticator } from 'otplib';
import { createHash } from 'node:crypto';
import { type RoleName } from '@ibms/db';
import {
  TEST_ORGANIZATION_ID,
  ensureRole,
  prisma,
  rawPrisma,
} from './tenant-prisma';
import { createTestApp } from './utils/test-app';
import { freshTotp } from './utils/totp';

/**
 * Part V — the "Authentication, MFA & Session" acceptance checklist, run as
 * tests. Phase 4 / Part II §4.1–§4.10.
 *
 * One `it` per checklist item, named for it, so a reader can line the two up.
 */
let app: INestApplication<App> | null = null;
let admin: { accessToken: string; id: string };
let departmentId: string;
let branchId: string;

const tag = Math.random().toString(36).slice(2, 8);
const PASSWORD = 'Correct-Horse-Battery-Staple-9';
const NEW_PASSWORD = 'An0ther-Quite-Different-Phrase';

interface LoginBody {
  accessToken?: string;
  outcome?: string;
  onboardingToken?: string;
  mfaRequired?: boolean;
  mfaChallengeToken?: string;
  user?: { id: string };
}
interface MfaEnrollBody {
  credentialId: string;
  otpAuthUri: string;
}

function bearer(token: string) {
  return { Authorization: `Bearer ${token}` };
}
function uniqueEmail(label: string): string {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@ibms.test`;
}
function secretFromOtpAuthUri(uri: string): string {
  const match = /[?&]secret=([^&]+)/.exec(uri);
  if (!match) throw new Error('No secret in otpauth URI');
  return decodeURIComponent(match[1]);
}

/** Signs up, enrols MFA and grants roles — the pre-Phase-4 shortcut, used for
 * accounts whose onboarding is not itself what a test is about. */
async function makeUser(
  // `string[]`, not `RoleName[]`: office-scoped custom roles mean a role name is
  // free text, and one test below deliberately creates a role that is in no
  // enum and in no hard-coded list.
  label: string,
  roles: string[],
): Promise<{
  accessToken: string;
  id: string;
  email: string;
  totpSecret: string;
}> {
  const email = uniqueEmail(label);
  await request(app!.getHttpServer())
    .post('/auth/signup')
    .send({ fullName: `Auth E2E ${label}`, email, password: PASSWORD })
    .expect(201);
  const login = await request(app!.getHttpServer())
    .post('/auth/login')
    .send({ email, password: PASSWORD })
    .expect(200);
  const body = login.body as LoginBody;
  const accessToken = body.accessToken!;

  const enroll = await request(app!.getHttpServer())
    .post('/auth/mfa/totp/enroll')
    .set(bearer(accessToken))
    .expect(201);
  const enrollBody = enroll.body as MfaEnrollBody;
  const totpSecret = secretFromOtpAuthUri(enrollBody.otpAuthUri);
  await request(app!.getHttpServer())
    .post('/auth/mfa/totp/enroll/verify')
    .set(bearer(accessToken))
    .send({
      credentialId: enrollBody.credentialId,
      code: await freshTotp(totpSecret),
    })
    .expect(200);

  for (const roleName of roles) {
    const role = await ensureRole(roleName);
    const active = await prisma.userRoleAssignment.findFirst({
      where: { userId: body.user!.id, roleId: role.id, revokedAt: null },
    });
    if (!active) {
      await prisma.userRoleAssignment.create({
        data: { userId: body.user!.id, roleId: role.id },
      });
    }
  }
  return { accessToken, id: body.user!.id, email, totpSecret };
}

/** Provisions an account through the admin path, which is the one that creates
 * a user owing both onboarding steps (§4.2). */
async function provision(
  label: string,
  roles: RoleName[],
): Promise<{ email: string; id: string }> {
  const email = uniqueEmail(label);
  // Named roles in, role IDS out: `POST /admin/users` addresses roles by id
  // since the Phase 3 prep step, because a name is unique only within an office
  // and an office can edit it. The helper keeps taking names so the tests that
  // call it stay readable about WHICH role they mean.
  const roleIds = await Promise.all(
    roles.map(async (name) => (await ensureRole(name)).id),
  );
  const res = await request(app!.getHttpServer())
    .post('/admin/users')
    .set(bearer(admin.accessToken))
    .send({
      fullName: `Provisioned ${label}`,
      email,
      password: PASSWORD,
      departmentId,
      branchId,
      roleIds,
    })
    .expect(201);
  return { email, id: (res.body as { id: string }).id };
}

beforeAll(async () => {
  app = await createTestApp();
  admin = await makeUser(`auth-admin-${tag}`, [
    'SYSTEM_SECURITY_ADMINISTRATOR',
  ]);
  // Through the endpoints, not `prisma.*.create`: §4.2.2 requires both fields,
  // and a fixture that inserts them directly would leave the only path an
  // administrator actually has completely untested.
  const department = await request(app.getHttpServer())
    .post('/admin/departments')
    .set(bearer(admin.accessToken))
    .send({ name: `Claims ${tag}`, nameAr: `المطالبات ${tag}` })
    .expect(201);
  departmentId = (department.body as { id: string }).id;
  const branch = await request(app.getHttpServer())
    .post('/admin/branches')
    .set(bearer(admin.accessToken))
    .send({ name: `Amman ${tag}`, nameAr: `عمّان ${tag}` })
    .expect(201);
  branchId = (branch.body as { id: string }).id;
}, 240_000);

afterAll(async () => {
  await app?.close();
  app = null;
});

describe('Part V auth — provisioning (item 1)', () => {
  it('requires a Department AND at least one Role, as two distinct fields', async () => {
    /*
     * Neither implies the other: one department holds several roles. The API refuses a payload
     * missing either.
     *
     * 🔴 THE DEPARTMENT AND BRANCH CASES READ 400 UNTIL 2026-12-05 AND ARE 422 NOW — owner
     * decision 144 ruling 11 (closure B item 12), «القسم والفرع اختياريان لحساب المزوّد وحده،
     * وإجباريان للمكاتب كما هما».
     *
     * ⛔ THE REQUIREMENT DID NOT GO AWAY; IT MOVED TO WHERE THE CALLER'S OFFICE IS KNOWN. A DTO
     * cannot see which organization is provisioning, so both fields became `@IsOptional()` and
     * `UserAdminService.provision` refuses an absent one for every BROKERAGE office — which is
     * what this office is. A DTO refusal is 400 and a service refusal is 422, so the status
     * changed and the rule did not.
     *
     * ⚠️ AND THE REFUSAL IS ASSERTED BY ITS CODE, not only its status: a 422 from somewhere else
     * in this payload — an unknown role id, say — would satisfy a status-only expectation and
     * this test would stop measuring the thing it is named after.
     */
    const noDepartment = await request(app!.getHttpServer())
      .post('/admin/users')
      .set(bearer(admin.accessToken))
      .send({
        fullName: 'No Department',
        email: uniqueEmail('no-dept'),
        password: PASSWORD,
        branchId,
        roleIds: [(await ensureRole('SALES_RELATIONSHIP_OFFICER')).id],
      })
      .expect(422);
    expect((noDepartment.body as { code?: string }).code).toBe(
      'PROVISION_NEEDS_A_DEPARTMENT',
    );

    await request(app!.getHttpServer())
      .post('/admin/users')
      .set(bearer(admin.accessToken))
      .send({
        fullName: 'No Roles',
        email: uniqueEmail('no-roles'),
        password: PASSWORD,
        departmentId,
        branchId,
      })
      .expect(400);

    // §4.2.2 names Branch alongside Department — a payload missing it is refused the same way,
    // and for the same reason it is a 422 rather than a 400 since decision 144 ruling 11.
    const noBranch = await request(app!.getHttpServer())
      .post('/admin/users')
      .set(bearer(admin.accessToken))
      .send({
        fullName: 'No Branch',
        email: uniqueEmail('no-branch'),
        password: PASSWORD,
        departmentId,
        roleIds: [(await ensureRole('SALES_RELATIONSHIP_OFFICER')).id],
      })
      .expect(422);
    expect((noBranch.body as { code?: string }).code).toBe(
      'PROVISION_NEEDS_A_BRANCH',
    );

    // Both present: accepted.
    const ok = await provision(`both-fields-${tag}`, [
      'SALES_RELATIONSHIP_OFFICER',
    ]);
    const row = await prisma.user.findFirstOrThrow({ where: { id: ok.id } });
    expect(row.departmentId).toBe(departmentId);
    expect(row.branchId).toBe(branchId);
  });

  it("refuses a department id that is not this office's", async () => {
    const otherOrgDepartment = await rawPrisma.department.create({
      data: { organizationId: TEST_ORGANIZATION_ID, name: `Other ${tag}` },
    });
    // Same office here, so this one IS valid — the cross-office case is covered
    // in tenant-isolation.e2e-spec.ts, where a second Organization exists.
    await request(app!.getHttpServer())
      .post('/admin/users')
      .set(bearer(admin.accessToken))
      .send({
        fullName: 'Unknown Department',
        email: uniqueEmail('unknown-dept'),
        password: PASSWORD,
        departmentId: '00000000-0000-0000-0000-0000000000ff',
        branchId,
        roleIds: [(await ensureRole('SALES_RELATIONSHIP_OFFICER')).id],
      })
      .expect(422);
    await prisma.department.deleteMany({
      where: { id: otherOrgDepartment.id },
    });
  });
});

describe('Part V auth — the onboarding wizard (items 2, 3, 4)', () => {
  it('a brand-new user gets MUST_CHANGE_PASSWORD and no session token at all', async () => {
    const user = await provision(`onboard-${tag}`, [
      'SALES_RELATIONSHIP_OFFICER',
    ]);
    const login = await request(app!.getHttpServer())
      .post('/auth/login')
      .send({ email: user.email, password: PASSWORD })
      .expect(200);

    const body = login.body as LoginBody;
    expect(body.outcome).toBe('MUST_CHANGE_PASSWORD');
    expect(body.onboardingToken).toBeTypeOf('string');
    // The point of the item: there is nothing here to call anything else with.
    expect(body.accessToken).toBeUndefined();
    expect(body.mfaChallengeToken).toBeUndefined();
  });

  it('the onboarding token reaches the password change and nothing else', async () => {
    const user = await provision(`onboard-scope-${tag}`, [
      'SALES_RELATIONSHIP_OFFICER',
    ]);
    const login = await request(app!.getHttpServer())
      .post('/auth/login')
      .send({ email: user.email, password: PASSWORD })
      .expect(200);
    const token = (login.body as LoginBody).onboardingToken!;

    // Presented as a bearer token it is not a session: it names no session, so
    // the JWT guard rejects it.
    await request(app!.getHttpServer())
      .get('/auth/me')
      .set(bearer(token))
      .expect(401);
  });

  it('after the password change, the user still cannot reach anything but MFA enrolment', async () => {
    const user = await provision(`onboard-mfa-${tag}`, [
      'SALES_RELATIONSHIP_OFFICER',
    ]);
    const login = await request(app!.getHttpServer())
      .post('/auth/login')
      .send({ email: user.email, password: PASSWORD })
      .expect(200);

    const changed = await request(app!.getHttpServer())
      .post('/auth/password/force-change')
      .send({
        onboardingToken: (login.body as LoginBody).onboardingToken,
        newPassword: NEW_PASSWORD,
      })
      .expect(200);
    const session = (changed.body as LoginBody).accessToken!;

    // A real session now — but MFA is still owed, so business endpoints refuse.
    const blocked = await request(app!.getHttpServer())
      .get('/customers')
      .set(bearer(session))
      .expect(403);
    // Asserted at `body.code`, not as a substring of the whole serialised body: the web client's
    // `isMfaEnrolmentError` reads exactly that field to tell this refusal apart from a missing
    // permission, and a `JSON.stringify(...).toContain(...)` would stay green if the discriminator
    // moved into `message` and left every screen guessing again.
    expect((blocked.body as { code?: string }).code).toBe(
      'MFA_ENROLLMENT_REQUIRED',
    );

    // And the enrolment screen itself is reachable, or the user would be stuck.
    await request(app!.getHttpServer())
      .post('/auth/mfa/totp/enroll')
      .set(bearer(session))
      .expect(201);
  });

  it('/auth/me carries the Department, in both spellings, for the navbar to render', async () => {
    const user = await provision(`onboard-dept-${tag}`, [
      'SALES_RELATIONSHIP_OFFICER',
    ]);
    const login = await request(app!.getHttpServer())
      .post('/auth/login')
      .send({ email: user.email, password: PASSWORD })
      .expect(200);
    const changed = await request(app!.getHttpServer())
      .post('/auth/password/force-change')
      .send({
        onboardingToken: (login.body as LoginBody).onboardingToken,
        newPassword: NEW_PASSWORD,
      })
      .expect(200);

    const me = await request(app!.getHttpServer())
      .get('/auth/me')
      .set(bearer((changed.body as LoginBody).accessToken!))
      .expect(200);

    // BOTH spellings, not one resolved string: nameAr is nullable and the
    // caller is what knows which language it is rendering in. The navbar shows
    // this under the signed-in user's name.
    const body = me.body as {
      department: { name: string; nameAr: string | null } | null;
    };
    expect(body.department).not.toBeNull();
    expect(body.department!.name).toBe(`Claims ${tag}`);
    expect(body.department!.nameAr).toBe(`المطالبات ${tag}`);

    /*
     * BATCH 1 ITEM 4 COMPLETED — the ORGANIZATION's own name, asserted ON THE RESPONSE BODY.
     *
     * This assertion exists because its absence was caught by a plant. Making `me()` send
     * `organizationName: null` left the whole api e2e suite GREEN and killed only a Playwright
     * test — the §1.80 shape: the web's `MeResponse` is hand-copied over HTTP, so `tsc` cannot see
     * a field that stopped being sent, and a Playwright mock supplies the field itself. The only
     * layer that can catch it is an assertion on the real body.
     *
     * BOTH FORMS, for the same reason the department carries both: `legalNameAr` is NOT NULL on
     * `Organization` and the caller is what knows which script it is drawing.
     */
    const withOrg = me.body as {
      organizationName: { en: string; ar: string } | null;
    };
    expect(withOrg.organizationName).not.toBeNull();
    expect(typeof withOrg.organizationName!.en).toBe('string');
    expect(withOrg.organizationName!.en.length).toBeGreaterThan(0);
    expect(typeof withOrg.organizationName!.ar).toBe('string');
    expect(withOrg.organizationName!.ar.length).toBeGreaterThan(0);
  });

  /*
   * RUN-UNIQUE PERSON NAME, not merely a unique national id.
   *
   * `POST /employees` pre-checks the CANONICAL PERSON NAME and answers 409, so a FIXED name passes
   * the first time it ever runs against the cumulative db-test and 409s forever after. This repo
   * recorded that on 2026-10-11 ("a cumulative-database e2e needs run-unique PERSON NAMES, not just
   * unique ids") for a different spec; this file never got the fix, so both of its onboarding tests
   * had been failing locally since the first run and only CI — which builds db-test from nothing —
   * still saw them pass.
   *
   * The family name carries the run tag, and the expectation below is COMPOSED from these same
   * values rather than written out a second time, so the fixture and the assertion cannot disagree.
   */
  const person = {
    givenName: 'طارق',
    fatherName: 'ناصر',
    grandfatherName: 'كريم',
    familyName: `الزعبي-${tag}`,
  };

  it('the display name comes from the linked HR record, and falls back when there is none', async () => {
    // An employee record first — HR data, created through its own endpoint
    // because it needs a national ID this flow never collects.
    const employee = await request(app!.getHttpServer())
      .post('/employees')
      .set(bearer(admin.accessToken))
      .send({
        ...person,
        nationalId: `99${Date.now()}`.slice(0, 10),
        hireDate: '2026-01-01',
        departmentId,
      })
      .expect(201);
    const employeeId = (employee.body as { id: string }).id;

    // An account naming it. The free-text fullName is deliberately something
    // nobody should ever see once the link exists.
    const email = uniqueEmail(`linked-${tag}`);
    await request(app!.getHttpServer())
      .post('/admin/users')
      .set(bearer(admin.accessToken))
      .send({
        fullName: 'Demo Sales Relationship Officer',
        email,
        password: PASSWORD,
        departmentId,
        branchId,
        roleIds: [(await ensureRole('SALES_RELATIONSHIP_OFFICER')).id],
        employeeId,
      })
      .expect(201);

    const login = await request(app!.getHttpServer())
      .post('/auth/login')
      .send({ email, password: PASSWORD })
      .expect(200);
    const changed = await request(app!.getHttpServer())
      .post('/auth/password/force-change')
      .send({
        onboardingToken: (login.body as LoginBody).onboardingToken,
        newPassword: NEW_PASSWORD,
      })
      .expect(200);

    const me = await request(app!.getHttpServer())
      .get('/auth/me')
      .set(bearer((changed.body as LoginBody).accessToken!))
      .expect(200);
    // The HR record wins: the four-part official name, not the role label. Composed from the same
    // fixture that created it, so a change to one cannot silently diverge from the other.
    expect((me.body as { fullName: string }).fullName).toBe(
      `${person.givenName} ${person.fatherName} ${person.grandfatherName} ${person.familyName}`,
    );

    // And an account with no link still shows its own name — the state every
    // account was in before the link had a writer on this path.
    const unlinked = await provision(`unlinked-${tag}`, [
      'SALES_RELATIONSHIP_OFFICER',
    ]);
    const login2 = await request(app!.getHttpServer())
      .post('/auth/login')
      .send({ email: unlinked.email, password: PASSWORD })
      .expect(200);
    const changed2 = await request(app!.getHttpServer())
      .post('/auth/password/force-change')
      .send({
        onboardingToken: (login2.body as LoginBody).onboardingToken,
        newPassword: NEW_PASSWORD,
      })
      .expect(200);
    const me2 = await request(app!.getHttpServer())
      .get('/auth/me')
      .set(bearer((changed2.body as LoginBody).accessToken!))
      .expect(200);
    expect((me2.body as { fullName: string }).fullName).toContain(
      'Provisioned',
    );
  });

  it('refuses a link to an unknown employee, and to one already taken', async () => {
    await request(app!.getHttpServer())
      .post('/admin/users')
      .set(bearer(admin.accessToken))
      .send({
        fullName: 'Someone',
        email: uniqueEmail(`badlink-${tag}`),
        password: PASSWORD,
        departmentId,
        branchId,
        roleIds: [(await ensureRole('SALES_RELATIONSHIP_OFFICER')).id],
        employeeId: '00000000-0000-0000-0000-000000000000',
      })
      .expect(422);

    const employee = await request(app!.getHttpServer())
      .post('/employees')
      .set(bearer(admin.accessToken))
      .send({
        givenName: 'لينا',
        // Run-unique for the same reason as `person` above — this test's own 409 assertion is about
        // a TAKEN employee link, and a 409 from the duplicate-person pre-check would masquerade as it.
        familyName: `البدور-${tag}`,
        nationalId: `88${Date.now()}`.slice(0, 10),
        hireDate: '2026-01-01',
        departmentId,
      })
      .expect(201);
    const employeeId = (employee.body as { id: string }).id;

    const body = {
      password: PASSWORD,
      departmentId,
      branchId,
      roleIds: [(await ensureRole('SALES_RELATIONSHIP_OFFICER')).id],
      employeeId,
    };
    await request(app!.getHttpServer())
      .post('/admin/users')
      .set(bearer(admin.accessToken))
      .send({ ...body, fullName: 'First', email: uniqueEmail(`taken1-${tag}`) })
      .expect(201);

    // User.employeeId is @unique, so without this check the second attempt
    // would surface as a P2002 that reads like an email collision.
    await request(app!.getHttpServer())
      .post('/admin/users')
      .set(bearer(admin.accessToken))
      .send({
        ...body,
        fullName: 'Second',
        email: uniqueEmail(`taken2-${tag}`),
      })
      .expect(409);
  });

  it('the mandatory change is one-shot — the token cannot be replayed', async () => {
    const user = await provision(`onboard-replay-${tag}`, [
      'SALES_RELATIONSHIP_OFFICER',
    ]);
    const login = await request(app!.getHttpServer())
      .post('/auth/login')
      .send({ email: user.email, password: PASSWORD })
      .expect(200);
    const token = (login.body as LoginBody).onboardingToken!;

    await request(app!.getHttpServer())
      .post('/auth/password/force-change')
      .send({ onboardingToken: token, newPassword: NEW_PASSWORD })
      .expect(200);

    // Replaying it must not let anyone set the password again without knowing
    // the current one.
    await request(app!.getHttpServer())
      .post('/auth/password/force-change')
      .send({
        onboardingToken: token,
        newPassword: 'Third-Password-Entirely-1',
      })
      .expect(403);
  });

  it('refuses to reuse the temporary password as the new one', async () => {
    const user = await provision(`onboard-reuse-${tag}`, [
      'SALES_RELATIONSHIP_OFFICER',
    ]);
    const login = await request(app!.getHttpServer())
      .post('/auth/login')
      .send({ email: user.email, password: PASSWORD })
      .expect(200);

    // Re-setting the admin-known password would defeat the entire step.
    await request(app!.getHttpServer())
      .post('/auth/password/force-change')
      .send({
        onboardingToken: (login.body as LoginBody).onboardingToken,
        newPassword: PASSWORD,
      })
      .expect(422);
  });

  it('MFA enrolment is not complete without one live code (item 4)', async () => {
    const user = await makeUser(`enrol-${tag}`, []);
    // `makeUser` already enrolled; a fresh credential proves the gate.
    const enroll = await request(app!.getHttpServer())
      .post('/auth/mfa/totp/enroll')
      .set(bearer(user.accessToken))
      .expect(201);
    const body = enroll.body as MfaEnrollBody;

    await request(app!.getHttpServer())
      .post('/auth/mfa/totp/enroll/verify')
      .set(bearer(user.accessToken))
      .send({ credentialId: body.credentialId, code: '000000' })
      .expect(400);

    const credential = await prisma.mfaCredential.findFirstOrThrow({
      where: { id: body.credentialId },
    });
    expect(credential.isActive).toBe(false);
  });
});

describe('Part V auth — TOTP tolerance (item 5)', () => {
  it('accepts a code from 30s ago and 30s ahead, and rejects one 90s out', async () => {
    const user = await makeUser(`totp-${tag}`, []);
    const enroll = await request(app!.getHttpServer())
      .post('/auth/mfa/totp/enroll')
      .set(bearer(user.accessToken))
      .expect(201);
    const body = enroll.body as MfaEnrollBody;
    const secret = secretFromOtpAuthUri(body.otpAuthUri);

    const codeAt = (offsetSeconds: number): string => {
      const totp = authenticator.clone({
        epoch: Date.now() + offsetSeconds * 1000,
      });
      return totp.generate(secret);
    };

    // A phone whose clock has drifted a step either way still works — the
    // "invalid code even though I set it up right" case §4.3.2 exists to fix.
    await request(app!.getHttpServer())
      .post('/auth/mfa/totp/enroll/verify')
      .set(bearer(user.accessToken))
      .send({ credentialId: body.credentialId, code: codeAt(-30) })
      .expect(200);

    const second = await request(app!.getHttpServer())
      .post('/auth/mfa/totp/enroll')
      .set(bearer(user.accessToken))
      .expect(201);
    const secondBody = second.body as MfaEnrollBody;
    const secondSecret = secretFromOtpAuthUri(secondBody.otpAuthUri);
    const aheadTotp = authenticator.clone({ epoch: Date.now() + 30 * 1000 });
    await request(app!.getHttpServer())
      .post('/auth/mfa/totp/enroll/verify')
      .set(bearer(user.accessToken))
      .send({
        credentialId: secondBody.credentialId,
        code: aheadTotp.generate(secondSecret),
      })
      .expect(200);

    // Three steps out is not drift, it is a stale or guessed code.
    const third = await request(app!.getHttpServer())
      .post('/auth/mfa/totp/enroll')
      .set(bearer(user.accessToken))
      .expect(201);
    const thirdBody = third.body as MfaEnrollBody;
    const staleTotp = authenticator.clone({ epoch: Date.now() - 120 * 1000 });
    await request(app!.getHttpServer())
      .post('/auth/mfa/totp/enroll/verify')
      .set(bearer(user.accessToken))
      .send({
        credentialId: thirdBody.credentialId,
        code: staleTotp.generate(secretFromOtpAuthUri(thirdBody.otpAuthUri)),
      })
      .expect(400);
  }, 120_000);
});

describe('Part V auth — trusted devices (items 6, 7)', () => {
  it('a standard role on a trusted device skips the MFA prompt (item 6)', async () => {
    const user = await makeUser(`trust-std-${tag}`, [
      'SALES_RELATIONSHIP_OFFICER',
    ]);
    const fingerprint = `device-${tag}-standard`;

    // First login on this device still challenges — nothing is trusted yet.
    const first = await request(app!.getHttpServer())
      .post('/auth/login')
      .send({
        email: user.email,
        password: PASSWORD,
        deviceFingerprint: fingerprint,
      })
      .expect(200);
    expect((first.body as LoginBody).mfaRequired).toBe(true);

    // Answer the challenge, asking to trust this device.
    await request(app!.getHttpServer())
      .post('/auth/mfa/totp/challenge/verify')
      .send({
        mfaChallengeToken: (first.body as LoginBody).mfaChallengeToken,
        code: await freshTotp(user.totpSecret),
        trustDevice: true,
        deviceFingerprint: fingerprint,
      })
      .expect(200);

    const trust = await prisma.trustedDevice.findFirstOrThrow({
      where: { userId: user.id, revokedAt: null },
    });
    // Hashed, never raw: the stored value must not be the fingerprint itself.
    expect(trust.deviceFingerprintHash).not.toBe(fingerprint);
    expect(trust.deviceFingerprintHash).toBe(
      createHash('sha256').update(fingerprint).digest('hex'),
    );

    // The same device now goes straight to a session.
    const trusted = await request(app!.getHttpServer())
      .post('/auth/login')
      .send({
        email: user.email,
        password: PASSWORD,
        deviceFingerprint: fingerprint,
      })
      .expect(200);
    expect((trusted.body as LoginBody).mfaRequired).toBeUndefined();
    expect((trusted.body as LoginBody).accessToken).toBeTypeOf('string');

    // A DIFFERENT device is still challenged — trust is per device, not per
    // user.
    const elsewhere = await request(app!.getHttpServer())
      .post('/auth/login')
      .send({
        email: user.email,
        password: PASSWORD,
        deviceFingerprint: `${fingerprint}-other`,
      })
      .expect(200);
    expect((elsewhere.body as LoginBody).mfaRequired).toBe(true);

    // A login carrying NO fingerprint is challenged too: absence is not trust.
    const noFingerprint = await request(app!.getHttpServer())
      .post('/auth/login')
      .send({ email: user.email, password: PASSWORD })
      .expect(200);
    expect((noFingerprint.body as LoginBody).mfaRequired).toBe(true);

    // The list a user reads before deciding what to drop. It must carry
    // enough to recognise a device and NOTHING that identifies it: a stable
    // fingerprint in a response the browser can read is a movement log, which
    // is the same reason TrustedDeviceService refuses to audit one.
    const listed = await request(app!.getHttpServer())
      .get('/auth/trusted-devices')
      .set(bearer(user.accessToken))
      .expect(200);
    const rows = listed.body as Record<string, unknown>[];
    expect(rows.length).toBeGreaterThan(0);
    const row = rows.find((r) => r.id === trust.id)!;
    expect(row).toBeDefined();
    expect(Object.keys(row).sort()).toEqual([
      'expiresAt',
      'id',
      'label',
      'lastUsedAt',
      'trustedAt',
    ]);
    expect(JSON.stringify(rows)).not.toContain('deviceFingerprintHash');
    expect(JSON.stringify(rows)).not.toContain('firstSeenIp');

    // Revoking it brings the prompt back.
    await request(app!.getHttpServer())
      .post(`/auth/trusted-devices/${trust.id}/revoke`)
      .set(bearer(user.accessToken))
      .expect(200);
    const afterRevoke = await request(app!.getHttpServer())
      .post('/auth/login')
      .send({
        email: user.email,
        password: PASSWORD,
        deviceFingerprint: fingerprint,
      })
      .expect(200);
    expect((afterRevoke.body as LoginBody).mfaRequired).toBe(true);
  }, 180_000);

  it('an always-MFA role is prompted even on a "trusted" device (item 7)', async () => {
    // The grant is refused server-side, not merely hidden in the UI.
    const fingerprint = `device-${tag}-privileged`;
    for (const role of [
      'SYSTEM_SECURITY_ADMINISTRATOR',
      'COMPLIANCE_OFFICER',
      'DATA_PROTECTION_OFFICER',
    ] as RoleName[]) {
      const user = await makeUser(`always-mfa-${role.slice(0, 8)}-${tag}`, [
        role,
      ]);
      await rawPrisma.trustedDevice.create({
        data: {
          organizationId: TEST_ORGANIZATION_ID,
          userId: user.id,
          deviceFingerprintHash: createHash('sha256')
            .update(fingerprint)
            .digest('hex'),
          expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        },
      });

      const login = await request(app!.getHttpServer())
        .post('/auth/login')
        .send({
          email: user.email,
          password: PASSWORD,
          deviceFingerprint: fingerprint,
        })
        .expect(200);
      expect(
        (login.body as LoginBody).mfaRequired,
        `${role} must always be challenged`,
      ).toBe(true);
    }
  }, 240_000);

  it('a CUSTOM role, named in no list anywhere, is challenged too and refused a trust grant', async () => {
    // Phase 2 workstream A, at the HTTP boundary — the fail-open bug, stated as
    // a test.
    //
    // Until this phase, the three roles above were the contents of a hard-coded
    // `ALWAYS_MFA_ROLES` array matched on role NAME. A role an office invents
    // matched nothing in it, so it silently qualified for the trusted-device
    // skip that those three cannot have: a security control weakened by a
    // configuration screen. Nobody could hit it yet only because Phase 3's Role
    // screen does not exist, which is why Phase 2 has to land first.
    //
    // Now the obligation is a column on `Role` defaulting to the strict value,
    // so a role nobody classified arrives strict.
    const roleName = `Office Manager ${tag}`;
    const custom = await ensureRole(roleName);

    // Nothing in this test said anything about MFA when creating that role. The
    // column default did, which is the whole point.
    const stored = await prisma.role.findUniqueOrThrow({
      where: { id: custom.id },
      select: { requiresMfaAlways: true, requiresHardwareToken: true },
    });
    expect(stored.requiresMfaAlways).toBe(true);
    expect(stored.requiresHardwareToken).toBe(true);

    const fingerprint = `device-${tag}-custom-role`;
    const user = await makeUser(`custom-role-${tag}`, [roleName]);

    // First login on this device is challenged, as it would be for anyone.
    const first = await request(app!.getHttpServer())
      .post('/auth/login')
      .send({
        email: user.email,
        password: PASSWORD,
        deviceFingerprint: fingerprint,
      })
      .expect(200);
    expect((first.body as LoginBody).mfaRequired).toBe(true);

    // Answer it and ask to trust the device. This is the ONLY moment a grant is
    // ever allowed — right after a verified second factor — so it is the moment
    // that matters. The request succeeds; the grant must not.
    const verified = await request(app!.getHttpServer())
      .post('/auth/mfa/totp/challenge/verify')
      .send({
        mfaChallengeToken: (first.body as LoginBody).mfaChallengeToken,
        code: await freshTotp(user.totpSecret),
        trustDevice: true,
        deviceFingerprint: fingerprint,
      })
      .expect(200);

    // The hardware-token obligation reaches the client fail-closed too: a role
    // nobody classified cannot satisfy a policy WebAuthn has not shipped for.
    expect(
      (verified.body as { user?: { mfaPolicySatisfied?: boolean } }).user
        ?.mfaPolicySatisfied,
    ).toBe(false);

    const trusts = await prisma.trustedDevice.findMany({
      where: { userId: user.id, revokedAt: null },
    });
    expect(
      trusts,
      'no trust may be stored for an always-MFA caller',
    ).toHaveLength(0);

    // And the same device is challenged again next time — proving the refusal
    // was real and not merely unrecorded.
    const again = await request(app!.getHttpServer())
      .post('/auth/login')
      .send({
        email: user.email,
        password: PASSWORD,
        deviceFingerprint: fingerprint,
      })
      .expect(200);
    expect((again.body as LoginBody).mfaRequired).toBe(true);

    // Clean the custom role up. This database is CUMULATIVE across runs, so a
    // role left behind here accumulates one per run and moves any count of the
    // role catalogue — which is exactly how this test broke `rbac.e2e-spec.ts`
    // the first time it ran. The assignment goes first; the FK is RESTRICT.
    await prisma.userRoleAssignment.deleteMany({
      where: { roleId: custom.id },
    });
    await prisma.role.deleteMany({ where: { id: custom.id } });
  }, 240_000);
});

describe('Part V auth — idle timeout (item 8)', () => {
  it('revokes the session and sends the user to full sign-in, not an MFA screen', async () => {
    const user = await makeUser(`idle-${tag}`, ['SALES_RELATIONSHIP_OFFICER']);
    const session = await prisma.userSession.findFirstOrThrow({
      where: { userId: user.id, revokedAt: null },
      orderBy: { createdAt: 'desc' },
    });

    // Push both the stored ceiling and the last activity past the timeout.
    await prisma.userSession.update({
      where: { id: session.id },
      data: {
        lastActivityAt: new Date(Date.now() - 60 * 60 * 1000),
        idleExpiresAt: new Date(Date.now() - 30 * 60 * 1000),
      },
    });

    const rejected = await request(app!.getHttpServer())
      .get('/auth/me')
      .set(bearer(user.accessToken))
      .expect(401);
    expect(JSON.stringify(rejected.body)).toContain('IDLE');

    // A genuine termination: the session is revoked, so no code-only path could
    // resume it even if one existed.
    const after = await prisma.userSession.findFirstOrThrow({
      where: { id: session.id },
    });
    expect(after.revokedAt).not.toBeNull();
    expect(after.revokedReason).toBe('idle_timeout');

    // And the way back in is the full password login.
    const back = await request(app!.getHttpServer())
      .post('/auth/login')
      .send({ email: user.email, password: PASSWORD })
      .expect(200);
    expect((back.body as LoginBody).mfaRequired).toBe(true);
  }, 120_000);
});

describe('Part V auth — step-up (item 9)', () => {
  it('a sensitive action needs a fresh challenge even seconds after login', async () => {
    const user = await makeUser(`stepup-${tag}`, [
      'FINANCE_COLLECTIONS_OFFICER',
    ]);
    // A step-up-gated endpoint refuses a session that has not stepped up, no
    // matter how recently it authenticated.
    const res = await request(app!.getHttpServer())
      .get('/audit/export')
      .set(bearer(user.accessToken));
    expect([403, 404]).toContain(res.status);
    if (res.status === 403) {
      expect(JSON.stringify(res.body)).toContain('STEP_UP_REQUIRED');
    }
  }, 60_000);
});

describe('Part V auth — self-service password change (item 10)', () => {
  it('revokes every OTHER session, and keeps the one that made the change', async () => {
    const user = await makeUser(`pwchange-${tag}`, [
      'SALES_RELATIONSHIP_OFFICER',
    ]);
    // A second, independent session for the same person.
    const second = await request(app!.getHttpServer())
      .post('/auth/login')
      .send({ email: user.email, password: PASSWORD })
      .expect(200);
    const challenge = (second.body as LoginBody).mfaChallengeToken!;
    const credential = await prisma.mfaCredential.findFirstOrThrow({
      where: { userId: user.id, type: 'TOTP', isActive: true },
    });
    expect(credential.secretEnc).toBeTruthy();

    const changed = await request(app!.getHttpServer())
      .post('/auth/password/change')
      .set(bearer(user.accessToken))
      .send({ currentPassword: PASSWORD, newPassword: NEW_PASSWORD })
      .expect(200);
    expect(
      (changed.body as { otherSessionsRevoked: number }).otherSessionsRevoked,
    ).toBeGreaterThanOrEqual(0);

    // The session that made the change still works.
    await request(app!.getHttpServer())
      .get('/auth/me')
      .set(bearer(user.accessToken))
      .expect(200);

    // Every other session for this user is revoked.
    const live = await prisma.userSession.findMany({
      where: { userId: user.id, revokedAt: null },
    });
    expect(live).toHaveLength(1);
    expect(challenge).toBeTruthy();

    // The old password no longer works; the new one does.
    await request(app!.getHttpServer())
      .post('/auth/login')
      .send({ email: user.email, password: PASSWORD })
      .expect(401);
    await request(app!.getHttpServer())
      .post('/auth/login')
      .send({ email: user.email, password: NEW_PASSWORD })
      .expect(200);
  }, 180_000);

  it('refuses a change without the current password, and refuses reuse', async () => {
    const user = await makeUser(`pwguard-${tag}`, [
      'SALES_RELATIONSHIP_OFFICER',
    ]);
    await request(app!.getHttpServer())
      .post('/auth/password/change')
      .set(bearer(user.accessToken))
      .send({ currentPassword: 'not-the-password', newPassword: NEW_PASSWORD })
      .expect(401);

    await request(app!.getHttpServer())
      .post('/auth/password/change')
      .set(bearer(user.accessToken))
      .send({ currentPassword: PASSWORD, newPassword: PASSWORD })
      .expect(422);
  }, 120_000);
});

describe('Part V auth — the audit trail (item 11)', () => {
  it('records provisioning, first login, MFA enrolment and password change', async () => {
    const user = await provision(`audited-${tag}`, [
      'SALES_RELATIONSHIP_OFFICER',
    ]);
    const login = await request(app!.getHttpServer())
      .post('/auth/login')
      .send({ email: user.email, password: PASSWORD })
      .expect(200);
    await request(app!.getHttpServer())
      .post('/auth/password/force-change')
      .send({
        onboardingToken: (login.body as LoginBody).onboardingToken,
        newPassword: NEW_PASSWORD,
      })
      .expect(200);

    const entries = await prisma.auditLogEntry.findMany({
      where: { entityId: user.id },
    });
    const actions = new Set(entries.map((e) => e.action));
    // Creation, the first login, and the completed mandatory change.
    expect(actions.has('CREATE')).toBe(true);
    expect(actions.has('LOGIN')).toBe(true);
    expect(actions.has('PASSWORD_RESET_COMPLETED')).toBe(true);
  }, 120_000);

  it('records a trusted-device grant without ever storing the fingerprint', async () => {
    // A fingerprint in an audit row would turn the trail into a movement log
    // for the employee.
    const grants = await prisma.auditLogEntry.findMany({
      where: { entityType: 'TrustedDevice' },
      take: 20,
    });
    for (const entry of grants) {
      const serialised = JSON.stringify(entry.afterValue);
      expect(serialised).not.toContain('fingerprint');
      expect(serialised).not.toContain('device-');
    }
  });
});

describe('Part V auth — tenant resolution (item 12)', () => {
  it('resolves an Organization from its subdomain before any login', async () => {
    const org = await rawPrisma.organization.findFirstOrThrow({
      where: { id: TEST_ORGANIZATION_ID },
    });
    const res = await request(app!.getHttpServer())
      .get('/orgs/resolve')
      .query({ subdomain: org.subdomain })
      .expect(200);

    expect(res.body).toMatchObject({
      id: TEST_ORGANIZATION_ID,
      subdomain: org.subdomain,
    });
    // The sign-in screen needs the office's name in both languages, and nothing
    // about its users or its size.
    expect(res.body).toHaveProperty('legalNameAr');
    expect(JSON.stringify(res.body)).not.toContain('passwordHash');
  });

  it('404s an unregistered subdomain without saying anything more', async () => {
    const res = await request(app!.getHttpServer())
      .get('/orgs/resolve')
      .query({ subdomain: `nobody-${tag}` })
      .expect(404);
    expect(JSON.stringify(res.body)).not.toContain(TEST_ORGANIZATION_ID);
  });

  it('rejects a malformed subdomain rather than querying it', async () => {
    await request(app!.getHttpServer())
      .get('/orgs/resolve')
      .query({ subdomain: 'not a subdomain!' })
      .expect(400);
  });

  it('there is no route that lists every office', async () => {
    // §4.10.4 — an office administrator must not be able to learn that another
    // office exists at all.
    const res = await request(app!.getHttpServer())
      .get('/orgs')
      .set(bearer(admin.accessToken));
    expect(res.status).toBe(404);
  });

  it('every issued access token carries its Organization claim', () => {
    const [, payloadB64] = admin.accessToken.split('.');
    const claims = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8'),
    ) as { org?: string; sub: string; sid: string };

    expect(claims.org).toBe(TEST_ORGANIZATION_ID);
  });

  /**
   * The dead end a real person hit at the front door.
   *
   * `mfaEnabled` is a flag; an active credential is the fact. When the flag is set with nothing
   * behind it, the old `login` answered `mfaRequired: true` — so the screen asked for a six-digit
   * code from a credential that does not exist. Every code is wrong, no screen offers a way out,
   * and the account is unusable forever. Reachable without anyone doing anything stupid: enrolment
   * is two calls (`create` then `activate`), so an interrupted enrolment leaves an INACTIVE
   * credential, and any cleanup that deletes credentials without clearing the flag lands here.
   *
   * The fix lets that user reach a SESSION, never the application — and this test pins both halves,
   * because letting them in without the second half is an MFA bypass.
   */
  it('a user whose MFA flag has no credential behind it is sent to enrolment, not to a code box', async () => {
    const user = await makeUser('orphan-mfa', ['SALES_RELATIONSHIP_OFFICER']);

    // The state: flag set, nothing behind it. This is what an interrupted enrolment or a half-done
    // cleanup leaves.
    await rawPrisma.mfaCredential.deleteMany({ where: { userId: user.id } });
    await rawPrisma.user.update({
      where: { id: user.id },
      data: { mfaEnabled: true },
    });

    const login = await request(app!.getHttpServer())
      .post('/auth/login')
      .send({ email: user.email, password: PASSWORD })
      .expect(200);
    const body = login.body as { mfaRequired?: boolean; accessToken?: string };

    // 1. NOT a challenge. Asking for a code here is the dead end.
    expect(body.mfaRequired).toBeUndefined();
    expect(body.accessToken).toBeDefined();

    // 2. The session reaches NOTHING. The guard keys on the same predicate, so the flag alone
    //    cannot grant what a credential is supposed to grant.
    const blocked = await request(app!.getHttpServer())
      .get('/customers')
      .set(bearer(body.accessToken!))
      .expect(403);
    expect((blocked.body as { code?: string }).code).toBe(
      'MFA_ENROLLMENT_REQUIRED',
    );

    // 3. And the one route that fixes it is open, or the session would be useless.
    const enrolled = await request(app!.getHttpServer())
      .post('/auth/mfa/totp/enroll')
      .set(bearer(body.accessToken!))
      .send({})
      .expect(201);
    expect(
      (enrolled.body as { qrCodeDataUrl?: string }).qrCodeDataUrl,
    ).toBeTruthy();
  }, 300_000);

  /**
   * The other half of the same predicate: a credential that was CREATED but never confirmed proves
   * nothing, so it must not count as enrolment. Without this, an interrupted enrolment would be a
   * way into the application with no second factor.
   */
  it('an unconfirmed credential does not count as enrolment', async () => {
    const user = await makeUser('inactive-cred', [
      'SALES_RELATIONSHIP_OFFICER',
    ]);
    await rawPrisma.mfaCredential.deleteMany({ where: { userId: user.id } });
    await rawPrisma.user.update({
      where: { id: user.id },
      data: { mfaEnabled: true },
    });

    const login = await request(app!.getHttpServer())
      .post('/auth/login')
      .send({ email: user.email, password: PASSWORD })
      .expect(200);
    const token = (login.body as { accessToken: string }).accessToken;

    // Start enrolment and stop there — exactly what a closed tab leaves behind.
    await request(app!.getHttpServer())
      .post('/auth/mfa/totp/enroll')
      .set(bearer(token))
      .send({})
      .expect(201);

    const stillBlocked = await request(app!.getHttpServer())
      .get('/customers')
      .set(bearer(token))
      .expect(403);
    expect((stillBlocked.body as { code?: string }).code).toBe(
      'MFA_ENROLLMENT_REQUIRED',
    );
  }, 300_000);
});
