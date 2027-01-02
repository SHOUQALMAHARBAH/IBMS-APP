import { expect, test, type Locator, type Page } from '@playwright/test';
import { pickCustomer } from '../support/broker-relations-live';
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
  fils,
  invoiceOf,
  open,
  refused,
  saved,
  trustAccount,
  type MoneyInvoice,
} from '../support/module-8-live';

/**
 * THE CLOSING STAGE, ITEM 9 (owner decision 252/3) — cheques, transfers and refunds in another currency. The rates are
 * test figures. ⛔ No request is intercepted. Serial: the transfer spends the dollars the cheque brought.
 */
const STAMP = String(Date.now()).slice(-9);
const shoot = (page: Page, name: string) =>
  shootInto(page, `currency-${name}`, 'C1');

let company: LiveCompany;
let policy: PlacedPolicy;
let invoice: MoneyInvoice;

interface Held {
  currency: string;
  amount: string;
  dinars: string;
}
const dollars = async (): Promise<number> => {
  const { currencies } = await read<{ currencies: Held[] }>(
    'finance',
    '/trust-account',
  );
  return fils(currencies.find((c) => c.currency === 'USD')?.amount ?? '0');
};

/** Opens the boxes of another currency in a form and fills them in dollars. */
async function inDollars(
  form: Locator,
  rate: string,
  amount?: string,
): Promise<void> {
  await form.locator('[data-receipt-foreign="false"]').click();
  await form.locator('[data-receipt-currency]').selectOption('USD');
  if (amount) await form.locator('[name="currencyAmount"]').fill(amount);
  await theRate(form, rate);
}
async function theRate(form: Locator, rate: string): Promise<void> {
  await form.locator('[name="exchangeRate"]').fill(rate);
  await form.locator('[name="rateDate"]').first().fill(day(0));
  await form.locator('[name="rateSource"]').fill('سعر البنك (تجريبي)');
}

test.describe('live — money in another currency', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async () => {
    test.setTimeout(600_000);
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
    company = await aNewCompany(`شركة العملات ${STAMP} للتجارة`);
    policy = await aPolicyInForce(company, 'المستودع الأول', '1000.000');
    const issued = await send<MoneyInvoice>('finance', '/invoices', {
      policyId: policy.policyId,
      taxAmount: '0.000',
      feesAmount: '0.000',
      dueDate: day(20),
    });
    invoice = await invoiceOf(issued.id);
  });

  test('a cheque in dollars stands for dinars the day it is taken; collected at another rate, the difference is said and kept apart', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const number = `7${STAMP.slice(-5)}`;
    const before = await dollars();
    await signInLive(page, 'finance');
    await throughTheRail(page, '/cheques');
    await page.getByTestId('cheque-record-in').click();
    const panel = page.getByTestId('cheque-panel');
    await pickCustomer(page, panel, company);
    await panel
      .getByTestId('cheque-instalment')
      .selectOption(invoice.instalments[0].id);
    await panel.getByTestId('cheque-number').fill(number);
    await panel.getByTestId('cheque-bank').fill('بنك تجريبي');
    await panel.getByTestId('cheque-amount').fill('1250.000');
    await panel.locator('[data-receipt-foreign="false"]').click();
    await panel.locator('[name="dueDate"]').first().fill(day(0));
    await panel.getByTestId('cheque-holder').fill(company.legalName);
    await panel.getByTestId('cheque-submit').click();
    await refused(page, panel.locator('[data-receipt-currency]'));
    await panel.locator('[data-receipt-currency]').selectOption('USD');
    await theRate(panel, '0.8');
    await expect(panel).toContainText('1,000.000');
    await shoot(page, 'cheque');
    await saved(page, 'cheque-panel', 'cheque-submit');

    const row = page.locator(`[data-cheque="${number}"]`);
    await expect(row.locator('[data-other-currency="USD"]')).toContainText(
      '1,250.000',
    );
    await row.locator('[data-cheque-step="COLLECTED"]').click();
    const step = page.getByTestId('cheque-step-panel');
    await theRate(step, '0.798');
    await expect(step.locator('[data-exchange-difference]')).toContainText(
      '2.500',
    );
    await shoot(page, 'cheque-collected');
    await step.getByTestId('cheque-step-submit').click();
    await refused(page, step.getByTestId('exchange-difference-seen'));
    await step.getByTestId('exchange-difference-seen').check();
    await saved(page, 'cheque-step-panel', 'cheque-step-submit');
    // The customer is credited what was agreed; the dollars stand in the account on their own.
    expect((await invoiceOf(invoice.id)).instalments[0].outstandingAmount).toBe(
      '0.000',
    );
    expect((await dollars()) - before).toBe(1_250_000);
    await trustAccount();
  });

  test('a transfer to the insurer in dollars, from the dollars that are held; the paper says both', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const [n] = invoice.instalments;
    await send('finance', `/invoices/${invoice.id}/reconcile`, {
      instalmentId: n.id,
    });
    const before = await dollars();
    await signInLive(page, 'finance');
    await throughTheRail(page, '/insurer-transfers');
    await page
      .locator(`[data-instalment-to-remit="${n.id}"]`)
      .getByRole('checkbox')
      .check();
    await page.locator(`[data-record-transfer="${policy.insurerId}"]`).click();
    const panel = page.getByTestId('insurer-transfer-panel');
    await panel.getByTestId('transfer-means-reference').fill(`C1-USD-${STAMP}`);
    await inDollars(panel, '0.8', '1250');
    await expect(
      panel.locator('[data-exchange-difference="0.000"]'),
    ).toBeVisible();
    await shoot(page, 'transfer');
    await saved(page, 'insurer-transfer-panel', 'record-insurer-transfer');
    expect(before - (await dollars())).toBe(1_250_000);
    await open(page, '/trust-account?tab=papers');
    const paper = page
      .locator('[data-voucher]')
      .filter({ hasText: `C1-USD-${STAMP}` });
    await expect(paper).toContainText('1,000.000');
    await expect(paper.locator('[data-other-currency="USD"]')).toContainText(
      '1,250.000',
    );
    await shoot(page, 'papers');
  });

  test('a refund comes from the insurer in dollars, the trust account shows them apart, and the bank turns the rest into dinars', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const asked = await send<{ id: string }>(
      'placement',
      `/policies/${policy.policyId}/endorsements`,
      {
        type: 'NEGATIVE',
        changeType: 'remove_vehicle',
        premiumAmount: '80.000',
        effectiveFrom: day(0),
        mandateReason: 'وقّع العميل الطلب ورقياً (تجريبي)',
      },
    );
    const at = `/endorsements/${asked.id}`;
    await send('placement', `${at}/advance`, {});
    await send('placement', `${at}/advance`, {});
    const { refund } = await send<{ refund: { id: string } }>(
      'placement',
      `${at}/calculate-adjustment`,
      {},
    );
    await send('placement', `${at}/apply`, {
      screeningWarningReason: 'القوائم غير محدَّثة على جهاز المشية',
    });
    const before = await dollars();
    await signInLive(page, 'finance');
    await throughTheRail(page, '/refunds');
    await page.getByTestId('refunds-search-box').fill(company.legalName);
    await page.getByTestId('refunds-search-submit').click();
    await page.locator(`[data-refund-credit="${refund.id}"]`).click();
    const panel = page.getByTestId('refund-panel');
    await panel.getByTestId('refund-credit-premium').fill('80.000');
    await panel.getByTestId('refund-credit-tax').fill('0.000');
    await panel.getByTestId('refund-credit-fees').fill('0.000');
    await panel
      .getByTestId('refund-credit-means-reference')
      .fill(`C1-CR-${STAMP}`);
    await inDollars(panel, '0.8', '100');
    await shoot(page, 'refund-credit');
    await saved(page, 'refund-panel', 'refund-credit-submit');
    expect((await dollars()) - before).toBe(100_000);

    // Half of it goes to the customer as it came.
    await page.locator(`[data-refund-pay="${refund.id}"]`).click();
    await panel
      .getByTestId('refund-pay-means-reference')
      .fill(`C1-PAY-${STAMP}`);
    await inDollars(panel, '0.8', '99');
    await expect(panel.locator('[data-exchange-difference]')).toContainText(
      '0.800',
    );
    await panel.getByTestId('exchange-difference-seen').check();
    await shoot(page, 'refund-paid');
    await panel.getByTestId('refund-pay-submit').click();
    const screening = page.getByTestId('screening-warning-reason');
    await expect
      .poll(
        async () => (await screening.isVisible()) || !(await panel.isVisible()),
        { timeout: 30_000 },
      )
      .toBe(true);
    if (await screening.isVisible()) {
      await screening.fill('القوائم غير محدَّثة على جهاز المشية');
      await page.getByTestId('screening-warning-continue').click();
    }
    await expect(panel).toBeHidden({ timeout: 30_000 });
    expect((await dollars()) - before).toBe(1_000);

    await throughTheRail(page, '/trust-account');
    const held = page.locator('[data-held-currency="USD"]');
    await expect(held).toBeVisible();
    await shoot(page, 'held');
    await held.locator('[data-exchange-currency="USD"]').click();
    const exchange = page.getByTestId('currency-exchange-panel');
    await exchange.getByTestId('exchange-submit').click();
    await refused(page, exchange.getByTestId('exchange-currencyAmount'));
    await exchange.getByTestId('exchange-currencyAmount').fill('1');
    await exchange.getByTestId('exchange-dinars').fill('0.810');
    await exchange.getByTestId('exchange-reference').fill(`C1-FX-${STAMP}`);
    await shoot(page, 'exchange');
    await saved(page, 'currency-exchange-panel', 'exchange-submit');
    expect((await dollars()) - before).toBe(0);
    await trustAccount();
  });
});
