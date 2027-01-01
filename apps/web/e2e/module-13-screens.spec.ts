import { openDropdown } from './support/pick';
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
  BrokerMovesPage,
  BrokerMoveTab,
  CustomerDeparture,
  HeldPolicy,
  ServedPolicy,
  SoleBrokerAppointment,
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

/*
 * THE FIXTURE IS A SMALL SERVER (module 13 leftover 4). The three lists are searched and paged
 * by the api, so a fixture that answered one body whatever was asked would prove nothing about
 * the tab, the search or the page the screen ASKS for. Each made-up book below is answered the
 * way the api answers: the tab named in the address, the customer's name searched, one page
 * counted from zero, and the counts of every tab on the same search.
 */
interface MovesBook {
  mayManage: boolean;
  ownPoliciesInForce: ServedPolicy[];
  /** `null` — the office has no renewal window of its own (module 18 item 2). */
  renewalLeadDays: number | null;
  choices: BrokerMovesPage['choices'];
  arrivals: BrokerArrival[];
  heldPolicies: HeldPolicy[];
  departures: CustomerDeparture[];
  appointments: SoleBrokerAppointment[];
}

function overview(part: Partial<MovesBook> = {}): MovesBook {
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

interface Asked {
  tab: string | null;
  search: string;
  page: number;
  pageSize: number;
  customerId: string | null;
}
function asked(url: string): Asked {
  const q = new URL(url).searchParams;
  return {
    tab: q.get('tab'),
    search: q.get('search') ?? '',
    page: Number(q.get('page') ?? 0),
    pageSize: Number(q.get('pageSize') ?? 50),
    customerId: q.get('customerId'),
  };
}
function named<Row extends { customer: { name: string } }>(
  rows: Row[],
  search: string,
): Row[] {
  const word = search.toLowerCase();
  return word === ''
    ? rows
    : rows.filter((row) => row.customer.name.toLowerCase().includes(word));
}
function onePage<Row>(rows: Row[], q: Asked) {
  return {
    items: rows.slice(q.page * q.pageSize, (q.page + 1) * q.pageSize),
    total: rows.length,
    page: q.page,
    pageSize: q.pageSize,
  };
}

function movesPage(book: MovesBook, url: string): BrokerMovesPage {
  const q = asked(url);
  const lists = {
    arrivals: named(book.arrivals, q.search),
    held: named(book.heldPolicies, q.search),
    departures: named(book.departures, q.search),
    appointments: named(book.appointments, q.search),
  };
  const tab = (q.tab ?? 'arrivals') as BrokerMoveTab;
  return {
    mayManage: book.mayManage,
    ownPoliciesInForce: book.ownPoliciesInForce,
    heldElsewhere: q.customerId ? book.heldPolicies : [],
    renewalLeadDays: book.renewalLeadDays,
    choices: book.choices,
    tab,
    counts: {
      arrivals: lists.arrivals.length,
      held: lists.held.length,
      departures: lists.departures.length,
      appointments: lists.appointments.length,
    },
    ...onePage(lists[tab] as never[], q),
  } as BrokerMovesPage;
}

function coPage(
  rows: CoBrokerageAgreement[],
  url: string,
  part: Partial<Pick<CoBrokerageList, 'mayManage' | 'choices'>> = {},
): CoBrokerageList {
  const q = asked(url);
  const found = named(rows, q.search);
  const complete = found.filter((r) => r.conditionsMet === 4);
  const incomplete = found.filter((r) => r.conditionsMet < 4);
  const tab = q.tab === 'complete' || q.tab === 'incomplete' ? q.tab : null;
  return {
    mayManage: true,
    choices: { lines: LINES, insurers: [INSURER], partners: [] },
    ...part,
    tab,
    counts: { incomplete: incomplete.length, complete: complete.length },
    ...onePage(
      tab === 'complete' ? complete : tab === 'incomplete' ? incomplete : found,
      q,
    ),
  };
}

/** A made-up wind-down list as the test holds it: every contract, before any tab or page. */
type WindDownBook = Pick<
  LicenseWindDown,
  'mayManage' | 'stoppedAs' | 'since' | 'decisionRef' | 'maxMonths'
> & { contracts: WindDownContract[] };

const stillOpen = (c: WindDownContract) =>
  c.missing.arrangement || c.missing.customerConsent || c.missing.insurerTold;

function wdPage(book: WindDownBook, url: string): LicenseWindDown {
  const q = asked(url);
  const { contracts, ...standing } = book;
  const found = named(contracts, q.search);
  const open = found.filter(stillOpen);
  const arranged = found.filter((c) => !stillOpen(c));
  const tab = q.tab === 'open' || q.tab === 'arranged' ? q.tab : null;
  return {
    ...standing,
    tab,
    counts: { open: open.length, arranged: arranged.length },
    ...onePage(
      tab === 'open' ? open : tab === 'arranged' ? arranged : found,
      q,
    ),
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
    updatedAt: '2026-12-02T08:00:00.000Z',
    duties: null,
    ourSharePercent: '60',
    otherSharePercent: '40',
    partner: { id: 'partner-1', name: 'مكتب تجريبي للوساطة (وهمي)' },
    signedOn: '2026-11-20',
    policies: [],
    splitIsFixed: false,
    recordedByName: 'لينا حداد',
    recordedAt: '2026-12-02T08:00:00.000Z',
  };
}

/** The same agreement with every condition's evidence on record: four of four. */
function wholeAgreement(n: number): CoBrokerageAgreement {
  const base = agreement(n);
  const paper = (name: string) => ({
    documentId: `doc-${n}-${name}`,
    fileName: `${name}.pdf`,
  });
  return {
    ...base,
    conditions: {
      otherBrokerLicensed: base.conditions.otherBrokerLicensed,
      customerConsent: {
        met: true,
        paper: paper('موافقة العميل'),
        missingReason: null,
      },
      insurerConsent: {
        met: true,
        paper: paper('موافقة الشركة'),
        missingReason: null,
      },
      signedAgreement: {
        met: true,
        paper: paper('الاتفاقية'),
        missingReason: null,
      },
    },
    conditionsMet: 4,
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

function windDown(part: Partial<WindDownBook> = {}): WindDownBook {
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
// Not the papers no agreement names: the page reads those by themselves (module 11).
const CO =
  /^http:\/\/localhost:4000\/co-brokerage-agreements(?!\/papers\/unattached)/;
const LOOSE = `${API}/co-brokerage-agreements/papers/unattached`;
const WD = `${API}/license-wind-down**`;
const SERVER_ERROR = {
  status: 500,
  json: { statusCode: 500, message: 'Internal server error' },
};

for (const width of WIDTHS) {
  test.describe(`module 13 screens at ${width}`, () => {
    test.use({ viewport: { width, height: width === 390 ? 844 : 900 } });
    test.beforeEach(({ page }) =>
      page.route(LOOSE, (route) =>
        route.fulfill({
          status: 200,
          json: { days: 7, mayAttach: false, items: [] },
        }),
      ),
    );

    // ── /broker-moves ─────────────────────────────────────────────────────────────────────

    test('broker moves — loading says so, then the rows', async ({ page }) => {
      await mockAuth(page, ['BRANCH_DEPARTMENT_MANAGER']);
      const held = heldRoute((route) =>
        route.fulfill({
          status: 200,
          json: movesPage(
            overview({ arrivals: [arrival(1)] }),
            route.request().url(),
          ),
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
        route.fulfill({
          status: 200,
          json: movesPage(overview(), route.request().url()),
        }),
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
        return route.fulfill({ status: 403, json: { code: 'PERMISSION_IS_NOT_HELD', statusCode: 403 } });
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
          json: movesPage(
            overview({ arrivals: [arrival(1, LONG_NAME)] }),
            route.request().url(),
          ),
        }),
      );
      await page.goto('/broker-moves');
      await expect(page.locator('[data-arrival="arr-1"]')).toContainText(
        LONG_NAME.slice(0, 40),
      );
      await expectNoSidewaysScroll(page, 'broker moves, long name');
    });

    test('broker moves — two hundred rows are SERVED twenty-five at a time: the pager asks the server for the next page and the search asks it by the customer’s name', async ({
      page,
    }) => {
      await mockAuth(page, ['BRANCH_DEPARTMENT_MANAGER']);
      const rows = Array.from({ length: 200 }, (_, i) => arrival(i + 1));
      const requests: Asked[] = [];
      let largestAnswer = 0;
      await page.route(MOVES, (route) => {
        const url = route.request().url();
        requests.push(asked(url));
        const body = movesPage(overview({ arrivals: rows }), url);
        largestAnswer = Math.max(largestAnswer, body.items.length);
        return route.fulfill({ status: 200, json: body });
      });
      await page.goto('/broker-moves');
      const list = page.getByTestId('broker-arrivals');
      await expect(page.locator('[data-arrival="arr-25"]')).toBeVisible();
      await expectAbsentWithin(list, (l) =>
        l.locator('[data-arrival="arr-26"]'),
      );
      // The tab says how many there are in all — the server's count, not the page's length.
      await expect(
        page.locator('[role="tab"][data-tab="arrivals"]'),
      ).toHaveAttribute('data-tab-count', '200');
      const pager = page
        .getByTestId('broker-moves-body')
        .getByRole('navigation', { name: ar('pagingAria') });
      await expect(pager).toContainText(
        ar('pagingRange', { from: 1, to: 25, total: 200 }),
      );
      // The old «show more» is gone: it drew what the browser already held.
      await expectAbsentWithin(page.locator('main'), (m) =>
        m.getByTestId('broker-moves-more'),
      );

      await pager.getByRole('button', { name: ar('pagingNext') }).click();
      await expect(page.locator('[data-arrival="arr-26"]')).toBeVisible();
      await expectAbsentWithin(list, (l) =>
        l.locator('[data-arrival="arr-25"]'),
      );
      await expect(pager).toContainText(
        ar('pagingRange', { from: 26, to: 50, total: 200 }),
      );
      expect(requests.at(-1)).toMatchObject({
        tab: 'arrivals',
        page: 1,
        pageSize: 25,
        search: '',
      });

      // The search is SUBMITTED and answered by the server, from its first page.
      await page.getByTestId('broker-moves-search-box').fill('تجريبي 19');
      await page.getByTestId('broker-moves-search-submit').click();
      // «عميل تجريبي 19» and «عميل تجريبي 190» … «199»: eleven rows, one page.
      await expect(
        page.locator('[role="tab"][data-tab="arrivals"]'),
      ).toHaveAttribute('data-tab-count', '11');
      await expect(page.locator('[data-arrival="arr-190"]')).toBeVisible();
      await expectAbsentWithin(list, (l) =>
        l.locator('[data-arrival="arr-26"]'),
      );
      expect(requests.at(-1)).toMatchObject({
        tab: 'arrivals',
        page: 0,
        search: 'تجريبي 19',
      });

      // A word nobody is called says so — it is not «nothing recorded yet».
      await page
        .getByTestId('broker-moves-search-box')
        .fill('لا أحد بهذا الاسم');
      await page.getByTestId('broker-moves-search-submit').click();
      await expect(page.getByTestId('broker-moves-no-match')).toHaveText(
        ar('commonNoMatches'),
      );
      await expectAbsentWithin(page.locator('main'), (m) =>
        m.getByTestId('broker-moves-empty'),
      );

      // Another tab is another request, from its first page, on the same search.
      await page.getByTestId('broker-moves-search-box').fill('');
      await page.getByTestId('broker-moves-search-submit').click();
      await expect(page.locator('[data-arrival="arr-1"]')).toBeVisible();
      await page.locator('[role="tab"][data-tab="held"]').click();
      await expect(page.getByTestId('broker-moves-empty')).toBeVisible();
      expect(requests.at(-1)).toMatchObject({ tab: 'held', page: 0 });

      expect(
        largestAnswer,
        'the browser was sent more than one page of rows',
      ).toBeLessThanOrEqual(25);
      await expectNoSidewaysScroll(page, 'broker moves, 200 rows');
    });

    test('broker moves — the arrival form has one file box and no kind to choose, and a reader without the manage code sees no create button', async ({
      page,
    }) => {
      await mockAuth(page, ['BRANCH_DEPARTMENT_MANAGER']);
      await page.route(MOVES, (route) =>
        route.fulfill({
          status: 200,
          json: movesPage(
            overview({ arrivals: [arrival(1)] }),
            route.request().url(),
          ),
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
          json: movesPage(
            overview({ arrivals: [arrival(1)] }),
            route.request().url(),
          ),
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

    // ── what was left from module 13 ──────────────────────────────────────────────────────

    test('leftover 2 — the lines are a list of check boxes: no multiple select on any form, two lines are ticked by pressing each, and saving with none says so under the list', async ({
      page,
    }) => {
      await mockAuth(page, ['BRANCH_DEPARTMENT_MANAGER']);
      await page.route(MOVES, (route) =>
        route.fulfill({
          status: 200,
          json: movesPage(overview(), route.request().url()),
        }),
      );
      await page.goto('/broker-moves');
      const panel = page.getByTestId('broker-moves-panel');
      for (const [tab, lines] of [
        ['arrivals', 'arrival-lines'],
        ['departures', 'departure-lines'],
        ['appointments', 'appointment-lines'],
      ] as const) {
        await page.locator(`[role="tab"][data-tab="${tab}"]`).click();
        await expect(page.getByTestId('broker-moves-empty')).toBeVisible();
        await page.getByTestId('broker-moves-new').click();
        await expect(panel).toBeVisible();
        const list = panel.getByTestId(lines);
        await expect(list).toBeVisible();
        // ⛔ Nothing that asks for Ctrl: no multiple select, and the hint does not name the key.
        await expectAbsentWithin(panel, (p) => p.locator('select[multiple]'));
        await expect(panel).not.toContainText('Ctrl');
        await expect(panel).toContainText(ar('m13LinesHint'));

        const motor = list.locator('[data-pick-option="line-1"]');
        const medical = list.locator('[data-pick-option="line-2"]');
        await openDropdown(list);
        await expect(motor).toHaveAttribute('aria-selected', 'false');
        await page.keyboard.press('Escape');

        // Saving with no line chosen: the sentence is under the list, and the box is marked.
        const field = panel.locator(`[data-lines-field="${lines}"]`);
        await panel.locator('button[type="submit"]').click();
        await expect(field.locator('[role="alert"]')).toHaveText(
          ar('m13LinesRequired'),
        );
        await expect(list.locator('[data-pick-open]')).toHaveAttribute(
          'aria-invalid',
          'true',
        );

        // One press each — no key held, and the list stays open for the second.
        await openDropdown(list);
        await motor.click();
        await medical.click();
        await expect(motor).toHaveAttribute('aria-selected', 'true');
        await expect(medical).toHaveAttribute('aria-selected', 'true');
        await expect(list.locator('[data-pick-summary]')).toHaveText(
          ar('roleMatrixSelectedCount', { count: 2, total: 2 }),
        );
        await expectAbsentWithin(field, (f) => f.locator('[role="alert"]'));
        // A second press leaves a line out again.
        await medical.click();
        await expect(medical).toHaveAttribute('aria-selected', 'false');
        await expect(motor).toHaveAttribute('aria-selected', 'true');
        await page.keyboard.press('Escape');
        await expectNoSidewaysScroll(page, `lines list on ${tab}`);
        await panel.locator('[data-side-panel-close]').click();
        await expect(panel).toBeHidden();
      }
    });

    test('leftover 5 — the customer box: a star, the same width as the box under it, its hint whole on its own line; the panel is headed without «+»; and a notice does not touch what is under it', async ({
      page,
    }) => {
      await mockAuth(page, ['BRANCH_DEPARTMENT_MANAGER']);
      await page.route(MOVES, (route) =>
        route.fulfill({
          status: 200,
          json: movesPage(
            overview({ arrivals: [arrival(1)] }),
            route.request().url(),
          ),
        }),
      );
      await page.goto('/broker-moves');
      const create = page.getByTestId('broker-moves-new');
      await expect(create).toHaveText(ar('m13NewArrival'));
      await create.click();
      const panel = page.getByTestId('broker-moves-panel');
      await expect(panel).toBeVisible();

      // The button keeps its «+»; the panel it opens is headed by the same words without it.
      const heading = panel.getByRole('heading', { level: 2 });
      await expect(heading).toHaveText(
        ar('m13NewArrival').replace(/^\+\s*/u, ''),
      );
      await expect(heading).not.toContainText('+');

      const picker = panel.locator('[data-entity-search="customer"]');
      // Needed, and marked as every other needed box is.
      // The star is BESIDE the label: the box's name stays the word alone.
      await expect(picker.locator('label')).toHaveText(ar('m13Customer'));
      await expect(picker.locator('[data-required-mark]')).toHaveText('*');

      // The hint is a line of its own that wraps: nothing of it is cut, and it is inside the panel.
      const hint = picker.locator('[data-entity-search-hint="customer"]');
      await expect(hint).toHaveText(ar('entitySearchCustomerPlaceholder'));
      const cut = await hint.evaluate((el) => ({
        scroll: el.scrollWidth,
        client: el.clientWidth,
      }));
      expect(cut.scroll, 'the hint is cut on its line').toBeLessThanOrEqual(
        cut.client,
      );
      const box = picker.locator('[data-entity-search-term="customer"]');
      // The placeholder is the short word now, not the sentence a phone cut in the middle.
      await expect(box).toHaveAttribute(
        'placeholder',
        ar('customerPickerSearchLabel'),
      );
      await expect(box).toHaveAttribute(
        'aria-describedby',
        (await hint.getAttribute('id')) ?? 'the hint has no id',
      );

      // As wide as the box under it. ⚠️ MEASURED ONLY ONCE THE PANEL HAS STOPPED: it slides in,
      // and three boxes read at three moments of the slide differ by the distance it moved —
      // which is what this assertion first reported as a hint 31px wider than its box.
      await expect
        .poll(async () => {
          const a = (await box.boundingBox())?.x;
          await page.waitForTimeout(120);
          const b = (await box.boundingBox())?.x;
          return a !== undefined && a === b;
        })
        .toBe(true);
      const customerBox = await box.boundingBox();
      const insurerBox = await panel
        .getByTestId('arrival-insurer')
        .boundingBox();
      const hintBox = await hint.boundingBox();
      expect(customerBox && insurerBox && hintBox).not.toBeNull();
      expect(
        Math.abs(customerBox!.width - insurerBox!.width),
        `the customer box is ${customerBox!.width}px and the company box ${insurerBox!.width}px`,
      ).toBeLessThanOrEqual(2);
      expect(hintBox!.x).toBeGreaterThanOrEqual(customerBox!.x - 1);
      expect(hintBox!.x + hintBox!.width).toBeLessThanOrEqual(
        customerBox!.x + customerBox!.width + 1,
      );
      await expectNoSidewaysScroll(page, 'the arrival form');
      await panel.locator('[data-side-panel-close]').click();

      // One customer's view: the notice, then the list — with room between them.
      await page.goto('/broker-moves?customerId=cust-1');
      const notice = page.getByTestId('broker-moves-one-customer');
      const card = page.locator('[data-arrival="arr-1"]');
      await expect(notice).toBeVisible();
      await expect(card).toBeVisible();
      const noticeBox = await notice.boundingBox();
      const cardBox = await card.boundingBox();
      expect(noticeBox && cardBox).not.toBeNull();
      expect(
        cardBox!.y - (noticeBox!.y + noticeBox!.height),
        'the notice touches the card under it',
      ).toBeGreaterThanOrEqual(8);
    });

    // ── /co-brokerage ─────────────────────────────────────────────────────────────────────

    test('co-brokerage — loading, then empty with its next step', async ({
      page,
    }) => {
      await mockAuth(page, ['BRANCH_DEPARTMENT_MANAGER']);
      const held = heldRoute((route) =>
        route.fulfill({
          status: 200,
          json: coPage([], route.request().url()),
        }),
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
          json: coPage([agreement(1)], route.request().url(), {
            mayManage: false,
            choices: null,
          }),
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

    test('co-brokerage — each missing condition shows its reason, the split names the day it was signed, and two hundred agreements with a long subject stay inside the window', async ({
      page,
    }) => {
      await mockAuth(page, ['BRANCH_DEPARTMENT_MANAGER']);
      const rows = Array.from({ length: 200 }, (_, i) =>
        agreement(i + 1, i === 0 ? LONG_NAME : `عمل مشترك ${i + 1}`),
      );
      const requests: Asked[] = [];
      await page.route(CO, (route) => {
        const url = route.request().url();
        requests.push(asked(url));
        return route.fulfill({ status: 200, json: coPage(rows, url) });
      });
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
        /وُقّعت في .*2026/,
      );
      await expectAbsentWithin(page.getByTestId('co-brokerage-list'), (l) =>
        l.locator('[data-co-brokerage="co-26"]'),
      );
      // Served a page at a time, counted by the server, searched by the customer's name.
      await expect(
        page.locator('[role="tab"][data-tab="incomplete"]'),
      ).toHaveAttribute('data-tab-count', '200');
      const pager = page
        .getByTestId('co-brokerage-body')
        .getByRole('navigation', { name: ar('pagingAria') });
      await expect(pager).toContainText(
        ar('pagingRange', { from: 1, to: 25, total: 200 }),
      );
      await expectNoSidewaysScroll(page, 'co-brokerage, 200 rows');
      await pager.getByRole('button', { name: ar('pagingNext') }).click();
      await expect(page.locator('[data-co-brokerage="co-26"]')).toBeVisible();
      expect(requests.at(-1)).toMatchObject({
        tab: 'incomplete',
        page: 1,
        pageSize: 25,
      });
      await page.getByTestId('co-brokerage-search-box').fill('تجريبي 200');
      await page.getByTestId('co-brokerage-search-submit').click();
      await expect(page.locator('[data-co-brokerage="co-200"]')).toBeVisible();
      await expect(
        page.locator('[role="tab"][data-tab="incomplete"]'),
      ).toHaveAttribute('data-tab-count', '1');
      expect(requests.at(-1)).toMatchObject({
        tab: 'incomplete',
        page: 0,
        search: 'تجريبي 200',
      });
      await page.getByTestId('co-brokerage-search-box').fill('');
      await page.getByTestId('co-brokerage-search-submit').click();
      await expect(card).toBeVisible();

      // The form: no box for a second broker's number (item 9).
      await page.getByTestId('co-brokerage-new').click();
      const panel = page.getByTestId('co-brokerage-panel');
      await expect(panel).toBeVisible();
      await expectAbsentWithin(panel, (p) =>
        p.locator('[name="secondBrokerNumberOnSchedule"]'),
      );
    });

    test('leftover 3 — an agreement with all four conditions offers «عدّل الاتفاقية», on the row and on the panel; one still missing a condition offers «أكمِل الاتفاقية»', async ({
      page,
    }) => {
      await mockAuth(page, ['BRANCH_DEPARTMENT_MANAGER']);
      const rows = [agreement(1), wholeAgreement(2)];
      await page.route(CO, (route) =>
        route.fulfill({
          status: 200,
          json: coPage(rows, route.request().url()),
        }),
      );
      await page.goto('/co-brokerage');
      const panel = page.getByTestId('co-brokerage-panel');

      const complete = page.getByTestId('co-complete-co-1');
      await expect(complete).toHaveText(ar('m13CoComplete'));
      await complete.click();
      await expect(panel.getByRole('heading', { level: 2 })).toHaveText(
        ar('m13CoComplete'),
      );
      await panel.locator('[data-side-panel-close]').click();
      await expect(panel).toBeHidden();

      await page.locator('[role="tab"][data-tab="complete"]').click();
      const edit = page.getByTestId('co-complete-co-2');
      await expect(edit).toHaveText(ar('m13CoEdit'));
      await expectAbsentWithin(
        page.locator('[data-co-brokerage="co-2"]'),
        (c) => c.getByText(ar('m13CoComplete')),
      );
      await edit.click();
      await expect(panel.getByRole('heading', { level: 2 })).toHaveText(
        ar('m13CoEdit'),
      );
      // A new agreement's panel: the button's words without its «+».
      await panel.locator('[data-side-panel-close]').click();
      await page.getByTestId('co-brokerage-new').click();
      await expect(panel.getByRole('heading', { level: 2 })).toHaveText(
        ar('m13NewCo').replace(/^\+\s*/u, ''),
      );
    });

    test('leftover 7 — the session ends during a save: the panel stays open with what was typed and says the session ended', async ({
      page,
    }) => {
      await mockAuth(page, ['BRANCH_DEPARTMENT_MANAGER']);
      let saves = 0;
      await page.route(CO, (route) => {
        if (route.request().method() === 'PATCH') {
          saves += 1;
          return route.fulfill({
            status: 401,
            json: { statusCode: 401, message: 'Unauthorized' },
          });
        }
        return route.fulfill({
          status: 200,
          json: coPage([agreement(1)], route.request().url()),
        });
      });
      await page.goto('/co-brokerage');
      await page.getByTestId('co-complete-co-1').click();
      const panel = page.getByTestId('co-brokerage-panel');
      await expect(panel).toBeVisible();
      const typed = 'نحن نتولى الإصدار وهم يتابعون المطالبات.';
      await panel.getByTestId('co-duties').fill(typed);

      // From here the session is over: the silent refresh is refused as well.
      let refreshes = 0;
      await page.route('**/auth/refresh', (route) => {
        refreshes += 1;
        return route.fulfill({
          status: 401,
          json: { statusCode: 401, message: 'Unauthorized' },
        });
      });
      await panel.getByTestId('co-save').click();
      await expect(panel.locator('[data-side-panel-error]')).toHaveText(
        ar('errSessionExpired'),
      );
      expect(saves, 'the save was not sent').toBe(1);
      expect(refreshes, 'the session was not asked to continue').toBe(1);
      // Nothing is lost and nothing is claimed: the panel is open, the words are in their box,
      // and no «saved» is drawn.
      await expect(panel).toBeVisible();
      await expect(panel.getByTestId('co-duties')).toHaveValue(typed);
      await expectAbsentWithin(page.locator('main'), (m) =>
        m.getByTestId('co-brokerage-message'),
      );
    });

    test('leftover 7 — a save on an agreement somebody else changed is told so inside the panel, sends the state it was opened in, and «افتح الاتفاقية من جديد» brings the record as it is now', async ({
      page,
    }) => {
      await mockAuth(page, ['BRANCH_DEPARTMENT_MANAGER']);
      const opened = agreement(1);
      const theirs = {
        ...agreement(1),
        duties: 'كتبها زميل آخر قبل لحظة.',
        updatedAt: '2026-12-27T09:30:00.000Z',
      } as CoBrokerageAgreement;
      let current = opened;
      const sent: Record<string, unknown>[] = [];
      await page.route(CO, (route) => {
        if (route.request().method() === 'PATCH') {
          sent.push(route.request().postDataJSON() as Record<string, unknown>);
          // Somebody else saved between this reader's opening and saving.
          current = theirs;
          return route.fulfill({
            status: 409,
            json: {
              statusCode: 409,
              code: 'CO_BROKERAGE_CHANGED_SINCE_OPENED',
              message: 'This agreement was changed by somebody else.',
            },
          });
        }
        return route.fulfill({
          status: 200,
          json: coPage([current], route.request().url()),
        });
      });
      await page.goto('/co-brokerage');
      await page.getByTestId('co-complete-co-1').click();
      const panel = page.getByTestId('co-brokerage-panel');
      await panel.getByTestId('co-duties').fill('ما كتبتُه أنا.');
      await expectAbsentWithin(panel, (p) => p.getByTestId('co-open-again'));
      await panel.getByTestId('co-save').click();

      const refusal = panel.locator('[data-side-panel-error]');
      await expect(refusal).toHaveText(ar('drCoBrokerageChangedSinceOpened'));
      await expectPlainArabic(refusal);
      await expect(panel).toBeVisible();
      expect(sent).toHaveLength(1);
      expect(sent[0].expectedUpdatedAt).toBe(opened.updatedAt);

      // The way forward is on the panel: the record as it is now.
      const again = panel.getByTestId('co-open-again');
      await expect(again).toHaveText(ar('m13CoOpenAgain'));
      await again.click();
      await expect(panel.getByTestId('co-duties')).toHaveValue(theirs.duties!);
      await expectAbsentWithin(panel, (p) =>
        p.locator('[data-side-panel-error]'),
      );
      await expectAbsentWithin(panel, (p) => p.getByTestId('co-open-again'));
    });

    test('module 12 leftovers, item 5 — an emptied optional box is sent as an explicit null, and a box left alone is not sent as one', async ({
      page,
    }) => {
      await mockAuth(page, ['BRANCH_DEPARTMENT_MANAGER']);
      const opened = {
        ...agreement(1),
        duties: 'نحن نتولى الإصدار وهم يتابعون المطالبات.',
      } as CoBrokerageAgreement;
      const sent: Record<string, unknown>[] = [];
      await page.route(CO, (route) => {
        if (route.request().method() === 'PATCH') {
          sent.push(route.request().postDataJSON() as Record<string, unknown>);
          return route.fulfill({
            status: 200,
            json: { ...opened, duties: null },
          });
        }
        return route.fulfill({
          status: 200,
          json: coPage([opened], route.request().url()),
        });
      });
      await page.goto('/co-brokerage');
      await page.getByTestId('co-complete-co-1').click();
      const panel = page.getByTestId('co-brokerage-panel');
      const duties = panel.getByTestId('co-duties');
      await expect(duties).toHaveValue(opened.duties!);
      await duties.fill('');
      await panel.getByTestId('co-save').click();
      await expect.poll(() => sent.length).toBe(1);
      // The emptied box says «empty this»; before, it was dropped and the old words stayed.
      expect(sent[0]).toHaveProperty('duties', null);
      expect(sent[0].expectedUpdatedAt).toBe(opened.updatedAt);
      // A box that still holds its value is sent as that value, never as null.
      const untouched = Object.entries(sent[0]).filter(
        ([key, value]) => key !== 'duties' && value === null,
      );
      for (const [key] of untouched) {
        expect(
          (opened as unknown as Record<string, unknown>)[key] ?? null,
          `${key} was sent as null though the reader did not empty it`,
        ).toBeNull();
      }
    });

    // ── /license-wind-down ────────────────────────────────────────────────────────────────

    test('wind-down — loading; not stopped says so and lists nothing; error; refused by name', async ({
      page,
    }) => {
      await mockAuth(page, ['COMPLIANCE_OFFICER']);
      const held = heldRoute((route) =>
        route.fulfill({
          status: 200,
          json: wdPage(
            windDown({
              stoppedAs: 'NOT_STOPPED',
              since: null,
              decisionRef: null,
            }),
            route.request().url(),
          ),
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
        return route.fulfill({
          status: 200,
          json: wdPage(state, route.request().url()),
        });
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
      // ⚠️ No picture here any more: the suspended list is photographed on the REAL api, in the
      // fourth demo office (`module-13-pictures.live.spec.ts`). The cancelled one below is still
      // made up, and its name says so.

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
          json: wdPage(
            windDown({
              mayManage: false,
              stoppedAs: 'CANCELLED',
              since: null,
              decisionRef: null,
              contracts: [contract(1)],
            }),
            route.request().url(),
          ),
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

    // ── MODULE 18 ITEM 2 — a policy held elsewhere, in an office with no renewal window ──────

    test('a policy held elsewhere — with a window the days are said; with none the screen says so in words and invents no number', async ({
      page,
    }) => {
      await mockAuth(page, ['BRANCH_DEPARTMENT_MANAGER']);
      const policy: HeldPolicy = {
        id: 'held-1',
        customer: { id: 'cust-1', name: 'عميل تجريبي 1' },
        insurer: INSURER,
        line: LINES[0],
        policyNumber: 'EXT-1',
        endsOn: '2027-06-01',
        daysLeft: 150,
        renewalOpportunityId: null,
        renewalRaisedAt: null,
        recordedAt: '2026-12-02T08:00:00.000Z',
      };
      let window: number | null = 90;
      await page.route(MOVES, (route) =>
        route.fulfill({
          status: 200,
          json: movesPage(
            overview({ heldPolicies: [policy], renewalLeadDays: window }),
            route.request().url(),
          ),
        }),
      );
      await page.goto('/broker-moves');
      await page.locator('[role="tab"][data-tab="held"]').click();
      const line = page.locator('[data-held-renewal="held-1"]');
      await expect(line).toHaveText(ar('m13HeldRenewalLater', { الأيام: 90 }));
      await expect(line.locator('[data-held-window]')).toHaveAttribute(
        'data-held-window',
        'set',
      );

      window = null;
      await page.reload();
      await page.locator('[role="tab"][data-tab="held"]').click();
      await expect(line).toHaveText(ar('m18wHeldRenewalNoWindow'));
      await expect(line.locator('[data-held-window]')).toHaveAttribute(
        'data-held-window',
        'none',
      );
      // No number of days is drawn where nobody set one, and no English reaches the reader.
      expect(await line.innerText()).not.toMatch(/\d/);
      await expectPlainArabic(line);
      await expect(page.locator('main')).toContainText(
        ar('m18wHeldIntroNoWindow'),
      );
      await expectNoSidewaysScroll(page, 'broker moves, held, no window');
    });
  });
}
