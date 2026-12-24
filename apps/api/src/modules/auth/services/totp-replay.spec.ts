import { beforeAll, describe, expect, it, vi } from 'vitest';
import { randomBytes } from 'node:crypto';
import { authenticator } from 'otplib';
import { MfaService, TOTP_STEP_SECONDS } from './mfa.service';

/**
 * 🔴 WALK FINDING A0 — A TOTP CODE MAY NOT BE USED TWICE.
 *
 * ## WHAT THE OWNER REPORTED, AND WHAT WAS ACTUALLY WRONG
 *
 * «رمز المصادقة «المنتهي» يُقبَل» — she tried four times. Measured in `mfa.service.ts`, the first
 * half of that is DELIBERATE: `TOTP_WINDOW_STEPS = 1` accepts the previous, current and next
 * 30-second code, so one lives up to 90 seconds rather than 30. That is drift tolerance for a
 * phone whose clock has slipped, it is common practice, and message 77 says it STAYS.
 *
 * ⟶ The real hole was the other half: **nothing stopped the same code being presented twice.** A
 *   code read over a shoulder or caught in a screen share stayed usable for the rest of its
 *   window after its owner had signed in with it. RFC 6238 §5.2: a verifier MUST NOT accept a
 *   second authentication with the same time-step.
 *
 * ## ⚠️ BOTH DIRECTIONS, WHICH IS WHAT THE MESSAGE ASKS FOR
 *
 * A guard that refused everything would pass the replay test and lock every user out. So each
 * case below has its mirror: the first use is accepted, the second refused; a NEW code in the
 * same window is accepted; and the tolerance window still works, which is the behaviour the
 * owner explicitly kept.
 */

/** A credential double that remembers what the service spends, like the column does. */
function credentialDouble(secretEnc: string) {
  const row = {
    id: 'cred-1',
    secretEnc,
    lastAcceptedTotpStep: null as number | null,
  };
  const recordAcceptedTotpStep = vi.fn((_id: string, step: number) => {
    row.lastAcceptedTotpStep = step;
    return Promise.resolve(undefined);
  });
  return { row, recordAcceptedTotpStep };
}

function serviceWith(recordAcceptedTotpStep: unknown): MfaService {
  return new MfaService({
    recordAcceptedTotpStep,
  } as unknown as ConstructorParameters<typeof MfaService>[0]);
}

/** The code the authenticator app would show at `now`. */
function codeAt(secret: string, now: Date): string {
  return authenticator
    .clone({ step: TOTP_STEP_SECONDS, epoch: now.getTime() })
    .generate(secret);
}

/* ⚠️ The key is set before any secret is encrypted. `crypto.util.ts` throws without it, and the
   throw happens at MODULE EVALUATION if the secret is built at the top level — which reports as
   «no tests» rather than as a missing variable. The sibling spec does the same. */
beforeAll(() => {
  process.env.MFA_ENCRYPTION_KEY ??= randomBytes(32).toString('base64');
});

describe('TOTP replay — walk finding A0', () => {
  const plain = new MfaService({} as never);
  let secret = '';
  let secretEnc = '';
  beforeAll(() => {
    secret = plain.generateTotpSecret();
    secretEnc = plain.encryptSecret(secret);
  });
  /* A fixed instant, so the test does not straddle a 30-second boundary and fail for the clock
     rather than for the code — the flake every TOTP test eventually pays for. */
  const now = new Date('2026-12-22T09:00:15.000Z');

  it('🔴 accepts a correct code ONCE and refuses the SAME code the second time', async () => {
    const { row, recordAcceptedTotpStep } = credentialDouble(secretEnc);
    const service = serviceWith(recordAcceptedTotpStep);
    const code = codeAt(secret, now);

    expect(await service.verifyCodeOnce(code, row, now)).toBe(true);
    /* ⛔ THE MIRROR, and it is the whole finding: the same code, inside its own live window. */
    expect(await service.verifyCodeOnce(code, row, now)).toBe(false);
  });

  it('⚠️ and a DIFFERENT, later code is still accepted — the guard is not a lockout', async () => {
    const { row, recordAcceptedTotpStep } = credentialDouble(secretEnc);
    const service = serviceWith(recordAcceptedTotpStep);

    expect(await service.verifyCodeOnce(codeAt(secret, now), row, now)).toBe(
      true,
    );
    const later = new Date(now.getTime() + TOTP_STEP_SECONDS * 1000);
    expect(
      await service.verifyCodeOnce(codeAt(secret, later), row, later),
    ).toBe(true);
  });

  it('⛔ refuses a code from an EARLIER step once a later one has been spent', async () => {
    /*
     * The `<=` half. Accepting the previous code after the current one has been used would let
     * somebody hold a code back and spend it afterwards — the same replay, one step to the left.
     */
    const { row, recordAcceptedTotpStep } = credentialDouble(secretEnc);
    const service = serviceWith(recordAcceptedTotpStep);
    const earlier = new Date(now.getTime() - TOTP_STEP_SECONDS * 1000);

    expect(await service.verifyCodeOnce(codeAt(secret, now), row, now)).toBe(
      true,
    );
    expect(
      await service.verifyCodeOnce(codeAt(secret, earlier), row, now),
    ).toBe(false);
  });

  it('✅ the ±1 step tolerance SURVIVES — the owner kept it by name', async () => {
    /*
     * Message 77: «`TOTP_WINDOW_STEPS = 1` stays (owner informed: a code lives ≤ 90 s)». A fix
     * that narrowed the window would «solve» the report by breaking every phone whose clock has
     * drifted, which is the behaviour the window exists for.
     */
    const service = serviceWith(vi.fn(() => Promise.resolve(undefined)));
    for (const offset of [-TOTP_STEP_SECONDS, 0, TOTP_STEP_SECONDS]) {
      const { row } = credentialDouble(secretEnc);
      const drifted = new Date(now.getTime() + offset * 1000);
      expect(
        await service.verifyCodeOnce(codeAt(secret, drifted), row, now),
        `a code ${offset}s away was refused — the drift window has narrowed`,
      ).toBe(true);
    }
  });

  it('⛔ a wrong code is refused and spends nothing', async () => {
    const { row, recordAcceptedTotpStep } = credentialDouble(secretEnc);
    const service = serviceWith(recordAcceptedTotpStep);

    expect(await service.verifyCodeOnce('000000', row, now)).toBe(false);
    /* ⚠️ AND NOTHING WAS RECORDED. A guard that advanced the step on a FAILED attempt would let
       anybody lock an account's current window by typing six wrong digits. */
    expect(recordAcceptedTotpStep).not.toHaveBeenCalled();
    expect(row.lastAcceptedTotpStep).toBeNull();
  });

  it('⚠️ a credential that has never verified (null) accepts its first code', async () => {
    /* The column is nullable because a credential enrolled before it existed has no step, and
       backfilling it with «now» would lock every paired account out for up to 90 seconds. */
    const { row, recordAcceptedTotpStep } = credentialDouble(secretEnc);
    expect(row.lastAcceptedTotpStep).toBeNull();
    const service = serviceWith(recordAcceptedTotpStep);
    expect(await service.verifyCodeOnce(codeAt(secret, now), row, now)).toBe(
      true,
    );
  });

  it('⚠️ `stepForCode` names the step a code belongs to, and the steps differ by one', () => {
    /* The arithmetic the guard rests on: `epoch` is MILLISECONDS and `step` is SECONDS, and a
       step multiplied by 30 instead of 30_000 lands the clock in 1970 — where every candidate
       fails and every correct code is refused. */
    const service = serviceWith(vi.fn());
    const here = service.stepForCode(codeAt(secret, now), secretEnc, now);
    const next = new Date(now.getTime() + TOTP_STEP_SECONDS * 1000);
    const there = service.stepForCode(codeAt(secret, next), secretEnc, next);
    expect(here).not.toBeNull();
    expect(there).toBe((here as number) + 1);
  });
});
