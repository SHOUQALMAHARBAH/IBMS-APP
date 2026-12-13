import { expect, test } from '@playwright/test';

import { shot, shotAuth } from './support/shot';
import { openSecurityPane } from './support/security-tab';

/*
 * ONE PICTURE PER ITEM — owner decision 199.
 *
 * `check:message-72` refuses a `done` row whose screenshot is not on disk at 1400x900, and these
 * are where those files come from. Each test pairs with a `baseline-*.png` taken against the
 * build the owner walked, so the two can be read side by side.
 *
 * ⚠️ THESE DO ASSERT, unlike the baseline file. The baseline is a record of a complaint and must
 * not break when the complaint is answered; an item picture is a claim that something was built,
 * so the assertion is what stops a green row resting on a photograph of a broken screen. ⛔ The
 * assertion is NOT a substitute for the picture — it is the half a machine can check, and the
 * owner reads the other half.
 */

const ADMIN = ['OFFICE_ADMINISTRATOR'];

test.describe('item 7 — a tab shows its own section and nothing else', () => {
  /*
   * ## WHAT THIS PICTURE HAS TO SHOW
   *
   * `baseline-settings-security.png` is the complaint: the strip says «المصادقة متعدّدة العوامل»,
   * that tab's whole content is one line, and below it come three more sections with their own
   * headings — «إعدادات الأمان», «مفاتيح تشفير البيانات», «الإفصاح عن تضارب المصالح» — plus a
   * full-width sign-out. The owner's own sentence for it is «صفحة الامان صارت ع كبر الشاشة».
   *
   * So the pair of claims is: the active pane is the ONLY thing under the strip, and the pane is
   * a form column rather than the width of the screen.
   */
  test('the active pane is the only section under the strip', async ({
    page,
  }) => {
    await shotAuth(page, ADMIN);
    await page.goto('/settings/security');
    await page.waitForLoadState('domcontentloaded');

    const strip = page.locator('[data-settings-tabs]');
    await strip.waitFor({ state: 'visible' });
    await expect(page.getByTestId('security-mfa')).toBeVisible();

    /*
     * THE THREE THAT USED TO SIT BELOW, ASSERTED ABSENT BY THEIR OWN HOOKS.
     *
     * ⚠️ Anchored on the MFA pane being visible above, which is what makes this a finding rather
     * than a description of a blank page: a bare `toHaveCount(0)` is satisfied by a screen that
     * failed to render, and that is the shape `check:absence` exists to refuse.
     */
    await expect(page.getByTestId('security-config')).toHaveCount(0);
    await expect(page.getByTestId('security-keys')).toHaveCount(0);
    await expect(page.getByTestId('security-coi')).toHaveCount(0);

    await shot(page, 'item-07-settings-security');
  });

  test('the form pane is a readable column, not the width of the screen', async ({
    page,
  }) => {
    await shotAuth(page, ADMIN);
    await page.goto('/settings/security');
    await page.waitForLoadState('domcontentloaded');

    const pane = page.getByTestId('security-mfa');
    await expect(pane).toBeVisible();

    /*
     * ⚠️ A BOUND, NOT AN EQUALITY. `36rem` is the declared measure, and asserting the exact pixel
     * value would pin the root font size and break the day anybody retunes it — the opposite of
     * what a design system is for. What the owner complained about is a form laid out at screen
     * width, so what is asserted is that it is not: comfortably under the ~1170px of content this
     * viewport offers, and still wide enough to be a form rather than a crushed column.
     */
    const box = await pane.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeLessThan(700);
    expect(box!.width).toBeGreaterThan(300);
  });

  test('every office-wide tab opens its own pane and no other', async ({
    page,
  }) => {
    /*
     * The other direction, and the one that stops this item being satisfied by deleting the three
     * blocks: each is still REACHABLE, and opening one closes the last.
     */
    await shotAuth(page, ADMIN);
    await page.goto('/settings/security');
    await page.waitForLoadState('domcontentloaded');

    await openSecurityPane(page, 'keys');
    await expect(page.getByTestId('security-mfa')).toHaveCount(0);

    await openSecurityPane(page, 'coi');
    await expect(page.getByTestId('security-keys')).toHaveCount(0);

    await shot(page, 'item-07-settings-security-coi-pane');
  });
});
