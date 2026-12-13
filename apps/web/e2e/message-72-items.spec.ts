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

test.describe('item 1 — the sign-in screen is Login.dc.html', () => {
  /*
   * ## WHAT THE BOARD SPECIFIES, AND WHAT WAS THERE
   *
   * `docs/design-system/templates/Login.dc.html`: the WHOLE PAGE split into two halves, a large
   * mark centred in the dark half whose ring draws itself, the product's name and tagline along
   * that half's bottom edge, and a 380px form under «أهلاً بعودتك» / «سجّل دخولك إلى مكتبك.».
   *
   * `docs/message-72-shots/baseline-login.png`: a 58rem CARD floating in the middle of a grey
   * page, with the two halves inside it, a 46px mark in the top corner, grey filled fields, and
   * capability prose where the board puts the name.
   */
  test('the page is two full-height halves, not a card on a page', async ({
    page,
  }) => {
    await shotAuth(page, ADMIN);
    await page.goto('/login');
    await page.waitForLoadState('domcontentloaded');

    const heading = page.getByRole('heading', { level: 1 });
    await expect(heading).toHaveText('أهلاً بعودتك');

    /*
     * THE "NOT A CARD" CLAIM, MEASURED RATHER THAN EYEBALLED.
     *
     * ⚠️ A card is a box with a page showing around it, so what distinguishes the two is whether
     * the halves REACH THE EDGES. The brand half must run the full height of the viewport and the
     * two together the full width — which the 58rem centred card could not do at 1400px, and
     * which no amount of restyling the card's inside would have achieved.
     */
    const brand = page
      .locator('[data-auth-orbits]')
      .locator('xpath=ancestor::section[1]');
    const box = await brand.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.height).toBeGreaterThanOrEqual(880);
    expect(box!.y).toBeLessThanOrEqual(1);

    await shot(page, 'item-01-login');
  });

  test('the dark half carries the mark, the orbits and the board’s own two lines', async ({
    page,
  }) => {
    await shotAuth(page, ADMIN);
    await page.goto('/login');
    await page.waitForLoadState('domcontentloaded');

    // The board's motion, which `BrandMark[data-animate]` already provided and message 70 hung
    // on the wrong composition.
    await expect(
      page.locator('.waseet-mark[data-animate="true"]'),
    ).toBeVisible();
    await expect(page.locator('[data-auth-orbits] .ws-orbit')).toHaveCount(1);
    await expect(
      page.locator('[data-auth-orbits] .ws-orbit-outer'),
    ).toHaveCount(1);

    /*
     * ⚠️ READ FROM THE DOM RATHER THAN FROM A SCREEN-READER QUERY. The whole dark half is
     * `aria-hidden` — as the board has it, because it is decorative plus a restatement of the
     * name the form half already carries — so `getByText` would not find these, and that absence
     * is correct rather than a defect.
     */
    const panel = page.locator('section[aria-hidden="true"]').first();
    await expect(panel).toContainText('وسيط 360');
    await expect(panel).toContainText(
      'إدارة مكتب الوساطة، من العميل الأول حتى التسوية',
    );
  });

  test('the form column is the board’s measure, and its own line is under the heading', async ({
    page,
  }) => {
    await shotAuth(page, ADMIN);
    await page.goto('/login');
    await page.waitForLoadState('domcontentloaded');

    await expect(page.getByText('سجّل دخولك إلى مكتبك.')).toBeVisible();

    /*
     * ⛔ AND THE PITCH IS ASSERTED ABSENT, which is what stops this item being satisfied by a
     * board-shaped page that still carries the prose the board does not have. Anchored on the
     * heading above, so a page that failed to render cannot pass it.
     */
    await expect(page.getByText('تحوّل رقميّ، بامتثال كامل')).toHaveCount(0);

    const form = page.locator('form').first();
    const box = await form.boundingBox();
    expect(box).not.toBeNull();
    // The board's 380px, with room for the border box; a bound, never an equality.
    expect(box!.width).toBeLessThanOrEqual(400);
    expect(box!.width).toBeGreaterThan(280);
  });
});
