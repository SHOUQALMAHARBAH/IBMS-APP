import { expect, test } from '@playwright/test';
import { translate, type TranslationKey } from '../../lib/i18n/translations';
import { openTab } from '../support/claims-live';
import { liveStackReason, settleLive, signInLive } from '../support/live';
import { fillDay } from '../support/module-16-live';
import {
  aRenewalOfItsOwn,
  day,
  openRenewal,
  savePanel,
} from '../support/module-18-live';
import { picture } from '../support/module-19-live';

/**
 * «LEFT FROM MODULE 18» (OWNER DECISION 243) — on the real api, nothing intercepted.
 *
 * ⚠️ The walk's offices have no mailbox connected, so what is walked of «أرسل له بالبريد» is its closed
 * door and the reason on it; the sending itself, its failure and its record are proved by
 * `apps/api/test/module-18-left-d.e2e-spec.ts` with the mail transport stood in for.
 */

const ar = (key: TranslationKey, params?: Record<string, string | number>) =>
  translate('AR', key, params);
const stamp = () => String(Date.now()).slice(-6);

test.describe('live — left from module 18', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('items 2 and 3 — the e-mail is written and may be edited, and an office with no mailbox reads why it cannot be sent; a statement made by mistake is withdrawn with its reason and both rows stay', async ({
    page,
  }) => {
    test.setTimeout(480_000);
    const own = await aRenewalOfItsOwn(`شركة الندى للتجارة ${stamp()}`, {
      endsInDays: 55,
      beganDaysAgo: 100,
    });
    await signInLive(page, 'sales');
    await openRenewal(page, own);
    await openTab(page, 'dates');
    await page.getByTestId('renewal-end-notice-record').click();
    const panel = page.getByTestId('renewal-end-notice-panel');
    await panel.getByTestId('renewal-end-notice-way').selectOption('SEND');
    const body = panel.getByTestId('renewal-send-body');
    await expect(body).toHaveValue(/[؀-ۿ]{4,}/u);
    await body.fill('نذكّركم بأن وثيقتكم تنتهي قريباً. نرجو التواصل معنا.');
    await expect(panel.getByTestId('renewal-send-missing')).toContainText(
      ar('m4PnMailboxOff'),
    );
    await expect(panel.getByTestId('renewal-end-notice-send')).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await picture(page, 'left-18-send-by-mail');
    await panel.getByRole('button', { name: ar('commonClose') }).click();
    // Nothing went, so nothing is recorded.
    await expect(page.locator('[data-end-notice]')).toHaveCount(0);

    await openTab(page, 'terms');
    await page.getByTestId('renewal-flag-risk-trigger').click();
    await page
      .getByTestId('renewal-flag-risk')
      .locator('[data-confirm]')
      .click();
    await expect(page.locator('[data-renewal-statement="risk"]')).toBeVisible();
    await page.getByTestId('renewal-withdraw-RISK_CHANGED').click();
    const withdraw = page.getByTestId('renewal-withdraw-panel');
    const why = 'سُجّل على تجديد عميل آخر بالخطأ.';
    await withdraw.getByTestId('renewal-withdraw-reason').fill(why);
    await withdraw.locator('button[type="submit"]').click();
    await expect(withdraw).toBeHidden({ timeout: 30_000 });
    await page.reload();
    await settleLive(page);
    await openTab(page, 'terms');
    await expect(page.locator('[data-renewal-statement="risk"]')).toHaveCount(
      0,
    );
    const history = page.getByTestId('renewal-statement-history');
    await expect(history.locator('[data-statement-act]')).toHaveCount(2);
    await expect(history).toContainText(why);
    await picture(page, 'left-18-statement-withdrawn');
  });

  test('items 4 and 7 — the insurer’s notice carries a limit the old policy did not have; and a late one leads to the violations of that policy alone', async ({
    page,
    browser,
  }) => {
    test.setTimeout(480_000);
    const own = await aRenewalOfItsOwn(`شركة الياسمين للتجارة ${stamp()}`, {
      endsInDays: 25,
      beganDaysAgo: 100,
    });
    await signInLive(page, 'sales');
    await openRenewal(page, own);
    await openTab(page, 'dates');
    await page.getByTestId('renewal-insurer-notice-record').click();
    const notice = page.getByTestId('renewal-insurer-notice-panel');
    await fillDay(notice, 'renewal-insurer-notice-received-on', day(0));
    await notice
      .getByTestId('renewal-insurer-notice-wishes')
      .selectOption('yes');
    await notice.getByTestId('renewal-insurer-notice-premium').fill('1000.000');
    await notice.getByTestId('renewal-insurer-notice-add-limit').click();
    await notice
      .getByTestId('renewal-insurer-notice-new-limit-name-0')
      .fill('السرقة لكل حادث');
    await notice
      .getByTestId('renewal-insurer-notice-new-limit-amount-0')
      .fill('15000.000');
    await picture(page, 'left-18-notice-new-limit');
    await savePanel(
      page,
      'renewal-insurer-notice-panel',
      'renewal-insurer-notice-save',
    );
    await openTab(page, 'terms');
    await expect(page.getByTestId('renewal-terms')).toContainText(
      'السرقة لكل حادث',
    );
    await expect(page.getByTestId('renewal-terms')).toContainText('15,000');

    // The link is for whoever may open the register: the compliance officer, not sales.
    await openTab(page, 'dates');
    await expect(page.getByTestId('renewal-open-violations')).toHaveCount(0);
    const context = await browser.newContext({ timezoneId: 'Asia/Amman' });
    const desk = await context.newPage();
    try {
      await signInLive(desk, 'manager');
      await openRenewal(desk, own);
      await openTab(desk, 'dates');
      await desk.getByTestId('renewal-open-violations').click();
      await expect(desk.getByTestId('rr-violations-one-policy')).toBeVisible();
      await expect(
        desk.locator(`[data-renewal-fault="${own.policyId}"]`),
      ).toBeVisible();
      await expect(desk.locator('[data-renewal-fault]')).toHaveCount(1);
      await picture(desk, 'left-18-violations-of-one-policy');
    } finally {
      await context.close();
    }
  });
});
