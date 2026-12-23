import { expect, test } from '@playwright/test';
import { liveStackReason, settleLive, signInLive } from '../support/live';
import { anchoredCount } from '../support/anchored';

/**
 * 🔴 ACT e2e — WALK FINDING A16 AND PATTERN ن٢. «لا رسالة نجاح، واللوحة تبقى مفتوحة.»
 *
 * The coordinator registered an employee and it worked: «✅ A16 — «الموظفون»: جدول واضح، والتسجيل
 * لوحة جانبية، ونجح («تم تسجيل الشخص»). لكن **الرسالة لا تُرى واللوحة تبقى مفتوحة بنموذج فارغ**.»
 *
 * The sentence existed and the act succeeded. Neither reached the reader: `message` rendered
 * INSIDE the panel, below the submit button, so somebody who had just pressed save was looking at
 * an empty form with a confirmation off the bottom of it.
 *
 * ## ⚠️ WHY THIS IS A LIVE SPEC AND NOT A RENDER TEST
 *
 * The three things it asserts are the three a fixture cannot produce together: a REAL record is
 * created, the panel closes because the api answered, and the new row is in the list because the
 * list was re-read. A mocked POST proves the first and fakes the other two.
 *
 * ⛔ AND IT CREATES A ROW ON THE WALK DATABASE, which is a throwaway built from nothing for this
 * purpose — never the owner's own.
 */

test.describe('live — a successful create says so, where the reader is', () => {
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('⛔ the panel closes, the confirmation is visible, and the row is in the list', async ({
    page,
  }) => {
    await signInLive(page, 'officeAdmin');
    await page.goto('/employees');
    await settleLive(page);

    await page.locator('[data-testid="emp-new"]').click();
    const form = page.locator('[data-testid="employee-create-form"]');
    await expect(form).toBeVisible();

    /*
     * ⚠️ A NAME THAT IS UNAMBIGUOUSLY THIS TEST'S **AND UNIQUE PER RUN** — and the second half
     * was found by running the suite twice.
     *
     * 🔴 A FIXED NAME PASSED ONCE AND FAILED ON THE NEXT RUN, because the product is RIGHT: the
     * office already held that person and `duplicate-person-conflict` refused the second. ⟶ A
     * live act e2e that creates a record has to be re-runnable, and the row it asserts must be
     * the one THIS run made — otherwise «the row appears» would pass on a row left behind by the
     * previous one, which is the vacuity this whole file exists to avoid.
     *
     * ⛔ The timestamp is in the FAMILY name rather than the given name, so what is asserted and
     * what is typed are the same string.
     */
    const family = `موظف اختبار الرسالة ${Date.now()}`;
    await form.locator('input[name="givenName"]').fill('تجربة');
    await form.locator('input[name="familyName"]').fill(family);

    /* Whatever else the form requires, filled from its own `required` markup rather than from a
       list in this spec — a list here goes stale the first time the form gains a field. */
    const required = form.locator('input[required]:not([disabled])');
    /* ⚠️ `anchoredCount` AND NOT `.count()` — eslint refuses the bare call by name, and it is
       right: before the panel has rendered, `count()` answers 0, which is a plausible number of
       required fields and would make this loop a silent no-op. The anchor is the form, already
       asserted visible above. */
    const count = await anchoredCount(required, form);
    for (let i = 0; i < count; i += 1) {
      const input = required.nth(i);
      if ((await input.inputValue()) !== '') continue;
      /*
       * 🔴 A DATE BOX IS FOUND BY ITS MARKER, NOT BY `type` — walk pattern ن٧, 23 December.
       *
       * This read `type === 'date'`, which was true until `DateBox` took the box back from the
       * browser: the visible control is `type="text"` now, so this filled «تجربة» into a date
       * field, the `pattern` refused the form, and the panel stayed open — reported as «the
       * create panel does not close», a product defect that did not exist.
       *
       * ⟶ `data-date-order` is what the product marks its own date box with, and it is the only
       *   thing that survives the control's type changing again.
       */
      const isDate = (await input.getAttribute('data-date-order')) !== null;
      await input.fill(isDate ? '1990-01-01' : 'تجربة');
    }

    await form.locator('button[type="submit"]').first().click();

    /* ⛔ (1) THE PANEL CLOSES. It stayed open with an empty form. */
    await expect(form).toBeHidden({ timeout: 20_000 });

    /* ⛔ (2) THE CONFIRMATION IS WHERE THE READER NOW IS — above the list, not inside a panel
       that is gone. */
    const created = page.locator('[data-testid="emp-created"]');
    await expect(created).toBeVisible();
    await expect(created).not.toHaveText('');

    /* ⛔ (3) AND THE ROW IS REALLY THERE. «the panel closed» alone would also hold for a create
       that silently failed and closed anyway. */
    await expect(page.locator('main').getByText(family).first()).toBeVisible({
      timeout: 20_000,
    });

    /* ⚠️ AND STARTING A NEW ONE CLEARS IT — a sentence about a record the reader has moved on
       from is the half of this fix that is easy to miss. */
    await page.locator('[data-testid="emp-new"]').click();
    await expect(created).toHaveCount(0);
  });
});
