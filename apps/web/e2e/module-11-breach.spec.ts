import { expect, test, type Page } from '@playwright/test';
import type {
  BreachClock,
  IncidentReport,
} from '../lib/compliance-risk/incident-api';
import { translate, type TranslationKey } from '../lib/i18n/translations';
import { NO_DISCOVERY_TIME } from './fixtures/breach-clocks';
import { expectNone, shellPiecesOutsideWindow } from './support/anchored';

/*
 * MODULE 11 item 10 — the two notices of a breach on the incident's own panel.
 *
 * ⚠️ FIXTURES. What the api counts and refuses is `apps/api/test/module-11-breach.e2e-spec.ts`; here
 * the question is what the reader is told and what goes out when he presses.
 */

const API = 'http://localhost:4000';
const ar = (key: TranslationKey, params?: Record<string, string | number>) =>
  translate('AR', key, params);

const OPEN: BreachClock = {
  hours: 24,
  dueAt: '2026-12-27T08:00:00.000Z',
  givenAt: null,
  standing: 'OPEN',
};
const WITHIN = (hours: number): BreachClock => ({
  hours,
  dueAt: null,
  givenAt: null,
  standing: 'NOT_COUNTED',
});

function incident(part: Partial<IncidentReport> = {}): IncidentReport {
  return {
    id: 'inc-1',
    title: 'رسالة فيها أرقام وطنية وصلت إلى شخص آخر',
    description: 'أُرسل كشف العملاء إلى عنوان خاطئ.',
    severity: 'high',
    status: 'CLASSIFIED',
    occurredAt: '2026-12-26T07:00:00.000Z',
    reportedAt: '2026-12-26T09:00:00.000Z',
    reportedByUserId: 'user-1',
    containedAt: '2026-12-26T10:00:00.000Z',
    impactAssessedAt: '2026-12-26T10:30:00.000Z',
    classification: 'MATERIAL',
    classifiedByDpoUserId: 'user-1',
    seniorManagementCoSignUserId: 'user-9',
    classificationCombinedDutyAct: null,
    seniorManagementNotifiedAt: '2026-12-26T11:00:00.000Z',
    notifiedRegulators: [],
    notifiedAt: null,
    affectedDataSubjectsNotifiedAt: null,
    rootCauseAnalysis: null,
    recoveredAt: null,
    closedAt: null,
    isContainmentOverdue: false,
    containmentActions: [],
    touchesPersonalData: true,
    dataCategoriesAffected: 'أرقام وطنية',
    subjectsAffectedEstimate: 40,
    ...NO_DISCOVERY_TIME,
    ...part,
  } as IncidentReport;
}

const DISCOVERED: Partial<IncidentReport> = {
  discoveredAt: '2026-12-26T08:00:00.000Z',
  breachClocks: {
    state: 'WAITING_FOR_ANSWER',
    people: WITHIN(24),
    unit: WITHIN(72),
  },
};
const LIKELY: Partial<IncidentReport> = {
  ...DISCOVERED,
  seriousHarmLikely: true,
  seriousHarmReason: 'الأرقام الوطنية وصلت إلى شخص غريب.',
  breachClocks: {
    state: 'RUNNING',
    people: OPEN,
    unit: { ...OPEN, hours: 72, dueAt: '2026-12-29T08:00:00.000Z' },
  },
};

async function signIn(page: Page, permissions: string[]) {
  await page.route('**/auth/refresh', (route) =>
    route.fulfill({ status: 200, json: { accessToken: 'fake-access-token' } }),
  );
  await page.route('**/auth/me', (route) =>
    route.fulfill({
      status: 200,
      json: {
        id: 'user-1',
        email: 'dpo@ibms.test',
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
const HANDLER = ['incident.report', 'incident.notify-regulator'];

/** The rows change when a write succeeds, as they do behind the real list. */
async function mockIncidents(page: Page, first: IncidentReport) {
  const held = { row: first, next: first };
  const sent: { path: string; body: Record<string, unknown> }[] = [];
  await page.route(`${API}/incidents**`, (route) => {
    if (route.request().method() === 'GET')
      return route.fulfill({ json: [held.row] });
    sent.push({
      path: new URL(route.request().url()).pathname,
      body: route.request().postDataJSON() as Record<string, unknown>,
    });
    held.row = held.next;
    return route.fulfill({ status: 201, json: held.row });
  });
  return { held, sent };
}

const openIncident = async (page: Page) => {
  await page.goto('/incidents?incident=inc-1');
  await expect(page.getByTestId('breach-inc-1')).toBeVisible();
};
const utc = (page: Page, local: string) =>
  page.evaluate((value) => new Date(value).toISOString(), local);
const clock = (page: Page, key: 'people' | 'unit') =>
  page.locator(`[data-breach-clock="${key}"]`);

test('an old incident says its hour of discovery was not recorded, and takes it once', async ({
  page,
}) => {
  await signIn(page, HANDLER);
  const { held, sent } = await mockIncidents(page, incident());
  held.next = incident(DISCOVERED);
  await openIncident(page);
  await expect(page.getByTestId('breach-no-discovery-inc-1')).toHaveText(
    ar('m11dNoDiscovery'),
  );
  await page.getByTestId('breach-discovery-save').click();
  await expect(page.getByTestId('breach-inc-1')).toContainText(
    ar('errRequired', { الخانة: ar('m11dDiscoveredAtLabel') }),
  );
  await page.getByTestId('breach-discovery-at').fill('2026-12-26T10:00');
  await page.getByTestId('breach-discovery-save').click();
  await expect(page.getByTestId('breach-discovered-inc-1')).toBeVisible();
  expect(sent).toEqual([
    {
      path: '/incidents/inc-1/discovery',
      body: { discoveredAt: await utc(page, '2026-12-26T10:00') },
    },
  ]);
  await expectNone(
    page.getByTestId('breach-discovery-at'),
    page.getByTestId('breach-discovered-inc-1'),
  );
});

test('🔴 unanswered is said as unanswered: both periods show and neither is counting', async ({
  page,
}) => {
  await signIn(page, HANDLER);
  const { held, sent } = await mockIncidents(page, incident(DISCOVERED));
  held.next = incident(LIKELY);
  await openIncident(page);
  await expect(page.getByTestId('breach-harm-inc-1')).toContainText(
    ar('m11dHarmUnanswered'),
  );
  await expect(page.getByText(ar('m11dHarmWaiting'))).toBeVisible();
  await expect(clock(page, 'people')).toContainText(
    ar('m11dClockWithin', { hours: '24' }),
  );
  await expect(clock(page, 'unit')).toContainText(
    ar('m11dClockWithin', { hours: '72' }),
  );
  await expect(clock(page, 'unit')).toHaveAttribute(
    'data-standing',
    'NOT_COUNTED',
  );
  // The paper it comes from is named, and that no article is named.
  await expect(page.getByText(ar('m11dClockSource'))).toBeVisible();

  await page.getByTestId('breach-harm-likely').selectOption('yes');
  await page.getByTestId('breach-harm-reason').fill('قصير');
  await page.getByTestId('breach-harm-save').click();
  expect(sent).toEqual([]);
  await page
    .getByTestId('breach-harm-reason')
    .fill('الأرقام الوطنية وصلت إلى شخص غريب.');
  await page.getByTestId('breach-harm-save').click();
  await expect(clock(page, 'people')).toHaveAttribute('data-standing', 'OPEN');
  expect(sent[0]).toEqual({
    path: '/incidents/inc-1/serious-harm',
    body: { likely: true, reason: 'الأرقام الوطنية وصلت إلى شخص غريب.' },
  });
});

test('a notice is recorded with its time, its channel and its text, to the Unit and never the Council', async ({
  page,
}) => {
  await signIn(page, HANDLER);
  const text = 'نُبلغكم بحادثة وصول كشف عملاء إلى شخص آخر.';
  const { held, sent } = await mockIncidents(page, incident(LIKELY));
  held.next = incident({
    ...LIKELY,
    notifiedRegulators: ['Personal_Data_Protection_Unit'],
    notices: [
      {
        id: 'n-1',
        party: 'DATA_PROTECTION_UNIT',
        givenAt: '2026-12-26T12:00:00.000Z',
        channel: 'بريد إلكتروني',
        text,
        recordedAt: '2026-12-26T12:05:00.000Z',
        recordedByName: 'لينا حداد',
      },
    ],
    breachClocks: {
      state: 'RUNNING',
      people: { ...OPEN, standing: 'OVERDUE' },
      unit: {
        ...OPEN,
        hours: 72,
        givenAt: '2026-12-26T12:00:00.000Z',
        standing: 'GIVEN_IN_TIME',
      },
    },
  });
  await openIncident(page);
  const party = page.getByTestId('breach-notice-party');
  await expect(party.locator('option')).toHaveText([
    ar('m11dNoticePartyChoose'),
    ar('m11dPartyPeople'),
    ar('incRegulatorDataProtectionUnit'),
    ar('incRegulatorCbj'),
    ar('incRegulatorNcsc'),
  ]);
  await party.selectOption('DATA_PROTECTION_UNIT');
  await page.getByTestId('breach-notice-at').fill('2026-12-26T14:00');
  await page.getByTestId('breach-notice-channel').fill('بريد إلكتروني');
  await page.getByTestId('breach-notice-save').click();
  // One box is still empty: nothing goes out and the box says so.
  await expect(page.getByTestId('breach-inc-1')).toContainText(
    ar('errRequired', { الخانة: ar('m11dNoticeText') }),
  );
  expect(sent).toEqual([]);
  await page.getByTestId('breach-notice-text').fill(text);
  await page.getByTestId('breach-notice-save').click();
  const notice = page.locator('[data-breach-notice="DATA_PROTECTION_UNIT"]');
  await expect(notice).toContainText(text);
  await expect(notice).toContainText('لينا حداد');
  expect(sent[0]).toEqual({
    path: '/incidents/inc-1/notices',
    body: {
      party: 'DATA_PROTECTION_UNIT',
      givenAt: await utc(page, '2026-12-26T14:00'),
      channel: 'بريد إلكتروني',
      text,
    },
  });
  await expect(clock(page, 'unit')).toContainText(ar('m11dStandingInTime'));
  // Late is said, and the form that records a notice is still there.
  await expect(clock(page, 'people')).toContainText(ar('m11dStandingOverdue'));
  await expect(page.getByTestId('breach-notice-save')).toBeEnabled();
  await expect(
    page.locator('[data-regulator-told="Personal_Data_Protection_Unit"]'),
  ).toHaveText(ar('incRegulatorDataProtectionUnit'));
});

test('a refusal is said in the panel and what was typed stays', async ({
  page,
}) => {
  await signIn(page, HANDLER);
  await mockIncidents(page, incident(LIKELY));
  await page.route(`${API}/incidents/inc-1/notices`, (route) =>
    route.fulfill({
      status: 422,
      json: {
        statusCode: 422,
        code: 'INCIDENT_NOTICE_BEFORE_DISCOVERY',
        message: 'English from the server',
      },
    }),
  );
  await openIncident(page);
  await page
    .getByTestId('breach-notice-party')
    .selectOption('PEOPLE_CONCERNED');
  await page.getByTestId('breach-notice-at').fill('2026-12-20T14:00');
  await page.getByTestId('breach-notice-channel').fill('هاتف');
  await page.getByTestId('breach-notice-text').fill('نصّ ما قيل لهم');
  await page.getByTestId('breach-notice-save').click();
  await expect(page.getByTestId('breach-error')).toHaveText(
    ar('drIncidentNoticeBeforeDiscovery'),
  );
  await expect(page.getByTestId('breach-notice-text')).toHaveValue(
    'نصّ ما قيل لهم',
  );
});

test('an incident that named the Council still says so, and nobody can choose it now', async ({
  page,
}) => {
  await signIn(page, HANDLER);
  await mockIncidents(
    page,
    incident({ notifiedRegulators: ['Personal_Data_Protection_Council'] }),
  );
  await openIncident(page);
  await expect(
    page.locator('[data-regulator-told="Personal_Data_Protection_Council"]'),
  ).toBeVisible();
  await expect(
    page.getByTestId('breach-notice-party').locator('option'),
  ).toHaveCount(5);
});

test('a reader without the code reads the clocks and records nothing', async ({
  page,
}) => {
  await signIn(page, ['incident.report']);
  await mockIncidents(page, incident(LIKELY));
  await openIncident(page);
  await expect(clock(page, 'people')).toBeVisible();
  await expectNone(
    page.getByTestId('breach-notice-save'),
    page.getByTestId('breach-inc-1'),
  );
  await expectNone(
    page.getByTestId('breach-harm-save'),
    page.getByTestId('breach-inc-1'),
  );
});

test('a new incident is not reported without the hour it was discovered', async ({
  page,
}) => {
  await signIn(page, HANDLER);
  const { sent } = await mockIncidents(page, incident());
  await page.goto('/incidents');
  await page.getByTestId('incident-new').click();
  const box = page.getByTestId('incident-discovered-at');
  await expect(box).toHaveAttribute('required', '');
  await expect(
    page.getByText(ar('m11dDiscoveredAtHint'), { exact: true }),
  ).toBeVisible();
  expect(sent).toEqual([]);
});

for (const width of [1440, 390] as const)
  test(`the panel holds a long text and long names at ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await signIn(page, HANDLER);
    const long = 'نصّ_بلا_مسافات_'.repeat(20);
    await mockIncidents(
      page,
      incident({
        ...LIKELY,
        title: long,
        seriousHarmReason: long,
        notices: [
          {
            id: 'n-1',
            party: 'PEOPLE_CONCERNED',
            givenAt: '2026-12-26T12:00:00.000Z',
            channel: long,
            text: long,
            recordedAt: '2026-12-26T12:05:00.000Z',
            recordedByName: long,
          },
        ],
      } as Partial<IncidentReport>),
    );
    await openIncident(page);
    expect(await shellPiecesOutsideWindow(page)).toEqual([]);
    const over = await page
      .getByTestId('breach-inc-1')
      .evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(over).toBeLessThanOrEqual(1);
  });
