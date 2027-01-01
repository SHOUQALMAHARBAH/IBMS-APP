import { expect, test, type Page } from '@playwright/test';
import type { DataSubjectRequest, DsrHandling } from '../lib/pdpl/dsr-api';
import { expectAbsentWithin } from './support/anchored';
import {
  API,
  ar,
  fits,
  LONG_NAME,
  picture,
  serve,
  signIn,
  WIDTHS,
  writes,
} from './support/closing-1-records';

/*
 * CLOSING STAGE 1, PRIV-SOP-05 — who asks and by what paper, the referral, the longer period, the legal
 * adviser, the answer and the close. FIXTURES: what the api answers is proved in
 * `closing-1-rights.e2e-spec.ts`.
 */

const CODES = ['dsr.log', 'dsr.handle', 'dsr.close'];
const REASON = 'يُلزم القانون المكتب بحفظ ملف المطالبة حتى تنتهي مدّته.';

const view = (part: Partial<DsrHandling> = {}): DsrHandling => ({
  id: 'r-1',
  recordNumber: '2026/14',
  type: 'ACCESS',
  status: 'IN_PROGRESS',
  requestText: 'أريد نسخة من كل ما عندكم عني.',
  receivedAt: '2026-12-20T08:00:00.000Z',
  slaDueAt: '2027-01-20T08:00:00.000Z',
  identityVerified: true,
  requester: { capacity: 'AGENT', name: 'المحامي سامي حدّاد', hasPaper: true },
  otherSubject: null,
  verification: {
    at: '2026-12-20T10:00:00.000Z',
    means: 'البطاقة الشخصية وأصل الوكالة',
    byName: 'منى الخطيب',
  },
  referredToDpoAt: '2026-12-20T09:00:00.000Z',
  extension: null,
  legalAdviceNote: null,
  answer: null,
  processedByUserId: null,
  closedByUserId: null,
  closedByName: null,
  closedAt: null,
  combinedDutyAct: null,
  customer: {
    id: 'c-1',
    customerNumber: 41,
    legalName: LONG_NAME,
    erased: false,
  },
  insuredPersonName: null,
  outcomes: [],
  copy: null,
  correctionsRecorded: null,
  erasure: null,
  consents: null,
  ...part,
});

const listed = (part: Partial<DataSubjectRequest>): object => ({
  id: 'r-1',
  recordNumber: '2026/14',
  requesterCapacity: 'SELF',
  requesterName: null,
  otherSubjectKind: null,
  otherSubjectName: null,
  referredToDpoAt: null,
  answeredOn: null,
  answeredChannel: null,
  customerId: 'c-1',
  customer: { customerNumber: 41, name: LONG_NAME, erased: false },
  insuredPersonId: null,
  type: 'ACCESS',
  requestText: 'أريد نسخة من بياناتي',
  intakeChannel: 'IN_PERSON',
  status: 'RECEIVED',
  receivedAt: '2026-12-20T08:00:00.000Z',
  identityVerifiedAt: null,
  slaDueAt: '2027-01-20T08:00:00.000Z',
  accessExtensionAppliedAt: null,
  extensionReason: null,
  retentionScheduleReference: null,
  partialFulfilmentJustification: null,
  closedAt: null,
  dpoHandlerUserId: null,
  processedByUserId: null,
  closedByUserId: null,
  combinedDutyAct: null,
  rejectionReason: null,
  isOverdue: false,
  createdAt: '2026-12-20T08:00:00.000Z',
  ...part,
});

/** The request as the api tells it, and as it tells it again after each act. */
async function opened(page: Page, first: DsrHandling, tab = '') {
  let now = first;
  await page.route(`${API}/dsr/r-1/handling`, (r) => r.fulfill({ json: now }));
  await page.goto(`/dsr/r-1${tab}`);
  return (next: Partial<DsrHandling>) => {
    now = { ...now, ...next };
  };
}

const DECIDED: Partial<DsrHandling> = {
  status: 'REJECTED',
  processedByUserId: 'somebody-else',
  outcomes: [
    {
      outcome: 'REFUSED',
      reason: REASON,
      touched: [],
      recordedAt: '2026-12-28T08:00:00.000Z',
      recordedByName: 'منى الخطيب',
    },
  ],
};

for (const width of WIDTHS) {
  test.describe(`closing stage 1, requests of data subjects at ${width}`, () => {
    test.use({
      viewport: { width, height: width === 390 ? 844 : 900 },
      locale: 'ar',
    });

    test('a request by somebody else asks for his name and the paper that lets him, before anything is sent', async ({
      page,
    }) => {
      await signIn(page, ['dsr.log']);
      await serve(page, '/dsr', [listed({})]);
      const sent = await writes(page, '/dsr', () => ({
        status: 201,
        json: listed({ id: 'r-2' }),
      }));
      await page.route(`${API}/papers**`, (r) =>
        r.request().method() === 'POST'
          ? r.fulfill({
              status: 201,
              json: { id: 'paper-1', fileName: 'حصر-إرث.pdf' },
            })
          : r.fulfill({ json: [] }),
      );
      await page.goto('/dsr');
      await page.getByTestId('dsr-new').click();
      const form = page.getByTestId('dsr-form');
      await form
        .locator('select[name="subjectIs"]')
        .selectOption('FORMER_EMPLOYEE');
      await form.getByTestId('dsr-subject-name').fill('رامي العلي');
      await form.getByTestId('dsr-who-asks').selectOption('HEIR');
      await form
        .locator('textarea[name="requestText"]')
        .fill('نسخة من ملفه الوظيفي');
      await form.getByTestId('dsr-save').click();
      await expect(form.getByTestId('dsr-asker-name')).toHaveAttribute(
        'aria-invalid',
        'true',
      );
      await fits(page, 'a request by an heir');
      await picture(page, 'dsr-by-another');
      expect(sent).toHaveLength(0);

      await form.getByTestId('dsr-asker-name').fill('سلمى العلي');
      await form.locator('input[type="file"]').setInputFiles({
        name: 'حصر-إرث.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.from('%PDF-1.4\n%%EOF\n'),
      });
      await expect(form).toContainText('حصر-إرث.pdf');
      await form.getByTestId('dsr-save').click();
      await expect(form).toBeHidden();
      expect(sent).toEqual([
        {
          path: '/dsr',
          body: {
            otherSubjectKind: 'FORMER_EMPLOYEE',
            otherSubjectName: 'رامي العلي',
            requesterCapacity: 'HEIR',
            requesterName: 'سلمى العلي',
            authorityPaperId: 'paper-1',
            type: 'ACCESS',
            requestText: 'نسخة من ملفه الوظيفي',
            intakeChannel: 'WEBSITE_FORM',
            referToOfficer: true,
          },
        },
      ]);
    });

    test('the list names each request by its number, and whoever received one refers it', async ({
      page,
    }) => {
      await signIn(page, ['dsr.log']);
      await serve(page, '/dsr', [
        listed({}),
        listed({
          id: 'r-2',
          recordNumber: '2026/15',
          customerId: null,
          customer: null,
          otherSubjectKind: 'FORMER_EMPLOYEE',
          otherSubjectName: 'رامي العلي',
          referredToDpoAt: '2026-12-20T09:00:00.000Z',
        }),
      ]);
      const sent = await writes(page, '/dsr/r-1/refer', () => ({
        status: 201,
        json: listed({}),
      }));
      await page.goto('/dsr');
      await expect(page.locator('main')).toContainText('2026/14');
      await expect(page.locator('main')).toContainText('رامي العلي');
      await expect(page.getByTestId('dsr-refer-r-1')).toBeVisible();
      await expectAbsentWithin(page.locator('main'), (scope) =>
        scope.getByTestId('dsr-refer-r-2'),
      );
      await fits(page, 'the list of requests');
      await picture(page, 'dsr-list');
      await page.getByTestId('dsr-refer-r-1').click();
      await expect.poll(() => sent.length).toBe(1);
    });

    test('his identity is recorded with how it was checked', async ({
      page,
    }) => {
      await signIn(page, CODES);
      const then = await opened(
        page,
        view({
          status: 'RECEIVED',
          identityVerified: false,
          verification: null,
        }),
      );
      const sent = await writes(page, '/dsr/r-1/verify-identity', () => {
        then({ status: 'IDENTITY_VERIFIED', identityVerified: true });
        return { status: 201, json: {} };
      });
      await page.getByTestId('dsr-verify').click();
      await expect(page.getByTestId('dsr-verification-means')).toHaveAttribute(
        'aria-invalid',
        'true',
      );
      await fits(page, 'the identity');
      await picture(page, 'dsr-identity');
      await page
        .getByTestId('dsr-verification-means')
        .fill('البطاقة الشخصية وأصل الوكالة');
      await page.getByTestId('dsr-verify').click();
      await expect(page.getByTestId('dsr-start')).toBeVisible();
      expect(sent[0].body).toEqual({
        verificationMeans: 'البطاقة الشخصية وأصل الوكالة',
      });
    });

    test('who asks, the longer period with the day he was told, and the legal adviser', async ({
      page,
    }) => {
      await signIn(page, CODES);
      const then = await opened(page, view());
      const sent = await writes(page, '/dsr/r-1', ({ path }) => {
        if (path.endsWith('apply-extension')) {
          then({
            extension: {
              appliedAt: '2026-12-28T08:00:00.000Z',
              reason: 'سجلات سنوات عديدة',
              noticeSentOn: '2026-12-27',
              noticeChannel: 'WEBSITE_FORM',
            },
          });
        } else then({ legalAdviceNote: REASON });
        return { status: 201, json: {} };
      });
      await page.locator('[role="tab"][data-tab="who"]').click();
      const tab = page.getByTestId('dsr-who');
      await expect(tab).toContainText('المحامي سامي حدّاد');
      await expect(tab).toContainText('منى الخطيب');
      await expect(tab.getByTestId('dsr-authority-paper')).toBeVisible();
      await fits(page, 'who asks');
      await picture(page, 'dsr-who');

      await tab.getByTestId('dsr-extension-reason').fill('سجلات سنوات عديدة');
      await tab.getByTestId('dsr-extension-save').click();
      await expect(tab.getByTestId('dsr-extension-told-by')).toHaveAttribute(
        'aria-invalid',
        'true',
      );
      await expectAbsentWithin(tab, (scope) =>
        scope.locator('option[value="TELEPHONE"]'),
      );
      await tab.locator('input[name="noticeSentOn"]').fill('2026-12-27');
      await tab
        .getByTestId('dsr-extension-told-by')
        .selectOption('WEBSITE_FORM');
      await tab.getByTestId('dsr-extension-save').click();
      await expect(tab.getByTestId('dsr-extension-told')).toContainText(
        ar('c1pByEmail'),
      );

      await tab.getByTestId('dsr-advice-note').fill(REASON);
      await tab.getByTestId('dsr-advice-save').click();
      await expect(tab.getByTestId('dsr-advice-kept')).toContainText(REASON);
      expect(sent.map((s) => s.body)).toEqual([
        {
          reason: 'سجلات سنوات عديدة',
          noticeSentOn: '2026-12-27',
          noticeChannel: 'WEBSITE_FORM',
        },
        { legalAdviceNote: REASON },
      ]);
      await picture(page, 'dsr-who-recorded');
    });

    test('the answer: the letter, the day it reached him, and only then the close', async ({
      page,
    }) => {
      await signIn(page, CODES);
      const then = await opened(page, view(), '?tab=reply');
      await expect(page.getByTestId('dsr-reply-first')).toBeVisible();

      then(DECIDED);
      await page.reload();
      const tab = page.getByTestId('dsr-reply');
      await expect(tab.getByTestId('dsr-reply-download')).toBeVisible();
      await expect(tab.getByTestId('dsr-close-waits')).toHaveText(
        ar('c1pDsrCloseNext'),
      );
      await fits(page, 'the answer');
      await picture(page, 'dsr-reply');
      const sent = await writes(page, '/dsr/r-1', ({ path }) => {
        if (path.endsWith('answer')) {
          then({
            answer: {
              answeredOn: '2026-12-29',
              channel: 'POST',
              byName: 'منى الخطيب',
            },
          });
        } else {
          then({
            status: 'CLOSED',
            closedAt: '2026-12-30T08:00:00.000Z',
            closedByUserId: 'me',
            closedByName: 'عمر ناصر',
          });
        }
        return { status: 201, json: {} };
      });
      await tab.locator('input[name="answeredOn"]').fill('2026-12-29');
      await tab.getByTestId('dsr-answered-by').selectOption('POST');
      await tab.getByTestId('dsr-answer-save').click();
      await expect(tab.getByTestId('dsr-answer-line')).toContainText(
        ar('c1pByPost'),
      );
      await picture(page, 'dsr-close');
      await tab.getByTestId('dsr-close').click();
      await expect(tab.getByTestId('dsr-closed-by')).toContainText('عمر ناصر');
      expect(sent.map((s) => s.path)).toEqual([
        '/dsr/r-1/answer',
        '/dsr/r-1/close',
      ]);
    });

    test('a refusal of the api is said in Arabic beside the act', async ({
      page,
    }) => {
      await signIn(page, CODES);
      await opened(page, view(DECIDED), '?tab=reply');
      await writes(page, '/dsr/r-1', () => ({
        status: 409,
        json: { code: 'DSR_ANSWER_ALREADY_RECORDED', message: 'already' },
      }));
      await page.locator('input[name="answeredOn"]').fill('2026-12-29');
      await page.getByTestId('dsr-answered-by').selectOption('IN_PERSON');
      await page.getByTestId('dsr-answer-save').click();
      await expect(page.getByTestId('dsr-answer-form')).toContainText(
        ar('c1pDrAnswerRecorded'),
      );
    });

    test('the workspace of the officer says how long a request waits before it reaches him', async ({
      page,
    }) => {
      await signIn(page, ['dpo-workspace.view', 'dsr.handle']);
      await serve(page, '/dpo-workspace/summary', {
        generatedAt: '2026-12-30T08:00:00.000Z',
        consentStatus: { activeCount: 3, withdrawnCount: 1, declinedCount: 0 },
        dsrReferral: { referred: 3, waiting: 1, averageMinutes: 150 },
        dsrQueue: [
          {
            id: 'r-1',
            recordNumber: '2026/14',
            type: 'ACCESS',
            status: 'IN_PROGRESS',
            slaDueAt: '2027-01-20T08:00:00.000Z',
            daysUntilDue: 21,
            isOverdue: false,
          },
        ],
        incidentRegister: [],
        dpiaRegister: [],
        legalHoldRegister: [],
        crossBorderTransferRegister: [],
      });
      await page.goto('/dpo-workspace');
      await page.locator('[role="tab"][data-tab="dsr"]').click();
      await expect(page.getByTestId('dpow-referral')).toContainText('3 ساعة');
      await expect(page.getByRole('link', { name: '2026/14' })).toHaveAttribute(
        'href',
        '/dsr/r-1',
      );
      await fits(page, 'the workspace');
      await picture(page, 'dpo-workspace');
    });
  });
}
