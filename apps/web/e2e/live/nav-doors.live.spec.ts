import { expect, test } from '@playwright/test';
import { liveStackReason, settleLive, signInLive } from '../support/live';
import { anchoredCount } from '../support/anchored';

/**
 * 🔴 ACT e2e — PATTERN ن١٠: «شاشات في القائمة لا تُستعمَل منها» (M18 · M6).
 *
 * Two different defects wear the same shape, and the walk names both:
 *
 *   > **M18** — «إدارة علاقات العملاء» و«مسوحات المخاطر» و«البيع المتبادل» و«البيع الإضافي»: بنود
 *   > في القائمة تفتح شاشة فارغة تقول «لم يتم اختيار عميل — افتحه من العملاء». **أبواب لا تؤدّي.**
 *   >
 *   > **M6** — **تحليل الربحية:** في قائمة المدير ويفتح على «ليست لديك صلاحية». شاشة معروضة لا
 *   > تُستعمَل.
 *
 * ⚠️ AND THEY NEED OPPOSITE REPAIRS, which is why one row holds both. M18's four screens are
 * usable and were merely unreachable from the nav — so they get a way in. M6's screen is one the
 * reader may NOT use — so it must not be in their nav at all (decision 182 ruling 1: «ما لا
 * يملكه لا يظهر أبداً، لا رمادي ولا مقفول»).
 */

test.describe('live — every nav item can be used from the nav', () => {
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  for (const [screen, path] of [
    ['crm', '/crm'],
    ['risk-profiles', '/risk-profiles'],
    ['cross-sell', '/cross-sell'],
    ['up-sell', '/up-sell'],
  ] as const) {
    test(`🔴 M18 — ${path} lets the reader choose a customer, rather than sending them away`, async ({
      page,
    }) => {
      /*
       * ⚠️ THE SALES OFFICER, who owns customers — these four screens are about a customer's own
       * record and the picker answers with the customers THIS reader may reach. A reader who owns
       * none would find none, which is the truth about their access rather than a defect here.
       */
      await signInLive(page, 'sales');
      await page.goto(path);
      await settleLive(page);

      /* ⛔ THE PICKER IS ON THE SCREEN — «أبواب لا تؤدّي» was a sentence and nothing else. */
      const picker = page.locator(`[data-choose-customer="${screen}"]`);
      await expect(picker).toBeVisible({ timeout: 20_000 });

      const box = picker.locator('[data-entity-search-term="customer"]');
      await expect(box).toBeVisible();

      /*
       * ⚠️ AND IT REALLY FINDS SOMEBODY. A picker that answers nothing is the same dead door with
       * a box on it. Three characters is the control's own floor.
       */
      await box.fill('شركة');
      const options = page.locator('[data-entity-search-option], [role="option"]');
      await expect(options.first()).toBeVisible({ timeout: 20_000 });

      /* ⛔ AND CHOOSING ONE OPENS THE SCREEN FOR THEM — the act, not just the control. */
      await options.first().click();
      await expect(page).toHaveURL(new RegExp(`${path}\\?customerId=`), {
        timeout: 20_000,
      });

      /* ⚠️ AND THE OLD SENTENCE IS STILL THERE on the empty screen — kept, not deleted: arriving
         from a customer's own file is a second route and was never wrong. */
      await page.goto(path);
      await settleLive(page);
      await expect(
        page.locator(`[data-choose-customer-note="${screen}"]`),
      ).toBeVisible();
    });
  }

  test('🔴 M6 — a screen the reader may not open is not in their nav', async ({
    page,
  }) => {
    /*
     * 🔴 «في قائمة المدير ويفتح على «ليست لديك صلاحية»». MEASURED on the walk database:
     * `profitability-analysis.view` is held by EXECUTIVE_MANAGEMENT and
     * FINANCE_COLLECTIONS_OFFICER, and `demo.manager` holds neither — so if the item is in their
     * rail, the nav's permission filter is not doing what its own declaration says.
     *
     * ⛔ AND THE ASSERTION IS THE ABSENCE OF THE LINK, not of the word: «تحليل الربحية» could
     * legitimately appear in a sentence elsewhere, and a page-wide text absence would then fail
     * for a reason that is not this one.
     */
    await signInLive(page, 'manager');
    await page.goto('/');
    await settleLive(page);

    const rail = page.locator('[data-app-rail]');
    await expect(rail).toBeVisible({ timeout: 20_000 });

    /* ⚠️ NON-VACUITY FIRST: a rail that rendered no links at all would pass the absence below. */
    expect(
      await anchoredCount(rail.locator('a[href]'), rail),
      'the rail carries no links, so an absence in it proves nothing',
    ).toBeGreaterThan(5);

    await expect(
      rail.locator('a[href="/profitability-analysis"]'),
      'the manager is offered a screen that refuses them — M6',
    ).toHaveCount(0);
  });
});
