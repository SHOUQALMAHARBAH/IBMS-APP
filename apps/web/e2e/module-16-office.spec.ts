import {
  expect,
  test,
  type Locator,
  type Page,
  type Request,
  type Route,
} from '@playwright/test';
import { translate, type TranslationKey } from '../lib/i18n/translations';
import type {
  OfficeStaffView,
  OfficeVacancy,
  OfficerCondition,
  PrivacyOfficer,
  PrivacyOfficerView,
  VacancyWindowView,
} from '../lib/staff/office-staff-api';
import {
  expectAbsentWithin,
  shellPiecesOutsideWindow,
} from './support/anchored';
import { pickByName } from './support/pick';

/*
 * MODULE 16 — «الكادر والشغور», the vacancy window, and what the compliance screen declares.
 *
 *     ?tab=staff       the figures of the office's staff, and who works here
 *     ?tab=vacancies   vacant posts, their clocks, their substitute and their papers
 *     ?tab=expiry      approvals and certificates that are ending
 *     ?tab=officer     the data-protection officer
 *
 * ⚠️ FIXTURES, NOT THE REAL API: every answer below is made up (`page.route`), the article texts
 * included, and they say so. What the api really sends is its own e2e suite's to prove.
 */

const WIDTHS = [1440, 390] as const;
const API = 'http://localhost:4000';
const SHOTS = process.env.M16_OFFICE_SHOTS;

const ar = (key: TranslationKey, params?: Record<string, string | number>) =>
  translate('AR', key, params);

const READ = ['office-vacancy.read', 'dpo-officer.read'];
const ALL = [
  ...READ,
  'office-vacancy.manage',
  'dpo-officer.manage',
  'declared-act.staff-vacancy.declare',
  'employee.read',
];

async function mockAuth(page: Page, permissions: string[]) {
  await page.route('**/auth/refresh', (route) =>
    route.fulfill({ status: 200, json: { accessToken: 'fake-access-token' } }),
  );
  await page.route('**/auth/me', (route) =>
    route.fulfill({
      status: 200,
      json: {
        id: 'user-1',
        email: 'admin@ibms.test',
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
}

const LONG_NAME =
  'عبد الرحمن محمد عبد الكريم أبو الهيجاء الخصاونة الفاخوري المعروف بأبي عبد الله من مكتب الوساطة في الزرقاء';
const LINES = [
  { key: 'std:motor', nameAr: 'تأمين المركبات', nameEn: 'Motor' },
  { key: 'std:medical', nameAr: 'التأمين الطبي', nameEn: 'Medical' },
];
const PEOPLE: OfficeStaffView['people'] = [
  {
    id: 'emp-1',
    fullName: 'سامي خوري',
    position: 'مدير الأعمال',
    capacity: 'BUSINESS_MANAGER',
    approvalStatus: 'CURRENT',
    lineKeys: ['std:motor', 'std:medical'],
  },
  {
    id: 'emp-2',
    fullName: 'رنا عيسى',
    position: 'وسيطة',
    capacity: 'PRACTITIONER',
    approvalStatus: 'CURRENT',
    lineKeys: ['std:motor'],
  },
  {
    id: 'emp-3',
    fullName: 'هاني الزعبي',
    position: null,
    capacity: null,
    approvalStatus: null,
    lineKeys: [],
  },
];

function vacancy(part: Partial<OfficeVacancy> = {}): OfficeVacancy {
  return {
    id: 'vac-1',
    post: 'BUSINESS_MANAGER',
    vacantSince: '2026-12-01',
    reason: 'استقال وانتهى عمله في المكتب',
    former: { id: 'emp-1', fullName: 'سامي خوري' },
    lines: LINES,
    substitute: null,
    covers: false,
    gap: 'NO_SUBSTITUTE',
    missingLines: [],
    notice: {
      clock: { dueOn: '2026-12-15', state: 'PASSED' },
      on: null,
      documentId: null,
    },
    fill: { dueOn: '2027-01-30', state: 'RUNNING' },
    lastDay: '2027-01-30',
    afterLastDay: false,
    extension: null,
    filled: null,
    recordedByName: 'لينا حداد',
    recordedAt: '2026-12-01T09:00:00.000Z',
    ...part,
  };
}

function staffView(part: Partial<OfficeStaffView> = {}): OfficeStaffView {
  return {
    today: '2026-12-28',
    figures: { noticeDays: 14, fillDays: 60, extensionDays: 30 },
    articles: {
      clocks: 'نص المادة 22/ج كما يصل من الخادم (بيانات اختبار).',
      acts: 'نص المادة 22/د كما يصل من الخادم (بيانات اختبار).',
    },
    staff: {
      insuranceTypes: 2,
      approvedAsked: 2,
      approvedRecorded: 1,
      approvedShort: 1,
      branches: 3,
      approvedEmployees: 2,
      branchesShort: 1,
      capacityNotRecorded: 1,
    },
    lines: LINES,
    people: PEOPLE,
    leavers: [],
    vacancies: [],
    expiring: [],
    ...part,
  };
}

const CONDITIONS: OfficerCondition[] = [
  'JORDANIAN',
  'GOOD_CONDUCT',
  'KNOWLEDGE_OF_THE_FIELD',
  'NO_CONFLICTING_DUTIES',
  'REPORTS_TO_TOP_MANAGEMENT',
];
function officer(part: Partial<PrivacyOfficer> = {}): PrivacyOfficer {
  return {
    id: 'dpo-1',
    placement: 'OUTSIDE',
    fullName: 'مها النابلسي',
    phone: '+962795469413',
    email: 'maha@example.test',
    address: 'عمّان، شارع الجامعة',
    startedOn: '2026-10-01',
    endedOn: null,
    account: null,
    contract: {
      signedOn: '2026-09-28',
      endsOn: '2027-01-10',
      expiry: 'ENDING',
      documentId: 'doc-contract',
    },
    unitNotice: { on: null, documentId: null },
    conditions: CONDITIONS.map((condition, i) => ({
      condition,
      met: i === 0 ? true : i === 1 ? false : null,
      evidence: i < 2 ? 'صورة الهوية' : null,
      documentId: i === 0 ? 'doc-id' : null,
      recordedByName: i < 2 ? 'لينا حداد' : null,
      recordedAt: i < 2 ? '2026-10-02T09:00:00.000Z' : null,
    })),
    recordedByName: 'لينا حداد',
    recordedAt: '2026-10-01T09:00:00.000Z',
    updatedAt: '2026-10-02T09:00:00.000Z',
    ...part,
  };
}
function officerView(
  part: Partial<PrivacyOfficerView> = {},
): PrivacyOfficerView {
  return {
    today: '2026-12-28',
    serving: officer(),
    gaps: ['UNIT_NOTICE', 'CONDITIONS', 'CONDITION_NOT_MET'],
    earlier: [],
    ...part,
  };
}

const ok = (json: unknown) => (route: Route) =>
  route.fulfill({ status: 200, json });
const refused = (code: string, status = 422, params: unknown = {}) => ({
  status,
  json: { statusCode: status, code, params, message: 'English from the server' },
});
const SERVER_ERROR = {
  status: 500,
  json: { statusCode: 500, message: 'Internal server error' },
};
const FORBIDDEN = {
  status: 403,
  json: {
    statusCode: 403,
    code: 'PERMISSION_IS_NOT_HELD',
    message: 'Forbidden resource',
  },
};
const pdf = () => ({
  name: 'كتاب.pdf',
  mimeType: 'application/pdf',
  buffer: Buffer.from('%PDF-1.4 fixture'),
});

async function mockStaff(page: Page, view: OfficeStaffView) {
  await page.route(`${API}/office-staff`, ok(view));
}
async function mockOfficer(page: Page, view: PrivacyOfficerView) {
  await page.route(`${API}/data-protection-officers`, ok(view));
}
/** One upload route; the act names the paper by the id it answers. */
async function mockPapers(page: Page, path: string, documentId: string) {
  await page.route(`${API}/${path}/papers`, ok({ documentId, fileName: 'x' }));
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
  expect(m.doc, `${what}: the DOCUMENT scrolls`).toBeLessThanOrEqual(
    m.inner + 1,
  );
  expect(m.column, `${what}: the COLUMN scrolls`).toBeLessThanOrEqual(1);
}

async function expectArabicOnly(target: Locator) {
  // A chosen file keeps its own name, ending included.
  const text = (await target.innerText()).replace(/\.pdf\b/gu, '');
  expect(text).toMatch(/[\u0600-\u06FF]/);
  expect(text, 'an English word or a stored code').not.toMatch(/[A-Za-z]{3,}/);
}

/** A dialog or a panel stands wholly inside the window once it has stopped moving. */
async function expectStandsInside(page: Page, box: Locator) {
  await expect
    .poll(async () => {
      const b = await box.boundingBox();
      const size = page.viewportSize();
      if (!b || !size) return 'no box';
      return b.x >= -1 &&
        b.y >= -1 &&
        b.x + b.width <= size.width + 1 &&
        b.y + b.height <= size.height + 1
        ? 'inside'
        : 'outside';
    })
    .toBe('inside');
}

async function shot(page: Page, name: string, width: number, full = true) {
  if (!SHOTS) return;
  await page.screenshot({
    path: `${SHOTS}/${name}-${width}.png`,
    fullPage: full,
  });
}

// Owner decision 242/5: the officer's form asks whose account an inside officer's is.
test.beforeEach(async ({ page }) => {
  await page.route(
    `${API}/data-protection-officers/accounts`,
    ok([{ id: 'u-2', fullName: 'لينا حداد' }]),
  );
});

for (const width of WIDTHS) {
  test.describe(`office staff at ${width}`, () => {
    test.use({ viewport: { width, height: 900 } });

    test('staff — figures first, the shortfall declared in words, and the people', async ({
      page,
    }) => {
      await mockAuth(page, ALL);
      await mockStaff(page, staffView());
      await page.goto('/office-staff');

      const tab = page.getByTestId('os-staff');
      await expect(page.getByTestId('os-figure-approved')).toContainText('1');
      await expect(page.getByTestId('os-short-approved')).toHaveText(
        ar('m16oApprovedShort', { العدد: 1 }),
      );
      await expect(page.getByTestId('os-short-branches')).toHaveText(
        ar('m16oBranchesShort', { العدد: 1 }),
      );
      await expectAbsentWithin(tab, (m) => m.getByTestId('os-complete'));
      const row = page.locator('[data-person="emp-2"]');
      await expect(row).toContainText(ar('m16oCapPractitioner'));
      await expect(row).toContainText('تأمين المركبات');
      await expect(row.getByRole('link')).toHaveAttribute(
        'href',
        '/employees/emp-2',
      );
      await expect(page.locator('[data-person="emp-3"]')).toContainText(
        ar('m16oCapNone'),
      );
      await expectArabicOnly(tab);
      await expectInsideWindow(page, 'staff');
      await shot(page, 'staff', width);
    });

    test('staff — complete, no licence types, nobody recorded, and a reader who opens no file', async ({
      page,
    }) => {
      await mockAuth(page, ['office-vacancy.read']);
      const none = {
        approvedAsked: 0,
        approvedRecorded: 0,
        approvedShort: 0,
        branches: 0,
        approvedEmployees: 0,
        branchesShort: 0,
        capacityNotRecorded: 0,
      };
      let view = staffView({
        staff: { ...staffView().staff, approvedShort: 0, branchesShort: 0 },
      });
      await page.route(`${API}/office-staff`, (route) =>
        route.fulfill({ status: 200, json: view }),
      );
      await page.goto('/office-staff');
      await expect(page.getByTestId('os-complete')).toBeVisible();
      await expectAbsentWithin(page.getByTestId('os-people'), (m) =>
        m.getByRole('link'),
      );
      // One family of codes: the officer's tab does not exist for him.
      await expectAbsentWithin(page.getByTestId('office-staff'), (m) =>
        m.getByRole('tab', { name: ar('m16oTabOfficer') }),
      );

      view = staffView({
        people: [],
        staff: { insuranceTypes: 0, ...none },
      });
      await page.reload();
      await expect(page.getByTestId('os-no-licence')).toBeVisible();
      await expect(page.getByTestId('os-people-empty')).toContainText(
        ar('m16oPeopleEmptyNext'),
      );
      await expectInsideWindow(page, 'staff empty');
    });

    test('loading, then an error in Arabic, then the same press reads it', async ({
      page,
    }) => {
      await mockAuth(page, ALL);
      let release!: () => void;
      const gate = new Promise<void>((resolve) => (release = resolve));
      let fail = true;
      await page.route(`${API}/office-staff`, async (route) => {
        await gate;
        await route.fulfill(
          fail ? SERVER_ERROR : { status: 200, json: staffView() },
        );
      });
      await page.goto('/office-staff');
      await expect(page.locator('main').getByText(ar('commonLoading'))).toBeVisible();
      release();
      const error = page.getByTestId('os-error');
      await expect(error).toBeVisible();
      await expectArabicOnly(error);
      await expectInsideWindow(page, 'error');
      fail = false;
      await page.getByTestId('os-error-retry').click();
      await expect(page.getByTestId('os-staff')).toBeVisible();
    });

    test('refused — by the screen and by the api, naming the permission', async ({
      page,
    }) => {
      await mockAuth(page, ['customer.read']);
      await page.goto('/office-staff');
      await expect(page.getByTestId('office-staff-refused')).toBeVisible();
      await expectArabicOnly(page.getByTestId('office-staff-refused'));

      await mockAuth(page, READ);
      await page.route(`${API}/office-staff`, (r) => r.fulfill(FORBIDDEN));
      await page.route(`${API}/data-protection-officers`, (r) =>
        r.fulfill(FORBIDDEN),
      );
      await page.goto('/office-staff');
      await expectArabicOnly(page.getByTestId('os-error'));
      await page.getByRole('tab', { name: ar('m16oTabOfficer') }).click();
      await expect(page.getByTestId('os-officer-error')).toBeVisible();
      await expectArabicOnly(page.getByTestId('os-officer-error'));
      await expectInsideWindow(page, 'refused');
    });

    test('vacancies — empty with its next step, then opening one', async ({
      page,
    }) => {
      await mockAuth(page, ALL);
      await mockStaff(page, staffView());
      let sent: Record<string, unknown> | null = null;
      let refuse = true;
      await page.route(`${API}/office-vacancies`, (route) => {
        sent = route.request().postDataJSON() as Record<string, unknown>;
        return refuse
          ? route.fulfill(SERVER_ERROR)
          : route.fulfill({
              status: 200,
              json: staffView({ vacancies: [vacancy()] }),
            });
      });
      await page.goto('/office-staff?tab=vacancies');
      await expect(page.getByTestId('os-vacancies-empty')).toContainText(
        ar('m16oVacanciesEmptyNext'),
      );
      await page.getByTestId('os-article-clocks').locator('summary').click();
      await expect(page.getByTestId('os-article-clocks')).toContainText(
        'نص المادة 22/ج',
      );
      await expectInsideWindow(page, 'vacancies empty');
      await shot(page, 'vacancies-empty', width);

      await page.getByTestId('os-vacancy-new').click();
      const panel = page.getByTestId('os-vacancy-panel');
      await panel.getByTestId('os-vacancy-save').click();
      await expect(panel).toContainText(
        ar('errChooseFromList', { الخانة: ar('m16oFieldPost') }),
      );
      expect(sent, 'nothing is sent while a box is missing').toBeNull();

      // An employee's post asks for no lines; a manager's does.
      await panel.getByTestId('os-field-post').selectOption('STAFF_MEMBER');
      await expectAbsentWithin(panel, (m) => m.getByTestId('os-field-lines'));
      await panel.getByTestId('os-field-post').selectOption('BUSINESS_MANAGER');
      await panel.getByTestId('os-field-vacantSince').fill('2026-12-01');
      await panel.getByTestId('os-field-former').selectOption('emp-1');
      await panel
        .getByTestId('os-field-reason')
        .fill('استقال وانتهى عمله في المكتب');
      await panel.getByTestId('os-vacancy-save').click();
      expect(sent, 'nothing is sent with no line ticked').toBeNull();
      await pickByName(
        panel.locator('[data-lines-field="os-field-lines"]'),
        'المركبات',
      );
      await expectStandsInside(page, panel);
      await shot(page, 'vacancy-open-panel', width, false);
      await panel.getByTestId('os-vacancy-save').click();

      // The refusal is drawn in the open panel, and what was typed is still there.
      await expect(panel.getByRole('alert')).toBeVisible();
      await expectArabicOnly(panel.getByRole('alert'));
      await expect(panel.getByTestId('os-field-reason')).toHaveValue(
        'استقال وانتهى عمله في المكتب',
      );
      refuse = false;
      await panel.getByTestId('os-vacancy-save').click();
      await expect(panel).toBeHidden();
      expect(sent).toEqual({
        post: 'BUSINESS_MANAGER',
        vacantSince: '2026-12-01',
        formerEmployeeId: 'emp-1',
        lineKeys: ['std:motor'],
        reason: 'استقال وانتهى عمله في المكتب',
      });
      await expect(page.getByTestId('os-vacancies-saved')).toBeVisible();
      await expect(page.locator('[data-vacancy="vac-1"]')).toBeVisible();
    });

    test('vacancies — the clocks, exactly what the substitute lacks, the papers, and a filled post', async ({
      page,
    }) => {
      await mockAuth(page, ALL);
      const covered = {
        id: 'emp-2',
        fullName: LONG_NAME,
        since: '2026-12-03',
        documentId: 'doc-sub',
      };
      await mockStaff(
        page,
        staffView({
          vacancies: [
            vacancy({
              substitute: covered,
              gap: 'LINES_MISSING',
              missingLines: ['التأمين الطبي'],
            }),
            vacancy({
              id: 'vac-2',
              post: 'PRACTITIONER',
              vacantSince: '2026-08-01',
              substitute: covered,
              covers: true,
              gap: null,
              afterLastDay: true,
              notice: {
                clock: { dueOn: '2026-08-15', state: 'DONE' },
                on: '2026-08-10',
                documentId: 'doc-notice',
              },
              fill: { dueOn: '2026-10-30', state: 'PASSED' },
              extension: { on: '2026-09-20', days: 30, documentId: 'doc-ext' },
            }),
            vacancy({
              id: 'vac-3',
              post: 'STAFF_MEMBER',
              lines: [],
              covers: null,
              gap: null,
              fill: null,
              notice: {
                clock: { dueOn: '2026-12-29', state: 'NEAR' },
                on: null,
                documentId: null,
              },
            }),
            vacancy({
              id: 'vac-4',
              filled: {
                on: '2026-12-20',
                by: { id: 'emp-2', fullName: 'رنا عيسى' },
                documentId: 'doc-fill',
              },
              fill: { dueOn: '2027-01-30', state: 'DONE' },
            }),
          ],
        }),
      );
      await page.route(`${API}/office-vacancies/vac-2/papers/doc-notice`, (r) =>
        r.fulfill({
          status: 200,
          contentType: 'application/pdf',
          body: '%PDF-1.4 fixture',
        }),
      );
      await page.goto('/office-staff?tab=vacancies');

      const first = page.locator('[data-vacancy="vac-1"]');
      await expect(page.getByTestId('os-gap-vac-1')).toHaveText(
        ar('m16oGapLines', { الفروع: 'التأمين الطبي' }),
      );
      await expect(first).toHaveAttribute('data-covers', 'false');
      await expect(page.getByTestId('os-clock-notice-vac-1')).toHaveAttribute(
        'data-clock',
        'PASSED',
      );
      await expect(page.getByTestId('os-acts-need-declaration')).toBeVisible();

      const second = page.locator('[data-vacancy="vac-2"]');
      await expect(second).toContainText(ar('m16oCovers'));
      await expect(second).toContainText(ar('m16oAfterTermBadge'));
      await expect(page.getByTestId('os-extension-vac-2')).toContainText('30');
      // Recorded once: neither is offered again.
      await expectAbsentWithin(second, (m) =>
        m.getByTestId('os-act-notice-vac-2'),
      );
      await expectAbsentWithin(second, (m) =>
        m.getByTestId('os-act-extension-vac-2'),
      );
      await second.getByTestId('os-paper-doc-notice').click();
      await expect(second.getByTestId('os-paper-doc-notice')).toBeEnabled();

      const employee = page.locator('[data-vacancy="vac-3"]');
      await expect(employee).toContainText(ar('m16oPostEmployee'));
      await expectAbsentWithin(employee, (m) =>
        m.getByTestId('os-act-substitute-vac-3'),
      );
      await expectAbsentWithin(employee, (m) =>
        m.getByTestId('os-clock-fill-vac-3'),
      );

      const past = page.getByTestId('os-vacancies-past');
      await expect(past).toContainText(
        ar('m16oFilledBy', { الاسم: 'رنا عيسى' }),
      );
      await expectAbsentWithin(past, (m) =>
        m.getByTestId('os-act-fill-vac-4'),
      );
      await expectArabicOnly(page.getByTestId('os-vacancies'));
      await expectInsideWindow(page, 'vacancies');
      await shot(page, 'vacancies', width);
    });

    test('vacancies — the five acts on one, each with what it asks and what it sends', async ({
      page,
    }) => {
      await mockAuth(page, ALL);
      await mockStaff(page, staffView({ vacancies: [vacancy()] }));
      await mockPapers(page, 'office-vacancies', 'doc-new');
      const sent: { path: string; body: unknown }[] = [];
      await page.route(
        new RegExp(
          `^${API}/office-vacancies/vac-1/(substitute|central-bank-notice|extension|filling|withdrawal)$`,
        ),
        (route) => {
          sent.push({
            path: new URL(route.request().url()).pathname.split('/').pop()!,
            body: route.request().postDataJSON(),
          });
          return route.fulfill({
            status: 200,
            json: staffView({ vacancies: [vacancy()] }),
          });
        },
      );
      await page.goto('/office-staff?tab=vacancies');
      const panel = page.getByTestId('os-vacancy-panel');
      const save = panel.getByTestId('os-vacancy-save');

      await page.getByTestId('os-act-substitute-vac-1').click();
      await panel.getByTestId('os-field-substitute').selectOption('emp-2');
      await panel.getByTestId('os-field-since').fill('2026-12-03');
      await panel.getByTestId('os-field-paper').setInputFiles(pdf());
      await expectStandsInside(page, panel);
      await shot(page, 'vacancy-substitute-panel', width, false);
      await save.click();
      await expect(panel).toBeHidden();

      await page.getByTestId('os-act-notice-vac-1').click();
      await panel.getByTestId('os-field-noticeOn').fill('2026-12-10');
      // The letter is asked for: without it nothing goes.
      await save.click();
      await expect(panel).toContainText(
        ar('errRequired', { الخانة: ar('m16oFieldNoticePaper') }),
      );
      await panel.getByTestId('os-field-paper').setInputFiles(pdf());
      await save.click();
      await expect(panel).toBeHidden();

      await page.getByTestId('os-act-extension-vac-1').click();
      await panel.getByTestId('os-field-extensionOn').fill('2026-12-20');
      await panel.getByTestId('os-field-days').fill('31');
      await panel.getByTestId('os-field-paper').setInputFiles(pdf());
      await save.click();
      await expect(panel).toBeVisible();
      await expectArabicOnly(panel);
      await panel.getByTestId('os-field-days').fill('30');
      await save.click();
      await expect(panel).toBeHidden();

      await page.getByTestId('os-act-fill-vac-1').click();
      await panel.getByTestId('os-field-filledOn').fill('2026-12-20');
      await panel.getByTestId('os-field-filled-by').selectOption('emp-2');
      await save.click();
      await expect(panel).toBeHidden();

      await page.getByTestId('os-act-withdraw-vac-1').click();
      await panel.getByTestId('os-field-reason').fill('سُجّل على مركز آخر');
      await save.click();
      await expect(panel).toBeHidden();

      expect(sent).toEqual([
        {
          path: 'substitute',
          body: {
            employeeId: 'emp-2',
            since: '2026-12-03',
            documentId: 'doc-new',
          },
        },
        {
          path: 'central-bank-notice',
          body: { on: '2026-12-10', documentId: 'doc-new' },
        },
        {
          path: 'extension',
          body: { on: '2026-12-20', days: 30, documentId: 'doc-new' },
        },
        { path: 'filling', body: { on: '2026-12-20', employeeId: 'emp-2' } },
        { path: 'withdrawal', body: { reason: 'سُجّل على مركز آخر' } },
      ]);
    });

    test('a reader without the managing codes is offered no act', async ({
      page,
    }) => {
      await mockAuth(page, READ);
      await mockStaff(page, staffView({ vacancies: [vacancy()] }));
      await mockOfficer(page, officerView());
      await page.goto('/office-staff?tab=vacancies');
      const tab = page.getByTestId('os-vacancies');
      await expect(page.locator('[data-vacancy="vac-1"]')).toBeVisible();
      await expectAbsentWithin(tab, (m) => m.getByTestId('os-vacancy-new'));
      await expectAbsentWithin(tab, (m) =>
        m.getByTestId('os-act-fill-vac-1'),
      );
      await page.getByRole('tab', { name: ar('m16oTabOfficer') }).click();
      const officerTab = page.getByTestId('os-officer');
      await expect(page.locator('[data-officer="dpo-1"]')).toBeVisible();
      await expectAbsentWithin(officerTab, (m) =>
        m.getByTestId('os-officer-edit'),
      );
      await expectAbsentWithin(officerTab, (m) =>
        m.getByTestId('os-condition-act-JORDANIAN'),
      );
    });

    test('expiry — empty with what fills it, then what is ending', async ({
      page,
    }) => {
      await mockAuth(page, ALL);
      let view = staffView();
      await page.route(`${API}/office-staff`, (route) =>
        route.fulfill({ status: 200, json: view }),
      );
      await page.goto('/office-staff?tab=expiry');
      await expect(page.getByTestId('os-expiry-empty')).toContainText(
        ar('m16oExpiryEmptyNext'),
      );
      view = staffView({
        expiring: [
          {
            kind: 'APPROVAL',
            id: 'x-1',
            employeeId: 'emp-2',
            fullName: LONG_NAME,
            what: 'اعتماد رقم 15',
            expiresOn: '2027-01-10',
            state: 'ENDING',
          },
          {
            kind: 'CERTIFICATE',
            id: 'x-2',
            employeeId: 'emp-3',
            fullName: 'هاني الزعبي',
            what: 'شهادة الوساطة',
            expiresOn: '2026-12-01',
            state: 'ENDED',
          },
        ],
      });
      await page.reload();
      await expect(page.locator('[data-expiring="x-1"]')).toContainText(
        ar('m16oExpiryEnding'),
      );
      await expect(page.locator('[data-expiring="x-2"]')).toContainText(
        ar('m16oExpiryEnded'),
      );
      await expectInsideWindow(page, 'expiry');
      await shot(page, 'expiry', width);
    });

    test('two hundred people, vacancies and endings: a page of each, then all', async ({
      page,
    }) => {
      await mockAuth(page, ALL);
      await mockStaff(
        page,
        staffView({
          people: Array.from({ length: 200 }, (_, i) => ({
            ...PEOPLE[i % 3],
            id: `emp-${i + 1}`,
            fullName: i === 0 ? LONG_NAME : `موظف تجريبي ${i + 1}`,
          })),
          vacancies: Array.from({ length: 200 }, (_, i) =>
            vacancy({ id: `vac-${i + 1}` }),
          ),
          expiring: Array.from({ length: 200 }, (_, i) => ({
            kind: 'CERTIFICATE' as const,
            id: `x-${i + 1}`,
            employeeId: `emp-${i + 1}`,
            fullName: `موظف تجريبي ${i + 1}`,
            what: 'شهادة',
            expiresOn: '2027-01-10',
            state: 'ENDING' as const,
          })),
        }),
      );
      await page.goto('/office-staff');
      await expect(page.locator('[data-person="emp-15"]')).toBeVisible();
      await expect(page.locator('[data-person="emp-16"]')).toBeHidden();
      await page.getByTestId('os-people-all').click();
      await expect(page.locator('[data-person="emp-200"]')).toBeVisible();
      await expectInsideWindow(page, '200 people');

      await page.getByRole('tab', { name: ar('m16oTabVacancies') }).click();
      await expect(page).toHaveURL(/tab=vacancies/);
      await expect(page.locator('[data-vacancy="vac-11"]')).toBeHidden();
      await page.getByTestId('os-vacancies-open-all').click();
      await expect(page.locator('[data-vacancy="vac-200"]')).toBeVisible();
      await expectInsideWindow(page, '200 vacancies');

      await page.getByRole('tab', { name: ar('m16oTabExpiry') }).click();
      await expect(page.locator('[data-expiring="x-26"]')).toBeHidden();
      await page.getByTestId('os-expiry-all').click();
      await expect(page.locator('[data-expiring="x-200"]')).toBeVisible();
    });

    test('officer — nobody recorded, then the form, inside and outside the office', async ({
      page,
    }) => {
      await mockAuth(page, ['dpo-officer.read', 'dpo-officer.manage']);
      let sent: Record<string, unknown> | null = null;
      await mockPapers(page, 'data-protection-officers', 'doc-up');
      await page.route(`${API}/data-protection-officers`, (route) => {
        if (route.request().method() === 'GET') {
          return route.fulfill({
            status: 200,
            json: officerView({ serving: null, gaps: ['NO_OFFICER'] }),
          });
        }
        sent = route.request().postDataJSON() as Record<string, unknown>;
        return route.fulfill({ status: 200, json: officerView() });
      });
      // Only his codes: the screen opens on his one tab, and asks nothing of the staff.
      let staffAsked = false;
      await page.route(`${API}/office-staff`, (route) => {
        staffAsked = true;
        return route.fulfill(FORBIDDEN);
      });
      await page.goto('/office-staff');
      await expect(page.getByTestId('os-officer-empty')).toBeVisible();
      await shot(page, 'officer-empty', width);
      await page.getByTestId('os-officer-new').click();
      const panel = page.getByTestId('os-officer-panel');
      await expect(panel.getByTestId('os-officer-placement')).toHaveValue(
        'INSIDE',
      );
      await expectAbsentWithin(panel, (m) =>
        m.getByTestId('os-officer-contractSignedOn'),
      );
      await panel.getByTestId('os-officer-save').click();
      await expect(panel).toContainText(
        ar('errRequired', { الخانة: ar('m16oOfficerName') }),
      );
      // Owner decision 242/5: an account is chosen for an officer from inside the office only.
      await expect(panel.getByTestId('os-officer-account')).toHaveValue('');
      await panel.getByTestId('os-officer-account').selectOption('u-2');
      await panel.getByTestId('os-officer-placement').selectOption('OUTSIDE');
      await expectAbsentWithin(panel, (m) =>
        m.getByTestId('os-officer-account'),
      );
      await panel.getByTestId('os-officer-fullName').fill('مها النابلسي');
      await panel.getByTestId('os-officer-phone').fill('+962795469413');
      await panel.getByTestId('os-officer-startedOn').fill('2026-10-01');
      await panel.getByTestId('os-officer-contractSignedOn').fill('2026-09-28');
      await panel.getByTestId('os-officer-contractEndsOn').fill('2027-09-28');
      await panel.getByTestId('os-officer-contract').setInputFiles(pdf());
      await expectStandsInside(page, panel);
      await shot(page, 'officer-panel', width, false);
      await panel.getByTestId('os-officer-save').click();
      await expect(panel).toBeHidden();
      expect(sent).toMatchObject({
        placement: 'OUTSIDE',
        fullName: 'مها النابلسي',
        contractSignedOn: '2026-09-28',
        contractEndsOn: '2027-09-28',
        contractDocumentId: 'doc-up',
        unitNotifiedOn: '',
        // The account chosen before «outside» was picked does not go with him.
        userId: '',
      });
      expect(staffAsked).toBe(false);
    });

    test('officer — an inside officer’s account is chosen from the office’s people, sent, and said on his record (owner decision 242/5)', async ({
      page,
    }) => {
      await mockAuth(page, ['dpo-officer.read', 'dpo-officer.manage']);
      const inside = officer({ placement: 'INSIDE' });
      let sent: Record<string, unknown> | null = null;
      let view = officerView({ serving: inside });
      await page.route(`${API}/data-protection-officers`, (route) =>
        route.fulfill({ status: 200, json: view }),
      );
      await page.route(`${API}/data-protection-officers/dpo-1`, (route) => {
        sent = route.request().postDataJSON() as Record<string, unknown>;
        view = officerView({
          serving: { ...inside, account: { userId: 'u-2', name: 'لينا حداد' } },
        });
        return route.fulfill({ status: 200, json: view });
      });
      await page.goto('/office-staff?tab=officer');
      await page.getByTestId('os-officer-edit').click();
      const panel = page.getByTestId('os-officer-panel');
      await expect(panel).toContainText(ar('m18bOfficerAccountHint'));
      await expect(panel.getByTestId('os-officer-account')).toHaveValue('');
      await panel.getByTestId('os-officer-account').selectOption('u-2');
      await expectStandsInside(page, panel);
      await panel.getByTestId('os-officer-save').click();
      await expect(panel).toBeHidden();
      expect(sent).toMatchObject({ placement: 'INSIDE', userId: 'u-2' });
      await expect(page.locator('[data-os-officer-account]')).toHaveText(
        'لينا حداد',
      );
    });

    test('officer — what is missing, the five conditions, and the earlier officers', async ({
      page,
    }) => {
      await mockAuth(page, ALL);
      await mockOfficer(
        page,
        officerView({
          earlier: [
            officer({
              id: 'dpo-0',
              fullName: LONG_NAME,
              startedOn: '2025-01-01',
              endedOn: '2026-09-30',
            }),
          ],
        }),
      );
      let sent: unknown = null;
      await page.route(
        `${API}/data-protection-officers/dpo-1/conditions`,
        (route) => {
          sent = route.request().postDataJSON();
          return route.fulfill({ status: 200, json: officerView({ gaps: [] }) });
        },
      );
      await page.goto('/office-staff?tab=officer');
      const gaps = page.getByTestId('os-officer-gaps');
      await expect(gaps.locator('[data-gap="UNIT_NOTICE"]')).toHaveText(
        ar('m16oGapUnitNotice'),
      );
      const card = page.locator('[data-officer="dpo-1"]');
      await expect(card).toContainText('+962795469413');
      const conditions = page.getByTestId('os-conditions');
      await expect(
        conditions.locator('[data-condition="JORDANIAN"]'),
      ).toContainText(ar('m16oCondMet'));
      await expect(
        conditions.locator('[data-condition="GOOD_CONDUCT"]'),
      ).toContainText(ar('m16oCondNotMet'));
      await expect(page.getByTestId('os-officer-earlier')).toContainText(
        LONG_NAME,
      );
      await expectInsideWindow(page, 'officer');
      await shot(page, 'officer', width);

      await page.getByTestId('os-condition-act-KNOWLEDGE_OF_THE_FIELD').click();
      const panel = page.getByTestId('os-officer-panel');
      await panel.getByTestId('os-condition-met').selectOption('yes');
      await panel
        .getByTestId('os-condition-evidence')
        .fill('شهادة دورة في حماية البيانات');
      await panel.getByTestId('os-officer-save').click();
      await expect(panel).toBeHidden();
      expect(sent).toEqual({
        condition: 'KNOWLEDGE_OF_THE_FIELD',
        met: true,
        evidence: 'شهادة دورة في حماية البيانات',
      });
      await expect(page.getByTestId('os-officer-complete')).toBeVisible();
    });

    test('officer — an edit over a colleague’s change is refused in words; the end of the job', async ({
      page,
    }) => {
      await mockAuth(page, ALL);
      await mockOfficer(page, officerView());
      let sent: Record<string, unknown> | null = null;
      await page.route(`${API}/data-protection-officers/dpo-1`, (route) => {
        sent = route.request().postDataJSON() as Record<string, unknown>;
        return route.fulfill(refused('DPO_CHANGED_SINCE_OPENED', 409));
      });
      let ended: unknown = null;
      await page.route(
        `${API}/data-protection-officers/dpo-1/ending`,
        (route) => {
          ended = route.request().postDataJSON();
          return route.fulfill({
            status: 200,
            json: officerView({
              serving: null,
              gaps: ['NO_OFFICER'],
              earlier: [officer({ endedOn: '2026-12-20' })],
            }),
          });
        },
      );
      await page.goto('/office-staff?tab=officer');
      await page.getByTestId('os-officer-edit').click();
      const panel = page.getByTestId('os-officer-panel');
      await panel.getByTestId('os-officer-address').fill('إربد');
      await panel.getByTestId('os-officer-save').click();
      await expect(panel.getByRole('alert')).toBeVisible();
      await expectArabicOnly(panel.getByRole('alert'));
      await expect(panel.getByTestId('os-officer-address')).toHaveValue('إربد');
      expect(sent).toMatchObject({
        openedAt: '2026-10-02T09:00:00.000Z',
        contractDocumentId: 'doc-contract',
        address: 'إربد',
      });
      await page.keyboard.press('Escape');
      await expect(panel).toBeHidden();

      await page.getByTestId('os-officer-end').click();
      await panel.getByTestId('os-officer-endedOn').fill('2026-12-20');
      await panel.getByTestId('os-officer-save').click();
      await expect(panel).toBeHidden();
      expect(ended).toEqual({ endedOn: '2026-12-20' });
      await expect(page.getByTestId('os-officer-empty')).toBeVisible();
      await expect(page.getByTestId('os-officer-earlier')).toBeVisible();
    });
  });

  test.describe(`the vacancy window at ${width}`, () => {
    test.use({ viewport: { width, height: 900 } });

    const SUBJECT = {
      act: 'staff-vacancy.fixture',
      entity: 'Policy',
      entityId: 'pol-1',
    };
    const windowView = (
      part: Partial<VacancyWindowView> = {},
    ): VacancyWindowView => ({
      act: SUBJECT.act,
      actNameAr: 'إصدار وثيقة',
      needed: true,
      afterTheTerm: false,
      afterTheTermNotice: null,
      articleRef: '22/د',
      articleText:
        'نص المادة كما يصل من الخادم (بيانات اختبار)، وهو أطول من سطر واحد حتى يُرى كيف يلتفّ في نافذة ضيّقة على الهاتف وعلى الشاشة الواسعة.',
      acknowledgementText:
        'نص الإقرار كما يصل من الخادم (بيانات اختبار): أعلم أن المركز شاغر وأن العمل يُسجَّل باسمي.',
      vacancies: [
        {
          id: 'vac-1',
          post: 'BUSINESS_MANAGER',
          vacantSince: '2026-12-01',
          formerName: LONG_NAME,
          substituteName: null,
          gap: 'NO_SUBSTITUTE',
          afterTheTerm: false,
        },
      ],
      ...part,
    });

    /**
     * ⚠️ THE ACT HERE IS A STAND-IN. The window hangs on the api client, not on a screen, so any
     * request the api answers with the stop will do; this one is pressed INSIDE a side panel,
     * which is the harder place: the window stands over it and must neither close it nor lose
     * what was typed. The six real acts are the live walk's.
     */
    async function pressAct(
      page: Page,
      view: VacancyWindowView | null,
      declareAnswer: { status: number; json: unknown } = {
        status: 201,
        json: { id: 'decl-1' },
      },
    ) {
      await mockAuth(page, ALL);
      await mockStaff(page, staffView({ vacancies: [vacancy()] }));
      const seen = { acts: 0, asked: '', declared: null as unknown };
      await page.route(
        `${API}/office-vacancies/vac-1/withdrawal`,
        (route: Route) => {
          seen.acts += 1;
          return seen.declared === null
            ? route.fulfill(
                refused('VACANCY_ACT_NEEDS_DECLARATION', 409, SUBJECT),
              )
            : route.fulfill({ status: 200, json: staffView() });
        },
      );
      await page.route(
        `${API}/office-vacancies/declarations/window?*`,
        (route) => {
          seen.asked = new URL(route.request().url()).search;
          return view === null
            ? route.fulfill(FORBIDDEN)
            : route.fulfill({ status: 200, json: view });
        },
      );
      await page.route(
        `${API}/office-vacancies/declarations`,
        (route: Route) => {
          const request: Request = route.request();
          if (declareAnswer.status < 400) {
            seen.declared = request.postDataJSON();
          }
          return route.fulfill(declareAnswer);
        },
      );
      await page.goto('/office-staff?tab=vacancies');
      await page.getByTestId('os-act-withdraw-vac-1').click();
      const panel = page.getByTestId('os-vacancy-panel');
      await panel.getByTestId('os-field-reason').fill('سُجّل على مركز آخر');
      await panel.getByTestId('os-vacancy-save').click();
      return { seen, panel, dialog: page.getByTestId('vacancy-window') };
    }

    test('declared: the act goes through, and the screen never knew', async ({
      page,
    }) => {
      const { seen, panel, dialog } = await pressAct(page, windowView());
      await expect(dialog).toBeVisible();
      await expect(page.getByTestId('vacancy-window-posts')).toContainText(
        ar('m16oPostManager'),
      );
      await expect(page.getByTestId('vacancy-window-article')).toContainText(
        'نص المادة كما يصل',
      );
      expect(seen.asked).toContain('entityId=pol-1');
      await expectAbsentWithin(dialog, (m) =>
        m.getByTestId('vacancy-window-after-term'),
      );
      const ack = page.getByTestId('vacancy-window-acknowledge');
      await expect(ack).not.toBeChecked();
      await expectArabicOnly(dialog);
      await expectStandsInside(page, dialog);
      await expectInsideWindow(page, 'window');
      await shot(page, 'window', width, false);

      // Neither box may be skipped: each says what it wants, and nothing is sent.
      const go = page.getByTestId('vacancy-window-go');
      await go.click();
      await expect(dialog).toContainText(
        ar('errRequired', { الخانة: ar('m16oWinReason') }),
      );
      await page.getByTestId('vacancy-window-reason').fill('العميل ينتظر وثيقته');
      await go.click();
      await expect(dialog).toContainText(
        ar('m16oWinAckMissing'),
      );
      expect(seen.declared).toBeNull();
      await ack.check();
      await go.click();

      await expect(dialog).toBeHidden();
      await expect(panel).toBeHidden();
      await expect(page.getByTestId('os-vacancies-saved')).toBeVisible();
      expect(seen.declared).toEqual({
        ...SUBJECT,
        reason: 'العميل ينتظر وثيقته',
        acknowledged: true,
      });
      expect(seen.acts, 'the same request, twice and no more').toBe(2);
    });

    test('turned back, by the button or by Escape: the refusal in words, the panel and its text kept', async ({
      page,
    }) => {
      const { seen, panel, dialog } = await pressAct(page, windowView());
      await page.getByTestId('vacancy-window-back').click();
      await expect(dialog).toBeHidden();
      await expect(panel).toBeVisible();
      await expectArabicOnly(panel.getByRole('alert'));
      await expect(panel.getByTestId('os-field-reason')).toHaveValue(
        'سُجّل على مركز آخر',
      );
      expect(seen.acts).toBe(1);

      await panel.getByTestId('os-vacancy-save').click();
      await expect(dialog).toBeVisible();
      await page.keyboard.press('Tab');
      await expect
        .poll(() =>
          dialog.evaluate((node) => node.contains(document.activeElement)),
        )
        .toBe(true);
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(panel).toBeVisible();
      expect(seen.acts).toBe(2);
      expect(seen.declared).toBeNull();
    });

    test('a reader who may not declare is told who may', async ({ page }) => {
      const { seen, panel, dialog } = await pressAct(page, null);
      const said = page.getByTestId('vacancy-window-blocked');
      await expect(said).toBeVisible();
      await expectArabicOnly(said);
      await expect(said).toContainText('«');
      await expectAbsentWithin(dialog, (m) =>
        m.getByTestId('vacancy-window-go'),
      );
      await expectStandsInside(page, dialog);
      await shot(page, 'window-forbidden', width, false);
      await page.getByTestId('vacancy-window-close').click();
      await expect(panel).toBeVisible();
      expect(seen.acts).toBe(1);
    });

    test('after the term: the same window says so, in the api’s words', async ({
      page,
    }) => {
      const { dialog } = await pressAct(
        page,
        windowView({
          afterTheTerm: true,
          afterTheTermNotice: 'بعد انقضاء المهلة',
        }),
      );
      await expect(page.getByTestId('vacancy-window-after-term')).toHaveText(
        'بعد انقضاء المهلة',
      );
      await expectStandsInside(page, dialog);
      await shot(page, 'window-after-term', width, false);
    });

    test('a declaration the api refuses is said inside the window, with what was typed', async ({
      page,
    }) => {
      const { seen, dialog } = await pressAct(
        page,
        windowView(),
        SERVER_ERROR,
      );
      await page.getByTestId('vacancy-window-reason').fill('العميل ينتظر وثيقته');
      await page.getByTestId('vacancy-window-acknowledge').check();
      await page.getByTestId('vacancy-window-go').click();
      await expect(page.getByTestId('vacancy-window-error')).toBeVisible();
      await expectArabicOnly(page.getByTestId('vacancy-window-error'));
      await expect(dialog).toBeVisible();
      await expect(page.getByTestId('vacancy-window-reason')).toHaveValue(
        'العميل ينتظر وثيقته',
      );
      expect(seen.acts).toBe(1);
    });

    test('the post was covered meanwhile: nothing is asked and the act goes on', async ({
      page,
    }) => {
      await mockAuth(page, ALL);
      await mockStaff(page, staffView({ vacancies: [vacancy()] }));
      let acts = 0;
      await page.route(`${API}/office-vacancies/vac-1/withdrawal`, (route) => {
        acts += 1;
        return acts === 1
          ? route.fulfill(
              refused('VACANCY_ACT_NEEDS_DECLARATION', 409, SUBJECT),
            )
          : route.fulfill({ status: 200, json: staffView() });
      });
      await page.route(
        `${API}/office-vacancies/declarations/window?*`,
        ok(windowView({ needed: false, vacancies: [] })),
      );
      await page.goto('/office-staff?tab=vacancies');
      await page.getByTestId('os-act-withdraw-vac-1').click();
      const panel = page.getByTestId('os-vacancy-panel');
      await panel.getByTestId('os-field-reason').fill('سُجّل على مركز آخر');
      await panel.getByTestId('os-vacancy-save').click();
      await expect(page.getByTestId('os-vacancies-saved')).toBeVisible();
      await expect(page.getByTestId('vacancy-window')).toBeHidden();
    });
  });

  test.describe(`home, the bell and the hand-over at ${width}`, () => {
    test.use({ viewport: { width, height: 900 } });

    test('the day home and the bell say the vacancy and the endings in words', async ({
      page,
    }) => {
      await mockAuth(page, ALL);
      await page.route(`${API}/home`, (route) =>
        route.fulfill({
          status: 200,
          json: {
            work: [
              {
                kind: 'staff_vacancy_clock',
                count: 1,
                href: '/office-staff?tab=vacancies',
                severity: 'warning',
              },
              {
                kind: 'staff_expiry_alert',
                count: 3,
                href: '/office-staff?tab=expiry',
                severity: 'warning',
              },
            ],
            figures: [],
            create: [],
            // The bell's own answer, on the home: both surfaces read one map of words.
            bookWide: [
              {
                kind: 'staff_acts_after_term',
                count: 2,
                href: '/office-staff?tab=vacancies',
                severity: 'warning',
              },
            ],
          },
        }),
      );
      await mockStaff(page, staffView({ vacancies: [vacancy()] }));
      await page.goto('/');
      const queue = page.locator('[data-home-queue]');
      const rows: [string, TranslationKey, TranslationKey][] = [
        ['staff_vacancy_clock', 'm16oHomeVacancy', 'm16oHomeActVacancy'],
        ['staff_expiry_alert', 'm16oHomeExpiry', 'm16oHomeActExpiry'],
        [
          'bell-staff_acts_after_term',
          'm16oNotifAfterTerm',
          'm16oHomeActAfterTerm',
        ],
      ];
      for (const [kind, label, act] of rows) {
        const row = queue.locator(`[data-queue-row="${kind}"]`);
        await expect(row).toContainText(ar(label));
        await expect(row).toContainText(ar(act));
      }
      await expectInsideWindow(page, 'home');
      await queue.locator('[data-queue-row="staff_vacancy_clock"]').click();
      await expect(page.locator('[data-vacancy="vac-1"]')).toBeVisible();
    });

    test('a leaver’s claims and customer requests move together, and what stays is said', async ({
      page,
    }) => {
      await mockAuth(page, ['claim.reassign']);
      await page.route(`${API}/claim-settings/open-claim-holders`, ok([
        {
          id: 'user-2',
          fullName: LONG_NAME,
          openClaims: 0,
          openRequests: 4,
          isActive: false,
        },
      ]));
      await page.route(`${API}/claim-settings/assignable-users`, ok([
        { id: 'user-3', fullName: 'رنا عيسى', openClaims: 1 },
      ]));
      let sent: unknown = null;
      await page.route(`${API}/claim-settings/hand-over`, (route) => {
        sent = route.request().postDataJSON();
        return route.fulfill({
          status: 200,
          json: {
            moved: 0,
            remaining: 0,
            requestsMoved: 3,
            requestsRemaining: 1,
          },
        });
      });
      await page.goto('/settings/claims');
      const tab = page.getByTestId('claim-settings-handover');
      await expect(tab).toBeVisible();
      await expect(
        tab.getByTestId('claim-handover-from').locator('option'),
      ).toContainText([
        ar('m10ChooseOne'),
        ar('m16oHoPersonLeft', {
          الاسم: LONG_NAME,
          المطالبات: 0,
          الطلبات: 4,
        }),
      ]);
      await tab.getByTestId('claim-handover-from').selectOption('user-2');
      await tab.getByTestId('claim-handover-to').selectOption('user-3');
      await tab
        .getByTestId('claim-handover-reason')
        .fill('ترك الموظف العمل في المكتب');
      await tab.getByTestId('claim-handover-run').click();
      await expect(page.locator('main')).toContainText(
        `${ar('m16oHoDone', { المطالبات: 0, الطلبات: 3 })} ${ar('m16oHoRemaining', { المطالبات: 0, الطلبات: 1 })}`,
      );
      expect(sent).toMatchObject({ reason: 'ترك الموظف العمل في المكتب' });
      await expectInsideWindow(page, 'hand-over');
      await shot(page, 'handover', width);
    });
  });

  test.describe(`the compliance screen declares it at ${width}`, () => {
    test.use({ viewport: { width, height: 900 } });

    async function mockCompliance(page: Page, permissions: string[]) {
      await mockAuth(page, ['license.read', ...permissions]);
      // The licence's own reads are another spec's; here they only have to answer.
      await page.route(`${API}/license*`, ok([]));
      await page.route(`${API}/license*/**`, ok([]));
    }

    test('each half to the holder of its code, with the way to its tab', async ({
      page,
    }) => {
      await mockCompliance(page, READ);
      await mockStaff(page, staffView({ vacancies: [vacancy()] }));
      await mockOfficer(page, officerView());
      await page.goto('/regulatory-compliance');
      const box = page.getByTestId('staff-declarations');
      await expect(box).toBeVisible();
      for (const [key, tab] of [
        ['approved', 'staff'],
        ['branches', 'staff'],
        ['vacant', 'vacancies'],
        ['officer', 'officer'],
      ]) {
        await expect(
          box.locator(`[data-staff-gap="${key}"]`).getByRole('link'),
        ).toHaveAttribute('href', `/office-staff?tab=${tab}`);
      }
      await expectArabicOnly(box);
      await expectInsideWindow(page, 'compliance');
      await shot(page, 'compliance', width);
    });

    test('one code, one half; a half that fails says so and leaves the other', async ({
      page,
    }) => {
      await mockCompliance(page, READ);
      await page.route(`${API}/office-staff`, (r) => r.fulfill(SERVER_ERROR));
      await mockOfficer(
        page,
        officerView({ serving: null, gaps: ['NO_OFFICER'] }),
      );
      await page.goto('/regulatory-compliance');
      const box = page.getByTestId('staff-declarations');
      await expect(box.locator('[data-staff-gap="staff-failed"]')).toHaveText(
        ar('m16oDeclStaffFailed'),
      );
      await expect(box.locator('[data-staff-gap="officer"]')).toContainText(
        ar('m16oDeclNoOfficer'),
      );

      await mockCompliance(page, ['office-vacancy.read']);
      let officerAsked = false;
      await page.route(`${API}/data-protection-officers`, (r) => {
        officerAsked = true;
        return r.fulfill(FORBIDDEN);
      });
      await mockStaff(page, staffView());
      await page.reload();
      await expect(box.locator('[data-staff-gap="approved"]')).toBeVisible();
      await expectAbsentWithin(box, (m) =>
        m.locator('[data-staff-gap="officer"]'),
      );
      expect(officerAsked).toBe(false);
    });
  });
}
