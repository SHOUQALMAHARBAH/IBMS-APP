import path from 'node:path';
import { permissionNameAr } from '../lib/admin/permission-names';
import { ltrIsolate } from '../lib/i18n/bidi';
import { formatDate, formatNumber } from '../lib/i18n/format';
import { expect, test, type Page, type Route } from '@playwright/test';
import {
  expectAbsentWithin,
  shellPiecesOutsideWindow,
} from './support/anchored';
import { translate, type TranslationKey } from '../lib/i18n/translations';
import type {
  DisposalBatch,
  DisposalItem,
  DueCustomer,
  DueLead,
} from '../lib/record-life/disposal-api';
import type { BlockedRecord } from '../lib/record-life/blocked-records-api';
import type {
  LoosePaper,
  LoosePapers,
} from '../lib/broker-relations/broker-relations-api';

/*
 * MODULE 11 — THE STATES GATE FOR A RECORD'S LIFE.
 *
 *     /retention-disposal?tab=batches   who is due, the erasure requests, taking one out
 *     /retention-disposal?tab=blocked   the blocked files, opening one, «عاد إلينا»
 *     /co-brokerage?tab=papers          the papers no agreement names
 *
 * At 1440 and at 390: loading, empty with its next step, error, refused, a very long name, two hundred
 * rows, and no sideways scroll. FIXTURES, not the real api: the rules themselves are proved in
 * `module-11-erasure.e2e-spec.ts` and `module-11-deletions.e2e-spec.ts`.
 */

const WIDTHS = [1440, 390] as const;
const API = 'http://localhost:4000';
const ar = (key: TranslationKey, params?: Record<string, string | number>) =>
  translate('AR', key, params);

const ME = {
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
};

async function signIn(
  page: Page,
  permissions: string[],
  more: Record<string, unknown> = {},
) {
  await page.route('**/auth/refresh', (route) =>
    route.fulfill({ status: 200, json: { accessToken: 'fake-access-token' } }),
  );
  await page.route('**/auth/me', (route) =>
    route.fulfill({ status: 200, json: { ...ME, ...more, permissions } }),
  );
  await page.route(`${API}/notifications`, (route) =>
    route.fulfill({ status: 200, json: { items: [], total: 0 } }),
  );
}

const NAMES = ['سامر الخطيب', 'رنا العبدالله', 'شركة الأفق للتجارة'];
const LONG_NAME =
  'شركة أبناء عبد الرحمن عبد القادر الحوراني للتجارة العامة والاستيراد والتصدير والخدمات اللوجستية المساهمة الخاصة المحدودة';
const NOMINATE = 'retention.dispose.nominate';
const APPROVE = 'retention.dispose.approve';

const due = (n: number): DueCustomer => ({
  customerId: `due-${n}`,
  customerNumber: n,
  legalName: n === 1 ? LONG_NAME : NAMES[n % NAMES.length],
  endedOn: '2016-05-10',
});

const item = (n: number, part: Partial<DisposalItem> = {}): DisposalItem => ({
  id: `item-${n}`,
  kind: 'CUSTOMER',
  customerId: `c-${n}`,
  customerNumber: n,
  customerName: NAMES[n % NAMES.length],
  leadId: null,
  leadName: null,
  state: 'OPEN',
  cancelledAt: null,
  cancelledByName: null,
  cancelReason: null,
  executedAt: null,
  oldAuditRowsRemaining: null,
  ...part,
});

/** Owner decision 242/1 — a line that names a lead who never became a customer. */
const leadItem = (
  n: number,
  part: Partial<DisposalItem> = {},
): DisposalItem => ({
  ...item(n),
  id: `lead-item-${n}`,
  kind: 'LEAD',
  customerId: null,
  customerNumber: null,
  customerName: null,
  leadId: `lead-${n}`,
  leadName: n === 1 ? LONG_NAME : NAMES[n % NAMES.length],
  ...part,
});

const dueLead = (n: number): DueLead => ({
  leadId: `lead-${n}`,
  fullName: n === 1 ? LONG_NAME : NAMES[n % NAMES.length],
  lastContactOn: '2025-03-04',
});

const batch = (part: Partial<DisposalBatch> = {}): DisposalBatch => ({
  id: 'batch-1',
  status: 'NOMINATED',
  nominatedByUserId: 'user-9',
  nominatedByName: 'أمير الخطيب',
  managerApprovedAt: null,
  managerApprovedByName: null,
  dpoApprovedByUserId: null,
  dpoApprovedByName: null,
  combinedDutyAct: null,
  dpoApprovedAt: null,
  executedAt: null,
  slaDueAt: null,
  createdAt: '2026-12-20T09:00:00.000Z',
  hasCertificateOfDestruction: false,
  certificate: null,
  runsAt: null,
  items: [item(1), item(2)],
  ...part,
});

async function mockDisposal(
  page: Page,
  data: {
    due?: DueCustomer[];
    dueLeads?: DueLead[];
    batches?: DisposalBatch[];
    kept?: boolean;
    holdsOnEveryone?: number;
    status?: number;
  } = {},
) {
  const answer = (route: Route, json: unknown) =>
    data.status
      ? route.fulfill({
          status: data.status,
          json: { statusCode: data.status, message: 'Internal server error' },
        })
      : route.fulfill({ status: 200, json });
  await page.route(`${API}/retention-schedule**`, (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route(`${API}/retention-notices**`, (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route(`${API}/retention-archive/**`, (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route(`${API}/disposal-batches`, (route) =>
    answer(route, data.batches ?? []),
  );
  await page.route(`${API}/disposal-batches/due`, (route) =>
    answer(route, data.due ?? []),
  );
  await page.route(`${API}/disposal-batches/due-leads`, (route) =>
    answer(route, data.dueLeads ?? []),
  );
  await page.route(`${API}/disposal-batches/erased-list`, (route) =>
    answer(route, {
      kept: data.kept ?? true,
      waiting: 0,
      holdsOnEveryone: data.holdsOnEveryone ?? 0,
    }),
  );
}

const blocked = (
  n: number,
  part: Partial<BlockedRecord> = {},
): BlockedRecord => ({
  customerId: `b-${n}`,
  customerNumber: n,
  customerName: n === 1 ? LONG_NAME : NAMES[n % NAMES.length],
  blockedOn: '2026-11-02',
  identityErasedOn: null,
  openedByYouToday: false,
  ...part,
});

const paper = (n: number, part: Partial<LoosePaper> = {}): LoosePaper => ({
  id: `paper-${n}`,
  documentId: `doc-${n}`,
  fileName: `موافقة-العميل-${n}.pdf`,
  customerId: `c-${n}`,
  customerNumber: n,
  customerName: n === 1 ? LONG_NAME : NAMES[n % NAMES.length],
  uploadedByName: 'سامر الخطيب',
  uploadedAt: '2026-12-24T09:00:00.000Z',
  deletedOn: '2026-12-31T09:00:00.000Z',
  daysLeft: 5,
  noticeWrittenAt: null,
  ...part,
});

async function mockPapers(page: Page, papers: LoosePapers | number) {
  await page.route(`${API}/co-brokerage-agreements**`, (route) =>
    route.fulfill({
      status: 200,
      json: {
        mayManage: true,
        choices: { insurers: [], lines: [] },
        tab: 'incomplete',
        counts: { incomplete: 0, complete: 0 },
        items: [],
        total: 0,
        page: 0,
        pageSize: 25,
      },
    }),
  );
  await page.route(
    `${API}/co-brokerage-agreements/papers/unattached`,
    (route) =>
      typeof papers === 'number'
        ? route.fulfill({
            status: papers,
            json: { statusCode: papers, message: 'Internal server error' },
          })
        : route.fulfill({ status: 200, json: papers }),
  );
}

async function fits(page: Page, what: string) {
  const m = await page.evaluate(() => {
    const col = document.querySelector('[data-app-content]');
    return {
      doc: document.documentElement.scrollWidth - window.innerWidth,
      column: col ? col.scrollWidth - col.clientWidth : null,
    };
  });
  expect(m.doc, `${what}: the document scrolls sideways`).toBeLessThanOrEqual(
    1,
  );
  expect(m.column, `${what}: no content column`).not.toBeNull();
  expect(m.column, `${what}: the column scrolls sideways`).toBeLessThanOrEqual(
    1,
  );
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
  });
}

for (const width of WIDTHS) {
  test.describe(`module 11, a record's life at ${width}`, () => {
    test.use({ viewport: { width, height: width === 390 ? 844 : 900 } });

    // ── the disposal list ─────────────────────────────────────────────────────────────────

    test('erasure — the address opens the tab, and an empty office is told what comes next', async ({
      page,
    }) => {
      await signIn(page, [NOMINATE]);
      await mockDisposal(page);
      await page.goto('/retention-disposal?tab=batches');
      const panel = page.getByTestId('disposal-panel');
      await expect(panel.getByText(ar('m11DueNone'))).toBeVisible();
      await expect(panel.getByText(ar('m11DueNoneNext'))).toBeVisible();
      await expect(panel.getByText(ar('rdNoBatches'))).toBeVisible();
      await expect(panel.getByText(ar('m11NoBatchesNext'))).toBeVisible();
      await fits(page, 'erasure, empty');
    });

    test('refused — who holds none of the screen reads one sentence with the permissions’ names, no code and no empty card', async ({
      page,
    }) => {
      await signIn(page, ['customer.read']);
      await page.route(`${API}/**`, (route) =>
        /\/(auth|notifications)/.test(route.request().url())
          ? route.fallback()
          : route.fulfill({
              status: 403,
              json: { code: 'PERMISSION_IS_NOT_HELD', message: 'forbidden' },
            }),
      );
      await page.goto('/retention-disposal');
      const refusal = page.getByTestId('retention-refused');
      await expect(refusal).toContainText(
        permissionNameAr('retention-schedule.read'),
      );
      await expect(refusal).not.toContainText('retention-schedule');
      await expect(page.locator('[data-retention-tabs]')).toHaveCount(0);
      await fits(page, 'retention, refused');
    });

    test('erasure — a failed read is said in Arabic and nothing is claimed empty', async ({
      page,
    }) => {
      await signIn(page, [NOMINATE]);
      await mockDisposal(page, { status: 500 });
      await page.goto('/retention-disposal?tab=batches');
      const panel = page.getByTestId('disposal-panel');
      await expect(panel.getByRole('alert')).toContainText(ar('rdListBatches'));
      await expect(panel).not.toContainText('Internal server error');
      await expectAbsentWithin(panel, (s) => s.getByText(ar('m11DueNone')));
      await expectAbsentWithin(panel, (s) => s.getByText(ar('rdNoBatches')));
    });

    test('erasure — two hundred due: chosen across pages, confirmed, and sent as ids', async ({
      page,
    }) => {
      await signIn(page, [NOMINATE]);
      await mockDisposal(page, {
        due: Array.from({ length: 200 }, (_, i) => due(i + 1)),
      });
      let sent: unknown = null;
      await page.route(`${API}/disposal-batches`, (route) => {
        if (route.request().method() !== 'POST') return route.fallback();
        sent = route.request().postDataJSON();
        return route.fulfill({ status: 201, json: batch() });
      });
      await page.goto('/retention-disposal?tab=batches');
      const nominate = page.getByTestId('nominate-for-erasure-trigger');
      await expect(page.locator('[data-due-customer="1"]')).toBeVisible();
      await expect(nominate).toHaveAttribute('aria-disabled', 'true');
      await fits(page, 'erasure, two hundred due');
      await shot(page, 'erasure-due', width);

      await page
        .getByRole('checkbox', {
          name: ar('m11ChooseCustomer', { الرقم: ltrIsolate('2') }),
          exact: true,
        })
        .check();
      await page
        .getByTestId('disposal-panel')
        .getByRole('button', { name: ar('pagingNext') })
        .click();
      await page
        .getByRole('checkbox', {
          name: ar('m11ChooseCustomer', { الرقم: ltrIsolate('26') }),
        })
        .check();
      await nominate.click();
      const dialog = page.getByTestId('nominate-for-erasure');
      await expect(dialog).toContainText(ar('m11NominateBody'));
      await dialog
        .getByRole('button', { name: ar('m11NominateYes'), exact: true })
        .click();
      await expect
        .poll(() => sent)
        .toEqual({ customerIds: ['due-2', 'due-26'] });
    });

    test('erasure — the days of changing one’s mind: one is taken out with a reason, and nobody can run it', async ({
      page,
    }) => {
      await signIn(page, [NOMINATE, APPROVE]);
      await mockDisposal(page, {
        batches: [
          batch({
            status: 'DPO_APPROVED',
            managerApprovedAt: '2026-12-21T09:00:00.000Z',
            managerApprovedByName: 'أمير الخطيب',
            dpoApprovedAt: '2026-12-22T09:00:00.000Z',
            dpoApprovedByName: 'هالة النجار',
            runsAt: '2099-01-01T09:00:00.000Z',
          }),
        ],
      });
      let body: unknown = null;
      await page.route(
        `${API}/disposal-batches/batch-1/items/item-1/cancel`,
        (route) => {
          body = route.request().postDataJSON();
          return route.fulfill({ status: 201, json: batch() });
        },
      );
      await page.goto('/retention-disposal?tab=batches');
      const card = page.locator('[data-disposal-batch="batch-1"]');
      await expect(page.getByTestId('batch-waiting-batch-1')).toBeVisible();
      await expectAbsentWithin(card, (s) => s.getByTestId('erase-now-batch-1'));
      await fits(page, 'erasure, waiting');
      await shot(page, 'erasure-waiting', width);

      await page.getByTestId('cancel-erasure-1').click();
      const panel = page.getByTestId('cancel-erasure-panel');
      await page.getByTestId('cancel-erasure-reason').fill('قصير');
      await page.getByTestId('cancel-erasure-submit').click();
      await expect(page.getByTestId('cancel-erasure-reason')).toHaveAttribute(
        'aria-invalid',
        'true',
      );
      expect(body).toBeNull();
      await page
        .getByTestId('cancel-erasure-reason')
        .fill('طلب العميل الإبقاء على ملفه');
      await page.getByTestId('cancel-erasure-submit').click();
      await expect
        .poll(() => body)
        .toEqual({ reason: 'طلب العميل الإبقاء على ملفه' });
      await expect(panel).toBeHidden();
    });

    test('erasure — after the days: who was erased is a number, and the certificate comes next', async ({
      page,
    }) => {
      await signIn(page, [APPROVE]);
      await mockDisposal(page, {
        kept: false,
        holdsOnEveryone: 1,
        batches: [
          batch({
            status: 'EXECUTED',
            executedAt: '2026-12-27T09:00:00.000Z',
            items: [
              item(1, {
                customerName: null,
                state: 'ERASED',
                executedAt: '2026-12-27T09:00:00.000Z',
                oldAuditRowsRemaining: 4,
              }),
              item(2, {
                state: 'CANCELLED',
                cancelledAt: '2026-12-25T09:00:00.000Z',
                cancelledByName: 'هالة النجار',
                cancelReason: 'طلب العميل الإبقاء على ملفه',
              }),
            ],
          }),
        ],
      });
      await page.goto('/retention-disposal?tab=batches');
      await expect(page.locator('[data-disposal-item="1"]')).toContainText(
        ar('m11CustomerErased'),
      );
      await expect(page.locator('[data-disposal-item="2"]')).toContainText(
        'طلب العميل الإبقاء على ملفه',
      );
      await expect(page.getByTestId('erased-list-not-kept')).toBeVisible();
      // A court hold that names nobody stops everyone, and an empty list would not say so.
      await expect(page.getByTestId('holds-on-everyone')).toHaveText(
        ar('m11HoldsOnEveryone'),
      );
      await expect(
        page.getByRole('button', { name: ar('rdIssueCertificateButton') }),
      ).toBeVisible();
      // An approver does not nominate, so the list of who is due is not his.
      await expectAbsentWithin(page.getByTestId('disposal-panel'), (s) =>
        s.getByText(ar('m11DueHeading')),
      );
      await fits(page, 'erasure, executed');
      await shot(page, 'erasure-done', width);
    });

    // ── leads who never became customers (owner decision 242/1) ────────────────────────────

    test('erasure — leads stand in a list of their own: none with the reason nobody is told, then chosen and sent as lead ids', async ({
      page,
    }) => {
      await signIn(page, [NOMINATE]);
      await mockDisposal(page, { due: [due(2)] });
      await page.goto('/retention-disposal?tab=batches');
      const none = page.getByTestId('due-leads-none');
      await expect(none).toContainText(ar('m18aDueLeadsNone'));
      await expect(none).toContainText(ar('m18aDueLeadsNoneNext'));
      // The customers' list is not the leads' list.
      await expect(page.locator('[data-due-customer="2"]')).toBeVisible();
      await fits(page, 'erasure, no lead due');

      await mockDisposal(page, {
        due: [due(2)],
        dueLeads: Array.from({ length: 30 }, (_, i) => dueLead(i + 1)),
      });
      let sent: unknown = null;
      await page.route(`${API}/disposal-batches`, (route) => {
        if (route.request().method() !== 'POST') return route.fallback();
        sent = route.request().postDataJSON();
        return route.fulfill({ status: 201, json: batch() });
      });
      await page.reload();
      const leads = page.getByTestId('leads-due-for-erasure');
      await expect(leads.locator('[data-due-lead="lead-1"]')).toContainText(
        LONG_NAME,
      );
      await expect(leads.locator('[data-due-lead="lead-2"]')).toContainText(
        formatDate('2025-03-04', 'AR'),
      );
      // A lead is not in the customers' list, and a customer is not in the leads'.
      await expectAbsentWithin(leads, (s) => s.locator('[data-due-customer]'));
      await expectAbsentWithin(page.getByTestId('due-for-erasure'), (s) =>
        s.locator('[data-due-lead]'),
      );
      const nominate = page.getByTestId('nominate-leads-for-erasure-trigger');
      await expect(nominate).toHaveAttribute('aria-disabled', 'true');
      await fits(page, 'erasure, thirty leads due');
      await shot(page, 'erasure-leads-due', width);

      await leads
        .getByRole('checkbox', {
          name: ar('m18aChooseLead', { الاسم: NAMES[2] }),
          exact: true,
        })
        .first()
        .check();
      await nominate.click();
      const dialog = page.getByTestId('nominate-leads-for-erasure');
      await expect(dialog).toContainText(ar('m11NominateBody'));
      await dialog
        .getByRole('button', { name: ar('m11NominateYes'), exact: true })
        .click();
      await expect.poll(() => sent).toEqual({ leadIds: ['lead-2'] });
    });

    test('erasure — a request says of each line whether it names a customer or a lead, and an erased lead has no name', async ({
      page,
    }) => {
      await signIn(page, [NOMINATE, APPROVE]);
      await mockDisposal(page, {
        batches: [
          batch({
            status: 'DPO_APPROVED',
            managerApprovedAt: '2026-12-21T09:00:00.000Z',
            dpoApprovedAt: '2026-12-22T09:00:00.000Z',
            runsAt: '2099-01-01T09:00:00.000Z',
            items: [
              item(7),
              leadItem(1),
              leadItem(2, {
                leadName: null,
                state: 'ERASED',
                executedAt: '2026-12-27T09:00:00.000Z',
              }),
            ],
          }),
        ],
      });
      let body: unknown = null;
      await page.route(
        `${API}/disposal-batches/batch-1/items/lead-item-1/cancel`,
        (route) => {
          body = route.request().postDataJSON();
          return route.fulfill({ status: 201, json: batch() });
        },
      );
      await page.goto('/retention-disposal?tab=batches');
      const card = page.locator('[data-disposal-batch="batch-1"]');
      await expect(card).toContainText(
        ar('m18aBatchTitleWithLeads', {
          التاريخ: formatDate('2026-12-20T09:00:00.000Z', 'AR'),
          العملاء: formatNumber(1, 'AR'),
          المحتملون: formatNumber(2, 'AR'),
        }),
      );
      await expect(card.locator('[data-disposal-item="7"]')).toHaveAttribute(
        'data-kind',
        'CUSTOMER',
      );
      const lead = card.locator('[data-disposal-lead="lead-1"]');
      await expect(lead).toHaveAttribute('data-kind', 'LEAD');
      await expect(lead).toContainText(
        ar('m18aLeadLine', { الاسم: LONG_NAME }),
      );
      const erased = card.locator('[data-disposal-lead="lead-2"]');
      await expect(erased).toContainText(
        ar('m18aLeadLine', { الاسم: ar('m18aLeadErasedName') }),
      );
      await expect(erased).toContainText(
        ar('m18aLeadErasedOn', {
          التاريخ: formatDate('2026-12-27T09:00:00.000Z', 'AR'),
        }),
      );
      await fits(page, 'erasure, a request with leads');
      await shot(page, 'erasure-leads-request', width);

      // A lead is taken out with a reason, exactly as a customer is.
      await page.getByTestId('cancel-erasure-lead-lead-item-1').click();
      const panel = page.getByTestId('cancel-erasure-panel');
      await expect(panel).toContainText(ar('m18aCancelLeadHeading'));
      await expect(panel).toContainText(ar('m18aCancelLeadIntro'));
      await page
        .getByTestId('cancel-erasure-reason')
        .fill('عاد وطلب عرضاً جديداً من المكتب');
      await page.getByTestId('cancel-erasure-submit').click();
      await expect
        .poll(() => body)
        .toEqual({ reason: 'عاد وطلب عرضاً جديداً من المكتب' });
    });

    // ── the blocked files ─────────────────────────────────────────────────────────────────

    const blockedPage = (items: BlockedRecord[], total = items.length) => ({
      items,
      total,
      page: 0,
      pageSize: 25,
    });

    test('blocked files — empty, then a search that matches nobody', async ({
      page,
    }) => {
      await signIn(page, ['retention.archive.retrieve']);
      await mockDisposal(page);
      await page.route(`${API}/blocked-records**`, (route) =>
        route.fulfill({ status: 200, json: blockedPage([]) }),
      );
      await page.goto('/retention-disposal?tab=blocked');
      const list = page.getByTestId('blocked-records');
      await expect(list).toContainText(ar('m11BlockedNone'));
      await expect(list).toContainText(ar('m11BlockedNoneNext'));
      await page.getByTestId('blocked-search').fill('99');
      await expect(list).toContainText(ar('m11BlockedNoMatch'));
      await fits(page, 'blocked, empty');
    });

    test('blocked files — «حدِّث القائمة الآن» writes the list again and says how many are blocked, and a failure is said in Arabic', async ({
      page,
    }) => {
      await signIn(page, ['retention.archive.retrieve']);
      await mockDisposal(page);
      let rows: BlockedRecord[] = [];
      let refreshes = 0;
      let fails = false;
      await page.route(`${API}/blocked-records**`, (route) =>
        route.fulfill({ status: 200, json: blockedPage(rows) }),
      );
      await page.route(`${API}/blocked-records/refresh`, (route) => {
        if (fails)
          return route.fulfill({
            status: 500,
            json: { statusCode: 500, message: 'Internal server error' },
          });
        refreshes += 1;
        rows = [blocked(7)];
        return route.fulfill({ status: 201, json: { changed: 1, blocked: 1 } });
      });
      await page.goto('/retention-disposal?tab=blocked');
      const list = page.getByTestId('blocked-records');
      await expect(list).toContainText(ar('m11BlockedNone'));
      await expect(list).toContainText(ar('m18aBlockedRefreshHint'));
      await page.getByTestId('blocked-refresh').click();
      await expect(page.getByTestId('blocked-done')).toHaveText(
        ar('m18aBlockedRefreshed', { العدد: formatNumber(1, 'AR') }),
      );
      // The list was read again after it: whoever was blocked a moment ago is in it.
      await expect(page.locator('[data-blocked="7"]')).toBeVisible();
      expect(refreshes).toBe(1);
      await fits(page, 'blocked, refreshed');

      fails = true;
      await page.getByTestId('blocked-refresh').click();
      await expect(list.getByRole('alert')).toBeVisible();
      await expect(list).not.toContainText('Internal server error');
      // The list that was there stays.
      await expect(page.locator('[data-blocked="7"]')).toBeVisible();
    });

    test('blocked files — the whole list arriving late does not cover what was searched for', async ({
      page,
    }) => {
      await signIn(page, ['retention.archive.retrieve']);
      await mockDisposal(page);
      let letGo = () => {};
      const late = new Promise<void>((resolve) => {
        letGo = resolve;
      });
      let answeredLate = false;
      await page.route(`${API}/blocked-records**`, async (route) => {
        const searched = new URL(route.request().url()).searchParams.get(
          'search',
        );
        if (searched) {
          await route.fulfill({ status: 200, json: blockedPage([blocked(4)]) });
          return;
        }
        await late;
        await route.fulfill({
          status: 200,
          json: blockedPage([blocked(1), blocked(2), blocked(4)]),
        });
        answeredLate = true;
      });
      await page.goto('/retention-disposal?tab=blocked');
      await page.getByTestId('blocked-search').fill('4');
      await expect(page.locator('[data-blocked]')).toHaveCount(1);
      const whole = page.waitForResponse(
        (r) =>
          r.url().includes('/blocked-records') && !/search=4/.test(r.url()),
      );
      letGo();
      await whole;
      await expect.poll(() => answeredLate).toBe(true);
      await page.evaluate(
        () =>
          new Promise((done) =>
            requestAnimationFrame(() => requestAnimationFrame(done)),
          ),
      );
      await expect(page.locator('[data-blocked]')).toHaveCount(1);
    });

    test('blocked files — a list of two hundred, one opened with a basis and a reason, one who came back', async ({
      page,
    }) => {
      await signIn(page, ['retention.archive.retrieve', 'customer.read']);
      await mockDisposal(page);
      const rows = [
        blocked(1),
        blocked(2, { openedByYouToday: true }),
        blocked(3, { customerName: null, identityErasedOn: '2026-12-01' }),
        ...Array.from({ length: 22 }, (_, i) => blocked(i + 4)),
      ];
      await page.route(`${API}/blocked-records**`, (route) =>
        route.fulfill({ status: 200, json: blockedPage(rows, 200) }),
      );
      await page.route(`${API}/retention-archive/bases`, (route) =>
        route.fulfill({
          status: 200,
          json: [
            { basis: 'JUDICIAL_REQUEST', description: 'x' },
            { basis: 'OTHER', description: 'x' },
          ],
        }),
      );
      const bodies: Record<string, unknown> = {};
      await page.route(`${API}/blocked-records/b-1/*`, (route) => {
        bodies[route.request().url().split('/').pop() ?? ''] = route
          .request()
          .postDataJSON();
        return route.fulfill({
          status: 201,
          json: { customerId: 'b-1', customerNumber: 1 },
        });
      });
      await page.goto('/retention-disposal?tab=blocked');
      await expect(page.locator('[data-blocked="1"]')).toBeVisible();
      await expect(
        page
          .locator('[data-blocked="2"]')
          .getByRole('link', { name: ar('m11GoToFile') }),
      ).toBeVisible();
      const erased = page.locator('[data-blocked="3"]');
      await expect(erased).toContainText(ar('m11CustomerErased'));
      await expectAbsentWithin(erased, (s) => s.getByRole('button'));
      await fits(page, 'blocked, two hundred');
      await shot(page, 'blocked-files', width);

      await page.getByTestId('open-blocked-1').click();
      await page.getByTestId('open-blocked-submit').click();
      await expect(page.getByTestId('open-blocked-reason')).toHaveAttribute(
        'aria-invalid',
        'true',
      );
      await page
        .getByTestId('open-blocked-basis')
        .selectOption({ label: ar('rdRetrieveBasisJudicial') });
      await page
        .getByTestId('open-blocked-reason')
        .fill('كتاب محكمة بداية عمّان رقم 12');
      await expect(page.getByTestId('open-blocked-meaning')).toBeVisible();
      // The sentence about an empty box leaves when the box is filled, not at the next press.
      await expect(page.getByTestId('open-blocked-reason')).toHaveAttribute(
        'aria-invalid',
        'false',
      );
      await shot(page, 'blocked-open', width);
      await page.getByTestId('open-blocked-submit').click();
      await expect(page.getByTestId('blocked-done')).toContainText(
        ar('m11OpenedDone', { الرقم: ltrIsolate('1') }),
      );
      expect(bodies.open).toEqual({
        basis: 'JUDICIAL_REQUEST',
        reason: 'كتاب محكمة بداية عمّان رقم 12',
      });

      await page.getByTestId('return-blocked-1').click();
      await page
        .getByTestId('return-blocked-reason')
        .fill('وقّع وثيقة جديدة معنا');
      await page.getByTestId('return-blocked-submit').click();
      await expect(page.getByTestId('blocked-done')).toContainText(
        ar('m11CameBackDone', { الرقم: ltrIsolate('1') }),
      );
      expect(bodies.return).toEqual({ reason: 'وقّع وثيقة جديدة معنا' });
    });

    test('blocked files — somebody without the code is not offered the tab', async ({
      page,
    }) => {
      await signIn(page, [NOMINATE]);
      await mockDisposal(page);
      await page.goto('/retention-disposal?tab=batches');
      await expect(page.getByTestId('disposal-panel')).toBeVisible();
      await expectAbsentWithin(page.locator('main'), (s) =>
        s.getByRole('tab', { name: ar('m11BlockedHeading') }),
      );
    });

    // ── the papers no agreement names ─────────────────────────────────────────────────────

    test('loose papers — none, and a failed read', async ({ page }) => {
      await signIn(page, ['co-brokerage.manage']);
      await mockPapers(page, { days: 7, mayAttach: true, items: [] });
      await page.goto('/co-brokerage?tab=papers&paper=paper-9');
      const body = page.getByTestId('loose-papers');
      await expect(body).toContainText(ar('m11PapersNone'));
      // The bell brought him here for a paper that is no longer waiting.
      await expect(page.getByTestId('loose-paper-gone')).toBeVisible();
      await fits(page, 'papers, none');

      await mockPapers(page, 500);
      await page.reload();
      await expect(page.locator('main').getByRole('alert')).toContainText(
        'حاول مرة أخرى',
      );
    });

    test('loose papers — the bell’s paper stands first, and it is attached to an agreement that lacks it', async ({
      page,
    }) => {
      await signIn(page, ['co-brokerage.manage', 'co-brokerage.read']);
      await mockPapers(page, {
        days: 7,
        mayAttach: true,
        items: [paper(1), paper(2, { daysLeft: 2 }), paper(3)],
      });
      const agreement = (id: string, subject: string, has: boolean) => ({
        id,
        updatedAt: '2026-12-20T09:00:00.000Z',
        subject,
        customer: { id: 'c-2', name: NAMES[2] },
        insurer: { id: 'i', nameAr: 'شركة البتراء', nameEn: 'Petra' },
        conditions: {
          customerConsent: {
            met: has,
            missingReason: null,
            paper: has ? { documentId: 'd', fileName: 'f.pdf' } : null,
          },
          insurerConsent: { met: false, missingReason: null, paper: null },
          signedAgreement: { met: false, missingReason: null, paper: null },
        },
      });
      await page.route(
        `${API}/co-brokerage-agreements?customerId=c-2**`,
        (route) =>
          route.fulfill({
            status: 200,
            json: {
              mayManage: true,
              choices: null,
              tab: null,
              counts: { incomplete: 2, complete: 0 },
              items: [
                agreement('a-1', 'تأمين أسطول المركبات', false),
                agreement('a-2', 'تأمين المستودعات', true),
              ],
              total: 2,
              page: 0,
              pageSize: 200,
            },
          }),
      );
      let patched: unknown = null;
      await page.route(`${API}/co-brokerage-agreements/a-1`, (route) => {
        patched = route.request().postDataJSON();
        return route.fulfill({ status: 200, json: {} });
      });
      await page.goto('/co-brokerage?tab=papers&paper=paper-2');
      const first = page.locator('[data-loose-paper]').first();
      await expect(first).toHaveAttribute('data-loose-paper', 'paper-2');
      await expect(first).toHaveAttribute('aria-current', 'true');
      await fits(page, 'papers, three');
      await shot(page, 'loose-papers', width);

      await page.getByTestId('attach-paper-paper-2').click();
      await page
        .getByTestId('attach-paper-kind')
        .selectOption({ label: ar('m13CondCustomerConsent') });
      const target = page.getByTestId('attach-paper-target');
      await expect(target).toContainText('تأمين أسطول المركبات');
      // The one that already has the customer's consent is not offered.
      await expect(target).not.toContainText('تأمين المستودعات');
      await target.selectOption('a-1');
      await page.getByTestId('attach-paper-submit').click();
      await expect(page.getByTestId('co-brokerage-message')).toContainText(
        ar('m11PaperAttached'),
      );
      expect(patched).toEqual({
        customerConsentDocumentId: 'doc-2',
        expectedUpdatedAt: '2026-12-20T09:00:00.000Z',
      });
    });

    test('loose papers — a new agreement opens for the paper’s own customer with the paper in its place', async ({
      page,
    }) => {
      await signIn(page, ['co-brokerage.manage', 'co-brokerage.read']);
      await mockPapers(page, { days: 7, mayAttach: true, items: [paper(2)] });
      await page.goto('/co-brokerage?tab=papers');
      await page.getByTestId('attach-paper-paper-2').click();
      await page
        .getByTestId('attach-paper-kind')
        .selectOption({ label: ar('m13CondAgreement') });
      await page
        .getByTestId('attach-paper-target')
        .selectOption({ label: ar('m11PaperNewAgreement') });
      await page.getByTestId('attach-paper-submit').click();
      const form = page.getByTestId('co-brokerage-panel');
      await expect(form).toContainText('العميل رقم 2');
      await expect(page.getByTestId('co-stored-signedAgreement')).toContainText(
        'موافقة-العميل-2.pdf',
      );
      // And every box that still takes a file says when a paper is deleted.
      await expect(
        form.locator('[data-condition-form="customerConsent"]'),
      ).toContainText(ar('m11PaperWaits', { الأيام: '7' }));
      await shot(page, 'paper-new-agreement', width);
    });

    test('loose papers — whoever only reads sees his papers and is offered no attaching', async ({
      page,
    }) => {
      await signIn(page, ['co-brokerage.read']);
      await mockPapers(page, { days: 7, mayAttach: false, items: [paper(1)] });
      await page.goto('/co-brokerage?tab=papers');
      const card = page.locator('[data-loose-paper="paper-1"]');
      await expect(card).toContainText(LONG_NAME);
      await expectAbsentWithin(card, (s) =>
        s.getByTestId('attach-paper-paper-1'),
      );
      await fits(page, 'papers, reader');
    });
  });
}
