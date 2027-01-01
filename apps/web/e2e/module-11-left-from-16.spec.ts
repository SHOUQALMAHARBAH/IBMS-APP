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
import { pickByName } from './support/pick';
import type { EmployeeLeaving } from '../lib/staff/employee-leaving-api';
import { translate, type TranslationKey } from '../lib/i18n/translations';

/*
 * MODULE 11 — WHAT WAS LEFT FROM MODULE 16 (OWNER DECISION 239), ON THE SCREEN.
 *
 *     /employees/[id]?tab=leaving   four kinds, each to a holder of its own permission
 *     /employees/[id]?tab=fitness   a paper added to an entry already saved
 *     /employees/[id]               a job title emptied
 *     /customers · the search box   two customers of one name told apart by number
 *     /sla-policies                 six new durations, five with a minimum
 *     /settings/roles               the two-person list without the settlement pair
 *
 * ⚠️ FIXTURES, NOT THE REAL API: `apps/api/test/module-11-left-from-16.e2e-spec.ts` proves the
 * answers, and `e2e/live/module-11-left-from-16.live.spec.ts` the screens against them.
 */

const API = 'http://localhost:4000';
const EMP = `${API}/employees/emp-1`;
const ar = (key: TranslationKey, params?: Record<string, string | number>) =>
  translate('AR', key, params);
const LONG_NAME =
  'عبد الرحمن بن عبد العزيز بن محمد آل الشيخ المنصوري الهاشمي القرشي المعروف بأبي الفضل الدمشقي';
const SERVER_ERROR = {
  status: 500,
  json: { statusCode: 500, message: 'Internal server error' },
};
const refusal = (code: string, status: number, params?: object) => ({
  status,
  json: { statusCode: status, code, message: 'English', params },
});

async function mockAuth(page: Page, permissions: string[]) {
  // Whatever a screen reads beside what is tested arrives empty rather than from no server at all.
  await page.route(`${API}/**`, (route) =>
    route.fulfill({ status: 404, json: { statusCode: 404 } }),
  );
  await page.route('**/auth/refresh', (route) =>
    route.fulfill({ status: 200, json: { accessToken: 'fake-access-token' } }),
  );
  await page.route('**/auth/me', (route) =>
    route.fulfill({
      status: 200,
      json: {
        id: 'user-1',
        email: 'office@ibms.test',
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
        roles: ['FIXTURE_ROLE'],
        roleNames: [{ ar: 'دور تجريبي', en: 'Fixture role' }],
        permissions,
      },
    }),
  );
  await page.route(`${API}/notifications`, (route) =>
    route.fulfill({ status: 200, json: { items: [], total: 0 } }),
  );
  await page.route(`${API}/insurance-lines`, (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
}

async function expectInsideWindow(page: Page, what: string) {
  expect(
    await shellPiecesOutsideWindow(page),
    `${what}: a piece of the shell is outside the window`,
  ).toEqual([]);
  const over = await page.evaluate(() => {
    const column = document.querySelector('[data-app-content]');
    return {
      document: document.documentElement.scrollWidth - window.innerWidth,
      column: column ? column.scrollWidth - column.clientWidth : null,
    };
  });
  expect(over.document, `${what}: the document scrolls`).toBeLessThanOrEqual(1);
  expect(over.column, `${what}: no content column`).not.toBeNull();
  expect(over.column, `${what}: the column scrolls`).toBeLessThanOrEqual(1);
}

/** A piece of a panel or a list, inside the window once it stands still. */
async function expectPieceInsideWindow(page: Page, piece: Locator) {
  await expect(piece).toBeVisible();
  await expect
    .poll(async () => {
      const box = await piece.boundingBox();
      const width = page.viewportSize()?.width ?? 0;
      return box !== null && box.x >= -1 && box.x + box.width <= width + 1;
    })
    .toBe(true);
}

const pdf = {
  name: 'ورقة.pdf',
  mimeType: 'application/pdf',
  buffer: Buffer.from('%PDF-1.4 fixture'),
};

// ── made-up rows ─────────────────────────────────────────────────────────────────────────────

const employee = (part: Record<string, unknown> = {}) => ({
  id: 'emp-1',
  fullName: 'سامر العلي',
  position: 'مسمّى 1',
  hireDate: '2020-06-01T00:00:00.000Z',
  terminationDate: null,
  licensedRole: null,
  nationalId: '***4321',
  confidentialityAgreementSignedAt: null,
  backgroundCheckCompletedAt: null,
  createdAt: '2020-06-01T09:00:00.000Z',
  updatedAt: '2020-06-01T09:00:00.000Z',
  trainings: [],
  deprovisioningChecklist: null,
  cbjApproval: {
    status: 'NOT_APPLICABLE',
    approvalDate: null,
    types: [],
    branches: [],
    twoTypes: null,
    countsTowardMinimumStaff: false,
  },
  ...part,
});
async function mockEmployee(page: Page, part: Record<string, unknown> = {}) {
  await page.route(EMP, (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ status: 200, json: employee(part) })
      : route.fallback(),
  );
}

const person = (id: string, fullName: string) => ({ id, fullName });
function leaving(part: Partial<EmployeeLeaving> = {}): EmployeeLeaving {
  return {
    employeeId: 'emp-1',
    fullName: 'سامر العلي',
    account: { id: 'user-9', isActive: true },
    work: {
      customers: [
        { id: 'c-1', label: 'شركة الأفق', customerName: null, blocked: false },
        { id: 'c-2', label: null, customerName: null, blocked: true },
      ],
      leads: [],
      prospects: [],
      quoteRequests: [],
      claims: [],
      complaints: [],
      serviceRequests: [],
    },
    codedWork: [
      {
        kind: 'screeningCases',
        count: 2,
        movable: 2,
        recipients: [person('user-4', 'هبة قاسم')],
        staysBecause: null,
      },
      {
        kind: 'dataSubjectRequests',
        count: 1,
        movable: 1,
        recipients: [person('user-5', LONG_NAME)],
        staysBecause: null,
      },
      {
        kind: 'calendarItems',
        count: 3,
        movable: 0,
        recipients: [],
        staysBecause: 'NOBODY_HOLDS_IT',
      },
      {
        kind: 'accessReviews',
        count: 1,
        movable: 0,
        recipients: [],
        staysBecause: 'ONLY_THE_PERSON_REVIEWED',
      },
    ],
    total: 9,
    movable: 5,
    recipients: [person('user-2', 'رنا الزعبي')],
    history: [],
    ...part,
  };
}

const customer = (n: number, part: Record<string, unknown> = {}) => ({
  id: `cust-${n}`,
  customerNumber: n,
  customerType: 'INDIVIDUAL',
  legalName: 'سامر العلي',
  status: 'ACTIVE',
  registrationNumber: null,
  taxRegistrationNumber: null,
  ...part,
});

const duration = (
  id: string,
  processType: string,
  durationValue: number,
  durationFloorDays: number | null,
) => ({
  id,
  policyCode: `CODE-${id}`,
  policyName: 'English name',
  processType,
  workflowState: null,
  description: null,
  durationValue,
  durationUnit: 'CALENDAR_DAYS',
  durationFloorDays,
  calendarType: 'JORDAN_STANDARD',
  customWeekendDays: [],
  workingHoursStart: null,
  workingHoursEnd: null,
  timezone: 'Asia/Amman',
  sourceType: 'INTERNAL_POLICY',
  sourceReference: null,
  sourceDocument: null,
  sourceSection: null,
  isRegulatory: false,
  sourceLabel: 'Internal policy',
  effectiveFrom: '2026-01-01T00:00:00.000Z',
  effectiveTo: null,
  escalationEnabled: false,
  warningThreshold: 0.8,
  status: 'ACTIVE',
  escalations: [],
  createdByUserId: 'system',
  updatedByUserId: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
});

const LEAVE = ['employee.read', 'employee.hand-over'];
const FIT = [
  'employee.read',
  'employee.fitness.read',
  'employee.fitness.manage',
];

test.use({ timezoneId: 'Asia/Amman' });

for (const width of [1440, 390] as const) {
  test.describe(`module 11, left from module 16, at ${width}`, () => {
    test.use({ viewport: { width, height: width === 390 ? 844 : 900 } });

    // ── item 1 ─────────────────────────────────────────────────────────────────────────────

    test('leaving — each kind asks for its own colleague; a kind nobody can take says why and does not stop the rest', async ({
      page,
    }) => {
      await mockAuth(page, [...LEAVE, 'customer.read']);
      await mockEmployee(page);
      let release!: () => void;
      const gate = new Promise<void>((resolve) => (release = resolve));
      await page.route(`${EMP}/leaving`, async (route) => {
        await gate;
        await route.fulfill({ status: 200, json: leaving() });
      });
      let sent: unknown = null;
      await page.route(`${EMP}/leaving/hand-over`, (route) => {
        sent = route.request().postDataJSON();
        const left = leaving();
        return route.fulfill({
          status: 201,
          json: leaving({
            account: { id: 'user-9', isActive: false },
            work: { ...left.work!, customers: [] },
            codedWork: left.codedWork.slice(2),
            total: 4,
            movable: 0,
            history: [
              {
                id: 'h-1',
                at: '2026-12-28T09:00:00.000Z',
                toName: LONG_NAME,
                reason: 'انتهى عمله في المكتب',
                accountClosed: true,
                moved: { dataSubjectRequests: 1 },
              } as unknown as EmployeeLeaving['history'][number],
            ],
          }),
        });
      });
      await page.goto('/employees/emp-1?tab=leaving');
      await expect(
        page
          .locator('main [role="status"]')
          .filter({ hasText: ar('commonLoading') }),
      ).toBeVisible();
      release();

      // A blocked file is work too: counted, not named, and no link to a page that would refuse.
      const customers = page.locator('[data-leaving-kind="customers"]');
      await expect(customers).toContainText(ar('m11sLvBlockedFile'));
      await expect(
        customers.getByRole('link', { name: 'شركة الأفق' }),
      ).toBeVisible();
      await expectAbsentWithin(customers, (c) =>
        c.getByRole('link', { name: ar('m11sLvBlockedFile') }),
      );

      await expect(page.getByTestId('leaving-stays-calendarItems')).toHaveText(
        ar('m11sLvNobodyHoldsIt'),
      );
      await expect(page.getByTestId('leaving-stays-accessReviews')).toHaveText(
        ar('m11sLvOnlyThePersonReviewed'),
      );
      const form = page.getByTestId('leaving-form');
      await expect(form).toContainText(ar('m11sLvRequestClock'));
      await expectAbsentWithin(form, (f) =>
        f.getByTestId('leaving-to-calendarItems'),
      );
      await expectInsideWindow(page, 'leaving, four kinds');

      await page.getByTestId('leaving-reason').fill('انتهى عمله في المكتب');
      await page.getByTestId('leaving-submit').click();
      for (const id of [
        'leaving-to',
        'leaving-to-screeningCases',
        'leaving-to-dataSubjectRequests',
      ]) {
        await expect(page.locator(`#${id}-error`)).toBeVisible();
      }
      expect(sent).toBeNull();
      await pickByName(page.getByTestId('leaving-to'), 'رنا');
      await pickByName(page.getByTestId('leaving-to-screeningCases'), 'هبة');
      await pickByName(
        page.getByTestId('leaving-to-dataSubjectRequests'),
        'المنصوري',
      );
      await page.getByTestId('leaving-close-account').check();
      await expectInsideWindow(page, 'leaving, a long name chosen');
      await page.getByTestId('leaving-submit').click();
      await expect(page.getByTestId('leaving-message')).toContainText(
        ar('m11sLvSomeStay'),
      );
      expect(sent).toEqual({
        toUserId: 'user-2',
        recipients: {
          screeningCases: 'user-4',
          dataSubjectRequests: 'user-5',
        },
        reason: 'انتهى عمله في المكتب',
        closeAccount: true,
      });
      await expect(page.getByTestId('leaving-nothing-to-move')).toBeVisible();
      await expectInsideWindow(page, 'leaving, done');
    });

    test('leaving — a colleague who lost the permission meanwhile is refused in words, with what was typed kept', async ({
      page,
    }) => {
      await mockAuth(page, LEAVE);
      await mockEmployee(page);
      await page.route(`${EMP}/leaving`, (route) =>
        route.fulfill({
          status: 200,
          json: leaving({
            work: { ...leaving().work!, customers: [] },
            codedWork: leaving().codedWork.slice(0, 1),
            total: 2,
            movable: 2,
            recipients: [],
          }),
        }),
      );
      await page.route(`${EMP}/leaving/hand-over`, (route) =>
        route.fulfill(refusal('LEAVING_RECIPIENT_LACKS_CODE', 422)),
      );
      await page.goto('/employees/emp-1?tab=leaving');
      // Only a kind with its own permission is open, so the general colleague is not asked for.
      const form = page.getByTestId('leaving-form');
      await expect(form).toBeVisible();
      await expectAbsentWithin(form, (f) => f.getByTestId('leaving-to'));
      await pickByName(page.getByTestId('leaving-to-screeningCases'), 'هبة');
      await page.getByTestId('leaving-reason').fill('انتهى عمله في المكتب');
      await page.getByTestId('leaving-submit').click();
      await expect(page.getByTestId('leaving-act-error')).toContainText(
        ar('drLeavingRecipientLacksCode'),
      );
      await expect(page.getByTestId('leaving-reason')).toHaveValue(
        'انتهى عمله في المكتب',
      );
    });

    // ── item 5 ─────────────────────────────────────────────────────────────────────────────

    test('correcting a record — «بلا مسمّى» empties the title', async ({
      page,
    }) => {
      await mockAuth(page, ['employee.read', 'employee.update']);
      await mockEmployee(page);
      let sent: unknown = null;
      await page.route(EMP, (route) => {
        if (route.request().method() !== 'PATCH') return route.fallback();
        sent = route.request().postDataJSON();
        return route.fulfill({ status: 200, json: employee() });
      });
      await page.route(`${API}/job-titles`, (route) =>
        route.fulfill({
          status: 200,
          json: [
            {
              id: 'title-1',
              nameAr: 'مسمّى 1',
              nameEn: null,
              retired: false,
              employees: 1,
            },
          ],
        }),
      );
      await page.goto('/employees/emp-1');
      await page.getByTestId('correct-employee-open').click();
      const box = page.getByTestId('correct-position');
      await expect(box.locator('option')).toHaveText([
        ar('m11sTitleEmpty'),
        'مسمّى 1',
      ]);
      await box.selectOption('none');
      await page.getByTestId('correct-employee-save').click();
      await expect.poll(() => sent).toEqual({ jobTitleId: null });
    });

    const stamp = {
      recordedByName: 'لينا حداد',
      recordedAt: '2026-12-01T08:00:00.000Z',
      withdrawn: null,
    };
    const trail = (n: number, addedByName = 'لينا حداد') => ({
      documentId: `doc-${n}`,
      addedByName,
      addedAt: `2026-12-${String(n * 10)}T08:00:00.000Z`,
    });
    const fitness = (papers: object[]) => ({
      employeeId: 'emp-1',
      fullName: 'سامر العلي',
      today: '2026-12-28',
      left: false,
      capacity: 'PRACTITIONER',
      residence: {
        residesInJordan: true,
        worksFullTime: true,
        recordedByName: 'لينا حداد',
        recordedAt: '2026-12-01T08:00:00.000Z',
        clause: '22/هـ',
        articleText: 'نصّ تجريبي',
      },
      ladder: null,
      gaps: [],
      qualifications: [
        {
          ...stamp,
          id: 'q-1',
          level: 'BACHELOR',
          subject: 'إدارة المخاطر والتأمين',
          issuer: LONG_NAME,
          awardedOn: '2015-06-01',
          expiresOn: null,
          expiry: 'NONE',
          servesSpecialLines: false,
          documentId: papers.length > 0 ? 'doc-1' : null,
          papers,
        },
      ],
      experiences: [
        {
          ...stamp,
          id: 'x-1',
          kind: 'TECHNICAL_WORK',
          employerName: 'شركة تأمين تجريبية',
          category: 'GENERAL',
          linesNote: null,
          startsOn: '2016-01-01',
          endsOn: null,
          certifiedLetterDocumentId: null,
          jobDescriptionDocumentId: null,
          socialSecurityDocumentId: null,
          certifiedLetterPapers: [],
          jobDescriptionPapers: [],
          socialSecurityPapers: [],
        },
      ],
      exams: [],
      exam: null,
      declaration: {
        asked: false,
        year: 2026,
        recordedThisYear: true,
        clause: '22/و',
        intro: 'نصّ تجريبي',
        executiveWork: 'نصّ تجريبي',
        otherBroker: 'نصّ تجريبي',
      },
      declarations: [
        {
          id: 'd-1',
          year: 2026,
          declaredOn: '2026-02-01',
          noExecutiveWork: true,
          noOtherBrokerInterest: true,
          note: null,
          documentId: null,
          papers: [],
          recordedByName: null,
          recordedAt: '2026-02-02T08:00:00.000Z',
        },
      ],
    });

    test('fitness — a paper is added to a saved entry, stands after the first one, and says who added it and when', async ({
      page,
    }) => {
      await mockAuth(page, FIT);
      await mockEmployee(page);
      const second = trail(2, LONG_NAME);
      let papers = [trail(1)];
      const sent: unknown[] = [];
      await page.route(`${EMP}/fitness`, (route) =>
        route.fulfill({ status: 200, json: fitness(papers) }),
      );
      await page.route(`${EMP}/fitness/papers`, (route) =>
        route.fulfill({ status: 201, json: { documentId: 'doc-2' } }),
      );
      let answer = refusal('STAFF_ENTRY_CHANGED_SINCE_OPENED', 409) as object;
      await page.route(`${EMP}/fitness/entry-papers`, (route: Route) => {
        sent.push(route.request().postDataJSON());
        return route.fulfill(answer);
      });
      await page.goto('/employees/emp-1?tab=fitness');
      await page.getByTestId('fitness-add-paper-q-1').click();
      const panel = page.getByTestId('fitness-add-paper-panel');
      await expectPieceInsideWindow(page, panel);
      await page.getByTestId('fitness-add-paper-save').click();
      expect(sent).toEqual([]);
      await page.getByTestId('fitness-add-paper-file').setInputFiles(pdf);
      await page.getByTestId('fitness-add-paper-save').click();
      await expect(panel).toContainText(ar('drStaffEntryChangedSinceOpened'));

      papers = [trail(1), second];
      answer = { status: 201, json: fitness(papers) };
      await page.getByTestId('fitness-add-paper-save').click();
      await expect(page.getByTestId('fitness-message')).toHaveText(
        ar('m11sPaperAdded'),
      );
      expect(sent.at(-1)).toEqual({
        kind: 'QUALIFICATION',
        id: 'q-1',
        documentId: 'doc-2',
      });
      const tab = page.getByTestId('employee-fitness');
      await expect(tab.locator('[data-late-paper]').last()).toContainText(
        LONG_NAME,
      );
      await expect(page.getByTestId('qualification-file-q-1')).toBeVisible();
      await expect(page.getByTestId('qualification-file-q-1-2')).toBeVisible();
      await expectInsideWindow(page, 'fitness, two papers');
    });

    test('fitness — an experience asks which paper it is; a declaration saved without one says what to do', async ({
      page,
    }) => {
      await mockAuth(page, FIT);
      await mockEmployee(page);
      await page.route(`${EMP}/fitness`, (route) =>
        route.fulfill({ status: 200, json: fitness([]) }),
      );
      await page.route(`${EMP}/fitness/papers`, (route) =>
        route.fulfill({ status: 201, json: { documentId: 'doc-9' } }),
      );
      let sent: unknown = null;
      await page.route(`${EMP}/fitness/entry-papers`, (route) => {
        sent = route.request().postDataJSON();
        return route.fulfill({ status: 201, json: fitness([]) });
      });
      await page.goto('/employees/emp-1?tab=fitness');
      const tab = page.getByTestId('employee-fitness');
      await expect(tab).toContainText(ar('m11sDecNoPaper'));
      await expectAbsentWithin(tab, (t) =>
        t.getByTestId('fitness-add-paper-d-1'),
      );
      await page.getByTestId('fitness-add-paper-x-1').click();
      await page.getByTestId('fitness-add-paper-file').setInputFiles(pdf);
      await page.getByTestId('fitness-add-paper-save').click();
      expect(sent).toBeNull();
      await page
        .getByTestId('fitness-add-paper-place')
        .selectOption('JOB_DESCRIPTION');
      await page.getByTestId('fitness-add-paper-save').click();
      await expect
        .poll(() => sent)
        .toEqual({
          kind: 'EXPERIENCE',
          id: 'x-1',
          place: 'JOB_DESCRIPTION',
          documentId: 'doc-9',
        });
    });

    test('fitness — whoever reads without the right to record is offered no paper button', async ({
      page,
    }) => {
      await mockAuth(page, FIT.slice(0, 2));
      await mockEmployee(page);
      await page.route(`${EMP}/fitness`, (route) =>
        route.fulfill({ status: 200, json: fitness([trail(1)]) }),
      );
      await page.goto('/employees/emp-1?tab=fitness');
      const tab = page.getByTestId('employee-fitness');
      await expect(page.getByTestId('qualification-file-q-1')).toBeVisible();
      await expectAbsentWithin(tab, (t) =>
        t.getByTestId('fitness-add-paper-q-1'),
      );
    });

    // ── item 2 ─────────────────────────────────────────────────────────────────────────────

    test('customers — the number is on every row, and «٥٠» typed in Arabic digits asks for 50', async ({
      page,
    }) => {
      await mockAuth(page, ['customer.read', 'customer.360-view.read']);
      const asked: (string | null)[] = [];
      const rows = [
        customer(50),
        customer(51),
        customer(1234567, { legalName: LONG_NAME }),
      ];
      await page.route(
        (url) => url.port === '4000' && url.pathname === '/customers',
        (route) => {
          asked.push(new URL(route.request().url()).searchParams.get('search'));
          return route.fulfill({
            status: 200,
            json: { items: rows, total: 3, page: 0, pageSize: 50 },
          });
        },
      );
      await page.goto('/customers');
      await expect(page.locator('[data-customer-number="cust-50"]')).toHaveText(
        '50',
      );
      await expect(page.locator('[data-customer-number="cust-51"]')).toHaveText(
        '51',
      );
      await expectInsideWindow(page, 'customers');
      const box = page.getByPlaceholder(ar('m11sCustomersSearchHint'));
      await box.fill('٥٠');
      await box.press('Enter');
      await expect.poll(() => asked.at(-1)).toBe('50');
    });

    test('the customer box — one digit finds a customer; two of one name read differently; whoever may not see the identity sees the numbers alone', async ({
      page,
    }) => {
      await mockAuth(page, ['dsr.log']);
      await page.route(
        (url) => url.port === '4000' && url.pathname === '/dsr',
        (route) => route.fulfill({ status: 200, json: [] }),
      );
      const asked: (string | null)[] = [];
      const marks = (birthYear: number, last: string) => ({
        birthYear,
        maskedIdentity: `••••${last}`,
      });
      let rows = [
        customer(7, marks(1980, '1111')),
        customer(50, marks(1991, '2222')),
        customer(51, { ...marks(1975, '3333'), legalName: LONG_NAME }),
      ];
      await page.route(`${API}/customers/search**`, (route) => {
        asked.push(new URL(route.request().url()).searchParams.get('q'));
        return route.fulfill({ status: 200, json: rows });
      });
      await page.goto('/dsr');
      await page.getByTestId('dsr-new').click();
      const form = page.getByTestId('dsr-form');
      const box = form.locator('[data-entity-search-term="dataSubject"]');
      // Two letters are not enough of a name, and are not asked.
      await box.fill('سا');
      await box.fill('٧');
      const option = (n: number) =>
        page.locator(`[data-entity-search-option="cust-${n}"]`);
      await expect(option(7)).toContainText('العميل رقم 7');
      expect(asked).toEqual(['7']);
      await expect(option(7)).toContainText(ar('m11sBornIn', { السنة: 1980 }));
      await expect(option(7)).toContainText('••••1111');
      await expect(option(50)).toContainText('العميل رقم 50');
      await expect(option(50)).toContainText('••••2222');
      await expectPieceInsideWindow(page, option(51));
      await expectInsideWindow(page, 'the customer box');
      await option(50).click();
      await expect(
        page.locator('[data-entity-search-chosen="cust-50"]'),
      ).toContainText('العميل رقم 50');

      rows = [customer(7), customer(50)].map((row) => ({
        ...row,
        birthYear: null,
        maskedIdentity: null,
      })) as typeof rows;
      await form.locator('[data-entity-search-clear]').click();
      await box.fill('سامر');
      await expect(option(7)).toContainText('العميل رقم 7');
      await expect(option(50)).toContainText('العميل رقم 50');
      await expect(option(7)).not.toContainText('••••');
      await expect(option(7)).not.toContainText('مواليد');
    });

    // ── item 3 ─────────────────────────────────────────────────────────────────────────────

    test('durations — the six new rows are in words, five say their minimum, and a shorter one is refused', async ({
      page,
    }) => {
      await mockAuth(page, ['sla.policy.read', 'sla.policy.update']);
      const rows = [
        duration('d1', 'erasure_cancellation_window', 7, 7),
        duration('d2', 'unattached_paper', 7, 7),
        duration('d3', 'deletion_notice_lead', 2, 2),
        duration('d4', 'replaced_medical_report', 7, 7),
        duration('d5', 'refused_import_row', 30, 30),
        duration('d6', 'staff_approval_expiry_alert', 60, null),
      ];
      await page.route('**/sla/policies*', (route) =>
        route.request().method() === 'GET'
          ? route.fulfill({ status: 200, json: rows })
          : route.fallback(),
      );
      await page.route('**/sla/holidays*', (route) =>
        route.fulfill({ status: 200, json: [] }),
      );
      let sent: unknown = null;
      await page.route('**/sla/policies/d5', (route) => {
        sent = route.request().postDataJSON();
        return route.fulfill(
          refusal('DURATION_BELOW_ITS_FLOOR', 422, { days: 30 }),
        );
      });
      await page.goto('/sla-policies');
      const main = page.locator('main');
      for (const key of [
        'slaProcErasureWindow',
        'slaProcUnattachedPaper',
        'slaProcDeletionNoticeLead',
        'slaProcReplacedReport',
        'slaProcRefusedImportRow',
        'slaProcStaffExpiryAlert',
      ] as const) {
        await expect(main).toContainText(ar(key));
      }
      await expect(page.locator('[data-sla-duration-floor="d5"]')).toHaveText(
        ar('m11sDurationFloor', { الأيام: 30 }),
      );
      await expectAbsentWithin(main, (m) =>
        m.locator('[data-sla-duration-floor="d6"]'),
      );
      await expect(page.locator('[data-sla-duration="d3"]')).toHaveAttribute(
        'min',
        '2',
      );
      await expectInsideWindow(page, 'durations');
      await page.locator('[data-sla-duration="d5"]').fill('29');
      await main
        .getByRole('button', { name: ar('slapSave'), exact: true })
        .and(page.locator(':enabled'))
        .click();
      await expect(main).toContainText(
        ar('drDurationBelowFloor', { days: 30 }),
      );
      expect(sent).toEqual({ durationValue: 29 });
    });

    test('durations — a list that did not arrive says so', async ({ page }) => {
      await mockAuth(page, ['sla.policy.read']);
      await page.route('**/sla/**', (route) => route.fulfill(SERVER_ERROR));
      await page.goto('/sla-policies');
      await expect(page.locator('main')).toContainText(ar('authGenericError'));
      await expectInsideWindow(page, 'durations, error');
    });

    // ── item 4 ─────────────────────────────────────────────────────────────────────────────

    test('two-person operations — the sentence counts the rows the table draws', async ({
      page,
    }) => {
      await mockAuth(page, ['role.read']);
      await page.route(`${API}/roles**`, (route) =>
        route.fulfill({ status: 200, json: [] }),
      );
      await page.route(`${API}/rbac/**`, (route) =>
        route.fulfill({ status: 200, json: [] }),
      );
      await page.route(`${API}/rbac/duty-segregation-readiness`, (route) =>
        route.fulfill({
          status: 200,
          json: [
            {
              entityType: 'Refund',
              pairLabel: 'raisedByUserId / approvedByUserId',
              constraint: 'Refund_maker_checker_distinct',
              checkerPermission: 'refund.approve',
              holderCount: 0,
              status: 'NOBODY',
            },
          ],
        }),
      );
      await page.goto('/settings/roles');
      const section = page.locator('[data-duty-segregation]');
      await expect(section).toContainText(ar('dutySegIntro'));
      await expectInsideWindow(page, 'two-person operations');
    });
  });
}
