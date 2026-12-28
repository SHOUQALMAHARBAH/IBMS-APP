import { expect, test, type Page } from '@playwright/test';
import { expectNone } from '../support/anchored';
import { fillDate, pickCustomer } from '../support/broker-relations-live';
import { day } from '../support/claims-live';
import { openDropdown } from '../support/pick';
import { liveStackReason, settleLive, signInLive } from '../support/live';
import { giveMandateReason } from '../support/mandate-reason';
import {
  aContract,
  aNewCompany,
  aPolicyToIssue,
  ask,
  fillIssuance,
  read,
  send,
  shoot,
  type LiveCompany,
  type PlacedPolicy,
} from '../support/module-7-live';

/**
 * MODULE 7 — a policy from the company's paper to the money that reaches the company, on the real api:
 * one act per numbered item. ⛔ No request is intercepted. Serial: the second act resembles the policy
 * of the first, and the money acts are about it.
 */

interface LiveInstalment {
  id: string;
  sequence: number;
  amount: string;
  premiumAmount: string;
  outstandingAmount: string;
}

interface LiveInvoice {
  id: string;
  totalAmount: string;
  premiumAmount: string;
  commissionAmount: string;
  remittedAmount: string;
  status: string;
  invoiceNumber: { series: string; year: number; sequence: number } | null;
  instalments: LiveInstalment[];
  movements: { kind: string; fromSide: string; toSide: string }[];
}

interface PolicyBody {
  status: string;
  policyNumber: string | null;
  schedules: {
    inForceToday: boolean;
    limits: Record<string, string>;
    sourceEndorsementId: string | null;
  }[];
}

const STAMP = Date.now().toString(36).toUpperCase();
const NUMBER = `POL-M7-${STAMP}`;
const COMPANY = `شركة مشية الإصدار ${STAMP} للتجارة`;

let company: LiveCompany;
let first: PlacedPolicy;
let second: PlacedPolicy;
let invoiceId = '';

async function openPolicy(page: Page, id: string): Promise<void> {
  await page.goto(`/policies/${id}`);
  await settleLive(page);
}

const invoiceOf = (id: string) =>
  read<LiveInvoice>('finance', `/invoices/${id}`);

test.describe('live — module 7: the policy, its invoice and its money', () => {
  // The employee's browser is in Jordan; a UTC one would call «today» yesterday after midnight.
  test.use({ timezoneId: 'Asia/Amman' });
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async () => {
    test.setTimeout(600_000);
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
    company = await aNewCompany(COMPANY);
    first = await aPolicyToIssue(company, 'المبنى الأول');
    second = await aPolicyToIssue(company, 'المبنى الثاني');
  });

  test('items 9 · 10 · 14 — what the contract lacks is listed before issuing and declared with a reason, and one person never fills another', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'placement');
    await openPolicy(page, first.policyId);
    await page.getByTestId('policy-issue-open').click();
    const panel = page.getByTestId('policy-issuance-panel');
    const save = panel.locator('[data-policy-issue-submit]');

    // Tried wrong first: nothing typed, and no end date.
    await fillIssuance(page, { number: NUMBER, premium: '1000.000' });
    await panel.locator('[name="policyNumber"]').fill('');
    await panel.getByTestId('issue-expiry').fill('');
    await giveMandateReason(page, panel);
    await save.click();
    await expect(panel).toContainText('أدخل رقم الوثيقة.');
    await expect(
      panel.locator('[name="expiryDate"]').first(),
      'the end date is required',
    ).toBeVisible();
    await panel.locator('[name="policyNumber"]').fill(NUMBER);
    await fillDate(panel, 'issue-expiry', day(335));

    // The insured is filled from the customer by one press, and the beneficiary stays empty.
    await panel.getByTestId('party-use-customer').click();
    await expect(panel.getByTestId('party-INSURED-name-0')).toHaveValue(
      COMPANY,
    );
    await expectNone(
      panel.getByTestId('party-BENEFICIARY-name-0'),
      panel.getByTestId('party-INSURED-name-0'),
    );
    await panel
      .locator('[name="natureOfRisks"]')
      .fill('الحريق والأخطار الإضافية');
    await panel.locator('[name="lossReportingPeriod"]').fill('7');
    await panel
      .locator('[name="lossReportingUnit"]')
      .selectOption('WORKING_DAYS');
    await shoot(page, 'issuance-form');
    await save.click();

    const check = page.getByTestId('issuance-check');
    await expect(check).toBeVisible({ timeout: 30_000 });
    const missing = page.getByTestId('issuance-missing');
    await expect(missing).toContainText('عنوان شركة التأمين');
    await expect(missing).not.toContainText('مدة التبليغ عن الحادث');
    await expect(missing).not.toContainText('INSURER_ADDRESS');
    await shoot(page, 'issuance-what-is-missing');
    await page.getByTestId('issuance-missingContentReason').fill('قصير');
    await check.getByRole('button', { name: 'أصدر الوثيقة' }).click();
    await expect(
      page.getByTestId('issuance-missingContentReason'),
    ).toHaveAttribute('aria-invalid', 'true');
    await page
      .getByTestId('issuance-missingContentReason')
      .fill('الشركة أرسلت الوثيقة قبل العقد الكامل');
    await check.getByRole('button', { name: 'أصدر الوثيقة' }).click();
    // The customer's screening asks for its own reason where the lists were never brought in (235/1).
    const screening = page.getByTestId('screening-warning-reason');
    if (await screening.isVisible({ timeout: 5_000 }).catch(() => false)) {
      await screening.fill('القوائم غير محدَّثة على جهاز المشية');
      await page.getByTestId('screening-warning-continue').click();
    }
    await expect(panel).toBeHidden({ timeout: 40_000 });

    // Leave and come back: what was typed is there, in words.
    await page.goto('/');
    await openPolicy(page, first.policyId);
    await page.locator('[data-tab="contract"]').click();
    const pane = page.getByTestId('policy-contract');
    await expect(pane).toContainText('7 أيام عمل');
    await expect(pane.locator('[data-policy-person="INSURED"]')).toContainText(
      COMPANY,
    );
    await expect(
      pane.locator('[data-policy-declaration="MISSING_CONTENT"]'),
    ).toContainText('الشركة أرسلت الوثيقة قبل العقد الكامل');
    await expect(pane).not.toContainText('NATURE_OF_RISKS');
    await shoot(page, 'policy-contract');
  });

  test('item 12 — a zero premium is refused at issuing and at the quotation, whoever asks', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await signInLive(page, 'placement');
    await openPolicy(page, second.policyId);
    await page.getByTestId('policy-issue-open').click();
    const panel = await fillIssuance(page, {
      number: `${NUMBER}-0`,
      premium: '0',
    });
    await giveMandateReason(page, panel);
    await panel.locator('[data-policy-issue-submit]').click();
    await expect(panel.locator('[name="issuedPremium"]')).toHaveAttribute(
      'aria-invalid',
      'true',
      { timeout: 20_000 },
    );
    const zero = await ask(
      'placement',
      `/policies/${second.policyId}/issuance`,
      aContract({ issuedPremium: '0.000' }),
    );
    expect(zero.status).toBeGreaterThanOrEqual(400);
    expect(
      (await read<PolicyBody>('placement', `/policies/${second.policyId}`))
        .policyNumber,
    ).toBeNull();
  });

  test('item 13 — an exact copy has no way on; one that resembles it shows the other and takes a reason', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'placement');
    await openPolicy(page, second.policyId);
    await page.getByTestId('policy-issue-open').click();
    const panel = await fillIssuance(page, {
      number: NUMBER,
      premium: '1000.000',
    });
    await giveMandateReason(page, panel);
    await panel.locator('[data-policy-issue-submit]').click();
    await expect(page.getByTestId('issuance-exact-duplicate')).toBeVisible({
      timeout: 30_000,
    });
    await expectNone(
      page.getByRole('button', { name: 'أصدر الوثيقة' }),
      page.getByTestId('issuance-exact-duplicate'),
    );
    await shoot(page, 'issuance-exact-copy');

    await page.getByTestId('issuance-check-back').click();
    // Nothing typed was lost on the way back.
    await expect(panel.locator('[name="issuedPremium"]')).toHaveValue(
      '1000.000',
    );
    await panel.locator('[name="policyNumber"]').fill(`${NUMBER}-B`);
    await panel.locator('[data-policy-issue-submit]').click();
    const similar = page.getByTestId('issuance-similar');
    await expect(similar).toContainText(NUMBER, { timeout: 30_000 });
    await expect(
      similar.locator(`[data-resembling-policy="${first.policyId}"] a`),
    ).toHaveAttribute('href', `/policies/${first.policyId}`);
    await shoot(page, 'issuance-one-that-resembles-it');
    await page
      .getByTestId('issuance-similarPolicyReason')
      .fill('مبنى ثانٍ للعميل نفسه عند الشركة نفسها');
    await page
      .getByTestId('issuance-missingContentReason')
      .fill('الشركة أرسلت الوثيقة قبل العقد الكامل');
    await page.getByRole('button', { name: 'أصدر الوثيقة' }).click();
    const screening = page.getByTestId('screening-warning-reason');
    if (await screening.isVisible({ timeout: 5_000 }).catch(() => false)) {
      await screening.fill('القوائم غير محدَّثة على جهاز المشية');
      await page.getByTestId('screening-warning-continue').click();
    }
    await expect(panel).toBeHidden({ timeout: 40_000 });
    await expect
      .poll(
        async () =>
          (await read<PolicyBody>('placement', `/policies/${second.policyId}`))
            .policyNumber,
      )
      .toBe(`${NUMBER}-B`);
  });

  test('item 11 — an endorsement from its day: the terms that count today first, and what they were', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'placement');
    await openPolicy(page, first.policyId);
    await page.getByTestId('policy-endorsements-link').click();
    await page.getByTestId('endorsement-open').click();
    const panel = page.getByTestId('endorsement-panel');
    await panel
      .getByTestId('endorsement-change-type')
      .selectOption('sum_insured_increase');
    await panel.getByTestId('endorsement-premium').fill('100.000');
    await fillDate(panel, 'endorsement-effective-from', day(-2));
    await expect(panel.getByTestId('endorsement-coverage')).toBeVisible();
    await panel.locator('#iss-limits-value-0').fill('80000.000');
    await giveMandateReason(page, panel);
    await shoot(page, 'endorsement-with-the-new-terms');
    await panel.locator('button[type="submit"]').click();
    await expect(panel).toBeHidden({ timeout: 30_000 });

    const [row] = await read<{ id: string }[]>(
      'placement',
      `/policies/${first.policyId}/endorsements`,
    );
    await send('placement', `/endorsements/${row.id}/advance`, {});
    await send('placement', `/endorsements/${row.id}/advance`, {
      insurerConfirmationRef: `M7-${STAMP}`,
    });
    await send('placement', `/endorsements/${row.id}/calculate-adjustment`, {});
    await send('placement', `/endorsements/${row.id}/apply`, {
      screeningWarningReason: 'القوائم غير محدَّثة على جهاز المشية',
    });

    await openPolicy(page, first.policyId);
    const terms = page.getByTestId('policy-terms');
    await expect(terms.locator('[data-policy-terms="today"]')).toContainText(
      '80000.000',
    );
    await expect(
      terms.locator('[data-policy-terms="other"]').first(),
    ).toContainText('50000.000');
    await shoot(page, 'policy-terms-today');
  });

  test('items 1 · 3 · 4 · 5 · 6 — an invoice in three parts: the whole total, its number, and the parts that must add up', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'finance');
    // Finance opens neither the policy nor the opportunity: the invoice begins in the invoices list.
    await page.goto('/invoices');
    await settleLive(page);
    await page.getByTestId('invoice-new').click();
    const policies = await openDropdown(
      page.getByTestId('invoice-issue-policy'),
    );
    await policies.locator(`[data-pick-option="${first.policyId}"]`).click();
    const form = page.locator('form').filter({
      has: page.getByTestId('finance-issue-invoice'),
    });
    await expect(form).toBeVisible({ timeout: 30_000 });
    await form.locator('[data-instalment-count]').selectOption('3');
    const due = form.locator('[data-instalment-schedule] input[type="date"]');
    await due.first().fill(day(3));
    const amounts = form.locator(
      '[data-instalment-schedule] input[inputmode="decimal"]',
    );
    const whole = await amounts.first().inputValue();
    // One fils too many is refused where it is typed, with the difference in words.
    await amounts.first().fill((Number(whole) + 0.001).toFixed(3));
    await expect(page.getByTestId('finance-issue-invoice')).toBeDisabled();
    await expect(form.locator('[data-schedule-sum]')).toContainText('0.001');
    await amounts.first().fill(whole);
    await shoot(page, 'invoice-in-three-parts');
    await page.getByTestId('finance-issue-invoice').click();
    await expect(
      page.getByText(`صدرت الفاتورة عام ${new Date().getFullYear()}/`),
    ).toBeVisible({ timeout: 30_000 });

    const list = await read<{ items: LiveInvoice[] }>(
      'finance',
      `/invoices?customerId=${company.id}`,
    );
    invoiceId = list.items[0].id;
    const invoice = await invoiceOf(invoiceId);
    // Gross: the commission stands beside the total and is taken out of nothing.
    expect(Number(invoice.commissionAmount)).toBeGreaterThan(0);
    expect(Number(invoice.totalAmount)).toBeGreaterThanOrEqual(
      Number(invoice.premiumAmount),
    );
    const fils = (value: string) => Math.round(Number(value) * 1000);
    expect(
      invoice.instalments.reduce((sum, part) => sum + fils(part.amount), 0),
    ).toBe(fils(invoice.totalAmount));

    await page.goto(`/invoices/${invoiceId}`);
    await settleLive(page);
    await expect(page.getByTestId('invoice-record')).toContainText('عام ');
    await expect(page.getByTestId('invoice-instalments')).toBeVisible();
    await expect(page.getByTestId('invoice-record')).not.toContainText(
      invoiceId,
    );
  });

  test('items 5 · 7 · 8 — the first part is collected in dollars and in dinars, matched and sent whole to the company, each movement with its two sides', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'finance');
    await page.goto(`/invoices?customerId=${company.id}`);
    await settleLive(page);
    const open = page.locator(`[data-open-receipt="${invoiceId}"]`);
    const form = page.locator(`[data-collection-form="${invoiceId}"]`);

    // Tried wrong first: nothing typed.
    await open.click();
    await page.locator(`[data-record-receipt="${invoiceId}"]`).click();
    await expect(form.locator('[name="amount"]')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    await form.locator('[data-receipt-foreign]').click();
    await form.locator('[data-receipt-currency]').selectOption('USD');
    await form.locator('[name="amount"]').fill('100');
    await form.locator('[name="exchangeRate"]').fill('0.709');
    await form.locator('[name="rateDate"]').fill(day(-1));
    await form.locator('[name="rateSource"]').fill('سعر تجريبي للمشية');
    await form.locator('[name="receivedOn"]').fill(day(-1));
    await form.locator('[name="reference"]').fill(`M7-USD-${STAMP}`);
    await expect(form.locator('[data-receipt-in-dinars]')).toContainText(
      '70.900',
    );
    await shoot(page, 'receipt-in-dollars');
    await page.locator(`[data-record-receipt="${invoiceId}"]`).click();
    await expect(form).toBeHidden({ timeout: 30_000 });

    // The rest of the first part, in dinars.
    const left = (await invoiceOf(invoiceId)).instalments[0].outstandingAmount;
    await open.click();
    await form.locator('[name="amount"]').fill(left);
    await form.locator('[name="receivedOn"]').fill(day(-1));
    await form.locator('[name="reference"]').fill(`M7-JOD-${STAMP}`);
    await page.locator(`[data-record-receipt="${invoiceId}"]`).click();
    await expect(form).toBeHidden({ timeout: 30_000 });

    const reconcile = page.locator(
      `[data-reconcile="${invoiceId}"][data-instalment="1"]`,
    );
    const remit = page.locator(
      `[data-record-remittance="${invoiceId}"][data-instalment="1"]`,
    );
    await reconcile.click();
    await expect(remit).toBeVisible({ timeout: 30_000 });
    await remit.click();
    await expect
      .poll(async () => Number((await invoiceOf(invoiceId)).remittedAmount), {
        timeout: 30_000,
      })
      .toBeGreaterThan(0);

    const invoice = await invoiceOf(invoiceId);
    // The company is sent the whole premium of that part: the commission is taken out of nothing.
    expect(invoice.remittedAmount).toBe(invoice.instalments[0].premiumAmount);
    for (const movement of invoice.movements) {
      expect(movement.fromSide, movement.kind).toBeTruthy();
      expect(movement.toSide, movement.kind).toBeTruthy();
      expect(movement.fromSide).not.toBe(movement.toSide);
    }

    await page.goto(`/invoices/${invoiceId}`);
    await settleLive(page);
    const movements = page.getByTestId('invoice-movements');
    await expect(movements).toContainText('حساب الأمانة');
    await expect(movements.locator('[data-movement-rate]')).toContainText(
      '0.709',
    );
    await expect(movements).toContainText('سعر تجريبي للمشية');
    await expect(movements).not.toContainText('TRUST_ACCOUNT');
    await shoot(page, 'invoice-record');
  });

  test('item 4 — an invoice is cancelled with a reason and keeps its number; one with money on it is refused', async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const made = await send<LiveInvoice>('finance', '/invoices', {
      policyId: second.policyId,
      taxAmount: '0.000',
      feesAmount: '0.000',
      dueDate: day(5),
    });
    expect(made.totalAmount).toBe('1000.000');
    expect(
      (
        await ask('finance', `/invoices/${invoiceId}/cancellation`, {
          reason: 'محاولة إلغاء فاتورة عليها مال',
        })
      ).status,
    ).toBeGreaterThanOrEqual(400);

    await signInLive(page, 'finance');
    await page.goto(`/invoices/${made.id}`);
    await settleLive(page);
    await page.getByTestId('invoice-cancel-open').click();
    const panel = page.getByTestId('invoice-cancel-panel');
    await panel.getByTestId('invoice-cancel-submit').click();
    await expect(panel.getByTestId('invoice-cancel-reason')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    await panel
      .getByTestId('invoice-cancel-reason')
      .fill('صدرت على الوثيقة الخطأ');
    await panel.getByTestId('invoice-cancel-submit').click();
    await expect(page.getByTestId('invoice-cancelled')).toContainText(
      'صدرت على الوثيقة الخطأ',
      { timeout: 30_000 },
    );
    await expect(page.getByTestId('invoice-record')).toContainText(
      `${made.invoiceNumber!.year}/${made.invoiceNumber!.sequence}`,
    );
    await shoot(page, 'invoice-cancelled');
  });

  test('item 15 — the old policies are listed by what they lack', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await signInLive(page, 'manager');
    await page.goto('/policies');
    await settleLive(page);
    for (const gap of ['NO_EXPIRY', 'NO_PLACER']) {
      const answered = page.waitForResponse(
        (r) => r.url().includes(`gap=${gap}`) && r.request().method() === 'GET',
      );
      await page.getByTestId('policies-gap').selectOption(gap);
      expect((await answered).status(), gap).toBe(200);
    }
    await shoot(page, 'policies-without-an-end-date');
  });

  test('item 16 — an old debt from the office’s own books: past due, with its reason, beside the new business and never in it', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    interface Accounts {
      totals: { outstandingTotal: string };
      openingBalances?: { totals: { outstandingTotal: string } } | null;
    }
    const before = await read<Accounts>('finance', '/client-accounting');
    await signInLive(page, 'finance');
    await page.goto('/invoices');
    await settleLive(page);
    await page.getByTestId('opening-balance-new').click();
    const panel = page.getByTestId('opening-balance-panel');
    await panel.getByTestId('opening-balance-save').click();
    await expect(panel.getByTestId('opening-balance-amount')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    await pickCustomer(page, panel, company);
    await panel.getByTestId('opening-balance-amount').fill('212.500');
    await fillDate(panel, 'opening-balance-due', day(-60));
    await panel
      .getByTestId('opening-balance-old-reference')
      .fill(`2025-${STAMP}`);
    await panel
      .getByTestId('opening-balance-reason')
      .fill('رصيد من دفاتر المكتب قبل النظام');
    await shoot(page, 'opening-balance-form');
    await panel.getByTestId('opening-balance-save').click();
    await expect(panel).toBeHidden({ timeout: 30_000 });

    await page.goto(`/invoices?customerId=${company.id}`);
    await settleLive(page);
    await page.getByTestId('invoices-opening-only').click();
    await expect(page.locator('main')).toContainText('رصيد افتتاحي');
    await shoot(page, 'invoices-opening-balances');

    const after = await read<Accounts>('finance', '/client-accounting');
    expect(after.totals.outstandingTotal).toBe(before.totals.outstandingTotal);
    expect(
      Math.round(
        (Number(after.openingBalances?.totals.outstandingTotal ?? 0) -
          Number(before.openingBalances?.totals.outstandingTotal ?? 0)) *
          1000,
      ),
    ).toBe(212_500);
    await page.goto('/client-accounting');
    await settleLive(page);
    await expect(page.getByTestId('opening-balances')).toBeVisible();
    await shoot(page, 'client-accounting-with-opening-balances');
  });

  test('item 17 — no raw identifier on the deadlines board or the self-approval report', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await signInLive(page, 'compliance');
    for (const [path, name] of [
      ['/sla-dashboard', 'deadlines-with-record-names'],
      ['/internal-controls', 'self-approval-with-record-names'],
    ] as const) {
      await page.goto(path);
      await settleLive(page);
      const text = await page.locator('main').innerText();
      expect(text, path).not.toMatch(
        /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i,
      );
      await shoot(page, name);
    }
  });
});
