import { expect, test, type Page } from '@playwright/test';
import { expectNone } from '../support/anchored';
import { day } from '../support/claims-live';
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
  WITH_NO_RATE_YET,
} from '../support/module-7-live';
import {
  fils,
  invoiceOf,
  open,
  refused,
  saved,
  theLawSays,
} from '../support/module-8-live';
import {
  anInsurer,
  aPolicyOf,
  GROUP_LIFE,
  holdsAmount,
  invoiced,
  movementsOf,
  paid,
  prepareSettlement,
  settlementOf,
  shoot,
  total,
  type LiveInsurer,
} from '../support/module-9-live';
import { openDropdown } from '../support/pick';

/**
 * MODULE 9 — the commission as the insurer's debt, from a policy with no rate to money received and an
 * invoice recorded, on the real api: one act per numbered item. ⛔ No request is intercepted. Serial: the
 * settlement gathers what the acts before it earned.
 */

// Digits only: see `module-12.live.spec.ts`.
const STAMP = String(Date.now()).slice(-9);

let company: LiveCompany;
let insurer: LiveInsurer;
let whole: LiveInsurer;
let old: PlacedPolicy;
let inParts: PlacedPolicy;
let oldInvoice = '';
let partsInvoice = '';
let wholeInvoice = '';
let settlementId = '';

/** The form of a new rate: chosen by company and line, and dated. */
async function recordRate(
  page: Page,
  rate: string,
  from: string,
  picture?: string,
): Promise<void> {
  const form = page.getByTestId('commission-rate-form');
  await form.locator('[name="insurerId"]').selectOption(insurer.id);
  await form
    .locator('[name="insuranceLine"]')
    .selectOption('PROPERTY_ALL_RISKS');
  await form.locator('[name="ratePercent"]').fill(rate);
  await form.locator('[name="vatRatePercent"]').fill('16');
  await form.locator('input[name="effectiveFrom"]').fill(from);
  if (picture) await shoot(page, picture);
  await form.locator('button[type="submit"]').click();
  await expect(form).toBeHidden({ timeout: 30_000 });
}
const waits = async (policyId: string) =>
  (
    await read<{ items: { policy: { id: string } }[] }>(
      'manager',
      '/commission/awaiting-rate?pageSize=200',
    )
  ).items.some((w) => w.policy.id === policyId);

test.describe('live — module 9: the commission, its ledger and its statements', () => {
  // The employee's browser is in Jordan; a UTC one would call «today» yesterday after midnight.
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async () => {
    test.setTimeout(600_000);
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
    await theLawSays('COMMISSION_FROM_INSURER', 7);
    insurer = await anInsurer(
      `${WITH_NO_RATE_YET} one ${STAMP}`,
      `شركة العمولة الأولى ${STAMP} للتأمين`,
    );
    whole = await anInsurer(
      `${WITH_NO_RATE_YET} two ${STAMP}`,
      `شركة العمولة الثانية ${STAMP} للتأمين`,
    );
    company = await aNewCompany(`شركة العمولة ${STAMP} للتجارة`);
    old = await aPolicyOf(company, insurer, 'المستودع القديم', day(-70));
  });

  test('items 11 · 13 — an invoice goes out with no rate recorded; finance reads «غير مسجّلة», the policy waits on a list, and the rate recorded from it computes the commission', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    await signInLive(page, 'finance');
    await throughTheRail(page, '/invoices');
    await page.getByTestId('invoice-new').click();
    const policies = await openDropdown(
      page.getByTestId('invoice-issue-policy'),
    );
    await policies.locator(`[data-pick-option="${old.policyId}"]`).click();
    const form = page.locator('form').filter({
      has: page.getByTestId('finance-issue-invoice'),
    });
    await form.locator('#tax-amount, input').first().fill('160.000');
    await form.locator('input[inputmode="decimal"]').nth(1).fill('20.000');
    const due = form.locator('input[type="date"]').first();
    await due.fill(day(5));
    await page.getByTestId('finance-issue-invoice').click();
    await expect(page.getByTestId('invoice-act-toast')).toContainText(
      'صدرت الفاتورة',
      { timeout: 30_000 },
    );
    const { items } = await read<{ items: { id: string }[] }>(
      'finance',
      `/invoices?customerId=${company.id}`,
    );
    oldInvoice = items[0].id;
    await open(page, `/invoices/${oldInvoice}`);
    await expect(
      page.getByTestId('invoice-commission-unrecorded'),
    ).toContainText('غير مسجّلة');
    await shoot(page, 'invoice-with-no-rate');
    expect((await invoiceOf(oldInvoice)).totalAmount).toBe('1180.000');

    // Whoever writes the rates finds it on its list, and writes the rate from there.
    await signInLive(page, 'manager');
    await throughTheRail(page, '/commission');
    await page.locator('[role="tab"][data-tab="waiting"]').click();
    const row = page.locator(`[data-awaiting-rate="${old.policyId}"]`);
    await expect(row).toContainText('غير مسجّلة');
    await shoot(page, 'policies-with-no-rate');
    await page.getByTestId('awaiting-rate-record').click();
    const rate = page.getByTestId('commission-rate-form');
    await rate.locator('button[type="submit"]').click();
    await expect(rate.locator('[aria-invalid="true"]').first()).toBeVisible();
    await recordRate(page, '12', day(-100), 'a-rate-is-recorded');
    await expect.poll(() => waits(old.policyId)).toBe(false);

    await signInLive(page, 'finance');
    await open(page, `/invoices/${oldInvoice}`);
    await holdsAmount(
      page.getByTestId('policy-commission').locator('[data-fact="calculated"]'),
      '120.000',
    );
  });

  test('items 1 · 3 · 7 — the customer pays the whole premium: the insurer is owed all of it, and owes the commission, late by the days the statement says, on the screen and in both files', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await paid(oldInvoice, 1, day(-60));
    // Nothing is taken from what goes to the insurer.
    expect((await invoiceOf(oldInvoice)).instalments[0].insurerShare.left).toBe(
      '1180.000',
    );
    const [earned] = await movementsOf(insurer.id);
    expect(earned.due.dueOn).not.toBeNull();

    await signInLive(page, 'finance');
    await throughTheRail(page, '/commission');
    const card = page.locator(`[data-insurer-owing="${insurer.id}"]`);
    await holdsAmount(card.locator('[data-fact="left"]'), '139.200');
    await shoot(page, 'what-each-insurer-owes');
    await card.getByRole('link').first().click();
    const row = page.locator(`[data-statement-row="${earned.id}"]`);
    await expect(row).toHaveAttribute('data-state', 'LATE');
    const days = Math.round(
      (Date.parse(day(0)) - Date.parse(earned.due.dueOn!)) / 86_400_000,
    );
    await expect(row).toContainText(new RegExp(`(^|\\D)${days}(\\D|$)`));
    await shoot(page, 'statement-of-one-insurer');
    for (const file of ['xlsx', 'pdf']) {
      const download = page.waitForEvent('download');
      await page.getByTestId(`commission-statement-${file}`).click();
      const failure = await (await download).failure();
      expect(failure, `the statement as ${file}`).toBeNull();
    }
  });

  test('items 2 · 11 — the rate changes: a new dated window beside the old one, the old policy keeps its rate and a new one takes the new', async ({
    page,
  }) => {
    test.setTimeout(420_000);
    await signInLive(page, 'manager');
    await throughTheRail(page, '/commission');
    await page.locator('[role="tab"][data-tab="rates"]').click();
    await expect(
      page.locator('[data-pipeline="commission-rates"]'),
    ).toBeVisible();
    await page.getByTestId('commission-rate-new').click();
    const form = page.getByTestId('commission-rate-form');
    await form.locator('[name="insurerId"]').selectOption(insurer.id);
    await form
      .locator('[name="insuranceLine"]')
      .selectOption('PROPERTY_ALL_RISKS');
    await expect(page.getByTestId('commission-rate-in-force')).toContainText(
      '12',
    );
    await recordRate(page, '20', day(-10), 'a-rate-is-changed');
    const windows = await read<{ insurerId: string; ratePercent: string }[]>(
      'manager',
      `/commission/agreements?insurerId=${insurer.id}`,
    );
    expect(windows.map((w) => Number(w.ratePercent)).sort()).toEqual([12, 20]);

    // Asked for again after the change, the old policy keeps what it had.
    await send('finance', '/commission/entries', { policyId: old.policyId });
    inParts = await aPolicyOf(company, insurer, 'المستودع الجديد', day(-1));
    partsInvoice = (
      await invoiced(inParts.policyId, [
        '300.000',
        '50.000',
        '415.000',
        '415.000',
      ])
    ).id;
    await paid(partsInvoice, 1, day(0));
    const rows = await movementsOf(insurer.id);
    const of = (p: PlacedPolicy) =>
      rows.filter((m) => m.policy.id === p.policyId).map((m) => m.netAmount);
    expect(of(old)).toEqual(['120.000']);
    expect(of(inParts)).toEqual(['50.847']);
  });

  test('item 4 — by instalment: in proportion to each, or whole on the first where the agreement says so', async ({
    page,
  }) => {
    test.setTimeout(420_000);
    // The agreement says it, on the company's own file.
    await signInLive(page, 'manager');
    await open(page, `/insurers/${whole.id}`);
    await page.locator('[data-record-tabs] [data-tab="agreement"]').click();
    await page.locator('[data-agreement-open]').click();
    const panel = page.getByTestId('insurer-agreement-panel');
    await panel
      .locator('select[name="commissionEarning"]')
      .selectOption('WHOLE_ON_FIRST_INSTALMENT');
    await panel
      .locator('select[name="commissionSettlementCycle"]')
      .selectOption('QUARTERLY');
    await panel
      .locator('select[name="commissionEarning"]')
      .evaluate((box) => box.scrollIntoView({ block: 'center' }));
    await shoot(page, 'agreement-when-the-commission-is-earned');
    await panel.locator('[data-agreement-save]').click();
    await expect(panel).toBeHidden({ timeout: 30_000 });

    await send('manager', '/commission/agreements', {
      insurerId: whole.id,
      insuranceLine: 'Property All Risks',
      ratePercent: '12.00',
      vatRatePercent: '16.00',
      effectiveFrom: day(-100),
    });
    const placed = await aPolicyOf(company, whole, 'المستودع الثالث', day(-1));
    wholeInvoice = (
      await invoiced(placed.policyId, [
        '333.333',
        '333.333',
        '333.334',
        '180.000',
      ])
    ).id;
    await paid(wholeInvoice, 1, day(0));
    expect((await movementsOf(whole.id)).map((m) => m.netAmount)).toEqual([
      '120.000',
    ]);
    await paid(wholeInvoice, 2, day(0));
    expect(await movementsOf(whole.id)).toHaveLength(1);

    // The other company pays in proportion: what is earned is on the ledger, instalment by instalment.
    await signInLive(page, 'finance');
    await open(page, '/commission?tab=ledger');
    await expect(
      page.locator('[data-commission-movement]').first(),
    ).toBeVisible();
    await shoot(page, 'the-ledger');
  });

  test('item 6 — two ledgers: a life policy is numbered in its own book, and no figure adds the two', async ({
    page,
  }) => {
    test.setTimeout(420_000);
    await send('manager', '/commission/agreements', {
      insurerId: insurer.id,
      insuranceLine: GROUP_LIFE,
      ratePercent: '10.00',
      vatRatePercent: '16.00',
      effectiveFrom: day(-100),
    });
    const life = await aPolicyOf(company, insurer, 'موظفو الشركة', day(-1), {
      line: GROUP_LIFE,
      answers: { wantsStaffLifeCover: true },
    });
    const invoice = await invoiced(life.policyId);
    await paid(invoice.id, 1, day(0));
    const [movement] = await movementsOf(insurer.id, 'LIFE');
    expect(movement).toMatchObject({
      netAmount: '100.000',
      number: { series: 'LIFE' },
    });

    await signInLive(page, 'finance');
    await open(page, '/commission?tab=ledger');
    await expect(page.locator('[data-ledger-totals="GENERAL"]')).toBeVisible();
    await expectNone(
      page.locator(`[data-commission-movement="${movement.id}"]`),
      page.getByTestId('commission-ledger'),
    );
    await page
      .getByTestId('commission-book')
      .getByRole('button', { name: /حياة/ })
      .click();
    await expect(
      page.locator(`[data-commission-movement="${movement.id}"]`),
    ).toContainText('حياة');
    await expect(page.locator('[data-ledger-totals="LIFE"]')).toBeVisible();
    await shoot(page, 'the-ledger-of-life');
  });

  test('items 5 · 9 — a settlement of many policies: a premium set against the commission is taken off it, what comes short stays open, and a person closes it with a reason', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const { instalments } = await invoiceOf(partsInvoice);
    const at = `/unpaid-premiums/${instalments[1].id}/carrying`;
    // ⚠️ Through the api: an instalment is offered on «الأقساط غير المدفوعة» from the day after its own.
    const carry = { way: 'SET_AGAINST_COMMISSION', occurredOn: day(0) };
    expect((await ask('finance', at, carry)).status).toBe(422);
    await send('finance', at, {
      ...carry,
      declarationReason: 'اتفقنا مع الشركة أن يُخصَم القسط من عمولتنا (تجريبي)',
      declarationAcknowledged: true,
    });
    const lines = await movementsOf(insurer.id);

    await signInLive(page, 'finance');
    settlementId = await prepareSettlement(
      page,
      insurer,
      'a-settlement-before-it-is-made',
    );
    const made = await settlementOf(settlementId);
    expect(made.setOffAmount).toBe('50.000');
    expect(made.netAmount).toBe(total(lines.map((m) => m.netAmount)));
    expect(fils(made.expected)).toBe(
      fils(made.netAmount) + fils(made.taxAmount) - 50_000,
    );
    await expect(
      page.locator('[data-settlement-figures] [data-fact="set-off"]'),
    ).toBeVisible();
    await page.locator('[role="tab"][data-tab="lines"]').click();
    await expect(page.locator('[data-commission-line]')).toHaveCount(
      lines.length,
    );
    await expect(page.locator('[data-set-off]')).toHaveCount(1);
    await shoot(page, 'a-settlement-and-its-policies');

    // Nothing of it can be asked for twice.
    await open(page, `/commission/settlements/${settlementId}`);
    await page.getByTestId('commission-receive-open').click();
    const panel = page.getByTestId('commission-settlement-act');
    const amount = panel.getByTestId('commission-receipt-amount');
    await panel.getByTestId('commission-receipt-submit').click();
    await refused(page, amount);
    const short = total([made.expected, '-5.000']);
    await amount.fill(short);
    await panel
      .getByTestId('commission-receipt-means-reference')
      .fill(`M9-COM-${STAMP}`);
    await shoot(page, 'the-insurers-payment');
    await saved(page, 'commission-settlement-act', 'commission-receipt-submit');
    await expect(
      page.locator('[data-settlement-difference="-5.000"]'),
    ).toBeVisible();
    await shoot(page, 'a-difference-left-open');

    // It is on the list of differences until somebody closes it.
    await open(page, '/commission?tab=settlements&only=difference');
    await expect(
      page.locator(`[data-settlement="${settlementId}"]`),
    ).toHaveAttribute('data-state', 'SHORT');
    await shoot(page, 'the-settlements');
    await page
      .locator(`[data-settlement="${settlementId}"]`)
      .getByRole('link')
      .click();
    await page.getByTestId('commission-close-open').click();
    await panel.getByTestId('commission-close-submit').click();
    await refused(page, panel.getByTestId('commission-close-reason'));
    await panel
      .getByTestId('commission-close-reason')
      .fill('خصمت الشركة رسم التحويل وقبلته الإدارة');
    await saved(page, 'commission-settlement-act', 'commission-close-submit');
    await expect(page.locator('[data-settlement-closed]')).toContainText(
      'رسم التحويل',
    );
  });

  test('item 14 — the tax invoice: what to write is prepared, its number, day and file are recorded, and the settlement leaves the list of those with none', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const row = page.locator(`[data-settlement="${settlementId}"]`);
    await signInLive(page, 'finance');
    await open(page, '/commission?tab=settlements&only=without-invoice');
    await expect(row).toBeVisible();
    await row.getByRole('link').click();
    await page.locator('[role="tab"][data-tab="invoice"]').click();
    const card = page.locator('[data-tax-invoice]');
    const made = await settlementOf(settlementId);
    await holdsAmount(card.locator('[data-fact="net"]'), made.netAmount);
    await card.getByTestId('commission-tax-number-open').click();
    const panel = page.getByTestId('commission-settlement-act');
    await panel.getByTestId('commission-tax-number').fill('100200300');
    await saved(
      page,
      'commission-settlement-act',
      'commission-tax-number-submit',
    );
    await expect(card.locator('[data-fact="tax-number"]')).toContainText(
      '100200300',
    );
    await shoot(page, 'what-the-tax-invoice-needs');

    await card.getByTestId('commission-invoice-open').click();
    await panel.getByTestId('commission-tax-doc-submit').click();
    await refused(page, panel.getByTestId('commission-tax-doc-number'));
    await panel.getByTestId('commission-tax-doc-number').fill(`EINV-${STAMP}`);
    await panel.locator('input[name="issuedOn"]').fill(day(0));
    await addPaper(panel, 'commission-tax-doc-file');
    await shoot(page, 'the-tax-invoice-is-recorded');
    await saved(page, 'commission-settlement-act', 'commission-tax-doc-submit');
    await expect(card.locator('[data-tax-document]')).toContainText(
      `EINV-${STAMP}`,
    );
    await open(page, '/commission?tab=settlements&only=without-invoice');
    await expectNone(row, page.getByTestId('commission-settlements'));
  });

  test('items 8 · 14 — a reducing endorsement takes its share back with a line that names its original, and asks for a credit note', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const asked = await send<{ id: string }>(
      'placement',
      `/policies/${old.policyId}/endorsements`,
      {
        type: 'NEGATIVE',
        changeType: 'remove_vehicle',
        premiumAmount: '250.000',
        effectiveFrom: day(-1),
        mandateReason: 'وقّع العميل الطلب ورقياً (تجريبي)',
      },
    );
    const at = `/endorsements/${asked.id}`;
    await send('placement', `${at}/advance`, {});
    await send('placement', `${at}/advance`, {});
    await send('placement', `${at}/calculate-adjustment`, {});
    await send('placement', `${at}/apply`, {
      screeningWarningReason: 'القوائم غير محدَّثة على جهاز المشية',
    });
    const rows = (await movementsOf(insurer.id)).filter(
      (m) => m.policy.id === old.policyId,
    );
    const earned = rows.find((m) => m.kind === 'EARNED')!;
    const back = rows.find((m) => m.kind === 'REVERSED')!;
    // At the rate it was earned at, not at the one in force today.
    expect(back.netAmount).toBe('-30.000');
    expect(back.original?.sequence).toBe(earned.number.sequence);

    await signInLive(page, 'finance');
    await open(page, `/commission/insurers/${insurer.id}`);
    // The statement keeps one row for a movement: what was given back stands on the row it was taken from.
    await expect(
      page.locator(
        `[data-statement-row="${earned.id}"] [data-corrected="-34.800"]`,
      ),
    ).toBeVisible();
    await shoot(page, 'what-was-given-back');
    await open(page, '/commission?tab=settlements&only=credit-note');
    await page
      .locator(`[data-settlement="${settlementId}"]`)
      .getByRole('link')
      .click();
    await page.locator('[role="tab"][data-tab="invoice"]').click();
    await expect(page.locator('[data-credit-note-owed]')).toBeVisible();
    await page.getByTestId('commission-credit-note-open').click();
    const panel = page.getByTestId('commission-settlement-act');
    await panel.getByTestId('commission-tax-doc-number').fill(`CN-${STAMP}`);
    await panel.locator('input[name="issuedOn"]').fill(day(0));
    await addPaper(panel, 'commission-tax-doc-file');
    await shoot(page, 'the-credit-note');
    await saved(page, 'commission-settlement-act', 'commission-tax-doc-submit');
    expect((await settlementOf(settlementId)).creditNoteOwed).toBeNull();
  });

  test('item 8 — a manual override keeps its two persons: finance asks on the invoice, the manager approves, and the difference is a line of its own', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'finance');
    await open(page, `/invoices/${wholeInvoice}`);
    await page.getByTestId('commission-override-open').click();
    const panel = page.getByTestId('commission-override-panel');
    await panel.getByTestId('commission-override-submit').click();
    await refused(page, panel.getByTestId('commission-override-amount'));
    await panel.getByTestId('commission-override-amount').fill('100.000');
    await panel
      .getByTestId('commission-override-reason')
      .fill('اتفاق خاص مع الشركة على هذه الوثيقة (تجريبي)');
    await shoot(page, 'an-override-is-asked-for');
    await saved(
      page,
      'commission-override-panel',
      'commission-override-submit',
    );
    // Whoever asked has no button to approve, and nothing moved yet.
    await expectNone(
      page.getByTestId('commission-override-approve'),
      page.getByTestId('policy-commission'),
    );
    expect(await movementsOf(whole.id)).toHaveLength(1);

    await signInLive(page, 'manager');
    await open(page, `/invoices/${wholeInvoice}`);
    await page.getByTestId('commission-override-approve').click();
    await expect
      .poll(async () =>
        total((await movementsOf(whole.id)).map((m) => m.netAmount)),
      )
      .toBe('100.000');
    const [first] = (await movementsOf(whole.id)).filter(
      (m) => m.kind === 'EARNED',
    );
    expect(first.netAmount, 'the first line is as it was').toBe('120.000');
  });

  test('item 10 — a fee from the customer beside the insurer’s commission is declared with a reason, and kept', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'finance');
    await open(page, `/invoices/${wholeInvoice}`);
    await page.getByTestId('customer-fee-open').click();
    const panel = page.getByTestId('customer-fee-panel');
    await panel.getByTestId('customer-fee-amount').fill('25.000');
    await panel
      .getByTestId('customer-fee-for')
      .fill('متابعة معاملات الترخيص (تجريبي)');
    await panel.getByTestId('customer-fee-submit').click();
    await refused(page, panel.getByTestId('money-declaration-reason'));
    await panel
      .getByTestId('money-declaration-reason')
      .fill('اتفق العميل على الأجر كتابةً قبل الإصدار (تجريبي)');
    await panel.getByTestId('money-declaration-acknowledged').check();
    await shoot(page, 'a-fee-beside-the-commission');
    await saved(page, 'customer-fee-panel', 'customer-fee-submit');
    await page.reload();
    await holdsAmount(page.locator('[data-customer-fee]'), '25.000');
  });

  test('item 12 — «العمولة» says which one it is on every screen that shows it', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'manager');
    for (const [path, words] of [
      ['/kpi-dashboard', ['العمولة المحسوبة هذا الشهر']],
      [
        '/financial-report',
        ['المحسوبة', 'العمولة بعد المردود', 'غير المقبوضة'],
      ],
    ] as const) {
      await open(page, path);
      for (const word of words)
        await expect(page.locator('main'), `${path}: ${word}`).toContainText(
          word,
        );
      await shoot(page, `the-word${path.replaceAll('/', '-')}`);
    }
  });

  test('who sees what is the permission’s alone: the rates and not the money, or neither', async ({
    page,
  }) => {
    test.setTimeout(150_000);
    await signInLive(page, 'compliance');
    await throughTheRail(page, '/commission');
    const tabs = page.locator('[role="tab"][data-tab]');
    await expect(tabs).toHaveCount(2);
    await expect(
      page.locator('[data-pipeline="commission-rates"]'),
    ).toBeVisible();
    await expectNone(
      page.getByTestId('commission-rate-new'),
      page.locator('[data-pipeline="commission-rates"]'),
    );
    await signInLive(page, 'sales');
    await open(page, '/commission');
    await expect(page.getByTestId('commission-refused')).toBeVisible();
    await shoot(page, 'commission-refused');
    expect(
      (
        await ask('sales', '/commission/settlements', {
          series: 'GENERAL',
          insurerId: insurer.id,
          day: day(0),
          expected: '1.000',
        })
      ).status,
    ).toBe(403);
  });
});
