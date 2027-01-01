import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { expectNone } from './support/anchored';
import {
  acts,
  chart,
  everyScreen,
  FINANCE,
  MANAGER,
  periods,
  request,
  requests,
} from './support/ledger-fixtures';
import { serve } from './support/money-fixtures';

/**
 * OWNER DECISION 252 on the ledger's screens: the opening balances out of Excel (9), an expense life and general
 * share (11), and a closed month that opens when a second person agrees (14-أ).
 */
const XLSX = {
  name: 'opening.xlsx',
  mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  buffer: Buffer.from('PK'),
};
const reopening = request({
  id: 'r-open',
  kind: 'REOPEN',
  series: null,
  entryDate: '2026-10-31',
  description: 'فاتورة كهرباء وصلت بعد الإقفال',
  lines: [],
  total: '0.000',
});
const shared = request({
  id: 'r-shared',
  series: null,
  lifePercent: '40.00',
  shares: [
    { series: 'GENERAL', total: '270.000', lines: [] },
    { series: 'LIFE', total: '180.000', lines: [] },
  ],
});
const opening = request({
  id: 'r-opening',
  kind: 'OPENING',
  description: 'أرصدة البداية يوم بدأ العمل على النظام',
});
const noSideways = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth <=
      document.documentElement.clientWidth,
  );

for (const width of [1440, 390]) {
  test(`the three kinds of request, their forms and the waiting month are drawn whole at ${String(width)}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await serve(
      page,
      {
        ...everyScreen,
        '/ledger/requests': requests([reopening, shared, opening]),
        '/ledger/periods': periods({
          reopening: {
            id: 'r-open',
            month: '2026-10',
            reason: reopening.description,
            askedAt: reopening.requestedAt,
            askedByName: reopening.requestedByName,
          },
        }),
      },
      [...FINANCE, ...MANAGER],
    );
    const sound = async (where: string) => {
      expect(await noSideways(page), where).toBe(true);
      const found = await new AxeBuilder({ page }).analyze();
      expect(
        found.violations.map((v) => `${where}: ${v.id}`),
        where,
      ).toEqual([]);
    };
    await page.goto('/ledger?tab=requests');
    const month = page.locator('[data-request-kind="REOPEN"]');
    await expect(month).toContainText('طلب فتح شهر');
    await expect(month).not.toContainText('0.000');
    await expect(
      page.locator('[data-ledger-request="r-shared"] [data-request-shares]'),
    ).toContainText('180.000');
    await sound('requests');
    await page.getByTestId('ledger-write-opening').click();
    await expect(page.getByTestId('opening-template')).toBeVisible();
    await sound('opening form');
    await page.goto('/ledger/setup?tab=periods');
    await expect(page.getByTestId('ledger-reopening-waits')).toContainText(
      'رنا الحداد',
    );
    await sound('periods');
  });
}

test('the opening balances are asked for with their day and their file, and nothing is sent with a box empty', async ({
  page,
}) => {
  await serve(page, everyScreen, FINANCE);
  const sent = await acts(page, { read: 4, refused: [], request: opening });
  // From the chart, where the accounts were just written, one press opens the form.
  await page.goto('/ledger/setup?tab=accounts');
  await page.getByTestId('chart-to-opening').click();
  await expect(page.getByTestId('opening-description')).toHaveValue(
    'أرصدة البداية يوم بدأ العمل على النظام',
  );
  await page.getByTestId('opening-send').click();
  await expect(page.getByTestId('opening-day')).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  expect(sent).toEqual([]);
  await page.getByTestId('opening-series').selectOption('GENERAL');
  await page.getByTestId('opening-day').fill('2026-10-31');
  await page.getByTestId('opening-file').setInputFiles(XLSX);
  await page.getByTestId('opening-send').click();
  await expect.poll(() => sent.map((s) => s.path)).toEqual(['/ledger/opening']);
  await expect(page.getByTestId('opening-send')).toHaveCount(0);
});

test('a file with mistakes takes nothing in: each line says its reasons, and the form stays as it was written', async ({
  page,
}) => {
  await serve(page, everyScreen, FINANCE);
  await acts(page, {
    read: 4,
    request: null,
    refused: [
      {
        line: 3,
        code: '5000',
        name: 'المصروفات',
        reasons: ['ACCOUNT_GATHERS', 'BOTH_SIDES'],
      },
    ],
  });
  await page.goto('/ledger?tab=requests&write=opening');
  await page.getByTestId('opening-series').selectOption('LIFE');
  await page.getByTestId('opening-day').fill('2026-10-31');
  await page.getByTestId('opening-file').setInputFiles(XLSX);
  await page.getByTestId('opening-send').click();
  await expect(page.locator('[data-refused="3"] [data-problem]')).toHaveCount(
    2,
  );
  await expect(page.getByTestId('opening-day')).toHaveValue('2026-10-31');
});

test('a shared expense shows the two parts before it is sent, and is sent with a percentage and no type', async ({
  page,
}) => {
  await serve(page, everyScreen, FINANCE);
  const sent = await acts(page, shared);
  await page.goto('/ledger?tab=requests');
  await page.getByTestId('ledger-write-entry').click();
  await page.getByTestId('ledger-entry-series').selectOption('SHARED');
  await page.getByTestId('ledger-entry-day').fill('2026-12-31');
  await page
    .getByTestId('ledger-entry-description')
    .fill('إيجار المكتب عن شهر كانون الأول');
  await page.getByTestId('entry-account-1').selectOption('a-rent');
  await page.getByTestId('entry-debit-1').fill('450');
  await page.getByTestId('entry-account-2').selectOption('a-bank');
  await page.getByTestId('entry-credit-2').fill('450');
  await page.getByTestId('ledger-entry-submit').click();
  await expect(page.getByTestId('ledger-entry-percent')).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  await page.getByTestId('ledger-entry-percent').fill('40');
  const parts = page.getByTestId('ledger-entry-shares');
  await expect(parts).toContainText('270.000');
  await expect(parts).toContainText('180.000');
  await page.getByTestId('ledger-entry-submit').click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0].body).toMatchObject({ lifePercent: '40' });
  expect(sent[0].body).not.toHaveProperty('series');
});

test('reopening: whoever closes asks with a reason, and while it waits nobody asks again', async ({
  page,
}) => {
  await serve(page, everyScreen, FINANCE);
  const sent = await acts(page, periods());
  await page.goto('/ledger/setup?tab=periods');
  await page.locator('[data-reopen-month="2026-10"]').click();
  await page.getByTestId('ledger-period-submit').click();
  await expect(page.getByTestId('ledger-period-reason')).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  await page
    .getByTestId('ledger-period-reason')
    .fill('فاتورة كهرباء وصلت بعد الإقفال');
  await page.getByTestId('ledger-period-submit').click();
  await expect
    .poll(() => sent.map((s) => [s.path, s.body.month]))
    .toEqual([['/ledger/periods/reopen', '2026-10']]);

  await serve(
    page,
    {
      '/ledger/accounts': { items: chart },
      '/ledger/periods': periods({
        reopening: {
          id: 'r-open',
          month: '2026-10',
          reason: reopening.description,
          askedAt: reopening.requestedAt,
          askedByName: null,
        },
      }),
    },
    FINANCE,
  );
  await page.goto('/ledger/setup?tab=periods');
  const waits = page.getByTestId('ledger-reopening-waits');
  await expect(waits.getByRole('link')).toHaveAttribute(
    'href',
    '/ledger?tab=requests',
  );
  await expectNone(page.locator('[data-reopen-month]'), waits);
});

test('each request is answered by who holds its code, and the button names what it does', async ({
  page,
}) => {
  const both = { '/ledger/requests': requests([reopening, request()]) };
  await serve(page, both, ['ledger.entry.approve']);
  await page.goto('/ledger');
  const entry = page.locator('[data-ledger-request="r-1"] [data-decide]');
  const month = page.locator('[data-ledger-request="r-open"] [data-decide]');
  await expect(entry).toHaveCount(2);
  await expectNone(month, entry.first());

  await serve(page, both, ['ledger.period.reopen']);
  const sent = await acts(page, { ...reopening, decision: 'APPROVED' });
  await page.goto('/ledger');
  await expect(month).toHaveCount(2);
  await expectNone(entry, month.first());
  await month.first().click();
  await expect(page.getByTestId('ledger-request-panel')).toContainText(
    'يُفتح الشهر فور موافقتك',
  );
  await expect(page.getByTestId('ledger-decide-submit')).toHaveText(
    'وافق على فتح الشهر',
  );
  await page.getByTestId('ledger-decide-submit').click();
  await expect
    .poll(() => sent.map((s) => s.path))
    .toEqual(['/ledger/requests/r-open/decision']);
});
