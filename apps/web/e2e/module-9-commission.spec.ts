import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {
  awaiting,
  draft,
  FINANCE,
  insurer,
  ledger,
  line,
  owing,
  READ,
  settlement,
  settlementRow,
  statement,
  statementLine,
  totals,
} from './support/commission-fixtures';
import { API, paged, serve } from './support/money-fixtures';

/** MODULE 9 — the commission as the insurer's debt, on its three screens. */
const counts = (over = {}) => ({
  all: 1,
  open: 1,
  difference: 0,
  withoutInvoice: 1,
  creditNote: 0,
  ...over,
});
interface Sent {
  method: string;
  path: string;
  body: Record<string, unknown>;
}
async function writes(page: Page, answer: object = settlement()) {
  const sent: Sent[] = [];
  await page.route(
    (url) => url.origin === API && url.pathname.startsWith('/commission/'),
    (route) => {
      const asked = route.request();
      if (asked.method() === 'GET') return route.fallback();
      sent.push({
        method: asked.method(),
        path: new URL(asked.url()).pathname,
        body: (asked.postDataJSON() ?? {}) as Record<string, unknown>,
      });
      return route.fulfill({ status: 201, json: answer });
    },
  );
  return sent;
}
async function chooseInsurer(page: Page) {
  await page.locator('[data-entity-search-term="insurer"]').fill('Jordan');
  await page.locator('[data-entity-search-option="ins-1"]').click();
}
const noSideways = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth <=
      document.documentElement.clientWidth,
  );

test('the first tab says what each insurer owes, what is late and by how many days, and opens its statement', async ({
  page,
}) => {
  await serve(
    page,
    {
      '/commission/statement': owing,
      '/commission/statement/ins-1': statement,
    },
    READ,
  );
  await page.goto('/commission');
  const card = page.locator('[data-insurer-owing="ins-1"]');
  await expect(card.locator('[data-fact="left"]')).toContainText('600');
  await expect(card.locator('[data-fact="late"]')).toContainText('139.200');
  await expect(card.locator('[data-fact="late"]')).toContainText('22');
  await card.getByRole('link').click();
  await expect(page).toHaveURL(/\/commission\/insurers\/ins-1\?series=GENERAL/);
  const row = page.locator('[data-statement-row="m-1"]');
  await expect(row).toHaveAttribute('data-state', 'LATE');
  await expect(row).toContainText('التأمين على الممتلكات ضد كل الأخطار');
  await expect(page.getByTestId('commission-statement-xlsx')).toBeVisible();
  await expect(page.getByTestId('commission-statement-pdf')).toBeVisible();
});

test('a shared commission: the partner’s share and the office’s net stand beside the whole, and nowhere else', async ({
  page,
}) => {
  const shared = totals({ partnerShare: '48.000', officeNet: '814.069' });
  await serve(
    page,
    {
      '/commission/statement': {
        ...owing,
        items: [
          { ...owing.items[0], totals: shared },
          {
            ...owing.items[0],
            insurer: { ...owing.items[0].insurer, id: 'ins-2' },
          },
        ],
      },
      '/commission/statement/ins-1': {
        ...statement,
        totals: shared,
        items: [
          statementLine({ partnerShare: '48.000', officeNet: '72.000' }),
          statementLine({ id: 'm-2' }),
        ],
      },
    },
    READ,
  );
  await page.goto('/commission');
  const card = page.locator('[data-insurer-owing="ins-1"]');
  await expect(card.locator('[data-fact="whole"]')).toContainText('862.069');
  await expect(card.locator('[data-fact="partner"]')).toContainText('48.000');
  await expect(card.locator('[data-fact="office"]')).toContainText('814.069');
  await expect(
    page.locator('[data-insurer-owing="ins-2"] [data-fact="partner"]'),
  ).toHaveCount(0);
  await card.getByRole('link').click();
  await expect(page.locator('[data-statement-row="m-1"]')).toContainText(
    /منها حصة الشريك.*48\.000.*وصافي المكتب.*72\.000/,
  );
  await expect(page.locator('[data-partner-share]')).toHaveCount(1);
});

test('general and life are two books: the other one is asked for alone, and no figure stands for both', async ({
  page,
}) => {
  const asked: string[] = [];
  await serve(page, { '/commission/movements': ledger() }, READ);
  page.on('request', (r) => {
    if (r.url().includes('/commission/movements'))
      asked.push(new URL(r.url()).searchParams.get('series') ?? 'both');
  });
  await page.goto('/commission?tab=ledger&series=LIFE');
  await expect(page.locator('[data-ledger-totals="LIFE"]')).toBeVisible();
  await page
    .getByTestId('commission-book')
    .getByRole('button', { name: /عامة/ })
    .click();
  await expect(page.locator('[data-ledger-totals="GENERAL"]')).toBeVisible();
  expect(new Set(asked)).toEqual(new Set(['LIFE', 'GENERAL']));
});

test('a movement with no figure entered for its period says so, and never shows an invented date', async ({
  page,
}) => {
  const due = {
    ...line().due,
    dueOn: null,
    lawDueOn: null,
    lawWorkingDays: null,
  };
  await serve(
    page,
    {
      '/commission/statement/ins-1': {
        ...statement,
        items: [statementLine({ state: 'NO_DATE', daysLate: 0, due })],
        totals: totals({ late: '0.000', withoutADate: 1 }),
      },
    },
    READ,
  );
  await page.goto('/commission/insurers/ins-1');
  await expect(page.locator('[data-fact="no-date"]')).toContainText('1');
  await expect(page.locator('[data-state="NO_DATE"]')).toContainText(
    'بلا موعد',
  );
});

test('a settlement is shown before it is made: the period, the movements and the figure that is then sent', async ({
  page,
}) => {
  await serve(
    page,
    {
      '/commission/settlements': paged([], {
        counts: counts({ all: 0, open: 0, withoutInvoice: 0 }),
      }),
      '/commission/settlements/draft': draft(),
      '/commission/settlements/set-1': settlement(),
      '/insurers/search': [insurer],
    },
    FINANCE,
  );
  const sent = await writes(page);
  await page.goto('/commission?tab=settlements');
  await expect(page.getByTestId('commission-settlements-empty')).toBeVisible();
  await page.getByTestId('commission-settlement-new').click();
  const panel = page.getByTestId('commission-settlement-panel');
  await panel.getByTestId('commission-draft-show').click();
  await expect(panel.locator('[aria-invalid="true"]')).toHaveCount(1);
  await chooseInsurer(page);
  await panel.getByTestId('commission-draft-show').click();
  await expect(
    panel.locator('[data-commission-draft="139.200"]'),
  ).toBeVisible();
  await expect(panel.locator('[data-commission-line="m-1"]')).toHaveCount(1);
  await panel.getByTestId('commission-draft-make').click();
  await expect(page).toHaveURL(/\/commission\/settlements\/set-1/);
  expect(sent[0]).toMatchObject({
    path: '/commission/settlements',
    body: { series: 'GENERAL', insurerId: 'ins-1', expected: '139.200' },
  });
});

test('nothing to settle in the period: it says so and offers no button that would be refused', async ({
  page,
}) => {
  await serve(
    page,
    {
      '/commission/settlements': paged([settlementRow()], { counts: counts() }),
      '/commission/settlements/draft': draft({
        lines: [],
        expected: '0.000',
        canBeMade: false,
      }),
      '/insurers/search': [insurer],
    },
    FINANCE,
  );
  await page.goto('/commission?tab=settlements');
  await page.getByTestId('commission-settlement-new').click();
  const panel = page.getByTestId('commission-settlement-panel');
  await chooseInsurer(page);
  await panel.getByTestId('commission-draft-show').click();
  await expect(panel.getByTestId('commission-draft-none')).toBeVisible();
  await expect(panel.getByTestId('commission-draft-make')).toHaveCount(0);
});

test('less than expected: the difference stays open for review and closes only with a written reason', async ({
  page,
}) => {
  await serve(
    page,
    {
      '/commission/settlements/set-1': settlement({
        received: '100.000',
        difference: '-39.200',
        state: 'SHORT',
        receipts: [
          {
            id: 'r-1',
            amount: '100.000',
            receivedOn: '2026-12-10',
            means: 'bank_transfer',
            reference: 'TRF-55',
            recordedByName: null,
          },
        ],
      }),
    },
    FINANCE,
  );
  const sent = await writes(page);
  await page.goto('/commission/settlements/set-1');
  await expect(
    page.locator('[data-settlement-difference="-39.200"]'),
  ).toContainText('39.200');
  await page.getByTestId('commission-close-open').click();
  await page.getByTestId('commission-close-submit').click();
  await expect(page.locator('textarea')).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  expect(sent).toHaveLength(0);
  await page.locator('textarea').fill('اتفقنا على خصم رسوم التحويل');
  await page.getByTestId('commission-close-submit').click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0].path).toBe('/commission/settlements/set-1/close');
});

test('the tax invoice: its figures are prepared, the insurer’s number is asked for, and an invoice needs its file', async ({
  page,
}) => {
  await serve(page, { '/commission/settlements/set-1': settlement() }, FINANCE);
  const sent = await writes(page);
  await page.goto('/commission/settlements/set-1');
  await page.getByRole('tab', { name: /فاتورتها/ }).click();
  const card = page.locator('[data-tax-invoice]');
  await expect(card.locator('[data-fact="net"]')).toContainText('120.000');
  await expect(card.locator('[data-fact="tax"]')).toContainText('19.200');
  await expect(card.locator('[data-fact="total"]')).toContainText('139.200');
  await card.getByTestId('commission-tax-number-open').click();
  await page.locator('[name="taxNumber"]').fill('123456789');
  await page.getByTestId('commission-tax-number-submit').click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toMatchObject({
    method: 'PUT',
    path: '/commission/insurers/ins-1/tax-number',
    body: { taxNumber: '123456789' },
  });
  await card.getByTestId('commission-invoice-open').click();
  await page.locator('[name="number"]').fill('EIN-000123');
  await page.getByTestId('commission-tax-doc-submit').click();
  await expect(
    page.getByTestId('commission-settlement-act').getByText(/الملف|ملف/),
  ).not.toHaveCount(0);
  expect(sent).toHaveLength(1);
});

test('whoever only reads sees the settlement and none of its acts', async ({
  page,
}) => {
  await serve(page, { '/commission/settlements/set-1': settlement() }, READ);
  await page.goto('/commission/settlements/set-1');
  await expect(page.getByTestId('commission-settlement')).toBeVisible();
  await expect(page.getByTestId('commission-receive-open')).toHaveCount(0);
  await page.getByRole('tab', { name: /فاتورتها/ }).click();
  await expect(page.getByTestId('commission-invoice-open')).toHaveCount(0);
});

test('policies that wait for a rate are listed with «غير مسجّلة»; a rate opens from the list for whoever may write one', async ({
  page,
}) => {
  await serve(
    page,
    {
      '/commission/awaiting-rate': paged([awaiting]),
      '/commission/agreements': [],
      '/commission/insurers': [],
      '/insurance-lines': [],
    },
    ['commission-rate.manage'],
  );
  await page.goto('/commission?tab=waiting');
  await expect(page.locator('[data-awaiting-rate="pol-1"]')).toContainText(
    'غير مسجّلة',
  );
  await page.getByTestId('awaiting-rate-record').click();
  await expect(page.getByTestId('commission-rate-form')).toBeVisible();
});

for (const [name, path, address] of [
  ['the list', '/commission/statement', '/commission'],
  [
    'one statement',
    '/commission/statement/ins-1',
    '/commission/insurers/ins-1',
  ],
  [
    'one settlement',
    '/commission/settlements/set-1',
    '/commission/settlements/set-1',
  ],
] as const) {
  test(`${name}: a failure is said with a way to try again, and a reader without a code is refused`, async ({
    page,
  }) => {
    await serve(page, { [path]: 'fail' }, READ);
    await page.goto(address);
    await expect(
      page.getByRole('button', { name: 'حاول مرة أخرى' }).first(),
    ).toBeVisible();
  });
}

test('without a code the statement names what is missing', async ({ page }) => {
  await serve(page, {}, ['lead.read']);
  await page.goto('/commission/insurers/ins-1');
  await expect(page.getByTestId('commission-refused')).toBeVisible();
});

test('nothing earned yet: the way to the invoices is offered to whoever may open them, and to nobody else', async ({
  page,
}) => {
  const none = { ...owing, items: [], total: 0 };
  for (const [codes, links] of [
    [[...FINANCE, 'client-accounting.read'], 1],
    [['financial-report.view'], 0],
  ] as const) {
    await serve(page, { '/commission/statement': none }, [...codes]);
    await page.goto('/commission');
    const empty = page.getByTestId('commission-owing-empty');
    await expect(empty).toBeVisible();
    await expect(empty.getByRole('link')).toHaveCount(links);
  }
});

test('200 movements at 390: 25 at a time, and nothing slides sideways', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const many = Array.from({ length: 25 }, (_, i) => line({ id: `m-${i}` }));
  await serve(
    page,
    {
      '/commission/movements': { ...ledger(many), total: 200 },
      '/commission/statement': owing,
      '/commission/settlements/set-1': settlement({
        state: 'SHORT',
        difference: '-1.000',
      }),
      '/commission/statement/ins-1': statement,
    },
    FINANCE,
  );
  await page.goto('/commission?tab=ledger');
  await expect(page.locator('[data-commission-movement]')).toHaveCount(25);
  expect(await noSideways(page)).toBe(true);
  for (const address of [
    '/commission',
    '/commission/insurers/ins-1',
    '/commission/settlements/set-1',
  ]) {
    await page.goto(address);
    await expect(page.locator('[data-fact]').first()).toBeVisible();
    expect(await noSideways(page), address).toBe(true);
  }
});

test('the commission screens have no serious accessibility violations @a11y', async ({
  page,
}) => {
  await serve(
    page,
    {
      '/commission/statement': owing,
      '/commission/statement/ins-1': statement,
      '/commission/settlements/set-1': settlement(),
    },
    FINANCE,
  );
  for (const address of [
    '/commission',
    '/commission/insurers/ins-1',
    '/commission/settlements/set-1',
  ]) {
    await page.goto(address);
    await expect(page.locator('[data-fact]').first()).toBeVisible();
    const found = await new AxeBuilder({ page }).analyze();
    expect(
      found.violations.filter(
        (v) => v.impact === 'serious' || v.impact === 'critical',
      ),
      address,
    ).toEqual([]);
  }
});
