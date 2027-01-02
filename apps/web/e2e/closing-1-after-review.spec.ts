import { expect, test } from '@playwright/test';
import { permissionsForRoles } from './fixtures/role-permissions';
import {
  carriedByOffice,
  payment,
  serve,
  unpaid,
  unpaidPage,
} from './support/money-fixtures';
import { MEANS } from './support/payment-means';

/** What an independent review of the closing stage found on its screens, each with the way it is held now. */
const question = (id: string, over: object) => ({
  id,
  source: 'OFFICE',
  stopped: false,
  systemPromptAr: null,
  systemPrompt: null,
  prompt: id,
  promptAr: id,
  optional: false,
  ...over,
});
const version = {
  id: 'v-1',
  number: 1,
  publishedAt: '2027-01-01T08:00:00.000Z',
  publishedByName: 'سلمى الخطيب',
  bySystem: false,
  assessments: 0,
};

test('an option taken out and another written at the end keep one value each', async ({
  page,
}) => {
  const now = {
    kind: 'INDIVIDUAL',
    current: version,
    versions: [version],
    questions: [
      question('كيف يسكن العميل؟', {
        type: 'choice',
        options: [
          { value: 'a', label: 'ملك', labelAr: 'ملك' },
          { value: 'b', label: 'إيجار', labelAr: 'إيجار' },
        ],
      }),
    ],
  };
  await serve(page, { '/needs-questionnaires/INDIVIDUAL': now }, [
    'needs-questionnaire.manage',
  ]);
  const saved: {
    questions: { options: { value: string; labelAr: string }[] }[];
  }[] = [];
  await page.route(
    (url) => url.pathname === '/needs-questionnaires/INDIVIDUAL/versions',
    (route) => {
      saved.push(route.request().postDataJSON() as (typeof saved)[number]);
      return route.fulfill({ status: 201, json: now });
    },
  );
  await page.goto('/settings/needs-questionnaire');
  await page.getByTestId('question-edit').click();
  await page.getByTestId('question-options').fill('إيجار\nمع العائلة');
  await page.getByTestId('question-keep').click();
  await page.getByTestId('questionnaire-save').click();
  await expect.poll(() => saved.length).toBe(1);
  const [rent, family] = saved[0].questions[0].options;
  expect(rent).toMatchObject({ value: 'b', labelAr: 'إيجار' });
  expect(family.labelAr).toBe('مع العائلة');
  expect(['a', 'b']).not.toContain(family.value);
});

test('a premium the insurer was paid twice says what it gives back, and an approval nobody needs says so', async ({
  page,
}) => {
  const approved = payment({
    decision: 'APPROVED',
    decidedByName: 'سامر العبادي',
    decidedAt: '2026-12-22T08:00:00.000Z',
  });
  await serve(page, {
    '/unpaid-premiums': unpaidPage([
      unpaid({
        carried: {
          ...carriedByOffice([approved])!,
          payable: '0.000',
          paidTwice: '1180.000',
        },
      }),
    ]),
    '/money-settings/payment-means': MEANS,
  });
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/unpaid-premiums?state=carried');
    await expect(
      page.locator('[data-carried-paid-twice="1180.000"]'),
    ).toContainText('على الشركة أن تردّ للمكتب');
    await expect(page.locator('[data-carried-nothing-left]')).toBeVisible();
    await expect(page.locator('[data-carried-pay]')).toHaveCount(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    ).toBeLessThanOrEqual(0);
  }
});

test('going back within a list that is open is no return to it: from the menu it starts clean', async ({
  page,
}) => {
  const empty = { items: [], total: 0, page: 0, pageSize: 25 };
  await serve(
    page,
    { '/customers': empty, '/policies': empty },
    permissionsForRoles(['BRANCH_DEPARTMENT_MANAGER']),
  );
  await page.goto('/customers');
  const box = page.locator('main input[name="search"]').first();
  await box.fill('أحمد');
  await page.evaluate(() => history.pushState(null, '', '/customers?x=1'));
  await page.goBack();
  await expect(page).toHaveURL(/\/customers$/);
  // The same press whether the group of the menu is open or not.
  const menu = (path: string) =>
    page
      .locator(`[data-app-rail] a[href="${path}"]`)
      .first()
      .evaluate((a: HTMLElement) => a.click());
  await menu('/policies');
  await expect(page).toHaveURL(/\/policies$/);
  await menu('/customers');
  await expect(page).toHaveURL(/\/customers$/);
  await expect(box).toHaveValue('');
});
