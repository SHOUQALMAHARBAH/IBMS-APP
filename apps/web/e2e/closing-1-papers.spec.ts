import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import type {
  OperationPaper,
  PaperBox,
} from '../lib/operation-form/operation-paper-api';
import { noSideways, PDF, servePapers } from './support/closing-1-records';
import { API, serve } from './support/money-fixtures';

/** CLOSING STAGE 1, PART 2 ITEM 10 — the paper of a record, on the record's own screen. FIXTURES, not the api. */
const ID = '11111111-1111-4111-8111-111111111111';
const AT = `/operation-papers/IMPACT_ASSESSMENT/${ID}`;
const box = (
  key: string,
  label: string,
  over: Partial<PaperBox> = {},
): PaperBox => ({
  key,
  section: 'أولاً: وصف النشاط',
  label,
  hint: null,
  dataType: 'TEXT',
  options: [],
  required: true,
  meaning: null,
  value: null,
  from: null,
  sealed: false,
  masked: false,
  ...over,
});
const paper = (over: Partial<OperationPaper> = {}): OperationPaper => ({
  operation: 'IMPACT_ASSESSMENT',
  name: 'نموذج تقييم أثر حماية البيانات (المبسّط)',
  version: 1,
  signed: null,
  updatedAt: '2027-01-02T07:00:00.000Z',
  filledOnItsOwnScreen: false,
  mayFill: true,
  maySign: true,
  mayOpenTop: false,
  boxes: [
    box('f002', 'اسم النشاط', {
      value: 'تطبيق لمتابعة الأقساط',
      from: 'RECORD',
    }),
    box('f003', 'وصف موجز للنشاط والغرض منه', { dataType: 'LONG_TEXT' }),
    box('f004', 'الدائرة الراعية', { value: 'المبيعات', from: 'PAPER' }),
  ],
  ...over,
});

interface Sent {
  method: string;
  path: string;
  body: Record<string, unknown>;
}
async function open(
  page: Page,
  held: OperationPaper,
  answer: { status?: number; json?: object } = {},
): Promise<Sent[]> {
  await serve(
    page,
    {
      '/dpia-screenings': [
        {
          id: ID,
          subjectDescription: 'تطبيق لمتابعة الأقساط',
          qSensitiveData: false,
          qLargeScaleProcessing: false,
          qCrossBorderTransfer: false,
          qNewTechnologyMonitoring: false,
          qNewDigitalChannel: true,
          outcome: 'DPO_REVIEW_REQUIRED',
          dpoReviewDueAt: '2026-12-30T09:00:00.000Z',
          dpoReviewedAt: null,
          dpoSpotCheckedAt: null,
          escalatedToFullDpiaAt: null,
          createdAt: '2026-12-20T09:00:00.000Z',
          assessments: [],
        },
      ],
    },
    ['dpia.review'],
  );
  await servePapers(page);
  const sent: Sent[] = [];
  await page.route(
    (url) => url.origin === API && url.pathname.startsWith(AT),
    (route) => {
      const asked = route.request();
      if (asked.method() === 'GET') return route.fulfill({ json: held });
      const path = new URL(asked.url()).pathname;
      sent.push({
        method: asked.method(),
        path,
        body: (asked.postDataJSON() ?? {}) as Record<string, unknown>,
      });
      if (answer.status) return route.fulfill(answer);
      return path.endsWith('/print') || path.endsWith('/open')
        ? route.fulfill({ contentType: 'application/pdf', body: '%PDF-1.4' })
        : route.fulfill({ json: answer.json ?? held });
    },
  );
  await page.goto('/dpia-screenings');
  await page.getByTestId('paper-of-impact_assessment').first().click();
  return sent;
}

test('it shows what the record says, and is written only where the record says nothing', async ({
  page,
}) => {
  const sent = await open(page, paper());
  const panel = page.getByTestId('operation-paper-panel');
  await expect(panel).toContainText('تطبيق لمتابعة الأقساط');
  await panel.getByTestId('paper-write').click();
  const form = panel.getByTestId('paper-form');
  await expect(form.getByTestId('answer-f002')).toHaveCount(0);
  await expect(form.getByTestId('answer-f004')).toHaveValue('المبيعات');
  await form.getByTestId('answer-f003').fill('متابعة مواعيد الدفع');
  await form.getByTestId('paper-save').click();
  await expect(form).toBeHidden();
  // Only what was changed is sent.
  expect(sent).toEqual([
    {
      method: 'PUT',
      path: AT,
      body: {
        openedAt: '2027-01-02T07:00:00.000Z',
        answers: [{ key: 'f003', value: 'متابعة مواعيد الدفع' }],
      },
    },
  ]);
});

test('it prints, and the signed copy is filed on the record', async ({
  page,
}) => {
  const signed = {
    fileName: 'agreement.pdf',
    at: '2027-01-02T08:00:00.000Z',
    needsReason: false,
  };
  const sent = await open(page, paper(), {
    json: paper({ signed, maySign: false }),
  });
  const panel = page.getByTestId('operation-paper-panel');
  const download = page.waitForEvent('download');
  await panel.getByTestId('paper-print-pdf').click();
  expect((await download).suggestedFilename()).toContain('نموذج تقييم أثر');
  await panel.getByTestId('paper-signed-save').click();
  await expect(panel.getByTestId('paper-signed-form')).toContainText(
    'أدخل النسخة الموقَّعة',
  );
  await panel.locator('input[type="file"]').setInputFiles(PDF);
  await panel.getByTestId('paper-signed-save').click();
  await expect(panel.getByTestId('paper-signed')).toBeVisible();
  await expect(panel.getByTestId('paper-write')).toHaveCount(0);
  expect(sent.map((s) => [s.path, s.body])).toEqual([
    [`${AT}/print`, { format: 'pdf' }],
    [`${AT}/signed`, { paperId: 'paper-1' }],
  ]);
});

test('🔴 a number that is shown covered is typed again whole, and is never saved covered', async ({
  page,
}) => {
  const number = box('f005', 'الرقم الوطني', {
    value: '******4567',
    from: 'PAPER',
    masked: true,
  });
  const sent = await open(page, paper({ boxes: [...paper().boxes, number] }));
  const panel = page.getByTestId('operation-paper-panel');
  await panel.getByTestId('paper-write').click();
  const form = panel.getByTestId('paper-form');
  await expect(form.getByTestId('answer-f005')).toHaveValue('');
  await expect(form).toContainText('المكتوب: \u2066******4567\u2069');
  // What is being written is saved before it is printed.
  await expect(panel.getByTestId('paper-print-pdf')).toBeHidden();
  await form.getByTestId('answer-f003').fill('وصف النشاط');
  await form.getByTestId('paper-save').click();
  await expect(panel.getByTestId('paper-print-pdf')).toBeVisible();
  expect(sent.map((s) => s.body.answers)).toEqual([
    [{ key: 'f003', value: 'وصف النشاط' }],
  ]);
});

test('🔴 a paper that its own screen finishes takes no signed copy before that', async ({
  page,
}) => {
  await open(page, paper({ filledOnItsOwnScreen: true, maySign: false }));
  const panel = page.getByTestId('operation-paper-panel');
  await expect(panel).toContainText(
    'تُرفع النسخة الموقَّعة بعد أن يكتمل هذا النموذج في شاشة سجله.',
  );
  await expect(panel.getByTestId('paper-signed-form')).toBeHidden();
});

test('🔴 a signed copy that may hold top-grade data is opened with a reason, or not at all', async ({
  page,
}) => {
  const signed = {
    fileName: 'signed.pdf',
    at: '2027-01-02T08:00:00.000Z',
    needsReason: true,
  };
  const sent = await open(
    page,
    paper({ signed, maySign: false, mayOpenTop: true }),
  );
  const panel = page.getByTestId('operation-paper-panel');
  await panel.getByTestId('paper-top-reason').fill('مراجعة النسخة الموقَّعة');
  await panel.getByTestId('paper-signed-open').click();
  await expect
    .poll(() => sent)
    .toEqual([
      {
        method: 'POST',
        path: `${AT}/signed/open`,
        body: { reason: 'مراجعة النسخة الموقَّعة' },
      },
    ]);
});

test('a refusal is said in its own words, inside the panel', async ({
  page,
}) => {
  await open(page, paper(), {
    status: 409,
    json: { statusCode: 409, code: 'OPERATION_PAPER_IS_SIGNED' },
  });
  const panel = page.getByTestId('operation-paper-panel');
  await panel.getByTestId('paper-write').click();
  await panel.getByTestId('answer-f003').fill('وصف');
  await panel.getByTestId('paper-save').click();
  await expect(panel.getByRole('alert')).toHaveText(
    'النسخة الموقَّعة من هذا النموذج محفوظة، فلا يتغيّر ما كُتب عليه.',
  );
});

test('at phone width it stays inside the page, and passes the accessibility check', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, paper());
  const panel = page.getByTestId('operation-paper-panel');
  await expect(panel.getByTestId('paper-write')).toBeVisible();
  expect(await noSideways(page)).toBe(true);
  const found = await new AxeBuilder({ page })
    .include('[data-testid="operation-paper-panel"]')
    .analyze();
  expect(found.violations).toEqual([]);
});
