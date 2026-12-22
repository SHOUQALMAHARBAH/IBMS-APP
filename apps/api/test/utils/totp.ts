import { authenticator } from 'otplib';

/**
 * 🔴 A TOTP CODE FROM A STEP THIS PROCESS HAS NOT SPENT — WALK FINDING A0's CONSEQUENCE FOR TESTS.
 *
 * ## WHY EVERY `authenticator.generate` IN `apps/api/test/` BECAME THIS
 *
 * Message 77 gave the api a replay guard: `MfaCredential.lastAcceptedTotpStep` records the step a
 * code belonged to, and a step at or below it is refused (RFC 6238 §5.2). The owner reported the
 * hole — «رمز المصادقة «المنتهي» يُقبَل» — and it is closed.
 *
 * ⟶ And it broke **16 e2e tests at once, every one with `401 Unauthorized`**. An e2e enrols an
 *   authenticator and then signs in with it milliseconds later: both codes belong to the same
 *   30-second step, so the second is a replay and the api refuses it. **The tests were wrong and
 *   the product is right** — a real person does not present the same six digits twice.
 *
 * ## ⚠️ WHAT IT DOES, AND WHY IT IS NOT A SLEEP
 *
 * It hands back the code for the next step it has not already handed back FOR THAT SECRET, and
 * waits only when that step is past what the server's ±1 window can still accept. ⛔ A
 * `sleep(30_000)` after every enrolment would add minutes to a suite of 133 call sites, and a
 * suite nobody runs is a suite that proves nothing.
 *
 * ## ⛔ KEYED ON THE SECRET, NOT ON A USER OR AN EMAIL
 *
 * The secret IS the credential the server records a step against, and an e2e creates its users
 * inline with no stable id to key on. ⚠️ Two credentials cannot share a secret — `generateSecret`
 * is random — so the key cannot collide.
 */
const SPENT = new Map<string, number>();

/** One TOTP step, in seconds — the api's own `TOTP_STEP_SECONDS`. */
const STEP_SECONDS = 30;

/** How far either side of «now» the api still accepts — its own `TOTP_WINDOW_STEPS`. */
const WINDOW_STEPS = 1;

export async function freshTotp(secret: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000 / STEP_SECONDS);
  const want = Math.max(now, (SPENT.get(secret) ?? -1) + 1);

  /*
   * ⚠️ THE WAIT IS AFTER `want` IS KNOWN, not before. Computing it from the PREVIOUS step waits
   * for a window that has already opened and then presents the real code early — which the api
   * refuses, and the test reads as «a correct code was rejected». The web harness shipped exactly
   * that bug first and two of its ten specs failed with no explanation of why.
   */
  while (Math.floor(Date.now() / 1000 / STEP_SECONDS) < want - WINDOW_STEPS) {
    await new Promise((resolve) => setTimeout(resolve, 250));
  }

  SPENT.set(secret, want);
  return authenticator
    .clone({ step: STEP_SECONDS, epoch: want * STEP_SECONDS * 1000 })
    .generate(secret);
}

/**
 * Forget what this secret has spent.
 *
 * ⛔ FOR A TEST THAT DELETES AND RE-ENROLS THE SAME SECRET, which is the only case where the
 * server's counter goes backwards and this one must follow. ⚠️ Nothing else may call it: clearing
 * the map to «fix» a refusal would re-create the defect the guard exists for, inside the suite
 * that is supposed to prove it.
 */
export function forgetSpentSteps(secret: string): void {
  SPENT.delete(secret);
}
