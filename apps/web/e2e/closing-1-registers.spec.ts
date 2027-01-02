import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {
  activity,
  dataSet,
  inventoryPage,
  noSideways,
  oldActivity,
  ropaPage,
  serveRecords,
} from './support/closing-1-records';
import { API } from './support/money-fixtures';

/** CLOSING STAGE 1 — the register of processing, the data inventory, and a register as a file. FIXTURES. */
const OFFICER = ['ropa.manage'];
const ROPA = /^\/ropa-entries/;
const SETS = /^\/(data-inventory|information-assets)/;

test('a line of the register holds what the workbook asks, and nothing leaves half said', async ({
  page,
}) => {
  const sent = await serveRecords(
    page,
    ropaPage([activity(), oldActivity]),
    OFFICER,
    ROPA,
  );
  await page.goto('/ropa-entries');
  await expect(page.getByTestId('ropa-no-basis')).toContainText('1');
  await page.getByRole('button', { name: 'إضافة قيد' }).click();
  const form = page.getByTestId('ropa-form');
  await form.getByTestId('ropa-save').click();
  await expect(form).toContainText('اختر الأساس القانوني');
  await expect(form).toContainText('اختر القسم المسؤول');
  expect(sent).toHaveLength(0);

  await form.getByTestId('ropa-activity').fill('إرسال تذكير تجديد');
  await form.getByTestId('owner-department').selectOption('dep-1');
  await form.getByTestId('ropa-data').fill('الاسم، رقم الهاتف');
  await form.getByTestId('ropa-subjects').fill('العملاء');
  await form.getByTestId('ropa-purpose').fill('تذكير العميل قبل انتهاء وثيقته');
  await form.getByText('أمثلة تساعدك على الاختيار').click();
  await expect(form.getByTestId('ropa-basis-examples')).toContainText(
    'إصدار وثيقة تأمين مركبات: الضرورة التعاقدية.',
  );
  await form.getByTestId('ropa-basis').selectOption('CONTRACT');
  await form.getByTestId('ropa-recipients').fill('لا أحد خارج المكتب');
  await form.getByTestId('ropa-abroad').selectOption('NO');
  await form.getByTestId('ropa-security').fill('دخول كل موظف بحسابه');
  await form.getByTestId('ropa-save').click();
  await expect(form).toBeHidden();
  expect(sent[0]).toMatchObject({
    method: 'POST',
    path: '/ropa-entries',
    body: {
      ownerDepartmentId: 'dep-1',
      categoriesOfData: ['الاسم', 'رقم الهاتف'],
      subjectCategories: ['العملاء'],
      legalBasis: 'CONTRACT',
      crossBorderTransfer: false,
      securityControls: 'دخول كل موظف بحسابه',
    },
  });
});

test('an older line says what it lacks, and is reviewed from its own panel', async ({
  page,
}) => {
  const sent = await serveRecords(page, ropaPage([oldActivity]), OFFICER, ROPA);
  await page.goto('/ropa-entries');
  await page
    .getByRole('button', { name: 'معالجة مطالبة صحية مع شركة التأمين' })
    .click();
  const file = page.getByTestId('ropa-file');
  await expect(file).toContainText('لم يُسجَّل');
  await expect(file).toContainText('لم تُراجَع بعد');
  await file.getByTestId('ropa-review').click();
  await expect(file).toBeHidden();
  expect(sent).toEqual([
    { method: 'POST', path: '/ropa-entries/ropa-2/review', body: {} },
  ]);
});

test('a set of data is recorded, corrected and reviewed on its own screen', async ({
  page,
}) => {
  const sent = await serveRecords(
    page,
    inventoryPage([dataSet({ reviewDue: true, lastReviewedOn: null })]),
    OFFICER,
    SETS,
  );
  await page.goto('/data-inventory');
  await expect(
    page.getByRole('heading', { name: 'سجل جرد البيانات' }),
  ).toBeVisible();
  await page.getByTestId('data-set-new').click();
  const form = page.getByTestId('data-set-form');
  await form.getByTestId('data-set-save').click();
  await expect(form).toContainText('أدخل مكان الحفظ');
  expect(sent).toHaveLength(0);
  await form.getByTestId('data-set-name').fill('رواتب الموظفين');
  await form.getByTestId('owner-department').selectOption('dep-1');
  await form.getByTestId('data-set-grade').selectOption('HIGHLY_CONFIDENTIAL');
  await form.getByTestId('data-set-place').fill('خزانة المدير');
  await form.getByTestId('data-set-size').fill('نحو 30 ملفاً');
  await form.getByTestId('data-set-save').click();
  await expect(form).toBeHidden();
  expect(sent[0]).toMatchObject({
    method: 'POST',
    path: '/data-inventory',
    body: { storageLocation: 'خزانة المدير', approximateSize: 'نحو 30 ملفاً' },
  });
  await page.getByTestId('data-set-review-set-1').click();
  await expect.poll(() => sent[1]?.path).toBe('/data-inventory/set-1/review');
});

test('an asset that is a set of data leaves the list of assets for the inventory', async ({
  page,
}) => {
  const sent = await serveRecords(
    page,
    {
      '/information-assets': [
        {
          id: 'asset-1',
          name: 'قاعدة بيانات العملاء',
          assetType: 'customer_data',
          ownerUserId: 'user-2',
          ownerName: 'ليلى الزعبي',
          classification: 'CONFIDENTIAL',
          createdAt: '2026-09-01T09:00:00.000Z',
        },
      ],
    },
    ['information-asset.manage'],
    SETS,
  );
  await page.goto('/information-assets');
  await page.getByRole('button', { name: 'قاعدة بيانات العملاء' }).click();
  await page.getByRole('button', { name: 'انقله إلى السجل' }).click();
  await page.getByRole('button', { name: 'نعم، انقله' }).click();
  await expect
    .poll(() => sent[0])
    .toEqual({
      method: 'PATCH',
      path: '/information-assets/asset-1',
      body: { holdsPersonalData: true },
    });
});

test('a register is taken away as an Excel file under its own name', async ({
  page,
}) => {
  await serveRecords(page, ropaPage([activity()]), OFFICER, ROPA);
  await page.route(`${API}/privacy-registers/processing`, (route) =>
    route.fulfill({
      contentType:
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      body: 'PK fixture',
    }),
  );
  await page.goto('/ropa-entries');
  const download = page.waitForEvent('download');
  await page.getByTestId('register-file-processing').click();
  expect((await download).suggestedFilename()).toBe('سجل أنشطة المعالجة.xlsx');
});

for (const [path, answers] of [
  ['/ropa-entries', ropaPage([activity(), oldActivity])],
  ['/data-inventory', inventoryPage([dataSet()])],
] as const)
  for (const width of [1440, 390])
    test(`${path} at ${width}: nothing past the edge, and accessible`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await serveRecords(page, answers, OFFICER, ROPA);
      await page.goto(path);
      await expect(page.locator('[data-pipeline]').first()).toBeVisible();
      expect(await noSideways(page)).toBe(true);
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(
        violations.filter(
          ({ impact }) => impact === 'serious' || impact === 'critical',
        ),
      ).toEqual([]);
    });
