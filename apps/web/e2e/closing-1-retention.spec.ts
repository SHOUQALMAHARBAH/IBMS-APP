import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {
  certificate,
  destroyed,
  noSideways,
  PDF,
  retentionPage,
  servePapers,
  serveRecords,
} from './support/closing-1-records';

/** CLOSING STAGE 1, procedures 7 and 8 — the owner of a category and the certificate. FIXTURES, not the api. */
const OFFICER = ['retention.dispose.approve', 'retention-schedule.update'];
const MANAGER = ['retention.dispose.nominate', 'retention-schedule.read'];
const UNDER = /^\/(disposal-batches|retention-schedule)/;
const SCHEDULE = '/retention-disposal?tab=schedule';
const BATCHES = '/retention-disposal?tab=batches';

test('a category without an owner is given one', async ({ page }) => {
  const sent = await serveRecords(page, retentionPage(), OFFICER, UNDER);
  await page.goto(SCHEDULE);
  const row = page.locator('[data-category-owner="SettledClaimFile"]');
  await expect(row).toContainText('لم يُحدَّد');
  await expect(
    page.locator('[data-category-owner="CustomerFile"]'),
  ).toContainText('الإنتاج');
  await row.getByRole('button').click();
  await page.getByTestId('category-owner-save').click();
  await expect(page.getByTestId('category-owner-panel')).toContainText(
    'اختر القسم المسؤول',
  );
  await page.getByTestId('owner-department').selectOption('dep-2');
  await page.getByTestId('category-owner-save').click();
  await expect(page.getByTestId('owner-department')).toBeHidden();
  expect(sent).toEqual([
    {
      method: 'PATCH',
      path: '/retention-schedule/row-2/owner',
      body: { ownerDepartmentId: 'dep-2' },
    },
  ]);
});

test('whoever only reads the table is given no button on it', async ({
  page,
}) => {
  await serveRecords(page, retentionPage(), MANAGER, UNDER);
  await page.goto(SCHEDULE);
  const row = page.locator('[data-category-owner="SettledClaimFile"]');
  await expect(row).toBeVisible();
  await expect(row.getByRole('button')).toHaveCount(0);
});

test('the certificate asks only what the system cannot know', async ({
  page,
}) => {
  const sent = await serveRecords(
    page,
    retentionPage([destroyed()]),
    OFFICER,
    UNDER,
  );
  await page.goto(BATCHES);
  await page.getByRole('button', { name: 'إصدار الشهادة' }).click();
  const form = page.getByTestId('certificate-form');
  await form.getByTestId('certificate-issue').click();
  await expect(form).toContainText('أدخل موقع الإتلاف');
  expect(sent).toHaveLength(0);

  await form.getByTestId('certificate-by').selectOption('OFFICE');
  await expect(form.getByTestId('certificate-party')).toHaveCount(0);
  await form.getByTestId('answer-f004').fill('سرّي جداً');
  await form.getByTestId('answer-f007').selectOption('تمزيق ورقي');
  await form.locator('input[name="answer-f010"]').fill('2027-02-10');
  await form.getByTestId('answer-f011').fill('غرفة الأرشيف');
  await form.getByTestId('certificate-issue').click();
  await expect(form).toBeHidden();
  expect(sent[0]).toMatchObject({
    path: '/disposal-batches/batch-1/certificate',
    body: {
      answers: [
        { key: 'f004', value: 'سرّي جداً' },
        { key: 'f007', value: 'تمزيق ورقي' },
        { key: 'f010', value: '2027-02-10' },
        { key: 'f011', value: 'غرفة الأرشيف' },
      ],
    },
  });
  expect(sent[0].body).not.toHaveProperty('vendorId');
});

test('an outside party is named, and its own certificate goes with it', async ({
  page,
}) => {
  await servePapers(page);
  const sent = await serveRecords(
    page,
    retentionPage([destroyed()]),
    OFFICER,
    UNDER,
  );
  await page.goto(BATCHES);
  await page.getByRole('button', { name: 'إصدار الشهادة' }).click();
  const form = page.getByTestId('certificate-form');
  await form.getByTestId('certificate-by').selectOption('OUTSIDE');
  await form.getByTestId('answer-f004').fill('سرّي جداً');
  await form.getByTestId('answer-f007').selectOption('تمزيق ورقي');
  await form.locator('input[name="answer-f010"]').fill('2027-02-10');
  await form.getByTestId('answer-f011').fill('مقرّ الشركة');
  await form.getByTestId('certificate-issue').click();
  await expect(form).toContainText('اختر الجهة التي أتلفتها');
  await form.getByTestId('certificate-party').selectOption('ven-1');
  await form.locator('input[type="file"]').setInputFiles(PDF);
  await expect(form).toContainText('agreement.pdf');
  await form.getByTestId('certificate-issue').click();
  await expect(form).toBeHidden();
  expect(sent[0].body).toMatchObject({ vendorId: 'ven-1', paperId: 'paper-1' });
});

test('another employee signs it, and the request is closed only after', async ({
  page,
}) => {
  const sent = await serveRecords(
    page,
    retentionPage([destroyed({ certificate: certificate() })]),
    MANAGER,
    UNDER,
  );
  await page.goto(BATCHES);
  const card = page.getByTestId('certificate-batch-1');
  await expect(card).toContainText('2027/3');
  await expect(card).toContainText('غرفة الأرشيف، فرع عمّان');
  await expect(card).toContainText('لم يوقّعها موظف آخر');
  await expect(page.getByRole('button', { name: 'أغلق الطلب' })).toHaveCount(0);
  await page.getByRole('button', { name: 'وقّع الشهادة' }).click();
  await page.getByRole('button', { name: 'نعم، أوقّعها' }).click();
  await expect
    .poll(() => sent[0]?.path)
    .toBe('/disposal-batches/batch-1/certificate/sign');
});

test('whoever issued it is not asked to sign it again, and is told what it waits for', async ({
  page,
}) => {
  await serveRecords(
    page,
    retentionPage([
      destroyed({ certificate: certificate({ issuedByUserId: 'user-1' }) }),
    ]),
    OFFICER,
    UNDER,
  );
  await page.goto(BATCHES);
  await expect(page.getByTestId('certificate-batch-1')).toBeVisible();
  await expect(
    page.getByText('تنتظر توقيع موظف غير الذي أصدرها'),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'وقّع الشهادة' })).toHaveCount(
    0,
  );
  await expect(page.getByRole('button', { name: 'أغلق الطلب' })).toHaveCount(0);
});

test('a refused signature is said in Arabic', async ({ page }) => {
  await serveRecords(
    page,
    retentionPage([destroyed({ certificate: certificate() })]),
    MANAGER,
    UNDER,
    {
      status: 409,
      json: { code: 'CERTIFICATE_ALREADY_SIGNED_TWICE', message: 'x' },
    },
  );
  await page.goto(BATCHES);
  await page.getByRole('button', { name: 'وقّع الشهادة' }).click();
  await page.getByRole('button', { name: 'نعم، أوقّعها' }).click();
  await expect(page.getByText('وقّعها موظف آخر قبلك')).toBeVisible();
});

for (const width of [1440, 390])
  test(`nothing runs past the edge at ${width}, and the page is accessible`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await serveRecords(
      page,
      retentionPage([destroyed({ certificate: certificate() })]),
      OFFICER,
      UNDER,
    );
    await page.goto(BATCHES);
    await expect(page.getByTestId('certificate-batch-1')).toBeVisible();
    expect(await noSideways(page)).toBe(true);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(
      violations.filter(
        ({ impact }) => impact === 'serious' || impact === 'critical',
      ),
    ).toEqual([]);
  });
