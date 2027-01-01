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
import { anchoredAttributes } from '../support/anchored';
import { aNewCompany } from '../support/module-7-live';
import { open, saved } from '../support/module-8-live';
import { anInsurer } from '../support/module-9-live';
import { throughTheRail } from '../support/module-16-live';
import { aSignedAgreement, shoot } from '../support/module-13b-live';

/**
 * DECISION 237 — the four situations every module is walked in, on the sharing of a commission: an old session,
 * an office registered today, an office where one person holds every duty, and the api's own log. ⛔ Nothing is
 * intercepted.
 */

// Digits only: see `module-12.live.spec.ts`.
const STAMP = String(Date.now()).slice(-9);
const API_LOG = `${process.env.TMPDIR ?? '/tmp'}/ibms-live-api.log`;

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

test.describe('live — module 13 part 2: the four standing checks', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });

  test.beforeEach(async () => {
    test.setTimeout(420_000);
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('decision 237 — an office registered today holds neither code and has no partner: the empty screen says what to do first, and leads there', async ({
    page,
  }) => {
    test.setTimeout(600_000);
    const office = await signInNewOfficeAdminLive(page);
    const api = await apiWith(office.accessToken);
    try {
      const own = await ok<{ permissions: string[] }>(
        api.get('/auth/me'),
        'GET /auth/me',
      );
      expect(
        own.permissions.filter((p) => p.startsWith('partner-share')),
        'no real office is given a new code (decision 131)',
      ).toEqual([]);
      await expect(
        page.locator('[data-app-rail] a[href="/partner-shares"]'),
      ).toBeHidden();
      const role = await ok<{ id: string }>(
        api.post('/rbac/roles', {
          data: {
            name: 'PARTNERS_DESK',
            nameAr: 'محاسب الوسطاء الشركاء',
            nameEn: 'Partners accountant',
            permissionCodes: [
              'partner-share.read',
              'partner-share.pay',
              'co-brokerage.manage',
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
    } finally {
      await api.dispose();
    }
    await page.reload();
    await settleLive(page);
    await throughTheRail(page, '/partner-shares');
    const empty = page.getByTestId('partner-shares-empty');
    await expect(empty).toContainText('سجّل اتفاقية وساطة مشتركة');
    await shoot(page, 'new-office');
    await empty.getByRole('link').click();
    await expect(page).toHaveURL(/\/co-brokerage$/);
    await expect(page.getByTestId('co-brokerage-new')).toBeVisible();
  });

  test('decision 237 — an office of combined duties, in an old session: one person pays a partner, asks to cancel the voucher and approves it with his reason, and the share is owed again', async ({
    page,
  }) => {
    test.setTimeout(480_000);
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
    interface Row {
      partner: { id: string; name: string };
      left: string;
    }
    const partners = async () =>
      (
        await ok<{ items: Row[] }>(
          manager.get('/partner-shares?series=GENERAL'),
          'GET /partner-shares',
        )
      ).items;
    const owed = (await partners()).find((p) => Number(p.left) >= 1);
    expect(owed, 'the demo’s office C owes a partner something').toBeDefined();
    const reference = `C-${STAMP}`;
    try {
      await set(1);
      await signInLive(page, 'manager', { orgSlug: LIVE_ORG_SLUG_C });
      await open(page, `/partner-shares/${owed!.partner.id}`);
      await page.waitForTimeout(65_000);
      await page.getByTestId('partner-pay-open').click();
      const panel = page.getByTestId('partner-panel');
      await panel.getByTestId('partner-amount').fill('1.000');
      await panel.getByTestId('partner-means').selectOption('bank_transfer');
      await panel.getByTestId('partner-means-reference').fill(reference);
      await saved(page, 'partner-panel', 'partner-money-submit');
      const line = page
        .locator('[data-kind="PARTNER_SHARE_PAID"]')
        .filter({ hasText: reference });
      await expect(line).toBeVisible();

      await open(page, '/trust-account?tab=papers');
      const paper = page.locator('tr').filter({ hasText: reference });
      await paper.locator('[data-ask-cancel]').click();
      await page
        .getByTestId('voucher-cancel-reason')
        .fill('حُوِّل المبلغ إلى حساب غير حساب الوسيط');
      await saved(page, 'voucher-cancel-panel', 'voucher-cancel-submit');
      await open(page, '/trust-account?tab=cancellations');
      const asked = page
        .locator('[data-cancellation]')
        .filter({ hasText: owed!.partner.name });
      await asked.locator('[data-decide="APPROVED"]').first().click();
      await page
        .getByTestId('cancellation-decision-panel')
        .locator('[data-testid^="combined-duty-reason-"]')
        .fill('المكتب من شخص واحد، وراجعت كشف البنك بنفسي');
      await shoot(page, 'cancelled-by-one-person');
      await saved(
        page,
        'cancellation-decision-panel',
        'cancellation-decide-submit',
      );
      const after = (await partners()).find(
        (p) => p.partner.id === owed!.partner.id,
      );
      expect(after!.left, 'the share is owed again').toBe(owed!.left);
      await open(page, `/partner-shares/${owed!.partner.id}`);
      await expect(
        page.locator('[data-kind="PARTNER_SHARE_PAID_RETURNED"]').first(),
      ).toBeVisible();
      await expect(line).toContainText('أُلغي سندها');
      await expect(page.locator('main')).not.toContainText('ليست لديك صلاحية');
      await shoot(page, 'a-payment-cancelled');
    } finally {
      await set(was.stepUpMaxAgeMinutes);
      await manager.dispose();
    }
  });

  test('every screen of a shared commission shows words and never a stored code', async ({
    page,
  }) => {
    const found: string[] = [];
    await signInLive(page, 'finance');
    await open(page, '/partner-shares');
    const ids = await anchoredAttributes(
      page.locator('[data-partner]'),
      'data-partner',
    );
    for (const path of [
      '/partner-shares',
      '/partner-shares?series=LIFE',
      ...ids.slice(0, 3).map((id) => `/partner-shares/${id}`),
      '/trust-account?tab=papers',
      '/cheques',
    ]) {
      await open(page, path);
      const said = await page.locator('main').innerText();
      const codes = said.match(
        /\[object|\bundefined\b|\bNaN\b|\bnull\b|\{[^}\s]+\}|\b[a-z]+(?:_[a-z]+)+\b|\b[A-Z]+(?:_[A-Z]+)+\b|\b(?:GENERAL|LIFE|DUE|REVERSED)\b/g,
      );
      if (codes) found.push(`${path}: ${[...new Set(codes)].join(' ')}`);
    }
    expect(found).toEqual([]);
  });

  test('decision 237 — the api’s log names no customer and no partner, whoever searches by them', async ({
    page,
  }) => {
    const name = `شركة سجل الشراكة ${STAMP} للتجارة`;
    const partner = `مكتب سجل الشراكة ${STAMP} (وهمي)`;
    const company = await aNewCompany(name);
    const insurer = await anInsurer(
      `Shared log ${STAMP}`,
      `شركة سجل العمولة ${STAMP} للتأمين`,
    );
    await aSignedAgreement(company, insurer, partner);
    await signInLive(page, 'finance');
    await open(page, '/partner-shares');
    await page
      .locator('[data-partner]')
      .filter({ hasText: partner })
      .getByRole('link')
      .click();
    const search = page.locator('main input[type="search"]').first();
    await expect(page.getByTestId('partner-statement')).toBeVisible();
    if (await search.isVisible()) {
      const answered = page.waitForResponse((r) => r.url().includes('search='));
      await search.fill(name);
      await search.press('Enter');
      await answered;
    }
    const log = readFileSync(API_LOG, 'utf8');
    expect(log).toContain('/partner-shares/partners');
    const readable = decodeURIComponent(
      log.replace(/\+/g, ' ').replace(/%(?![0-9A-Fa-f]{2})/g, '%25'),
    );
    expect(readable.includes(name), 'a customer in the api’s log').toBe(false);
    expect(readable.includes(partner), 'a partner in the api’s log').toBe(
      false,
    );
  });
});
