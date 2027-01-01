import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { difference, everyScreen, FINANCE } from './support/ledger-fixtures';
import { serve } from './support/money-fixtures';

/**
 * OWNER DECISION 252/14-ب — two different figures for one insurer (its statement, and the insurers' list): each
 * screen says what it counts, and shows the difference and its cause with a link to it.
 */
const PATH = '/insurer-accounting/differences';
const READERS = [
  ...FINANCE,
  'insurer-accounting.read',
  'client-accounting.read',
];
const list = {
  asOf: '2026-12-31T00:00:00.000Z',
  currency: 'JOD',
  rows: [
    {
      insurerId: 'ins-1',
      insurerName: 'Jordan Insurance',
      insurerNameAr: 'شركة التأمين الأردنية',
      outstandingAmount: '1180.000',
      outstandingCount: 1,
      oldestCollectedAt: '2026-12-20T00:00:00.000Z',
      oldestDaysOutstanding: 11,
      remittedAmount: '0.000',
      remittedCount: 0,
    },
  ],
  totals: {
    outstandingAmount: '1180.000',
    outstandingCount: 1,
    remittedAmount: '0.000',
    remittedCount: 0,
    insurerCount: 1,
  },
};
const answers = (items: object[] = [difference]) => ({
  ...everyScreen,
  '/insurer-accounting/payables': list,
  [PATH]: { asOf: '2026-12-31', items },
});
const block = (page: Page) => page.getByTestId('insurer-differences');
const noSideways = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth <=
      document.documentElement.clientWidth,
  );
const SCREENS = [
  ['the list', '/insurer-accounting'],
  ['the statement', '/ledger/reports?tab=insurer&insurer=ins-1'],
] as const;

for (const width of [1440, 390]) {
  for (const [name, address] of SCREENS) {
    test(`${name} at ${String(width)}: the two figures, the difference, its cause and the way to it`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await serve(page, answers(), READERS);
      await page.goto(address);
      await expect(block(page)).toContainText(
        'كشف الشركة يعدّ كل ما دفعه العملاء',
      );
      await expect(
        block(page).locator('[data-fact="difference"]'),
      ).toContainText('1,180.000');
      const cause = block(page).locator('[data-cause="PART_PAID"]');
      // Two hundred of them are not poured on the screen: five, and the rest when asked for.
      await expect(cause.getByRole('listitem')).toHaveCount(5);
      await expect(cause.getByRole('link').first()).toBeVisible();
      await cause.getByRole('button', { name: /اعرض الكل/ }).click();
      await expect(cause.getByRole('listitem')).toHaveCount(200);
      expect(await noSideways(page)).toBe(true);
      const found = await new AxeBuilder({ page })
        .include('[data-testid="insurer-differences"]')
        .analyze();
      expect(
        found.violations.filter((v) =>
          ['serious', 'critical'].includes(v.impact ?? ''),
        ),
      ).toEqual([]);
    });
  }
}

test('no difference is said in words, and one that could not be read offers to try again', async ({
  page,
}) => {
  await serve(page, answers([]), READERS);
  await page.goto('/insurer-accounting');
  await expect(block(page)).toContainText('لا فرق بينهما الآن.');
  await serve(page, { ...answers(), [PATH]: 'fail' }, READERS);
  await page.reload();
  await expect(
    page.getByRole('button', { name: 'حاول مرة أخرى' }),
  ).toBeVisible();
  // The list itself stands: one block that failed does not take the screen with it.
  await expect(page.getByRole('cell').first()).toBeVisible();
});

test('who reads one of the two screens alone is given no link to the other', async ({
  page,
}) => {
  await serve(page, answers(), ['insurer-accounting.read']);
  await page.goto('/insurer-accounting');
  await expect(block(page).getByRole('heading', { level: 3 })).toBeVisible();
  await expect(
    block(page).getByRole('heading', { level: 3 }).getByRole('link'),
  ).toHaveCount(0);
});
