import { ForbiddenException, UnauthorizedException } from '@nestjs/common';

/**
 * UnauthorizedException carrying a stable machine-readable `code` in its
 * response body so the frontend can distinguish "idle timeout, show the
 * lock screen" from "logged out, go to /login" instead of string-matching
 * a human message.
 */
export class CodedUnauthorizedException extends UnauthorizedException {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super({ code, message });
  }
}

export class SessionRevokedException extends CodedUnauthorizedException {
  constructor() {
    super('SESSION_REVOKED', 'This session has been signed out.');
  }
}

export class SessionIdleTimeoutException extends CodedUnauthorizedException {
  constructor() {
    super('SESSION_IDLE_TIMEOUT', 'Session expired due to inactivity.');
  }
}

export class AccessWindowExpiredException extends CodedUnauthorizedException {
  constructor() {
    super('ACCESS_WINDOW_EXPIRED', 'Your time-boxed access window has ended.');
  }
}

/**
 * 🔴 OWNER DECISION 168 — the office or insurance company has been deactivated by the platform
 * operator, so nobody of it may be in the system.
 *
 * A 401 rather than a 403, and the distinction is this file's own: a 403 means «authenticated, but
 * blocked until you do X», and there is no X. The tenant has left the platform; the only true
 * answer is that there is no session to be had.
 *
 * ⚠️ AND THE SESSION IS REVOKED BEFORE THIS IS THROWN on the `validateAndTouch` path, so an open
 * session does not keep answering 401 while still being a live row somebody could resume. Login
 * throws it without revoking anything, because there is nothing to revoke.
 *
 * The screen's Arabic is the web's, keyed on this code (decisions 172 and 180).
 */
export class OrganizationNotActiveException extends CodedUnauthorizedException {
  constructor() {
    super(
      'ORGANIZATION_NOT_ACTIVE',
      'This organization has been deactivated by the platform operator.',
    );
  }
}

/**
 * 403, not 401 — the caller IS authenticated, they're just not permitted to
 * reach this route until they complete a required step (step-up re-auth,
 * MFA enrollment). Kept distinct from CodedUnauthorizedException so a 401
 * always means "not authenticated / session invalid, go to /login" and a
 * 403 always means "authenticated, but blocked until you do X."
 */
export class CodedForbiddenException extends ForbiddenException {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super({ code, message });
  }
}

export class StepUpRequiredException extends CodedForbiddenException {
  constructor() {
    super('STEP_UP_REQUIRED', 'Re-authentication is required for this action.');
  }
}

export class MfaRequiredException extends CodedForbiddenException {
  constructor() {
    super(
      'MFA_ENROLLMENT_REQUIRED',
      'Multi-factor authentication must be enrolled before continuing.',
    );
  }
}

/**
 * Part II §4.3 — the onboarding wizard is uninterruptible: "no other API call
 * succeeds (403 ONBOARDING_INCOMPLETE) until it finishes".
 *
 * Distinct from MFA_ENROLLMENT_REQUIRED so the client knows WHICH step is
 * outstanding and can route straight to it, rather than guessing and showing
 * the wrong screen.
 */
export class OnboardingIncompleteException extends CodedForbiddenException {
  constructor() {
    super(
      'ONBOARDING_INCOMPLETE',
      'The mandatory password change must be completed before continuing.',
    );
  }
}
