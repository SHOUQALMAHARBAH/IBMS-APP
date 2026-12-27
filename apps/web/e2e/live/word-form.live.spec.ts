import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  expect,
  request as playwrightRequest,
  test,
  type Page,
} from '@playwright/test';
import {
  LIVE_API_URL,
  liveAccessToken,
  liveStackReason,
  settleLive,
  signInLive,
} from '../support/live';
import { anchoredCount } from '../support/anchored';

/**
 * MODULE 5, LAST PART — OWNER DECISION 215: an insurer's Word form, through the real screen.
 *
 * Against the REAL api on the walk database — no `page.route` anywhere in this file — signed in
 * as the demo office's administrator, who holds `insurer.office-form.map`.
 *
 * The files are the committed ones under `docs/samples/word-forms`: three INVENTED Arabic forms
 * (a table · underlined blanks · checkboxes), one letter with no field in it, and one hostile
 * file per refusal. `scripts/make-word-form-samples.mjs` writes them and says what is in each.
 *
 * What each act proves, and what it leaves to another layer:
 *   - the screen PROPOSES and does not save — the list is unchanged until «حفظ»;
 *   - the reviewer's corrections are what is saved, not the proposal;
 *   - the saved version carries its original, and the download is the same bytes;
 *   - a refused file gets its own Arabic reason, in the panel, and nothing is proposed.
 * ⛔ What the reader makes of each document, field by field, is `word-form-reader.spec.ts`; the
 * refusal CODES and who may download are `module-5-word-forms-and-suspension.e2e-spec.ts`.
 */

const SAMPLES = join(__dirname, '../../../../docs/samples/word-forms');
const sha256 = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

/**
 * A company that WRITES a line — a form is for a line, so a company with none has nothing to pick.
 *
 * ⚠️ This opened «the first company in the list», and module 19's act registers a company with no
 * lines whose name can sort first: the whole file then waited three minutes on an empty list. It
 * passed alone and failed in the full walk.
 */
let withLines: string | undefined;
async function insurerWithLines(): Promise<string> {
  if (withLines) return withLines;
  const api = await playwrightRequest.newContext({
    baseURL: LIVE_API_URL,
    extraHTTPHeaders: {
      Authorization: `Bearer ${await liveAccessToken('officeAdmin')}`,
    },
  });
  try {
    const res = await api.get('/insurers');
    expect(res.ok(), `GET /insurers answered ${res.status()}`).toBe(true);
    const body = (await res.json()) as
      | { id: string; linesOffered: unknown[] }[]
      | { items: { id: string; linesOffered: unknown[] }[] };
    const rows = Array.isArray(body) ? body : body.items;
    const found = rows.find((row) => row.linesOffered.length > 0);
    expect(found, 'no company writes any line').toBeDefined();
    withLines = found!.id;
    return withLines;
  } finally {
    await api.dispose();
  }
}

async function openFormsPanel(page: Page) {
  const insurerId = await insurerWithLines();
  await page.goto('/insurers');
  await settleLive(page);
  const insurer = page.locator(`a[href="/insurers/${insurerId}"]`).first();
  await expect(
    insurer,
    'the insurers list does not show the company the api listed',
  ).toBeVisible({ timeout: 20_000 });
  await insurer.click();
  await settleLive(page);
  await page.locator('[data-record-tabs] [data-tab="forms"]').click();
  const pane = page.locator('[data-testid="insurer-form-templates"]');
  await expect(pane).toBeVisible({ timeout: 20_000 });
  await page.locator('[data-testid="insurer-forms-add"]').click();
  const panel = page.locator('[data-testid="insurer-forms-panel"]');
  await expect(panel).toBeVisible();
  return { pane, panel };
}

/** The Arabic names in the builder, in order — read from the boxes the reviewer edits. */
async function builderLabels(page: Page): Promise<string[]> {
  const boxes = page.locator('[data-testid^="insurer-forms-label-ar-"]');
  const count = await anchoredCount(boxes, boxes.first());
  const out: string[] = [];
  for (let i = 0; i < count; i += 1) out.push(await boxes.nth(i).inputValue());
  return out;
}

const FORMS = [
  {
    file: 'sample-1-table.docx',
    shape: 'a table',
    count: 11,
    has: ['اسم طالب التأمين', 'رقم الهاتف', 'تاريخ بدء التأمين'],
    typed: { label: 'تاريخ بدء التأمين', type: 'DATE' },
    unrecognised: 1,
  },
  {
    file: 'sample-2-underlined-blanks.docx',
    shape: 'underlined blanks',
    count: 8,
    has: ['اسم المؤمَّن له', 'عدد الطوابق'],
    typed: { label: 'تاريخ بدء التأمين', type: 'DATE' },
    unrecognised: 1,
  },
  {
    file: 'sample-3-checkboxes.docx',
    shape: 'checkboxes',
    count: 7,
    has: ['اسم المشترك', 'الحالة الاجتماعية'],
    typed: { label: 'تاريخ تعبئة النموذج', type: 'DATE' },
    unrecognised: 0,
  },
] as const;

test.describe('live — module 5: an insurer’s Word form becomes a reviewed form (decision 215)', () => {
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });
  test.describe.configure({ mode: 'serial' });

  for (const form of FORMS) {
    test(`⛔ ${form.shape}: proposed, reviewed, saved as a version, and the original downloads byte for byte`, async ({
      page,
    }) => {
      test.setTimeout(180_000);
      const crashes: string[] = [];
      page.on('pageerror', (err) => crashes.push(err.message));
      await signInLive(page, 'officeAdmin');
      const { pane, panel } = await openFormsPanel(page);
      await page.locator('[data-testid="insurer-forms-line"]').selectOption({ index: 1 });

      const bytes = readFileSync(join(SAMPLES, form.file));
      await page
        .locator('[data-testid="insurer-forms-word-file"]')
        .setInputFiles(join(SAMPLES, form.file));

      // THE PROPOSAL, said in a sentence that names the file and the count…
      const proposed = page.locator('[data-testid="insurer-forms-word-proposed"]');
      await expect(proposed).toBeVisible({ timeout: 20_000 });
      await expect(proposed).toContainText(form.file);
      await expect(proposed).toContainText(String(form.count));
      // …and in the builder itself, which is what the reviewer corrects.
      const labels = await builderLabels(page);
      expect(labels, `the builder holds ${labels.join(' | ')}`).toHaveLength(form.count);
      for (const label of form.has) expect(labels).toContain(label);
      if (form.typed !== null) {
        const at = labels.indexOf(form.typed.label);
        expect(at, `«${form.typed.label}» was not proposed`).toBeGreaterThanOrEqual(0);
        await expect(
          page.locator(`[data-testid="insurer-forms-type-${at}"]`),
        ).toHaveValue(form.typed.type);
      }
      // What was NOT recognised is said, or — where everything was — is not claimed.
      const unrecognised = page.locator('[data-testid="insurer-forms-word-unrecognised"] li');
      if (form.unrecognised === 0) {
        await expect(proposed).toBeVisible();
        await expect(unrecognised).toHaveCount(0);
      } else {
        await expect(unrecognised).toHaveCount(form.unrecognised);
      }

      // THE REVIEW: correct the first name, delete the last field, add one by hand.
      const corrected = `${labels[0]} (مصحَّح)`;
      await page.locator('[data-testid="insurer-forms-label-ar-0"]').fill(corrected);
      const removed = labels[labels.length - 1]!;
      await page
        .locator(`[data-testid="insurer-forms-remove-${labels.length - 1}"]`)
        .click();
      await page.locator('[data-testid="insurer-forms-add-field"]').click();
      const added = `حقل أضافه المراجع ${Date.now().toString(36)}`;
      await page
        .locator(`[data-testid="insurer-forms-label-ar-${labels.length - 1}"]`)
        .fill(added);

      await page.locator('[data-testid="insurer-forms-save"]').click();
      await expect(
        panel,
        'saving the reviewed form did not close the panel — it was refused',
      ).toBeHidden({ timeout: 20_000 });

      // The newest version is the first card; open it.
      const card = pane.locator('[data-testid^="insurer-form-"]').first();
      await card.click();
      const fields = pane.locator('[data-testid^="insurer-form-fields-"]').first();
      await expect(fields).toBeVisible({ timeout: 20_000 });
      await expect(fields).toContainText(corrected);
      await expect(fields).toContainText(added);
      await expect(
        fields.getByText(removed, { exact: true }),
        `«${removed}» was deleted in the review and is in the saved version`,
      ).toHaveCount(0);

      // ITEM 4 — the original stays linked to its version and downloads as the same bytes.
      const source = pane.locator('[data-testid^="insurer-form-source-"]').first();
      await expect(source).toContainText(form.file);
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        pane.locator('[data-testid^="insurer-form-download-"]').first().click(),
      ]);
      expect(download.suggestedFilename()).toBe(form.file);
      const saved = await download.path();
      expect(sha256(readFileSync(saved))).toBe(sha256(bytes));

      expect(crashes, `the page threw: ${crashes.join(' | ')}`).toEqual([]);
    });
  }

  test('⛔ a document with no recognisable field opens the EMPTY builder under one Arabic sentence — never an error', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await signInLive(page, 'officeAdmin');
    await openFormsPanel(page);
    await page
      .locator('[data-testid="insurer-forms-word-file"]')
      .setInputFiles(join(SAMPLES, 'sample-4-no-fields.docx'));

    const none = page.locator('[data-testid="insurer-forms-word-none"]');
    await expect(none).toBeVisible({ timeout: 20_000 });
    await expect(none).toHaveText(
      'لم نتعرّف على أيّ حقل في «sample-4-no-fields.docx»، فأدخل الحقول يدوياً، وسيُحفَظ الملف مع النموذج.',
    );
    // The builder is the empty one: a single blank row…
    expect(await builderLabels(page)).toEqual(['']);
    // …and nothing on the panel reads as a refusal. Anchored to the sentence above being visible.
    await expect(page.locator('[data-testid="insurer-forms-word-error"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="insurer-forms-save-error"]')).toHaveCount(0);
  });

  const HOSTILE: readonly [string, string, string][] = [
    [
      'not a Word file at all',
      'hostile/not-a-word-file.docx',
      'هذا الملف ليس مستند Word بصيغة ‎.docx. افتحه في Word واحفظه بصيغة «مستند Word (‎.docx)» ثم ارفعه.',
    ],
    [
      'macros',
      'hostile/with-macros.docx',
      'في هذا الملف وحدات ماكرو، ولا نقبل ملفاً فيه ماكرو. احفظه من Word بصيغة ‎.docx من دون ماكرو ثم ارفعه.',
    ],
    [
      'an image fetched from outside',
      'hostile/with-external-image.docx',
      'في هذا الملف محتوى يُجلَب من خارجه (صورة أو قالب على الإنترنت)، ولا نقبل ذلك. ضمّن الصور داخل الملف وأزل الروابط الخارجية ثم ارفعه.',
    ],
    [
      'unpacked size over the limit',
      'hostile/unpacks-too-large.docx',
      'محتوى هذا الملف بعد فكّ ضغطه أكبر من الحدّ المسموح (20 ميغابايت). صغّر المستند ثم ارفعه.',
    ],
    [
      'too many entries',
      'hostile/too-many-parts.docx',
      'في هذا الملف أجزاء داخلية أكثر من الحدّ المسموح (500 جزء). انسخ محتواه إلى مستند Word جديد واحفظه ثم ارفعه.',
    ],
  ];

  for (const [what, file, sentence] of HOSTILE) {
    test(`⛔ refused — ${what}: its own Arabic reason, and nothing proposed`, async ({
      page,
    }) => {
      test.setTimeout(120_000);
      await signInLive(page, 'officeAdmin');
      await openFormsPanel(page);

      // The refusal must be the SERVER's: this file is under the size the screen checks itself.
      const answered = page.waitForResponse(
        (r) => r.url().includes('/form-templates/word/propose') && r.request().method() === 'POST',
      );
      await page
        .locator('[data-testid="insurer-forms-word-file"]')
        .setInputFiles(join(SAMPLES, file));
      expect((await answered).status()).toBe(422);

      const error = page.locator('[data-testid="insurer-forms-word-error"]');
      await expect(error).toBeVisible({ timeout: 20_000 });
      await expect(error).toContainText(sentence);
      await expect(page.locator('[data-testid="insurer-forms-word-proposed"]')).toHaveCount(0);
      expect(await builderLabels(page)).toEqual(['']);
    });
  }

  test('⛔ refused — a file over 2 MB: the Arabic reason, before a byte is uploaded', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await signInLive(page, 'officeAdmin');
    await openFormsPanel(page);
    let uploads = 0;
    page.on('request', (r) => {
      if (r.url().includes('/form-templates/word')) uploads += 1;
    });
    await page.locator('[data-testid="insurer-forms-word-file"]').setInputFiles({
      name: 'large-form.docx',
      mimeType:
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      buffer: Buffer.alloc(2 * 1024 * 1024 + 1),
    });
    const error = page.locator('[data-testid="insurer-forms-word-error"]');
    await expect(error).toBeVisible();
    await expect(error).toContainText(
      'حجم الملف أكبر من 2 ميغابايت، وهو الحدّ الأقصى. صغّر الملف (احذف الصور منه مثلاً) ثم ارفعه من جديد.',
    );
    expect(uploads, 'the over-size file was sent to the server').toBe(0);
  });
});
