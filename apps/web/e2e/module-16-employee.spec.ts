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
import type {
  EmployeeFitness,
  FitnessExam,
  FitnessExperience,
  FitnessQualification,
} from '../lib/staff/employee-fitness-api';
import type { EmployeeLeaving } from '../lib/staff/employee-leaving-api';
import type { JobTitle } from '../lib/staff/job-title-api';
import type { CbjApproval } from '../lib/supporting-operations/employee-api';
import { translate, type TranslationKey } from '../lib/i18n/translations';

/*
 * MODULE 16 — THE STATES GATE FOR THE EMPLOYEE HALF OF THE MODULE.
 *
 *     /settings/job-titles         the office's own list of titles
 *     /employees                   the title chosen while a person is recorded
 *     /employees/[id]?tab=…        fitness · the Central Bank's approval per line · leaving
 *
 * Each at 1440 and at 390: loading, empty with its next step, error, refused, a very long name,
 * two hundred rows, and no sideways scroll — measured on the shell's pieces and on the document.
 *
 * ⚠️ FIXTURES, NOT THE REAL API (`page.route`). The words of an article are a stand-in here
 * («نصّ تجريبي»): what the instrument says arrives from the api and its own suite proves it.
 */

const WIDTHS = [1440, 390] as const;
const API = 'http://localhost:4000';
const EMP = `${API}/employees/emp-1`;
const ar = (key: TranslationKey, params?: Record<string, string | number>) =>
  translate('AR', key, params);

/** Pictures for a person to look at, written only when a folder is named. */
async function shot(page: Page, name: string) {
  const folder = process.env.MODULE_16_EMPLOYEE_PICTURES;
  if (!folder) return;
  const width = page.viewportSize()?.width ?? 0;
  await page.screenshot({
    path: `${folder}/${name}-${width}.png`,
    fullPage: true,
  });
}

const ME_BASE = {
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
  await page.route(`${API}/insurance-lines`, (route) =>
    route.fulfill({ status: 200, json: LINES }),
  );
}

const SERVER_ERROR = {
  status: 500,
  json: { statusCode: 500, message: 'Internal server error' },
};
const refusal = (code: string, status = 409) => ({
  status,
  json: { statusCode: status, code, message: 'English from the server' },
});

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

/** A panel is still sliding when it is first drawn; measured only once it stands still. */
async function expectPanelInsideWindow(page: Page, panel: Locator) {
  await expect(panel).toBeVisible();
  await expect
    .poll(async () => {
      const box = await panel.boundingBox();
      const width = page.viewportSize()?.width ?? 0;
      return box !== null && box.x >= -1 && box.x + box.width <= width + 1;
    })
    .toBe(true);
  expect(
    await panel.evaluate((el) => el.scrollWidth - el.clientWidth),
    'the panel scrolls sideways',
  ).toBeLessThanOrEqual(1);
}

const pdf = () => ({
  name: 'ورقة.pdf',
  mimeType: 'application/pdf',
  buffer: Buffer.from('%PDF-1.4 fixture'),
});

const LONG_NAME =
  'عبد الرحمن بن عبد العزيز بن محمد آل الشيخ المنصوري الهاشمي القرشي المعروف بأبي الفضل الدمشقي';
const ARTICLE = 'نصّ تجريبي يقف مكان نصّ المادة كما يصل من النظام.';

// ── made-up rows ─────────────────────────────────────────────────────────────────────────────

const LINES = [
  {
    id: 'line-motor',
    code: 'MOTOR',
    nameEn: 'Motor',
    nameAr: 'تأمين المركبات',
    category: 'GENERAL',
    isStandard: true,
  },
  {
    id: 'line-life',
    code: 'LIFE',
    nameEn: 'Life',
    nameAr: 'تأمين الحياة الفردي',
    category: 'LIFE',
    isStandard: true,
  },
];

function title(n: number, part: Partial<JobTitle> = {}): JobTitle {
  return {
    id: `title-${n}`,
    nameAr: `مسمّى ${n}`,
    nameEn: null,
    retired: false,
    employees: 0,
    ...part,
  };
}

const STAMP = {
  recordedByName: 'لينا حداد',
  recordedAt: '2026-12-01T08:00:00.000Z',
  withdrawn: null,
};

function qualification(
  part: Partial<FitnessQualification> = {},
): FitnessQualification {
  return {
    ...STAMP,
    id: 'q-1',
    level: 'BACHELOR',
    subject: 'إدارة المخاطر والتأمين',
    issuer: 'الجامعة الأردنية',
    awardedOn: '2015-06-01',
    expiresOn: null,
    expiry: 'NONE',
    servesSpecialLines: false,
    documentId: 'doc-q-1',
    ...part,
  };
}
function experience(part: Partial<FitnessExperience> = {}): FitnessExperience {
  return {
    ...STAMP,
    id: 'x-1',
    kind: 'TECHNICAL_WORK',
    employerName: 'شركة تأمين تجريبية',
    category: 'GENERAL',
    linesNote: 'المركبات والحريق',
    startsOn: '2016-01-01',
    endsOn: '2021-01-01',
    certifiedLetterDocumentId: 'doc-x-1',
    jobDescriptionDocumentId: null,
    socialSecurityDocumentId: null,
    ...part,
  };
}
function exam(part: Partial<FitnessExam> = {}): FitnessExam {
  return {
    ...STAMP,
    id: 'e-1',
    outcome: 'FAILED',
    applicationOn: '2026-05-01',
    happenedOn: '2026-06-10',
    exemptionGround: null,
    note: null,
    documentId: null,
    ...part,
  };
}

const LADDER: NonNullable<EmployeeFitness['ladder']> = {
  article: '6',
  intro: ARTICLE,
  types: [
    {
      category: 'GENERAL',
      steps: [
        {
          level: 'BACHELOR',
          clause: '6/أ/2',
          text: ARTICLE,
          qualificationRecorded: true,
          options: [
            {
              kind: 'TECHNICAL_WORK',
              clause: '6/أ/2/أ',
              text: ARTICLE,
              yearsAsked: 5,
              monthsRecorded: 62,
              reached: true,
            },
            {
              kind: 'GENERAL_MANAGER',
              clause: '6/أ/2/ب',
              text: ARTICLE,
              yearsAsked: null,
              monthsRecorded: 0,
              reached: false,
            },
          ],
        },
      ],
    },
  ],
  specialLines: {
    clause: '6/ب',
    intro: ARTICLE,
    options: [ARTICLE],
    asked: ['تأمين الائتمان', 'تأمين الطيران'],
    recorded: false,
  },
  interruption: {
    clause: '8/ج',
    text: ARTICLE,
    applies: true,
    hoursAsked: 40,
  },
  exam: {
    clause: '9/أ',
    text: ARTICLE,
    formerlyApproved: ARTICLE,
    grounds: [
      {
        ground: 'DEGREE_AND_CERTIFICATE',
        clause: '9/ب/2',
        text: `${ARTICLE} (إعفاء)`,
      },
    ],
  },
};

function fitness(part: Partial<EmployeeFitness> = {}): EmployeeFitness {
  return {
    employeeId: 'emp-1',
    fullName: 'سامر العلي',
    today: '2026-12-28',
    left: false,
    capacity: 'BUSINESS_MANAGER',
    residence: {
      residesInJordan: true,
      worksFullTime: null,
      recordedByName: 'لينا حداد',
      recordedAt: '2026-12-01T08:00:00.000Z',
      clause: '22/هـ',
      articleText: ARTICLE,
    },
    ladder: LADDER,
    gaps: [
      'RESIDENCE_NOT_RECORDED',
      'SPECIAL_LINES',
      'EXAM',
      'EXPERIENCE_JOB_DESCRIPTION',
      'CENTRAL_BANK_APPROVAL',
      'YEARLY_DECLARATION',
    ],
    qualifications: [
      qualification(),
      qualification({
        id: 'q-2',
        level: 'PROFESSIONAL_CERTIFICATE',
        subject: 'دبلوم التأمين المهني',
        issuer: 'معهد تجريبي',
        expiresOn: '2027-01-20',
        expiry: 'ENDING',
        documentId: null,
      }),
    ],
    experiences: [experience()],
    exams: [exam()],
    exam: {
      state: 'MAY_SIT_AGAIN',
      on: null,
      retakesLeft: 2,
      until: '2027-05-01',
      from: null,
      courseHoursAsked: 40,
    },
    declaration: {
      asked: true,
      year: 2026,
      recordedThisYear: false,
      clause: '22/و',
      intro: ARTICLE,
      executiveWork: `${ARTICLE} (عمل تنفيذي)`,
      otherBroker: `${ARTICLE} (وسيط آخر)`,
    },
    declarations: [
      {
        id: 'd-1',
        year: 2025,
        declaredOn: '2025-02-01',
        noExecutiveWork: true,
        noOtherBrokerInterest: false,
        note: 'حصّة صغيرة في مكتب تجريبي بيعت لاحقاً',
        documentId: null,
        recordedByName: null,
        recordedAt: '2025-02-02T08:00:00.000Z',
      },
    ],
    ...part,
  };
}

const EMPTY_FITNESS = fitness({
  capacity: null,
  ladder: null,
  gaps: ['CAPACITY', 'QUALIFICATION', 'EXPERIENCE'],
  qualifications: [],
  experiences: [],
  exams: [],
  exam: null,
  declarations: [],
  declaration: { ...fitness().declaration, asked: false },
});

function approval(part: Partial<CbjApproval> = {}): CbjApproval {
  return {
    status: 'CURRENT',
    approvalDate: '2024-09-15',
    types: ['GENERAL'],
    branches: [
      {
        id: 'br-1',
        insuranceLineId: 'line-motor',
        officeInsuranceLineId: null,
        category: 'GENERAL',
        nameEn: 'Motor',
        nameAr: 'تأمين المركبات',
        code: 'MOTOR',
        approvedOn: '2024-09-15',
        expiresOn: '2027-01-15',
        expiry: 'ENDING',
        documentId: 'doc-br-1',
      },
    ],
    twoTypes: {
      articleText: `${ARTICLE} (النوعان)`,
      acknowledgementText: 'أقرّ بأنني قرأت النص — نصّ تجريبي.',
      declared: null,
    },
    countsTowardMinimumStaff: true,
    ...part,
  };
}

function detail(part: Record<string, unknown> = {}) {
  return {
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
    cbjApproval: approval(),
    ...part,
  };
}

async function mockEmployee(page: Page, part: Record<string, unknown> = {}) {
  await page.route(EMP, (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ status: 200, json: detail(part) })
      : route.fallback(),
  );
}

const NO_WORK = {
  customers: [],
  leads: [],
  prospects: [],
  quoteRequests: [],
  claims: [],
  complaints: [],
  serviceRequests: [],
};
function leaving(part: Partial<EmployeeLeaving> = {}): EmployeeLeaving {
  return {
    employeeId: 'emp-1',
    fullName: 'سامر العلي',
    account: { id: 'user-9', isActive: true },
    work: {
      ...NO_WORK,
      customers: [
        {
          id: 'c-1',
          label: 'شركة الأفق التجريبية',
          customerName: null,
          blocked: false,
        },
        { id: 'c-2', label: LONG_NAME, customerName: null, blocked: false },
      ],
      claims: [
        {
          id: 'cl-1',
          label: '2026/14',
          customerName: 'مؤسسة النهر',
          blocked: false,
        },
      ],
      serviceRequests: [
        {
          id: 'sr-1',
          label: null,
          customerName: 'مؤسسة النهر',
          blocked: false,
        },
      ],
    },
    codedWork: [],
    total: 4,
    movable: part.total ?? 4,
    recipients: [
      { id: 'user-2', fullName: 'رنا الزعبي' },
      { id: 'user-3', fullName: LONG_NAME },
    ],
    history: [],
    ...part,
  };
}

const READ = ['employee.read'];
const FIT_READ = [...READ, 'employee.fitness.read'];
const FIT = [...FIT_READ, 'employee.fitness.manage'];
const APPROVE = [...FIT, 'employee.update', 'insurer.read'];
const LEAVE = [...READ, 'employee.hand-over', 'customer.read'];

test.use({ timezoneId: 'Asia/Amman' });

for (const width of WIDTHS) {
  test.describe(`module 16, the employee, at ${width}`, () => {
    test.use({ viewport: { width, height: width === 390 ? 844 : 900 } });

    // ── /settings/job-titles ───────────────────────────────────────────────────────────────

    test('job titles — loading, then an empty list with its next step; the first title is added in a side panel', async ({
      page,
    }) => {
      await mockAuth(page, ['job-title.manage']);
      let rows: JobTitle[] = [];
      let sent: unknown = null;
      const held = heldRoute((route) =>
        route.fulfill({ status: 200, json: rows }),
      );
      await page.route(`${API}/job-titles`, async (route) => {
        if (route.request().method() === 'POST') {
          sent = route.request().postDataJSON();
          rows = [title(1, { nameAr: 'مدير فرع' })];
          await route.fulfill({ status: 201, json: rows[0] });
          return;
        }
        await held.handler(route);
      });
      await page.goto('/settings/job-titles');
      await expect(
        page
          .locator('main [role="status"]')
          .filter({ hasText: ar('commonLoading') }),
      ).toBeVisible();
      held.release();
      await expect(page.getByTestId('job-titles-empty')).toContainText(
        ar('m16eJtEmptyNext'),
      );
      await expectInsideWindow(page, 'job titles, empty');
      await shot(page, 'job-titles-empty');

      await page.getByTestId('job-title-new').click();
      const panel = page.getByTestId('job-title-panel');
      await expectPanelInsideWindow(page, panel);
      await page.getByTestId('job-title-save').click();
      await expect(page.getByTestId('job-title-name-ar')).toHaveAttribute(
        'aria-invalid',
        'true',
      );
      expect(sent).toBeNull();
      await page.getByTestId('job-title-name-ar').fill('مدير فرع');
      await page.getByTestId('job-title-save').click();
      await expect(page.getByTestId('job-titles-message')).toHaveText(
        ar('m16eJtSaved'),
      );
      expect(sent).toEqual({ nameAr: 'مدير فرع' });
      await expect(page.locator('[data-job-title="title-1"]')).toContainText(
        ar('m16eJtNoHolders'),
      );
    });

    test('job titles — two hundred of them and one very long name; reword, retire with a question, bring back; a duplicate is refused inside the panel', async ({
      page,
    }) => {
      await mockAuth(page, ['job-title.manage']);
      let rows = [
        title(1, { nameAr: LONG_NAME, nameEn: 'Branch manager', employees: 3 }),
        ...Array.from({ length: 199 }, (_, i) => title(i + 2)),
      ];
      await page.route(`${API}/job-titles`, (route) =>
        route.fulfill({ status: 200, json: rows }),
      );
      await page.route(`${API}/job-titles/title-1`, (route) =>
        route.fulfill(refusal('JOB_TITLE_ALREADY_EXISTS')),
      );
      await page.route(`${API}/job-titles/title-1/retirement`, (route) => {
        rows = rows.map((r) =>
          r.id === 'title-1' ? { ...r, retired: true } : r,
        );
        return route.fulfill({ status: 201, json: rows[0] });
      });
      await page.route(`${API}/job-titles/title-1/return`, (route) => {
        rows = rows.map((r) =>
          r.id === 'title-1' ? { ...r, retired: false } : r,
        );
        return route.fulfill({ status: 201, json: rows[0] });
      });
      await page.goto('/settings/job-titles');
      const inUse = page.getByTestId('job-titles-in-use');
      await expect(inUse).toContainText(
        ar('m16eJtInUseHeading', { العدد: 200 }),
      );
      const first = page.locator('[data-job-title="title-1"]');
      await expect(first).toContainText(ar('m16eJtHolders', { العدد: 3 }));
      await expectInsideWindow(page, 'job titles, 200');
      // The acts end the row; on a phone they stand under the title.
      const row = page.locator('[data-job-title="title-2"]');
      const words = (await row.getByRole('heading').boundingBox())!;
      const edit = (await page
        .getByTestId('job-title-edit-title-2')
        .boundingBox())!;
      const whole = (await row.boundingBox())!;
      if (width === 390) {
        expect(edit.y).toBeGreaterThanOrEqual(words.y + words.height);
      } else {
        expect(edit.x).toBeLessThan(whole.x + whole.width / 3);
      }
      await page.getByTestId('job-titles-in-use').scrollIntoViewIfNeeded();
      await shot(page, 'job-titles-200');

      await page.getByTestId('job-title-edit-title-1').click();
      const panel = page.getByTestId('job-title-panel');
      await expect(panel).toContainText(ar('m16eJtEditHint'));
      await page.getByTestId('job-title-save').click();
      await expect(panel.getByRole('alert')).toBeVisible();
      await expect(panel.getByRole('alert')).not.toContainText('English');
      await expect(page.getByTestId('job-title-name-ar')).toHaveValue(
        LONG_NAME,
      );
      await page.keyboard.press('Escape');

      await page.getByTestId('job-title-retire-title-1-trigger').click();
      await expect(page.getByRole('dialog')).toContainText(LONG_NAME);
      await page
        .getByRole('dialog')
        .getByRole('button', { name: ar('m16eJtRetire') })
        .click();
      await expect(page.getByTestId('job-titles-message')).toHaveText(
        ar('m16eJtRetiredDone'),
      );
      await expect(page.getByTestId('job-titles-retired')).toContainText(
        LONG_NAME,
      );
      await page.getByTestId('job-title-return-title-1').click();
      await expect(page.getByTestId('job-titles-message')).toHaveText(
        ar('m16eJtReturned'),
      );
    });

    test('job titles — an error says so in Arabic, and without the code nothing is asked for', async ({
      page,
    }) => {
      await mockAuth(page, ['job-title.manage']);
      await page.route(`${API}/job-titles`, (route) =>
        route.fulfill(SERVER_ERROR),
      );
      await page.goto('/settings/job-titles');
      await expect(page.getByTestId('job-titles-error')).not.toContainText(
        'Internal',
      );
      await expectInsideWindow(page, 'job titles, error');
    });

    test('job titles — refused', async ({ page }) => {
      await mockAuth(page, READ);
      let asked = false;
      await page.route(`${API}/job-titles`, (route) => {
        asked = true;
        return route.fulfill({ status: 200, json: [] });
      });
      await page.goto('/settings/job-titles');
      await expect(page.getByTestId('job-titles-refused')).toContainText(
        ar('m16eJtRefusalAct'),
      );
      expect(asked).toBe(false);
    });

    // ── the title on the employee forms ────────────────────────────────────────────────────

    test('recording a person — the title is chosen from the list and its id is sent; a retired one is not offered', async ({
      page,
    }) => {
      await mockAuth(page, [...READ, 'employee.create']);
      let sent: Record<string, unknown> | null = null;
      await page.route(`${API}/employees`, (route) => {
        if (route.request().method() === 'POST') {
          sent = route.request().postDataJSON() as Record<string, unknown>;
          return route.fulfill({ status: 201, json: detail() });
        }
        return route.fulfill({ status: 200, json: [] });
      });
      await page.route(`${API}/job-titles`, (route) =>
        route.fulfill({
          status: 200,
          json: [title(1), title(2, { retired: true })],
        }),
      );
      await page.goto('/employees');
      await page.getByTestId('emp-new').click();
      const box = page.getByTestId('employee-job-title');
      await expect(box.locator('option')).toHaveText([
        ar('m16eTitleNone'),
        'مسمّى 1',
      ]);
      await box.selectOption('title-1');
      await page.locator('[data-person-field="givenName"]').fill('سامر');
      await page.locator('[data-person-field="familyName"]').fill('العلي');
      await page.locator('[data-person-field="nationalId"]').fill('9991000001');
      await page.locator('[data-person-field="hireDate"]').fill('2026-01-05');
      await shot(page, 'employee-create');
      await page
        .getByTestId('employee-create-form')
        .locator('button[type="submit"]')
        .click();
      await expect(page.getByTestId('emp-created')).toBeVisible();
      expect(sent).toMatchObject({ jobTitleId: 'title-1' });
      expect(sent).not.toHaveProperty('position');
    });

    test('recording a person — an office with no list writes the title, and is told where the list is made', async ({
      page,
    }) => {
      await mockAuth(page, [...READ, 'employee.create', 'job-title.manage']);
      await page.route(`${API}/employees`, (route) =>
        route.fulfill({ status: 200, json: [] }),
      );
      await page.route(`${API}/job-titles`, (route) =>
        route.fulfill({ status: 200, json: [] }),
      );
      await page.goto('/employees');
      await page.getByTestId('emp-new').click();
      const written = page.locator('[data-job-title-written]');
      await expect(written).toContainText(ar('m16eTitleListEmpty'));
      await expect(
        written.getByRole('link', { name: ar('m16eTitleListEmptyLink') }),
      ).toHaveAttribute('href', '/settings/job-titles');
      await page.getByTestId('employee-job-title').fill('وسيط');
      await expect(page.getByTestId('employee-job-title')).toHaveValue('وسيط');
    });

    test('correcting a record — a title typed before the list existed is kept until another is chosen', async ({
      page,
    }) => {
      await mockAuth(page, [...READ, 'employee.update']);
      await mockEmployee(page, { position: 'كاتب قديم' });
      let sent: unknown = null;
      await page.route(EMP, (route) => {
        if (route.request().method() !== 'PATCH') return route.fallback();
        sent = route.request().postDataJSON();
        return route.fulfill({ status: 200, json: detail() });
      });
      await page.route(`${API}/job-titles`, (route) =>
        route.fulfill({ status: 200, json: [title(1), title(2)] }),
      );
      await page.goto('/employees/emp-1');
      await page.getByTestId('correct-employee-open').click();
      const form = page.getByTestId('correct-employee-form');
      await expect(form).toContainText(
        ar('m16eTitleFreeKept', { المسمّى: 'كاتب قديم' }),
      );
      await expect(page.getByTestId('correct-employee-save')).toBeDisabled();
      await page.getByTestId('correct-position').selectOption('title-2');
      await page.getByTestId('correct-employee-save').click();
      await expect.poll(() => sent).toEqual({ jobTitleId: 'title-2' });
    });

    // ── fitness ────────────────────────────────────────────────────────────────────────────

    test('fitness — what is missing comes first with its act; the ladder shows the text and what is recorded, and no verdict', async ({
      page,
    }) => {
      await mockAuth(page, FIT);
      await mockEmployee(page);
      const held = heldRoute((route) =>
        route.fulfill({ status: 200, json: fitness() }),
      );
      await page.route(`${EMP}/fitness`, held.handler);
      await page.goto('/employees/emp-1?tab=fitness');
      await expect(
        page
          .locator('main [role="status"]')
          .filter({ hasText: ar('commonLoading') }),
      ).toBeVisible();
      held.release();
      const tab = page.getByTestId('employee-fitness');
      // The strip slides on a phone: the tab the link named is inside the window.
      await expect(page.locator('[data-tab="fitness"]')).toBeInViewport({
        ratio: 0.95,
      });
      await expect(page.getByTestId('fitness-no-verdict')).toHaveText(
        ar('m16eFitNoVerdict'),
      );
      const gaps = page.getByTestId('fitness-gaps');
      await expect(gaps).toContainText(ar('m16eGapsHeading', { العدد: 6 }));
      await expect(gaps.locator('[data-gap="EXAM"]')).toContainText(
        ar('m16eGapExam'),
      );
      const gapsBox = await gaps.boundingBox();
      const standingBox = await page
        .getByTestId('fitness-standing')
        .boundingBox();
      expect(gapsBox!.y).toBeLessThan(standingBox!.y);

      const ladder = page.getByTestId('fitness-ladder');
      await expect(ladder).toContainText(
        ar('m16eLadderReached', { البند: '6/أ/2/أ' }),
      );
      await ladder.locator('[data-ladder-text="GENERAL"] > summary').click();
      await expect(
        ladder.locator('[data-ladder-clause="6/أ/2/أ"]'),
      ).toContainText(ar('m16eLadderMonths', { السنوات: 5, الأشهر: 2 }));
      await expect(
        ladder.locator('[data-ladder-clause="6/أ/2/ب"]'),
      ).toContainText(ar('m16eLadderNoMinimum'));
      await expect(page.getByTestId('fitness-special-lines')).toContainText(
        'تأمين الطيران',
      );
      await expect(page.getByTestId('fitness-interruption')).toContainText(
        ar('m16eInterruptionHours', { الساعات: 40 }),
      );
      await expect(
        page.locator('[data-certificate-expiry="ENDING"]'),
      ).toBeVisible();
      await expect(page.locator('[data-entry="x-1"]')).toContainText(
        ar('m16eExpPaperMissing', { الورقة: ar('m16eExpSocialSecurity') }),
      );
      await expect(
        page.locator('[data-exam-state="MAY_SIT_AGAIN"]'),
      ).toContainText('2027');
      await expect(page.locator('[data-declaration="d-1"]')).toContainText(
        ar('m16ePersonGone'),
      );
      // ⛔ The words that would be a verdict are nowhere on the tab.
      const text = await tab.innerText();
      for (const verdict of ['مؤهَّل للاعتماد', 'لائق', 'مستوفٍ للشروط']) {
        expect(text).not.toContain(verdict);
      }
      expect(text).not.toMatch(/[A-Z]{4,}/);
      await expectInsideWindow(page, 'fitness');
      await shot(page, 'fitness');

      await page.getByTestId('gap-act-APPROVAL').click();
      await expect(page.getByTestId('employee-identity')).toBeVisible();
    });

    test('fitness — an empty file, a complete one, a leaver’s, an error and a refusal', async ({
      page,
    }) => {
      await mockAuth(page, FIT);
      await mockEmployee(page);
      let answer: EmployeeFitness = EMPTY_FITNESS;
      let fails = false;
      await page.route(`${EMP}/fitness`, (route) =>
        fails
          ? route.fulfill(SERVER_ERROR)
          : route.fulfill({ status: 200, json: answer }),
      );
      await page.goto('/employees/emp-1?tab=fitness');
      await expect(page.getByTestId('fitness-no-ladder')).toHaveText(
        ar('m16eLadderNone'),
      );
      await expect(page.getByTestId('fitness-qualifications')).toContainText(
        ar('m16eQualNone'),
      );
      await expect(page.locator('[data-declaration-line]')).toHaveText(
        ar('m16eDecNotAsked'),
      );
      await shot(page, 'fitness-empty');

      answer = fitness({
        gaps: [],
        exam: {
          state: 'MUST_WAIT',
          on: null,
          retakesLeft: 0,
          until: null,
          from: '2028-01-10',
          courseHoursAsked: 40,
        },
      });
      await page.reload();
      await expect(page.getByTestId('fitness-no-gaps')).toContainText(
        ar('m16eGapsNone'),
      );
      await expect(page.locator('[data-exam-state="MUST_WAIT"]')).toContainText(
        ar('m16eExamStateWaitCourses', { الساعات: 40 }),
      );

      answer = fitness({ left: true });
      await page.reload();
      await expect(page.getByTestId('fitness-no-verdict')).toHaveText(
        ar('m16eFitLeft'),
      );
      await expectAbsentWithin(page.getByTestId('employee-fitness'), (s) =>
        s.getByTestId('fitness-open-qualification'),
      );

      fails = true;
      await page.reload();
      await expect(page.getByTestId('fitness-error')).not.toContainText(
        'Internal',
      );
      await expectInsideWindow(page, 'fitness, error');
    });

    test('fitness — a reader is offered no act; without the code there is no tab', async ({
      page,
    }) => {
      await mockAuth(page, FIT_READ);
      await mockEmployee(page);
      await page.route(`${EMP}/fitness`, (route) =>
        route.fulfill({ status: 200, json: fitness() }),
      );
      await page.goto('/employees/emp-1?tab=fitness');
      const tab = page.getByTestId('employee-fitness');
      await expect(tab).toBeVisible();
      await expectAbsentWithin(tab, (s) =>
        s.getByTestId('fitness-open-standing'),
      );
      await expectAbsentWithin(tab, (s) => s.getByTestId('gap-act-EXAM'));
      await expectAbsentWithin(tab, (s) =>
        s.getByTestId('fitness-withdraw-q-1'),
      );
    });

    test('fitness — without the code the link opens the first tab, and leaving is not offered either', async ({
      page,
    }) => {
      await mockAuth(page, READ);
      await mockEmployee(page);
      await page.goto('/employees/emp-1?tab=fitness');
      await expect(page.getByTestId('employee-identity')).toBeVisible();
      const strip = page.getByRole('tablist');
      await expectAbsentWithin(strip, (s) =>
        s.getByRole('tab', { name: ar('m16eFitTab') }),
      );
      await expectAbsentWithin(strip, (s) =>
        s.getByRole('tab', { name: ar('m16eLvTab') }),
      );
    });

    test('fitness — each panel sends its own act; a paper goes first and is named by its id', async ({
      page,
    }) => {
      await mockAuth(page, FIT);
      await mockEmployee(page);
      const sent: Record<string, unknown> = {};
      let papers = 0;
      await page.route(`${EMP}/fitness`, (route) =>
        route.fulfill({ status: 200, json: fitness() }),
      );
      await page.route(`${EMP}/fitness/papers`, (route) => {
        papers += 1;
        return route.fulfill({
          status: 201,
          json: { documentId: `paper-${papers}` },
        });
      });
      for (const act of [
        'standing',
        'qualifications',
        'experiences',
        'exams',
        'declarations',
        'withdrawals',
      ]) {
        await page.route(`${EMP}/fitness/${act}`, (route) => {
          sent[act] = route.request().postDataJSON();
          return route.fulfill({ status: 200, json: fitness() });
        });
      }
      await page.goto('/employees/emp-1?tab=fitness');
      const message = page.getByTestId('fitness-message');

      await page.getByTestId('fitness-open-standing').click();
      await expectPanelInsideWindow(
        page,
        page.getByTestId('fitness-standing-panel'),
      );
      await shot(page, 'panel-standing');
      await page.getByTestId('fitness-capacity').selectOption('PRACTITIONER');
      await page.getByTestId('fitness-full-time').selectOption('YES');
      await page.getByTestId('fitness-standing-save').click();
      await expect(message).toHaveText(ar('m16eSaved'));
      // The unchanged answer is not sent: the api writes who recorded what is.
      expect(sent.standing).toEqual({
        capacity: 'PRACTITIONER',
        worksFullTime: true,
      });

      await page.getByTestId('fitness-open-qualification').click();
      await expectPanelInsideWindow(
        page,
        page.getByTestId('fitness-qualification-panel'),
      );
      await page.getByTestId('qualification-level').selectOption('BACHELOR');
      await page.getByTestId('qualification-subject').fill('المالية');
      await page.getByTestId('qualification-issuer').fill('جامعة تجريبية');
      await page.getByTestId('qualification-paper').setInputFiles(pdf());
      await shot(page, 'panel-qualification');
      await page.getByTestId('qualification-save').click();
      await expect(message).toHaveText(ar('m16eSaved'));
      expect(sent.qualifications).toEqual({
        level: 'BACHELOR',
        subject: 'المالية',
        issuer: 'جامعة تجريبية',
        servesSpecialLines: false,
        documentId: 'paper-1',
      });

      await page.getByTestId('fitness-open-experience').click();
      await expectPanelInsideWindow(
        page,
        page.getByTestId('fitness-experience-panel'),
      );
      await page.getByTestId('experience-kind').selectOption('GENERAL_MANAGER');
      await page.getByTestId('experience-employer').fill('شركة تجريبية');
      await page.getByTestId('experience-category').selectOption('LIFE');
      await page.getByTestId('experience-starts').fill('2018-03-01');
      await page.getByTestId('experience-social').setInputFiles(pdf());
      await shot(page, 'panel-experience');
      await page.getByTestId('experience-save').click();
      await expect(message).toHaveText(ar('m16eSaved'));
      expect(sent.experiences).toEqual({
        kind: 'GENERAL_MANAGER',
        employerName: 'شركة تجريبية',
        category: 'LIFE',
        startsOn: '2018-03-01',
        socialSecurityDocumentId: 'paper-2',
      });

      await page.getByTestId('gap-act-EXAM').click();
      await page.getByTestId('exam-outcome').selectOption('EXEMPT');
      await page
        .getByTestId('exam-ground')
        .selectOption('DEGREE_AND_CERTIFICATE');
      await expect(page.locator('[data-article="exemption"]')).toContainText(
        'إعفاء',
      );
      await page.getByTestId('exam-happened').fill('2026-02-01');
      await page.getByTestId('exam-save').click();
      // The exemption needs its paper: nothing was sent.
      expect(sent.exams).toBeUndefined();
      await page.getByTestId('exam-paper').setInputFiles(pdf());
      await expectPanelInsideWindow(
        page,
        page.getByTestId('fitness-exam-panel'),
      );
      await shot(page, 'panel-exam');
      await page.getByTestId('exam-save').click();
      await expect(message).toHaveText(ar('m16eSaved'));
      expect(sent.exams).toEqual({
        outcome: 'EXEMPT',
        happenedOn: '2026-02-01',
        exemptionGround: 'DEGREE_AND_CERTIFICATE',
        documentId: 'paper-3',
      });

      await page.getByTestId('fitness-open-declaration').click();
      await expectPanelInsideWindow(
        page,
        page.getByTestId('fitness-declaration-panel'),
      );
      await expect(page.getByTestId('declaration-year')).toHaveValue('2026');
      await expect(page.getByTestId('declaration-executive')).not.toBeChecked();
      await page.getByTestId('declaration-on').fill('2026-12-20');
      await page.getByTestId('declaration-executive').check();
      await expect(page.getByTestId('declaration-note')).toBeVisible();
      await shot(page, 'panel-declaration');
      await page.getByTestId('declaration-broker').check();
      await expect(page.getByTestId('declaration-note')).toBeHidden();
      await page.getByTestId('declaration-save').click();
      await expect(message).toHaveText(ar('m16eSaved'));
      expect(sent.declarations).toEqual({
        year: 2026,
        declaredOn: '2026-12-20',
        noExecutiveWork: true,
        noOtherBrokerInterest: true,
      });

      await page.getByTestId('fitness-withdraw-q-1').click();
      const withdraw = page.getByTestId('fitness-withdraw-panel');
      await expect(withdraw).toContainText('إدارة المخاطر والتأمين');
      await page.getByTestId('fitness-withdraw-reason').fill('قصير');
      await page.getByTestId('fitness-withdraw-save').click();
      expect(sent.withdrawals).toBeUndefined();
      await page
        .getByTestId('fitness-withdraw-reason')
        .fill('سُجِّل المؤهّل باسم شخص آخر');
      await shot(page, 'panel-withdraw');
      await page.getByTestId('fitness-withdraw-save').click();
      await expect(message).toHaveText(ar('m16eWithdrawDone'));
      expect(sent.withdrawals).toEqual({
        kind: 'QUALIFICATION',
        id: 'q-1',
        reason: 'سُجِّل المؤهّل باسم شخص آخر',
      });
    });

    test('fitness — a refusal stays inside the panel with what was typed, and the paper is not sent twice', async ({
      page,
    }) => {
      await mockAuth(page, FIT);
      await mockEmployee(page);
      let papers = 0;
      await page.route(`${EMP}/fitness`, (route) =>
        route.fulfill({ status: 200, json: fitness() }),
      );
      await page.route(`${EMP}/fitness/papers`, (route) => {
        papers += 1;
        return route.fulfill({ status: 201, json: { documentId: 'paper-1' } });
      });
      await page.route(`${EMP}/fitness/qualifications`, (route) =>
        route.fulfill(refusal('STAFF_DATES_OUT_OF_ORDER', 422)),
      );
      await page.goto('/employees/emp-1?tab=fitness');
      await page.getByTestId('fitness-open-qualification').click();
      const panel = page.getByTestId('fitness-qualification-panel');
      await page.getByTestId('qualification-level').selectOption('SECONDARY');
      await page.getByTestId('qualification-subject').fill('علمي');
      await page.getByTestId('qualification-issuer').fill('جهة تجريبية');
      await page.getByTestId('qualification-paper').setInputFiles(pdf());
      for (let press = 0; press < 2; press += 1) {
        await page.getByTestId('qualification-save').click();
        await expect(page.getByTestId('qualification-save')).toBeEnabled();
        await expect(panel.getByRole('alert')).toBeVisible();
      }
      await expect(panel.getByRole('alert')).not.toContainText('English');
      await expect(page.getByTestId('qualification-subject')).toHaveValue(
        'علمي',
      );
      expect(papers).toBe(1);
    });

    test('fitness — two hundred entries, one with a very long name and one withdrawn', async ({
      page,
    }) => {
      await mockAuth(page, FIT);
      await mockEmployee(page, { fullName: LONG_NAME });
      await page.route(`${EMP}/fitness`, (route) =>
        route.fulfill({
          status: 200,
          json: fitness({
            fullName: LONG_NAME,
            experiences: Array.from({ length: 200 }, (_, i) =>
              experience({
                id: `x-${i}`,
                employerName:
                  i === 0 ? `${LONG_NAME} ${LONG_NAME}` : `جهة ${i}`,
                withdrawn:
                  i === 1
                    ? {
                        at: '2026-12-02T08:00:00.000Z',
                        reason: 'تكرار',
                        byName: null,
                      }
                    : null,
              }),
            ),
          }),
        }),
      );
      await page.goto('/employees/emp-1?tab=fitness');
      await expect(page.getByTestId('fitness-experiences')).toContainText(
        ar('m16eExpHeading', { العدد: 200 }),
      );
      const withdrawn = page.locator('[data-entry="x-1"]');
      await expect(withdrawn).toHaveAttribute('data-withdrawn', 'true');
      await expect(withdrawn).toContainText('تكرار');
      await expectAbsentWithin(withdrawn, (s) =>
        s.getByTestId('fitness-withdraw-x-1'),
      );
      await expectInsideWindow(page, 'fitness, 200 entries');
    });

    // ── the Central Bank's approval, per line ──────────────────────────────────────────────

    test('approval — each line says when it was approved and how its end stands; its days are changed and its paper is kept', async ({
      page,
    }) => {
      await mockAuth(page, APPROVE);
      await mockEmployee(page);
      let sent: unknown = null;
      await page.route(`${EMP}/cbj-approval/branches/br-1`, (route) => {
        sent = route.request().postDataJSON();
        return route.fulfill({ status: 200, json: approval() });
      });
      await page.goto('/employees/emp-1');
      const branch = page.locator('[data-cbj-branch="br-1"]');
      await expect(branch).toContainText('تأمين المركبات');
      // One way of writing a date on the page.
      await expect(page.locator('[data-cbj-approval-date]')).toContainText(
        // Drawn «2024/9/15»: the marks keep the day, month and year in that order in Arabic.
        '15\u200F/9\u200F/2024',
      );
      await expect(
        branch.locator('[data-branch-expiry="ENDING"]'),
      ).toBeVisible();
      await expect(branch.getByTestId('cbj-branch-paper-br-1')).toBeVisible();
      await expectInsideWindow(page, 'approval');
      await shot(page, 'approval');

      await page.getByTestId('cbj-branch-edit-br-1').click();
      await expectPanelInsideWindow(page, page.getByTestId('cbj-branch-panel'));
      await page.getByTestId('cbj-branch-expires').fill('2028-01-15');
      await page.getByTestId('cbj-branch-save').click();
      await expect
        .poll(() => sent)
        .toEqual({
          approvedOn: '2024-09-15',
          expiresOn: '2028-01-15',
          documentId: 'doc-br-1',
        });
      await expect(page.getByTestId('cbj-branch-panel')).toBeHidden();
    });

    test('approval — a line of the other type opens the article, a reason and an unticked acknowledgement', async ({
      page,
    }) => {
      await mockAuth(page, [...APPROVE, 'declared-act.two-types.declare']);
      let declared = false;
      await page.route(EMP, (route) =>
        route.fulfill({
          status: 200,
          json: detail(
            declared
              ? {
                  cbjApproval: approval({
                    twoTypes: {
                      ...approval().twoTypes!,
                      declared: {
                        at: '2026-12-28T08:00:00.000Z',
                        byName: 'لينا حداد',
                        reason: 'لا موظف ثانياً في المكتب الآن',
                      },
                    },
                  }),
                }
              : {},
          ),
        }),
      );
      let sent: unknown = null;
      await page.route(`${EMP}/cbj-approval/branches`, (route) =>
        route.fulfill(refusal('ONE_PERSON_TWO_TYPES_NEEDS_DECLARATION')),
      );
      await page.route(`${EMP}/cbj-approval/branches/declared`, (route) => {
        sent = route.request().postDataJSON();
        declared = true;
        return route.fulfill({ status: 201, json: approval() });
      });
      await page.goto('/employees/emp-1');
      await page.getByTestId('cbj-approval-add-branch-emp-1').click();
      await page.getByTestId('cbj-branch-line').selectOption('line-life');
      await page.getByTestId('cbj-branch-approved').fill('2026-12-01');
      await page.getByTestId('cbj-branch-save').click();
      const step = page.getByTestId('cbj-two-types-step');
      await expect(step).toContainText('النوعان');
      const tick = page.getByTestId('cbj-two-types-acknowledge');
      await expect(tick).not.toBeChecked();
      await page
        .getByTestId('cbj-two-types-reason')
        .fill('لا موظف ثانياً في المكتب الآن');
      await page.getByTestId('cbj-branch-save').click();
      expect(sent).toBeNull();
      await expectPanelInsideWindow(page, page.getByTestId('cbj-branch-panel'));
      await shot(page, 'panel-two-types');
      await expect(page.getByTestId('cbj-branch-panel')).toContainText(
        ar('m16eCbjTwoAcknowledged'),
      );
      await tick.check();
      await page.getByTestId('cbj-branch-save').click();
      await expect(page.getByTestId('cbj-two-types-declared')).toContainText(
        'لا موظف ثانياً في المكتب الآن',
      );
      expect(sent).toEqual({
        insuranceLineId: 'line-life',
        approvedOn: '2026-12-01',
        reason: 'لا موظف ثانياً في المكتب الآن',
        acknowledged: true,
      });
    });

    test('approval — one who may not declare is told in words, and one who may not attach papers is told that', async ({
      page,
    }) => {
      await mockAuth(page, [...READ, 'employee.update', 'insurer.read']);
      await mockEmployee(page);
      await page.route(`${EMP}/cbj-approval/branches`, (route) =>
        route.fulfill(refusal('ONE_PERSON_TWO_TYPES_NEEDS_DECLARATION')),
      );
      await page.goto('/employees/emp-1');
      await page.getByTestId('cbj-approval-add-branch-emp-1').click();
      const panel = page.getByTestId('cbj-branch-panel');
      await expect(panel).toContainText(ar('m16eCbjPaperNeedsCode'));
      await page.getByTestId('cbj-branch-line').selectOption('line-life');
      await page.getByTestId('cbj-branch-save').click();
      await expect(panel.getByRole('alert')).toContainText(
        ar('m16eCbjTwoNoCode'),
      );
      await expectAbsentWithin(panel, (s) =>
        s.getByTestId('cbj-two-types-step'),
      );
    });

    // ── leaving ────────────────────────────────────────────────────────────────────────────

    test('leaving — the open work is listed by kind and handed over in one act that closes the account', async ({
      page,
    }) => {
      await mockAuth(page, LEAVE);
      await mockEmployee(page);
      let sent: unknown = null;
      await page.route(`${EMP}/leaving`, (route) =>
        route.fulfill({ status: 200, json: leaving() }),
      );
      await page.route(`${EMP}/leaving/hand-over`, (route) => {
        sent = route.request().postDataJSON();
        return route.fulfill({
          status: 201,
          json: leaving({
            account: { id: 'user-9', isActive: false },
            work: NO_WORK,
            total: 0,
            history: [
              {
                id: 'h-1',
                toName: 'رنا الزعبي',
                reason: 'انتهى عمله في المكتب',
                moved: { customers: 2, claims: 1, serviceRequests: 1 },
                at: '2026-12-28T08:00:00.000Z',
              },
            ],
          }),
        });
      });
      await page.goto('/employees/emp-1?tab=leaving');
      await expect(page.getByTestId('leaving-total')).toHaveText(
        ar('m16eLvTotal', { العدد: 4 }),
      );
      const customers = page.locator('[data-leaving-kind="customers"]');
      await expect(
        customers.getByRole('link', { name: 'شركة الأفق التجريبية' }),
      ).toHaveAttribute('href', '/customers/c-1');
      const claims = page.locator('[data-leaving-kind="claims"]');
      await expect(claims).toContainText('مؤسسة النهر');
      await expectAbsentWithin(claims, (s) => s.getByRole('link'));
      await expect(
        page.locator('[data-leaving-kind="serviceRequests"]'),
      ).toContainText('مؤسسة النهر');
      await expectInsideWindow(page, 'leaving');

      // Both boxes are empty: both are said on one press.
      await page.getByTestId('leaving-submit').click();
      await expect(page.locator('#leaving-to-error')).toBeVisible();
      await expect(page.getByTestId('leaving-form')).toContainText(
        ar('errRequired', { الخانة: ar('m16eLvReason') }),
      );
      await page.getByTestId('leaving-reason').fill('انتهى عمله في المكتب');
      await page.getByTestId('leaving-submit').click();
      await expect(page.locator('#leaving-to-error')).toHaveText(
        ar('m16eLvToRequired'),
      );
      expect(sent).toBeNull();
      const to = page.getByTestId('leaving-to');
      await pickByName(to, 'رنا الزعبي');
      await expect(page.getByTestId('leaving-close-account')).not.toBeChecked();
      await page.getByTestId('leaving-close-account').check();
      await expect(page.getByTestId('leaving-submit')).toHaveText(
        ar('m16eLvSubmitClose'),
      );
      await shot(page, 'leaving');
      await page.getByTestId('leaving-submit').click();
      await expect(page.getByTestId('leaving-message')).toHaveText(
        ar('m16eLvDoneClosed', { الاسم: 'رنا الزعبي' }),
      );
      expect(sent).toEqual({
        toUserId: 'user-2',
        reason: 'انتهى عمله في المكتب',
        closeAccount: true,
      });
      await expect(page.getByTestId('leaving-nothing')).toContainText(
        ar('m16eLvNothingClosed'),
      );
      await expect(page.locator('[data-hand-over="h-1"]')).toContainText(
        ar('m16eLvKindCount', { النوع: ar('m16eLvCustomers'), العدد: 2 }),
      );
      await shot(page, 'leaving-done');
    });

    test('leaving — no account, nothing open, nobody to take it, two hundred records, an error', async ({
      page,
    }) => {
      await mockAuth(page, LEAVE);
      await mockEmployee(page);
      let answer = leaving({
        account: null,
        work: null,
        total: 0,
        recipients: [],
      });
      let fails = false;
      await page.route(`${EMP}/leaving`, (route) =>
        fails
          ? route.fulfill(SERVER_ERROR)
          : route.fulfill({ status: 200, json: answer }),
      );
      await page.goto('/employees/emp-1?tab=leaving');
      await expect(page.getByTestId('leaving-no-account')).toContainText(
        ar('m16eLvNoAccount'),
      );

      answer = leaving({ work: NO_WORK, total: 0 });
      await page.reload();
      await expect(page.getByTestId('leaving-nothing')).toContainText(
        ar('m16eLvNothingOpenAccount'),
      );

      // «Nothing is open» is never read over a case nobody else may take (owner decision 239).
      answer = leaving({
        work: NO_WORK,
        total: 3,
        movable: 0,
        codedWork: (
          [
            ['screeningCases', 2],
            ['dataSubjectRequests', 0],
            ['calendarItems', 1],
          ] as const
        ).map(([kind, count]) => ({
          kind,
          count,
          movable: 0,
          recipients: [],
          staysBecause: count > 0 ? 'NOBODY_HOLDS_IT' : null,
        })),
      });
      await page.reload();
      const tab = page.getByTestId('employee-leaving');
      await expect(tab.getByTestId('leaving-total')).toHaveText(
        ar('m16eLvTotal', { العدد: 3 }),
      );
      await expect(tab).toContainText('حالات فحص العقوبات (2)');
      await expect(tab).toContainText('بنود تقويم الالتزام (1)');
      await expect(tab).not.toContainText('طلبات أصحاب البيانات');
      await expectAbsentWithin(tab, (m) => m.getByTestId('leaving-nothing'));

      answer = leaving({
        recipients: [],
        total: 200,
        work: {
          ...NO_WORK,
          customers: Array.from({ length: 200 }, (_, i) => ({
            id: `c-${i}`,
            label: i === 0 ? LONG_NAME : `عميل ${i}`,
            customerName: null,
            blocked: false,
          })),
        },
      });
      await page.reload();
      await expect(page.getByTestId('leaving-no-recipients')).toHaveText(
        ar('m16eLvNoRecipients'),
      );
      const kind = page.locator('[data-leaving-kind="customers"]');
      await expect(kind.getByRole('listitem')).toHaveCount(8);
      await page.getByTestId('leaving-show-customers').click();
      await expect(kind.getByRole('listitem')).toHaveCount(200);
      await expectInsideWindow(page, 'leaving, 200');

      fails = true;
      await page.reload();
      await expect(page.getByTestId('leaving-error')).not.toContainText(
        'Internal',
      );
    });

    test('leaving — a refused hand-over keeps what was typed; closing access with work open leads to this tab', async ({
      page,
    }) => {
      await mockAuth(page, [...LEAVE, 'employee.deprovision']);
      await mockEmployee(page, {
        terminationDate: '2026-12-20T00:00:00.000Z',
        deprovisioningChecklist: {
          id: 'chk-1',
          employeeId: 'emp-1',
          triggeredAt: '2026-12-20T08:00:00.000Z',
          systemAccessRevokedAt: null,
          physicalAccessRevokedAt: null,
          deviceReturnedAt: null,
          knowledgeTransferDoneAt: null,
          completedAt: null,
        },
      });
      await page.route(`${EMP}/deprovisioning**`, (route) =>
        route.fulfill(refusal('LEAVING_WORK_STILL_OPEN')),
      );
      await page.route(`${EMP}/leaving`, (route) =>
        route.fulfill({ status: 200, json: leaving() }),
      );
      await page.route(`${EMP}/leaving/hand-over`, (route) =>
        route.fulfill(refusal('LEAVING_RECIPIENT_NOT_ACTIVE', 422)),
      );
      await page.goto('/employees/emp-1?tab=deprovisioning');
      await page
        .getByTestId('employee-deprovisioning')
        .getByRole('button')
        .first()
        .click();
      await expect(page.getByRole('alert').first()).toContainText(
        ar('drLeavingWorkStillOpen'),
      );
      await shot(page, 'deprovisioning-refused');
      await page.getByTestId('open-leaving-tab').click();
      const to = page.getByTestId('leaving-to');
      await pickByName(to, 'رنا الزعبي');
      await page.getByTestId('leaving-reason').fill('انتهى عمله في المكتب');
      await page.getByTestId('leaving-submit').click();
      await expect(page.getByTestId('leaving-act-error')).not.toContainText(
        'English',
      );
      await expect(page.getByTestId('leaving-reason')).toHaveValue(
        'انتهى عمله في المكتب',
      );
    });
  });
}
