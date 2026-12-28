import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  expectAbsentWithin,
  shellPiecesOutsideWindow,
} from './support/anchored';
import type {
  CoverageRow,
  FileScreeningResult,
  ListAgeView,
  OperationWarning,
  RiskReviews,
} from '../lib/module15/module15-api';
import type { KycQueueRecord } from '../lib/kyc/kyc-api';
import { translate, type TranslationKey } from '../lib/i18n/translations';
import { formatDate } from '../lib/i18n/format';

/*
 * MODULE 12 — WHAT WAS LEFT FROM MODULES 15 AND 3 (owner decisions 235 and 234), ON THE SCREENS.
 *
 * One test per numbered item of the brief, at 1440 and at 390. Every expected sentence is SLICED
 * from the dictionary. Two items are tested where their fixtures live, by the same name:
 *
 *   item 1 (the warning before issuing)   → `rfq.spec.ts`, beside `mockRfqApi`
 *   item 5 (an emptied optional box)      → `module-13-screens.spec.ts`, beside the agreement
 *
 * ⚠️ FIXTURES ONLY. Everything below is answered by `page.route`; what it proves is what the
 * screen does with an answer, never that the api gives that answer —
 * `apps/api/test/module-12-leftovers.e2e-spec.ts` proves that side.
 */

const WIDTHS = [1440, 390] as const;
const API = 'http://localhost:4000';

const ar = (key: TranslationKey, params?: Record<string, string | number>) =>
  translate('AR', key, params);

const ME_BASE = {
  id: 'user-1',
  email: 'compliance@ibms.test',
  fullName: 'لينا حداد',
  languagePreference: 'AR',
  mfaEnabled: true,
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  department: null,
  organizationName: { ar: 'مكتب النور', en: 'Al Nour' },
  organizationType: 'BROKERAGE',
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
};

async function mockAuth(page: Page, permissions: string[]) {
  // Anything this file does not answer is answered «not found», never by a real server.
  await page.route(`${API}/**`, (route) =>
    route.fulfill({
      status: 404,
      json: { message: 'not answered by this fixture' },
    }),
  );
  await page.route('**/auth/refresh', (route) =>
    route.fulfill({ status: 200, json: { accessToken: 'fake-access-token' } }),
  );
  await page.route('**/auth/me', (route) =>
    route.fulfill({
      status: 200,
      json: {
        ...ME_BASE,
        roles: ['COMPLIANCE_OFFICER'],
        roleNames: [{ ar: 'مسؤول الالتزام', en: 'Compliance officer' }],
        permissions,
      },
    }),
  );
  await page.route(`${API}/notifications`, (route) =>
    route.fulfill({ status: 200, json: { items: [], total: 0 } }),
  );
}

async function expectInsideWindow(page: Page, what: string) {
  expect(
    await shellPiecesOutsideWindow(page),
    `${what}: a piece of the shell is outside the window`,
  ).toEqual([]);
}

/** No Latin word and no raw code in a sentence a broker reads. */
async function expectNoRawCode(target: Locator) {
  const text = (await target.innerText()).trim();
  expect(text, 'the sentence is empty').not.toBe('');
  expect(text).toMatch(/[\u0600-\u06FF]/);
  expect(text, `a raw identifier is drawn: ${text}`).not.toMatch(
    /[A-Z]{2,}_[A-Z_]+|@\d{4}|Automatic/,
  );
}

// ── the customer file ──────────────────────────────────────────────────────────────────────

const CUSTOMER = {
  id: 'cust-1',
  prospectId: null,
  customerType: 'INDIVIDUAL',
  legalName: 'سامر العلي',
  registrationNumber: null,
  taxRegistrationNumber: null,
  registeredAddress: 'عمّان',
  natureOfBusiness: null,
  languagePreference: 'AR',
  status: 'PENDING_KYC',
  classification: 'CONFIDENTIAL',
  ownerUserId: 'user-1',
  createdAt: '2026-08-26T00:00:00.000Z',
  updatedAt: '2026-08-26T00:00:00.000Z',
  nationalId: null,
  contactPhone: '***-7890',
  contactEmail: '***@example.test',
  noBeneficialOwner: null,
};

const KYC_RECORD = {
  id: 'kyc-1',
  customerId: 'cust-1',
  status: 'SCREENING',
  isEdd: false,
  riskRating: 'STANDARD',
  submittedAt: '2026-09-01T00:00:00.000Z',
  createdByUserId: 'user-1',
  approvedByUserId: null,
  approvedAt: null,
  nextReviewDueAt: null,
  combinedDutyAct: null,
  rejectedByUserId: null,
  rejectedByName: null,
  rejectedAt: null,
  rejectionReason: null,
  createdAt: '2026-09-01T00:00:00.000Z',
  updatedAt: '2026-09-02T00:00:00.000Z',
  customer: { legalName: 'سامر العلي', customerType: 'INDIVIDUAL' },
} as unknown as KycQueueRecord;

const FILE_CODES = [
  'customer.read',
  'customer.360-view.read',
  'kyc.capture',
  'ubo.record',
  'screening.run',
  'customer.pep.declare',
  'risk-rating.review',
];

const NATIONAL_LABEL = 'JO_NATIONAL@2026-12-01T00:00:00.000Z-0000a1b2';
const LOCAL_LABEL = 'local-2026-11-30T06:00:00.000Z';

function screeningResult(
  part: Partial<FileScreeningResult>,
): FileScreeningResult {
  return {
    id: 'res-1',
    screeningType: 'SANCTIONS',
    result: 'CLEAR',
    attemptOutcome: 'COMPLETED',
    screenedAt: '2026-12-20T09:00:00.000Z',
    datasetVersion: `${NATIONAL_LABEL}+${LOCAL_LABEL}`,
    recordedWithoutACheck: false,
    listAgeFindings: [],
    trigger: 'PERSON_ASKED',
    ...part,
  } as FileScreeningResult;
}

/** What a screening that consulted no list leaves: a stored STANDARD nobody assessed. */
const RISK_NOT_ASSESSED = {
  kycRecordId: 'kyc-1',
  customerId: 'cust-1',
  level: 'STANDARD',
  levelDetermined: false,
  lastReview: null,
  nextReviewDueOn: null,
  overdue: false,
  history: [
    {
      id: 'rev-2',
      level: 'STANDARD',
      levelDetermined: false,
      trigger: 'AUTOMATIC_SCREENING',
      reason: null,
      reasonKind: 'AUTOMATIC_NOT_SCREENABLE',
      reviewedBy: null,
      reviewedAt: '2026-12-20T09:00:00.000Z',
      nextReviewDueOn: null,
    },
    {
      id: 'rev-1',
      level: 'STANDARD',
      levelDetermined: false,
      trigger: 'BEFORE_MODULE_15',
      reason: null,
      reasonKind: 'AUTOMATIC_NOT_SCREENABLE',
      reviewedBy: null,
      reviewedAt: '2026-06-05T08:00:00.000Z',
      nextReviewDueOn: null,
    },
  ],
} as unknown as RiskReviews;

const RISK_ASSESSED = {
  ...RISK_NOT_ASSESSED,
  levelDetermined: true,
  history: [
    {
      id: 'rev-3',
      level: 'STANDARD',
      levelDetermined: true,
      trigger: 'AUTOMATIC_SCREENING',
      reason: null,
      reasonKind: 'AUTOMATIC_CLEAR',
      reviewedBy: null,
      reviewedAt: '2026-12-26T09:00:00.000Z',
      nextReviewDueOn: null,
    },
    ...RISK_NOT_ASSESSED.history,
  ],
} as unknown as RiskReviews;

async function mockCustomerFile(
  page: Page,
  part: {
    customer?: Record<string, unknown>;
    files?: KycQueueRecord[];
    ubos?: unknown[];
    results?: FileScreeningResult[];
    risk?: RiskReviews;
  } = {},
) {
  const files = part.files ?? [KYC_RECORD];
  let customer = { ...CUSTOMER, ...(part.customer ?? {}) };
  await page.route(`${API}/customers/cust-1`, (route) =>
    route.fulfill({ status: 200, json: customer }),
  );
  await page.route(`${API}/customers/cust-1/ubos`, (route) =>
    route.fulfill({ status: 200, json: part.ubos ?? [] }),
  );
  await page.route(`${API}/customers/cust-1/documents`, (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route(`${API}/kyc-records?**`, (route) =>
    route.fulfill({
      status: 200,
      json: { items: files, total: files.length, page: 0, pageSize: 25 },
    }),
  );
  await page.route(`${API}/kyc-records/kyc-1/screening-results`, (route) =>
    route.fulfill({
      status: 200,
      json: { kycRecordId: 'kyc-1', results: part.results ?? [] },
    }),
  );
  await page.route(`${API}/pep-declarations?**`, (route) =>
    route.fulfill({
      status: 200,
      json: { customerId: 'cust-1', current: null, history: [] },
    }),
  );
  await page.route(`${API}/risk-rating-reviews?**`, (route) =>
    route.fulfill({ status: 200, json: part.risk ?? RISK_NOT_ASSESSED }),
  );
  return {
    /** What the next read of the customer answers. */
    setCustomer(next: Record<string, unknown>) {
      customer = { ...customer, ...next };
    },
  };
}

// ── /screening-coverage ────────────────────────────────────────────────────────────────────

const COVERAGE = new RegExp(`^${API}/screening-coverage\\?`);
const WARNINGS = new RegExp(`^${API}/screening-coverage/operation-warnings\\?`);

const SCREENED_ROW: CoverageRow = {
  customer: { id: 'cust-1', name: 'عميل تجريبي 1', type: 'INDIVIDUAL' },
  kycRecordId: 'kyc-1',
  kycStatus: 'APPROVED',
  screened: true,
  attemptedWithoutAList: false,
  lastScreenedAt: '2026-12-20T09:00:00.000Z',
  datasetVersion: NATIONAL_LABEL,
  listAge: [],
  reason: null,
};

function warning(part: Partial<OperationWarning>): OperationWarning {
  return {
    id: 'warn-1',
    customer: { id: 'cust-1', name: 'عميل تجريبي 1' },
    operation: 'POLICY_ISSUANCE',
    entityType: 'Policy',
    entityId: 'pol-1',
    opportunityId: 'opp-1',
    conditions: ['NO_SCREENING_RESULT'],
    reason: null,
    recordedBy: 'لينا حداد',
    recordedAt: '2026-12-21T10:00:00.000Z',
    ...part,
  } as OperationWarning;
}

// ── the KYC queue ──────────────────────────────────────────────────────────────────────────

const HELD: KycQueueRecord = {
  ...KYC_RECORD,
  id: 'kyc-7',
  customerId: 'cust-7',
  createdByUserId: 'user-7',
  customer: { legalName: 'شركة البتراء للنقل', customerType: 'CORPORATE' },
} as KycQueueRecord;

async function mockQueue(page: Page) {
  const answer = {
    status: 200,
    json: { items: [HELD], total: 1, page: 1, pageSize: 25 },
  };
  await page.route(`${API}/kyc-records`, (route) => route.fulfill(answer));
  await page.route(`${API}/kyc-records?*`, (route) => route.fulfill(answer));
  // The EXACT path: a wildcard would answer this with the queue's own payload.
  await page.route(`${API}/kyc-records/kyc-7/screening-hold`, (route) =>
    route.fulfill({
      status: 200,
      json: {
        kycRecordId: 'kyc-7',
        level: 'REVIEW_REQUIRED',
        releasable: true,
        reasons: [
          {
            condition: 'SCREENING_NOT_CONFIGURED',
            level: 'REVIEW_REQUIRED',
            detail: 'The screening provider could not consult a list.',
          },
        ],
        releases: [],
        lastScreenedAt: '2026-09-03T00:00:00.000Z',
        configurationProblems: [],
      },
    }),
  );
}

for (const width of WIDTHS) {
  test.describe(`module 12 leftovers at ${width}`, () => {
    test.use({ viewport: { width, height: width === 390 ? 844 : 900 } });

    test('item 2 — a check that could not run: the level reads «غير محدَّدة», the file says no check ran, and never «عادية»', async ({
      page,
    }) => {
      await mockAuth(page, FILE_CODES);
      await mockCustomerFile(page, { risk: RISK_NOT_ASSESSED });
      await page.goto('/customers/cust-1?pane=kyc');

      const badge = page.locator('[data-risk-level-determined]');
      await expect(badge).toHaveAttribute(
        'data-risk-level-determined',
        'false',
      );
      await expect(badge).toContainText(ar('m12lRiskLevelUndetermined'));
      await expect(badge).not.toContainText(ar('m15RiskLevelStandard'));
      await expect(page.getByTestId('risk-no-check-ran')).toHaveText(
        ar('m12lRiskNoCheckRan'),
      );
      // Every line of the history says the same: none of them was an assessed level.
      for (const id of ['rev-2', 'rev-1']) {
        const line = page.locator(`[data-risk-review="${id}"]`);
        await expect(line.locator('[data-risk-row-level]')).toHaveText(
          ar('m12lRiskLevelUndetermined'),
        );
      }
      await expectInsideWindow(page, 'customer file, level not determined');
    });

    test('item 2 — once a real check ran the level is the stored one, the note is gone, and the earlier lines stay undetermined', async ({
      page,
    }) => {
      await mockAuth(page, FILE_CODES);
      await mockCustomerFile(page, { risk: RISK_ASSESSED });
      await page.goto('/customers/cust-1?pane=kyc');

      const badge = page.locator('[data-risk-level-determined]');
      await expect(badge).toHaveAttribute('data-risk-level-determined', 'true');
      await expect(badge).toContainText(ar('m15RiskLevelStandard'));
      await expectAbsentWithin(page.locator('main'), (m) =>
        m.getByTestId('risk-no-check-ran'),
      );
      await expect(
        page.locator('[data-risk-review="rev-3"] [data-risk-row-level]'),
      ).toHaveText(ar('m15RiskLevelStandard'));
      await expect(
        page.locator('[data-risk-review="rev-1"] [data-risk-row-level]'),
      ).toHaveText(ar('m12lRiskLevelUndetermined'));
    });

    test('item 3 — the system’s own sentences in the risk history are Arabic, old rows included', async ({
      page,
    }) => {
      await mockAuth(page, FILE_CODES);
      await mockCustomerFile(page, { risk: RISK_ASSESSED });
      await page.goto('/customers/cust-1?pane=kyc');

      await expect(
        page.locator('[data-risk-review="rev-3"] [data-risk-row-reason]'),
      ).toContainText(ar('m12lRiskAutoClear'));
      // The row written before module 15 is read the same way: its stored English is not sent.
      const old = page.locator(
        '[data-risk-review="rev-1"] [data-risk-row-reason]',
      );
      await expect(old).toContainText(ar('m12lRiskAutoNotScreenable'));
      for (const id of ['rev-3', 'rev-2', 'rev-1']) {
        await expectNoRawCode(page.locator(`[data-risk-review="${id}"]`));
      }
    });

    test('item 6 — a list generation is drawn by the list’s name and date on the customer file, the coverage list and the list ages; never `JO_NATIONAL@2026-…`', async ({
      page,
    }) => {
      const national = ar('m12lListVersion', {
        القائمة: ar('m15ListJoNational'),
        التاريخ: formatDate('2026-12-01T00:00:00.000Z', 'AR'),
      });
      const local = ar('m12lListVersionLocal', {
        التاريخ: formatDate('2026-11-30T06:00:00.000Z', 'AR'),
      });

      // 1. the customer file's screening result
      await mockAuth(page, [...FILE_CODES, 'sanctions.screen']);
      await mockCustomerFile(page, { results: [screeningResult({})] });
      await page.goto('/customers/cust-1?pane=kyc');
      const result = page.locator('[data-screening-result="res-1"]');
      await expect(result).toContainText(national);
      await expect(result).toContainText(local);
      await expect(result).not.toContainText('JO_NATIONAL');
      await expect(result).not.toContainText('local-2026');

      // 2. the coverage list
      await page.route(COVERAGE, (route) =>
        route.fulfill({
          status: 200,
          json: {
            items: [SCREENED_ROW],
            total: 1,
            page: 0,
            pageSize: 25,
            summary: { customers: 1, unscreened: 0, unscreenedNoReason: 0 },
          },
        }),
      );
      await page.route(WARNINGS, (route) =>
        route.fulfill({
          status: 200,
          json: { items: [], total: 0, page: 0, pageSize: 25 },
        }),
      );
      await page.goto('/screening-coverage');
      await page.locator('[role="tab"][data-tab="all"]').click();
      const row = page.locator('[data-coverage-row="cust-1"]');
      await expect(row).toContainText(national);
      await expect(row).not.toContainText('JO_NATIONAL');

      // 3. the list ages
      const ages: ListAgeView = {
        limits: { daysAutomatic: 7, monthsNational: 6 },
        lists: [
          {
            source: 'JO_NATIONAL',
            version: NATIONAL_LABEL,
            asOf: '2026-12-01',
            ageDays: 26,
            limit: { unit: 'MONTHS', value: 6 },
            state: 'WITHIN',
          },
        ],
      };
      await page.route(`${API}/watchlist-national/imports`, (route) =>
        route.fulfill({ status: 200, json: { items: [], inForce: null } }),
      );
      await page.route(`${API}/screening-list-age`, (route) =>
        route.fulfill({ status: 200, json: ages }),
      );
      await page.goto('/watchlist-national');
      await page.locator('[role="tab"][data-tab="age"]').click();
      const age = page.locator('[data-list-age-row="JO_NATIONAL"]');
      await expect(age).toContainText(national);
      await expect(age).not.toContainText('JO_NATIONAL@');
      await expectInsideWindow(page, 'list ages');
    });

    test('item 7 — accepting a hold and refusing a file are side panels: the row has no box, an empty panel says what is missing, and each act is sent with what was written', async ({
      page,
    }) => {
      await mockAuth(page, ['kyc.approve', 'kyc.capture']);
      await mockQueue(page);
      const sent: { path: string; body: Record<string, unknown> }[] = [];
      let refuseApproval = true;
      await page.route(`${API}/kyc-records/kyc-7/approve`, (route) => {
        sent.push({
          path: 'approve',
          body: route.request().postDataJSON() as Record<string, unknown>,
        });
        if (refuseApproval) {
          return route.fulfill({
            status: 422,
            json: {
              code: 'KYC_COMPANY_NEEDS_OWNER_OR_REASON',
              message: 'no owner and no reason',
            },
          });
        }
        return route.fulfill({
          status: 201,
          json: { ...HELD, status: 'APPROVED' },
        });
      });
      await page.route(`${API}/kyc-records/kyc-7/reject`, (route) => {
        sent.push({
          path: 'reject',
          body: route.request().postDataJSON() as Record<string, unknown>,
        });
        return route.fulfill({
          status: 201,
          json: { ...HELD, status: 'REJECTED' },
        });
      });
      await page.goto('/customers/kyc-queue');

      const hold = page.getByTestId('kyc-hold-kyc-7');
      await expect(hold).toHaveAttribute('data-hold-level', 'REVIEW_REQUIRED');
      // The row itself carries no box any more — both were drawn by the browser.
      // Before either act is pressed neither box exists anywhere on the page.
      await expectAbsentWithin(page.locator('main'), (m) =>
        m.getByTestId('kyc-hold-reason-kyc-7'),
      );
      await expectAbsentWithin(page.locator('main'), (m) =>
        m.getByTestId('kyc-reject-reason-kyc-7'),
      );
      await expectAbsentWithin(page.locator('main'), (m) =>
        m.locator('textarea'),
      );

      // ── accepting the hold ──
      await page.getByTestId('kyc-approve-kyc-7').click();
      const accept = page.getByTestId('kyc-hold-accept-panel');
      await expect(accept).toBeVisible();
      const submit = accept.getByTestId('kyc-hold-accept-submit');
      await expect(submit).toBeEnabled();
      await submit.click();
      // Empty: nothing is sent and the box says so.
      await expect(accept.getByTestId('kyc-hold-reason-kyc-7')).toHaveAttribute(
        'aria-invalid',
        'true',
      );
      expect(sent).toEqual([]);
      await accept
        .getByTestId('kyc-hold-reason-kyc-7')
        .fill('قوائم العقوبات غير محمّلة، وراجعتُ الملف يدوياً');
      await submit.click();
      // The server's refusal is said INSIDE the panel, which stays open with what was written.
      await expect(accept.locator('[data-side-panel-error]')).toHaveText(
        ar('m12lRefKycCompanyNeedsOwner'),
      );
      await expect(accept.getByTestId('kyc-hold-reason-kyc-7')).toHaveValue(
        'قوائم العقوبات غير محمّلة، وراجعتُ الملف يدوياً',
      );
      refuseApproval = false;
      await submit.click();
      await expect.poll(() => sent.length).toBe(2);
      expect(sent[1]).toEqual({
        path: 'approve',
        body: expect.objectContaining({
          screeningHoldReason:
            'قوائم العقوبات غير محمّلة، وراجعتُ الملف يدوياً',
        }) as unknown,
      });
      await expectAbsentWithin(page.locator('main'), (m) =>
        m.getByTestId('kyc-hold-accept-panel'),
      );

      // ── refusing the file ──
      await page.getByTestId('kyc-reject-kyc-7').click();
      const reject = page.getByTestId('kyc-reject-panel');
      await expect(reject).toBeVisible();
      await reject.getByTestId('kyc-reject-submit').click();
      await expect(
        reject.getByTestId('kyc-reject-reason-kyc-7'),
      ).toHaveAttribute('aria-invalid', 'true');
      expect(sent).toHaveLength(2);
      await reject
        .getByTestId('kyc-reject-reason-kyc-7')
        .fill('صورة الهوية غير مقروءة');
      await reject.getByTestId('kyc-reject-submit').click();
      await expect.poll(() => sent.length).toBe(3);
      expect(sent[2]).toEqual({
        path: 'reject',
        body: { reason: 'صورة الهوية غير مقروءة' },
      });
      await expectInsideWindow(page, 'KYC queue');
    });

    test('item 8 — the queue’s introduction names the sanctions screening alone', async ({
      page,
    }) => {
      await mockAuth(page, ['kyc.approve', 'kyc.capture']);
      await mockQueue(page);
      await page.goto('/customers/kyc-queue');
      await expect(page.getByTestId('kyc-hold-kyc-7')).toBeVisible();
      const intro = page.getByText(ar('kycQueuePageIntro'));
      await expect(intro).toBeVisible();
      await expect(intro).toContainText('فحص العقوبات');
      await expect(intro).not.toContainText('غسل الأموال');
    });

    test('item 8 — the yearly risk-assessment alert is a line of the day home, with its act and its screen', async ({
      page,
    }) => {
      await mockAuth(page, ['aml.program.manage', 'aml.program.read']);
      await page.route(`${API}/home`, (route) =>
        route.fulfill({
          status: 200,
          json: {
            work: [
              {
                kind: 'aml_assessment_due',
                count: 1,
                href: '/aml-program',
                severity: 'warning',
              },
            ],
            figures: [],
            create: [],
            bookWide: [],
          },
        }),
      );
      await page.goto('/');
      const work = page.locator('[data-home-work]');
      await expect(work).toContainText(ar('m12lHomeWorkAmlAssessmentDue'));
      await expect(work).toContainText(ar('m12lHomeActAmlAssessmentDue'));
      await expect(
        work.locator('a[href="/aml-program"]').first(),
      ).toBeVisible();
      await expect(work).not.toContainText('aml_assessment_due');
      await expectInsideWindow(page, 'day home');
    });

    test('item 8 — the warnings tab shows the written reason, says when none was written, and links an amendment and a refund to the file they are read in', async ({
      page,
    }) => {
      await mockAuth(page, ['sanctions.screen']);
      await page.route(COVERAGE, (route) =>
        route.fulfill({
          status: 200,
          json: {
            items: [],
            total: 0,
            page: 0,
            pageSize: 25,
            summary: { customers: 0, unscreened: 0, unscreenedNoReason: 0 },
          },
        }),
      );
      const WHY = 'تجديد وثيقة سارية لعميل قديم';
      await page.route(WARNINGS, (route) =>
        route.fulfill({
          status: 200,
          json: {
            items: [
              warning({ id: 'warn-1', reason: WHY }),
              warning({
                id: 'warn-2',
                operation: 'POLICY_MATERIAL_CHANGE',
                entityType: 'Endorsement',
                entityId: 'end-1',
                opportunityId: 'opp-9',
              }),
              warning({
                id: 'warn-3',
                operation: 'PAYMENT_OUT',
                entityType: 'Refund',
                entityId: 'ref-1',
                opportunityId: 'opp-9',
              }),
              warning({
                id: 'warn-4',
                operation: 'PAYMENT_OUT',
                entityType: 'Refund',
                entityId: 'ref-gone',
                opportunityId: null,
              }),
            ],
            total: 4,
            page: 0,
            pageSize: 25,
          },
        }),
      );
      await page.goto('/screening-coverage');
      await page.locator('[role="tab"][data-tab="warnings"]').click();

      const first = page.locator('[data-operation-warning="warn-1"]');
      await expect(first.locator('[data-warning-reason]')).toHaveText(
        ar('m12lWarnReason', { السبب: WHY }),
      );
      await expect(first.locator('[data-warning-record]')).toHaveAttribute(
        'href',
        '/policies/pol-1',
      );
      const amendment = page.locator('[data-operation-warning="warn-2"]');
      await expect(amendment.locator('[data-warning-reason]')).toHaveText(
        ar('m12lWarnNoReason'),
      );
      await expect(amendment.locator('[data-warning-record]')).toHaveAttribute(
        'href',
        '/opportunities/opp-9?pane=endorsements',
      );
      await expect(
        page.locator('[data-operation-warning="warn-3"] [data-warning-record]'),
      ).toHaveAttribute('href', '/opportunities/opp-9?pane=endorsements');
      // A record that no longer resolves is offered no link — never a dead one.
      await expectAbsentWithin(
        page.locator('[data-operation-warning="warn-4"]'),
        (w) => w.locator('[data-warning-record]'),
      );
      await expectInsideWindow(page, 'coverage, warnings');
    });

    test('item 9 — a refused file shows who refused it, when and why; the responsible employee re-sends, and a new file is opened and sent', async ({
      page,
    }) => {
      const refused = {
        ...KYC_RECORD,
        status: 'REJECTED',
        rejectedByUserId: 'user-9',
        rejectedByName: 'هالة النمر',
        rejectedAt: '2026-12-20T09:00:00.000Z',
        rejectionReason: 'صورة الهوية غير مقروءة',
      } as unknown as KycQueueRecord;
      await mockAuth(page, FILE_CODES);
      await mockCustomerFile(page, { files: [refused] });
      const calls: string[] = [];
      await page.route(`${API}/customers/cust-1/kyc`, (route) => {
        calls.push('open');
        return route.fulfill({
          status: 201,
          json: { ...KYC_RECORD, id: 'kyc-2', status: 'DRAFT' },
        });
      });
      await page.route(`${API}/kyc-records/kyc-2/submit`, (route) => {
        calls.push('send');
        return route.fulfill({
          status: 201,
          json: { ...KYC_RECORD, id: 'kyc-2', status: 'SUBMITTED' },
        });
      });
      await page.goto('/customers/cust-1');

      const line = page.locator('[data-kyc-rejection="kyc-1"]');
      await expect(line.locator('[data-kyc-rejection-by]')).toHaveText(
        ar('m12lKycRejectedLine', {
          الاسم: 'هالة النمر',
          التاريخ: formatDate('2026-12-20T09:00:00.000Z', 'AR'),
        }),
      );
      await expect(line.locator('[data-kyc-rejection-reason]')).toHaveText(
        ar('m12lKycRejectedReason', { السبب: 'صورة الهوية غير مقروءة' }),
      );
      await expect(page.locator('[data-kyc-resend]')).toContainText(
        ar('m12lKycResendHint'),
      );
      const resend = page.getByTestId('kyc-resend');
      await expect(resend).toHaveText(ar('m12lKycResend'));
      await resend.click();
      await expect.poll(() => calls).toEqual(['open', 'send']);
      await expectInsideWindow(page, 'customer file, refused');
    });

    test('item 9 — somebody who is not the responsible employee reads the refusal and is offered no re-send', async ({
      page,
    }) => {
      const refused = {
        ...KYC_RECORD,
        status: 'REJECTED',
        rejectedByUserId: null,
        rejectedByName: null,
        rejectedAt: null,
        rejectionReason: null,
      } as unknown as KycQueueRecord;
      await mockAuth(page, FILE_CODES);
      await mockCustomerFile(page, {
        customer: { ownerUserId: 'user-2' },
        files: [refused],
      });
      await page.goto('/customers/cust-1');
      // A refusal from before the columns existed says what is not on record, and invents nothing.
      const line = page.locator('[data-kyc-rejection="kyc-1"]');
      await expect(line.locator('[data-kyc-rejection-by]')).toHaveText(
        ar('m12lKycRejectedLineNothing'),
      );
      await expect(line.locator('[data-kyc-rejection-reason]')).toHaveText(
        ar('m12lKycRejectedNoReason'),
      );
      await expect(page.locator('[data-kyc-resend-not-yours]')).toHaveText(
        ar('m12lKycResendOnlyResponsible'),
      );
      await expectAbsentWithin(page.locator('[data-kyc-stage]'), (s) =>
        s.getByTestId('kyc-resend'),
      );
    });

    test('item 10 — a company with no registered owner says the file cannot be approved, takes the written reason in a panel, and then shows it with who wrote it', async ({
      page,
    }) => {
      await mockAuth(page, FILE_CODES);
      const file = await mockCustomerFile(page, {
        customer: {
          customerType: 'CORPORATE',
          legalName: 'شركة البتراء للنقل',
        },
      });
      const sent: unknown[] = [];
      let refuse = true;
      const WHY = 'الشركة مملوكة للدولة بالكامل ولا مالك طبيعياً لها';
      await page.route(
        `${API}/customers/cust-1/no-beneficial-owner-reason`,
        (route) => {
          sent.push(route.request().postDataJSON());
          if (refuse) {
            return route.fulfill({
              status: 422,
              json: {
                code: 'CUSTOMER_HAS_A_BENEFICIAL_OWNER',
                message: 'has an owner',
              },
            });
          }
          file.setCustomer({
            noBeneficialOwner: {
              reason: WHY,
              recordedBy: 'لينا حداد',
              recordedAt: '2026-12-27T09:00:00.000Z',
            },
          });
          return route.fulfill({ status: 201, json: {} });
        },
      );
      await page.goto('/customers/cust-1');

      const card = page.getByTestId('no-owner-reason');
      await expect(card.locator('[data-no-owner-needed]')).toHaveText(
        ar('m12lNoOwnerNeeded'),
      );
      await card.getByTestId('no-owner-reason-open').click();
      const panel = page.getByTestId('no-owner-reason-panel');
      await expect(panel).toBeVisible();
      const save = panel.getByTestId('no-owner-reason-save');
      await expect(save).toBeEnabled();
      await save.click();
      await expect(panel.getByTestId('no-owner-reason-box')).toHaveAttribute(
        'aria-invalid',
        'true',
      );
      expect(sent).toEqual([]);

      await panel.getByTestId('no-owner-reason-box').fill(WHY);
      await save.click();
      await expect(panel.locator('[data-side-panel-error]')).toHaveText(
        ar('m12lRefCustomerHasOwner'),
      );
      await expect(panel.getByTestId('no-owner-reason-box')).toHaveValue(WHY);

      refuse = false;
      await save.click();
      await expect.poll(() => sent.length).toBe(2);
      expect(sent[1]).toEqual({ reason: WHY });
      await expect(card.locator('[data-no-owner-reason-on-record]')).toHaveText(
        ar('m12lNoOwnerReasonOnRecord', { السبب: WHY }),
      );
      await expect(card.locator('[data-no-owner-reason-by]')).toHaveText(
        ar('m12lNoOwnerReasonBy', {
          الاسم: 'لينا حداد',
          التاريخ: formatDate('2026-12-27T09:00:00.000Z', 'AR'),
        }),
      );
      await expectAbsentWithin(card, (c) =>
        c.locator('[data-no-owner-needed]'),
      );
      await expectInsideWindow(page, 'customer file, no owner');
    });

    test('item 10 — a reader without the owners’ code reads what is needed and is offered no act; an individual is not asked at all', async ({
      page,
    }) => {
      await mockAuth(
        page,
        FILE_CODES.filter((code) => code !== 'ubo.record'),
      );
      await mockCustomerFile(page, {
        customer: {
          customerType: 'CORPORATE',
          legalName: 'شركة البتراء للنقل',
        },
      });
      await page.goto('/customers/cust-1');
      const card = page.getByTestId('no-owner-reason');
      await expect(card.locator('[data-no-owner-needed]')).toBeVisible();
      await expectAbsentWithin(card, (c) =>
        c.getByTestId('no-owner-reason-open'),
      );

      await page.unroute(`${API}/customers/cust-1`);
      await page.route(`${API}/customers/cust-1`, (route) =>
        route.fulfill({ status: 200, json: CUSTOMER }),
      );
      await page.goto('/customers/cust-1');
      await expect(page.locator('[data-kyc-stage]')).toBeVisible();
      await expectAbsentWithin(page.locator('main'), (m) =>
        m.getByTestId('no-owner-reason'),
      );
    });

    test('item 11 — an owner who holds a public position is marked with the instructions’ own word', async ({
      page,
    }) => {
      await mockAuth(page, FILE_CODES);
      await mockCustomerFile(page, {
        customer: {
          customerType: 'CORPORATE',
          legalName: 'شركة البتراء للنقل',
        },
        ubos: [
          {
            id: 'ubo-1',
            customerId: 'cust-1',
            fullName: 'سليم الخطيب',
            ownershipPercent: '60',
            isAuthorizedSignatory: false,
            isPep: true,
            nationality: 'JO',
            address: null,
            nationalId: null,
            passportNumber: null,
            dateOfBirth: null,
            createdAt: '2026-09-01T00:00:00.000Z',
          },
        ],
      });
      await page.goto('/customers/cust-1');
      expect(ar('customerUboPep')).toContain('ممثل للمخاطر');
      const owner = page
        .getByText('سليم الخطيب')
        .locator('xpath=ancestor::div[1]');
      await expect(owner).toContainText(ar('customerUboPep'));
      await expect(owner).not.toContainText('معرض للمخاطر');
    });
  });
}
