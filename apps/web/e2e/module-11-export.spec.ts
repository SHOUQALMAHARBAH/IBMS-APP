import { expect, test } from '@playwright/test';
import { expectAbsentWithin } from './support/anchored';
import { formatDate } from '../lib/i18n/format';
import type {
  OfficeCopies,
  OfficeCopy,
} from '../lib/record-life/office-copy-api';
import {
  API,
  ar,
  behindSecondProof,
  fits,
  serve,
  shot,
  signIn,
} from './support/module-11-rights';
import { proveIdentity } from './support/module-11-identity';

/*
 * MODULE 11 item 13 — THE STATES GATE FOR `/settings/office-copy`: loading, nothing yet with its next
 * step, being made, ready, stopped, over, emptied, failed and refused, at 1440 and at 390. FIXTURES:
 * what is in a copy is proved in `module-11-export.e2e-spec.ts`.
 */

const CODE = 'office-data.export';
const PATH = '/settings/office-copy';
const LONG_REASON =
  'ينتقل المكتب إلى نظام آخر ويريد نسخة كاملة من بياناته '.repeat(6);

const copy = (id: string, part: Partial<OfficeCopy> = {}): OfficeCopy => ({
  id,
  state: 'FINISHED',
  format: 'EXCEL',
  reason: 'ينتقل المكتب إلى نظام آخر.',
  requestedByName: 'لينا حداد',
  requestedAt: '2026-12-20T08:00:00.000Z',
  availableUntil: '2027-01-19',
  available: true,
  emptiedByErasure: false,
  fileDeletedOn: null,
  contents: {
    areas: [
      { area: 'CUSTOMERS', records: 1200 },
      { area: 'POLICIES', records: 3400 },
    ],
    files: { listed: 90, handedOver: 88 },
  },
  parts: [
    {
      id: `${id}-1`,
      position: 1,
      kind: 'CONTENTS',
      fileName: '01-المحتويات.xlsx',
      byteSize: 2000,
    },
    {
      id: `${id}-2`,
      position: 2,
      kind: 'DATA',
      fileName: '02-البيانات.zip',
      byteSize: 900000,
    },
    {
      id: `${id}-3`,
      position: 3,
      kind: 'DATA',
      fileName: '03-البيانات.zip',
      byteSize: 700000,
    },
    {
      id: `${id}-4`,
      position: 4,
      kind: 'FILES',
      fileName: '04-الملفات.zip',
      byteSize: 1900000,
    },
  ],
  ...part,
});

const view = (exports: OfficeCopy[]): OfficeCopies => ({
  settings: { format: 'EXCEL', availableDays: 30 },
  holds: [
    'OFFICE',
    'STAFF',
    'LICENCES',
    'CUSTOMERS',
    'LEADS',
    'KYC',
    'NEEDS',
    'INSURERS',
    'QUOTES',
    'POLICIES',
    'CLAIMS',
    'MONEY',
    'COMPLAINTS',
    'MANDATES',
    'PRIVACY',
    'RETENTION',
    'COMPLIANCE',
    'HISTORY',
  ],
  leftOut: ['SIGN_IN', 'SUSPICION', 'COMPANY_SIDE', 'COPIES'],
  exports,
});

for (const width of [1440, 390] as const) {
  test.describe(`module 11, the office's copy at ${width}`, () => {
    test.use({ viewport: { width, height: width === 390 ? 844 : 900 } });

    test('nothing yet, what a copy holds and never holds, then one is asked for and becomes ready', async ({
      page,
    }) => {
      await signIn(page, [CODE]);
      let now = view([]);
      const sent: unknown[] = [];
      let asks = 0;
      await page.route(`${API}/office-data-exports`, (r) => {
        if (r.request().method() === 'POST') {
          sent.push(r.request().postDataJSON());
          now = view([
            copy('x', {
              state: 'RUNNING',
              available: false,
              contents: null,
              parts: [],
              reason: LONG_REASON,
            }),
          ]);
          return r.fulfill({ status: 201, json: { id: 'x' } });
        }
        asks += 1;
        return r.fulfill({ status: 200, json: now });
      });
      await page.goto(PATH);
      await expect(page.getByTestId('office-copy-none')).toContainText(
        ar('drOcEmptyNext'),
      );
      await expect(page.getByTestId('office-copy-holds')).toContainText(
        ar('drAreaPolicies'),
      );
      await expect(page.getByTestId('office-copy-never')).toContainText(
        ar('drOcLeftSuspicion'),
      );
      await expect(page.getByTestId('office-copy-recorded')).toBeVisible();
      await fits(page, 'no copy yet');
      await shot(page, 'office-copy-empty', width);

      await page.getByTestId('office-copy-new').click();
      const form = page.getByTestId('office-copy-new-form');
      await form.getByTestId('office-copy-start').click();
      expect(sent, 'a copy was asked for without a reason').toEqual([]);
      await form
        .getByTestId('office-copy-reason')
        .fill('ينتقل المكتب لنظام آخر.');
      await fits(page, 'asking for a copy');
      await shot(page, 'office-copy-ask', width);
      await form.getByTestId('office-copy-start').click();
      const card = page.locator('[data-office-copy="x"]');
      await expect(card).toHaveAttribute('data-copy-state', 'RUNNING');
      // Read once its row stands: right after the press the request may not have left yet.
      expect(sent).toEqual([{ reason: 'ينتقل المكتب لنظام آخر.' }]);
      await expectAbsentWithin(card, (scope) => scope.getByRole('button'));
      await fits(page, 'a copy being made');

      // Nobody presses anything: the page asks again by itself until the copy ends.
      const before = asks;
      now = view([copy('x')]);
      await expect(card).toHaveAttribute('data-copy-state', 'READY', {
        timeout: 15_000,
      });
      expect(asks).toBeGreaterThan(before);
    });

    test('a part is downloaded after a second proof, under its own name', async ({
      page,
    }) => {
      await signIn(page, [CODE]);
      await serve(page, '/office-data-exports', view([copy('x')]));
      const file = await behindSecondProof(
        page,
        '/office-data-exports/x/parts/x-2',
      );
      await page.goto(PATH);
      const card = page.locator('[data-office-copy="x"]');
      await expect(card.getByTestId('office-copy-counts')).toContainText(
        '4,600',
      );
      await expect(card.locator('[data-copy-part]')).toHaveCount(4);
      await expect(
        card.locator('[data-copy-part="DATA"]').nth(1),
      ).toContainText(ar('drOcPartData', { الرقم: '2' }));
      await fits(page, 'a copy that is ready');
      await shot(page, 'office-copy-ready', width);
      await page.getByTestId('office-copy-download-x-2').click();
      const saved = page.waitForEvent('download');
      await proveIdentity(page, { password: 'a password', code: '123456' });
      expect((await saved).suggestedFilename()).toBe('02-البيانات.zip');
      expect(file.taken).toBe(1);
    });

    test('a stopped copy, one whose days are over and one emptied by an erasure offer no file and say why', async ({
      page,
    }) => {
      await signIn(page, [CODE]);
      await serve(
        page,
        '/office-data-exports',
        view([
          copy('failed', {
            state: 'FAILED',
            available: false,
            contents: null,
            parts: [],
            reason: LONG_REASON,
          }),
          copy('over', { available: false, availableUntil: '2026-12-01' }),
          copy('emptied', { available: false, emptiedByErasure: true }),
          // Owner decision 242/3: its period ended and its file was deleted that night. The line
          // stays, and it is not said to have gone with a customer.
          copy('deleted', {
            available: false,
            availableUntil: '2026-12-01',
            fileDeletedOn: '2026-12-02',
          }),
        ]),
      );
      await page.goto(PATH);
      for (const [id, state, words] of [
        ['failed', 'FAILED', ar('drOcFailedNext')],
        ['over', 'EXPIRED', ar('drOcExpired')],
        ['emptied', 'EMPTIED', ar('drOcEmptiedWhy')],
        ['deleted', 'DELETED', ar('m18aCopyFileDeletedBadge')],
      ] as const) {
        const card = page.locator(`[data-office-copy="${id}"]`);
        await expect(card).toHaveAttribute('data-copy-state', state);
        await expect(card).toContainText(words);
        await expectAbsentWithin(card, (scope) => scope.getByRole('button'));
      }
      const deleted = page.locator('[data-office-copy="deleted"]');
      await expect(deleted.getByTestId('office-copy-file-deleted')).toHaveText(
        ar('m18aCopyFileDeleted', {
          التاريخ: formatDate('2026-12-02', 'AR'),
        }),
      );
      await expect(deleted).toContainText('لينا حداد');
      await expectAbsentWithin(deleted, (scope) =>
        scope.getByText(ar('drOcEmptiedWhy')),
      );
      await fits(page, 'copies nobody can take');
      await shot(page, 'office-copy-closed', width);
    });

    test('the format and the days are the office’s own, and a refusal keeps what was typed', async ({
      page,
    }) => {
      await signIn(page, [CODE]);
      await serve(page, '/office-data-exports', view([]));
      const sent: unknown[] = [];
      await page.route(`${API}/office-data-exports/settings`, (r) => {
        const body = r.request().postDataJSON() as { availableDays: number };
        sent.push(body);
        if (body.availableDays > 365)
          return r.fulfill({
            status: 422,
            json: {
              statusCode: 422,
              code: 'OFFICE_EXPORT_DAYS_OUT_OF_RANGE',
              message: 'A copy stays available between 1 and 365 days.',
              least: '1',
              most: '365',
            },
          });
        return r.fulfill({
          status: 200,
          json: {
            ...view([]),
            settings: { format: 'CSV', availableDays: 60 },
          },
        });
      });
      await page.goto(PATH);
      await page.getByTestId('office-copy-settings-open').click();
      const panel = page.getByTestId('office-copy-settings-panel');
      await panel.getByTestId('office-copy-format').selectOption('CSV');
      await panel.getByTestId('office-copy-days').fill('900');
      await panel.getByTestId('office-copy-settings-save').click();
      await expect(panel).toContainText('365');
      await expect(panel.getByTestId('office-copy-days')).toHaveValue('900');
      await fits(page, 'the settings of a copy');
      await shot(page, 'office-copy-settings', width);
      await panel.getByTestId('office-copy-days').fill('60');
      await panel.getByTestId('office-copy-settings-save').click();
      await expect(page.getByTestId('office-copy-settings')).toContainText(
        ar('drOcSettingsNow', {
          الشكل: ar('drOcFormatCsv'),
          الأيام: '60',
        }),
      );
      expect(sent).toEqual([
        { format: 'CSV', availableDays: 900 },
        { format: 'CSV', availableDays: 60 },
      ]);
    });

    test('loading, failed and refused', async ({ page }) => {
      await signIn(page, [CODE]);
      let release: () => void = () => undefined;
      const held = new Promise<void>((resolve) => (release = resolve));
      await page.route(`${API}/office-data-exports`, async (r) => {
        await held;
        await r.fulfill({ status: 500, json: { message: 'Internal' } });
      });
      await page.goto(PATH);
      await expect(page.getByRole('status').first()).toBeVisible();
      release();
      await expect(page.getByTestId('office-copy-error')).toBeVisible();
      await expect(page.getByTestId('office-copy-error')).not.toContainText(
        'Internal',
      );
      await signIn(page, ['customer.read']);
      await page.reload();
      await expect(page.getByTestId('office-copy-refused')).toContainText(
        ar('drOcRefusalAct'),
      );
      await fits(page, 'a refused copy');
    });
  });
}
