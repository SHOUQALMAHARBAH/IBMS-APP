import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import type {
  EndorsementToInvoice,
  PremiumForOffice,
} from '../lib/finance/invoice-api';
import { FINANCE, settlement } from './support/commission-fixtures';
import {
  API,
  cancellation,
  cancellations,
  INVOICE,
  LONG,
  paged,
  serve,
  voucher,
} from './support/money-fixtures';
import { openDropdown } from './support/pick';

/**
 * MODULE 14, LEFT FROM MODULE 9 (owner decision 250) — the invoice of an endorsement, a premium that is the
 * office's own, a settlement taken back, and a voucher cancelled by two people.
 */
const REASON = 'سُجّل بالخطأ على غير صاحبه';

const raised = (
  n: number,
  over: Partial<EndorsementToInvoice> = {},
): EndorsementToInvoice => ({
  id: `en-${n}`,
  changeType: 'add_vehicle',
  effectiveFrom: '2026-12-20T00:00:00.000Z',
  appliedOn: '2026-12-21T08:00:00.000Z',
  premium: '100.000',
  added: '100.000',
  statedByCompany: null,
  policy: {
    id: `pol-${n}`,
    policyNumber: `POL-2026-${String(n).padStart(4, '0')}`,
    issuedPremium: '1000.000',
    currency: 'JOD',
    insuranceLine: 'Motor Comprehensive',
    insuranceLineAr: 'مركبات شامل',
    customerLegalName: LONG,
    insurerName: 'Jordan Insurance',
    insurerNameAr: 'شركة التأمين الأردنية',
  },
  ...over,
});
const own = (
  n: number,
  over: Partial<PremiumForOffice> = {},
): PremiumForOffice => ({
  instalmentId: `n-${n}`,
  sequence: 1,
  instalmentCount: 1,
  invoiceId: 'inv-1',
  invoiceNumber: INVOICE,
  isOpeningBalance: false,
  createdAt: '2026-12-01T00:00:00.000Z',
  customerLegalName: LONG,
  policyNumber: 'POL-2026-0451',
  insurerName: 'Jordan Insurance',
  insurerNameAr: 'شركة التأمين الأردنية',
  takenOn: '2026-12-10',
  paidByOffice: false,
  amount: '1180.000',
  reconciled: true,
  ...over,
});

async function writes(page: Page, pattern: RegExp, answer: object) {
  const sent: { path: string; body: Record<string, unknown> }[] = [];
  await page.route(
    (url) => url.origin === API && pattern.test(url.pathname),
    (route) => {
      const asked = route.request();
      if (asked.method() === 'GET') return route.fallback();
      sent.push({
        path: new URL(asked.url()).pathname,
        body: asked.postDataJSON() as Record<string, unknown>,
      });
      return route.fulfill({ status: 201, json: answer });
    },
  );
  return sent;
}
async function clean(page: Page) {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
      `the page slides sideways at ${width}`,
    ).toBe(true);
  }
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(
    violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => [v.id, v.nodes[0]?.html]),
  ).toEqual([]);
}

test('an endorsement that raised the premium is billed from the invoices list, among two hundred', async ({
  page,
}) => {
  await serve(
    page,
    {
      '/invoices': paged([]),
      '/invoices/policies-to-invoice': { items: [], total: 0 },
      '/invoices/endorsements-to-invoice': {
        items: Array.from({ length: 200 }, (_, i) => raised(i + 1)),
        total: 200,
      },
    },
    ['client-accounting.read', 'invoice.create'],
  );
  const sent = await writes(page, /^\/invoices$/, {
    id: 'inv-9',
    invoiceNumber: INVOICE,
  });
  await page.goto('/invoices');
  await expect(page.getByTestId('endorsements-to-invoice')).toContainText(
    '200',
  );
  await page.getByTestId('invoice-new').click();
  const panel = page.getByTestId('invoice-issue-panel');
  const list = await openDropdown(panel.getByTestId('invoice-issue-policy'));
  await panel.locator('[data-pick-search]').fill('POL-2026-0173');
  await list.locator('[data-pick-option="en-173"]').click();
  await expect(panel.getByTestId('invoice-issue-premium')).toContainText(
    '100.000',
  );
  await panel.getByTestId('finance-issue-invoice').click();
  await expect(panel.locator('[name="dueDate"]').first()).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  expect(sent).toHaveLength(0);
  await panel.locator('[name="dueDate"]').first().fill('2027-01-31');
  await clean(page);
  await panel.getByTestId('finance-issue-invoice').click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0].body).toMatchObject({
    policyId: 'pol-173',
    endorsementId: 'en-173',
    dueDate: '2027-01-31',
  });
});

test('a change the company confirmed is billed with the company’s own tax and fees, read and not typed', async ({
  page,
}) => {
  await serve(
    page,
    {
      '/invoices': paged([]),
      '/invoices/policies-to-invoice': { items: [], total: 0 },
      '/invoices/endorsements-to-invoice': {
        items: [
          raised(1, {
            added: '118.000',
            statedByCompany: { taxes: '16.000', fees: '2.000' },
          }),
          // Module 14: the company added its fees alone.
          raised(2, {
            premium: '0.000',
            added: '15.000',
            statedByCompany: { taxes: '0.000', fees: '15.000' },
          }),
        ],
        total: 2,
      },
    },
    ['client-accounting.read', 'invoice.create'],
  );
  const sent = await writes(page, /^\/invoices$/, {
    id: 'inv-9',
    invoiceNumber: INVOICE,
  });
  await page.goto('/invoices');
  await page.getByTestId('invoice-new').click();
  const panel = page.getByTestId('invoice-issue-panel');
  const list = await openDropdown(panel.getByTestId('invoice-issue-policy'));
  await expect(list.locator('[data-pick-option="en-2"]')).toContainText(
    /زاد المبلغ JOD\s15\.000/,
  );
  await list.locator('[data-pick-option="en-1"]').click();
  await expect(panel).toContainText('16.000');
  await expect(panel.getByLabel('الضريبة')).toHaveCount(0);
  await panel.locator('[name="dueDate"]').first().fill('2027-01-31');
  await panel.getByTestId('finance-issue-invoice').click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0].body).toMatchObject({
    taxAmount: '16.000',
    feesAmount: '2.000',
  });
});

test('when the endorsements cannot be read the policies stay usable, and the panel says which list is missing', async ({
  page,
}) => {
  await serve(
    page,
    {
      '/invoices': paged([]),
      '/invoices/policies-to-invoice': {
        items: [{ ...raised(7).policy, statedByCompany: null }],
        total: 1,
      },
      '/invoices/endorsements-to-invoice': 'fail',
    },
    ['client-accounting.read', 'invoice.create'],
  );
  await page.goto('/invoices');
  await page.getByTestId('invoice-new').click();
  const panel = page.getByTestId('invoice-issue-panel');
  await expect(panel).toContainText('تعذّر تحميل الملاحق التي زادت المبلغ');
  await expect(panel).not.toContainText('تعذّر تحميل الوثائق');
  const list = await openDropdown(panel.getByTestId('invoice-issue-policy'));
  await expect(list.locator('[data-pick-option="pol-7"]')).toBeVisible();
});

test('a premium taken from the commission and paid afterwards goes to the office’s money with its transfer number', async ({
  page,
}) => {
  await serve(
    page,
    {
      '/insurer-transfers/instalments-to-remit': [],
      '/insurer-transfers/premiums-for-office': [
        own(1),
        own(2, { reconciled: false }),
      ],
    },
    ['remittance.record'],
  );
  const sent = await writes(page, /premiums-for-office/, {
    voucherNumber: '2026/9',
    amount: '1180.000',
  });
  await page.goto('/insurer-transfers');
  const card = page.getByTestId('premiums-for-office');
  await expect(card.locator('[data-amount="1180.000"]')).toHaveCount(2);
  // The second is not matched yet: its invoice is offered, and not the act.
  await expect(card.locator('[data-take-to-office]')).toHaveCount(1);
  await clean(page);
  await card.locator('[data-take-to-office="n-1"]').click();
  const panel = page.getByTestId('premium-to-office-panel');
  await panel.getByTestId('premium-to-office-submit').click();
  await expect(panel.locator('[name="reference"]')).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  expect(sent).toHaveLength(0);
  await panel.getByTestId('premium-to-office-reference').fill('OWN-1');
  await panel.getByTestId('premium-to-office-submit').click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toMatchObject({
    path: '/insurer-transfers/premiums-for-office/n-1',
    body: { reference: 'OWN-1' },
  });
  await expect(page.getByTestId('money-act-done')).toContainText('2026/9');
});

test('a settlement nothing was paid of is withdrawn with a reason; with a payment on it the act is not offered', async ({
  page,
}) => {
  const at = '/commission/settlements/set-1';
  await serve(page, { [at]: settlement() }, FINANCE);
  const sent = await writes(page, /^\/commission\//, settlement());
  await page.goto(at);
  await page.getByTestId('commission-withdraw-open').click();
  const panel = page.getByTestId('commission-settlement-act');
  await panel.getByTestId('commission-close-submit').click();
  await expect(panel.locator('[name="reason"]')).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  await panel.getByTestId('commission-close-reason').fill(REASON);
  await panel.getByTestId('commission-close-submit').click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toEqual({ path: `${at}/withdraw`, body: { reason: REASON } });

  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await serve(
    page,
    {
      [at]: settlement({
        state: 'WITHDRAWN',
        withdrawn: {
          at: '2026-12-22T08:00:00.000Z',
          byName: LONG,
          reason: REASON,
        },
      }),
    },
    FINANCE,
  );
  await page.goto(at);
  await expect(page.locator('[data-settlement-withdrawn]')).toContainText(
    REASON,
  );
  await expect(page.getByTestId('commission-receive-open')).toHaveCount(0);
  await expect(page.getByTestId('commission-withdraw-open')).toHaveCount(0);
  await clean(page);
});

test('a voucher: asked for with a reason, answered by another person, and marked for good', async ({
  page,
}) => {
  const papers = {
    ...paged([
      voucher(),
      voucher({ id: 'v-2', number: '2026/8', cancellationWaits: true }),
      voucher({
        id: 'v-3',
        number: '2026/9',
        cancelledOn: '2026-12-22',
        cancelReason: REASON,
      }),
      voucher({ id: 'v-4', number: '2026/10', returnedOn: '2026-12-22' }),
    ]),
    books: [],
  };
  const answers = {
    '/trust-account/vouchers': papers,
    '/trust-account/voucher-cancellations': cancellations([
      cancellation(),
      cancellation({
        id: 'vc-2',
        requestedByUserId: 'user-1',
        insurerConfirmedOn: '2026-12-30',
        voucher: voucher({ id: 'v-2', number: '2026/8' }),
      }),
    ]),
  };
  const sent = await serve(page, answers);
  await page.goto('/trust-account?tab=papers');
  // Offered on the one that stands and nobody asked about; a returned cheque has steps of its own.
  await expect(page.locator('[data-ask-cancel]')).toHaveCount(1);
  await expect(page.locator('[data-voucher-cancelled]')).toContainText(REASON);
  await clean(page);
  await page.locator('[data-ask-cancel="2026/7"]').click();
  const ask = page.getByTestId('voucher-cancel-panel');
  await ask.getByTestId('voucher-cancel-submit').click();
  await expect(ask.locator('[name="reason"]')).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  await ask.getByTestId('voucher-cancel-reason').fill(REASON);
  await ask.getByTestId('voucher-cancel-submit').click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toEqual({
    path: '/trust-account/vouchers/v-1/cancellation',
    body: { reason: REASON },
  });

  await page.goto('/trust-account?tab=cancellations');
  const mine = page.locator('[data-cancellation="2026/8"]');
  // Its insurer said the money arrived: whoever answers reads it first.
  await expect(mine).toContainText('أكّدت شركة التأمين على بوابتها');
  await expect(page.locator('[data-cancellation="2026/7"]')).not.toContainText(
    'أكّدت شركة التأمين على بوابتها',
  );
  await mine.locator('[data-decide="APPROVED"]').click();
  const panel = page.getByTestId('cancellation-decision-panel');
  await expect(panel.getByTestId('cancellation-second-person')).toBeVisible();
  await panel.getByRole('button', { name: 'إغلاق' }).click();
  const theirs = page.locator('[data-cancellation="2026/7"]');
  await theirs.locator('[data-decide="REFUSED"]').click();
  await panel.getByTestId('cancellation-decide-submit').click();
  await expect(panel.locator('[name="decisionReason"]')).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  await panel.getByRole('button', { name: 'إغلاق' }).click();
  await theirs.locator('[data-decide="APPROVED"]').click();
  await panel.getByTestId('cancellation-decide-submit').click();
  await expect.poll(() => sent.length).toBe(2);
  expect(sent[1]).toEqual({
    path: '/trust-account/voucher-cancellations/vc-1/decision',
    body: { decision: 'APPROVED' },
  });
});

test('whoever holds only one of the two codes sees only his part', async ({
  page,
}) => {
  const answers = {
    '/trust-account/vouchers': { ...paged([voucher()]), books: [] },
    '/trust-account/voucher-cancellations': cancellations([cancellation()]),
  };
  await serve(page, answers, ['voucher.cancel.approve']);
  await page.goto('/trust-account');
  await expect(page.locator('[data-cancellation="2026/7"]')).toBeVisible();
  await expect(page.getByRole('tab')).toHaveCount(1);

  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await serve(page, answers, ['voucher.cancel.request']);
  await page.goto('/trust-account');
  await expect(page.locator('[data-ask-cancel="2026/7"]')).toBeVisible();
  await expect(page.getByTestId('other-movement-open')).toHaveCount(0);
  await page.getByRole('tab', { name: 'إلغاء السندات' }).click();
  await expect(page.locator('[data-cancellation="2026/7"]')).toBeVisible();
  await expect(page.locator('[data-decide]')).toHaveCount(0);
});
