import { afterAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { ensureRole, prisma, TEST_ORGANIZATION_ID } from './tenant-prisma';
import { createTestApp } from './utils/test-app';
import { freshTotp } from './utils/totp';
import { CONCURRENT_RENEWAL_SECONDS } from '../src/modules/auth/concurrent-renewal.config';

const PASSWORD = 'Correct-Horse-Battery-Staple-9';

interface IssuedSessionBody {
  accessToken: string;
  user: { id: string; email: string; mfaEnabled: boolean };
}
interface MfaChallengeBody {
  mfaRequired: true;
  mfaChallengeToken: string;
}
interface MeBody {
  email: string;
  mfaEnabled: boolean;
  languagePreference: 'AR' | 'EN';
  permissions: string[];
}
interface ForgotPasswordBody {
  devResetToken?: string;
}
interface MfaEnrollBody {
  credentialId: string;
  otpAuthUri: string;
}
interface SecurityConfigBody {
  idleTimeoutMinutes: number;
}

/*
 * OWNER DECISION 47 — the seven numbers `/settings/security` now renders, asserted ON THE RESPONSE
 * BODY because that is the one layer a mock cannot replace.
 *
 * `apps/web/lib/auth/auth-api.ts` declares its own `SecurityConfig` interface over this HTTP
 * response. TypeScript cannot check a hand-copied interface against a payload, and a Playwright
 * fixture supplies whatever the screen reads — which is exactly how the customer-import panel came
 * to throw on every successful import for three weeks while both suites stayed green. So a renamed
 * or dropped column has to fail HERE.
 */
const SECURITY_CONFIG_FIELDS = [
  'accessTokenTtlMinutes',
  'hardLogoutAfterIdleMinutes',
  'idleTimeoutMinutes',
  'lockoutMinutes',
  'maxFailedLoginAttempts',
  'refreshTokenTtlDays',
  'stepUpMaxAgeMinutes',
] as const;

function uniqueEmail(label: string): string {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@ibms.test`;
}

async function signup(
  app: INestApplication<App>,
  email: string,
): Promise<void> {
  await request(app.getHttpServer())
    .post('/auth/signup')
    .send({ fullName: 'Test User', email, password: PASSWORD })
    .expect(201);
}

/** Signs up + logs in (no MFA) and returns a cookie-jar-backed agent plus the access token. */
async function signupAndLogin(app: INestApplication<App>, email: string) {
  await signup(app, email);
  const agent = request.agent(app.getHttpServer());
  const res = await agent
    .post('/auth/login')
    .send({ email, password: PASSWORD })
    .expect(200);
  const body = res.body as IssuedSessionBody;
  return { agent, accessToken: body.accessToken, userId: body.user.id };
}

function bearer(token: string) {
  return { Authorization: `Bearer ${token}` };
}

/** Extracts the base32 TOTP secret embedded in an otpauth:// enrollment URI. */
function secretFromOtpAuthUri(uri: string): string {
  const match = /[?&]secret=([^&]+)/.exec(uri);
  if (!match) throw new Error('No secret in otpauth URI');
  return match[1];
}

/** Enrolls + verifies TOTP MFA for an already-authenticated user. */
async function enrollMfa(
  app: INestApplication<App>,
  accessToken: string,
): Promise<void> {
  const enroll = await request(app.getHttpServer())
    .post('/auth/mfa/totp/enroll')
    .set(bearer(accessToken))
    .expect(201);
  const enrollBody = enroll.body as MfaEnrollBody;
  const secret = secretFromOtpAuthUri(enrollBody.otpAuthUri);
  await request(app.getHttpServer())
    .post('/auth/mfa/totp/enroll/verify')
    .set(bearer(accessToken))
    .send({
      credentialId: enrollBody.credentialId,
      code: await freshTotp(secret),
    })
    .expect(200);
}

describe('Auth (e2e)', () => {
  let app: INestApplication<App>;

  async function boot(): Promise<INestApplication<App>> {
    if (!app) app = await createTestApp();
    return app;
  }

  afterAll(async () => {
    if (app) await app.close();
  });

  describe('signup → login → me → refresh → logout', () => {
    it('completes the full non-MFA session lifecycle', async () => {
      const app = await boot();
      const email = uniqueEmail('lifecycle');
      const { agent, accessToken } = await signupAndLogin(app, email);

      const me = await agent
        .get('/auth/me')
        .set(bearer(accessToken))
        .expect(200);
      const meBody = me.body as MeBody;
      expect(meBody.email).toBe(email);
      expect(meBody.mfaEnabled).toBe(false);
      // Part IV §10.4 — the resolved permission set ships with the identity,
      // so the frontend has one source to render from. A fresh signup holds no
      // roles at all, so the correct answer here is an empty array, NOT a
      // missing field: the UI must be able to tell "no permissions" from "the
      // server did not say", and only one of those is safe to render from.
      expect(Array.isArray(meBody.permissions)).toBe(true);
      expect(meBody.permissions).toEqual([]);

      const refreshed = await agent.post('/auth/refresh').expect(200);
      const refreshedBody = refreshed.body as { accessToken: string };
      expect(refreshedBody.accessToken).toBeTypeOf('string');
      // Not asserting the new JWT differs byte-for-byte from the old one:
      // with identical claims (sub, sid) and second-granularity `iat`, a
      // refresh issued within the same wall-clock second as login can be a
      // legitimately identical token — the rotated *refresh* token (opaque,
      // always fresh, verified by the reuse-detection test below) is the
      // real rotation guarantee.

      // the new access token works...
      await agent
        .get('/auth/me')
        .set(bearer(refreshedBody.accessToken))
        .expect(200);

      await agent
        .post('/auth/logout')
        .set(bearer(refreshedBody.accessToken))
        .expect(200);

      // ...and a refresh after logout is rejected (session revoked).
      await agent.post('/auth/refresh').expect(401);
    });

    it('Part F #1 — a user changes their own persistent language preference, defaulting to AR and rejecting an invalid value', async () => {
      const app = await boot();
      const email = uniqueEmail('language-pref');
      const { agent, accessToken } = await signupAndLogin(app, email);

      const initial = await agent
        .get('/auth/me')
        .set(bearer(accessToken))
        .expect(200);
      expect((initial.body as MeBody).languagePreference).toBe('AR');

      const updated = await agent
        .patch('/auth/me/language')
        .set(bearer(accessToken))
        .send({ languagePreference: 'EN' })
        .expect(200);
      expect((updated.body as MeBody).languagePreference).toBe('EN');

      // it's actually persisted, not just echoed back
      const reread = await agent
        .get('/auth/me')
        .set(bearer(accessToken))
        .expect(200);
      expect((reread.body as MeBody).languagePreference).toBe('EN');

      await agent
        .patch('/auth/me/language')
        .set(bearer(accessToken))
        .send({ languagePreference: 'FR' })
        .expect(400);

      await request(app.getHttpServer())
        .patch('/auth/me/language')
        .send({ languagePreference: 'EN' })
        .expect(401);
    });

    it('rejects requests with no access token', async () => {
      const app = await boot();
      await request(app.getHttpServer()).get('/auth/me').expect(401);
    });

    it('rejects a rotated-out (reused) refresh token and kills the whole session', async () => {
      const app = await boot();
      const email = uniqueEmail('reuse');
      const server = app.getHttpServer();
      await signup(app, email);

      const loginRes = await request(server)
        .post('/auth/login')
        .send({ email, password: PASSWORD })
        .expect(200);
      const originalCookie = loginRes.headers[
        'set-cookie'
      ] as unknown as string[];
      expect(originalCookie).toBeDefined();

      // Rotate once using the original cookie — it becomes stale/revoked.
      const rotated = await request(server)
        .post('/auth/refresh')
        .set('Cookie', originalCookie)
        .expect(200);
      expect(rotated.headers['set-cookie']).toBeDefined();

      // A second tab may present it for a few seconds (tested below). Past that window it is a
      // replay, so the rotation is aged past it here rather than waited for.
      const aged = await prisma.refreshToken.updateMany({
        where: { user: { email }, revokedAt: { not: null } },
        data: {
          revokedAt: new Date(
            Date.now() - (CONCURRENT_RENEWAL_SECONDS + 1) * 1000,
          ),
        },
      });
      expect(aged.count).toBe(1);

      // Presenting the pre-rotation cookie again is refresh-token reuse —
      // must be rejected, and it should take the whole session down with it.
      await request(server)
        .post('/auth/refresh')
        .set('Cookie', originalCookie)
        .expect(401);
      const rotatedCookie = rotated.headers[
        'set-cookie'
      ] as unknown as string[];
      await request(server)
        .post('/auth/refresh')
        .set('Cookie', rotatedCookie)
        .expect(401);
    });

    describe('two tabs renewing one session at the same moment', () => {
      async function signedIn(label: string) {
        const app = await boot();
        const email = uniqueEmail(label);
        const server = app.getHttpServer();
        await signup(app, email);
        const loginRes = await request(server)
          .post('/auth/login')
          .send({ email, password: PASSWORD })
          .expect(200);
        const cookie = loginRes.headers['set-cookie'] as unknown as string[];
        const renew = (value: string[]) =>
          request(server).post('/auth/refresh').set('Cookie', value);
        return { email, server, cookie, renew, login: loginRes };
      }
      const cookieOf = (res: { headers: Record<string, unknown> }) =>
        res.headers['set-cookie'] as string[];

      it('both succeed, both answers stay usable, and nobody is signed out', async () => {
        const { cookie, renew, server } = await signedIn('two-tabs');
        const answers = await Promise.all([
          renew(cookie),
          renew(cookie),
          renew(cookie),
        ]);
        expect(answers.map((a) => a.status)).toEqual([200, 200, 200]);
        for (const answer of answers) {
          const { accessToken } = answer.body as { accessToken: string };
          await request(server)
            .get('/auth/me')
            .set(bearer(accessToken))
            .expect(200);
        }
        // Whichever cookie the browser kept, its next renewal works.
        for (const answer of answers) await renew(cookieOf(answer)).expect(200);
      });

      it('the second page load, arriving after the first has rotated the cookie, stays signed in', async () => {
        const { cookie, renew } = await signedIn('second-load');
        const first = await renew(cookie).expect(200);
        const second = await renew(cookie).expect(200);
        await renew(cookieOf(first)).expect(200);
        await renew(cookieOf(second)).expect(200);
      });

      it('a token replayed from another browser ends the session, even inside the window', async () => {
        const { cookie, renew } = await signedIn('other-browser');
        const first = await renew(cookie).expect(200);
        await renew(cookie).set('User-Agent', 'somebody-else').expect(401);
        await renew(cookieOf(first)).expect(401);
      });

      it('a signed-out session is not renewed by its old token', async () => {
        const { cookie, renew, server, login } = await signedIn('after-logout');
        await renew(cookie).expect(200);
        const { accessToken } = login.body as { accessToken: string };
        await request(server)
          .post('/auth/logout')
          .set(bearer(accessToken))
          .expect(200);
        await renew(cookie).expect(401);
      });

      it('the tab the browser did not keep does not leave a usable token behind', async () => {
        const { cookie, renew, email } = await signedIn('orphan');
        const kept = await renew(cookie).expect(200);
        const orphan = await renew(cookie).expect(200);
        const past = new Date(
          Date.now() - (CONCURRENT_RENEWAL_SECONDS + 5) * 1000,
        );
        await prisma.refreshToken.updateMany({
          where: { user: { email } },
          data: { issuedAt: past },
        });
        await renew(cookieOf(kept)).expect(200);
        const live = await prisma.refreshToken.count({
          where: { user: { email }, revokedAt: null },
        });
        expect(live).toBe(1);
        // And it is retired, not merely forgotten: replayed later, it is a theft signal.
        await prisma.refreshToken.updateMany({
          where: { user: { email }, revokedAt: { not: null } },
          data: { revokedAt: past },
        });
        await renew(cookieOf(orphan)).expect(401);
      });
    });
  });

  describe('password policy + account lockout', () => {
    it('rejects a weak password at signup', async () => {
      const app = await boot();
      await request(app.getHttpServer())
        .post('/auth/signup')
        .send({
          fullName: 'Weak Pass',
          email: uniqueEmail('weak'),
          password: 'short',
        })
        .expect(400);
    });

    it('rejects wrong credentials and locks the account after repeated failures', async () => {
      const app = await boot();
      const email = uniqueEmail('lockout');
      await signup(app, email);
      // Keyed by organizationId, not by a hard-coded 'default' id. Phase 2
      // step 8 replaced the singleton row with `id @default(uuid())` plus
      // `@@unique([organizationId])`; matching on `id: 'default'` therefore
      // finds nothing on a clean database, falls through to create, and
      // collides on organizationId against the row that already exists. This
      // mirrors `SecurityConfigRepository.get()` — `organizationId` and `id`
      // are both supplied by the schema, never by hand.
      const config = await prisma.securityConfig.upsert({
        where: { organizationId: TEST_ORGANIZATION_ID },
        update: {},
        create: {},
      });

      for (let i = 0; i < config.maxFailedLoginAttempts; i += 1) {
        await request(app.getHttpServer())
          .post('/auth/login')
          .send({ email, password: 'definitely-wrong' })
          .expect(401);
      }

      // Now locked — even the correct password is rejected.
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email, password: PASSWORD })
        .expect(403);
    });
  });

  describe('forgot / reset password', () => {
    it('issues a dev reset token and allows a one-time password reset', async () => {
      const app = await boot();
      const email = uniqueEmail('reset');
      await signup(app, email);

      const forgot = await request(app.getHttpServer())
        .post('/auth/forgot-password')
        .send({ email })
        .expect(200);
      const forgotBody = forgot.body as ForgotPasswordBody;
      expect(forgotBody.devResetToken).toBeTypeOf('string');
      const devResetToken = forgotBody.devResetToken as string;

      const newPassword = 'A-Brand-New-Passw0rd!';
      await request(app.getHttpServer())
        .post('/auth/reset-password')
        .send({ token: devResetToken, newPassword })
        .expect(200);

      // Old password no longer works, new one does.
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email, password: PASSWORD })
        .expect(401);
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email, password: newPassword })
        .expect(200);

      // The reset token is single-use.
      await request(app.getHttpServer())
        .post('/auth/reset-password')
        .send({ token: devResetToken, newPassword: 'Another-Passw0rd!' })
        .expect(400);
    });

    it('closes the double-use race: two concurrent resets presenting the same token — exactly one succeeds', async () => {
      const app = await boot();
      const email = uniqueEmail('reset-race');
      await signup(app, email);

      const forgot = await request(app.getHttpServer())
        .post('/auth/forgot-password')
        .send({ email })
        .expect(200);
      const devResetToken = (forgot.body as ForgotPasswordBody)
        .devResetToken as string;

      // Both requests read the token as "not yet used" before either
      // claims it — only the status-conditional `markUsed` (not the
      // `stored.usedAt` read in `resetPassword`) can close this race
      // (race-safe-invariants.md).
      const [a, b] = await Promise.all([
        request(app.getHttpServer())
          .post('/auth/reset-password')
          .send({ token: devResetToken, newPassword: 'Racer-One-Passw0rd!' }),
        request(app.getHttpServer())
          .post('/auth/reset-password')
          .send({ token: devResetToken, newPassword: 'Racer-Two-Passw0rd!' }),
      ]);
      const statuses = [a.status, b.status].sort();
      expect(statuses).toEqual([200, 400]);

      // Exactly one of the two candidate passwords actually took effect.
      const winningPassword =
        a.status === 200 ? 'Racer-One-Passw0rd!' : 'Racer-Two-Passw0rd!';
      const losingPassword =
        a.status === 200 ? 'Racer-Two-Passw0rd!' : 'Racer-One-Passw0rd!';
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email, password: winningPassword })
        .expect(200);
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email, password: losingPassword })
        .expect(401);
    });

    it('returns the same shape for an unknown email (no account enumeration)', async () => {
      const app = await boot();
      const res = await request(app.getHttpServer())
        .post('/auth/forgot-password')
        .send({ email: uniqueEmail('nonexistent') })
        .expect(200);
      expect((res.body as ForgotPasswordBody).devResetToken).toBeUndefined();
    });
  });

  describe('mandatory MFA enrollment + login challenge', () => {
    it('blocks MFA-gated routes until enrolled, then requires a code at login', async () => {
      const app = await boot();
      const email = uniqueEmail('mfa');
      const { agent, accessToken } = await signupAndLogin(app, email);

      // step-up is not exempt from MfaRequiredGuard — enforces "mandatory for everyone".
      await agent
        .post('/auth/step-up')
        .set(bearer(accessToken))
        .send({ password: PASSWORD })
        .expect(403);

      const enroll = await agent
        .post('/auth/mfa/totp/enroll')
        .set(bearer(accessToken))
        .expect(201);
      const enrollBody = enroll.body as MfaEnrollBody;
      const secret = secretFromOtpAuthUri(enrollBody.otpAuthUri);

      await agent
        .post('/auth/mfa/totp/enroll/verify')
        .set(bearer(accessToken))
        .send({
          credentialId: enrollBody.credentialId,
          code: await freshTotp(secret),
        })
        .expect(200);

      const me = await agent
        .get('/auth/me')
        .set(bearer(accessToken))
        .expect(200);
      expect((me.body as MeBody).mfaEnabled).toBe(true);

      // Now previously-blocked routes work.
      await agent
        .post('/auth/step-up')
        .set(bearer(accessToken))
        .send({ password: PASSWORD, code: await freshTotp(secret) })
        .expect(200);

      // A fresh login now requires the second factor.
      const login = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email, password: PASSWORD })
        .expect(200);
      const loginBody = login.body as MfaChallengeBody;
      expect(loginBody.mfaRequired).toBe(true);
      expect(loginBody.mfaChallengeToken).toBeTypeOf('string');

      await request(app.getHttpServer())
        .post('/auth/mfa/totp/challenge/verify')
        .send({
          mfaChallengeToken: loginBody.mfaChallengeToken,
          code: '000000',
        })
        .expect(401);

      const completed = await request(app.getHttpServer())
        .post('/auth/mfa/totp/challenge/verify')
        .send({
          mfaChallengeToken: loginBody.mfaChallengeToken,
          code: await freshTotp(secret),
        })
        .expect(200);
      expect((completed.body as IssuedSessionBody).accessToken).toBeTypeOf(
        'string',
      );
    });
  });

  describe('External Auditor time-boxed access (Part 5.1)', () => {
    it('revokes an already-active session the moment accessValidUntil passes', async () => {
      const app = await boot();
      const email = uniqueEmail('auditor');
      const { accessToken, userId } = await signupAndLogin(app, email);

      // Sanity check: works before the window closes.
      await request(app.getHttpServer())
        .get('/auth/me')
        .set(bearer(accessToken))
        .expect(200);

      await prisma.user.update({
        where: { id: userId },
        data: { accessValidUntil: new Date(Date.now() - 1000) },
      });

      const res = await request(app.getHttpServer())
        .get('/auth/me')
        .set(bearer(accessToken))
        .expect(401);
      expect((res.body as { code: string }).code).toBe('ACCESS_WINDOW_EXPIRED');

      const auditEntry = await prisma.auditLogEntry.findFirst({
        where: { userId, action: 'ACCESS_WINDOW_EXPIRED' },
      });
      expect(auditEntry).not.toBeNull();
    });
  });

  describe('RBAC — security config admin endpoint', () => {
    it('is forbidden for an ordinary user and allowed for SYSTEM_SECURITY_ADMINISTRATOR', async () => {
      const app = await boot();
      // Both users enroll MFA first — otherwise MfaRequiredGuard (which
      // runs before PermissionsGuard in the guard chain) would block them with
      // 403 MFA_ENROLLMENT_REQUIRED regardless of role, and this test
      // wouldn't actually be isolating RBAC behavior.
      const plainEmail = uniqueEmail('plain');
      const { accessToken: plainToken } = await signupAndLogin(app, plainEmail);
      await enrollMfa(app, plainToken);
      await request(app.getHttpServer())
        .get('/auth/security-config')
        .set(bearer(plainToken))
        .expect(403);

      const adminEmail = uniqueEmail('admin');
      const { accessToken: adminToken, userId: adminId } = await signupAndLogin(
        app,
        adminEmail,
      );
      await enrollMfa(app, adminToken);
      const role = await ensureRole('SYSTEM_SECURITY_ADMINISTRATOR');
      await prisma.userRoleAssignment.create({
        data: { userId: adminId, roleId: role.id },
      });

      // Roles are read fresh from the DB on each request (see UserRepository.getRoleNames) —
      // no re-login needed for the new assignment to take effect.
      const res = await request(app.getHttpServer())
        .get('/auth/security-config')
        .set(bearer(adminToken))
        .expect(200);
      expect((res.body as SecurityConfigBody).idleTimeoutMinutes).toBeTypeOf(
        'number',
      );

      /*
       * Decision 47's read half. Asserted one field at a time rather than as a key-set equality:
       * the response also carries `id`, `organizationId`, `updatedByUserId` and `updatedAt`, which
       * the screen deliberately does not render — `updatedByUserId` is a uuid, and rendering it
       * would raise the rendered-identifier budget this batch is forbidden to move.
       *
       * A number, not merely present: `null` would satisfy `toHaveProperty` and then render as a
       * blank beside a unit word, which is the shape of a screen reporting a policy it does not
       * have.
       */
      const body = res.body as Record<string, unknown>;
      for (const field of SECURITY_CONFIG_FIELDS) {
        expect(body[field], `${field} must reach the screen`).toBeTypeOf(
          'number',
        );
      }
    });
  });

  describe('SSO stub', () => {
    it('returns 501 for any provider — no IdP is configured', async () => {
      const app = await boot();
      await request(app.getHttpServer())
        .post('/auth/sso/azure-ad/callback')
        .send({})
        .expect(501);
    });
  });
});
