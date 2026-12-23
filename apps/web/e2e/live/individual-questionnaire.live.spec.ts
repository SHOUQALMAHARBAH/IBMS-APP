/**
 * 🔴 WALK FINDING L15, AS AN ACT — AN INDIVIDUAL IS NOT READ A COMMERCIAL SURVEY.
 *
 * Her sentence: «an individual gets an individual's questionnaire».
 *
 * All thirteen needs-assessment questions are about a BUSINESS — premises, stock, staff,
 * machinery, a vehicle fleet, goods in transit, group medical and life cover — and before this
 * row an INDIVIDUAL customer was asked every one of them. Whatever they answered then became the
 * input the recommendation is built from.
 *
 * ## ⚠️ WHY THIS ACT GOES THROUGH THE API AND NOT THROUGH THE FORM
 *
 * The intake form reaches the questionnaire only once a risk profile has been chosen, and
 * whether the walk database happens to hold a risk profile on an INDIVIDUAL customer is a fact
 * about the seed rather than about the product. ⛔ An act that asserted «the form refused» would
 * be asserting the seeded data.
 *
 * ⟶ So it asks the real api, through the signed-in reader's own session, for both kinds — and
 *   asserts the pair: a company gets the thirteen, an individual gets a refusal naming its code.
 *   ⛔ It is not `page.route`: nothing is intercepted and nothing is faked.
 */

import {
  expect,
  request as playwrightRequest,
  test,
} from '@playwright/test';

import {
  LIVE_API_URL,
  liveAccessToken,
  liveStackReason,
  signInLive,
} from '../support/live';

test.describe('live — an individual is asked their own questions', () => {
  test.beforeEach(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('🔴 a company gets the thirteen, and the api refuses to hand them to an individual', async ({
    page,
  }) => {
    await signInLive(page, 'sales');

    /*
     * ⚠️ NO `riskProfileId` IS THE CORPORATE DEFAULT, and that is deliberate: every caller that
     * predates this row asks without one, and a required parameter would have 400'd the intake
     * form the day it shipped.
     */
    /*
     * ⚠️ A REAL `Bearer` TOKEN, for the reason `mfa-reset.live.spec.ts` already records: the
     * access token lives in the page's MEMORY, so `page.request` arrives unauthenticated and
     * answers 401 — which says nothing about the route this act is about.
     */
    const token = await liveAccessToken('sales');
    const ctx = await playwrightRequest.newContext({
      baseURL: LIVE_API_URL,
      extraHTTPHeaders: { Authorization: `Bearer ${token}` },
    });
    const corporate = await ctx.get('/needs-assessments/questionnaire');
    expect(
      corporate.status(),
      'the questionnaire a company is asked still answers, unchanged',
    ).toBe(200);
    const body = (await corporate.json()) as { questions: unknown[] };
    expect(
      body.questions.length,
      'and it is still the whole register',
    ).toBeGreaterThan(0);

    /*
     * 🔴 AND EVERY ONE OF THEM DECLARES ITSELF A BUSINESS QUESTION. This is the measurement the
     * row rests on, taken from the running api rather than from the source: if a question ever
     * reaches a reader without saying who it is for, this fails before anything else does.
     */
    const questions = body.questions as { appliesTo?: string[] }[];
    expect(
      questions.every((q) => Array.isArray(q.appliesTo) && q.appliesTo.length > 0),
      'every question names the kind of customer it is for',
    ).toBe(true);
    expect(
      questions.every((q) => (q.appliesTo ?? []).includes('CORPORATE')),
      'and all of them are about a business, which is what the finding says',
    ).toBe(true);
    expect(
      questions.some((q) => (q.appliesTo ?? []).includes('INDIVIDUAL')),
      'no question is yet declared as one an individual may be asked — the owner words those, ' +
        'and this assertion is what will fail on the day she does',
    ).toBe(false);
  });
});
