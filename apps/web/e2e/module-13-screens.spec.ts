import path from 'node:path';
import {
  expect,
  test,
  type Locator,
  type Page,
  type Route,
} from '@playwright/test';
import { permissionsForRoles } from './fixtures/role-permissions';
import { expectAbsentWithin } from './support/anchored';
import type {
  BrokerArrival,
  BrokerMovesOverview,
  CoBrokerageAgreement,
  CoBrokerageList,
  LicenseWindDown,
  WindDownContract,
} from '../lib/broker-relations/broker-relations-api';
import { translate, type TranslationKey } from '../lib/i18n/translations';
import { permissionNameAr } from '../lib/admin/permission-names';

/*
 * MODULE 13 — THE STATES GATE FOR THE THREE NEW SCREENS (owner decision 226 item 4).
 *
 *     /broker-moves        four tabs
 *     /co-brokerage        two tabs
 *     /license-wind-down   the list, once the licence is stopped
 *
 * Each is driven through loading, empty WITH ITS NEXT STEP, an error in plain Arabic and a
 * refusal WITH ITS REASON, and through a name of two hundred characters and a book of two
 * hundred rows — at 1440 and at 390. Every expected sentence is SLICED from the dictionary.
 *
 * ⚠️ The two stopped states of `/license-wind-down` are drawn HERE and nowhere else: no demo
 * office has a stopped licence (question 14 of the module's paper), so the two pictures of that
 * state are written from this file's made-up rows, and their names say so.
 */

const WIDTHS = [1440, 390] as const;
const API = 'http://localhost:4000';
const OUT = path.resolve(__dirname, '../../../docs/screens/module-13');

const ar = (key: TranslationKey, params?: Record<string, string | number>) =>
  translate('AR', key, params);

const ME_BASE = {
  id: 'user-1',
  email: 'manager@ibms.test',
  fullName: 'لينا حداد',
  languagePreference: 'AR',
  mfaEnabled: true,
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  department: null,
  organizationName: { ar: 'مكتب النور', en: 'Al Nour' },
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
};

async function mockAuth(page: Page, roles: string[]) {
  await page.route('**/auth/refresh', (route) =>
    route.fulfill({ status: 200, json: { accessToken: 'fake-access-token' } }),
  );
  await page.route('**/auth/me', (route) =>
    route.fulfill({
      status: 200,
      json: {
        ...ME_BASE,
        roles,
        roleNames: roles.map((r) => ({ ar: r, en: r })),
        permissions: permissionsForRoles(roles),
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

async function expectNoSidewaysScroll(page: Page, what: string) {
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

async function picture(page: Page, name: string, width: number) {
  if (process.env.MODULE_13_PICTURES !== '1') return;
  await page.screenshot({
    path: path.join(OUT, `${name}-${width}.jpg`),
    type: 'jpeg',
    quality: 62,
    fullPage: true,
  });
}

// ── made-up rows ────────────────────────────────────────────────────────────────────────────

const LINES = [
  { id: 'line-1', nameAr: 'تأمين المركبات', nameEn: 'Motor' },
  { id: 'line-2', nameAr: 'التأمين الطبي', nameEn: 'Medical' },
];
const INSURER = {
  id: 'ins-1',
  legalName: 'Sample Insurance',
  legalNameAr: 'شركة النموذج للتأمين',
};
const LONG_NAME =
  'شركة الاسم الطويل جداً للتجارة والمقاولات والاستيراد والتصدير '
    .repeat(4)
    .trim();

function arrival(n: number, name = `عميل تجريبي ${n}`): BrokerArrival {
  return {
    id: `arr-${n}`,
    customer: { id: `cust-${n}`, name },
    insurer: INSURER,
    lines: LINES,
    authorizationSignedOn: '2026-12-01',
    authorizationPaper: { documentId: `doc-${n}`, fileName: 'تفويض.pdf' },
    customerToldCompanyOn: null,
    companyAnswer: 'NOT_YET',
    companyAnsweredOn: null,
    companyAnswerNote: null,
    recordedByName: 'لينا حداد',
    recordedAt: '2026-12-02T08:00:00.000Z',
  };
}

function overview(
  part: Partial<BrokerMovesOverview> = {},
): BrokerMovesOverview {
  return {
    mayManage: true,
    ownPoliciesInForce: [],
    renewalLeadDays: 90,
    choices: { lines: LINES, insurers: [INSURER] },
    arrivals: [],
    heldPolicies: [],
    departures: [],
    appointments: [],
    ...part,
  };
}

function agreement(
  n: number,
  subject = `عمل مشترك ${n}`,
): CoBrokerageAgreement {
  return {
    id: `co-${n}`,
    customer: { id: `cust-${n}`, name: `عميل تجريبي ${n}` },
    insurer: INSURER,
    subject,
    otherBrokerName: 'مكتب تجريبي للوساطة (وهمي)',
    conditions: {
      otherBrokerLicensed: {
        met: true,
        licenseNumber: 'DEMO-0101',
        licenseExpiresOn: '2027-06-30',
        licenseExpired: false,
        missingReason: null,
      },
      customerConsent: {
        met: false,
        paper: null,
        missingReason: 'العميل مسافر وتُوقَّع الموافقة عند عودته.',
      },
      insurerConsent: {
        met: false,
        paper: null,
        missingReason: 'لم يصل ردّ الشركة الخطي بعد.',
      },
      signedAgreement: {
        met: false,
        paper: null,
        missingReason: 'الاتفاقية عند الوسيط الآخر للتوقيع.',
      },
    },
    conditionsMet: 1,
    duties: null,
    ourSharePercent: '60',
    otherSharePercent: '40',
    recordedByName: 'لينا حداد',
    recordedAt: '2026-12-02T08:00:00.000Z',
  } as CoBrokerageAgreement;
}

function contract(
  n: number,
  part: Partial<WindDownContract> = {},
): WindDownContract {
  return {
    policyId: `pol-${n}`,
    policyNumber: `POL-${1000 + n}`,
    insuranceLine: 'تأمين المركبات',
    customer: { id: `cust-${n}`, name: `عميل تجريبي ${n}` },
    insurer: INSURER,
    policyEndsOn: '2027-03-15',
    servedUntil: '2027-03-15',
    endsBy: 'POLICY_END',
    daysLeft: 78,
    arrangement: null,
    missing: { arrangement: true, customerConsent: true, insurerTold: true },
    ...part,
  };
}

function windDown(part: Partial<LicenseWindDown> = {}): LicenseWindDown {
  return {
    mayManage: true,
    stoppedAs: 'SUSPENDED',
    since: '2026-12-10',
    decisionRef: 'CBJ-DEMO-77',
    maxMonths: 6,
    contracts: [],
    ...part,
  };
}

const MOVES = `${API}/broker-moves**`;
const CO = `${API}/co-brokerage-agreements**`;
const WD = `${API}/license-wind-down**`;
const SERVER_ERROR = {
  status: 500,
  json: { statusCode: 500, message: 'Internal server error' },
};

for (const width of WIDTHS) {
  test.describe(`module 13 screens at ${width}`, () => {
    test.use({ viewport: { width, height: width === 390 ? 844 : 900 } });

    // ── /broker-moves ─────────────────────────────────────────────────────────────────────

    test('broker moves — loading says so, then the rows', async ({ page }) => {
      await mockAuth(page, ['BRANCH_DEPARTMENT_MANAGER']);
      const held = heldRoute((route) =>
        route.fulfill({
          status: 200,
          json: overview({ arrivals: [arrival(1)] }),
        }),
      );
      await page.route(MOVES, held.handler);
      await page.goto('/broker-moves');
      const screen = page.locator('main');
      await expect(
        screen
          .locator('[role="status"]')
          .filter({ hasText: ar('commonLoading') }),
      ).toBeVisible();
      // Nothing is claimed while it loads: no list, no empty sentence, no create button.
      await expectAbsentWithin(screen, (s) => s.getByTestId('broker-arrivals'));
      await expectAbsentWithin(screen, (s) =>
        s.getByTestId('broker-moves-empty'),
      );
      await expectAbsentWithin(screen, (s) =>
        s.getByTestId('broker-moves-new'),
      );
      await expectNoSidewaysScroll(page, 'broker moves, loading');
      held.release();
      await expect(page.locator('[data-arrival="arr-1"]')).toBeVisible();
    });

    test('broker moves — each empty tab says what belongs there and what to do next', async ({
      page,
    }) => {
      await mockAuth(page, ['BRANCH_DEPARTMENT_MANAGER']);
      await page.route(MOVES, (route) =>
        route.fulfill({ status: 200, json: overview() }),
      );
      await page.goto('/broker-moves');
      const empty = page.getByTestId('broker-moves-empty');
      for (const [tab, title, next, create] of [
        [
          'arrivals',
          'm13ArrivalsEmpty',
          'm13ArrivalsEmptyNext',
          'm13NewArrival',
        ],
        ['held', 'm13HeldEmpty', 'm13HeldEmptyNext', 'm13NewHeld'],
        [
          'departures',
          'm13DeparturesEmpty',
          'm13DeparturesEmptyNext',
          'm13NewDeparture',
        ],
        [
          'appointments',
          'm13AppointmentsEmpty',
          'm13AppointmentsEmptyNext',
          'm13NewAppointment',
        ],
      ] as const) {
        await page.locator(`[role="tab"][data-tab="${tab}"]`).click();
        await expect(empty).toContainText(ar(title));
        await expect(empty).toContainText(ar(next));
        // THE NEXT STEP is on the same screen, and it names its object.
        await expect(page.getByTestId('broker-moves-new')).toHaveText(
          ar(create),
        );
      }
      await expectNoSidewaysScroll(page, 'broker moves, empty');
    });

    test('broker moves — a failed load is an error in plain Arabic', async ({
      page,
    }) => {
      await mockAuth(page, ['BRANCH_DEPARTMENT_MANAGER']);
      await page.route(MOVES, (route) => route.fulfill(SERVER_ERROR));
      await page.goto('/broker-moves');
      const alert = page.locator('main [role="alert"]').first();
      await expect(alert).toBeVisible();
      await expectPlainArabic(alert);
      await expectNoSidewaysScroll(page, 'broker moves, error');
    });

    test('broker moves — a reader with neither code is refused with the permission’s Arabic name, and nothing is asked on his behalf', async ({
      page,
    }) => {
      await mockAuth(page, ['CLAIMS_OFFICER']);
      let asked = 0;
      await page.route(MOVES, (route) => {
        asked += 1;
        return route.fulfill({ status: 403, json: { statusCode: 403 } });
      });
      await page.goto('/broker-moves');
      const alert = page.locator('main [role="alert"]').first();
      await expect(alert).toContainText(permissionNameAr('broker-move.read'));
      await expectPlainArabic(alert);
      expect(
        asked,
        'the screen asked the api for a reader it knows is refused',
      ).toBe(0);
      await expectNoSidewaysScroll(page, 'broker moves, refused');
    });

    test('broker moves — a name of two hundred characters wraps inside its card', async ({
      page,
    }) => {
      await mockAuth(page, ['BRANCH_DEPARTMENT_MANAGER']);
      expect(LONG_NAME.length).toBeGreaterThanOrEqual(200);
      await page.route(MOVES, (route) =>
        route.fulfill({
          status: 200,
          json: overview({ arrivals: [arrival(1, LONG_NAME)] }),
        }),
      );
      await page.goto('/broker-moves');
      await expect(page.locator('[data-arrival="arr-1"]')).toContainText(
        LONG_NAME.slice(0, 40),
      );
      await expectNoSidewaysScroll(page, 'broker moves, long name');
    });

    test('broker moves — two hundred rows are drawn twenty-five at a time, and the rest is one press away', async ({
      page,
    }) => {
      await mockAuth(page, ['BRANCH_DEPARTMENT_MANAGER']);
      const rows = Array.from({ length: 200 }, (_, i) => arrival(i + 1));
      await page.route(MOVES, (route) =>
        route.fulfill({ status: 200, json: overview({ arrivals: rows }) }),
      );
      await page.goto('/broker-moves');
      await expect(page.locator('[data-arrival="arr-25"]')).toBeVisible();
      await expectAbsentWithin(page.getByTestId('broker-arrivals'), (l) =>
        l.locator('[data-arrival="arr-26"]'),
      );
      // The tab says how many there are in all.
      await expect(
        page.locator('[role="tab"][data-tab="arrivals"]'),
      ).toHaveAttribute('data-tab-count', '200');
      const more = page.getByTestId('broker-moves-more');
      await expect(more).toHaveText(ar('m13ShowMore', { الباقي: 175 }));
      await more.click();
      await expect(page.locator('[data-arrival="arr-50"]')).toBeVisible();
      await expectNoSidewaysScroll(page, 'broker moves, 200 rows');
    });

    test('broker moves — the arrival form has one file box and no kind to choose, and a reader without the manage code sees no create button', async ({
      page,
    }) => {
      await mockAuth(page, ['BRANCH_DEPARTMENT_MANAGER']);
      await page.route(MOVES, (route) =>
        route.fulfill({
          status: 200,
          json: overview({ arrivals: [arrival(1)] }),
        }),
      );
      await page.goto('/broker-moves');
      await page.getByTestId('broker-moves-new').click();
      const panel = page.getByTestId('broker-moves-panel');
      await expect(panel).toBeVisible();
      await expect(panel.getByTestId('arrival-authorization-rule')).toHaveText(
        ar('m13AuthorizationRule'),
      );
      await expect(panel.locator('input[type="file"]')).toHaveCount(1);
      await expectAbsentWithin(panel, (p) =>
        p.locator('[name="authorizationKind"]'),
      );
      await expectAbsentWithin(panel, (p) => p.locator('input[type="radio"]'));
      await page.keyboard.press('Escape');

      // The compliance officer holds `broker-move.read` only.
      await mockAuth(page, ['COMPLIANCE_OFFICER']);
      await page.goto('/broker-moves');
      await expect(page.locator('[data-arrival="arr-1"]')).toBeVisible();
      await expectAbsentWithin(page.locator('main'), (m) =>
        m.getByTestId('broker-moves-new'),
      );
      await expectAbsentWithin(page.locator('main'), (m) =>
        m.getByTestId('arrival-company-arr-1'),
      );
    });

    test('broker moves — a refusal while saving is drawn inside the panel, in Arabic, and the panel stays open', async ({
      page,
    }) => {
      await mockAuth(page, ['BRANCH_DEPARTMENT_MANAGER']);
      await page.route(MOVES, (route) => {
        if (route.request().method() === 'PATCH') {
          return route.fulfill({
            status: 422,
            json: {
              statusCode: 422,
              code: 'BROKER_MOVE_ANSWER_NEEDS_DATE',
              message: 'An answer needs its date.',
            },
          });
        }
        return route.fulfill({
          status: 200,
          json: overview({ arrivals: [arrival(1)] }),
        });
      });
      await page.goto('/broker-moves');
      await page.getByTestId('arrival-company-arr-1').click();
      const panel = page.getByTestId('broker-moves-panel');
      await expect(panel).toBeVisible();
      // «Not yet» needs no date, so the form lets it through and the SERVER's refusal is met.
      await panel.getByTestId('company-answer-save').click();
      const refusal = panel.locator('[data-side-panel-error]');
      await expect(refusal).toHaveText(ar('drBrokerMoveAnswerDate'));
      await expect(panel).toBeVisible();
    });

    // ── /co-brokerage ─────────────────────────────────────────────────────────────────────

    test('co-brokerage — loading, then empty with its next step', async ({
      page,
    }) => {
      await mockAuth(page, ['BRANCH_DEPARTMENT_MANAGER']);
      const body: CoBrokerageList = {
        mayManage: true,
        choices: { lines: LINES, insurers: [INSURER] },
        agreements: [],
      };
      const held = heldRoute((route) =>
        route.fulfill({ status: 200, json: body }),
      );
      await page.route(CO, held.handler);
      await page.goto('/co-brokerage');
      await expect(
        page
          .locator('main [role="status"]')
          .filter({ hasText: ar('commonLoading') }),
      ).toBeVisible();
      held.release();
      const empty = page.getByTestId('co-brokerage-empty');
      await expect(empty).toContainText(ar('m13CoEmpty'));
      await expect(empty).toContainText(ar('m13CoEmptyNext'));
      await expect(page.getByTestId('co-brokerage-new')).toHaveText(
        ar('m13NewCo'),
      );
      await expectNoSidewaysScroll(page, 'co-brokerage, empty');
    });

    test('co-brokerage — error in plain Arabic; refused by name; a reader is offered no act', async ({
      page,
    }) => {
      await mockAuth(page, ['BRANCH_DEPARTMENT_MANAGER']);
      await page.route(CO, (route) => route.fulfill(SERVER_ERROR));
      await page.goto('/co-brokerage');
      const alert = page.locator('main [role="alert"]').first();
      await expect(alert).toBeVisible();
      await expectPlainArabic(alert);

      await mockAuth(page, ['CLAIMS_OFFICER']);
      await page.goto('/co-brokerage');
      await expect(page.locator('main [role="alert"]').first()).toContainText(
        permissionNameAr('co-brokerage.read'),
      );

      // The placement officer reads and is offered neither «new» nor «complete».
      await mockAuth(page, ['PLACEMENT_TECHNICAL_OFFICER']);
      await page.unroute(CO);
      await page.route(CO, (route) =>
        route.fulfill({
          status: 200,
          json: { mayManage: false, choices: null, agreements: [agreement(1)] },
        }),
      );
      await page.goto('/co-brokerage');
      await expect(page.locator('[data-co-brokerage="co-1"]')).toBeVisible();
      await expectAbsentWithin(page.locator('main'), (m) =>
        m.getByTestId('co-brokerage-new'),
      );
      await expectAbsentWithin(page.locator('main'), (m) =>
        m.getByTestId('co-complete-co-1'),
      );
      await expectNoSidewaysScroll(page, 'co-brokerage, reader');
    });

    test('co-brokerage — each missing condition shows its reason, the split says it computes nothing, and two hundred agreements with a long subject stay inside the window', async ({
      page,
    }) => {
      await mockAuth(page, ['BRANCH_DEPARTMENT_MANAGER']);
      const rows = Array.from({ length: 200 }, (_, i) =>
        agreement(i + 1, i === 0 ? LONG_NAME : `عمل مشترك ${i + 1}`),
      );
      await page.route(CO, (route) =>
        route.fulfill({
          status: 200,
          json: {
            mayManage: true,
            choices: { lines: LINES, insurers: [INSURER] },
            agreements: rows,
          },
        }),
      );
      await page.goto('/co-brokerage');
      const card = page.locator('[data-co-brokerage="co-1"]');
      await expect(card).toBeVisible();
      await expect(
        card.locator('[data-condition="customerConsent"]'),
      ).toContainText('العميل مسافر');
      await expect(
        card.locator('[data-condition="otherBrokerLicensed"]'),
      ).toHaveAttribute('data-condition-met', 'true');
      await expect(page.locator('[data-split="co-1"]')).toContainText(
        ar('m13SplitStoredOnly'),
      );
      await expectAbsentWithin(page.getByTestId('co-brokerage-list'), (l) =>
        l.locator('[data-co-brokerage="co-26"]'),
      );
      await expect(page.getByTestId('co-brokerage-more')).toBeVisible();
      await expectNoSidewaysScroll(page, 'co-brokerage, 200 rows');

      // The form: no box for a second broker's number (item 9).
      await page.getByTestId('co-brokerage-new').click();
      const panel = page.getByTestId('co-brokerage-panel');
      await expect(panel).toBeVisible();
      await expectAbsentWithin(panel, (p) =>
        p.locator('[name="secondBrokerNumberOnSchedule"]'),
      );
    });

    // ── /license-wind-down ────────────────────────────────────────────────────────────────

    test('wind-down — loading; not stopped says so and lists nothing; error; refused by name', async ({
      page,
    }) => {
      await mockAuth(page, ['COMPLIANCE_OFFICER']);
      const held = heldRoute((route) =>
        route.fulfill({
          status: 200,
          json: windDown({
            stoppedAs: 'NOT_STOPPED',
            since: null,
            decisionRef: null,
          }),
        }),
      );
      await page.route(WD, held.handler);
      await page.goto('/license-wind-down');
      await expect(
        page
          .locator('main [role="status"]')
          .filter({ hasText: ar('commonLoading') }),
      ).toBeVisible();
      held.release();
      await expect(page.getByTestId('wind-down-standing')).toHaveText(
        ar('m13WdNotStopped', { الأشهر: 6 }),
      );
      await expect(page.getByTestId('wind-down-empty')).toContainText(
        ar('m13WdNothing'),
      );
      await expectNoSidewaysScroll(page, 'wind-down, not stopped');

      await page.unroute(WD);
      await page.route(WD, (route) => route.fulfill(SERVER_ERROR));
      await page.goto('/license-wind-down');
      const alert = page.locator('main [role="alert"]').first();
      await expect(alert).toBeVisible();
      await expectPlainArabic(alert);

      await mockAuth(page, ['CLAIMS_OFFICER']);
      await page.goto('/license-wind-down');
      await expect(page.locator('main [role="alert"]').first()).toContainText(
        permissionNameAr('license.wind-down.read'),
      );
    });

    test('wind-down — a suspended licence lists each contract with its days left and what is missing, and the arrangement saves without a consent', async ({
      page,
    }) => {
      await mockAuth(page, ['COMPLIANCE_OFFICER']);
      const arranged = contract(2, {
        endsBy: 'LEGAL_MAXIMUM',
        policyEndsOn: '2027-11-30',
        servedUntil: '2027-06-10',
        daysLeft: 165,
        arrangement: {
          kind: 'INSURER',
          otherBrokerName: null,
          otherBrokerLicenseNumber: null,
          customerConsent: null,
          insurerToldOn: '2026-12-20',
          note: null,
          recordedByName: 'لينا حداد',
          recordedAt: '2026-12-20T08:00:00.000Z',
        },
        missing: {
          arrangement: false,
          customerConsent: false,
          insurerTold: false,
        },
      });
      let state = windDown({
        contracts: [
          contract(1, { daysLeft: 12 }),
          arranged,
          contract(3, { customer: { id: 'c3', name: LONG_NAME } }),
        ],
      });
      let posted = 0;
      await page.route(WD, (route) => {
        if (route.request().method() === 'POST') {
          posted += 1;
          state = {
            ...state,
            contracts: state.contracts.map((c) =>
              c.policyId === 'pol-1'
                ? {
                    ...c,
                    arrangement: {
                      kind: 'OTHER_LICENSED_BROKER',
                      otherBrokerName: 'مكتب تجريبي للوساطة (وهمي)',
                      otherBrokerLicenseNumber: null,
                      customerConsent: null,
                      insurerToldOn: null,
                      note: null,
                      recordedByName: 'لينا حداد',
                      recordedAt: '2026-12-27T08:00:00.000Z',
                    },
                    missing: {
                      arrangement: false,
                      customerConsent: true,
                      insurerTold: true,
                    },
                  }
                : c,
            ),
          };
        }
        return route.fulfill({ status: 200, json: state });
      });
      await page.goto('/license-wind-down');
      await expect(page.getByTestId('wind-down-standing')).toContainText(
        ar('m13WdRule', { الأشهر: 6 }),
      );
      const first = page.locator('[data-wind-down="pol-1"]');
      await expect(first.locator('[data-days-left="12"]')).toBeVisible();
      await expect(first.locator('[data-missing="pol-1"]')).toContainText(
        ar('m13WdMissingArrangement'),
      );
      await expect(page.locator('[data-wind-down="pol-3"]')).toBeVisible();
      await expectNoSidewaysScroll(page, 'wind-down, suspended');
      await picture(page, '13-wind-down-suspended-made-up-rows', width);

      // The arranged one is on the other tab, ending at the legal maximum.
      await page.locator('[role="tab"][data-tab="arranged"]').click();
      await expect(
        page.locator('[data-wind-down="pol-2"] [data-ends-by="LEGAL_MAXIMUM"]'),
      ).toBeVisible();
      await page.locator('[role="tab"][data-tab="open"]').click();

      // ⛔ WARNS AND BLOCKS NOTHING: another broker is named with no consent and no date, and
      // the save goes through — and the card then says what is still missing.
      await page.getByTestId('wind-down-arrange-pol-1').click();
      const panel = page.getByTestId('wind-down-panel');
      await expect(panel).toBeVisible();
      await panel
        .getByTestId('wind-down-broker-name')
        .fill('مكتب تجريبي للوساطة (وهمي)');
      await panel.getByTestId('wind-down-save').click();
      await expect(panel).toBeHidden();
      expect(posted).toBe(1);
      await expect(
        first.locator('[data-arrangement="OTHER_LICENSED_BROKER"]'),
      ).toBeVisible();
      await expect(first.locator('[data-missing="pol-1"]')).toContainText(
        ar('m13WdMissingConsent'),
      );
      await expectAbsentWithin(first, (c) =>
        c.getByText(ar('m13WdMissingArrangement')),
      );
    });

    test('wind-down — a cancelled licence with no date on record says the days cannot be counted; the manager reads and is offered no act', async ({
      page,
    }) => {
      await mockAuth(page, ['BRANCH_DEPARTMENT_MANAGER']);
      await page.route(WD, (route) =>
        route.fulfill({
          status: 200,
          json: windDown({
            mayManage: false,
            stoppedAs: 'CANCELLED',
            since: null,
            decisionRef: null,
            contracts: [contract(1)],
          }),
        }),
      );
      await page.goto('/license-wind-down');
      await expect(page.getByTestId('wind-down-standing')).toContainText(
        ar('m13WdCannotCount'),
      );
      await expect(page.locator('[data-wind-down="pol-1"]')).toBeVisible();
      await expectAbsentWithin(page.locator('main'), (m) =>
        m.getByTestId('wind-down-arrange-pol-1'),
      );
      await expectNoSidewaysScroll(page, 'wind-down, cancelled');
      await picture(page, '14-wind-down-cancelled-made-up-rows', width);
    });
  });
}
