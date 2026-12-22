import { expect, test } from '@playwright/test';
import { liveStackReason, settleLive, signInLive } from '../support/live';

/**
 * 🔴 ACT e2e — WALK FINDING Q6. «في تقويم العمل «يسري من 1/1/1970».»
 *
 * The DATE is right and means nothing to a reader. `db:seed` writes the first link of every
 * working-week chain with the epoch, deliberately, and says why in the row's own `reason` column:
 * «the week every deadline in this database was already computed with, recorded so that nothing
 * moves until this office chooses otherwise». It has to precede every date that exists.
 *
 * ⛔ So the stored value is NOT moved — that would make an older deadline uninterpretable, which
 * is the one thing the chain exists to prevent. ⟶ The RENDER says what it means.
 *
 * ## ⚠️ WHY A LIVE SPEC
 *
 * The row only exists because a SEED wrote it. A fixture would be me choosing the date the screen
 * is then asked about, which proves nothing about what an office's own first link holds.
 */

test.describe('live — the working-week chain says what the epoch means', () => {
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('⛔ «1/1/1970» is nowhere, and the first link reads «منذ البداية»', async ({ page }) => {
    await signInLive(page, 'compliance');
    await page.goto('/settings/working-calendar');
    await settleLive(page);

    const body = page.locator('main');

    /* 🔴 NON-VACUITY FIRST: the chain has to be on screen before an absence in it means
       anything. The seed writes one link per office, so there is always at least one. */
    await expect(
      body.getByText('منذ البداية', { exact: false }).first(),
      'the chain’s first link does not say what its date means',
    ).toBeVisible({ timeout: 20_000 });

    /*
     * ⛔ AND THE EPOCH IS NOT PRINTED, in any of the shapes `formatDate` can produce for it.
     * ⚠️ The YEAR alone is the assertion that cannot be dodged: «1/1/1970», «01/01/1970» and
     * «١٩٧٠/١/١» all carry it, and no legitimate figure on this screen is 1970.
     */
    await expect(body).not.toContainText('1970');
    await expect(body).not.toContainText('١٩٧٠');
  });
});
