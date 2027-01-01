import { expect, test, type Page } from '@playwright/test';
import type { IncidentReport } from '../lib/compliance-risk/incident-api';
import type { BreachClock } from '../lib/compliance-risk/incident-api';
import { NO_DISCOVERY_TIME } from './fixtures/breach-clocks';
import {
  API,
  ar,
  fits,
  picture,
  signIn,
  WIDTHS,
  writes,
} from './support/closing-1-rights';

/** CLOSING STAGE 1 — an incident as PRIV-FRM-06 and PRIV-SOP-09 have it. FIXTURES, not the api. */
const ALL = [
  'incident.report',
  'incident.contain',
  'incident.classify',
  'incident.notify-regulator',
];
const incident = (part: Partial<IncidentReport> = {}): IncidentReport => ({
  id: 'inc-1',
  title: 'كشف أقساط أُرسل إلى عنوان خاطئ',
  description: 'أُرسل كشف أقساط ثلاثة عملاء إلى بريد موظف سابق.',
  severity: 'medium',
  status: 'IMPACT_ASSESSED',
  reportedAt: '2026-12-26T09:00:00.000Z',
  reportedByUserId: 'user-2',
  containedAt: '2026-12-26T10:00:00.000Z',
  impactAssessedAt: '2026-12-26T10:30:00.000Z',
  classification: 'NOT_YET_CLASSIFIED',
  classifiedByDpoUserId: null,
  seniorManagementCoSignUserId: null,
  classificationCombinedDutyAct: null,
  seniorManagementNotifiedAt: null,
  notifiedRegulators: [],
  notifiedAt: null,
  affectedDataSubjectsNotifiedAt: null,
  rootCauseAnalysis: null,
  recoveredAt: null,
  closedAt: null,
  isContainmentOverdue: false,
  containmentActions: [
    {
      id: 'a-1',
      description: 'سُحب البريد من صندوق المستلم',
      actionTakenByUserId: 'user-1',
      actionTakenByName: 'لينا حداد',
      takenAt: '2026-12-26T10:00:00.000Z',
    },
  ],
  touchesPersonalData: true,
  dataCategoriesAffected: 'أرقام وطنية وأقساط',
  subjectsAffectedEstimate: 3,
  ...NO_DISCOVERY_TIME,
  occurredAt: '2026-12-25T07:00:00.000Z',
  discoveredAt: '2026-12-26T08:00:00.000Z',
  reportedByName: 'سامر العبادي',
  reporterDepartment: 'Claims',
  reporterDepartmentAr: 'المطالبات',
  reporterPhone: '0790000000',
  officerToldAt: '2026-12-26T09:10:00.000Z',
  ...part,
});

async function open(page: Page, first: IncidentReport) {
  const held = { row: first, next: first };
  await page.route(`${API}/incidents**`, (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ json: [held.row] })
      : route.fallback(),
  );
  const sent = await writes(page, '/incidents/', () => {
    held.row = held.next;
    return { status: 201, json: held.row };
  });
  await page.goto('/incidents?incident=inc-1');
  await expect(page.getByTestId('inc-report-inc-1')).toBeVisible();
  return { held, sent };
}

test('the report shows every field of the paper, and who is still to be told is recorded there', async ({
  page,
}) => {
  await signIn(page, ALL);
  const { held, sent } = await open(page, incident());
  const report = page.getByTestId('inc-report-inc-1');
  for (const text of [
    '2026/3',
    'سامر العبادي',
    'المطالبات',
    '0790000000',
    ar('c1pNotRecorded'),
  ])
    await expect(report).toContainText(text);

  held.next = incident({ technicalToldAt: '2026-12-26T09:20:00.000Z' });
  await page.getByTestId('inc-told-save').click();
  await expect(page.getByTestId('inc-told-whom')).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  expect(sent).toEqual([]);
  await page.getByTestId('inc-told-whom').selectOption('TECHNICAL');
  await page.getByTestId('inc-told-at').fill('2026-12-26T12:20');
  await page.getByTestId('inc-told-save').click();
  await expect(page.getByTestId('inc-told-save')).toHaveCount(0);
  expect(sent[0].path).toBe('/incidents/inc-1/told-inside');
  expect(sent[0].body.toldWhom).toBe('TECHNICAL');
});

test('the lighter answer asks why, and then the incident goes on with no notice', async ({
  page,
}) => {
  await signIn(page, ALL);
  const { held, sent } = await open(page, incident());
  held.next = incident({
    status: 'CLASSIFIED',
    classification: 'NON_MATERIAL',
    classificationReason: 'وصل البريد إلى زميل وحُذف',
    seriousHarmLikely: false,
  });
  await page.getByTestId('inc-classify-answer').selectOption('NON_MATERIAL');
  await page.getByTestId('inc-classify-save').click();
  await expect(page.getByTestId('inc-classify-reason')).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  await page
    .getByTestId('inc-classify-reason')
    .fill('وصل البريد إلى زميل وحُذف');
  await page.getByTestId('inc-classify-save').click();
  await expect(page.getByTestId('inc-classification-inc-1')).toContainText(
    'وصل البريد إلى زميل وحُذف',
  );
  expect(sent[0]).toEqual({
    path: '/incidents/inc-1/classify',
    body: {
      classification: 'NON_MATERIAL',
      reason: 'وصل البريد إلى زميل وحُذف',
    },
  });
  await page.getByRole('button', { name: ar('incRecoverButton') }).click();
  await expect.poll(() => sent.at(-1)?.path).toBe('/incidents/inc-1/recover');
  await expect(
    page.getByRole('button', { name: ar('incNotifyRegulatorsButton') }),
  ).toHaveCount(0);
});

const clock = (givenAt: string | null): BreachClock => ({
  hours: 24,
  dueAt: '2026-12-27T08:00:00.000Z',
  givenAt,
  standing: givenAt === null ? 'OVERDUE' : 'GIVEN_IN_TIME',
});
const TOLD = '2026-12-26T12:00:00.000Z';

test('what is owed stands before the recovery and the closing, and each waits for it', async ({
  page,
}) => {
  await signIn(page, ALL);
  const lighter = { classification: 'NON_MATERIAL' } as const;
  const { held } = await open(
    page,
    incident({ ...lighter, status: 'CLASSIFIED' }),
  );
  const owed = page.getByTestId('inc-owed-inc-1').locator('[data-owed]');
  const recover = page.getByRole('button', { name: ar('incRecoverButton') });
  await expect(owed).toHaveText([ar('c1pDrHarmAnswer')]);
  await expect(recover).toBeDisabled();

  const likely = (
    status: 'CLASSIFIED' | 'RECOVERED',
    people: string | null,
    unit: string | null,
  ) =>
    incident({
      ...lighter,
      status,
      seriousHarmLikely: true,
      seriousHarmReason: 'الكشف يحمل أرقاماً وطنية',
      breachClocks: {
        state: 'RUNNING',
        people: clock(people),
        unit: clock(unit),
      },
    });
  const shown = async (row: IncidentReport) => {
    held.row = row;
    await page.reload();
    await expect(page.getByTestId('inc-report-inc-1')).toBeVisible();
  };
  await shown(likely('CLASSIFIED', null, null));
  await expect(owed).toHaveText([ar('c1pDrHarmPeople'), ar('c1pDrHarmNotice')]);
  await expect(recover).toBeDisabled();
  await shown(likely('CLASSIFIED', null, TOLD));
  await expect(owed).toHaveText([ar('c1pDrHarmPeople')]);
  await shown(likely('CLASSIFIED', TOLD, TOLD));
  await expect(owed).toHaveCount(0);
  await expect(recover).toBeEnabled();

  const close = page.getByTestId('incident-close-inc-1');
  await shown(likely('RECOVERED', null, TOLD));
  await expect(page.getByTestId('inc-owed-inc-1')).toContainText(
    ar('c1pIncOwedBeforeClosing'),
  );
  await expect(close).toHaveCount(0);
  await shown(likely('RECOVERED', TOLD, TOLD));
  await expect(close).toBeVisible();
});

test('a doubt is said as one, and is settled from the same place', async ({
  page,
}) => {
  await signIn(page, ALL);
  const { held, sent } = await open(page, incident());
  held.next = incident({
    status: 'CLASSIFIED',
    classification: 'MATERIAL',
    classifiedInDoubt: true,
  });
  await page.getByTestId('inc-classify-answer').selectOption('DOUBT');
  await page.getByTestId('inc-classify-save').click();
  await expect(page.getByText(ar('c1pIncDoubtStands'))).toBeVisible();
  expect(sent[0].body).toEqual({ classification: 'MATERIAL', inDoubt: true });
  await expect(
    page.getByRole('button', { name: ar('incRecoverButton') }),
  ).toHaveCount(0);
  await expect(
    page.getByTestId('inc-classify-answer').locator('option[value="DOUBT"]'),
  ).toHaveCount(0);
});

test('closing asks what is done so that it does not happen again', async ({
  page,
}) => {
  await signIn(page, ALL);
  const { sent } = await open(
    page,
    incident({
      status: 'RECOVERED',
      classification: 'NON_MATERIAL',
      seriousHarmLikely: false,
    }),
  );
  await page
    .getByRole('textbox', { name: ar('incRootCauseAria') })
    .fill('عنوان محفوظ لموظف سابق');
  await page.getByTestId('incident-close-inc-1').click();
  await expect(page.getByTestId('incident-corrective')).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  await page
    .getByTestId('incident-corrective')
    .fill('تُراجَع العناوين كل ثلاثة أشهر');
  await page.getByTestId('incident-close-inc-1').click();
  await expect
    .poll(() => sent.at(-1)?.body)
    .toEqual({
      rootCauseAnalysis: 'عنوان محفوظ لموظف سابق',
      correctiveActions: 'تُراجَع العناوين كل ثلاثة أشهر',
    });
});

for (const width of WIDTHS)
  test(`the panel and the report hold at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await signIn(page, ALL);
    await open(
      page,
      incident({
        status: 'CLASSIFIED',
        classification: 'MATERIAL',
        classifiedInDoubt: true,
        eradicationNote: 'حُذف العنوان القديم من دفتر العناوين',
      }),
    );
    await fits(page, 'the incident');
    await page.getByTestId('inc-report-inc-1').scrollIntoViewIfNeeded();
    await picture(page, 'incident-report');
    await page.getByTestId('inc-classify-answer').scrollIntoViewIfNeeded();
    await picture(page, 'incident-classify');
    await page.goto('/incidents');
    await page.getByTestId('incident-new').click();
    await page.getByTestId('incident-occurred-at').scrollIntoViewIfNeeded();
    await fits(page, 'the new report');
    await picture(page, 'incident-new');
  });
