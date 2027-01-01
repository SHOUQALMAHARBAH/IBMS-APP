import { expect, request as playwrightRequest, test } from '@playwright/test';
import {
  LIVE_API_URL,
  ensureEnrolled,
  liveEmail,
  livePassword,
  passwordFor,
  liveStackReason,
  nextUnspentCode,
} from '../support/live';

/**
 * 🔴 ACT e2e — WALK FINDING A0. «رمز المصادقة «المنتهي» يُقبَل.»
 *
 * The owner tried four times. Measured in the code, the first half of what she saw is
 * DELIBERATE: `TOTP_WINDOW_STEPS = 1` accepts the previous, current and next 30-second code, so
 * one lives up to 90 seconds. That is drift tolerance and message 77 keeps it by name.
 *
 * ⟶ The real hole was that **nothing stopped the same code being presented twice** (RFC 6238
 *   §5.2). `totp-replay.spec.ts` holds the arithmetic; this holds the WIRE.
 *
 * ## ⚠️ WHY THIS IS AN API-LEVEL LIVE SPEC AND NOT A BROWSER ONE
 *
 * The act being asserted is «the server refuses a second presentation of one code». A browser
 * cannot show that: the sign-in screen would have to be driven twice with the same six digits
 * inside one 30-second window, and whether that is possible depends on how fast the page renders
 * rather than on the rule. ⛔ The request is the act, so the request is what is driven — against
 * the real api, with a real account, which no unit test can do.
 */

test.describe('live — a TOTP code cannot be spent twice', () => {
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('⛔ the SAME code is accepted once and refused the second time, on the wire', async () => {
    expect(livePassword(), 'LIVE_PASSWORD is not set').toBeTruthy();

    /*
     * ⚠️ A ROLE WHOSE ACCOUNT NO OTHER LIVE SPEC SIGNS IN AS. `ensureEnrolled` caches one secret
     * per actor for the run, and spending a step here would make a later sign-in by the same
     * actor present an already-spent code — a cross-spec failure that reads as a product defect.
     */
    const actor = 'dpo' as const;
    const secret = await ensureEnrolled(actor);
    // The account's own: on a stack started again on a database that stands, it was recovered by reset.
    const password = await passwordFor(actor);
    const ctx = await playwrightRequest.newContext({ baseURL: LIVE_API_URL });

    try {
      const login = await ctx.post('/auth/login', {
        data: { email: liveEmail(actor), password },
      });
      const body = (await login.json()) as {
        mfaRequired?: boolean;
        mfaChallengeToken?: string;
      };
      expect(
        body.mfaChallengeToken,
        'the account is not enrolled, so there is no challenge to replay against',
      ).toBeTruthy();

      /*
       * 🔴 ONE CODE, TWO CHALLENGES. A fresh challenge token for each attempt, so what is being
       * refused is unambiguously the CODE and not a spent token — which is the distinction the
       * whole finding turns on.
       */
      /*
       * ⚠️ THROUGH THE HARNESS, NOT `authenticator.generate` DIRECTLY — and the first draft of
       * this spec did the latter and got **401 on the FIRST attempt**. `ensureEnrolled` spends a
       * step to verify the enrolment, and a code minted for «now» moments later belongs to that
       * same step: the api refused it as a replay, correctly, and the test read it as «a correct
       * code was refused». ⟶ `nextUnspentCode` returns a step this run has not spent.
       */
      const code = await nextUnspentCode(actor, secret);

      const first = await ctx.post('/auth/mfa/totp/challenge/verify', {
        data: { mfaChallengeToken: body.mfaChallengeToken, code },
      });
      expect(
        first.status(),
        'the first presentation of a correct code was refused',
      ).toBe(200);

      const second = await ctx.post('/auth/login', {
        data: { email: liveEmail(actor), password },
      });
      const again = (await second.json()) as { mfaChallengeToken?: string };
      const replay = await ctx.post('/auth/mfa/totp/challenge/verify', {
        data: { mfaChallengeToken: again.mfaChallengeToken, code },
      });

      /* ⛔ THE WHOLE FINDING. Same code, inside its own live window, on a fresh challenge. */
      expect(
        replay.ok(),
        'the api accepted the SAME TOTP code twice — walk finding A0, RFC 6238 §5.2',
      ).toBe(false);
    } finally {
      await ctx.dispose();
    }
  });
});
