import { expect, test, type Page } from '@playwright/test';
import { liveStackReason, signInLive } from '../support/live';
import { read, shoot as shootInto } from '../support/module-7-live';
import { throughTheRail } from '../support/module-16-live';
import { sayWhoHeIs } from '../support/closing-1-records-live';

/**
 * CLOSING STAGE 1 — the register of processing, the data inventory apart from the office's assets, and a register
 * taken away as a file, on the real api. ⛔ No request is intercepted.
 */
const STAMP = String(Date.now()).slice(-9);
const ACTIVITY = `تذكير التجديد ${STAMP} (وهمي)`;
const DATA_SET = `ملفات طبية ${STAMP} (وهمية)`;

const shoot = (page: Page, name: string) =>
  shootInto(page, `registers-${name}`, 'closing-1');

async function firstDepartment(page: Page): Promise<void> {
  await page.getByTestId('owner-department').selectOption({ index: 1 });
}

test.describe('live — closing stage 1: the registers', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });

  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('items 4 and 6 — an activity with its ground and its owner, reviewed today, and the whole register as Excel', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    await signInLive(page, 'dpo');
    await throughTheRail(page, '/ropa-entries');
    await page.locator('[data-new-ropa-entry]').click();
    const form = page.getByTestId('ropa-form');
    await form.getByTestId('ropa-save').click();
    await expect(form).toContainText('اختر الأساس القانوني');
    await form.getByTestId('ropa-activity').fill(ACTIVITY);
    await firstDepartment(page);
    await form.getByTestId('ropa-data').fill('الاسم، رقم الهاتف');
    await form.getByTestId('ropa-subjects').fill('العملاء');
    await form
      .getByTestId('ropa-purpose')
      .fill('تذكير العميل قبل انتهاء وثيقته');
    await form.getByTestId('ropa-basis').selectOption('CONTRACT');
    await form.getByTestId('ropa-recipients').fill('لا أحد خارج المكتب');
    await form.getByTestId('ropa-abroad').selectOption('NO');
    await form.getByTestId('ropa-security').fill('دخول كل موظف بحسابه');
    await shoot(page, 'activity-form');
    await form.getByTestId('ropa-save').click();
    await expect(form).toBeHidden();

    await page.getByRole('button', { name: ACTIVITY }).click();
    await expect(page.getByTestId('ropa-file')).toContainText(
      'الضرورة التعاقدية',
    );
    await shoot(page, 'activity');
    await page.getByTestId('ropa-review').click();
    await expect(page.getByTestId('ropa-file')).toBeHidden();
    const line = (
      await read<{ processingActivity: string; reviewDue: boolean }[]>(
        'dpo',
        '/ropa-entries',
      )
    ).find((row) => row.processingActivity === ACTIVITY);
    expect(line?.reviewDue).toBe(false);

    await shoot(page, 'processing');
    const download = page.waitForEvent('download');
    await page.getByTestId('register-file-processing').click();
    await sayWhoHeIs(page, 'dpo');
    expect((await download).suggestedFilename()).toBe(
      'سجل أنشطة المعالجة.xlsx',
    );
  });

  test('item 5 — a set of data is recorded in the inventory, and is not among the office’s assets', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'compliance');
    await throughTheRail(page, '/data-inventory');
    await page.getByTestId('data-set-new').click();
    const form = page.getByTestId('data-set-form');
    await form.getByTestId('data-set-name').fill(DATA_SET);
    await firstDepartment(page);
    await form
      .getByTestId('data-set-grade')
      .selectOption('HIGHLY_CONFIDENTIAL');
    await form.getByTestId('data-set-place').fill('خادم المكتب');
    await form.getByTestId('data-set-size').fill('نحو 400 ملف');
    await form.getByTestId('data-set-save').click();
    await expect(form).toBeHidden();
    await expect(page.getByRole('button', { name: DATA_SET })).toBeVisible();
    await shoot(page, 'data-inventory');
    const assets = await read<{ name: string }[]>(
      'compliance',
      '/information-assets',
    );
    expect(assets.map(({ name }) => name)).not.toContain(DATA_SET);
  });
});
