import { paidAtOnce } from './support/instalments';
import { expect, test, type Page } from '@playwright/test';
import { expectNone } from './support/anchored';
import { openDropdown } from './support/pick';
import { mockSignedIn } from './support/signed-in';

/** MODULE 7 PART 1 — the invoice's number, its gross figures, its cancelling and the corrected list. */
const API = 'http://localhost:4000';

const invoice = (over: Record<string, unknown> = {}) =>
  paidAtOnce({
    id: 'inv-1',
    policyId: 'pol-1',
    customerId: 'cust-1',
    invoiceType: 'new_business_premium',
    invoiceNumber: { series: 'GENERAL', year: 2026, sequence: 14 },
    premiumAmount: '1000.000',
    taxAmount: '80.000',
    feesAmount: '5.000',
    commissionAmount: '120.000',
    totalAmount: '1085.000',
    currency: 'JOD',
    dueDate: '2026-12-31T00:00:00.000Z',
    status: 'INVOICED',
    createdAt: '2026-12-01T00:00:00.000Z',
    receipts: [],
    receipt: null,
    collectedAmount: '0.000',
    outstandingAmount: '1085.000',
    fullyCollected: false,
    remittance: null,
    grossCorrection: null,
    cancellation: null,
    customerLegalName:
      'شركة ناصر للتجارة والمقاولات العامة والاستيراد والتصدير محدودة المسؤولية',
    policyNumber: 'POL-2026-0451',
    insurerId: 'ins-1',
    insurerName: 'Jordan Insurance Co',
    insurerNameAr: 'وادي رم التعاونية',
    ...over,
  });

const corrected = invoice({
  id: 'inv-2',
  invoiceNumber: { series: 'LIFE', year: 2026, sequence: 3 },
  collectedAmount: '965.000',
  outstandingAmount: '120.000',
  receipts: [
    {
      id: 'r1',
      amount: '965.000',
      method: 'cash',
      receivedAt: '2026-12-05T00:00:00.000Z',
    },
  ],
  grossCorrection: {
    totalBefore: '965.000',
    commissionBefore: '120.000',
    correctedAt: '2026-12-28T00:00:00.000Z',
  },
});

async function open(page: Page, codes: string[], path: string) {
  await mockSignedIn(page, codes);
  const state = { current: invoice(), cancelled: null as string | null };
  await page.route(`${API}/invoices**`, (route) => {
    const url = new URL(route.request().url());
    const onlyCorrected = url.searchParams.get('correctedWithMoney') === 'true';
    const items = onlyCorrected ? [corrected] : [state.current, corrected];
    return route.fulfill({
      json: { items, total: items.length, page: 0, pageSize: 50 },
    });
  });
  await page.route(`${API}/invoices/endorsements-to-invoice`, (route) =>
    route.fulfill({ json: { items: [], total: 0 } }),
  );
  await page.route(`${API}/invoices/inv-2`, (route) =>
    route.fulfill({ json: corrected }),
  );
  await page.route(`${API}/invoices/inv-1`, (route) =>
    route.fulfill({ json: state.current }),
  );
  await page.route(`${API}/invoices/inv-1/cancellation`, (route) => {
    const { reason } = route.request().postDataJSON() as { reason: string };
    state.cancelled = reason;
    state.current = invoice({
      status: 'CANCELLED',
      cancellation: {
        at: '2026-12-28T09:00:00.000Z',
        byName: 'ليان الزعبي',
        reason,
      },
    });
    return route.fulfill({ status: 201, json: state.current });
  });
  await page.goto(path);
  return state;
}

const READ = ['client-accounting.read'];

test('the list shows each number in words and opens the invoice', async ({
  page,
}) => {
  await open(page, READ, '/invoices');
  await expect(page.locator('[data-invoice-number="inv-1"]')).toHaveText(
    /عام .*2026\/14/,
  );
  await expect(page.locator('[data-invoice-number="inv-2"]')).toHaveText(
    /حياة .*2026\/3/,
  );
  await page.locator('[data-pipeline-name="inv-1"]').click();
  await expect(page).toHaveURL(/\/invoices\/inv-1$/);
  await expect(page.getByTestId('invoice-total')).toContainText('1,085.000');
  // Not a holder of `invoice.cancel`: the act does not exist on this screen.
  await expect(page.getByTestId('invoice-cancel-open')).toBeHidden();
});

test('the corrected invoices with money on them are counted, listed and explained', async ({
  page,
}) => {
  await open(page, READ, '/invoices');
  await expect(page.locator('[data-corrected-invoices]')).toContainText('1');
  await page.locator('[data-corrected-toggle]').click();
  await expect(page.locator('[data-invoice-number="inv-1"]')).toBeHidden();
  await page.locator('[data-pipeline-name="inv-2"]').click();
  const line = page.getByTestId('invoice-corrected');
  for (const figure of ['965.000', '1,085.000', '120.000']) {
    await expect(line).toContainText(figure);
  }
});

test('cancelling asks for a reason, keeps the number and says who, when and why', async ({
  page,
}) => {
  const state = await open(
    page,
    [...READ, 'invoice.cancel'],
    '/invoices/inv-1',
  );
  await page.getByTestId('invoice-cancel-open').click();
  await page.getByTestId('invoice-cancel-submit').click();
  // Empty: the box says so and nothing is sent.
  await expect(page.getByTestId('invoice-cancel-reason')).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  expect(state.cancelled).toBeNull();
  await page
    .getByTestId('invoice-cancel-reason')
    .fill('صدرت على عميل آخر بالخطأ');
  await page.getByTestId('invoice-cancel-submit').click();
  await expect(page.getByTestId('invoice-cancelled')).toContainText(
    'ليان الزعبي',
  );
  await expect(page.getByTestId('invoice-cancelled')).toContainText(
    'صدرت على عميل آخر بالخطأ',
  );
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    '2026/14',
  );
  await expect(page.getByTestId('invoice-cancel-open')).toBeHidden();
});

test('an invoice that is not in this office says so', async ({ page }) => {
  await open(page, READ, '/invoices/inv-1');
  await page.route(`${API}/invoices/inv-9`, (route) =>
    route.fulfill({
      status: 404,
      json: { message: 'Invoice inv-9 not found.' },
    }),
  );
  await page.goto('/invoices/inv-9');
  await expect(
    page.getByText('هذه الفاتورة غير موجودة في مكتبك.'),
  ).toBeVisible();
});

const WAITING = Array.from({ length: 200 }, (_, i) => ({
  id: `pol-${i}`,
  policyNumber: `POL-2026-${1000 + i}`,
  issuedPremium: '1000.000',
  currency: 'JOD',
  insuranceLine: 'Property All Risks',
  insuranceLineAr: 'تأمين جميع أخطار الممتلكات',
  customerLegalName: `شركة الوثيقة رقم ${i} للتجارة العامة والمقاولات`,
  insurerName: 'Jordan Insurance Co',
  insurerNameAr: 'وادي رم التعاونية',
}));

test('finance issues an invoice from the list: the waiting policy, then the invoice, then its number', async ({
  page,
}) => {
  let asked = 0;
  let sent: Record<string, unknown> | null = null;
  await open(page, [...READ, 'invoice.create'], '/login');
  await page.route(`${API}/invoices/policies-to-invoice`, (route) => {
    asked += 1;
    return asked === 1
      ? route.fulfill({ status: 500, json: { statusCode: 500 } })
      : route.fulfill({ json: { items: WAITING, total: 200 } });
  });
  await page.route(`${API}/invoices`, (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    sent = route.request().postDataJSON() as Record<string, unknown>;
    return route.fulfill({ status: 201, json: invoice() });
  });
  await page.goto('/invoices');
  await page.getByTestId('invoice-new').click();
  const panel = page.getByTestId('invoice-issue-panel');
  // A list that could not be read is never told as «none waits».
  await expect(panel).toContainText('تعذّر تحميل الوثائق');
  await panel.getByRole('button', { name: 'حاول مرة أخرى' }).click();

  const list = await openDropdown(panel.getByTestId('invoice-issue-policy'));
  await panel.locator('[data-pick-search]').fill('رقم 173 ');
  await list.locator('[data-pick-option="pol-173"]').click();
  await expect(panel.getByTestId('invoice-issue-premium')).toContainText(
    '1,000.000',
  );
  // Tried wrong first: no due date.
  await panel.getByTestId('finance-issue-invoice').click();
  await expect(panel.locator('[name="dueDate"]').first()).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  expect(sent).toBeNull();
  await panel.locator('[name="dueDate"]').first().fill('2027-01-31');
  await panel.getByTestId('finance-issue-invoice').click();
  await expect(panel).toBeHidden();
  await expect(page.getByTestId('invoice-act-toast')).toContainText('2026/14');
  expect(sent).toMatchObject({ policyId: 'pol-173' });
});

test('with no policy waiting the panel says so, and without the code there is no button', async ({
  page,
}) => {
  await open(page, [...READ, 'invoice.create'], '/login');
  await page.route(`${API}/invoices/policies-to-invoice`, (route) =>
    route.fulfill({ json: { items: [], total: 0 } }),
  );
  await page.goto('/invoices');
  await page.getByTestId('invoice-new').click();
  await expect(page.getByTestId('invoice-issue-panel')).toContainText(
    'لا وثيقة تنتظر فاتورة.',
  );
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await open(page, READ, '/invoices');
  await expectNone(
    page.getByTestId('invoice-new'),
    page.locator('[data-invoice-number="inv-1"]'),
  );
});
