import path from 'node:path';
import { ltrIsolate } from '../lib/i18n/bidi';
import { expect, test, type Page, type Route } from '@playwright/test';
import {
  expectAbsentWithin,
  shellPiecesOutsideWindow,
} from './support/anchored';
import { translate, type TranslationKey } from '../lib/i18n/translations';
import type {
  AmlRecord,
  BackupDeletionRequest,
  KeptContract,
  NineRecord,
  NineRecordRow,
  OwnerlessDocument,
} from '../lib/record-life/office-records-api';

/*
 * MODULE 11 items 1 and 8 — THE STATES GATE FOR `/office-records`: loading, empty with its next step,
 * error, refused, a very long name, two hundred rows, at 1440 and at 390. FIXTURES, not the real api:
 * what the figures count is proved in `module-11-office-records.e2e-spec.ts`.
 */

const API = 'http://localhost:4000';
const ar = (key: TranslationKey, params?: Record<string, string | number>) =>
  translate('AR', key, params);
const READ = 'retention-schedule.read';
const ASK = 'backup-deletion.request';
const ANSWER = 'backup-deletion.approve';
const LONG_NAME =
  'شركة أبناء عبد الرحمن عبد القادر الحوراني للتجارة العامة والاستيراد والتصدير والخدمات اللوجستية المساهمة الخاصة المحدودة';

async function signIn(
  page: Page,
  permissions: string[],
  more: Record<string, unknown> = {},
) {
  await page.route('**/auth/refresh', (route) =>
    route.fulfill({ status: 200, json: { accessToken: 'fake-access-token' } }),
  );
  await page.route('**/auth/me', (route) =>
    route.fulfill({
      status: 200,
      json: {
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
        dutySegregationMode: 'SEGREGATED',
        idleTimeoutMinutes: 15,
        hardLogoutAfterIdleMinutes: 30,
        stepUpFresh: true,
        roles: ['ONE'],
        roleNames: [{ ar: 'دور تجريبي', en: 'Demo role' }],
        permissions,
        ...more,
      },
    }),
  );
  await page.route(`${API}/notifications`, (route) =>
    route.fulfill({ status: 200, json: { items: [], total: 0 } }),
  );
}

const PARTS: Record<number, NineRecord['parts'][number]['part'][]> = {
  1: ['AGREEMENT'],
  2: ['CUSTOMER'],
  3: ['MANDATE'],
  4: ['CONTACT_NOTE', 'MESSAGE'],
  5: ['APPLICATION', 'RECEIVED_DOCUMENT'],
  6: ['POLICY', 'ENDORSEMENT', 'CERTIFICATE'],
  7: ['INVOICE', 'RECEIPT', 'REMITTANCE', 'COMMISSION', 'REFUND'],
  8: [],
  9: ['COMPLAINT'],
};
const nine = (total: number): NineRecord[] =>
  [1, 2, 3, 4, 5, 6, 7, 8, 9].map((clause) => ({
    clause,
    gaps:
      clause === 8
        ? ['BANK_STATEMENTS_NOT_KEPT']
        : clause === 7
          ? ['NO_SERIAL_NUMBERS']
          : [],
    parts: PARTS[clause].map((part) => ({
      part,
      total,
      life: total === 0 ? 0 : 12,
      general: total === 0 ? 0 : total - 15,
      unsorted: total === 0 ? 0 : 3,
    })),
    periods: [
      clause === 2
        ? { category: 'CustomerFile', months: 120, confirmed: true }
        : clause === 9
          ? { category: 'Complaint', months: 60, confirmed: false }
          : { category: 'Mandate', months: null, confirmed: false },
    ],
  }));

const row = (n: number, part: Partial<NineRecordRow> = {}): NineRecordRow => ({
  id: `row-${n}`,
  reference: `POL-2026-${n}`,
  recordedOn: '2026-11-02',
  customerName: n === 1 ? LONG_NAME : 'رنا العبدالله',
  customerNumber: n,
  customerErased: false,
  customerBlocked: false,
  insurerNameAr: null,
  insurerNameEn: null,
  life: false,
  general: true,
  ...part,
});

const kept = (n: number, part: Partial<KeptContract> = {}): KeptContract => ({
  cause: 'EXTENSION',
  causeId: `x-${n}`,
  policyId: `p-${n}`,
  policyNumber: `POL-2015-${n}`,
  customerNumber: n,
  customerName: n === 1 ? LONG_NAME : 'سامر الخطيب',
  customerErased: false,
  policyEndedOn: '2016-04-30',
  basis: 'CUSTOMER_EXPLICIT_CONSENT',
  reason: 'وافق العميل على حفظ ملفه لمتابعة تجديد عقوده',
  keptUntil: '2028-04-30',
  byName: 'هالة النجار',
  ...part,
});

const loose = (n: number): OwnerlessDocument => ({
  id: `d-${n}`,
  fileName: n === 1 ? `${'ورقة طويلة الاسم '.repeat(8)}.pdf` : `شهادة-${n}.pdf`,
  category: 'EMPLOYEE_FILE_PAPER',
  uploadedByName: 'أمير الخطيب',
  createdAt: '2026-12-01T08:00:00.000Z',
  unsavedPaper: null,
});

const backup = (
  part: Partial<BackupDeletionRequest> = {},
): BackupDeletionRequest => ({
  id: 'b-1',
  backupReference: 'نسخة ليلية رقم 118',
  backupTakenOn: '2024-01-31',
  reason: 'انتهت مدة حفظها عندنا',
  requestedByUserId: 'user-9',
  requestedByName: 'سامر الخطيب',
  requestedAt: '2026-12-20T08:00:00.000Z',
  decision: null,
  decisionReason: null,
  decidedByName: null,
  decidedAt: null,
  combinedDutyAct: null,
  ...part,
});

const serve = (page: Page, route: string, json: unknown, status = 200) =>
  page.route(`${API}${route}`, (r: Route) =>
    r.fulfill({
      status,
      json:
        status === 200
          ? json
          : { statusCode: status, message: 'Internal server error' },
    }),
  );

async function fits(page: Page, what: string) {
  const m = await page.evaluate(() => {
    const col = document.querySelector('[data-app-content]');
    return {
      doc: document.documentElement.scrollWidth - window.innerWidth,
      column: col ? col.scrollWidth - col.clientWidth : null,
    };
  });
  expect(m.doc, `${what}: the document`).toBeLessThanOrEqual(1);
  expect(m.column, `${what}: no content column`).not.toBeNull();
  expect(m.column, `${what}: the column`).toBeLessThanOrEqual(1);
  expect(await shellPiecesOutsideWindow(page), what).toEqual([]);
}

async function shot(page: Page, name: string, width: number) {
  if (process.env.MODULE_11_PICTURES !== '1') return;
  // A side panel slides in for a third of a second.
  await page.waitForTimeout(400);
  await page.screenshot({
    path: path.join(
      __dirname,
      '../../../docs/screens/module-11',
      `${name}-${width}.jpg`,
    ),
    type: 'jpeg',
    quality: 70,
    fullPage: width === 1440,
  });
}

for (const width of [1440, 390] as const) {
  test.describe(`module 11, the office's records at ${width}`, () => {
    test.use({ viewport: { width, height: width === 390 ? 844 : 900 } });

    test('the nine records: a figure opens what it counted, page by page', async ({
      page,
    }) => {
      await signIn(page, [READ]);
      await serve(page, '/office-records/nine', nine(200));
      const asked: string[] = [];
      await page.route(`${API}/office-records/nine/rows**`, (r) => {
        const url = new URL(r.request().url());
        asked.push(url.search);
        const at = Number(url.searchParams.get('page'));
        return r.fulfill({
          status: 200,
          json: {
            items: Array.from({ length: 10 }, (_, i) => row(at * 10 + i + 1)),
            total: 185,
            page: at,
            pageSize: 10,
          },
        });
      });
      await page.goto('/office-records');
      const cards = page.locator('[data-nine-record]');
      await expect(cards).toHaveCount(9);
      await expect(page.locator('[data-nine-record="8"]')).toContainText(
        ar('m11rGapBank'),
      );
      await expect(page.locator('[data-nine-record="9"]')).toContainText(
        'ولم تؤكَّد المدة بعد',
      );
      await fits(page, 'the nine records');
      await shot(page, 'office-records-nine', width);

      await page.getByTestId('part-POLICY-GENERAL').click();
      const panel = page.getByTestId('nine-record-rows');
      await expect(panel.locator('[data-row="row-1"]')).toContainText(
        LONG_NAME,
      );
      expect(asked[0]).toContain('part=POLICY');
      expect(asked[0]).toContain('type=GENERAL');
      await panel.getByRole('button', { name: ar('pagingNext') }).click();
      await expect(panel.locator('[data-row="row-11"]')).toBeVisible();
      await fits(page, 'the rows of a figure');
      await shot(page, 'office-records-rows', width);
    });

    test('a blocked customer is his number, an erased one says so, and nothing yet has its next step', async ({
      page,
    }) => {
      await signIn(page, [READ]);
      await serve(page, '/office-records/nine', nine(20));
      let empty = false;
      await page.route(`${API}/office-records/nine/rows**`, (r) =>
        r.fulfill({
          status: 200,
          json: {
            items: empty
              ? []
              : [
                  row(1, { customerName: null, customerBlocked: true }),
                  row(2, {
                    customerName: null,
                    customerBlocked: true,
                    customerErased: true,
                  }),
                ],
            total: empty ? 0 : 2,
            page: 0,
            pageSize: 10,
          },
        }),
      );
      await page.goto('/office-records');
      await page.getByTestId('part-CUSTOMER').click();
      const panel = page.getByTestId('nine-record-rows');
      await expect(panel.locator('[data-row="row-1"]')).toContainText(
        ar('m11rCustomerBlocked', { الرقم: ltrIsolate('1') }),
      );
      await expect(panel.locator('[data-row="row-2"]')).toContainText(
        ar('m11CustomerErased'),
      );
      await panel
        .getByRole('button', { name: ar('commonClose') })
        .first()
        .click();
      empty = true;
      await page.getByTestId('part-REFUND').click();
      await expect(page.getByTestId('nine-rows-none')).toContainText(
        ar('m11rRowsNoneNext'),
      );
    });

    test('the records of the money-laundering instructions: five years at least, and the reports to the Unit are never counted', async ({
      page,
    }) => {
      await signIn(page, [READ]);
      let status = 200;
      const kind = (
        name: AmlRecord['kind'],
        part: Partial<AmlRecord> = {},
      ): AmlRecord => ({
        kind: name,
        category: 'AmlTraining',
        leastMonths: 60,
        months: 60,
        confirmed: false,
        counts: { noClock: 214, keeping: 31, past: 2 },
        ...part,
      });
      await page.route(`${API}/office-records/aml`, (r) =>
        r.fulfill({
          status,
          json: [
            kind('DUE_DILIGENCE', { months: 84, confirmed: true }),
            kind('OPERATIONS'),
            kind('UNIT_REPORTS', { counts: null }),
            kind('TRAINING'),
          ],
        }),
      );
      await page.goto('/office-records?tab=aml');
      const card = (name: AmlRecord['kind']) =>
        page.locator(`[data-aml-kind="${name}"]`);
      await expect(card('DUE_DILIGENCE')).toContainText(
        ar('m11rAmlPeriodOwn', { الأشهر: 84 }),
      );
      await expect(card('OPERATIONS')).toContainText(
        ar('m11rAmlNoClock', { العدد: 214 }),
      );
      await expect(card('TRAINING')).toContainText(ar('m11rAmlFromProgramme'));
      const reports = card('UNIT_REPORTS');
      await expect(reports).toContainText(ar('m11rAmlUnitReportsWhere'));
      await expectAbsentWithin(reports, (c) => c.locator('[data-count]'));
      await fits(page, 'the money-laundering records');
      await shot(page, 'office-records-aml', width);
      status = 500;
      await page.reload();
      await expect(page.getByRole('main').getByRole('alert')).toContainText(
        'حاول مرة أخرى',
      );
    });

    test('the contracts kept longer: two hundred, each with its reason; none has its next step', async ({
      page,
    }) => {
      await signIn(page, [READ]);
      let rows: KeptContract[] = [
        kept(1),
        kept(2, {
          cause: 'COURT_HOLD',
          basis: null,
          keptUntil: null,
          byName: null,
          reason: 'كتاب محكمة بداية عمّان',
        }),
        ...Array.from({ length: 198 }, (_, i) => kept(i + 3)),
      ];
      await page.route(`${API}/office-records/kept-longer`, (r) =>
        r.fulfill({ status: 200, json: rows }),
      );
      await page.goto('/office-records?tab=kept');
      const table = page.getByTestId('kept-longer-table');
      await expect(table).toContainText(LONG_NAME);
      await expect(table).toContainText(ar('rdNoticeBasisConsent'));
      await expect(table).toContainText(ar('m11rCourtHold'));
      await expect(table).toContainText(ar('m11rUntilReleased'));
      await fits(page, 'the contracts kept longer');
      await shot(page, 'office-records-kept', width);
      rows = [];
      await page.reload();
      await expect(page.getByTestId('kept-longer-none')).toContainText(
        ar('m11rKeptNoneNext'),
      );
    });

    test('documents with no record: named, dated, and a failed read claims nothing', async ({
      page,
    }) => {
      await signIn(page, [READ]);
      let status = 200;
      await page.route(
        `${API}/office-records/documents-without-an-owner`,
        (r) =>
          r.fulfill({
            status,
            json:
              status === 200
                ? [
                    loose(1),
                    // Uploaded in a form and not saved (decision 241/5): deleted in two days.
                    {
                      ...loose(2),
                      unsavedPaper: { keptByDraft: false, daysLeft: 2 },
                    },
                    // The same, and a saved draft names it: the seven days do not touch it.
                    {
                      ...loose(3),
                      unsavedPaper: { keptByDraft: true, daysLeft: null },
                    },
                  ]
                : { statusCode: 500, message: 'Internal server error' },
          }),
      );
      await page.goto('/office-records?tab=ownerless');
      const table = page.getByTestId('ownerless-table');
      await expect(table).toContainText('شهادة-2.pdf');
      await expect(table).toContainText(ar('docCategoryEmployeeFilePaper'));
      // «مستندات بلا سجل» says what the system will do with each, and when.
      await expect(table.locator('[data-ownerless-deletion="d-1"]')).toHaveText(
        ar('unsavedPaperNeverDeleted'),
      );
      await expect(table.locator('[data-ownerless-deletion="d-2"]')).toHaveText(
        ar('m11PaperDaysLeft').replace('{الأيام}', '2'),
      );
      await expect(table.locator('[data-ownerless-deletion="d-3"]')).toHaveText(
        ar('unsavedPaperKeptByDraft'),
      );
      await fits(page, 'the documents with no record');
      await shot(page, 'office-records-ownerless', width);
      status = 500;
      await page.reload();
      const screen = page.locator('main');
      await expect(screen.getByRole('alert')).toContainText('حاول مرة أخرى');
      await expectAbsentWithin(screen, (s) =>
        s.getByText(ar('m11rOwnerlessNone')),
      );
    });

    test('a backup: asked for with its reason, and an empty form names each box', async ({
      page,
    }) => {
      await signIn(page, [ASK]);
      const list: BackupDeletionRequest[] = [];
      let sent: unknown = null;
      await page.route(`${API}/backup-deletions`, (r) => {
        if (r.request().method() === 'POST') {
          sent = r.request().postDataJSON();
          list.push(backup({ requestedByUserId: 'user-1' }));
          return r.fulfill({ status: 201, json: { id: 'b-1' } });
        }
        return r.fulfill({ status: 200, json: list });
      });
      await page.goto('/office-records');
      await expect(page.getByTestId('backup-none')).toContainText(
        ar('m11rBackupNoneNext'),
      );
      await page.getByTestId('backup-new').click();
      await page.getByTestId('backup-send').click();
      await expect(page.getByTestId('backup-reference')).toHaveAttribute(
        'aria-invalid',
        'true',
      );
      expect(sent).toBeNull();
      await page.getByTestId('backup-reference').fill('نسخة ليلية رقم 118');
      await page.getByTestId('backup-taken-on').fill('2024-01-31');
      await page.getByTestId('backup-reason').fill('انتهت مدة حفظها عندنا');
      await shot(page, 'office-records-backup-form', width);
      await page.getByTestId('backup-send').click();
      await expect
        .poll(() => sent)
        .toEqual({
          backupReference: 'نسخة ليلية رقم 118',
          backupTakenOn: '2024-01-31',
          reason: 'انتهت مدة حفظها عندنا',
        });
      await expect(page.getByTestId('backup-done')).toBeVisible();
      await expect(page.locator('[data-backup-request="b-1"]')).toHaveAttribute(
        'data-state',
        'WAITING',
      );
      await expectAbsentWithin(page.getByTestId('backup-list'), (s) =>
        s.getByTestId('backup-answer-b-1'),
      );
    });

    test('a backup: the manager answers another’s request, a refusal needs its reason, his own waits for somebody else', async ({
      page,
    }) => {
      await signIn(page, [ASK, ANSWER]);
      let body: unknown = null;
      await serve(page, '/backup-deletions', [
        backup(),
        backup({ id: 'b-2', requestedByUserId: 'user-1' }),
        backup({
          id: 'b-3',
          decision: 'REFUSED',
          decisionReason: 'هذه آخر نسخة عندنا',
          decidedByName: 'لينا حداد',
          decidedAt: '2026-12-21T08:00:00.000Z',
        }),
      ]);
      await page.route(`${API}/backup-deletions/b-1/decision`, (r) => {
        body = r.request().postDataJSON();
        return r.fulfill({ status: 201, json: { id: 'b-1' } });
      });
      await page.goto('/office-records?tab=backups');
      await expect(page.locator('[data-backup-request="b-2"]')).toContainText(
        ar('m11rBackupOwnRequest'),
      );
      // A tab opened from a link is in sight, though the strip slides on a phone.
      const strip = page.locator('[role="tablist"]').first();
      const opened = strip.locator('[data-tab="backups"]');
      const inSight = () =>
        expect
          .poll(async () => {
            const outer = (await strip.boundingBox())!;
            const inner = (await opened.boundingBox())!;
            return (
              inner.x >= outer.x - 1 &&
              inner.x + inner.width <= outer.x + outer.width + 1
            );
          })
          .toBe(true);
      await inSight();
      // And it stays there when the phone is turned and turned back.
      const height = width === 390 ? 844 : 900;
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.setViewportSize({ width, height });
      await inSight();
      await fits(page, 'the backup requests');
      await shot(page, 'office-records-backups', width);
      await page.getByTestId('backup-answer-b-1').click();
      await page
        .getByTestId('backup-decision')
        .selectOption({ label: ar('m11rBackupRefuse') });
      await page.getByTestId('backup-save-answer').click();
      await expect(page.getByTestId('backup-decision-reason')).toHaveAttribute(
        'aria-invalid',
        'true',
      );
      expect(body).toBeNull();
      await page
        .getByTestId('backup-decision-reason')
        .fill('هذه آخر نسخة عندنا');
      await page.getByTestId('backup-save-answer').click();
      await expect
        .poll(() => body)
        .toEqual({ decision: 'REFUSED', reason: 'هذه آخر نسخة عندنا' });
      await expect(page.getByTestId('backup-answer-panel')).toBeHidden();
    });

    test('whoever holds none of the codes is told which', async ({ page }) => {
      await signIn(page, ['customer.read']);
      await page.goto('/office-records');
      await expect(page.getByTestId('office-records-refused')).toBeVisible();
    });
  });
}
