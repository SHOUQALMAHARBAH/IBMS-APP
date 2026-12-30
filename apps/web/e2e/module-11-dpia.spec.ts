import { expect, test, type Page, type Route } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { choosePaper, mockPapers } from './support/paper';
import { DPIA_OFFICIAL_FORM } from './support/dpia-official-form';
import type {
  DpiaAssessment,
  DpiaAssessmentPage,
  DpiaListItem,
  DpiaMeasure,
  DpiaMissing,
  DpiaOfficer,
  DpiaRisk,
  DpiaSignature,
  DpiaSignatureRow,
} from '../lib/pdpl/dpia-assessment-api';
import { DPIA_SECTIONS } from '../lib/pdpl/dpia-draft';
import { permissionRefusal } from '../lib/i18n/permission-refusal';
import { translate, type TranslationKey } from '../lib/i18n/translations';
import { formatDate } from '../lib/i18n/format';
import {
  anchoredCount,
  expectNone,
  shellPiecesOutsideWindow,
} from './support/anchored';

/*
 * MODULE 11 item 9 — the directorate's form on the screen.
 *
 * ⚠️ FIXTURES: every answer is made up by the small api below. The form's words are the REAL ones,
 * read from the api's own source, because the claim is that the frame holds them and nothing else.
 */

const API = 'http://localhost:4000';
const WIDTHS = [1440, 390] as const;
const ar = (key: TranslationKey, params?: Record<string, string | number>) =>
  translate('AR', key, params);

const ROWS = Object.keys(
  DPIA_OFFICIAL_FORM.documentation.rows,
) as DpiaSignatureRow[];
const FORM = { ...DPIA_OFFICIAL_FORM, signatureRows: ROWS };

const ALL = [
  'dpia-assessment.read',
  'dpia-assessment.manage',
  'dpia-assessment.sign',
];

async function signIn(
  page: Page,
  permissions: string[],
  mode: 'SEGREGATED' | 'COMBINED' = 'SEGREGATED',
) {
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
        dutySegregationMode: mode,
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

const TEXT_BOXES = [
  'controllerPhones',
  'controllerEmail',
  'officerName',
  'officerPhones',
  'officerEmail',
  'need',
  'processingNature',
  'processingScope',
  'processingContext',
  'processingPurposes',
  'consultation',
  'complianceProcedures',
] as const;

const RISK: DpiaRisk = {
  description: 'اطّلاع من لا يحقّ له على صور الهويات',
  likelihood: 'POSSIBLE',
  severity: 'MAJOR',
  result: 'MEDIUM',
};
const MEASURE: DpiaMeasure = {
  riskNature: 'اطّلاع من لا يحقّ له على صور الهويات',
  measures: 'تشفير الملفات وحصر فتحها بموظفين مسمّين',
  effect: 'REDUCED',
  residualRisk: 'LOW',
  approved: true,
};

function assessment(part: Partial<DpiaAssessment> = {}): DpiaAssessment {
  const empty = Object.fromEntries(TEXT_BOXES.map((b) => [b, null])) as Record<
    (typeof TEXT_BOXES)[number],
    null
  >;
  return {
    id: 'dpia-1',
    subject: 'أرشفة صور هويات العملاء',
    stage: 'WRITING',
    signedRows: 0,
    createdByName: 'لينا حداد',
    createdAt: '2026-12-20T09:00:00.000Z',
    completedAt: null,
    ...empty,
    controllerName: 'مكتب النور للوساطة',
    risks: [],
    measures: [],
    missing: [...TEXT_BOXES, 'risks', 'measures'],
    signatures: [],
    updatedAt: '2026-12-20T09:00:00.000Z',
    copiedFrom: null,
    copies: [],
    screening: null,
    ...part,
  };
}

/** Every box and both tables filled. */
const FILLED: Partial<DpiaAssessment> = {
  ...Object.fromEntries(TEXT_BOXES.map((b) => [b, 'نصّ مكتوب'])),
  controllerEmail: 'office@example.test',
  officerEmail: 'dpo@example.test',
  risks: [RISK],
  measures: [MEASURE],
  missing: [],
};

function signature(
  row: DpiaSignatureRow,
  part: Partial<DpiaSignature> = {},
): DpiaSignature {
  return {
    row,
    signedByUserId: 'user-9',
    nameShown: 'سامر العلي',
    jobShown: 'مدير المكتب',
    notes: null,
    summary: null,
    signedAt: '2026-12-22T09:00:00.000Z',
    combinedDutyAct: null,
    onPaper: null,
    ...part,
  };
}

const refused = (code: string, status = 422) => ({
  status,
  json: { statusCode: status, code, message: 'English from the server' },
});

/** Owner decision 242/5: the reader is the office's recorded officer unless a test says otherwise. */
const OFFICER_IS_READER: DpiaOfficer = {
  placement: 'INSIDE',
  fullName: 'لينا حداد',
  hasAccount: true,
  isReader: true,
};

/** A small api that remembers what it was sent, so that «saved» is read back and not assumed. */
async function mockRecord(
  page: Page,
  start: DpiaAssessment,
  officer: DpiaOfficer | null = OFFICER_IS_READER,
) {
  const held = {
    record: start,
    refuseNextSave: null as string | null,
    officer,
  };
  const sent: Record<string, unknown>[] = [];
  let clock = 0;
  const stamp = () =>
    `2026-12-21T09:00:${String(++clock).padStart(2, '0')}.000Z`;
  await page.route(`${API}/dpia-assessments/**`, async (route: Route) => {
    const path = new URL(route.request().url()).pathname;
    const method = route.request().method();
    if (path.endsWith('/official-form')) return route.fulfill({ json: FORM });
    if (method === 'GET' && path.endsWith('/sheet'))
      return route.fulfill({
        contentType: 'application/pdf',
        body: '%PDF-1.4 fixture',
      });
    if (method === 'GET' && path.endsWith('/officer-paper'))
      return route.fulfill({
        contentType: 'application/pdf',
        body: '%PDF-1.4 the paper the officer signed',
      });
    if (method === 'GET')
      return route.fulfill({
        json: {
          assessment: held.record,
          signer: { nameShown: 'لينا حداد', jobShown: 'مراقب حماية البيانات' },
          officer: held.officer,
        },
      });
    if (path.endsWith('/copy')) {
      // Owner decision 242/6: a new draft with the closed one's content and none of its rows.
      held.record = {
        ...held.record,
        id: 'dpia-2',
        stage: 'WRITING',
        completedAt: null,
        signatures: [],
        signedRows: 0,
        copies: [],
        copiedFrom: {
          id: held.record.id,
          subject: held.record.subject,
          createdAt: held.record.createdAt,
        },
        updatedAt: stamp(),
      };
      return route.fulfill({ status: 201, json: held.record });
    }
    const body = route.request().postDataJSON() as Record<string, unknown>;
    sent.push(body);
    if (held.refuseNextSave) {
      const code = held.refuseNextSave;
      held.refuseNextSave = null;
      return route.fulfill(refused(code, 409));
    }
    if (method === 'PATCH') {
      const { openedAt, ...section } = body;
      if (openedAt !== held.record.updatedAt)
        return route.fulfill(refused('DPIA_CHANGED_SINCE_OPENED', 409));
      const next = { ...held.record, ...section, updatedAt: stamp() };
      const missing = (
        [...TEXT_BOXES, 'risks', 'measures'] as DpiaMissing[]
      ).filter((m) =>
        m === 'risks' || m === 'measures' ? next[m].length === 0 : !next[m],
      );
      held.record = { ...next, missing };
    } else if (path.endsWith('/complete')) {
      held.record = {
        ...held.record,
        stage: 'SIGNING',
        completedAt: stamp(),
        updatedAt: stamp(),
      };
    } else if (path.endsWith('/officer-paper')) {
      const signatures = [
        ...held.record.signatures,
        signature('OFFICER_RECOMMENDATION', {
          signedByUserId: 'user-1',
          nameShown: held.officer?.fullName ?? '',
          jobShown: String(body.jobShown),
          summary: String(body.summary),
          onPaper: {
            uploadedByName: 'لينا حداد',
            uploadedAt: '2026-12-23T09:00:00.000Z',
          },
        }),
      ];
      held.record = {
        ...held.record,
        signatures,
        signedRows: signatures.length,
        stage: signatures.length === ROWS.length ? 'SIGNED' : 'SIGNING',
      };
    } else if (path.endsWith('/signatures')) {
      const row = body.row as DpiaSignatureRow;
      const signatures = [
        ...held.record.signatures,
        signature(row, {
          signedByUserId: 'user-1',
          nameShown: 'لينا حداد',
          jobShown: String(body.jobShown),
          notes: (body.notes as string | undefined) ?? null,
          summary: (body.summary as string | undefined) ?? null,
          combinedDutyAct: body.combinedDutyReason
            ? {
                id: 'act-1',
                at: stamp(),
                actorUserId: 'user-1',
                reason: String(body.combinedDutyReason),
                pair: 'DpiaSignature_second_row',
                roles: ['مدير المكتب'],
                hatAmbiguous: false,
              }
            : null,
        }),
      ];
      held.record = {
        ...held.record,
        signatures,
        signedRows: signatures.length,
        stage: signatures.length === ROWS.length ? 'SIGNED' : 'SIGNING',
      };
    }
    return route.fulfill({ json: held.record });
  });
  return { held, sent };
}

const open = (page: Page) => page.goto('/dpia-assessments/dpia-1');
const tab = (page: Page, key: TranslationKey) =>
  page
    .locator('[data-record-tabs]')
    .getByRole('tab', { name: ar(key), exact: true });
const box = (page: Page, name: string) => page.getByTestId(`dpia-box-${name}`);
const frame = (page: Page) => page.locator('[data-official-form]');

async function fits(page: Page, what: string) {
  expect(await shellPiecesOutsideWindow(page), `${what}: too wide`).toEqual([]);
  const overflow = await page.evaluate(() => {
    const col = document.querySelector('[data-app-content]');
    return col ? col.scrollWidth - col.clientWidth : -1;
  });
  expect(overflow, `${what}: the content scrolls sideways`).toBeGreaterThan(-1);
  expect(overflow, `${what}: the content scrolls sideways`).toBeLessThanOrEqual(
    1,
  );
}

/** Every string of the form, longest first, so that a short one never breaks a long one. */
function formStrings(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (value === null || typeof value !== 'object') return [];
  return Object.values(value).flatMap(formStrings);
}
const OFFICIAL = formStrings(DPIA_OFFICIAL_FORM).sort(
  (a, b) => b.length - a.length,
);
const flat = (text: string) => text.replace(/\s+/g, ' ').trim();

test.describe('the form is the directorate’s and nothing else', () => {
  test('🔴 every section shows the form’s words, and the frame holds no word of ours', async ({
    page,
  }) => {
    await signIn(page, ALL);
    await mockRecord(page, assessment({ risks: [RISK], measures: [MEASURE] }));
    await open(page);
    const everything: string[] = [];
    for (const section of DPIA_SECTIONS) {
      await tab(page, section.labelKey).click();
      await expect(tab(page, section.labelKey)).toHaveAttribute(
        'aria-selected',
        'true',
      );
      await expect(frame(page)).toBeVisible();
      const shown = flat(await frame(page).innerText());
      everything.push(shown);
      let rest = shown;
      for (const words of OFFICIAL) rest = rest.split(flat(words)).join(' ');
      // What an empty box needs to be read at all, and the star of a box that must be filled.
      for (const ours of [ar('m11dDpiaEmptyBox'), ar('m11dDpiaChoose'), '*'])
        rest = rest.split(ours).join(' ');
      expect(flat(rest), `${section.id}: words that are not the form’s`).toBe(
        '',
      );
    }
    // …and nothing of the form is left out. A closed list's other values stand in its open list.
    const closedLists = [
      ...formStrings(DPIA_OFFICIAL_FORM.risks.likelihood.values),
      ...formStrings(DPIA_OFFICIAL_FORM.risks.severity.values),
      ...formStrings(DPIA_OFFICIAL_FORM.risks.result.values),
      ...formStrings(DPIA_OFFICIAL_FORM.measures.effect.values),
      ...formStrings(DPIA_OFFICIAL_FORM.measures.residualRisk.values),
      ...formStrings(DPIA_OFFICIAL_FORM.measures.approved.values),
    ];
    // These two are printed beside a row once it is signed; the signing test reads them.
    const atSigning: string[] = [
      DPIA_OFFICIAL_FORM.documentation.notes,
      DPIA_OFFICIAL_FORM.documentation.summary,
    ];
    const all = everything.join(' ');
    const absent = OFFICIAL.filter(
      (words) =>
        !closedLists.includes(words) &&
        !atSigning.includes(words) &&
        !all.includes(flat(words)),
    );
    expect(absent).toEqual([]);
  });

  test('a closed list offers the form’s own values and starts unanswered', async ({
    page,
  }) => {
    await signIn(page, ALL);
    await mockRecord(page, assessment());
    await open(page);
    await tab(page, 'm11dTabRisks').click();
    await expect(page.getByText(ar('m11dDpiaNoRisks'))).toBeVisible();
    await page.getByTestId('dpia-add-row').click();
    const likelihood = page.getByTestId('dpia-risk-0-likelihood');
    await expect(likelihood).toHaveValue('');
    await expect(likelihood.locator('option')).toHaveText([
      ar('m11dDpiaChoose'),
      ...Object.values(DPIA_OFFICIAL_FORM.risks.likelihood.values),
    ]);
  });
});

test.describe('writing it, section by section', () => {
  test('a section is saved alone and reads back; an unsaved one is named', async ({
    page,
  }) => {
    await signIn(page, ALL);
    const { sent } = await mockRecord(page, assessment());
    await open(page);
    await tab(page, 'm11dTabNeed').click();
    await box(page, 'need').fill('نجمع صور الهويات لإثبات الشخصية.');
    await expect(page.locator('[data-dpia-unsaved]')).toContainText(
      ar('m11dTabNeed'),
    );
    await tab(page, 'm11dTabConsultation').click();
    await box(page, 'consultation').fill('استشرنا المحامي.');
    await expect(page.locator('[data-dpia-unsaved]')).toContainText(
      ar('m11dTabConsultation'),
    );
    await page.getByTestId('dpia-save').click();
    await expect(page.getByText(ar('m11dDpiaSaved'))).toBeVisible();
    // Only the section on the screen went out, and the other one is still waiting.
    expect(Object.keys(sent[0]).sort()).toEqual(['consultation', 'openedAt']);
    await expect(page.locator('[data-dpia-unsaved]')).toContainText(
      ar('m11dTabNeed'),
    );
    await tab(page, 'm11dTabNeed').click();
    await expect(box(page, 'need')).toHaveValue(
      'نجمع صور الهويات لإثبات الشخصية.',
    );
    await page.getByTestId('dpia-save').click();
    await expect(page.getByText(ar('m11dDpiaSaved'))).toBeVisible();
    await page.reload();
    await tab(page, 'm11dTabNeed').click();
    await expect(box(page, 'need')).toHaveValue(
      'نجمع صور الهويات لإثبات الشخصية.',
    );
  });

  test('a row of the table goes out whole, and an unanswered list stops it at the box', async ({
    page,
  }) => {
    await signIn(page, ALL);
    const { sent } = await mockRecord(page, assessment());
    await open(page);
    await tab(page, 'm11dTabMeasures').click();
    await page.getByTestId('dpia-add-row').click();
    await page
      .getByTestId('dpia-measure-0-riskNature')
      .fill(MEASURE.riskNature);
    await page.getByTestId('dpia-measure-0-measures').fill(MEASURE.measures);
    await page.getByTestId('dpia-measure-0-effect').selectOption('REDUCED');
    await page.getByTestId('dpia-measure-0-residualRisk').selectOption('LOW');
    await page.getByTestId('dpia-save').click();
    await expect(page.getByTestId('dpia-section')).toContainText(
      ar('errChooseFromList', {
        الخانة: DPIA_OFFICIAL_FORM.measures.approved.label,
      }),
    );
    expect(sent).toEqual([]);
    await page.getByTestId('dpia-measure-0-approved').selectOption('YES');
    await page.getByTestId('dpia-save').click();
    await expect(page.getByText(ar('m11dDpiaSaved'))).toBeVisible();
    expect(sent[0].measures).toEqual([MEASURE]);
  });

  test('🔴 two people in one box: the second save is refused, nothing typed is lost, both texts are shown', async ({
    page,
  }) => {
    await signIn(page, ALL);
    const { held } = await mockRecord(page, assessment());
    await open(page);
    await tab(page, 'm11dTabNeed').click();
    await box(page, 'need').fill('ما كتبته أنا');
    held.record = {
      ...held.record,
      need: 'ما كتبه زميلي',
      updatedAt: '2026-12-21T08:00:00.000Z',
    };
    await page.getByTestId('dpia-save').click();
    await expect(page.getByText(ar('drDpiaChangedSinceOpened'))).toBeVisible();
    await expect(box(page, 'need')).toHaveValue('ما كتبته أنا');
    await page.getByTestId('dpia-open-latest').click();
    await expect(page.getByText(ar('m11dDpiaLatestOpened'))).toBeVisible();
    await expect(box(page, 'need')).toHaveValue('ما كتبته أنا');
    const theirs = page.locator('[data-dpia-theirs="need"]');
    await expect(theirs).toContainText('ما كتبه زميلي');
    await page.getByTestId('dpia-take-need').click();
    await expect(box(page, 'need')).toHaveValue('ما كتبه زميلي');
  });

  test('what was typed survives another screen and a save that failed', async ({
    page,
  }) => {
    await signIn(page, ALL);
    await mockRecord(page, assessment());
    await page.route(`${API}/dpia-assessments?**`, (route) =>
      route.fulfill({ json: listOf([assessment()]) }),
    );
    await open(page);
    await tab(page, 'm11dTabNeed').click();
    await box(page, 'need').fill('نصّ لم يُحفظ بعد');
    await page.route(`${API}/dpia-assessments/dpia-1`, (route) =>
      route.request().method() === 'PATCH'
        ? route.fulfill({ status: 500, json: { statusCode: 500 } })
        : route.fallback(),
    );
    await page.getByTestId('dpia-save').click();
    await expect(page.locator('[data-app-content]')).toContainText(
      ar('m11dDpiaUnsaved', { sections: ar('m11dTabNeed') }),
    );
    await expect(box(page, 'need')).toHaveValue('نصّ لم يُحفظ بعد');
    await page
      .getByRole('link', { name: ar('navDpiaAssessments') })
      .last()
      .click();
    // Owner decision 242/6: leaving with unsaved text asks first. What was typed is still kept.
    await page
      .getByTestId('dpia-unsaved-leave')
      .getByRole('button', { name: ar('m18bUnsavedLeave') })
      .click();
    await expect(page.getByTestId('dpia-new')).toBeVisible();
    await page.getByRole('link', { name: assessment().subject }).click();
    await tab(page, 'm11dTabNeed').click();
    await expect(box(page, 'need')).toHaveValue('نصّ لم يُحفظ بعد');
  });
});

test.describe('closing it, signing it, printing it', () => {
  test('it is not closed over an empty section, and the section is one press away', async ({
    page,
  }) => {
    await signIn(page, ALL);
    await mockRecord(
      page,
      assessment({ ...FILLED, risks: [], missing: ['risks'] }),
    );
    await open(page);
    await page.getByTestId('dpia-close').click();
    const panel = page.getByTestId('dpia-close-panel');
    await expect(panel).toContainText(ar('m11dDpiaCloseMissing'));
    await expectNone(page.getByTestId('dpia-close-confirm'), panel);
    await panel.locator('[data-dpia-go-to="risks"]').click();
    await expect(tab(page, 'm11dTabRisks')).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  test('closed, its text is read and no longer written; the officer signs his row with his recommendation', async ({
    page,
  }) => {
    await signIn(page, ALL);
    const { sent } = await mockRecord(page, assessment(FILLED));
    await open(page);
    await page.getByTestId('dpia-close').click();
    await expect(page.getByTestId('dpia-close-panel')).toContainText(
      ar('m11dDpiaCloseExplain'),
    );
    await page.getByTestId('dpia-close-confirm').click();
    await expect(page.locator('[data-record-status]')).toHaveText(
      ar('m11dDpiaStageSigning'),
    );
    await tab(page, 'm11dTabNeed').click();
    await expect(frame(page)).toContainText('نصّ مكتوب');
    await expectNone(box(page, 'need'), frame(page));

    await page.getByTestId('dpia-sign').click();
    const panel = page.getByTestId('dpia-sign-panel');
    await expect(page.getByTestId('dpia-sign-job')).toHaveValue(
      'مراقب حماية البيانات',
    );
    await expectNone(page.getByTestId('dpia-sign-summary'), panel);
    await page
      .getByTestId('dpia-sign-row')
      .selectOption('OFFICER_RECOMMENDATION');
    await page.getByTestId('dpia-sign-confirm').click();
    await expect(panel).toContainText(
      ar('errRequired', { الخانة: DPIA_OFFICIAL_FORM.documentation.summary }),
    );
    await page.getByTestId('dpia-sign-summary').fill('يُعتمد مع التشفير.');
    await page.getByTestId('dpia-sign-notes').fill('يُراجع بعد سنة.');
    await page.getByTestId('dpia-sign-confirm').click();
    await expect(panel).toBeHidden();
    expect(sent[1]).toEqual({
      row: 'OFFICER_RECOMMENDATION',
      jobShown: 'مراقب حماية البيانات',
      summary: 'يُعتمد مع التشفير.',
      notes: 'يُراجع بعد سنة.',
    });
    const row = page.locator('[data-form-row="OFFICER_RECOMMENDATION"]');
    await expect(row).toContainText('لينا حداد');
    await expect(row).toContainText('يُعتمد مع التشفير.');
    await expect(row).toContainText(DPIA_OFFICIAL_FORM.documentation.notes);
    await expect(row).toContainText(DPIA_OFFICIAL_FORM.documentation.summary);
  });

  test('🔴 one person does not sign two rows in an office that did not declare it', async ({
    page,
  }) => {
    await signIn(page, ALL);
    await mockRecord(
      page,
      assessment({
        ...FILLED,
        stage: 'SIGNING',
        signedRows: 1,
        signatures: [
          signature('MEASURES_APPROVED', { signedByUserId: 'user-1' }),
        ],
      }),
    );
    await open(page);
    await page.getByTestId('dpia-sign').click();
    await expect(page.getByTestId('dpia-sign-refused')).toHaveText(
      ar('m11dDpiaSignRefused'),
    );
    await expectNone(
      page.getByTestId('dpia-sign-confirm'),
      page.getByTestId('dpia-sign-panel'),
    );
  });

  test('🔴 in an office that declared it, the second row takes a reason, and the reason stands outside the form', async ({
    page,
  }) => {
    await signIn(page, ALL, 'COMBINED');
    const { sent } = await mockRecord(
      page,
      assessment({
        ...FILLED,
        stage: 'SIGNING',
        signedRows: 1,
        signatures: [
          signature('MEASURES_APPROVED', { signedByUserId: 'user-1' }),
        ],
      }),
    );
    await open(page);
    await page.getByTestId('dpia-sign').click();
    await page
      .getByTestId('dpia-sign-row')
      .selectOption('RESIDUAL_RISKS_APPROVED');
    await expect(page.getByTestId('dpia-sign-confirm')).toBeDisabled();
    await page
      .getByTestId('combined-duty-reason-dpia-1')
      .fill('المكتب من شخص واحد');
    await page.getByTestId('dpia-sign-confirm').click();
    await expect(page.getByTestId('dpia-sign-panel')).toBeHidden();
    expect(sent[0].combinedDutyReason).toBe('المكتب من شخص واحد');
    const fact = page.locator('[data-dpia-signature-facts]');
    await expect(fact).toContainText('المكتب من شخص واحد');
    await expect(
      page.locator('[data-form-row="RESIDUAL_RISKS_APPROVED"]'),
    ).toContainText('لينا حداد');
    await expectNone(
      frame(page).getByText('المكتب من شخص واحد'),
      page.locator('[data-form-row="RESIDUAL_RISKS_APPROVED"]'),
    );
  });

  test('the sheet is downloaded under the name of its subject', async ({
    page,
  }) => {
    await signIn(page, ['dpia-assessment.read']);
    await mockRecord(page, assessment());
    await open(page);
    const [file] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('dpia-print').click(),
    ]);
    expect(file.suggestedFilename()).toBe(`${assessment().subject}.pdf`);
  });
});

/*
 * MODULE 18, WHAT WAS LEFT OF MODULE 11 — OWNER DECISION 242, items 5 and 6. What the api refuses is
 * proved in `module-18-left-b.e2e-spec.ts`; this is what the screen offers, says and sends.
 */
const CLOSED: Partial<DpiaAssessment> = {
  ...FILLED,
  stage: 'SIGNING',
  completedAt: '2026-12-21T09:00:00.000Z',
};
const OUTSIDE_OFFICER: DpiaOfficer = {
  placement: 'OUTSIDE',
  fullName: 'سامر النجار',
  hasAccount: false,
  isReader: false,
};
const officerRow = (page: Page) => page.locator('[data-dpia-officer-row]');
const leaveDialog = (page: Page) => page.getByTestId('dpia-unsaved-leave');

test.describe('the officer’s row is the officer’s (owner decision 242/5)', () => {
  test('🔴 nobody else is offered it: no officer, no account, another person — each says what to do', async ({
    page,
  }) => {
    await signIn(page, ALL);
    const { held } = await mockRecord(page, assessment(CLOSED), null);
    const openSignatures = async () => {
      await open(page);
      await tab(page, 'm11dTabSignatures').click();
      await expect(officerRow(page)).toBeVisible();
    };
    const notOffered = async () => {
      await page.getByTestId('dpia-sign').click();
      const panel = page.getByTestId('dpia-sign-panel');
      await expect(page.getByTestId('dpia-sign-row')).toBeVisible();
      await expectNone(
        page
          .getByTestId('dpia-sign-row')
          .locator('option[value="OFFICER_RECOMMENDATION"]'),
        panel,
      );
    };

    // Nobody is recorded: said, with the way to the officer's record.
    await openSignatures();
    await expect(officerRow(page)).toHaveAttribute(
      'data-dpia-officer-row',
      'none',
    );
    await expect(officerRow(page)).toContainText(ar('m18bDpiaOfficerNone'));
    await expect(page.getByTestId('dpia-officer-record')).toHaveAttribute(
      'href',
      '/office-staff?tab=officer',
    );
    await notOffered();
    await fits(page, 'no officer recorded');

    // Recorded from inside the office, and his record names no account.
    held.officer = { ...OFFICER_IS_READER, hasAccount: false, isReader: false };
    await openSignatures();
    await expect(officerRow(page)).toHaveAttribute(
      'data-dpia-officer-row',
      'no-account',
    );
    await expect(officerRow(page)).toContainText(
      ar('m18bDpiaOfficerNoAccount', { الاسم: 'لينا حداد' }),
    );
    await expect(page.getByTestId('dpia-officer-record')).toBeVisible();
    await notOffered();

    // Recorded with his account, and the reader is somebody else.
    held.officer = { ...OFFICER_IS_READER, isReader: false };
    await openSignatures();
    await expect(officerRow(page)).toContainText(
      ar('m18bDpiaOfficerSignsHimself', { الاسم: 'لينا حداد' }),
    );
    await expectNone(page.getByTestId('dpia-officer-paper'), officerRow(page));
    await notOffered();

    // The officer himself: the row is in his list.
    held.officer = OFFICER_IS_READER;
    await openSignatures();
    await expect(officerRow(page)).toContainText(ar('m18bDpiaOfficerIsYou'));
    await page.getByTestId('dpia-sign').click();
    await page
      .getByTestId('dpia-sign-row')
      .selectOption('OFFICER_RECOMMENDATION');
    await expect(page.getByTestId('dpia-sign-summary')).toBeVisible();
  });

  test('the bell opens the panel of the officer’s paper that was left behind', async ({
    page,
  }) => {
    await signIn(page, ALL);
    await mockRecord(page, assessment(CLOSED), OUTSIDE_OFFICER);
    const papers = await mockPapers(page, undefined, [
      { id: 'left-behind', fileName: 'توصية.pdf', boxName: 'officerPaper' },
    ]);
    await open(page);
    const { pathname } = new URL(page.url());
    await page.goto(`${pathname}?unsavedPaper=left-behind`);
    await page.getByTestId('dpia-officer-paper-file-offer-use').click();
    await expect(page.getByTestId('dpia-officer-paper-file-name')).toHaveText(
      'توصية.pdf',
    );
    await choosePaper(page, 'dpia-officer-paper-file', 'أخرى.pdf');
    await expect
      .poll(() => papers.origins)
      .toEqual([{ formPath: pathname, boxName: 'officerPaper' }]);
  });

  test('an officer from outside signs on paper: uploaded for him, kept with who uploaded it and when, and opened', async ({
    page,
  }) => {
    await signIn(page, ALL);
    const { sent } = await mockRecord(
      page,
      assessment(CLOSED),
      OUTSIDE_OFFICER,
    );
    await page.route(`${API}/papers`, (route) =>
      route.fulfill({
        status: 201,
        json: { id: 'paper-1', fileName: 'توصية-المراقب.pdf' },
      }),
    );
    await open(page);
    await tab(page, 'm11dTabSignatures').click();
    await expect(officerRow(page)).toContainText(
      ar('m18bDpiaOfficerOutside', { الاسم: OUTSIDE_OFFICER.fullName }),
    );
    await page.getByTestId('dpia-officer-paper').click();
    const panel = page.getByTestId('dpia-officer-paper-panel');
    await expect(panel).toContainText(ar('m18bDpiaOfficerPaperExplain'));
    await expect(panel).toContainText(OUTSIDE_OFFICER.fullName);
    await expect(page.getByTestId('dpia-officer-paper-job')).toHaveValue(
      ar('m18bDpiaOfficerPaperJobDefault'),
    );
    // Sent empty: the paper and the recommendation are named, and nothing leaves.
    await page.getByTestId('dpia-officer-paper-save').click();
    await expect(panel).toContainText(
      ar('errRequired', { الخانة: DPIA_OFFICIAL_FORM.documentation.summary }),
    );
    expect(sent).toEqual([]);
    await page.getByTestId('dpia-officer-paper-file').setInputFiles({
      name: 'توصية-المراقب.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4 fixture'),
    });
    await expect(page.getByTestId('dpia-officer-paper-file-name')).toHaveText(
      'توصية-المراقب.pdf',
    );
    await page
      .getByTestId('dpia-officer-paper-summary')
      .fill('يُعتمد مع التشفير.');
    await fits(page, 'the officer’s paper');
    await page.getByTestId('dpia-officer-paper-save').click();
    await expect(panel).toBeHidden();
    expect(sent).toEqual([
      {
        paperId: 'paper-1',
        jobShown: ar('m18bDpiaOfficerPaperJobDefault'),
        summary: 'يُعتمد مع التشفير.',
      },
    ]);
    // The form's row carries the officer's name; who uploaded it stands outside the frame.
    await expect(
      page.locator('[data-form-row="OFFICER_RECOMMENDATION"]'),
    ).toContainText(OUTSIDE_OFFICER.fullName);
    await expect(officerRow(page)).toHaveAttribute(
      'data-dpia-officer-row',
      'on-paper',
    );
    await expect(officerRow(page)).toContainText(
      ar('m18bDpiaOfficerOnPaper', {
        المراقب: OUTSIDE_OFFICER.fullName,
        الرافع: 'لينا حداد',
        التاريخ: formatDate('2026-12-23T09:00:00.000Z', 'AR'),
      }),
    );
    await expectNone(
      frame(page).locator('[data-dpia-officer-row]'),
      officerRow(page),
    );
    const saved = page.waitForEvent('download');
    await page.getByTestId('dpia-officer-paper-open').click();
    expect((await saved).suggestedFilename()).toContain(
      ar('m18bDpiaOfficerPaperFile'),
    );
    // Uploading his paper was not the uploader's own signature: he still signs a row of his own.
    await page.getByTestId('dpia-sign').click();
    await expect(page.getByTestId('dpia-sign-row')).toBeVisible();
    await expectNone(
      page.getByTestId('dpia-sign-refused'),
      page.getByTestId('dpia-sign-panel'),
    );
  });

  test('a reader who may not sign is told who uploads the paper, and is offered no button', async ({
    page,
  }) => {
    await signIn(page, ['dpia-assessment.read']);
    await mockRecord(page, assessment(CLOSED), OUTSIDE_OFFICER);
    await open(page);
    await tab(page, 'm11dTabSignatures').click();
    await expect(officerRow(page)).toContainText(
      ar('m18bDpiaOfficerOutsideAsk', { الاسم: OUTSIDE_OFFICER.fullName }),
    );
    await expectNone(page.getByTestId('dpia-officer-paper'), officerRow(page));
  });
});

test.describe('«تقييم جديد من هذا» and where an assessment came from (owner decision 242/6)', () => {
  test('only a closed one offers it; the new one opens unsigned and names where it came from', async ({
    page,
  }) => {
    await signIn(page, ALL);
    const { held } = await mockRecord(page, assessment(FILLED));
    await open(page);
    await expect(page.getByTestId('dpia-print')).toBeVisible();
    await expectNone(
      page.getByTestId('dpia-copy'),
      page.locator('[data-dpia-record]'),
    );

    held.record = assessment({
      ...CLOSED,
      stage: 'SIGNED',
      signedRows: ROWS.length,
      signatures: ROWS.map((row) => signature(row)),
      screening: { id: 'screen-1', createdAt: '2026-12-18T09:00:00.000Z' },
      copies: [
        {
          id: 'dpia-7',
          subject: 'أرشفة صور الهويات، بعد التصحيح',
          createdAt: '2026-12-24T09:00:00.000Z',
        },
      ],
    });
    await open(page);
    const origins = page.locator('[data-dpia-origins]');
    await expect(origins).toContainText(ar('m18bDpiaCopyExplain'));
    await expect(origins.locator('[data-dpia-copies] a')).toHaveAttribute(
      'href',
      '/dpia-assessments/dpia-7',
    );
    await expect(page.getByTestId('dpia-from-screening')).toHaveText(
      ar('m18bDpiaFromScreening', {
        التاريخ: formatDate('2026-12-18T09:00:00.000Z', 'AR'),
      }),
    );
    await fits(page, 'a closed assessment and what came from it');
    await page.getByTestId('dpia-copy').click();
    await expect(page).toHaveURL(/\/dpia-assessments\/dpia-2$/);
    await expect(page.locator('[data-record-status]')).toHaveText(
      ar('m11dDpiaStageWriting'),
    );
    await expect(page.getByTestId('dpia-copied-from')).toHaveText(
      ar('m18bDpiaCopiedFrom', {
        التاريخ: formatDate(assessment().createdAt, 'AR'),
        الموضوع: assessment().subject,
      }),
    );
    await expect(page.getByTestId('dpia-copied-from')).toHaveAttribute(
      'href',
      '/dpia-assessments/dpia-1',
    );
    // The content came with it, and it is written in.
    await tab(page, 'm11dTabNeed').click();
    await expect(box(page, 'need')).toHaveValue('نصّ مكتوب');
  });

  test('a reader who may not write is not offered it', async ({ page }) => {
    await signIn(page, ['dpia-assessment.read', 'dpia-assessment.sign']);
    await mockRecord(page, assessment(CLOSED));
    await open(page);
    await expect(page.getByTestId('dpia-print')).toBeVisible();
    await expectNone(
      page.getByTestId('dpia-copy'),
      page.locator('[data-dpia-record]'),
    );
  });

  test('🔴 leaving the form with unsaved text asks first: a link and the back button; «ابقَ» loses nothing', async ({
    page,
  }) => {
    await signIn(page, ALL);
    await mockRecord(page, assessment());
    await page.route(`${API}/dpia-assessments?**`, (route) =>
      route.fulfill({ json: listOf([assessment()]) }),
    );
    // Through the list, so that there is a screen to go back to.
    await page.goto('/dpia-assessments');
    await page.getByRole('link', { name: assessment().subject }).click();
    await tab(page, 'm11dTabNeed').click();
    const listLink = page
      .getByRole('link', { name: ar('navDpiaAssessments') })
      .last();

    // Nothing typed: a link is not asked about. (Back on the form for the rest.)
    await listLink.click();
    await expect(page.getByTestId('dpia-new')).toBeVisible();
    await page.getByRole('link', { name: assessment().subject }).click();
    await tab(page, 'm11dTabNeed').click();

    await box(page, 'need').fill('نصّ لم يُحفظ بعد');
    await listLink.click();
    const dialog = leaveDialog(page);
    await expect(dialog).toContainText(ar('m18bUnsavedBody'));
    await expect(
      dialog.getByRole('button', { name: ar('m18bUnsavedStay') }),
    ).toBeFocused();
    await fits(page, 'the question before leaving');
    await dialog.getByRole('button', { name: ar('m18bUnsavedStay') }).click();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/\/dpia-assessments\/dpia-1$/);
    await expect(box(page, 'need')).toHaveValue('نصّ لم يُحفظ بعد');

    // The back button: the form is still on the screen when the question is asked.
    await page.evaluate(() => window.history.back());
    await expect(dialog).toBeVisible();
    await expect(page).toHaveURL(/\/dpia-assessments\/dpia-1$/);
    await expect(box(page, 'need')).toHaveValue('نصّ لم يُحفظ بعد');
    await dialog.getByRole('button', { name: ar('m18bUnsavedStay') }).click();
    await expect(dialog).toBeHidden();
    await expect(box(page, 'need')).toHaveValue('نصّ لم يُحفظ بعد');

    // «ابقَ» armed it again: a second press of «Back» asks again, and «غادِر» goes where he was going.
    await page.evaluate(() => window.history.back());
    await dialog.getByRole('button', { name: ar('m18bUnsavedLeave') }).click();
    await expect(page).toHaveURL(/\/dpia-assessments$/);
    await expect(page.getByTestId('dpia-new')).toBeVisible();

    // What he typed was left unsaved, not thrown away. Saved, «Back» leaves in ONE press, unasked.
    await page.getByRole('link', { name: assessment().subject }).click();
    await tab(page, 'm11dTabNeed').click();
    await expect(box(page, 'need')).toHaveValue('نصّ لم يُحفظ بعد');
    await page.getByTestId('dpia-save').click();
    await expect(page.locator('[data-app-content]')).toContainText(
      ar('m11dDpiaSaved'),
    );
    await page.evaluate(() => window.history.back());
    await expect(page).toHaveURL(/\/dpia-assessments$/);
    await expect(page.getByTestId('dpia-new')).toBeVisible();
    await expectNone(leaveDialog(page), page.getByTestId('dpia-new'));
  });

  test('closing the new-assessment panel over a typed subject asks; an untouched one closes', async ({
    page,
  }) => {
    await signIn(page, ALL);
    await page.route(`${API}/dpia-assessments?**`, (route) =>
      route.fulfill({ json: listOf([]) }),
    );
    await page.goto('/dpia-assessments');
    await page.getByTestId('dpia-new').click();
    const subject = page.getByTestId('dpia-new-subject');
    await expect(subject).toBeVisible();
    await page.locator('[data-side-panel-close]').click();
    await expect(subject).toBeHidden();

    await page.getByTestId('dpia-new').click();
    await subject.fill('أرشفة صور هويات العملاء');
    await page.locator('[data-side-panel-close]').click();
    const dialog = leaveDialog(page);
    await expect(dialog).toContainText(ar('m18bUnsavedBody'));
    await dialog.getByRole('button', { name: ar('m18bUnsavedStay') }).click();
    await expect(subject).toHaveValue('أرشفة صور هويات العملاء');
    await page.locator('[data-side-panel-close]').click();
    await dialog.getByRole('button', { name: ar('m18bUnsavedLeave') }).click();
    await expect(subject).toBeHidden();
    await page.getByTestId('dpia-new').click();
    await expect(subject).toHaveValue('');
  });

  test('a screening names the full assessment opened from it, and the new one is sent its id', async ({
    page,
  }) => {
    await signIn(page, [...ALL, 'dpia.review']);
    const { sent } = await mockRecord(page, assessment());
    const screening = {
      id: 'screen-1',
      subjectDescription: 'نظام جديد لكشف الاحتيال',
      qSensitiveData: true,
      qLargeScaleProcessing: true,
      qCrossBorderTransfer: false,
      qNewTechnologyMonitoring: true,
      qNewDigitalChannel: false,
      outcome: 'ESCALATED_FULL_DPIA',
      dpoReviewDueAt: null,
      dpoReviewedAt: null,
      dpoSpotCheckedAt: null,
      escalatedToFullDpiaAt: '2026-12-20T09:00:00.000Z',
      createdAt: '2026-12-18T09:00:00.000Z',
      assessments: [{ id: 'dpia-1', createdAt: '2026-12-20T09:00:00.000Z' }],
    };
    await page.route(`${API}/dpia-screenings`, (route) =>
      route.fulfill({ json: [screening] }),
    );
    await page.route(`${API}/dpia-screenings/screen-1`, (route) =>
      route.fulfill({ json: screening }),
    );
    await page.route(`${API}/dpia-assessments?**`, (route) =>
      route.fulfill({ json: listOf([]) }),
    );
    await page.route(`${API}/dpia-assessments`, (route) => {
      sent.push(route.request().postDataJSON() as Record<string, unknown>);
      return route.fulfill({ status: 201, json: assessment() });
    });
    await page.goto('/dpia-screenings');
    await expect(
      page.locator('[data-screening-assessments="screen-1"] a'),
    ).toHaveAttribute('href', '/dpia-assessments/dpia-1');
    await expect(
      page.locator('[data-screening-assessments="screen-1"] a'),
    ).toHaveText(
      ar('m18bScreeningAssessment', {
        التاريخ: formatDate('2026-12-20T09:00:00.000Z', 'AR'),
      }),
    );
    await page.locator('[data-full-assessment="screen-1"]').click();
    await expect(page.getByTestId('dpia-new-subject')).toHaveValue(
      screening.subjectDescription,
    );
    await page.getByTestId('dpia-start').click();
    await expect(page).toHaveURL(/\/dpia-assessments\/dpia-1$/);
    expect(sent).toEqual([
      { subject: screening.subjectDescription, screeningId: 'screen-1' },
    ]);
  });
});

function listOf(
  items: DpiaListItem[],
  total = items.length,
): DpiaAssessmentPage {
  return {
    items,
    total,
    page: 0,
    pageSize: 25,
    stageCounts: { WRITING: total, SIGNING: 0, SIGNED: 0 },
  };
}

test.describe('the list', () => {
  test('loading, then empty with its next step, then a new one is opened', async ({
    page,
  }) => {
    await signIn(page, ALL);
    await mockRecord(page, assessment());
    let release!: () => void;
    const gate = new Promise<void>((done) => (release = done));
    await page.route(
      (url) => url.pathname === '/dpia-assessments' && url.port === '4000',
      async (route) => {
        if (route.request().method() === 'POST')
          return route.fulfill({ status: 201, json: assessment() });
        await gate;
        return route.fulfill({ json: listOf([]) });
      },
    );
    await page.goto('/dpia-assessments');
    await expect(
      page.locator('[data-pipeline="dpia-assessments"]'),
    ).toContainText(ar('commonLoading'));
    release();
    await expect(page.getByText(ar('m11dDpiaEmptyWrite'))).toBeVisible();
    await page.getByTestId('dpia-new').click();
    await page.getByTestId('dpia-start').click();
    await expect(
      page.getByText(ar('errRequired', { الخانة: ar('m11dDpiaSubject') })),
    ).toBeVisible();
    await page.getByTestId('dpia-new-subject').fill('أرشفة صور هويات العملاء');
    await page.getByTestId('dpia-start').click();
    await expect(page).toHaveURL(/\/dpia-assessments\/dpia-1$/);
    await expect(page.locator('[data-dpia-record]')).toBeVisible();
  });

  test('it starts from a screening: the subject is fetched by id and is not in the address', async ({
    page,
  }) => {
    await signIn(page, [...ALL, 'dpia.review']);
    const screening = {
      id: 'screen-1',
      subjectDescription: 'نظام جديد لكشف الاحتيال',
      qSensitiveData: true,
      qLargeScaleProcessing: true,
      qCrossBorderTransfer: false,
      qNewTechnologyMonitoring: true,
      qNewDigitalChannel: false,
      outcome: 'ESCALATED_FULL_DPIA',
      dpoReviewDueAt: null,
      dpoReviewedAt: null,
      dpoSpotCheckedAt: null,
      escalatedToFullDpiaAt: '2026-12-20T09:00:00.000Z',
      createdAt: '2026-12-18T09:00:00.000Z',
      assessments: [],
    };
    await page.route(`${API}/dpia-screenings`, (route) =>
      route.fulfill({ json: [screening] }),
    );
    await page.route(`${API}/dpia-screenings/screen-1`, (route) =>
      route.fulfill({ json: screening }),
    );
    await page.route(`${API}/dpia-assessments?**`, (route) =>
      route.fulfill({ json: listOf([]) }),
    );
    await page.goto('/dpia-screenings');
    await page.locator('[data-full-assessment="screen-1"]').click();
    await expect(page.getByTestId('dpia-new-subject')).toHaveValue(
      screening.subjectDescription,
    );
    await expect(page.getByText(ar('m11dDpiaFromScreening'))).toBeVisible();
    expect(decodeURIComponent(page.url())).not.toContain('الاحتيال');
  });

  test('a failure says so, and a reader without the code is told which one', async ({
    page,
  }) => {
    await signIn(page, ['dpia-assessment.read']);
    await page.route(`${API}/dpia-assessments?**`, (route) =>
      route.fulfill({ status: 500, json: { statusCode: 500 } }),
    );
    await page.goto('/dpia-assessments');
    await expect(page.getByText(ar('authGenericError'))).toBeVisible();
    await expectNone(
      page.getByTestId('dpia-new'),
      page.locator('main').first(),
    );

    await signIn(page, ['customer.read']);
    await page.goto('/dpia-assessments');
    await expect(
      page.getByText(
        permissionRefusal(
          (key, params) => translate('AR', key, params),
          'm11dDpiaRefusalAct',
          'dpia-assessment.read',
        ),
      ),
    ).toBeVisible();
  });

  test('a stage and a search ask the server again from the first page', async ({
    page,
  }) => {
    await signIn(page, ALL);
    const asked: string[] = [];
    await page.route(`${API}/dpia-assessments?**`, (route) => {
      asked.push(new URL(route.request().url()).search);
      return route.fulfill({ json: listOf([assessment()], 60) });
    });
    await page.goto('/dpia-assessments');
    await expect(
      page.getByRole('link', { name: assessment().subject }),
    ).toBeVisible();
    await page.getByTestId('dpia-search-box').fill('هويات');
    await page.getByTestId('dpia-search-submit').click();
    await expect
      .poll(() => asked.at(-1))
      .toBe(`?page=0&search=${encodeURIComponent('هويات')}`);
    await page.getByTestId('pipeline-stage-SIGNING').click();
    await expect
      .poll(() => asked.at(-1))
      .toBe(`?page=0&stage=SIGNING&search=${encodeURIComponent('هويات')}`);
  });
});

for (const width of WIDTHS)
  test(`nothing slides sideways at ${width}, with the longest answers`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await signIn(page, ALL);
    const long = 'أرشفة_صور_هويات_العملاء_'.repeat(11);
    await mockRecord(
      page,
      assessment({
        ...FILLED,
        subject: long,
        need: long.repeat(6),
        risks: [{ ...RISK, description: long }],
      }),
    );
    await page.route(`${API}/dpia-assessments?**`, (route) =>
      route.fulfill({ json: listOf([assessment({ subject: long })]) }),
    );
    await page.goto('/dpia-assessments');
    await expect(page.getByRole('link', { name: long })).toBeVisible();
    await fits(page, 'the list');
    await open(page);
    for (const section of DPIA_SECTIONS) {
      await tab(page, section.labelKey).click();
      await expect(frame(page)).toBeVisible();
      await fits(page, section.id);
    }
    await page.getByTestId('dpia-close').click();
    await expect(page.getByTestId('dpia-close-confirm')).toBeVisible();
    expect(await anchoredCount(frame(page), page.locator('main').first())).toBe(
      1,
    );
  });

test('no serious accessibility fault on a table section and on the signatures @a11y', async ({
  page,
}) => {
  await signIn(page, ALL);
  await mockRecord(page, assessment(FILLED));
  await open(page);
  for (const key of ['m11dTabRisks', 'm11dTabSignatures'] as const) {
    await tab(page, key).click();
    await expect(frame(page)).toBeVisible();
    const found = await new AxeBuilder({ page }).analyze();
    expect(
      found.violations.filter(
        (v) => v.impact === 'serious' || v.impact === 'critical',
      ),
    ).toEqual([]);
  }
});
