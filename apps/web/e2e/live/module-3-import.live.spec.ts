/**
 * MODULE 3, ITEMS 7–12 — the Excel template, a deliberately broken file, its report, and the
 * correction of a refused row, on the real api (owner decisions 208 and 213).
 *
 * The file is the forty rows of `docs/walkthrough/customer-import-40-rows.xlsx` under names of this
 * run, so the acts can be repeated on one database. ⛔ No request is intercepted.
 */
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  anchoredTexts,
  expectAbsentWithin,
  shellPiecesOutsideWindow,
} from '../support/anchored';
import { drawnOrder } from '../support/drawn-order';
import { liveStackReason, settleLive, signInLive } from '../support/live';
import { pickByName } from '../support/pick';

const LETTERS = 'ابتثجحخدذرزسشصضطظعغفقكلمنهوي';
// The digits make this run's identity numbers its own, as the letters do its names.
const TAG = `${Array.from(randomBytes(5), (b) => LETTERS[b % LETTERS.length]).join('')} ${String(Date.now()).slice(-7)}`;
const HOLD = mkdtempSync(path.join(tmpdir(), 'ibms-import-'));
const BROKEN = path.join(HOLD, 'عملاء المكتب.xlsx');
const LONG = path.join(HOLD, 'ملف طويل.xlsx');
const REFUSED = path.join(HOLD, 'الصفوف المرفوضة.xlsx');

const rowNamed = (page: Page, name: string): Locator =>
  page.locator('[data-import-row]').filter({ hasText: name });

async function openImports(page: Page): Promise<void> {
  await page.goto('/settings/customer-import');
  await settleLive(page);
  await expect(
    page.locator('[data-pipeline="customer-imports"]'),
  ).toBeVisible();
}
async function uploadThroughTheScreen(page: Page, file: string): Promise<void> {
  await openImports(page);
  await page.getByTestId('import-new').click();
  const panel = page.getByTestId('import-panel');
  await panel.getByTestId('import-file').setInputFiles(file);
  await panel.getByTestId('import-submit').click();
  await fileIsIn(page);
}
/** The report opens at once and follows its file; the two numbers are its last word. */
async function fileIsIn(page: Page): Promise<void> {
  await page.waitForURL(/customer-import\/[0-9a-f-]{36}/, { timeout: 90_000 });
  await expect(page.getByTestId('import-headline')).toBeVisible({
    timeout: 120_000,
  });
}

test.describe.configure({ mode: 'serial' });
test.describe('live — module 3, the import', () => {
  let report = '';
  let second = '';

  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
    execFileSync(
      'npx',
      ['tsx', 'test/utils/write-broken-import-file.ts', TAG, BROKEN],
      { cwd: path.resolve(__dirname, '../../../api') },
    );
  });

  test('🔴 forty rows with every kind of error: both numbers, and every refused row by its name and reason', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'officeAdmin');
    await openImports(page);

    // The template is one Excel file.
    const [template] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('import-template').click(),
    ]);
    expect(
      readFileSync(await template.path())
        .subarray(0, 2)
        .toString(),
    ).toBe('PK');

    // Tried wrong first: no file, then a file that is not the template.
    await page.getByTestId('import-new').click();
    const panel = page.getByTestId('import-panel');
    await expect(panel).toContainText('5,000 صف و5 ميغابايت');
    await panel.getByTestId('import-submit').click();
    await expect(panel).toContainText('أدخل ملف إكسل.');
    await panel.getByTestId('import-file').setInputFiles({
      name: 'عملاء.xlsx',
      mimeType: 'text/csv',
      buffer: Buffer.from('الاسم\nليلى'),
    });
    await panel.getByTestId('import-submit').click();
    await expect(panel.getByRole('alert').first()).toContainText('إكسل');
    await panel.getByTestId('import-file').setInputFiles(BROKEN);
    await panel.getByTestId('import-submit').click();
    await fileIsIn(page);
    report = page.url();

    await expect(page.getByTestId('import-headline')).toHaveText(
      'دخل 7 من 40، ورُفض 33.',
    );
    await expect(page.locator('main')).not.toContainText('بنجاح');
    // Module 11: nobody corrects them, so they go after thirty days, and the report says from when.
    await expect(page.getByTestId('import-deletes-from')).toContainText(
      'يصل إشعار قبل الحذف',
    );

    // Every refused row, over both pages, has its place in the file and a reason in Arabic.
    const cards = page.locator('[data-import-row]');
    await expect(cards).toHaveCount(25);
    const texts = await anchoredTexts(
      cards,
      page.getByTestId('import-headline'),
    );
    // Module 4, left from module 3, item 2: the example date is drawn year first, on an Arabic line.
    const drawn = [await drawnOrder(page, '2001-05-17')];
    await page.getByRole('button', { name: 'التالي' }).click();
    await expect(cards).toHaveCount(8);
    drawn.push(await drawnOrder(page, '2001-05-17'));
    const onThePage = drawn.filter((d) => d !== 'not on the page');
    expect(onThePage.length).toBeGreaterThan(0);
    expect(new Set(onThePage)).toEqual(new Set(['2001-05-17']));
    texts.push(
      ...(await anchoredTexts(cards, page.getByTestId('import-headline'))),
    );
    expect(texts).toHaveLength(33);
    for (const text of texts) expect(text).toMatch(/· الصف \d+/);
    await expect(
      page.locator('[data-import-row] [data-import-reasons]'),
    ).toHaveCount(8);
    const all = texts.join('\n');
    for (const said of [
      'الرقم الوطني للأردني 10 أرقام.',
      'البريد الإلكتروني غير صحيح.',
      'التاريخ غير مفهوم',
      'القيمة ليست في القائمة',
      'في المكتب عميل بهذا الاسم',
      'لا توجد شركة بهذا السجل التجاري',
      'رسالة خطأ من إكسل',
    ])
      expect(all, `no row says «${said}»`).toContain(said);

    // What landed and still needs somebody.
    await page.getByRole('tab', { name: 'ملفها ناقص' }).click();
    await expect(rowNamed(page, 'رامي')).toContainText('ينقصه:');
    await expectAbsentWithin(page.locator('[data-import-group]'), (s) =>
      s.locator('[data-import-row]').filter({ hasText: 'ميساء' }),
    );
    await page.getByRole('tab', { name: 'بحاجة إلى موظف مسؤول' }).click();
    await expect(rowNamed(page, 'باسل')).toContainText('موظف ترك العمل');
    await expect(rowNamed(page, 'باسل')).toContainText('هو الآن مع');
    // The right one of the four policies waits to be asked for; the wrong ones say why.
    await page.getByRole('tab', { name: 'الوثائق السارية' }).click();
    await expect(page.getByTestId('brought-in-ready')).toContainText(
      'وثائق جاهزة: 1',
    );
    await expect(
      page.locator('[data-import-group="POLICIES"] [data-import-row]'),
    ).toHaveCount(3);

    // The refused rows alone, for the act that sends them back.
    const [refused] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('import-download-refused').click(),
    ]);
    await refused.saveAs(REFUSED);
    // This reader brings files in and corrects nothing on screen.
    await page.getByRole('tab', { name: 'مرفوضة' }).click();
    await expect(cards.first()).toBeVisible();
    await expectAbsentWithin(page.locator('[data-import-group]'), (s) =>
      s.getByTestId('import-correct'),
    );
  });

  test('🔴 a refused row is corrected on screen: wrong again, then right, then it is a customer', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'sales');
    // From the bell, which is how the holder of the code learns of it.
    await page.goto('/');
    await settleLive(page);
    await page.getByRole('button', { name: /^الإشعارات/ }).click();
    await page
      .getByRole('button', { name: /ملفات استيراد فيها صفوف مرفوضة/ })
      .click();
    await expect(
      page.locator('[data-pipeline="customer-imports"]'),
    ).toBeVisible();
    await expectAbsentWithin(page.locator('main'), (s) =>
      s.getByTestId('import-new'),
    );
    await page
      .locator('[data-pipeline="customer-imports"]')
      .getByRole('link', { name: 'عملاء المكتب.xlsx' })
      .first()
      .click();
    await page.waitForURL(report);

    const dana = rowNamed(page, `دانا سليم عادل الطراونة ${TAG}`);
    await dana.getByTestId('import-correct').click();
    const panel = page.getByTestId('import-correct-panel');
    const email = panel.getByTestId('import-cell-contactEmail');
    await expect(email).toHaveValue('dana.example.com');
    await expect(panel.locator('[data-import-wrong]')).toContainText(
      'البريد الإلكتروني غير صحيح.',
    );
    await email.fill('dana@');
    await panel.getByTestId('import-correct-submit').click();
    await expect(panel).toContainText('ما كتبته محفوظ');

    // Left and come back to: the second attempt is what the row holds now.
    await page.reload();
    await dana.getByTestId('import-correct').click();
    await expect(email).toHaveValue('dana@');
    await email.fill('dana@example.com');
    const nationality = panel.locator(
      '[data-country-field="import-cell-nationality"]',
    );
    await pickByName(nationality, 'مصر');
    await panel.getByTestId('import-correct-submit').click();
    await expect(panel).toBeHidden({ timeout: 30_000 });
    await expect(page.getByTestId('import-message')).toContainText('دانا');
    await expect(page.getByTestId('import-after')).toContainText(
      'صُحّح على الشاشة 1',
    );
    await expect(page.getByTestId('import-headline')).toHaveText(
      'دخل 7 من 40، ورُفض 33.',
    );

    // A row that is left out keeps its place in the count and loses what was written in it.
    await rowNamed(page, 'فارس').getByTestId('import-drop').click();
    await page
      .getByTestId('import-drop-confirm')
      .getByRole('button', { name: 'اتركه' })
      .click();
    await expect(page.getByTestId('import-after')).toContainText('وتُرك 1');
    await expectAbsentWithin(page.locator('[data-import-group]'), (s) =>
      s.locator('[data-import-row]').filter({ hasText: 'فارس' }),
    );

    // She is a customer now, with what her file still lacks — and nobody asked for her consent.
    await page.getByRole('tab', { name: 'ملفها ناقص' }).click();
    await rowNamed(page, 'دانا').getByRole('link').click();
    await page.waitForURL(/\/customers\/[0-9a-f-]{36}/);
    await expect(page.locator('main')).toContainText('مصر');
    await expect(page.locator('main')).toContainText('مكان الولادة');
    // Her «اعرف عميلك» file waits for her responsible employee, who sends it.
    // Without a birth date it is refused by name; it is written, and the file goes.
    const stage = page.locator('[data-kyc-stage]');
    await page.getByTestId('kyc-send').click();
    await expect(stage.getByRole('alert')).toContainText('تاريخ ميلاده');
    await page.getByTestId('customer-correct-identifiers-open').click();
    await page.getByTestId('correct-date-of-birth').fill('1991-05-06');
    await page
      .getByTestId('correct-identifiers-reason')
      .fill('أُخذ تاريخ الميلاد من جواز السفر');
    await page.getByTestId('customer-correct-identifiers-submit').click();
    await expect(
      page.getByTestId('customer-correct-identifiers-open'),
    ).toBeVisible();
    await page.getByTestId('kyc-send').click();
    await expect(stage).toHaveAttribute('data-kyc-stage', 'SUBMITTED', {
      timeout: 20_000,
    });
    await page.getByRole('tab', { name: 'الإعاقة' }).click();
    await expect(page.getByTestId('disability-facts')).toContainText(
      'لم يُسأل',
    );
  });

  test('the refused file sent back closes the rows it holds, and nobody lands twice', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'officeAdmin');
    await uploadThroughTheScreen(page, REFUSED);
    // The row that shared a national number with another row of the first file is alone in this one,
    // and is refused still: the first of the pair is a customer now (decision 234, question 1).
    await expect(page.getByTestId('import-headline')).toHaveText(
      'دخل 0 من 33، ورُفض 33.',
    );
    await expect(rowNamed(page, 'نور')).toContainText('الرقم الوطني');
    await expect(rowNamed(page, 'دانا')).toContainText(
      'البريد الإلكتروني غير صحيح.',
    );
    await page.goto(report);
    await expect(page.getByTestId('import-after')).toContainText(
      'وأُعيد في ملف آخر 31',
    );
    await expect(page.getByTestId('import-after')).toContainText(
      'وبقي بانتظار التصحيح 0',
    );
    // Nothing is waiting, so nothing is announced as about to go.
    await expectAbsentWithin(page.locator('main'), (s) =>
      s.getByTestId('import-deletes-from'),
    );
  });

  test('🔴 six hundred rows: the report counts while they go in, and leaving the screen stops nothing', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    execFileSync(
      'npx',
      ['tsx', 'test/utils/write-long-import-file.ts', TAG, '600', LONG],
      { cwd: path.resolve(__dirname, '../../../api') },
    );
    await signInLive(page, 'officeAdmin');
    await openImports(page);
    await page.getByTestId('import-new').click();
    const panel = page.getByTestId('import-panel');
    await panel.getByTestId('import-file').setInputFiles(LONG);
    await panel.getByTestId('import-submit').click();
    await page.waitForURL(/customer-import\/[0-9a-f-]{36}/, {
      timeout: 90_000,
    });
    await expect(page.getByTestId('import-progress')).toContainText('من 600');
    const url = page.url();
    await page.goto('/customers');
    await settleLive(page);
    await page.goto(url);
    await expect(page.getByTestId('import-headline')).toHaveText(
      'دخل 1 من 600، ورُفض 599.',
      { timeout: 240_000 },
    );
    await expect(page.locator('[data-import-row]')).toHaveCount(25);
  });

  test('a reader with neither code meets the refusal in words, and no menu entry', async ({
    page,
  }) => {
    await signInLive(page, 'claims');
    await page.goto(report);
    await expect(page.getByRole('alert').first()).toContainText('صلاحية');
    await expectAbsentWithin(page.locator('body'), (s) =>
      s.locator('a[href="/settings/customer-import"]'),
    );
  });

  test('at 390 the list, the report and the correction stay inside the window', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await signInLive(page, 'officeAdmin');
    await uploadThroughTheScreen(page, REFUSED);
    await expect(page.locator('[data-import-row]').first()).toBeVisible();
    expect(await shellPiecesOutsideWindow(page)).toEqual([]);
    second = page.url();
    await signInLive(page, 'sales');
    await openImports(page);
    expect(await shellPiecesOutsideWindow(page)).toEqual([]);
    await page.goto(second);
    await rowNamed(page, 'هيثم').getByTestId('import-correct').click();
    await expect(page.locator('[data-import-wrong]')).toBeVisible();
    expect(await shellPiecesOutsideWindow(page)).toEqual([]);
  });

  test('one row open in two windows is corrected once, and a session that ended loses nothing already saved', async ({
    page,
    context,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'sales');
    await page.goto(second);
    const panel = page.getByTestId('import-correct-panel');
    await rowNamed(page, 'وليد').getByTestId('import-correct').click();
    await panel.getByTestId('import-cell-currentAddress').fill('عمّان، ماركا');

    const other = await context.newPage();
    await other.goto(second);
    await settleLive(other);
    const otherPanel = other.getByTestId('import-correct-panel');
    await rowNamed(other, 'وليد').getByTestId('import-correct').click();
    await otherPanel
      .getByTestId('import-cell-currentAddress')
      .fill('إربد، الحصن');
    await otherPanel.getByTestId('import-correct-submit').click();
    await expect(otherPanel).toBeHidden({ timeout: 30_000 });

    // The slower window is told, in the panel, that the row was decided; it writes nothing.
    await panel.getByTestId('import-correct-submit').click();
    await expect(panel.locator('[data-side-panel-error]')).toContainText(
      'هذا الصفّ صُحّح أو استُبعد قبل لحظات.',
    );

    // The session ends in one window while the other has a correction open.
    await page.reload();
    await rowNamed(page, 'هيثم').getByTestId('import-correct').click();
    await panel
      .getByTestId('import-cell-contactEmail')
      .fill('late@example.com');
    await other.locator('[data-app-navbar] summary').click();
    await other.getByRole('button', { name: 'تسجيل الخروج' }).click();
    await other.waitForURL(/\/login/);
    await panel.getByTestId('import-correct-submit').click();
    // Said in the panel, with what was typed still there: not a jump to another page.
    await expect(panel.locator('[data-side-panel-error]')).toContainText(
      'انتهت جلستك. ادخل مرة أخرى.',
    );
    await expect(panel.getByTestId('import-cell-contactEmail')).toHaveValue(
      'late@example.com',
    );

    // Back in: the first correction stands and the late one was never written.
    await signInLive(page, 'sales');
    await page.goto(second);
    await expectAbsentWithin(page.locator('[data-import-group]'), (s) =>
      s.locator('[data-import-row]').filter({ hasText: 'وليد' }),
    );
    await rowNamed(page, 'هيثم').getByTestId('import-correct').click();
    await expect(panel.getByTestId('import-cell-contactEmail')).not.toHaveValue(
      'late@example.com',
    );
  });
});
