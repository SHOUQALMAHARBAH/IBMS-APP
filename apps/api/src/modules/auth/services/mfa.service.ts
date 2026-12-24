import { Injectable } from '@nestjs/common';
// Pinned to otplib 12.0.1, not the current-latest 13.x — v13 is a ground-up
// API redesign (class/functional, no `authenticator` facade) with far less
// real-world usage precedent. For security-critical MFA code, the
// well-documented v12 facade is the safer choice; the deprecation warning
// is a migration nudge, not a vulnerability (0 findings either way via
// `npm audit`). Revisit deliberately, the same way the Prisma 6-vs-7 call
// was recorded — see ibms-brain/meta/designs.
import { authenticator } from 'otplib';
import * as QRCode from 'qrcode';
import { decryptField, encryptField } from '../../../common/crypto.util';
import { MfaCredentialRepository } from '../../../repositories/mfa-credential.repository';

/*
 * WHAT THE USER'S AUTHENTICATOR APP CALLS THIS ACCOUNT.
 *
 * The product is WASEET 360; `IBMS` was the internal codename and must not appear anywhere a
 * person reads, which includes the entry in their phone.
 *
 * THE CONSEQUENCE IS RECORDED RATHER THAN DISCOVERED: the issuer is baked into the `otpauth://`
 * URI at ENROLMENT time, so this changes the label of NEW pairings only — anybody already paired
 * keeps seeing the old name in their app until they re-enrol, and there is no repair that reaches
 * them and none is needed. Verification reads the SECRET and nothing else, so no existing code
 * stops working; measured, this constant has exactly one reader, `keyuri` below.
 */
const ISSUER = 'WASEET 360';

/**
 * Part II §4.3.2 — accept the previous, current and next 30-second code.
 *
 * otplib's default is ZERO tolerance, which is the cause of the "the code is
 * wrong even though I set it up right" reports the spec calls out: a phone
 * whose clock has drifted by a few seconds generates a code the server has
 * already moved past. One step either side absorbs that drift without
 * meaningfully widening the guessing window — a code stays valid for at most 90
 * seconds rather than 30, and brute force is bounded by the lockout counter,
 * not by this.
 *
 * The server's own clock must be NTP-synced; this tolerates a user's drift, not
 * ours.
 */
const TOTP_WINDOW_STEPS = 1;

/** One 30-second TOTP step, in seconds. Named so the tolerance above reads as
 * a number of steps rather than a magic constant. */
export const TOTP_STEP_SECONDS = 30;

@Injectable()
export class MfaService {
  /*
   * ⚠️ THE CREDENTIAL REPOSITORY, for `verifyCodeOnce` alone — walk finding A0. Every other
   * method here is pure arithmetic over a secret, and keeping them that way is why the replay
   * guard is a SEPARATE method rather than a condition inside `verifyCode`: four call sites use
   * the pure one for enrolment and step-up, where there is no credential row to spend yet.
   */
  constructor(private readonly credentials: MfaCredentialRepository) {}

  generateTotpSecret(): string {
    return authenticator.generateSecret();
  }

  encryptSecret(secret: string): string {
    return encryptField(secret);
  }

  private decryptSecret(secretEnc: string): string {
    return decryptField(secretEnc);
  }

  buildOtpAuthUri(email: string, secret: string): string {
    return authenticator.keyuri(email, ISSUER, secret);
  }

  generateQrCodeDataUrl(otpAuthUri: string): Promise<string> {
    return QRCode.toDataURL(otpAuthUri);
  }

  /**
   * Validates a TOTP code against the stored secret, with the §4.3.2 tolerance.
   *
   * `authenticator.verify` reads its window from the shared `authenticator`
   * options, so the tolerance is applied through a per-call clone rather than by
   * mutating global state — otplib's facade is a singleton, and a global
   * `options` assignment here would silently change the behaviour of every other
   * caller in the process.
   */
  verifyCode(code: string, secretEnc: string): boolean {
    try {
      const totp = authenticator.clone({
        window: TOTP_WINDOW_STEPS,
        step: TOTP_STEP_SECONDS,
      });
      return totp.verify({
        token: code,
        secret: this.decryptSecret(secretEnc),
      });
    } catch {
      return false;
    }
  }

  /**
   * 🔴 WHICH TIME-STEP A CODE BELONGS TO — the half `verifyCode` cannot answer.
   *
   * ## WHY IT HAS TO BE ASKED AT ALL — WALK FINDING A0
   *
   * `verify` answers yes or no. A replay guard needs to know WHICH of the three accepted steps
   * matched, so it can refuse one that has already been spent. ⟶ Each candidate step is checked
   * on its own, with the window CLOSED and the clock moved to that step's own instant.
   *
   * ⚠️ `epoch` IS IN MILLISECONDS and `step` is in seconds — otplib takes the two in different
   * units, and a step number multiplied by 30 instead of 30_000 lands the clock in 1970, where
   * every candidate fails and every correct code is refused.
   *
   * ⛔ IT RETURNS `null` RATHER THAN THROWING on a bad code. A wrong code is an ordinary answer on
   * this path — the caller turns it into «الرمز غير صحيح» — and an exception would make the
   * commonest outcome the exceptional one.
   */
  stepForCode(code: string, secretEnc: string, now: Date): number | null {
    let secret: string;
    try {
      secret = this.decryptSecret(secretEnc);
    } catch {
      return null;
    }
    const current = Math.floor(now.getTime() / 1000 / TOTP_STEP_SECONDS);
    for (
      let delta = -TOTP_WINDOW_STEPS;
      delta <= TOTP_WINDOW_STEPS;
      delta += 1
    ) {
      const step = current + delta;
      try {
        const at = authenticator.clone({
          window: 0,
          step: TOTP_STEP_SECONDS,
          epoch: step * TOTP_STEP_SECONDS * 1000,
        });
        if (at.verify({ token: code, secret })) return step;
      } catch {
        /* A malformed token fails every candidate; keep going rather than abandoning the loop,
           so a throw on one step cannot hide a match on another. */
      }
    }
    return null;
  }

  /**
   * 🔴 VERIFY A CODE **ONCE** — WALK FINDING A0, and RFC 6238 §5.2.
   *
   * ## WHAT THE OWNER FOUND
   *
   * «رمز المصادقة «المنتهي» يُقبَل», tried four times. Measured in this file: the first half was
   * DELIBERATE — `TOTP_WINDOW_STEPS = 1` accepts the previous, current and next code, so one
   * lives up to 90 seconds. That is drift tolerance, it is common practice, and it STAYS.
   *
   * ⟶ The real hole is the other half: **nothing stopped the same code being presented twice.** A
   *   code read over a shoulder or caught in a screen share stayed usable for its whole window
   *   after its owner had signed in with it. RFC 6238 §5.2: a verifier MUST NOT accept a second
   *   authentication with the same time-step.
   *
   * ## ⚠️ `<=`, NOT `===`
   *
   * A step EARLIER than the last accepted one is refused too. Accepting the previous code after
   * the current one has been used would let an attacker hold a code back and spend it afterwards,
   * which is the same replay one step to the left.
   *
   * ## ⛔ AND THE STEP IS RECORDED BEFORE THE CALLER IS TOLD «yes»
   *
   * The write is awaited, so a caller that goes on to issue a session cannot do so against a
   * credential whose spend has not landed. ⚠️ Two requests racing with the same code both read
   * the old `lastAcceptedTotpStep`, and the loser's write is a no-op — so the guard is
   * best-effort under a true race and exact in every ordinary case. ⛔ Said here rather than
   * claimed away: closing it needs a conditional UPDATE, and `race-safe-invariants.md` is where
   * that belongs if the owner ever asks for it.
   */
  async verifyCodeOnce(
    code: string,
    credential: {
      id: string;
      secretEnc: string | null;
      lastAcceptedTotpStep: number | null;
    },
    now: Date = new Date(),
  ): Promise<boolean> {
    if (!credential.secretEnc) return false;
    const step = this.stepForCode(code, credential.secretEnc, now);
    if (step === null) return false;
    if (
      credential.lastAcceptedTotpStep !== null &&
      step <= credential.lastAcceptedTotpStep
    ) {
      return false;
    }
    await this.credentials.recordAcceptedTotpStep(credential.id, step);
    return true;
  }
}
