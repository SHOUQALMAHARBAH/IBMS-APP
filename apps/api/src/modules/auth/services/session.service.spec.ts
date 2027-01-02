import { describe, expect, it, vi } from 'vitest';
import { OrgContextService } from '../../../common/org-context/org-context.service';
import type { SecurityConfig, User, UserSession } from '@ibms/db';
import { SessionService } from './session.service';
import {
  AccessWindowExpiredException,
  SessionIdleTimeoutException,
  SessionRevokedException,
} from '../auth.exceptions';

function makeConfig(overrides: Partial<SecurityConfig> = {}): SecurityConfig {
  return {
    id: 'default',
    organizationId: 'org-1',
    idleTimeoutMinutes: 15,
    hardLogoutAfterIdleMinutes: 30,
    accessTokenTtlMinutes: 15,
    refreshTokenTtlDays: 14,
    stepUpMaxAgeMinutes: 10,
    maxFailedLoginAttempts: 5,
    lockoutMinutes: 15,
    updatedByUserId: null,
    updatedAt: new Date(),
    ...overrides,
  };
}

function makeSession(overrides: Partial<UserSession> = {}): UserSession {
  return {
    id: 'session-1',
    organizationId: 'org-1',
    userId: 'user-1',
    refreshTokenId: null,
    createdAt: new Date(),
    lastActivityAt: new Date(),
    lastStepUpAt: null,
    expiresAt: new Date(Date.now() + 999_999),
    // Part II §4.1.5 — the two ceilings the service now reads. Far enough out
    // that a fixture which does not care about expiry is simply live.
    idleExpiresAt: new Date(Date.now() + 999_999),
    absoluteExpiresAt: new Date(Date.now() + 9_999_999),
    revokedAt: null,
    revokedReason: null,
    ipAddress: null,
    userAgent: null,
    ...overrides,
  };
}

function makeUser(overrides: Partial<User> = {}): User {
  return {
    id: 'user-1',
    organizationId: 'org-1',
    fullName: 'Test User',
    // Recorded only — no external authentication sits behind `WINDOWS`. Named here rather than cast
    // away so that a future value cannot slip into a fixture without a decision.
    registrationType: 'DEFAULT',
    mustChangePassword: false,
    mfaMethod: null,
    mfaEnrolledAt: null,
    mfaEnrollmentPending: false,
    departmentId: null,
    email: 'test@ibms.test',
    passwordHash: 'x',
    passwordUpdatedAt: new Date(),
    isActive: true,
    languagePreference: 'AR',
    branchId: null,
    employeeId: null,
    authProvider: 'LOCAL',
    mfaEnabled: false,
    lastLoginAt: null,
    failedLoginAttempts: 0,
    lockedUntil: null,
    accessValidFrom: null,
    accessValidUntil: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

function buildService(
  opts: {
    session?: UserSession | null;
    user?: User | null;
    config?: SecurityConfig;
    // OWNER DECISION 168 — the tenant's own standing.
    organizationId?: string;
    organizationStatus?: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED';
  } = {},
) {
  const sessions = {
    findById: vi
      .fn()
      .mockResolvedValue('session' in opts ? opts.session : makeSession()),
    revoke: vi.fn().mockResolvedValue(undefined),
    revokeAllForUser: vi.fn().mockResolvedValue(undefined),
    touchActivity: vi.fn().mockResolvedValue(undefined),
    markSteppedUp: vi.fn().mockResolvedValue(undefined),
    create: vi.fn(),
    findByRefreshTokenId: vi.fn(),
    linkRefreshToken: vi.fn(),
    findActiveByUser: vi.fn(),
  };
  const users = {
    findById: vi
      .fn()
      .mockResolvedValue('user' in opts ? opts.user : makeUser()),
    getRoleNames: vi.fn().mockResolvedValue([]),
    getRoleRefs: vi.fn().mockResolvedValue([]),
  };
  const securityConfig = {
    get: vi.fn().mockResolvedValue(opts.config ?? makeConfig()),
  };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  // Phase 2 — `validateAndTouch` resolves the caller's permission codes so the
  // cross-owner visibility rules can stay synchronous. Cached and keyed on role
  // ids, which is why an empty role list resolves to an empty set here.
  const permissions = {
    getCodesForRoles: vi.fn().mockResolvedValue(new Set()),
    // Module 0 item (h). An EMPTY array, which is what every office that has not configured a
    // scope really returns — and the value `withinRoleScope` reads as unrestricted.
    getScopesForRoles: vi.fn().mockResolvedValue([]),
  };

  // SessionService's constructor types expect the full repository/service
  // classes — the mocks above cover every method it actually calls.
  // A real OrgContextService, not a mock: `validateAndTouch` now establishes
  // the Organization itself (unscoped session lookup -> adopt), and a stub
  // would hide whether it actually does.
  const orgContext = new OrgContextService();

  /*
   * OWNER DECISION 168 — the organization's standing, read on every authenticated request.
   *
   * ⚠️ ACTIVE by default so every existing test keeps measuring what it was written to measure;
   * the deactivated case passes `organizationStatus` and is its own describe block below.
   */
  const organizations = {
    findById: vi.fn().mockResolvedValue({
      id: opts.organizationId ?? 'org-1',
      status: opts.organizationStatus ?? 'ACTIVE',
    }),
  };

  const service = new SessionService(
    sessions as never,
    users as never,
    securityConfig as never,
    audit as never,
    orgContext,
    permissions as never,
    organizations as never,
    { coverFor: vi.fn().mockResolvedValue(undefined) } as never,
  );
  return {
    service,
    organizations,
    sessions,
    users,
    securityConfig,
    audit,
    orgContext,
    permissions,
  };
}

/*
 * 🔴 OWNER WALK FINDING 1 — THE IDLE LOCK COULD NEVER BE UNLOCKED.
 *
 * *«لما تنتهي الجلسة و بدي ادخل بكلمة السر و الكود كمان مرة ما بتقبل الكود و ما بخليني ادخل الا
 * اعمل تسجيل خروج و اسجل كمان مرة»* — and measured, the step-up request was itself what revoked
 * the session: this method enforced `idleTimeoutMinutes` (the LOCK threshold) as a termination,
 * and `POST /auth/step-up` reaches it like every other route.
 *
 * The four cases below are the whole contract, and the third is the one that keeps it safe.
 */
describe('SessionService.validateAndTouch — resuming a locked session', () => {
  /** Idle-expired by the stored ceiling AND by the recomputed one, 20 minutes since activity. */
  function lockedSession() {
    const twentyMinutesAgo = new Date(Date.now() - 20 * 60 * 1000);
    return makeSession({
      lastActivityAt: twentyMinutesAgo,
      idleExpiresAt: new Date(Date.now() - 5 * 60 * 1000),
    });
  }

  it('refuses an idle-expired session on an ordinary route, exactly as before', async () => {
    const { service, sessions } = buildService({ session: lockedSession() });
    await expect(
      service.validateAndTouch('user-1', 'session-1'),
    ).rejects.toBeInstanceOf(SessionIdleTimeoutException);
    // The api boundary has not moved: a data route still kills the session.
    expect(sessions.revoke).toHaveBeenCalledWith('session-1', 'idle_timeout');
  });

  it('lets the marked handler through inside the hard-logout window', async () => {
    const { service, sessions } = buildService({ session: lockedSession() });
    const result = await service.validateAndTouch('user-1', 'session-1', {
      resumeLockedSession: true,
    });
    expect(result.id).toBe('user-1');
    expect(sessions.revoke).not.toHaveBeenCalled();
  });

  it('does NOT touch the session while resuming — the token alone must not extend it', async () => {
    /*
     * ⛔ THE LOAD-BEARING CASE. Touching here would extend the idle window on the strength of a
     * bearer token BEFORE `AuthService.stepUp` has read the password or the code, so a caller who
     * merely held the token could keep a locked session alive for ever by posting a wrong
     * password every few minutes. The step-up re-touches it itself, after both are verified.
     */
    const { service, sessions } = buildService({ session: lockedSession() });
    await service.validateAndTouch('user-1', 'session-1', {
      resumeLockedSession: true,
    });
    expect(sessions.touchActivity).not.toHaveBeenCalled();
  });

  it('refuses even the marked handler past the hard-logout window', async () => {
    // 40 minutes idle against a 30-minute hard logout: the grace is the office's own declared
    // window and never longer, so the marker cannot resurrect a session the office has closed.
    const { service, sessions } = buildService({
      session: makeSession({
        lastActivityAt: new Date(Date.now() - 40 * 60 * 1000),
        idleExpiresAt: new Date(Date.now() - 25 * 60 * 1000),
      }),
    });
    await expect(
      service.validateAndTouch('user-1', 'session-1', {
        resumeLockedSession: true,
      }),
    ).rejects.toBeInstanceOf(SessionIdleTimeoutException);
    expect(sessions.revoke).toHaveBeenCalledWith('session-1', 'idle_timeout');
  });

  it('still refuses the marked handler past the ABSOLUTE ceiling', async () => {
    // The twelve-hour ceiling never moves and is read BEFORE the idle one, so it is unaffected
    // by the grace. A session that has run its whole life is over however recently it was used.
    const { service } = buildService({
      session: makeSession({
        lastActivityAt: new Date(),
        absoluteExpiresAt: new Date(Date.now() - 1_000),
      }),
    });
    await expect(
      service.validateAndTouch('user-1', 'session-1', {
        resumeLockedSession: true,
      }),
    ).rejects.toBeInstanceOf(SessionIdleTimeoutException);
  });

  it('touches the session as usual when nothing is expired', async () => {
    // NON-VACUITY for the three negatives above: `touchActivity` really is called on the
    // ordinary path, so `not.toHaveBeenCalled()` is measuring the branch and not a dead mock.
    const { service, sessions } = buildService();
    await service.validateAndTouch('user-1', 'session-1', {
      resumeLockedSession: true,
    });
    expect(sessions.touchActivity).toHaveBeenCalled();
  });
});

describe('SessionService.stepUp', () => {
  it('re-opens the idle window as well as marking the step-up fresh', async () => {
    /*
     * ⚠️ THE HALF A PARTIAL FIX WOULD MISS. `markSteppedUp` writes `lastStepUpAt` and nothing
     * else, so a step-up that got through on a locked session would mark itself fresh and leave
     * `lastActivityAt` where it was — and the reader's very next request would be idle-expired
     * again with no marker to resume it. The complaint would have changed from «the code is
     * rejected» to «the screen unlocks and dies on the first click».
     */
    const { service, sessions } = buildService();
    await service.stepUp('session-1');
    expect(sessions.markSteppedUp).toHaveBeenCalledWith('session-1');
    expect(sessions.touchActivity).toHaveBeenCalledTimes(1);
    const [id, until] = sessions.touchActivity.mock.calls[0] as [string, Date];
    expect(id).toBe('session-1');
    // 15 minutes out, from the office's own `idleTimeoutMinutes` — asserted as a BOUND rather
    // than an equality, because the clock moves between the call and the read.
    expect(until.getTime()).toBeGreaterThan(Date.now() + 14 * 60 * 1000);
    expect(until.getTime()).toBeLessThanOrEqual(Date.now() + 15 * 60 * 1000);
  });
});

describe('SessionService.validateAndTouch', () => {
  it('returns the authenticated user and touches activity on the happy path', async () => {
    const { service, sessions } = buildService();
    const result = await service.validateAndTouch('user-1', 'session-1');
    expect(result).toEqual({
      id: 'user-1',
      // Multi-tenancy Phase 2 — the Organization every query made on this
      // caller's behalf is scoped to. Read off the User row this method
      // already loads, so it costs no extra query.
      organizationId: 'org-1',
      email: 'test@ibms.test',
      roles: [],
      roleIds: [],
      // Phase 2 — resolved here so `rbac-visibility.util.ts`'s cross-owner rules
      // can stay synchronous predicates. Empty because this fixture holds no
      // roles; the permission lookup is keyed on role ids.
      permissions: new Set(),
      // Module 0 item (h). An EXACT-equality assertion, so a field added to the session shows
      // up here as a failure rather than slipping onto every request unnoticed — which is
      // exactly what it did, and why this line is part of the same commit.
      roleScopes: [],
      sessionId: 'session-1',
    });
    // Part II §4.1.5 — the idle ceiling moves forward with the activity, so the
    // stored value is written here rather than recomputed on every later read.
    expect(sessions.touchActivity).toHaveBeenCalledWith(
      'session-1',
      expect.any(Date),
    );
  });

  it('rejects when the session does not exist', async () => {
    const { service } = buildService({ session: null });
    await expect(
      service.validateAndTouch('user-1', 'session-1'),
    ).rejects.toBeInstanceOf(SessionRevokedException);
  });

  it('rejects when the session belongs to a different user', async () => {
    const { service } = buildService({
      session: makeSession({ userId: 'someone-else' }),
    });
    await expect(
      service.validateAndTouch('user-1', 'session-1'),
    ).rejects.toBeInstanceOf(SessionRevokedException);
  });

  it('rejects and revokes when the session is already revoked', async () => {
    const { service, sessions } = buildService({
      session: makeSession({ revokedAt: new Date() }),
    });
    await expect(
      service.validateAndTouch('user-1', 'session-1'),
    ).rejects.toBeInstanceOf(SessionRevokedException);
    expect(sessions.touchActivity).not.toHaveBeenCalled();
  });

  it('rejects and revokes when the user is inactive', async () => {
    const { service, sessions } = buildService({
      user: makeUser({ isActive: false }),
    });
    await expect(
      service.validateAndTouch('user-1', 'session-1'),
    ).rejects.toBeInstanceOf(SessionRevokedException);
    expect(sessions.revoke).toHaveBeenCalledWith('session-1', 'admin_revoked');
  });

  it('rejects, revokes, and audits once accessValidUntil has passed — Part 5.1 auditor time-box', async () => {
    const { service, sessions, audit } = buildService({
      user: makeUser({ accessValidUntil: new Date(Date.now() - 1000) }),
    });
    await expect(
      service.validateAndTouch('user-1', 'session-1'),
    ).rejects.toBeInstanceOf(AccessWindowExpiredException);
    expect(sessions.revoke).toHaveBeenCalledWith(
      'session-1',
      'access_window_expired',
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        action: 'ACCESS_WINDOW_EXPIRED',
      }),
    );
  });

  it('does not reject when accessValidUntil is still in the future', async () => {
    const { service } = buildService({
      user: makeUser({ accessValidUntil: new Date(Date.now() + 999_999) }),
    });
    await expect(
      service.validateAndTouch('user-1', 'session-1'),
    ).resolves.toBeDefined();
  });

  it('rejects and revokes once idle-timeout minutes have elapsed since lastActivityAt', async () => {
    const { service, sessions } = buildService({
      session: makeSession({
        lastActivityAt: new Date(Date.now() - 16 * 60 * 1000),
      }),
      config: makeConfig({ idleTimeoutMinutes: 15 }),
    });
    await expect(
      service.validateAndTouch('user-1', 'session-1'),
    ).rejects.toBeInstanceOf(SessionIdleTimeoutException);
    expect(sessions.revoke).toHaveBeenCalledWith('session-1', 'idle_timeout');
  });

  it('does not reject when just under the idle-timeout boundary', async () => {
    const { service } = buildService({
      session: makeSession({
        lastActivityAt: new Date(Date.now() - 14 * 60 * 1000),
      }),
      config: makeConfig({ idleTimeoutMinutes: 15 }),
    });
    await expect(
      service.validateAndTouch('user-1', 'session-1'),
    ).resolves.toBeDefined();
  });
});

describe('SessionService.isStepUpFresh', () => {
  it('is false when the session has never stepped up', async () => {
    const { service } = buildService({
      session: makeSession({ lastStepUpAt: null }),
    });
    expect(await service.isStepUpFresh('session-1')).toBe(false);
  });

  it('is true within stepUpMaxAgeMinutes', async () => {
    const { service } = buildService({
      session: makeSession({
        lastStepUpAt: new Date(Date.now() - 5 * 60 * 1000),
      }),
      config: makeConfig({ stepUpMaxAgeMinutes: 10 }),
    });
    expect(await service.isStepUpFresh('session-1')).toBe(true);
  });

  it('is false once past stepUpMaxAgeMinutes', async () => {
    const { service } = buildService({
      session: makeSession({
        lastStepUpAt: new Date(Date.now() - 11 * 60 * 1000),
      }),
      config: makeConfig({ stepUpMaxAgeMinutes: 10 }),
    });
    expect(await service.isStepUpFresh('session-1')).toBe(false);
  });
});

// `SessionService.requiresHardwareToken` is gone, and so are the two tests that
// covered it. It was a one-line wrapper around a role-NAME list, typed to the
// legacy `RoleName` enum, with no caller outside this file — so the tests were
// the only thing keeping it alive. The obligation is now a column on `Role`
// (`requiresHardwareToken`), resolved by `roleSecurityAttributes` and covered by
// `trusted-device.service.spec.ts`, the role seed spec, and
// `apps/api/test/role-security-attributes.e2e-spec.ts`.
