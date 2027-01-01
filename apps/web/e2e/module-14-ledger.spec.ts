import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {
  accountLedger,
  acts,
  chart,
  entry,
  everyScreen,
  FINANCE,
  MANAGER,
  periods,
  refusedFile,
  request,
  requests,
  rules,
  twoHundredRows,
} from './support/ledger-fixtures';
import { API, paged, serve } from './support/money-fixtures';

/** MODULE 14 — the double-entry ledger, on its three screens. */
const TABS = [
  '/ledger?tab=entries',
  '/ledger?tab=requests',
  '/ledger?tab=waiting',
  '/ledger/setup?tab=accounts',
  '/ledger/setup?tab=rules',
  '/ledger/setup?tab=periods',
  '/ledger/reports?tab=trial',
  '/ledger/reports?tab=income',
  '/ledger/reports?tab=balance',
  '/ledger/reports?tab=account&account=a-trust',
  '/ledger/reports?tab=insurer&insurer=ins-1',
  '/ledger/reports?tab=equity',
];
/** Where the drawn panel of each tab is known by, in the same order. */
const DRAWN = [
  '[data-entry-row="2026/7"]',
  '[data-ledger-request="r-1"]',
  '[data-waiting="PREMIUM_SENT"]',
  '[data-chart-account="1100"]',
  '[data-rule="PREMIUM_SENT.FROM_TRUST"]',
  '[data-ledger-month="2026-11"]',
  '[data-trial="1100"]',
  '[data-amount-of="5100"]',
  '[data-amount-of="2100"]',
  '[data-account-line]',
  '[data-book="PREMIUMS"]',
  '[data-testid="ledger-net-equity"]',
];
const noSideways = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth <=
      document.documentElement.clientWidth,
  );

for (const width of [1440, 390]) {
  test(`every tab is drawn at ${String(width)} inside the window, and passes the accessibility check`, async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height: 900 });
    await serve(page, everyScreen, [...FINANCE, ...MANAGER]);
    for (const [i, address] of TABS.entries()) {
      await page.goto(address);
      await expect(page.locator(DRAWN[i]).first(), address).toBeVisible();
      expect(await noSideways(page), address).toBe(true);
      const found = await new AxeBuilder({ page }).analyze();
      expect(
        found.violations.map((v) => `${address}: ${v.id}`),
        address,
      ).toEqual([]);
    }
  });
}

for (const width of [1440, 390]) {
  test(`two hundred rows with long names and large figures stay whole at ${String(width)}`, async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height: 900 });
    await serve(page, twoHundredRows, [...FINANCE, ...MANAGER]);
    for (const [address, row, count] of [
      ['/ledger/setup?tab=accounts', '[data-chart-account]', 200],
      ['/ledger?tab=entries', '[data-entry-row]', 25],
      ['/ledger/reports?tab=trial', '[data-trial]', 200],
      ['/ledger/reports?tab=balance', '[data-amount-of]', 200],
      [
        '/ledger/reports?tab=insurer&insurer=ins-1',
        '[data-book] tbody tr',
        600,
      ],
    ] as const) {
      await page.goto(address);
      await expect(page.locator(row).nth(count - 1), address).toBeAttached();
      expect(await noSideways(page), address).toBe(true);
      // A figure is read whole: none is wider than the cell it stands in.
      const cut = await page.evaluate(
        () =>
          [...document.querySelectorAll('td')].filter(
            (td) => td.scrollWidth > td.clientWidth + 1,
          ).length,
      );
      expect(cut, address).toBe(0);
    }
  });
}

test('a customer’s own statement is one press from the insurer’s, for who may prepare it', async ({
  page,
}) => {
  const link = page.getByRole('link', { name: 'كشف حساب عميل' });
  await serve(page, everyScreen, ['ledger.read', 'customer-statement.prepare']);
  await page.goto('/ledger/reports?tab=insurer');
  await expect(link).toHaveAttribute('href', '/customer-statements');
  await serve(page, everyScreen, ['ledger.read']);
  await page.goto('/ledger/reports?tab=insurer');
  await expect(page.getByTestId('ledger-insurer')).toBeVisible();
  await expect(link).toHaveCount(0);
});

test('an account that did not move in the days asked for still says its balance', async ({
  page,
}) => {
  await serve(
    page,
    {
      ...everyScreen,
      '/ledger/accounts/a-trust/lines': {
        ...accountLedger,
        ...paged([]),
        opening: '1180.000',
        closing: '1180.000',
      },
    },
    FINANCE,
  );
  await page.goto('/ledger/reports?tab=account&account=a-trust');
  const shown = page.locator('[data-ledger-account="1100"]');
  await expect(shown.getByText('الرصيد أول المدة')).toBeVisible();
  await expect(
    shown.getByText(/مدين\s.*1,180\.000|1,180\.000.*مدين/),
  ).toHaveCount(2);
  await expect(shown).toContainText('لا قيود على هذا الحساب في هذه الأيام.');
});

test('an office with no accounts is told no chart is put there, and how to begin', async ({
  page,
}) => {
  await serve(page, { '/ledger/accounts': { items: [] } }, FINANCE);
  await page.goto('/ledger/setup');
  await expect(page.getByTestId('ledger-chart-empty')).toContainText(
    'لا يضع النظام دليلاً جاهزاً',
  );
  await expect(page.locator('[data-chart-account]')).toHaveCount(0);
  await expect(page.getByTestId('chart-new')).toBeVisible();
  await expect(page.getByTestId('chart-import')).toBeVisible();
});

test('an account: an empty form names each box, and a used one changes its names only and is retired, not deleted', async ({
  page,
}) => {
  await serve(page, { '/ledger/accounts': { items: chart } }, FINANCE);
  const sent = await acts(page, chart[0]);
  await page.goto('/ledger/setup');
  await page.getByTestId('chart-new').click();
  await page.getByTestId('chart-save').click();
  for (const box of ['chart-code', 'chart-name-ar'])
    await expect(page.getByTestId(box)).toHaveAttribute('aria-invalid', 'true');
  expect(sent).toEqual([]);
  await page.keyboard.press('Escape');

  await page.locator('[data-edit-account="1100"]').click();
  await expect(page.getByTestId('chart-only-names')).toBeVisible();
  await expect(page.getByTestId('chart-code')).toHaveCount(0);
  await expect(page.getByTestId('chart-delete')).toHaveCount(0);
  await page.getByTestId('chart-retire').click();
  await expect
    .poll(() => sent.map((s) => s.path))
    .toEqual(['/ledger/accounts/a-trust/retire']);
});

test('a file with mistakes takes nothing in, and every line says each of its reasons', async ({
  page,
}) => {
  await serve(page, { '/ledger/accounts': { items: chart } }, FINANCE);
  await acts(page, refusedFile);
  await page.goto('/ledger/setup');
  await page.getByTestId('chart-import').click();
  await page.getByTestId('chart-file').setInputFiles({
    name: 'chart.xlsx',
    mimeType:
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: Buffer.from('PK'),
  });
  await page.getByTestId('chart-import-send').click();
  const line = page.locator('[data-refused="3"]');
  await expect(line.locator('[data-problem]')).toHaveCount(2);
  await expect(page.getByTestId('chart-refused')).toContainText(
    'لم يدخل شيء من الملف',
  );
});

test('a rule: the ones movements wait for come first, and it is saved as two accounts or as a reason', async ({
  page,
}) => {
  await serve(
    page,
    { '/ledger/accounts': { items: chart }, '/ledger/rules': rules() },
    FINANCE,
  );
  const sent = await acts(page, { posted: 2 });
  await page.goto('/ledger/setup?tab=rules');
  await expect(page.locator('[data-rule]')).toHaveCount(1);
  await page.locator('[data-edit-rule="PREMIUM_SENT.FROM_TRUST"]').click();
  await page.getByTestId('rule-debit').selectOption('a-ins');
  await page.getByTestId('rule-credit').selectOption('a-trust');
  await page.getByTestId('rule-save').click();
  await expect
    .poll(() => sent)
    .toEqual([
      {
        method: 'PUT',
        path: '/ledger/rules/PREMIUM_SENT/FROM_TRUST',
        body: { debitAccountId: 'a-ins', creditAccountId: 'a-trust' },
      },
    ]);
  await expect(page.getByText('دخل الدفتر 2 من القيود')).toBeVisible();
});

test('what waits says what it lacks, and opens the rule it waits for', async ({
  page,
}) => {
  await serve(page, everyScreen, FINANCE);
  await page.goto('/ledger?tab=waiting');
  const row = page.locator('[data-waiting="PREMIUM_SENT"]');
  await expect(row).toHaveAttribute('data-reason', 'NO_RULE');
  await expect(row).toContainText('توريد لشركة التأمين');
  await row.locator('[data-set-rule]').click();
  await expect(page).toHaveURL(/\/ledger\/setup\?.*kind=PREMIUM_SENT/);
  await expect(
    page.locator('[data-rule="PREMIUM_SENT.FROM_TRUST"]'),
  ).toBeVisible();
});

test('an entry opens beside the list with its two sides, and is only ever reversed', async ({
  page,
}) => {
  await serve(page, everyScreen, FINANCE);
  const sent = await acts(page, request({ kind: 'REVERSAL' }));
  await page.goto('/ledger');
  await page.locator('[data-open-entry="e-1"]').click();
  const panel = page.getByTestId('ledger-entry');
  await expect(panel.locator('[data-line="1100"]')).toContainText('1,180.000');
  await expect(panel.locator('[data-line="total"]')).toBeVisible();
  await page.getByTestId('ledger-reversal-open').click();
  await page.getByTestId('ledger-reversal-submit').click();
  await expect(page.getByTestId('ledger-reversal-reason')).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  await page.getByTestId('ledger-reversal-day').fill('2026-12-31');
  await page
    .getByTestId('ledger-reversal-reason')
    .fill('قُيّد على حساب غير الحساب الصحيح');
  await page.getByTestId('ledger-reversal-submit').click();
  await expect
    .poll(() => sent.map((s) => s.path))
    .toEqual(['/ledger/entries/e-1/reversal']);
});

test('an entry written by hand shows its difference until it balances, and goes for approval', async ({
  page,
}) => {
  await serve(page, everyScreen, FINANCE);
  const sent = await acts(page, request());
  await page.goto('/ledger?tab=requests');
  await page.getByTestId('ledger-write-entry').click();
  await page.getByTestId('ledger-entry-series').selectOption('GENERAL');
  await page.getByTestId('ledger-entry-day').fill('2026-12-31');
  await page.getByTestId('entry-account-1').selectOption('a-rent');
  await page.getByTestId('entry-debit-1').fill('450');
  await page.getByTestId('entry-account-2').selectOption('a-bank');
  await page.getByTestId('entry-credit-2').fill('440');
  const sums = page.getByTestId('ledger-entry-sums');
  await expect(sums).toHaveAttribute('data-balances', 'no');
  await expect(sums).toContainText('10.000');
  await page.getByTestId('entry-credit-2').fill('450');
  await expect(sums).toHaveAttribute('data-balances', 'yes');
  await page
    .getByTestId('ledger-entry-description')
    .fill('إيجار المكتب عن شهر كانون الأول');
  await page.getByTestId('ledger-entry-submit').click();
  await expect
    .poll(() => sent[0]?.body.lines)
    .toEqual([
      { accountId: 'a-rent', debit: '450' },
      { accountId: 'a-bank', credit: '450' },
    ]);
});

test('whoever wrote an entry is told another person approves it, and a refusal is asked for its reason', async ({
  page,
}) => {
  await serve(
    page,
    {
      '/ledger/requests': requests([
        request({ requestedByUserId: 'user-1' }),
        request({ id: 'r-2' }),
      ]),
    },
    MANAGER,
  );
  const sent = await acts(page, request({ decision: 'REFUSED' }));
  await page.goto('/ledger?tab=requests');
  await page
    .locator('[data-ledger-request="r-1"] [data-decide="APPROVED"]')
    .click();
  await expect(page.getByTestId('ledger-second-person')).toBeVisible();
  await page.keyboard.press('Escape');
  await page
    .locator('[data-ledger-request="r-2"] [data-decide="REFUSED"]')
    .click();
  await page.getByTestId('ledger-decide-submit').click();
  await expect(page.getByTestId('ledger-decision-reason')).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  expect(sent).toEqual([]);
});

test('a month with waiting movements closes with a written reason; the last closed one is opened by who may', async ({
  page,
}) => {
  await serve(page, everyScreen, [...FINANCE, 'ledger.period.reopen']);
  const sent = await acts(page, periods());
  await page.goto('/ledger/setup?tab=periods');
  await expect(page.locator('[data-reopen-month]')).toHaveCount(1);
  await page.locator('[data-close-month="2026-11"]').click();
  await expect(page.getByTestId('ledger-close-waiting')).toContainText('2');
  await page.getByTestId('ledger-period-submit').click();
  await expect(page.getByTestId('ledger-period-reason')).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  await page
    .getByTestId('ledger-period-reason')
    .fill('ننتظر سعر الصرف من البنك');
  await page.getByTestId('ledger-period-submit').click();
  await expect
    .poll(() => sent)
    .toEqual([
      {
        method: 'POST',
        path: '/ledger/periods/close',
        body: { month: '2026-11', reason: 'ننتظر سعر الصرف من البنك' },
      },
    ]);
});

test('a figure of a statement opens the entries behind it, and says how many movements it leaves out', async ({
  page,
}) => {
  await serve(page, everyScreen, FINANCE);
  await page.goto('/ledger/reports?tab=balance');
  await expect(page.getByTestId('ledger-still-waiting')).toContainText('2');
  await expect(page.getByTestId('ledger-basis')).toContainText(
    'العمولة المستحقة',
  );
  await page.goto('/ledger/reports?tab=trial');
  await page
    .locator('[data-trial="1100"] [data-account="1100"]')
    .first()
    .click();
  await expect(page).toHaveURL(/tab=account/);
  await expect(page.locator('[data-ledger-account="1100"]')).toBeVisible();
});

test('the days chosen for one statement stay when another tab is opened', async ({
  page,
}) => {
  const asked: string[] = [];
  await serve(page, everyScreen, FINANCE);
  page.on('request', (r) => {
    if (r.url().startsWith(`${API}/ledger/reports/`)) asked.push(r.url());
  });
  await page.goto('/ledger/reports?tab=trial');
  await page.getByTestId('ledger-report-year').selectOption('y-1');
  await expect.poll(() => asked.at(-1)).toContain('from=2026-01-01');
  await page.getByRole('tab', { name: 'قائمة الدخل' }).click();
  await expect.poll(() => asked.at(-1)).toContain('income-statement');
  expect(asked.at(-1)).toContain('from=2026-01-01');
});

test('net equity stands beside its article and says the required figure is the office’s own, with no verdict', async ({
  page,
}) => {
  await serve(page, everyScreen, FINANCE);
  await page.goto('/ledger/reports?tab=equity');
  const drawn = page.getByTestId('ledger-net-equity');
  await expect(drawn).toContainText('21/أ/12');
  await expect(drawn).toContainText('رقم يكتبه المكتب');
  await expect(drawn).toContainText('62');
  await expect(drawn).not.toContainText(/مخالف|ملتزم|غير كاف/);
});

test('a reader is offered no act on any tab, and the requests only by who writes or approves them', async ({
  page,
}) => {
  await serve(page, everyScreen, ['ledger.read']);
  await page.goto('/ledger?tab=requests');
  await expect(page.locator(DRAWN[0])).toBeVisible();
  await expect(page.getByRole('tab', { name: 'بانتظار الموافقة' })).toHaveCount(
    0,
  );
  for (const address of [TABS[3], TABS[4], TABS[5]]) {
    await page.goto(address);
    await expect(page.locator(DRAWN[TABS.indexOf(address)])).toBeVisible();
    await expect(
      page.locator(
        '[data-decide], [data-edit-account], [data-edit-rule], [data-close-month], [data-reopen-month], [data-testid="chart-new"], [data-testid="ledger-write-entry"], [data-testid="ledger-declare-year"]',
      ),
    ).toHaveCount(0);
  }
});

test('a list that fails says so and is asked for again', async ({ page }) => {
  await serve(page, { '/ledger/entries': 'fail' }, FINANCE);
  await page.goto('/ledger');
  await expect(page.getByTestId('money-load-failed')).toBeVisible();
  await page.route(
    (url) => url.origin === API && url.pathname === '/ledger/entries',
    (route) => route.fulfill({ json: paged([entry()]) }),
  );
  await page.getByRole('button', { name: 'حاول مرة أخرى' }).click();
  await expect(page.locator('[data-entry-row="2026/7"]')).toBeVisible();
});

test('one without the codes is told so on each of the three screens', async ({
  page,
}) => {
  await serve(page, {}, ['policy.read']);
  for (const [address, refused] of [
    ['/ledger', 'ledger-refused'],
    ['/ledger/setup', 'ledger-setup-refused'],
    ['/ledger/reports', 'ledger-reports-refused'],
  ]) {
    await page.goto(address);
    await expect(page.getByTestId(refused)).toBeVisible();
  }
});
