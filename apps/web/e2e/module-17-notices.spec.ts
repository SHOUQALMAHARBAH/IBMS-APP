import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { expectAbsentWithin } from './support/anchored';
import { paged } from './support/money-fixtures';
import { choosePaper, mockPapers, STORED_PAPER_ID } from './support/paper';
import { mockSignedIn } from './support/signed-in';

/**
 * MODULE 17 (owner decisions 247/1 and 247/5) — the notice a company begins, its second person where it chose
 * one, and the office's two answers. What each act changes is proved in `module-17-company-notice`.
 */
const API = 'http://localhost:4000';
const ISSUE = 'gate.policy.issue';
const LONG =
  'شركة مجموعة الشمال الدولية للتجارة العامة والمقاولات والاستيراد والتصدير وخدمات النقل البري المحدودة المسؤولية';

const NOTICE = {
  id: 'n-1',
  gatePolicyId: 'pol-1',
  isCancellation: false,
  direction: 'POSITIVE',
  changeType: 'sum_insured_increase',
  basis: null,
  effectiveFrom: '2027-03-01',
  reason: 'تغيّر استعمال المركبة إلى نقل بالأجرة',
  endorsementNumber: 'E-77',
  premium: '100.000',
  taxes: '16.000',
  fees: '2.000',
  total: '118.000',
  newCoverage: {
    sumsInsured: { 'قيمة المركبة': '20000.000' },
    limits: { 'المسؤولية تجاه الغير': '50000.000' },
    namedPerils: ['حريق'],
    extensions: [],
  },
  sentAt: '2026-12-31T08:00:00.000Z',
  sentByName: 'رنا الخطيب',
  state: 'SENT',
  answeredAt: null,
  answeredByName: null,
  declineReason: null,
  documents: [
    {
      id: 'doc-1',
      purpose: 'COMPANY_NOTICE',
      label: 'COMPANY_NOTICE',
      isMedical: false,
      uploadedBySide: 'COMPANY',
      fileName: 'notice.pdf',
      byteSize: 1200,
      uploadedByName: 'رنا الخطيب',
      uploadedAt: '2026-12-31T08:00:00.000Z',
    },
  ],
};
const CANCELLATION = {
  ...NOTICE,
  id: 'n-2',
  isCancellation: true,
  direction: 'NEGATIVE',
  changeType: 'cancellation',
  basis: 'pro_rata',
  newCoverage: null,
  endorsementNumber: null,
};
const REQUEST = {
  id: 'gate-1',
  requestNumber: 'RFQ-2026-000041',
  officeNameAr: 'مكتب الوساطة التجريبي',
  officeNameEn: 'Demo Brokerage',
  customerName: LONG,
  insuranceLineCode: 'MOTOR_COMPREHENSIVE',
  insuranceLineNameAr: 'تأمين المركبات الشامل',
  insuranceLineNameEn: 'Motor comprehensive',
  state: 'COMPLETED',
};
const POLICY = {
  sumsInsured: { VEHICLE: '18000' },
  limits: { 'المسؤولية تجاه الغير': '50000' },
  namedPerils: ['FIRE'],
  extensions: [],
  deductible: null,
  exclusions: null,
  conditions: null,
  id: 'pol-1',
  gateRequestId: 'gate-1',
  coverage: {
    sumInsuredKinds: [
      { code: 'VEHICLE', nameAr: 'قيمة المركبة', nameEn: 'Vehicle value' },
    ],
    namedPerils: [{ code: 'FIRE', nameAr: 'حريق', nameEn: 'Fire' }],
    extensions: [],
  },
  policyNumber: 'POL-5512',
  issuedOn: '2026-12-29',
  inceptionDate: '2027-01-01',
  expiryDate: '2027-12-31',
  premium: '1000.000',
  taxes: '160.000',
  fees: '25.000',
  total: '1185.000',
  currency: 'JOD',
  deliveredAt: '2026-12-29T09:30:05.000Z',
  acceptedAt: '2026-12-29T10:30:05.000Z',
  gateRequest: REQUEST,
  changes: [],
  companyNotices: [],
  renewalNotices: [],
  ended: false,
  money: { due: '1185.000', received: '0.000', open: '1185.000' },
  receipts: [],
};
const DRAFT = {
  id: 'dr-1',
  gateChangeId: null,
  form: {
    changeType: 'sum_insured_increase',
    direction: 'POSITIVE',
    effectiveFrom: '2027-03-01',
    reason: NOTICE.reason,
    premium: '100.000',
    taxes: '16.000',
    fees: '2.000',
  },
  preparedByName: 'رنا الخطيب',
  preparedAt: '2026-12-31T08:00:00.000Z',
  state: 'WAITING',
  decidedByName: null,
  returnReason: null,
  mine: false,
  hasPaper: true,
  change: null,
  policy: { id: 'pol-1', policyNumber: 'POL-5512', gateRequest: REQUEST },
};

async function company(
  page: Page,
  options: {
    permissions?: string[];
    policy?: object;
    drafts?: () => object[];
    waits?: boolean;
  } = {},
) {
  await mockSignedIn(page, []);
  await page.route('**/auth/me', (route) =>
    route.fulfill({
      json: {
        id: 'user-1',
        email: 'issuer@insurer.test',
        fullName: 'ليلى حداد',
        languagePreference: 'AR',
        mfaEnabled: false,
        mfaPolicySatisfied: true,
        accessValidUntil: null,
        idleTimeoutMinutes: 15,
        hardLogoutAfterIdleMinutes: 30,
        stepUpFresh: true,
        organizationType: 'INSURANCE_COMPANY',
        roles: ['EMPLOYEE'],
        permissions: options.permissions ?? ['gate.request.read', ISSUE],
      },
    }),
  );
  const sent: { path: string; body: unknown }[] = [];
  await page.route(`${API}/company-gate/**`, (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace('/company-gate', '');
    if (request.method() === 'POST') {
      sent.push({ path, body: request.postDataJSON() });
      return route.fulfill({
        status: 201,
        json: path.endsWith('change-mode')
          ? { mode: 'SEGREGATED', declaredAt: NOTICE.sentAt }
          : { waitsForSecondPerson: options.waits ?? false },
      });
    }
    const answers: Record<string, unknown> = {
      '/requests': [],
      '/policies': [{ ...POLICY, ...options.policy }],
      '/change-drafts': options.drafts?.() ?? [],
      '/change-mode': { mode: 'COMBINED', declaredAt: null },
      '/pricing-mode': { mode: 'SEGREGATED', declaredAt: null },
    };
    return path in answers
      ? route.fulfill({ json: answers[path] })
      : route.fulfill({ status: 404, json: { message: 'no such fixture' } });
  });
  await mockPapers(page);
  return sent;
}

const officeRow = (notice: object, over: object = {}) => ({
  ...notice,
  insurerName: 'شركة التأمين الأردنية',
  insuranceLineCode: 'MOTOR_COMPREHENSIVE',
  policy: {
    id: 'policy-1',
    policyNumber: 'POL-5512',
    customerId: 'c-1',
    customerName: LONG,
    customerNumber: 14,
  },
  ...over,
});
async function office(
  page: Page,
  permissions: string[],
  items: () => object[] | 'fail',
) {
  await mockSignedIn(page, permissions);
  const sent: { path: string; body: unknown }[] = [];
  await page.route(`${API}/rfq-gate/attention**`, (route) =>
    route.fulfill({ json: [] }),
  );
  await page.route(`${API}/mandates/standing**`, (route) =>
    route.fulfill({ json: { gap: null } }),
  );
  await page.route(`${API}/rfq-gate/company-notices**`, (route) => {
    const rows = items();
    return rows === 'fail'
      ? route.fulfill({ status: 500, json: { message: 'boom' } })
      : route.fulfill({
          json: {
            ...paged(rows),
            counts: {
              all: rows.length,
              SENT: rows.length,
              RECORDED: 0,
              DECLINED: 0,
            },
          },
        });
  });
  await page.route(`${API}/rfq-gate/company-notices/*/*`, (route) => {
    sent.push({
      path: new URL(route.request().url()).pathname,
      body: route.request().postDataJSON(),
    });
    return route.fulfill({ status: 201, json: { policyId: 'policy-1' } });
  });
  await page.goto('/rfq-gate-replies?tab=notices');
  return sent;
}
const staysInside = (page: Page) =>
  expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    )
    .toBeLessThanOrEqual(0);
const openPolicy = async (page: Page) => {
  await page.goto('/company-gate?pane=policies');
  await page.getByRole('button', { name: 'POL-5512' }).first().click();
};

test('the company begins a change with its figures and paper, and the empty form names each box', async ({
  page,
}) => {
  const sent = await company(page);
  await openPolicy(page);
  await page.getByTestId('company-notice-new').click();
  const form = page.getByTestId('company-notice-form');
  await page.getByTestId('company-notice-send').click();
  await expect(form.locator('[aria-invalid="true"]').first()).toBeVisible();
  expect(sent).toEqual([]);

  await page
    .getByTestId('company-notice-kind')
    .selectOption('sum_insured_increase');
  await page.getByTestId('company-notice-effect').selectOption('POSITIVE');
  await form.locator('[name="effectiveFrom"]').first().fill('2027-03-01');
  await page.getByTestId('company-notice-reason').fill(NOTICE.reason);
  await form.locator('[name="premium"]').fill('100');
  await form.locator('[name="taxes"]').fill('16');
  await form.locator('[name="fees"]').fill('2');
  await expect(page.getByTestId('company-notice-total')).toContainText(
    /118\.000/,
  );
  await page.getByTestId('company-notice-cover').check();
  await form.locator('[name="sum-VEHICLE"]').fill('20000');
  await choosePaper(page, 'company-notice-file');
  await page.getByTestId('company-notice-send').click();
  await expect(page.getByTestId('company-policy-look')).toContainText(
    'أُرسل الإشعار إلى المكتب.',
  );
  expect(sent).toEqual([
    {
      path: '/policies/pol-1/change-notices',
      body: {
        changeType: 'sum_insured_increase',
        direction: 'POSITIVE',
        effectiveFrom: '2027-03-01',
        reason: NOTICE.reason,
        premium: '100',
        taxes: '16',
        fees: '2',
        newCoverage: {
          sumsInsured: [{ code: 'VEHICLE', amount: '20000' }],
          limits: [{ code: 'المسؤولية تجاه الغير', amount: '50000' }],
          namedPerils: ['FIRE'],
          extensions: [],
        },
        paperId: STORED_PAPER_ID,
      },
    },
  ]);
});

test('a cancellation asks how the return is worked out and no cover; one waiting for a colleague says so', async ({
  page,
}) => {
  const sent = await company(page, { waits: true });
  await openPolicy(page);
  await page.getByTestId('company-notice-new').click();
  const form = page.getByTestId('company-notice-form');
  await page.getByTestId('company-notice-kind').selectOption('cancellation');
  await expectAbsentWithin(form, (at) =>
    at.locator('[data-testid="company-notice-cover"]'),
  );
  await expectAbsentWithin(form, (at) =>
    at.locator('[data-testid="company-notice-effect"]'),
  );
  await page.getByTestId('company-notice-basis').selectOption('pro_rata');
  await form.locator('[name="effectiveFrom"]').first().fill('2027-03-01');
  await page.getByTestId('company-notice-reason').fill(NOTICE.reason);
  await form.locator('[name="premium"]').fill('900');
  await choosePaper(page, 'company-notice-file');
  await page.getByTestId('company-notice-send').click();
  await expect(page.getByTestId('company-policy-look')).toContainText(
    'ينتظر تأكيد زميل آخر في شركتك',
  );
  expect(sent[0].body).toMatchObject({
    changeType: 'cancellation',
    basis: 'pro_rata',
    premium: '900',
  });
});

test('what the company sent stands on its policy with the office’s answer; an ended policy begins nothing', async ({
  page,
}) => {
  await company(page, {
    policy: {
      ended: true,
      companyNotices: [
        {
          ...CANCELLATION,
          state: 'DECLINED',
          answeredAt: NOTICE.sentAt,
          answeredByName: 'موظف المكتب',
          declineReason: 'سدّد العميل الدفعة في موعدها',
        },
      ],
    },
  });
  await page.goto('/company-gate?pane=policies');
  await page
    .locator('[data-pipeline-strip]')
    .getByRole('button', { name: 'منتهية' })
    .click();
  await page.getByRole('button', { name: 'POL-5512' }).first().click();
  const look = page.getByTestId('company-policy-look');
  await expect(look.locator('[data-company-notice="n-2"]')).toContainText(
    'سدّد العميل الدفعة في موعدها',
  );
  await expect(look.locator('[data-company-notice="n-2"]')).toContainText(
    'ردّه المكتب',
  );
  await expectAbsentWithin(look, (at) =>
    at.locator('[data-testid="company-notice-new"]'),
  );
});

test('the bell opens the notice’s form with the paper left in it, though the policies are read after the page', async ({
  page,
}) => {
  await company(page);
  await page.route(`${API}/company-gate/policies`, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1_000));
    await route.fulfill({ json: [POLICY] });
  });
  const left = {
    id: 'left-1',
    fileName: 'كتاب الشركة.pdf',
    boxName: 'noticeFile',
    uploadedAt: NOTICE.sentAt,
    daysLeft: 5,
  };
  await page.route(`${API}/papers/unsaved**`, (route) =>
    route.fulfill({ json: { waiting: [left], gone: [] } }),
  );
  await page.goto(
    `/company-gate?pane=policies&policy=${POLICY.id}&unsavedPaper=${left.id}`,
  );
  await expect(
    page
      .getByTestId('company-notice-form')
      .locator(`[data-paper-offer="${left.id}"]`),
  ).toContainText(left.fileName);
});

test('two people: the colleague confirms or sends back, the writer only takes his back, a returned one says why', async ({
  page,
}) => {
  let rows: object[] = [
    DRAFT,
    { ...DRAFT, id: 'dr-2', mine: true },
    {
      ...DRAFT,
      id: 'dr-3',
      mine: true,
      state: 'RETURNED',
      decidedByName: 'سامر عودة',
      returnReason: 'القسط لا يطابق ورقة الملحق',
    },
  ];
  const sent = await company(page, { drafts: () => rows });
  await page.goto('/company-gate?pane=changes');
  const list = page.getByTestId('company-change-drafts');
  await expect(list.locator('[data-change-draft="dr-1"]')).toContainText(
    /118\.000/,
  );
  // The tab counts what waits for a colleague too, and nothing under the list says that nothing waits.
  const tab = page.locator('[data-tab="changes"]');
  const nothing = page.getByText('لا توجد تغييرات بانتظار ردّ شركتك.');
  await expect(tab).toContainText('3');
  await expect(nothing).toHaveCount(0);
  await expectAbsentWithin(list, (at) =>
    at.locator('[data-testid="change-draft-confirm-dr-2"]'),
  );
  await expect(list.locator('[data-change-draft="dr-3"]')).toContainText(
    'القسط لا يطابق ورقة الملحق',
  );
  await page.getByTestId('change-draft-return-dr-1').click();
  await page
    .getByTestId('change-draft-return-reason')
    .fill('الضريبة ناقصة في الورقة');
  await page
    .getByTestId('change-draft-return-form')
    .getByRole('button', { name: 'إعادته إلى كاتبه' })
    .click();
  await expect(list).toContainText('أُعيد إلى كاتبه.');
  rows = [];
  await page.getByTestId('change-draft-confirm-dr-1').click();
  await expect(page.getByText('أُرسل إلى المكتب.')).toBeVisible();
  await expect(tab).toContainText('0');
  await expect(nothing).toBeVisible();
  expect(sent).toEqual([
    {
      path: '/change-drafts/dr-1/return',
      body: { reason: 'الضريبة ناقصة في الورقة' },
    },
    { path: '/change-drafts/dr-1/confirmation', body: {} },
  ]);
});

test('the choice between one person and two is the company’s own, set only by its holder', async ({
  page,
}) => {
  const sent = await company(page, {
    permissions: [ISSUE, 'gate.pricing-mode.declare'],
  });
  await page.goto('/company-gate?pane=pricing');
  const card = page.getByTestId('company-gate-change-mode');
  await expect(card).toContainText('فالمعمول به شخص واحد');
  await card.locator('select[name="mode"]').selectOption('SEGREGATED');
  await card.getByRole('button', { name: 'حفظ' }).click();
  await expect
    .poll(() => sent)
    .toEqual([{ path: '/change-mode', body: { mode: 'SEGREGATED' } }]);

  await company(page, { permissions: ['gate.request.read', ISSUE] });
  await page.goto('/company-gate?pane=pricing');
  await expect(card).toBeVisible();
  await expectAbsentWithin(card, (at) => at.locator('form'));
});

test('the office records a notice with nothing typed again, or answers with a reason', async ({
  page,
}) => {
  const sent = await office(
    page,
    ['endorsement.create', 'cancellation.create'],
    () => [officeRow(NOTICE), officeRow(CANCELLATION)],
  );
  const card = page.locator('[data-company-notice="n-1"]');
  await expect(card).toContainText(/118\.000/);
  await expect(card).toContainText('حريق');
  await page.getByTestId('notice-record-n-1').click();
  const form = page.getByTestId('notice-form');
  await expect(form).toContainText('ولا تكتب شيئاً منها ثانية');
  await expect(form.locator('[data-notice-money]')).toContainText(/118\.000/);
  await expectAbsentWithin(form, (at) => at.locator('input'));
  await page.getByTestId('notice-send').click();
  await expect(page.getByText('سُجّل على الوثيقة.')).toBeVisible();

  await page.getByTestId('notice-decline-n-2').click();
  await page.getByTestId('notice-send').click();
  await expect(page.getByTestId('notice-decline-reason')).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  await page
    .getByTestId('notice-decline-reason')
    .fill('سدّد العميل الدفعة في موعدها');
  await page.getByTestId('notice-send').click();
  await expect(page.getByText('أُرسل الردّ إلى الشركة.')).toBeVisible();
  expect(sent).toEqual([
    { path: '/rfq-gate/company-notices/n-1/recording', body: {} },
    {
      path: '/rfq-gate/company-notices/n-2/decline',
      body: { reason: 'سدّد العميل الدفعة في موعدها' },
    },
  ]);
});

test('a holder of one code answers that kind only; empty and failed say what comes next', async ({
  page,
}) => {
  let rows: object[] | 'fail' = [officeRow(NOTICE), officeRow(CANCELLATION)];
  await office(page, ['endorsement.create'], () => rows);
  await expect(page.getByTestId('notice-record-n-1')).toBeVisible();
  await expectAbsentWithin(page.locator('[data-company-notice="n-2"]'), (at) =>
    at.locator('button[data-testid^="notice-"]'),
  );
  rows = [];
  await page.reload();
  await expect(page.getByTestId('company-notices-empty')).toContainText(
    'يظهر هنا ما ترسله شركة تأمين',
  );
  rows = 'fail';
  await page.reload();
  await expect(page.getByTestId('money-load-failed')).toBeVisible();
});

test('no serious accessibility violation and nothing past the edge at 390 @a11y', async ({
  page,
}) => {
  const check = async () => {
    await staysInside(page);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(
      violations.filter(
        (v) => v.impact === 'serious' || v.impact === 'critical',
      ),
    ).toEqual([]);
  };
  await page.setViewportSize({ width: 390, height: 844 });
  await office(page, ['endorsement.create', 'cancellation.create'], () => [
    officeRow(NOTICE),
  ]);
  await expect(page.locator('[data-company-notice="n-1"]')).toBeVisible();
  await check();
  await company(page, { drafts: () => [DRAFT] });
  await page.goto('/company-gate?pane=changes');
  await expect(page.getByTestId('company-change-drafts')).toBeVisible();
  await check();
  await openPolicy(page);
  await page.getByTestId('company-notice-new').click();
  await page
    .getByTestId('company-notice-kind')
    .selectOption('sum_insured_increase');
  await page.getByTestId('company-notice-cover').check();
  await expect(page.getByTestId('company-notice-form')).toBeVisible();
  await check();
});
