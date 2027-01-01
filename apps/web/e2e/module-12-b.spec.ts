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
import { openDropdown } from './support/pick';
import type {
  DailyActivityReport,
  RegulatorLetter,
  TrainingCourse,
  TrainingPerson,
  TrainingRegister,
  TrainingStanding,
} from '../lib/regulatory-returns/regulatory-returns-api';
import { translate, type TranslationKey } from '../lib/i18n/translations';

/*
 * MODULE 12 — THE STATES GATE FOR THREE SCREENS.
 *
 *     /training                    the one training register, and a person's courses of the year
 *     /regulator-correspondence    letters with the Central Bank: one code files, another reads
 *     /daily-activity-report       what each employee did on a day that has ended
 *
 * Each at 1440 and at 390: loading, empty with its next step, error, refused, a very long name,
 * two hundred rows, and no sideways scroll — measured on the shell's pieces as well as on the
 * document, because `scrollWidth` alone has passed on a page that was wider than the window.
 *
 * ⚠️ FIXTURES, NOT THE REAL API — every answer below is made up (`page.route`). What the api
 * really sends is its own e2e suite's to prove.
 *
 * ⚠️ THE READER'S PERMISSIONS ARE WRITTEN OUT, not taken from a generated fixture: each test
 * says which codes its reader holds, because what a reader is NOT offered is half of each claim.
 */

const WIDTHS = [1440, 390] as const;
const API = 'http://localhost:4000';
/* The year box is built from the reader's own clock, so the fixtures are too. */
/** The office's own year: the screen's, from midnight in Jordan. */
const THIS_YEAR = Number(
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Amman',
    year: 'numeric',
  }).format(new Date()),
);
const LAST_YEAR = THIS_YEAR - 1;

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

/*
 * The name a file is SAVED under, read where the product sets it — the `download` of the link
 * it presses. A container with no UTF-8 locale makes Chromium report the literal «download» for
 * an Arabic name, so the browser's own download event cannot carry this assertion everywhere.
 */
type SavedNames = { __savedNames?: string[] };
async function recordSavedNames(page: Page) {
  await page.addInitScript(() => {
    const names: string[] = [];
    (window as unknown as { __savedNames?: string[] }).__savedNames = names;
    const press = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function click(
      this: HTMLAnchorElement,
    ) {
      if (this.download) {
        names.push(this.download);
        return;
      }
      press.call(this);
    };
  });
}
const savedNames = (page: Page) =>
  page.evaluate(() => (window as unknown as SavedNames).__savedNames ?? []);

const SERVER_ERROR = {
  status: 500,
  json: { statusCode: 500, message: 'Internal server error' },
};
const refusal = (code: string, status = 422) => ({
  status,
  json: { statusCode: status, code, message: 'English from the server' },
});

const LONG_NAME =
  'عبد الرحمن بن عبد العزيز بن محمد آل الشيخ المنصوري الهاشمي القرشي المعروف بأبي الفضل الدمشقي';
const PDF = { name: 'شهادة.pdf', mimeType: 'application/pdf' };
const pdfFile = () => ({ ...PDF, buffer: Buffer.from('%PDF-1.4 fixture') });

// ── made-up rows: the training register ──────────────────────────────────────────────────────

function standing(part: Partial<TrainingStanding> = {}): TrainingStanding {
  return {
    year: THIS_YEAR,
    required: 15,
    done: 15,
    left: 0,
    short: false,
    yearEndedShort: false,
    alert: false,
    daysLeftInYear: 200,
    ...part,
  };
}
function course(n: number, part: Partial<TrainingCourse> = {}): TrainingCourse {
  return {
    id: `course-${n}`,
    employeeId: 'emp-1',
    kind: 'PROFESSIONAL',
    title: `أساسيات الوساطة ${n}`,
    provider: 'معهد الدراسات المصرفية',
    startsOn: `${THIS_YEAR}-02-01`,
    endsOn: `${THIS_YEAR}-02-03`,
    hours: '6.50',
    content: 'أحكام عقد التأمين وواجبات الوسيط.',
    hasCertificate: false,
    movedFromOldRegister: false,
    dueAt: null,
    recordedByName: 'لينا حداد',
    recordedAt: `${THIS_YEAR}-02-04T08:00:00.000Z`,
    withdrawn: null,
    ...part,
  };
}
function person(n: number, part: Partial<TrainingPerson> = {}): TrainingPerson {
  return {
    employeeId: `emp-${n}`,
    fullName: `موظف تجريبي ${n}`,
    position: 'وسيط',
    licensedRole: null,
    hasCentralBankApproval: true,
    asked: true,
    leftBeforeThisYear: false,
    standing: standing(),
    courses: [],
    ...part,
  };
}
function register(
  people: TrainingPerson[],
  part: Partial<TrainingRegister> = {},
): TrainingRegister {
  return {
    year: THIS_YEAR,
    today: `${THIS_YEAR}-06-15`,
    figure: {
      code: 'TRAINING_HOURS_PER_YEAR',
      nameAr: 'ساعات التدريب في السنة',
      kind: 'HOURS',
      value: 15,
      article: 'المادة ١٥/ل',
      instrument: null,
    },
    people,
    summary: {
      asked: people.filter((p) => p.asked).length,
      short: people.filter((p) => p.standing?.short).length,
      alerting: people.filter((p) => p.standing?.alert).length,
      yearEndedShort: people.filter((p) => p.standing?.yearEndedShort).length,
    },
    ...part,
  };
}

function letter(
  n: number,
  part: Partial<RegulatorLetter> = {},
): RegulatorLetter {
  return {
    id: `letter-${n}`,
    direction: 'RECEIVED',
    letterDate: '2026-11-10',
    referenceNumber: `10/4/${1000 + n}`,
    subject: `تعميم بشأن البيانات الدورية ${n}`,
    summary: 'يطلب البنك المركزي تزويده بالبيانات قبل نهاية الشهر.',
    hasPaper: false,
    recordedByName: 'لينا حداد',
    recordedAt: '2026-11-11T08:00:00.000Z',
    ...part,
  };
}

function dailyReport(
  part: Partial<DailyActivityReport> = {},
): DailyActivityReport {
  return {
    date: '2026-12-26',
    yesterday: '2026-12-26',
    employees: [],
    totalActs: 0,
    truncated: false,
    ...part,
  };
}

const TRAINING = `${API}/training**`;
const COURSES = `${API}/training/courses`;
const LETTERS = `${API}/regulator-correspondence`;
const DAILY = `${API}/daily-activity-report**`;

const TRAINING_RECORD = ['training.read', 'training.record'];
const LETTER_RECORD = 'regulator-correspondence.record';
const LETTER_READ = 'regulator-correspondence.read';
const DAILY_READ = ['audit.daily-report.read'];

/* The reader's clock for «hour:minute»: Amman, three hours ahead of the stored instants. */
test.use({ timezoneId: 'Asia/Amman' });

for (const width of WIDTHS) {
  test.describe(`module 12 screens at ${width}`, () => {
    test.use({ viewport: { width, height: width === 390 ? 844 : 900 } });

    // ── /training ─────────────────────────────────────────────────────────────────────────

    test('training — loading says so and offers no create; an empty year says so with its next step; the figure is shown with its article', async ({
      page,
    }) => {
      await mockAuth(page, TRAINING_RECORD);
      const held = heldRoute((route) =>
        route.fulfill({ status: 200, json: register([]) }),
      );
      await page.route(TRAINING, held.handler);
      await page.goto('/training');
      const screen = page.locator('main');
      await expect(
        screen
          .locator('[role="status"]')
          .filter({ hasText: ar('commonLoading') }),
      ).toBeVisible();
      await expectAbsentWithin(screen, (s) => s.getByTestId('training-new'));
      await expectInsideWindow(page, 'training, loading');
      held.release();

      const empty = page.getByTestId('training-empty');
      await expect(empty).toContainText(ar('m12bTrEmpty'));
      await expect(empty).toContainText(ar('m12bTrEmptyNext'));
      await expect(page.getByTestId('training-new')).toHaveText(
        ar('m12bTrNew'),
      );
      await expect(page.locator('[data-training-figure]')).toHaveText(
        ar('m12bTrFigure', { الساعات: '15 ساعة', المادة: 'المادة ١٥/ل' }),
      );
      await expect(page.locator('[data-training-counts]')).toHaveText(
        ar('m12bTrSummary', { المطلوب: 0, الناقص: 0, التنبيه: 0 }),
      );
      await expectInsideWindow(page, 'training, empty');
    });

    test('training — a reader is offered no create and no withdrawal; with neither code the refusal names the act and nothing is asked for', async ({
      page,
    }) => {
      await mockAuth(page, ['training.read']);
      await page.route(TRAINING, (route) =>
        route.fulfill({
          status: 200,
          json: register([person(1, { courses: [course(1)] })]),
        }),
      );
      await page.goto('/training');
      await expect(page.getByTestId('training-list')).toBeVisible();
      await expectAbsentWithin(page.locator('main'), (s) =>
        s.getByTestId('training-new'),
      );
      await page.getByTestId('training-open-emp-1').click();
      const panel = page.getByTestId('training-panel');
      await expect(panel.locator('[data-course="course-1"]')).toBeVisible();
      await expectAbsentWithin(panel, (p) =>
        p.getByTestId('course-withdraw-course-1'),
      );

      let asked = 0;
      await page.unroute(TRAINING);
      await page.route(TRAINING, (route) => {
        asked += 1;
        return route.fulfill({
          status: 403,
          json: { code: 'PERMISSION_IS_NOT_HELD', statusCode: 403 },
        });
      });
      await mockAuth(page, ['customer.read']);
      await page.goto('/training');
      const alert = page.locator('main [role="alert"]').first();
      await expect(alert).toContainText(ar('m12bTrRefusalAct'));
      expect(asked, 'a reader without the code asked for the register').toBe(0);
    });

    test('training — a server error is said in Arabic; a year with no figure says so and counts nobody; choosing a year asks for THAT year', async ({
      page,
    }) => {
      await mockAuth(page, TRAINING_RECORD);
      const years: (string | null)[] = [];
      let answer: { status: number; json: unknown } = SERVER_ERROR;
      await page.route(TRAINING, (route) => {
        years.push(new URL(route.request().url()).searchParams.get('year'));
        return route.fulfill(answer);
      });
      await page.goto('/training');
      const alert = page.getByTestId('training-error');
      await expect(alert).toBeVisible();
      await expectArabic(alert);
      await expect(alert).not.toContainText('Internal server error');

      answer = {
        status: 200,
        json: register([person(1, { standing: null, courses: [course(1)] })], {
          year: LAST_YEAR,
          figure: null,
        }),
      };
      await expect(
        page
          .locator('[data-dropdown]')
          .filter({ has: page.getByTestId('training-year') })
          .locator('[data-dropdown-face]'),
      ).toBeVisible();
      await page.getByTestId('training-year').selectOption(String(LAST_YEAR));
      await expect(page.getByTestId('training-no-figure')).toHaveText(
        ar('m12bTrNoFigure', { السنة: LAST_YEAR }),
      );
      const row = page.locator('[data-training-person="emp-1"]');
      await expect(row.locator('[data-training-state]')).toHaveText(
        ar('m12bTrStateNoFigure'),
      );
      await expect(row.locator('[data-training-hours]')).toHaveText(
        ar('m12bTrCoursesCount', { العدد: 1 }),
      );
      expect(years.at(-1)).toBe(String(LAST_YEAR));
      expect(years[0]).toBe(String(THIS_YEAR));
    });

    test('training — each state is said in words: complete, short, alert, year ended short, and hours not asked; two hundred people and a very long name stay inside the window', async ({
      page,
    }) => {
      await mockAuth(page, TRAINING_RECORD);
      const people = [
        person(1, { fullName: LONG_NAME, position: LONG_NAME }),
        person(2, {
          standing: standing({ done: 10.5, left: 4.5, short: true }),
        }),
        person(3, {
          standing: standing({
            done: 3,
            left: 12,
            short: true,
            alert: true,
            daysLeftInYear: 12,
          }),
        }),
        person(4, {
          standing: standing({
            done: 0,
            left: 15,
            short: true,
            yearEndedShort: true,
            daysLeftInYear: 0,
          }),
        }),
        person(5, {
          asked: false,
          hasCentralBankApproval: false,
          position: null,
          standing: standing({ done: 2, required: 0, left: 0 }),
        }),
        ...Array.from({ length: 195 }, (_, i) => person(i + 6)),
      ];
      await page.route(TRAINING, (route) =>
        route.fulfill({ status: 200, json: register(people) }),
      );
      await page.goto('/training');
      const list = page.getByTestId('training-list');
      await expect(list.locator('[data-training-person]')).toHaveCount(200);

      const state = (n: number) =>
        list.locator(`[data-training-person="emp-${n}"]`);
      await expect(state(1)).toContainText(LONG_NAME);
      await expect(state(1).locator('[data-training-state]')).toHaveText(
        ar('m12bTrStateComplete'),
      );
      await expect(state(2).locator('[data-training-state]')).toHaveText(
        ar('m12bTrStateShort'),
      );
      await expect(state(2).locator('[data-training-detail]')).toHaveText(
        ar('m12bTrShortLine', { الباقي: '4.5' }),
      );
      await expect(state(2).locator('[data-training-hours]')).toHaveText(
        ar('m12bTrHours', { المنجز: '10.5', المطلوب: 15, الباقي: '4.5' }),
      );
      await expect(state(3).locator('[data-training-state]')).toHaveText(
        ar('m12bTrStateAlert'),
      );
      await expect(state(3).locator('[data-training-detail]')).toHaveText(
        ar('m12bTrAlertLine', { الباقي: 12, الأيام: 12 }),
      );
      await expect(state(4).locator('[data-training-state]')).toHaveText(
        ar('m12bTrStateEnded'),
      );
      await expect(state(4).locator('[data-training-detail]')).toHaveText(
        ar('m12bTrEndedLine', { الباقي: 15 }),
      );
      await expect(state(5).locator('[data-training-state]')).toHaveText(
        ar('m12bTrStateNotAsked'),
      );
      await expect(state(5)).toContainText(ar('m12bTrNoPosition'));
      await expect(state(5).locator('[data-training-hours]')).toHaveText(
        ar('m12bTrHoursDoneOnly', { المنجز: 2 }),
      );
      await expect(page.locator('[data-training-counts]')).toContainText(
        ar('m12bTrSummaryEnded', { العدد: 1 }),
      );
      await expectInsideWindow(page, 'training, 200 people and a long name');
    });

    test('training — a person’s courses: the kind in words, a course moved from the old register says what it lacks, a withdrawn one keeps its reason, and the certificate is downloaded', async ({
      page,
    }) => {
      await mockAuth(page, TRAINING_RECORD);
      const courses = [
        course(1, { hasCertificate: true, title: LONG_NAME }),
        course(2, {
          kind: 'SECURITY_AWARENESS',
          movedFromOldRegister: true,
          hours: null,
          endsOn: null,
          startsOn: null,
          provider: null,
          content: null,
        }),
        course(3, {
          kind: 'AML',
          startsOn: null,
          withdrawn: {
            at: `${THIS_YEAR}-03-01T09:00:00.000Z`,
            reason: 'سُجِّلت باسم موظف آخر خطأً.',
            byName: 'سامر العلي',
          },
        }),
      ];
      await page.route(TRAINING, (route) =>
        route.fulfill({
          status: 200,
          json: register([person(1, { fullName: LONG_NAME, courses })]),
        }),
      );
      await page.route(`${COURSES}/course-1/certificate`, (route) =>
        route.fulfill({
          status: 200,
          contentType: 'application/pdf',
          body: Buffer.from('%PDF-1.4 fixture'),
        }),
      );
      await recordSavedNames(page);
      await page.goto('/training');
      await expect(page.getByTestId('training-open-emp-1')).toHaveText(
        ar('m12bTrOpenCourses', { العدد: 3 }),
      );
      await page.getByTestId('training-open-emp-1').click();
      const panel = page.getByTestId('training-panel');
      await expect(panel).toContainText(LONG_NAME);

      const first = panel.locator('[data-course="course-1"]');
      await expect(first.locator('[data-course-kind]')).toHaveText(
        ar('m12bTrKindProfessional'),
      );
      await expect(first.locator('[data-course-hours]')).toHaveText(
        ar('m12bTrCourseHours', { الساعات: '6.5' }),
      );

      const moved = panel.locator('[data-course="course-2"]');
      await expect(moved.locator('[data-course-kind]')).toHaveText(
        ar('m12bTrKindSecurity'),
      );
      await expect(moved.locator('[data-course-moved]')).toHaveText(
        ar('m12bTrMoved'),
      );
      await expect(moved.locator('[data-course-hours]')).toHaveText(
        ar('m12bTrHoursMissing'),
      );
      await expect(moved.locator('[data-course-dates]')).toHaveText(
        ar('m12bTrEndMissing'),
      );
      await expect(moved).toContainText(ar('m12bTrProviderMissing'));
      await expect(moved).not.toContainText('—');
      await expectAbsentWithin(moved, (m) =>
        m.getByTestId('course-certificate-course-2'),
      );

      const gone = panel.locator('[data-course="course-3"]');
      await expect(gone).toHaveAttribute('data-withdrawn', 'true');
      await expect(gone.locator('[data-course-kind]')).toHaveText(
        ar('m12bTrKindAml'),
      );
      await expect(gone.locator('[data-course-withdrawn]')).toHaveText(
        ar('m12bTrWithdrawn'),
      );
      await expect(gone.locator('[data-course-withdrawal]')).toContainText(
        'سُجِّلت باسم موظف آخر خطأً.',
      );
      await expect(gone.locator('[data-course-withdrawal]')).toContainText(
        'سامر العلي',
      );
      // A withdrawn course is not withdrawn twice.
      await expectAbsentWithin(gone, (g) =>
        g.getByTestId('course-withdraw-course-3'),
      );
      // Nothing of the stored words reaches the reader.
      await expect(panel).not.toContainText('SECURITY_AWARENESS');
      await expect(panel).not.toContainText('PROFESSIONAL');
      await expectInsideWindow(page, 'training, a person’s courses');

      await first.getByTestId('course-certificate-course-1').click();
      await expect
        .poll(() => savedNames(page))
        .toEqual([`${ar('m12bTrCertificateFile')}.pdf`]);
    });

    test('training — recording a course: the person is CHOSEN by name, an empty choice is said under the list, the file travels with the fields, and the register is read again', async ({
      page,
    }) => {
      await mockAuth(page, TRAINING_RECORD);
      let recorded = false;
      const posts: string[] = [];
      let reads = 0;
      await page.route(TRAINING, async (route) => {
        const request = route.request();
        if (request.method() === 'POST') {
          posts.push(request.postDataBuffer()?.toString('utf8') ?? '');
          recorded = true;
          await route.fulfill({ status: 201, json: { id: 'course-9' } });
          return;
        }
        reads += 1;
        await route.fulfill({
          status: 200,
          json: register([
            person(1, {
              fullName: 'هبة النجار',
              standing: standing({ done: 8.5, left: 6.5, short: true }),
              courses: recorded ? [course(9, { hours: '8.50' })] : [],
            }),
            person(2, { fullName: 'سامر العلي' }),
          ]),
        });
      });
      await page.goto('/training');
      await page.getByTestId('training-new').click();
      const panel = page.getByTestId('training-panel');
      // The heading names the act and carries no «+»: that sign is the button's.
      await expect(panel).toContainText(ar('m12bTrSave'));
      await expectAbsentWithin(panel, (p) =>
        p.locator('input[name="employeeId"]'),
      );

      await panel
        .getByTestId('training-field-title')
        .fill('الامتثال في الوساطة');
      await panel
        .getByTestId('training-field-endsOn')
        .fill(`${LAST_YEAR}-11-20`);
      await panel.getByTestId('training-field-hours').fill('8.5');
      await panel.getByTestId('training-save').click();
      await expect(panel.locator('#training-person-error')).toHaveText(
        ar('m12bTrPersonRequired'),
      );
      expect(posts, 'a course was sent with nobody chosen').toEqual([]);

      const picker = panel.getByTestId('training-field-person');
      await openDropdown(picker);
      await picker.locator('[data-pick-search]').fill('هبة');
      await expect(picker.locator('[data-pick-option]')).toHaveCount(1);
      await picker.locator('[data-pick-option="emp-1"]').click();
      await panel.getByTestId('training-field-kind').selectOption('AML');
      await panel
        .getByTestId('training-field-provider')
        .fill('وحدة مكافحة غسل الأموال');
      await panel.getByTestId('training-field-file').setInputFiles(pdfFile());
      await expect(panel.getByTestId('training-field-file-name')).toHaveText(
        PDF.name,
      );
      await expectInsideWindow(page, 'training, the recording panel');
      const before = reads;
      await panel.getByTestId('training-save').click();

      await expect(page.getByTestId('training-message')).toHaveText(
        ar('m12bTrSaved'),
      );
      await expect(panel).toBeHidden();
      await expect(page.getByTestId('training-open-emp-1')).toHaveText(
        ar('m12bTrOpenCourses', { العدد: 1 }),
      );
      expect(reads, 'the register was not read again').toBeGreaterThan(before);
      expect(posts).toHaveLength(1);
      const sent = posts[0];
      for (const [name, value] of [
        ['employeeId', 'emp-1'],
        ['kind', 'AML'],
        ['title', 'الامتثال في الوساطة'],
        ['provider', 'وحدة مكافحة غسل الأموال'],
        ['endsOn', `${LAST_YEAR}-11-20`],
        ['hours', '8.5'],
      ] as const) {
        expect(sent, `the ${name} field`).toMatch(
          new RegExp(`name="${name}"\\r\\n\\r\\n${value}\\r\\n`),
        );
      }
      expect(sent).toContain('name="file"');
      expect(sent).toContain('%PDF-1.4 fixture');
      // What was left empty is not sent as an empty field.
      expect(sent).not.toContain('name="startsOn"');
      expect(sent).not.toContain('name="content"');
    });

    test('training — a refusal is drawn INSIDE the open panel, in Arabic, and what was typed is still there', async ({
      page,
    }) => {
      await mockAuth(page, TRAINING_RECORD);
      let posts = 0;
      await page.route(TRAINING, async (route) => {
        if (route.request().method() === 'POST') {
          posts += 1;
          await route.fulfill(refusal('TRAINING_COURSE_NOT_OVER_YET'));
          return;
        }
        await route.fulfill({ status: 200, json: register([person(1)]) });
      });
      await page.goto('/training');
      await page.getByTestId('training-new').click();
      const panel = page.getByTestId('training-panel');
      const who = panel.getByTestId('training-field-person');
      await (
        await openDropdown(who)
      )
        .locator('[data-pick-option="emp-1"]')
        .click();
      await panel.getByTestId('training-field-title').fill('دورة لم تنتهِ');
      await panel
        .getByTestId('training-field-endsOn')
        .fill(`${LAST_YEAR}-11-20`);
      await panel.getByTestId('training-field-hours').fill('3');
      await panel.getByTestId('training-save').click();

      const said = panel.locator('[data-side-panel-error]');
      await expect(said).toHaveText(ar('drTrainingCourseNotOver'));
      await expect(said).not.toContainText('English from the server');
      await expect(panel).toBeVisible();
      await expect(panel.getByTestId('training-field-title')).toHaveValue(
        'دورة لم تنتهِ',
      );
      await expect(panel.getByTestId('training-field-hours')).toHaveValue('3');
      await expect(who.locator('[data-pick-open]')).toHaveAttribute(
        'data-pick-chosen',
        'emp-1',
      );
      expect(posts).toBe(1);
      await expectAbsentWithin(page.locator('main'), (m) =>
        m.getByTestId('training-message'),
      );
    });

    test('training — withdrawing a course asks for a written reason of ten characters; a short one sends nothing; a refusal stays in the panel with the reason; a withdrawal is then shown with it', async ({
      page,
    }) => {
      await mockAuth(page, TRAINING_RECORD);
      const reason = 'سُجِّلت مرتين للموظف نفسه.';
      let withdrawn = false;
      let refuse = true;
      const bodies: unknown[] = [];
      await page.route(TRAINING, async (route) => {
        const request = route.request();
        if (request.method() === 'POST') {
          bodies.push(request.postDataJSON());
          if (refuse) {
            await route.fulfill(refusal('TRAINING_COURSE_ALREADY_WITHDRAWN'));
            return;
          }
          withdrawn = true;
          await route.fulfill({ status: 201, json: { id: 'course-1' } });
          return;
        }
        await route.fulfill({
          status: 200,
          json: register([
            person(1, {
              courses: [
                course(1, {
                  withdrawn: withdrawn
                    ? {
                        at: `${THIS_YEAR}-03-01T09:00:00.000Z`,
                        reason,
                        byName: 'لينا حداد',
                      }
                    : null,
                }),
              ],
            }),
          ]),
        });
      });
      await page.goto('/training');
      await page.getByTestId('training-open-emp-1').click();
      const panel = page.getByTestId('training-panel');
      await panel.getByTestId('course-withdraw-course-1').click();
      const box = panel.getByTestId('course-withdraw-reason');
      await box.fill('خطأ');
      await panel.getByTestId('course-withdraw-confirm').click();
      await expect(
        panel.getByTestId('course-withdraw-form').locator('[role="alert"]'),
      ).not.toHaveCount(0);
      expect(bodies, 'a short reason was sent').toEqual([]);

      await box.fill(reason);
      await panel.getByTestId('course-withdraw-confirm').click();
      await expect(panel.locator('[data-side-panel-error]')).toHaveText(
        ar('drTrainingCourseWithdrawn'),
      );
      await expect(box).toHaveValue(reason);
      await expectInsideWindow(page, 'training, withdrawing');

      refuse = false;
      await panel.getByTestId('course-withdraw-confirm').click();
      await expect(panel.getByTestId('training-panel-message')).toHaveText(
        ar('m12bTrWithdrawDone'),
      );
      const card = panel.locator('[data-course="course-1"]');
      await expect(card).toHaveAttribute('data-withdrawn', 'true');
      await expect(card.locator('[data-course-withdrawal]')).toContainText(
        reason,
      );
      expect(bodies).toEqual([{ reason }, { reason }]);
    });

    // ── /regulator-correspondence ─────────────────────────────────────────────────────────

    test('letters — a holder of the recording code alone files a letter with its paper, is told ONLY that it was filed, and NO request for the register is ever made', async ({
      page,
    }) => {
      await mockAuth(page, [LETTER_RECORD]);
      let gets = 0;
      const posts: string[] = [];
      await page.route(LETTERS, async (route) => {
        const request = route.request();
        if (request.method() === 'GET') {
          gets += 1;
          await route.fulfill({
            status: 403,
            json: { code: 'PERMISSION_IS_NOT_HELD', statusCode: 403 },
          });
          return;
        }
        posts.push(request.postDataBuffer()?.toString('utf8') ?? '');
        await route.fulfill({
          status: 201,
          json: { id: 'letter-9', recorded: true },
        });
      });
      await page.goto('/regulator-correspondence');
      const screen = page.locator('main');
      await expect(page.getByTestId('letters-register-refused')).toContainText(
        ar('m12bRcReadAct'),
      );
      await expectAbsentWithin(screen, (s) => s.getByTestId('letters-list'));
      await expectAbsentWithin(screen, (s) =>
        s.getByTestId('letters-audit-note'),
      );
      await expectInsideWindow(page, 'letters, recording code alone');

      await expect(page.getByTestId('letter-new')).toHaveText(ar('m12bRcNew'));
      await page.getByTestId('letter-new').click();
      const panel = page.getByTestId('letter-panel');
      await panel.getByTestId('letter-save').click();
      // Two boxes are required and neither was filled: each says so, and nothing is sent.
      await expect(panel.locator('[data-field-error]')).not.toHaveCount(0);
      expect(posts).toEqual([]);

      await panel.getByTestId('letter-field-direction').selectOption('SENT');
      await panel.getByTestId('letter-field-letterDate').fill('2026-11-10');
      await panel.getByTestId('letter-field-referenceNumber').fill('10/4/2231');
      await panel
        .getByTestId('letter-field-subject')
        .fill('الردّ على طلب البيانات الدورية');
      await panel.getByTestId('letter-field-file').setInputFiles(pdfFile());
      await expectInsideWindow(page, 'letters, the filing panel');
      await panel.getByTestId('letter-save').click();

      await expect(page.getByTestId('letters-message')).toHaveText(
        ar('m12bRcFiled'),
      );
      await expect(panel).toBeHidden();
      // Told that it was filed, and shown nothing of it.
      await expect(screen).not.toContainText('الردّ على طلب البيانات الدورية');
      await expect(page.getByTestId('letters-register-refused')).toBeVisible();
      expect(posts).toHaveLength(1);
      const sent = posts[0];
      for (const [name, value] of [
        ['direction', 'SENT'],
        ['letterDate', '2026-11-10'],
        ['referenceNumber', '10/4/2231'],
        ['subject', 'الردّ على طلب البيانات الدورية'],
      ] as const) {
        expect(sent, `the ${name} field`).toMatch(
          new RegExp(`name="${name}"\\r\\n\\r\\n${value}\\r\\n`),
        );
      }
      expect(sent).toContain('name="file"');
      expect(sent).not.toContain('name="summary"');
      expect(
        gets,
        'a holder of the recording code asked for the register',
      ).toBe(0);
    });

    test('letters — a refusal is drawn INSIDE the open panel and what was typed is still there', async ({
      page,
    }) => {
      await mockAuth(page, [LETTER_RECORD]);
      await page.route(LETTERS, (route) =>
        route.fulfill({
          status: 400,
          json: { statusCode: 400, message: 'English from the server' },
        }),
      );
      await page.goto('/regulator-correspondence');
      await page.getByTestId('letter-new').click();
      const panel = page.getByTestId('letter-panel');
      await panel.getByTestId('letter-field-letterDate').fill('2026-11-10');
      await panel.getByTestId('letter-field-subject').fill('كتاب تجريبي');
      await panel.getByTestId('letter-field-summary').fill('ملخّص ما ورد.');
      await panel.getByTestId('letter-save').click();
      const said = panel.locator('[data-side-panel-error]');
      await expect(said).toBeVisible();
      await expectArabic(said);
      await expect(said).not.toContainText('English from the server');
      await expect(panel.getByTestId('letter-field-subject')).toHaveValue(
        'كتاب تجريبي',
      );
      await expect(panel.getByTestId('letter-field-summary')).toHaveValue(
        'ملخّص ما ورد.',
      );
      await expectAbsentWithin(page.locator('main'), (m) =>
        m.getByTestId('letters-message'),
      );
    });

    test('letters — a reader: loading, an empty register with its next step, a server error in Arabic; no create button without the recording code; with neither code the refusal names the act', async ({
      page,
    }) => {
      await mockAuth(page, [LETTER_READ]);
      const held = heldRoute((route) =>
        route.fulfill({ status: 200, json: [] }),
      );
      await page.route(LETTERS, held.handler);
      await page.goto('/regulator-correspondence');
      const screen = page.locator('main');
      await expect(
        screen
          .locator('[role="status"]')
          .filter({ hasText: ar('commonLoading') }),
      ).toBeVisible();
      await expectInsideWindow(page, 'letters, loading');
      held.release();
      const empty = page.getByTestId('letters-empty');
      await expect(empty).toContainText(ar('m12bRcEmpty'));
      await expect(empty).toContainText(ar('m12bRcEmptyNextReader'));
      await expect(page.getByTestId('letters-audit-note')).toHaveText(
        ar('m12bRcAuditNote'),
      );
      await expectAbsentWithin(screen, (s) => s.getByTestId('letter-new'));

      await page.unroute(LETTERS);
      await page.route(LETTERS, (route) => route.fulfill(SERVER_ERROR));
      await page.reload();
      const alert = page.getByTestId('letters-error');
      await expect(alert).toBeVisible();
      await expectArabic(alert);
      await expect(alert).not.toContainText('Internal server error');

      let asked = 0;
      await page.unroute(LETTERS);
      await page.route(LETTERS, (route) => {
        asked += 1;
        return route.fulfill({
          status: 403,
          json: { code: 'PERMISSION_IS_NOT_HELD', statusCode: 403 },
        });
      });
      await mockAuth(page, ['customer.read']);
      await page.goto('/regulator-correspondence');
      await expect(page.locator('main [role="alert"]').first()).toContainText(
        ar('m12bRcRefusalAct'),
      );
      expect(asked).toBe(0);
    });

    test('letters — the register: direction in words, the reference read left to right, a letter without one says so, the paper is opened; two hundred letters and a very long subject stay inside the window', async ({
      page,
    }) => {
      await mockAuth(page, [LETTER_READ, LETTER_RECORD]);
      const all = [
        letter(1, { subject: LONG_NAME, summary: LONG_NAME, hasPaper: true }),
        letter(2, {
          direction: 'SENT',
          referenceNumber: null,
          summary: null,
          recordedByName: null,
        }),
        ...Array.from({ length: 198 }, (_, i) => letter(i + 3)),
      ];
      await page.route(LETTERS, (route) =>
        route.fulfill({ status: 200, json: all }),
      );
      await page.route(`${LETTERS}/letter-1/paper`, (route) =>
        route.fulfill({
          status: 200,
          contentType: 'image/png',
          body: Buffer.from('png fixture'),
        }),
      );
      await recordSavedNames(page);
      await page.goto('/regulator-correspondence');
      const list = page.getByTestId('letters-list');
      await expect(list.locator('[data-letter]')).toHaveCount(200);
      // Both codes: the register AND the button.
      await expect(page.getByTestId('letter-new')).toBeVisible();

      const first = list.locator('[data-letter="letter-1"]');
      await expect(first).toContainText(LONG_NAME);
      await expect(first.locator('[data-letter-direction]')).toHaveText(
        ar('m12bRcBadgeReceived'),
      );
      const reference = first.locator('[data-letter-reference] [data-ltr]');
      await expect(reference).toHaveText('10/4/1001');
      await expect(reference).toHaveAttribute('dir', 'ltr');

      const second = list.locator('[data-letter="letter-2"]');
      await expect(second.locator('[data-letter-direction]')).toHaveText(
        ar('m12bRcBadgeSent'),
      );
      await expect(second.locator('[data-letter-reference]')).toHaveText(
        ar('m12bRcNoReference'),
      );
      await expect(second).toContainText(ar('m12bUnknownPerson'));
      await expectAbsentWithin(second, (s) =>
        s.getByTestId('letter-paper-letter-2'),
      );
      await expect(list).not.toContainText('RECEIVED');
      await expectInsideWindow(page, 'letters, 200 rows and a long subject');

      await first.getByTestId('letter-paper-letter-1').click();
      await expect
        .poll(() => savedNames(page))
        .toEqual([`${ar('m12bRcPaperFile')}.png`]);
    });

    // ── /daily-activity-report ────────────────────────────────────────────────────────────

    test('daily report — loading; with no day chosen it asks for no date and shows yesterday; each record by its kind in words and its name, the acts counted in words, first and last time; a record with no name shows its kind alone and never its id', async ({
      page,
    }) => {
      await mockAuth(page, DAILY_READ);
      const dates: (string | null)[] = [];
      const held = heldRoute(async (route) => {
        dates.push(new URL(route.request().url()).searchParams.get('date'));
        await route.fulfill({
          status: 200,
          json: dailyReport({
            totalActs: 9,
            truncated: true,
            employees: [
              {
                userId: 'user-7',
                name: LONG_NAME,
                total: 8,
                signIns: 2,
                records: [
                  {
                    entityType: 'Customer',
                    entityId: 'cus-11111111',
                    recordName: 'شركة الأفق للتجارة',
                    acts: [
                      { action: 'UPDATE', count: 2 },
                      { action: 'READ', count: 1 },
                    ],
                    total: 3,
                    firstAt: '2026-12-26T06:05:00.000Z',
                    lastAt: '2026-12-26T11:30:00.000Z',
                  },
                  {
                    entityType: 'Document',
                    entityId: 'doc-22222222',
                    recordName: null,
                    acts: [{ action: 'EXPORT', count: 1 }],
                    total: 1,
                    firstAt: '2026-12-26T07:15:00.000Z',
                    lastAt: '2026-12-26T07:15:00.000Z',
                  },
                  {
                    entityType: 'SomethingNobodyWorded',
                    entityId: 'xyz-33333333',
                    recordName: null,
                    acts: [{ action: 'AN_ACT_NOBODY_WORDED', count: 4 }],
                    total: 4,
                    firstAt: '2026-12-26T08:00:00.000Z',
                    lastAt: '2026-12-26T08:45:00.000Z',
                  },
                ],
              },
              {
                userId: 'user-8',
                name: null,
                total: 1,
                signIns: 1,
                records: [],
              },
            ],
          }),
        });
      });
      await page.route(DAILY, held.handler);
      await page.goto('/daily-activity-report');
      const screen = page.locator('main');
      await expect(
        screen
          .locator('[role="status"]')
          .filter({ hasText: ar('commonLoading') }),
      ).toBeVisible();
      await expectInsideWindow(page, 'daily report, loading');
      held.release();

      const list = page.getByTestId('daily-list');
      await expect(list).toBeVisible();
      expect(dates[0], 'the first read named a day').toBeNull();
      await expect(page.getByTestId('daily-date')).toHaveValue('2026-12-26');
      await expect(page.getByTestId('daily-truncated')).toHaveText(
        ar('m12bDrTruncated'),
      );

      const one = list.locator('[data-daily-employee="user-7"]');
      await expect(one).toContainText(LONG_NAME);
      await expect(one.locator('[data-daily-totals]')).toHaveText(
        ar('m12bDrEmployeeLine', { الإجراءات: 8, الدخول: 2 }),
      );
      const customer = one.locator('[data-daily-record="Customer"]');
      await expect(customer.locator('[data-daily-record-name]')).toContainText(
        'شركة الأفق للتجارة',
      );
      await expect(
        customer.locator('[data-daily-record-name] a'),
      ).toHaveAttribute('href', '/customers/cus-11111111');
      await expect(customer.locator('[data-act="UPDATE"]')).toHaveText(
        ar('m12bDrActLine', { الإجراء: ar('auditActionUpdate'), العدد: 2 }),
      );
      await expect(customer.locator('[data-act="READ"]')).toHaveText(
        ar('m12bDrActLine', { الإجراء: ar('auditActionRead'), العدد: 1 }),
      );
      await expect(customer.locator('[data-daily-times]')).toContainText(
        '09:05',
      );
      await expect(customer.locator('[data-daily-times]')).toContainText(
        '14:30',
      );

      const document = one.locator('[data-daily-record="Document"]');
      await expect(document.locator('[data-daily-record-name]')).toHaveText(
        ar('docHeading'),
      );
      await expect(document.locator('[data-daily-times]')).toContainText(
        '10:15',
      );
      const unworded = one.locator(
        '[data-daily-record="SomethingNobodyWorded"]',
      );
      await expect(unworded.locator('[data-daily-record-name]')).toHaveText(
        ar('m12bDrOtherRecord'),
      );
      await expect(unworded.locator('[data-daily-acts]')).toHaveText(
        ar('m12bDrActLine', { الإجراء: ar('m12bDrOtherAct'), العدد: 4 }),
      );
      // Neither an id nor a stored word is drawn anywhere.
      for (const raw of [
        'cus-11111111',
        'doc-22222222',
        'xyz-33333333',
        'SomethingNobodyWorded',
        'AN_ACT_NOBODY_WORDED',
        'UPDATE',
        'EXPORT',
      ]) {
        await expect(list).not.toContainText(raw);
      }

      const two = list.locator('[data-daily-employee="user-8"]');
      await expect(two).toContainText(ar('m12bUnknownPerson'));
      await expect(two).toContainText(ar('m12bDrNoRecords'));
      await expectInsideWindow(page, 'daily report, a long name');
    });

    test('daily report — choosing a day asks for THAT day; an empty day says so and what to do next; two hundred employees stay inside the window', async ({
      page,
    }) => {
      await mockAuth(page, DAILY_READ);
      const dates: (string | null)[] = [];
      await page.route(DAILY, (route) => {
        const date = new URL(route.request().url()).searchParams.get('date');
        dates.push(date);
        return route.fulfill({
          status: 200,
          json:
            date === null
              ? dailyReport({
                  totalActs: 200,
                  employees: Array.from({ length: 200 }, (_, i) => ({
                    userId: `user-${i}`,
                    name: `موظف تجريبي ${i}`,
                    total: 1,
                    signIns: 1,
                    records: [],
                  })),
                })
              : dailyReport({ date }),
        });
      });
      await page.goto('/daily-activity-report');
      await expect(
        page.getByTestId('daily-list').locator('[data-daily-employee]'),
      ).toHaveCount(200);
      await expectInsideWindow(page, 'daily report, 200 employees');

      await page.getByTestId('daily-date').fill('2026-12-20');
      const empty = page.getByTestId('daily-empty');
      await expect(empty).toContainText(ar('m12bDrEmpty'));
      await expect(empty).toContainText(ar('m12bDrEmptyNext'));
      await expect(page.getByTestId('daily-date')).toHaveValue('2026-12-20');
      expect(dates.at(-1)).toBe('2026-12-20');
      await expectInsideWindow(page, 'daily report, an empty day');
    });

    test('daily report — a server error is said in Arabic with the way forward and the day box stays; a day that is not over is refused in words; without the code the refusal names the act and nothing is asked for', async ({
      page,
    }) => {
      await mockAuth(page, DAILY_READ);
      let answer: { status: number; json: unknown } = SERVER_ERROR;
      await page.route(DAILY, (route) => route.fulfill(answer));
      await page.goto('/daily-activity-report');
      const alert = page.getByTestId('daily-error');
      await expect(alert).toBeVisible();
      await expectArabic(alert);
      await expect(alert).not.toContainText('Internal server error');
      await expect(alert).toContainText(ar('m12bDrErrorNext'));
      await expect(page.getByTestId('daily-date')).toBeVisible();

      answer = refusal('DAILY_REPORT_DAY_NOT_OVER');
      await page.reload();
      await expect(page.getByTestId('daily-error')).toContainText(
        ar('drDailyReportDayNotOver'),
      );

      let asked = 0;
      await page.unroute(DAILY);
      await page.route(DAILY, (route) => {
        asked += 1;
        return route.fulfill({
          status: 403,
          json: { code: 'PERMISSION_IS_NOT_HELD', statusCode: 403 },
        });
      });
      await mockAuth(page, ['customer.read']);
      await page.goto('/daily-activity-report');
      await expect(page.locator('main [role="alert"]').first()).toContainText(
        ar('m12bDrRefusalAct'),
      );
      expect(asked).toBe(0);
    });
  });
}
