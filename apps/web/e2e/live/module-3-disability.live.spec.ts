/**
 * MODULE 3, ITEM 5 — a customer's disability and its medical report, on the real api (owner decisions
 * 213 rulings 3-4, 215 and 232 ruling 6).
 *
 * One employee holding the code records it, says the report was seen, uploads a photo larger than the
 * store takes, leaves, comes back and opens it; a PDF above the limit is refused in words; and a
 * reader without the code is not told the field exists.
 *
 * ⛔ No request is intercepted. It works on a customer it registered itself.
 */
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import {
  liveNationalNumber,
  liveStackReason,
  settleLive,
  signInLive,
} from '../support/live';
import { expectAbsentWithin } from '../support/anchored';
import { openDropdown, pickByName } from '../support/pick';

const TWO_MB = 2 * 1024 * 1024;

function word(): string {
  const letters = 'ابتثجحخدذرزسشصضطظعغفقكلمنهوي';
  return Array.from(randomBytes(8), (b) => letters[b % letters.length]).join(
    '',
  );
}

/** A photograph the browser itself draws: noise, so it is as large as a phone's. */
async function largePhoto(page: Page): Promise<Buffer> {
  const base64 = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1600;
    canvas.height = 1200;
    const context = canvas.getContext('2d')!;
    const pixels = context.createImageData(1600, 1200);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const shade = 200 + Math.floor(Math.random() * 40);
      pixels.data.set([shade, shade, shade, 255], i);
    }
    context.putImageData(pixels, 0, 0);
    const url = canvas.toDataURL('image/png');
    return url.slice(url.indexOf(',') + 1);
  });
  return Buffer.from(base64, 'base64');
}

async function registerPerson(page: Page): Promise<string> {
  await page.goto('/customers/new');
  await settleLive(page);
  const startNew = page.getByTestId('wizard-start-new');
  const person = page.getByRole('button', { name: 'فرد', exact: true });
  await expect(startNew.or(person).first()).toBeVisible();
  if (await startNew.isVisible()) await startNew.click();
  await person.click();
  await page.locator('#cust-given-name').fill('سلمى');
  await page.locator('#cust-family-name').fill(word());
  await page.locator('#cust-date-of-birth').fill('1979-06-02');
  await page.locator('#cust-national-id').fill(liveNationalNumber());
  await page.locator('#cust-phone').fill('+962790000044');
  await page.locator('#cust-email').fill(`d-${Date.now()}@example.test`);
  const nationality = page.locator(
    '[data-country-field="cust-nationality-picker"]',
  );
  await pickByName(nationality, 'الأردن');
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

test.describe('live — module 3, disability', () => {
  test.beforeEach(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('🔴 it starts at «لم يُسأل», is recorded, its report is stored and opened, and is not asked for twice', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'sales');
    const customerId = await registerPerson(page);
    const pane = page.getByTestId('customer-pane-disability');
    const facts = pane.getByTestId('disability-facts');

    await page.getByRole('tab', { name: 'الإعاقة' }).click();
    await expect(facts).toContainText('لم يُسأل');
    await expect(pane).toContainText('لا يقرؤها النظام عند حساب أي قسط');

    // Tried wrong first: a disability with no duration.
    await pane.getByTestId('disability-edit').click();
    const record = page.getByTestId('disability-panel');
    await record
      .getByTestId('disability-answer')
      .selectOption({ label: 'لديه إعاقة' });
    await record.getByTestId('disability-save').click();
    await expect(record).toContainText(
      'اختر نوع الإعاقة، واحد أو أكثر من القائمة.',
    );
    // Two kinds for one person (decision 234, question 7).
    const kinds = await openDropdown(record.getByTestId('disability-kinds'));
    await kinds.getByRole('option', { name: 'حركية' }).click();
    await kinds.getByRole('option', { name: 'بصرية' }).click();
    await page.keyboard.press('Escape');
    await record.getByTestId('disability-save').click();
    await expect(record).toContainText(
      'اختر حركية: دائمة أو مؤقتة من القائمة.',
    );
    // A duration for each kind (decision 236, م٤ / ١٧).
    for (const box of await record
      .locator('[data-testid^="disability-duration-"]')
      .all())
      await box.selectOption({ label: 'دائمة' });
    await record.getByTestId('disability-save').click();
    await expect(record).toBeHidden({ timeout: 20_000 });
    await expect(facts).toContainText('حركية');
    await expect(facts).toContainText('بصرية');
    await expect(facts).toContainText('دائمة');
    await expect(pane.getByTestId('disability-report-request')).toContainText(
      'مرة واحدة',
    );

    // «اطّلعت على التقرير», under the employee's own name.
    await pane.getByTestId('disability-seen').click();
    await expect(pane.getByTestId('disability-outcome')).toContainText(
      'سُجِّل اطلاعك',
    );
    await expect(pane.getByTestId('disability-report-request')).toContainText(
      'فلا يُطلب من العميل تقرير ثانٍ',
    );
    await expectAbsentWithin(pane, (s) => s.getByTestId('disability-seen'));

    // A PDF above the limit is refused with the limit in words; a larger photo is made smaller.
    await pane.getByTestId('disability-upload').click();
    const upload = page.getByTestId('disability-upload-panel');
    await upload.getByTestId('disability-upload-save').click();
    await expect(upload).toContainText('أدخل ملف التقرير الطبي.');
    await upload.getByTestId('disability-file').setInputFiles({
      name: 'report.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.concat([Buffer.from('%PDF-1.7\n'), randomBytes(TWO_MB)]),
    });
    await upload.getByTestId('disability-upload-save').click();
    await expect(upload).toContainText('2 ميغابايت', { timeout: 20_000 });
    await expect(upload).toContainText('أكبر من');
    const photo = await largePhoto(page);
    expect(photo.byteLength).toBeGreaterThan(TWO_MB);
    await upload.getByTestId('disability-file').setInputFiles({
      name: 'photo.png',
      mimeType: 'image/png',
      buffer: photo,
    });
    await upload.getByTestId('disability-upload-save').click();
    await expect(upload).toBeHidden({ timeout: 30_000 });
    await expect(facts).toContainText('محفوظ مشفّراً');

    // Left and come back to: everything is there, and the file opens.
    await page.goto(`/customers/${customerId}?pane=disability`);
    await expect(facts).toContainText('حركية');
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      pane.getByTestId('disability-open').click(),
    ]);
    const opened = readFileSync(await download.path());
    expect(opened.subarray(0, 3)).toEqual(Buffer.from([0xff, 0xd8, 0xff]));
    expect(opened.byteLength).toBeLessThanOrEqual(TWO_MB);

    // A second file for a permanent disability needs its reason.
    await pane.getByTestId('disability-upload').click();
    // Module 11 (owner decision 234 row 9): said where he replaces it, before he does.
    await expect(
      upload.getByTestId('disability-replaced-deleted'),
    ).toContainText('7 أيام');
    await upload.getByTestId('disability-file').setInputFiles({
      name: 'second.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.7\nsecond'),
    });
    await upload.getByTestId('disability-upload-save').click();
    await expect(upload).toContainText('أدخل لماذا يُستبدل الملف المحفوظ؟');
    await upload
      .getByTestId('disability-reason')
      .fill('رُفعت صورة غير واضحة في المرة الأولى');
    await upload.getByTestId('disability-upload-save').click();
    await expect(upload).toBeHidden({ timeout: 20_000 });

    // The compliance officer opens the same file and is not told the field exists.
    await signInLive(page, 'compliance');
    await page.goto(`/customers/${customerId}?pane=disability`);
    await expect(page.getByTestId('customer-pane-identity')).toBeVisible();
    await expectAbsentWithin(page.locator('main'), (s) =>
      s.getByRole('tab', { name: 'الإعاقة' }),
    );
    await expect(page.locator('main')).not.toContainText('حركية');
  });
});
