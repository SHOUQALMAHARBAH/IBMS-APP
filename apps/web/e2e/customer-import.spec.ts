import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { permissionsForRoles } from './fixtures/role-permissions';
import {
  expectAbsentWithin,
  shellPiecesOutsideWindow,
} from './support/anchored';

/**
 * MODULE 3 items 7–12 — the import's two screens ON FIXTURES: their states and what they send.
 *
 * ⛔ The product is proved by `e2e/live/module-3-import.live.spec.ts` on the real api, the rules by
 * `apps/api/test/module-3-import.e2e-spec.ts`, and the shapes below against the api's by
 * `packages/db/prisma/legacy-import-shape-parity.spec.ts`.
 */
const API = 'http://localhost:4000/imports/customers';
const LONG = 'محمد عبد الرحمن عبد العزيز الحسيني الهاشمي '.repeat(6).trim();

const BATCH = {
  id: 'batch-1',
  fileName: 'عملاء المكتب.xlsx',
  startedAt: '2026-12-20T09:00:00.000Z',
  importedBy: 'رنا الموظفة',
  totalDataRows: 200,
  imported: 7,
  refused: 193,
  waiting: 193,
  policiesRead: 4,
  state: 'FINISHED',
};
const REPORT = {
  ...BATCH,
  screened: 7,
  corrected: 0,
  returned: 0,
  dropped: 0,
  incomplete: 5,
  needsEmployee: 1,
  review: 0,
  policiesWithErrors: 3,
  deleted: 0,
  deletesFrom: '2027-01-26T08:00:00.000Z',
};
const EMAIL = {
  ar: 'البريد الإلكتروني غير صحيح.',
  en: 'The email address is not valid.',
};
const row = (i: number, name: string | null = `سطر ${i}`) => ({
  id: `row-${i}`,
  sheet: { ar: 'الأفراد', en: 'Individuals' },
  lineNumber: i + 2,
  rowName: name,
  reasons: [EMAIL],
  missing: [],
  customer: null,
  withEmployee: null,
  settled: false,
  resolution: null,
  correctable: true,
  deletedAt: null,
});
const column = (over: Record<string, unknown>) => ({
  help: '',
  kind: 'text',
  star: false,
  options: null,
  value: '',
  problems: [],
  ...over,
});
const FORM = {
  id: 'row-0',
  batchId: 'batch-1',
  sheet: { ar: 'الأفراد', en: 'Individuals' },
  lineNumber: 2,
  problems: [],
  mayBeAnotherPerson: false,
  columns: [
    column({
      field: 'givenName',
      ar: 'الاسم الأول',
      en: 'Given name',
      value: 'سيرين',
    }),
    column({
      field: 'dateOfBirth',
      ar: 'تاريخ الميلاد',
      en: 'Date of birth',
      kind: 'date',
      value: 'لا أعرف',
      problems: [
        { ar: 'التاريخ غير مفهوم.', en: 'The date is not understood.' },
      ],
    }),
    column({
      field: 'languagePreference',
      ar: 'اللغة المفضّلة',
      en: 'Preferred language',
      kind: 'list',
      options: [
        { ar: 'العربية', en: 'Arabic' },
        { ar: 'الإنجليزية', en: 'English' },
      ],
    }),
  ],
};

async function signIn(page: Page, roles: string[], extra: string[] = []) {
  await page.route('http://localhost:4000/**', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route('**/auth/refresh', (route) =>
    route.fulfill({ status: 200, json: { accessToken: 'fake-access-token' } }),
  );
  await page.route('**/auth/me', (route) =>
    route.fulfill({
      status: 200,
      json: {
        id: 'user-1',
        email: 'import@ibms.test',
        fullName: 'رنا الموظفة',
        languagePreference: 'AR',
        mfaEnabled: true,
        mfaPolicySatisfied: true,
        accessValidUntil: null,
        idleTimeoutMinutes: 15,
        hardLogoutAfterIdleMinutes: 30,
        stepUpFresh: true,
        organizationType: 'BROKERAGE',
        organizationName: { ar: 'مكتب ناصر', en: 'Nasser' },
        roles,
        permissions: [...permissionsForRoles(roles), ...extra],
      },
    }),
  );
}
const IMPORTER = ['OFFICE_ADMINISTRATOR'];
const CORRECTOR = ['SALES_RELATIONSHIP_OFFICER'];

const answer = (page: Page, path: string, json: unknown, status = 200) =>
  page.route(`${API}${path}`, (route) => route.fulfill({ status, json }));
const paged = (items: unknown[], total = items.length) => ({
  items,
  total,
  page: 0,
  pageSize: 25,
});

async function mockReport(
  page: Page,
  over: Record<string, unknown> = {},
  items: unknown[] = [
    row(0, LONG),
    ...Array.from({ length: 24 }, (_, i) => row(i + 1)),
  ],
) {
  await answer(page, '/batches/batch-1', { ...REPORT, ...over });
  await answer(
    page,
    '/batches/batch-1/rows?*',
    paged(items, items.length ? 193 : 0),
  );
}

test.describe('the list of imported files', () => {
  test('empty says the next step, and each reader is told their own', async ({
    page,
  }) => {
    await signIn(page, IMPORTER);
    await answer(page, '/batches?*', paged([]));
    await page.goto('/settings/customer-import');
    await expect(page.locator('main')).toContainText('نزّل القالب وعبّئه');
    await expect(page.getByTestId('import-new')).toBeVisible();

    await signIn(page, CORRECTOR);
    await answer(page, '/batches?*', paged([]));
    await page.reload();
    await expect(page.locator('main')).toContainText('تظهر هنا لتصحّحها');
    await expectAbsentWithin(page.locator('main'), (s) =>
      s.getByTestId('import-new'),
    );
  });

  test('a list that does not arrive is said in words', async ({ page }) => {
    await signIn(page, IMPORTER);
    await answer(page, '/batches?*', { message: 'boom' }, 500);
    await page.goto('/settings/customer-import');
    await expect(page.locator('main')).toContainText(
      'حدث خطأ ما — حاول مرة أخرى',
    );
    await expect(page.locator('main')).not.toContainText('boom');
  });

  test('the file goes as one multipart part, and a refusal keeps the panel open', async ({
    page,
  }) => {
    await signIn(page, IMPORTER);
    await answer(page, '/batches?*', paged([BATCH]));
    let type = '';
    await page.route(API, (route) => {
      type = route.request().headers()['content-type'] ?? '';
      return route.fulfill({
        status: 422,
        json: {
          statusCode: 422,
          code: 'IMPORT_FILE_TOO_MANY_ROWS',
          params: { limit: '5000' },
          message: 'too many',
        },
      });
    });
    await page.goto('/settings/customer-import');
    await expect(page.locator('[data-pipeline-row="batch-1"]')).toContainText(
      '7 من 200',
    );
    await page.getByTestId('import-new').click();
    const panel = page.getByTestId('import-panel');
    await panel.getByTestId('import-file').setInputFiles({
      name: 'a.xlsx',
      mimeType: 'application/octet-stream',
      buffer: Buffer.from('PK'),
    });
    // The act stands apart from the last thing above it.
    const gap = await panel
      .getByTestId('import-submit')
      .evaluate(
        (button) =>
          button.getBoundingClientRect().top -
          button.previousElementSibling!.getBoundingClientRect().bottom,
      );
    expect(gap).toBeGreaterThanOrEqual(12);
    await panel.getByTestId('import-submit').click();
    await expect(panel).toContainText('5000');
    await expect(panel.getByTestId('import-submit')).toBeEnabled();
    expect(type).toMatch(/^multipart\/form-data; boundary=/);
  });
});

test.describe('the report of one file', () => {
  for (const width of [1440, 390]) {
    test(`two hundred rows and a very long name stay inside the window at ${width}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await signIn(page, CORRECTOR);
      await mockReport(page);
      await page.goto('/settings/customer-import/batch-1');
      await expect(page.getByTestId('import-headline')).toHaveText(
        'دخل 7 من 200، ورُفض 193.',
      );
      await expect(page.locator('[data-import-row]')).toHaveCount(25);
      expect(await shellPiecesOutsideWindow(page)).toEqual([]);
      const outside = await page.locator('main').evaluate((main) =>
        Array.from(main.querySelectorAll('*'))
          .filter((el) => {
            // The strip of tabs scrolls inside its own box.
            if (el.closest('[role="tablist"]')) return false;
            const b = el.getBoundingClientRect();
            return (
              b.width > 1 && (b.left < -1 || b.right > window.innerWidth + 1)
            );
          })
          .map(
            (el) =>
              `${el.tagName} ${el.className} ${el.textContent?.slice(0, 30)}`,
          ),
      );
      expect(outside).toEqual([]);
      const { violations } = await new AxeBuilder({ page })
        .include('main')
        .analyze();
      expect(violations.map((v) => v.id)).toEqual([]);
    });
  }

  test('while the file goes in the report counts, and follows it to its end by itself', async ({
    page,
  }) => {
    await signIn(page, IMPORTER);
    await mockReport(page, {}, []);
    const answers = [
      { state: 'RUNNING', imported: 5, refused: 20, screened: 0 },
      { state: 'RUNNING', imported: 7, refused: 193, screened: 3 },
      { state: 'FINISHED' },
    ];
    let asked = 0;
    // The page may read the report twice as it opens; the count starts once it is drawn.
    let drawn = false;
    await page.route(`${API}/batches/batch-1`, (route) =>
      route.fulfill({
        json: {
          ...REPORT,
          ...answers[drawn ? Math.min(++asked, 2) : 0],
        },
      }),
    );
    await page.goto('/settings/customer-import/batch-1');
    const progress = page.getByTestId('import-progress');
    await expect(progress).toHaveText('قُرئ 25 من 200، والاستيراد مستمرّ.');
    await expect(page.locator('main')).toContainText('يمكنك مغادرة هذه الشاشة');
    // Half a file of refused rows is not offered as «the refused rows».
    await expectAbsentWithin(page.locator('main'), (s) =>
      s.getByTestId('import-download-refused'),
    );
    drawn = true;
    await expect(progress).toContainText('وفُحص منهم 3');
    await expect(page.getByTestId('import-headline')).toHaveText(
      'دخل 7 من 200، ورُفض 193.',
    );
    await expect(page.getByTestId('import-download-refused')).toBeVisible();
  });

  test('module 11 — a refused row nobody corrected: the day it goes, and what is left of it', async ({
    page,
  }) => {
    await signIn(page, CORRECTOR);
    await mockReport(page, { waiting: 192, deleted: 1 }, [
      {
        ...row(0, null),
        correctable: false,
        deletedAt: '2026-12-24T02:00:00.000Z',
      },
      row(1),
    ]);
    await page.goto('/settings/customer-import/batch-1');
    await expect(page.getByTestId('import-deletes-from')).toContainText('2027');
    await expect(page.getByTestId('import-deleted')).toContainText('1');
    const gone = page.locator('[data-import-row="2"]');
    await expect(gone).toContainText('حُذفت بياناته في');
    await expectAbsentWithin(gone, (g) => g.getByTestId('import-correct'));
  });

  test('an import that stopped says so, keeps its numbers, and says what to do', async ({
    page,
  }) => {
    await signIn(page, IMPORTER);
    await mockReport(page, { state: 'STOPPED', imported: 4, refused: 6 });
    await answer(page, '/batches?*', paged([{ ...BATCH, state: 'STOPPED' }]));
    await page.goto('/settings/customer-import/batch-1');
    await expect(page.getByTestId('import-headline')).toHaveText(
      'دخل 4 من 200، ورُفض 6.',
    );
    await expect(page.locator('main')).toContainText('استورد الملف نفسه');
    await page.goto('/settings/customer-import');
    await expect(page.locator('[data-pipeline-row="batch-1"]')).toContainText(
      'توقّف قبل أن ينتهي',
    );
  });

  test('every section says it is empty in its own words', async ({ page }) => {
    await signIn(page, IMPORTER);
    await mockReport(
      page,
      {
        imported: 200,
        refused: 0,
        waiting: 0,
        incomplete: 0,
        needsEmployee: 0,
        policiesWithErrors: 0,
      },
      [],
    );
    await page.goto('/settings/customer-import/batch-1');
    await expect(page.getByTestId('import-headline')).toHaveText(
      'دخل 200 من 200، ورُفض 0.',
    );
    const group = page.locator('[data-import-group]');
    await expect(group).toContainText('لا صفوف مرفوضة');
    for (const [tab, words] of [
      ['ملفها ناقص', 'ملفه مكتمل'],
      ['بحاجة إلى موظف مسؤول', 'مع موظفه المسؤول'],
      ['للمراجعة', 'لا شيء للمراجعة'],
      ['وثائق فيها خطأ', 'لا خطأ في ورقة الوثائق'],
    ]) {
      await page.getByRole('tab', { name: tab }).click();
      await expect(group).toContainText(words);
    }
  });

  test('an unknown file and a failed one are two sentences', async ({
    page,
  }) => {
    await signIn(page, IMPORTER);
    await answer(
      page,
      '/batches/gone',
      { statusCode: 404, message: 'no' },
      404,
    );
    await page.goto('/settings/customer-import/gone');
    await expect(page.locator('main')).toContainText(
      'لا يوجد استيراد بهذا العنوان',
    );
    await expect(
      page.getByRole('link', { name: 'كل الملفات المستوردة' }),
    ).toBeVisible();
    await answer(
      page,
      '/batches/gone',
      { statusCode: 500, message: 'no' },
      500,
    );
    await page.reload();
    await expect(page.locator('main')).toContainText(
      'حدث خطأ ما — حاول مرة أخرى',
    );
  });

  test('the correction code without a customer code is told what is missing', async ({
    page,
  }) => {
    await signIn(page, ['CLAIMS_OFFICER'], ['customer-import.correct']);
    await mockReport(page);
    await page.goto('/settings/customer-import/batch-1');
    await expect(
      page.locator('[data-import-group] [data-permission-refusal]'),
    ).toBeVisible();
    await expectAbsentWithin(page.locator('[data-import-group]'), (s) =>
      s.getByTestId('import-correct'),
    );
  });
});

test.describe('correcting a row', () => {
  test('what cannot be drawn is shown and sent back untouched, and a second reader’s decision is said', async ({
    page,
  }) => {
    await signIn(page, CORRECTOR);
    await mockReport(page, {}, [row(0, 'سيرين')]);
    await answer(page, '/rows/row-0', FORM);
    const sent: { values: Record<string, string> }[] = [];
    let taken = false;
    await page.route(`${API}/rows/row-0/correct`, (route) => {
      sent.push(route.request().postDataJSON() as (typeof sent)[number]);
      return taken
        ? route.fulfill({
            status: 409,
            json: {
              statusCode: 409,
              code: 'IMPORT_ROW_ALREADY_DECIDED',
              message: 'x',
            },
          })
        : route.fulfill({ status: 200, json: { landed: false, row: FORM } });
    });
    await page.goto('/settings/customer-import/batch-1');
    await page.getByTestId('import-correct').click();
    const panel = page.getByTestId('import-correct-panel');
    const written = panel.getByTestId('import-cell-dateOfBirth-written');
    await expect(written).toContainText('لا أعرف');
    await panel
      .getByTestId('import-cell-languagePreference')
      .selectOption({ label: 'الإنجليزية' });
    await panel.getByTestId('import-correct-submit').click();
    await expect(panel).toContainText('ما كتبته محفوظ');
    expect(sent[0].values).toEqual({
      givenName: 'سيرين',
      dateOfBirth: 'لا أعرف',
      languagePreference: 'الإنجليزية',
    });

    await written.getByRole('button', { name: 'امسحها' }).click();
    taken = true;
    await panel.getByTestId('import-correct-submit').click();
    await expect(panel.getByRole('alert').first()).toBeVisible();
    expect(sent[1].values.dateOfBirth).toBe('');
  });
});
