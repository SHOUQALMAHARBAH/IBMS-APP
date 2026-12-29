import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import {
  expectAbsentWithin,
  shellPiecesOutsideWindow,
} from './support/anchored';
import { drawnOrder } from './support/drawn-order';
import { translate, type TranslationKey } from '../lib/i18n/translations';
import type {
  AuditCustomer,
  AuditEntryDetail,
  AuditLogEntry,
} from '../lib/audit-trail/audit-trail-api';

/*
 * MODULE 11 — THE STATES GATE FOR THE AUDIT SCREEN (owner decision 240).
 *
 * A row names its customer by number and by the name his live file holds, says he was erased once he
 * was, names the fields that changed in Arabic, and opens into what stood in each. FIXTURES: who may be
 * shown what is decided and proved in the api (`module-11-audit-without-identity.e2e-spec.ts`).
 */

const WIDTHS = [1440, 390] as const;
const API = 'http://localhost:4000';
const ar = (key: TranslationKey, params?: Record<string, string | number>) =>
  translate('AR', key, params);

const ME = {
  id: 'user-1',
  email: 'audit@ibms.test',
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
const LOG = 'audit-log.read';
const LONG_NAME =
  'شركة أبناء عبد الرحمن عبد القادر الحوراني للتجارة العامة والاستيراد والتصدير والخدمات اللوجستية المساهمة الخاصة المحدودة';

const customer = (part: Partial<AuditCustomer> = {}): AuditCustomer => ({
  id: 'c-50',
  customerNumber: 50,
  name: 'سامر الخطيب',
  erased: false,
  ...part,
});

const row = (n: number, part: Partial<AuditLogEntry> = {}): AuditLogEntry => ({
  id: `row-${n}`,
  userId: 'user-9',
  actorName: 'رنا العبدالله',
  action: 'UPDATE',
  entityType: 'CustomerIdentifierCorrection',
  entityId: `0e0e0e0e-0000-4000-8000-${String(n).padStart(12, '0')}`,
  beforeValue: null,
  afterValue: null,
  isSensitiveDataAccess: false,
  occurredAt: '2026-12-20T09:00:00.000Z',
  customer: customer(),
  changedFields: ['registeredAddress'],
  ...part,
});

async function signIn(page: Page, permissions: string[]) {
  await page.route('**/auth/refresh', (route) =>
    route.fulfill({ status: 200, json: { accessToken: 'fake-access-token' } }),
  );
  await page.route('**/auth/me', (route) =>
    route.fulfill({ status: 200, json: { ...ME, permissions } }),
  );
  await page.route(`${API}/notifications`, (route) =>
    route.fulfill({ status: 200, json: { items: [], total: 0 } }),
  );
  await page.route(`${API}/audit-trail/entity-types`, (route) =>
    route.fulfill({
      status: 200,
      json: ['CustomerIdentifierCorrection', 'CustomerSearch', 'Policy'],
    }),
  );
}

/** The log's answer, and the query each request carried. */
async function mockLog(
  page: Page,
  items: AuditLogEntry[],
  more: { customer?: AuditCustomer | null; status?: number } = {},
): Promise<URLSearchParams[]> {
  const asked: URLSearchParams[] = [];
  await page.route(`${API}/audit-trail?**`, (route) => {
    const query = new URL(route.request().url()).searchParams;
    asked.push(query);
    if (more.status) {
      return route.fulfill({
        status: more.status,
        json: { statusCode: more.status, message: 'Internal server error' },
      });
    }
    const at = Number(query.get('page') ?? 0);
    return route.fulfill({
      status: 200,
      json: {
        items: items.slice(at * 50, at * 50 + 50),
        total: items.length,
        page: at,
        pageSize: 50,
        ...(more.customer === undefined ? {} : { customer: more.customer }),
      },
    });
  });
  return asked;
}

async function browse(page: Page) {
  await page.getByRole('button', { name: ar('atBrowseButton') }).click();
}

async function fits(page: Page, what: string) {
  const m = await page.evaluate(() => {
    const col = document.querySelector('[data-app-content]');
    return {
      doc: document.documentElement.scrollWidth - window.innerWidth,
      column: col ? col.scrollWidth - col.clientWidth : null,
      table: [...document.querySelectorAll('[data-pipeline-table]')].map(
        (t) => t.scrollWidth - (t.parentElement?.clientWidth ?? 0),
      ),
    };
  });
  expect(m.doc, `${what}: the document scrolls sideways`).toBeLessThanOrEqual(
    1,
  );
  expect(m.column, `${what}: no content column`).not.toBeNull();
  expect(m.column, `${what}: the column scrolls sideways`).toBeLessThanOrEqual(
    1,
  );
  for (const over of m.table) {
    expect(
      over,
      `${what}: the table is wider than its card`,
    ).toBeLessThanOrEqual(1);
  }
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
  test.describe(`module 11, the audit screen at ${width}`, () => {
    test.use({ viewport: { width, height: width === 390 ? 844 : 900 } });

    test('a row names its customer, what changed in Arabic, and never a machine word', async ({
      page,
    }) => {
      await signIn(page, [LOG]);
      await mockLog(page, [
        row(1, {
          changedFields: [
            'registeredAddress',
            'contactPhone',
            'reason',
            'status',
            'aFieldNobodyHasWorded',
          ],
        }),
        row(2, { customer: customer({ customerNumber: 7, name: LONG_NAME }) }),
        row(3, {
          customer: customer({
            customerNumber: 3738,
            name: null,
            erased: true,
          }),
        }),
        row(4, {
          entityType: 'CustomerSearch',
          action: 'READ',
          customer: null,
          changedFields: [],
        }),
      ]);
      await page.goto('/audit-trail');
      await browse(page);

      const table = page.locator('[data-pipeline-table="audit-log"]');
      await expect(table).toContainText('العميل رقم 50 · سامر الخطيب');
      await expect(table).toContainText(LONG_NAME);
      // After his erasure the number stays, and the screen says why there is no name.
      await expect(table).toContainText(
        `العميل رقم 3738 · ${ar('m11CustomerErased')}`,
      );
      await expect(table).toContainText(
        ar('m11aKindCustomerIdentifierCorrection'),
      );
      await expect(table).toContainText(ar('m11aKindCustomerSearch'));

      const changed = table.locator('[data-audit-changed]').first();
      await expect(changed).toContainText(ar('customerFieldRegisteredAddress'));
      await expect(changed).toContainText(ar('customerFieldContactPhone'));
      await expect(changed).toContainText(ar('m11aFieldReason'));
      // The fourth, and the one with no word yet, are counted.
      await expect(changed).toContainText(ar('m11aMoreFields', { العدد: 2 }));

      for (const machine of [
        'registeredAddress',
        'aFieldNobodyHasWorded',
        'CustomerIdentifierCorrection',
        'CustomerSearch',
        '0e0e0e0e',
      ]) {
        await expect(table).not.toContainText(machine);
      }
      await fits(page, 'the log');
      await shot(page, 'audit-log', width);
    });

    test('a search by customer number sends the number and says whose records these are', async ({
      page,
    }) => {
      await signIn(page, [LOG]);
      const asked = await mockLog(page, [row(1)], { customer: customer() });
      await page.goto('/audit-trail');
      const box = page.getByLabel(ar('m11aCustomerNumberFilter'));

      // Letters are refused under the box, and nothing is asked of the server.
      await box.fill('سامر');
      await browse(page);
      await expect(
        page.getByText(ar('m11aCustomerNumberInvalid')),
      ).toBeVisible();
      expect(asked).toHaveLength(0);

      // As an Arabic keyboard writes it.
      await box.fill('\u0665\u0660');
      await browse(page);
      await expect(page.locator('[data-audit-of-customer]')).toContainText(
        'العميل رقم 50 · سامر الخطيب',
      );
      expect(asked.at(-1)?.get('customerNumber')).toBe('50');
      await fits(page, 'one customer');
    });

    test('a number nobody has, and a search that matched nothing, say two different things', async ({
      page,
    }) => {
      await signIn(page, [LOG]);
      await mockLog(page, [], { customer: null });
      await page.goto('/audit-trail');
      await page.getByLabel(ar('m11aCustomerNumberFilter')).fill('9999');
      await browse(page);
      const empty = page.locator('[data-audit-empty]');
      await expect(empty).toHaveAttribute('data-audit-empty', 'number');
      await expect(empty).toContainText('9999');

      await mockLog(page, []);
      await page.getByLabel(ar('m11aCustomerNumberFilter')).fill('');
      await browse(page);
      await expect(empty).toHaveAttribute('data-audit-empty', 'none');
      await expect(empty).toContainText(ar('m11aNoneMatched'));
      await fits(page, 'nothing matched');
    });

    test('a log that cannot be read says so and claims nothing is empty', async ({
      page,
    }) => {
      await signIn(page, [LOG]);
      await mockLog(page, [], { status: 500 });
      await page.goto('/audit-trail');
      await browse(page);
      const main = page.locator('main');
      await expect(main.getByRole('alert')).toContainText(
        ar('authGenericError'),
      );
      await expect(main).not.toContainText('Internal server error');
      await expectAbsentWithin(main, (s) => s.locator('[data-audit-empty]'));
    });

    test('while the log is on its way the screen says it is loading', async ({
      page,
    }) => {
      await signIn(page, [LOG]);
      let answer: () => void = () => undefined;
      const held = new Promise<void>((done) => (answer = done));
      await page.route(`${API}/audit-trail?**`, async (route) => {
        await held;
        await route.fulfill({
          status: 200,
          json: { items: [row(1)], total: 1, page: 0, pageSize: 50 },
        });
      });
      await page.goto('/audit-trail');
      await browse(page);
      await expect(page.getByText(ar('commonLoading')).first()).toBeAttached();
      answer();
      await expect(page.getByText('العميل رقم 50').first()).toBeVisible();
    });

    test('two hundred rows are read a page at a time', async ({ page }) => {
      await signIn(page, [LOG]);
      const asked = await mockLog(
        page,
        Array.from({ length: 200 }, (_, i) =>
          row(i + 1, { customer: customer({ customerNumber: i + 1 }) }),
        ),
      );
      await page.goto('/audit-trail');
      await browse(page);
      await expect(page.locator('[data-customer-number="1"]')).toBeVisible();
      await fits(page, 'two hundred');
      await page.getByRole('button', { name: ar('pagingNext') }).click();
      await expect(page.locator('[data-customer-number="51"]')).toBeVisible();
      expect(asked.at(-1)?.get('page')).toBe('1');
    });

    test('one entry opens: before and after, and each thing this reader is not given says why', async ({
      page,
    }) => {
      await signIn(page, [LOG]);
      await mockLog(page, [row(1)]);
      const entry: AuditEntryDetail = {
        ...row(1),
        changes: [
          {
            field: 'registeredAddress',
            before: [{ kind: 'TEXT', value: 'عمان، شارع الجامعة' }],
            after: [{ kind: 'TEXT', value: `عمان، ${LONG_NAME}` }],
          },
          {
            field: 'contactPhone',
            before: [],
            after: [{ kind: 'TEXT', value: '+962795469413' }],
          },
          {
            field: 'dateOfBirth',
            before: [{ kind: 'NOT_PERMITTED' }],
            after: [{ kind: 'NOT_PERMITTED' }],
          },
          { field: 'reason', before: [], after: [{ kind: 'NOT_KEPT' }] },
          {
            field: 'customerType',
            before: [{ kind: 'WORD', value: 'CORPORATE' }],
            after: [{ kind: 'WORD', value: 'A_VALUE_WITH_NO_WORD' }],
          },
          {
            field: 'isEdd',
            before: [],
            after: [{ kind: 'YES_NO', value: true }],
          },
          {
            field: 'aFieldNobodyHasWorded',
            before: [],
            after: [{ kind: 'NUMBER', value: 3 }],
          },
        ],
      };
      await page.route(`${API}/audit-trail/entries/row-1`, (route) =>
        route.fulfill({ status: 200, json: entry }),
      );
      await page.goto('/audit-trail');
      await browse(page);
      await page.locator('[data-audit-open="row-1"]').click();

      const panel = page.getByTestId('audit-entry');
      await expect(panel).toContainText('العميل رقم 50 · سامر الخطيب');
      const address = panel.locator('[data-audit-change="registeredAddress"]');
      await expect(address).toContainText(ar('customerFieldRegisteredAddress'));
      await expect(address).toContainText(ar('m11aBefore'));
      await expect(address).toContainText('عمان، شارع الجامعة');
      await expect(
        panel.locator('[data-audit-change="dateOfBirth"]'),
      ).toContainText(ar('m11aNotPermitted'));
      await expect(panel.locator('[data-audit-change="reason"]')).toContainText(
        ar('m11aNotKept'),
      );
      const kind = panel.locator('[data-audit-change="customerType"]');
      await expect(kind).toContainText(ar('m11aStoredWord'));
      await expect(kind).not.toContainText('CORPORATE');
      await expect(kind).not.toContainText('A_VALUE_WITH_NO_WORD');
      await expect(
        panel.locator('[data-audit-change="aFieldNobodyHasWorded"]'),
      ).toContainText(ar('m11aOtherField'));
      await expect(panel).not.toContainText('aFieldNobodyHasWorded');
      await expect(panel).toContainText(ar('m11aDetailsRecorded'));
      expect(await drawnOrder(page, '+962795469413')).toBe('+962795469413');
      await fits(page, 'an entry');
      // The panel slides in: the picture is of where it stops.
      await expect
        .poll(() =>
          panel.evaluate((el) => {
            const box = el.getBoundingClientRect();
            return box.left >= 0 && box.right <= window.innerWidth;
          }),
        )
        .toBe(true);
      await shot(page, 'audit-entry', width);

      await panel.getByRole('button', { name: ar('commonClose') }).click();
      await expect(page.locator('[data-audit-open="row-1"]')).toBeFocused();
    });

    test('an entry of an erased customer keeps the number and says the texts went with him', async ({
      page,
    }) => {
      await signIn(page, [LOG]);
      const erased = row(1, {
        customer: customer({ customerNumber: 12, name: null, erased: true }),
      });
      await mockLog(page, [erased]);
      await page.route(`${API}/audit-trail/entries/row-1`, (route) =>
        route.fulfill({
          status: 200,
          json: {
            ...erased,
            changes: [
              {
                field: 'registeredAddress',
                before: [{ kind: 'ERASED' }],
                after: [{ kind: 'ERASED' }],
              },
            ],
          },
        }),
      );
      await page.goto('/audit-trail');
      await browse(page);
      await page.locator('[data-audit-open="row-1"]').click();
      const panel = page.getByTestId('audit-entry');
      await expect(panel).toContainText(
        `العميل رقم 12 · ${ar('m11CustomerErased')}`,
      );
      await expect(
        panel.locator('[data-audit-change="registeredAddress"]'),
      ).toContainText(ar('m11aErased'));
    });

    test('a row about the customer himself is named by the number people read, and opens his file', async ({
      page,
    }) => {
      await signIn(page, [LOG]);
      await mockLog(page, [
        row(1, {
          entityType: 'Customer',
          entityId: 'e7fc059d-0000-4000-8000-000000000001',
          customer: customer({ customerNumber: 246 }),
        }),
      ]);
      await page.goto('/audit-trail');
      await browse(page);
      const link = page.locator('[data-audit-record-link]');
      await expect(link).toHaveText(/ \u2066?246\u2069?$/);
      await expect(link).toHaveAttribute(
        'href',
        '/customers/e7fc059d-0000-4000-8000-000000000001',
      );
    });

    test('an entry that will not open says so, and the second try works; a refusal offers none', async ({
      page,
    }) => {
      await signIn(page, [LOG]);
      await mockLog(page, [row(1)]);
      let status = 500;
      await page.route(`${API}/audit-trail/entries/row-1`, (route) =>
        status === 200
          ? route.fulfill({ status, json: { ...row(1), changes: [] } })
          : route.fulfill({
              status,
              json: {
                statusCode: status,
                message: 'Internal server error',
                ...(status === 403 ? { code: 'PERMISSION_IS_NOT_HELD' } : {}),
              },
            }),
      );
      await page.goto('/audit-trail');
      await browse(page);
      await page.locator('[data-audit-open="row-1"]').click();
      const panel = page.getByTestId('audit-entry');
      await expect(panel.getByRole('alert')).toContainText(
        ar('authGenericError'),
      );
      await expect(panel).not.toContainText('Internal server error');
      status = 200;
      await panel.getByRole('button', { name: ar('m12cRetry') }).click();
      await expect(panel).toContainText(ar('m11aDetailsNoChanges'));

      await panel.getByRole('button', { name: ar('commonClose') }).click();
      status = 403;
      await page.locator('[data-audit-open="row-1"]').click();
      const refused = panel.getByRole('alert');
      await expect(refused).toBeVisible();
      await expectAbsentWithin(refused, (s) =>
        s.getByRole('button', { name: ar('m12cRetry') }),
      );
    });

    test('whoever reads a record’s history without the log is offered no entry to open', async ({
      page,
    }) => {
      await signIn(page, ['workflow-history.read']);
      await page.route(`${API}/audit-trail/workflow-history**`, (route) =>
        route.fulfill({
          status: 200,
          json: [row(1, { action: 'TRANSITION' })],
        }),
      );
      await page.goto('/audit-trail?entityType=Policy&entityId=pol-1');
      await page.getByRole('button', { name: ar('atLookUpButton') }).click();
      const table = page.locator('[data-pipeline-table="audit-log"]');
      await expect(table).toContainText('العميل رقم 50 · سامر الخطيب');
      await expectAbsentWithin(table, (s) => s.locator('[data-audit-open]'));
      await fits(page, 'a history');
    });
  });
}
