import { expect, test } from '@playwright/test';
import { liveStackReason, settleLive, signInLive } from '../support/live';

/**
 * 🔴 ACT e2e — PATTERN ن٤: «moving fields and errors before typing» (A19 · A24).
 *
 * Two defects, one complaint — the screen reacting to the reader before the reader has acted:
 *
 *   > **A19** — «أصول المعلومات»: … 🎨 بعد اختيار المالك يظهر زرّ «مسح» فتنزل الخانات تحت المؤشّر.
 *   >
 *   > **A24** — لوحة «إنشاء دور»: خطأ «الاسم بالإنجليزية مطلوب» أحمر قبل أن يكتب أحد.
 *
 * ⚠️ AND BOTH ARE MEASURED RATHER THAN LOOKED AT. «The fields moved» is a geometry claim, so the
 * test reads the control's own height before and after; «an error appeared too early» is a
 * presence claim at a named moment, so the test names both moments — the one where it must be
 * absent and the one where it must still appear.
 */

test.describe('live — nothing moves, and nothing is refused before it is typed', () => {
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('🔴 A19 — choosing from a picker does not push the fields below it down', async ({
    page,
  }) => {
    /*
     * 🔴 THE CAUSE IS IN THE PRIMITIVE, NOT ON HER SCREEN. `EntitySearch`'s chosen row was
     * `flexWrap: 'wrap'` around an input carrying `CONTROL`, whose `width: '100%'` takes the whole
     * line — so the Clear button could NEVER fit beside the box and wrapped to a second line
     * EVERY time, growing the row by a control's height.
     *
     * ⚠️ WHICH IS WHY THE HOST HERE IS `/crm` RATHER THAN «أصول المعلومات». The defect belongs to
     * the control, so any one of its pickers proves it, and this is the one a seeded role is
     * already known to be able to reach and search (`nav-doors.live.spec.ts` drives the same
     * box). ⛔ Choosing her screen and discovering the actor lacks `information-asset.manage`
     * would have measured a refusal page and called it a clean geometry.
     *
     * ⚠️ AND IT IS NOT A NARROW-VIEWPORT CASE. `flexWrap` reads like a responsive courtesy; with
     * a 100%-wide child it fires unconditionally, which is why no resize is needed to see it.
     */
    await signInLive(page, 'sales');
    await page.goto('/crm');
    await settleLive(page);

    const picker = page.locator('[data-entity-search="customer"]').first();
    await expect(picker).toBeVisible({ timeout: 20_000 });

    /*
     * ⚠️ THE MEASUREMENT IS THE PICKER'S OWN HEIGHT, not the top edge of a field further down. A
     * field below could move for reasons that are not this one — a list loading, a sentence
     * appearing — and the claim is specifically that THIS control does not grow.
     */
    const before = await picker.boundingBox();
    expect(before, 'the picker has no box to measure').not.toBeNull();

    const box = picker.locator('[data-entity-search-term="customer"]');
    await box.fill('شركة');
    const options = page.locator('[data-entity-search-option], [role="option"]');
    await expect(options.first()).toBeVisible({ timeout: 20_000 });
    await options.first().click();

    /*
     * ⛔ NON-VACUITY: the Clear button really is there now. If it never appeared, «nothing moved»
     * would be true and would prove nothing at all — which is the shape of this whole defect.
     */
    await expect(
      page.locator('[data-entity-search-clear="customer"]').first(),
    ).toBeVisible({ timeout: 20_000 });

    const after = await page
      .locator('[data-entity-search="customer"]')
      .first()
      .boundingBox();
    expect(after, 'the picker lost its box').not.toBeNull();
    expect(
      Math.round(after!.height),
      'the picker grew when the Clear button appeared — every field below it dropped',
    ).toBe(Math.round(before!.height));
  });

  test('🔴 A24 — the create-role panel refuses nothing until the reader has acted', async ({
    page,
  }) => {
    /*
     * `machineNameProblem('')` is `'empty'` and `nameEn` starts empty, so the panel used to open
     * with a red `role="alert"` under its first box — announced by a screen reader on open — for
     * not having done something nobody had yet had the chance to do.
     *
     * ⚠️ THE SENTENCE ITSELF IS UNCHANGED AND STILL TRUE. What moved is WHEN it is earned, so
     * both halves are asserted: absent on arrival, present once the box has been left empty. ⛔ A
     * fix that simply deleted the sentence would pass the first assertion and lose the thing it
     * was for.
     */
    await signInLive(page, 'officeAdmin');
    await page.goto('/settings/roles');
    await settleLive(page);

    await page.locator('[data-access-create]').first().click();

    const nameEn = page.locator('[data-create-name-en]');
    await expect(nameEn).toBeVisible({ timeout: 20_000 });

    /* ⛔ NOTHING RED BEFORE ANYBODY HAS TYPED. */
    await expect(
      page.locator('[data-machine-name-problem]'),
      'the panel accuses the reader on open — A24',
    ).toHaveCount(0);

    /*
     * ⟶ AND IT IS STILL EARNED: pressing the button on an empty box is the moment the form may
     *   have an opinion about what is in it.
     *
     * ⛔ AND NOT ON BLUR, WHICH A BISECTION RULED OUT. A first draft revealed the sentence when
     * the reader left the box empty; clicking a permission module BLURS this input, and
     * `<details>`'s `toggle` event is asynchronous — so the re-render snapped shut the module
     * the reader had just expanded. Four `roles.spec.ts` tests that never touch this field said
     * so.
     */
    await page.locator('[data-create-role-submit]').click();
    await expect(page.locator('[data-machine-name-problem]')).toBeVisible();

    /*
     * ⚠️ AND THE OTHER HALF OF THE SAME SENTENCE IS NOT DELAYED AT ALL. `machineNameProblem`
     * answers two things, and only «nothing typed yet» is premature: a name that CANNOT produce
     * an identifier («دور جديد» folds to nothing) is feedback about what the reader just did, and
     * waiting for a blur there would make them type a whole name before learning the box cannot
     * take it. ⛔ `roles.spec.ts` asserts this and a first draft of the fix broke it.
     */
    await nameEn.fill('دور جديد');
    await expect(page.locator('[data-machine-name-problem]')).toBeVisible();
  });
});
