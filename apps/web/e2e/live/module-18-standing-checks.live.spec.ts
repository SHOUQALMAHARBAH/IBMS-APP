import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  expect,
  request as playwrightRequest,
  test,
  type APIRequestContext,
} from '@playwright/test';
import { formatDate } from '../../lib/i18n/format';
import { translate, type TranslationKey } from '../../lib/i18n/translations';
import { getJson } from '../support/broker-relations-live';
import { openTab } from '../support/claims-live';
import {
  LIVE_API_URL,
  LIVE_ORG_SLUG_C,
  liveAccessToken,
  liveStackReason,
  settleLive,
  signInLive,
  signInNewOfficeAdminLive,
} from '../support/live';
import { fillDay, officeDay, throughTheRail } from '../support/module-16-live';
import {
  picture,
  savePanel,
  type LiveRenewal,
} from '../support/module-18-live';
import { registerOnTheProviderScreen } from '../support/provider-register-live';

/**
 * MODULE 18 — THE FOUR STANDING CHECKS (OWNER DECISION 237):
 *
 *   an office registered TODAY, on the provider's own screen;
 *   an OLD session, past the limit for the second proof;
 *   an office that declared COMBINED duties, with one person;
 *   the api's own LOG — nothing about a customer in it.
 *
 * On the real api, and nothing here intercepts a request.
 */

const ar = (key: TranslationKey, params?: Record<string, string | number>) =>
  translate('AR', key, params);

async function bearer(token: string): Promise<APIRequestContext> {
  return playwrightRequest.newContext({
    baseURL: LIVE_API_URL,
    extraHTTPHeaders: { Authorization: `Bearer ${token}` },
  });
}

async function ok<T>(
  answer: ReturnType<APIRequestContext['post']>,
  what: string,
): Promise<T> {
  const res = await answer;
  const text = await res.text();
  expect(
    res.ok(),
    `${what} answered ${res.status()}: ${text.slice(0, 300)}`,
  ).toBe(true);
  return (text === '' ? null : JSON.parse(text)) as T;
}

test.describe('live — module 18: the four standing checks', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });

  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('an office registered today on the provider’s screen has its renewal period TODAY, an empty list that says what comes next — and on an old session its period is still saved', async ({
    page,
    browser,
  }) => {
    test.setTimeout(600_000);
    const provider = await browser.newContext({ timezoneId: 'Asia/Amman' });
    const office = await signInNewOfficeAdminLive(page, {}, async (o) =>
      registerOnTheProviderScreen(await provider.newPage(), o),
    );
    await provider.close();

    const api = await bearer(office.accessToken);
    try {
      const role = await ok<{ id: string }>(
        api.post('/rbac/roles', {
          data: {
            name: 'RENEWALS_DESK',
            nameAr: 'موظف التجديد',
            nameEn: 'Renewals desk',
            permissionCodes: [
              'renewal.read',
              'renewal.manage',
              'renewal.notice.record',
              'renewal.rate.read',
              'renewal.window.manage',
              'sla.policy.read',
            ],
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
      // One minute, so the session of this act is old while the act is done.
      await ok(
        api.put('/auth/security-config', { data: { stepUpMaxAgeMinutes: 1 } }),
        'PUT /auth/security-config',
      );
      const settings = await ok<{ officeWideDays: number | null }>(
        api.get('/renewal-settings'),
        'GET /renewal-settings',
      );
      expect(
        settings.officeWideDays,
        'no renewal period on its first day',
      ).toBe(90);
    } finally {
      await api.dispose();
    }

    const signedInAt = Date.now();
    await page.reload();
    await settleLive(page);
    await throughTheRail(page, '/renewal-cases');
    await page.getByTestId('renewal-sweep').click();
    await expect(page.locator('main')).toBeVisible();
    await picture(page, 'new-office-list');
    await throughTheRail(page, '/renewal-rate');
    await expect(page.getByTestId('renewal-rate-empty')).toBeVisible();

    await throughTheRail(page, '/settings/renewal');
    await expect(page.getByTestId('renewal-window-office-days')).toContainText(
      '90',
    );
    await page.getByTestId('renewal-window-new').click();
    const panel = page.getByTestId('renewal-window-panel');
    await panel.getByTestId('renewal-window-line').selectOption({ index: 1 });
    await panel.getByTestId('renewal-window-days').fill('45');
    await expect
      .poll(() => Date.now() - signedInAt, {
        timeout: 90_000,
        intervals: [5_000],
      })
      .toBeGreaterThan(65_000);
    // The session is old. Nothing in this module asks for the second proof, and nothing says «you lack the permission».
    await savePanel(page, 'renewal-window-panel', 'renewal-window-save');
    await page.reload();
    await settleLive(page);
    await expect(page.locator('[data-window-days]')).toHaveText('45');
  });

  test('an office of combined duties: its one person tells a customer his end date and reads it back', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const api = await bearer(await liveAccessToken('manager', LIVE_ORG_SLUG_C));
    let row: LiveRenewal | undefined;
    try {
      const work = await ok<{ items: LiveRenewal[] }>(
        api.get('/renewal-cases/work?view=open&pageSize=50'),
        'GET /renewal-cases/work',
      );
      row = work.items[0];
    } finally {
      await api.dispose();
    }
    expect(row, 'no open renewal in office C').toBeDefined();
    await signInLive(page, 'manager', { orgSlug: LIVE_ORG_SLUG_C });
    await throughTheRail(page, '/renewal-cases');
    await page.locator(`[data-renewal-open="${row!.id}"]`).click();
    await openTab(page, 'dates');
    await page.getByTestId('renewal-end-notice-record').click();
    const panel = page.getByTestId('renewal-end-notice-panel');
    // Where the insurer already said it wishes to renew, the panel asks which of the two was told.
    const kind = panel.getByTestId('renewal-end-notice-kind');
    if (await kind.isVisible()) await kind.selectOption('END_DATE');
    await fillDay(panel, 'renewal-end-notice-told-on', officeDay(-1));
    await panel
      .getByTestId('renewal-end-notice-channel')
      .selectOption({ label: ar('m10ChLetter') });
    await savePanel(
      page,
      'renewal-end-notice-panel',
      'renewal-end-notice-save',
    );
    await page.reload();
    await settleLive(page);
    await openTab(page, 'dates');
    await expect(
      page.locator('[data-end-notice]').filter({ hasText: ar('m10ChLetter') }),
    ).toContainText([formatDate(officeDay(-1), 'AR')]);
  });

  test('the api’s log names no customer, whatever this module’s screens read', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    interface Row {
      id: string;
      legalName: string;
      contactPhone?: string | null;
      contactEmail?: string | null;
    }
    const { body } = await getJson<{ items: Row[] }>(
      'manager',
      '/customers?pageSize=100',
    );
    expect(body.items.length).toBeGreaterThan(5);
    await signInLive(page, 'manager');
    await throughTheRail(page, '/renewal-cases');
    await page.locator('[data-renewal-open]').first().click();
    await expect(page.getByTestId('renewal-record')).toBeVisible();
    await page.goto(`/renewal-cases?customerId=${body.items[0].id}`);
    await settleLive(page);
    await throughTheRail(page, '/renewal-rate');

    const log = readFileSync(
      join(process.env.TMPDIR ?? '/tmp', 'ibms-live-api.log'),
      'utf8',
    );
    // The reads ARE in the log: an empty log would pass for nothing.
    expect(log).toMatch(/\/renewal-cases\/work/u);
    expect(log).toMatch(/\/renewal-cases\/rate/u);
    const readable = decodeURIComponent(
      log.replace(/\+/g, ' ').replace(/%(?![0-9A-Fa-f]{2})/g, '%25'),
    );
    const leaked = body.items
      .flatMap((c) => [c.legalName, c.contactPhone ?? '', c.contactEmail ?? ''])
      .filter((value) => value.length > 5 && readable.includes(value));
    expect(leaked.length, 'values about a customer in the api’s log').toBe(0);
  });
});
