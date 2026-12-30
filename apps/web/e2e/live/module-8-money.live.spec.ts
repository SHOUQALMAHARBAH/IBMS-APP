import { expect, test, type Locator, type Page } from '@playwright/test';
import { pickCustomer } from '../support/broker-relations-live';
import { day } from '../support/claims-live';
import { expectNone } from '../support/anchored';
import { liveStackReason, signInLive } from '../support/live';
import { throughTheRail } from '../support/module-16-live';
import {
  addPaper,
  aNewCompany,
  ask,
  read,
  send,
  type LiveCompany,
  type PlacedPolicy,
} from '../support/module-7-live';
import {
  anOldDebt,
  aPolicyInForce,
  fils,
  invoiceOf,
  open,
  saved,
  shoot,
  theLawSays,
  trustAccount,
  type MoneyInvoice,
  refused,
} from '../support/module-8-live';
import { openDropdown } from '../support/pick';

/**
 * MODULE 8 — the money that is not the office's, from the customer's hand to the insurer's and back, on
 * the real api: one act per numbered item. ⛔ No request is intercepted. Serial: the later acts read the
 * bank's lines and the serial numbers of the papers the first ones wrote.
 */

// Digits only: see `module-12.live.spec.ts`.
const STAMP = String(Date.now()).slice(-9);
const LATE = `مؤسسة الذمم ${STAMP} للمقاولات`;

let company: LiveCompany;
let late: LiveCompany;
let first: PlacedPolicy;
let second: PlacedPolicy;
let invoiceId = '';
let secondInvoice: MoneyInvoice;

/** Finds the rows of a money list by the customer's name, typed in its own search box. */
async function find(page: Page, list: string, name: string): Promise<Locator> {
  await page.getByTestId(`${list}-search-box`).fill(name);
  await page.getByTestId(`${list}-search-submit`).click();
  const board = page.getByTestId(list);
  await expect(board).toContainText(name, { timeout: 20_000 });
  return board;
}

/** Money for one instalment: received by transfer on a day of its own, and matched. */
async function collected(id: string, part: number, on: string): Promise<void> {
  const instalment = (await invoiceOf(id)).instalments[part - 1];
  await send('finance', `/invoices/${id}/receipt`, {
    instalmentId: instalment.id,
    amount: instalment.outstandingAmount,
    method: 'bank_transfer',
    reference: `M8-IN-${STAMP}-${id.slice(0, 4)}-${part}`,
    receivedAt: on,
  });
  await send('finance', `/invoices/${id}/reconcile`, {
    instalmentId: instalment.id,
  });
}

test.describe('live — module 8: collecting, sending on and the trust account', () => {
  // The employee's browser is in Jordan; a UTC one would call «today» yesterday after midnight.
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async () => {
    test.setTimeout(600_000);
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
    await theLawSays('REMITTANCE_TO_INSURER', 7);
    await theLawSays('CLAIM_MONEY_TO_CUSTOMER', 3);
    company = await aNewCompany(`شركة الأمانة ${STAMP} للتجارة`);
    late = await aNewCompany(LATE);
    first = await aPolicyInForce(company, 'المستودع الأول', '1000.000');
    second = await aPolicyInForce(company, 'المستودع الثاني', '900.000');
  });

  test('left 1 · items 3 · 4 — an invoice of 1,000 with tax 160 and fees 20 in three parts, and a receipt that asks for what its means needs', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'finance');
    await throughTheRail(page, '/invoices');
    await page.getByTestId('invoice-new').click();
    const policies = await openDropdown(
      page.getByTestId('invoice-issue-policy'),
    );
    await policies.locator(`[data-pick-option="${first.policyId}"]`).click();
    const form = page.locator('form').filter({
      has: page.getByTestId('finance-issue-invoice'),
    });
    await expect(form).toContainText('كما هو مكتوب في فاتورة شركة التأمين');
    await form.locator('#tax-amount, input').first().fill('160.000');
    await form.locator('input[inputmode="decimal"]').nth(1).fill('20.000');
    await form.locator('[data-instalment-count]').selectOption('3');
    await form
      .locator('[data-instalment-schedule] input[type="date"]')
      .first()
      .fill(day(3));
    await shoot(page, 'invoice-with-tax-and-fees');
    await page.getByTestId('finance-issue-invoice').click();
    await expect(page.getByTestId('invoice-act-toast')).toContainText(
      'صدرت الفاتورة',
      { timeout: 30_000 },
    );
    const list = await read<{ items: MoneyInvoice[] }>(
      'finance',
      `/invoices?customerId=${company.id}`,
    );
    invoiceId = list.items[0].id;
    const invoice = await invoiceOf(invoiceId);
    expect(invoice.totalAmount).toBe('1180.000');
    expect(
      invoice.instalments.reduce((sum, n) => sum + fils(n.amount), 0),
    ).toBe(1_180_000);

    // The receipt: the means chooses which boxes stand.
    await open(page, `/invoices/${invoiceId}`);
    const receipt = page.locator(`[data-collection-form="${invoiceId}"]`);
    await receipt.getByTestId('receipt-means').selectOption('cash');
    await expectNone(
      receipt.getByTestId('receipt-means-reference'),
      receipt.getByTestId('receipt-means'),
    );
    await receipt.getByTestId('receipt-means').selectOption('wallet');
    await expect(receipt.getByTestId('receipt-means-party')).toBeVisible();
    await receipt.getByTestId('receipt-means').selectOption('bank_transfer');
    await page.locator(`[data-record-receipt="${invoiceId}"]`).click();
    await refused(page, receipt.getByTestId('receipt-means-reference'));
    await receipt
      .locator('[name="amount"]')
      .fill(invoice.instalments[0].amount);
    await receipt
      .getByTestId('receipt-means-reference')
      .fill(`M8-IN-${STAMP}-first`);
    await receipt.locator('[name="receivedOn"]').fill(day(-3));
    await shoot(page, 'receipt-by-its-means');
    await page.locator(`[data-record-receipt="${invoiceId}"]`).click();
    await expect
      .poll(async () => (await invoiceOf(invoiceId)).collectedAmount, {
        timeout: 30_000,
      })
      .toBe(invoice.instalments[0].amount);
    await trustAccount();
  });

  test('left 1 · 2 · items 7 · 8 — three parts collected on three days have three last days, and one transfer carries them whole to the insurer', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const before = await trustAccount();
    const invoice = await invoiceOf(invoiceId);
    await send('finance', `/invoices/${invoiceId}/reconcile`, {
      instalmentId: invoice.instalments[0].id,
    });
    await collected(invoiceId, 2, day(-2));
    await collected(invoiceId, 3, day(-1));

    await signInLive(page, 'finance');
    await throughTheRail(page, '/insurer-transfers');
    const rows = page.locator(
      invoice.instalments
        .map((n) => `[data-instalment-to-remit="${n.id}"]`)
        .join(', '),
    );
    await expect(rows).toHaveCount(3, { timeout: 30_000 });
    for (const [i, part] of invoice.instalments.entries()) {
      const row = page.locator(`[data-instalment-to-remit="${part.id}"]`);
      await expect(
        row.locator('[data-remit-by]'),
        `part ${i + 1}`,
      ).toBeVisible();
      await row.getByRole('checkbox').check();
    }
    await shoot(page, 'insurer-transfers');
    await page.locator(`[data-record-transfer="${first.insurerId}"]`).click();
    const panel = page.getByTestId('insurer-transfer-panel');
    const send1 = panel.getByTestId('record-insurer-transfer');

    // Tried wrong: no reference, a day still to come, a day before the money was collected.
    const reference = panel.getByTestId('transfer-means-reference');
    await send1.click();
    await refused(page, reference);
    await reference.fill(`M8-OUT-${STAMP}`);
    const on = panel.locator('[name="transferredOn"]').first();
    for (const wrong of [day(1), day(-2)]) {
      await on.fill(wrong);
      await send1.click();
      await refused(page, on);
    }
    await on.fill(day(0));
    await shoot(page, 'insurer-transfer-form');
    await saved(page, 'insurer-transfer-panel', 'record-insurer-transfer');
    await expect(page.getByTestId('insurer-transfer-toast')).toContainText(
      '1,180.000',
    );

    const sent = await invoiceOf(invoiceId);
    expect(sent.collectedAmount).toBe('1180.000');
    expect(sent.remittedAmount).toBe('1180.000');
    expect(sent.status).toBe('REMITTED');
    expect(sent.instalments.every((n) => n.insurerShare.left === '0.000')).toBe(
      true,
    );
    // The commission stands on the premium alone.
    expect(sent.premiumAmount).toBe('1000.000');
    // What came in for this policy since the first part went out again to the fils.
    const after = await trustAccount();
    expect(fils(after.trustBalance)).toBe(
      fils(before.trustBalance) - fils(invoice.instalments[0].amount),
    );
  });

  test('item 1 — the trust account: what is held for everybody comes to its balance, and money of another purpose is declared', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const before = await trustAccount();
    await signInLive(page, 'finance');
    await throughTheRail(page, '/trust-account');
    await expect(page.locator('[data-trust-balance]')).toHaveAttribute(
      'data-trust-balance',
      before.trustBalance,
    );
    // The account's number: its last four, and never the whole of it.
    await expect(page.locator('main')).not.toContainText('JO00DEMO');
    await shoot(page, 'trust-account');
    await open(page, '/trust-account?tab=ledger');
    await expect(page.getByTestId('trust-ledger')).toBeVisible();
    await page.locator('[data-open-party]').first().click();
    await expect(page.getByTestId('party-ledger')).toBeVisible();
    await shoot(page, 'one-party-in-the-ledger');

    await open(page, '/trust-account?tab=papers');
    await expect(page.locator('[data-whole="false"]')).toBeHidden();
    // Every paper says what it is for: a word the screen does not know would be an empty cell.
    await expect(
      page.locator('[data-voucher]').first().locator('td').nth(1),
    ).not.toBeEmpty();
    await shoot(page, 'numbered-vouchers');
    await page.getByTestId('other-movement-open').click();
    const panel = page.getByTestId('other-movement-panel');
    await panel.getByTestId('other-movement-way').selectOption('in');
    await panel.getByTestId('other-movement-series').selectOption('GENERAL');
    await panel.getByTestId('other-movement-amount').fill('15.000');
    await panel.getByTestId('other-means-reference').fill(`M8-OTHER-${STAMP}`);
    await panel.getByTestId('other-movement-submit').click();
    await refused(page, panel.getByTestId('other-movement-reason'));
    await panel
      .getByTestId('other-movement-reason')
      .fill('حوالة وصلت إلى الحساب بالخطأ وستُعاد إلى صاحبها');
    await shoot(page, 'money-of-another-purpose');
    await saved(page, 'other-movement-panel', 'other-movement-submit');
    const after = await trustAccount();
    expect(fils(after.trustBalance) - fils(before.trustBalance)).toBe(15_000);
  });

  test('item 2 — paid by the customer straight to the insurer: a fact with its paper, no movement in the trust account', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    secondInvoice = await send<MoneyInvoice>('finance', '/invoices', {
      policyId: second.policyId,
      taxAmount: '0.000',
      feesAmount: '0.000',
      instalments: [
        { amount: '300.000', dueDate: day(1) },
        { amount: '300.000', dueDate: day(31) },
        { amount: '300.000', dueDate: day(61) },
      ],
    });
    const before = await trustAccount();
    await signInLive(page, 'finance');
    await open(page, `/invoices/${secondInvoice.id}`);
    await page.locator('[data-paid-direct="1"]').click();
    const panel = page.getByTestId('direct-payment-panel');
    await panel.getByTestId('direct-payment-reference').fill(`INS-${STAMP}`);
    await shoot(page, 'paid-straight-to-the-insurer');
    await saved(page, 'direct-payment-panel', 'direct-payment-submit');
    const after = await trustAccount();
    expect(after.trustBalance).toBe(before.trustBalance);
    const invoice = await invoiceOf(secondInvoice.id);
    expect(invoice.instalments[0].outstandingAmount).toBe('0.000');
    expect(invoice.collectedAmount, 'nothing reached the office').toBe('0.000');
  });

  test('item 9 — an unpaid premium: the insurer is told, with the day and the paper', async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const debt = await anOldDebt(late, '47.250', first.insurerId);
    const id = debt.instalments[0].id;
    await signInLive(page, 'finance');
    await throughTheRail(page, '/unpaid-premiums');
    await find(page, 'unpaid-premiums', LATE);
    await page.locator(`[data-tell-insurer="${id}"]`).click();
    const tell = page.getByTestId('unpaid-act-panel');
    // Without the paper sent to the company nothing is recorded.
    await tell.getByTestId('tell-insurer-submit').click();
    await expect(tell.locator('[aria-invalid="true"]').first()).toBeVisible();
    await addPaper(tell, 'tell-insurer-paper');
    await shoot(page, 'the-insurer-was-told');
    await saved(page, 'unpaid-act-panel', 'tell-insurer-submit');
    await expect(
      page.locator(`[data-unpaid="${id}"] [data-insurer-told]`),
    ).toBeVisible();
  });

  test('item 3 — the office switches off a means it does not use, and the receipt no longer offers it', async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const means = (id: string) => page.locator(`[data-means="${id}"]`);
    await signInLive(page, 'finance');
    await throughTheRail(page, '/settings/money');
    await means('financing').getByRole('button').click();
    await expect(means('financing')).toHaveAttribute('data-on', 'false');
    try {
      await shoot(page, 'means-of-payment');
      await open(page, `/invoices/${secondInvoice.id}`);
      const box = page.getByTestId('receipt-means');
      await expect(box.locator('option[value="cash"]')).toBeAttached();
      await expectNone(
        box.locator('option[value="financing"]'),
        page.locator(`[data-collection-form="${secondInvoice.id}"]`),
      );
    } finally {
      await send(
        'finance',
        '/money-settings/payment-means/financing',
        { on: true },
        'put',
      );
    }
    await open(page, '/settings/money');
    await expect(means('financing')).toHaveAttribute('data-on', 'true');
  });

  test('items 5 · 6 — a cheque is no money until the bank collects it, and one that comes back reopens the debt', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const number = STAMP.slice(-6);
    const part = secondInvoice.instalments[1];
    const before = await trustAccount();
    await signInLive(page, 'finance');
    await throughTheRail(page, '/cheques');
    await page.getByTestId('cheque-record-in').click();
    const panel = page.getByTestId('cheque-panel');
    await panel.getByTestId('cheque-submit').click();
    await refused(page, panel.getByTestId('cheque-number'));
    await pickCustomer(page, panel, company);
    await panel.getByTestId('cheque-instalment').selectOption(part.id);
    await panel.getByTestId('cheque-number').fill(number);
    await panel.getByTestId('cheque-bank').fill('بنك تجريبي');
    await panel.getByTestId('cheque-amount').fill('300.000');
    await panel.locator('[name="dueDate"]').first().fill(day(0));
    await panel.getByTestId('cheque-holder').fill(company.legalName);
    await addPaper(panel, 'cheque-picture');
    await shoot(page, 'cheque-form');
    await saved(page, 'cheque-panel', 'cheque-submit');

    const waiting = await invoiceOf(secondInvoice.id);
    expect(waiting.instalments[1].outstandingAmount).toBe('300.000');
    expect(waiting.instalments[1].chequesWaiting).toHaveLength(1);
    expect((await trustAccount()).trustBalance).toBe(before.trustBalance);
    const { items } = await read<{ items: { kind: string }[] }>(
      'finance',
      '/notifications',
    );
    expect(items.map((n) => n.kind)).toContain('cheque_due');

    const card = page.locator(`[data-cheque="${number}"]`);
    const step = async (to: string, reason?: string) => {
      await card.locator(`[data-cheque-step="${to}"]`).click();
      if (reason) await page.getByTestId('cheque-return-reason').fill(reason);
      await saved(page, 'cheque-step-panel', 'cheque-step-submit');
    };
    await open(page, '/cheques?state=due');
    await shoot(page, 'cheques-due');
    await step('DEPOSITED');
    await open(page, '/cheques?state=waiting');
    await step('RETURNED', 'لا رصيد كافياً (تجريبي)');
    expect(
      (await invoiceOf(secondInvoice.id)).instalments[1].outstandingAmount,
    ).toBe('300.000');
    await open(page, '/cheques?state=returned');
    await shoot(page, 'cheques-returned');
    await step('COLLECTED');
    const paid = await invoiceOf(secondInvoice.id);
    expect(paid.instalments[1].outstandingAmount).toBe('0.000');
    expect(
      fils((await trustAccount()).trustBalance) - fils(before.trustBalance),
    ).toBe(300_000);
  });

  test('item 10 — a premium the customer did not pay is carried by the office only through the declared window, the lawful way first', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const debt = await anOldDebt(late, '64.000');
    const id = debt.instalments[0].id;
    await signInLive(page, 'finance');
    await throughTheRail(page, '/unpaid-premiums');
    await find(page, 'unpaid-premiums', LATE);
    await page.locator(`[data-carry="${id}"]`).click();
    const panel = page.getByTestId('unpaid-act-panel');
    const lawful = await panel.locator('[data-lawful-way]').boundingBox();
    const article = await panel
      .locator('[data-declaration-article]')
      .boundingBox();
    expect(lawful!.y).toBeLessThan(article!.y);
    await panel.getByTestId('carry-way').selectOption('OFFICE_DEBT');
    await panel.getByTestId('carry-submit').click();
    await refused(page, panel.getByTestId('money-declaration-reason'));
    await panel
      .getByTestId('money-declaration-reason')
      .fill('اتفق المكتب مع الشركة على تحمّل القسط (تجريبي)');
    await panel.getByTestId('money-declaration-acknowledged').check();
    await shoot(page, 'declared-unpaid-premium');
    await saved(page, 'unpaid-act-panel', 'carry-submit');
    await expect(
      page.locator(`[data-unpaid="${id}"] [data-carried="OFFICE_DEBT"]`),
    ).toBeVisible();
    // The customer still owes it.
    expect((await invoiceOf(debt.id)).instalments[0].outstandingAmount).toBe(
      '64.000',
    );
  });

  test('item 10 — a premium of a barred kind is collected only through the declared window', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const name = `نوع تجريبي ${STAMP}`;
    const kinds = await read<{
      choices: { id: string; nameEn: string }[];
    }>('finance', '/money-settings/barred-kinds');
    const line = kinds.choices.find((c) => c.nameEn === 'Property All Risks');
    await signInLive(page, 'finance');
    await open(page, '/settings/money');
    await page.getByRole('tab').nth(1).click();
    await expect(page.getByTestId('barred-kinds')).toBeVisible();
    await shoot(page, 'barred-kinds');
    await page.getByTestId('barred-kind-add').click();
    const panel = page.getByTestId('barred-kind-panel');
    await panel.getByTestId('barred-kind-name').fill(name);
    await panel.getByTestId(`barred-line-${line?.id}`).check();
    await saved(page, 'barred-kind-panel', 'barred-kind-submit');
    try {
      await open(page, `/invoices/${secondInvoice.id}`);
      const receipt = page.locator(
        `[data-collection-form="${secondInvoice.id}"]`,
      );
      await receipt.locator('[name="amount"]').fill('300.000');
      await receipt
        .getByTestId('receipt-means-reference')
        .fill(`M8-BARRED-${STAMP}`);
      const record = page.locator(
        `[data-record-receipt="${secondInvoice.id}"]`,
      );
      await record.click();
      const declared = receipt.locator('[data-money-declaration]');
      await expect(declared).toBeVisible({ timeout: 30_000 });
      await expect(declared.getByTestId('lawful-direct')).toBeVisible();
      expect(
        (await invoiceOf(secondInvoice.id)).instalments[2].outstandingAmount,
      ).toBe('300.000');
      await declared
        .getByTestId('money-declaration-reason')
        .fill('طلب العميل كتابةً أن يدفع للمكتب (تجريبي)');
      await declared.getByTestId('money-declaration-acknowledged').check();
      await shoot(page, 'declared-barred-premium');
      await record.click();
      await expect
        .poll(
          async () =>
            (await invoiceOf(secondInvoice.id)).instalments[2]
              .outstandingAmount,
          { timeout: 30_000 },
        )
        .toBe('0.000');
    } finally {
      // Out of force again: every other act collects property premiums.
      await open(page, '/settings/money');
      await page.getByRole('tab').nth(1).click();
      await page
        .locator('[data-barred-kind]')
        .filter({ hasText: name })
        .locator('[data-barred-kind-edit]')
        .click();
      await panel.getByTestId('barred-kind-in-force').uncheck();
      await saved(page, 'barred-kind-panel', 'barred-kind-submit');
    }
  });

  test('item 11 — a refund: the insurer’s credit, then the money paid out by finance on its own screen', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const asked = await send<{ id: string }>(
      'placement',
      `/policies/${first.policyId}/endorsements`,
      {
        type: 'NEGATIVE',
        changeType: 'remove_vehicle',
        premiumAmount: '50.000',
        effectiveFrom: day(-1),
        mandateReason: 'وقّع العميل الطلب ورقياً (تجريبي)',
      },
    );
    const at = `/endorsements/${asked.id}`;
    await send('placement', `${at}/advance`, {});
    await send('placement', `${at}/advance`, {});
    const figured = await send<{ refund: { id: string } }>(
      'placement',
      `${at}/calculate-adjustment`,
      {},
    );
    await send('placement', `${at}/apply`, {
      screeningWarningReason: 'القوائم غير محدَّثة على جهاز المشية',
    });
    const id = figured.refund.id;
    const before = await trustAccount();

    await signInLive(page, 'finance');
    await throughTheRail(page, '/refunds');
    await find(page, 'refunds', company.legalName);
    await shoot(page, 'refunds');
    await page.locator(`[data-refund-credit="${id}"]`).click();
    const panel = page.getByTestId('refund-panel');
    await panel.getByTestId('refund-credit-premium').fill('50.000');
    await panel.getByTestId('refund-credit-tax').fill('8.000');
    await panel.getByTestId('refund-credit-fees').fill('0.000');
    await panel
      .getByTestId('refund-credit-means-reference')
      .fill(`M8-CREDIT-${STAMP}`);
    await shoot(page, 'refund-the-insurers-credit');
    await saved(page, 'refund-panel', 'refund-credit-submit');
    expect(
      fils((await trustAccount()).trustBalance) - fils(before.trustBalance),
    ).toBe(58_000);

    await page.locator(`[data-refund-pay="${id}"]`).click();
    await panel
      .getByTestId('refund-pay-means-reference')
      .fill(`M8-REFUND-${STAMP}`);
    await shoot(page, 'refund-paid-out');
    await panel.getByTestId('refund-pay-submit').click();
    const screening = page.getByTestId('screening-warning-reason');
    await expect
      .poll(
        async () => (await screening.isVisible()) || !(await panel.isVisible()),
        {
          timeout: 30_000,
        },
      )
      .toBe(true);
    if (await screening.isVisible()) {
      await screening.fill('القوائم غير محدَّثة على جهاز المشية');
      await page.getByTestId('screening-warning-continue').click();
    }
    await expect(panel).toBeHidden({ timeout: 30_000 });
    expect((await trustAccount()).trustBalance).toBe(before.trustBalance);
  });

  test('item 12 — claim money comes in under the customer’s name and is handed over with the proof he signed', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const decided = async (moneyThroughOffice: boolean) => {
      const claim = await send<{ id: string }>('claims', '/claims', {
        policyId: first.policyId,
        lossDate: day(-5),
        causeOfLoss: 'ضرر ماء في المستودع (تجريبي)',
        lossLocation: 'عمّان',
        estimatedLoss: '750.000',
      });
      const at = `/claims/${claim.id}`;
      await send('claims', `${at}/sent`, {
        sentOn: day(-4),
        insurerClaimReference: `CLM-${STAMP}`,
        mandateReason: 'وقّع العميل التفويض ورقياً (تجريبي)',
      });
      await send('claims', `${at}/papers-complete`, { completeOn: day(-3) });
      await send('claims', `${at}/company-decisions`, {
        decision: 'APPROVED',
        decidedOn: day(-1),
        approvedAmount: '700.000',
        moneyThroughOffice,
      });
      return claim.id;
    };
    const through = await decided(true);
    const straight = await decided(false);
    const before = await trustAccount();

    await signInLive(page, 'finance');
    await open(page, '/refunds?tab=claims&state=expected');
    await find(page, 'claim-money', company.legalName);
    await page.locator(`[data-claim-money-direct="${straight}"]`).click();
    const panel = page.getByTestId('claim-money-panel');
    await saved(page, 'claim-money-panel', 'claim-money-submit');
    expect((await trustAccount()).trustBalance).toBe(before.trustBalance);

    await page.locator(`[data-claim-money-receive="${through}"]`).click();
    await panel
      .getByTestId('claim-money-means-reference')
      .fill(`M8-CLAIM-${STAMP}`);
    const mandate = panel.locator('[name="mandateReason"]');
    if (await mandate.isVisible())
      await mandate.fill('وقّع تفويض القبض ورقياً وسيُرفَع (تجريبي)');
    await shoot(page, 'claim-money-received');
    await saved(page, 'claim-money-panel', 'claim-money-submit');
    expect(
      fils((await trustAccount()).trustBalance) - fils(before.trustBalance),
    ).toBe(700_000);

    await open(page, '/refunds?tab=claims&state=held');
    await find(page, 'claim-money', company.legalName);
    await shoot(page, 'claim-money-held');
    await page.locator(`[data-claim-money-hand-over="${through}"]`).click();
    await panel
      .getByTestId('hand-over-means-reference')
      .fill(`M8-HANDED-${STAMP}`);
    // Without the paper he signed nothing is handed over.
    await panel.getByTestId('claim-money-submit').click();
    await expect(panel.locator('[aria-invalid="true"]').first()).toBeVisible();
    await addPaper(panel, 'claim-money-proof-paper');
    await saved(page, 'claim-money-panel', 'claim-money-submit');
    expect((await trustAccount()).trustBalance).toBe(before.trustBalance);
  });

  test('items 13 · 14 — the bank’s statement is read and matched, what differs waits for a person, and nothing is written off in silence', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const loose = `M8-LOOSE-${STAMP}`;
    // One day the bank's saved statements do not cover: today, or the day before the first of them.
    const kept = await read<{ periodFrom: string; periodTo: string }[]>(
      'finance',
      '/trust-account/statements',
    );
    const today = day(0);
    const firstKept = kept.map((k) => k.periodFrom.slice(0, 10)).sort()[0];
    const booked = kept.some((k) => k.periodTo.slice(0, 10) >= today)
      ? new Date(Date.parse(firstKept) - 86_400_000).toISOString().slice(0, 10)
      : today;
    const lines = [
      [booked, `M8-IN-${STAMP}-first`, '393.333'],
      [booked, loose, '12.345'],
    ];
    const invoice = await invoiceOf(invoiceId);
    lines[0][2] = invoice.instalments[0].amount;
    const csv = [
      'التاريخ,البيان,المرجع,مدين,دائن',
      ...lines.map(
        ([on, ref, amount]) => `${on},حوالة واردة,${ref},,${amount}`,
      ),
    ].join('\n');
    const total = lines.reduce((sum, l) => sum + fils(l[2]), 0) / 1000;

    await signInLive(page, 'finance');
    await open(page, '/trust-account?tab=statements');
    await page.getByTestId('statement-upload-open').click();
    const panel = page.getByTestId('statement-upload-panel');
    await panel.getByTestId('statement-file').setInputFiles({
      name: `bank-${STAMP}.csv`,
      mimeType: 'text/csv',
      buffer: Buffer.from(csv, 'utf8'),
    });
    await expect(panel.getByTestId('statement-read')).toContainText(
      'السطور المقروءة: 2،',
      { timeout: 30_000 },
    );
    await panel.getByTestId('statement-openingBalance').fill('0.000');
    // The two balances must come to the lines.
    await panel.getByTestId('statement-closingBalance').fill('1.000');
    await panel.getByTestId('statement-submit').click();
    await expect(panel.locator('[role="alert"]').first()).toBeVisible({
      timeout: 30_000,
    });
    await panel.getByTestId('statement-closingBalance').fill(total.toFixed(3));
    await shoot(page, 'bank-statement-form');
    await saved(page, 'statement-upload-panel', 'statement-submit');
    await shoot(page, 'bank-statements');
    await page
      .getByTestId('trust-statements')
      .getByRole('link')
      .first()
      .click();
    const record = page.getByTestId('statement-record');
    await expect(record).toBeVisible({ timeout: 30_000 });
    await shoot(page, 'bank-statement-record');

    const open1 = await read<{
      items: { id: string; bankReference: string | null }[];
    }>('finance', '/money-differences?state=open&pageSize=100');
    const mine = open1.items.find((d) => d.bankReference === loose);
    expect(mine, 'the line nobody knows is an open difference').toBeDefined();
    expect(
      (await ask('finance', `/money-differences/${mine?.id}/closing`, {}))
        .status,
      'a silent closing',
    ).toBe(400);
    await open(page, '/trust-account?tab=differences');
    await shoot(page, 'money-differences');
    await page.locator(`[data-close-difference="${mine?.id}"]`).click();
    await page.getByTestId('difference-close-submit').click();
    await refused(page, page.getByTestId('difference-reason'));
    await page
      .getByTestId('difference-reason')
      .fill('حوالة خاطئة أعادها البنك إلى صاحبها (تجريبي)');
    await shoot(page, 'close-a-difference');
    await saved(page, 'difference-close-panel', 'difference-close-submit');
  });

  test('item 15 — a debt nobody will collect takes a reason and a second person, is never counted as collected, and money that comes later is still received', async ({
    page,
    browser,
  }) => {
    test.setTimeout(300_000);
    const debt = await anOldDebt(late, '83.500');
    const id = debt.instalments[0].id;
    await signInLive(page, 'finance');
    await throughTheRail(page, '/unpaid-premiums');
    await find(page, 'unpaid-premiums', LATE);
    await page.locator(`[data-ask-closure="${id}"]`).click();
    await page.getByTestId('close-debt-submit').click();
    await refused(page, page.getByTestId('close-debt-reason'));
    await page
      .getByTestId('close-debt-reason')
      .fill('توقّف نشاط العميل ولا عنوان له (تجريبي)');
    await shoot(page, 'ask-to-close-a-debt');
    await saved(page, 'unpaid-act-panel', 'close-debt-submit');

    // Another person answers it: finance holds no code for that.
    const second2 = await browser.newContext({ timezoneId: 'Asia/Amman' });
    const manager = await second2.newPage();
    try {
      await signInLive(manager, 'manager');
      await throughTheRail(manager, '/unpaid-premiums');
      await open(manager, '/unpaid-premiums?state=waiting');
      await find(manager, 'unpaid-premiums', LATE);
      await shoot(manager, 'debts-waiting-to-be-closed');
      await manager
        .locator(`[data-unpaid="${id}"] [data-closure-approve]`)
        .click();
      await saved(manager, 'unpaid-act-panel', 'closure-decide-submit');
      await open(manager, '/financial-report');
      await expect(
        manager.locator('[data-closed-uncollected-line]').first(),
      ).toContainText('دين أُقفل بلا تحصيل');
      await shoot(manager, 'financial-report-with-closed-debts');
    } finally {
      await second2.close();
    }
    const closed = await invoiceOf(debt.id);
    expect(closed.collectedAmount).toBe('0.000');
    expect(closed.instalments[0].closedUncollectedAt).not.toBeNull();

    // Money that comes later is a receipt against it.
    await open(page, `/invoices/${debt.id}`);
    await send('finance', `/invoices/${debt.id}/receipt`, {
      instalmentId: id,
      amount: '20.000',
      method: 'cash',
    });
    expect((await invoiceOf(debt.id)).collectedAmount).toBe('20.000');
    await trustAccount();
  });

  test('item 16 — the nine records count the serial numbers and the bank’s statements', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await signInLive(page, 'manager');
    await throughTheRail(page, '/office-records');
    const nine = page.getByTestId('nine-records');
    await expect(nine).toBeVisible({ timeout: 30_000 });
    for (const part of ['VOUCHER', 'BANK_STATEMENT']) {
      await expect(
        nine.locator(`[data-part="${part}"]`).first(),
        part,
      ).toContainText(/[1-9]/);
    }
    await expect(nine).not.toContainText('لا مكان لكشوفات البنك');
    await shoot(page, 'nine-records');
  });

  test('the finance home shows what the money waits for, each row opening its own list', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await signInLive(page, 'finance');
    await open(page, '/');
    await expect(
      page.locator('[data-queue-row="bell-money_difference_open"]'),
    ).toBeVisible({ timeout: 30_000 });
    await shoot(page, 'finance-home');
    await page.locator('[data-queue-act="bell-money_difference_open"]').click();
    await expect(page).toHaveURL(/trust-account\?tab=differences/);
    await expect(page.locator('[data-difference]').first()).toBeVisible();
  });

  test('who holds none of the codes finds no door in the menu and is told which is missing', async ({
    page,
  }) => {
    test.setTimeout(150_000);
    await signInLive(page, 'sales');
    const rail = page.locator('[data-app-rail]');
    for (const [path, refused] of [
      ['/trust-account', 'trust-account-refused'],
      ['/cheques', 'cheques-refused'],
      ['/unpaid-premiums', 'unpaid-premiums-refused'],
      ['/refunds', 'refunds-refused'],
      ['/settings/money', 'money-settings-refused'],
    ] as const) {
      await expectNone(rail.locator(`a[href="${path}"]`), rail);
      await open(page, path);
      await expect(page.getByTestId(refused), path).toBeVisible();
    }
  });
});
