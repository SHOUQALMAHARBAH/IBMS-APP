import { expect, test, type Page } from '@playwright/test';
import { expectNone } from './support/anchored';
import { insurerShareOf } from './support/instalments';
import { mockPaymentMeans } from './support/payment-means';
import { mockSignedIn } from './support/signed-in';

/**
 * MODULE 8 part 3 item 8, and what was left of module 7 (owner decisions 241/1 and 241/3) — one transfer
 * covers several instalments of one insurer and says which; what goes is premium, tax and fees.
 */
const API = 'http://localhost:4000';
const LONG =
  'شركة ناصر للتجارة والمقاولات العامة والاستيراد والتصدير محدودة المسؤولية';

const waiting = (n: number, over: Record<string, unknown> = {}) => ({
  instalmentId: `n-${n}`,
  sequence: n,
  instalmentCount: 3,
  invoiceId: 'inv-1',
  invoiceNumber: { series: 'GENERAL', year: 2026, sequence: 14 },
  isOpeningBalance: false,
  createdAt: '2026-12-01T00:00:00.000Z',
  customerLegalName: 'شركة ناصر للتجارة',
  policyNumber: 'POL-2026-0042',
  insurerId: 'ins-1',
  insurerName: 'Jordan Insurance',
  insurerNameAr: 'شركة التأمين الأردنية',
  collectedAt: '2026-12-10T09:00:00.000Z',
  insurerShare: insurerShareOf({
    premium: '333.333',
    tax: '53.333',
    fees: '6.667',
  }),
  partlyRemitted: false,
  setAgainstCommission: false,
  reconciled: true,
  deadline: {
    lawDueOn: null,
    lawWorkingDays: null,
    agreementDueOn: null,
    agreementWords: null,
    dueOn: null,
    daysLeft: null,
    pressing: false,
  },
  ...over,
});

async function open(
  page: Page,
  rows: object[] | 'fail',
  codes = ['remittance.record'],
) {
  await mockSignedIn(page, codes);
  await mockPaymentMeans(page);
  const sent: Record<string, unknown>[] = [];
  await page.route(
    `${API}/insurer-transfers/instalments-to-remit**`,
    (route) =>
      rows === 'fail'
        ? route.fulfill({ status: 500, json: { message: 'boom' } })
        : route.fulfill({ json: rows }),
  );
  await page.route(`${API}/insurer-transfers`, (route) => {
    sent.push(route.request().postDataJSON() as Record<string, unknown>);
    return route.fulfill({
      status: 201,
      json: {
        voucherId: 'v-1',
        voucherNumber: '2026/7',
        repeated: false,
        totalAmount: '786.666',
        lines: [],
      },
    });
  });
  await page.goto('/insurer-transfers');
  return sent;
}

test('one transfer covers the instalments ticked, and names each of them', async ({
  page,
}) => {
  const sent = await open(page, [
    waiting(1),
    waiting(2),
    waiting(3, {
      insurerId: 'ins-2',
      insurerName: 'Arab Orient',
      insurerNameAr: 'الشرق العربي للتأمين',
      instalmentId: 'm-1',
    }),
  ]);
  const card = page.locator('[data-transfer-insurer="ins-1"]');
  await expect(card).toContainText('شركة التأمين الأردنية');
  // What goes is the whole share: premium + tax + fees, to the fils.
  await expect(
    card.locator('[data-instalment-to-remit="n-1"] [data-goes]'),
  ).toHaveAttribute('data-goes', '393.333');
  // The other insurer has a card of its own: one transfer never mixes two.
  await expect(page.locator('[data-transfer-insurer="ins-2"]')).toContainText(
    'الشرق العربي للتأمين',
  );

  await card.locator('[data-record-transfer="ins-1"]').click();
  const panel = page.getByTestId('insurer-transfer-panel');
  await expect(panel.locator('[data-transfer-chosen]')).toHaveAttribute(
    'data-transfer-chosen',
    '2',
  );
  await expect(panel).toContainText(/786\.666/);

  // Without its reference the transfer is not sent, and the box says so.
  await panel.getByTestId('record-insurer-transfer').click();
  const reference = panel.getByLabel('مرجع التحويل');
  await expect(reference).toHaveAttribute('aria-invalid', 'true');
  expect(sent).toHaveLength(0);

  await reference.fill('TRF-2026-118');
  await panel.getByTestId('record-insurer-transfer').click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toMatchObject({
    instalmentIds: ['n-1', 'n-2'],
    reference: 'TRF-2026-118',
    means: 'bank_transfer',
  });
  expect(String(sent[0]['transferredOn'])).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  await expect(page.getByTestId('insurer-transfer-toast')).toContainText(
    '2026/7',
  );
});

test('the day of a transfer is not before the last collection among what was chosen, nor after today', async ({
  page,
}) => {
  await open(page, [
    waiting(1),
    waiting(2, { collectedAt: '2026-12-18T21:30:00.000Z' }),
  ]);
  await page.locator('[data-record-transfer="ins-1"]').click();
  const day = page
    .getByTestId('insurer-transfer-panel')
    .locator('input[name="transferredOn"]');
  // 21:30 UTC on the 18th is the 19th in Jordan: the day is the office's, not the server's.
  await expect(day).toHaveAttribute('data-date-min', '2026-12-19');
  await expect(day).toHaveAttribute('data-date-max', /^\d{4}-\d{2}-\d{2}$/);
});

test('an instalment whose premium went before says «باقٍ لشركة التأمين», and only what is left goes', async ({
  page,
}) => {
  const sent = await open(page, [
    waiting(1, {
      instalmentCount: 1,
      partlyRemitted: true,
      insurerShare: insurerShareOf({
        premium: '1000.000',
        tax: '160.000',
        fees: '20.000',
        sent: '1000.000',
      }),
    }),
  ]);
  const row = page.locator('[data-instalment-to-remit="n-1"]');
  await expect(row.locator('[data-left-for-insurer]')).toHaveText(
    'باقٍ لشركة التأمين',
  );
  await expect(row.locator('[data-goes]')).toHaveAttribute(
    'data-goes',
    '180.000',
  );
  await row.getByRole('checkbox').check();
  await page.locator('[data-record-transfer="ins-1"]').click();
  const panel = page.getByTestId('insurer-transfer-panel');
  await panel.getByLabel('مرجع التحويل').fill('TRF-LEFT-1');
  await panel.getByTestId('record-insurer-transfer').click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toMatchObject({ instalmentIds: ['n-1'] });
});

test('a premium the insurer took from the commission says that a transfer pays it twice (module 9)', async ({
  page,
}) => {
  await open(page, [waiting(1, { setAgainstCommission: true }), waiting(2)]);
  await expect(
    page.locator(
      '[data-instalment-to-remit="n-1"] [data-set-against-commission]',
    ),
  ).toHaveText(
    'أخذت الشركة هذا القسط من عمولة المكتب قبل أن يدفعه العميل. توريده الآن يدفعه لها مرّتين.',
  );
  await expect(page.locator('[data-set-against-commission]')).toHaveCount(1);
});

test('nothing waiting says what comes next; a failed load says so; and without the code the screen is refused', async ({
  page,
}) => {
  await open(page, []);
  const none = page.getByTestId('insurer-transfers-none');
  await expect(none).toContainText('لا توجد دفعة تنتظر التوريد الآن.');
  await expect(
    none.getByRole('link', { name: 'افتح الفواتير' }),
  ).toHaveAttribute('href', '/invoices');

  await open(page, 'fail');
  // A fault of ours is said in the owner's own sentence for it, never as a status or a code.
  await expect(page.getByTestId('insurer-transfers-failed')).toHaveText(
    'حدث خطأ ما — حاول مرة أخرى.',
  );

  await open(page, [waiting(1)], ['client-accounting.read']);
  await expect(page.getByTestId('insurer-transfers-refused')).toBeVisible();
  await expectNone(
    page.locator('[data-record-transfer]'),
    page.getByTestId('insurer-transfers-refused'),
  );
});

test('a very long name and two hundred rows stay inside a phone', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(
    page,
    Array.from({ length: 200 }, (_, i) =>
      waiting(1, {
        instalmentId: `n-${i}`,
        invoiceId: `inv-${i}`,
        customerLegalName: LONG,
      }),
    ),
  );
  await expect(
    page.locator('[data-instalment-to-remit="n-199"]'),
  ).toBeAttached();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  const widest = await page
    .locator('[data-transfer-insurer="ins-1"]')
    .evaluate((el) => el.getBoundingClientRect().right);
  expect(widest).toBeLessThanOrEqual(390);
});
