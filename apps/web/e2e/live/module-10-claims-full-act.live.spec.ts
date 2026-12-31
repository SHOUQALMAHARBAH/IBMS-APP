import { expect, test } from '@playwright/test';
import { liveStackReason, settleLive, signInLive } from '../support/live';
import {
  aMotorPolicy,
  dateBox,
  day,
  doAct,
  openTab,
  reportThroughTheScreen,
} from '../support/claims-live';

/*
 * MODULE 10 — ONE CLAIM, FROM THE REPORT TO ITS CLOSURE, ON THE REAL API (owner decisions
 * 223 and 226; «قرارات ٩ تشرين الأول» رقم ٤٣).
 *
 * The claims employee, through the product's own sign-in and its own screens:
 *
 *   reported → sent to the company → the company asked for papers → the papers are complete →
 *   «لم يتم الرد في الوقت المحدد» → the company decided → the customer was told → closed.
 *
 * ⛔ No request is intercepted. The api is asked directly for ONE thing only — which motor
 * policy the demo holds — because the act needs a vehicle claim (the fourteen days and the
 * reference periods are vehicle-claim figures) and the picker cannot be asked «a motor one».
 *
 * ⚠️ «Late» is reached with DATES THE EMPLOYEE TYPES, not by waiting: the claim is recorded as
 * sent thirty days ago and its papers as complete twenty-five days ago, which is what an office
 * catching up on a claim it handled by telephone would type.
 */

test.use({ timezoneId: 'Asia/Amman' });

test.describe('live — module 10: a claim from its report to its closure', () => {
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('reported · sent · papers asked and completed · late · decided · customer told · closed', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const policy = await aMotorPolicy();
    await signInLive(page, 'claims');

    // ── reported ────────────────────────────────────────────────────────────────────────────
    const claimId = await reportThroughTheScreen(
      page,
      policy,
      35,
      'اصطدام من الخلف عند إشارة ضوئية (مشية المديول ١٠)',
    );
    await page.goto(`/claims/${claimId}`);
    await settleLive(page);
    const next = page.getByTestId('claim-next-step');
    await expect(next).toHaveAttribute('data-claim-next', 'SEND_TO_COMPANY');
    // The one who reported it is responsible for it (decision 223/3).
    await expect(page.getByTestId('claim-responsible')).toBeVisible();
    await expect(page.getByTestId('claim-no-responsible')).toHaveCount(0);

    // ── sent to the company, thirty days ago ────────────────────────────────────────────────
    await doAct(page, 'send', async (panel) => {
      await dateBox(panel, 'claim-field-sentOn').fill(day(-30));
      await panel.getByTestId('claim-field-reference').fill('CMP-M10-0001');
    });
    await expect(page.getByTestId('claim-next-step')).toHaveAttribute(
      'data-claim-status',
      'SENT_TO_COMPANY',
    );
    // Thirty days with no answer is past any company's period: late, on the record itself.
    await expect(page.getByTestId('claim-late')).toBeVisible();
    await expect(page.getByTestId('claim-late')).toContainText(
      'لم يتم الرد في الوقت المحدد',
    );
    // The fourteen days have not started: the company does not hold the papers complete.
    await expect(page.locator('[data-claim-fourteen-state]')).toHaveAttribute(
      'data-claim-fourteen-state',
      'not-started',
    );

    // ── the company asked for papers: it answered, so the claim is not late ─────────────────
    await doAct(page, 'asked', async (panel) => {
      await dateBox(panel, 'claim-field-askedOn').fill(day(-28));
      await panel
        .getByTestId('claim-field-note')
        .fill('تقرير الشرطة وصورة رخصة القيادة');
    });
    await expect(page.getByTestId('claim-next-step')).toHaveAttribute(
      'data-claim-status',
      'COMPANY_ASKED_FOR_PAPERS',
    );
    await expect(page.getByTestId('claim-late')).toHaveCount(0);

    // ── the papers are complete, twenty-five days ago: the clock starts again, and is past ──
    await doAct(page, 'complete', async (panel) => {
      await dateBox(panel, 'claim-field-completeOn').fill(day(-25));
    });
    await expect(page.getByTestId('claim-next-step')).toHaveAttribute(
      'data-claim-status',
      'SENT_TO_COMPANY',
    );
    await expect(page.getByTestId('claim-late')).toBeVisible();
    // Twenty-five calendar days from the complete papers: the fourteen have passed.
    await expect(page.locator('[data-claim-fourteen-state]')).toHaveAttribute(
      'data-claim-fourteen-state',
      'passed',
    );

    // …and the list puts it first, with the same words.
    await page.goto('/claims?late=1');
    await settleLive(page);
    const row = page.locator(`[data-pipeline-row="${claimId}"]`);
    await expect(row).toBeVisible();
    await expect(row.locator('[data-claim-late]')).toContainText(
      'لم يتم الرد في الوقت المحدد',
    );

    // ── late is an alert and never a block: the company's decision is recorded as it arrived ─
    await page.goto(`/claims/${claimId}`);
    await settleLive(page);
    await doAct(page, 'decision', async (panel) => {
      await panel
        .getByTestId('claim-field-decision')
        .selectOption('PARTIALLY_APPROVED');
      await dateBox(panel, 'claim-field-decidedOn').fill(day(-2));
      await panel.getByTestId('claim-field-approvedAmount').fill('2750.500');
      await panel
        .getByTestId('claim-field-moneyRoute')
        .selectOption('customer');
      await panel
        .getByTestId('claim-field-companyReason')
        .fill('خُصم التحمّل ونسبة الاستهلاك بحسب شروط الوثيقة');
    });
    await expect(page.getByTestId('claim-next-step')).toHaveAttribute(
      'data-claim-status',
      'COMPANY_DECIDED',
    );
    await expect(page.getByTestId('claim-decision')).toContainText('2,750.500');
    await expect(page.getByTestId('claim-late')).toHaveCount(0);
    await expect(page.getByTestId('claim-not-told')).toBeVisible();
    // No stamp, no closure — the button is there, disabled, and says why.
    const close = page.locator('[data-claim-act="close"]').first();
    await expect(close.getByTestId('claim-act-close')).toBeDisabled();
    await expect(
      close.locator('[data-claim-act-reason="close"]'),
    ).toContainText('تبليغ العميل');

    // ── the customer is told, with its time, channel and words ──────────────────────────────
    await doAct(page, 'tell', async (panel) => {
      await panel.getByTestId('claim-field-toldAt').fill(`${day(-1)}T10:30`);
      await panel.getByTestId('claim-field-channel').selectOption('PHONE');
      await panel
        .getByTestId('claim-field-whatWasTold')
        .fill('أُبلغ بموافقة الشركة الجزئية وبالمبلغ وبسبب الشركة.');
    });
    await expect(page.getByTestId('claim-next-step')).toHaveAttribute(
      'data-claim-status',
      'CUSTOMER_TOLD',
    );
    await expect(page.getByTestId('claim-not-told')).toHaveCount(0);
    await expect(page.locator('[data-claim-notice]').first()).toContainText(
      'أُبلغ بموافقة الشركة الجزئية',
    );

    // ── closed ──────────────────────────────────────────────────────────────────────────────
    await doAct(page, 'close', async () => {});
    await expect(page.getByTestId('claim-next-step')).toHaveAttribute(
      'data-claim-status',
      'CLOSED',
    );

    // Leave, come back: every value is still there, and the history has a row for every move.
    await page.goto('/claims');
    await settleLive(page);
    await page.goto(`/claims/${claimId}`);
    await settleLive(page);
    await expect(page.getByTestId('claim-decision')).toContainText('2,750.500');
    await openTab(page, 'history');
    const history = page.getByTestId('claim-status-history');
    for (const word of [
      'أُرسلت إلى الشركة',
      'طلبت الشركة أوراقاً',
      'قرّرت الشركة',
      'بُلِّغ العميل',
    ]) {
      await expect(history).toContainText(word);
    }
    // A closed claim takes no change, and every act says so rather than vanishing.
    await openTab(page, 'follow');
    await expect(page.getByTestId('claim-act-reassign')).toBeDisabled();
  });
});
