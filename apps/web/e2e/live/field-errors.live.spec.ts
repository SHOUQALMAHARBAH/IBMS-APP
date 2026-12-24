import { expect, test } from '@playwright/test';
import { liveStackReason, settleLive, signInLive } from '../support/live';

/**
 * 🔴 ACT e2e — WALK PATTERN ن٨ AND FINDING O10. What an empty form says.
 *
 * The coordinator submitted the provider's registration form — 76 fields in nine sections — with
 * nothing in it, and read two things:
 *
 *   * «حدث خطأ ما — حاول مرة أخرى» **ten times**, under ten different boxes; and
 *   * «رمز المكتب **مطلوبة**» — a feminine adjective on a masculine noun, on every «… مطلوبة» line.
 *
 * ## ⚠️ WHY THE FORM IS DRIVEN RATHER THAN THE FUNCTION
 *
 * `field-error.test.ts` holds the chokepoint and asserts both strings. What it cannot see is
 * whether a SCREEN reaches that chokepoint at all: the provider's form has 76 fields and the
 * label map is the screen's own, so «does every message on this page come from the right place»
 * is a question only the page can answer.
 */

test.describe('live — an empty form says what to do', () => {
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('⛔ no «حدث خطأ ما» under any box, and no «مطلوبة» disagreeing with its noun', async ({
    page,
  }) => {
    await signInLive(page, 'officeAdmin');
    /*
     * ⚠️ `/employees`, NOT `/customers/new` AND NOT `/provider-register-office`.
     *
     * ⛔ `/customers/new` is a WIZARD: it has no `type="submit"` at all — its steps advance with
     * «التالي» — so pressing «submit» there found no element and the spec failed for its own
     * selector rather than for the product. ⛔ And the provider's registration form, which is
     * where the coordinator READ the ten, is behind a PLATFORM code no office account holds.
     *
     * ⟶ `/employees` is the screen that proves it for an office reader: a `Form` with SIX
     *   `required` fields, whose own walk row (A16) the coordinator drove, reachable by the
     *   account this message's other rows already sign in as.
     */
    await page.goto('/employees');
    await settleLive(page);

    await page.locator('[data-testid="emp-new"]').click();
    const form = page.locator('[data-testid="employee-create-form"]');
    await expect(form).toBeVisible();

    /* The form's own submit, pressed with every field empty. */
    await form.locator('button[type="submit"]').first().click();
    await settleLive(page);

    /* ⚠️ THE PANEL, not the whole page: the list behind it legitimately carries other words. */
    const body = page.locator('[data-testid="employee-create-form"]');

    /*
     * 🔴 NON-VACUITY FIRST, AND THIS GATE IS WORTHLESS WITHOUT IT. «no «حدث خطأ ما» and no
     * «مطلوبة»» is trivially true of a form that showed NO message at all — which is also what a
     * submit that silently did nothing looks like (walk finding F3's shape, one screen over).
     * ⟶ At least one field must be carrying the new sentence before the absences mean anything.
     */
    await expect(body.getByText('أدخل', { exact: false }).first()).toBeVisible({
      timeout: 15_000,
    });

    /*
     * ⛔ THE CATCH-ALL IS NOT A FIELD MESSAGE. ⚠️ Scoped to `main` and to the exact sentence: the
     * string legitimately exists in this product as the TOP-LEVEL refusal for an unrecognised
     * failure, and a page-wide ban would refuse the screen that uses it correctly.
     */
    await expect(body).not.toContainText('حدث خطأ ما');

    /*
     * 🔴 AND NO «… مطلوبة». The sentence is «أدخل {الخانة}.» now — an imperative, which agrees
     * with nothing, which is why it is correct beside every noun in the product. ⛔ Asserting the
     * NEW word alone would pass on a page carrying both.
     */
    await expect(body).not.toContainText('مطلوبة');
  });
});
