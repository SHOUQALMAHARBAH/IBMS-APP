import { openDropdown } from './support/pick';
import {
  expect,
  test,
  type Locator,
  type Page,
  type Route,
} from '@playwright/test';
import {
  expectAbsentWithin,
  shellPiecesOutsideWindow,
} from './support/anchored';
import type {
  CoveragePage,
  CoverageRow,
  FileScreeningResult,
  ListAgeFinding,
  ListAgeView,
  NationalImport,
  NationalImportPreview,
  OperationWarning,
  PepDeclaration,
  PepDeclarations,
  RiskReviews,
} from '../lib/module15/module15-api';
import { listAgeSentences } from '../lib/module15/wording';
import { translate, type TranslationKey } from '../lib/i18n/translations';
import { permissionNameAr } from '../lib/admin/permission-names';

/*
 * MODULE 15 PARTS 0–2 — THE STATES GATE FOR TWO NEW SCREENS AND ONE NEW PANE.
 *
 *     /screening-coverage          four tabs (three filters and the warnings)
 *     /watchlist-national          the imports and the ages
 *     /customers/:id?pane=kyc      screening results · the customer's answer · the risk rating
 *
 * Each is driven through loading, empty WITH ITS NEXT STEP, an error in plain Arabic and a
 * refusal WITH ITS REASON, through a name of two hundred characters and a book of two hundred
 * rows, and through each panel's save and its refusal — at 1440 and at 390. Every expected
 * sentence is SLICED from the dictionary.
 *
 * ⚠️ PERMISSIONS ARE NAMED HERE, NOT TAKEN FROM A ROLE. The role fixture is generated from a
 * seeded database, and this module's codes are held by no seeded role in a real office — a
 * reader is described by the codes he holds, which is also what each screen asks.
 *
 * ⚠️ FIXTURES ONLY. Everything below is answered by `page.route`; what it proves is what the
 * screen does with an answer, never that the api gives that answer.
 */

const WIDTHS = [1440, 390] as const;
const API = 'http://localhost:4000';

const ar = (key: TranslationKey, params?: Record<string, string | number>) =>
  translate('AR', key, params);
const t = (key: TranslationKey, params?: Record<string, string | number>) =>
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

function heldRoute(answer: (route: Route) => Promise<void>) {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  return {
    handler: async (route: Route) => {
      await gate;
      await answer(route);
    },
    release,
  };
}

async function expectInsideWindow(page: Page, what: string) {
  expect(
    await shellPiecesOutsideWindow(page),
    `${what}: a piece of the shell is outside the window`,
  ).toEqual([]);
  const m = await page.evaluate(() => {
    const col = document.querySelector('[data-app-content]');
    return {
      doc: document.documentElement.scrollWidth,
      inner: window.innerWidth,
      column: col ? col.scrollWidth - col.clientWidth : null,
    };
  });
  expect(m.doc, `${what}: the DOCUMENT scrolls sideways`).toBeLessThanOrEqual(
    m.inner + 1,
  );
  expect(m.column, `${what}: no [data-app-content]`).not.toBeNull();
  expect(
    m.column,
    `${what}: the CONTENT COLUMN scrolls sideways`,
  ).toBeLessThanOrEqual(1);
}

async function expectPlainArabic(target: Locator) {
  const text = (await target.innerText()).trim();
  expect(text, 'the sentence is empty').not.toBe('');
  expect(text, 'no Arabic in the sentence').toMatch(/[\u0600-\u06FF]/);
  expect(text, 'a Latin word reached the reader').not.toMatch(/[A-Za-z]{2,}/);
}

const pad = (n: number) => String(n).padStart(2, '0');
function dayFromToday(offset: number): string {
  const now = new Date();
  const d = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() + offset,
    ),
  );
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

// ── made-up rows ────────────────────────────────────────────────────────────────────────────

const LONG_NAME =
  'شركة الاسم الطويل جداً للتجارة والمقاولات والاستيراد والتصدير '
    .repeat(4)
    .trim();

const OLD_LIST: ListAgeFinding = {
  source: 'OFAC_SDN',
  version: 'ofac-2026-09-01',
  asOf: '2026-09-01',
  ageDays: 117,
  limit: { unit: 'DAYS', value: 7 },
  state: 'OLDER',
};
const MISSING_LIST: ListAgeFinding = {
  source: 'JO_NATIONAL',
  version: null,
  asOf: null,
  ageDays: null,
  limit: { unit: 'MONTHS', value: 6 },
  state: 'NOT_LOADED',
};
const FRESH_LIST: ListAgeFinding = {
  source: 'UN_CONSOLIDATED',
  version: 'un-2026-12-26',
  asOf: '2026-12-26',
  ageDays: 1,
  limit: { unit: 'DAYS', value: 7 },
  state: 'WITHIN',
};

function unscreened(n: number, name = `عميل تجريبي ${n}`): CoverageRow {
  return {
    customer: { id: `cust-${n}`, name, type: 'INDIVIDUAL' },
    kycRecordId: `kyc-${n}`,
    kycStatus: 'SUBMITTED',
    screened: false,
    attemptedWithoutAList: false,
    lastScreenedAt: null,
    datasetVersion: null,
    listAge: null,
    reason: null,
  };
}

function screened(n: number): CoverageRow {
  return {
    ...unscreened(n),
    kycStatus: 'APPROVED',
    screened: true,
    lastScreenedAt: '2026-12-20T09:00:00.000Z',
    datasetVersion: 'ofac-2026-09-01+un-2026-12-19',
    listAge: [OLD_LIST, FRESH_LIST],
  };
}

interface CoverageAsked {
  filter: string;
  search: string;
  page: number;
  pageSize: number;
}

function coverageAsked(url: string): CoverageAsked {
  const q = new URL(url).searchParams;
  return {
    filter: q.get('filter') ?? '',
    search: q.get('search') ?? '',
    page: Number(q.get('page') ?? '0'),
    pageSize: Number(q.get('pageSize') ?? '25'),
  };
}

/** The fixture answers the way the api does: the filter, the name searched, one page from zero. */
function coveragePage(book: CoverageRow[], url: string): CoveragePage {
  const asked = coverageAsked(url);
  const left = book.filter((r) => !r.screened);
  const pool =
    asked.filter === 'all'
      ? book
      : asked.filter === 'no-reason'
        ? left.filter((r) => r.reason === null)
        : left;
  const matched = asked.search
    ? pool.filter((r) => r.customer.name.includes(asked.search))
    : pool;
  const start = asked.page * asked.pageSize;
  return {
    items: matched.slice(start, start + asked.pageSize),
    total: matched.length,
    page: asked.page,
    pageSize: asked.pageSize,
    summary: {
      customers: book.length,
      unscreened: left.length,
      unscreenedNoReason: left.filter((r) => r.reason === null).length,
    },
  };
}

const COVERAGE = new RegExp(`^${API}/screening-coverage\\?`);
const WARNINGS = new RegExp(`^${API}/screening-coverage/operation-warnings\\?`);

function warning(n: number): OperationWarning {
  return {
    id: `warn-${n}`,
    customer: { id: `cust-${n}`, name: `عميل تجريبي ${n}` },
    operation: 'POLICY_ISSUANCE',
    entityType: 'Policy',
    entityId: `pol-${n}`,
    conditions: ['NO_SCREENING_RESULT', 'LIST_OLDER_THAN_OFFICE_ALLOWS'],
    recordedBy: 'لينا حداد',
    recordedAt: '2026-12-21T10:00:00.000Z',
  };
}

function nationalImport(part: Partial<NationalImport> = {}): NationalImport {
  return {
    id: 'imp-1',
    version: 'jo-2026-12-01',
    status: 'VALIDATED',
    issuedOn: '2026-12-01',
    fileName: 'القائمة الوطنية كانون الأول.csv',
    fileSha256: 'ab'.repeat(32),
    recordCount: 3,
    addedCount: null,
    importedBy: 'لينا حداد',
    importedAt: '2026-12-02T08:00:00.000Z',
    publishedBy: null,
    publishedAt: null,
    supersededAt: null,
    rejectedAt: null,
    rejectionReason: null,
    ...part,
  };
}

function preview(row: NationalImport): NationalImportPreview {
  return {
    import: row,
    sample: [
      { reference: 'JO/2026/001', name: 'اسم مدرج أول', note: 'قرار رقم ١' },
      { reference: null, name: LONG_NAME, note: null },
    ],
  };
}

const AGE_VIEW: ListAgeView = {
  limits: { daysAutomatic: 7, monthsNational: 6 },
  lists: [OLD_LIST, FRESH_LIST, MISSING_LIST],
};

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
  status: 'ACTIVE',
  classification: 'CONFIDENTIAL',
  ownerUserId: 'user-1',
  createdAt: '2026-08-26T00:00:00.000Z',
  updatedAt: '2026-08-26T00:00:00.000Z',
  nationalId: null,
  contactPhone: '***-7890',
  contactEmail: '***@example.test',
};

const KYC_RECORD = {
  id: 'kyc-1',
  customerId: 'cust-1',
  status: 'APPROVED',
  riskRating: 'STANDARD',
  createdAt: '2026-09-01T00:00:00.000Z',
  updatedAt: '2026-09-02T00:00:00.000Z',
  customer: { legalName: 'سامر العلي', customerType: 'INDIVIDUAL' },
};

function result(part: Partial<FileScreeningResult>): FileScreeningResult {
  return {
    id: 'res-1',
    screeningType: 'SANCTIONS',
    result: 'CLEAR',
    attemptOutcome: 'COMPLETED',
    screenedAt: '2026-12-20T09:00:00.000Z',
    datasetVersion: 'ofac-2026-09-01+un-2026-12-19',
    recordedWithoutACheck: false,
    listAgeFindings: [],
    trigger: 'PERSON_ASKED',
    ...part,
  } as FileScreeningResult;
}

const PEP_YES: PepDeclaration = {
  id: 'pep-2',
  answer: 'YES',
  isSelf: false,
  isFirstDegreeRelative: true,
  isCloseAssociate: false,
  inJordan: true,
  abroad: false,
  inInternationalOrganization: false,
  current: false,
  position: 'وزير سابق',
  answeredOn: '2026-12-10',
  recordedBy: 'لينا حداد',
  recordedAt: '2026-12-10T08:00:00.000Z',
};
const PEP_NO: PepDeclaration = {
  ...PEP_YES,
  id: 'pep-1',
  answer: 'NO',
  isFirstDegreeRelative: false,
  inJordan: false,
  current: null,
  position: null,
  answeredOn: '2026-06-01',
  recordedAt: '2026-06-01T08:00:00.000Z',
};

const RISK: RiskReviews = {
  kycRecordId: 'kyc-1',
  customerId: 'cust-1',
  level: 'HIGH',
  lastReview: {
    id: 'rev-2',
    level: 'HIGH',
    trigger: 'PERIODIC',
    reason: 'مراجعة سنوية بعد تغيّر نشاط العميل',
    reviewedBy: 'لينا حداد',
    reviewedAt: '2026-06-01T08:00:00.000Z',
    nextReviewDueOn: '2026-12-01',
  },
  nextReviewDueOn: '2026-12-01',
  overdue: true,
  history: [
    {
      id: 'rev-2',
      level: 'HIGH',
      trigger: 'PERIODIC',
      reason: 'مراجعة سنوية بعد تغيّر نشاط العميل',
      reviewedBy: 'لينا حداد',
      reviewedAt: '2026-06-01T08:00:00.000Z',
      nextReviewDueOn: '2026-12-01',
    },
    {
      id: 'rev-1',
      level: 'STANDARD',
      trigger: 'AUTOMATIC_SCREENING',
      reason: null,
      reviewedBy: null,
      reviewedAt: '2026-01-05T08:00:00.000Z',
      nextReviewDueOn: null,
    },
    {
      id: 'rev-0',
      level: 'STANDARD',
      trigger: 'BEFORE_MODULE_15',
      reason: null,
      reviewedBy: null,
      reviewedAt: '2025-11-05T08:00:00.000Z',
      nextReviewDueOn: null,
    },
  ],
} as RiskReviews;

const ALL_FILE_CODES = [
  'customer.read',
  'customer.360-view.read',
  'kyc.capture',
  'screening.run',
  'customer.pep.declare',
  'risk-rating.review',
];

/** The customer file's own reads, then the three this pane makes. */
async function mockCustomerFile(
  page: Page,
  part: {
    kyc?: typeof KYC_RECORD | null;
    results?: FileScreeningResult[];
    pep?: PepDeclarations;
    risk?: RiskReviews;
  } = {},
) {
  const kyc = part.kyc === undefined ? KYC_RECORD : part.kyc;
  await page.route(`${API}/customers/cust-1`, (route) =>
    route.fulfill({ status: 200, json: CUSTOMER }),
  );
  await page.route(`${API}/customers/cust-1/ubos`, (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route(`${API}/customers/cust-1/documents`, (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route(`${API}/kyc-records?**`, (route) =>
    route.fulfill({
      status: 200,
      json: {
        items: kyc ? [kyc] : [],
        total: kyc ? 1 : 0,
        page: 0,
        pageSize: 25,
      },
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
      json: part.pep ?? { customerId: 'cust-1', current: null, history: [] },
    }),
  );
  await page.route(`${API}/risk-rating-reviews?**`, (route) =>
    route.fulfill({ status: 200, json: part.risk ?? RISK }),
  );
}

for (const width of WIDTHS) {
  test.describe(`module 15 screens at ${width}`, () => {
    test.use({ viewport: { width, height: width === 390 ? 844 : 900 } });

    // ── /screening-coverage ───────────────────────────────────────────────────────────────

    test('coverage — loading says so, then the rows and the three counts', async ({
      page,
    }) => {
      await mockAuth(page, ['sanctions.screen']);
      const book = [unscreened(1), screened(2)];
      const held = heldRoute((route) =>
        route.fulfill({
          status: 200,
          json: coveragePage(book, route.request().url()),
        }),
      );
      await page.route(COVERAGE, held.handler);
      await page.goto('/screening-coverage');
      const screen = page.locator('main');
      await expect(
        screen
          .locator('[role="status"]')
          .filter({ hasText: ar('commonLoading') }),
      ).toBeVisible();
      await expectAbsentWithin(screen, (s) =>
        s.getByTestId('screening-coverage-list'),
      );
      await expectAbsentWithin(screen, (s) =>
        s.getByTestId('screening-coverage-empty'),
      );
      await expectInsideWindow(page, 'coverage, loading');
      held.release();
      await expect(page.locator('[data-coverage-row="cust-1"]')).toBeVisible();
      await expect(page.getByTestId('screening-coverage-summary')).toHaveText(
        ar('m15CovSummary', { العملاء: 2, المتروكون: 1, بلاسبب: 1 }),
      );
      await expect(
        page.locator('[role="tab"][data-tab="unscreened"]'),
      ).toHaveAttribute('data-tab-count', '1');
      await expect(
        page.locator('[role="tab"][data-tab="all"]'),
      ).toHaveAttribute('data-tab-count', '2');
    });

    test('coverage — each empty tab says what belongs there and what to do next', async ({
      page,
    }) => {
      await mockAuth(page, ['sanctions.screen']);
      await page.route(COVERAGE, (route) =>
        route.fulfill({
          status: 200,
          json: coveragePage([], route.request().url()),
        }),
      );
      await page.route(WARNINGS, (route) =>
        route.fulfill({
          status: 200,
          json: { items: [], total: 0, page: 0, pageSize: 25 },
        }),
      );
      await page.goto('/screening-coverage');
      const empty = page.getByTestId('screening-coverage-empty');
      for (const [tab, title, next] of [
        ['unscreened', 'm15CovUnscreenedEmpty', 'm15CovUnscreenedEmptyNext'],
        ['no-reason', 'm15CovNoReasonEmpty', 'm15CovNoReasonEmptyNext'],
        ['all', 'm15CovAllEmpty', 'm15CovAllEmptyNext'],
      ] as const) {
        await page.locator(`[role="tab"][data-tab="${tab}"]`).click();
        await expect(empty).toContainText(ar(title));
        await expect(empty).toContainText(ar(next));
      }
      await page.locator('[role="tab"][data-tab="warnings"]').click();
      const none = page.getByTestId('operation-warnings-empty');
      await expect(none).toContainText(ar('m15WarnEmpty'));
      await expect(none).toContainText(ar('m15WarnEmptyNext'));
      await expectInsideWindow(page, 'coverage, empty');
    });

    test('coverage — a failed read says so in Arabic, and a reader without the code is told which', async ({
      page,
    }) => {
      await mockAuth(page, ['sanctions.screen']);
      await page.route(COVERAGE, (route) =>
        route.fulfill({
          status: 500,
          json: { message: 'Internal server error' },
        }),
      );
      await page.goto('/screening-coverage');
      await expectPlainArabic(page.getByTestId('screening-coverage-error'));
      await expectAbsentWithin(page.locator('main'), (m) =>
        m.getByTestId('screening-coverage-list'),
      );

      await mockAuth(page, ['customer.read']);
      await page.goto('/screening-coverage');
      const refused = page.getByTestId('screening-coverage-refused');
      await expect(refused).toContainText(permissionNameAr('sanctions.screen'));
      await expectAbsentWithin(page.locator('main'), (m) =>
        m.getByTestId('screening-coverage-search'),
      );
      await expectInsideWindow(page, 'coverage, refused');
    });

    test('coverage — two hundred rows are paged and searched by the server, and a long name wraps', async ({
      page,
    }) => {
      await mockAuth(page, ['sanctions.screen']);
      const book = Array.from({ length: 200 }, (_, i) =>
        i === 0 ? unscreened(1, LONG_NAME) : unscreened(i + 1),
      );
      const requests: CoverageAsked[] = [];
      let largest = 0;
      await page.route(COVERAGE, (route) => {
        const url = route.request().url();
        requests.push(coverageAsked(url));
        const body = coveragePage(book, url);
        largest = Math.max(largest, body.items.length);
        return route.fulfill({ status: 200, json: body });
      });
      await page.goto('/screening-coverage');
      const list = page.getByTestId('screening-coverage-list');
      await expect(page.locator('[data-coverage-row="cust-25"]')).toBeVisible();
      await expect(page.locator('[data-coverage-row="cust-1"]')).toContainText(
        LONG_NAME,
      );
      await expectAbsentWithin(list, (l) =>
        l.locator('[data-coverage-row="cust-26"]'),
      );
      await expectInsideWindow(page, 'coverage, 200 rows and a long name');

      const pager = page
        .getByTestId('screening-coverage-body')
        .getByRole('navigation', { name: ar('pagingAria') });
      await expect(pager).toContainText(
        ar('pagingRange', { from: 1, to: 25, total: 200 }),
      );
      await pager.getByRole('button', { name: ar('pagingNext') }).click();
      await expect(page.locator('[data-coverage-row="cust-26"]')).toBeVisible();
      // Pages are counted from ZERO: the second page is asked for as 1.
      expect(requests.at(-1)).toMatchObject({
        filter: 'unscreened',
        page: 1,
        pageSize: 25,
      });

      // The box is `type="search"`: its role is `searchbox`, so it is named by its own hook.
      await page.getByTestId('screening-coverage-search-box').fill('تجريبي 19');
      await page.getByTestId('screening-coverage-search-submit').click();
      await expect(
        page.locator('[data-coverage-row="cust-190"]'),
      ).toBeVisible();
      expect(requests.at(-1)).toMatchObject({ page: 0, search: 'تجريبي 19' });

      await page
        .getByTestId('screening-coverage-search-box')
        .fill('لا أحد بهذا الاسم');
      await page.getByTestId('screening-coverage-search-submit').click();
      await expect(page.getByTestId('screening-coverage-no-match')).toHaveText(
        ar('commonNoMatches'),
      );
      expect(
        largest,
        'more than one page reached the browser',
      ).toBeLessThanOrEqual(25);
    });

    test('coverage — a screened row carries its date, its list generation and the list that was too old', async ({
      page,
    }) => {
      await mockAuth(page, ['sanctions.screen']);
      await page.route(COVERAGE, (route) =>
        route.fulfill({
          status: 200,
          json: coveragePage([screened(2)], route.request().url()),
        }),
      );
      await page.goto('/screening-coverage');
      await page.locator('[role="tab"][data-tab="all"]').click();
      const row = page.locator('[data-coverage-row="cust-2"]');
      await expect(row).toHaveAttribute('data-screened', 'yes');
      await expect(row).toContainText('ofac-2026-09-01+un-2026-12-19');
      const [older] = listAgeSentences(t, [OLD_LIST, FRESH_LIST]);
      await expect(row.locator('[data-list-age="OLDER"]')).toHaveText(
        older.text,
      );
      // A list inside the office's limit earns no sentence.
      await expectAbsentWithin(row, (r) =>
        r.locator('[data-list-age="WITHIN"]'),
      );
      // A screened customer needs no reason, so the act is not offered on his row.
      await expectAbsentWithin(row, (r) =>
        r.getByTestId('coverage-reason-cust-2'),
      );
    });

    test('coverage — the reason is saved from the panel, a short one is refused by the box, and a refusal from the server is said inside the panel', async ({
      page,
    }) => {
      await mockAuth(page, ['sanctions.screen']);
      const book = [unscreened(1)];
      await page.route(COVERAGE, (route) =>
        route.fulfill({
          status: 200,
          json: coveragePage(book, route.request().url()),
        }),
      );
      const sent: unknown[] = [];
      let refuse = true;
      await page.route(`${API}/screening-coverage/cust-1/reason`, (route) => {
        sent.push(route.request().postDataJSON());
        if (refuse) {
          return route.fulfill({
            status: 422,
            json: {
              code: 'SCREENING_COVERAGE_CUSTOMER_HAS_NO_FILE',
              message: 'customer has no KYC file',
            },
          });
        }
        book[0] = {
          ...book[0],
          reason: {
            text: 'العميل خارج البلاد ولم تُستكمل وثائقه',
            recordedBy: 'لينا حداد',
            recordedAt: '2026-12-27T08:00:00.000Z',
          },
        };
        return route.fulfill({ status: 201, json: book[0] });
      });
      await page.goto('/screening-coverage');
      // No screening code: «افحص الآن» is not drawn for this reader.
      await expectAbsentWithin(
        page.locator('[data-coverage-row="cust-1"]'),
        (r) => r.getByTestId('coverage-screen-cust-1'),
      );
      await page.getByTestId('coverage-reason-cust-1').click();
      const panel = page.getByTestId('coverage-reason-panel');
      const box = panel.getByTestId('coverage-reason-box');

      // The button works and the BOX refuses: nothing is sent for a reason under ten characters.
      await box.pressSequentially('قصير');
      await panel.getByTestId('coverage-reason-save').click();
      await expect(box).toHaveAttribute('aria-invalid', 'true');
      expect(sent).toHaveLength(0);

      await box.fill('العميل خارج البلاد ولم تُستكمل وثائقه');
      await panel.getByTestId('coverage-reason-save').click();
      await expect(panel.locator('[data-side-panel-error]')).toHaveText(
        ar('drScreeningCoverageNoFile'),
      );
      await expect(panel).toBeVisible();

      refuse = false;
      await panel.getByTestId('coverage-reason-save').click();
      await expect(page.getByTestId('screening-coverage-message')).toHaveText(
        ar('m15Saved'),
      );
      await expect(panel).toBeHidden();
      expect(sent.at(-1)).toEqual({
        reason: 'العميل خارج البلاد ولم تُستكمل وثائقه',
      });
      await expect(
        page.locator('[data-coverage-row="cust-1"] [data-coverage-reason]'),
      ).toContainText('العميل خارج البلاد ولم تُستكمل وثائقه');
    });

    test('coverage — «افحص الآن» is drawn for the screening code, runs, and says so', async ({
      page,
    }) => {
      await mockAuth(page, ['sanctions.screen', 'screening.run']);
      const book = [unscreened(1)];
      await page.route(COVERAGE, (route) =>
        route.fulfill({
          status: 200,
          json: coveragePage(book, route.request().url()),
        }),
      );
      let ran = 0;
      await page.route(`${API}/screening-coverage/cust-1/screen`, (route) => {
        ran += 1;
        book[0] = screened(1);
        return route.fulfill({ status: 201, json: book[0] });
      });
      await page.goto('/screening-coverage');
      await page.getByTestId('coverage-screen-cust-1').click();
      await expect(page.getByTestId('screening-coverage-message')).toHaveText(
        ar('m15CovScreenedNow'),
      );
      expect(ran).toBe(1);
      // He is screened now, so he leaves the list of those who are not.
      await expect(page.getByTestId('screening-coverage-empty')).toBeVisible();
    });

    test('coverage — the warnings tab words the operation and each condition in Arabic', async ({
      page,
    }) => {
      await mockAuth(page, ['sanctions.screen']);
      await page.route(COVERAGE, (route) =>
        route.fulfill({
          status: 200,
          json: coveragePage([], route.request().url()),
        }),
      );
      const rows = Array.from({ length: 30 }, (_, i) => warning(i + 1));
      const pages: number[] = [];
      await page.route(WARNINGS, (route) => {
        const q = new URL(route.request().url()).searchParams;
        const p = Number(q.get('page'));
        pages.push(p);
        return route.fulfill({
          status: 200,
          json: {
            items: rows.slice(p * 25, p * 25 + 25),
            total: rows.length,
            page: p,
            pageSize: 25,
          },
        });
      });
      await page.goto('/screening-coverage');
      await page.locator('[role="tab"][data-tab="warnings"]').click();
      const first = page.locator('[data-operation-warning="warn-1"]');
      await expect(first).toContainText(ar('m15OpPolicyIssuance'));
      await expect(
        first.locator('[data-warning-condition="NO_SCREENING_RESULT"]'),
      ).toBeVisible();
      await expectPlainArabic(first);
      await expect(first.locator('[data-warning-record]')).toHaveAttribute(
        'href',
        '/policies/pol-1',
      );
      const pager = page
        .getByTestId('screening-coverage-body')
        .getByRole('navigation', { name: ar('pagingAria') });
      await pager.getByRole('button', { name: ar('pagingNext') }).click();
      await expect(
        page.locator('[data-operation-warning="warn-26"]'),
      ).toBeVisible();
      expect(pages.at(-1)).toBe(1);
      await expectInsideWindow(page, 'coverage, warnings');
    });

    // ── /watchlist-national ───────────────────────────────────────────────────────────────

    test('national list — loading, then empty with the next step for an importer and for a reader', async ({
      page,
    }) => {
      await mockAuth(page, ['watchlist.national.import']);
      const held = heldRoute((route) =>
        route.fulfill({ status: 200, json: { items: [], inForce: null } }),
      );
      await page.route(`${API}/watchlist-national/imports`, held.handler);
      await page.goto('/watchlist-national');
      const screen = page.locator('main');
      await expect(
        screen
          .locator('[role="status"]')
          .filter({ hasText: ar('commonLoading') }),
      ).toBeVisible();
      await expectAbsentWithin(screen, (s) =>
        s.getByTestId('national-imports-empty'),
      );
      held.release();
      const empty = page.getByTestId('national-imports-empty');
      await expect(empty).toContainText(ar('m15NatEmpty'));
      await expect(empty).toContainText(ar('m15NatEmptyNext'));
      await expect(page.getByTestId('national-import-new')).toHaveText(
        ar('m15NatNew'),
      );
      await expectInsideWindow(page, 'national list, empty');

      // A reader of screening reads the same list and is offered no control.
      await mockAuth(page, ['sanctions.screen']);
      await page.route(`${API}/watchlist-national/imports`, (route) =>
        route.fulfill({ status: 200, json: { items: [], inForce: null } }),
      );
      await page.goto('/watchlist-national');
      await expect(page.getByTestId('national-imports-empty')).toContainText(
        ar('m15NatEmptyNextReader'),
      );
      await expect(page.getByTestId('national-read-only')).toContainText(
        permissionNameAr('watchlist.national.import'),
      );
      await expectAbsentWithin(page.locator('main'), (m) =>
        m.getByTestId('national-import-new'),
      );
    });

    test('national list — a failed read says so in Arabic, and a reader with none of the three codes is told which', async ({
      page,
    }) => {
      await mockAuth(page, ['watchlist.national.import']);
      await page.route(`${API}/watchlist-national/imports`, (route) =>
        route.fulfill({
          status: 500,
          json: { message: 'Internal server error' },
        }),
      );
      await page.goto('/watchlist-national');
      await expectPlainArabic(page.getByTestId('watchlist-national-error'));

      await mockAuth(page, ['customer.read']);
      await page.goto('/watchlist-national');
      const refused = page.getByTestId('watchlist-national-refused');
      await expect(refused).toContainText(
        permissionNameAr('watchlist.national.import'),
      );
      await expectInsideWindow(page, 'national list, refused');
    });

    test('national list — a file is uploaded with its issue date, previewed, and published; a refusal stays in the panel', async ({
      page,
    }) => {
      await mockAuth(page, ['watchlist.national.import']);
      const imports: NationalImport[] = [];
      let uploads = 0;
      await page.route(`${API}/watchlist-national/imports`, (route) => {
        if (route.request().method() === 'GET') {
          return route.fulfill({
            status: 200,
            json: { items: imports, inForce: null },
          });
        }
        if (uploads === 0) {
          uploads += 1;
          return route.fulfill({
            status: 422,
            json: {
              code: 'NATIONAL_LIST_FILE_HAS_NO_NAMES',
              message: 'no names in file',
            },
          });
        }
        uploads += 1;
        imports.unshift(nationalImport());
        return route.fulfill({
          status: 201,
          json: {
            ...preview(imports[0]),
            read: {
              skippedEmpty: 1,
              skippedDuplicate: 2,
              hadHeader: true,
              truncated: false,
            },
          },
        });
      });
      await page.route(
        `${API}/watchlist-national/imports/imp-1/publish`,
        (route) => {
          imports[0] = nationalImport({
            status: 'PUBLISHED',
            addedCount: 3,
            publishedBy: 'لينا حداد',
            publishedAt: '2026-12-27T09:00:00.000Z',
          });
          return route.fulfill({ status: 201, json: preview(imports[0]) });
        },
      );

      await page.goto('/watchlist-national');
      await page.getByTestId('national-import-new').click();
      const panel = page.getByTestId('national-import-panel');
      // One file box, drawn by the product: the browser's own English is not on screen.
      await expect(
        panel.getByTestId('national-import-file-choose'),
      ).toBeVisible();
      await panel.getByTestId('national-import-file').setInputFiles({
        name: 'القائمة الوطنية.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from('الاسم,المرجع\nاسم مدرج أول,JO/2026/001\n', 'utf8'),
      });
      await panel
        .getByTestId('national-import-issued-on')
        .fill(dayFromToday(-20));
      await panel.getByTestId('national-import-upload').click();
      await expect(panel.locator('[data-side-panel-error]')).toHaveText(
        ar('drNationalListFileNoNames'),
      );

      await panel.getByTestId('national-import-upload').click();
      const previewPanel = page.getByTestId('national-preview-panel');
      await expect(
        previewPanel.getByTestId('national-preview-note'),
      ).toHaveText(ar('m15NatUploaded'));
      await expect(previewPanel.locator('[data-preview-count]')).toHaveText(
        ar('m15NatRows', { العدد: 3 }),
      );
      await expect(
        previewPanel.getByTestId('national-preview-sample'),
      ).toContainText(LONG_NAME);
      await expect(
        previewPanel.getByTestId('national-preview-read'),
      ).toContainText(ar('m15NatReadSkippedDuplicate', { العدد: 2 }));
      await expectInsideWindow(page, 'national list, preview');

      await previewPanel.getByTestId('national-publish').click();
      await expect(page.getByTestId('watchlist-national-message')).toHaveText(
        ar('m15NatPublished'),
      );
      await expect(previewPanel).toBeHidden();
      await expect(
        page.locator('[data-national-import="imp-1"]'),
      ).toHaveAttribute('data-import-status', 'PUBLISHED');
    });

    test('national list — a rejection needs its reason, and a reader of screening opens the preview with no act in it', async ({
      page,
    }) => {
      await mockAuth(page, ['watchlist.national.import']);
      const imports = [nationalImport()];
      await page.route(`${API}/watchlist-national/imports`, (route) =>
        route.fulfill({
          status: 200,
          json: { items: imports, inForce: MISSING_LIST },
        }),
      );
      await page.route(`${API}/watchlist-national/imports/imp-1`, (route) =>
        route.fulfill({ status: 200, json: preview(imports[0]) }),
      );
      const sent: unknown[] = [];
      await page.route(
        `${API}/watchlist-national/imports/imp-1/reject`,
        (route) => {
          sent.push(route.request().postDataJSON());
          imports[0] = nationalImport({
            status: 'REJECTED',
            rejectedAt: '2026-12-27T09:00:00.000Z',
            rejectionReason: 'الملف ليس نشرة هذا الشهر',
          });
          return route.fulfill({ status: 201, json: preview(imports[0]) });
        },
      );
      await page.goto('/watchlist-national');
      // The national list is not in force yet, and the screen says so before anything else.
      await expect(
        page.getByTestId('national-in-force').locator('[data-list-age-state]'),
      ).toHaveAttribute('data-list-age-state', 'NOT_LOADED');
      await page.getByTestId('national-preview-imp-1').click();
      const panel = page.getByTestId('national-preview-panel');
      const reason = panel.getByTestId('national-reject-reason');
      await panel.getByTestId('national-reject').click();
      await expect(reason).toHaveAttribute('aria-invalid', 'true');
      expect(sent).toHaveLength(0);
      await reason.fill('الملف ليس نشرة هذا الشهر');
      await panel.getByTestId('national-reject').click();
      await expect(page.getByTestId('watchlist-national-message')).toHaveText(
        ar('m15NatRejected'),
      );
      expect(sent).toEqual([{ reason: 'الملف ليس نشرة هذا الشهر' }]);
      await expect(
        page.locator('[data-national-import="imp-1"] [data-import-rejected]'),
      ).toContainText('الملف ليس نشرة هذا الشهر');

      await mockAuth(page, ['sanctions.screen']);
      imports[0] = nationalImport();
      await page.route(`${API}/watchlist-national/imports`, (route) =>
        route.fulfill({ status: 200, json: { items: imports, inForce: null } }),
      );
      await page.route(`${API}/watchlist-national/imports/imp-1`, (route) =>
        route.fulfill({ status: 200, json: preview(imports[0]) }),
      );
      await page.goto('/watchlist-national');
      await page.getByTestId('national-preview-imp-1').click();
      const readerPanel = page.getByTestId('national-preview-panel');
      await expect(
        readerPanel.getByTestId('national-preview-sample'),
      ).toBeVisible();
      await expectAbsentWithin(readerPanel, (p) =>
        p.getByTestId('national-publish'),
      );
      await expectAbsentWithin(readerPanel, (p) =>
        p.getByTestId('national-reject'),
      );
    });

    test('list ages — each list says its state, the two limits are edited by their code only, and a refusal stays in the panel', async ({
      page,
    }) => {
      await mockAuth(page, ['sanctions.screen', 'screening.list-age.manage']);
      await page.route(`${API}/watchlist-national/imports`, (route) =>
        route.fulfill({ status: 200, json: { items: [], inForce: null } }),
      );
      let view = AGE_VIEW;
      const sent: unknown[] = [];
      let refuse = true;
      await page.route(`${API}/screening-list-age`, (route) => {
        if (route.request().method() === 'GET') {
          return route.fulfill({ status: 200, json: view });
        }
        sent.push(route.request().postDataJSON());
        if (refuse) {
          return route.fulfill({
            status: 422,
            json: {
              code: 'SCREENING_LIST_AGE_NEEDS_AN_OFFICE',
              message: 'needs an office',
            },
          });
        }
        view = { ...view, limits: { daysAutomatic: 14, monthsNational: 3 } };
        return route.fulfill({ status: 200, json: view });
      });
      await page.goto('/watchlist-national');
      await page.locator('[role="tab"][data-tab="age"]').click();
      await expect(
        page.locator('[data-list-age-row="OFAC_SDN"]'),
      ).toHaveAttribute('data-list-age-state', 'OLDER');
      await expect(
        page.locator('[data-list-age-row="UN_CONSOLIDATED"]'),
      ).toHaveAttribute('data-list-age-state', 'WITHIN');
      await expect(
        page.locator('[data-list-age-row="JO_NATIONAL"]'),
      ).toContainText(ar('m15AgeNotLoadedLine'));
      await expectPlainArabic(page.getByTestId('list-age-limits'));
      await expectInsideWindow(page, 'list ages');

      await page.getByTestId('list-age-edit').click();
      const panel = page.getByTestId('list-age-panel');
      await expect(panel.getByTestId('list-age-days')).toHaveValue('7');
      await panel.getByTestId('list-age-days').fill('14');
      await panel.getByTestId('list-age-months').fill('3');
      await panel.getByTestId('list-age-save').click();
      await expect(panel.locator('[data-side-panel-error]')).toHaveText(
        ar('drScreeningListAgeNeedsOffice'),
      );
      refuse = false;
      await panel.getByTestId('list-age-save').click();
      await expect(page.getByTestId('watchlist-national-message')).toHaveText(
        ar('m15Saved'),
      );
      expect(sent.at(-1)).toEqual({ daysAutomatic: 14, monthsNational: 3 });
      await expect(page.locator('[data-limit-days]')).toContainText('14');

      // A reader of screening reads the ages and is offered no edit.
      await mockAuth(page, ['sanctions.screen']);
      await page.route(`${API}/watchlist-national/imports`, (route) =>
        route.fulfill({ status: 200, json: { items: [], inForce: null } }),
      );
      await page.route(`${API}/screening-list-age`, (route) =>
        route.fulfill({ status: 200, json: AGE_VIEW }),
      );
      await page.goto('/watchlist-national');
      await page.locator('[role="tab"][data-tab="age"]').click();
      await expect(page.getByTestId('list-age-limits')).toBeVisible();
      await expectAbsentWithin(page.getByTestId('list-age-limits'), (l) =>
        l.getByTestId('list-age-edit'),
      );
    });

    // ── the customer file's pane ──────────────────────────────────────────────────────────

    test('customer file — only the sanctions check is claimed; an old PEP or AML row reads «سُجِّل بلا فحص»; the old list is named on the row', async ({
      page,
    }) => {
      await mockAuth(page, ALL_FILE_CODES);
      await mockCustomerFile(page, {
        results: [
          result({
            id: 'res-3',
            listAgeFindings: [OLD_LIST, MISSING_LIST, FRESH_LIST],
            trigger: 'NEW_LIST_PUBLISHED',
          }),
          result({
            id: 'res-2',
            screeningType: 'PEP',
            recordedWithoutACheck: true,
            trigger: null,
          }),
          result({
            id: 'res-1',
            screeningType: 'AML',
            recordedWithoutACheck: true,
            trigger: null,
          }),
        ],
      });
      await page.goto('/customers/cust-1?pane=kyc');
      const card = page.getByTestId('screening-results-card');
      const sanctions = card.locator('[data-screening-result="res-3"]');
      await expect(sanctions).toContainText(ar('m15ResSanctions'));
      await expect(sanctions).toContainText(ar('m15ResClear'));
      await expect(sanctions).toContainText(ar('m15TrigNewListPublished'));
      await expect(sanctions).toContainText('ofac-2026-09-01+un-2026-12-19');
      const sentences = listAgeSentences(t, [
        OLD_LIST,
        MISSING_LIST,
        FRESH_LIST,
      ]);
      expect(sentences).toHaveLength(2);
      await expect(sanctions.locator('[data-list-age="OLDER"]')).toHaveText(
        sentences[0].text,
      );
      await expect(
        sanctions.locator('[data-list-age="NOT_LOADED"]'),
      ).toHaveText(sentences[1].text);
      for (const id of ['res-2', 'res-1']) {
        const row = card.locator(`[data-screening-result="${id}"]`);
        await expect(row).toHaveAttribute('data-recorded-without-check', 'yes');
        await expect(row).toContainText(ar('m15ResRecordedWithoutCheck'));
        await expect(row).toContainText(ar('m15ResRecordedWithoutCheckLine'));
        // Its copied outcome is not drawn: an outcome beside it reads as a finding.
        await expect(row).not.toContainText(ar('m15ResClear'));
      }
      await expectPlainArabic(card.locator('[data-screening-result="res-2"]'));
      await expectInsideWindow(page, 'customer file, screening results');
    });

    test('customer file — loading, no file, no results, a failed read and a reader without a KYC code each say so', async ({
      page,
    }) => {
      await mockAuth(page, ALL_FILE_CODES);
      await mockCustomerFile(page, {
        kyc: { ...KYC_RECORD, status: 'SUBMITTED' },
      });
      const held = heldRoute((route) =>
        route.fulfill({
          status: 200,
          json: { kycRecordId: 'kyc-1', results: [] },
        }),
      );
      await page.route(
        `${API}/kyc-records/kyc-1/screening-results`,
        held.handler,
      );
      await page.goto('/customers/cust-1?pane=kyc');
      const card = page.getByTestId('screening-results-card');
      await expect(
        card
          .locator('[role="status"]')
          .filter({ hasText: ar('commonLoading') }),
      ).toBeVisible();
      await expectAbsentWithin(card, (c) =>
        c.getByTestId('screening-results-empty'),
      );
      held.release();
      const empty = card.getByTestId('screening-results-empty');
      await expect(empty).toContainText(ar('m15ResEmpty'));
      // Walk 3, part 2, row 2 — sending does not screen: the file waits for a person to run it.
      await expect(empty).toContainText('ينتظر «تشغيل الفحص»');
      await expect(empty).toContainText(ar('m15ResEmptySubmitted'));

      // The read fails: this card says so, and the other two cards still stand.
      await page.route(`${API}/kyc-records/kyc-1/screening-results`, (route) =>
        route.fulfill({
          status: 500,
          json: { message: 'Internal server error' },
        }),
      );
      await page.goto('/customers/cust-1?pane=kyc');
      await expectPlainArabic(page.getByTestId('screening-results-error'));
      await expect(page.getByTestId('pep-unanswered')).toBeVisible();
      await expect(page.getByTestId('risk-current')).toBeVisible();

      // No KYC file at all.
      await mockAuth(page, ALL_FILE_CODES);
      await mockCustomerFile(page, { kyc: null });
      await page.goto('/customers/cust-1?pane=kyc');
      await expect(page.getByTestId('screening-results-no-file')).toHaveText(
        ar('m15ResNoFile'),
      );
      await expect(page.getByTestId('risk-no-file')).toHaveText(
        ar('m15RiskNoFile'),
      );
      await expectAbsentWithin(page.getByTestId('customer-pane-kyc'), (p) =>
        p.getByTestId('kyc-rescreen'),
      );

      // A reader of the customer without a KYC code: two cards refuse BY NAME, one is read.
      await mockAuth(page, ['customer.read', 'customer.360-view.read']);
      await mockCustomerFile(page);
      await page.goto('/customers/cust-1?pane=kyc');
      await expect(page.getByTestId('screening-results-refused')).toContainText(
        permissionNameAr('kyc.capture'),
      );
      await expect(page.getByTestId('risk-refused')).toContainText(
        permissionNameAr('kyc.capture'),
      );
      await expect(page.getByTestId('pep-unanswered')).toBeVisible();
      await expectAbsentWithin(page.getByTestId('customer-pane-kyc'), (p) =>
        p.getByTestId('pep-declare-new'),
      );
      await expectInsideWindow(page, 'customer file, refused cards');
    });

    test('customer file — the re-screen runs for its code, the old results stay, and a refusal is said on the card', async ({
      page,
    }) => {
      await mockAuth(page, ALL_FILE_CODES);
      const results = [result({ id: 'res-1' })];
      await mockCustomerFile(page);
      await page.route(`${API}/kyc-records/kyc-1/screening-results`, (route) =>
        route.fulfill({ status: 200, json: { kycRecordId: 'kyc-1', results } }),
      );
      let refuse = true;
      await page.route(`${API}/kyc-records/kyc-1/rerun-screening`, (route) => {
        if (refuse) {
          return route.fulfill({
            status: 409,
            json: { message: 'Screening provider is not configured' },
          });
        }
        results.unshift(
          result({ id: 'res-2', screenedAt: '2026-12-27T09:00:00.000Z' }),
        );
        return route.fulfill({ status: 201, json: KYC_RECORD });
      });
      await page.goto('/customers/cust-1?pane=kyc');
      const card = page.getByTestId('screening-results-card');
      await expect(
        card.locator('[data-screening-result="res-1"]'),
      ).toBeVisible();
      await card.getByTestId('kyc-rescreen').click();
      await expectPlainArabic(card.getByTestId('kyc-rescreen-error'));
      refuse = false;
      await card.getByTestId('kyc-rescreen').click();
      await expect(card.getByTestId('kyc-rescreen-message')).toHaveText(
        ar('m15Rescreened'),
      );
      await expect(
        card.locator('[data-screening-result="res-2"]'),
      ).toBeVisible();
      await expect(
        card.locator('[data-screening-result="res-1"]'),
      ).toBeVisible();

      // Without `screening.run` the button is not drawn.
      await mockAuth(
        page,
        ALL_FILE_CODES.filter((c) => c !== 'screening.run'),
      );
      await mockCustomerFile(page, { results });
      await page.goto('/customers/cust-1?pane=kyc');
      await expect(
        page
          .getByTestId('screening-results-card')
          .locator('[data-screening-result="res-1"]'),
      ).toBeVisible();
      await expectAbsentWithin(
        page.getByTestId('screening-results-card'),
        (c) => c.getByTestId('kyc-rescreen'),
      );
    });

    test('customer file — no answer reads «لم يُجَب بعد» and never «لا»; a «نعم» needs who and where, shows the three definitions, and is saved', async ({
      page,
    }) => {
      await mockAuth(page, ALL_FILE_CODES);
      await mockCustomerFile(page);
      const sent: Record<string, unknown>[] = [];
      let refuse = true;
      await page.route(`${API}/pep-declarations`, (route) => {
        sent.push(route.request().postDataJSON() as Record<string, unknown>);
        if (refuse) {
          return route.fulfill({
            status: 422,
            json: {
              code: 'PEP_DECLARATION_DATE_IN_FUTURE',
              message: 'date in future',
            },
          });
        }
        return route.fulfill({
          status: 201,
          json: { customerId: 'cust-1', current: PEP_YES, history: [PEP_NO] },
        });
      });
      await page.goto('/customers/cust-1?pane=kyc');
      const card = page.getByTestId('pep-declaration-card');
      const unanswered = card.getByTestId('pep-unanswered');
      await expect(unanswered).toContainText(ar('m15PepUnanswered'));
      await expect(unanswered).not.toContainText(ar('m15PepAnsweredNo'));
      // The card says the system consults no list for this.
      await expect(card).toContainText(ar('m15PepChecksNothing'));

      await card.getByTestId('pep-declare-new').click();
      const panel = page.getByTestId('pep-panel');
      const definitions = panel.getByTestId('pep-definitions');
      for (const key of [
        'm15PepDefForeignText',
        'm15PepDefDomesticText',
        'm15PepDefIntlText',
      ] as const) {
        await expect(definitions).toContainText(ar(key));
      }
      // «لا» asks nothing further.
      await panel.getByTestId('pep-answer').selectOption('NO');
      await expectAbsentWithin(panel, (p) => p.getByTestId('pep-who'));
      await panel.getByTestId('pep-answer').selectOption('YES');
      await expect(panel.getByTestId('pep-yes-means-edd')).toHaveText(
        ar('m15PepYesMeansEdd'),
      );
      await panel.getByTestId('pep-current-select').selectOption('before');
      await panel.getByTestId('pep-answered-on').fill(dayFromToday(-1));

      // The button works; the two lists say what is missing; nothing is sent.
      await panel.getByTestId('pep-save').click();
      await expect(panel.locator('#pep-who-error')).toHaveText(
        ar('m15PepWhoRequired'),
      );
      await expect(panel.locator('#pep-where-error')).toHaveText(
        ar('m15PepWhereRequired'),
      );
      expect(sent).toHaveLength(0);

      const who = await openDropdown(panel.getByTestId('pep-who'));
      await who.locator('[data-pick-option="isFirstDegreeRelative"]').click();
      await page.keyboard.press('Escape');
      const where = await openDropdown(panel.getByTestId('pep-where'));
      await where.locator('[data-pick-option="inJordan"]').click();
      await page.keyboard.press('Escape');
      await panel.getByTestId('pep-position').fill('وزير سابق');
      await panel.getByTestId('pep-save').click();
      await expect(panel.locator('[data-side-panel-error]')).toHaveText(
        ar('drPepDateInFuture'),
      );
      refuse = false;
      await panel.getByTestId('pep-save').click();
      await expect(card.getByTestId('pep-message')).toHaveText(ar('m15Saved'));
      await expect(panel).toBeHidden();
      expect(sent.at(-1)).toMatchObject({
        customerId: 'cust-1',
        answer: 'YES',
        isSelf: false,
        isFirstDegreeRelative: true,
        isCloseAssociate: false,
        inJordan: true,
        abroad: false,
        inInternationalOrganization: false,
        current: false,
        position: 'وزير سابق',
        answeredOn: dayFromToday(-1),
      });
      const current = card.getByTestId('pep-current');
      await expect(current).toHaveAttribute('data-pep-answer', 'YES');
      await expect(current).toContainText(ar('m15PepWhoRelative'));
      await expect(current).toContainText(ar('m15PepBefore'));
      await expect(current).toContainText('وزير سابق');
      // The earlier «لا» stays, in the history.
      await expect(card.getByTestId('pep-history-pep-1')).toHaveAttribute(
        'data-pep-answer',
        'NO',
      );
      await expectInsideWindow(page, 'customer file, PEP answer');
    });

    test('customer file — the rating is a history with who and why, overdue is marked, and a review is saved from the panel', async ({
      page,
    }) => {
      await mockAuth(page, ALL_FILE_CODES);
      await mockCustomerFile(page);
      const sent: Record<string, unknown>[] = [];
      let refuse = true;
      const next = dayFromToday(180);
      await page.route(`${API}/risk-rating-reviews`, (route) => {
        sent.push(route.request().postDataJSON() as Record<string, unknown>);
        if (refuse) {
          return route.fulfill({
            status: 422,
            json: {
              code: 'RISK_REVIEW_NEXT_DATE_BEYOND_TWO_YEARS',
              message: 'beyond two years',
            },
          });
        }
        return route.fulfill({
          status: 201,
          json: {
            ...RISK,
            level: 'STANDARD',
            overdue: false,
            nextReviewDueOn: next,
            history: [
              {
                id: 'rev-3',
                level: 'STANDARD',
                trigger: 'CHANGE',
                reason: 'تغيّر نشاط العميل إلى نشاط منخفض المخاطر',
                reviewedBy: 'لينا حداد',
                reviewedAt: '2026-12-27T09:00:00.000Z',
                nextReviewDueOn: next,
              },
              ...RISK.history,
            ],
          },
        });
      });
      await page.goto('/customers/cust-1?pane=kyc');
      const card = page.getByTestId('risk-rating-card');
      await expect(card.getByTestId('risk-current')).toContainText(
        ar('m15RiskLevelHigh'),
      );
      await expect(card.getByTestId('risk-overdue')).toHaveText(
        ar('m15RiskOverdue'),
      );
      await expect(card.locator('[data-risk-review="rev-2"]')).toContainText(
        'مراجعة سنوية بعد تغيّر نشاط العميل',
      );
      await expect(card.locator('[data-risk-review="rev-1"]')).toContainText(
        ar('m15RiskByAutomatic'),
      );
      await expect(card.locator('[data-risk-review="rev-0"]')).toContainText(
        ar('m15RiskByBefore'),
      );
      await expectPlainArabic(card.getByTestId('risk-history'));

      await card.getByTestId('risk-review-new').click();
      const panel = page.getByTestId('risk-review-panel');
      await panel.getByTestId('risk-level').selectOption('STANDARD');
      await panel.getByTestId('risk-trigger').selectOption('CHANGE');
      const reason = panel.getByTestId('risk-reason');
      await reason.pressSequentially('قصير');
      await panel.getByTestId('risk-next-review').fill(next);
      await panel.getByTestId('risk-save').click();
      await expect(reason).toHaveAttribute('aria-invalid', 'true');
      expect(sent).toHaveLength(0);

      await reason.fill('تغيّر نشاط العميل إلى نشاط منخفض المخاطر');
      await panel.getByTestId('risk-save').click();
      await expect(panel.locator('[data-side-panel-error]')).toHaveText(
        ar('drRiskReviewBeyondTwoYears'),
      );
      refuse = false;
      await panel.getByTestId('risk-save').click();
      await expect(card.getByTestId('risk-message')).toHaveText(ar('m15Saved'));
      await expect(panel).toBeHidden();
      expect(sent.at(-1)).toEqual({
        kycRecordId: 'kyc-1',
        level: 'STANDARD',
        trigger: 'CHANGE',
        reason: 'تغيّر نشاط العميل إلى نشاط منخفض المخاطر',
        nextReviewDueOn: next,
      });
      await expect(card.locator('[data-risk-review="rev-3"]')).toBeVisible();
      await expectAbsentWithin(card, (c) => c.getByTestId('risk-overdue'));

      // Without the review code the history is read and the act is not drawn.
      await mockAuth(
        page,
        ALL_FILE_CODES.filter((c) => c !== 'risk-rating.review'),
      );
      await mockCustomerFile(page);
      await page.goto('/customers/cust-1?pane=kyc');
      await expect(
        page.getByTestId('risk-rating-card').getByTestId('risk-history'),
      ).toBeVisible();
      await expectAbsentWithin(page.getByTestId('risk-rating-card'), (c) =>
        c.getByTestId('risk-review-new'),
      );
      await expectInsideWindow(page, 'customer file, risk rating');
    });
  });
}
