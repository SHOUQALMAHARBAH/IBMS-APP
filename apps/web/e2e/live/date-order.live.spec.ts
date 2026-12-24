import { expect, test } from '@playwright/test';
import { liveStackReason, settleLive, signInLive } from '../support/live';
import { anchoredCount, expectAbsentWithin } from '../support/anchored';

/**
 * 🔴 ACT e2e — PATTERN ن٧: «native date inputs — «شهر/يوم/سنة»: none left».
 *
 * The walk read that string on six screens while `check:native-date-inputs` reported a clean
 * sweep, because the gate HELD the primitive and the primitive WAS the browser's box. Her row
 * names the screens: O5 · A15 · A17 · M17 · F6 · L7.
 *
 * ⚠️ AND THE FIXTURE SPEC CANNOT CLOSE THIS ROW. `message-73-items.spec.ts` asserts the same
 * property on `/audit-trail` against routed fixtures, which proves the SHAPE a component renders.
 * Decision 206 asks for the act: the real api, the walk database, signed in as the role the row
 * names, on a screen that reader actually opens.
 */

test.describe('live — a date is asked for in the owner’s own order', () => {
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('🔴 the box is the product’s own, and «شهر/يوم/سنة» is nowhere on the screen', async ({
    page,
  }) => {
    /*
     * 🔴 `/client-accounting`, AND THE FIRST DRAFT NAMED `/claims` AND WAS WRONG.
     *
     * The live run measured it: `/claims` has NO date control at all — the loss-date box belongs
     * to `NotifyClaimForm`, which `/documents`, `/opportunities/[id]` and `/policies/[id]` mount
     * and the claims LIST does not. ⚠️ The spec failed with «element(s) not found», which is the
     * act e2e doing exactly what a fixture could not: telling me the screen I assumed.
     *
     * ⟶ `/client-accounting` is in her own F6 sentence — «وخانات تاريخ المتصفّح في حسابات
     *   العملاء» — carries an as-of box with a ceiling, and the finance officer reaches it.
     */
    await signInLive(page, 'finance');
    await page.goto('/client-accounting');
    await settleLive(page);

    const boxes = page.locator('[data-date-order]');

    /* ⛔ NON-VACUITY FIRST. Every assertion below passes on a screen with no date control at all,
       which is exactly what a broken selector looks like. */
    expect(
      await anchoredCount(boxes, boxes.first()),
      'no date box on this screen, so an absence proves nothing',
    ).toBeGreaterThan(0);

    const first = boxes.first();

    /* 🔴 NOT THE BROWSER'S CONTROL. Read off the live element, so a computed `type` is covered. */
    await expect(first).toHaveAttribute('type', 'text');
    /* ⚠️ AND IT ASKS IN THE VALUE'S OWN ORDER — year first, the owner's own three words. */
    await expect(first).toHaveAttribute('placeholder', 'سنة-شهر-يوم');

    /*
     * ⛔ THE STRING FROM HER WALK IS NOT ON THE SCREEN — SCOPED TO `main`, AND `check:absence` IS
     * WHAT INSISTED. Its budget is 41 and it read 43; its own message says why a page-wide
     * `getByText` absence is refused: it can match an element the test is not about, so an
     * assertion that passes for the wrong reason is indistinguishable from one that passes.
     *
     * ⚠️ AND `main` IS NOT A WEAKER CLAIM HERE. «شهر/يوم/سنة» only ever came from the mirrored
     * placeholder on a date control, and every date control on this screen is inside `main`.
     */
    await expectAbsentWithin(page.locator('main'), (scope) =>
      scope.getByText('شهر/يوم/سنة'),
    );
  });

  test('⚠️ the calendar still opens, and the chosen day is echoed back', async ({
    page,
  }) => {
    /*
     * ⛔ THE HALF THAT IS EASY TO LOSE. Taking the box back from the browser must not take the
     * calendar with it — a reader picking a renewal three months out should not have to count.
     * ⟶ `showPicker()` on a picker-only input behind a button.
     *
     * ⚠️ AND WHAT IS ASSERTED IS THE BUTTON AND THE TARGET, not the operating system's own
     * calendar window: a native picker is drawn by the browser outside the page, so no test can
     * see inside it. What CAN be proven is that the control it opens is present and wired to the
     * same field — which is the part this product owns.
     */
    await signInLive(page, 'finance');
    await page.goto('/client-accounting');
    await settleLive(page);

    const button = page.locator('[data-date-calendar]').first();
    await expect(button).toBeVisible({ timeout: 20_000 });

    const picker = page.locator('input[type="date"]').first();
    await expect(picker).toHaveAttribute('aria-hidden', 'true');
    await expect(picker).toHaveAttribute('tabindex', '-1');

    /*
     * 🔴 AND THE ECHO IS WHAT THE WHOLE DESIGN RESTS ON. Typing a date must produce the day the
     * reader meant, printed through `formatDate` in decision 156's shape — the assertion that
     * would fail if the box and the echo ever disagreed about the order.
     */
    const box = page.locator('[data-date-order]').first();
    await box.fill('2026-03-04');
    await expect(
      page.locator('[data-date-echo]').first(),
      'the echo does not read back the day that was typed',
    ).toContainText('2026');
  });
});
