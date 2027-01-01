import { expect, test, type Page } from '@playwright/test';
import { insurerShareOf, paidAtOnce } from './support/instalments';
import { mockPaymentMeans } from './support/payment-means';
import { openDropdown } from './support/pick';
import { mockSignedIn } from './support/signed-in';

/** MODULE 7 PART 2 — an invoice in instalments, a payment in dollars, and the movement of money. */
const API = 'http://localhost:4000';
const CODES = ['client-accounting.read', 'receipt.record', 'remittance.record'];
const LONG =
  'شركة ناصر للتجارة والمقاولات العامة والاستيراد والتصدير محدودة المسؤولية';

const part = (sequence: number, over: Record<string, unknown> = {}) => {
  const row = {
    id: `n-${sequence}`,
    sequence,
    amount: '360.000',
    premiumAmount: '333.333',
    dueDate: `2027-0${sequence}-15T00:00:00.000Z`,
    collectedAmount: '0.000',
    outstandingAmount: '360.000',
    collectedAt: null as string | null,
    reconciledAt: null as string | null,
    remittedAt: null as string | null,
    remittances: [],
    partlyRemitted: false,
    paidDirect: [],
    carriedByOffice: null,
    closedUncollectedAt: null,
    chequesWaiting: [],
    ...over,
  };
  // Module 8 — the rest of the instalment after its premium is its tax; this invoice has no fees.
  const tax = (Number(row.amount) - Number(row.premiumAmount)).toFixed(3);
  return {
    taxAmount: tax,
    feesAmount: '0.000',
    insurerShare: insurerShareOf({ premium: row.premiumAmount, tax }),
    ...row,
  };
};

const received = (over: Record<string, unknown> = {}) => ({
  id: 'mv-1',
  kind: 'RECEIPT',
  fromSide: 'CUSTOMER',
  toSide: 'TRUST_ACCOUNT',
  amount: '360.000',
  currency: 'JOD',
  amountInJod: '360.000',
  exchangeRate: null,
  rateDate: null,
  rateSource: null,
  instalmentSequence: 1,
  occurredAt: '2026-12-20T00:00:00.000Z',
  recordedByName: 'سامر العبادي',
  ...over,
});

const invoice = (over: Record<string, unknown> = {}) => ({
  id: 'inv-1',
  policyId: 'pol-1',
  customerId: 'cust-1',
  invoiceType: 'new_business_premium',
  invoiceNumber: { series: 'GENERAL', year: 2026, sequence: 14 },
  premiumAmount: '1000.000',
  taxAmount: '80.000',
  feesAmount: '0.000',
  commissionAmount: '120.000',
  totalAmount: '1080.000',
  insurerShare: insurerShareOf({ premium: '1000.000', tax: '80.000' }),
  currency: 'JOD',
  dueDate: '2027-01-15T00:00:00.000Z',
  status: 'INVOICED',
  createdAt: '2026-12-01T00:00:00.000Z',
  receipts: [],
  receipt: null,
  collectedAmount: '0.000',
  outstandingAmount: '1080.000',
  fullyCollected: false,
  remittance: null,
  remittedAmount: '0.000',
  grossCorrection: null,
  cancellation: null,
  splitReason: null,
  instalments: [part(1), part(2), part(3, { premiumAmount: '333.334' })],
  movements: [],
  customerLegalName: LONG,
  policyNumber: 'POL-2026-0451',
  insurerId: 'ins-1',
  insurerName: 'Jordan Insurance Co',
  insurerNameAr: 'وادي رم التعاونية',
  ...over,
});

async function open(page: Page, row: object, path = '/invoices/inv-1') {
  await mockSignedIn(page, CODES);
  await mockPaymentMeans(page);
  const sent: { act: string; body: Record<string, unknown> }[] = [];
  await page.route(`${API}/invoices**`, (route) =>
    route.fulfill({ json: { items: [row], total: 1, page: 0, pageSize: 50 } }),
  );
  await page.route(`${API}/invoices/inv-1`, (route) =>
    route.fulfill({ json: row }),
  );
  for (const act of ['receipt', 'reconcile', 'remittance']) {
    await page.route(`${API}/invoices/inv-1/${act}`, (route) => {
      sent.push({
        act,
        body: route.request().postDataJSON() as Record<string, unknown>,
      });
      return route.fulfill({ status: 201, json: row });
    });
  }
  await page.route(`${API}/reference-data/currencies`, (route) =>
    route.fulfill({
      json: [
        {
          id: 'c1',
          code: 'JOD',
          nameEn: 'Jordanian dinar',
          nameAr: 'دينار أردني',
        },
        { id: 'c2', code: 'USD', nameEn: 'US dollar', nameAr: 'دولار أمريكي' },
      ],
    }),
  );
  await page.goto(path);
  return sent;
}

test('each instalment shows its three dates and offers the step it waits for', async ({
  page,
}) => {
  const day = '2026-12-20T00:00:00.000Z';
  const done = {
    collectedAmount: '360.000',
    outstandingAmount: '0.000',
    collectedAt: day,
  };
  const sent = await open(
    page,
    invoice({
      instalments: [
        part(1, { ...done, reconciledAt: day }),
        part(2, done),
        part(3, { collectedAmount: '100.000', outstandingAmount: '260.000' }),
      ],
      movements: [received()],
    }),
  );
  const row = (n: number) => page.locator(`[data-instalment-row="${n}"]`);
  await expect(row(1)).toContainText('لم تُورَّد بعد');
  await expect(row(3)).toContainText('قُبض منها JOD 100.000');
  await expect(page.locator('[data-movement="RECEIPT"]')).toContainText(
    'حساب الأمانة',
  );

  // Module 8 — the whole instalment goes, with its tax, on the day and under the reference written.
  const remit = page.locator('[data-remittance-form="inv-1"]');
  await expect(remit.locator('[data-remittance-goes]')).toHaveAttribute(
    'data-remittance-goes',
    '360.000',
  );
  await remit.getByLabel('مرجع التحويل').fill('TRF-9001');
  await remit
    .locator('[data-record-remittance="inv-1"][data-instalment="1"]')
    .click();
  await expect.poll(() => sent.length).toBe(1);
  await page.locator('[data-reconcile="inv-1"][data-instalment="2"]').click();
  await expect.poll(() => sent.length).toBe(2);
  expect(sent[0]).toMatchObject({
    act: 'remittance',
    body: {
      instalmentId: 'n-1',
      reference: 'TRF-9001',
      means: 'bank_transfer',
    },
  });
  expect(String(sent[0].body['transferredOn'])).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(sent[1]).toEqual({ act: 'reconcile', body: { instalmentId: 'n-2' } });
  // The receipt form offers the third only: nothing is owed on the other two.
  await expect(page.locator('[data-outstanding]')).toContainText('260.000');
});

test('on a phone each movement and each instalment is read whole, and its amount is cut by no edge', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, invoice({ movements: [received()] }));
  for (const [table, amount] of [
    ['invoice-movements', '360.000'],
    ['invoice-instalments', '360.000'],
  ] as const) {
    const figure = page
      .getByTestId(table)
      .locator('[data-cell-label="المبلغ"]')
      .first();
    await expect(figure).toContainText(amount);
    const box = await figure.evaluate((cell) => {
      const at = cell.getBoundingClientRect();
      const inside = cell.closest('div[tabindex]')!.getBoundingClientRect();
      return at.left >= inside.left - 1 && at.right <= inside.right + 1;
    });
    expect(box, table).toBe(true);
  }
});

test('a payment in dollars keeps its currency, its rate, the day and the source', async ({
  page,
}) => {
  const sent = await open(page, invoice());
  const form = page.locator('[data-collection-form="inv-1"]');
  const which = await openDropdown(
    form
      .locator('div')
      .filter({ has: page.locator('[data-receipt-instalment]') })
      .last(),
  );
  await which.locator('[data-pick-option]').nth(1).click();
  await page.locator('[data-receipt-foreign="false"]').click();
  await form.getByLabel('مبلغ الدفعة').fill('100');
  await form.getByLabel('المرجع').fill('USD-1');
  await page.locator('[data-record-receipt="inv-1"]').click();
  // The four boxes are needed once it is not dinars, and nothing was sent.
  await expect(form.getByText('اختر عملة الدفع من القائمة.')).toBeVisible();
  expect(sent).toEqual([]);

  await form.locator('[data-receipt-currency]').selectOption('USD');
  await form.getByLabel('سعر الصرف').fill('0.7095');
  await form.getByLabel('تاريخ السعر').fill('2026-12-20');
  await form.getByLabel('مصدر السعر').fill('نشرة البنك المركزي');
  await expect(page.locator('[data-receipt-in-dinars]')).toContainText(
    'JOD 70.950',
  );
  await page.locator('[data-record-receipt="inv-1"]').click();
  await expect
    .poll(() => sent)
    .toEqual([
      {
        act: 'receipt',
        body: {
          instalmentId: 'n-2',
          amount: '100',
          method: 'bank_transfer',
          reference: 'USD-1',
          currency: 'USD',
          exchangeRate: '0.7095',
          rateDate: '2026-12-20',
          rateSource: 'نشرة البنك المركزي',
        },
      },
    ]);
});

test('a movement in another currency prints what was handed over and its rate', async ({
  page,
}) => {
  await open(
    page,
    paidAtOnce({
      ...invoice(),

      movements: [
        received({
          amount: '100.000',
          currency: 'USD',
          amountInJod: '70.900',
          exchangeRate: '0.709',
          rateDate: '2026-12-19T00:00:00.000Z',
          rateSource: 'نشرة البنك المركزي',
        }),
      ],
      instalments: [part(1, { amount: '1080.000' })],
    }),
  );
  const line = page.locator('[data-movement-rate]');
  for (const piece of ['USD 100.000', '0.709', 'نشرة البنك المركزي']) {
    await expect(line).toContainText(piece);
  }
});

test('the invoice list offers one button a step, on the first instalment that waits', async ({
  page,
}) => {
  const day = '2026-12-20T00:00:00.000Z';
  const done = {
    collectedAmount: '360.000',
    outstandingAmount: '0.000',
    collectedAt: day,
  };
  await open(
    page,
    invoice({
      instalments: [part(1, done), part(2, done), part(3)],
      remittedAmount: '0.000',
    }),
    '/invoices',
  );
  await expect(page.locator('[data-reconcile="inv-1"]')).toHaveText(/الدفعة 1/);
  await expect(page.locator('[data-open-receipt="inv-1"]')).toBeVisible();
});

test.describe('raising an invoice in parts', () => {
  const POLICY = {
    id: 'pol-1',
    issuedPremium: '1000.000',
    currency: 'JOD',
    status: 'ACTIVE',
  };

  test('equal parts a month apart, that must add up, and a reason where compulsory motor is split', async ({
    page,
  }) => {
    await mockSignedIn(page, [
      'opportunity.read',
      'policy.read',
      'invoice.create',
      'client-accounting.read',
    ]);
    const sent: Record<string, unknown>[] = [];
    await page.route(`${API}/**`, (route) => {
      const url = new URL(route.request().url());
      if (url.pathname.startsWith('/auth')) return route.fallback();
      if (url.pathname === '/opportunities/opp-1') {
        return route.fulfill({
          json: {
            id: 'opp-1',
            customerId: 'cust-1',
            insuranceProgramId: 'prog-1',
            isRenewal: false,
            status: 'PLACEMENT',
            targetPremiumThreshold: null,
            createdByUserId: 'user-1',
            createdAt: '2026-09-01T00:00:00.000Z',
            updatedAt: '2026-09-08T00:00:00.000Z',
            rfqs: [],
            context: {
              insuranceProgramId: 'prog-1',
              customerId: 'cust-1',
              customerLegalName: LONG,
              insuranceProgramName: 'المركبات',
              lines: [],
            },
          },
        });
      }
      if (url.pathname === '/policies') {
        return route.fulfill({
          json: { items: [POLICY], total: 1, page: 0, pageSize: 50 },
        });
      }
      if (url.pathname === '/invoices' && route.request().method() === 'POST') {
        const body = route.request().postDataJSON() as Record<string, unknown>;
        sent.push(body);
        return body.splitReason
          ? route.fulfill({ status: 201, json: invoice() })
          : route.fulfill({
              status: 422,
              json: {
                code: 'COMPULSORY_MOTOR_SPLIT_NEEDS_A_REASON',
                message: 'x',
              },
            });
      }
      if (url.pathname === '/invoices') {
        return route.fulfill({
          json: { items: [], total: 0, page: 0, pageSize: 50 },
        });
      }
      return route.fulfill({ status: 404, json: { message: 'none' } });
    });
    await page.goto('/opportunities/opp-1?tab=finance');
    await page.locator('[data-tab="finance"]').click();
    const form = page
      .locator('form')
      .filter({ has: page.getByTestId('finance-issue-invoice') });
    await form.getByLabel('مبلغ الضريبة').fill('80');
    await form.locator('[data-instalment-count]').selectOption('3');
    await form.getByLabel('تاريخ استحقاق الدفعة 1').fill('2027-01-31');
    await expect(form.getByLabel('تاريخ استحقاق الدفعة 2')).toHaveValue(/28/);
    await expect(form.locator('[data-schedule-sum]')).toContainText(
      'وهو مبلغ الفاتورة',
    );

    await form.getByLabel('مبلغ الدفعة 2').fill('360.001');
    await expect(form.locator('[data-schedule-sum]')).toContainText(
      'JOD 1,080.001',
    );
    await expect(page.getByTestId('finance-issue-invoice')).toBeDisabled();
    await form.getByLabel('مبلغ الدفعة 2').fill('360.000');

    await page.getByTestId('finance-issue-invoice').click();
    await expect(form.locator('[data-split-warning]')).toBeVisible();
    await form
      .getByLabel('سبب تقسيم')
      .fill('اتفق المكتب مع العميل على ثلاث دفعات');
    await page.getByTestId('finance-issue-invoice').click();
    await expect.poll(() => sent.length).toBe(2);
    expect(sent[1]).toMatchObject({
      policyId: 'pol-1',
      taxAmount: '80',
      splitReason: 'اتفق المكتب مع العميل على ثلاث دفعات',
      instalments: [
        { amount: '360.000', dueDate: '2027-01-31' },
        { amount: '360.000', dueDate: '2027-02-28' },
        { amount: '360.000', dueDate: '2027-03-31' },
      ],
    });
    expect(sent[1]).not.toHaveProperty('dueDate');
  });
});

test('part paid to the office and part straight to the insurer: each sentence stands on its own line', async ({
  page,
}) => {
  await open(
    page,
    invoice({
      instalments: [
        part(1, {
          collectedAmount: '200.000',
          outstandingAmount: '60.000',
          paidDirect: [
            { amount: '100.000', paidOn: '2026-12-20T00:00:00.000Z' },
          ],
        }),
        part(2),
        part(3, { premiumAmount: '333.334' }),
      ],
    }),
  );
  const direct = page.locator('[data-instalment-paid-direct]');
  await expect(direct).toBeVisible();
  // The two ran into one another on the live picture: «…780.000دفع العميل…».
  expect(await direct.evaluate((el) => getComputedStyle(el).display)).toBe(
    'block',
  );
});
