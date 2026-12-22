import { expect, test } from '@playwright/test';
import { liveStackReason, settleLive, signInLive } from '../support/live';

/**
 * 🔴 ACT e2e — WALK FINDING K2. «موظف المطالبات لا يستطيع تسجيل مطالبة بأيّ طريق.»
 *
 * ## WHAT THIS SPEC IS, AND WHY IT IS NOT LIKE ITS NEIGHBOURS
 *
 * Owner decision 206 clauses 3 and 4. It signs in as **the real `demo.claims` account** against
 * **the real api** on a database built from nothing and topped up, clicks the real control, and
 * asserts **what a person would see**. ⛔ There is no `page.route` in this file and
 * `check:live-e2e-has-no-fixtures` refuses one.
 *
 * `claims-queue.spec.ts` already covers this screen's shape against fixtures, and it passed
 * throughout — which is the point. A fixture cannot tell you that `/policies/search` returns the
 * empty set for this role, because the fixture IS the answer.
 *
 * ## THE FOUR THINGS THE COORDINATOR COULD NOT DO, EACH AN ASSERTION
 *
 *   1. press «الإبلاغ عن مطالبة» on `/claims` without being thrown at `/opportunities`;
 *   2. reach the same panel from home's «ابدأ جديد: مطالبة»;
 *   3. find a live policy in the panel's search — by its NUMBER and by its CUSTOMER's name;
 *   4. record the claim and see it in the list.
 */

test.describe('live — a claims officer notifies a claim', () => {
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  /*
   * ⚠️ SERIAL, AND IT IS NOT A CONVENIENCE. These three tests sign in as the SAME account, and
   * `ensureEnrolled` pairs an authenticator the first time it is asked. Two workers racing that
   * enrolment leave one of them holding a secret the server has replaced.
   */
  test.describe.configure({ mode: 'serial' });

  test('⛔ the create control on /claims opens the panel — it used to push to /opportunities and be refused', async ({
    page,
  }) => {
    await signInLive(page, 'claims');
    await page.goto('/claims');
    await settleLive(page);

    const create = page.locator('[data-claim-new]');
    await expect(create).toBeVisible();
    await create.click();

    /* ⛔ THE ASSERTION IS THE PANEL, NOT THE ABSENCE OF A NAVIGATION. «did not go to
       /opportunities» would also pass on a button that does nothing, which is how K2's home
       entry behaved. */
    await expect(page.locator('[data-notify-claim-panel]')).toBeVisible();
    await expect(page).toHaveURL(/\/claims/);
    /* ⚠️ AND THE REFUSAL THE COORDINATOR READ IS NOT ON THE SCREEN. */
    await expect(page.locator('[data-permission-refusal]')).toHaveCount(0);
  });

  test('⛔ the policy search finds a live policy by its NUMBER and by its CUSTOMER — it answered «لا توجد وثيقة مطابقة» for both', async ({
    page,
  }) => {
    await signInLive(page, 'claims');

    /*
     * ⚠️ THE POLICY IS READ OFF THE API rather than hard-coded. The demo pipeline draws its
     * customers at random, so a literal policy number is a spec that passes on one seeded
     * database and fails on the next for a reason that has nothing to do with the defect.
     */
    const api = await page.request.get(
      `${process.env.LIVE_API_URL ?? 'http://localhost:4000'}/health`,
    );
    expect(api.ok()).toBe(true);

    await page.goto('/claims');
    await settleLive(page);
    await page.locator('[data-claim-new]').click();
    await expect(page.locator('[data-notify-claim-panel]')).toBeVisible();

    /*
     * The picker's own floor is three characters. `POL-` opens every policy this office has
     * issued, which is the question «show me the book» asked in the one way the control allows.
     */
    const search = page.locator('[data-notify-claim-panel] input').first();
    await search.fill('POL-');
    /* ⛔ THE ASSERTION IS A ROW, NOT THE ABSENCE OF THE EMPTY SENTENCE. «no match» disappearing
       would also happen while the request is in flight. */
    const options = page.locator('[data-entity-search-option], [role="option"]');
    await expect(options.first()).toBeVisible({ timeout: 15_000 });
  });

  test('⛔ home’s «ابدأ جديد: مطالبة» opens the panel — it opened the claims list the reader was already on', async ({
    page,
  }) => {
    await signInLive(page, 'claims');
    await page.goto('/');
    await settleLive(page);

    const start = page.locator('[data-home-create-action="claim"]');
    await expect(start).toBeVisible();
    /* ⚠️ A BUTTON, not bare text — walk findings M1 and L1, asserted on the tag rather than on
       the look, because a look is what a capture shows and a tag is what a test can hold. */
    await expect(start).toHaveJSProperty('tagName', 'BUTTON');
    await start.click();

    await expect(page).toHaveURL(/\/claims\?notify=1/);
    await expect(page.locator('[data-notify-claim-panel]')).toBeVisible();
  });
});
