/**
 * MODULE 3, ITEMS 1–4 AND 6-ب — the customer file, on the real api.
 *
 *   · a non-Jordanian is registered with a passport and no national number (item 2);
 *   · the new fields do not block the save, and the file says what it lacks (items 1 and 3);
 *   · the KYC approval refuses and NAMES what is missing, then accepts once it is filled;
 *   · a company's nationality, its form lists and its owners' addresses (items 1 and 4);
 *   · an insured person is added with a nationality (item 4);
 *   · the five list filters narrow what the server answers (item 6-ب).
 *
 * ⛔ No request is intercepted. Every customer this creates carries its own unique name.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { liveStackReason, settleLive, signInLive } from '../support/live';
import { anchoredAttributes, expectAbsentWithin } from '../support/anchored';
import { pickByName } from '../support/pick';

async function pickCountry(scope: Page | Locator, testId: string, name: string) {
  await pickByName(scope.locator(`[data-country-field=\"${testId}\"]`), name);
}

/** Letters only: a name is matched by its words, and digits in one would be refused as a name. */
function uniqueWord(): string {
  const letters = 'ابتثجحخدذرزسشصضطظعغفقكلمنهوي';
  return Array.from(
    { length: 7 },
    () => letters[Math.floor(Math.random() * letters.length)],
  ).join('');
}

async function openWizard(page: Page, kind: 'فرد' | 'شركة') {
  await page.goto('/customers/new');
  await settleLive(page);
  const startNew = page.getByTestId('wizard-start-new');
  const choice = page.getByRole('button', { name: kind, exact: true });
  await expect(startNew.or(choice).first()).toBeVisible();
  if (await startNew.isVisible()) await startNew.click();
  await choice.click();
}

async function finishWizard(page: Page): Promise<string> {
  await expect(async () => {
    if (await page.getByTestId('wizard-next').isVisible())
      await page.getByTestId('wizard-next').click();
    await expect(page.getByTestId('wizard-finish')).toBeVisible({
      timeout: 500,
    });
  }).toPass({ timeout: 20_000 });
  await page.getByTestId('wizard-finish').click();
  await page.waitForURL(/\/customers\/[0-9a-f-]{36}/, { timeout: 30_000 });
  return page.url().split('/customers/')[1].slice(0, 36);
}

test.describe('live — module 3, the customer file', () => {
  test.beforeEach(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('🔴 a non-Jordanian is registered with a passport, and KYC names what the file lacks until it is filled', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const family = uniqueWord();
    const passport = `L${Date.now().toString().slice(-9)}`;

    await signInLive(page, 'sales');
    await openWizard(page, 'فرد');
    await pickCountry(page, 'cust-nationality-picker', 'مصر');
    await page.locator('#cust-given-name').fill('كريم');
    await page.locator('#cust-family-name').fill(family);
    await page.locator('#cust-date-of-birth').fill('1988-03-14');
    await page.locator('#cust-phone').fill('+962790000033');
    await page.locator('#cust-email').fill(`${passport}@example.test`);
    const form = page.locator('form').filter({ has: page.locator('#cust-given-name') });
    await expectAbsentWithin(form, (s) => s.locator('#cust-national-id'));
    await form.locator('#cust-passport').fill(passport);
    const customerId = await finishWizard(page);

    // Saved with none of the new fields, and the file says which.
    const note = page.getByTestId('customer-file-completeness');
    await expect(note).toContainText('ملفه ناقص');
    await expect(note).toContainText('مكان الولادة');
    await expect(page.locator('main')).not.toContainText(passport);

    // Compliance screens it and is refused, by name.
    await signInLive(page, 'compliance');
    await page.goto('/customers/kyc-queue');
    await settleLive(page);
    const row = page
      .locator('[data-pipeline="kyc-queue"] tbody tr')
      .filter({ hasText: family });
    await expect(row).toBeVisible({ timeout: 30_000 });
    await row.getByRole('button', { name: 'تشغيل الفحص' }).click();
    const approve = row.locator('[data-testid^="kyc-approve-"]');
    await expect(approve).toBeVisible({ timeout: 60_000 });
    /*
     * Module 12 leftovers — the hold's acceptance is a SIDE PANEL now: a held file's «اعتماد»
     * opens it, its box is filled there and the panel's own button approves. A file with no
     * hold still asks to confirm in the dialog.
     */
    const approveIt = async (expected: 'refused' | 'approved') => {
      const held = row.locator('[data-testid^="kyc-hold-"][data-hold-level]');
      const clear = row.locator('[data-testid^="kyc-no-hold-"]');
      await expect(held.or(clear).first()).toBeVisible({ timeout: 30_000 });
      const isHeld = await held.isVisible();
      await expect(approve).toBeEnabled();
      await approve.click();
      if (!isHeld) {
        await page
          .getByTestId('kyc-approve-confirm')
          .getByRole('button', { name: 'اعتماد' })
          .click();
        if (expected === 'refused') {
          await expect(row).toContainText('مكان الولادة', { timeout: 20_000 });
          await expect(row).not.toContainText('placeOfBirth');
        }
        return;
      }
      const panel = page.getByTestId('kyc-hold-accept-panel');
      await panel
        .locator('[data-testid^="kyc-hold-reason-"]')
        .fill('راجعتُ نتيجة الفحص يدوياً ولا تطابق مع العميل.');
      await panel.getByTestId('kyc-hold-accept-submit').click();
      if (expected === 'approved') {
        await expect(panel).toBeHidden({ timeout: 30_000 });
        return;
      }
      // A panel's refusal is said INSIDE the panel, which stays open with what was written.
      const refusal = panel.locator('[data-side-panel-error]');
      await expect(refusal).toContainText('مكان الولادة', { timeout: 20_000 });
      await expect(refusal).not.toContainText('placeOfBirth');
      await panel.locator('[data-side-panel-close]').click();
      await expect(panel).toBeHidden();
    };
    await approveIt('refused');

    // The employee fills it, leaves, comes back.
    await signInLive(page, 'sales');
    await page.goto(`/customers/${customerId}`);
    await page.getByTestId('customer-file-edit').click();
    const panel = page.getByTestId('customer-file-panel');
    await panel.getByTestId('file-placeOfBirth').fill('القاهرة');
    await panel.getByTestId('file-currentAddress').fill('عمّان، الشميساني');
    await panel.getByTestId('file-permanentAddress').fill('القاهرة، مدينة نصر');
    await panel.getByTestId('file-relationshipPurpose').fill('تأمين مركبته الخاصة');
    await pickCountry(panel, 'file-country', 'مصر');
    await page.getByTestId('customer-file-save').click();
    await expect(panel).toBeHidden({ timeout: 20_000 });
    await expect(note).toContainText('ملف العميل كامل');
    await page.goto('/customers');
    // Waited for: leaving a page while it renews its session signs the reader out.
    await expect(page.locator('[data-pipeline]').first()).toBeVisible();
    await page.goto(`/customers/${customerId}`);
    await expect(note).toContainText('ملف العميل كامل');
    await page.getByTestId('customer-file-edit').click();
    await expect(panel.getByTestId('file-placeOfBirth')).toHaveValue('القاهرة');

    // And now the approval goes through.
    await signInLive(page, 'compliance');
    await page.goto('/customers/kyc-queue');
    await settleLive(page);
    await expect(approve).toBeVisible({ timeout: 30_000 });
    await approveIt('approved');
    await expect(approve).toHaveCount(0, { timeout: 30_000 });
    await page.goto(`/customers/${customerId}`);
    await expect(page.getByTestId('customer-pane-identity')).toBeVisible();
  });

  test('🔴 a company with a foreign owner is registered, and an insured person is added to it', async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const word = uniqueWord();
    const stamp = Date.now().toString().slice(-8);

    await signInLive(page, 'sales');
    await openWizard(page, 'شركة');
    await pickCountry(page, 'cust-nationality-picker', 'الأردن');
    await page.locator('#cust-legal-name').fill(`شركة ${word} للتجارة`);
    await page.locator('#cust-registration-number').fill(`REG-${stamp}`);
    await page.locator('#cust-address').fill('عمّان، العبدلي');
    await page.locator('#cust-nature').fill('تجارة عامة');
    await page.locator('#cust-phone').fill('+962790000034');
    await page.locator('#cust-email').fill(`co.${stamp}@example.test`);
    const before = page.getByTestId('wizard-before-kyc');
    await before.getByTestId('file-legalFormCode').selectOption({
      label: 'شركة ذات مسؤولية محدودة',
    });
    await before.getByTestId('file-capitalAmount').fill('50000.000');
    await before.getByTestId('file-seniorManagementNames').fill('سمير حداد\nليلى نصار');
    await page.getByTestId('wizard-next').click();

    await page.locator('#ubo-given-name').fill('نبيل');
    await page.locator('#ubo-family-name').fill(word);
    await pickCountry(page, 'ubo-nationality', 'العراق');
    await page.locator('#ubo-passport').fill(`Q${stamp}`);
    await page.getByRole('button', { name: 'إضافة مالك', exact: true }).click();
    await expect(page.getByTestId('draft-remove-ubo')).toBeVisible();
    const customerId = await finishWizard(page);

    const note = page.getByTestId('customer-file-completeness');
    await expect(note).toContainText(word); // the owner lacks an address, and is named
    await expect(note).not.toContainText('الشكل القانوني');
    const owner = page.locator('[data-testid^="owner-edit-"]').first();
    await owner.click();
    const panel = page.getByTestId('owner-panel');
    await panel.locator('input[name="address"]').fill('عمّان، خلدا');
    await page.getByTestId('owner-save').click();
    await expect(panel).toBeHidden({ timeout: 20_000 });
    await expect(note).not.toContainText(word);

    await page.goto(`/customers/${customerId}?pane=insured`);
    const pane = page.getByTestId('customer-pane-insured');
    await expect(pane).toBeVisible();
    await page.getByTestId('insured-new').click();
    const insured = page.getByTestId('insured-panel');
    await insured.locator('input[name="fullName"]').fill(`هدى ${word}`);
    await insured.locator('select[name="role"]').selectOption('driver_motor_fleet');
    await insured.getByTestId('insured-date-of-birth').fill('1990-05-04');
    await pickCountry(insured, 'insured-nationality', 'سوريا');
    await insured.locator('input[name="passportNumber"]').fill(`N${stamp}`);
    await page.getByTestId('insured-save').click();
    await expect(page.getByTestId('insured-outcome')).toContainText(word, {
      timeout: 30_000,
    });
    await page.reload();
    await expect(pane).toContainText(`هدى ${word}`);
    await expect(page.locator('main')).not.toContainText(`N${stamp}`);
  });

  test('the five list filters narrow the list and are cleared together', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await signInLive(page, 'sales');
    await page.goto('/customers');
    await settleLive(page);
    const rows = page.locator('[data-file-incomplete]');
    await expect(rows.first()).toBeVisible({ timeout: 30_000 });

    await page.getByTestId('customers-filter-incomplete').selectOption('true');
    await expect(page.locator('[data-file-incomplete="false"]')).toHaveCount(0);
    expect(
      new Set(await anchoredAttributes(rows, 'data-file-incomplete')),
      'the seed leaves some files incomplete on purpose',
    ).toEqual(new Set(['true']));

    await page.getByTestId('customers-filter-incomplete').selectOption('false');
    await expect(page.locator('[data-file-incomplete="true"]')).toHaveCount(0);
    await expect(rows.first()).toBeVisible();

    await page.getByTestId('customers-filter-type').selectOption('CORPORATE');
    await page.getByTestId('customers-filter-kyc').selectOption('SCREENING');
    await pickCountry(page, 'customers-filter-nationality', 'الأردن');
    await pickCountry(page, 'customers-filter-country', 'الأردن');
    await expect(rows.first()).toBeVisible({ timeout: 30_000 });
    await page.getByTestId('customers-filter-clear').click();
    await expect(page.getByTestId('customers-filter-type')).toHaveValue('');
    await expect(rows.first()).toBeVisible();
  });
});
