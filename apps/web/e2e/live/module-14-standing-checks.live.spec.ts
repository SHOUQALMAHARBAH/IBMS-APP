import { readFileSync } from 'node:fs';
import {
  expect,
  request as playwrightRequest,
  test,
  type APIRequestContext,
  type APIResponse,
} from '@playwright/test';
import {
  LIVE_API_URL,
  LIVE_ORG_SLUG_C,
  liveAccessToken,
  liveStackReason,
  settleLive,
  signInLive,
  signInNewOfficeAdminLive,
} from '../support/live';
import { aNewCompany, read } from '../support/module-7-live';
import { aPolicyInForce, open, saved } from '../support/module-8-live';
import { officeDay, throughTheRail } from '../support/module-16-live';
import { EXAMPLE_CHART, shoot } from '../support/module-14-live';

/**
 * DECISION 237 — the four situations every module is walked in, on the ledger: an old session, an office
 * registered today, an office where one person holds every duty, and the api's own log. ⛔ Nothing is
 * intercepted.
 */

const STAMP = String(Date.now()).slice(-9);
const API_LOG = `${process.env.TMPDIR ?? '/tmp'}/ibms-live-api.log`;
const LEDGER_CODES = [
  'ledger.read',
  'ledger.accounts.manage',
  'ledger.entry.prepare',
  'ledger.period.close',
  'ledger.period.reopen',
  'ledger.entry.approve',
];

const apiWith = (accessToken: string): Promise<APIRequestContext> =>
  playwrightRequest.newContext({
    baseURL: LIVE_API_URL,
    extraHTTPHeaders: { Authorization: `Bearer ${accessToken}` },
  });
async function ok<T>(what: Promise<APIResponse>, name: string): Promise<T> {
  const res = await what;
  expect(res.ok(), `${name}: ${await res.text()}`).toBe(true);
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

test.describe('live — module 14: the four standing checks', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });

  test.beforeEach(async () => {
    test.setTimeout(420_000);
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('decision 237 — an office registered today has no account and no ledger code: the empty screens say what to do next, and in an old session he brings his chart in', async ({
    page,
  }) => {
    test.setTimeout(600_000);
    const office = await signInNewOfficeAdminLive(page);
    const api = await apiWith(office.accessToken);
    try {
      // A new office is born with one role that holds none of this module's codes (decision 131).
      const own = await ok<{ permissions: string[] }>(
        api.get('/auth/me'),
        'GET /auth/me',
      );
      expect(own.permissions.filter((p) => p.startsWith('ledger'))).toEqual([]);
      const role = await ok<{ id: string }>(
        api.post('/rbac/roles', {
          data: {
            name: 'LEDGER_DESK',
            nameAr: 'محاسب المكتب',
            nameEn: 'Office accountant',
            permissionCodes: LEDGER_CODES,
          },
        }),
        'POST /rbac/roles',
      );
      await ok(
        api.post(`/admin/users/${office.administratorUserId}/roles`, {
          data: { roleId: role.id },
        }),
        'POST /admin/users/:id/roles',
      );
      await ok(
        api.put('/auth/security-config', { data: { stepUpMaxAgeMinutes: 1 } }),
        'PUT /auth/security-config',
      );
      const { items } = await ok<{ items: unknown[] }>(
        api.get('/ledger/accounts'),
        'GET /ledger/accounts',
      );
      expect(items, 'no account is planted at registration').toEqual([]);
    } finally {
      await api.dispose();
    }
    const signedInAt = Date.now();
    await page.reload();
    await settleLive(page);
    await throughTheRail(page, '/ledger');
    await expect(page.getByTestId('ledger-entries-empty')).toBeVisible();
    await shoot(page, 'new-office-no-entries');
    for (const tab of ['trial', 'income', 'balance', 'equity', 'insurer']) {
      await open(page, `/ledger/reports?tab=${tab}`);
      await expect(page.locator('main')).not.toContainText(
        /ليست لديك صلاحية|تعذّر/,
      );
    }
    await shoot(page, 'new-office-no-statement');
    await throughTheRail(page, '/ledger/setup');
    await expect(page.getByTestId('ledger-chart-empty')).toBeVisible();

    // From here on the session is older than its limit.
    await expect
      .poll(() => Date.now() - signedInAt, {
        timeout: 90_000,
        intervals: [5_000],
      })
      .toBeGreaterThan(65_000);
    await page.getByTestId('chart-import').click();
    const panel = page.getByTestId('ledger-chart-panel');
    await panel.getByTestId('chart-file').setInputFiles(EXAMPLE_CHART);
    await saved(page, 'ledger-chart-panel', 'chart-import-send');
    await expect(page.locator('[data-chart-account="1100"]')).toBeVisible();
    await expect(page.locator('main')).not.toContainText('ليست لديك صلاحية');
  });

  test('decision 237 — an office of combined duties, in an old session: one person writes an entry and approves it with his reason, and both are on the record', async ({
    page,
  }) => {
    const manager = await apiWith(
      await liveAccessToken('manager', LIVE_ORG_SLUG_C),
    );
    const was = await ok<{ stepUpMaxAgeMinutes: number }>(
      manager.get('/auth/security-config'),
      'GET /auth/security-config',
    );
    const set = (minutes: number) =>
      ok(
        manager.put('/auth/security-config', {
          data: { stepUpMaxAgeMinutes: minutes },
        }),
        'PUT /auth/security-config',
      );
    const said = `رواتب المكتب ${STAMP}`;
    try {
      const { items: have } = await ok<{ items: { code: string }[] }>(
        manager.get('/ledger/accounts'),
        'GET /ledger/accounts',
      );
      for (const [code, nameAr, kind] of [
        ['1', 'صندوق المكتب', 'ASSET'],
        ['5', 'الرواتب', 'EXPENSE'],
      ])
        if (!have.some((a) => a.code === code))
          await ok(
            manager.post('/ledger/accounts', { data: { code, nameAr, kind } }),
            'POST /ledger/accounts',
          );
      const { items: accounts } = await ok<{
        items: { id: string; code: string }[];
      }>(manager.get('/ledger/accounts'), 'GET /ledger/accounts');
      const id = (code: string) => accounts.find((a) => a.code === code)!.id;
      await set(1);
      await signInLive(page, 'manager', { orgSlug: LIVE_ORG_SLUG_C });
      await open(page, '/ledger?tab=requests');
      await page.waitForTimeout(65_000);
      await page.getByTestId('ledger-write-entry').click();
      const panel = page.getByTestId('ledger-request-panel');
      await panel.getByTestId('ledger-entry-series').selectOption('GENERAL');
      await panel.getByTestId('ledger-entry-day').fill(officeDay(0));
      await panel.getByTestId('ledger-entry-description').fill(said);
      await panel.getByTestId('entry-account-1').selectOption(id('5'));
      await panel.getByTestId('entry-debit-1').fill('900');
      await panel.getByTestId('entry-account-2').selectOption(id('1'));
      await panel.getByTestId('entry-credit-2').fill('900');
      await saved(page, 'ledger-request-panel', 'ledger-entry-submit');
      const mine = page
        .locator('[data-ledger-request]')
        .filter({ hasText: said });
      await mine.locator('[data-decide="APPROVED"]').click();
      await panel
        .locator('[data-testid^="combined-duty-reason-"]')
        .fill('المكتب من شخص واحد، وراجعت كشف الرواتب بنفسي');
      await shoot(page, 'an-entry-by-one-person');
      await saved(page, 'ledger-request-panel', 'ledger-decide-submit');
      const { items } = await ok<{
        items: { description: string; decision: string | null }[];
      }>(
        manager.get('/ledger/requests?pageSize=100&state=answered'),
        'GET /ledger/requests',
      );
      expect(items.find((r) => r.description === said)?.decision).toBe(
        'APPROVED',
      );
      await expect(page.locator('main')).not.toContainText('ليست لديك صلاحية');
    } finally {
      await set(was.stepUpMaxAgeMinutes);
      await manager.dispose();
    }
  });

  test('every screen of the ledger shows words and never a stored code', async ({
    page,
  }) => {
    const found: string[] = [];
    for (const org of [undefined, LIVE_ORG_SLUG_C]) {
      await signInLive(page, org ? 'manager' : 'finance', {
        ...(org ? { orgSlug: org } : {}),
      });
      for (const path of [
        '/ledger',
        '/ledger?tab=waiting',
        '/ledger?tab=requests',
        '/ledger/setup',
        '/ledger/setup?tab=rules',
        '/ledger/setup?tab=periods',
        '/ledger/reports',
        '/ledger/reports?tab=income',
        '/ledger/reports?tab=balance',
        '/ledger/reports?tab=equity',
        '/ledger/reports?tab=insurer',
      ]) {
        await open(page, path);
        const said = await page.locator('main').innerText();
        const codes = said.match(
          /\[object|\bundefined\b|\bNaN\b|\bnull\b|\{[^}\s]+\}|\b[a-z]+(?:_[a-z]+)+\b|\b[A-Z]+(?:_[A-Z]+)+\b|\b(?:ASSET|LIABILITY|EQUITY|INCOME|EXPENSE|GENERAL|LIFE|AUTOMATIC|MANUAL|REVERSAL|EARNED|RECEIVED|CLOSED|REOPENED)\b/g,
        );
        if (codes) found.push(`${path}: ${[...new Set(codes)].join(' ')}`);
      }
    }
    expect(found).toEqual([]);
  });

  test('decision 237 — the api’s log names no customer, whoever searches the ledger by his name', async ({
    page,
  }) => {
    const name = `شركة سجل الدفتر ${STAMP} للتجارة`;
    const company = await aNewCompany(name);
    await aPolicyInForce(company, 'مستودع السجل', '1000.000');
    await signInLive(page, 'finance');
    await open(page, '/ledger');
    const search = page.locator('main input[type="search"]').first();
    const answered = page.waitForResponse((r) => r.url().includes('search='));
    await search.fill(name);
    await search.press('Enter');
    await answered;
    await read('finance', '/ledger/waiting');
    const log = readFileSync(API_LOG, 'utf8');
    expect(log).toContain('/ledger/entries');
    const readable = decodeURIComponent(
      log.replace(/\+/g, ' ').replace(/%(?![0-9A-Fa-f]{2})/g, '%25'),
    );
    expect(readable.includes(name), 'a customer in the api’s log').toBe(false);
  });
});
