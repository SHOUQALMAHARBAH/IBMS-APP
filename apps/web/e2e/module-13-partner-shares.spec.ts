import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { API, LONG, paged, serve } from './support/money-fixtures';
import {
  balances,
  PARTNER_PAY,
  PARTNER_READ,
  partnerBalance,
  partnerStatement,
  paymentLine,
  policyShares,
  shareLine,
} from './support/partner-share-fixtures';
import { MEANS } from './support/payment-means';

/** MODULE 13 part 2 — a partner broker's share, on the screens of this office. FIXTURES, not the api. */
const LIST = '/partner-shares';
const ONE = '/partner-shares/partners/pb-1';
interface Sent {
  method: string;
  path: string;
  body: Record<string, unknown>;
}
async function writes(page: Page, refuse?: object): Promise<Sent[]> {
  const sent: Sent[] = [];
  await page.route(
    (url) =>
      url.origin === API &&
      /^\/(partner-shares|co-brokerage-agreements)/.test(url.pathname),
    (route) => {
      const asked = route.request();
      if (asked.method() === 'GET') return route.fallback();
      sent.push({
        method: asked.method(),
        path: new URL(asked.url()).pathname,
        body: (asked.postDataJSON() ?? {}) as Record<string, unknown>,
      });
      return refuse
        ? route.fulfill({ status: 409, json: refuse })
        : route.fulfill({
            status: 201,
            json: {
              id: 'pay-2',
              voucherId: 'v-10',
              voucherNumber: 'ص-عام-2027-1',
              amount: '28.000',
            },
          });
    },
  );
  return sent;
}
const noSideways = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth <=
      document.documentElement.clientWidth,
  );

test('the list says what is left for each partner first, and opens his statement', async ({
  page,
}) => {
  await serve(
    page,
    { [LIST]: balances(), [ONE]: partnerStatement() },
    PARTNER_READ,
  );
  await page.goto('/partner-shares');
  const card = page.locator('[data-partner="pb-1"]');
  await expect(card.locator('[data-fact="left"]')).toContainText('28.000');
  await expect(card.locator('[data-fact="owed"]')).toContainText(
    'العمولة المقبوضة',
  );
  await card.getByRole('link').click();
  await expect(page).toHaveURL(/\/partner-shares\/pb-1\?series=GENERAL/);
  const due = page.locator('[data-partner-line="s-1"]');
  await expect(due).toContainText(/40٪ من JOD\s120\.000/);
  await expect(due).toContainText(/للمكتب JOD\s72\.000/);
  await expect(page.getByTestId('partner-statement-xlsx')).toBeVisible();
  await expect(page.getByTestId('partner-statement-pdf')).toBeVisible();
  // Whoever only reads has no act on the page.
  await expect(page.getByTestId('partner-statement')).not.toContainText('سجّل');
});

test('empty, failed and refused: each says what to do next', async ({
  page,
}) => {
  await serve(page, { [LIST]: balances([]) }, [
    ...PARTNER_READ,
    'co-brokerage.manage',
  ]);
  await page.goto('/partner-shares');
  await expect(page.getByTestId('partner-shares-empty')).toContainText(
    'سجّل اتفاقية وساطة مشتركة',
  );
  await expect(
    page.getByTestId('partner-shares-empty').getByRole('link'),
  ).toHaveAttribute('href', '/co-brokerage');

  await serve(page, { [LIST]: 'fail' }, PARTNER_READ);
  await page.goto('/partner-shares');
  await expect(page.locator('main')).toContainText('حاول مرة أخرى');

  await serve(page, {}, ['financial-report.view']);
  await page.goto('/partner-shares');
  await expect(page.getByTestId('partner-shares-refused')).toBeVisible();
  await page.goto('/partner-shares/pb-1');
  await expect(page.getByTestId('partner-shares-refused')).toBeVisible();
});

test('a payment sends its book, its amount, its means and, when he invoiced, his invoice', async ({
  page,
}) => {
  await serve(
    page,
    { [ONE]: partnerStatement(), '/money-settings/payment-means': MEANS },
    PARTNER_PAY,
  );
  const sent = await writes(page);
  await page.goto('/partner-shares/pb-1');
  await page.getByTestId('partner-pay-open').click();
  const panel = page.getByTestId('partner-panel');
  // What is left is there already; the means is his to choose.
  await expect(panel.getByTestId('partner-amount')).toHaveValue('28.000');
  await panel.getByTestId('partner-money-submit').click();
  expect(sent).toHaveLength(0);
  await panel.getByTestId('partner-means').selectOption('bank_transfer');
  await panel.getByTestId('partner-means-reference').fill('TRF-77');
  await panel.getByTestId('partner-has-invoice').check();
  await panel.getByTestId('partner-money-submit').click();
  // The invoice was said to exist, so its number and its day are asked for.
  await expect(panel).toContainText('أدخل رقم الفاتورة.');
  expect(sent).toHaveLength(0);
  await panel.getByTestId('partner-invoice-number').fill('EINV-5');
  await panel.locator('input[name="invoiceIssuedOn"]').fill('2026-12-30');
  await panel.getByTestId('partner-money-submit').click();
  await expect(panel).toBeHidden();
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({
    method: 'POST',
    path: `${ONE}/payments`,
    body: {
      series: 'GENERAL',
      amount: '28.000',
      means: 'bank_transfer',
      reference: 'TRF-77',
      invoiceNumber: 'EINV-5',
      invoiceIssuedOn: '2026-12-30',
    },
  });
  await expect(page.locator('body')).toContainText('ص-عام-2027-1');
});

test('an amount above what is left keeps the form, with the figure in the sentence', async ({
  page,
}) => {
  await serve(
    page,
    { [ONE]: partnerStatement(), '/money-settings/payment-means': MEANS },
    PARTNER_PAY,
  );
  await writes(page, {
    statusCode: 409,
    code: 'PARTNER_SHARE_MORE_THAN_OWED',
    message: 'more',
    params: { الباقي: '28.000 د.أ' },
  });
  await page.goto('/partner-shares/pb-1');
  await page.getByTestId('partner-pay-open').click();
  const panel = page.getByTestId('partner-panel');
  await panel.getByTestId('partner-amount').fill('90.000');
  await panel.getByTestId('partner-means').selectOption('bank_transfer');
  await panel.getByTestId('partner-means-reference').fill('TRF-78');
  await panel.getByTestId('partner-money-submit').click();
  await expect(panel).toContainText('والمبلغ الذي كتبته أكبر منه');
  await expect(panel.getByTestId('partner-amount')).toHaveValue('90.000');
});

test('a commission that went back: he owes the office, and that is the act offered', async ({
  page,
}) => {
  await serve(
    page,
    {
      [ONE]: partnerStatement(
        [
          shareLine({
            kind: 'REVERSED',
            change: '-48.000',
            balance: '-20.000',
          }),
        ],
        {
          totals: {
            ...partnerStatement().totals,
            left: '0.000',
            toGiveBack: '20.000',
          },
        },
      ),
      '/money-settings/payment-means': MEANS,
    },
    PARTNER_PAY,
  );
  const sent = await writes(page);
  await page.goto('/partner-shares/pb-1');
  await expect(page.getByTestId('partner-pay-open')).toBeHidden();
  await page.getByTestId('partner-given-back-open').click();
  const panel = page.getByTestId('partner-panel');
  await expect(panel.getByTestId('partner-amount')).toHaveValue('20.000');
  await expect(panel.getByTestId('partner-has-invoice')).toBeHidden();
  await panel.getByTestId('partner-means').selectOption('bank_transfer');
  await panel.getByTestId('partner-means-reference').fill('IN-1');
  await panel.getByTestId('partner-money-submit').click();
  await expect(panel).toBeHidden();
  expect(sent[0].path).toBe(`${ONE}/given-back`);
});

test('his invoice is recorded after the payment, and a cancelled payment asks for none', async ({
  page,
}) => {
  await serve(
    page,
    {
      [ONE]: partnerStatement([
        paymentLine(),
        { ...paymentLine({ id: 'pay-c', cancelled: true }), id: 's-c' },
        {
          ...paymentLine({
            id: 'pay-i',
            invoice: {
              number: 'EINV-1',
              issuedOn: '2026-12-29',
              taxAmount: '3.200',
              fileName: 'invoice.pdf',
            },
          }),
          id: 's-i',
        },
      ]),
    },
    PARTNER_PAY,
  );
  const sent = await writes(page);
  await page.goto('/partner-shares/pb-1');
  await expect(page.locator('[data-partner-line="s-c"]')).toContainText(
    'أُلغي سندها',
  );
  await expect(page.getByTestId('partner-invoice-record-pay-c')).toBeHidden();
  await expect(page.locator('[data-partner-invoice="EINV-1"]')).toContainText(
    '3.200',
  );
  await expect(page.getByTestId('partner-invoice-open-pay-i')).toBeVisible();
  await page.getByTestId('partner-invoice-record-pay-1').click();
  const panel = page.getByTestId('partner-panel');
  await panel.getByTestId('partner-invoice-number').fill('EINV-9');
  await panel.locator('input[name="invoiceIssuedOn"]').fill('2026-12-30');
  await panel.getByTestId('partner-invoice-submit').click();
  await expect(panel).toBeHidden();
  expect(sent[0]).toMatchObject({
    path: '/partner-shares/payments/pay-1/invoice',
    body: { invoiceNumber: 'EINV-9', invoiceIssuedOn: '2026-12-30' },
  });
});

test('his tax number is saved from the page', async ({ page }) => {
  await serve(page, { [ONE]: partnerStatement() }, PARTNER_PAY);
  const sent = await writes(page);
  await page.goto('/partner-shares/pb-1');
  await page.getByTestId('partner-tax-number-open').click();
  await page.getByTestId('partner-tax-number').fill('12345678');
  await page.getByTestId('partner-tax-number-submit').click();
  await expect(page.getByTestId('partner-panel')).toBeHidden();
  expect(sent[0]).toMatchObject({
    method: 'PUT',
    path: `${ONE}/tax-number`,
    body: { taxNumber: '12345678' },
  });
});

const agreement = (over: object = {}) => ({
  id: 'co-1',
  customer: { id: 'cust-1', name: 'عميل تجريبي' },
  insurer: { id: 'ins-1', legalName: 'Jordan Insurance', legalNameAr: null },
  subject: 'عمل مشترك',
  otherBrokerName: 'الأمانة للوساطة (تجريبي)',
  conditions: {
    otherBrokerLicensed: {
      met: true,
      missingReason: null,
      licenseNumber: 'DEMO-0101',
      licenseExpiresOn: '2027-06-30',
      licenseExpired: false,
    },
    customerConsent: {
      met: false,
      missingReason: 'لاحقاً مع العميل',
      paper: null,
    },
    insurerConsent: {
      met: false,
      missingReason: 'لاحقاً من الشركة',
      paper: null,
    },
    signedAgreement: {
      met: true,
      missingReason: null,
      paper: { documentId: 'doc-1', fileName: 'agreement.pdf' },
    },
  },
  conditionsMet: 2,
  duties: null,
  ourSharePercent: '60',
  otherSharePercent: '40',
  partner: { id: 'pb-1', name: 'الأمانة للوساطة (تجريبي)' },
  signedOn: '2026-11-20',
  policies: [],
  splitIsFixed: false,
  recordedByName: null,
  recordedAt: '2026-12-02T08:00:00.000Z',
  updatedAt: '2026-12-02T08:00:00.000Z',
  ...over,
});
const agreements = (items: object[]) => ({
  mayManage: true,
  choices: {
    lines: [],
    insurers: [],
    partners: [
      {
        id: 'pb-1',
        name: 'الأمانة للوساطة (تجريبي)',
        licenseNumber: 'DEMO-0101',
      },
    ],
  },
  tab: 'incomplete',
  counts: { incomplete: items.length, complete: 0 },
  ...paged(items),
});

test('an agreement: a policy is chosen for it, and one that is not signed says what it lacks', async ({
  page,
}) => {
  await serve(
    page,
    {
      '/co-brokerage-agreements': agreements([
        agreement(),
        agreement({ id: 'co-2', signedOn: null, ourSharePercent: null }),
      ]),
      '/co-brokerage-agreements/papers/unattached': {
        days: 7,
        mayAttach: true,
        items: [],
      },
      '/co-brokerage-agreements/co-1/policies': [
        {
          id: 'pol-1',
          policyNumber: 'POL-2026-0001',
          insuranceLine: 'Property',
          insuranceLineAr: 'الممتلكات',
          issued: true,
          issuedOn: '2026-11-25',
          sharedAlready: true,
        },
      ],
    },
    ['co-brokerage.manage'],
  );
  const sent = await writes(page);
  await page.goto('/co-brokerage');
  await expect(page.locator('[data-share-needs="co-2"]')).toContainText(
    'يوم توقيعها، النسبتان',
  );
  await page.getByTestId('share-policy-co-1').click();
  const panel = page.getByTestId('share-policy-panel');
  await panel.getByTestId('share-policy-choice').selectOption('pol-1');
  await expect(panel.getByTestId('share-policy-already')).toBeVisible();
  await panel.getByTestId('share-policy-submit').click();
  await expect(panel).toBeHidden();
  expect(sent[0]).toMatchObject({
    path: '/co-brokerage-agreements/co-1/policies',
    body: { policyId: 'pol-1' },
  });
});

test('once a policy is issued its split is fixed, and one that is not issued can be taken off', async ({
  page,
}) => {
  await serve(
    page,
    {
      '/co-brokerage-agreements': agreements([
        agreement({
          splitIsFixed: true,
          policies: [
            {
              splitId: 'sp-1',
              id: 'pol-1',
              policyNumber: 'POL-1',
              issued: true,
              governsFrom: null,
            },
            {
              splitId: 'sp-2',
              id: 'pol-2',
              policyNumber: null,
              issued: false,
              governsFrom: null,
            },
          ],
        }),
      ]),
      '/co-brokerage-agreements/papers/unattached': {
        days: 7,
        mayAttach: true,
        items: [],
      },
    },
    ['co-brokerage.manage'],
  );
  const sent = await writes(page);
  await page.goto('/co-brokerage');
  await expect(page.getByTestId('shared-policy-withdraw-pol-1')).toBeHidden();
  await page.getByTestId('shared-policy-withdraw-pol-2').click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'نعم، أزِلها' })
    .click();
  await expect(page.getByRole('dialog')).toBeHidden();
  expect(sent[0].path).toBe(
    '/co-brokerage-agreements/co-1/policies/sp-2/withdraw',
  );
  await page.getByTestId('co-complete-co-1').click();
  await expect(page.getByTestId('co-our-share')).toBeDisabled();
  await expect(page.getByTestId('co-their-share')).toBeDisabled();
  await expect(page.getByTestId('co-signed-on')).toBeDisabled();
});

test('a partner known before is chosen from the list and keeps his own account', async ({
  page,
}) => {
  await serve(
    page,
    {
      '/co-brokerage-agreements': agreements([]),
      '/co-brokerage-agreements/papers/unattached': {
        days: 7,
        mayAttach: true,
        items: [],
      },
    },
    ['co-brokerage.manage'],
  );
  await page.goto('/co-brokerage');
  await page.getByTestId('co-brokerage-new').click();
  await expect(page.getByTestId('co-other-broker')).toBeVisible();
  await page.getByTestId('co-partner').selectOption('pb-1');
  await expect(page.getByTestId('co-other-broker')).toBeHidden();
  await expect(page.getByTestId('co-licence-number')).toHaveValue('DEMO-0101');
});

test('a very long name and two hundred movements fit at 390, and both pages pass the checker', async ({
  page,
}) => {
  const many = Array.from({ length: 25 }, (_, i) =>
    shareLine({ id: `s-${i}` }),
  );
  const named = { ...partnerBalance().partner, name: LONG };
  await serve(
    page,
    {
      [LIST]: balances([partnerBalance({ partner: named })]),
      [ONE]: { ...partnerStatement(many), partner: named, total: 200 },
      '/partner-shares/policies/pol-1': policyShares(),
    },
    PARTNER_PAY,
  );
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    for (const address of ['/partner-shares', '/partner-shares/pb-1']) {
      await page.goto(address);
      await expect(page.locator('[data-fact]').first()).toBeVisible();
      expect(await noSideways(page), `${address} ${width}`).toBe(true);
      const found = await new AxeBuilder({ page }).analyze();
      expect(
        found.violations.filter(
          (v) => v.impact === 'serious' || v.impact === 'critical',
        ),
        address,
      ).toEqual([]);
    }
  }
  await expect(page.locator('[data-partner-line]')).toHaveCount(25);
});
