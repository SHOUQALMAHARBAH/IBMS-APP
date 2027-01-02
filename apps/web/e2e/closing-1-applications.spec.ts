import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {
  FILL,
  itemOf,
  READ,
  SALES,
  serveApplications,
  wire,
  type Asked,
} from './support/application-fixtures';
import { API, serve } from './support/money-fixtures';
import { pickEntity } from './support/pick-entity';
import { mockSignedIn } from './support/signed-in';

/** CLOSING STAGE 1 — the office's own applications: begun, filled, finished, signed, handed over. */
const { motor, health, signed } = wire;
const openOne = async (page: Page, id = motor.id) => {
  await page.goto(`/insurance-applications/forms/${id}`);
  await expect(page.getByTestId('application-record')).toBeVisible();
};
const section = (page: Page, title: string) =>
  page.locator(`[data-section^="${title}"]`);
const box = (page: Page, form: typeof motor, name: string) =>
  page.locator(`[data-box="${itemOf(form, name).id}"]`);
const textIn = (page: Page, form: typeof motor, name: string) =>
  box(page, form, name).getByRole('textbox');
const savedAnswers = (sent: Asked[]) =>
  sent.filter((s) => s.method === 'PUT').map((s) => s.body);
const noSideways = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth <=
      document.documentElement.clientWidth,
  );

test.describe('the list', () => {
  test('stands first, and its filters go to the api', async ({ page }) => {
    const sent = await serveApplications(page, null, [
      ...SALES,
      'insurance-application.read',
    ]);
    await page.goto('/insurance-applications');
    await expect(page.getByRole('tab').first()).toHaveText(/طلبات التأمين/);
    await expect(page.getByRole('tab').nth(1)).toHaveText(/بعد اختيار العميل/);
    const list = page.locator('[data-pipeline="application-forms"]');
    await expect(list).toContainText('سامر محمود الحديد');
    await expect(list).toContainText('أُرسل إلى شركة');
    await page.getByTestId('application-search').fill('الحديد');
    await page.getByTestId('application-search').press('Enter');
    await expect
      .poll(() => sent.at(-1)?.query)
      .toMatchObject({ q: 'الحديد', page: '0' });
    await page
      .getByTestId('application-filter-shared')
      .selectOption({ label: 'أُرسلت بياناته إلى شركة' });
    await expect
      .poll(() => sent.at(-1)?.query)
      .toMatchObject({ q: 'الحديد', shared: 'yes' });
  });

  test('empty says how to begin; a search with no answer says what to change', async ({
    page,
  }) => {
    await serveApplications(page, null, SALES, ({ path }) =>
      path === ''
        ? { json: { items: [], total: 0, page: 0, pageSize: 25, states: {} } }
        : undefined,
    );
    await page.goto('/insurance-applications');
    await expect(page.locator('main')).toContainText('لتبدأ أول طلب');
    await page.getByTestId('application-search').fill('زيد');
    await page.getByTestId('application-search').press('Enter');
    await expect(page.locator('main')).toContainText('لا طلب يطابق بحثك');
    await page.getByTestId('application-filters-clear').click();
    await expect(page.locator('main')).toContainText('لتبدأ أول طلب');
  });

  test('each code opens its own tab alone, and no code opens nothing', async ({
    page,
  }) => {
    await serveApplications(page, null, READ);
    await page.goto('/insurance-applications');
    await expect(page.getByRole('tab')).toHaveCount(1);
    await expect(page.getByTestId('application-new')).toHaveCount(0);
    await serveApplications(page, null, ['financial-report.view']);
    await page.goto('/insurance-applications');
    await expect(
      page.getByTestId('insurance-applications-refused'),
    ).toBeVisible();
    await page.goto('/insurance-applications/forms/one');
    await expect(page.getByTestId('application-refused')).toBeVisible();
  });
});

test.describe('a new one', () => {
  const LINE = 'تأمين المركبات الشامل';
  const begin = async (page: Page) => {
    await page.goto('/insurance-applications');
    await page.getByTestId('application-new').click();
    await pickEntity(
      page,
      'customer',
      { id: motor.customer.id, legalName: motor.customer.legalName },
      { route: `${API}/customers/search**` },
    );
    await page.getByTestId('application-line').selectOption({ label: LINE });
  };

  test('customer, insurance, kind and form, each from the one before it', async ({
    page,
  }) => {
    const sent = await serveApplications(page, null);
    await begin(page);
    await page.getByTestId('application-kind').selectOption({ label: 'جديد' });
    await expect(page.getByTestId('application-form')).toHaveValue(
      motor.form.id,
    );
    await page.getByTestId('application-create').click();
    await expect(page).toHaveURL(new RegExp(motor.id));
    expect(sent.find((s) => s.method === 'POST')?.body).toMatchObject({
      customerId: motor.customer.id,
      insuranceLineId: motor.line.insuranceLineId,
      applicationKind: 'NEW',
      formId: motor.form.id,
    });
  });

  test('a kind with no form says so, and only who manages the forms is sent to them', async ({
    page,
  }) => {
    const choices = structuredClone(wire.choices);
    for (const line of choices)
      for (const kind of line.kinds)
        if (kind.kind === 'CANCELLATION') kind.forms = [];
    for (const codes of [SALES, [...SALES, 'office-form.manage']]) {
      await serveApplications(page, null, codes, ({ path }) =>
        path === '/choices' ? { json: choices } : undefined,
      );
      await begin(page);
      await page
        .getByTestId('application-kind')
        .selectOption({ label: 'إلغاء' });
      const note = page.getByTestId('application-no-form');
      await expect(note).toContainText('لا يوجد نموذج');
      await expect(note.getByRole('link')).toHaveCount(codes === SALES ? 0 : 1);
      await expect(page.getByTestId('application-create')).toHaveCount(0);
    }
  });

  test('one that is open already is offered, and another is made when he means it', async ({
    page,
  }) => {
    const sent = await serveApplications(page, null, SALES, (asked) =>
      asked.path === '' && asked.method === 'POST' && !asked.body.another
        ? { status: 409, json: wire.twin }
        : undefined,
    );
    await begin(page);
    await page.getByTestId('application-kind').selectOption({ label: 'جديد' });
    await page.getByTestId('application-create').click();
    const twin = page.getByTestId('application-open-already');
    await expect(twin).toContainText('2027');
    await expect(page.getByTestId('application-open-twin')).toBeVisible();
    await page.getByTestId('application-make-another').click();
    await expect(page).toHaveURL(new RegExp(motor.id));
    expect(
      sent.filter((s) => s.method === 'POST').map((s) => s.body.another),
    ).toEqual([undefined, true]);
  });
});

test.describe('filling it', () => {
  test('a section at a time; what is typed is saved with the copy it was typed on', async ({
    page,
  }) => {
    const sent = await serveApplications(page, motor);
    await openOne(page);
    await expect(page.locator('[data-section]')).toHaveCount(8);
    await section(page, 'ثانياً').click();
    await expect(
      page.getByTestId('application-section').getByRole('heading'),
    ).toContainText('ثانياً');
    await textIn(page, motor, 'vehicle.plate').fill('22-45678');
    await box(page, motor, 'vehicle.use')
      .getByRole('button', { name: 'خصوصي' })
      .click();
    await expect(page.getByTestId('application-save-bar')).toContainText(
      'كتابة لم تُحفَظ',
    );
    await page.getByTestId('application-save').click();
    await expect(page.getByTestId('application-save-bar')).toContainText(
      'كل ما كتبته محفوظ',
    );
    expect(savedAnswers(sent)).toEqual([
      {
        openedAt: motor.updatedAt,
        answers: [
          {
            itemId: itemOf(motor, 'vehicle.plate').id,
            rows: [{ value: '22-45678' }],
          },
          {
            itemId: itemOf(motor, 'vehicle.use').id,
            rows: [{ value: 'خصوصي' }],
          },
        ],
      },
    ]);
  });

  test('the insured person’s number shows its last digits and is replaced only by another', async ({
    page,
  }) => {
    const sent = await serveApplications(page, motor);
    await openOne(page);
    await section(page, 'أولاً').click();
    const number = box(page, motor, 'customer.nationalNumber');
    await expect(number).toContainText('9921');
    await expect(number.getByRole('textbox')).toHaveCount(0);
    await number.getByRole('button', { name: 'اكتب غيره' }).click();
    await expect(number.getByRole('textbox')).toHaveValue('');
    // An empty box over it is no change.
    await expect(page.getByTestId('application-save')).toBeDisabled();
    await number.getByRole('textbox').fill('9871234567');
    await page.getByTestId('application-save').click();
    await expect.poll(() => savedAnswers(sent)).toHaveLength(1);
    expect(savedAnswers(sent)[0].answers).toEqual([
      {
        itemId: itemOf(motor, 'customer.nationalNumber').id,
        rows: [{ value: '9871234567' }],
      },
    ]);
  });

  test('a driver taken out leaves the others with their own numbers', async ({
    page,
  }) => {
    const sent = await serveApplications(page, motor);
    await openOne(page);
    await section(page, 'خامساً').click();
    const lines = page.locator('[data-line]');
    await expect(lines).toHaveCount(2);
    await lines.first().getByTestId('application-line-remove').click();
    await page.getByTestId('application-line-add').click();
    await lines
      .nth(1)
      .locator(`[data-box="${itemOf(motor, 'driver.name').id}"]`)
      .getByRole('textbox')
      .fill('ليان سامر الحديد');
    await page.getByTestId('application-save').click();
    await expect.poll(() => savedAnswers(sent)).toHaveLength(1);
    expect(savedAnswers(sent)[0].answers).toEqual(
      expect.arrayContaining([
        {
          itemId: itemOf(motor, 'driver.name').id,
          rows: [{ keepFrom: 1 }, { value: 'ليان سامر الحديد' }],
        },
        {
          itemId: itemOf(motor, 'driver.nationalNumber').id,
          rows: [{ keepFrom: 1 }, { value: null }],
        },
      ]),
    );
    await expect(lines).toHaveCount(2);
    await expect(lines.first()).toContainText('4412');
  });

  test('a box the api refuses is the one he is taken to, and nothing typed is lost', async ({
    page,
  }) => {
    await serveApplications(page, motor, SALES, ({ path }) =>
      path.endsWith('/answers')
        ? {
            status: 400,
            json: {
              code: 'FORM_ANSWER_NOT_A_NUMBER',
              message: 'not a number',
              params: { الخانة: itemOf(motor, 'cover.sumInsured').label },
            },
          }
        : undefined,
    );
    await openOne(page);
    await section(page, 'ثانياً').click();
    await textIn(page, motor, 'cover.sumInsured').fill('خمسة آلاف');
    await section(page, 'ثالثاً').click();
    await page.getByTestId('application-save').click();
    await expect(page.getByTestId('application-save-refused')).toContainText(
      'رقماً فقط',
    );
    await expect(textIn(page, motor, 'cover.sumInsured')).toBeFocused();
    await expect(textIn(page, motor, 'cover.sumInsured')).toHaveValue(
      'خمسة آلاف',
    );
  });

  test('a colleague saved in between: he is told, and his typing stays over the newest copy', async ({
    page,
  }) => {
    let refused = false;
    const newest = structuredClone(motor);
    newest.updatedAt = '2027-01-01T21:00:00.000Z';
    itemOf(newest, 'vehicle.make').answers[0].value = 'كيا سبورتاج';
    const sent = await serveApplications(page, motor, SALES, (asked) => {
      if (asked.path.endsWith('/answers') && !refused) {
        refused = true;
        return {
          status: 409,
          json: { code: 'APPLICATION_CHANGED_MEANWHILE', message: 'changed' },
        };
      }
      return refused && asked.method === 'GET' ? { json: newest } : undefined;
    });
    await openOne(page);
    await section(page, 'ثانياً').click();
    await textIn(page, motor, 'vehicle.plate').fill('22-45678');
    await page.getByTestId('application-save').click();
    await page.getByTestId('application-take-newest').click();
    await expect(textIn(page, motor, 'vehicle.make')).toHaveValue(
      'كيا سبورتاج',
    );
    await expect(textIn(page, motor, 'vehicle.plate')).toHaveValue('22-45678');
    await page.getByTestId('application-save').click();
    await expect.poll(() => savedAnswers(sent)).toHaveLength(2);
    expect(savedAnswers(sent)[1].openedAt).toBe(newest.updatedAt);
  });

  test('leaving with something typed asks, and may save first', async ({
    page,
  }) => {
    const sent = await serveApplications(page, motor, [
      ...SALES,
      'insurance-application.read',
    ]);
    await openOne(page);
    await section(page, 'ثانياً').click();
    await textIn(page, motor, 'vehicle.plate').fill('22-45678');
    const away = page.locator('nav a[href="/insurance-applications"]').first();
    await away.click();
    const asks = page.getByTestId('unsaved-typing-leave');
    await expect(asks).toBeVisible();
    await asks.getByRole('button', { name: 'ابقَ في الطلب' }).click();
    await expect(textIn(page, motor, 'vehicle.plate')).toHaveValue('22-45678');
    await away.click();
    await asks.getByRole('button', { name: 'احفظ ثم اخرج' }).click();
    await expect(page).toHaveURL(/insurance-applications$/);
    expect(savedAnswers(sent)).toHaveLength(1);
  });

  test('where an answer came from is shown when he asks', async ({ page }) => {
    await serveApplications(page, motor);
    await openOne(page);
    await section(page, 'أولاً').click();
    const name = box(page, motor, 'customer.name');
    await expect(name.locator('[data-answer-source]')).toHaveCount(0);
    await page.getByTestId('application-sources').click();
    await expect(name.locator('[data-answer-source="FILE"]')).toContainText(
      'من الملف',
    );
    await expect(
      box(page, motor, 'customer.mobile').locator('[data-answer-source]'),
    ).toContainText('كتبه');
  });
});

test('finishing stops at what is missing and takes him to a box of it', async ({
  page,
}) => {
  const sent = await serveApplications(page, motor);
  await openOne(page);
  await page.getByTestId('application-finish').click();
  const missing = page.getByTestId('application-missing');
  await expect(missing.getByRole('heading')).toHaveCount(4);
  await missing.locator('[data-missing-box="رقم اللوحة"]').click();
  await expect(textIn(page, motor, 'vehicle.plate')).toBeFocused();
  expect(sent.some((s) => s.path.endsWith('/complete'))).toBe(false);
});

test.describe('what is of the top grade', () => {
  const HEALTH = health.items.find(
    (i) =>
      i.kind === 'FIELD' &&
      i.dataType === 'TEXT' &&
      i.answers.some((a) => a.sealed),
  )!;
  const SAID = wire.healthOpened.find((a) => a.itemId === HEALTH.id)!.value;
  const inHealth = (page: Page) => page.locator(`[data-box="${HEALTH.id}"]`);

  test('is opened with a reason, and closed again by leaving the page', async ({
    page,
  }) => {
    const sent = await serveApplications(page, health, SALES, ({ path }) =>
      path.endsWith('/open')
        ? { json: { answers: wire.healthOpened } }
        : undefined,
    );
    await openOne(page, health.id);
    await section(page, 'أولاً').click();
    await expect(inHealth(page)).toContainText('سرّي جداً — مكتوب');
    await page.getByTestId('application-top-show').click();
    await page.getByTestId('application-top-submit').click();
    await expect(
      page.getByTestId('application-panel').locator('[aria-invalid="true"]'),
    ).toBeVisible();
    await page
      .getByTestId('application-top-reason')
      .fill('مراجعة الأجوبة مع العميل قبل إرسالها');
    await page.getByTestId('application-top-submit').click();
    await expect(inHealth(page).getByRole('textbox')).toHaveValue(SAID);
    expect(sent.find((s) => s.path.endsWith('/open'))?.body).toEqual({
      reason: 'مراجعة الأجوبة مع العميل قبل إرسالها',
    });
    await page.reload();
    await section(page, 'أولاً').click();
    await expect(inHealth(page)).toContainText('سرّي جداً — مكتوب');
  });

  test('without its code it is told plainly, and an empty one may still be filled', async ({
    page,
  }) => {
    const sent = await serveApplications(
      page,
      { ...health, mayOpenTopGrade: false },
      FILL,
    );
    await openOne(page, health.id);
    const note = page.getByTestId('application-top-grade');
    await expect(note).toContainText('تستطيع أن تملأ الخانات الفارغة منها');
    await expect(note.getByRole('button')).toHaveCount(0);
    await section(page, 'أولاً').click();
    await expect(inHealth(page)).toContainText('سرّي جداً — مكتوب');
    await expect(inHealth(page).getByRole('button')).toHaveCount(0);
    await section(page, 'رابعاً').click();
    const smoker = box(page, health, 'هل مقدم الطلب أو أي من المشمولين مدخّن؟');
    await smoker.getByRole('button', { name: 'لا', exact: true }).click();
    await page.getByTestId('application-save').click();
    await expect.poll(() => savedAnswers(sent)).toHaveLength(1);
    await expect(smoker).toContainText('سرّي جداً — مكتوب');
  });
});

test('what differs from his file is corrected box by box, with a reason where the file asks one', async ({
  page,
}) => {
  const sent = await serveApplications(page, motor);
  await openOne(page);
  await page.getByTestId('application-correct').click();
  const [first] = motor.corrections;
  for (const other of motor.corrections.slice(1))
    await page.getByTestId(`correct-${other.itemId}`).click();
  const reason = page.getByTestId('application-correct-reason');
  if (first.needsReason) await reason.fill('صحّحه العميل بنفسه من هويته');
  await page.getByTestId('application-correct-submit').click();
  await expect
    .poll(() => sent.find((s) => s.path.endsWith('/file-corrections'))?.body)
    .toMatchObject({ itemIds: [first.itemId] });
  await serveApplications(
    page,
    motor,
    SALES.filter((c) => c !== 'customer.update'),
  );
  await openOne(page);
  await expect(page.getByTestId('application-corrections')).toHaveCount(0);
});

test.describe('after it is finished', () => {
  const complete = {
    ...signed,
    state: 'COMPLETE' as const,
    signed: null,
    shares: [],
  };

  test('it is printed without what is of the top grade unless he writes why', async ({
    page,
  }) => {
    const sent = await serveApplications(
      page,
      { ...health, missing: [], state: 'COMPLETE' },
      SALES,
      ({ path }) =>
        path.endsWith('/print') ? { file: 'application/pdf' } : undefined,
    );
    await openOne(page, health.id);
    await page.getByTestId('application-print').click();
    await page.getByTestId('application-print-submit').click();
    await expect
      .poll(() => sent.filter((s) => s.path.endsWith('/print')))
      .toHaveLength(1);
    await page.getByTestId('application-print').click();
    await page
      .getByTestId('application-print-top')
      .selectOption({ label: 'اطبعها على الورقة' });
    await page
      .getByTestId('application-print-reason')
      .fill('طلبها العميل على نسخته المطبوعة');
    const file = page.waitForEvent('download');
    await page.getByTestId('application-print-submit').click();
    expect((await file).suggestedFilename()).toMatch(/\.pdf$/);
    expect(
      sent.filter((s) => s.path.endsWith('/print')).map((s) => s.body),
    ).toEqual([
      { format: 'pdf' },
      { format: 'pdf', reason: 'طلبها العميل على نسخته المطبوعة' },
    ]);
  });

  test('a company he did not agree to is refused, and the way to his consent stands beside it', async ({
    page,
  }) => {
    await serveApplications(page, complete, SALES, ({ path }) =>
      path.endsWith('/share')
        ? { status: 409, json: wire.shareRefused }
        : undefined,
    );
    await openOne(page, complete.id);
    await page.getByTestId('application-share').click();
    await expect(page.getByTestId('application-share-agreed')).toContainText(
      'شركة الدرع الأردني للتأمين',
    );
    await pickEntity(
      page,
      'insurer',
      { id: 'ins-9', legalName: 'Petra', legalNameAr: 'شركة البتراء للتأمين' },
      { route: `${API}/insurers/search**` },
    );
    await page.getByTestId('application-share-submit').click();
    const panel = page.getByTestId('application-panel');
    await expect(panel.getByRole('alert')).toContainText(
      'شركة البتراء للتأمين',
    );
    await expect(
      page.getByTestId('application-share-agreed').getByRole('link'),
    ).toHaveAttribute(
      'href',
      `/customers/${complete.customer.id}?pane=consents`,
    );
  });

  test('is opened for correction only while no company holds it', async ({
    page,
  }) => {
    await serveApplications(page, complete);
    await openOne(page, complete.id);
    await expect(page.getByTestId('application-reopen')).toBeVisible();
    await serveApplications(page, { ...complete, shares: signed.shares });
    await openOne(page, complete.id);
    await expect(page.getByTestId('application-share')).toBeVisible();
    await expect(page.getByTestId('application-reopen')).toHaveCount(0);
  });

  test('its signed copy asks for the reason exactly when the api does', async ({
    page,
  }) => {
    for (const signedCopyNeedsReason of [false, true]) {
      const sent = await serveApplications(
        page,
        { ...signed, signedCopyNeedsReason },
        SALES,
        ({ path }) =>
          path.endsWith('/signed/open') ? { file: 'image/png' } : undefined,
      );
      await openOne(page, signed.id);
      await page.getByTestId('application-open-signed').click();
      const asked = () =>
        sent.filter((s) => s.path.endsWith('/signed/open')).length;
      if (signedCopyNeedsReason) {
        await expect(page.getByTestId('application-panel')).toBeVisible();
        expect(asked()).toBe(0);
      } else await expect.poll(asked).toBe(1);
    }
  });

  test('signed and handed over: to whom, when, by whom, by what way, and every box', async ({
    page,
  }) => {
    await serveApplications(page, signed);
    await openOne(page, signed.id);
    const shares = page.getByTestId('application-shares');
    await expect(shares).toContainText('شركة الدرع الأردني للتأمين');
    await expect(shares).toContainText('رنا الخطيب');
    await expect(shares).toContainText('نزّل الموظف الملف');
    await expect(shares.getByText('رقم الشاصي')).toBeHidden();
    await shares.locator('summary').click();
    await expect(shares.getByText('رقم الشاصي')).toBeVisible();
    // Nothing on it changes any more.
    await expect(page.getByTestId('application-save-bar')).toHaveCount(0);
    await expect(page.getByTestId('application-cancel')).toHaveCount(0);
    await expect(page.getByTestId('application-open-signed')).toBeVisible();
  });

  test('his signature is no consent in the system: each stands with the place it is taken', async ({
    page,
  }) => {
    await serveApplications(page, signed);
    await openOne(page, signed.id);
    await section(page, 'إقرار وموافقة').click();
    const consents = page.getByTestId('application-consents');
    await expect(consents).toContainText('لا يُسجَّل موافقة في النظام');
    await expect(consents.locator('[data-consent="given"]')).toHaveCount(1);
    await expect(consents.locator('[data-consent="none"]')).toHaveCount(3);
    await expect(
      consents.locator('[data-consent="none"]').getByRole('link').first(),
    ).toHaveText('خذ موافقته');
  });
});

test('a form that is only a paper asks for its print and its signed copy, and has no boxes', async ({
  page,
}) => {
  await serveApplications(page, wire.paperOnly);
  await openOne(page, wire.paperOnly.id);
  await expect(page.getByTestId('application-paper-only')).toBeVisible();
  await expect(page.getByTestId('application-sections')).toHaveCount(0);
  await expect(page.getByTestId('application-finish')).toHaveCount(0);
  await expect(page.getByTestId('application-sign')).toBeVisible();
  await expect(page.getByTestId('application-print')).toBeVisible();
});

test.describe('a form that is only a paper, once it is signed', () => {
  const paper = {
    ...wire.paperOnly,
    state: 'SIGNED' as const,
    signed: signed.signed,
  };

  test('is handed over as it is, with a written reason', async ({ page }) => {
    const sent = await serveApplications(page, paper, SALES, ({ path }) =>
      path.endsWith('/share') ? { file: 'image/png' } : undefined,
    );
    await openOne(page, paper.id);
    await page.getByTestId('application-share').click();
    const panel = page.getByTestId('application-panel');
    await expect(panel).toContainText('تُسلَّم النسخة الموقّعة كما هي.');
    await expect(panel.locator('[name="format"]')).toHaveCount(0);
    await pickEntity(
      page,
      'insurer',
      { id: 'ins-9', legalName: 'Petra', legalNameAr: 'شركة البتراء للتأمين' },
      { route: `${API}/insurers/search**` },
    );
    await page.getByTestId('application-share-submit').click();
    await expect(panel).toContainText('أدخل سبب تسليم الورقة');
    expect(sent.filter((s) => s.path.endsWith('/share'))).toEqual([]);
    await page
      .getByTestId('application-share-reason')
      .fill('طلبتها الشركة لتسعير التأمين');
    const file = page.waitForEvent('download');
    await page.getByTestId('application-share-submit').click();
    expect((await file).suggestedFilename()).toMatch(/\.png$/);
    expect(sent.find((s) => s.path.endsWith('/share'))?.body).toEqual({
      insurerId: 'ins-9',
      reason: 'طلبتها الشركة لتسعير التأمين',
    });
  });

  test('is handed over by nobody who may not open it', async ({ page }) => {
    await serveApplications(page, { ...paper, mayOpenTopGrade: false });
    await openOne(page, paper.id);
    await page.getByTestId('application-share').click();
    await expect(page.getByTestId('application-share-no-code')).toBeVisible();
    await expect(page.getByTestId('application-share-submit')).toHaveCount(0);
  });
});

test.describe('on the request for quotes', () => {
  const LINE = 'line-1';
  const RFQ = {
    id: 'rfq-1',
    opportunityId: 'opp-1',
    insuranceLine: 'Property All Risks',
    issuedAt: '2026-12-02T00:00:00.000Z',
    followUpThresholdDays: 9,
    issuedByUserId: 'user-1',
    opportunity: { customerId: 'cust-1' },
    insurerSubmissions: [
      {
        id: LINE,
        rfqId: 'rfq-1',
        insurerId: 'ins-1',
        status: 'READY_TO_SEND',
        sentAt: null,
        respondedAt: null,
        followUpAlertSentAt: null,
        insurer: {
          id: 'ins-1',
          name: 'Petra',
          nameAr: 'شركة البتراء للتأمين',
          financialStrengthRating: null,
          isActive: true,
        },
      },
    ],
  };
  async function request(page: Page, line: object, form: object = {}) {
    const json = (path: string, body: object) =>
      page.route(`${API}${path}`, (route) => route.fulfill({ json: body }));
    await json('/**', []);
    await json('/rfqs/rfq-1', RFQ);
    await json('/rfqs/rfq-1/send-readiness', {
      customerId: 'cust-1',
      lines: [
        {
          submissionId: LINE,
          insurerId: 'ins-1',
          status: 'READY_TO_SEND',
          consent: null,
          agreementSuspended: false,
          suspensionNote: null,
          followUpThresholdDays: 9,
          thresholdSource: 'OFFICE',
          formFilled: true,
          ...line,
        },
      ],
    });
    await json(`/rfq-insurers/${LINE}/form`, {
      submissionId: LINE,
      templateVersion: 1,
      fields: [],
      prefilled: {},
      answers: {},
      locked: false,
      ...form,
    });
    await json('/mandates/standing**', { gap: null, lineName: null });
    await json('/screening-coverage/**', {
      customerId: 'cust-1',
      conditions: [],
    });
    await mockSignedIn(page, ['rfq.read', 'rfq.insurer.update', ...SALES]);
    await page.goto('/rfqs/rfq-1');
    await expect(page.getByTestId(`rfq-readiness-${LINE}`)).toBeVisible();
  }

  test('a draft says that nothing of it is on the company’s form', async ({
    page,
  }) => {
    const application = {
      id: 'app-1',
      number: '2026/7',
      date: '2026-12-30',
    };
    for (const [state, words] of [
      ['DRAFT', 'ما زال مسودة، فلا تُكتب أجوبته هنا. أكمله أولاً.'],
      ['COMPLETE', 'مكتوبة هنا'],
    ] as const) {
      await request(
        page,
        { formSource: 'INSURER_FORM' },
        { source: 'INSURER_FORM', application: { ...application, state } },
      );
      await page.getByTestId(`rfq-form-open-${LINE}`).click();
      await expect(page.getByTestId('rfq-form-application')).toContainText(
        words,
      );
    }
  });

  test('a signed paper is downloaded only with the reason, and under its own kind', async ({
    page,
  }) => {
    await request(page, {
      formSource: 'OFFICE_APPLICATION',
      signedPaper: true,
      sealedBoxes: 1,
      mayOpenSealed: true,
    });
    await page.route(`${API}/rfq-insurers/${LINE}/package`, (route) =>
      route.fulfill({ contentType: 'application/pdf', body: 'x' }),
    );
    await expect(page.getByTestId(`rfq-package-${LINE}`)).toHaveCount(0);
    await expect(page.getByTestId(`rfq-sealed-handed-${LINE}`)).toHaveCount(0);
    const part = page.getByTestId(`rfq-sealed-${LINE}`);
    await expect(part).toContainText('ورقة موقّعة');
    await page.getByTestId(`rfq-sealed-open-${LINE}`).click();
    await page
      .getByTestId(`rfq-sealed-reason-${LINE}`)
      .fill('طلبتها الشركة لتسعير التأمين');
    const file = page.waitForEvent('download');
    await part.getByRole('button', { name: 'نزِّل الطلب الموقّع' }).click();
    expect((await file).suggestedFilename()).toBe('شركة البتراء للتأمين.pdf');
  });
});

test('his own applications stand in his file, and one begins there for him', async ({
  page,
}) => {
  await serve(page, {}, SALES);
  const sent = await serveApplications(page, null);
  await page.route(`${API}/customers/${motor.customer.id}`, (route) =>
    route.fulfill({
      json: {
        id: motor.customer.id,
        legalName: motor.customer.legalName,
        customerNumber: 1,
        status: 'ACTIVE',
        customerType: 'INDIVIDUAL',
      },
    }),
  );
  await page.goto(`/customers/${motor.customer.id}?pane=applications`);
  const pane = page.getByTestId('customer-applications');
  await expect(pane.getByRole('link').first()).toBeVisible();
  expect(sent.find((s) => s.path === '')?.query.customerId).toBe(
    motor.customer.id,
  );
  await pane.getByTestId('application-new').click();
  await expect(page.getByTestId('application-new-customer')).toContainText(
    motor.customer.legalName,
  );
  await page
    .getByTestId('application-line')
    .selectOption({ label: motor.line.nameAr });
});

test('on a phone nothing slides sideways, and a machine finds no fault in it', async ({
  page,
}) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await serveApplications(page, motor);
    await openOne(page);
    await section(page, 'خامساً').click();
    expect(await noSideways(page), `the drivers at ${width}`).toBe(true);
    const found = await new AxeBuilder({ page })
      .include('[data-testid="application-record"]')
      .analyze();
    expect(found.violations.map((v) => v.id)).toEqual([]);
    await page.goto('/insurance-applications');
    await expect(
      page.locator('[data-pipeline="application-forms"]'),
    ).toBeVisible();
    expect(await noSideways(page), `the list at ${width}`).toBe(true);
  }
});
