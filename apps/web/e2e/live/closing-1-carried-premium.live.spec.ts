import { expect, test, type Page } from '@playwright/test';
import { day } from '../support/claims-live';
import { liveStackReason, signInLive } from '../support/live';
import { throughTheRail } from '../support/module-16-live';
import {
  aNewCompany,
  read,
  send,
  shoot as shootInto,
  type LiveCompany,
  type PlacedPolicy,
} from '../support/module-7-live';
import {
  aPolicyInForce,
  invoiceOf,
  open,
  refused,
  saved,
  trustAccount,
  type MoneyInvoice,
} from '../support/module-8-live';

/**
 * THE CLOSING STAGE, ITEM 10 (owner decision 252/8) — the office pays the insurer a premium it carried: finance asks,
 * the manager approves, finance records the payment, and the trust account never moves. Then the customer pays, and the
 * money is the office's. ⛔ No request is intercepted. Serial: each act goes on from the last.
 */
const STAMP = String(Date.now()).slice(-9);
const shoot = (page: Page, name: string) =>
  shootInto(page, `carried-${name}`, 'C1');
const WHY = 'طلبت الشركة القسط هذا الأسبوع وإلا أوقفت التغطية';

let company: LiveCompany;
let policy: PlacedPolicy;
let invoice: MoneyInvoice;
let trust = '';

const part = () => invoice.instalments[0].id;
/** The card of this premium under the tab of carried ones, reached from the menu. */
async function card(page: Page) {
  await throughTheRail(page, '/unpaid-premiums');
  await page.locator('[data-unpaid-tile="carried"]').click();
  await page.getByTestId('unpaid-search-box').fill(company.legalName);
  await page.getByTestId('unpaid-search-submit').click();
  const row = page.locator(`[data-unpaid="${part()}"]`);
  await expect(row).toBeVisible();
  return row;
}

test.describe('live — a premium the office carried is paid to its insurer', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async () => {
    test.setTimeout(600_000);
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
    company = await aNewCompany(`شركة القسط المحمول ${STAMP} للتجارة`);
    policy = await aPolicyInForce(company, 'المستودع الأول', '1000.000');
    const issued = await send<MoneyInvoice>('finance', '/invoices', {
      policyId: policy.policyId,
      taxAmount: '160.000',
      feesAmount: '20.000',
      dueDate: day(20),
    });
    invoice = await invoiceOf(issued.id);
    await send('finance', `/unpaid-premiums/${part()}/carrying`, {
      way: 'OFFICE_DEBT',
      occurredOn: day(0),
      declarationReason: 'تأخر العميل والشركة تطلب القسط (تجريبي)',
      declarationAcknowledged: true,
    });
    trust = (await trustAccount()).trustBalance;
  });

  test('finance asks, and pays nothing before a second person', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'finance');
    const row = await card(page);
    await row.locator('[data-carried-ask]').click();
    const panel = page.getByTestId('unpaid-act-panel');
    await panel.getByTestId('carried-ask-submit').click();
    await refused(page, panel.getByTestId('carried-ask-reason'));
    await panel.getByTestId('carried-ask-reason').fill(WHY);
    await shoot(page, 'asked');
    await saved(page, 'unpaid-act-panel', 'carried-ask-submit');
    await expect(row.locator('[data-carried-request="WAITING"]')).toBeVisible();
    await expect(
      row.locator('[data-carried-approve], [data-carried-pay]'),
    ).toHaveCount(0);
  });

  test('the manager approves it', async ({ page }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'manager');
    const row = await card(page);
    await expect(row).toContainText(WHY);
    await row.locator('[data-carried-approve]').click();
    await shoot(page, 'approved');
    await saved(page, 'unpaid-act-panel', 'closure-decide-submit');
    await expect(
      row.locator('[data-carried-request="APPROVED"]'),
    ).toBeVisible();
  });

  test('finance records the payment on a voucher: the insurer has its premium, and the trust account moved nothing', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'finance');
    const row = await card(page);
    await row.locator('[data-carried-pay]').click();
    const panel = page.getByTestId('unpaid-act-panel');
    await panel.getByTestId('carried-pay-submit').click();
    await refused(page, panel.getByTestId('carried-means-reference'));
    await panel.getByTestId('carried-means-reference').fill(`C1-OWN-${STAMP}`);
    await shoot(page, 'paying');
    await panel.getByTestId('carried-pay-submit').click();
    await expect(panel).toBeHidden({ timeout: 30_000 });
    // Nothing waits under this tab any more; the paper and the invoice say it.
    await expect(row).toBeHidden();
    expect((await trustAccount()).trustBalance).toBe(trust);
    expect((await invoiceOf(invoice.id)).instalments[0].insurerShare.left).toBe(
      '0.000',
    );
    await open(page, '/trust-account?tab=papers');
    await expect(
      page.locator('[data-voucher]').filter({ hasText: `C1-OWN-${STAMP}` }),
    ).toContainText('1,180.000');
    await open(page, '/unpaid-premiums');
    await page.getByTestId('unpaid-search-box').fill(company.legalName);
    await page.getByTestId('unpaid-search-submit').click();
    await expect(row.locator('[data-carried-paid]')).toBeVisible();
    await shoot(page, 'paid');
    await open(page, `/invoices/${invoice.id}`);
    await expect(
      page.locator('[data-instalment-paid-by-office]'),
    ).toContainText('1,180.000');
    await shoot(page, 'on-the-invoice');
  });

  test('the customer pays at last, and the money goes to the office and never to the insurer again', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await send('finance', `/invoices/${invoice.id}/receipt`, {
      instalmentId: part(),
      amount: '1180.000',
      method: 'bank_transfer',
      reference: `C1-LATE-${STAMP}`,
    });
    await send('finance', `/invoices/${invoice.id}/reconcile`, {
      instalmentId: part(),
    });
    await signInLive(page, 'finance');
    await throughTheRail(page, '/insurer-transfers');
    await expect(
      page.locator(`[data-instalment-to-remit="${part()}"]`),
    ).toHaveCount(0);
    await page.locator(`[data-take-to-office="${part()}"]`).click();
    const panel = page.getByTestId('premium-to-office-panel');
    await panel
      .getByTestId('premium-to-office-reference')
      .fill(`C1-BACK-${STAMP}`);
    await shoot(page, 'for-the-office');
    await saved(page, 'premium-to-office-panel', 'premium-to-office-submit');
    expect((await trustAccount()).trustBalance).toBe(trust);
    const { items } = await read<{ items: unknown[] }>(
      'finance',
      `/unpaid-premiums?state=carried&only=${part()}`,
    );
    expect(items).toHaveLength(0);
  });
});
