import { expect, test } from '@playwright/test';
import {
  liveStackReason,
  settleLive,
  signInLive,
  signInProviderLive,
} from '../support/live';
import { anchoredCount } from '../support/anchored';

/**
 * 🔴 ACT e2e — WALK PATTERN ن٢: «لا رسالة نجاح، واللوحة تبقى مفتوحة.»
 *
 * The coordinator met it four times, on four different screens, as four different people:
 *
 *   > **A16** الموظف · **M12** الشكوى · **F3** القبض · **O7** التعطيل
 *
 * A16 was repaired in an earlier row and has its own spec. These are the other three, and each
 * signs in as the role that met it.
 *
 * ## ⚠️ WHY THIS IS ONE FILE AND NOT THREE
 *
 * ن٢ is a PATTERN, and the message asks for patterns to be fixed at their chokepoint with a gate
 * counting to zero. The chokepoint here is `Toast` — owner decision 164 ruling 1 built it («بتطلع
 * زي بوب أب صغيرة … و فيها صح أخضر … وتختفي وحدها») and it had **two callers in the whole
 * product**. So what these three tests share is not a screen but a primitive, and a regression in
 * `Toast` itself would take all three down together, which is the right blast radius for a
 * chokepoint.
 *
 * ⛔ AND EACH ASSERTS THE PANEL CLOSED **AND** THE SENTENCE SHOWED. Either alone passes on the
 * defect: a panel that closes silently is what M12 reported, and a sentence under an open panel is
 * walk pattern ن١ («ما ينفتح أو يُقال يقع خارج المرأى») wearing a success message.
 */

test.describe('live — a successful act says so, on every screen that met ن٢', () => {
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('🔴 M12 — a logged complaint closes its panel and says so', async ({
    page,
  }) => {
    await signInLive(page, 'manager');
    await page.goto('/complaints');
    await settleLive(page);

    /* The create control, by its act rather than by a test id the screen may rename. */
    await page
      .locator('main')
      .getByRole('button', { name: /شكوى/ })
      .first()
      .click();

    /*
     * ⚠️ THE PANEL BY ITS OWN TEST ID, AND MY FIRST DRAFT TOOK `form` — which matched the FILTER
     * form at the top of the list, not the create panel. It was visible before the click and
     * visible after it, so `toBeHidden` could never pass and the failure read as «the panel stayed
     * open» — the very defect under test — when the locator was simply pointing at something else.
     * ⟶ `Pipeline` names its panel `${testId}-panel`, and this screen's testId is `complaints`.
     */
    const panel = page.locator('[data-testid="complaints-panel"]');
    await expect(panel).toBeVisible({ timeout: 20_000 });

    /*
     * The customer, through the real picker — `EntitySearch` against the real api. ⚠️ Typing a
     * fragment and taking the first row is what a person does; a customer id typed into the box
     * would be testing a path the screen does not offer.
     */
    /*
     * ⚠️ THREE CHARACTERS, BECAUSE THAT IS THE PICKER'S OWN FLOOR — and my first draft typed ONE.
     * `EntitySearch` does not search below three, so nothing was requested, no row ever appeared,
     * and the failure read as «the picker found no customer» when it had not been asked. ⟶ «شركة»
     * is the opening word of the seeded company names, which is the question «show me the book»
     * asked the one way the control allows.
     */
    const customer = page
      .locator(
        '[data-entity-search-term="customer"], [data-entity-search="customer"] input',
      )
      .first();
    await customer.fill('شركة');
    const options = page.locator(
      '[data-entity-search-option], [role="option"]',
    );
    await expect(options.first()).toBeVisible({ timeout: 20_000 });
    await options.first().click();

    /*
     * 🔴 THE SUFFIX IS SHORT, AND THE PRODUCT IS WHY — not the test. My first draft used
     * `Date.now()`, thirteen digits, and the api refused it: `NO_FULL_ACCOUNT_NUMBER` rejects a run
     * of twelve or more, because «a full bank / card number belongs on an approved
     * `PaymentChannel`, not here». ⟶ The screen said so under the box, in Arabic — «صيغة موضوع
     * الشكوى غير صحيحة.» — which is decision 172's field refusal working exactly as built.
     *
     * ⛔ SO THE RULE IS NOT RELAXED TO LET A TEST PASS. The last six digits of the clock are unique
     * enough for one run and are eleven short of the threshold.
     */
    const issue = page.locator('textarea').first();
    await issue.fill(`شكوى اختبار المشية ${String(Date.now()).slice(-6)}`);

    await panel.locator('button[type="submit"]').first().click();

    /* ⛔ (1) THE PANEL CLOSES. It stayed open over the list the new row had just joined. */
    await expect(panel).toBeHidden({ timeout: 20_000 });

    /* ⛔ (2) AND THE SENTENCE IS THERE — the thing that was missing entirely. */
    const toast = page.locator('[data-testid="complaint-logged-toast"]');
    await expect(toast).toBeVisible({ timeout: 20_000 });
    await expect(toast).toContainText('سُجِّلت الشكوى');
  });

  test('🔴 F3 — a recorded payment says so, and does not claim the invoice is settled', async ({
    page,
  }) => {
    await signInLive(page, 'finance');
    await page.goto('/invoices');
    await settleLive(page);

    /*
     * ⚠️ THE FIRST INVOICE THAT STILL OFFERS THE CONTROL. `data-record-receipt` is rendered only
     * where a receipt can be recorded, so finding one is also the precondition — and if none is on
     * screen, the message says so rather than the test passing over an empty table.
     */
    /*
     * 🔴 THE RECEIPT SHEET MOVED INTO THE LIST'S SIDE PANEL — WALK FINDING ن3, THIS MESSAGE'S OWN.
     *
     * `data-record-receipt` is the SUBMIT inside the sheet, and the cell now carries one named
     * button (`data-open-receipt`) that opens it — which is what row ن3 was for. So this act's
     * precondition was looking for the submit on the LIST, found none, and reported «no invoice
     * offers «تسجيل قبض»» about a screen holding five invoices that offer exactly that.
     *
     * ⚠️ FIVE of the walk database's twenty-one invoices are `INVOICED`, which is the status the
     * control is drawn for — measured, so a zero here would be a finding rather than a shrug.
     */
    const openers = page.locator('[data-open-receipt]');
    const n = await anchoredCount(openers, page.locator('main'));
    expect(
      n,
      'no invoice on this screen offers «تسجيل قبض», so F3 cannot be observed',
    ).toBeGreaterThan(0);

    const toast = page.locator('[data-testid="invoice-act-toast"]');
    const lawAsksFirst = page.locator(
      '[data-money-declaration="barred-premium"]',
    );
    /*
     * Module 9 — a premium of a kind art. 16/ي/٨ keeps from the broker opens its declared window and records
     * nothing. That is the system being right, so the act goes on to an invoice the office may collect.
     */
    for (let index = 0; index < n; index += 1) {
      await openers.nth(index).click();
      const button = page.locator('[data-record-receipt]').first();
      await button.waitFor({ state: 'visible', timeout: 20_000 });
      const row = page.locator('[data-collection-form]').first();
      // Module 8 — the form asks for the means first, and a transfer carries its reference.
      await row.locator('[name="amount"]').fill('1');
      await row.locator('[name="reference"]').fill(`REF-${Date.now()}`);
      await button.click();
      await expect(toast.or(lawAsksFirst).first()).toBeVisible({
        timeout: 20_000,
      });
      if (await toast.isVisible()) break;
      await page
        .getByRole('dialog')
        .getByRole('button', { name: 'إغلاق' })
        .click();
      await expect(page.getByRole('dialog')).toBeHidden();
    }
    await expect(toast).toBeVisible();
    await expect(toast).toContainText('سُجِّل القبض');

    /*
     * ⛔ AND IT DOES NOT SAY THE INVOICE IS SETTLED. A partial receipt is legitimate and common —
     * the walk's own F3 names one — and «سُدِّدت الفاتورة» after a one-dinar instalment would be the
     * false sentence this row exists to remove, not an improvement on silence.
     */
    await expect(toast).not.toContainText('سُدِّدت');
  });

  test('🔴 O7 — a deactivated office says so, and the toggle no longer says «إلغاء الدعوة»', async ({
    page,
  }) => {
    await signInProviderLive(page);
    await page.goto('/provider-offices');
    await settleLive(page);

    const openers = page.locator('[data-standing-open]');
    const n = await anchoredCount(openers, page.locator('main'));
    expect(
      n,
      'no office on the provider screen offers a standing change, so O7 cannot be observed',
    ).toBeGreaterThan(0);

    await openers.first().click();

    /*
     * 🔴 THE WRONG WORD, FIRST. «والزرّ ينقلب إلى «إلغاء الدعوة» (كلمة خاطئة)» — pressing «تعطيل»
     * relabelled the button with the INVITE form's cancel word, naming an act that is not happening
     * and an object that is not on screen.
     */
    await expect(page.locator('main')).not.toContainText('إلغاء الدعوة');

    /*
     * 🔴 AND ن١'s TWO CLAUSES, ON THE SAME PRESS — «النموذج ينفتح تحت الجدول خارج المرأى، لا
     * يسمّي المكتب». The form is a `SidePanel` now, which docks below the top bar over a scrim,
     * and its heading names the office.
     */
    /* ⚠️ `role="dialog"` AS WELL AS THE PREFIX — `SidePanel` gives its SCRIM a test id derived
       from the same one (`${testId}-scrim`), so a prefix match alone resolves to two elements and
       Playwright refuses in strict mode. The dialog is the thing being measured. */
    const panel = page.locator(
      '[role="dialog"][data-testid^="standing-panel-"]',
    );
    await expect(panel).toBeVisible({ timeout: 20_000 });

    /* ⛔ IN THE VIEWPORT, MEASURED — not «it exists». A `<section>` after the table also exists. */
    const panelBox = await panel.boundingBox();
    const viewport = page.viewportSize();
    expect(
      panelBox && viewport && panelBox.y < viewport.height,
      'the standing form opens below the fold, which is what O7 reported',
    ).toBe(true);

    /* ⛔ AND IT NAMES THE OFFICE. A heading that is only the verb is the second half of O7. */
    const heading = (await panel.locator('h2, h3').first().innerText()).trim();
    expect(
      heading.replace(/^[^—]*—\s*/, '').length,
      `the panel heading «${heading}» names no office`,
    ).toBeGreaterThan(2);

    const reason = page.locator('[data-standing-reason]');
    await expect(reason).toBeVisible({ timeout: 20_000 });
    await reason.fill('تعطيل تجريبي ضمن مشية الرسالة ٧٧');

    await page.locator('[data-standing-submit]').first().click();

    const toast = page.locator('[data-testid="office-standing-toast"]');
    await expect(toast).toBeVisible({ timeout: 20_000 });
    /*
     * ⚠️ THE SENTENCE NAMES WHICH ACT HAPPENED. One control performs two opposite ones, so «تمّ»
     * after either is a sentence the reader cannot check against what they meant to do.
     */
    await expect(toast).toContainText('المكتب');

    /*
     * 🔴 AND THE OFFICE IS PUT BACK — THIS ACT DEACTIVATED A REAL ORGANIZATION AND LEFT IT THAT
     * WAY, AND A SIBLING SPEC FELL OVER IT.
     *
     * MEASURED on the next full run: `home-work-queues`' P1 test signs in as office B's placement
     * officer and the api answered **`ORGANIZATION_NOT_ACTIVE`** — «This organization has been
     * deactivated by the platform operator». It was deactivated by THIS TEST, one file earlier.
     *
     * ⟶ An act e2e that changes an office's STANDING has to leave the database as it found it.
     *   ⛔ Not because the assertion above is wrong — it is the row's whole point — but because a
     *   live suite runs against one database and a test that disables sign-in for a whole office
     *   is a test that decides what the rest of the suite can observe.
     *
     * ⚠️ AND THE REACTIVATION IS ASSERTED TOO, which makes it a second measurement rather than a
     * cleanup: O7's finding is «ولا رسالة نجاح بعد التعطيل **ولا بعد إعادة التفعيل**», so the
     * other direction needed an assertion anyway and this is where it belongs.
     */
    await page.reload();
    await settleLive(page);
    await openers.first().click();
    const backReason = page.locator('[data-standing-reason]');
    await expect(backReason).toBeVisible({ timeout: 20_000 });
    await backReason.fill('إعادة تفعيل بعد التجربة ضمن مشية الرسالة ٧٧');
    await page.locator('[data-standing-submit]').first().click();

    const backToast = page.locator('[data-testid="office-standing-toast"]');
    await expect(backToast).toBeVisible({ timeout: 20_000 });
    await expect(backToast).toContainText('أُعيد تفعيل');
  });
});
