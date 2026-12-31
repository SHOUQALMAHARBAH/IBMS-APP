import { expect, test, type Locator, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {
  expectAbsentWithin,
  shellPiecesOutsideWindow,
} from './support/anchored';
import { choosePaper, mockPapers, STORED_PAPER_ID } from './support/paper';
import { pickByName } from './support/pick';

/**
 * MODULE 19 PART 2 — THE COMPANY'S SCREENS FROM THE CUSTOMER'S CHOICE ON, ON FIXTURES.
 *
 * ⛔ Nothing here proves isolation or data: that is the api's. What is held is what a fixture can hold —
 * each state of each screen, a control only for the holder of its code, what a press really sends, and
 * that nothing slides sideways on a phone.
 */
const API = 'http://localhost:4000/company-gate';
const READ = 'gate.request.read';
const ISSUE = 'gate.policy.issue';
const MEDICAL = 'gate.medical-document.read';
const NOTICE = 'gate.renewal-notice.send';
const RECEIVE = 'gate.receivable.record';
const CARD = 'gate.company-profile.manage';
const FIGURES = 'gate.figures.read';

test.use({ viewport: { width: 1440, height: 900 } });

const LONG =
  'شركة مجموعة الشمال الدولية للتجارة العامة والمقاولات والاستيراد والتصدير وخدمات النقل البري المحدودة المسؤولية';

async function signIn(page: Page, permissions: string[]) {
  await page.route('**/auth/refresh', (route) =>
    route.fulfill({ status: 200, json: { accessToken: 'fake-access-token' } }),
  );
  await page.route('**/auth/me', (route) =>
    route.fulfill({
      status: 200,
      json: {
        id: 'user-1',
        languagePreference: 'AR',
        mfaEnabled: false,
        mfaPolicySatisfied: true,
        accessValidUntil: null,
        idleTimeoutMinutes: 15,
        hardLogoutAfterIdleMinutes: 30,
        stepUpFresh: true,
        email: 'issuer@insurer.test',
        fullName: 'موظف الإصدار',
        organizationType: 'INSURANCE_COMPANY',
        roles: ['DEMO_ISSUER'],
        permissions,
      },
    }),
  );
}

const COVERAGE = {
  sumInsuredKinds: [
    { code: 'BUILDING', nameAr: 'المبنى', nameEn: 'Building' },
    { code: 'CONTENTS', nameAr: 'المحتويات', nameEn: 'Contents' },
  ],
  namedPerils: [
    { code: 'FIRE', nameAr: 'الحريق', nameEn: 'Fire' },
    { code: 'FLOOD', nameAr: 'الفيضان', nameEn: 'Flood' },
  ],
  extensions: [{ code: 'DEBRIS', nameAr: 'إزالة الأنقاض', nameEn: 'Debris' }],
};
const DETAIL = {
  id: 'gate-1',
  requestNumber: 'RFQ-2026-000041',
  officeNameAr: 'مكتب الوساطة التجريبي',
  officeNameEn: 'Demo Brokerage',
  customerName: 'شركة الشمال للتجارة',
  insuranceLineCode: 'PROPERTY_ALL_RISKS',
  insuranceLineNameAr: 'جميع أخطار الممتلكات',
  insuranceLineNameEn: 'Property all risks',
  sentAt: '2026-12-20T09:15:00.000Z',
  state: 'ISSUANCE_PENDING',
  stateLabelAr: 'بانتظار الإصدار',
  stateChangedAt: '2026-12-21T10:00:00.000Z',
  firstOpenedAt: '2026-12-20T11:00:00.000Z',
  formTitle: 'نموذج طلب عرض سعر',
  formBoxes: [],
  sentByName: 'موظف المكتب',
  declineReason: null,
  events: [],
  informationRequests: [],
  quotations: [],
  applications: [],
  notes: [],
  drafts: [],
  pricingApprovalMode: 'SEGREGATED',
  coverage: COVERAGE,
};

const CONTENT = {
  insurerAddress: null,
  subjectMatter: null,
  natureOfRisks: null,
  concludedOn: null,
  inceptionTime: null,
  lossReportingPeriod: null,
  lossReportingUnit: null,
  insurerSignedOn: null,
  insuredSignedOn: null,
  otherData: null,
};
const FORM = {
  policyNumber: 'POL-5512',
  issuedOn: '2026-12-29',
  inceptionDate: '2027-01-01',
  expiryDate: '2027-12-31',
  premium: '900.000',
  taxes: '90.000',
  fees: '10.000',
  sumsInsured: [{ code: 'BUILDING', amount: '250000' }],
  limits: [{ code: 'حدّ الحادث الواحد', amount: '100000' }],
  namedPerils: ['FIRE'],
  extensions: [],
  deductible: '250',
  exclusions: 'الحرب',
  conditions: 'صيانة أجهزة الإطفاء كل سنة',
  content: CONTENT,
  parties: [
    {
      role: 'INSURED',
      fullName: 'شركة الشمال للتجارة',
      address: null,
      sharePercent: null,
    },
  ],
  instalments: [{ amount: '1000.000', dueDate: '2027-01-01' }],
  splitReason: '',
  correctionNote: '',
};
const check = (
  name: string,
  differences: unknown[] = [],
  notStated = false,
) => ({
  check: name,
  passed: differences.length === 0,
  differences,
  notStated,
});
const CHECKS_OK = [
  check('CUSTOMER'),
  check('COVERAGE'),
  check('LIMITS', [], true),
  check('EXCLUSIONS'),
  check('PERIOD'),
  check('PRICE'),
  check('PAPERS'),
  check('APPROVALS'),
];
const CHECKS_BAD = [
  check('CUSTOMER'),
  check('COVERAGE', [
    {
      code: 'SUM_INSURED',
      item: 'BUILDING',
      quoted: '250000',
      stated: '200000',
    },
    { code: 'PERIL_MISSING', item: 'FIRE' },
  ]),
  check('LIMITS', [], true),
  check('EXCLUSIONS'),
  check('PERIOD', [
    { code: 'ENDS_ON', quoted: '2027-12-31', stated: '2027-11-30' },
  ]),
  check('PRICE', [{ code: 'PREMIUM', quoted: '900.000', stated: '880.000' }]),
  check('PAPERS', [{ code: 'POLICY_FILE_MISSING' }]),
  check('APPROVALS'),
];
const VIEW = {
  requestId: 'gate-1',
  state: 'ISSUANCE_PENDING',
  canStart: false,
  mayHaveAnInsuredLife: false,
  form: FORM,
  savedAt: '2026-12-29T09:00:00.000Z',
  fileName: 'policy.pdf',
  isCorrection: false,
  returned: null,
  checks: CHECKS_OK,
  faults: [],
  missingContent: ['INSURER_ADDRESS', 'LOSS_REPORTING_PERIOD'],
  agreedPeriod: { from: '2027-01-01', to: '2027-12-31' },
  issuerIsThePricer: false,
  policies: [],
  changes: [],
};
const paperOf = (id: string, over: object = {}) => ({
  id,
  purpose: 'POLICY',
  label: 'ملف الوثيقة',
  isMedical: false,
  uploadedBySide: 'COMPANY',
  fileName: 'policy.pdf',
  byteSize: 1200,
  uploadedByName: 'موظف الإصدار',
  uploadedAt: '2026-12-29T09:30:00.000Z',
  ...over,
});
const COVER = {
  sumsInsured: { BUILDING: '250000' },
  limits: { 'حدّ الحادث الواحد': '100000' },
  namedPerils: ['FIRE'],
  extensions: [],
  deductible: '250',
  exclusions: 'الحرب',
  conditions: null,
};
const VERSION = {
  ...COVER,
  id: 'ver-1',
  versionNumber: 1,
  policyNumber: 'POL-5512',
  issuedOn: '2026-12-29',
  inceptionDate: '2027-01-01',
  expiryDate: '2027-12-31',
  premium: '900.000',
  taxes: '90.000',
  fees: '10.000',
  total: '1000.000',
  currency: 'JOD',
  correctionNote: null,
  issuedByName: 'موظف الإصدار',
  issuedAt: '2026-12-29T09:30:00.000Z',
  deliveredAt: '2026-12-29T09:30:05.000Z',
  acceptedAt: null,
  acceptedByName: null,
  returnedAt: null,
  returnedByName: null,
  returnReason: null,
  deliveries: [],
  documents: [paperOf('doc-1')],
};
const FAILED = {
  ...VERSION,
  deliveredAt: null,
  deliveries: [
    {
      id: 'del-1',
      outcome: 'FAILED',
      failureKind: 'FILE_CHANGED',
      attemptedAt: '2026-12-29T09:30:05.000Z',
    },
  ],
};
const CHANGE = {
  id: 'chg-1',
  gatePolicyId: 'pol-1',
  isCancellation: false,
  direction: 'POSITIVE',
  changeType: 'INCREASE_COVERAGE',
  effectiveFrom: '2027-03-01',
  requestedCoverage: { sumsInsured: { المبنى: '300000' } },
  newBeneficiaries: null,
  reason: 'أضاف العميل طابقاً جديداً.',
  sentAt: '2026-12-29T10:00:00.000Z',
  sentByName: 'موظف المكتب',
  state: 'SENT',
  endorsementNumber: null,
  issuedOn: null,
  premium: null,
  taxes: null,
  fees: null,
  total: null,
  refusalReason: null,
  answeredAt: null,
  answeredByName: null,
  documents: [],
};
const POLICY = {
  ...COVER,
  id: 'pol-1',
  gateRequestId: 'gate-1',
  coverage: COVERAGE,
  policyNumber: 'POL-5512',
  issuedOn: '2026-12-29',
  inceptionDate: '2027-01-01',
  expiryDate: '2027-12-31',
  premium: '900.000',
  taxes: '90.000',
  fees: '10.000',
  total: '1000.000',
  currency: 'JOD',
  deliveredAt: '2026-12-29T09:30:05.000Z',
  acceptedAt: null,
  gateRequest: {
    id: 'gate-1',
    requestNumber: 'RFQ-2026-000041',
    officeNameAr: 'مكتب الوساطة التجريبي',
    officeNameEn: 'Demo Brokerage',
    customerName: 'شركة الشمال للتجارة',
    insuranceLineCode: 'PROPERTY_ALL_RISKS',
    insuranceLineNameAr: 'جميع أخطار الممتلكات',
    insuranceLineNameEn: 'Property all risks',
    state: 'SENT_TO_BROKER',
  },
  changes: [CHANGE],
  renewalNotices: [],
  ended: false,
  money: { due: '1000.000', received: '400.000', open: '600.000' },
  receipts: [
    {
      id: 'rec-1',
      amount: '400.000',
      receivedOn: '2026-12-29',
      reference: 'TRF-88',
      withdrawnAt: null,
      withdrawnReason: null,
    },
  ],
};
const CARD_ROW = {
  legalName: 'Demo Insurance',
  legalNameAr: 'شركة التأمين التجريبية',
  address: 'عمّان',
  phone: '+962 6 555 0100',
  email: 'info@insurer.test',
  website: null,
  quotationEmail: null,
  claimsEmail: null,
  companyRestDays: [5],
};

interface Opts {
  detail?: unknown;
  view?: unknown;
  book?: unknown;
  card?: unknown;
}
/** Every body a write sent, by method and path. */
type Sent = { at: string; body: Record<string, unknown> }[];

async function mockGate(page: Page, opts: Opts = {}): Promise<Sent> {
  const sent: Sent = [];
  await page.route(`${API}/**`, (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace('/company-gate/', '');
    if (request.method() !== 'GET') {
      sent.push({
        at: `${request.method()} ${path}`,
        body: (request.postDataJSON() ?? {}) as Record<string, unknown>,
      });
    }
    // Module 17: nothing waits for a second person here (`module-17-notices.spec.ts` holds that list).
    if (path === 'change-drafts')
      return route.fulfill({ status: 200, json: [] });
    const answer = path.includes('/issuance')
      ? (opts.view ?? VIEW)
      : path === 'requests'
        ? []
        : path.startsWith('requests/')
          ? (opts.detail ?? DETAIL)
          : path === 'card'
            ? (opts.card ?? CARD_ROW)
            : path === 'figures'
              ? {
                  received: 4,
                  responseTimeHours: 26.5,
                  responseRatePercent: 75,
                  informationRequestRatePercent: 25,
                  declineRatePercent: 0,
                }
              : path === 'policy-figures'
                ? {
                    chosen: 5,
                    issued: 4,
                    quoteToPolicyPercent: 80,
                    averageIssueHours: 30.25,
                    versions: 6,
                    delivered: 5,
                    deliveryPercent: 83.3,
                    openReceivables: [
                      {
                        officeName: 'مكتب الوساطة التجريبي',
                        amount: '600.000',
                      },
                    ],
                    openTotal: '600.000',
                  }
                : path.endsWith('/send-again')
                  ? (opts.view ?? VIEW)
                  : path.startsWith('changes/')
                    ? CHANGE
                    : (opts.book ?? [POLICY]);
    return route.fulfill({ status: 200, json: answer });
  });
  return sent;
}

async function openIssuance(page: Page): Promise<Locator> {
  await page.goto('/company-gate/gate-1');
  await page.locator('[data-tab="issuance"]').click();
  const pane = page.getByTestId('company-issuance');
  await expect(pane).toBeVisible();
  return pane;
}
async function openTab(page: Page, key: string) {
  await page.goto('/company-gate');
  await page.locator(`[data-company-gate-tabs] [data-tab="${key}"]`).click();
}
/** Pictures are written only when asked for, outside the repository. */
async function shoot(page: Page, name: string) {
  const dir = process.env.M19_PICS;
  if (!dir) return;
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${dir}/m19co-${name}.png`, fullPage: true });
}
/** Nothing slides sideways: the shell's own pieces and what is drawn in the page. */
async function fits(page: Page) {
  expect(await shellPiecesOutsideWindow(page)).toEqual([]);
  expect(
    await page.evaluate(() => {
      const width = window.innerWidth;
      const slides = (el: Element | null) => {
        for (let up = el; up; up = up.parentElement) {
          const x = getComputedStyle(up).overflowX;
          if (x === 'auto' || x === 'scroll' || x === 'hidden') return true;
        }
        return false;
      };
      const out: string[] = [];
      document
        .querySelectorAll('main *, [data-side-panel-content] *')
        .forEach((el) => {
          const box = el.getBoundingClientRect();
          if (box.width === 0 || box.height === 0) return;
          if (
            (box.left < -1 || box.right > width + 1) &&
            !slides(el.parentElement)
          )
            out.push(`${el.tagName} ${(el.textContent ?? '').slice(0, 30)}`);
        });
      return out;
    }),
  ).toEqual([]);
}

test.describe('«إصدار الوثيقة» — on the request, from the customer’s choice on', () => {
  test('is not there before the choice, nor for a reader without its codes', async ({
    page,
  }) => {
    await signIn(page, [READ, ISSUE]);
    await mockGate(page, { detail: { ...DETAIL, state: 'QUOTATION_SENT' } });
    await page.goto('/company-gate/gate-1');
    await expect(page.getByTestId('company-gate-record')).toBeVisible();
    await expect(page.locator('[data-tab="issuance"]')).toHaveCount(0);
  });

  test('starts from the chosen quotation, and only by the issuing code', async ({
    page,
  }) => {
    const waiting = {
      ...VIEW,
      form: null,
      savedAt: null,
      canStart: true,
      checks: [],
    };
    await signIn(page, [READ, ISSUE]);
    const sent = await mockGate(page, {
      detail: { ...DETAIL, state: 'SELECTED' },
      view: waiting,
    });
    const pane = await openIssuance(page);
    await pane.getByTestId('company-issuance-start').click();
    await expect
      .poll(() => sent.map((s) => s.at))
      .toEqual(['POST requests/gate-1/issuance/start']);
  });
  test('…and a reader sees that nothing has started, with no button', async ({
    page,
  }) => {
    await signIn(page, [READ]);
    await mockGate(page, {
      detail: { ...DETAIL, state: 'SELECTED' },
      view: { ...VIEW, form: null, savedAt: null, canStart: true, checks: [] },
    });
    const pane = await openIssuance(page);
    await expect(pane).toContainText('لم يبدأ إصدار الوثيقة بعد.');
    await expect(pane.getByTestId('company-issuance-start')).toHaveCount(0);
  });

  test('every difference shows the quotation beside the policy, faults are in words, and the issue button says why it is off', async ({
    page,
  }) => {
    await signIn(page, [READ, ISSUE]);
    const sent = await mockGate(page, {
      view: {
        ...VIEW,
        checks: CHECKS_BAD,
        faults: ['INSTALMENTS_DO_NOT_ADD_UP'],
      },
    });
    const pane = await openIssuance(page);
    const price = pane.locator('[data-issue-difference="PREMIUM"]');
    await expect(price).toContainText('900.000');
    await expect(price).toContainText('880.000');
    const sum = pane.locator('[data-issue-difference="SUM_INSURED"]');
    await expect(sum).toContainText('المبنى');
    await expectAbsentWithin(sum, (s) => s.getByText('BUILDING'));
    await expect(
      pane.locator('[data-issue-difference="PERIL_MISSING"]'),
    ).toContainText('الحريق');
    await expect(pane.locator('[data-issue-check="LIMITS"]')).toContainText(
      'لم يذكره العرض',
    );
    await expect(pane.getByTestId('company-issue-faults')).toContainText(
      'مجموع الدفعات يجب أن يساوي الإجمالي.',
    );
    await expect(pane.getByTestId('company-issue-missing')).toBeVisible();

    const issue = pane.getByTestId('company-policy-issue');
    await expect(issue).toHaveAttribute('aria-disabled', 'true');
    await expect(pane.locator('[data-issue-note]')).toHaveText(
      'أكمل ما ينقص الوثيقة وما يختلف عن العرض أولاً.',
    );
    await issue.click({ force: true });
    expect(sent).toEqual([]);
    await shoot(page, 'issuance-differences-1440');
  });

  test('whoever priced it is told another person issues', async ({ page }) => {
    await signIn(page, [READ, ISSUE]);
    await mockGate(page, { view: { ...VIEW, issuerIsThePricer: true } });
    const pane = await openIssuance(page);
    await expect(pane.getByTestId('company-policy-issue')).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await expect(pane.locator('[data-issue-note]')).toHaveText(
      /شخص غير الذي سعّرها/,
    );
  });

  test('a matching policy is issued with the moment it was saved', async ({
    page,
  }) => {
    await signIn(page, [READ, ISSUE]);
    const sent = await mockGate(page);
    const pane = await openIssuance(page);
    await pane.getByTestId('company-policy-issue').click();
    await expect
      .poll(() => sent)
      .toEqual([
        {
          at: 'POST requests/gate-1/issuance/issue',
          body: { savedAt: VIEW.savedAt },
        },
      ]);
  });

  test('the form is filled, totals what is typed, outlives its panel, and is saved whole with its file', async ({
    page,
  }) => {
    await signIn(page, [READ, ISSUE]);
    const sent = await mockGate(page);
    await mockPapers(page);
    const pane = await openIssuance(page);
    await pane.getByTestId('company-policy-fill').click();
    const form = page.getByTestId('company-policy-form');
    await expect(form.locator('[name="policyNumber"]')).toHaveValue('POL-5512');
    await expect(form.getByTestId('company-policy-saved-file')).toContainText(
      'policy.pdf',
    );
    const together = form.getByTestId('company-policy-instalments-total');
    await expect(together).toHaveAttribute('data-adds-up', 'true');
    await form.locator('[name="premium"]').fill('950.000');
    await expect(form.getByTestId('company-policy-total')).toContainText(
      /1,050\.000/,
    );
    await expect(together).toHaveAttribute('data-adds-up', 'false');
    await shoot(page, 'form-1440');

    // Closed and opened again: what was typed is still there, and the screen says it is not saved.
    await page.keyboard.press('Escape');
    await expect(pane.locator('[data-issuance-unsaved]')).toBeVisible();
    await expect(pane.getByTestId('company-policy-issue')).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await expect(pane.locator('[data-issue-note]')).toHaveText(
      'احفظ ما كتبته في الوثيقة أولاً.',
    );
    await pane.getByTestId('company-policy-fill').click();
    await expect(form.locator('[name="premium"]')).toHaveValue('950.000');
    await choosePaper(form, 'company-policy-file', 'new-policy.pdf');
    await expect(form).toContainText('new-policy.pdf');
    await form.getByTestId('company-policy-save').click();

    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0].at).toBe('PUT requests/gate-1/issuance/draft');
    expect(sent[0].body).toMatchObject({
      savedAt: VIEW.savedAt,
      paperId: STORED_PAPER_ID,
      form: { premium: '950.000', policyNumber: 'POL-5512' },
    });
    await expect(form).toHaveCount(0);
    await expect(pane.locator('[data-issuance-unsaved]')).toHaveCount(0);
  });

  test('a save another person overtook keeps what was typed and offers theirs', async ({
    page,
  }) => {
    await signIn(page, [READ, ISSUE]);
    await mockGate(page);
    await page.route(`${API}/requests/gate-1/issuance/draft`, (route) =>
      route.fulfill({
        status: 409,
        json: {
          code: 'GATE_POLICY_DRAFT_CHANGED_MEANWHILE',
          statusCode: 409,
          message: 'changed',
        },
      }),
    );
    const pane = await openIssuance(page);
    await pane.getByTestId('company-policy-fill').click();
    const form = page.getByTestId('company-policy-form');
    await form.locator('[name="policyNumber"]').fill('POL-9999');
    await form.getByTestId('company-policy-save').click();
    const take = page.getByTestId('company-policy-take-saved');
    await expect(take).toBeVisible();
    await expect(form.locator('[name="policyNumber"]')).toHaveValue('POL-9999');
    await take.click();
    await pane.getByTestId('company-policy-fill').click();
    await expect(form.locator('[name="policyNumber"]')).toHaveValue('POL-5512');
  });

  test('a policy that did not arrive says why and is sent again; one the office returned gives its reason', async ({
    page,
  }) => {
    await signIn(page, [READ, ISSUE]);
    const sent = await mockGate(page, {
      detail: { ...DETAIL, state: 'POLICY_ISSUED' },
      view: {
        ...VIEW,
        form: null,
        checks: [],
        missingContent: [],
        policies: [
          {
            ...FAILED,
            id: 'ver-2',
            versionNumber: 2,
            correctionNote: 'صُحّح اسم المؤمَّن له.',
          },
          {
            ...VERSION,
            returnedAt: '2026-12-29T11:00:00.000Z',
            returnedByName: 'موظف المكتب',
            returnReason: 'الاسم في الوثيقة غير صحيح.',
          },
        ],
      },
    });
    const pane = await openIssuance(page);
    await expect(pane.locator('[data-delivery-failure]')).toContainText(
      'تغيّر ملفها أثناء الإرسال',
    );
    await expect(pane.locator('[data-policy-returned]')).toContainText(
      'الاسم في الوثيقة غير صحيح.',
    );
    await shoot(page, 'versions-1440');
    await pane.getByTestId('company-policy-send-again-ver-2').click();
    await page
      .getByTestId('company-send-again-form')
      .getByRole('button', { name: 'أعد الإرسال' })
      .click();
    await expect
      .poll(() => sent.map((s) => s.at))
      .toEqual(['POST policies/ver-2/send-again']);
  });

  test('a medical paper is listed for everyone and opened only with its code', async ({
    page,
  }) => {
    const detail = {
      ...DETAIL,
      informationRequests: [
        {
          id: 'info-1',
          items: [{ kind: 'DOCUMENT', label: 'تقرير طبي' }],
          note: null,
          askedAt: '2026-12-21T10:00:00.000Z',
          askedByName: 'مكتتب الشركة',
          answeredAt: '2026-12-22T10:00:00.000Z',
          answeredByName: 'موظف المكتب',
          answers: [],
          answerNote: null,
          documents: [
            paperOf('med-1', {
              purpose: 'INFORMATION',
              label: 'تقرير طبي',
              isMedical: true,
              uploadedBySide: 'OFFICE',
              fileName: 'report.pdf',
            }),
          ],
        },
      ],
    };
    await signIn(page, [READ]);
    await mockGate(page, { detail });
    await page.goto('/company-gate/gate-1');
    await page.locator('[data-tab="questions"]').click();
    const main = page.locator('main');
    await expect(main).toContainText('تقرير طبي');
    await expect(main).toContainText('ورقة طبية');
    await expect(main.getByRole('button', { name: /فتح الملف/ })).toHaveCount(
      0,
    );
    await shoot(page, 'medical-1440');

    await signIn(page, [READ, MEDICAL]);
    await page.reload();
    await page.locator('[data-tab="questions"]').click();
    await expect(main.getByRole('button', { name: /فتح الملف/ })).toBeVisible();
  });

  test('a refusal and a failure are each said', async ({ page }) => {
    await signIn(page, [READ]);
    await mockGate(page);
    await page.route(`${API}/requests/gate-1/issuance`, (route) =>
      route.fulfill({
        status: 403,
        json: {
          code: 'PERMISSION_IS_NOT_HELD',
          statusCode: 403,
          message: 'Forbidden',
        },
      }),
    );
    await page.goto('/company-gate/gate-1');
    await page.locator('[data-tab="issuance"]').click();
    await expect(page.locator('main')).toContainText(
      'عرض إصدار وثيقة في شركتك',
    );
    await page.unroute(`${API}/requests/gate-1/issuance`);
    await page.route(`${API}/requests/gate-1/issuance`, (route) =>
      route.fulfill({ status: 500, json: { statusCode: 500, message: 'x' } }),
    );
    await page.reload();
    await page.locator('[data-tab="issuance"]').click();
    await expect(page.locator('main')).toContainText('حدث خطأ ما');
  });
});

test.describe('the price carries what the policy is compared with', () => {
  const PRICING = {
    ...DETAIL,
    state: 'UNDERWRITING',
    stateLabelAr: 'قيد الاكتتاب',
  };

  test('a limit of cover is typed on the price by name and amount, and sent', async ({
    page,
  }) => {
    await signIn(page, [READ, 'gate.quotation.prepare']);
    const sent = await mockGate(page, { detail: PRICING });
    await page.goto('/company-gate/gate-1');
    await page.locator('[data-tab="pricing"]').click();
    await page.getByTestId('company-gate-price-new').click();
    const form = page.getByTestId('company-gate-price-form');
    await form.locator('[name="quotationNumber"]').fill('Q-900');
    await form.locator('[name="premium"]').fill('900');
    await form.getByTestId('company-limit-add').click();
    await form.locator('[name="limitName-0"]').fill('حدّ الحادث الواحد');
    await form.locator('[name="limitAmount-0"]').fill('100000');
    const until = form
      .locator('[data-testid="company-gate-price-valid-until"] input')
      .or(form.locator('input[data-testid="company-gate-price-valid-until"]'))
      .first();
    await until.fill('2099-01-31');
    await until.blur();
    await page.getByTestId('company-gate-price-save').click();
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0].body).toMatchObject({
      premium: '900',
      limits: { 'حدّ الحادث الواحد': '100000' },
    });
  });

  test('whoever approves a price reads its cover and its total, not the premium alone', async ({
    page,
  }) => {
    await signIn(page, [READ, 'gate.quotation.approve']);
    await mockGate(page, {
      detail: {
        ...PRICING,
        drafts: [
          {
            ...COVER,
            sumsInsured: [{ code: 'BUILDING', amount: '250000' }],
            id: 'draft-1',
            kind: 'ORIGINAL',
            status: 'AWAITING_APPROVAL',
            quotationNumber: 'Q-900',
            premium: '900.000',
            taxes: '90.000',
            fees: '10.000',
            validUntil: '2027-02-01T00:00:00.000Z',
            amendmentReason: null,
            returnReason: null,
            preparedByName: 'مكتتب الشركة',
            preparedByMe: false,
          },
        ],
      },
    });
    await page.goto('/company-gate/gate-1');
    await page.locator('[data-tab="pricing"]').click();
    const card = page.getByTestId('company-gate-draft');
    await expect(card.getByTestId('company-gate-draft-approve')).toBeVisible();
    await expect(card).toContainText(/1,000\.000/);
    const cover = card.locator('[data-cover-facts]');
    await expect(cover).toContainText('حدّ الحادث الواحد');
    await expect(cover).toContainText('الحرب');
    await expect(cover).not.toContainText('BUILDING');
    await expect(cover).not.toContainText('FIRE');
  });
});

test.describe('changes an office waits for an answer to', () => {
  test('are confirmed with number, day and amounts', async ({ page }) => {
    await signIn(page, [ISSUE]);
    const sent = await mockGate(page);
    await openTab(page, 'changes');
    const card = page.locator('[data-company-change="chg-1"]');
    await expect(card).toContainText('أضاف العميل طابقاً جديداً.');
    await expect(card).toContainText('المبنى');
    await expect(card).toContainText('POL-5512');
    await shoot(page, 'changes-1440');
    await page.getByTestId('company-change-confirm-chg-1').click();
    const form = page.getByTestId('company-change-form');
    await form.locator('[name="endorsementNumber"]').fill('END-1');
    await form.locator('[name="premium"]').fill('100');
    await form.locator('[name="taxes"]').fill('16');
    await expect(form.getByTestId('company-change-total')).toContainText(
      '116.000',
    );
    // Without its day it is not sent, and the box says so.
    await form.getByTestId('company-change-send').click();
    await expect(form.locator('[aria-invalid="true"]').first()).toBeVisible();
    expect(sent).toEqual([]);
    await form.getByTestId('company-change-issued-on').fill('2026-12-29');
    await form.getByTestId('company-change-send').click();
    await expect
      .poll(() => sent)
      .toEqual([
        {
          at: 'POST changes/chg-1/answer',
          body: {
            answer: 'CONFIRMED',
            endorsementNumber: 'END-1',
            issuedOn: '2026-12-29',
            premium: '100',
            taxes: '16',
          },
        },
      ]);
  });

  test('or refused with a reason of ten characters', async ({ page }) => {
    await signIn(page, [ISSUE]);
    const sent = await mockGate(page, {
      book: [
        {
          ...POLICY,
          changes: [{ ...CHANGE, isCancellation: true, direction: 'NEGATIVE' }],
        },
      ],
    });
    await openTab(page, 'changes');
    await expect(page.locator('[data-company-change]')).toContainText(
      'إلغاء الوثيقة',
    );
    await page.getByTestId('company-change-refuse-chg-1').click();
    const form = page.getByTestId('company-change-form');
    await form.locator('[name="reason"]').fill('قصير');
    await form.getByTestId('company-change-send').click();
    await expect(form.locator('[name="reason"]')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    await form
      .locator('[name="reason"]')
      .fill('لا تغطّي شركتك هذا التغيير حالياً.');
    await form.getByTestId('company-change-send').click();
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0].body.answer).toBe('REFUSED');
  });

  test('none waiting is said, and a reader without the issuing code has no such tab', async ({
    page,
  }) => {
    await signIn(page, [ISSUE]);
    await mockGate(page, { book: [{ ...POLICY, changes: [] }] });
    await openTab(page, 'changes');
    await expect(page.locator('main')).toContainText(
      'لا توجد تغييرات بانتظار ردّ شركتك.',
    );
    await signIn(page, [RECEIVE]);
    await page.reload();
    const strip = page.locator('[data-company-gate-tabs]');
    await expect(strip.locator('[data-tab="policies"]')).toBeVisible();
    await expect(strip.locator('[data-tab="changes"]')).toHaveCount(0);
    await expect(strip.locator('[data-tab="requests"]')).toHaveCount(0);
  });
});

test.describe('«الوثائق الصادرة» — the company’s own book', () => {
  const list = (page: Page) =>
    page.locator('[data-pipeline="company-policies"]');

  test('says what is due, received and open, and records a receipt', async ({
    page,
  }) => {
    await signIn(page, [RECEIVE]);
    const sent = await mockGate(page);
    await openTab(page, 'policies');
    await expect(list(page)).toContainText('POL-5512');
    await expect(list(page)).toContainText('600.000');
    await expect(list(page)).toContainText('لم يُرسَل بعد');
    await shoot(page, 'policies-1440');
    await list(page).getByText('POL-5512').click();
    const look = page.getByTestId('company-policy-look');
    await expect(look).toContainText('TRF-88');
    await expect(look.getByTestId('company-renewal-new')).toHaveCount(0);
    await shoot(page, 'policy-panel-1440');
    await look.getByTestId('company-receipt-new').click();
    const form = page.getByTestId('company-receipt-form');
    await form.locator('[name="amount"]').fill('600');
    await form.getByTestId('company-receipt-day').fill('2026-12-29');
    await form.getByTestId('company-receipt-save').click();
    await expect
      .poll(() => sent)
      .toEqual([
        {
          at: 'POST policies/pol-1/receipts',
          body: { amount: '600', receivedOn: '2026-12-29' },
        },
      ]);
    await expect(look).toBeVisible();
  });

  test('withdraws a receipt with its reason', async ({ page }) => {
    await signIn(page, [RECEIVE]);
    const sent = await mockGate(page);
    await openTab(page, 'policies');
    await list(page).getByText('POL-5512').click();
    await page.getByTestId('company-receipt-withdraw-rec-1').click();
    const form = page.getByTestId('company-withdraw-form');
    await form.locator('[name="reason"]').fill('سُجّل على وثيقة أخرى بالخطأ.');
    await form.getByRole('button', { name: 'سحب المبلغ' }).click();
    await expect
      .poll(() => sent.map((s) => s.at))
      .toEqual(['POST receipts/rec-1/withdrawal']);
  });

  test('sends a renewal notice filled from the policy', async ({ page }) => {
    await signIn(page, [READ, NOTICE]);
    const sent = await mockGate(page);
    await openTab(page, 'policies');
    await list(page).getByText('POL-5512').click();
    await page.getByTestId('company-renewal-new').click();
    const form = page.getByTestId('company-renewal-form');
    await form
      .getByTestId('company-renewal-wishes')
      .selectOption({ label: 'نعم، بالشروط التالية' });
    await expect(form.locator('[name="premium"]')).toHaveValue('900.000');
    await expect(form.getByTestId('company-renewal-total')).toContainText(
      /1,000\.000/,
    );
    await shoot(page, 'renewal-1440');
    await form.locator('[name="premium"]').fill('950');
    await form.getByTestId('company-renewal-send').click();
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0].at).toBe('POST policies/pol-1/renewal-notices');
    expect(sent[0].body).toMatchObject({
      wishesToRenew: true,
      premium: '950',
      sumsInsured: [{ code: 'BUILDING', amount: '250000' }],
      namedPerils: ['FIRE'],
    });
  });

  test('one refused keeps the panel open and says it there', async ({
    page,
  }) => {
    await signIn(page, [RECEIVE]);
    await mockGate(page);
    await page.route(`${API}/policies/pol-1/receipts`, (route) =>
      route.fulfill({
        status: 403,
        json: {
          code: 'PERMISSION_IS_NOT_HELD',
          statusCode: 403,
          message: 'Forbidden',
        },
      }),
    );
    await openTab(page, 'policies');
    await list(page).getByText('POL-5512').click();
    await page.getByTestId('company-receipt-new').click();
    const form = page.getByTestId('company-receipt-form');
    await form.locator('[name="amount"]').fill('600');
    await form.getByTestId('company-receipt-day').fill('2026-12-29');
    await form.getByTestId('company-receipt-save').click();
    await expect(
      page.locator('[role="dialog"]').getByRole('alert').first(),
    ).toBeVisible();
    await expect(form.locator('[name="amount"]')).toHaveValue('600');
  });

  test('none issued says where one is issued from; a failed read says so', async ({
    page,
  }) => {
    await signIn(page, [ISSUE]);
    await mockGate(page, { book: [] });
    await openTab(page, 'policies');
    await expect(list(page)).toContainText(
      'لم تصدر شركتك وثيقة عبر البوابة بعد.',
    );
    await page.route(`${API}/policies`, (route) =>
      route.fulfill({ status: 500, json: { statusCode: 500, message: 'x' } }),
    );
    await openTab(page, 'policies');
    await expect(page.locator('main')).toContainText('حدث خطأ ما');
  });

  test('two hundred policies come twenty-five at a time, and search finds one', async ({
    page,
  }) => {
    await signIn(page, [ISSUE]);
    await mockGate(page, {
      book: Array.from({ length: 200 }, (_, i) => ({
        ...POLICY,
        id: `pol-${String(i)}`,
        policyNumber: `POL-${String(1000 + i)}`,
        ended: i >= 150,
        changes: [],
        gateRequest: {
          ...POLICY.gateRequest,
          customerName: i === 0 ? LONG : `عميل ${String(i)}`,
        },
      })),
    });
    await openTab(page, 'policies');
    await expect(list(page)).toContainText('POL-1024');
    await expectAbsentWithin(list(page), (l) => l.getByText('POL-1025'));
    await shoot(page, 'policies-200-1440');
    await page.locator('[name="search"]').fill('POL-1140');
    await expect(list(page)).toContainText('POL-1140');
    await expectAbsentWithin(list(page), (l) => l.getByText('POL-1024'));
    await page.locator('[name="search"]').fill('لا شيء بهذا الاسم');
    await expect(list(page)).toContainText('لا توجد وثيقة بهذا البحث.');
  });
});

test.describe('the figures and the card', () => {
  test('each figure says what it counts', async ({ page }) => {
    await signIn(page, [READ, FIGURES]);
    await mockGate(page);
    await openTab(page, 'figures');
    const figures = page.getByTestId('company-policy-figures');
    const toPolicy = figures.locator('[data-figure="quote-to-policy"]');
    await expect(toPolicy).toContainText('80');
    await expect(toPolicy).toContainText('4 من أصل 5');
    await expect(figures.locator('[data-figure="delivery"]')).toContainText(
      '5 من أصل 6',
    );
    await expect(figures.getByTestId('company-open-per-office')).toContainText(
      '600.000',
    );
    await shoot(page, 'figures-1440');
  });

  test('the card is saved with the rest days chosen by name', async ({
    page,
  }) => {
    await signIn(page, [CARD]);
    const sent = await mockGate(page);
    await openTab(page, 'card');
    const card = page.getByTestId('company-card');
    await expect(card).toContainText('شركة التأمين التجريبية');
    await card.locator('[name="phone"]').fill('+962 6 555 0199');
    await pickByName(card.getByTestId('company-rest-days'), 'السبت');
    await page.keyboard.press('Escape');
    await shoot(page, 'card-1440');
    await card.getByTestId('company-card-save').click();
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0].at).toBe('PUT card');
    expect(sent[0].body.companyRestDays).toEqual([5, 6]);
    await expect(card).toContainText('حُفظت البيانات.');
  });

  test('the card’s tab belongs to its code alone', async ({ page }) => {
    await signIn(page, [READ, ISSUE]);
    await mockGate(page);
    await page.goto('/company-gate');
    const strip = page.locator('[data-company-gate-tabs]');
    await expect(strip).toBeVisible();
    await expect(strip.locator('[data-tab="card"]')).toHaveCount(0);
    await expect(strip.locator('[data-tab="figures"]')).toHaveCount(0);
  });
});

test.describe('on a phone, with very long names', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  const longBook = [
    {
      ...POLICY,
      gateRequest: {
        ...POLICY.gateRequest,
        customerName: LONG,
        officeNameAr: LONG,
      },
    },
  ];

  test('the issuing part, its form and its versions stay inside the window', async ({
    page,
  }) => {
    await signIn(page, [READ, ISSUE]);
    await mockGate(page, {
      detail: { ...DETAIL, customerName: LONG, officeNameAr: LONG },
      view: {
        ...VIEW,
        checks: CHECKS_BAD,
        faults: ['INSTALMENTS'],
        form: {
          ...FORM,
          parties: [
            { ...FORM.parties[0], fullName: LONG },
            {
              role: 'BENEFICIARY',
              fullName: LONG,
              address: LONG,
              sharePercent: '100',
            },
          ],
        },
        policies: [VERSION],
        changes: [CHANGE],
      },
    });
    const pane = await openIssuance(page);
    await expect(pane.getByTestId('company-issue-checks')).toBeVisible();
    await fits(page);
    await shoot(page, 'issuance-390');
    await pane.getByTestId('company-policy-fill').click();
    await expect(page.getByTestId('company-policy-form')).toBeVisible();
    await page.waitForTimeout(500);
    await fits(page);
    await shoot(page, 'form-390');
  });

  for (const key of ['policies', 'changes', 'figures', 'card']) {
    test(`«${key}» stays inside the window`, async ({ page }) => {
      await signIn(page, [READ, ISSUE, RECEIVE, NOTICE, CARD, FIGURES]);
      await mockGate(page, { book: longBook });
      await openTab(page, key);
      const ready = {
        policies: page.locator('[data-pipeline="company-policies"]'),
        changes: page.getByTestId('company-changes'),
        figures: page.getByTestId('company-policy-figures'),
        card: page.getByTestId('company-card'),
      }[key]!;
      await expect(ready).toBeVisible();
      await fits(page);
      await shoot(page, `${key}-390`);
      if (key === 'policies') {
        await ready.getByText('POL-5512').click();
        await expect(page.getByTestId('company-policy-look')).toBeVisible();
        await page.waitForTimeout(500);
        await fits(page);
        await shoot(page, 'policy-panel-390');
      }
    });
  }
});

test.describe('a file left behind in a form of the company (owner decision 241/5)', () => {
  const LEFT = { id: 'left-1', fileName: 'وثيقة-الشمال.pdf' };
  async function arrive(
    page: Page,
    address: string,
    boxName: string,
    opts: Opts = {},
  ) {
    await signIn(page, [READ, ISSUE]);
    await mockGate(page, opts);
    await page.route('http://localhost:4000/papers/unsaved**', (route) =>
      route.fulfill({
        json: { waiting: [{ ...LEFT, boxName }], gone: [] },
      }),
    );
    await page.goto(`${address}&unsavedPaper=${LEFT.id}`);
  }

  test('the bell opens the policy form on its own tab, with the file offered', async ({
    page,
  }) => {
    await arrive(page, '/company-gate/gate-1?tab=issuance', 'policyFile');
    const form = page.getByTestId('company-policy-form');
    await expect(form.locator('[data-paper-offer="left-1"]')).toContainText(
      LEFT.fileName,
    );
    await form.getByTestId('company-policy-file-offer-use').click();
    await expect(form.getByTestId('company-policy-file-name')).toHaveText(
      LEFT.fileName,
    );
  });

  test('…the file of a policy that did not arrive', async ({ page }) => {
    await arrive(
      page,
      '/company-gate/gate-1?tab=issuance&again=ver-1',
      'policyFile',
      {
        detail: { ...DETAIL, state: 'POLICY_ISSUED' },
        view: { ...VIEW, form: null, checks: [], policies: [FAILED] },
      },
    );
    await expect(page.locator('[data-paper-offer="left-1"]')).toContainText(
      LEFT.fileName,
    );
    await expect(page.getByTestId('company-policy-form')).toHaveCount(0);
  });

  test('…and the paper of a change, on the list of changes', async ({
    page,
  }) => {
    await arrive(page, '/company-gate?pane=changes&change=chg-1', 'changeFile');
    await expect(page.locator('[data-paper-offer="left-1"]')).toContainText(
      LEFT.fileName,
    );
  });
});

test('no serious/critical accessibility violations on any of them @a11y', async ({
  page,
}) => {
  await signIn(page, [READ, ISSUE, RECEIVE, NOTICE, CARD, FIGURES]);
  await mockGate(page, {
    view: {
      ...VIEW,
      checks: CHECKS_BAD,
      policies: [FAILED],
      changes: [CHANGE],
    },
  });
  const clean = async (what: string) => {
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(
      violations.filter(
        (v) => v.impact === 'serious' || v.impact === 'critical',
      ),
      what,
    ).toEqual([]);
  };
  const pane = await openIssuance(page);
  await clean('issuance');
  await pane.getByTestId('company-policy-fill').click();
  await expect(page.getByTestId('company-policy-form')).toBeVisible();
  await page.waitForTimeout(500);
  await clean('the policy form');
  for (const [key, ready] of [
    ['policies', '[data-pipeline="company-policies"]'],
    ['changes', '[data-testid="company-changes"]'],
    ['figures', '[data-testid="company-policy-figures"]'],
    ['card', '[data-testid="company-card"]'],
  ]) {
    await openTab(page, key);
    await expect(page.locator(ready)).toBeVisible();
    await clean(key);
  }
});
