import { expect, test, type Page } from '@playwright/test';
import { anchoredCount } from '../support/anchored';
import { day } from '../support/claims-live';
import {
  liveStackReason,
  settleLive,
  signInLive,
  signInProviderLive,
} from '../support/live';
import { throughTheRail } from '../support/module-16-live';
import {
  aNewCompany,
  read,
  send,
  shoot as shootInto,
  type PlacedPolicy,
} from '../support/module-7-live';
import {
  aPolicyInForce,
  fils,
  invoiceOf,
  open,
  type MoneyInvoice,
} from '../support/module-8-live';

/**
 * THE CLOSING STAGE, ITEM 12 (owner decision 252/12 to 14-ب) — figures that explain themselves: two different ones for
 * one insurer, a legal figure with its unit, and a reason box that says what not to write. ⛔ No request is intercepted.
 */
const STAMP = String(Date.now()).slice(-9);
const shoot = (page: Page, name: string) =>
  shootInto(page, `figures-${name}`, 'C1');
interface Difference {
  insurer: { id: string };
  inStatement: string;
  inList: string;
  difference: string;
  causes: { cause: string; amount: string; invoice: { id: string } | null }[];
}
let policy: PlacedPolicy;
let invoice: MoneyInvoice;

test.describe('live — figures that explain themselves', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });
  test.describe.configure({ mode: 'serial' });
  test.beforeAll(async () => {
    test.setTimeout(600_000);
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
    const company = await aNewCompany(`شركة الفرق ${STAMP} للتجارة`);
    policy = await aPolicyInForce(company, 'المستودع', '1000.000');
    const issued = await send<{ id: string }>('finance', '/invoices', {
      policyId: policy.policyId,
      taxAmount: '160.000',
      feesAmount: '20.000',
      dueDate: day(20),
    });
    invoice = await invoiceOf(issued.id);
    await send('finance', `/invoices/${invoice.id}/receipt`, {
      instalmentId: invoice.instalments[0].id,
      amount: '400.000',
      method: 'bank_transfer',
      reference: `C1-PART-${STAMP}`,
      receivedAt: day(0),
    });
  });

  test('a part of an instalment is in the insurer’s statement and not in the list: each screen says what it counts, and the difference opens its invoice', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const { items } = await read<{ items: Difference[] }>(
      'finance',
      `/insurer-accounting/differences?insurerId=${policy.insurerId}`,
    );
    const mine = items.find((i) => i.insurer.id === policy.insurerId)!;
    expect(mine.causes.find((c) => c.invoice?.id === invoice.id)).toMatchObject(
      { cause: 'PART_PAID', amount: '400.000' },
    );
    // The causes come to the difference, to the fils: nothing is left unexplained.
    expect(mine.causes.reduce((sum, c) => sum + fils(c.amount), 0)).toBe(
      fils(mine.difference),
    );
    expect(fils(mine.inStatement) - fils(mine.inList)).toBe(
      fils(mine.difference),
    );

    await signInLive(page, 'finance');
    await throughTheRail(page, '/insurer-accounting');
    const block = page.getByTestId('insurer-differences');
    await expect(block).toContainText('القائمة تعدّ الدفعة بعد أن تكتمل');
    const here = block.locator(
      `[data-differing-insurer="${policy.insurerId}"]`,
    );
    await expect(here).toHaveAttribute('data-difference', mine.difference);
    await here.scrollIntoViewIfNeeded();
    await shoot(page, 'on-the-list');

    // From the list to the statement, which shows the same difference, and on to the invoice itself.
    await here.getByRole('heading').getByRole('link').click();
    await expect(page).toHaveURL(/\/ledger\/reports\?.*insurer=/);
    await expect(here).toHaveAttribute('data-difference', mine.difference);
    await shoot(page, 'on-the-statement');
    const all = here.getByRole('button', { name: /اعرض الكل/ });
    if ((await anchoredCount(all, here)) > 0) await all.first().click();
    await here.locator(`a[href="/invoices/${invoice.id}"]`).click();
    await expect(page).toHaveURL(new RegExp(`/invoices/${invoice.id}$`));
  });

  test('a reason box says not to write a customer’s name, where a paper and an invoice are cancelled', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'finance');
    await open(page, `/trust-account?tab=papers`);
    await page.locator('[data-ask-cancel]').first().click();
    const panel = page.getByTestId('voucher-cancel-panel');
    await expect(panel).toContainText('لا تكتب اسم عميل هنا.');
    await shoot(page, 'a-reason-box');
  });

  test('the register of legal figures shows each one with its unit', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInProviderLive(page);
    await open(page, '/provider-legal-values');
    await settleLive(page);
    // The instrument's own months, days and hours, each written with its number.
    for (const unit of [
      /\d+ (أشهر|شهراً)|شهر واحد|شهران/,
      /\d+ (أيام|يوماً|يوم)/,
    ]) {
      await expect(
        page.locator('main tbody tr').filter({ hasText: unit }).first(),
      ).toBeVisible();
    }
    await shoot(page, 'legal-figures-with-units');
  });
});
