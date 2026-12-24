import { expect, test } from '@playwright/test';
import { liveStackReason, settleLive, signInLive } from '../support/live';
import { anchoredCount, expectNone } from '../support/anchored';

/**
 * 🔴 ACT e2e — PATTERN ن٣: «a whole form inside a table cell» (M13 · F4 · Q4).
 *
 *   > **M13** — جدول الشكاوى: في كل صفّ نموذج إسناد كامل (عنوان وخانة وزرّ) وزرّ PDF داخل الخلية؛
 *   >   ستة صفوف بطول شاشتين ونصف.
 *   > **F4** — نموذج القبض كله (طريقة · مبلغ · مرجع · زرّ) داخل خلية الجدول في كل صفّ: الصفّ بطول
 *   >   ٤٠٠ نقطة. والنمط نفسه في «التسوية البنكية» (أربعة عناصر في الخلية) وفي «الشكاوى».
 *   > **Q4** — «مطابقات العقوبات»: صفّ واحد فيه قائمة إسناد وزرّ ومربّع ملاحظة ومربّع سبب وزرّا قرار
 *   >   (جملة المشية ٩٩ — لم تُنجَز).
 *
 * ⚠️ AND Q4 CARRIES THE WARNING FOR ALL FOUR: «لم تُنجَز». Walk sentence 99 was answered by moving
 * that cluster into its own FILE, which made the page shorter and left the CELL exactly as it
 * was. ⟶ So the assertion here is about the row's HEIGHT and the number of controls in it, not
 * about where the source lives.
 */

const SCREENS = [
  {
    name: 'complaints',
    actor: 'compliance',
    path: '/complaints',
    /* The row's own button, which names this complaint's next act (M13). */
    trigger: '[data-open-complaint-actions]',
  },
  {
    name: 'invoices',
    actor: 'finance',
    path: '/invoices',
    trigger: '[data-open-receipt]',
  },
  {
    name: 'bank-reconciliation',
    actor: 'finance',
    path: '/bank-reconciliation',
    trigger: '[data-open-resolve]',
  },
  {
    name: 'screening-matches',
    actor: 'compliance',
    path: '/screening-matches',
    trigger: '[data-testid^="review-match-"]',
  },
] as const;

test.describe('live — a form opens in a panel, never inside a row', () => {
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  for (const screen of SCREENS) {
    test(`🔴 ${screen.path} — the cell is one named button, and the form is a panel`, async ({
      page,
    }) => {
      await signInLive(page, screen.actor);
      await page.goto(screen.path);
      await settleLive(page);

      const triggers = page.locator(screen.trigger);
      /*
       * ⛔ NON-VACUITY, AND IT IS THE WHOLE RISK ON THESE FOUR SCREENS. Every assertion below is
       * «there is no form in the row», which a screen showing NO ROWS satisfies perfectly. A
       * seeded database may legitimately have nothing in a given status — so the test skips with
       * a reason rather than passing on an empty table.
       */
      const count = await anchoredCount(triggers, triggers.first()).catch(() => 0);
      test.skip(
        count === 0,
        `no actionable row on ${screen.path} for this actor — nothing to measure`,
      );

      /*
       * 🔴 THE MEASUREMENT IS THE ROW'S HEIGHT. Her complaint is «الصفّ بطول ٤٠٠ نقطة» and «ستة
       * صفوف بطول شاشتين ونصف», so the test reads what she read. ⛔ Counting controls alone would
       * pass a cell holding four tiny ones.
       *
       * ⚠️ 200px is deliberately loose: a row carrying a two-line subject and a button is well
       * under it, and a row carrying a form cannot be. The point is to catch the CLASS, not to
       * pin a layout nobody ratified.
       */
      const row = page.locator('tbody tr').filter({ has: triggers.first() }).first();
      const box = await row.boundingBox();
      expect(box, 'the actionable row has no box to measure').not.toBeNull();
      expect(
        Math.round(box!.height),
        `a row on ${screen.path} is still a form`,
      ).toBeLessThan(200);

      /*
       * ⛔ AND NO TEXT BOX, PICKER OR DROP-DOWN IS IN IT. The trigger is a `<button>`, which this
       * deliberately does not forbid — a row may carry buttons. What it may not carry is the
       * things a reader FILLS IN.
       */
      /* ⚠️ `expectNone`, NOT a bare `count()` — the lint rule names the reason: `count()` does
         not auto-wait, so run before the row renders it answers 0, which is exactly the result
         this assertion is looking for. The ROW is the anchor, and it is already measured above. */
      await expectNone(
        row.locator('input:not([type="hidden"]), select, textarea'),
        row,
      );

      /* ⟶ AND PRESSING IT OPENS THE FORM, which is the half that proves nothing was deleted. */
      await triggers.first().click();
      await expect(page.locator('[role="dialog"], [data-side-panel]').first()).toBeVisible({
        timeout: 20_000,
      });
    });
  }
});
