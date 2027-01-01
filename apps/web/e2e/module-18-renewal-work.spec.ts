import {
  expect,
  test,
  type Locator,
  type Page,
  type Route,
} from '@playwright/test';
import { permissionsForRoles } from './fixtures/role-permissions';
import {
  RENEWAL_RATE_URL,
  RENEWAL_SETTINGS_URL,
  RENEWAL_WORK_URL,
  endedRenewalCase,
  heldPolicy,
  rateGroup,
  renewalCase,
  renewalRate,
  renewalSettings,
  renewalWorkPage,
} from './fixtures/renewal-work';
import {
  anchoredAttributes,
  anchoredTexts,
  expectAbsentWithin,
  shellPiecesOutsideWindow,
} from './support/anchored';
import { mockSignedIn } from './support/signed-in';
import type {
  RenewalRate,
  RenewalSettings,
  RenewalWorkPage,
} from '../lib/renewal/renewal-api';
import type { RenewalNoticeFault } from '../lib/regulatory-returns/regulatory-returns-api';
import { ltrIsolate } from '../lib/i18n/bidi';
import { formatDate, formatList } from '../lib/i18n/format';
import { translate, type TranslationKey } from '../lib/i18n/translations';
import { permissionNameAr } from '../lib/admin/permission-names';

/*
 * MODULE 18 — the renewal WORK LIST, the RATE, the office's WINDOW and the faults the renewal
 * records offer to the register of violations, against made-up answers.
 *
 * ⚠️ EVERY EXPECTED SENTENCE IS SLICED FROM THE DICTIONARY (`translate`), never retyped: a
 * sentence the owner rewords must not fail a test for a word.
 *
 * ⚠️ EACH FIXTURE IS A SMALL SERVER. The list, the rate and the settings are asked for by
 * address, so a fixture that answered one body whatever was asked would prove nothing about what
 * the screen ASKS. Every answer here is a function of the request, and the requests are kept.
 */

const API = 'http://localhost:4000';
const WIDTHS = [1440, 390] as const;

const ar = (key: TranslationKey, params?: Record<string, string | number>) =>
  translate('AR', key, params);
const day = (iso: string) => formatDate(iso, 'AR');

const FORBIDDEN = {
  status: 403,
  json: {
    code: 'PERMISSION_IS_NOT_HELD',
    statusCode: 403,
    message: 'Forbidden resource',
  },
};
const BROKEN = {
  status: 500,
  json: { statusCode: 500, message: 'Internal server error' },
};

// Ids of the api's own shape: the list drops anything else from its address.
const INSURER_A = '11111111-1111-4111-8111-111111111111';
const INSURER_B = '22222222-2222-4222-8222-222222222222';
const OFFICE_LINE = '33333333-3333-4333-8333-333333333333';
const STD_LINE = '44444444-4444-4444-8444-444444444444';
const PERSON = '55555555-5555-4555-8555-555555555555';

const LIST_READ = ['renewal.read'];
const LIST_ALL = [
  'renewal.read',
  'renewal.manage',
  'renewal.notice.record',
  'policy.read',
  'broker-move.read',
];
const RATE_ALL = ['renewal.rate.read', 'renewal.read'];
const WINDOW_ALL = ['renewal.window.manage', 'sla.policy.read'];

const LONG_NAME = Array.from(
  { length: 12 },
  () => 'شركة الأردن الأولى للتجارة العامة',
).join(' ');

/** A route that answers only when the test lets it — which is what makes «loading» a STATE. */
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
  expect(
    m.column,
    `${what}: no [data-app-content] — the shell changed shape`,
  ).not.toBeNull();
  expect(
    m.column,
    `${what}: the CONTENT COLUMN scrolls sideways`,
  ).toBeLessThanOrEqual(1);
  // `scrollWidth` alone passed on a page 514 wide: the shell's own pieces are measured too.
  expect(
    await shellPiecesOutsideWindow(page),
    `${what}: a piece of the shell is outside the window`,
  ).toEqual([]);
}

/** Plain Arabic: Arabic letters, and not one Latin word, code, status or field name. */
async function expectPlainArabic(target: Locator) {
  const text = (await target.innerText()).trim();
  expect(text, 'the sentence is empty').not.toBe('');
  expect(text, 'no Arabic in the sentence').toMatch(/[\u0600-\u06FF]/);
  expect(text, 'a Latin word reached the reader').not.toMatch(/[A-Za-z]{2,}/);
}

/** The work list's server: answers by what was asked, and keeps every question. */
async function serveWork(
  page: Page,
  answer: (asked: URLSearchParams) => RenewalWorkPage,
): Promise<URLSearchParams[]> {
  const asked: URLSearchParams[] = [];
  await page.route(`${RENEWAL_WORK_URL}**`, (route) => {
    const q = new URL(route.request().url()).searchParams;
    asked.push(q);
    return route.fulfill({ status: 200, json: answer(q) });
  });
  return asked;
}

const asObject = (q: URLSearchParams) => Object.fromEntries(q.entries());

const refusalAnyOf = (act: TranslationKey, codes: readonly string[]) =>
  ar('permissionRefusalAnyOf', {
    act: ar(act),
    code: codes.join(', '),
    name: codes.map(permissionNameAr).join('، '),
  });

// ── made-up rows ────────────────────────────────────────────────────────────────────────────

const PASSED = renewalCase({
  id: 'ren-passed',
  customerLegalName: 'مؤسسة البيان للتجارة',
  customerNumber: 12,
  policyNumber: 'POL-2025-0100',
  expiryDate: '2026-12-26',
  daysToEnd: -3,
  workingDaysToEnd: 0,
  nextStep: 'RECORD_OUTCOME',
  responsibleUserId: null,
  responsibleName: null,
});
const TODAY = renewalCase({
  id: 'ren-today',
  customerLegalName: 'شركة النخيل للخدمات',
  customerNumber: 13,
  policyNumber: 'POL-2025-0101',
  expiryDate: '2026-12-29',
  daysToEnd: 0,
  workingDaysToEnd: 0,
  nextStep: 'TELL_CUSTOMER_OF_INTENT',
});
const FORTY = renewalCase();
const NOTHING_LEFT = renewalCase({
  id: 'ren-none',
  customerLegalName: 'شركة السهل الأخضر',
  customerNumber: 14,
  policyNumber: null,
  insurerName: 'Petra Insurance',
  insurerNameAr: null,
  expiryDate: '2027-03-01',
  daysToEnd: 62,
  workingDaysToEnd: 44,
  nextStep: 'NONE',
});
const OPEN_ROWS = [PASSED, TODAY, FORTY, NOTHING_LEFT];

const RENEWED = endedRenewalCase();
const LOST = endedRenewalCase({
  id: 'ren-ended-2',
  customerLegalName: 'شركة الوادي للنقل',
  customerNumber: 21,
  status: 'LAPSED',
  outcome: 'LOST',
  outcomeAt: '2026-11-02T09:00:00.000Z',
  renewedPolicy: null,
});
const NO_OUTCOME = endedRenewalCase({
  id: 'ren-ended-3',
  customerLegalName: 'مؤسسة الريف',
  customerNumber: 22,
  status: 'LAPSED',
  outcome: null,
  outcomeAt: null,
  renewedPolicy: null,
});
const ENDED_ROWS = [RENEWED, LOST, NO_OUTCOME];

const COUNTS = { open: OPEN_ROWS.length, ended: 7 };

/** The whole book, answered the way the api answers: by view, one page counted from zero. */
function book(part: Partial<RenewalWorkPage> = {}) {
  return (asked: URLSearchParams): RenewalWorkPage => {
    const ended = asked.get('view') === 'ended';
    return renewalWorkPage(ended ? ENDED_ROWS : OPEN_ROWS, {
      counts: COUNTS,
      total: ended ? COUNTS.ended : COUNTS.open,
      ...part,
    });
  };
}

for (const width of WIDTHS) {
  test.describe(`module 18 — the renewal work list at ${width}`, () => {
    test.use({ viewport: { width, height: width === 390 ? 844 : 900 } });

    test('loading says so; then the rows in the order the api sent them, each with its columns, its working days in words where a number would mislead, and ONE act named by its next step', async ({
      page,
    }) => {
      await mockSignedIn(page, LIST_ALL);
      const asked: URLSearchParams[] = [];
      const held = heldRoute((route) => {
        asked.push(new URL(route.request().url()).searchParams);
        return route.fulfill({ status: 200, json: book()(asked[0]) });
      });
      await page.route(`${RENEWAL_WORK_URL}**`, held.handler);
      await page.goto('/renewal-cases');

      const main = page.locator('main');
      await expect(
        page.getByRole('heading', { name: ar('navRenewalCases') }),
      ).toBeVisible();
      await expect(
        main
          .locator('[role="status"]')
          .filter({ hasText: ar('commonLoading') }),
      ).toBeVisible();
      // Nothing is claimed while it loads: no row, no count, no sentence about what was found.
      await expectAbsentWithin(main, (m) => m.locator('[data-pipeline-row]'));
      await expectAbsentWithin(main, (m) => m.locator('[data-pipeline-strip]'));
      await expectNoSidewaysScroll(page, 'the work list, loading');

      held.release();
      const list = page.locator('[data-pipeline="renewal-work"]');
      const rows = list.locator('[data-pipeline-row]');
      // Nearest end first is the API's order: the screen keeps it and sorts nothing itself.
      expect(await anchoredAttributes(rows, 'data-pipeline-row')).toEqual(
        OPEN_ROWS.map((row) => row.id),
      );
      expect(asObject(asked[0])).toEqual({ view: 'open', page: '0' });

      const row = list.locator('[data-pipeline-row="ren-1"]');
      await expect(row.locator('[data-pipeline-name]')).toHaveText(
        FORTY.customerLegalName,
      );
      // The customer's number stands beside his name.
      await expect(row.locator('[data-pipeline-meta]')).toHaveText(
        ar('drDsrCustomerNumber', { الرقم: ltrIsolate('50') }),
      );
      expect(
        await anchoredAttributes(
          row.locator('[data-cell-label]'),
          'data-cell-label',
        ),
      ).toEqual([
        ar('m18wColPolicy'),
        ar('m18wColLine'),
        ar('m18wColInsurer'),
        ar('m18wColEnds'),
        ar('m18wColWorkingDays'),
        ar('m18wColResponsible'),
      ]);
      const cell = (of: Locator, label: TranslationKey) =>
        of.locator(`[data-cell-label="${ar(label)}"]`);
      await expect(cell(row, 'm18wColPolicy')).toHaveText('POL-2026-0451');
      // The line and the insurer in Arabic, never the stored English word.
      await expect(cell(row, 'm18wColLine')).toHaveText('جميع أخطار الممتلكات');
      await expect(cell(row, 'm18wColInsurer')).toHaveText(
        'شركة الأردن الأولى للتأمين',
      );
      await expect(row).not.toContainText('Property All Risks');
      await expect(row).not.toContainText('Jordan First Insurance');
      await expect(cell(row, 'm18wColEnds')).toHaveText(day('2027-02-08'));
      // WORKING days, not calendar ones.
      await expect(cell(row, 'm18wColWorkingDays')).toHaveText('28');
      await expect(cell(row, 'm18wColResponsible')).toHaveText('رنا الخطيب');

      // An end that has passed, an end today and nobody recorded are said in words.
      const passed = list.locator('[data-pipeline-row="ren-passed"]');
      await expect(cell(passed, 'm18wColWorkingDays')).toHaveText(
        ar('m18wEndPassed'),
      );
      await expect(cell(passed, 'm18wColResponsible')).toHaveText(
        ar('m18wNoResponsible'),
      );
      await expect(
        cell(
          list.locator('[data-pipeline-row="ren-today"]'),
          'm18wColWorkingDays',
        ),
      ).toHaveText(ar('m18wEndsToday'));
      const bare = list.locator('[data-pipeline-row="ren-none"]');
      await expect(cell(bare, 'm18wColPolicy')).toHaveText(
        ar('m18wNoPolicyNumber'),
      );
      // No Arabic name is held for this insurer: its stored name is shown, never an id.
      await expect(cell(bare, 'm18wColInsurer')).toHaveText('Petra Insurance');

      // ONE act per row, and its word is the next step's own.
      for (const [id, word] of [
        ['ren-passed', 'm18rStepRecordOutcome'],
        ['ren-today', 'm18rStepTellIntent'],
        ['ren-1', 'm18rStepRecordInsurerNotice'],
        ['ren-none', 'm18wOpenRecord'],
      ] as const) {
        const acts = list.locator(`[data-pipeline-row="${id}"] button`);
        await expect(acts).toHaveCount(1);
        await expect(acts).toHaveText(ar(word));
      }
      if (width === 1440) {
        expect(await anchoredTexts(list.locator('thead th'))).toEqual([
          ar('m18wColCustomer'),
          ar('m18wColPolicy'),
          ar('m18wColLine'),
          ar('m18wColInsurer'),
          ar('m18wColEnds'),
          ar('m18wColWorkingDays'),
          ar('m18wColResponsible'),
          ar('m18wColNextStep'),
        ]);
      }
      await expectNoSidewaysScroll(page, 'the work list, four rows');

      await row.locator('[data-renewal-open="ren-1"]').click();
      await page.waitForURL(/\/renewal-cases\/ren-1$/);
    });

    test('two stages carry the api’s own counts; the ended view says each outcome in words, its date, and the new policy’s number when it was renewed', async ({
      page,
    }) => {
      await mockSignedIn(page, LIST_ALL);
      const asked = await serveWork(page, book());
      await page.goto('/renewal-cases');
      const open = page.getByTestId('pipeline-stage-open');
      const ended = page.getByTestId('pipeline-stage-ended');
      await expect(open).toContainText(ar('m18wStageOpen'));
      await expect(open.locator('[data-step-count]')).toHaveText('4');
      await expect(ended).toContainText(ar('m18wStageEnded'));
      // The count is the api's, not the number of rows on the page (three are sent, seven said).
      await expect(ended.locator('[data-step-count]')).toHaveText('7');
      await expect(open).toHaveAttribute('aria-current', /.+/);

      await ended.click();
      await page.waitForURL(/\/renewal-cases\?view=ended$/);
      const list = page.locator('[data-pipeline="renewal-work"]');
      expect(
        await anchoredAttributes(
          list.locator('[data-pipeline-row]'),
          'data-pipeline-row',
        ),
      ).toEqual(ENDED_ROWS.map((row) => row.id));
      expect(asObject(asked.at(-1)!)).toEqual({ view: 'ended', page: '0' });
      await expect(ended).toHaveAttribute('aria-current', /.+/);

      const cell = (id: string, label: TranslationKey) =>
        list.locator(
          `[data-pipeline-row="${id}"] [data-cell-label="${ar(label)}"]`,
        );
      await expect(cell('ren-ended-1', 'm18wColOutcome')).toHaveText(
        ar('m18rOutcomeRenewedSame'),
      );
      await expect(cell('ren-ended-1', 'm18wColOutcomeDate')).toHaveText(
        day('2026-12-10T09:00:00.000Z'),
      );
      const newPolicy = cell('ren-ended-1', 'm18wColNewPolicy');
      await expect(newPolicy).toHaveText('POL-2027-0007');
      await expect(newPolicy.locator('a')).toHaveAttribute(
        'href',
        '/policies/pol-new-1',
      );
      await expect(cell('ren-ended-2', 'm18wColOutcome')).toHaveText(
        ar('m18rOutcomeLost'),
      );
      await expect(cell('ren-ended-2', 'm18wColNewPolicy')).toHaveText(
        ar('m18wNoNewPolicy'),
      );
      // Ended, and nobody recorded how: said, never left blank and never a stored word.
      await expect(cell('ren-ended-3', 'm18wColOutcome')).toHaveText(
        ar('m18rOutcomeNone'),
      );
      await expect(cell('ren-ended-3', 'm18wColOutcomeDate')).toHaveText(
        ar('m18wNotRecorded'),
      );
      await expect(list).not.toContainText('LAPSED');
      await expect(list).not.toContainText('RENEWED');
      // An ended renewal has no next step: its one act opens the record.
      await expect(
        list.locator('[data-pipeline-row="ren-ended-2"] button'),
      ).toHaveText(ar('m18wOpenRecord'));
      await expectNoSidewaysScroll(page, 'the work list, ended');
    });

    test('a list narrowed by its address asks for exactly that, says what it is narrowed to, and one control shows the whole list again', async ({
      page,
    }) => {
      await mockSignedIn(page, LIST_ALL);
      const asked = await serveWork(page, (q) =>
        q.get('insurerId') === INSURER_A
          ? renewalWorkPage([LOST], {
              counts: COUNTS,
              total: 1,
              // The api sends no held-elsewhere rows on a narrowed list.
              heldElsewhere: [],
            })
          : book({ heldElsewhere: [heldPolicy()] })(q),
      );
      await page.goto(
        `/renewal-cases?view=ended&year=2026&outcome=LOST&insurerId=${INSURER_A}`,
      );
      const note = page.getByTestId('renewal-narrowed');
      await expect(note.locator('[data-renewal-narrowed-text]')).toHaveText(
        ar('m18wNarrowedTo', {
          القيود: formatList(
            [
              ar('m18wNarrowYear', { السنة: ltrIsolate('2026') }),
              ar('m18wNarrowOutcome', { النتيجة: ar('m18rOutcomeLost') }),
              ar('m18wNarrowInsurer', { الاسم: 'شركة الأردن الأولى للتأمين' }),
            ],
            'AR',
          ),
          العدد: '1',
        }),
      );
      await expect(page.getByTestId('renewal-narrowed-clear')).toHaveText(
        ar('m18wClearNarrowing'),
      );
      // No identifier reaches the reader.
      await expect(note).not.toContainText(INSURER_A);
      expect(asObject(asked.at(-1)!)).toEqual({
        view: 'ended',
        year: '2026',
        outcome: 'LOST',
        insurerId: INSURER_A,
        page: '0',
      });
      // No box on this screen takes a typed identifier.
      await expectAbsentWithin(page.locator('main'), (m) =>
        m.locator('input, select, textarea'),
      );
      await expectNoSidewaysScroll(page, 'the work list, narrowed');

      await page.getByTestId('renewal-narrowed-clear').click();
      await page.waitForURL(/\/renewal-cases\?view=ended$/);
      await expect(
        page.locator('[data-pipeline-row="ren-ended-1"]'),
      ).toBeVisible();
      expect(asObject(asked.at(-1)!)).toEqual({ view: 'ended', page: '0' });
      await expectAbsentWithin(page.locator('main'), (m) =>
        m.getByTestId('renewal-narrowed'),
      );
    });

    test('a narrowed list with no match says so and names no identifier; a value the api would refuse is not sent', async ({
      page,
    }) => {
      await mockSignedIn(page, LIST_READ);
      const asked = await serveWork(page, (q) =>
        q.get('responsibleUserId') === PERSON
          ? renewalWorkPage([], { counts: COUNTS, total: 0 })
          : book()(q),
      );
      await page.goto(`/renewal-cases?responsibleUserId=${PERSON}`);
      const list = page.locator('[data-pipeline="renewal-work"]');
      await expect(list).toContainText(ar('m18wEmptyNarrowed'));
      const note = page.getByTestId('renewal-narrowed');
      await expect(note).toContainText(ar('m18wNarrowResponsibleUnnamed'));
      await expect(note).not.toContainText(PERSON);
      await expectPlainArabic(note);
      expect(asObject(asked.at(-1)!)).toEqual({
        view: 'open',
        responsibleUserId: PERSON,
        page: '0',
      });

      // Not an id of the api's shape, a year on the OPEN view, an outcome nobody defined.
      await page.goto('/renewal-cases?insurerId=ins-1&year=2026&outcome=GONE');
      await expect(page.locator('[data-pipeline-row="ren-1"]')).toBeVisible();
      expect(asObject(asked.at(-1)!)).toEqual({ view: 'open', page: '0' });
      await expectAbsentWithin(page.locator('main'), (m) =>
        m.getByTestId('renewal-narrowed'),
      );
    });

    test('policies in force with no end date are counted above the list and opened by the filter that counts them; with none the sentence is absent', async ({
      page,
    }) => {
      await mockSignedIn(page, LIST_ALL);
      let without = 4;
      await serveWork(page, (q) =>
        book({ policiesWithoutEndDate: without })(q),
      );
      await page.goto('/renewal-cases');
      const note = page.getByTestId('renewal-without-end-date');
      await expect(note).toContainText(
        ar('m18wWithoutEndDate', { العدد: '4' }),
      );
      const link = page.getByTestId('renewal-without-end-date-link');
      await expect(link).toHaveText(ar('m18wWithoutEndDateOpen'));
      await expect(link).toHaveAttribute('href', '/policies?gap=NO_EXPIRY');
      await expectNoSidewaysScroll(page, 'the work list, no-end-date sentence');

      without = 0;
      await page.reload();
      await expect(page.locator('[data-pipeline-row="ren-1"]')).toBeVisible();
      await expectAbsentWithin(page.locator('main'), (m) =>
        m.getByTestId('renewal-without-end-date'),
      );
    });

    test('a reader who may not open the policies is told the count and offered no link to them', async ({
      page,
    }) => {
      await mockSignedIn(page, LIST_READ);
      await serveWork(page, book({ policiesWithoutEndDate: 2 }));
      await page.goto('/renewal-cases');
      await expect(page.getByTestId('renewal-without-end-date')).toContainText(
        ar('m18wWithoutEndDate', { العدد: '2' }),
      );
      await expectAbsentWithin(page.locator('main'), (m) =>
        m.getByTestId('renewal-without-end-date-link'),
      );
    });

    test('policies held through another broker stand in their own labelled section: dates to work towards, never edited here, in no figure — and it has no control that writes', async ({
      page,
    }) => {
      await mockSignedIn(page, LIST_ALL);
      const today = heldPolicy({
        id: 'held-2',
        customerId: 'cust-10',
        customerLegalName: LONG_NAME,
        customerNumber: 78,
        policyNumber: null,
        insuranceLine: null,
        insuranceLineAr: null,
        endsOn: '2026-12-29',
        daysToEnd: 0,
        workingDaysToEnd: 0,
      });
      await serveWork(page, (q) =>
        book({
          heldElsewhere: q.get('view') === 'ended' ? [] : [heldPolicy(), today],
        })(q),
      );
      await page.goto('/renewal-cases');
      const section = page.getByTestId('renewal-held-elsewhere');
      await expect(
        section.getByRole('heading', { name: ar('m18wHeldHeading') }),
      ).toBeVisible();
      await expect(page.getByTestId('renewal-held-notice')).toHaveText(
        ar('m18wHeldNotice'),
      );
      // The section is NOT the list: no held policy is a row of the office's renewals.
      await expectAbsentWithin(
        page.locator('[data-pipeline="renewal-work"]'),
        (l) => l.locator('[data-held-policy]'),
      );

      const card = section.locator('[data-held-policy="held-1"]');
      await expect(card).toContainText('مؤسسة السنديان للمقاولات');
      await expect(card.locator('[data-held-customer-number]')).toContainText(
        '77',
      );
      await expect(card).toContainText('EXT-88-2026');
      await expect(card).toContainText('شركة البتراء للتأمين');
      await expect(card).toContainText('أسطول المركبات');
      await expect(card).not.toContainText('Motor Fleet');
      await expect(card.locator('[data-held-ends]')).toHaveText(
        ar('m18wHeldEnds', { التاريخ: day('2027-03-01'), الأيام: '43' }),
      );
      await expect(card.locator('[data-held-customer-link]')).toHaveAttribute(
        'href',
        '/broker-moves?customerId=cust-9',
      );

      const bare = section.locator('[data-held-policy="held-2"]');
      await expect(bare).toContainText(ar('m18wNoPolicyNumber'));
      await expect(bare).toContainText(ar('m18wHeldNoLine'));
      await expect(bare.locator('[data-held-ends]')).toHaveText(
        ar('m18wHeldEndsToday', { التاريخ: day('2026-12-29') }),
      );

      // ⛔ Nothing in the section writes: no button, no box.
      await expectAbsentWithin(section, (s) =>
        s.locator('button, input, select, textarea'),
      );
      await expectNoSidewaysScroll(page, 'the work list, held elsewhere');

      // The ended view is about what ended in THIS office: the section is not there.
      await page.getByTestId('pipeline-stage-ended').click();
      await expect(
        page.locator('[data-pipeline-row="ren-ended-1"]'),
      ).toBeVisible();
      await expectAbsentWithin(page.locator('main'), (m) =>
        m.getByTestId('renewal-held-elsewhere'),
      );
    });

    test('a reader who may not open broker moves sees the held policies and no link to them', async ({
      page,
    }) => {
      await mockSignedIn(page, LIST_READ);
      await serveWork(page, book({ heldElsewhere: [heldPolicy()] }));
      await page.goto('/renewal-cases');
      const section = page.getByTestId('renewal-held-elsewhere');
      await expect(
        section.locator('[data-held-policy="held-1"]'),
      ).toBeVisible();
      await expectAbsentWithin(section, (s) => s.locator('a'));
    });

    test('a holder of «record the notice» alone reaches the list and is offered no sweep; the sweep is the manager’s, and says what it did', async ({
      page,
    }) => {
      await mockSignedIn(page, ['renewal.notice.record']);
      const asked = await serveWork(page, book());
      const sweeps: string[] = [];
      let result = {
        scanned: 12,
        opened: 3,
        skippedAlreadyOpen: 9,
        failed: 0,
        opportunitiesAttached: 2,
        settled: 1,
      };
      await page.route(`${API}/renewal-cases/detect`, (route) => {
        sweeps.push(route.request().method());
        return route.fulfill({ status: 201, json: result });
      });
      await page.goto('/renewal-cases');
      await expect(page.locator('[data-pipeline-row="ren-1"]')).toBeVisible();
      await expectAbsentWithin(page.locator('main'), (m) =>
        m.getByTestId('renewal-sweep'),
      );

      await mockSignedIn(page, LIST_ALL);
      await page.reload();
      await expect(page.locator('[data-pipeline-row="ren-1"]')).toBeVisible();
      const before = asked.length;
      await page.getByTestId('renewal-sweep').click();
      const outcome = page.getByTestId('renewal-sweep-outcome');
      await expect(outcome).toHaveText(
        [
          ar('m18wSweepDone', {
            المفحوصة: '12',
            المفتوحة: '3',
            المتروكة: '9',
            الفاشلة: '0',
          }),
          ar('m18wSweepAttached', { العدد: '2' }),
          ar('m18wSweepSettled', { العدد: '1' }),
        ].join(' '),
      );
      await expectPlainArabic(outcome);
      expect(sweeps).toEqual(['POST']);
      // The list is read again after the sweep: what it opened is on the screen.
      await expect.poll(() => asked.length).toBeGreaterThan(before);
      await expectNoSidewaysScroll(page, 'the work list, after a sweep');

      // Nothing attached and nothing settled: neither is mentioned.
      result = { ...result, opportunitiesAttached: 0, settled: 0 };
      await page.getByTestId('renewal-sweep').click();
      await expect(outcome).toHaveText(
        ar('m18wSweepDone', {
          المفحوصة: '12',
          المفتوحة: '3',
          المتروكة: '9',
          الفاشلة: '0',
        }),
      );
    });

    test('a refused sweep says which refusal, in Arabic, and the list stays', async ({
      page,
    }) => {
      await mockSignedIn(page, LIST_ALL);
      await serveWork(page, book());
      await page.route(`${API}/renewal-cases/detect`, (route) =>
        route.fulfill(FORBIDDEN),
      );
      await page.goto('/renewal-cases');
      await page.getByTestId('renewal-sweep').click();
      const error = page.getByTestId('renewal-sweep-error');
      await expect(error).toHaveText(ar('drPermissionIsNotHeld'));
      await expect(error).not.toContainText('Forbidden resource');
      await expect(page.locator('[data-pipeline-row="ren-1"]')).toBeVisible();
    });

    test('with neither code the screen says which permissions open it and asks the api nothing; a refusal from the api says the same; a failure says to try again', async ({
      page,
    }) => {
      const codes = ['renewal.read', 'renewal.notice.record'];
      await mockSignedIn(page, ['policy.read']);
      const asked = await serveWork(page, book());
      await page.goto('/renewal-cases');
      const main = page.locator('main');
      const alert = main.locator('[role="alert"]');
      await expect(alert).toHaveText(refusalAnyOf('m18wListRefusalAct', codes));
      expect(asked).toEqual([]);
      await expectAbsentWithin(main, (m) => m.getByTestId('renewal-sweep'));
      await expectAbsentWithin(main, (m) => m.locator('[data-pipeline-strip]'));
      await expectNoSidewaysScroll(page, 'the work list, refused');

      // The session holds the code and the api says it does not: the same sentence.
      await mockSignedIn(page, LIST_READ);
      await page.unroute(`${RENEWAL_WORK_URL}**`);
      await page.route(`${RENEWAL_WORK_URL}**`, (route) =>
        route.fulfill(FORBIDDEN),
      );
      await page.reload();
      await expect(alert).toHaveText(refusalAnyOf('m18wListRefusalAct', codes));
      await expect(alert).not.toContainText('Forbidden resource');

      await page.unroute(`${RENEWAL_WORK_URL}**`);
      await page.route(`${RENEWAL_WORK_URL}**`, (route) =>
        route.fulfill(BROKEN),
      );
      await page.reload();
      // A fault of the server's is the owner's one sentence for it (her no. 32, `refusalSentence`)…
      await expect(alert).toHaveText(ar('authGenericError'));
      await expect(alert).not.toContainText('Internal server error');
      await expectAbsentWithin(main, (m) => m.locator('[data-pipeline-row]'));

      // …and an api that could not be reached is said as that, with what to do about it.
      await page.unroute(`${RENEWAL_WORK_URL}**`);
      await page.route(`${RENEWAL_WORK_URL}**`, (route) => route.abort());
      await page.reload();
      await expect(alert).toHaveText(ar('errNetwork'));
      await expectPlainArabic(alert);
      await expectAbsentWithin(main, (m) => m.locator('[data-pipeline-row]'));

      // An answer that is not a page of the list is a read that failed — never «nothing is open».
      await page.unroute(`${RENEWAL_WORK_URL}**`);
      await page.route(`${RENEWAL_WORK_URL}**`, (route) =>
        route.fulfill({ status: 200, json: [] }),
      );
      await page.reload();
      await expect(alert).toHaveText(ar('m18wListLoadError'));
      await expect(main).not.toContainText(ar('m18wEmptyOpen'));
    });

    test('an empty view says what happens next: to whoever may run the sweep, to whoever may not, and on the ended view', async ({
      page,
    }) => {
      const nothing = (q: URLSearchParams) =>
        renewalWorkPage([], {
          counts: { open: 0, ended: 0 },
          page: Number(q.get('page') ?? 0),
        });
      await mockSignedIn(page, LIST_ALL);
      await serveWork(page, nothing);
      await page.goto('/renewal-cases');
      const list = page.locator('[data-pipeline="renewal-work"]');
      await expect(list).toContainText(ar('m18wEmptyOpenManager'));
      // A zero is a figure the api sent: both stages say it.
      await expect(
        page.getByTestId('pipeline-stage-open').locator('[data-step-count]'),
      ).toHaveText('0');
      // Nothing is held elsewhere, so the section does not stand empty.
      await expectAbsentWithin(page.locator('main'), (m) =>
        m.getByTestId('renewal-held-elsewhere'),
      );
      await expectNoSidewaysScroll(page, 'the work list, empty');

      await page.getByTestId('pipeline-stage-ended').click();
      await expect(list).toContainText(ar('m18wEmptyEnded'));

      await mockSignedIn(page, LIST_READ);
      await page.goto('/renewal-cases');
      await expect(list).toContainText(ar('m18wEmptyOpen'));
      await expect(list).not.toContainText(ar('m18wEmptyOpenManager'));
    });

    test('two hundred renewals are paged by the api from zero; a very long customer name wraps inside the window', async ({
      page,
    }) => {
      await mockSignedIn(page, LIST_ALL);
      const all = Array.from({ length: 200 }, (_, n) =>
        renewalCase({
          id: `ren-${n}`,
          customerLegalName: n === 0 ? LONG_NAME : `عميل تجريبي ${n}`,
          customerNumber: 1000 + n,
          policyNumber: `POL-2026-${String(n).padStart(4, '0')}`,
        }),
      );
      let largest = 0;
      const asked = await serveWork(page, (q) => {
        const at = Number(q.get('page') ?? 0);
        const items = all.slice(at * 25, (at + 1) * 25);
        largest = Math.max(largest, items.length);
        return renewalWorkPage(items, {
          counts: { open: 200, ended: 0 },
          total: 200,
          page: at,
          pageSize: 25,
        });
      });
      await page.goto('/renewal-cases');
      const list = page.locator('[data-pipeline="renewal-work"]');
      await expect(list.locator('[data-pipeline-row]')).toHaveCount(25);
      await expect(list.locator('[data-pipeline-paging]')).toContainText(
        ar('pagingRange', { from: '1', to: '25', total: '200' }),
      );
      await expect(
        list.locator('[data-pipeline-row="ren-0"] [data-pipeline-name]'),
      ).toHaveText(LONG_NAME);
      await expectNoSidewaysScroll(page, 'the work list, a very long name');

      await list.getByRole('button', { name: ar('pagingNext') }).click();
      await expect(list.locator('[data-pipeline-row="ren-25"]')).toBeVisible();
      await expect(list.locator('[data-pipeline-paging]')).toContainText(
        ar('pagingRange', { from: '26', to: '50', total: '200' }),
      );
      expect(asObject(asked.at(-1)!)).toEqual({ view: 'open', page: '1' });
      expect(largest, 'the browser was sent more than one page').toBe(25);
      await expectAbsentWithin(list, (l) =>
        l.locator('[data-pipeline-row="ren-0"]'),
      );

      // Another view starts at its own first page.
      await page.getByTestId('pipeline-stage-ended').click();
      await expect
        .poll(() => asObject(asked.at(-1)!))
        .toEqual({ view: 'ended', page: '0' });
    });

    test('a role of the office: the department manager reaches the list with its sweep, the claims officer is refused', async ({
      page,
    }) => {
      await mockSignedIn(
        page,
        permissionsForRoles(['BRANCH_DEPARTMENT_MANAGER']),
      );
      await serveWork(page, book());
      await page.goto('/renewal-cases');
      await expect(page.locator('[data-pipeline-row="ren-1"]')).toBeVisible();
      await expect(page.getByTestId('renewal-sweep')).toHaveText(
        ar('renRunRenewalSweepNow'),
      );

      await mockSignedIn(page, permissionsForRoles(['CLAIMS_OFFICER']));
      await page.reload();
      await expect(page.locator('main [role="alert"]')).toHaveText(
        refusalAnyOf('m18wListRefusalAct', [
          'renewal.read',
          'renewal.notice.record',
        ]),
      );
    });
  });

  // ── /renewal-rate ───────────────────────────────────────────────────────────────────────────

  test.describe(`module 18 — the renewal rate at ${width}`, () => {
    test.use({ viewport: { width, height: width === 390 ? 844 : 900 } });

    const WHOLE = {
      counts: {
        renewedSameInsurer: 5,
        renewedOtherInsurer: 1,
        lost: 2,
        notWanted: 1,
        endedWithNoOutcome: 3,
      },
      ratePercent: 67,
      notListed: 0,
    };
    const BY_LINE = [
      rateGroup(
        `office:${OFFICE_LINE}`,
        'Motor Fleet',
        'أسطول المركبات',
        { renewedSameInsurer: 4, lost: 1 },
        80,
      ),
      rateGroup(
        `std:${STD_LINE}`,
        'Medical',
        'الطبي',
        {
          renewedSameInsurer: 1,
          renewedOtherInsurer: 1,
          lost: 1,
          notWanted: 1,
        },
        50,
      ),
      rateGroup('NONE', 'General', null, { endedWithNoOutcome: 3 }, null),
    ];
    const BY_INSURER = [
      rateGroup(
        INSURER_A,
        'Jordan First Insurance',
        'شركة الأردن الأولى للتأمين',
        { renewedSameInsurer: 5, lost: 2, endedWithNoOutcome: 3 },
        71,
      ),
      rateGroup(
        INSURER_B,
        'Petra Insurance',
        null,
        { renewedOtherInsurer: 1, notWanted: 1 },
        50,
      ),
    ];
    const BY_EMPLOYEE = [
      rateGroup(
        PERSON,
        'رنا الخطيب',
        null,
        { renewedSameInsurer: 5, lost: 1 },
        83,
      ),
      rateGroup('NONE', '', null, { renewedOtherInsurer: 1, lost: 1 }, 50),
    ];

    /** The rate's server: the view and the year it was asked for decide the answer. */
    async function serveRate(
      page: Page,
      answer: (by: string, year: number) => Partial<RenewalRate> = () => ({}),
    ) {
      const asked: Record<string, string>[] = [];
      await page.route(`${RENEWAL_RATE_URL}**`, (route) => {
        const q = new URL(route.request().url()).searchParams;
        asked.push(asObject(q));
        const by = q.get('by') ?? 'line';
        // With no year named the api answers the office's own year.
        const year = Number(q.get('year') ?? 2026);
        return route.fulfill({
          status: 200,
          json: renewalRate({
            by: by as RenewalRate['by'],
            year,
            whole: WHOLE,
            groups:
              by === 'insurer'
                ? BY_INSURER
                : by === 'employee'
                  ? BY_EMPLOYEE
                  : BY_LINE,
            ...answer(by, year),
          }),
        });
      });
      return asked;
    }

    const figure = (page: Page, group: string, outcome: string) =>
      page.locator(
        `[data-rate-group="${group}"] [data-rate-figure="${outcome}"]`,
      );

    test('the figures come first; a rate is a percentage and its counts open exactly the renewals they count, in the whole office and per line', async ({
      page,
    }) => {
      await mockSignedIn(page, RATE_ALL);
      const asked = await serveRate(page);
      await serveWork(page, book());
      await page.goto('/renewal-rate');
      await expect(
        page.getByRole('heading', { name: ar('navRenewalRate') }),
      ).toBeVisible();
      const whole = page.getByTestId('renewal-rate-whole');
      await expect(whole).toContainText(ar('m18wRateHeadline'));
      await expect(whole).toContainText('67%');
      expect(asked[0]).toEqual({ by: 'line' });

      // The figures stand ABOVE the table that breaks them down.
      const tiles = await page.locator('[data-dash-kpis]').boundingBox();
      const table = await page
        .locator('[data-pipeline-table="renewal-rate"]')
        .boundingBox();
      expect(tiles!.y).toBeLessThan(table!.y);

      for (const [outcome, word, n] of [
        ['RENEWED_SAME_INSURER', 'm18rOutcomeRenewedSame', '5'],
        ['RENEWED_OTHER_INSURER', 'm18rOutcomeRenewedOther', '1'],
        ['LOST', 'm18rOutcomeLost', '2'],
        ['NOT_WANTED', 'm18rOutcomeNotWanted', '1'],
        ['NONE', 'm18rOutcomeNone', '3'],
      ] as const) {
        const tile = page.getByTestId(`renewal-rate-whole-${outcome}`);
        await expect(tile).toContainText(ar(word));
        await expect(tile).toContainText(n);
        // Exactly the year and the outcome, and no group: the whole office.
        await expect(tile).toHaveAttribute(
          'data-rate-href',
          `/renewal-cases?view=ended&year=2026&outcome=${outcome}`,
        );
      }
      await expect(page.getByTestId('renewal-rate-how')).toHaveText(
        ar('m18wRateHow'),
      );
      // Every renewal counted is in the list its figure opens: nothing is said about any that
      // is not, for the whole office or on a row.
      const body = page.getByTestId('renewal-rate-body');
      await expectAbsentWithin(body, (b) =>
        b.getByTestId('renewal-rate-not-listed'),
      );
      await expectAbsentWithin(body, (b) =>
        b.locator('[data-rate-not-listed]'),
      );

      // Per line: an office's own line and a standard one are two different filters.
      await expect(
        page.locator(`[data-rate-group="office:${OFFICE_LINE}"]`),
      ).toContainText('أسطول المركبات');
      await expect(
        page.locator('[data-pipeline-table="renewal-rate"]'),
      ).not.toContainText('Motor Fleet');
      await expect(
        figure(page, `office:${OFFICE_LINE}`, 'RENEWED_SAME_INSURER').locator(
          'a',
        ),
      ).toHaveAttribute(
        'href',
        `/renewal-cases?view=ended&year=2026&outcome=RENEWED_SAME_INSURER&officeInsuranceLineId=${OFFICE_LINE}`,
      );
      await expect(
        figure(page, `std:${STD_LINE}`, 'NOT_WANTED').locator('a'),
      ).toHaveAttribute(
        'href',
        `/renewal-cases?view=ended&year=2026&outcome=NOT_WANTED&insuranceLineId=${STD_LINE}`,
      );
      // A zero opens nothing: it is a number and not a link.
      const zero = figure(page, `office:${OFFICE_LINE}`, 'NOT_WANTED');
      await expect(zero).toHaveText('0');
      await expectAbsentWithin(zero, (z) => z.locator('a'));
      // «No line from the list» cannot be named to the list: its figure is not a link, and its
      // name is the screen's own words, never the stored one.
      const none = page.locator('[data-rate-group="NONE"]');
      await expect(none).toContainText(ar('m18wRateNoLine'));
      await expect(none).not.toContainText('General');
      await expect(none).toContainText(ar('m18wRateGroupNone'));
      await expect(figure(page, 'NONE', 'NONE')).toHaveText('3');
      await expectAbsentWithin(none, (n) => n.locator('a'));
      await expectNoSidewaysScroll(page, 'the rate, by line');

      // A figure of the whole office opens the list narrowed to it — and the list says so.
      await page.getByTestId('renewal-rate-whole-LOST').click();
      await page.waitForURL(
        /\/renewal-cases\?view=ended&year=2026&outcome=LOST$/,
      );
      await expect(page.getByTestId('renewal-narrowed')).toContainText(
        ar('m18wNarrowOutcome', { النتيجة: ar('m18rOutcomeLost') }),
      );
    });

    test('by insurer and by employee: each figure carries its own filter; «nobody is recorded» is said and is not a link', async ({
      page,
    }) => {
      await mockSignedIn(page, RATE_ALL);
      const asked = await serveRate(page);
      await page.goto('/renewal-rate');
      await expect(page.getByTestId('renewal-rate-whole')).toBeVisible();

      await page.getByRole('tab', { name: ar('m18wRateByInsurer') }).click();
      await page.waitForURL(/\/renewal-rate\?by=insurer$/);
      const table = page.locator('[data-pipeline-table="renewal-rate"]');
      await expect(table).toHaveAttribute('data-rate-by', 'insurer');
      expect(asked.at(-1)).toEqual({ by: 'insurer' });
      // In the order the api sends them.
      expect(
        await anchoredAttributes(
          table.locator('[data-rate-group]'),
          'data-rate-group',
        ),
      ).toEqual([INSURER_A, INSURER_B]);
      await expect(
        page.locator(`[data-rate-group="${INSURER_A}"]`),
      ).toContainText('شركة الأردن الأولى للتأمين');
      await expect(
        figure(page, INSURER_A, 'NONE').locator('a'),
      ).toHaveAttribute(
        'href',
        `/renewal-cases?view=ended&year=2026&outcome=NONE&insurerId=${INSURER_A}`,
      );
      await expect(
        figure(page, INSURER_B, 'RENEWED_OTHER_INSURER').locator('a'),
      ).toHaveAttribute(
        'href',
        `/renewal-cases?view=ended&year=2026&outcome=RENEWED_OTHER_INSURER&insurerId=${INSURER_B}`,
      );
      await expectNoSidewaysScroll(page, 'the rate, by insurer');

      await page.getByRole('tab', { name: ar('m18wRateByEmployee') }).click();
      await expect(table).toHaveAttribute('data-rate-by', 'employee');
      expect(asked.at(-1)).toEqual({ by: 'employee' });
      await expect(figure(page, PERSON, 'LOST').locator('a')).toHaveAttribute(
        'href',
        `/renewal-cases?view=ended&year=2026&outcome=LOST&responsibleUserId=${PERSON}`,
      );
      const nobody = page.locator('[data-rate-group="NONE"]');
      await expect(nobody).toContainText(ar('m18wRateNoEmployee'));
      await expect(figure(page, 'NONE', 'LOST')).toHaveText('1');
      await expectAbsentWithin(nobody, (n) => n.locator('a'));
      await expectNoSidewaysScroll(page, 'the rate, by employee');
    });

    test('renewals of customers whose file is blocked are counted and not listed: the screen says how many, for the whole office and on the row they belong to, and nowhere else', async ({
      page,
    }) => {
      await mockSignedIn(page, RATE_ALL);
      await serveRate(page, () => ({
        whole: { ...WHOLE, notListed: 2 },
        groups: [
          rateGroup(
            `office:${OFFICE_LINE}`,
            'Motor Fleet',
            'أسطول المركبات',
            { renewedSameInsurer: 4, lost: 1 },
            80,
            2,
          ),
          rateGroup(
            `std:${STD_LINE}`,
            'Medical',
            'الطبي',
            { renewedSameInsurer: 1, lost: 1 },
            50,
          ),
        ],
      }));
      await page.goto('/renewal-rate');
      const whole = page.getByTestId('renewal-rate-not-listed');
      await expect(whole).toHaveText(
        ar('m18wRateNotListedWhole', { العدد: '2' }),
      );
      await expectPlainArabic(whole);
      // Beside the figures: above the table that breaks them down.
      const note = await whole.boundingBox();
      const table = await page
        .locator('[data-pipeline-table="renewal-rate"]')
        .boundingBox();
      expect(note!.y).toBeLessThan(table!.y);

      const blocked = page.locator(`[data-rate-group="office:${OFFICE_LINE}"]`);
      await expect(blocked.locator('[data-rate-not-listed]')).toHaveText(
        ar('m18wRateNotListed', { العدد: '2' }),
      );
      // The figure is still the whole count, and still opens its list.
      await expect(
        figure(page, `office:${OFFICE_LINE}`, 'RENEWED_SAME_INSURER').locator(
          'a',
        ),
      ).toHaveText('4');
      // A row with none says nothing.
      const clear = page.locator(`[data-rate-group="std:${STD_LINE}"]`);
      await expect(clear).toContainText('الطبي');
      await expectAbsentWithin(clear, (c) =>
        c.locator('[data-rate-not-listed]'),
      );
      await expectNoSidewaysScroll(page, 'the rate, some not listed');
    });

    test('a rate that cannot be counted is said in words, never drawn as zero percent', async ({
      page,
    }) => {
      await mockSignedIn(page, RATE_ALL);
      await serveRate(page, () => ({
        whole: {
          counts: {
            renewedSameInsurer: 0,
            renewedOtherInsurer: 0,
            lost: 0,
            notWanted: 0,
            endedWithNoOutcome: 2,
          },
          ratePercent: null,
          notListed: 0,
        },
        groups: [
          rateGroup(
            `std:${STD_LINE}`,
            'Medical',
            'الطبي',
            { endedWithNoOutcome: 2 },
            null,
          ),
        ],
      }));
      await page.goto('/renewal-rate');
      const whole = page.getByTestId('renewal-rate-whole');
      await expect(whole).toContainText(ar('m18wRateNone'));
      await expect(whole).toContainText(ar('m18wRateNoneWhy'));
      await expect(whole).toHaveAttribute('data-rate-known', 'no');
      const main = page.locator('main');
      await expect(main).not.toContainText('0%');
      await expect(main).not.toContainText('%');
      await expect(
        page.locator(`[data-rate-group="std:${STD_LINE}"]`),
      ).toContainText(ar('m18wRateGroupNone'));
      // The two that ended with no outcome are still counted, and still open their cases.
      await expect(page.getByTestId('renewal-rate-whole-NONE')).toHaveAttribute(
        'data-rate-href',
        '/renewal-cases?view=ended&year=2026&outcome=NONE',
      );
      await expectNoSidewaysScroll(page, 'the rate, no rate');
    });

    test('the year is the office’s own and the four before it; another year is asked for and every link carries it', async ({
      page,
    }) => {
      await mockSignedIn(page, RATE_ALL);
      const asked = await serveRate(page);
      await page.goto('/renewal-rate');
      const year = page.getByTestId('renewal-rate-year');
      await expect(year).toHaveValue('2026');
      expect(
        await anchoredAttributes(
          year.locator('option'),
          'value',
          page.getByTestId('renewal-rate-whole'),
        ),
      ).toEqual(['2026', '2025', '2024', '2023', '2022']);

      await year.selectOption('2024');
      await page.waitForURL(/\/renewal-rate\?year=2024$/);
      await expect(page.getByTestId('renewal-rate-whole-LOST')).toHaveAttribute(
        'data-rate-href',
        '/renewal-cases?view=ended&year=2024&outcome=LOST',
      );
      expect(asked.at(-1)).toEqual({ by: 'line', year: '2024' });
      await expect(
        figure(page, `std:${STD_LINE}`, 'LOST').locator('a'),
      ).toHaveAttribute(
        'href',
        `/renewal-cases?view=ended&year=2024&outcome=LOST&insuranceLineId=${STD_LINE}`,
      );
      // The other view of the same year keeps the year.
      await page.getByRole('tab', { name: ar('m18wRateByInsurer') }).click();
      await expect
        .poll(() => asked.at(-1))
        .toEqual({ by: 'insurer', year: '2024' });
      await expect(year).toHaveValue('2024');
    });

    test('loading says so; a year in which nothing ended says what to do next; a failure offers to try again; a refusal names the act', async ({
      page,
    }) => {
      await mockSignedIn(page, RATE_ALL);
      const nothing = renewalRate({ year: 2026 });
      let answer: { status: number; json: unknown } | null = {
        status: 200,
        json: nothing,
      };
      const held = heldRoute((route) =>
        answer ? route.fulfill(answer) : route.abort(),
      );
      await page.route(`${RENEWAL_RATE_URL}**`, held.handler);
      await page.goto('/renewal-rate');
      const main = page.locator('main');
      await expect(
        main
          .locator('[role="status"]')
          .filter({ hasText: ar('commonLoading') }),
      ).toBeVisible();
      // No figure is drawn before one is read.
      await expectAbsentWithin(main, (m) =>
        m.getByTestId('renewal-rate-whole'),
      );
      await expectNoSidewaysScroll(page, 'the rate, loading');
      held.release();

      const empty = page.getByTestId('renewal-rate-empty');
      await expect(empty).toContainText(
        ar('m18wRateEmpty', { السنة: ltrIsolate('2026') }),
      );
      await expect(empty).toContainText(ar('m18wRateEmptyNext'));
      await expect(empty.locator('a')).toHaveAttribute(
        'href',
        '/renewal-cases',
      );
      await expect(page.getByTestId('renewal-rate-whole')).toContainText(
        ar('m18wRateNone'),
      );
      await expectNoSidewaysScroll(page, 'the rate, empty');

      answer = BROKEN;
      await page.reload();
      const error = page.getByTestId('renewal-rate-error');
      // A fault of the server's is the owner's one sentence for it (her no. 32, `refusalSentence`).
      await expect(error).toContainText(ar('authGenericError'));
      await expect(error).not.toContainText('Internal server error');
      // No figure is drawn from an answer that was not read.
      await expectAbsentWithin(main, (m) =>
        m.getByTestId('renewal-rate-whole'),
      );
      await expect(page.getByTestId('renewal-rate-retry')).toHaveText(
        ar('m18wRetry'),
      );
      // An api that could not be reached is said as that, with what to do about it.
      answer = null;
      await page.getByTestId('renewal-rate-retry').click();
      await expect(error).toContainText(ar('errNetwork'));
      // An answer that is not a rate is a read that failed, and no figure is drawn from it.
      answer = { status: 200, json: [] };
      await page.getByTestId('renewal-rate-retry').click();
      await expect(error).toContainText(ar('m18wRateLoadError'));
      answer = { status: 200, json: renewalRate({ year: 2026, whole: WHOLE }) };
      await page.getByTestId('renewal-rate-retry').click();
      await expect(page.getByTestId('renewal-rate-whole')).toContainText('67%');

      answer = FORBIDDEN;
      await page.reload();
      await expect(error).toContainText(
        ar('permissionRefusal', {
          act: ar('m18wRateRefusalAct'),
          code: 'renewal.rate.read',
          name: permissionNameAr('renewal.rate.read'),
        }),
      );
    });

    test('without the code the screen names it and asks the api nothing; with the rate alone the figures are read and none is a link, and the screen says which permission opens them', async ({
      page,
    }) => {
      await mockSignedIn(page, LIST_READ);
      const asked = await serveRate(page);
      await page.goto('/renewal-rate');
      await expect(page.getByTestId('renewal-rate-refused')).toHaveText(
        ar('permissionRefusal', {
          act: ar('m18wRateRefusalAct'),
          code: 'renewal.rate.read',
          name: permissionNameAr('renewal.rate.read'),
        }),
      );
      expect(asked).toEqual([]);

      await mockSignedIn(page, ['renewal.rate.read']);
      await page.reload();
      await expect(page.getByTestId('renewal-rate-whole')).toContainText('67%');
      await expect(page.getByTestId('renewal-rate-read-only')).toHaveText(
        ar('m18wRateReadOnly', {
          الصلاحية: permissionNameAr('renewal.read'),
        }),
      );
      const body = page.getByTestId('renewal-rate-body');
      await expect(
        figure(page, `office:${OFFICE_LINE}`, 'RENEWED_SAME_INSURER'),
      ).toHaveText('4');
      await expectAbsentWithin(body, (b) => b.locator('a'));
      await expect(page.getByTestId('renewal-rate-whole-LOST')).toHaveAttribute(
        'data-rate-href',
        '',
      );
      await expectAbsentWithin(page.locator('[data-dash-kpis]'), (k) =>
        k.locator('button'),
      );
    });
  });

  // ── /settings/renewal ───────────────────────────────────────────────────────────────────────

  test.describe(`module 18 — the office’s renewal window at ${width}`, () => {
    test.use({ viewport: { width, height: width === 390 ? 844 : 900 } });

    const MOTOR_LINE: RenewalSettings['lines'][number] = {
      insuranceLineId: 'line-motor',
      nameAr: 'المركبات',
      name: 'Motor',
      daysBeforeEnd: 120,
      setByName: 'لينا حداد',
      setAt: '2026-12-20T08:30:00.000Z',
    };
    const WITH_MOTOR = renewalSettings({
      lines: [MOTOR_LINE],
      otherLines: [
        { insuranceLineId: 'line-medical', nameAr: 'الطبي', name: 'Medical' },
      ],
    });

    test('the office’s own figure is read-only and says where it is changed; with no row the screen says nothing opens; the law’s dates are said not to move', async ({
      page,
    }) => {
      await mockSignedIn(page, WINDOW_ALL);
      let settings = renewalSettings();
      const held = heldRoute((route) =>
        route.fulfill({ status: 200, json: settings }),
      );
      await page.route(RENEWAL_SETTINGS_URL, held.handler);
      await page.goto('/settings/renewal');
      const main = page.locator('main');
      await expect(
        page.getByRole('heading', { name: ar('navRenewalWindow') }),
      ).toBeVisible();
      await expect(
        main
          .locator('[role="status"]')
          .filter({ hasText: ar('commonLoading') }),
      ).toBeVisible();
      await expectAbsentWithin(main, (m) =>
        m.getByTestId('renewal-window-office'),
      );
      held.release();

      const office = page.getByTestId('renewal-window-office');
      await expect(page.getByTestId('renewal-window-office-days')).toHaveText(
        ar('m18wWinOfficeDays', { الأيام: '90' }),
      );
      // Read-only: the card has no box and no button, only the way to where it is changed.
      await expectAbsentWithin(office, (o) =>
        o.locator('button, input, select, textarea'),
      );
      await expect(
        page.getByTestId('renewal-window-durations-link'),
      ).toHaveAttribute('href', '/sla-policies');
      await expect(page.getByTestId('renewal-window-law-note')).toHaveText(
        ar('m18wWinLawNote'),
      );
      const empty = page.getByTestId('renewal-window-lines-empty');
      await expect(empty).toContainText(ar('m18wWinLinesEmpty'));
      await expect(empty).toContainText(ar('m18wWinLinesEmptyNext'));
      await expectNoSidewaysScroll(page, 'the window, no line of its own');

      settings = renewalSettings({ officeWideDays: null });
      await page.reload();
      await expect(
        page.getByTestId('renewal-window-office-none'),
      ).toContainText(ar('m18wWinOfficeNone'));
      await expectAbsentWithin(office, (o) =>
        o.getByTestId('renewal-window-office-days'),
      );
    });

    test('a line is given its own period, changed and removed — and the table shows what the api answered, not what was typed', async ({
      page,
    }) => {
      await mockSignedIn(page, WINDOW_ALL);
      const writes: { method: string; path: string; body: unknown }[] = [];
      await page.route(RENEWAL_SETTINGS_URL, (route) =>
        route.fulfill({ status: 200, json: renewalSettings() }),
      );
      let afterPut = WITH_MOTOR;
      await page.route(`${RENEWAL_SETTINGS_URL}/lines/**`, (route) => {
        const request = route.request();
        writes.push({
          method: request.method(),
          path: new URL(request.url()).pathname,
          body: request.postDataJSON() as unknown,
        });
        return route.fulfill({
          status: 200,
          json: request.method() === 'DELETE' ? renewalSettings() : afterPut,
        });
      });
      await page.goto('/settings/renewal');
      await page.getByTestId('renewal-window-new').click();
      const panel = page.getByTestId('renewal-window-panel');
      await expect(panel).toBeVisible();
      await expectNoSidewaysScroll(page, 'the window, the new panel');

      // Empty: each box is asked for and nothing is sent.
      await panel.getByTestId('renewal-window-save').click();
      await expect(panel.getByTestId('renewal-window-days')).toHaveAttribute(
        'aria-invalid',
        'true',
      );
      expect(writes).toEqual([]);

      // The lines offered are the ones with no period of their own, by their Arabic names.
      await panel.getByTestId('renewal-window-line').selectOption('line-motor');
      // Outside 1–365 on either side is refused before anything is sent.
      for (const outside of ['0', '366']) {
        await panel.getByTestId('renewal-window-days').fill(outside);
        await panel.getByTestId('renewal-window-save').click();
        await expect(panel.getByTestId('renewal-window-days')).toHaveAttribute(
          'aria-invalid',
          'true',
        );
        await expectPlainArabic(panel.locator('[data-field-error]').first());
      }
      expect(writes).toEqual([]);

      await panel.getByTestId('renewal-window-days').fill('120');
      await panel.getByTestId('renewal-window-save').click();
      await expect(panel).toBeHidden();
      expect(writes).toEqual([
        {
          method: 'PUT',
          path: '/renewal-settings/lines/line-motor',
          body: { daysBeforeEnd: 120 },
        },
      ]);
      await expect(page.getByTestId('renewal-window-message')).toHaveText(
        ar('m18wWinSaved'),
      );
      const row = page.locator('[data-window-line="line-motor"]');
      await expect(row).toContainText('المركبات');
      await expect(row).not.toContainText('Motor');
      await expect(row.locator('[data-window-days]')).toHaveText('120');
      await expect(row).toContainText('لينا حداد');
      await expectNoSidewaysScroll(page, 'the window, one line');

      // Changing it: the panel opens with the figure, and the line is said, not chosen again.
      await page.getByTestId('renewal-window-edit-line-motor').click();
      await expect(panel.getByTestId('renewal-window-days')).toHaveValue('120');
      await expect(
        panel.getByTestId('renewal-window-panel-line'),
      ).toContainText('المركبات');
      await expectAbsentWithin(panel, (p) =>
        p.getByTestId('renewal-window-line'),
      );
      // A colleague saved 45 a moment later: the later answer wins, and the table says 45.
      afterPut = {
        ...WITH_MOTOR,
        lines: [{ ...MOTOR_LINE, daysBeforeEnd: 45 }],
      };
      await panel.getByTestId('renewal-window-days').fill('100');
      await panel.getByTestId('renewal-window-save').click();
      await expect(panel).toBeHidden();
      expect(writes.at(-1)).toEqual({
        method: 'PUT',
        path: '/renewal-settings/lines/line-motor',
        body: { daysBeforeEnd: 100 },
      });
      await expect(row.locator('[data-window-days]')).toHaveText('45');

      // Removing it asks first, then the line follows the office's period again.
      await page
        .getByTestId('renewal-window-remove-line-motor-trigger')
        .click();
      const confirm = page.getByTestId('renewal-window-remove-line-motor');
      await expect(confirm).toContainText(
        ar('m18wWinRemoveBody', { الفرع: 'المركبات' }),
      );
      await confirm.locator('[data-confirm="true"]').click();
      await expect(page.getByTestId('renewal-window-message')).toHaveText(
        ar('m18wWinRemoved'),
      );
      expect(writes.at(-1)).toMatchObject({
        method: 'DELETE',
        path: '/renewal-settings/lines/line-motor',
      });
      await expect(
        page.getByTestId('renewal-window-lines-empty'),
      ).toBeVisible();
    });

    test('a refused save says which refusal inside the panel and keeps what was typed; a refused removal says it on the page', async ({
      page,
    }) => {
      await mockSignedIn(page, WINDOW_ALL);
      await page.route(RENEWAL_SETTINGS_URL, (route) =>
        route.fulfill({ status: 200, json: WITH_MOTOR }),
      );
      await page.route(`${RENEWAL_SETTINGS_URL}/lines/**`, (route) =>
        route.fulfill(FORBIDDEN),
      );
      await page.goto('/settings/renewal');
      await page.getByTestId('renewal-window-edit-line-motor').click();
      const panel = page.getByTestId('renewal-window-panel');
      await panel.getByTestId('renewal-window-days').fill('200');
      await panel.getByTestId('renewal-window-save').click();
      const refusal = panel.locator('[data-side-panel-error]');
      await expect(refusal).toHaveText(ar('drPermissionIsNotHeld'));
      await expect(refusal).not.toContainText('Forbidden resource');
      await expect(panel.getByTestId('renewal-window-days')).toHaveValue('200');
      await expectNoSidewaysScroll(page, 'the window, a refused save');

      await panel.locator('[data-side-panel-close]').click();
      await expect(panel).toBeHidden();
      await page
        .getByTestId('renewal-window-remove-line-motor-trigger')
        .click();
      await page
        .getByTestId('renewal-window-remove-line-motor')
        .locator('[data-confirm="true"]')
        .click();
      await expect(page.getByTestId('renewal-window-act-error')).toHaveText(
        ar('drPermissionIsNotHeld'),
      );
      // Nothing was removed: the line is still there with its figure.
      await expect(
        page.locator('[data-window-line="line-motor"] [data-window-days]'),
      ).toHaveText('120');
    });

    test('a reader of renewals sees the figures and is offered no act; with neither code the screen names them and asks nothing; a failure offers to try again', async ({
      page,
    }) => {
      const codes = ['renewal.window.manage', 'renewal.read'];
      await mockSignedIn(page, LIST_READ);
      let answer: { status: number; json: unknown } | null = {
        status: 200,
        json: WITH_MOTOR,
      };
      let asked = 0;
      await page.route(RENEWAL_SETTINGS_URL, (route) => {
        asked += 1;
        return answer ? route.fulfill(answer) : route.abort();
      });
      await page.goto('/settings/renewal');
      const main = page.locator('main');
      await expect(
        page.locator('[data-window-line="line-motor"] [data-window-days]'),
      ).toHaveText('120');
      await expectAbsentWithin(main, (m) => m.locator('button'));
      // He may not open the durations table either: no link to it.
      await expectAbsentWithin(main, (m) =>
        m.getByTestId('renewal-window-durations-link'),
      );

      answer = { status: 200, json: renewalSettings() };
      await page.reload();
      await expect(
        page.getByTestId('renewal-window-lines-empty'),
      ).toContainText(
        ar('m18wWinLinesEmptyReader', {
          الصلاحية: permissionNameAr('renewal.window.manage'),
        }),
      );

      answer = BROKEN;
      await page.reload();
      const error = page.getByTestId('renewal-window-error');
      // A fault of the server's is the owner's one sentence for it (her no. 32, `refusalSentence`).
      await expect(error).toContainText(ar('authGenericError'));
      await expect(error).not.toContainText('Internal server error');
      // An api that could not be reached is said as that, with what to do about it.
      answer = null;
      await page.getByTestId('renewal-window-retry').click();
      await expect(error).toContainText(ar('errNetwork'));
      // An answer that is not the settings is a read that failed.
      answer = { status: 200, json: [] };
      await page.getByTestId('renewal-window-retry').click();
      await expect(error).toContainText(ar('m18wWinLoadError'));
      answer = FORBIDDEN;
      await page.getByTestId('renewal-window-retry').click();
      await expect(error).toContainText(
        refusalAnyOf('m18wWinRefusalAct', codes),
      );

      await mockSignedIn(page, ['policy.read']);
      const before = asked;
      await page.reload();
      await expect(page.getByTestId('renewal-window-refused')).toHaveText(
        refusalAnyOf('m18wWinRefusalAct', codes),
      );
      expect(asked).toBe(before);
      await expectNoSidewaysScroll(page, 'the window, refused');
    });
  });

  // ── /regulator-returns — the faults the renewal records offer ───────────────────────────────

  test.describe(`module 18 — violations «من التجديدات» at ${width}`, () => {
    test.use({ viewport: { width, height: width === 390 ? 844 : 900 } });

    const VIOLATIONS = `${API}/insurer-violations**`;
    const LATE: RenewalNoticeFault = {
      renewalCaseId: 'ren-1',
      policyId: 'pol-1',
      policyNumber: 'POL-2026-0451',
      insurerId: 'ins-1',
      insurerName: 'Jordan First Insurance',
      insurerNameAr: 'شركة الأردن الأولى للتأمين',
      kind: 'LATE_RENEWAL_NOTICE',
      contractEndsOn: '2026-12-20',
      noticeReceivedOn: '2026-12-01',
      noticeDaysBeforeEnd: 19,
    };
    const NEVER: RenewalNoticeFault = {
      renewalCaseId: 'ren-2',
      policyId: 'pol-2',
      policyNumber: null,
      insurerId: 'ins-2',
      insurerName: 'Petra Insurance',
      insurerNameAr: 'شركة البتراء للتأمين',
      kind: 'NO_RENEWAL_NOTICE',
      contractEndsOn: '2026-11-30',
      noticeReceivedOn: null,
      noticeDaysBeforeEnd: null,
    };
    const register = (fromRenewals: RenewalNoticeFault[]) => ({
      today: '2026-12-29',
      noticeFigure: {
        code: 'RENEWAL_NOTICE_DAYS',
        nameAr: 'أيام إشعار التجديد قبل انتهاء العقد',
        value: 45,
        article: 'المادة 19/أ/6',
        instrument: null,
      },
      fromRenewals,
      violations: [],
      unreported: 0,
    });
    const field = (body: string, name: string) =>
      new RegExp(`name="${name}"\\r\\n\\r\\n([^\\r]*)`).exec(body)?.[1] ?? null;

    test('a late notice and one that never came are listed with no customer on them; «سجّل مخالفة» opens the panel already naming the insurer and the policy; nothing is recorded until it is saved; a second one for the policy is refused by name', async ({
      page,
    }) => {
      await mockSignedIn(page, ['insurer-violation.manage']);
      const posts: string[] = [];
      let insurersAsked = 0;
      await page.route(VIOLATIONS, async (route) => {
        const request = route.request();
        if (new URL(request.url()).pathname.endsWith('/insurers')) {
          insurersAsked += 1;
          await route.fulfill({ status: 200, json: [] });
          return;
        }
        if (request.method() === 'POST') {
          posts.push(request.postDataBuffer()?.toString('utf8') ?? '');
          await route.fulfill(
            posts.length === 1
              ? {
                  status: 409,
                  json: {
                    statusCode: 409,
                    code: 'INSURER_VIOLATION_ALREADY_RECORDED_FOR_POLICY',
                    message: 'English from the server',
                  },
                }
              : { status: 201, json: register([NEVER]) },
          );
          return;
        }
        await route.fulfill({ status: 200, json: register([LATE, NEVER]) });
      });
      await page.goto('/regulator-returns?tab=violations');

      const offered = page.getByTestId('rr-renewal-faults');
      await expect(
        offered.getByRole('heading', { name: ar('m18wViolHeading') }),
      ).toBeVisible();
      await expect(offered).toContainText(ar('m18wViolIntro'));
      const late = offered.locator('[data-renewal-fault="pol-1"]');
      await expect(late).toContainText('شركة الأردن الأولى للتأمين');
      await expect(late).toContainText('POL-2026-0451');
      await expect(late).toContainText(
        ar('m12cContractEnds', { التاريخ: day('2026-12-20') }),
      );
      // Forty-five days are asked for and it came nineteen before the end: twenty-six late.
      await expect(late.locator('[data-renewal-fault-line]')).toHaveText(
        ar('m18wViolLate', { الأيام: '26 يوماً' }),
      );
      const never = offered.locator('[data-renewal-fault="pol-2"]');
      await expect(never.locator('[data-renewal-fault-line]')).toHaveText(
        ar('m18wViolNever'),
      );
      await expect(never).toContainText(ar('m18wNoPolicyNumber'));
      // Offered, not recorded: the register itself is still empty.
      await expect(page.getByTestId('rr-violations-empty')).toBeVisible();
      expect(posts).toEqual([]);
      await expectNoSidewaysScroll(page, 'violations, from renewals');

      await page.getByTestId('rr-renewal-fault-record-pol-1').click();
      const panel = page.getByTestId('rr-violation-panel');
      const from = panel.getByTestId('rr-violation-from-renewal');
      await expect(from).toContainText('شركة الأردن الأولى للتأمين');
      await expect(from).toContainText('POL-2026-0451');
      await expect(from.locator('[data-violation-kind]')).toHaveText(
        ar('m12cKindLateNotice'),
      );
      await expect(from).toContainText(ar('m18wViolFromRenewal'));
      // The insurer, the kind and the two dates are said, not asked for again.
      await expectAbsentWithin(panel, (p) => p.getByTestId('rr-field-insurer'));
      await expectAbsentWithin(panel, (p) => p.getByTestId('rr-field-kind'));
      await expectAbsentWithin(panel, (p) =>
        p.getByTestId('rr-field-contractEndsOn'),
      );
      expect(insurersAsked).toBe(0);
      expect(posts, 'opening the panel recorded something').toEqual([]);
      await expectNoSidewaysScroll(page, 'violations, the pre-filled panel');

      const EVENT = 'وصل إشعار التجديد قبل انتهاء الوثيقة بتسعة عشر يوماً فقط.';
      await panel.getByTestId('rr-field-event').fill(EVENT);
      await panel.getByTestId('rr-field-knownOn').fill('2026-06-21');
      await panel.getByTestId('rr-violation-save').click();
      // The database refuses a second violation for one policy, and the screen says which.
      const refusal = panel.locator('[data-side-panel-error]');
      await expect(refusal).toHaveText(
        ar('drInsurerViolationAlreadyRecordedForPolicy'),
      );
      await expect(refusal).not.toContainText('English from the server');
      await expect(panel.getByTestId('rr-field-event')).toHaveValue(EVENT);

      await panel.getByTestId('rr-violation-save').click();
      await expect(panel).toBeHidden();
      expect(posts).toHaveLength(2);
      expect(field(posts[1], 'insurerId')).toBe('ins-1');
      expect(field(posts[1], 'kind')).toBe('LATE_RENEWAL_NOTICE');
      expect(field(posts[1], 'policyId')).toBe('pol-1');
      expect(field(posts[1], 'contractEndsOn')).toBe('2026-12-20');
      expect(field(posts[1], 'noticeReceivedOn')).toBe('2026-12-01');
      expect(field(posts[1], 'knownOn')).toBe('2026-06-21');
      // The api no longer offers the policy a violation was recorded for.
      await expect(never).toBeVisible();
      await expectAbsentWithin(offered, (o) =>
        o.locator('[data-renewal-fault="pol-1"]'),
      );
    });

    test('a notice that never came is recorded with no day it arrived; a reader sees what is offered and no act; with nothing offered the list is absent', async ({
      page,
    }) => {
      await mockSignedIn(page, ['insurer-violation.manage']);
      const posts: string[] = [];
      let offeredRows: RenewalNoticeFault[] = [NEVER];
      await page.route(VIOLATIONS, async (route) => {
        const request = route.request();
        if (request.method() === 'POST') {
          posts.push(request.postDataBuffer()?.toString('utf8') ?? '');
          await route.fulfill({ status: 201, json: register([]) });
          return;
        }
        await route.fulfill({ status: 200, json: register(offeredRows) });
      });
      await page.goto('/regulator-returns?tab=violations');
      await page.getByTestId('rr-renewal-fault-record-pol-2').click();
      const panel = page.getByTestId('rr-violation-panel');
      await expect(
        panel
          .getByTestId('rr-violation-from-renewal')
          .locator('[data-violation-kind]'),
      ).toHaveText(ar('m18wViolKindNoNotice'));
      await panel
        .getByTestId('rr-field-event')
        .fill('لم يصل من الشركة أي إشعار بتجديد هذه الوثيقة.');
      await panel.getByTestId('rr-field-knownOn').fill('2026-06-20');
      await panel.getByTestId('rr-violation-save').click();
      await expect(panel).toBeHidden();
      expect(field(posts[0], 'kind')).toBe('NO_RENEWAL_NOTICE');
      expect(field(posts[0], 'policyId')).toBe('pol-2');
      expect(field(posts[0], 'contractEndsOn')).toBe('2026-11-30');
      expect(field(posts[0], 'noticeReceivedOn')).toBeNull();
      // Nothing is offered any more: the list is not left standing empty.
      const tab = page.getByTestId('rr-violations');
      await expectAbsentWithin(tab, (t) => t.getByTestId('rr-renewal-faults'));

      offeredRows = [LATE];
      await mockSignedIn(page, ['insurer-violation.read']);
      await page.reload();
      const offered = page.getByTestId('rr-renewal-faults');
      await expect(
        offered.locator('[data-renewal-fault="pol-1"]'),
      ).toBeVisible();
      await expectAbsentWithin(offered, (o) => o.locator('button'));
    });

    test('a link from one renewal shows that policy’s fault or its recorded violation alone, says so with «اعرض الكل», and says plainly when there is none', async ({
      page,
    }) => {
      const RECORDED = {
        id: 'vio-3',
        insurerId: 'ins-1',
        insurerName: 'Jordan First Insurance',
        insurerNameAr: 'شركة الأردن الأولى للتأمين',
        kind: 'LATE_RENEWAL_NOTICE',
        policyId: 'pol-3',
        event: 'وصل إشعار التجديد متأخراً.',
        contractEndsOn: '2026-12-20',
        noticeReceivedOn: '2026-12-01',
        noticeDaysBeforeEnd: 19,
        knownOn: '2026-12-02',
        reportedOn: null,
        daysKnownUnreported: 27,
        hasPaper: false,
        recordedByName: 'سامر العبادي',
        recordedAt: '2026-12-02T09:00:00.000Z',
        reportRecordedByName: null,
      };
      await mockSignedIn(page, ['insurer-violation.read']);
      await page.route(VIOLATIONS, (route) =>
        route.fulfill({
          json: {
            ...register([LATE, NEVER]),
            violations: [RECORDED],
            unreported: 1,
          },
        }),
      );
      const tab = page.getByTestId('rr-violations');
      const only = tab.getByTestId('rr-violations-one-policy');
      const fault = tab.locator('[data-renewal-fault]');
      const recorded = tab.locator('[data-violation]');

      // The fault its renewal offers, and no other policy's.
      await page.goto('/regulator-returns?tab=violations&policy=pol-1');
      await expect(only).toContainText(ar('m18wViolOnePolicy'));
      await expect(fault).toHaveCount(1);
      await expect(fault).toContainText('POL-2026-0451');
      await expect(recorded).toHaveCount(0);
      await expect(only).not.toContainText(ar('m18wViolOnePolicyNone'));
      await expectNoSidewaysScroll(page, 'violations, one policy');

      // One already recorded is shown as the violation it is.
      await page.goto('/regulator-returns?tab=violations&policy=pol-3');
      await expect(recorded).toHaveCount(1);
      await expect(recorded).toContainText(RECORDED.event);
      await expect(fault).toHaveCount(0);

      // Neither: said in words, never an empty screen.
      await page.goto('/regulator-returns?tab=violations&policy=pol-9');
      await expect(only).toContainText(ar('m18wViolOnePolicyNone'));
      await expect(fault).toHaveCount(0);
      await expect(recorded).toHaveCount(0);
      await only.getByRole('button', { name: ar('m18wViolShowAll') }).click();
      await expect(only).toHaveCount(0);
      await expect(fault).toHaveCount(2);
      await expect(recorded).toHaveCount(1);
      await expect(page).toHaveURL(/\/regulator-returns\?tab=violations$/);
    });
  });
}
