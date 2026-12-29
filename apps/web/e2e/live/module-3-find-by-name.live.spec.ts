/**
 * MODULE 3, ITEM 6-أ AND THE EXTRA ITEM, on the real api (owner decision 232 rulings 2 and 3).
 *
 *   · a consent is recorded for an insured person and for a lead, each found by name;
 *   · a legal hold names a record category from the list and an insured person by name;
 *   · a document's history opens from its own row in the audit log;
 *   · an asset on a risk survey is added, corrected and removed.
 *
 * ⛔ No request is intercepted. It works on a customer it registered itself.
 */
import { randomBytes } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import {
  liveNationalNumber,
  liveStackReason,
  settleLive,
  signInLive,
} from '../support/live';
import { pickByName } from '../support/pick';
import { choosePaper } from '../support/paper';

function word(): string {
  const letters = 'ابتثجحخدذرزسشصضطظعغفقكلمنهوي';
  return Array.from(randomBytes(8), (b) => letters[b % letters.length]).join(
    '',
  );
}

async function pickCountry(page: Page, testId: string, name: string) {
  await pickByName(page.locator(`[data-country-field=\"${testId}\"]`), name);
}

async function find(page: Page, kind: string, name: string) {
  const box = page.locator(`[data-entity-search-term="${kind}"]`);
  await box.fill(name);
  const option = page
    .locator('[data-entity-search-option]')
    .filter({ hasText: name })
    .first();
  await expect(option).toBeVisible({ timeout: 20_000 });
  await option.click();
  await expect(box).toHaveValue(new RegExp(name));
}

async function registerPerson(page: Page, documentName?: string) {
  await page.goto('/customers/new');
  await settleLive(page);
  const startNew = page.getByTestId('wizard-start-new');
  const person = page.getByRole('button', { name: 'فرد', exact: true });
  await expect(startNew.or(person).first()).toBeVisible();
  if (await startNew.isVisible()) await startNew.click();
  await person.click();
  await page.locator('#cust-given-name').fill('ليان');
  await page.locator('#cust-family-name').fill(word());
  await page.locator('#cust-date-of-birth').fill('1984-09-17');
  await page.locator('#cust-national-id').fill(liveNationalNumber());
  await page.locator('#cust-phone').fill('+962790000055');
  await page.locator('#cust-email').fill(`f-${Date.now()}@example.test`);
  await pickCountry(page, 'cust-nationality-picker', 'الأردن');
  await page.getByTestId('wizard-next').click();
  if (documentName) {
    await choosePaper(page, 'wizard-paper', documentName);
    await expect(page.getByTestId('wizard-paper-name')).toHaveText(
      documentName,
    );
    await page.getByTestId('wizard-paper-kind').selectOption('OTHER');
    // With the paper chosen and not saved yet, the step's button reads «احفظ مع الورقة» (241/5).
    await page.getByRole('button', { name: 'احفظ مع الورقة' }).click();
    await expect(page.getByTestId('draft-remove-document')).toBeVisible();
  }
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

async function recordConsent(page: Page, kind: string, name: string) {
  await page.goto('/consent');
  await settleLive(page);
  await page.getByTestId('consent-new').click();
  const panel = page.getByTestId('consent-panel');
  await panel.locator('select[name="ownerKind"]').selectOption(kind);
  // Module 11: a data subject's customer may be a blocked file, so /consent has its own picker.
  await find(page, kind === 'customer' ? 'dataSubject' : kind, name);
  await panel.locator('[data-consent-box="processing"]').check();
  await panel.locator('[data-consent-channel-option="PHONE"]').check();
  await panel.locator('button[type="submit"]').click();
  await expect(
    page.locator('main').getByText(name, { exact: false }).first(),
  ).toBeVisible({ timeout: 20_000 });
}

test.describe('live — module 3, found by name', () => {
  test.beforeEach(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('🔴 consent, legal hold and document history: every record is chosen, none is typed', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const insured = `رنا ${word()}`;
    const file = `proposal-${Date.now()}.pdf`;

    await signInLive(page, 'sales');
    const customerId = await registerPerson(page, file);
    await page.goto(`/customers/${customerId}?pane=insured`);
    await page.getByTestId('insured-new').click();
    const form = page.getByTestId('insured-panel');
    await form.locator('[name="fullName"]').fill(insured);
    await form
      .locator('[name="role"]')
      .selectOption({ value: 'beneficiary_life' });
    await pickCountry(page, 'insured-nationality', 'الأردن');
    await form.locator('[name="dateOfBirth"]').first().fill('1990-01-05');
    await form.locator('[name="nationalId"]').fill(liveNationalNumber());
    await form.getByTestId('insured-save').click();
    await expect(form).toBeHidden({ timeout: 30_000 });

    await recordConsent(page, 'insuredPerson', insured);

    const leads = page.waitForResponse(
      (r) =>
        /\/leads(\?|$)/.test(r.url()) &&
        r.request().method() === 'GET' &&
        // The page itself is `/leads` too, and so is the router's own read of it.
        (r.headers()['content-type'] ?? '').includes('json'),
    );
    await page.goto('/leads');
    const body = (await (await leads).json()) as
      { fullName: string }[] | { items: { fullName: string }[] };
    const lead = (Array.isArray(body) ? body : body.items)[0].fullName;
    await recordConsent(page, 'lead', lead);

    // The data protection officer places a hold on that insured person's records.
    await signInLive(page, 'dpo');
    await page.goto('/retention-disposal');
    await settleLive(page);
    await page.getByRole('tab', { name: 'الحجوزات القانونية' }).click();
    const scope = `نزاع ${word()}`;
    await page.getByLabel('نطاق الحجز القانوني').fill(scope);
    await page.getByLabel('سبب الحجز القانوني').fill('طلب من المحكمة');
    await page
      .getByLabel('فئة السجلات التي يشملها الحجز')
      .selectOption({ index: 1 });
    await find(page, 'insuredPerson', insured);
    await page
      .locator('main form button[type="submit"]')
      .filter({ hasText: 'حجز' })
      .click();
    const row = page
      .getByTestId('retention-holds-table')
      .locator('tr')
      .filter({ hasText: scope });
    await expect(row).toBeVisible({ timeout: 20_000 });
    await expect(row).toContainText(insured);

    // The compliance officer opens the document's history from its entry in the log.
    await signInLive(page, 'compliance');
    await page.goto('/audit-trail');
    await settleLive(page);
    await page.locator('main select').first().selectOption('Document');
    await page.getByRole('button', { name: 'تصفح', exact: true }).click();
    await page.locator('[data-document-history]').first().click();
    await expect(
      page.getByRole('cell', { name: /proposal-\d+\.pdf/ }).first(),
    ).toBeVisible({ timeout: 20_000 });
  });

  test('🔴 an asset on a risk survey is added, corrected and removed', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'sales');
    const customerId = await registerPerson(page);
    await page.goto(`/risk-profiles?customerId=${customerId}`);
    await settleLive(page);
    await page.locator('[data-new-site]').click();
    await page.locator('input[name="siteLabel"]').fill('بيت العائلة');
    await page
      .locator('form', { has: page.locator('input[name="siteLabel"]') })
      .locator('button[type="submit"]')
      .click();
    const site = page.locator('main a[href^="/risk-profiles/"]').first();
    await expect(site).toBeVisible({ timeout: 20_000 });
    await page.goto((await site.getAttribute('href')) as string);

    // Tried wrong first: an asset with no value at all.
    await page.getByTestId('asset-new').click();
    const panel = page.getByTestId('asset-panel');
    await page.getByTestId('asset-save').click();
    await expect(panel).toContainText('أدخل القيمة المصرَّح بها');
    await panel.locator('[name="declaredValue"]').fill('90000');
    await panel.locator('[name="description"]').fill('شقة');
    await page.getByTestId('asset-save').click();
    await expect(panel).toBeHidden({ timeout: 20_000 });
    const row = page.locator('[data-asset]');
    await expect(row).toContainText('90,000');

    await row.locator('[data-testid^="asset-edit-"]').click();
    await expect(panel.locator('[name="description"]')).toHaveValue('شقة');
    await panel.locator('[name="declaredValue"]').fill('120000.500');
    await page.getByTestId('asset-save').click();
    await expect(page.getByTestId('asset-outcome')).toContainText('حُفظ');
    await page.reload();
    await expect(row).toContainText('120,000.5');
    await expect(row).toContainText('شقة');

    await row.locator('[data-testid^="asset-remove-"]').click();
    await page
      .getByTestId('asset-remove-confirm')
      .getByRole('button', { name: 'إزالة' })
      .click();
    await expect(page.getByTestId('asset-outcome')).toContainText('أُزيل');
    await expect(row).toHaveCount(0);
  });
});
