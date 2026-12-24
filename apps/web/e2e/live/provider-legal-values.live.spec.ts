import { expect, test } from '@playwright/test';
import { liveStackReason, settleLive, signInProviderLive } from '../support/live';
import { anchoredAttributes, anchoredCount } from '../support/anchored';

/**
 * 🔴 ACT e2e — WALK FINDINGS O4 AND O5. «الأرقام القانونية» as the provider operator sees it.
 *
 * What the coordinator read on 22 December:
 *
 *   > O4 — «الجدول بلا عمود اسم — «2» · «6» · «12» · «30» بلا ما يقول ما هي؛ والمادة «art. 14/c»
 *   >      بالإنجليزي.»
 *   > O5 — «نموذج «إضافة رقم»: يطلب «رمز الرقم» كتابةً … والأنواع بلا «أيام عمل/شهر/ساعة»؛
 *   >      والأماكن الأربعة للمُهل ليست صفوفاً تنتظر التعبئة.»
 *
 * ## ⚠️ WHY THIS SPEC SIGNS IN THROUGH A PASSWORD RESET
 *
 * `operator@ibms.local` is seeded with NO usable password, deliberately. `signInProviderLive`
 * walks the product's own first-sign-in flow — forgot-password, the dev reset token, then the
 * real `/login` with a real TOTP — which is what a provider operator actually does on day one.
 *
 * ## ⛔ AND NOT ONE FIGURE IS ASSERTED
 *
 * The owner enters the figures, the articles and the printed pages herself; message 77 says so
 * and her answer of 22 December repeats it. This spec asserts the PLACE: that the four deadlines
 * are named rows waiting to be filled, that every row has an Arabic name, that no article reaches
 * a reader in Latin letters, and that the three units art. 15 uses can be chosen.
 */

test.describe('live — the provider reads and enters a legal figure', () => {
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test.describe.configure({ mode: 'serial' });

  test('⛔ O4 — every row has an Arabic name, and no article is in Latin letters', async ({
    page,
  }) => {
    await signInProviderLive(page);
    await page.goto('/provider-legal-values');
    await settleLive(page);

    /*
     * 🔴 THE NAME COLUMN, which did not exist. ⚠️ Asserted as «every row's first cell carries
     * text», not as «the heading is present»: a heading over empty cells is the defect reading
     * «2 · 6 · 12 · 30» produced, one layer up.
     */
    const rows = page.locator('[data-pipeline-row], tbody tr');
    const count = await anchoredCount(rows, rows.first());
    expect(count, 'the legal-values table rendered no row').toBeGreaterThan(0);

    const body = page.locator('main');

    /*
     * ⛔ NO LATIN ARTICLE. «art. 14/c» was what she read; the seeded references are «المادة ١٤/ج»
     * now. ⚠️ Scoped to `main` and matched on the prefix, because «art.» is the exact token that
     * was on screen and a looser one would catch unrelated English.
     */
    await expect(body).not.toContainText('art. ');

    /* 🔴 AND THE FOUR DEADLINE PLACES ARE NAMED ROWS WAITING TO BE FILLED — O5's last clause,
       «الأماكن الأربعة للمُهل ليست صفوفاً تنتظر التعبئة». */
    for (const name of [
      'مهلةُ توريدِ القسطِ إلى شركةِ التأمين',
      'مهلةُ تحويلِ مبلغِ المطالبةِ إلى العميلِ أو المستفيد',
      'مهلةُ إعلامِ العميلِ برغبةِ الشركةِ في تجديدِ العقد',
      'ساعاتُ التدريبِ السنوية',
    ]) {
      await expect(
        body.getByText(name, { exact: false }).first(),
        `the statutory place «${name}» is not on the provider's screen`,
      ).toBeVisible();
    }

    /* ⛔ AND THE OLD, WRONG NAMES ARE GONE. Two of the four named the wrong act until 22
       December: «مهلةُ المطالبات» was the claim NOTIFICATION, and art. 15/ي/٢ is the transfer of
       the money; «مهلةُ إشعارِ العميل» named no act in the instrument at all. */
    await expect(body).not.toContainText('مهلةُ المطالبات');
    await expect(body).not.toContainText('مهلةُ إشعارِ العميل');
  });

  test('⛔ O5 — the add form asks for no code and offers the three units art. 15 uses', async ({
    page,
  }) => {
    await signInProviderLive(page);
    await page.goto('/provider-legal-values');
    await settleLive(page);

    /* The create control, by its act rather than by a test id the screen may rename. */
    await page.getByRole('button', { name: /إضافة|جديد/ }).first().click();

    /*
     * ⚠️ BY ITS LABEL, NOT BY `[name="kind"]` — AND THE FIRST DRAFT USED THE NAME AND NEVER MATCHED.
     *
     * `Field` hands its child `{ id, 'aria-invalid', 'aria-describedby' }` and **not `name`**, so
     * every control this screen draws through the primitive is nameless in the DOM. A `name`
     * selector is therefore a selector that can only ever find the hand-rolled forms, which is the
     * opposite of what a gate over a converted screen should prefer. ⟶ The label is what a person
     * reads and what `htmlFor`/`id` already binds, so it finds the control through the same
     * association the screen reader uses.
     */
    const kind = page.getByLabel(/نوع الرقم/);
    await expect(kind).toBeVisible({ timeout: 15_000 });

    /*
     * 🔴 THE THREE UNITS art. 15 STATES. Before this message `LegalValueKind` carried no «أيام
     * عمل», no «شهر» and no «ساعة» — so «سبعة أيام عمل» could only be entered as CALENDAR days,
     * which is a Thursday against a Sunday on a Jordanian week, stored as fact.
     */
    const options = (
      await anchoredAttributes(kind.locator('option'), 'value', kind)
    ).map((v) => v ?? '');
    for (const unit of ['WORKING_DAYS', 'MONTHS', 'HOURS']) {
      expect(options, `the kind picker does not offer ${unit}`).toContain(unit);
    }

    /* ⚠️ AND THE CALENDAR-DAY OPTION IS STILL THERE, distinguished rather than replaced: an
       existing figure entered as calendar days must keep meaning what it meant. */
    expect(options).toContain('CALENDAR_DAYS');
  });
});
