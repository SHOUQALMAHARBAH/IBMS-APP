import { WorkHandOverRepository } from '../../../repositories/work-hand-over.repository';
import { todayInJordan } from '../../regulatory-returns/regulatory-shared';
import { Injectable } from '@nestjs/common';
import { OrgContextService } from '../../../common/org-context/org-context.service';
import { UserSessionRepository } from '../../../repositories/user-session.repository';
import { UserRepository } from '../../../repositories/user.repository';
import { AuditService } from '../../audit/audit.service';
import { SecurityConfigService } from './security-config.service';
import { PermissionsService } from '../../rbac/services/permissions.service';
import {
  AccessWindowExpiredException,
  SessionIdleTimeoutException,
  SessionRevokedException,
  OrganizationNotActiveException,
} from '../auth.exceptions';
import type { AuthenticatedUser } from '../auth.types';

import { OrganizationRepository } from '../../../repositories/organization.repository';
import { organizationMayBeEntered } from '../../provider/organization-standing.config';
/**
 * Part II §4.1.5 — the hard cap on one sign-in, regardless of activity ("e.g.
 * 12h" in the spec).
 *
 * Not on `SecurityConfig`: that model carries the knobs an office's own
 * administrator tunes, and a per-office setting that could be raised to a year
 * would quietly undo the control. Deployment-level, overridable for a test.
 */
export const ABSOLUTE_SESSION_HOURS = Number(
  process.env.ABSOLUTE_SESSION_HOURS ?? 12,
);

@Injectable()
export class SessionService {
  constructor(
    private readonly sessions: UserSessionRepository,
    private readonly users: UserRepository,
    private readonly securityConfig: SecurityConfigService,
    private readonly audit: AuditService,
    private readonly orgContext: OrgContextService,
    private readonly permissions: PermissionsService,
    // OWNER DECISION 168 — the organization's standing, read on every authenticated request.
    private readonly organizations: OrganizationRepository,
    private readonly handOvers: WorkHandOverRepository,
  ) {}

  async create(params: {
    userId: string;
    refreshTokenId?: string;
    userAgent?: string;
    ipAddress?: string;
  }) {
    const config = await this.securityConfig.get();
    const now = Date.now();
    const expiresAt = new Date(
      now + config.refreshTokenTtlDays * 24 * 60 * 60 * 1000,
    );
    return this.sessions.create({
      ...params,
      expiresAt,
      idleExpiresAt: new Date(now + config.idleTimeoutMinutes * 60 * 1000),
      absoluteExpiresAt: new Date(
        now + ABSOLUTE_SESSION_HOURS * 60 * 60 * 1000,
      ),
    });
  }

  /**
   * Runs on every authenticated request (called from JwtStrategy.validate).
   * Enforces idle-timeout AND the External Auditor time-boxed access window
   * (Part 5.1) against a *live* session — not just at login — then bumps
   * `lastActivityAt`. Throws a CodedUnauthorizedException on any failure.
   */
  async validateAndTouch(
    userId: string,
    sessionId: string,
    options: { resumeLockedSession?: boolean } = {},
  ): Promise<AuthenticatedUser> {
    // Multi-tenancy Phase 2 (step 7) — this method is where an anonymous
    // request becomes an Organization's request, so it owns its own scoping
    // rather than being wrapped wholesale by the caller.
    //
    // EXACTLY ONE read is unscoped: resolving the session by its id. That is
    // unavoidable — it is the lookup that establishes which Organization the
    // caller belongs to. Everything after it, including the audit writes
    // below, runs scoped.
    //
    // An earlier version wrapped this whole method in the bypass instead. That
    // was wrong in a way the e2e suite caught: the ACCESS_WINDOW_EXPIRED audit
    // row was then written with no Organization, hit the column's NOT NULL and
    // surfaced as a 500 where the caller expected a 401. A bypass must cover
    // the reads that identify the caller, never the writes that follow.
    const session = await this.orgContext.runUnscoped('auth-bootstrap', () =>
      this.sessions.findById(sessionId),
    );
    if (!session || session.userId !== userId || session.revokedAt) {
      throw new SessionRevokedException();
    }

    // The session row carries its own Organization, so the caller's org is
    // known from here on — and the user lookup below is now scoped by it,
    // which means a token can never resolve a user in another Organization.
    this.orgContext.adopt(session.organizationId);

    /*
     * 🔴 OWNER DECISION 168 — AN OPEN SESSION IS REFUSED ON ITS NEXT REQUEST ONCE THE PLATFORM
     * OPERATOR HAS DEACTIVATED THE OFFICE OR COMPANY.
     *
     * ⚠️ THIS IS THE HALF THAT IS EASY TO LEAVE OUT, AND IT IS THE ONE THAT MATTERS. A gate on
     * `login` alone takes effect only for people who happen to be signed out; anybody working at
     * the moment the deactivation lands keeps working for up to twelve hours — the absolute
     * session ceiling — on a tenant that has left the platform.
     *
     * ⛔ AND THE SESSION IS REVOKED, not merely refused. A row left live is a row a resume path
     * could accept, and the user list, the audit trail and `/settings/security` would all keep
     * showing an active session for an office nobody may enter.
     *
     * The read is UNSCOPED for the same reason `findById(sessionId)` above is: it reads one row
     * by the id just adopted, one column, to decide whether this request has a tenant at all.
     */
    const organization = await this.orgContext.runUnscoped(
      'auth-bootstrap',
      () => this.organizations.findById(session.organizationId),
    );
    if (!organization || !organizationMayBeEntered(organization.status)) {
      await this.sessions.revoke(sessionId, 'admin_revoked');
      throw new OrganizationNotActiveException();
    }

    const user = await this.users.findById(userId);
    if (!user || !user.isActive) {
      await this.sessions.revoke(sessionId, 'admin_revoked');
      throw new SessionRevokedException();
    }

    if (user.accessValidUntil && user.accessValidUntil.getTime() < Date.now()) {
      await this.sessions.revoke(sessionId, 'access_window_expired');
      await this.audit.record({
        userId,
        action: 'ACCESS_WINDOW_EXPIRED',
        entityType: 'User',
        entityId: userId,
      });
      throw new AccessWindowExpiredException();
    }

    // Part II §4.5 — either ceiling elapsing REVOKES the session. This is a
    // genuine termination, not a screen lock: the client is then sent to the
    // full email+password screen, never to an MFA-code-only one, because a
    // code-only resume would let anyone sitting at the unlocked machine back in
    // without ever proving they know the password.
    const now = Date.now();
    if (session.absoluteExpiresAt.getTime() <= now) {
      await this.sessions.revoke(sessionId, 'idle_timeout');
      throw new SessionIdleTimeoutException();
    }

    const config = await this.securityConfig.get();
    const idleMs = config.idleTimeoutMinutes * 60 * 1000;
    // Both the STORED ceiling and the one recomputed from the CURRENT config,
    // whichever bites first. The stored value alone would let a session keep an
    // old, longer window after an administrator shortens the office's timeout —
    // the new setting would not apply until that session's next request, which
    // is the one moment it most needs to. Recomputing alone would ignore a
    // ceiling already written down. Taking the earlier of the two is the only
    // reading that can never extend a session.
    const idleExpired =
      session.idleExpiresAt.getTime() <= now ||
      now - session.lastActivityAt.getTime() > idleMs;

    /*
     * 🔴 THE LOCK CAN BE UNLOCKED NOW, WHICH IS THE OWNER'S FIRST WALK FINDING.
     *
     * *«لما تنتهي الجلسة و بدي ادخل بكلمة السر و الكود كمان مرة ما بتقبل الكود و ما بخليني ادخل
     * الا اعمل تسجيل خروج و اسجل كمان مرة»* — and measured, the step-up request was itself what
     * killed the session: this block revoked on `idleTimeoutMinutes`, and `POST /auth/step-up`
     * reaches it like every other route. `use-idle-timer.ts`'s own header says that number
     * *«locks the screen (still signed in, requires a password re-entry to resume)»* while
     * `hardLogoutAfterIdleMinutes` *«signs the session out entirely»* — so the api was enforcing
     * the LOCK threshold as a TERMINATION, and the lock was structurally unlockable.
     *
     * ⛔ THE GRACE IS FOR ONE HANDLER AND IT IS NOT A WIDER CEILING. Every other route still
     * refuses an idle-expired session, so the api boundary has not moved; what changed is that
     * the ONE route whose whole job is re-proving the credential can now be reached to do it.
     * `resume-locked-session.decorator.ts` carries the full argument and the inventory spec pins
     * the marked set exactly.
     *
     * ⚠️ AND IT IS STILL BOUNDED. Past `hardLogoutAfterIdleMinutes` even this refuses, so the
     * grace is the window the office itself declared and never longer. The absolute ceiling above
     * is untouched and bites first wherever it is sooner.
     */
    const hardLogoutMs = config.hardLogoutAfterIdleMinutes * 60 * 1000;
    const withinLockGrace =
      now - session.lastActivityAt.getTime() <= hardLogoutMs;
    /*
     * ⚠️ `idleExpired` IS THE FIRST TERM, AND MY OWN NON-VACUITY TEST IS WHAT CAUGHT ITS
     * ABSENCE. Without it `mayResume` is true for EVERY request on the marked route — including
     * the ordinary ones, because `@RequireStepUp()` screens post a step-up long before any lock —
     * so the branch below would stop touching a perfectly healthy session and a reader who kept
     * re-authenticating would age out anyway. The grace applies to a session that is ALREADY
     * expired; on a live one this route behaves like any other.
     */
    const mayResume =
      idleExpired && options.resumeLockedSession === true && withinLockGrace;

    if (idleExpired && !mayResume) {
      await this.sessions.revoke(sessionId, 'idle_timeout');
      throw new SessionIdleTimeoutException();
    }

    /*
     * ⛔ A RESUMING REQUEST DOES NOT TOUCH THE SESSION. Touching here would extend the idle
     * window on the strength of a bearer token ALONE — before `AuthService.stepUp` has read the
     * password or the code — so a caller who merely held the token could keep a locked session
     * alive for ever by posting a wrong password every few minutes. ⟶ The step-up re-touches it
     * itself, AFTER both are verified; see `AuthService.stepUp`.
     */
    if (!mayResume) {
      await this.sessions.touchActivity(sessionId, new Date(now + idleMs));
    }
    // Ids AND names in one query: authorization resolves permissions from the
    // ids (a role name is only unique within an office now), while /auth/me and
    // the role-name checks still awaiting Phase 2 read the names.
    const roleRefs = await this.users.getRoleRefs(userId);
    const roleIds = roleRefs.map((r) => r.id);
    // The one place per request where an authenticated actor's roles are known, so it is the one
    // place that records them for the audit log. `AuditService` reads this and STORES the role on
    // every entry rather than leaving a reader to resolve it from present state later — a
    // promotion or a rename would otherwise rewrite what history appears to say about someone.
    this.orgContext.adoptActorRoles(
      roleIds,
      roleRefs.map((r) => r.name),
    );
    // ط١٧٨ — read on every request, so it begins and ends on its day with nothing to run.
    const covers = await this.handOvers.coverFor(userId, todayInJordan());
    return {
      id: user.id,
      organizationId: user.organizationId,
      email: user.email,
      roleIds,
      roles: roleRefs.map((r) => r.name),
      // Resolved here so the visibility rules in `rbac-visibility.util.ts` can
      // stay synchronous predicates. Cached and keyed on role ids, so this is
      // the same lookup `PermissionsGuard` makes rather than an extra query.
      permissions: await this.permissions.getCodesForRoles(roleIds),
      // Item (h). The same cache, key and TTL as the line above.
      roleScopes: await this.permissions.getScopesForRoles(roleIds),
      covers,
      sessionId,
    };
  }

  async heartbeat(sessionId: string, userId: string) {
    // Re-runs the same checks as validateAndTouch — the heartbeat endpoint
    // exists so the frontend can keep a session alive during page-view-only
    // activity (mouse/keyboard) between real API calls.
    return this.validateAndTouch(userId, sessionId);
  }

  async stepUp(sessionId: string): Promise<void> {
    await this.sessions.markSteppedUp(sessionId);
    /*
     * ⚠️ AND THE IDLE WINDOW IS RE-OPENED, WHICH IS THE HALF A PARTIAL FIX WOULD MISS.
     *
     * `markSteppedUp` writes `lastStepUpAt` and nothing else — measured. So a step-up that
     * reached this far on a locked session would mark itself fresh and leave `lastActivityAt`
     * where it was, and the reader's very NEXT request would be idle-expired again with no
     * marker to resume it. ⟶ The complaint would have changed from «the code is rejected» to
     * «the screen unlocks and dies on the first click», which is harder to report and no better
     * to live with.
     *
     * ⛔ It is here rather than in `validateAndTouch` for a reason that is the whole security
     * argument: by the time this runs, `AuthService.stepUp` has verified the PASSWORD and the
     * TOTP code. Touching the session any earlier would extend it on a bearer token alone.
     */
    const config = await this.securityConfig.get();
    await this.sessions.touchActivity(
      sessionId,
      new Date(Date.now() + config.idleTimeoutMinutes * 60 * 1000),
    );
  }

  async isStepUpFresh(sessionId: string): Promise<boolean> {
    const session = await this.sessions.findById(sessionId);
    if (!session?.lastStepUpAt) return false;
    const config = await this.securityConfig.get();
    const maxAgeMs = config.stepUpMaxAgeMinutes * 60 * 1000;
    return Date.now() - session.lastStepUpAt.getTime() <= maxAgeMs;
  }

  findSession(sessionId: string) {
    return this.sessions.findById(sessionId);
  }

  findSessionByRefreshTokenId(refreshTokenId: string) {
    return this.sessions.findByRefreshTokenId(refreshTokenId);
  }

  linkRefreshToken(sessionId: string, refreshTokenId: string) {
    return this.sessions.linkRefreshToken(sessionId, refreshTokenId);
  }

  logout(sessionId: string): Promise<void> {
    return this.sessions.revoke(sessionId, 'logout');
  }

  revokeAllForUserExcept(
    userId: string,
    keepSessionId: string,
    reason: 'password_changed',
  ): Promise<number> {
    return this.sessions.revokeAllForUserExcept(userId, keepSessionId, reason);
  }

  revokeAllForUser(
    userId: string,
    reason: 'password_reset' | 'admin_revoked' = 'password_reset',
  ) {
    return this.sessions.revokeAllForUser(userId, reason);
  }

  listActive(userId: string) {
    return this.sessions.findActiveByUser(userId);
  }
}
