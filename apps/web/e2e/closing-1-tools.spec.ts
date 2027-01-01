import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { fieldGrades, MOTOR_FORM } from './support/closing-1-tools-fixtures';
import { API } from './support/money-fixtures';
import { pickByName } from './support/pick';
import { mockSignedIn } from './support/signed-in';

/** CLOSING STAGE 1, «الأدوات» — the table of every field and its grade. FIXTURES, not the api. */
async function arrive(
  page: Page,
  codes: readonly string[],
  total?: number,
): Promise<URL[]> {
  const asked: URL[] = [];
  await mockSignedIn(page, codes);
  await page.route(
    (url) => url.origin === API && url.pathname.startsWith('/field-grades'),
    (route) => {
      const address = new URL(route.request().url());
      asked.push(address);
      return address.pathname.endsWith('/file')
        ? route.fulfill({
            contentType: 'application/octet-stream',
            body: 'PK',
          })
        : route.fulfill({ json: fieldGrades(address, total) });
    },
  );
  await page.goto('/field-grades');
  return asked;
}
const row = (page: Page, id: string) =>
  page.locator(`[data-pipeline-row="${id}"]`);

test('the mark stands under the one grade a field holds, and the menu has its section', async ({
  page,
}) => {
  await arrive(page, ['field-grade.read', 'office-form.manage']);
  const health = row(page, 'CustomerDisability.needs');
  await expect(health.locator('td').nth(5)).toHaveText('✓');
  await expect(health.getByText('✓')).toHaveCount(1);
  await expect(
    row(page, 'item-1').getByRole('link', { name: 'رقم اللوحة' }),
  ).toHaveAttribute('href', `/settings/forms/${MOTOR_FORM}`);
  // A system field has nowhere to be changed.
  await expect(health.getByRole('link')).toHaveCount(0);
  await expect(
    page.locator('[data-nav-group="c1tNavGroupTools"]'),
  ).toContainText('الأدوات');
});

test('search, grade and record are asked of the api, and the file carries the same', async ({
  page,
}) => {
  const asked = await arrive(page, ['field-grade.read']);
  await expect(row(page, 'item-1')).toBeVisible();
  await expect(row(page, 'item-1').getByRole('link')).toHaveCount(0);
  await page.getByTestId('pipeline-stage-CONFIDENTIAL').click();
  await pickByName(page.getByTestId('field-grades-of'), 'عميل');
  await expect(row(page, 'Customer.legalName')).toBeVisible();
  await expect(row(page, 'Customer.industry')).toHaveCount(0);
  await page.getByTestId('field-grades-search').fill('الوطني');
  await expect(row(page, 'Customer.legalName')).toHaveCount(0);
  await expect(row(page, 'Customer.nationalIdEnc')).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByTestId('field-grades-file').click();
  expect((await download).suggestedFilename()).toBe('درجات سرّية الخانات.xlsx');
  const file = asked.find((url) => url.pathname.endsWith('/file'));
  expect(Object.fromEntries(file!.searchParams)).toEqual({
    q: 'الوطني',
    grade: 'CONFIDENTIAL',
    of: 'Customer',
  });
});

test('nothing found says so, and the next page is asked for', async ({
  page,
}) => {
  const asked = await arrive(page, ['field-grade.read'], 60);
  await page.locator('[data-pipeline-paging] button').last().click();
  await expect
    .poll(() => asked.some((url) => url.searchParams.get('page') === '1'))
    .toBe(true);
  await page.getByTestId('field-grades-search').fill('لا شيء');
  await expect(page.locator('main')).toContainText('غيّر البحث');
});

test('whoever may not read it is told so', async ({ page }) => {
  await arrive(page, ['customer.read']);
  await expect(page.getByTestId('field-grades-refused')).toBeVisible();
});

test('drawn at both widths, and read by the machine', async ({ page }) => {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await arrive(page, ['field-grade.read', 'office-form.manage']);
    await expect(row(page, 'item-1')).toBeVisible();
    const pictures = process.env.PICTURES;
    if (pictures) {
      await page.waitForTimeout(800);
      await page.screenshot({
        path: `${pictures}/field-grades-${width}.png`,
        fullPage: true,
      });
    }
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
    ).toBe(true);
  }
  const axe = await new AxeBuilder({ page }).include('main').analyze();
  expect(axe.violations).toEqual([]);
});
