import { expect, test } from '@playwright/test';
import { liveStackReason, settleLive, signInLive } from '../support/live';
import { anchoredCount } from '../support/anchored';

/**
 * 🔴 ACT e2e — PATTERN ن٩: «تمّت / لم تبدأ / الحالية» under chains that are FILTERS (L3 · A20 · K1).
 *
 *   > **L3** — «تحت كل مرحلة في السلسلة «لم تبدأ/الحالية» وهي مرشّحات لا مراحل تقدّم».
 *   > **A20** — «في السلسلة السيناريوهات غير المختارة مكتوب تحتها «تمّت» (كلمة مراحل لا سيناريوهات)».
 *
 * ⚠️ AND THE WORDS WERE NEVER DRAWN ON SCREEN — they are in a `VISUALLY_HIDDEN` span, which is
 * why no capture could show this and why the assertions below read the ACCESSIBILITY tree rather
 * than the picture. A chain that looks right and tells a screen-reader user that nine full
 * buckets «have not started» is wrong in the half nobody photographs.
 */

test.describe('live — a filter chain states a count, not a progress', () => {
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('🔴 L3 — the claims stage chain claims no progress', async ({ page }) => {
    /*
     * `Pipeline` mapped every unselected stage to `'todo'`, so each bucket's hidden word was «لم
     * تبدأ» — on a list where K1 measured seven claims spread across ten stages.
     */
    await signInLive(page, 'claims');
    await page.goto('/claims');
    await settleLive(page);

    const chain = page.locator('ol').filter({ has: page.locator('[data-step-count]') }).first();
    await expect(chain).toBeVisible({ timeout: 20_000 });

    /* ⛔ NON-VACUITY: the chain really has buckets, so an absence below means something. */
    expect(
      await anchoredCount(chain.locator('[data-step-count]'), chain),
      'no counted stage on /claims, so this proves nothing',
    ).toBeGreaterThan(3);

    /*
     * 🔴 THE THREE PROGRESS WORDS ARE GONE FROM THE CHAIN. Asserted INSIDE the chain and not
     * page-wide: «تمّت» is a legitimate word elsewhere on a claims screen — a settled claim's own
     * status, for one — and a page-wide absence would fail for a reason that is not this one.
     */
    for (const word of ['لم تبدأ', 'تمّت']) {
      await expect(
        chain.getByText(word),
        `the filter chain still announces «${word}»`,
      ).toHaveCount(0);
    }

    /*
     * ⚠️ AND THE COUNT IS STILL ANNOUNCED. Her row says «a filter chain shows its count only», so
     * removing the words without keeping the number would satisfy the absence above and leave a
     * screen-reader user with a row of bare stage names.
     */
    await expect(chain.locator('[data-step-count]').first()).toBeVisible();
  });

  test('🔴 A20 — an unselected BCP scenario is not «تمّت»', async ({ page }) => {
    /*
     * `/bcp-dr-plans` mapped a scenario that HAS a plan to `'done'`, so «تمّت» meant «there is a
     * plan on file» — a stages word for a thing that is not a stage, which is her own reading.
     */
    await signInLive(page, 'compliance');
    await page.goto('/bcp-dr-plans');
    await settleLive(page);

    const chain = page.locator('[data-bcp-chain]');
    await expect(chain).toBeVisible({ timeout: 20_000 });

    expect(
      await anchoredCount(chain.locator('li'), chain),
      'the scenario chain is empty, so an absence in it proves nothing',
    ).toBeGreaterThan(1);

    await expect(
      chain.getByText('تمّت'),
      'an unselected scenario still reads «تمّت» — A20',
    ).toHaveCount(0);

    /*
     * ⛔ AND THE CHOSEN ONE IS STILL MARKED, as the current one OF THESE rather than as the
     * current step of a process: `aria-current="true"`, not `"step"`.
     */
    await expect(chain.locator('[aria-current="true"]')).toHaveCount(1);
    await expect(chain.locator('[aria-current="step"]')).toHaveCount(0);
  });
});
