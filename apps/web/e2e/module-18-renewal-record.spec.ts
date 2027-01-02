import { expect, test, type Locator, type Page } from '@playwright/test';

import { permissionNameAr } from '../lib/admin/permission-names';
import { ltrIsolate } from '../lib/i18n/bidi';
import { formatDate, formatDateTime, formatMoney } from '../lib/i18n/format';
import { translatePlural } from '../lib/i18n/plurals';
import { translate, type TranslationKey } from '../lib/i18n/translations';
import { permissionsForRoles } from './fixtures/role-permissions';
import {
  anchoredCount,
  anchoredTexts,
  expectAbsentWithin,
  shellPiecesOutsideWindow,
} from './support/anchored';
import { openDropdown } from './support/pick';
import { choosePaper, mockPapers, STORED_PAPER_ID } from './support/paper';
import { mockSignedIn } from './support/signed-in';

/*
 * MODULE 18 — ONE RENEWAL'S RECORD (`/renewal-cases/[id]`) AND THE POLICY PAGE'S END NOTICES.
 *
 * Every answer here is a fixture: what the api sends is written the way `renewal.service.ts`
 * sends it (read off the service and `module-18-renewal.e2e-spec.ts`), and what the screen is
 * expected to say is SLICED from the dictionary, never retyped.
 *
 * Three readers: one who holds all three renewal codes (the sales role of the seed), one who
 * holds `renewal.notice.record` alone, and one who holds neither.
 */

const API = 'http://localhost:4000';
const RECORD_URL = `${API}/renewal-cases/ren-1`;
const WIDTHS = [1440, 390] as const;

const ar = (key: TranslationKey, params?: Record<string, string | number>) =>
  translate('AR', key, params);
const days = (n: number) => translatePlural('AR', 'm7PeriodDays', n);
const workingDays = (n: number) =>
  translatePlural('AR', 'm7PeriodWorkingDays', n);
const day = (iso: string) => formatDate(iso, 'AR');
const moment = (iso: string) => formatDateTime(iso, 'AR');
const money = (amount: string) => formatMoney(amount, 'AR');

/** A day `offset` days from today, as a date box takes it. */
const isoDay = (offset: number): string => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/** The sales role of the seed: `renewal.read`, `.notice.record` and `.manage`, and the files beside them. */
const ALL = permissionsForRoles(['SALES_RELATIONSHIP_OFFICER']);
const NOTICES_ONLY = ['renewal.notice.record'];
const NEITHER = permissionsForRoles(['CLAIMS_OFFICER']);

const ARTICLE_15 = 'المادة ١٥/ن';
const ARTICLE_19 = 'المادة ١٩/أ/٦';
const ARTICLE_29 = 'المادة ٢٩/ج';
// As the legal-values seed sends them today.
const INSTRUCTIONS = 'CBJ Instructions No. 9 of 2026';
const CONTRACTS_LAW = 'قانون عقود التأمين رقم (11) لسنة 2026';

type Json = Record<string, unknown>;

const TERMS_IN_FORCE = [
  { kind: 'PREMIUM', word: null, old: '1000.000', offered: null },
  { kind: 'SUM_INSURED', word: 'المباني', old: '900000.000', offered: null },
  { kind: 'LIMIT', word: 'لكل حادث', old: '80000.000', offered: null },
  { kind: 'PERIL', word: 'الحريق', old: 'الحريق', offered: null },
  { kind: 'PERIL', word: 'السرقة', old: 'السرقة', offered: null },
  { kind: 'EXTENSION', word: 'الزلازل', old: 'الزلازل', offered: null },
  { kind: 'DEDUCTIBLE', word: null, old: '250.000', offered: null },
  { kind: 'EXCLUSIONS', word: null, old: 'أعمال الشغب', offered: null },
].map((row) => ({ ...row, change: 'UNKNOWN' }));

/** The terms after a notice that lowered a limit and dropped a peril. */
const TERMS_OFFERED = [
  {
    kind: 'PREMIUM',
    word: null,
    old: '1000.000',
    offered: '1100.000',
    change: 'WORSE',
  },
  {
    kind: 'SUM_INSURED',
    word: 'المباني',
    old: '900000.000',
    offered: '900000.000',
    change: 'SAME',
  },
  {
    kind: 'LIMIT',
    word: 'لكل حادث',
    old: '80000.000',
    offered: '60000.000',
    change: 'WORSE',
  },
  {
    kind: 'PERIL',
    word: 'الحريق',
    old: 'الحريق',
    offered: 'الحريق',
    change: 'SAME',
  },
  {
    kind: 'PERIL',
    word: 'السرقة',
    old: 'السرقة',
    offered: null,
    change: 'WORSE',
  },
  {
    kind: 'EXTENSION',
    word: 'الزلازل',
    old: 'الزلازل',
    offered: 'الزلازل',
    change: 'SAME',
  },
  {
    kind: 'DEDUCTIBLE',
    word: null,
    old: '250.000',
    offered: '200.000',
    change: 'BETTER',
  },
  {
    kind: 'EXCLUSIONS',
    word: null,
    old: 'أعمال الشغب',
    offered: 'أعمال الشغب والاضطرابات',
    change: 'CHANGED',
  },
];

const REQUEST = {
  state: 'NO_REQUEST',
  article: ARTICLE_29,
  instrument: CONTRACTS_LAW,
  lastDayToRequest: '2027-05-31',
  lastDayToRefuse: null,
  requestedOn: null,
  reachedInsurerOn: null,
  answer: null,
  answeredOn: null,
  agreedOtherwise: false,
  lateRefusalOn: null,
  lawAppliesFrom: null,
};

/** The policy's own line: two of the perils and one sum are not on the policy. */
const LINE_TERMS = {
  family: 'PROPERTY',
  sumInsuredKinds: [
    { code: 'BUILDINGS', nameAr: 'المباني', nameEn: 'Buildings' },
    { code: 'STOCK', nameAr: 'البضائع', nameEn: 'Stock' },
  ],
  namedPerils: [
    { code: 'FIRE', nameAr: 'الحريق', nameEn: 'Fire' },
    { code: 'THEFT', nameAr: 'السرقة', nameEn: 'Theft' },
    { code: 'FLOOD', nameAr: 'الفيضان', nameEn: 'Flood' },
  ],
  extensions: [
    { code: 'EARTHQUAKE', nameAr: 'الزلازل', nameEn: 'Earthquake' },
    { code: 'DEBRIS', nameAr: 'إزالة الأنقاض', nameEn: 'Debris removal' },
  ],
};

/** One open renewal, forty days before its policy ends, as `GET /renewal-cases/:id` answers. */
const record = (over: Json = {}): Json => ({
  id: 'ren-1',
  policyId: 'pol-1',
  customerId: 'cust-1',
  customerLegalName: 'شركة ناصر للتجارة',
  customerNumber: 1042,
  policyNumber: 'POL-2026-0451',
  insuranceLine: 'Property All Risks',
  insuranceLineAr: 'الممتلكات',
  insurerId: 'ins-1',
  insurerName: 'Jordan Insurance',
  insurerNameAr: 'وادي رم للتأمين',
  policyStatus: 'ACTIVE',
  inceptionDate: '2026-07-01',
  expiryDate: '2027-06-30',
  status: 'IN_PROGRESS',
  leadTimeDays: 90,
  triggeredAt: '2027-04-01T06:00:00.000Z',
  riskChangedSinceLastRenewal: false,
  insurerTermsWorsened: false,
  retentionEscalatedAt: null,
  open: true,
  requiresRemarketing: false,
  lossRatio: null,
  responsibleUserId: 'user-2',
  responsibleName: 'رنا الخطيب',
  opportunityId: 'opp-9',
  opportunityStatus: 'NEEDS_CONFIRMED',
  daysToEnd: 40,
  workingDaysToEnd: 28,
  lawDates: {
    customerNotice: {
      lastDay: '2027-05-30',
      figure: 1,
      article: ARTICLE_15,
      instrument: INSTRUCTIONS,
    },
    insurerNotice: {
      lastDay: '2027-05-16',
      figure: 45,
      article: ARTICLE_19,
      instrument: INSTRUCTIONS,
    },
  },
  endDateTold: null,
  insurerNotice: {
    state: 'NOT_YET_DUE',
    receivedOn: null,
    daysLate: null,
    wishesToRenew: null,
  },
  customerIntent: {
    state: 'NOTHING_TO_TELL',
    toldOn: null,
    channel: null,
    daysLeft: null,
    insurerNoticeCameAfterLastDay: false,
  },
  request: REQUEST,
  remarketingReasons: [],
  quotationsRequested: false,
  insurersAsked: 0,
  newPolicy: null,
  nextStep: 'TELL_END_DATE',
  outcome: null,
  outcomeReason: null,
  outcomeAt: null,
  outcomeByName: null,
  renewedPolicy: null,
  terms: TERMS_IN_FORCE,
  termsAsOf: '2027-06-30',
  oldDeductibleAsAtPlacement: true,
  worseKinds: [],
  insurerNotices: [],
  endNotices: [],
  statements: [],
  coverageTerms: LINE_TERMS,
  chain: {
    consecutiveYears: 2,
    stoppedBy: 'ANOTHER_INSURER',
    exemptRenewalsInARow: 0,
    groupMedicalYearsLeft: null,
    maxYears: null,
    article: null,
  },
  outcomeNote: null,
  notRemarketedReason: null,
  minInsurers: 3,
  ...over,
});

const INSURER_NOTICE_ROW = {
  id: 'notice-1',
  receivedOn: '2027-05-10',
  wishesToRenew: true,
  premium: '1100.000',
  hasPaper: true,
  recordedByName: 'سامر العبادي',
  recordedAt: '2027-05-10T09:30:00.000Z',
};

/** The same renewal after the insurer's notice arrived with worse terms. */
const withOffer = (over: Json = {}): Json =>
  record({
    terms: TERMS_OFFERED,
    worseKinds: ['PREMIUM', 'LIMIT', 'PERIL'],
    insurerTermsWorsened: true,
    requiresRemarketing: true,
    remarketingReasons: ['TERMS_WORSENED'],
    insurersAsked: 1,
    insurerNotices: [INSURER_NOTICE_ROW],
    statements: [
      {
        id: 'st-1',
        kind: 'TERMS_WORSENED',
        act: 'STATED',
        reason: null,
        raisedByNotice: true,
        raisedByCompany: false,
        byName: 'سامر العبادي',
        at: '2027-05-10T09:30:00.000Z',
      },
    ],
    insurerNotice: {
      state: 'ON_TIME',
      receivedOn: '2027-05-10',
      daysLate: null,
      wishesToRenew: true,
    },
    customerIntent: {
      state: 'DUE',
      toldOn: null,
      channel: null,
      daysLeft: 9,
      insurerNoticeCameAfterLastDay: false,
    },
    nextStep: 'TELL_CUSTOMER_OF_INTENT',
    ...over,
  });

/** «The risk changed», as somebody recorded it. */
const STATED = {
  id: 'st-2',
  kind: 'RISK_CHANGED',
  act: 'STATED',
  reason: null,
  raisedByNotice: false,
  raisedByCompany: false,
  byName: 'رنا الخطيب',
  at: '2027-05-12T08:00:00.000Z',
};

const refusal = (
  status: number,
  code: string,
  params?: Record<string, string | number>,
) => ({
  status,
  json: {
    statusCode: status,
    code,
    message: 'An English sentence no reader of this screen is shown.',
    ...(params ? { params } : {}),
  },
});

interface Sent {
  method: string;
  path: string;
  body: Json | null;
}

/**
 * The renewal's routes. `answers` is asked first for every WRITE (and may refuse it); a write it
 * does not answer is accepted and answers the record `next` builds from what was sent.
 */
async function serve(
  page: Page,
  first: Json,
  options: {
    next?: (sent: Sent, current: Json) => Json;
    answers?: (sent: Sent) => { status: number; json: unknown } | undefined;
  } = {},
): Promise<{ sent: Sent[]; reads: () => number; set: (r: Json) => void }> {
  let current = first;
  let reads = 0;
  const sent: Sent[] = [];
  await page.route(`${RECORD_URL}**`, (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() === 'GET') {
      reads += 1;
      return route.fulfill({ json: current });
    }
    const write: Sent = {
      method: request.method(),
      path,
      body: request.postDataJSON() as Json | null,
    };
    sent.push(write);
    const refused = options.answers?.(write);
    if (refused) return route.fulfill(refused);
    current = options.next?.(write, current) ?? current;
    return route.fulfill({ json: current });
  });
  return {
    sent,
    reads: () => reads,
    set: (r) => {
      current = r;
    },
  };
}

async function open(page: Page, permissions: readonly string[]) {
  await mockSignedIn(page, permissions);
  await page.goto('/renewal-cases/ren-1');
}

const head = (page: Page) => page.locator('[data-record-head]');
const tab = (page: Page, key: string) =>
  page.locator(`[data-record-tabs] [data-tab="${key}"]`);
const panelRefusal = (panel: Locator) =>
  panel.locator('[role="alert"]:not([data-field-error])');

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
  expect(
    await shellPiecesOutsideWindow(page),
    `${what}: a piece of the shell is outside the window`,
  ).toEqual([]);
}

/** No stored token of the wire is drawn where a word belongs. */
async function expectNoStoredTokens(scope: Locator) {
  const text = await scope.innerText();
  expect(text, 'a stored token reached the reader').not.toMatch(
    /\b[A-Z]{3,}(?:_[A-Z]+)+\b|\b(?:IN_PROGRESS|LOST|WORSE|PHONE|PERIL|RENEWED)\b/,
  );
}

// ───────────────────────────────── the record ─────────────────────────────────

test.describe('one renewal — the facts and the next step', () => {
  test('the facts: whose policy, with his number; when it ends, in calendar and working days', async ({
    page,
  }) => {
    await serve(page, record());
    await open(page, ALL);

    const facts = head(page);
    await expect(facts.locator('h1')).toContainText('POL-2026-0451');
    // The customer's NUMBER stands beside his name, and both open his file.
    const customer = facts.getByTestId('renewal-customer-link');
    await expect(customer).toHaveAttribute('href', '/customers/cust-1');
    await expect(customer.locator('[data-customer-number="1042"]')).toHaveText(
      ar('m11CustomerLine', { الرقم: 1042, الاسم: 'شركة ناصر للتجارة' }),
    );
    await expect(facts.getByTestId('renewal-policy-link')).toHaveAttribute(
      'href',
      '/policies/pol-1',
    );
    // The policy's number is drawn left to right inside the Arabic line.
    await expect(
      facts.getByTestId('renewal-policy-link').locator('[data-ltr="true"]'),
    ).toHaveText('POL-2026-0451');
    // The insurer and the line in Arabic — never the stored English word.
    await expect(facts).toContainText('وادي رم للتأمين');
    await expect(facts).toContainText('الممتلكات');
    await expect(facts).not.toContainText('Property All Risks');

    await expect(facts.getByTestId('renewal-ends')).toHaveText(
      ar('m18kEndsIn', {
        التاريخ: day('2027-06-30'),
        المدّة: days(40),
        العمل: workingDays(28),
      }),
    );
    await expect(facts.getByTestId('renewal-responsible')).toHaveText(
      'رنا الخطيب',
    );
    // The opportunity in the words of its status, and it opens.
    const opportunity = facts.getByTestId('renewal-opportunity');
    await expect(opportunity).toHaveText(ar('oppStatusNeedsConfirmed'));
    await expect(opportunity).toHaveAttribute('href', '/opportunities/opp-9');
    await expect(facts.locator('[data-record-status]')).toHaveText(
      ar('renStatusInProgress'),
    );
    await expectNoStoredTokens(page.locator('main'));
  });

  test('a policy that has ended says since when; nobody responsible and no opportunity are said in words', async ({
    page,
  }) => {
    await serve(
      page,
      record({
        daysToEnd: -3,
        workingDaysToEnd: -2,
        responsibleUserId: null,
        responsibleName: null,
        opportunityId: null,
        opportunityStatus: null,
        nextStep: 'FOLLOW_OPPORTUNITY',
      }),
    );
    await open(page, ALL);

    await expect(head(page).getByTestId('renewal-ends')).toHaveText(
      ar('m18kEndsPassed', { التاريخ: day('2027-06-30'), المدّة: days(3) }),
    );
    await expect(head(page).getByTestId('renewal-responsible')).toHaveText(
      ar('m10NoResponsible'),
    );
    await expect(head(page).getByTestId('renewal-opportunity')).toHaveText(
      ar('m18kOpportunityNotYet'),
    );
    // The step is done on an opportunity that does not exist yet: words, and no button.
    await expect(page.getByTestId('renewal-next-step-words')).toContainText(
      ar('m18rStepFollowOpportunity'),
    );
    await expect(page.getByTestId('renewal-next-step-words')).toContainText(
      ar('m18kNoOpportunity'),
    );
    await expectAbsentWithin(head(page), (s) =>
      s.getByTestId('renewal-next-step'),
    );
  });

  test('the next step is the primary button, in words, and opens the act it names', async ({
    page,
  }) => {
    const served = await serve(page, record());
    await open(page, ALL);

    // «أبلِغ العميل بتاريخ انتهاء وثيقته» → the panel that records it, with its kind stated.
    const step = page.getByTestId('renewal-next-step');
    await expect(step).toHaveText(ar('m18rStepTellEndDate'));
    await expect(step).toHaveAttribute('data-variant', 'primary');
    await step.click();
    const endPanel = page.getByTestId('renewal-end-notice-panel');
    await expect(
      endPanel.getByTestId('renewal-end-notice-kind-stated'),
    ).toContainText(ar('m18rNoticeKindEndDate'));
    await endPanel.getByRole('button', { name: ar('commonClose') }).click();
    await expect(endPanel).toHaveCount(0);
    // The focus goes back to the button that opened the panel.
    await expect(step).toBeFocused();

    // «سجّل إشعار التجديد من الشركة» → that panel.
    served.set(record({ nextStep: 'RECORD_INSURER_NOTICE' }));
    await page.reload();
    await expect(step).toHaveText(ar('m18rStepRecordInsurerNotice'));
    await step.click();
    await expect(
      page.getByTestId('renewal-insurer-notice-panel'),
    ).toBeVisible();

    // «أبلِغ العميل برغبة الشركة في التجديد» → the same panel, with that kind chosen.
    served.set(withOffer());
    await page.reload();
    await expect(step).toHaveText(ar('m18rStepTellIntent'));
    await step.click();
    await expect(
      page
        .getByTestId('renewal-end-notice-panel')
        .getByTestId('renewal-end-notice-kind'),
    ).toHaveValue('INSURER_WISHES_TO_RENEW');

    // «سجّل نتيجة التجديد» → the outcome panel, on its own tab.
    served.set(record({ nextStep: 'RECORD_OUTCOME', daysToEnd: -1 }));
    await page.reload();
    await expect(step).toHaveText(ar('m18rStepRecordOutcome'));
    await step.click();
    await expect(page.getByTestId('renewal-outcome-panel')).toBeVisible();
    await expect(tab(page, 'outcome')).toHaveAttribute('aria-selected', 'true');

    // «اطلب عروضاً جديدة» and «تابِع فرصة التجديد» are done on the opportunity.
    served.set(record({ nextStep: 'REQUEST_NEW_QUOTATIONS' }));
    await page.reload();
    await expect(step).toHaveText(ar('m18rStepRequestQuotations'));
    await expect(step).toHaveAttribute('data-opens-opportunity', 'opp-9');
    await step.click();
    await expect(page).toHaveURL(/\/opportunities\/opp-9$/);
  });
});

// ───────────────────────────── the law's two dates ─────────────────────────────

test.describe('one renewal — the law’s two dates', () => {
  test('each date with its last day, its figure, and its article and instrument in Arabic', async ({
    page,
  }) => {
    await serve(page, record());
    await open(page, ALL);

    const insurer = page.getByTestId('renewal-law-insurer');
    await expect(insurer).toContainText(ar('m18kLawInsurerTerm'));
    await expect(insurer.locator('[data-law-last-day]')).toHaveText(
      day('2027-05-16'),
    );
    await expect(insurer).toContainText(ar('m18kLawBefore', { المدة: '45 يوماً' }));
    await expect(insurer.locator('[data-law-article]')).toHaveText(
      `${ARTICLE_19} — ${ar('m18rInstrumentCbj9')}`,
    );

    const customer = page.getByTestId('renewal-law-customer');
    await expect(customer).toContainText(ar('m18kLawCustomerTerm'));
    await expect(customer.locator('[data-law-last-day]')).toHaveText(
      day('2027-05-30'),
    );
    await expect(customer).toContainText(
      ar('m18kLawBefore', { المدة: 'شهر واحد' }),
    );
    await expect(customer.locator('[data-law-article]')).toHaveText(
      `${ARTICLE_15} — ${ar('m18rInstrumentCbj9')}`,
    );

    // The office's own window moves neither.
    await expect(page.getByTestId('renewal-law-window-note')).toHaveText(
      ar('m18kLawIntro'),
    );
  });

  test('a period that is not in the legal values says so, and no date is invented', async ({
    page,
  }) => {
    const none = {
      lastDay: null,
      figure: null,
      article: null,
      instrument: null,
    };
    await serve(
      page,
      record({
        lawDates: { customerNotice: none, insurerNotice: none },
        insurerNotice: {
          state: 'NO_FIGURE',
          receivedOn: null,
          daysLate: null,
          wishesToRenew: null,
        },
        customerIntent: {
          state: 'NO_FIGURE',
          toldOn: null,
          channel: null,
          daysLeft: null,
          insurerNoticeCameAfterLastDay: false,
        },
      }),
    );
    await open(page, ALL);

    for (const id of ['renewal-law-insurer', 'renewal-law-customer']) {
      const box = page.getByTestId(id);
      await expect(box.locator('[data-law-last-day]')).toHaveText(
        ar('m18kLawNoFigure'),
      );
      await expectAbsentWithin(box, (s) => s.locator('[data-law-article]'));
    }
    await expect(page.locator('[data-insurer-notice-state]')).toHaveText(
      ar('m18rInsurerNoticeNoFigure'),
    );
  });
});

// ─────────────────────────── telling the customer ───────────────────────────

test.describe('one renewal — telling the customer', () => {
  test('the end date is recorded with its day and channel, WhatsApp is not offered, and the record shows it after the answer', async ({
    page,
  }) => {
    const toldOn = isoDay(-1);
    const told = record({
      nextStep: 'FOLLOW_OPPORTUNITY',
      endDateTold: { toldOn, channel: 'PHONE' },
      endNotices: [
        {
          id: 'end-1',
          kind: 'END_DATE',
          toldOn,
          channel: 'PHONE',
          messageText: null,
          recordedByName: 'سامر العبادي',
          recordedAt: '2027-05-21T08:00:00.000Z',
        },
      ],
    });
    const served = await serve(page, record());
    const posted: Json[] = [];
    await page.route(`${API}/policies/pol-1/end-notices`, (route) => {
      posted.push(route.request().postDataJSON() as Json);
      // The policy's notices answer; the renewal is read again after it.
      served.set(told);
      return route.fulfill({
        status: 201,
        json: { expiryDate: '2027-06-30', notices: told.endNotices },
      });
    });
    await open(page, ALL);

    await expect(page.getByTestId('renewal-end-date-told')).toContainText(
      ar('m18kEndDateNotTold'),
    );
    await expect(page.getByTestId('renewal-end-notices-none')).toHaveText(
      ar('m18kNoticesNone'),
    );

    await page.getByTestId('renewal-end-notice-record').click();
    const panel = page.getByTestId('renewal-end-notice-panel');
    // Before the insurer has said it wishes to renew, only the end date can be told — and why.
    await expect(panel).toContainText(ar('m18kTellIntentAfterNotice'));
    const channel = panel.getByTestId('renewal-end-notice-channel');
    const offered = await anchoredTexts(channel.locator('option'), channel);
    expect(offered).toEqual([
      ar('m18kChoose'),
      ar('m10ChPhone'),
      ar('m10ChEmail'),
      ar('m10ChText'),
      ar('m10ChInPerson'),
      ar('m10ChLetter'),
    ]);
    expect(offered).not.toContain(ar('m10ChWhatsapp'));

    // Sent empty: each empty box says its ONE refusal, and nothing is sent.
    await panel.getByTestId('renewal-end-notice-save').click();
    const toldBox = panel.getByTestId('renewal-end-notice-told-on');
    await expect(toldBox).toHaveAttribute('aria-invalid', 'true');
    await expect(channel).toHaveAttribute('aria-invalid', 'true');
    expect(posted).toEqual([]);

    // A day after today is refused before anything is sent.
    await toldBox.fill(isoDay(2));
    await channel.selectOption('PHONE');
    await panel.getByTestId('renewal-end-notice-save').click();
    await expect(toldBox).toHaveAttribute('aria-invalid', 'true');
    await expect(panel).toContainText(ar('errPastEventDate'));
    expect(posted).toEqual([]);

    await toldBox.fill(toldOn);
    await panel.getByTestId('renewal-end-notice-save').click();
    await expect(panel).toHaveCount(0);
    expect(posted).toEqual([{ kind: 'END_DATE', toldOn, channel: 'PHONE' }]);

    // What the api answered is what the record now says.
    await expect(page.getByTestId('renewal-end-date-told')).toContainText(
      ar('m18kToldOnBy', { التاريخ: day(toldOn), الوسيلة: ar('m10ChPhone') }),
    );
    const row = page.locator('[data-end-notice="end-1"]');
    await expect(row).toContainText(ar('m18rNoticeKindEndDate'));
    await expect(row).toContainText('سامر العبادي');
    await expect(page.getByTestId('renewal-next-step')).toHaveText(
      ar('m18rStepFollowOpportunity'),
    );
  });

  test('the insurer’s wish is told on the wire’s own kind, and each refusal of the api is worded', async ({
    page,
  }) => {
    await serve(page, withOffer());
    const posted: Json[] = [];
    let answer: { status: number; json: unknown } = refusal(
      422,
      'RENEWAL_DATE_IN_FUTURE',
    );
    await page.route(`${API}/policies/pol-1/end-notices`, (route) => {
      posted.push(route.request().postDataJSON() as Json);
      return route.fulfill(answer);
    });
    await open(page, ALL);

    // The state of telling him, in words, with what is left of the law's time.
    await expect(page.locator('[data-customer-intent-state]')).toHaveText(
      ar('m18rIntentDue'),
    );
    await expect(page.getByTestId('renewal-intent-days-left')).toHaveText(
      ar('m18kIntentDaysLeft', { المدّة: days(9) }),
    );

    await page.getByTestId('renewal-next-step').click();
    const panel = page.getByTestId('renewal-end-notice-panel');
    const toldOn = isoDay(0);
    await panel.getByTestId('renewal-end-notice-told-on').fill(toldOn);
    await panel.getByTestId('renewal-end-notice-channel').selectOption('EMAIL');
    await panel.getByTestId('renewal-end-notice-save').click();

    // «Today» here may still be tomorrow in the office's own day: the api's refusal is worded.
    await expect(panelRefusal(panel)).toHaveText(ar('drRenewalDateInFuture'));
    expect(posted[0]).toEqual({
      kind: 'INSURER_WISHES_TO_RENEW',
      toldOn,
      channel: 'EMAIL',
    });

    answer = refusal(422, 'RENEWAL_INTENT_NOT_RECEIVED_YET');
    await panel.getByTestId('renewal-end-notice-save').click();
    await expect(panelRefusal(panel)).toHaveText(
      ar('drRenewalIntentNotReceivedYet'),
    );

    answer = refusal(422, 'RENEWAL_NOTICE_CHANNEL_NOT_APPROVED');
    await panel.getByTestId('renewal-end-notice-save').click();
    await expect(panelRefusal(panel)).toHaveText(
      ar('drRenewalNoticeChannelNotApproved'),
    );
    // What was typed is still there after three refusals.
    await expect(panel.getByTestId('renewal-end-notice-told-on')).toHaveValue(
      toldOn,
    );
  });

  test('told late, and an insurer whose notice came after the customer’s last day, are both said', async ({
    page,
  }) => {
    await serve(
      page,
      withOffer({
        customerIntent: {
          state: 'TOLD_LATE',
          toldOn: '2027-06-02',
          channel: 'LETTER',
          daysLeft: null,
          insurerNoticeCameAfterLastDay: true,
        },
        nextStep: 'FOLLOW_OPPORTUNITY',
      }),
    );
    await open(page, ALL);

    const intent = page.getByTestId('renewal-customer-intent');
    await expect(intent.locator('[data-customer-intent-state]')).toHaveText(
      ar('m18rIntentToldLate'),
    );
    await expect(intent).toContainText(
      ar('m18kToldOnBy', {
        التاريخ: day('2027-06-02'),
        الوسيلة: ar('m10ChLetter'),
      }),
    );
    await expect(page.getByTestId('renewal-intent-insurer-late')).toHaveText(
      ar('m18kIntentInsurerCameLate'),
    );
  });
});

// ─────────────── owner decision 243/2: sending it from the office's mailbox ───────────────

test.describe('one renewal — sending the customer the message by e-mail', () => {
  const NOTICES = `${API}/policies/pol-1/end-notices`;
  const messageFor = (kind: string): Json => ({
    mailboxConnected: true,
    hasAddress: true,
    customerId: 'cust-1',
    subject:
      kind === 'END_DATE'
        ? 'تنتهي وثيقة تأمينك يوم 30/06/2027'
        : 'شركة التأمين ترغب في تجديد وثيقتك',
    body: `مرحباً شركة ناصر للتجارة،\n\nنصّ جاهز عن ${kind === 'END_DATE' ? 'يوم الانتهاء' : 'رغبة الشركة'}.`,
  });
  /** The ready text, and what the api answers a press. */
  async function mailbox(
    page: Page,
    over: Json = {},
  ): Promise<{ sent: Json[]; answer: (a: typeof next) => void }> {
    let next: { status: number; json: unknown } = { status: 201, json: {} };
    const sent: Json[] = [];
    await page.route(`${NOTICES}/message**`, (route) =>
      route.fulfill({
        json: {
          ...messageFor(
            new URL(route.request().url()).searchParams.get('kind') ?? '',
          ),
          ...over,
        },
      }),
    );
    await page.route(`${NOTICES}/send`, (route) => {
      sent.push(route.request().postDataJSON() as Json);
      return route.fulfill(next);
    });
    return { sent, answer: (a) => (next = a) };
  }

  test('the ready message is read and changed, sent by the press alone, and recorded with what he was sent; one that did not leave says so and records nothing', async ({
    page,
  }) => {
    const served = await serve(page, withOffer());
    const box = await mailbox(page);
    await open(page, ALL);
    await page.getByTestId('renewal-next-step').click();
    const panel = page.getByTestId('renewal-end-notice-panel');
    await panel.getByTestId('renewal-end-notice-way').selectOption('SEND');

    // The text follows the kind it is about.
    const text = panel.getByTestId('renewal-send-body');
    await expect(text).toHaveValue(/رغبة الشركة/);
    await panel.getByTestId('renewal-end-notice-kind').selectOption('END_DATE');
    await expect(text).toHaveValue(/يوم الانتهاء/);
    await expect(panel.getByTestId('renewal-send-subject')).toHaveText(
      ar('m18kSendSubject', { العنوان: 'تنتهي وثيقة تأمينك يوم 30/06/2027' }),
    );
    await expect(panel).toContainText(ar('m18kSendIntro'));
    expect(box.sent, 'opening the message sent something').toEqual([]);

    // Emptied, it is refused under the box.
    const send = panel.getByTestId('renewal-end-notice-send');
    await expect(send).toHaveText(ar('m18kTellSend'));
    await expect(send).toHaveAttribute('data-variant', 'primary');
    await text.fill('');
    await send.click();
    await expect(text).toHaveAttribute('aria-invalid', 'true');
    expect(box.sent).toEqual([]);

    // It did not leave: said, with the text kept and the panel open.
    const BODY =
      'مرحباً، تنتهي وثيقتك يوم 30/06/2027. اتصل بنا إن رغبت في التجديد.';
    await text.fill(BODY);
    box.answer(refusal(422, 'POLICY_END_NOTICE_NOT_SENT'));
    await send.click();
    await expect(panelRefusal(panel)).toHaveText(
      ar('drPolicyEndNoticeNotSent'),
    );
    await expect(text).toHaveValue(BODY);

    const notices = [
      {
        id: 'end-7',
        kind: 'END_DATE',
        toldOn: '2027-05-21',
        channel: 'EMAIL',
        messageText: BODY,
        recordedByName: 'رنا الخطيب',
        recordedAt: '2027-05-21T08:00:00.000Z',
      },
    ];
    served.set(withOffer({ endNotices: notices }));
    box.answer({ status: 201, json: { expiryDate: '2027-06-30', notices } });
    await send.click();
    await expect(panel).toHaveCount(0);
    expect(box.sent).toEqual([
      { kind: 'END_DATE', body: BODY, evenIfArrived: false },
      { kind: 'END_DATE', body: BODY, evenIfArrived: false },
    ]);

    // What he was sent stands under its own line.
    const row = page.locator('[data-end-notice="end-7"]');
    const kept = row.locator('[data-end-notice-text]');
    await expect(kept.getByText(BODY)).toBeHidden();
    await kept.getByText(ar('m18kSentText')).click();
    await expect(kept.getByText(BODY)).toBeVisible();
  });

  for (const [what, over, sentence, href, link] of [
    [
      'no mailbox',
      { mailboxConnected: false, hasAddress: false },
      'm4PnMailboxOff',
      '/settings/email',
      'm18kSendOpenMailbox',
    ],
    [
      'no address',
      { hasAddress: false },
      'm18kSendNoAddress',
      '/customers/cust-1',
      'm18kSendOpenCustomer',
    ],
  ] as const) {
    test(`with ${what} the act is off, and the sentence beside it says why and where it is put right`, async ({
      page,
    }) => {
      await serve(page, record());
      const box = await mailbox(page, over);
      await open(page, [...ALL, 'email.integration.read']);
      await page.getByTestId('renewal-end-notice-record').click();
      const panel = page.getByTestId('renewal-end-notice-panel');
      await panel.getByTestId('renewal-end-notice-way').selectOption('SEND');
      const missing = panel.getByTestId('renewal-send-missing');
      await expect(missing).toContainText(ar(sentence));
      const way = missing.getByRole('link', { name: ar(link) });
      await expect(way).toHaveAttribute('href', href);
      await expect(way).toHaveCSS('text-decoration-line', 'underline');
      await expect(panel.getByTestId('renewal-end-notice-send')).toBeDisabled();
      expect(box.sent).toEqual([]);
      // The other way of telling him is still open.
      await panel.getByTestId('renewal-end-notice-way').selectOption('RECORD');
      await expect(panel.getByTestId('renewal-end-notice-save')).toBeEnabled();
    });
  }
});

// ───────────────────────── the insurer's renewal notice ─────────────────────────

test.describe('one renewal — the insurer’s notice', () => {
  test('a late notice says by how many days; one that never came says for how long', async ({
    page,
  }) => {
    const served = await serve(
      page,
      record({
        insurerNotice: {
          state: 'LATE',
          receivedOn: '2027-05-20',
          daysLate: 4,
          wishesToRenew: false,
        },
        insurerNotices: [
          {
            ...INSURER_NOTICE_ROW,
            receivedOn: '2027-05-20',
            wishesToRenew: false,
            premium: null,
            hasPaper: false,
          },
        ],
      }),
    );
    await open(page, ALL);

    const section = page.getByTestId('renewal-insurer-notice');
    await expect(section.locator('[data-insurer-notice-state]')).toHaveText(
      ar('m18rInsurerNoticeLate'),
    );
    await expect(section.getByTestId('renewal-insurer-late-by')).toHaveText(
      ar('m18kInsurerLateBy', { المدّة: days(4) }),
    );
    await expect(section).toContainText(ar('m18kInsurerDoesNotWish'));
    const row = section.locator('[data-insurer-notice="notice-1"]');
    await expect(row).toContainText(
      ar('m18kInsurerRowArrived', { التاريخ: day('2027-05-20') }),
    );
    await expect(row).toContainText(ar('m18kInsurerRowNoTerms'));
    await expect(row).toContainText(ar('m18kInsurerRowNoPaper'));

    served.set(
      record({
        insurerNotice: {
          state: 'NEVER_CAME',
          receivedOn: null,
          daysLate: 12,
          wishesToRenew: null,
        },
        nextStep: 'RECORD_INSURER_NOTICE',
      }),
    );
    await page.reload();
    await expect(section.locator('[data-insurer-notice-state]')).toHaveText(
      ar('m18rInsurerNoticeNeverCame'),
    );
    await expect(section.getByTestId('renewal-insurer-late-by')).toHaveText(
      ar('m18kInsurerNeverCameFor', { المدّة: days(12) }),
    );
    await expect(
      section.getByTestId('renewal-insurer-notices-none'),
    ).toHaveText(ar('m18kInsurerNone'));
  });

  test('a notice that is late, or never came, leads to the register of violations on this policy — for who may open it', async ({
    page,
  }) => {
    const insurerNotice = (state: string, daysLate: number | null) => ({
      state,
      receivedOn: state === 'NEVER_CAME' ? null : '2027-05-20',
      daysLate,
      wishesToRenew: null,
    });
    const served = await serve(
      page,
      record({ insurerNotice: insurerNotice('LATE', 4) }),
    );
    await open(page, [...ALL, 'insurer-violation.read']);
    const link = page.getByTestId('renewal-open-violations');
    await expect(link).toHaveText(ar('m18kOpenViolations'));
    await expect(link).toHaveAttribute(
      'href',
      '/regulator-returns?tab=violations&policy=pol-1',
    );
    served.set(record({ insurerNotice: insurerNotice('NEVER_CAME', 12) }));
    await page.reload();
    await expect(link).toBeVisible();

    const section = page.getByTestId('renewal-insurer-notice');
    const noLink = () =>
      expectAbsentWithin(section, (s) =>
        s.getByTestId('renewal-open-violations'),
      );
    served.set(record({ insurerNotice: insurerNotice('ON_TIME', null) }));
    await page.reload();
    await expect(section.locator('[data-insurer-notice-state]')).toHaveText(
      ar('m18rInsurerNoticeOnTime'),
    );
    await noLink();
    served.set(record({ insurerNotice: insurerNotice('LATE', 4) }));
    await open(page, ['renewal.read']);
    await expect(section.locator('[data-insurer-notice-state]')).toHaveText(
      ar('m18rInsurerNoticeLate'),
    );
    await noLink();
  });

  test('the notice carries a sum, a limit, a peril and an extension the policy did not have; one name is taken once (owner decision 243/4)', async ({
    page,
  }) => {
    const served = await serve(page, record(), { next: () => withOffer() });
    await open(page, ALL);
    await page.getByTestId('renewal-insurer-notice-record').click();
    const panel = page.getByTestId('renewal-insurer-notice-panel');
    const box = (id: string) =>
      panel.getByTestId(`renewal-insurer-notice-${id}`);
    const receivedOn = isoDay(-2);
    await box('received-on').fill(receivedOn);
    await box('wishes').selectOption('yes');
    await box('premium').fill('1100.000');

    // A sum is chosen from the line's own list, and what the policy has is not offered again.
    await box('add-sum').click();
    const kinds = await openDropdown(box('new-sum-kind-0'));
    await expect(kinds.locator('[data-pick-option]')).toHaveText(['البضائع']);
    await kinds.locator('[data-pick-option]').click();
    await box('new-sum-amount-0').fill('50000.000');
    await expectAbsentWithin(panel, (p) =>
      p.getByTestId('renewal-insurer-notice-add-sum'),
    );

    // A limit's name is typed; one the offer already holds is refused under its box.
    await box('add-limit').click();
    await box('new-limit-amount-0').fill('20000');
    const name = box('new-limit-name-0');
    await name.fill(' لكل حادث ');
    await box('save').click();
    await expect(name).toHaveAttribute('aria-invalid', 'true');
    await expect(panel).toContainText(ar('m18kNewNameTwice'));
    expect(served.sent).toEqual([]);
    await name.fill('لكل شخص');
    await expect(panel).not.toContainText(ar('m18kNewNameTwice'));

    // The line's perils and extensions, less the ones the panel already asks about.
    const perils = await openDropdown(box('new-perils'));
    await expect(perils.locator('[data-pick-option]')).toHaveText(['الفيضان']);
    await perils.locator('[data-pick-option]').click();
    await page.keyboard.press('Escape');
    const extensions = await openDropdown(box('new-extensions'));
    await extensions.locator('[data-pick-option]').click();
    await page.keyboard.press('Escape');

    await box('save').click();
    await expect(panel).toHaveCount(0);
    expect(served.sent.at(-1)?.body).toMatchObject({
      sumsInsured: { المباني: '900000.000', البضائع: '50000.000' },
      limits: { 'لكل حادث': '80000.000', 'لكل شخص': '20000' },
      namedPerils: ['الحريق', 'السرقة', 'الفيضان'],
      extensions: ['الزلازل', 'إزالة الأنقاض'],
    });
  });

  test('a notice with terms: the boxes open as the terms in force, what changed is sent in the policy’s own words, and the paper by its id', async ({
    page,
  }) => {
    const papers = await mockPapers(page);
    const receivedOn = isoDay(-2);
    const served = await serve(
      page,
      record({ nextStep: 'RECORD_INSURER_NOTICE' }),
      { next: () => withOffer() },
    );
    await open(page, ALL);

    await page.getByTestId('renewal-insurer-notice-record').click();
    const panel = page.getByTestId('renewal-insurer-notice-panel');
    await panel
      .getByTestId('renewal-insurer-notice-received-on')
      .fill(receivedOn);
    // No terms are asked of an insurer that does not wish to renew…
    await panel.getByTestId('renewal-insurer-notice-wishes').selectOption('no');
    await expectAbsentWithin(panel, (s) =>
      s.getByTestId('renewal-insurer-notice-premium'),
    );
    // …and none until a premium is written.
    await panel
      .getByTestId('renewal-insurer-notice-wishes')
      .selectOption('yes');
    await expectAbsentWithin(panel, (s) =>
      s.getByTestId('renewal-insurer-notice-deductible'),
    );
    await panel.getByTestId('renewal-insurer-notice-premium').fill('1100.000');

    // The offered terms open as the terms in force on the policy's last day.
    await expect(
      panel.getByTestId('renewal-insurer-notice-offered-intro'),
    ).toHaveText(ar('m18kOfferedIntro'));
    await expect(
      panel.getByTestId('renewal-insurer-notice-deductible'),
    ).toHaveValue('250.000');
    await expect(panel.getByTestId('renewal-insurer-notice-sum-0')).toHaveValue(
      '900000.000',
    );
    const limit = panel.getByTestId('renewal-insurer-notice-limit-0');
    await expect(limit).toHaveValue('80000.000');
    await expect(
      panel.getByLabel(ar('m18kFieldLimit', { البند: 'لكل حادث' })),
    ).toHaveValue('80000.000');
    await expect(
      panel.getByTestId('renewal-insurer-notice-perils-0'),
    ).toBeChecked();
    await expect(
      panel.getByTestId('renewal-insurer-notice-perils-1'),
    ).toBeChecked();
    await expect(
      panel.getByTestId('renewal-insurer-notice-extensions-0'),
    ).toBeChecked();
    await expect(
      panel.getByTestId('renewal-insurer-notice-exclusions'),
    ).toHaveValue('أعمال الشغب');

    // What the insurer changed.
    await panel
      .getByTestId('renewal-insurer-notice-deductible')
      .fill('200.000');
    await limit.fill('60000.000');
    await panel.getByTestId('renewal-insurer-notice-perils-1').uncheck();
    await panel
      .getByTestId('renewal-insurer-notice-exclusions')
      .fill('أعمال الشغب والاضطرابات');
    await choosePaper(panel, 'renewal-insurer-notice-paper', 'notice.pdf');
    await expect.poll(() => papers.uploads).toEqual(['notice.pdf']);
    await expect(panel).toContainText('notice.pdf');

    await panel.getByTestId('renewal-insurer-notice-save').click();
    await expect(panel).toHaveCount(0);

    expect(served.sent).toHaveLength(1);
    expect(served.sent[0].path).toBe('/renewal-cases/ren-1/insurer-notices');
    expect(served.sent[0].body).toEqual({
      receivedOn,
      wishesToRenew: true,
      premium: '1100.000',
      deductible: '200.000',
      sumsInsured: { المباني: '900000.000' },
      limits: { 'لكل حادث': '60000.000' },
      // The Arabic words the policy stores — never a code.
      namedPerils: ['الحريق'],
      extensions: ['الزلازل'],
      exclusions: 'أعمال الشغب والاضطرابات',
      paperId: STORED_PAPER_ID,
    });

    // The record is what the api answered: the notice is in the list, never rewritten.
    const row = page.locator('[data-insurer-notice="notice-1"]');
    await expect(row).toContainText(
      ar('m18kInsurerRowPremium', { المبلغ: money('1100.000') }),
    );
    await expect(row).toContainText(ar('m18kInsurerRowPaper'));
    await expect(page.getByTestId('renewal-insurer-notice')).toContainText(
      ar('m18kInsurerNeverRewritten'),
    );
    await expect(page.getByTestId('renewal-next-step')).toHaveText(
      ar('m18rStepTellIntent'),
    );
  });

  test('the bell opens the notice’s form for a paper left behind in it', async ({
    page,
  }) => {
    await serve(page, record({ nextStep: 'RECORD_INSURER_NOTICE' }));
    const papers = await mockPapers(page, undefined, [
      { id: 'left-behind', fileName: 'notice.pdf', boxName: 'paperId' },
    ]);
    await open(page, ALL);
    await page.goto('/renewal-cases/ren-1?unsavedPaper=left-behind');
    const panel = page.getByTestId('renewal-insurer-notice-panel');
    await panel.getByTestId('renewal-insurer-notice-paper-offer-use').click();
    await expect(
      panel.getByTestId('renewal-insurer-notice-paper-name'),
    ).toHaveText('notice.pdf');
    await choosePaper(panel, 'renewal-insurer-notice-paper', 'other.pdf');
    await expect
      .poll(() => papers.origins)
      .toEqual([{ formPath: '/renewal-cases/ren-1', boxName: 'paperId' }]);
  });

  test('an insurer that does not wish to renew is recorded with no terms; the api’s refusals are worded', async ({
    page,
  }) => {
    let refuse: string | null = 'RENEWAL_DATE_IN_FUTURE';
    const served = await serve(page, record(), {
      answers: () => (refuse ? refusal(422, refuse) : undefined),
    });
    await open(page, ALL);

    await page.getByTestId('renewal-insurer-notice-record').click();
    const panel = page.getByTestId('renewal-insurer-notice-panel');
    const receivedOn = isoDay(0);
    await panel
      .getByTestId('renewal-insurer-notice-received-on')
      .fill(receivedOn);
    await panel.getByTestId('renewal-insurer-notice-wishes').selectOption('no');
    await panel.getByTestId('renewal-insurer-notice-save').click();
    await expect(panelRefusal(panel)).toHaveText(ar('drRenewalDateInFuture'));

    // The renewal ended while the panel was open.
    refuse = 'RENEWAL_CASE_IS_CLOSED';
    await panel.getByTestId('renewal-insurer-notice-save').click();
    await expect(panelRefusal(panel)).toHaveText(ar('drRenewalCaseIsClosed'));

    refuse = null;
    await panel.getByTestId('renewal-insurer-notice-save').click();
    await expect(panel).toHaveCount(0);
    expect(served.sent.at(-1)?.body).toEqual({
      receivedOn,
      wishesToRenew: false,
    });
  });
});

// ───────────────────────── the renewal request, art. 29/ج ─────────────────────────

test.describe('one renewal — the renewal request', () => {
  const STATES: [string, TranslationKey][] = [
    ['NO_FIGURE', 'm18rRequestNoFigure'],
    ['NOT_DERIVED_COMPULSORY', 'm18rRequestNotDerivedCompulsory'],
    ['BEFORE_THE_LAW', 'm18rRequestBeforeTheLaw'],
    ['NO_REQUEST', 'm18rRequestNone'],
    ['AGREED_OTHERWISE', 'm18rRequestAgreedOtherwise'],
    ['REQUEST_LATE', 'm18rRequestLate'],
    ['NOT_YET_WITH_INSURER', 'm18rRequestNotYetWithInsurer'],
    ['AWAITING_INSURER', 'm18rRequestAwaiting'],
    ['ACCEPTED', 'm18rRequestAccepted'],
    ['REFUSED', 'm18rRequestRefused'],
    ['DEEMED_ACCEPTED', 'm18rRequestDeemedAccepted'],
  ];

  test('every state is said in words, with the article as sent, and the system says it issues nothing', async ({
    page,
  }) => {
    const served = await serve(page, record());
    await open(page, ALL);

    for (const [state, word] of STATES) {
      served.set(record({ request: { ...REQUEST, state } }));
      await page.reload();
      await tab(page, 'request').click();
      const section = page.getByTestId('renewal-request');
      await expect(
        section.locator('[data-renewal-request-state]'),
        state,
      ).toHaveText(ar(word));
      await expect(section.getByTestId('renewal-request-article')).toHaveText(
        `${ARTICLE_29} — ${CONTRACTS_LAW}`,
      );
      await expect(
        section.getByTestId('renewal-request-issues-nothing'),
      ).toHaveText(ar('m18kRequestIssuesNothing'));
      await expectNoStoredTokens(section);
    }
  });

  test('deemed accepted: the days it is counted from, and a refusal that came late shown AS late', async ({
    page,
  }) => {
    await serve(
      page,
      record({
        request: {
          ...REQUEST,
          state: 'DEEMED_ACCEPTED',
          requestedOn: '2027-05-20',
          reachedInsurerOn: '2027-05-21',
          lastDayToRefuse: '2027-06-05',
          answer: 'REFUSED',
          answeredOn: '2027-06-06',
          lateRefusalOn: '2027-06-06',
        },
      }),
    );
    await open(page, ALL);
    await tab(page, 'request').click();

    const section = page.getByTestId('renewal-request');
    const facts = section.getByTestId('renewal-request-days');
    await expect(facts).toContainText(day('2027-05-31'));
    await expect(facts).toContainText(day('2027-05-20'));
    await expect(facts).toContainText(day('2027-05-21'));
    await expect(facts).toContainText(day('2027-06-05'));
    await expect(facts).toContainText(
      ar('m18kReqAnswerRefused', { التاريخ: day('2027-06-06') }),
    );
    await expect(
      section.getByTestId('renewal-request-late-refusal'),
    ).toHaveText(ar('m18kReqLateRefusal', { التاريخ: day('2027-06-06') }));
    // Nothing was issued by it: the renewal is still open and its outcome is still to be recorded.
    await expect(head(page).locator('[data-record-status]')).toHaveText(
      ar('renStatusInProgress'),
    );
  });

  test('compulsory motor and a contract from before the law say why nothing is judged — and the days are still recorded', async ({
    page,
  }) => {
    const served = await serve(
      page,
      record({ request: { ...REQUEST, state: 'NOT_DERIVED_COMPULSORY' } }),
    );
    await open(page, ALL);
    await tab(page, 'request').click();
    const section = page.getByTestId('renewal-request');
    await expect(section.getByTestId('renewal-request-not-judged')).toHaveText(
      ar('m18kRequestNothingJudged'),
    );
    await expect(section.getByTestId('renewal-request-record')).toBeVisible();

    served.set(
      record({
        request: {
          ...REQUEST,
          state: 'BEFORE_THE_LAW',
          lawAppliesFrom: '2026-08-04',
        },
      }),
    );
    await page.reload();
    await tab(page, 'request').click();
    await expect(
      section.getByTestId('renewal-request-not-judged'),
    ).toContainText(ar('m18kRequestLawFrom', { التاريخ: day('2026-08-04') }));
    await expect(section.getByTestId('renewal-request-record')).toBeVisible();
  });

  test('only what was changed is sent, a cleared box erases, and the record shows what the api answered', async ({
    page,
  }) => {
    const requestedOn = isoDay(-10);
    const reachedOn = isoDay(-9);
    const served = await serve(page, record(), {
      next: (sent, current) => ({
        ...current,
        request: {
          ...(current.request as Json),
          ...sent.body,
          state:
            sent.body?.requestedOn === null ? 'NO_REQUEST' : 'AWAITING_INSURER',
        },
      }),
    });
    await open(page, ALL);
    await tab(page, 'request').click();

    await page.getByTestId('renewal-request-record').click();
    const panel = page.getByTestId('renewal-request-panel');
    // Nothing changed: said, and nothing sent.
    await panel.getByTestId('renewal-request-save').click();
    await expect(panelRefusal(panel)).toHaveText(
      ar('m18kRequestNothingChanged'),
    );
    expect(served.sent).toEqual([]);

    await panel.getByTestId('renewal-request-requested-on').fill(requestedOn);
    await panel.getByTestId('renewal-request-reached-on').fill(reachedOn);
    await panel.getByTestId('renewal-request-save').click();
    await expect(panel).toHaveCount(0);
    // The answer and «agreed otherwise» were not touched, so they are not on the wire.
    expect(served.sent[0].method).toBe('PATCH');
    expect(served.sent[0].path).toBe('/renewal-cases/ren-1/renewal-request');
    expect(served.sent[0].body).toEqual({
      requestedOn,
      reachedInsurerOn: reachedOn,
    });
    const section = page.getByTestId('renewal-request');
    await expect(section.locator('[data-renewal-request-state]')).toHaveText(
      ar('m18rRequestAwaiting'),
    );
    await expect(section.getByTestId('renewal-request-days')).toContainText(
      day(requestedOn),
    );

    // The panel opens with what is recorded; a cleared box goes as null.
    await page.getByTestId('renewal-request-record').click();
    await expect(panel.getByTestId('renewal-request-requested-on')).toHaveValue(
      requestedOn,
    );
    await panel.getByTestId('renewal-request-reached-on').fill('');
    await panel.getByTestId('renewal-request-agreed-otherwise').check();
    await panel.getByTestId('renewal-request-save').click();
    await expect(panel).toHaveCount(0);
    expect(served.sent[1].body).toEqual({
      reachedInsurerOn: null,
      agreedOtherwise: true,
    });
  });

  test('days out of their order, and a day after today, are refused in Arabic with what was typed kept', async ({
    page,
  }) => {
    let refuse = 'RENEWAL_REQUEST_OUT_OF_ORDER';
    await serve(page, record(), { answers: () => refusal(422, refuse) });
    await open(page, ALL);
    await tab(page, 'request').click();
    await page.getByTestId('renewal-request-record').click();

    const panel = page.getByTestId('renewal-request-panel');
    await panel.getByTestId('renewal-request-reached-on').fill(isoDay(-3));
    await panel.getByTestId('renewal-request-answer').selectOption('REFUSED');
    // An answer has its day: the box appears and is asked for.
    const answeredOn = panel.getByTestId('renewal-request-answered-on');
    await panel.getByTestId('renewal-request-save').click();
    await expect(answeredOn).toHaveAttribute('aria-invalid', 'true');
    await answeredOn.fill(isoDay(-1));
    await panel.getByTestId('renewal-request-save').click();
    await expect(panelRefusal(panel)).toHaveText(
      ar('drRenewalRequestOutOfOrder'),
    );

    refuse = 'RENEWAL_DATE_IN_FUTURE';
    await panel.getByTestId('renewal-request-save').click();
    await expect(panelRefusal(panel)).toHaveText(ar('drRenewalDateInFuture'));
    await expect(panel.getByTestId('renewal-request-reached-on')).toHaveValue(
      isoDay(-3),
    );
  });
});

// ──────────────────────────────── what changed ────────────────────────────────

test.describe('one renewal — what changed', () => {
  test('with no notice carrying terms, the table says so and shows the terms in force alone', async ({
    page,
  }) => {
    await serve(page, record());
    await open(page, ALL);
    await tab(page, 'terms').click();

    await expect(page.getByTestId('renewal-terms-no-offer')).toHaveText(
      ar('m18kTermsNoOffer'),
    );
    const table = page.getByTestId('renewal-terms-table');
    await expect(table.locator('thead th')).toHaveText([
      ar('m18kTermsColTerm'),
      ar('m18kTermsColOld', { التاريخ: day('2027-06-30') }),
    ]);
    await expect(table.locator('[data-term-row="1"]')).toContainText(
      money('900000.000'),
    );
    await expect(page.getByTestId('renewal-terms-at-placement')).toHaveText(
      ar('m18kTermsDeductibleAtPlacement'),
    );
    await expect(page.getByTestId('renewal-statements-none')).toHaveText(
      ar('m18kNoStatement'),
    );
  });

  test('the terms in force beside the offered ones: a worse row is marked by its word, and what it asks for is said with its figures', async ({
    page,
  }) => {
    await serve(page, withOffer());
    await open(page, ALL);
    await tab(page, 'terms').click();

    const table = page.getByTestId('renewal-terms-table');
    await expect(table.locator('thead th')).toHaveText([
      ar('m18kTermsColTerm'),
      ar('m18kTermsColOld', { التاريخ: day('2027-06-30') }),
      ar('m18kTermsColOffered'),
      ar('m18kTermsColChange'),
    ]);

    // The limit fell: both figures as money, and the row says «أسوأ للعميل» in words.
    const limit = table.locator('[data-term-row="2"]');
    await expect(limit).toHaveAttribute('data-term-worse', 'true');
    await expect(limit).toContainText(`${ar('m18rTermLimit')}: لكل حادث`);
    await expect(limit).toContainText(money('80000.000'));
    await expect(limit).toContainText(money('60000.000'));
    await expect(limit.locator('[data-term-change]')).toHaveText(
      ar('m18rChangeWorse'),
    );
    // A peril left out of the offer reads «غير مشمول», and that is worse.
    const peril = table.locator('[data-term-row="4"]');
    await expect(peril).toContainText(ar('m18kTermCovered'));
    await expect(peril).toContainText(ar('m18kTermNotCovered'));
    await expect(peril).toHaveAttribute('data-term-worse', 'true');
    // The other words of change.
    await expect(
      table.locator('[data-term-row="1"] [data-term-change]'),
    ).toHaveText(ar('m18rChangeSame'));
    await expect(
      table.locator('[data-term-row="6"] [data-term-change]'),
    ).toHaveText(ar('m18rChangeBetter'));
    await expect(
      table.locator('[data-term-row="7"] [data-term-change]'),
    ).toHaveText(ar('m18rChangeChanged'));
    expect(await anchoredCount(table.locator('[data-term-worse="true"]'))).toBe(
      3,
    );

    // Worse terms ask for new quotations: the sentence, its two figures, what got worse, the way there.
    const statements = page.getByTestId('renewal-statements');
    await expect(statements.getByTestId('renewal-remarketing')).toContainText(
      ar('m18kRemarketingNeeded'),
    );
    await expect(statements.getByTestId('renewal-remarketing')).toContainText(
      ar('m18kInsurersAsked', { العدد: 1, الحدّ: 3 }),
    );
    // The office stated it, so the reason stands once and is not said a second time beside it.
    await expect(
      statements.getByText(ar('renInsurerTermsWorsened'), { exact: true }),
    ).toHaveCount(1);
    const worse = statements.getByTestId('renewal-worse-kinds');
    await expect(worse).toContainText(ar('m18rTermPremium'));
    await expect(worse).toContainText(ar('m18rTermLimit'));
    await expect(worse).toContainText(ar('m18rTermPeril'));
    await expect(
      statements.getByTestId('renewal-remarketing-opportunity'),
    ).toHaveAttribute('href', '/opportunities/opp-9');
    // A link inside a sentence is told apart from its words by more than its colour.
    await expect(
      statements.getByTestId('renewal-remarketing-opportunity'),
    ).toHaveCSS('text-decoration-line', 'underline');
    await expectNoStoredTokens(page.locator('main'));
  });

  test('each of the two statements is confirmed, sent alone, and its button is gone once it is set', async ({
    page,
  }) => {
    const served = await serve(page, record(), {
      next: (sent, current) => ({
        ...current,
        ...sent.body,
        requiresRemarketing: true,
        remarketingReasons: ['RISK_CHANGED'],
        statements: [STATED],
      }),
    });
    await open(page, ALL);
    await tab(page, 'terms').click();

    const statements = page.getByTestId('renewal-statements');
    await expect(
      statements.getByTestId('renewal-flag-terms-trigger'),
    ).toHaveText(ar('m18kFlagTermsWorsened'));
    await statements.getByTestId('renewal-flag-risk-trigger').click();
    const dialog = page.getByTestId('renewal-flag-risk');
    await expect(dialog).toContainText(ar('m18kFlagsWithdrawable'));
    await dialog.locator('[data-confirm="true"]').click();

    await expect(
      statements.locator('[data-renewal-statement="risk"]'),
    ).toHaveText(ar('renRiskChanged'));
    expect(served.sent).toHaveLength(1);
    expect(served.sent[0].method).toBe('PATCH');
    expect(served.sent[0].path).toBe('/renewal-cases/ren-1/flags');
    expect(served.sent[0].body).toEqual({ riskChangedSinceLastRenewal: true });
    // Set once: its button is gone, the other one is still offered.
    await expectAbsentWithin(statements, (s) =>
      s.getByTestId('renewal-flag-risk-trigger'),
    );
    await expect(
      statements.getByTestId('renewal-flag-terms-trigger'),
    ).toBeVisible();
    await expect(statements.getByTestId('renewal-remarketing')).toBeVisible();
    await expect(
      statements.locator('[data-statement-said-by="RISK_CHANGED"]'),
    ).toHaveText(
      ar('m18kStatedBy', {
        الاسم: 'رنا الخطيب',
        الوقت: moment(STATED.at),
      }),
    );
  });

  test('a statement recorded by mistake is withdrawn with a written reason; both stay listed, and it may be recorded again (owner decision 243/3)', async ({
    page,
  }) => {
    const REASON = 'سُجّل على تجديد وثيقة أخرى بالخطأ.';
    const standing = record({
      riskChangedSinceLastRenewal: true,
      requiresRemarketing: true,
      remarketingReasons: ['RISK_CHANGED'],
      statements: [STATED],
    });
    let refuse: string | null = null;
    const served = await serve(page, standing, {
      answers: () => (refuse ? refusal(409, refuse) : undefined),
      next: () =>
        record({
          statements: [
            {
              id: 'st-3',
              kind: 'RISK_CHANGED',
              act: 'WITHDRAWN',
              reason: REASON,
              raisedByNotice: false,
              raisedByCompany: false,
              byName: 'سامر العبادي',
              at: '2027-05-13T10:00:00.000Z',
            },
            STATED,
          ],
        }),
    });
    await open(page, ALL);
    await tab(page, 'terms').click();
    const statements = page.getByTestId('renewal-statements');
    await statements.getByTestId('renewal-withdraw-RISK_CHANGED').click();
    const panel = page.getByTestId('renewal-withdraw-panel');
    await expect(panel).toContainText(ar('renRiskChanged'));
    await expect(panel).toContainText(ar('m18kWithdrawIntro'));

    // No reason, and one too short, are refused under the box; nothing is sent.
    const reason = panel.getByTestId('renewal-withdraw-reason');
    const save = panel.getByTestId('renewal-withdraw-save');
    await save.click();
    await expect(reason).toHaveAttribute('aria-invalid', 'true');
    await reason.pressSequentially('خطأ');
    await save.click();
    await expect(reason).toHaveAttribute('aria-invalid', 'true');
    expect(served.sent).toEqual([]);

    // Somebody else withdrew it meanwhile: said in the panel, with what was typed kept.
    await reason.fill(REASON);
    refuse = 'RENEWAL_STATEMENT_NOT_STANDING';
    await save.click();
    await expect(panelRefusal(panel)).toHaveText(
      ar('drRenewalStatementNotStanding'),
    );
    await expect(reason).toHaveValue(REASON);

    refuse = null;
    await save.click();
    await expect(panel).toHaveCount(0);
    expect(served.sent.at(-1)).toEqual({
      method: 'POST',
      path: '/renewal-cases/ren-1/statements/withdrawals',
      body: { kind: 'RISK_CHANGED', reason: REASON },
    });

    // Nothing stands, and the two rows say who and when.
    await expect(statements.getByTestId('renewal-statements-none')).toHaveText(
      ar('m18kNoStatement'),
    );
    const history = statements.getByTestId('renewal-statement-history');
    const taken = history.locator('[data-statement-act="WITHDRAWN"]');
    await expect(taken).toContainText(
      ar('m18kWithdrawnBy', {
        الاسم: 'سامر العبادي',
        الوقت: moment('2027-05-13T10:00:00.000Z'),
      }),
    );
    await expect(taken).toContainText(REASON);
    await expect(
      history.locator('[data-statement-act="STATED"]'),
    ).toContainText(
      ar('m18kStatedBy', { الاسم: 'رنا الخطيب', الوقت: moment(STATED.at) }),
    );
    // It may be recorded again.
    await expect(
      statements.getByTestId('renewal-flag-risk-trigger'),
    ).toBeVisible();
  });

  test('a statement the notice raised says so, one from before says who is not on record, and a reader or an ended renewal is offered no withdrawal', async ({
    page,
  }) => {
    const OLD = { ...STATED, id: 'st-0', byName: null, at: null };
    const both = {
      insurerTermsWorsened: true,
      riskChangedSinceLastRenewal: true,
      statements: [...(withOffer().statements as Json[]), OLD],
    };
    const served = await serve(page, withOffer(both));
    await open(page, ['renewal.read']);
    await tab(page, 'terms').click();
    const statements = page.getByTestId('renewal-statements');
    await expect(
      statements.locator('[data-statement-said-by="TERMS_WORSENED"]'),
    ).toHaveText(
      ar('m18kStatedByNotice', {
        الاسم: 'سامر العبادي',
        الوقت: moment('2027-05-10T09:30:00.000Z'),
      }),
    );
    await expect(
      statements.locator('[data-statement-said-by="RISK_CHANGED"]'),
    ).toHaveText(ar('m18kStatedNotRecorded'));
    await expectAbsentWithin(statements, (s) =>
      s.locator('[data-testid^="renewal-withdraw-"]'),
    );

    // The company's own notice raised it: no employee is named for it.
    const fromPortal = {
      ...both.statements[0],
      raisedByCompany: true,
      byName: null,
    };
    served.set(withOffer({ ...both, statements: [fromPortal, OLD] }));
    await open(page, ['renewal.read']);
    await tab(page, 'terms').click();
    await expect(
      statements.locator('[data-statement-said-by="TERMS_WORSENED"]'),
    ).toHaveText(
      ar('m18kStatedByCompany', { الوقت: moment('2027-05-10T09:30:00.000Z') }),
    );

    served.set(withOffer({ ...both, open: false, status: 'CANCELLED' }));
    await open(page, ALL);
    await tab(page, 'terms').click();
    await expect(
      statements.locator('[data-renewal-statement="terms"]'),
    ).toBeVisible();
    await expectAbsentWithin(statements, (s) =>
      s.locator('[data-testid^="renewal-withdraw-"]'),
    );
  });

  test('the consecutive years are counted from the office’s own renewals; group medical says what is left, with its article', async ({
    page,
  }) => {
    const served = await serve(page, record());
    await open(page, ALL);
    await tab(page, 'terms').click();

    const chain = page.getByTestId('renewal-chain');
    await expect(chain.locator('[data-chain-years="2"]')).toHaveText(
      ar('m18kChainYears', { العدد: 2 }),
    );
    await expect(chain).toContainText(
      ar('m18kChainStopped', { السبب: ar('m18rChainAnotherInsurer') }),
    );
    // Not group medical: nothing is said, rather than a zero.
    await expectAbsentWithin(chain, (s) =>
      s.getByTestId('renewal-chain-group-medical'),
    );

    served.set(
      record({
        chain: {
          consecutiveYears: 3,
          stoppedBy: 'NO_RECORD_BEFORE',
          exemptRenewalsInARow: 2,
          groupMedicalYearsLeft: 1,
          maxYears: 3,
          article: 'المادة ١٥/د/٢',
        },
      }),
    );
    await page.reload();
    await tab(page, 'terms').click();
    const medical = chain.getByTestId('renewal-chain-group-medical');
    await expect(medical).toContainText(
      ar('m18kChainExemptLeft', { الباقي: 1, الحدّ: 3 }),
    );
    await expect(medical.locator('[data-law-article]')).toHaveText(
      'المادة ١٥/د/٢',
    );
  });
});

// ─────────────────────────── the stages and the outcome ───────────────────────────

test.describe('one renewal — its stages and its outcome', () => {
  test('a renewal moves to its next in-between stage; it is never moved to an end, and a refusal is worded beside the stages', async ({
    page,
  }) => {
    let refuse = false;
    const served = await serve(page, record(), {
      answers: () =>
        refuse ? refusal(422, 'RENEWAL_ENDS_BY_ITS_OUTCOME') : undefined,
      next: (sent, current) => ({ ...current, status: sent.body?.toStatus }),
    });
    await open(page, ALL);
    await tab(page, 'outcome').click();

    const move = page.getByTestId('renewal-move');
    // From «قيد التنفيذ» the engine allows «وردت عروض الأسعار» and an end: only the first is offered.
    const offered = move.getByTestId('renewal-move-to');
    await expect(offered).toHaveText([
      ar('m18kMoveTo', { المرحلة: ar('renStatusQuotesObtained') }),
    ]);
    await offered.click();
    await expect(head(page).locator('[data-record-status]')).toHaveText(
      ar('renStatusQuotesObtained'),
    );
    expect(served.sent[0].path).toBe('/renewal-cases/ren-1/transition');
    expect(served.sent[0].body).toEqual({ toStatus: 'QUOTES_OBTAINED' });
    await expect(move.getByTestId('renewal-stage-word')).toHaveText(
      ar('renStatusQuotesObtained'),
    );

    refuse = true;
    await move.getByTestId('renewal-move-to').click();
    await expect(move.getByTestId('renewal-move-error')).toHaveText(
      ar('drRenewalEndsByItsOutcome'),
    );

    // At «قرار العميل» nothing is left but the outcome.
    served.set(record({ status: 'CLIENT_DECISION' }));
    await page.reload();
    await tab(page, 'outcome').click();
    await expect(move.getByTestId('renewal-move-last')).toHaveText(
      ar('m18kMoveLast'),
    );
    await expectAbsentWithin(move, (s) => s.getByTestId('renewal-move-to'));
  });

  test('«جُدّدت» is not offered without a new policy; a lost renewal asks its reason, and «سبب آخر» its note', async ({
    page,
  }) => {
    let refuse: string | null = null;
    const served = await serve(page, record(), {
      answers: () => (refuse ? refusal(422, refuse) : undefined),
      next: (sent, current) => ({
        ...current,
        open: false,
        status: 'LAPSED',
        outcome: 'LOST',
        outcomeReason: sent.body?.reason,
        outcomeNote: sent.body?.note ?? null,
        outcomeAt: '2027-06-01T10:00:00.000Z',
        outcomeByName: 'سامر العبادي',
        nextStep: 'NONE',
      }),
    });
    await open(page, ALL);
    await tab(page, 'outcome').click();
    await expect(page.getByTestId('renewal-outcome-not-yet')).toHaveText(
      ar('m18kOutcomeNotYet'),
    );
    await expect(page.getByTestId('renewal-no-new-policy')).toHaveText(
      ar('m18kOutcomeRenewedNotOffered'),
    );

    await page.getByTestId('renewal-outcome-record').click();
    const panel = page.getByTestId('renewal-outcome-panel');
    const ending = panel.getByTestId('renewal-outcome-ending');
    expect(await anchoredTexts(ending.locator('option'), ending)).toEqual([
      ar('m18kChoose'),
      ar('m18rOutcomeLost'),
      ar('m18rOutcomeNotWanted'),
    ]);
    await expect(
      panel.getByTestId('renewal-outcome-renewed-not-offered'),
    ).toHaveText(ar('m18kOutcomeRenewedNotOffered'));

    // Lost, with no reason chosen: refused at the box, and nothing is sent.
    await ending.selectOption('LOST');
    await panel.getByTestId('renewal-outcome-save').click();
    const reason = panel.getByTestId('renewal-outcome-reason');
    await expect(reason).toHaveAttribute('aria-invalid', 'true');
    await expect(panel).toContainText(
      ar('errChooseFromList', { الخانة: ar('m18kFieldLostReason') }),
    );
    expect(served.sent).toEqual([]);

    // «سبب آخر» asks a note of ten characters.
    await reason.selectOption('OTHER');
    const note = panel.getByTestId('renewal-outcome-note');
    await expect(panel).toContainText(
      ar('m18kOutcomeNoteHintOther', { الحدّ: 10 }),
    );
    await panel.getByTestId('renewal-outcome-save').click();
    await expect(note).toHaveAttribute('aria-invalid', 'true');
    expect(served.sent).toEqual([]);

    // And the api's own two refusals are worded.
    await note.fill('باع العميل المبنى المؤمَّن عليه');
    refuse = 'RENEWAL_LOST_NEEDS_A_REASON';
    await panel.getByTestId('renewal-outcome-save').click();
    await expect(panelRefusal(panel)).toHaveText(
      ar('drRenewalLostNeedsAReason'),
    );
    refuse = 'RENEWAL_LOST_OTHER_NEEDS_A_NOTE';
    await panel.getByTestId('renewal-outcome-save').click();
    await expect(panelRefusal(panel)).toHaveText(
      ar('drRenewalLostOtherNeedsANote'),
    );
    // The new policy was issued while the panel stood open.
    refuse = 'RENEWAL_HAS_A_NEW_POLICY';
    await panel.getByTestId('renewal-outcome-save').click();
    await expect(panelRefusal(panel)).toHaveText(ar('drRenewalHasANewPolicy'));

    refuse = null;
    await panel.getByTestId('renewal-outcome-save').click();
    await expect(panel).toHaveCount(0);
    expect(served.sent.at(-1)?.path).toBe('/renewal-cases/ren-1/outcome');
    expect(served.sent.at(-1)?.body).toEqual({
      outcome: 'LOST',
      reason: 'OTHER',
      note: 'باع العميل المبنى المؤمَّن عليه',
    });

    // The renewal ended: its outcome is what the record says, and no act is left.
    await expect(head(page).locator('[data-record-status]')).toHaveText(
      ar('m18rOutcomeLost'),
    );
    const outcome = page.getByTestId('renewal-outcome');
    await expect(outcome.getByTestId('renewal-outcome-word')).toHaveText(
      ar('m18rOutcomeLost'),
    );
    await expect(outcome.getByTestId('renewal-outcome-reason-line')).toHaveText(
      ar('m18kOutcomeReasonLine', { السبب: ar('m18rLostOther') }),
    );
    await expect(
      outcome.getByTestId('renewal-outcome-note-line'),
    ).toContainText('باع العميل المبنى المؤمَّن عليه');
    await expect(outcome.getByTestId('renewal-outcome-by')).toContainText(
      'سامر العبادي',
    );
    await expect(
      outcome.getByTestId('renewal-outcome-retention'),
    ).toHaveAttribute('href', '/retention-cases');
    await expectAbsentWithin(head(page), (s) =>
      s.getByTestId('renewal-next-step'),
    );
  });

  test('renewing without new quotations asks its written reason, with the two figures, before it is saved', async ({
    page,
  }) => {
    let refuse: { status: number; json: unknown } | null = refusal(
      422,
      'RENEWAL_NEEDS_REASON_FOR_NO_NEW_QUOTATIONS',
      { asked: 1, min: 3 },
    );
    const served = await serve(
      page,
      withOffer({
        newPolicy: { id: 'pol-2', policyNumber: 'POL-2027-0102' },
        nextStep: 'RECORD_OUTCOME',
      }),
      {
        answers: () => refuse ?? undefined,
        next: (sent, current) => ({
          ...current,
          open: false,
          status: 'RENEWED',
          outcome: 'RENEWED_OTHER_INSURER',
          outcomeAt: '2027-06-20T10:00:00.000Z',
          outcomeByName: 'سامر العبادي',
          notRemarketedReason: sent.body?.notRemarketedReason,
          renewedPolicy: {
            id: 'pol-2',
            policyNumber: 'POL-2027-0102',
            insurerName: 'Arab Orient',
            insurerNameAr: 'الشرق العربي للتأمين',
          },
          nextStep: 'NONE',
        }),
      },
    );
    await open(page, ALL);

    await page.getByTestId('renewal-next-step').click();
    const panel = page.getByTestId('renewal-outcome-panel');
    // Its new policy is issued, so it is renewed: the ending is stated, and there is no choice —
    // the api refuses «not renewed» and «not wanted» for it.
    await expect(panel.getByTestId('renewal-outcome-new-policy')).toHaveText(
      ar('m18kOutcomeRenewedNames', { الوثيقة: ltrIsolate('POL-2027-0102') }),
    );
    await expectAbsentWithin(panel, (s) =>
      s.getByTestId('renewal-outcome-ending'),
    );
    // The reason is asked IN the panel, with what was asked of insurers and what is asked for.
    const why = panel.getByTestId('renewal-outcome-not-remarketed');
    await expect(panel).toContainText(
      ar('m18kNotRemarketedHint', { العدد: 1, الحدّ: 3, الأحرف: 10 }),
    );
    await panel.getByTestId('renewal-outcome-save').click();
    await expect(why).toHaveAttribute('aria-invalid', 'true');
    expect(served.sent).toEqual([]);

    // The api's own refusal carries the two figures into its sentence.
    await why.fill('العميل طلب البقاء مع وسيطه وشركته');
    await panel.getByTestId('renewal-outcome-save').click();
    const sentence = ar('drRenewalNeedsReasonForNoNewQuotations', {
      asked: 1,
      min: 3,
    });
    expect(sentence).toContain('1');
    expect(sentence).toContain('3');
    await expect(panelRefusal(panel)).toHaveText(sentence);

    // No policy issued yet, a second recording, a licence not in force: each in its own words.
    refuse = refusal(422, 'RENEWAL_HAS_NO_NEW_POLICY');
    await panel.getByTestId('renewal-outcome-save').click();
    await expect(panelRefusal(panel)).toHaveText(ar('drRenewalHasNoNewPolicy'));
    refuse = refusal(409, 'RENEWAL_OUTCOME_ALREADY_RECORDED');
    await panel.getByTestId('renewal-outcome-save').click();
    await expect(panelRefusal(panel)).toHaveText(
      ar('drRenewalOutcomeAlreadyRecorded'),
    );
    refuse = refusal(422, 'LICENCE_NOT_IN_FORCE');
    await panel.getByTestId('renewal-outcome-save').click();
    await expect(panelRefusal(panel)).toHaveText(ar('drLicenceNotInForce'));

    refuse = null;
    await panel.getByTestId('renewal-outcome-save').click();
    await expect(panel).toHaveCount(0);
    expect(served.sent.at(-1)?.body).toEqual({
      outcome: 'RENEWED',
      notRemarketedReason: 'العميل طلب البقاء مع وسيطه وشركته',
    });

    // Renewed: with which insurer is read off the policy, and the policy opens.
    const outcome = page.getByTestId('renewal-outcome');
    await expect(outcome.getByTestId('renewal-outcome-word')).toHaveText(
      ar('m18rOutcomeRenewedOther'),
    );
    const renewed = outcome.getByTestId('renewal-outcome-renewed-policy');
    await expect(renewed).toContainText('POL-2027-0102');
    await expect(renewed).toContainText('الشرق العربي للتأمين');
    await expect(renewed.locator('a')).toHaveAttribute(
      'href',
      '/policies/pol-2',
    );
    await expect(
      outcome.getByTestId('renewal-outcome-not-remarketed-line'),
    ).toContainText('العميل طلب البقاء مع وسيطه وشركته');
  });

  test('a closed renewal shows its outcome first and offers no act on any tab', async ({
    page,
  }) => {
    await serve(
      page,
      withOffer({
        open: false,
        status: 'CANCELLED',
        outcome: 'NOT_WANTED',
        outcomeAt: '2027-06-10T10:00:00.000Z',
        outcomeByName: 'رنا الخطيب',
        outcomeNote: 'لا يريد التأمين هذه السنة',
        nextStep: 'NONE',
      }),
    );
    await open(page, ALL);

    // It opens on its outcome, which is the first tab.
    await expect(
      page.locator('[data-record-tabs] [data-tab]').first(),
    ).toHaveAttribute('data-tab', 'outcome');
    await expect(tab(page, 'outcome')).toHaveAttribute('aria-selected', 'true');
    const outcome = page.getByTestId('renewal-outcome');
    await expect(outcome.getByTestId('renewal-outcome-word')).toHaveText(
      ar('m18rOutcomeNotWanted'),
    );
    await expect(outcome.getByTestId('renewal-closed-note')).toHaveText(
      ar('m18kClosedNoActs'),
    );
    await expect(head(page).locator('[data-record-status]')).toHaveText(
      ar('m18rOutcomeNotWanted'),
    );

    const main = page.locator('main');
    const acts = [
      'renewal-next-step',
      'renewal-outcome-record',
      'renewal-move-to',
      'renewal-insurer-notice-record',
      'renewal-end-notice-record',
      'renewal-request-record',
      'renewal-flag-terms-trigger',
      'renewal-flag-risk-trigger',
    ];
    for (const key of ['outcome', 'dates', 'request', 'terms']) {
      await tab(page, key).click();
      await expect(tab(page, key)).toHaveAttribute('aria-selected', 'true');
      for (const act of acts) {
        await expectAbsentWithin(main, (s) => s.getByTestId(act));
      }
    }
  });
});

// ──────────────────────────────── who may do what ────────────────────────────────

test.describe('one renewal — what each reader is offered', () => {
  test('a holder of the notices code alone sees the two notice acts — and no outcome, no request form, no statements, no stages', async ({
    page,
  }) => {
    await serve(page, record({ nextStep: 'RECORD_OUTCOME', daysToEnd: -1 }));
    await open(page, NOTICES_ONLY);

    const main = page.locator('main');
    await expect(
      main.getByTestId('renewal-insurer-notice-record'),
    ).toBeVisible();
    await expect(main.getByTestId('renewal-end-notice-record')).toBeVisible();

    // The next step is one he cannot take: it is said in words with the permission it asks, and no button.
    const words = page.getByTestId('renewal-next-step-words');
    await expect(words).toContainText(ar('m18rStepRecordOutcome'));
    await expect(words).toContainText(
      ar('m18kStepNeedsCode', { الصلاحية: permissionNameAr('renewal.manage') }),
    );
    await expect(words).not.toContainText('renewal.manage');
    await expectAbsentWithin(head(page), (s) =>
      s.getByTestId('renewal-next-step'),
    );
    // He holds no code for the customer's file, the policy or the opportunity: names, and no links.
    await expectAbsentWithin(head(page), (s) => s.locator('a[href]'));
    await expect(head(page)).toContainText('شركة ناصر للتجارة');

    await tab(page, 'request').click();
    await expect(page.getByTestId('renewal-request')).toBeVisible();
    await expectAbsentWithin(main, (s) =>
      s.getByTestId('renewal-request-record'),
    );

    await tab(page, 'terms').click();
    await expect(page.getByTestId('renewal-statements')).toBeVisible();
    await expectAbsentWithin(main, (s) =>
      s.getByTestId('renewal-flag-terms-trigger'),
    );
    await expectAbsentWithin(main, (s) =>
      s.getByTestId('renewal-flag-risk-trigger'),
    );

    await tab(page, 'outcome').click();
    await expect(page.getByTestId('renewal-outcome')).toBeVisible();
    await expectAbsentWithin(main, (s) =>
      s.getByTestId('renewal-outcome-record'),
    );
    await expectAbsentWithin(main, (s) => s.getByTestId('renewal-move'));
  });

  test('a reader of renewals who records nothing is offered no act at all', async ({
    page,
  }) => {
    await serve(page, record());
    await open(page, ['renewal.read']);

    const main = page.locator('main');
    await expect(page.getByTestId('renewal-law-dates')).toBeVisible();
    await expect(page.getByTestId('renewal-next-step-words')).toContainText(
      ar('m18kStepNeedsCode', {
        الصلاحية: permissionNameAr('renewal.notice.record'),
      }),
    );
    for (const act of [
      'renewal-next-step',
      'renewal-insurer-notice-record',
      'renewal-end-notice-record',
    ]) {
      await expectAbsentWithin(main, (s) => s.getByTestId(act));
    }
  });

  test('a reader with neither code is refused with the reason, and the api is not asked', async ({
    page,
  }) => {
    const served = await serve(page, record());
    await open(page, NEITHER);

    const refused = page.getByTestId('renewal-record-refused');
    await expect(refused).toContainText(
      ar('permissionRefusalAnyOf', {
        act: ar('m18kRefusalAct'),
        name: ['renewal.read', 'renewal.notice.record']
          .map(permissionNameAr)
          .join('، '),
      }),
    );
    await expect(refused).not.toContainText('renewal.read');
    expect(served.reads()).toBe(0);
  });
});

// ───────────────────────────── when it cannot be shown ─────────────────────────────

test.describe('one renewal — when the record cannot be shown', () => {
  test('a blocked customer’s renewal says so in its own words, and offers no «try again»', async ({
    page,
  }) => {
    let reads = 0;
    await page.route(RECORD_URL, (route) => {
      reads += 1;
      return route.fulfill(refusal(409, 'RECORD_IS_BLOCKED'));
    });
    await open(page, ALL);

    const blocked = page.getByTestId('renewal-record-blocked');
    await expect(blocked).toContainText(ar('drRecordIsBlocked'));
    await expectAbsentWithin(blocked, (s) =>
      s.getByTestId('renewal-record-retry'),
    );
    await expect(page.getByTestId('renewal-record')).toHaveCount(0);
    // Asked once, and not again.
    expect(reads).toBe(1);
  });

  test('a renewal that is not there says so and leads back to the list', async ({
    page,
  }) => {
    await page.route(RECORD_URL, (route) =>
      route.fulfill({
        status: 404,
        json: { statusCode: 404, message: 'Renewal case ren-1 not found.' },
      }),
    );
    await open(page, ALL);

    const gone = page.getByTestId('renewal-record-notFound');
    await expect(gone).toContainText(ar('m18kNotFound'));
    await expect(gone.getByTestId('renewal-record-back')).toHaveAttribute(
      'href',
      '/renewal-cases',
    );
    await expect(gone.getByTestId('renewal-record-back')).toHaveText(
      ar('m18rHomeActOpen'),
    );
  });

  test('while it loads it says so; a fault of the moment is said in Arabic and «حاول مرة أخرى» reads it again', async ({
    page,
  }) => {
    let fail = true;
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(RECORD_URL, async (route) => {
      if (fail) {
        await held;
        return route.fulfill({
          status: 500,
          json: { statusCode: 500, message: 'Internal server error' },
        });
      }
      return route.fulfill({ json: record() });
    });
    await open(page, ALL);

    await expect(
      page
        .locator('main [role="status"]')
        .filter({ hasText: ar('commonLoading') }),
    ).toBeVisible();
    release();
    const failed = page.getByTestId('renewal-record-error');
    await expect(failed).toBeVisible();
    await expect(failed).not.toContainText('Internal server error');
    expect(await failed.innerText()).toMatch(/[\u0600-\u06FF]/);

    fail = false;
    await failed.getByTestId('renewal-record-retry').click();
    await expect(page.getByTestId('renewal-next-step')).toBeVisible();
    await expect(failed).toHaveCount(0);
  });
});

// ─────────────────────────────── at both widths ───────────────────────────────

const LONG_NAME =
  'الشركة الأردنية المتحدة للاستثمارات الصناعية والتجارية والزراعية والخدمات اللوجستية والتوريدات العامة المساهمة الخاصة المحدودة';

for (const width of WIDTHS) {
  test(`${width}px — a very long customer name, every tab and an open panel stay inside the window`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await serve(page, withOffer({ customerLegalName: LONG_NAME }));
    await open(page, ALL);

    await expect(head(page).locator('[data-customer-number]')).toContainText(
      LONG_NAME,
    );
    await expectNoSidewaysScroll(page, `${width}, dates`);

    for (const key of ['request', 'terms', 'outcome']) {
      await tab(page, key).click();
      await expect(tab(page, key)).toHaveAttribute('aria-selected', 'true');
      await expectNoSidewaysScroll(page, `${width}, ${key}`);
    }

    // On a phone a row of the terms is a card: its cell names what it holds.
    await tab(page, 'terms').click();
    const cell = page
      .getByTestId('renewal-terms-table')
      .locator('[data-term-row="2"] td')
      .nth(2);
    await expect(cell).toHaveAttribute(
      'data-cell-label',
      ar('m18kTermsColOffered'),
    );

    await tab(page, 'dates').click();
    await page.getByTestId('renewal-insurer-notice-record').click();
    const panel = page.getByTestId('renewal-insurer-notice-panel');
    await panel
      .getByTestId('renewal-insurer-notice-wishes')
      .selectOption('yes');
    await panel.getByTestId('renewal-insurer-notice-premium').fill('1100.000');
    const save = panel.getByTestId('renewal-insurer-notice-save');
    await save.scrollIntoViewIfNeeded();
    const box = await save.boundingBox();
    expect(box, 'the save button is not drawn').not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(width + 1);
    expect(
      await panel.evaluate((el) => el.scrollWidth - el.clientWidth),
      'the panel scrolls sideways',
    ).toBeLessThanOrEqual(1);
  });
}

// ───────────────────────── the policy's own page ─────────────────────────

test.describe('the policy page — that the customer was told when it ends', () => {
  const NOTICES_URL = `${API}/policies/pol-1/end-notices`;

  const policy = (over: Json = {}): Json => ({
    id: 'pol-1',
    opportunityId: 'opp-1',
    customerId: 'cust-1',
    customer: { id: 'cust-1', legalName: 'شركة ناصر للتجارة' },
    insurerId: 'ins-1',
    insurer: {
      id: 'ins-1',
      name: 'Jordan Insurance',
      nameAr: 'وادي رم للتأمين',
    },
    issuedFromBranch: null,
    policyNumber: 'POL-2026-0451',
    insuranceLine: 'Property All Risks',
    insuranceLineAr: 'الممتلكات',
    status: 'ACTIVE',
    inceptionDate: '2026-07-01T00:00:00.000Z',
    expiryDate: '2027-06-30T00:00:00.000Z',
    requestedPremium: '1000.000',
    issuedPremium: '1000.000',
    premiumVariance: '0.000',
    currency: 'JOD',
    schedules: [],
    contract: {
      content: null,
      parties: [],
      declarations: [],
      coverNote: null,
    },
    documents: [],
    discard: null,
    acceptedCoverage: null,
    checking: null,
    delivery: null,
    issuanceComplete: true,
    checkingComplete: false,
    deliveryComplete: false,
    createdAt: '2026-07-01T00:00:00.000Z',
    updatedAt: '2026-07-01T00:00:00.000Z',
    ...over,
  });

  const NOTICE = {
    id: 'end-1',
    kind: 'INSURER_WISHES_TO_RENEW',
    toldOn: '2027-05-22',
    channel: 'EMAIL',
    messageText: null,
    recordedByName: 'رنا الخطيب',
    recordedAt: '2027-05-22T08:00:00.000Z',
  };

  async function openPolicy(
    page: Page,
    codes: string[],
    over: Json = {},
  ): Promise<void> {
    await mockSignedIn(page, ['policy.read', ...codes]);
    await page.route(`${API}/policies/pol-1`, (route) =>
      route.fulfill({ json: policy(over) }),
    );
    await page.goto('/policies/pol-1');
  }

  test('what he was told is listed beside the dates, and a new notice is recorded and shown after the answer', async ({
    page,
  }) => {
    const toldOn = isoDay(-1);
    const posted: Json[] = [];
    let notices: Json[] = [NOTICE];
    await page.route(NOTICES_URL, (route) => {
      if (route.request().method() === 'POST') {
        const body = route.request().postDataJSON() as Json;
        posted.push(body);
        notices = [
          {
            id: 'end-2',
            ...body,
            messageText: null,
            recordedByName: 'سامر العبادي',
            recordedAt: '2027-05-25T08:00:00.000Z',
          },
          ...notices,
        ];
        return route.fulfill({
          status: 201,
          json: { expiryDate: '2027-06-30', notices },
        });
      }
      return route.fulfill({ json: { expiryDate: '2027-06-30', notices } });
    });
    await openPolicy(page, ['renewal.read', 'renewal.notice.record']);

    // In the details, after the policy's own dates.
    const section = page
      .getByTestId('policy-details')
      .getByTestId('policy-end-notices');
    await expect(section).toContainText(ar('m18kPolicyNoticesHeading'));
    const first = section.locator('[data-end-notice="end-1"]');
    // The wire's kind is said in words.
    await expect(first).toContainText(ar('m18rNoticeKindInsurerIntent'));
    await expect(first).toContainText(
      ar('m18kToldOnBy', {
        التاريخ: day('2027-05-22'),
        الوسيلة: ar('m10ChEmail'),
      }),
    );
    await expect(first).toContainText('رنا الخطيب');
    await expect(section).not.toContainText('INSURER_WISHES_TO_RENEW');

    await section.getByTestId('policy-end-notice-record').click();
    const panel = page.getByTestId('renewal-end-notice-panel');
    await expect(
      panel.getByTestId('renewal-end-notice-kind-stated'),
    ).toContainText(ar('m18rNoticeKindEndDate'));
    await panel.getByTestId('renewal-end-notice-told-on').fill(toldOn);
    await panel
      .getByTestId('renewal-end-notice-channel')
      .selectOption('IN_PERSON');
    await panel.getByTestId('renewal-end-notice-save').click();
    await expect(panel).toHaveCount(0);
    expect(posted).toEqual([
      { kind: 'END_DATE', toldOn, channel: 'IN_PERSON' },
    ]);

    const added = section.locator('[data-end-notice="end-2"]');
    await expect(added).toContainText(ar('m18rNoticeKindEndDate'));
    await expect(added).toContainText(
      ar('m18kToldOnBy', {
        التاريخ: day(toldOn),
        الوسيلة: ar('m10ChInPerson'),
      }),
    );
    expect(await anchoredCount(section.locator('[data-end-notice]'))).toBe(2);
  });

  test('the section stands after the policy’s facts and does not cut them in two', async ({
    page,
  }) => {
    await page.route(NOTICES_URL, (route) =>
      route.fulfill({ json: { expiryDate: '2027-06-30', notices: [NOTICE] } }),
    );
    await openPolicy(page, ['renewal.read']);
    const details = page.getByTestId('policy-details');
    const section = details.getByTestId('policy-end-notices');
    const lastFact = details.getByText(ar('policyIssuedPremiumLabel'));
    await expect(section).toBeVisible();
    await expect(lastFact).toBeVisible();
    const top = await section.boundingBox();
    const fact = await lastFact.boundingBox();
    expect(
      top!.y,
      'the card about telling the customer stands among the policy’s facts',
    ).toBeGreaterThan(fact!.y + fact!.height);
  });

  test('from the policy’s own page he is sent the message about its end date (owner decision 243/2)', async ({
    page,
  }) => {
    const BODY =
      'مرحباً، تنتهي وثيقتك يوم 30/06/2027. تواصل معنا قبل هذا اليوم.';
    const sent: Json[] = [];
    await page.route(NOTICES_URL, (route) =>
      route.fulfill({ json: { expiryDate: '2027-06-30', notices: [] } }),
    );
    await page.route(`${NOTICES_URL}/message**`, (route) =>
      route.fulfill({
        json: {
          mailboxConnected: true,
          hasAddress: true,
          customerId: 'cust-1',
          subject: 'تنتهي وثيقة تأمينك يوم 30/06/2027',
          body: BODY,
        },
      }),
    );
    await page.route(`${NOTICES_URL}/send`, (route) => {
      sent.push(route.request().postDataJSON() as Json);
      return route.fulfill({
        status: 201,
        json: {
          expiryDate: '2027-06-30',
          notices: [{ ...NOTICE, kind: 'END_DATE', messageText: BODY }],
        },
      });
    });
    await openPolicy(page, ['renewal.notice.record']);
    const section = page.getByTestId('policy-end-notices');
    await section.getByTestId('policy-end-notice-record').click();
    const panel = page.getByTestId('renewal-end-notice-panel');
    await panel.getByTestId('renewal-end-notice-way').selectOption('SEND');
    await expect(panel.getByTestId('renewal-send-body')).toHaveValue(BODY);
    await panel.getByTestId('renewal-end-notice-send').click();
    await expect(panel).toHaveCount(0);
    expect(sent).toEqual([
      { kind: 'END_DATE', body: BODY, evenIfArrived: false },
    ]);
    await expect(section.locator('[data-end-notice-text]')).toContainText(
      ar('m18kSentText'),
    );
  });

  test('nothing recorded yet says so and offers the act; a refusal of the api is worded in the panel', async ({
    page,
  }) => {
    await page.route(NOTICES_URL, (route) =>
      route.request().method() === 'POST'
        ? route.fulfill(refusal(422, 'POLICY_HAS_NO_END_DATE_TO_TELL'))
        : route.fulfill({ json: { expiryDate: '2027-06-30', notices: [] } }),
    );
    await openPolicy(page, ['renewal.notice.record']);

    const section = page.getByTestId('policy-end-notices');
    await expect(
      section.getByTestId('policy-end-notices-list-none'),
    ).toHaveText(ar('m18kPolicyNoticesNone'));
    await section.getByTestId('policy-end-notice-record').click();
    const panel = page.getByTestId('renewal-end-notice-panel');
    await panel.getByTestId('renewal-end-notice-told-on').fill(isoDay(-1));
    await panel.getByTestId('renewal-end-notice-channel').selectOption('PHONE');
    await panel.getByTestId('renewal-end-notice-save').click();
    await expect(panelRefusal(panel)).toHaveText(
      ar('drPolicyHasNoEndDateToTell'),
    );
  });

  test('a policy with no end date says so and offers no record', async ({
    page,
  }) => {
    await page.route(NOTICES_URL, (route) =>
      route.fulfill({ json: { expiryDate: null, notices: [] } }),
    );
    await openPolicy(page, ['renewal.read', 'renewal.notice.record'], {
      expiryDate: null,
    });

    const section = page.getByTestId('policy-end-notices');
    await expect(
      section.getByTestId('policy-end-notices-no-end-date'),
    ).toHaveText(ar('m18kPolicyNoticesNoEndDate'));
    await expectAbsentWithin(section, (s) =>
      s.getByTestId('policy-end-notice-record'),
    );
  });

  test('a reader of renewals sees the list and no act; a reader with neither code sees no section, and nothing is asked', async ({
    page,
  }) => {
    let reads = 0;
    await page.route(NOTICES_URL, (route) => {
      reads += 1;
      return route.fulfill({
        json: { expiryDate: '2027-06-30', notices: [NOTICE] },
      });
    });
    await openPolicy(page, ['renewal.read']);
    const section = page.getByTestId('policy-end-notices');
    await expect(section.locator('[data-end-notice="end-1"]')).toBeVisible();
    await expectAbsentWithin(section, (s) =>
      s.getByTestId('policy-end-notice-record'),
    );
    expect(reads).toBe(1);

    await mockSignedIn(page, ['policy.read']);
    await page.reload();
    const details = page.getByTestId('policy-details');
    await expect(details.locator('[data-policy-expiry]')).toBeVisible();
    await expectAbsentWithin(details, (s) =>
      s.getByTestId('policy-end-notices'),
    );
    expect(reads).toBe(1);
  });

  test('a list that does not arrive is said in Arabic with a way forward, and the rest of the policy stands', async ({
    page,
  }) => {
    let fail = true;
    await page.route(NOTICES_URL, (route) =>
      fail
        ? route.fulfill({
            status: 500,
            json: { statusCode: 500, message: 'Internal server error' },
          })
        : route.fulfill({
            json: { expiryDate: '2027-06-30', notices: [NOTICE] },
          }),
    );
    await openPolicy(page, ['renewal.read']);

    const section = page.getByTestId('policy-end-notices');
    const failed = section.getByTestId('policy-end-notices-error');
    await expect(failed).toBeVisible();
    await expect(failed).not.toContainText('Internal server error');
    // The policy's own facts are untouched by it.
    await expect(
      page.getByTestId('policy-details').locator('[data-policy-expiry]'),
    ).toBeVisible();

    fail = false;
    await section.getByTestId('policy-end-notices-retry').click();
    await expect(section.locator('[data-end-notice="end-1"]')).toBeVisible();
    await expect(failed).toHaveCount(0);
  });

  test('390px — the section and its panel stay inside the window', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route(NOTICES_URL, (route) =>
      route.fulfill({ json: { expiryDate: '2027-06-30', notices: [NOTICE] } }),
    );
    await openPolicy(page, ['renewal.read', 'renewal.notice.record']);

    const section = page.getByTestId('policy-end-notices');
    await expect(section.locator('[data-end-notice="end-1"]')).toBeVisible();
    await expectNoSidewaysScroll(page, 'policy, 390');
    const box = await section.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(391);
  });
});
