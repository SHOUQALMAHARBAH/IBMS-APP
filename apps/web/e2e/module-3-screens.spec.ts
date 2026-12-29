import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { permissionsForRoles } from './fixtures/role-permissions';
import { expectAbsentWithin } from './support/anchored';
import { pickByName } from './support/pick';

/**
 * MODULE 3 — THE CUSTOMER FILE'S NEW SCREENS, ON FIXTURES: their shape, their states and what they
 * send. ⛔ The product itself is proved by `e2e/live/module-3-*.live.spec.ts` on the real api
 * (owner decision 206), and the server's rules by `apps/api/test/module-3-customer-file.e2e-spec.ts`.
 */
const API = 'http://localhost:4000';
const LISTS = {
  countries: [
    { code: 'JO', nameAr: 'الأردن', nameEn: 'Jordan' },
    { code: 'EG', nameAr: 'مصر', nameEn: 'Egypt' },
    { code: 'SY', nameAr: 'سوريا', nameEn: 'Syria' },
  ],
  legalForms: [
    {
      code: 'LIMITED_LIABILITY',
      nameAr: 'شركة ذات مسؤولية محدودة',
      nameEn: 'Limited liability company',
    },
  ],
};

const PERSON = {
  id: 'cust-1',
  prospectId: null,
  customerType: 'INDIVIDUAL',
  legalName: 'كريم الشامي',
  givenName: 'كريم',
  fatherName: null,
  grandfatherName: null,
  familyName: 'الشامي',
  dateOfBirth: '1988-02-29',
  nationality: 'EG',
  nationalityNameAr: 'مصر',
  country: null,
  countryNameAr: null,
  registrationNumber: null,
  taxRegistrationNumber: null,
  registeredAddress: null,
  natureOfBusiness: null,
  languagePreference: 'AR',
  status: 'PENDING_KYC',
  classification: 'CONFIDENTIAL',
  ownerUserId: 'user-1',
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-02T00:00:00.000Z',
  nationalId: null,
  passportNumber: '******4411',
  contactPhone: '***-7890',
  contactEmail: '***@example.test',
  missingFields: [
    { field: 'placeOfBirth', owner: null },
    { field: 'relationshipPurpose', owner: null },
  ],
};

const COMPANY = {
  ...PERSON,
  customerType: 'CORPORATE',
  legalName: 'شركة المنارة',
  givenName: null,
  familyName: null,
  dateOfBirth: null,
  nationality: 'JO',
  nationalityNameAr: 'الأردن',
  passportNumber: null,
  registrationNumber: 'REG-4471',
  capitalAmount: '50000.000',
  legalFormNameAr: 'شركة ذات مسؤولية محدودة',
  seniorManagementNames: ['سامي حداد', 'رنا عودة'],
  missingFields: [{ field: 'address', owner: 'ليلى حداد' }],
};

const OWNER = {
  id: 'ubo-1',
  customerId: 'cust-1',
  fullName: 'ليلى حداد',
  ownershipPercent: '60.00',
  isPep: false,
  isAuthorizedSignatory: false,
  nationality: 'EG',
  nationalityNameAr: 'مصر',
  dateOfBirth: '1970-01-01',
  nationalId: null,
  passportNumber: null,
  address: null,
};

async function signIn(page: Page, roles: string[]) {
  // Everything not named by a test answers with an empty list, so no read is left hanging.
  await page.route(`${API}/**`, (route) =>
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
        email: 'sales@ibms.test',
        fullName: 'موظف المبيعات',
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
        permissions: permissionsForRoles(roles),
      },
    }),
  );
  await page.route(`${API}/customers/form-lists`, (route) =>
    route.fulfill({ status: 200, json: LISTS }),
  );
}

async function mockFile(page: Page, customer: unknown, ubos: unknown[] = []) {
  const sent: { url: string; body: Record<string, unknown> }[] = [];
  const record = (page_: Page, url: string, answer: unknown, status = 200) =>
    page_.route(url, (route) => {
      if (route.request().method() === 'GET') {
        return route.fulfill({ status: 200, json: answer });
      }
      sent.push({
        url: new URL(route.request().url()).pathname,
        body: route.request().postDataJSON() as Record<string, unknown>,
      });
      return route.fulfill({ status, json: customer });
    });
  await record(page, `${API}/customers/cust-1`, customer);
  await record(page, `${API}/customers/cust-1/file-details`, customer);
  await record(page, `${API}/customers/cust-1/ubos`, ubos);
  await record(page, `${API}/customers/cust-1/ubos/ubo-1`, ubos);
  return sent;
}

async function pickCountry(page: Page, testId: string, name: string) {
  await pickByName(page.locator(`[data-country-field=\"${testId}\"]`), name);
}

test('the file says what it lacks in words, and filling it sends the version that was opened', async ({
  page,
}) => {
  await signIn(page, ['SALES_RELATIONSHIP_OFFICER']);
  const sent = await mockFile(page, PERSON);
  await page.goto('/customers/cust-1');

  const note = page.getByTestId('customer-file-completeness');
  await expect(note).toContainText('مكان الولادة');
  await expect(note).toContainText('الغرض من العلاقة');
  await expect(note).not.toContainText('placeOfBirth');

  await page.getByTestId('customer-file-edit').click();
  const panel = page.getByTestId('customer-file-panel');
  await panel.getByTestId('file-placeOfBirth').fill('القاهرة');
  await panel.getByTestId('file-relationshipPurpose').fill('تأمين مركبته');
  await pickCountry(page, 'file-country', 'الأردن');
  await page.getByTestId('customer-file-save').click();

  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0].url).toBe('/customers/cust-1/file-details');
  expect(sent[0].body).toMatchObject({
    placeOfBirth: 'القاهرة',
    relationshipPurpose: 'تأمين مركبته',
    country: 'JO',
    openedAt: PERSON.updatedAt,
  });
  // A company's fields never travel with a person: the api refuses them.
  expect(sent[0].body).not.toHaveProperty('capitalAmount');
  await expect(page.getByTestId('customer-file-panel')).toBeHidden();
});

test('a refused save stays open with the api sentence, and nothing typed is lost', async ({
  page,
}) => {
  await signIn(page, ['SALES_RELATIONSHIP_OFFICER']);
  await mockFile(page, PERSON);
  await page.route(`${API}/customers/cust-1/file-details`, (route) =>
    route.fulfill({
      status: 409,
      json: { code: 'CUSTOMER_FILE_CHANGED_MEANWHILE', message: 'changed' },
    }),
  );
  await page.goto('/customers/cust-1');
  await page.getByTestId('customer-file-edit').click();
  const panel = page.getByTestId('customer-file-panel');
  await panel.getByTestId('file-placeOfBirth').fill('القاهرة');
  await page.getByTestId('customer-file-save').click();
  await expect(panel.getByRole('alert').first()).toBeVisible();
  await expect(panel).not.toContainText('CUSTOMER_FILE_CHANGED_MEANWHILE');
  await expect(panel.getByTestId('file-placeOfBirth')).toHaveValue('القاهرة');
});

test('a reader without the update code is told what is missing and offered no button', async ({
  page,
}) => {
  await signIn(page, ['COMPLIANCE_OFFICER']);
  await mockFile(page, PERSON);
  await page.goto('/customers/cust-1');
  const note = page.getByTestId('customer-file-completeness');
  await expect(note).toContainText('مكان الولادة');
  await expectAbsentWithin(note, (s) => s.getByTestId('customer-file-edit'));
});

test('a foreign owner is asked for a passport and an address, never a national number', async ({
  page,
}) => {
  await signIn(page, ['SALES_RELATIONSHIP_OFFICER']);
  const sent = await mockFile(page, COMPANY, [OWNER]);
  await page.goto('/customers/cust-1');
  await expect(page.getByTestId('customer-file-completeness')).toContainText(
    'ليلى حداد',
  );
  await page.getByTestId('owner-edit-ubo-1').click();
  const panel = page.getByTestId('owner-panel');
  await panel.locator('input[name="address"]').fill('عمّان، الشميساني');
  await panel.locator('input[name="passportNumber"]').fill('A11223344');
  await expectAbsentWithin(panel, (s) => s.locator('input[name="nationalId"]'));
  await page.getByTestId('owner-save').click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toEqual({
    url: '/customers/cust-1/ubos/ubo-1',
    body: { address: 'عمّان، الشميساني', passportNumber: 'A11223344' },
  });
});

test('an insured person is added with a nationality, and the empty list says so first', async ({
  page,
}) => {
  await signIn(page, ['SALES_RELATIONSHIP_OFFICER']);
  await mockFile(page, COMPANY);
  let body: Record<string, unknown> | null = null;
  await page.route(`${API}/customers/cust-1/insured-persons`, (route) => {
    if (route.request().method() === 'GET') {
      return route.fulfill({ status: 200, json: [] });
    }
    body = route.request().postDataJSON() as Record<string, unknown>;
    return route.fulfill({
      status: 201,
      json: { id: 'ip-1', ...body, rescreened: true },
    });
  });
  await page.goto('/customers/cust-1?pane=insured');
  const pane = page.getByTestId('customer-pane-insured');
  await expect(pane).toBeVisible();
  await page.getByTestId('insured-new').click();

  const panel = page.getByTestId('insured-panel');
  // Empty first: each required box says so and nothing is sent.
  await page.getByTestId('insured-save').click();
  await expect(panel.getByRole('alert').first()).toBeVisible();
  expect(body).toBeNull();

  await panel.locator('input[name="fullName"]').fill('هدى الشامي');
  await panel.locator('select[name="role"]').selectOption('driver_motor_fleet');
  await panel.getByTestId('insured-date-of-birth').fill('1990-05-04');
  await pickCountry(page, 'insured-nationality', 'سوريا');
  await panel.locator('input[name="passportNumber"]').fill('N0099887');
  await page.getByTestId('insured-save').click();
  await expect
    .poll(() => body)
    .toMatchObject({
      fullName: 'هدى الشامي',
      role: 'driver_motor_fleet',
      dateOfBirth: '1990-05-04',
      nationality: 'SY',
      passportNumber: 'N0099887',
    });
  expect(body).not.toHaveProperty('nationalId');
  await expect(page.getByTestId('insured-outcome')).toContainText('هدى الشامي');
});

test('🔴 the five filters go to the server and stay there while paging', async ({
  page,
}) => {
  await signIn(page, ['SALES_RELATIONSHIP_OFFICER']);
  const asked: URLSearchParams[] = [];
  await page.route(/localhost:4000\/customers(\?.*)?$/, (route) => {
    const params = new URL(route.request().url()).searchParams;
    asked.push(params);
    return route.fulfill({
      status: 200,
      json: {
        items:
          params.get('country') === 'EG'
            ? []
            : [{ ...PERSON, isFileIncomplete: true }],
        total: params.get('country') === 'EG' ? 0 : 60,
        page: Number(params.get('page') ?? 0),
        pageSize: 25,
      },
    });
  });
  await page.goto('/customers');
  await expect(page.locator('[data-file-incomplete="true"]')).toBeVisible();

  await page.getByTestId('customers-filter-type').selectOption('INDIVIDUAL');
  await page.getByTestId('customers-filter-kyc').selectOption('NONE');
  await page.getByTestId('customers-filter-incomplete').selectOption('true');
  await pickCountry(page, 'customers-filter-nationality', 'مصر');
  await expect
    .poll(() => Object.fromEntries(asked[asked.length - 1]))
    .toMatchObject({
      customerType: 'INDIVIDUAL',
      kycStatus: 'NONE',
      incomplete: 'true',
      nationality: 'EG',
    });

  await page.getByRole('button', { name: 'التالي' }).first().click();
  await expect
    .poll(() => Object.fromEntries(asked[asked.length - 1]))
    .toMatchObject({ page: '1', nationality: 'EG', incomplete: 'true' });

  await pickCountry(page, 'customers-filter-country', 'مصر');
  await expect(page.getByText('لا يوجد عميل يطابق')).toBeVisible();
  await page.getByTestId('customers-filter-clear').click();
  await expect
    .poll(() => asked[asked.length - 1].get('nationality'))
    .toBeNull();
  await expect(page.getByTestId('customers-filter-type')).toHaveValue('');
});

for (const width of [1440, 390]) {
  test(`the file, its panel and the list have no serious accessibility fault at ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await signIn(page, ['SALES_RELATIONSHIP_OFFICER']);
    await mockFile(page, COMPANY, [OWNER]);
    await page.goto('/customers/cust-1');
    await expect(page.getByTestId('customer-file-completeness')).toBeVisible();
    const check = async () => {
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(
        violations
          .filter((v) => ['serious', 'critical'].includes(v.impact ?? ''))
          .map((v) => `${v.id}: ${v.nodes[0]?.html}`),
      ).toEqual([]);
    };
    await check();
    await page.getByTestId('customer-file-edit').click();
    await expect(page.getByTestId('file-legalFormCode')).toBeVisible();
    await check();
  });
}

test('on a phone the names of the customer’s path stand beside each other, never over each other', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await signIn(page, ['SALES_RELATIONSHIP_OFFICER']);
  await mockFile(page, COMPANY, [OWNER]);
  await page.route(`${API}/customers/cust-1/file`, (route) =>
    route.fulfill({
      status: 200,
      json: {
        ownerName: 'سامر الخطيب',
        tabs: [],
        nextStep: null,
        journey: [
          'customer',
          'needs_assessment',
          'opportunity',
          'rfq',
          'quotation',
          'comparison',
          'policy',
          'claim',
        ].map((stage) => ({ stage, state: 'todo', href: null })),
      },
    }),
  );
  await page.goto('/customers/cust-1');
  const path = page.locator('[data-stepper]').first();
  await expect(path).toBeVisible();
  const over = await path.evaluate((list) => {
    const words = Array.from(list.children).map((step) => {
      const range = document.createRange();
      range.selectNodeContents(step);
      return range.getBoundingClientRect();
    });
    // Right to left: each step ends before the next one starts.
    return words.filter((w, i) => i > 0 && w.right > words[i - 1]!.left + 1)
      .length;
  });
  expect(over).toBe(0);
  expect(
    await path
      .locator('> li')
      .first()
      .evaluate((li) => li.clientWidth),
  ).toBeGreaterThanOrEqual(80);
});

const DISABILITY = {
  answer: 'RECORDED',
  kinds: [
    { kind: 'VISUAL', duration: 'PERMANENT' },
    { kind: 'HEARING', duration: 'PERMANENT' },
  ],
  updatedAt: '2026-12-20T09:00:00.000Z',
  reportSeenByName: 'سناء الحموري المسؤولة عن ملفات العملاء في الفرع الرئيسي',
  reportSeenAt: '2026-12-20T09:00:00.000Z',
  reportStoredAt: null as string | null,
  reportRequest: 'NOT_AGAIN',
  replacedReportDays: 7,
};

async function mockDisability(page: Page, held: object, saveStatus = 200) {
  const sent: Record<string, unknown>[] = [];
  await page.route(`${API}/customers/cust-1/disability`, (route) => {
    if (route.request().method() === 'GET')
      return route.fulfill({ status: 200, json: held });
    sent.push(route.request().postDataJSON() as Record<string, unknown>);
    return route.fulfill(
      saveStatus === 200
        ? { status: 200, json: DISABILITY }
        : {
            status: saveStatus,
            json: {
              statusCode: saveStatus,
              code: 'CUSTOMER_FILE_CHANGED_MEANWHILE',
            },
          },
    );
  });
  return sent;
}

test('item 5 — the answer is changed on the version that was opened, and a refusal keeps the panel', async ({
  page,
}) => {
  await signIn(page, ['SALES_RELATIONSHIP_OFFICER']);
  await mockFile(page, PERSON);
  const sent = await mockDisability(page, DISABILITY, 409);
  await page.goto('/customers/cust-1?pane=disability');
  const pane = page.getByTestId('customer-pane-disability');
  await expect(pane).toContainText('بصرية (دائمة)، سمعية (دائمة)');
  await expect(pane).toContainText('فلا يُطلب من العميل تقرير ثانٍ');
  // Seen already and permanent: there is nothing to press again, and no file to open.
  await expectAbsentWithin(pane, (s) => s.getByTestId('disability-seen'));
  await expectAbsentWithin(pane, (s) => s.getByTestId('disability-open'));

  await pane.getByTestId('disability-edit').click();
  const panel = page.getByTestId('disability-panel');
  await panel
    .getByTestId('disability-duration-HEARING')
    .selectOption('TEMPORARY');
  await panel.getByTestId('disability-save').click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toEqual({
    answer: 'RECORDED',
    kinds: [
      { kind: 'VISUAL', duration: 'PERMANENT' },
      { kind: 'HEARING', duration: 'TEMPORARY' },
    ],
    openedAt: DISABILITY.updatedAt,
  });
  await expect(panel).toBeVisible();
  await expect(panel.getByTestId('disability-duration-HEARING')).toHaveValue(
    'TEMPORARY',
  );
  // Choosing «no disability» says what it does to the report before it is saved.
  await panel.getByTestId('disability-answer').selectOption('NONE');
  await expect(panel.getByTestId('disability-drops-report')).toBeVisible();
});

test('item 5 — the tab is for a holder of the code and for a person; a link to it shows the file', async ({
  page,
}) => {
  await signIn(page, ['COMPLIANCE_OFFICER']);
  await mockFile(page, PERSON);
  await page.goto('/customers/cust-1?pane=disability');
  await expect(page.getByTestId('customer-pane-identity')).toBeVisible();
  await expectAbsentWithin(page.locator('main'), (s) =>
    s.getByRole('tab', { name: 'الإعاقة' }),
  );
});

test('item 5 — a company has no such tab, whoever reads it', async ({
  page,
}) => {
  await signIn(page, ['SALES_RELATIONSHIP_OFFICER']);
  await mockFile(page, COMPANY, [OWNER]);
  await page.goto('/customers/cust-1?pane=disability');
  await expect(page.getByTestId('customer-pane-identity')).toBeVisible();
  await expectAbsentWithin(page.locator('main'), (s) =>
    s.getByRole('tab', { name: 'الإعاقة' }),
  );
});

test('item 5 — a failed load is said in words', async ({ page }) => {
  await signIn(page, ['SALES_RELATIONSHIP_OFFICER']);
  await mockFile(page, PERSON);
  await page.route(`${API}/customers/cust-1/disability`, (route) =>
    route.fulfill({ status: 500, json: { statusCode: 500 } }),
  );
  await page.goto('/customers/cust-1?pane=disability');
  await expect(
    page.getByTestId('customer-pane-disability').getByRole('alert'),
  ).toContainText('حاول مرة أخرى');
});

for (const width of [1440, 390]) {
  test(`item 5 — the pane and its upload have no serious accessibility fault at ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await signIn(page, ['SALES_RELATIONSHIP_OFFICER']);
    await mockFile(page, PERSON);
    await mockDisability(page, {
      ...DISABILITY,
      reportStoredAt: '2026-12-20T09:00:00.000Z',
    });
    await page.goto('/customers/cust-1?pane=disability');
    const serious = async () =>
      (await new AxeBuilder({ page }).analyze()).violations
        .filter((v) => ['serious', 'critical'].includes(v.impact ?? ''))
        .map((v) => `${v.id}: ${v.nodes[0]?.html}`);
    await expect(page.getByTestId('disability-open')).toBeVisible();
    expect(await serious()).toEqual([]);
    await page.getByTestId('disability-upload').click();
    await expect(page.getByTestId('disability-reason')).toBeVisible();
    // Module 11: whoever replaces a report reads when the one it replaces is deleted.
    await expect(page.getByTestId('disability-replaced-deleted')).toContainText(
      'بعد 7 أيام',
    );
    expect(await serious()).toEqual([]);
  });
}
