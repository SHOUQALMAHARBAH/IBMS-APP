import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {
  afterSave,
  bad,
  badForm,
  list,
  many,
  motor,
  motorForm,
  pageOf,
  scan,
  serveForms,
  uses,
} from './support/office-form-fixtures';

/** CLOSING STAGE 1 — the office's own forms: brought in, checked beside their paper, tied and switched on. FIXTURES. */
const PICS = process.env.C1F_PICS;
async function shoot(page: Page, name: string) {
  if (!PICS) return;
  mkdirSync(PICS, { recursive: true });
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(500);
    await page.screenshot({
      path: `${PICS}/${name}-${width}.png`,
      fullPage: true,
    });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}
const noSideways = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth <=
      document.documentElement.clientWidth,
  );
const clean = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa'])
    .exclude('iframe')
    .analyze();
  expect(violations.map((f) => `${f.id}: ${f.nodes[0]?.html}`)).toEqual([]);
};
const LIST = '/office-forms';
const USES = '/office-forms/uses';
const v = bad();
const VERSION = `/office-forms/versions/${v.id}`;
const REVIEW = `/settings/forms/${v.form.id}/versions/${v.id}`;
const reviewReads = (version = v) => ({
  [VERSION]: version,
  [`${VERSION}/page`]: pageOf('bad'),
  [`/office-forms/${v.form.id}`]: badForm(),
  '/office-forms/grade': { grade: 'CONFIDENTIAL', floor: null },
});
const line = (page: Page, at: string) => page.locator(`[data-line="${at}"]`);
const openLine = (page: Page, at: string) =>
  line(page, at).locator('[data-line-face]').click();
const paper = (page: Page) =>
  page.frameLocator('[data-testid="office-form-paper"]');

test('the list says whose each form is, what it serves and what waits', async ({
  page,
}) => {
  await serveForms(page, { [LIST]: list() });
  await page.goto('/settings/forms');
  const rows = page.locator('[data-form]');
  await expect(rows).toHaveCount(16);
  // What waits for somebody stands first.
  await expect(rows.first()).toContainText('بانتظار المراجعة');
  const motorRow = rows.filter({ hasText: 'نموذج طلب تأمين مركبات' });
  await expect(motorRow).toContainText('الأصلي');
  await expect(motorRow).toContainText('46');
  await expect(motorRow).toContainText('تأمين المركبات الإلزامي');
  await clean(page);
  await shoot(page, '01-list');
  await page
    .getByTestId('office-forms-filter')
    .locator('[data-state="OPERATION"]')
    .click();
  await expect(rows).toHaveCount(10);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await noSideways(page)).toBe(true);
});

test('empty, failed and refused: each says what to do next', async ({
  page,
}) => {
  await serveForms(page, { [LIST]: [] });
  await page.goto('/settings/forms');
  await expect(page.getByTestId('office-forms-empty')).toContainText(
    'نموذج جديد',
  );
  await serveForms(page, {});
  await page.goto('/settings/forms');
  await expect(page.getByTestId('money-load-failed')).toContainText(
    'حاول مرة أخرى',
  );
  await serveForms(page, {}, {}, ['customer.read']);
  for (const path of [
    '/settings/forms',
    '/settings/forms/one',
    '/settings/forms/one/versions/first',
  ]) {
    await page.goto(path);
    await expect(page.getByTestId('office-forms-refused')).toContainText(
      'إدارة نماذج المكتب',
    );
  }
});

test('a PDF is told apart before the press, and may be written on the screen instead', async ({
  page,
}) => {
  const made = { formId: v.form.id, versionId: v.id };
  const sent = await serveForms(
    page,
    { [LIST]: list(), ...reviewReads() },
    { 'POST /office-forms/upload': made, 'POST /office-forms/built': made },
  );
  await page.goto('/settings/forms');
  await page.getByTestId('office-form-new').click();
  await page.getByTestId('office-form-name').fill('طلب تأمين معدات');
  await page.getByTestId('office-form-file').setInputFiles({
    name: 'نموذج قديم.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4'),
  });
  await expect(page.getByTestId('office-form-scan')).toContainText(
    'ورقةً تُطبع وتُرفَق',
  );
  await expect(page.getByTestId('office-form-new-submit')).toHaveText(
    'احفظه ورقةً',
  );
  await clean(page);
  await shoot(page, '02-upload-pdf');
  await page.getByTestId('office-form-write-instead').click();
  await page.getByTestId('office-form-new-submit').click();
  await expect(page).toHaveURL(new RegExp(REVIEW));
  expect(sent[0]).toMatchObject({
    path: '/office-forms/built',
    body: { purpose: 'APPLICATION', items: [{ kind: 'SECTION' }] },
  });
});

test('an old Word file is stopped here, and a refused file keeps the panel open', async ({
  page,
}) => {
  const sent = await serveForms(
    page,
    { [LIST]: list() },
    {
      'POST /office-forms/upload': {
        statusCode: 422,
        code: 'WORD_FORM_HAS_MACROS',
        message: 'macros',
      },
    },
  );
  await page.goto('/settings/forms');
  await page.getByTestId('office-form-new').click();
  await page.getByTestId('office-form-name').fill('نموذج الشركة');
  const choose = (name: string) =>
    page.getByTestId('office-form-file').setInputFiles({
      name,
      mimeType: 'application/msword',
      buffer: Buffer.from('x'),
    });
  await choose('قديم.doc');
  const panel = page.getByTestId('office-form-new-panel');
  await expect(panel).toContainText('ملف Word قديم');
  await page.getByTestId('office-form-new-submit').click();
  expect(sent).toEqual([]);
  await choose('نموذج.docx');
  await page.getByTestId('office-form-new-submit').click();
  await expect(panel).toContainText('وحدات ماكرو');
  await expect(page.getByTestId('office-form-name')).toHaveValue(
    'نموذج الشركة',
  );
});

test('a place takes forms in order, beside the original or instead of it', async ({
  page,
}) => {
  const all = uses();
  const own = all.forms.find((f) => f.name === 'نموذج الاختيارات')!;
  const withOwn = {
    ...all,
    forms: all.forms.map((f) =>
      f === own ? { ...f, activeVersionId: 'on', name: 'طلب تأمين سفر' } : f,
    ),
  };
  const sent = await serveForms(
    page,
    { [USES]: withOwn },
    { [`PUT ${USES}`]: withOwn },
  );
  await page.goto('/settings/forms?tab=uses');
  const travel = page.locator('[data-line*="السفر"]').first();
  await expect(line(page, 'تأمين الطائرات المسيّرة')).toContainText(
    'يأخذ النموذج العام إلى أن يُربط',
  );
  await expect(travel.locator('[data-kind="CANCELLATION"]')).toContainText(
    'لا نموذج',
  );
  await clean(page);
  await shoot(page, '03-uses');
  await travel.locator('[data-kind="NEW"]').getByRole('button').click();
  const panel = page.getByTestId('office-form-use-panel');
  await page.getByTestId('office-form-use-add').selectOption(own.id);
  await expect(panel).toContainText('إلى جانبه');
  await panel.getByRole('button', { name: 'قدّم «طلب تأمين سفر»' }).click();
  await shoot(page, '04-use-panel');
  await panel.locator('[data-state="REPLACES"]').click();
  await expect(panel.locator('[data-chosen-form]')).toHaveCount(1);
  await panel.getByTestId('office-form-use-also').first().check();
  await page.getByTestId('office-form-use-submit').click();
  await expect(page.getByTestId('office-form-use-saved')).toBeVisible();
  expect(sent.map((s) => [s.body.applicationKind, s.body.formIds])).toEqual([
    ['NEW', [own.id]],
    ['RENEWAL', [own.id]],
  ]);
});

test('an operation is never left without a form, and the refusal says so', async ({
  page,
}) => {
  await serveForms(
    page,
    { [USES]: uses() },
    {
      [`PUT ${USES}`]: {
        statusCode: 422,
        code: 'OFFICE_FORM_OPERATION_NEEDS_ONE',
        message: 'one',
      },
    },
  );
  await page.goto('/settings/forms?tab=operations');
  await expect(page.locator('[data-operation]')).toHaveCount(10);
  await page.locator('[data-operation="CONSENT"]').getByRole('button').click();
  const panel = page.getByTestId('office-form-use-panel');
  await panel.getByRole('button', { name: /أزِل/ }).click();
  await page.getByTestId('office-form-use-submit').click();
  await expect(panel).toContainText('لا تبقى العملية بلا نموذج');
  await panel.getByTestId('office-form-use-original').click();
  await expect(panel.locator('[data-chosen-form]')).toHaveCount(1);
});

test('one form shows its versions, who made them and where it is offered', async ({
  page,
}) => {
  const form = motorForm();
  const path = `/office-forms/${form.id}`;
  const made = { formId: form.id, versionId: 'next' };
  const sent = await serveForms(
    page,
    { [path]: form, '/office-forms/versions/next': { ...motor(), id: 'next' } },
    { [`POST ${path}/versions`]: made, [`PATCH ${path}`]: form },
  );
  await page.goto(`/settings/forms/${form.id}`);
  await expect(page.locator('[data-version="2"]')).toContainText(
    'شغّلها ليان الخطيب',
  );
  await expect(page.locator('[data-version="1"]')).toContainText('سابقة');
  await clean(page);
  await shoot(page, '05-one-form');
  await page.getByRole('tab', { name: 'أين يُستعمل' }).click();
  await expect(page.getByTestId('office-form-places')).toContainText('تجديد');
  await page.getByTestId('office-form-rename').click();
  await page.getByTestId('office-form-name').fill('طلب تأمين المركبات');
  await page.getByTestId('office-form-rename-submit').click();
  await expect(page.getByTestId('office-form-done')).toBeVisible();
  await page.getByTestId('office-form-new-version').click();
  await page.getByTestId('office-form-version-submit').click();
  await expect(page).toHaveURL(/versions\/next$/);
  expect(sent.map((s) => s.method)).toEqual(['PATCH', 'POST']);
});

test('the review stands beside its paper, and a press on one shows the other', async ({
  page,
}) => {
  await serveForms(page, reviewReads());
  await page.goto(REVIEW);
  await expect(page.getByTestId('office-form-marks')).toContainText('5');
  // What waits is marked on the paper.
  await expect(paper(page).locator('[data-at="5"]')).toHaveAttribute(
    'data-waits',
    '',
  );
  await paper(page).locator('[data-at="3"]').click();
  await expect(line(page, 'f001').getByTestId('line-label')).toHaveValue(
    'اسم مالك المعدة',
  );
  await openLine(page, 'f007');
  await expect(paper(page).locator('[data-at="8.3.2"]')).toHaveAttribute(
    'data-here',
    '',
  );
  // One editor at a time.
  await expect(page.locator('[data-line-editor]')).toHaveCount(1);
  await page.getByTestId('office-form-next-mark').click();
  await expect(line(page, 'f015')).toContainText('يُملأ من قبل الموظف');
  await clean(page);
  await page.getByTestId('office-form-next-mark').click();
  await shoot(page, '06-review');
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await noSideways(page)).toBe(true);
  await page.getByRole('tab', { name: 'الورقة' }).click();
  await expect(page.getByTestId('office-form-paper')).toBeVisible();
  if (PICS) {
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${PICS}/07-review-paper-390.png` });
  }
  await paper(page).locator('[data-at="3"]').click();
  await expect(line(page, 'f001').getByTestId('line-label')).toBeVisible();
});

test('a version is thrown away as it was opened', async ({ page }) => {
  await serveForms(page, reviewReads());
  await page.goto(REVIEW);
  const asked = page.waitForRequest((r) => r.method() === 'DELETE');
  await page.getByRole('button', { name: 'ألغِ هذه النسخة' }).click();
  await page.getByRole('button', { name: 'ألغِ هذه النسخة' }).last().click();
  expect(new URL((await asked).url()).searchParams.get('stamp')).toBe(v.stamp);
});

test('it is not switched on while a mark waits, and each mark is answered by one press', async ({
  page,
}) => {
  const sent = await serveForms(page, reviewReads(), {
    [`PUT ${VERSION}`]: (body: never) => afterSave(v, body),
    [`POST ${VERSION}/activate`]: badForm(),
  });
  await page.goto(REVIEW);
  await page.getByTestId('office-form-switch-on').click();
  await expect(page.getByTestId('office-form-waits')).toContainText('بقي: 5');
  await shoot(page, '08-refused-to-switch-on');
  expect(sent).toEqual([]);
  await page.getByTestId('office-form-next-mark').click();
  for (const answer of [
    'c1fDoubtIsField',
    'c1fDoubtIsText',
    'c1fDoubtFine',
    'c1fDoubtFine',
  ]) {
    await page.locator(`[data-answer="${answer}"]`).click();
    await page.getByTestId('doubt-next').click();
  }
  await page.locator('[data-answer="c1fDoubtFine"]').click();
  await expect(page.getByTestId('office-form-marks')).toContainText(
    'لا شيء ينتظر جوابك',
  );
  await page.getByTestId('office-form-switch-on').click();
  const dialog = page.getByTestId('office-form-switch-on-dialog');
  await expect(dialog).toContainText('ما مُلئ قبلها يبقى على نسخته');
  await dialog.getByRole('button', { name: 'شغّل النموذج' }).click();
  await expect(page).toHaveURL(/\?done=on$/);
  expect(sent.map((s) => s.method)).toEqual(['PUT', 'POST']);
  // What goes live is what was saved a moment ago, by its own stamp and not the one it was opened with.
  expect(sent.map((s) => s.body.stamp)).toEqual([
    v.stamp,
    `${v.stamp.slice(0, 63)}+`,
  ]);
  const items = sent[0].body.items as Record<string, unknown>[];
  expect(items).toHaveLength(v.items.length);
  expect(items[3]).toMatchObject({
    key: 'f004',
    kind: 'FIELD',
    grade: 'CONFIDENTIAL',
    doubtAnswered: true,
  });
});

test('one or several is asked as a question, and what is fixed as top cannot be lowered', async ({
  page,
}) => {
  const choices = many();
  const path = `/office-forms/versions/${choices.id}`;
  const [first, ...rest] = choices.items;
  const top = 'HIGHLY_CONFIDENTIAL' as const;
  const sealed = {
    ...choices,
    items: [
      { ...first, kind: 'FIELD' as const, grade: top, gradeFloor: top },
      ...rest,
    ],
  };
  await serveForms(page, { [path]: sealed, [`${path}/page`]: pageOf('bad') });
  await page.goto(`/settings/forms/${choices.form.id}/versions/${choices.id}`);
  await page.getByTestId('office-form-next-mark').click();
  await expect(line(page, 'f005')).toContainText(
    'هل يختار العميل واحداً فقط أم أكثر؟',
  );
  await page.locator('[data-answer="c1fDoubtMany"]').click();
  await expect(line(page, 'f005')).toContainText('أكثر من اختيار');
  await openLine(page, 'f001');
  await expect(
    line(page, 'f001').getByTestId('line-grade').locator('option'),
  ).toHaveText(['اختر الدرجة', 'سرّي جداً']);
  await expect(line(page, 'f001')).toContainText('لا تنزل عن «سرّي جداً»');
});

test('a question that may be about health is asked as one, and a yes closes its answer', async ({
  page,
}) => {
  const asked = {
    ...v,
    items: v.items.map((item, i) => ({
      ...item,
      doubt: i === 0 ? ('HEALTH_QUESTION' as const) : null,
      doubtAnswered: false,
      grade: i === 0 ? ('INTERNAL' as const) : item.grade,
    })),
  };
  const sent = await serveForms(page, reviewReads(asked), {
    [`PUT ${VERSION}`]: (body: never) => afterSave(asked, body),
  });
  await page.goto(REVIEW);
  await page.getByTestId('office-form-next-mark').click();
  await expect(line(page, 'f001')).toContainText('هل هذا السؤال عن صحة أحد؟');
  await clean(page);
  await shoot(page, '11-health-question');
  await page.locator('[data-answer="c1fDoubtIsHealth"]').click();
  await expect(page.getByTestId('office-form-marks')).toContainText(
    'لا شيء ينتظر جوابك',
  );
  await page.getByTestId('office-form-save').click();
  await expect(page.getByTestId('office-form-saved')).toBeVisible();
  expect((sent[0].body.items as Record<string, unknown>[])[0]).toMatchObject({
    key: 'f001',
    grade: 'HIGHLY_CONFIDENTIAL',
    doubtAnswered: true,
    aboutHealth: true,
  });
});

test('a saved yes about his health is not asked again, and its grade goes no lower', async ({
  page,
}) => {
  const top = 'HIGHLY_CONFIDENTIAL' as const;
  const said = {
    ...v,
    items: v.items.map((item, i) => ({
      ...item,
      doubt: i === 0 ? ('HEALTH_QUESTION' as const) : null,
      doubtAnswered: i === 0,
      ...(i === 0 ? { grade: top, gradeFloor: top } : {}),
    })),
  };
  await serveForms(page, reviewReads(said));
  await page.goto(REVIEW);
  await openLine(page, 'f001');
  const first = line(page, 'f001');
  await expect(first.locator('[data-doubt-answered]')).toBeVisible();
  await expect(first.getByRole('button', { name: 'أعد السؤال' })).toHaveCount(
    0,
  );
  await expect(first.getByTestId('line-grade').locator('option')).toHaveText([
    'اختر الدرجة',
    'سرّي جداً',
  ]);
});

test('a form is written line by line, and what is missing is said beside its own line', async ({
  page,
}) => {
  const empty = {
    ...v,
    form: { ...v.form, origin: 'BUILT' as const },
    hasFile: false,
    items: [
      {
        ...v.items[8],
        key: 'a001',
        label: 'القسم الأول',
        onPaper: false,
        places: [],
      },
    ],
  };
  const sent = await serveForms(page, reviewReads(empty), {
    [`PUT ${VERSION}`]: (body: never) => afterSave(empty, body),
  });
  await page.goto(REVIEW);
  await expect(page.locator('[data-add="GROUP"]')).toBeVisible();
  await expect(page.getByTestId('office-form-paper')).toHaveCount(0);
  await page.locator('[data-add="GROUP"]').click();
  await page.getByTestId('line-label').fill('المعدات');
  await page.getByTestId('line-add-column').click();
  await page.getByTestId('line-label').fill('رقم المعدة');
  await page.locator('[data-add="FIELD"]').click();
  await page.getByTestId('office-form-save').click();
  await expect(page.getByTestId('office-form-error')).toContainText(
    'خانات فيها نقص: 1',
  );
  const added = line(page, 'a004');
  await expect(added).toContainText('اكتب الكلام');
  await added.getByTestId('line-label').fill('نوع العقد');
  await added.getByTestId('line-type').selectOption('CHOICE');
  await added.getByTestId('line-options').fill('شراء\nإيجار');
  await expect(added.getByTestId('line-grade')).toHaveValue('CONFIDENTIAL');
  // What was missing is written now, so nothing says it any more.
  await expect(page.getByTestId('office-form-error')).toHaveCount(0);
  await shoot(page, '09-written-here');
  await page.getByTestId('office-form-save').click();
  await expect(page.getByTestId('office-form-saved')).toBeVisible();
  const items = sent[0].body.items as Record<string, unknown>[];
  expect(items.map((item) => [item.key, item.kind, item.groupKey])).toEqual([
    ['a001', 'SECTION', null],
    ['a002', 'GROUP', null],
    ['a003', 'FIELD', 'a002'],
    ['a004', 'FIELD', null],
  ]);
  expect(items[3]).toMatchObject({
    dataType: 'CHOICE',
    options: ['شراء', 'إيجار'],
  });
});

test('a second person’s save is told plainly, and nothing typed is lost by it', async ({
  page,
}) => {
  await serveForms(page, reviewReads(), {
    [`PUT ${VERSION}`]: {
      statusCode: 409,
      code: 'OFFICE_FORM_CHANGED_MEANWHILE',
      message: 'changed',
    },
  });
  await page.goto(REVIEW);
  await openLine(page, 'f001');
  const label = line(page, 'f001').getByTestId('line-label');
  await label.fill('اسم صاحب المعدة');
  await page.getByTestId('office-form-save').click();
  await expect(page.getByTestId('office-form-error')).toContainText(
    'حفظ زميل هذا النموذج',
  );
  await expect(label).toHaveValue('اسم صاحب المعدة');
  await serveForms(page, reviewReads({ ...v, stamp: 'another' }));
  await page.getByTestId('office-form-refresh-trigger').click();
  await page
    .getByTestId('office-form-refresh')
    .getByRole('button', { name: 'حدّث الصفحة' })
    .click();
  await expect(page.getByTestId('office-form-save-state')).toHaveAttribute(
    'data-changed',
    'false',
  );
  await expect(line(page, 'f001')).toContainText('اسم مالك المعدة');
});

test('leaving with something unsaved asks first', async ({ page }) => {
  await serveForms(page, reviewReads());
  await page.goto(REVIEW);
  await openLine(page, 'f002');
  await line(page, 'f002').getByTestId('line-hide').click();
  const away = page.getByRole('link', { name: 'صفحة النموذج' });
  await away.click();
  const ask = page.getByTestId('unsaved-work-leave');
  await expect(ask).toContainText('تغييراتك لم تُحفَظ');
  await ask.getByRole('button', { name: 'ابقَ هنا' }).click();
  await expect(line(page, 'f002')).toContainText('مخفيّة');
  await away.click();
  await ask.getByRole('button', { name: 'اخرج بلا حفظ' }).click();
  await expect(page).toHaveURL(new RegExp(`/settings/forms/${v.form.id}$`));
});

test('a paper with no boxes is switched on as it is', async ({ page }) => {
  const kept = scan();
  await serveForms(page, { [`/office-forms/versions/${kept.id}`]: kept });
  await page.goto(`/settings/forms/${kept.form.id}/versions/${kept.id}`);
  await expect(page.getByTestId('office-form-paper-only')).toBeVisible();
  await expect(page.getByTestId('office-form-save')).toHaveCount(0);
  await expect(page.getByTestId('office-form-switch-on')).toBeEnabled();
  await shoot(page, '10-scan');
});

test('a version in use is read and not changed, a section at a time', async ({
  page,
}) => {
  const used = motor();
  const path = `/office-forms/versions/${used.id}`;
  await serveForms(page, { [path]: used, [`${path}/page`]: pageOf('motor') });
  await page.goto(`/settings/forms/${used.form.id}/versions/${used.id}`);
  await expect(line(page, 'f001')).toBeVisible();
  await expect(page.getByTestId('office-form-switch-on')).toHaveCount(0);
  await expect(page.locator('[data-section-add]')).toHaveCount(0);
  await expect(line(page, 'f030')).toHaveCount(0);
  await page.getByRole('button', { name: /ثانياً: بيانات المركبة/ }).click();
  await openLine(page, 'f028');
  await expect(page.locator('[data-line-words="f028"]')).toContainText(
    'نقل بضائع',
  );
  await shoot(page, '11-in-use');
});

test('the whole review is worked with the keyboard alone', async ({ page }) => {
  await serveForms(page, reviewReads());
  await page.goto(REVIEW);
  await page.getByTestId('office-form-next-mark').press('Enter');
  await expect(line(page, 'f004').locator('[data-line-face]')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.locator('[data-answer="c1fDoubtIsField"]')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(line(page, 'f004')).toContainText('كلمات');
});
