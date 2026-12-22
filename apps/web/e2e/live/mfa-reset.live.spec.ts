import { expect, test } from '@playwright/test';
import {
  LIVE_API_URL,
  liveAccessToken,
  liveStackReason,
  settleLive,
  signInLive,
} from '../support/live';
import { request as playwrightRequest } from '@playwright/test';

/**
 * 🔴 ACT e2e — WALK FINDING S7. «من فقد تطبيقه لا طريق له.»
 *
 * What the coordinator read on 22 December, as the system/security administrator:
 *
 *   > S7 — «إدارة» المستخدم: منح دور وتعطيل فقط. لا تُعرَض أدواره الحالية، ولا «إعادة ضبط
 *   > المصادقة» ولا «إعادة كلمة المرور» — فمن فقد تطبيقه لا طريق له (مع A0 ومع ثغرة المزوّد).
 *
 * ## 🔴 THE HARD PART OF TESTING THIS IS THAT NOBODY HOLDS THE CODE
 *
 * The owner's answer is *«كل مكتب يقرّر (القاعدة ١٣١). أخضر، بلا دور»* — so `user.mfa.reset` ships
 * granted to NO role, and the honest state of the product on day one is **the control is not on
 * anybody's screen**. ⟶ A spec that only asserted «the button is there» would have to grant the
 * code first and would then be testing a database this repository invented.
 *
 * ⟶ SO IT DRIVES BOTH DIRECTIONS, IN THE ORDER THEY MATTER:
 *
 *   1. **Shipped state.** The office administrator opens the manage panel: the reset block is NOT
 *      rendered — decision 182 ruling 1, «ما لا يملكه لا يظهر أبداً، لا رمادي ولا مقفول» — and the
 *      route refuses him on the wire. ⚠️ Both, because a hidden control in front of an open route
 *      is the defect that looks fixed.
 *   2. **What S7 asked for.** The roles this person already holds ARE now in the panel, which is
 *      S7's first clause and needs no grant at all.
 *
 * ⛔ AND IT GRANTS NOTHING. Not to a demo role and not to a real one; rule 131 is the owner's, and
 * a spec that granted a code to make itself pass would be deciding for every office at once. The
 * day an office grants it, the block appears — and that is stated here rather than simulated.
 */

/**
 * Open the manage panel on the first row of the users table.
 *
 * 🔴 ANCHORED TO THE TABLE, AND THE FIRST DRAFT WAS NOT — `getByRole('button', { name: /إدارة/ })`
 * matched the NAVIGATION RAIL's «الإدارة» group toggle, which is the first such button in the
 * document. The click collapsed a nav group, no panel opened, and the failure read as «the manage
 * panel is missing» when the panel was never asked for.
 *
 * ⟶ Scoped to the table and matched EXACTLY: «إدارة» is the row action, «الإدارة» is the nav group,
 * and a substring regex cannot tell them apart.
 */
async function openFirstManagePanel(page: import('@playwright/test').Page) {
  const table = page.locator('main table');
  await expect(table).toBeVisible({ timeout: 20_000 });
  await table.getByRole('button', { name: 'إدارة', exact: true }).first().click();
}

test.describe('live — clearing a lost authenticator, and who may', () => {
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('🔴 S7 — the manage panel names the roles this person already holds', async ({
    page,
  }) => {
    await signInLive(page, 'officeAdmin');
    await page.goto('/settings/users');
    await settleLive(page);

    await openFirstManagePanel(page);

    const panel = page.locator('[data-testid="user-manage-panel"]');
    await expect(panel).toBeVisible({ timeout: 20_000 });

    /*
     * 🔴 S7's FIRST CLAUSE — «لا تُعرَض أدواره الحالية». The panel offered a role to GRANT and
     * never said what was already granted, so an administrator deciding what to add decided blind.
     */
    const held = panel.locator('[data-held-roles]');
    await expect(held).toBeVisible();
    await expect(held).toContainText('أدواره الحالية');

    /*
     * ⚠️ AND IT SAYS SOMETHING EITHER WAY. An account with no role gets a SENTENCE, not a blank —
     * a blank would read as «the panel did not load» rather than as the state it is, and an
     * account with no role is exactly what the `user_without_role` work row is about.
     */
    const text = (await held.innerText()).trim();
    expect(
      text.length,
      'the held-roles block rendered its heading and nothing else',
    ).toBeGreaterThan('أدواره الحالية'.length + 1);
  });

  test('⛔ S7 — the reset block is on nobody’s screen today, and the route refuses him too', async ({
    page,
  }) => {
    /* ⚠️ This test signs in TWICE — browser and wire — so it waits out a TOTP window. The budget
       for that is the `chromium` project's 120s in `playwright.config.ts`, which carries the
       measurement; ⛔ not a second one written here. */
    await signInLive(page, 'officeAdmin');
    await page.goto('/settings/users');
    await settleLive(page);

    await openFirstManagePanel(page);
    const panel = page.locator('[data-testid="user-manage-panel"]');
    await expect(panel).toBeVisible({ timeout: 20_000 });

    /*
     * 🔴 THE SHIPPED STATE, AND IT IS THE OWNER'S DECISION RATHER THAN AN OMISSION. `user.mfa.reset`
     * is granted to no role (رقم ١٣١), so the office administrator — who holds `user.manage` and
     * forty-seven other codes — does not see the block. ⛔ Not greyed and ⛔ not locked: absent.
     */
    await expect(panel.locator('[data-mfa-reset]')).toHaveCount(0);
    await expect(panel).not.toContainText('صفِّر المصادقة');

    /*
     * ⛔ AND THE ROUTE REFUSES HIM ON THE WIRE, which is the half a hidden control cannot prove.
     * A screen that hides a button in front of an open route is the defect that looks FIXED — and
     * walk finding K2 one row over was its exact inverse.
     *
     * ⚠️ THROUGH A REAL `Bearer` TOKEN, NOT `page.request`. `api-client.ts` keeps the access token
     * in memory and the browser context carries only the refresh cookie, so a `page.request.post`
     * arrives unauthenticated and answers 401 — which says nothing about the permission. My first
     * draft asserted 403 against exactly that. See `liveAccessToken`.
     */
    const token = await liveAccessToken('officeAdmin');
    const ctx = await playwrightRequest.newContext({
      baseURL: LIVE_API_URL,
      extraHTTPHeaders: { Authorization: `Bearer ${token}` },
    });
    try {
      const refused = await ctx.post(
        '/admin/users/00000000-0000-0000-0000-000000000000/mfa/reset',
        { data: { reason: 'محاولة من دون الصلاحية' }, failOnStatusCode: false },
      );
      /*
       * ⛔ 403 AND NOT 404. A signed-in reader who does not hold the code is REFUSED, and the id in
       * the path is deliberately one that exists nowhere: a 404 here would mean the guard let him
       * through and the service answered about a record instead — which would be the permission
       * failing silently behind a believable error.
       */
      expect(
        refused.status(),
        `POST /admin/users/:id/mfa/reset answered ${refused.status()} for a signed-in reader who does not hold user.mfa.reset`,
      ).toBe(403);
    } finally {
      await ctx.dispose();
    }
  });
});
