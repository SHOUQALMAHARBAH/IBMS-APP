import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { permissionsForRoles } from './fixtures/role-permissions';
import { expectAbsentWithin } from './support/anchored';

/**
 * MODULE 19's THREE NEW SCREENS, ON FIXTURES — their SHAPE and their states.
 *
 * ⛔ THIS FILE PROVES NOTHING ABOUT ISOLATION OR DATA. What a company may and may not see is
 * proved at the database and through the api by `apps/api/test/module-19-isolation.e2e-spec.ts`,
 * and the product is proved by `e2e/live/module-19-*.live.spec.ts` against the real api (owner
 * decision 206). What is held here is what a fixture CAN hold: each screen draws its rows, its
 * empty sentence and its permission refusal, shows a control only to the holder of its code, and
 * has no serious accessibility fault.
 */
const ME_BASE = {
  id: 'user-1',
  languagePreference: 'AR',
  mfaEnabled: false,
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
};

const READ = 'gate.request.read';
const HANDLE = 'gate.request.handle';
const PREPARE = 'gate.quotation.prepare';
const APPROVE = 'gate.quotation.approve';

async function mockCompany(page: Page, permissions: string[]) {
  await page.route('**/auth/refresh', (route) =>
    route.fulfill({ status: 200, json: { accessToken: 'fake-access-token' } }),
  );
  await page.route('**/auth/me', (route) =>
    route.fulfill({
      status: 200,
      json: {
        ...ME_BASE,
        email: 'underwriter@insurer.test',
        fullName: 'مكتتب الشركة',
        organizationType: 'INSURANCE_COMPANY',
        roles: ['DEMO_UNDERWRITER'],
        permissions,
      },
    }),
  );
}

async function mockOffice(page: Page, roles: string[]) {
  await page.route('**/auth/refresh', (route) =>
    route.fulfill({ status: 200, json: { accessToken: 'fake-access-token' } }),
  );
  await page.route('**/auth/me', (route) =>
    route.fulfill({
      status: 200,
      json: {
        ...ME_BASE,
        email: 'placement@ibms.test',
        fullName: 'Placement Officer',
        organizationType: 'BROKERAGE_OFFICE',
        roles,
        permissions: permissionsForRoles(roles),
      },
    }),
  );
}

const ROW = {
  id: 'gate-1',
  requestNumber: 'RFQ-2026-000041',
  officeNameAr: 'مكتب الوساطة التجريبي',
  officeNameEn: 'Demo Brokerage',
  customerName: 'شركة الشمال للتجارة',
  insuranceLineCode: 'PROPERTY_ALL_RISKS',
  insuranceLineNameAr: 'جميع أخطار الممتلكات',
  insuranceLineNameEn: 'Property all risks',
  sentAt: '2026-12-20T09:15:00.000Z',
  state: 'UNDERWRITING',
  stateLabelAr: 'قيد الاكتتاب',
  stateChangedAt: '2026-12-21T10:00:00.000Z',
  firstOpenedAt: '2026-12-20T11:00:00.000Z',
};

const DRAFT = {
  id: 'draft-1',
  kind: 'ORIGINAL',
  status: 'AWAITING_APPROVAL',
  quotationNumber: 'Q-7781',
  premium: '900.000',
  fees: '30.000',
  taxes: '17.613',
  sumsInsured: null,
  namedPerils: [],
  extensions: [],
  limits: null,
  deductible: null,
  exclusions: null,
  conditions: null,
  validUntil: '2027-02-01T00:00:00.000Z',
  amendmentReason: null,
  returnReason: null,
  preparedByName: 'مكتتب الشركة',
  decidedByName: null,
  preparedByMe: true,
  submittedAt: '2026-12-22T08:00:00.000Z',
  decidedAt: null,
  createdAt: '2026-12-22T07:30:00.000Z',
};

const DETAIL = {
  ...ROW,
  formTitle: 'نموذج طلب عرض سعر',
  formBoxes: [
    { label: 'اسم المؤمَّن له', value: 'شركة الشمال للتجارة' },
    { label: 'مبلغ التأمين', value: 250000 },
  ],
  sentByName: 'Placement Officer',
  declineReason: null,
  events: [
    {
      id: 'ev-1',
      fromState: null,
      toState: 'NEW',
      toStateLabelAr: 'جديد',
      actorSide: 'OFFICE',
      actorName: null,
      reason: null,
      message: null,
      occurredAt: '2026-12-20T09:15:00.000Z',
    },
  ],
  informationRequests: [],
  quotations: [],
  applications: [],
  notes: [],
  drafts: [DRAFT],
  pricingApprovalMode: 'SEGREGATED',
  coverage: { sumInsuredKinds: [], namedPerils: [], extensions: [] },
};

async function mockGate(
  page: Page,
  opts: { rows?: unknown; detail?: unknown } = {},
) {
  await page.route('http://localhost:4000/company-gate/requests', (route) =>
    route.fulfill({ status: 200, json: opts.rows ?? [ROW] }),
  );
  await page.route('http://localhost:4000/company-gate/requests/*', (route) =>
    route.fulfill({ status: 200, json: opts.detail ?? DETAIL }),
  );
  await page.route('http://localhost:4000/company-gate/figures', (route) =>
    route.fulfill({
      status: 200,
      json: {
        received: 4,
        responseTimeHours: 26.5,
        responseRatePercent: 75,
        informationRequestRatePercent: 25,
        declineRatePercent: 0,
      },
    }),
  );
  await page.route('http://localhost:4000/company-gate/pricing-mode', (route) =>
    route.fulfill({
      status: 200,
      json: { mode: 'SEGREGATED', declaredAt: null, declaredByName: null },
    }),
  );
}

test.describe('/company-gate — the requests that arrived at an insurance company', () => {
  test('lists a request with its office, customer and state, in Arabic', async ({
    page,
  }) => {
    await mockCompany(page, [READ]);
    await mockGate(page);
    await page.goto('/company-gate');

    const list = page.locator('[data-pipeline="company-gate-requests"]');
    await expect(list).toBeVisible();
    await expect(list).toContainText('RFQ-2026-000041');
    await expect(list).toContainText('مكتب الوساطة التجريبي');
    await expect(list.locator('[data-gate-state="UNDERWRITING"]')).toHaveText(
      'قيد الاكتتاب',
    );
  });

  test('a reader holding only the read code is offered neither the figures nor the pricing setup', async ({
    page,
  }) => {
    await mockCompany(page, [READ]);
    await mockGate(page);
    await page.goto('/company-gate');

    const strip = page.locator('[data-company-gate-tabs]');
    await expect(strip).toBeVisible();
    await expect(strip).toContainText('الطلبات');
    await expect(strip.getByText('المؤشرات')).toHaveCount(0);
    await expect(strip.getByText('إعداد التسعير')).toHaveCount(0);
  });

  test('the figures are the company’s own five numbers, for the holder of their code', async ({
    page,
  }) => {
    await mockCompany(page, [READ, 'gate.figures.read']);
    await mockGate(page);
    await page.goto('/company-gate');

    await page
      .locator('[data-company-gate-tabs]')
      .getByText('المؤشرات')
      .click();
    const figures = page.getByTestId('company-gate-figures');
    await expect(figures).toBeVisible();
    await expect(figures.locator('[data-figure="received"]')).toContainText(
      '4',
    );
    await expect(
      figures.locator('[data-figure="response-rate"]'),
    ).toContainText('75');
  });

  test('says so when nothing has arrived', async ({ page }) => {
    await mockCompany(page, [READ]);
    await mockGate(page, { rows: [] });
    await page.goto('/company-gate');

    await expect(
      page.locator('[data-pipeline="company-gate-requests"]'),
    ).toContainText('لا توجد طلبات واردة بعد.');
  });

  test('a reader without any portal code is told so in the company’s words, not shown an empty list', async ({
    page,
  }) => {
    await mockCompany(page, []);
    await page.route('http://localhost:4000/company-gate/requests', (route) =>
      route.fulfill({
        status: 403,
        json: { code: 'PERMISSION_IS_NOT_HELD', statusCode: 403, message: 'Forbidden' },
      }),
    );
    await page.goto('/company-gate');

    const refusal = page.getByRole('alert').filter({ hasText: 'شركتك' });
    await expect(refusal).toBeVisible();
    await expect(refusal).not.toContainText('مكتبك');
    await expectAbsentWithin(page.locator('main'), (main) =>
      main.getByText('RFQ-2026-000041'),
    );
  });

  test('has no serious/critical accessibility violations @a11y', async ({
    page,
  }) => {
    await mockCompany(page, [READ, 'gate.figures.read']);
    await mockGate(page);
    await page.goto('/company-gate');
    await expect(
      page.locator('[data-pipeline="company-gate-requests"]'),
    ).toBeVisible();

    const results = await new AxeBuilder({ page }).analyze();
    expect(
      results.violations.filter(
        (v) => v.impact === 'serious' || v.impact === 'critical',
      ),
    ).toEqual([]);
  });
});

test.describe('/company-gate/[id] — one request, at the company', () => {
  test('shows the form’s boxes as the office filled them, and the state in Arabic', async ({
    page,
  }) => {
    await mockCompany(page, [READ]);
    await mockGate(page);
    await page.goto('/company-gate/gate-1');

    const record = page.getByTestId('company-gate-record');
    await expect(record).toBeVisible();
    await expect(record).toContainText('RFQ-2026-000041');
    await expect(record).toContainText('قيد الاكتتاب');
    const boxes = page.getByTestId('company-gate-boxes');
    await expect(boxes).toContainText('اسم المؤمَّن له');
    await expect(boxes).toContainText('شركة الشمال للتجارة');
  });

  test('decision 221/4 — in a company that prices with two persons, the preparer is told the price waits for another person and is offered no approve button', async ({
    page,
  }) => {
    await mockCompany(page, [READ, PREPARE, APPROVE]);
    await mockGate(page);
    await page.goto('/company-gate/gate-1');
    await page.locator('[data-tab="pricing"]').click();

    const pane = page.getByTestId('company-gate-pricing');
    await expect(pane).toBeVisible();
    await expect(
      pane.locator('[data-draft-status="AWAITING_APPROVAL"]'),
    ).toBeVisible();
    await expect(pane.locator('[data-draft-segregated]')).toBeVisible();
    await expect(pane.getByTestId('company-gate-draft-approve')).toHaveCount(0);
    // …and the sentence that says what the office sees of this price: nothing.
    await expect(pane).toContainText('المكتب لا يرى هذا السعر قبل اعتماده.');
  });

  test('…and a second person holding the approve code is offered approve and return', async ({
    page,
  }) => {
    await mockCompany(page, [READ, APPROVE]);
    await mockGate(page, {
      detail: { ...DETAIL, drafts: [{ ...DRAFT, preparedByMe: false }] },
    });
    await page.goto('/company-gate/gate-1');
    await page.locator('[data-tab="pricing"]').click();

    const pane = page.getByTestId('company-gate-pricing');
    await expect(pane.getByTestId('company-gate-draft-approve')).toBeVisible();
    await expect(pane.getByTestId('company-gate-draft-return')).toBeVisible();
    await expect(pane.locator('[data-draft-segregated]')).toHaveCount(0);
  });

  test('a reader without the handle code is offered no move and no decline', async ({
    page,
  }) => {
    await mockCompany(page, [READ]);
    await mockGate(page, {
      detail: { ...DETAIL, state: 'NEW', stateLabelAr: 'جديد', drafts: [] },
    });
    await page.goto('/company-gate/gate-1');

    await expect(page.getByTestId('company-gate-record')).toBeVisible();
    await expect(
      page.locator('[data-testid^="company-gate-move-"]'),
    ).toHaveCount(0);
    await expect(page.getByTestId('company-gate-decline')).toHaveCount(0);
  });

  test('…and the holder of it is', async ({ page }) => {
    await mockCompany(page, [READ, HANDLE]);
    await mockGate(page, {
      detail: { ...DETAIL, state: 'NEW', stateLabelAr: 'جديد', drafts: [] },
    });
    await page.goto('/company-gate/gate-1');

    await expect(
      page.locator('[data-testid^="company-gate-move-"]').first(),
    ).toBeVisible();
    await expect(page.getByTestId('company-gate-decline')).toBeVisible();
  });

  test('has no serious/critical accessibility violations @a11y', async ({
    page,
  }) => {
    await mockCompany(page, [READ, HANDLE, PREPARE]);
    await mockGate(page);
    await page.goto('/company-gate/gate-1');
    await expect(page.getByTestId('company-gate-record')).toBeVisible();

    const results = await new AxeBuilder({ page }).analyze();
    expect(
      results.violations.filter(
        (v) => v.impact === 'serious' || v.impact === 'critical',
      ),
    ).toEqual([]);
  });
});

test.describe('/rfq-gate-replies — what came back to the employee who sent the request', () => {
  const ATTENTION = [
    {
      rfqId: 'rfq-1',
      rfqInsurerId: 'sub-1',
      requestNumber: 'RFQ-2026-000041',
      state: 'INFORMATION_REQUIRED',
      stateLabelAr: 'معلومات مطلوبة',
      since: '2026-12-21T10:00:00.000Z',
    },
  ];

  test('lists a reply with its request number and its state at the company', async ({
    page,
  }) => {
    await mockOffice(page, ['PLACEMENT_TECHNICAL_OFFICER']);
    await page.route('http://localhost:4000/rfq-gate/attention', (route) =>
      route.fulfill({ status: 200, json: ATTENTION }),
    );
    await page.goto('/rfq-gate-replies');

    const list = page.locator('[data-pipeline="gate-replies"]');
    await expect(list).toBeVisible();
    await expect(list).toContainText('RFQ-2026-000041');
    await expect(list).toContainText('معلومات مطلوبة');
  });

  test('says so when nothing has come back', async ({ page }) => {
    await mockOffice(page, ['PLACEMENT_TECHNICAL_OFFICER']);
    await page.route('http://localhost:4000/rfq-gate/attention', (route) =>
      route.fulfill({ status: 200, json: [] }),
    );
    await page.goto('/rfq-gate-replies');

    await expect(page.locator('[data-pipeline="gate-replies"]')).toContainText(
      /No new replies\.|لا ردود جديدة\./,
    );
  });

  test('a reader without the code is told which permission, not shown an empty list', async ({
    page,
  }) => {
    await mockOffice(page, ['CLAIMS_OFFICER']);
    await page.route('http://localhost:4000/rfq-gate/attention', (route) =>
      route.fulfill({
        status: 403,
        json: { code: 'PERMISSION_IS_NOT_HELD', statusCode: 403, message: 'Forbidden' },
      }),
    );
    await page.goto('/rfq-gate-replies');

    const refusal = page
      .getByRole('alert')
      .filter({ hasText: 'ليست لديك صلاحية عرض ردود شركات التأمين' });
    await expect(refusal).toBeVisible();
    await expectAbsentWithin(page.locator('main'), (main) =>
      main.getByText('RFQ-2026-000041'),
    );
  });

  test('has no serious/critical accessibility violations @a11y', async ({
    page,
  }) => {
    await mockOffice(page, ['PLACEMENT_TECHNICAL_OFFICER']);
    await page.route('http://localhost:4000/rfq-gate/attention', (route) =>
      route.fulfill({ status: 200, json: ATTENTION }),
    );
    await page.goto('/rfq-gate-replies');
    await expect(page.locator('[data-pipeline="gate-replies"]')).toBeVisible();

    const results = await new AxeBuilder({ page }).analyze();
    expect(
      results.violations.filter(
        (v) => v.impact === 'serious' || v.impact === 'critical',
      ),
    ).toEqual([]);
  });
});
