import { expect, test, type Page } from '@playwright/test';
import {
  liveStackReason,
  settleLive,
  signInLive,
  signInProviderLive,
} from '../support/live';
import { anchoredTextContents } from '../support/anchored';
import { throughTheRail } from '../support/module-16-live';
import { shoot as shootInto } from '../support/module-7-live';

/**
 * CLOSING STAGE, SECOND MESSAGE, ITEM 16 (ledger ط٣١٨) — the provider enters an insurance company's
 * general form; an office reads that a request takes it; he changes it by a new version, then stops
 * it, and the office reads that there is none. ⛔ No request is intercepted.
 */
const shoot = (page: Page, name: string) =>
  shootInto(page, `general-forms-${name}`, 'C2');
const COMPANY = 'الشركة الأردنية للتأمين';

test.describe('live — the provider keeps an insurance company’s general forms', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });
  test.beforeEach(async () => {
    test.setTimeout(300_000);
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('a general form is entered, changed and stopped, and the office reads each', async ({
    page,
    browser,
  }) => {
    const office = await (await browser.newContext()).newPage();
    await signInLive(office, 'officeAdmin');
    const lineBox = office.getByTestId('insurer-forms-line');
    const openOfficeForm = async () => {
      await office.reload();
      await settleLive(office);
      await throughTheRail(office, '/insurers');
      await settleLive(office);
      await office
        .locator('a[href^="/insurers/"]')
        .filter({ hasText: COMPANY })
        .first()
        .click();
      await settleLive(office);
      await office.locator('[data-record-tabs] [data-tab="forms"]').click();
      await office.getByTestId('insurer-forms-add').click();
      await expect(lineBox).toBeVisible();
    };
    const officeReads = async (line: string, sentence: RegExp) => {
      await openOfficeForm();
      await lineBox.selectOption({ label: line });
      await expect(office.getByTestId('insurer-forms-resolved')).toContainText(
        sentence,
      );
    };

    // A line this company writes in the office, where neither of them holds a form yet.
    await openOfficeForm();
    const offered = (
      await anchoredTextContents(lineBox.locator('option'), lineBox)
    ).slice(1);

    await signInProviderLive(page);
    await throughTheRail(page, '/provider-insurer-forms');
    await page
      .getByTestId('general-forms-company')
      .selectOption({ label: COMPANY });
    await settleLive(page);
    await page.getByTestId('general-form-new').click();
    const choices = page.getByTestId('general-form-line');
    await expect(choices).toBeVisible();
    // The lines are read when the panel opens.
    await expect(choices.locator('option').nth(1)).toBeAttached();
    const free = await anchoredTextContents(choices.locator('option'), choices);
    let line = '';
    for (const name of offered.filter((label) => free.includes(label))) {
      await lineBox.selectOption({ label: name });
      const resolved = office.getByTestId('insurer-forms-resolved');
      await expect(resolved).toBeVisible();
      if (((await resolved.textContent()) ?? '').includes('ولا مشترك')) {
        line = name;
        break;
      }
    }
    expect(line, 'every line of the company has a form already').not.toBe('');

    // Sent with nothing in it: the boxes say what is missing.
    await page.getByTestId('general-form-save').click();
    await expect(choices).toHaveAttribute('aria-invalid', 'true');

    await choices.selectOption({ label: line });
    await page.getByTestId('general-form-label-ar-0').fill('اسم المؤمن له');
    await page.getByTestId('general-form-required-0').check();
    await page.getByTestId('general-form-add-field').click();
    await page.getByTestId('general-form-label-ar-1').fill('مبلغ التأمين');
    await page.getByTestId('general-form-type-1').selectOption('NUMBER');
    await shoot(page, 'new');
    await page.getByTestId('general-form-save').click();
    await expect(page.getByTestId('general-forms-message')).toContainText(line);
    await shoot(page, 'list');
    await officeReads(line, /المشترك/);

    const named = (act: string) =>
      page.getByRole('button', { name: `${act} «${line}»`, exact: true });
    await named('نسخة جديدة من نموذج').click();
    await expect(page.getByTestId('general-form-label-ar-1')).toHaveValue(
      'مبلغ التأمين',
    );
    await page.getByTestId('general-form-remove-1').click();
    await page.getByTestId('general-form-save').click();
    await expect(page.getByTestId('general-forms-message')).toContainText(line);
    await named('خانات نموذج').click();
    const fields = page.getByTestId('general-form-fields');
    await expect(fields.locator('[data-form-version]')).toHaveCount(2);
    await shoot(page, 'versions');
    await fields.getByRole('button', { name: 'إغلاق', exact: true }).click();

    const row = page.locator('[data-general-form]').filter({ hasText: line });
    await row.getByRole('button', { name: 'أوقف النموذج' }).click();
    const confirm = page.getByRole('dialog', {
      name: `إيقاف نموذج «${line}»`,
    });
    await expect(confirm).toContainText('تبقى عليه');
    await confirm.getByRole('button', { name: 'أوقف النموذج' }).click();
    await expect(
      page.getByTestId('general-forms-retired').getByText(line),
    ).toBeVisible();
    await shoot(page, 'stopped');
    await officeReads(line, /ولا مشترك/);
    await office.context().close();
  });
});
