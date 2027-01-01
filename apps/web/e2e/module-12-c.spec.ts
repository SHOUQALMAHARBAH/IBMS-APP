import {
  expect,
  test,
  type Locator,
  type Page,
  type Request,
  type Route,
} from '@playwright/test';
import {
  expectAbsentWithin,
  shellPiecesOutsideWindow,
} from './support/anchored';
import { openDropdown } from './support/pick';
import type {
  BrokerageStatement,
  Concentration,
  IdleLines,
  InsurerViolation,
  InsurerViolations,
  StatementFigures,
  StatementRecords,
  SubmissionItem,
  SubmissionOverview,
} from '../lib/regulatory-returns/regulatory-returns-api';
import { ltrIsolate } from '../lib/i18n/bidi';
import { translate, type TranslationKey } from '../lib/i18n/translations';

/*
 * MODULE 12 PART 3 — THE STATES GATE FOR `/regulator-returns` AND ITS FIVE TABS.
 *
 *     ?tab=submissions     what is due each year, and what the office recorded as sent
 *     ?tab=statement       the yearly brokerage statement, and the records under each figure
 *     ?tab=concentration   the insurers of a year, their shares, the office's own percentage
 *     ?tab=idle-lines      licensed lines with no business
 *     ?tab=violations      an insurer's violation, and the day the Central Bank was told
 *
 * Each at 1440 and at 390: loading, empty with its next step, error, refused, every act, a
 * refusal drawn inside the open panel with what was typed still there, a very long name, two
 * hundred rows, and no sideways scroll — measured on the shell's pieces as well as on the
 * document.
 *
 * ⚠️ FIXTURES, NOT THE REAL API — every answer below is made up (`page.route`). What the api
 * really sends is its own e2e suite's to prove.
 *
 * ⚠️ THE READER'S PERMISSIONS ARE WRITTEN OUT: each test says which codes its reader holds,
 * because what a reader is NOT offered is half of each claim.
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
  organizationType: 'BROKERAGE_OFFICE',
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
};

async function mockAuth(page: Page, permissions: string[]) {
  await page.route('**/auth/refresh', (route) =>
    route.fulfill({ status: 200, json: { accessToken: 'fake-access-token' } }),
  );
  await page.route('**/auth/me', (route) =>
    route.fulfill({
      status: 200,
      json: {
        ...ME_BASE,
        roles: ['FIXTURE_ROLE'],
        roleNames: [{ ar: 'دور تجريبي', en: 'Fixture role' }],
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

async function expectArabic(target: Locator) {
  const text = (await target.innerText()).trim();
  expect(text, 'the sentence is empty').not.toBe('');
  expect(text, 'no Arabic in the sentence').toMatch(/[\u0600-\u06FF]/);
}

/** A failed or refused load: Arabic, never the server's English, with the way to ask again. */
async function expectLoadFailure(page: Page, testId: string) {
  const alert = page.getByTestId(testId);
  await expect(alert).toBeVisible();
  await expectArabic(alert);
  await expect(alert).not.toContainText('Internal server error');
  await expect(page.getByTestId(`${testId}-retry`)).toHaveText(ar('m12cRetry'));
}

const SERVER_ERROR = {
  status: 500,
  json: { statusCode: 500, message: 'Internal server error' },
};
const FORBIDDEN = {
  status: 403,
  json: {
    code: 'PERMISSION_IS_NOT_HELD',
    statusCode: 403,
    message: 'Forbidden resource',
  },
};
const refusal = (
  code: string,
  params: Record<string, unknown> = {},
  status = 422,
) => ({
  status,
  json: {
    statusCode: status,
    code,
    params,
    message: 'English from the server',
  },
});

const pathOf = (request: Request) => new URL(request.url()).pathname;
const queryOf = (request: Request) => new URL(request.url()).searchParams;
/** A multipart body, as text: the fields are readable and the file's bytes are short. */
const bodyOf = (request: Request) =>
  request.postDataBuffer()?.toString('utf8') ?? '';
const field = (body: string, name: string) =>
  new RegExp(`name="${name}"\\r\\n\\r\\n([^\\r]*)`).exec(body)?.[1] ?? null;

const LONG_NAME =
  'شركة الشرق الأوسط العربية المتحدة للتأمين وإعادة التأمين والتكافل التعاوني المساهمة العامة المحدودة — فرع المملكة الأردنية الهاشمية';
const PDF = { name: 'ما-أُرسل.pdf', mimeType: 'application/pdf' };
const pdfFile = () => ({ ...PDF, buffer: Buffer.from('%PDF-1.4 fixture') });
const BLOB = {
  status: 200,
  contentType: 'application/pdf',
  body: '%PDF-1.4 fixture',
};

const SUBMISSION_READ = ['regulator-submission.read'];
const SUBMISSION_MANAGE = ['regulator-submission.manage'];
const STATEMENT_READ = ['brokerage-statement.read'];
const STATEMENT_MANAGE = ['brokerage-statement.manage'];
const VIOLATION_READ = ['insurer-violation.read'];
const VIOLATION_MANAGE = ['insurer-violation.manage'];

// ── made-up rows: tab 1 ──────────────────────────────────────────────────────────────────────

const ARTICLE: Record<SubmissionItem['kind'], string> = {
  FINAL_ACCOUNTS: 'المادة 18/أ',
  BROKERAGE_STATEMENT: 'المادة 18/ب',
  PI_POLICY: 'المادة 18/ج',
  ASSOCIATION_MEMBERSHIP: 'المادة 18/د',
  FEES_PROOF: 'المادة 18/هـ',
};
function item(
  kind: SubmissionItem['kind'],
  part: Partial<SubmissionItem> = {},
): SubmissionItem {
  return {
    kind,
    article: ARTICLE[kind],
    hasLegalDate: kind === 'FINAL_ACCOUNTS',
    dueOn: kind === 'FINAL_ACCOUNTS' ? '2026-03-31' : null,
    yearEndMissing: false,
    status: 'NOT_SENT',
    submissions: [],
    ...part,
  };
}
function overview(part: Partial<SubmissionOverview> = {}): SubmissionOverview {
  return {
    year: 2025,
    today: '2026-12-27',
    yearEnd: { month: 12, day: 31, endsOn: '2025-12-31' },
    finalAccountsMonths: {
      code: 'FINAL_ACCOUNTS_MONTHS',
      nameAr: 'مهلة تقديم الحسابات الختامية بالأشهر',
      kind: 'MONTHS',
      value: 3,
      article: 'المادة 18/أ',
      instrument: null,
    },
    items: [
      item('FINAL_ACCOUNTS', { status: 'OVERDUE' }),
      item('BROKERAGE_STATEMENT'),
      item('PI_POLICY'),
      item('ASSOCIATION_MEMBERSHIP'),
      item('FEES_PROOF'),
    ],
    overdue: 1,
    ...part,
  };
}
const sent = (
  id: string,
  part: Partial<SubmissionItem['submissions'][number]> = {},
) => ({
  id,
  sentOn: '2026-02-10',
  fileName: 'الحسابات-الختامية-2025.pdf',
  note: 'سُلّمت باليد إلى دائرة الرقابة على أعمال التأمين.',
  recordedByName: 'لينا حداد',
  recordedAt: '2026-02-10T09:00:00.000Z',
  ...part,
});

// ── made-up rows: tabs 2 and 3 ───────────────────────────────────────────────────────────────

const figures = (n: number): StatementFigures => ({
  contracts: n,
  premium: `${n * 1000}.500`,
  commissionEarned: `${n * 100}.250`,
  commissionNetEarned: `${n * 90}.125`,
});
function statement(part: Partial<BrokerageStatement> = {}): BrokerageStatement {
  return {
    year: 2025,
    years: [2026, 2025, 2024],
    layoutNotice:
      'هذا الترتيب من وضع النظام: التعليمات لا تحدّد نموذجاً للكشف.',
    basisNotice: 'يُعَدّ العقد في السنة التي صدر فيها.',
    totals: { ...figures(12), insurers: 2 },
    byInsurer: [
      {
        ...figures(8),
        insurerId: 'ins-1',
        insurerName: 'Jordan Insurance Company',
        insurerNameAr: 'شركة التأمين الأردنية',
        sharePercent: 66.67,
      },
      {
        ...figures(4),
        insurerId: 'ins-2',
        insurerName: 'Middle East Insurance',
        insurerNameAr: null,
        sharePercent: 33.33,
      },
    ],
    byLine: [
      {
        ...figures(9),
        line: 'Motor Fleet',
        lineNameAr: 'تأمين أسطول المركبات',
      },
      { ...figures(3), line: 'Medical', lineNameAr: 'التأمين الطبي' },
    ],
    byType: [
      { ...figures(10), type: 'GENERAL', typeAr: 'تأمينات عامة' },
      { ...figures(2), type: 'LIFE', typeAr: 'تأمين الحياة' },
    ],
    concentration: {
      insurerCount: 2,
      fewerThanThree: true,
      shares: [],
      topSharePercent: 66.67,
      thresholdPercent: null,
      concentrated: false,
      reasonsAsked: true,
    },
    ...part,
  };
}
function records(n: number): StatementRecords {
  return {
    year: 2025,
    totals: figures(n),
    records: Array.from({ length: n }, (_, i) => ({
      policyId: `pol-${i + 1}`,
      policyNumber:
        i === 1 ? null : `POL-2025-${String(i + 1).padStart(4, '0')}`,
      customerId: `cus-${i + 1}`,
      customerName: i === 0 ? LONG_NAME : `عميل تجريبي ${i + 1}`,
      insurerName: 'Jordan Insurance Company',
      insurerNameAr: 'شركة التأمين الأردنية',
      line: 'Motor Fleet',
      lineNameAr: 'تأمين أسطول المركبات',
      type: 'GENERAL' as const,
      day: '2025-06-15',
      countedAsContract: i !== 2,
      premium: i === 2 ? null : '1000.500',
      commissionEarned: '100.250',
    })),
  };
}
function concentration(part: Partial<Concentration> = {}): Concentration {
  return {
    year: 2025,
    years: [2026, 2025, 2024],
    insurerCount: 2,
    fewerThanThree: true,
    shares: [],
    topSharePercent: 66.67,
    thresholdPercent: null,
    concentrated: false,
    reasonsAsked: true,
    insurers: [
      {
        insurerId: 'ins-1',
        insurerName: 'Jordan Insurance Company',
        insurerNameAr: 'شركة التأمين الأردنية',
        contracts: 8,
        premium: '8000.500',
        sharePercent: 66.67,
      },
      {
        insurerId: 'ins-2',
        insurerName: 'Middle East Insurance',
        insurerNameAr: 'شركة الشرق الأوسط للتأمين',
        contracts: 4,
        premium: '4000.250',
        sharePercent: 33.33,
      },
    ],
    reasons: [],
    ...part,
  };
}

// ── made-up rows: tabs 4 and 5 ───────────────────────────────────────────────────────────────

function idle(part: Partial<IdleLines> = {}): IdleLines {
  return {
    today: '2026-12-27',
    figure: {
      code: 'IDLE_LINE_MONTHS',
      nameAr: 'مدة عدم مزاولة فرع التأمين المرخَّص بالأشهر',
      kind: 'MONTHS',
      value: 12,
      article: 'المادة 21/أ/10',
      instrument: null,
    },
    alertFromMonths: 9,
    licence: { licenseNumber: 'تجريبي/001', expiresOn: '2027-12-31' },
    lines: [
      {
        scopeLineId: 'line-1',
        nameAr: 'تأمين المركبات',
        nameEn: 'Motor',
        category: 'GENERAL',
        lastContractOn: '2026-11-01',
        countedFrom: '2026-11-01',
        monthsIdle: 1,
        alert: false,
        reachedLegalPeriod: false,
      },
      {
        scopeLineId: 'line-2',
        nameAr: 'التأمين البحري',
        nameEn: 'Marine',
        category: 'GENERAL',
        lastContractOn: '2026-02-01',
        countedFrom: '2026-02-01',
        monthsIdle: 10,
        alert: true,
        reachedLegalPeriod: false,
      },
      {
        scopeLineId: 'line-3',
        nameAr: 'تأمين الطيران',
        nameEn: 'Aviation',
        category: 'GENERAL',
        lastContractOn: null,
        countedFrom: '2025-01-01',
        monthsIdle: 23,
        alert: true,
        reachedLegalPeriod: true,
      },
    ],
    alerting: 2,
    branches: [
      { branchId: 'br-1', name: 'فرع إربد', lastContractOn: '2026-10-05' },
      { branchId: 'br-2', name: 'فرع العقبة', lastContractOn: null },
    ],
    ...part,
  };
}
function violation(
  n: number,
  part: Partial<InsurerViolation> = {},
): InsurerViolation {
  return {
    id: `vio-${n}`,
    insurerId: 'ins-1',
    insurerName: 'Jordan Insurance Company',
    insurerNameAr: 'شركة التأمين الأردنية',
    kind: 'LATE_RENEWAL_NOTICE',
    event: 'وصل إشعار التجديد بعد الموعد الذي تحدده التعليمات.',
    contractEndsOn: '2026-06-30',
    noticeReceivedOn: '2026-06-20',
    noticeDaysBeforeEnd: 10,
    knownOn: '2026-06-21',
    reportedOn: null,
    daysKnownUnreported: 189,
    hasPaper: false,
    recordedByName: 'لينا حداد',
    recordedAt: '2026-06-21T08:00:00.000Z',
    reportRecordedByName: null,
    ...part,
  };
}
function violations(
  rows: InsurerViolation[],
  part: Partial<InsurerViolations> = {},
): InsurerViolations {
  return {
    today: '2026-12-27',
    noticeFigure: {
      code: 'RENEWAL_NOTICE_DAYS',
      nameAr: 'أيام إشعار التجديد قبل انتهاء العقد',
      kind: 'WORKING_DAYS',
      value: 30,
      article: 'المادة 15/ص',
      instrument: null,
    },
    violations: rows,
    unreported: rows.filter((r) => r.reportedOn === null).length,
    ...part,
  };
}
const INSURERS = [
  {
    id: 'ins-1',
    name: 'Jordan Insurance Company',
    nameAr: 'شركة التأمين الأردنية',
  },
  {
    id: 'ins-2',
    name: 'Middle East Insurance',
    nameAr: 'شركة الشرق الأوسط للتأمين',
  },
  { id: 'ins-3', name: 'Arab Orient', nameAr: LONG_NAME },
];

const SUBMISSIONS = `${API}/regulator-submissions**`;
const STATEMENT = `${API}/brokerage-statement**`;
const VIOLATIONS = `${API}/insurer-violations**`;

for (const width of WIDTHS) {
  test.describe(`module 12 part 3 — /regulator-returns at ${width}`, () => {
    test.use({ viewport: { width, height: width === 390 ? 844 : 900 } });

    // ── the page ────────────────────────────────────────────────────────────────────────────

    test('a tab the reader cannot use is not on the screen; `?tab=` opens its tab and is written back; with no code the refusal names the act', async ({
      page,
    }) => {
      await mockAuth(page, [...VIOLATION_READ, ...STATEMENT_READ]);
      await page.route(VIOLATIONS, (route) =>
        route.fulfill({ status: 200, json: violations([]) }),
      );
      await page.route(STATEMENT, (route) =>
        route.fulfill({
          status: 200,
          json: pathOf(route.request()).endsWith('/concentration')
            ? concentration()
            : statement(),
        }),
      );
      await page.goto('/regulator-returns?tab=violations');
      const strip = page.locator('[data-settings-tabs]');
      await expect(strip.locator('[role="tab"]')).toHaveText([
        ar('m12cTabStatement'),
        ar('m12cTabConcentration'),
        ar('m12cTabViolations'),
      ]);
      await expect(page.getByTestId('rr-violations-empty')).toBeVisible();
      await expectInsideWindow(page, 'the page, three tabs');

      await strip.locator('[data-tab="concentration"]').click();
      await expect(page.getByTestId('rr-concentration')).toBeVisible();
      await expect(page).toHaveURL(/[?&]tab=concentration/);

      // A tab the reader does not hold, asked for by an old link: the first one they do hold.
      await page.goto('/regulator-returns?tab=submissions');
      await expect(page.locator('[data-open-tab="statement"]')).toBeVisible();

      await mockAuth(page, ['customer.read']);
      await page.goto('/regulator-returns');
      const refused = page.getByTestId('regulator-returns-refused');
      await expect(refused).toContainText(ar('m12cRefusalAct'));
      await expectAbsentWithin(page.locator('main'), (m) =>
        m.locator('[role="tab"]'),
      );
    });

    // ── tab 1 — what is due each year ───────────────────────────────────────────────────────

    test('submissions — loading says so; five lines, each with its article and its state; only the final accounts carry a date and the other four say the instructions give none', async ({
      page,
    }) => {
      await mockAuth(page, SUBMISSION_READ);
      const asked: (string | null)[] = [];
      const held = heldRoute((route) =>
        route.fulfill({ status: 200, json: overview() }),
      );
      let first = true;
      await page.route(SUBMISSIONS, async (route) => {
        asked.push(queryOf(route.request()).get('year'));
        if (first) {
          first = false;
          await held.handler(route);
          return;
        }
        await route.fulfill({
          status: 200,
          json: overview({ year: 2024, overdue: 0 }),
        });
      });
      await page.goto('/regulator-returns');
      const main = page.locator('main');
      await expect(
        main
          .locator('[role="status"]')
          .filter({ hasText: ar('commonLoading') }),
      ).toBeVisible();
      await expectInsideWindow(page, 'submissions, loading');
      held.release();

      const tab = page.getByTestId('rr-submissions');
      await expect(page.getByTestId('rr-submissions-notice')).toHaveText(
        ar('m12cSubNotice'),
      );
      await expect(tab.locator('[data-submission]')).toHaveCount(5);
      const accounts = tab.locator('[data-submission="FINAL_ACCOUNTS"]');
      await expect(accounts).toContainText(ar('m12cKindFinalAccounts'));
      await expect(accounts).toContainText('المادة 18/أ');
      await expect(accounts.locator('[data-status="OVERDUE"]')).toHaveText(
        ar('m12cStatusOverdue'),
      );
      await expect(accounts.locator('[data-due="2026-03-31"]')).toBeVisible();
      await expect(accounts).toContainText(ar('m12cFinalAccountsUploaded'));
      await expect(accounts).toContainText(ar('m12cNothingSent'));
      for (const kind of [
        'BROKERAGE_STATEMENT',
        'PI_POLICY',
        'ASSOCIATION_MEMBERSHIP',
        'FEES_PROOF',
      ]) {
        await expect(
          tab.locator(`[data-submission="${kind}"] [data-due="none"]`),
        ).toHaveText(ar('m12cNoLegalDate'));
      }
      await expect(page.getByTestId('rr-submissions-overdue')).toHaveText(
        ar('m12cOverdueCount', { العدد: 1 }),
      );
      await expect(page.getByTestId('rr-year-end-current')).toHaveText(
        ar('m12cYearEndCurrent', { اليوم: 31, الشهر: ar('m12cMonth12') }),
      );
      // A reader: nothing to record and nothing to save.
      await expectAbsentWithin(tab, (t) =>
        t.locator('[data-testid^="rr-submission-record-"]'),
      );
      await expectAbsentWithin(tab, (t) => t.getByTestId('rr-year-end-save'));
      await expectInsideWindow(page, 'submissions, five lines');

      // Decision 236, left from module 12 item 6: a year is module 4's one closed box.
      await expect(
        page
          .locator('[data-dropdown]')
          .filter({ has: page.getByTestId('rr-submissions-year') })
          .locator('[data-dropdown-face]'),
      ).toBeVisible();
      await page.getByTestId('rr-submissions-year').selectOption('2024');
      await expect(page.getByTestId('rr-submissions-year')).toHaveValue('2024');
      expect(asked).toEqual([null, '2024']);
    });

    test('submissions — an error is said in Arabic with the way to ask again; a refused read names the act', async ({
      page,
    }) => {
      await mockAuth(page, SUBMISSION_READ);
      let answer: { status: number; json: unknown } = SERVER_ERROR;
      await page.route(SUBMISSIONS, (route) => route.fulfill(answer));
      await page.goto('/regulator-returns');
      await expectLoadFailure(page, 'rr-submissions-error');

      answer = { status: 200, json: overview() };
      await page.getByTestId('rr-submissions-error-retry').click();
      await expect(page.getByTestId('rr-submissions-list')).toBeVisible();

      answer = FORBIDDEN;
      await page.reload();
      await expect(page.getByTestId('rr-submissions-error')).toContainText(
        ar('m12cRefusalSubmissions'),
      );
    });

    test('submissions — with no year end the final accounts say why no date is computed and take it right there; a refused day is said and what was chosen stays; a save computes the date', async ({
      page,
    }) => {
      await mockAuth(page, SUBMISSION_MANAGE);
      let saved = false;
      const puts: unknown[] = [];
      await page.route(SUBMISSIONS, async (route) => {
        const request = route.request();
        if (request.method() === 'PUT') {
          puts.push(request.postDataJSON());
          if (puts.length === 1) {
            await route.fulfill(refusal('REGULATOR_YEAR_END_NOT_A_DAY'));
            return;
          }
          saved = true;
          await route.fulfill({ status: 200, json: { month: 6, day: 30 } });
          return;
        }
        await route.fulfill({
          status: 200,
          json: saved
            ? overview({
                yearEnd: { month: 6, day: 30, endsOn: '2025-06-30' },
                items: overview().items.map((i) =>
                  i.kind === 'FINAL_ACCOUNTS'
                    ? { ...i, dueOn: '2025-09-30' }
                    : i,
                ),
              })
            : overview({
                yearEnd: null,
                overdue: 0,
                items: overview().items.map((i) =>
                  i.kind === 'FINAL_ACCOUNTS'
                    ? {
                        ...i,
                        dueOn: null,
                        yearEndMissing: true,
                        status: 'NOT_SENT' as const,
                      }
                    : i,
                ),
              }),
        });
      });
      await page.goto('/regulator-returns?tab=submissions');
      const accounts = page.locator('[data-submission="FINAL_ACCOUNTS"]');
      await expect(
        accounts.locator('[data-due="year-end-missing"]'),
      ).toContainText(ar('m12cDueNeedsYearEnd'));
      // The control is inside the line that needs it, and it says whose figure it is.
      const block = accounts.getByTestId('rr-year-end');
      await expect(block).toContainText(ar('m12cYearEndOwn'));
      await expect(block.getByTestId('rr-year-end-current')).toHaveText(
        ar('m12cYearEndNone'),
      );

      // Nothing chosen: the boxes are asked for and nothing is sent.
      await expect(block.getByTestId('rr-year-end-save')).toHaveClass(
        /\bws-btn-primary\b/,
      );
      await block.getByTestId('rr-year-end-save').click();
      await expect(block.locator('[data-field-error]').first()).toBeVisible();
      expect(puts).toEqual([]);

      await block.getByTestId('rr-year-end-month').selectOption('6');
      await block.getByTestId('rr-year-end-day').selectOption('30');
      await block.getByTestId('rr-year-end-save').click();
      await expect(block.getByTestId('rr-year-end-error')).toHaveText(
        ar('drRegulatorYearEndNotADay'),
      );
      await expect(block.getByTestId('rr-year-end-month')).toHaveValue('6');
      await expect(block.getByTestId('rr-year-end-day')).toHaveValue('30');
      await expectInsideWindow(page, 'submissions, the year end refused');

      await block.getByTestId('rr-year-end-save').click();
      await expect(page.getByTestId('rr-submissions-message')).toHaveText(
        ar('m12cYearEndSaved'),
      );
      expect(puts).toEqual([
        { month: 6, day: 30 },
        { month: 6, day: 30 },
      ]);
      await expect(accounts.locator('[data-due="2025-09-30"]')).toBeVisible();
      await expect(page.getByTestId('rr-year-end-current')).toHaveText(
        ar('m12cYearEndCurrent', { اليوم: 30, الشهر: ar('m12cMonth6') }),
      );
    });

    test('submissions — recording what was sent needs the file; a refusal is drawn inside the panel and the note stays; a save lists it with its file, which opens under its own name', async ({
      page,
    }) => {
      await mockAuth(page, SUBMISSION_MANAGE);
      const posts: string[] = [];
      const recorded = overview({
        overdue: 0,
        items: overview().items.map((i) =>
          i.kind === 'FINAL_ACCOUNTS'
            ? {
                ...i,
                status: 'SENT' as const,
                submissions: [
                  sent('sub-1'),
                  sent('sub-2', {
                    sentOn: '2026-02-20',
                    fileName: null,
                    note: null,
                  }),
                ],
              }
            : i,
        ),
      });
      await page.route(SUBMISSIONS, async (route) => {
        const request = route.request();
        if (pathOf(request).endsWith('/paper')) {
          await route.fulfill(BLOB);
          return;
        }
        if (request.method() === 'POST') {
          posts.push(bodyOf(request));
          await route.fulfill(
            posts.length === 1
              ? refusal('REGULATOR_SUBMISSION_PAPER_REQUIRED')
              : { status: 201, json: recorded },
          );
          return;
        }
        await route.fulfill({ status: 200, json: overview() });
      });
      await page.goto('/regulator-returns?tab=submissions');
      await page.getByTestId('rr-submission-record-FINAL_ACCOUNTS').click();
      const panel = page.getByTestId('rr-submission-panel');
      await expect(panel).toContainText(ar('m12cKindFinalAccounts'));
      await expect(panel).toContainText(
        ar('m12cRecordSentFor', { السنة: 2025 }),
      );

      // No file: the box is asked for, in the panel, and nothing is sent.
      await panel.getByTestId('rr-field-sentOn').fill('2026-02-10');
      await panel.getByTestId('rr-submission-save').click();
      await expect(panel.locator('[data-field-error]').first()).toBeVisible();
      expect(posts).toEqual([]);

      await panel.getByTestId('rr-field-file').setInputFiles(pdfFile());
      await expect(panel.getByTestId('rr-field-file-name')).toHaveText(
        PDF.name,
      );
      await panel.getByTestId('rr-field-note').fill('سُلّمت باليد.');
      await expectInsideWindow(page, 'submissions, the recording panel');
      await panel.getByTestId('rr-submission-save').click();
      await expect(panel.locator('[data-side-panel-error]')).toHaveText(
        ar('drRegulatorSubmissionPaper'),
      );
      await expect(panel.getByTestId('rr-field-note')).toHaveValue(
        'سُلّمت باليد.',
      );
      await expect(panel.getByTestId('rr-field-sentOn')).toHaveValue(
        '2026-02-10',
      );

      await panel.getByTestId('rr-submission-save').click();
      await expect(panel).toBeHidden();
      await expect(page.getByTestId('rr-submissions-message')).toHaveText(
        ar('m12cSaved'),
      );
      expect(posts).toHaveLength(2);
      expect(field(posts[1], 'kind')).toBe('FINAL_ACCOUNTS');
      expect(field(posts[1], 'year')).toBe('2025');
      expect(field(posts[1], 'sentOn')).toBe('2026-02-10');
      expect(posts[1]).toContain('filename=');

      // Both submissions of the line are listed, each with who recorded it.
      const accounts = page.locator('[data-submission="FINAL_ACCOUNTS"]');
      await expect(accounts.locator('[data-sent-id]')).toHaveCount(2);
      const one = accounts.locator('[data-sent-id="sub-1"]');
      await expect(one).toContainText('الحسابات-الختامية-2025.pdf');
      await expect(one).toContainText('سُلّمت باليد إلى دائرة الرقابة');
      await expect(one).toContainText('لينا حداد');
      await expect(accounts.locator('[data-status="SENT"]')).toHaveText(
        ar('m12cStatusSent'),
      );
      const download = page.waitForEvent('download');
      await one.getByTestId('rr-submission-paper-sub-1').click();
      expect((await download).suggestedFilename()).toBe(
        'الحسابات-الختامية-2025.pdf',
      );
      await expectInsideWindow(page, 'submissions, two recorded');
    });

    // ── tab 2 — the yearly statement ────────────────────────────────────────────────────────

    test('statement — no year with a contract is an empty state with its next step; an error is said in Arabic', async ({
      page,
    }) => {
      await mockAuth(page, STATEMENT_READ);
      let answer: { status: number; json: unknown } = {
        status: 200,
        json: statement({ years: [] }),
      };
      await page.route(STATEMENT, (route) => route.fulfill(answer));
      await page.goto('/regulator-returns?tab=statement');
      const empty = page.getByTestId('rr-statement-empty');
      await expect(empty).toContainText(ar('m12cStatementEmpty'));
      await expect(empty).toContainText(ar('m12cStatementEmptyNext'));
      await expect(empty.locator('a')).toHaveAttribute('href', '/policies');
      await expectInsideWindow(page, 'statement, empty');

      answer = SERVER_ERROR;
      await page.reload();
      await expectLoadFailure(page, 'rr-statement-error');

      answer = FORBIDDEN;
      await page.reload();
      await expect(page.getByTestId('rr-statement-error')).toContainText(
        ar('m12cRefusalStatement'),
      );
    });

    test('statement — the api’s two sentences are drawn as they arrive; totals; three tables with Arabic names; every figure row opens the records it counted, with their totals and a link to each policy', async ({
      page,
    }) => {
      await mockAuth(page, STATEMENT_READ);
      const asked: string[] = [];
      await page.route(STATEMENT, async (route) => {
        const request = route.request();
        if (pathOf(request).endsWith('/records')) {
          asked.push(queryOf(request).toString());
          await route.fulfill({ status: 200, json: records(3) });
          return;
        }
        await route.fulfill({ status: 200, json: statement() });
      });
      await page.goto('/regulator-returns?tab=statement');
      const tab = page.getByTestId('rr-statement');
      const notice = page.getByTestId('rr-statement-layout');
      await expect(notice).toContainText(statement().layoutNotice);
      await expect(notice).toContainText(statement().basisNotice);
      await expect(page.getByTestId('rr-total-contracts')).toContainText('12');
      await expect(page.getByTestId('rr-total-premium')).toContainText(
        '12,000.500',
      );
      await expect(page.getByTestId('rr-total-commission')).toContainText(
        '1,200.250',
      );
      await expect(page.getByTestId('rr-total-insurers')).toContainText('2');

      const first = tab.locator('[data-insurer-row="ins-1"]');
      await expect(first).toContainText('شركة التأمين الأردنية');
      await expect(first).not.toContainText('Jordan Insurance Company');
      await expect(first).toContainText('66.67%');
      await expect(first).toContainText('8,000.500');
      // No Arabic name on the wire: the stored name is the one name there is.
      await expect(tab.locator('[data-insurer-row="ins-2"]')).toContainText(
        'Middle East Insurance',
      );
      const line = tab.locator('[data-line-row="Motor Fleet"]');
      await expect(line).toContainText('تأمين أسطول المركبات');
      await expect(line).not.toContainText('Motor Fleet');
      await expect(tab.locator('[data-type-row="LIFE"]')).toContainText(
        'تأمين الحياة',
      );
      await expectInsideWindow(page, 'statement, three tables');

      const panel = page.getByTestId('rr-records-panel');
      await page.getByTestId('rr-open-insurer-ins-1').click();
      await expect(panel).toContainText('شركة التأمين الأردنية');
      await expect(panel.locator('[data-record]')).toHaveCount(3);
      await expect(page.getByTestId('rr-records-contracts')).toContainText('3');
      await expect(page.getByTestId('rr-records-premium')).toContainText(
        '3,000.500',
      );
      await expect(page.getByTestId('rr-records-commission')).toContainText(
        '300.250',
      );
      const record = panel.locator('[data-record="pol-1"]');
      await expect(record.locator('a')).toHaveAttribute(
        'href',
        '/policies/pol-1',
      );
      await expect(record.locator('a')).toHaveText('POL-2025-0001');
      await expect(record).toContainText(LONG_NAME);
      await expect(record).toContainText('1,000.500');
      await expect(panel.locator('[data-record="pol-2"] a')).toHaveText(
        ar('m12cPolicyNoNumber'),
      );
      await expect(
        panel.locator('[data-record="pol-3"] [data-not-a-contract]'),
      ).toHaveText(ar('m12cNotCountedAsContract'));
      await expectInsideWindow(page, 'statement, the records of a figure');
      await panel.locator('[data-side-panel-close]').click();
      await expect(panel).toBeHidden();

      await page.getByTestId('rr-open-line-Motor Fleet').click();
      await expect(panel.locator('[data-record]')).toHaveCount(3);
      await panel.locator('[data-side-panel-close]').click();
      await page.getByTestId('rr-open-type-LIFE').click();
      await expect(panel.locator('[data-record]')).toHaveCount(3);
      await panel.locator('[data-side-panel-close]').click();
      await page.getByTestId('rr-open-all').click();
      await expect(panel).toContainText(ar('m12cAllOfYear'));
      await expect(panel.locator('[data-record]')).toHaveCount(3);
      expect(asked).toEqual([
        'year=2025&insurerId=ins-1',
        'year=2025&line=Motor+Fleet',
        'year=2025&type=LIFE',
        'year=2025',
      ]);
    });

    test('statement — both files download under the statement’s own name; a failed read of a figure’s records is said inside the panel', async ({
      page,
    }) => {
      await mockAuth(page, STATEMENT_READ);
      const files: string[] = [];
      await page.route(STATEMENT, async (route) => {
        const request = route.request();
        if (pathOf(request).endsWith('/file')) {
          files.push(queryOf(request).toString());
          await route.fulfill(BLOB);
          return;
        }
        if (pathOf(request).endsWith('/records')) {
          await route.fulfill(SERVER_ERROR);
          return;
        }
        await route.fulfill({ status: 200, json: statement() });
      });
      await page.goto('/regulator-returns?tab=statement');
      const name = ar('m12cStatementFileName', { السنة: 2025 });

      const excel = page.waitForEvent('download');
      await page.getByTestId('rr-statement-xlsx').click();
      expect((await excel).suggestedFilename()).toBe(`${name}.xlsx`);
      const pdf = page.waitForEvent('download');
      await page.getByTestId('rr-statement-pdf').click();
      expect((await pdf).suggestedFilename()).toBe(`${name}.pdf`);
      expect(files).toEqual(['year=2025&format=xlsx', 'year=2025&format=pdf']);

      await page.getByTestId('rr-open-type-GENERAL').click();
      const panel = page.getByTestId('rr-records-panel');
      const said = panel.locator('[data-side-panel-error]');
      await expect(said).toBeVisible();
      await expectArabic(said);
      await expect(said).not.toContainText('Internal server error');
    });

    test('statement — two hundred insurers and a very long name: the table shows its first rows, then all of them, and nothing leaves the window', async ({
      page,
    }) => {
      await mockAuth(page, STATEMENT_READ);
      const many = statement({
        byInsurer: Array.from({ length: 200 }, (_, i) => ({
          ...figures(i + 1),
          insurerId: `ins-${i + 1}`,
          insurerName: `Insurer ${i + 1}`,
          insurerNameAr: i === 0 ? LONG_NAME : `شركة تأمين تجريبية ${i + 1}`,
          sharePercent: 0.5,
        })),
      });
      await page.route(STATEMENT, (route) =>
        route.fulfill({ status: 200, json: many }),
      );
      await page.goto('/regulator-returns?tab=statement');
      const table = page.getByTestId('rr-by-insurer');
      await expect(table.locator('[data-insurer-row="ins-1"]')).toContainText(
        LONG_NAME,
      );
      await expect(table.locator('[data-insurer-row]')).toHaveCount(6);
      await expectInsideWindow(page, 'statement, a long name');

      await page.getByTestId('rr-by-insurer-all').click();
      await expect(table.locator('[data-insurer-row]')).toHaveCount(200);
      await expect(table.locator('[data-insurer-row="ins-200"]')).toContainText(
        'شركة تأمين تجريبية 200',
      );
      await expectInsideWindow(page, 'statement, 200 insurers');
    });

    // ── tab 3 — insurers and concentration ──────────────────────────────────────────────────

    test('concentration — fewer than three is said; with no percentage nothing is judged; the reasons are asked for; a reader is offered no act; an error is said in Arabic', async ({
      page,
    }) => {
      await mockAuth(page, STATEMENT_READ);
      let answer: { status: number; json: unknown } = {
        status: 200,
        json: concentration(),
      };
      await page.route(STATEMENT, (route) => route.fulfill(answer));
      await page.goto('/regulator-returns?tab=concentration');
      const tab = page.getByTestId('rr-concentration');
      await expect(page.getByTestId('rr-insurer-count')).toHaveText(
        ar('m12cDealtWith', { السنة: 2025, العدد: 2 }),
      );
      await expect(page.getByTestId('rr-fewer-than-three')).toHaveText(
        ar('m12cFewerThanThree'),
      );
      await expect(page.getByTestId('rr-threshold')).toHaveText(
        ar('m12cThresholdNone'),
      );
      await expect(page.getByTestId('rr-reasons-asked')).toContainText(
        ar('m12cReasonsAsked', { السنة: 2025 }),
      );
      await expect(page.getByTestId('rr-reasons-asked')).toContainText(
        ar('m12cReasonsAskedReader'),
      );
      await expect(page.getByTestId('rr-reasons-none')).toHaveText(
        ar('m12cReasonsNone'),
      );
      const row = tab.locator('[data-share-row="ins-1"]');
      await expect(row).toContainText('شركة التأمين الأردنية');
      await expect(row).toContainText('66.67%');
      await expect(row).toContainText('8,000.500');
      await expectAbsentWithin(tab, (t) => t.getByTestId('rr-reason-open'));
      await expectAbsentWithin(tab, (t) => t.getByTestId('rr-threshold-open'));
      await expectAbsentWithin(tab, (t) => t.getByTestId('rr-concentrated'));
      await expectInsideWindow(page, 'concentration, a reader');

      // A year with no contract: no shares, and what to do next.
      answer = {
        status: 200,
        json: concentration({
          insurerCount: 0,
          insurers: [],
          topSharePercent: null,
          reasonsAsked: false,
        }),
      };
      await page.reload();
      const empty = page.getByTestId('rr-shares-empty');
      await expect(empty).toContainText(ar('m12cSharesEmpty'));
      await expect(empty).toContainText(ar('m12cSharesEmptyNext'));

      answer = SERVER_ERROR;
      await page.reload();
      await expectLoadFailure(page, 'rr-concentration-error');

      answer = FORBIDDEN;
      await page.reload();
      await expect(page.getByTestId('rr-concentration-error')).toContainText(
        ar('m12cRefusalConcentration'),
      );
    });

    test('concentration — the percentage is said to be the office’s own; setting it sends the number and clearing it sends none; a share that reaches it is said', async ({
      page,
    }) => {
      await mockAuth(page, STATEMENT_MANAGE);
      const puts: unknown[] = [];
      let threshold: number | null = null;
      await page.route(STATEMENT, async (route) => {
        const request = route.request();
        if (request.method() === 'PUT') {
          const body = request.postDataJSON() as { percent: string | null };
          puts.push(body);
          threshold = body.percent === null ? null : Number(body.percent);
          await route.fulfill({
            status: 200,
            json: { thresholdPercent: threshold },
          });
          return;
        }
        await route.fulfill({
          status: 200,
          json: concentration({
            thresholdPercent: threshold,
            concentrated: threshold !== null,
          }),
        });
      });
      await page.goto('/regulator-returns?tab=concentration');
      await page.getByTestId('rr-threshold-open').click();
      const panel = page.getByTestId('rr-concentration-panel');
      await expect(panel).toContainText(ar('m12cThresholdOwnHint'));
      // No number yet: nothing to clear, and an empty box is asked for.
      await expectAbsentWithin(panel, (p) =>
        p.getByTestId('rr-threshold-clear'),
      );
      await panel.getByTestId('rr-threshold-save').click();
      await expect(panel.locator('[data-field-error]').first()).toBeVisible();
      expect(puts).toEqual([]);

      await panel.getByTestId('rr-field-percent').fill('40');
      await expectInsideWindow(page, 'concentration, the percentage panel');
      await panel.getByTestId('rr-threshold-save').click();
      await expect(panel).toBeHidden();
      await expect(page.getByTestId('rr-threshold')).toHaveText(
        ar('m12cThresholdOwn', { النسبة: ltrIsolate('40%') }),
      );
      await expect(page.getByTestId('rr-concentrated')).toContainText('66.67%');
      await expect(page.getByTestId('rr-concentrated')).toContainText('40%');

      await page.getByTestId('rr-threshold-open').click();
      await expect(panel.getByTestId('rr-field-percent')).toHaveValue('40');
      await panel.getByTestId('rr-threshold-clear').click();
      await expect(panel).toBeHidden();
      await expect(page.getByTestId('rr-threshold')).toHaveText(
        ar('m12cThresholdNone'),
      );
      expect(puts).toEqual([{ percent: '40' }, { percent: null }]);
    });

    test('concentration — the reasons need ten characters; a refusal is drawn inside the panel and the text stays; once written they are listed with who, when and what they were written against', async ({
      page,
    }) => {
      await mockAuth(page, STATEMENT_MANAGE);
      const posts: unknown[] = [];
      const REASON =
        'يتعامل المكتب مع شركتين لأن بقية الشركات لا تقبل تأمين الأساطيل.';
      await page.route(STATEMENT, async (route) => {
        const request = route.request();
        if (request.method() === 'POST') {
          posts.push(request.postDataJSON());
          await route.fulfill(
            posts.length === 1
              ? refusal('REGULATORY_YEAR_OUT_OF_RANGE')
              : { status: 201, json: { id: 'reason-1' } },
          );
          return;
        }
        await route.fulfill({
          status: 200,
          json:
            posts.length < 2
              ? concentration()
              : concentration({
                  reasonsAsked: false,
                  reasons: [
                    {
                      id: 'reason-1',
                      reason: REASON,
                      insurerCountAtWriting: 2,
                      topSharePercentAtWriting: 66.67,
                      thresholdPercentAtWriting: null,
                      writtenByName: 'لينا حداد',
                      writtenAt: '2026-12-27T08:00:00.000Z',
                    },
                  ],
                }),
        });
      });
      await page.goto('/regulator-returns?tab=concentration');
      await expect(page.getByTestId('rr-reasons-asked')).not.toContainText(
        ar('m12cReasonsAskedReader'),
      );
      await page.getByTestId('rr-reason-open').click();
      const panel = page.getByTestId('rr-concentration-panel');
      const box = panel.getByTestId('rr-field-reason');
      await box.pressSequentially('قصير');
      await panel.getByTestId('rr-reason-save').click();
      await expect(panel.locator('[data-field-error]').first()).toBeVisible();
      expect(posts).toEqual([]);

      await box.fill(REASON);
      await panel.getByTestId('rr-reason-save').click();
      await expect(panel.locator('[data-side-panel-error]')).toHaveText(
        ar('drRegulatoryYearOutOfRange'),
      );
      await expect(box).toHaveValue(REASON);
      await expectInsideWindow(page, 'concentration, the reasons panel');

      await panel.getByTestId('rr-reason-save').click();
      await expect(panel).toBeHidden();
      expect(posts).toEqual([
        { year: 2025, reason: REASON },
        { year: 2025, reason: REASON },
      ]);
      const written = page.locator('[data-reason="reason-1"]');
      await expect(written).toContainText(REASON);
      await expect(written).toContainText('لينا حداد');
      await expect(written).toContainText(ar('m12cAgainstCount', { العدد: 2 }));
      await expect(written).toContainText('66.67%');
      await expect(written).toContainText(ar('m12cAgainstNoThreshold'));
      await expectAbsentWithin(page.getByTestId('rr-concentration'), (t) =>
        t.getByTestId('rr-reasons-asked'),
      );
    });

    test('concentration — two hundred insurers and a very long name stay inside the window', async ({
      page,
    }) => {
      await mockAuth(page, STATEMENT_READ);
      await page.route(STATEMENT, (route) =>
        route.fulfill({
          status: 200,
          json: concentration({
            insurerCount: 200,
            fewerThanThree: false,
            insurers: Array.from({ length: 200 }, (_, i) => ({
              insurerId: `ins-${i + 1}`,
              insurerName: `Insurer ${i + 1}`,
              insurerNameAr:
                i === 0 ? LONG_NAME : `شركة تأمين تجريبية ${i + 1}`,
              contracts: 1,
              premium: '100.000',
              sharePercent: 0.5,
            })),
          }),
        }),
      );
      await page.goto('/regulator-returns?tab=concentration');
      const shares = page.getByTestId('rr-shares');
      await expect(shares.locator('[data-share-row="ins-1"]')).toContainText(
        LONG_NAME,
      );
      await page.getByTestId('rr-shares-all').click();
      await expect(shares.locator('[data-share-row]')).toHaveCount(200);
      await expectInsideWindow(page, 'concentration, 200 insurers');
    });

    // ── tab 4 — licensed lines with no business ─────────────────────────────────────────────

    test('idle lines — says once that a line is not a geographic branch; each line with its last contract, its months and its state; the figure with its article; the branches apart, as information only', async ({
      page,
    }) => {
      await mockAuth(page, SUBMISSION_READ);
      await page.route(SUBMISSIONS, (route) =>
        route.fulfill({ status: 200, json: idle() }),
      );
      await page.goto('/regulator-returns?tab=idle-lines');
      const tab = page.getByTestId('rr-idle');
      await expect(page.getByTestId('rr-idle-hint')).toHaveText(
        ar('m12cIdleHint'),
      );
      const figure = page.getByTestId('rr-idle-figure');
      await expect(figure).toContainText(
        'مدة عدم مزاولة فرع التأمين المرخَّص بالأشهر',
      );
      await expect(figure).toContainText('12');
      await expect(figure).toContainText('المادة 21/أ/10');
      await expect(tab).toContainText(ar('m12cIdleAlertFrom', { الشهر: 9 }));
      await expect(page.getByTestId('rr-idle-licence')).toContainText(
        'تجريبي/001',
      );
      await expect(page.getByTestId('rr-idle-alerting')).toHaveText(
        ar('m12cIdleAlerting', { العدد: 2 }),
      );

      const within = tab.locator('[data-idle-line="line-1"]');
      await expect(within).toContainText('تأمين المركبات');
      await expect(within).not.toContainText('Motor');
      await expect(within.locator('[data-idle-state="within"]')).toHaveText(
        ar('m12cIdleWithin'),
      );
      await expect(
        tab.locator('[data-idle-line="line-2"] [data-idle-state="alert"]'),
      ).toHaveText(ar('m12cIdleAlert'));
      const reached = tab.locator('[data-idle-line="line-3"]');
      await expect(reached).toContainText(ar('m12cIdleNeverSinceLicence'));
      await expect(reached).toContainText('23');
      await expect(reached.locator('[data-idle-state="reached"]')).toHaveText(
        ar('m12cIdleReached'),
      );

      const branches = page.getByTestId('rr-idle-branches');
      await expect(branches).toContainText(ar('m12cBranchesHeading'));
      await expect(branches).toContainText(ar('m12cBranchesInfoOnly'));
      await expect(branches.locator('[data-branch="br-1"]')).toContainText(
        'فرع إربد',
      );
      await expect(branches.locator('[data-branch="br-2"]')).toContainText(
        ar('m12cBranchNoContract'),
      );
      // Read and never edited: nothing to type in.
      await expectAbsentWithin(tab, (t) =>
        t.locator('input, textarea, select'),
      );
      await expectInsideWindow(page, 'idle lines');
    });

    test('idle lines — no licence is an empty state that links to where it is recorded; no line on it says what to add; an error is said in Arabic; a refused read names the act', async ({
      page,
    }) => {
      await mockAuth(page, SUBMISSION_MANAGE);
      let answer: { status: number; json: unknown } = {
        status: 200,
        json: idle({ licence: null, lines: [], alerting: 0, branches: [] }),
      };
      await page.route(SUBMISSIONS, (route) => route.fulfill(answer));
      await page.goto('/regulator-returns?tab=idle-lines');
      const none = page.getByTestId('rr-idle-no-licence');
      await expect(none).toContainText(ar('m12cIdleNoLicence'));
      await expect(none).toContainText(ar('m12cIdleNoLicenceNext'));
      await expect(none.locator('a')).toHaveAttribute(
        'href',
        '/regulatory-compliance',
      );
      await expect(page.getByTestId('rr-idle-branches')).toContainText(
        ar('m12cBranchesNone'),
      );
      await expectInsideWindow(page, 'idle lines, no licence');

      answer = { status: 200, json: idle({ lines: [], alerting: 0 }) };
      await page.reload();
      const empty = page.getByTestId('rr-idle-empty');
      await expect(empty).toContainText(ar('m12cIdleNoLines'));
      await expect(empty).toContainText(ar('m12cIdleNoLinesNext'));

      answer = SERVER_ERROR;
      await page.reload();
      await expectLoadFailure(page, 'rr-idle-error');

      answer = FORBIDDEN;
      await page.reload();
      await expect(page.getByTestId('rr-idle-error')).toContainText(
        ar('m12cRefusalIdle'),
      );
    });

    test('idle lines — two hundred lines and a very long name stay inside the window', async ({
      page,
    }) => {
      await mockAuth(page, SUBMISSION_READ);
      await page.route(SUBMISSIONS, (route) =>
        route.fulfill({
          status: 200,
          json: idle({
            lines: Array.from({ length: 200 }, (_, i) => ({
              scopeLineId: `line-${i + 1}`,
              nameAr: i === 0 ? LONG_NAME : `فرع تأمين تجريبي ${i + 1}`,
              nameEn: `Line ${i + 1}`,
              category: 'GENERAL',
              lastContractOn: '2026-05-01',
              countedFrom: '2026-05-01',
              monthsIdle: 7,
              alert: false,
              reachedLegalPeriod: false,
            })),
            branches: [
              { branchId: 'br-1', name: LONG_NAME, lastContractOn: null },
            ],
          }),
        }),
      );
      await page.goto('/regulator-returns?tab=idle-lines');
      const tab = page.getByTestId('rr-idle');
      await expect(tab.locator('[data-idle-line="line-1"]')).toContainText(
        LONG_NAME,
      );
      await page.getByTestId('rr-idle-all').click();
      await expect(tab.locator('[data-idle-line]')).toHaveCount(200);
      await expectInsideWindow(page, 'idle lines, 200 lines');
    });

    // ── tab 5 — insurer violations ──────────────────────────────────────────────────────────

    test('violations — loading says so; an empty register says what to do next, to a recorder and to a reader; an error is said in Arabic; a refused read names the act', async ({
      page,
    }) => {
      await mockAuth(page, VIOLATION_MANAGE);
      const held = heldRoute((route) =>
        route.fulfill({ status: 200, json: violations([]) }),
      );
      let answer: { status: number; json: unknown } | null = null;
      await page.route(VIOLATIONS, async (route) => {
        if (answer === null) await held.handler(route);
        else await route.fulfill(answer);
      });
      await page.goto('/regulator-returns');
      const main = page.locator('main');
      await expect(
        main
          .locator('[role="status"]')
          .filter({ hasText: ar('commonLoading') }),
      ).toBeVisible();
      await expectAbsentWithin(main, (m) => m.getByTestId('rr-violation-new'));
      held.release();

      const empty = page.getByTestId('rr-violations-empty');
      await expect(empty).toContainText(ar('m12cViolationsEmpty'));
      await expect(empty).toContainText(ar('m12cViolationsEmptyNext'));
      await expect(page.getByTestId('rr-violation-new')).toHaveText(
        ar('m12cNewViolation'),
      );
      await expect(page.getByTestId('rr-violations-notice')).toHaveText(
        ar('m12cViolationsNotice'),
      );
      await expectInsideWindow(page, 'violations, empty');

      answer = SERVER_ERROR;
      await page.reload();
      await expectLoadFailure(page, 'rr-violations-error');

      answer = FORBIDDEN;
      await page.reload();
      await expect(page.getByTestId('rr-violations-error')).toContainText(
        ar('m12cRefusalViolations'),
      );

      await mockAuth(page, VIOLATION_READ);
      answer = { status: 200, json: violations([]) };
      await page.goto('/regulator-returns');
      await expect(page.getByTestId('rr-violations-empty')).toContainText(
        ar('m12cViolationsEmptyNextReader'),
      );
      await expectAbsentWithin(page.locator('main'), (m) =>
        m.getByTestId('rr-violation-new'),
      );
    });

    test('violations — a late notice shows its dates and its days against the figure; an untold one says for how long; a told one says when and opens its paper; a reader is offered no act', async ({
      page,
    }) => {
      await mockAuth(page, VIOLATION_READ);
      const rows = [
        violation(1),
        violation(2, {
          kind: 'OTHER',
          event: 'رفضت الشركة تسليم نسخة من الوثيقة للعميل.',
          contractEndsOn: null,
          noticeReceivedOn: null,
          noticeDaysBeforeEnd: null,
          reportedOn: '2026-07-01',
          daysKnownUnreported: null,
          hasPaper: true,
          reportRecordedByName: 'سامر العلي',
        }),
      ];
      await page.route(VIOLATIONS, async (route) => {
        if (pathOf(route.request()).endsWith('/paper')) {
          await route.fulfill(BLOB);
          return;
        }
        await route.fulfill({ status: 200, json: violations(rows) });
      });
      await page.goto('/regulator-returns');
      const figure = page.getByTestId('rr-notice-figure');
      await expect(figure).toContainText('أيام إشعار التجديد قبل انتهاء العقد');
      await expect(figure).toContainText('المادة 15/ص');
      await expect(page.getByTestId('rr-violations-unreported')).toHaveText(
        ar('m12cUnreportedCount', { العدد: 1 }),
      );

      const late = page.locator('[data-violation="vio-1"]');
      await expect(late).toContainText('شركة التأمين الأردنية');
      await expect(late).not.toContainText('Jordan Insurance Company');
      await expect(late.locator('[data-violation-kind]')).toHaveText(
        ar('m12cKindLateNotice'),
      );
      await expect(late.locator('[data-notice-days="10"]')).toContainText(
        ar('m12cNoticeDaysBefore', { الأيام: '10 أيام' }),
      );
      await expect(late.locator('[data-notice-days="10"]')).toContainText(
        ar('m12cNoticeDaysAsked', { الأيام: '30 يوماً' }),
      );
      await expect(late.locator('[data-report-line]')).toHaveText(
        ar('m12cNotReportedSince', { الأيام: 189 }),
      );

      const other = page.locator('[data-violation="vio-2"]');
      await expect(other.locator('[data-violation-kind]')).toHaveText(
        ar('m12cKindOther'),
      );
      await expectAbsentWithin(other, (o) => o.locator('[data-notice-days]'));
      await expect(other.locator('[data-reported="yes"]')).toHaveText(
        ar('m12cReportedBadge'),
      );
      await expect(other.locator('[data-report-line]')).toContainText(
        ar('m12cReportRecordedBy', { الاسم: 'سامر العلي' }),
      );
      const download = page.waitForEvent('download');
      await other.getByTestId('rr-violation-paper-vio-2').click();
      expect((await download).suggestedFilename()).toBe(
        `${ar('m12cViolationPaperName')}.pdf`,
      );

      const tab = page.getByTestId('rr-violations');
      await expectAbsentWithin(tab, (t) => t.getByTestId('rr-violation-new'));
      await expectAbsentWithin(tab, (t) =>
        t.locator('[data-testid^="rr-violation-report-"]'),
      );
      await expectInsideWindow(page, 'violations, two rows');
    });

    test('violations — a late notice: the insurer is found by search and is asked for; the two notice dates are asked for; a refusal is drawn inside the panel and what was typed stays; a save lists it', async ({
      page,
    }) => {
      await mockAuth(page, VIOLATION_MANAGE);
      const posts: string[] = [];
      const EVENT = 'وصل إشعار التجديد قبل انتهاء العقد بعشرة أيام فقط.';
      await page.route(VIOLATIONS, async (route) => {
        const request = route.request();
        if (pathOf(request).endsWith('/insurers')) {
          await route.fulfill({ status: 200, json: INSURERS });
          return;
        }
        if (request.method() === 'POST') {
          posts.push(bodyOf(request));
          await route.fulfill(
            posts.length === 1
              ? refusal('INSURER_VIOLATION_NOTICE_NOT_LATE', {
                  days: 40,
                  min: 30,
                })
              : { status: 201, json: violations([violation(1)]) },
          );
          return;
        }
        await route.fulfill({ status: 200, json: violations([]) });
      });
      await page.goto('/regulator-returns');
      await page.getByTestId('rr-violation-new').click();
      const panel = page.getByTestId('rr-violation-panel');
      const pick = panel.getByTestId('rr-field-insurer');
      await openDropdown(pick);
      await expect(pick.locator('[data-pick-option]')).toHaveCount(3);
      await expect(pick.locator('[data-pick-option="ins-3"]')).toContainText(
        LONG_NAME,
      );
      await expectInsideWindow(page, 'violations, the new panel');

      // Nothing filled: the insurer and the boxes are each asked for, and nothing is sent.
      await panel.getByTestId('rr-violation-save').click();
      await expect(
        panel.getByTestId('rr-field-insurer-box').locator('[data-field-error]'),
      ).toHaveText(ar('m12cInsurerRequired'));
      expect(posts).toEqual([]);

      await openDropdown(pick);
      await pick.locator('[data-pick-search]').fill('التأمين الأردنية');
      await expect(pick.locator('[data-pick-option]')).toHaveCount(1);
      await pick.locator('[data-pick-option="ins-1"]').click();
      await panel.getByTestId('rr-field-event').fill(EVENT);
      await panel.getByTestId('rr-field-knownOn').fill('2026-06-21');
      // The late-notice kind asks for its two dates.
      await panel.getByTestId('rr-violation-save').click();
      await expect(panel.locator('[data-field-error]').first()).toBeVisible();
      expect(posts).toEqual([]);
      await panel.getByTestId('rr-field-contractEndsOn').fill('2026-06-30');
      await panel.getByTestId('rr-field-noticeReceivedOn').fill('2026-06-20');

      await panel.getByTestId('rr-violation-save').click();
      await expect(panel.locator('[data-side-panel-error]')).toBeVisible();
      await expectArabic(panel.locator('[data-side-panel-error]'));
      await expect(panel.locator('[data-side-panel-error]')).not.toContainText(
        'English from the server',
      );
      await expect(panel.getByTestId('rr-field-event')).toHaveValue(EVENT);
      await expect(panel.getByTestId('rr-field-knownOn')).toHaveValue(
        '2026-06-21',
      );
      await expect(pick.locator('[data-pick-open]')).toHaveAttribute(
        'data-pick-chosen',
        'ins-1',
      );

      await panel.getByTestId('rr-violation-save').click();
      await expect(panel).toBeHidden();
      await expect(page.getByTestId('rr-violations-message')).toHaveText(
        ar('m12cSaved'),
      );
      expect(posts).toHaveLength(2);
      expect(field(posts[1], 'insurerId')).toBe('ins-1');
      expect(field(posts[1], 'kind')).toBe('LATE_RENEWAL_NOTICE');
      expect(field(posts[1], 'contractEndsOn')).toBe('2026-06-30');
      expect(field(posts[1], 'noticeReceivedOn')).toBe('2026-06-20');
      expect(field(posts[1], 'knownOn')).toBe('2026-06-21');
      expect(field(posts[1], 'reportedOn')).toBeNull();
      await expect(page.locator('[data-violation="vio-1"]')).toBeVisible();
    });

    test('violations — another kind asks for no notice dates and may carry the day the Central Bank was told with its paper', async ({
      page,
    }) => {
      await mockAuth(page, VIOLATION_MANAGE);
      const posts: string[] = [];
      await page.route(VIOLATIONS, async (route) => {
        const request = route.request();
        if (pathOf(request).endsWith('/insurers')) {
          await route.fulfill({ status: 200, json: INSURERS });
          return;
        }
        if (request.method() === 'POST') {
          posts.push(bodyOf(request));
          await route.fulfill({
            status: 201,
            json: violations([
              violation(2, {
                kind: 'OTHER',
                contractEndsOn: null,
                noticeReceivedOn: null,
                noticeDaysBeforeEnd: null,
                reportedOn: '2026-07-01',
                daysKnownUnreported: null,
                hasPaper: true,
              }),
            ]),
          });
          return;
        }
        await route.fulfill({ status: 200, json: violations([]) });
      });
      await page.goto('/regulator-returns');
      await page.getByTestId('rr-violation-new').click();
      const panel = page.getByTestId('rr-violation-panel');
      await (
        await openDropdown(panel.getByTestId('rr-field-insurer'))
      )
        .locator('[data-pick-option="ins-2"]')
        .click();
      await panel.getByTestId('rr-field-kind').selectOption('OTHER');
      await expectAbsentWithin(panel, (p) =>
        p.getByTestId('rr-field-contractEndsOn'),
      );
      await expectAbsentWithin(panel, (p) =>
        p.getByTestId('rr-field-noticeReceivedOn'),
      );
      await panel
        .getByTestId('rr-field-event')
        .fill('رفضت الشركة تسليم نسخة من الوثيقة للعميل.');
      await panel.getByTestId('rr-field-knownOn').fill('2026-06-21');
      await panel.getByTestId('rr-field-reportedOn').fill('2026-07-01');
      await panel.getByTestId('rr-field-paper').setInputFiles(pdfFile());
      await panel.getByTestId('rr-violation-save').click();
      await expect(panel).toBeHidden();
      expect(posts).toHaveLength(1);
      expect(field(posts[0], 'kind')).toBe('OTHER');
      expect(field(posts[0], 'insurerId')).toBe('ins-2');
      expect(field(posts[0], 'contractEndsOn')).toBeNull();
      expect(field(posts[0], 'reportedOn')).toBe('2026-07-01');
      expect(posts[0]).toContain('filename=');
      // Told already: the act is not offered on the row.
      const row = page.locator('[data-violation="vio-2"]');
      await expect(row.locator('[data-reported="yes"]')).toBeVisible();
      await expectAbsentWithin(row, (r) =>
        r.getByTestId('rr-violation-report-vio-2'),
      );
    });

    test('violations — telling the Central Bank is recorded once: a refusal is drawn inside the panel and the date stays; after a save the act is gone from the row', async ({
      page,
    }) => {
      await mockAuth(page, VIOLATION_MANAGE);
      const posts: { path: string; body: string }[] = [];
      await page.route(VIOLATIONS, async (route) => {
        const request = route.request();
        if (request.method() === 'POST') {
          posts.push({ path: pathOf(request), body: bodyOf(request) });
          await route.fulfill(
            posts.length === 1
              ? refusal('INSURER_VIOLATION_ALREADY_REPORTED')
              : {
                  status: 201,
                  json: violations([
                    violation(1, {
                      reportedOn: '2026-07-02',
                      daysKnownUnreported: null,
                      hasPaper: true,
                      reportRecordedByName: 'لينا حداد',
                    }),
                  ]),
                },
          );
          return;
        }
        await route.fulfill({ status: 200, json: violations([violation(1)]) });
      });
      await page.goto('/regulator-returns');
      await page.getByTestId('rr-violation-report-vio-1').click();
      const panel = page.getByTestId('rr-violation-panel');
      await expect(panel).toContainText(ar('m12cReportOnce'));
      await expect(panel).toContainText('شركة التأمين الأردنية');

      // No date: asked for, and nothing is sent.
      await panel.getByTestId('rr-violation-save').click();
      await expect(panel.locator('[data-field-error]').first()).toBeVisible();
      expect(posts).toEqual([]);
      // A day before the office knew is refused by the box itself.
      await panel.getByTestId('rr-field-reportedOn').fill('2026-06-01');
      await panel.getByTestId('rr-violation-save').click();
      await expect(panel.locator('[data-field-error]').first()).toBeVisible();
      expect(posts).toEqual([]);

      await panel.getByTestId('rr-field-reportedOn').fill('2026-07-02');
      await panel.getByTestId('rr-field-paper').setInputFiles(pdfFile());
      await panel.getByTestId('rr-violation-save').click();
      await expect(panel.locator('[data-side-panel-error]')).toHaveText(
        ar('drInsurerViolationAlreadyReported'),
      );
      await expect(panel.getByTestId('rr-field-reportedOn')).toHaveValue(
        '2026-07-02',
      );
      await expectInsideWindow(page, 'violations, the report panel');

      await panel.getByTestId('rr-violation-save').click();
      await expect(panel).toBeHidden();
      expect(posts.map((p) => p.path)).toEqual([
        '/insurer-violations/vio-1/report',
        '/insurer-violations/vio-1/report',
      ]);
      expect(field(posts[1].body, 'reportedOn')).toBe('2026-07-02');
      expect(posts[1].body).toContain('filename=');
      const row = page.locator('[data-violation="vio-1"]');
      await expect(row.locator('[data-report-line]')).toContainText(
        ar('m12cReportRecordedBy', { الاسم: 'لينا حداد' }),
      );
      await expectAbsentWithin(row, (r) =>
        r.getByTestId('rr-violation-report-vio-1'),
      );
    });

    test('violations — two hundred rows and a very long insurer name stay inside the window', async ({
      page,
    }) => {
      await mockAuth(page, VIOLATION_MANAGE);
      const rows = Array.from({ length: 200 }, (_, i) =>
        violation(i + 1, {
          insurerNameAr: i === 0 ? LONG_NAME : `شركة تأمين تجريبية ${i + 1}`,
        }),
      );
      await page.route(VIOLATIONS, (route) =>
        route.fulfill({ status: 200, json: violations(rows) }),
      );
      await page.goto('/regulator-returns');
      const list = page.getByTestId('rr-violations-list');
      await expect(list.locator('[data-violation="vio-1"]')).toContainText(
        LONG_NAME,
      );
      await expect(list.locator('[data-violation]')).toHaveCount(25);
      await expectInsideWindow(page, 'violations, a long name');
      await page.getByTestId('rr-violations-all').click();
      await expect(list.locator('[data-violation]')).toHaveCount(200);
      await expectInsideWindow(page, 'violations, 200 rows');
    });
  });
}
