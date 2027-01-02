import { readFileSync } from 'node:fs';
import {
  expect,
  request as playwrightRequest,
  test,
  type APIRequestContext,
  type APIResponse,
} from '@playwright/test';
import { day } from '../support/claims-live';
import {
  LIVE_API_URL,
  LIVE_ORG_SLUG_C,
  liveAccessToken,
  liveStackReason,
  settleLive,
  signInLive,
  signInNewOfficeAdminLive,
} from '../support/live';
import { throughTheRail } from '../support/module-16-live';
import { aNewCompany, shoot as shootInto } from '../support/module-7-live';
import { open, saved } from '../support/module-8-live';

/**
 * DECISION 237 — the four situations every module is walked in, on what the closing stage's first message built: an
 * old session, an office registered today, an office where one person holds every duty, and the api's own log.
 * ⛔ Nothing is intercepted.
 */
const STAMP = String(Date.now()).slice(-9);
const API_LOG = `${process.env.TMPDIR ?? '/tmp'}/ibms-live-api.log`;
const SCREEN = '/settings/needs-questionnaire';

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

test.describe('live — the closing stage, first message: the four standing checks', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });

  test.beforeEach(async () => {
    test.setTimeout(420_000);
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('decision 237 — an office registered today holds none of the new codes; given the questionnaire, it finds the system’s questions, and in an old session it writes its own', async ({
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
        own.permissions.filter(
          (p) =>
            p.startsWith('carried-premium') ||
            p.startsWith('needs-questionnaire'),
        ),
        'no real office is given a new code (decision 131)',
      ).toEqual([]);
      await expect(
        page.locator(`[data-app-rail] a[href="${SCREEN}"]`),
      ).toBeHidden();
      const role = await ok<{ id: string }>(
        api.post('/rbac/roles', {
          data: {
            name: 'QUESTIONS_DESK',
            nameAr: 'مسؤول الأسئلة والتحصيل',
            nameEn: 'Questions and collection',
            permissionCodes: [
              'needs-questionnaire.manage',
              'carried-premium.pay.request',
              'customer.360-view.read',
              'policy.read',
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
      await ok(
        api.put('/auth/security-config', { data: { stepUpMaxAgeMinutes: 1 } }),
        'PUT /auth/security-config',
      );
    } finally {
      await api.dispose();
    }
    const signedInAt = Date.now();
    await page.reload();
    await settleLive(page);

    // A search in an office with nothing in it says so, and does not fail.
    await page.getByTestId('office-search').fill('شركة النور');
    await expect(page.getByTestId('office-search-word')).toContainText(
      'لا نتيجة',
    );
    await throughTheRail(page, '/unpaid-premiums');
    await page.locator('[data-unpaid-tile="carried"]').click();
    await expect(page.locator('main')).not.toContainText(
      /ليست لديك صلاحية|تعذّر/,
    );
    await shootInto(page, 'standing-new-office-nothing-carried', 'C1');

    await throughTheRail(page, SCREEN);
    await page.getByRole('tab', { name: 'الشركات' }).click();
    const asked = page.getByTestId('questionnaire-asked');
    await expect(
      asked.locator('[data-question="employeeCount"]'),
    ).toBeVisible();

    // From here on the session is older than its limit.
    await expect
      .poll(() => Date.now() - signedInAt, {
        timeout: 90_000,
        intervals: [5_000],
      })
      .toBeGreaterThan(65_000);
    const mine = `هل للعميل مولّد كهرباء؟ (${STAMP})`;
    await page.getByTestId('question-new').click();
    const panel = page.getByTestId('question-panel');
    await panel.getByTestId('question-prompt-ar').fill(mine);
    await panel.getByTestId('question-type').selectOption('boolean');
    await panel.getByTestId('question-keep').click();
    await page.getByTestId('questionnaire-save').click();
    await expect(page.getByTestId('questionnaire-message')).toContainText(
      'حُفظت النسخة',
    );
    await expect(asked.locator('li', { hasText: mine })).toBeVisible();
    await expect(page.locator('main')).not.toContainText('ليست لديك صلاحية');
  });

  test('decision 237 — an office of combined duties, in an old session: one person asks that the office pay a premium it carried and approves it with his reason, and both are on the record', async ({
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
      instalmentId: string;
    }
    const listed = async (state: string) =>
      (
        await ok<{ items: Row[] }>(
          manager.get(`/unpaid-premiums?state=${state}&pageSize=100`),
          'GET /unpaid-premiums',
        )
      ).items;
    try {
      // One the office has not carried already, so the act can be walked again on the same database.
      const before = new Set(
        (await listed('carried')).map((row) => row.instalmentId),
      );
      const debt = (await listed('owed')).findLast(
        (row) => !before.has(row.instalmentId),
      );
      expect(debt, 'the demo’s office C is owed a premium').toBeDefined();
      await ok(
        manager.post(`/unpaid-premiums/${debt!.instalmentId}/carrying`, {
          data: {
            way: 'OFFICE_DEBT',
            occurredOn: day(0),
            declarationReason: 'تأخر العميل والشركة تطلب القسط (تجريبي)',
            declarationAcknowledged: true,
          },
        }),
        'POST /unpaid-premiums/:id/carrying',
      );
      await set(1);
      await signInLive(page, 'manager', { orgSlug: LIVE_ORG_SLUG_C });
      await open(
        page,
        `/unpaid-premiums?state=carried&only=${debt!.instalmentId}`,
      );
      await page.waitForTimeout(65_000);
      const row = page.locator(`[data-unpaid="${debt!.instalmentId}"]`);
      await row.locator('[data-carried-ask]').click();
      const panel = page.getByTestId('unpaid-act-panel');
      await panel
        .getByTestId('carried-ask-reason')
        .fill('طلبت الشركة القسط هذا الأسبوع وإلا أوقفت التغطية');
      await saved(page, 'unpaid-act-panel', 'carried-ask-submit');
      await row.locator('[data-carried-approve]').click();
      await panel
        .locator('[data-testid^="combined-duty-reason-"]')
        .fill('المكتب من شخص واحد، وراجعت كتاب الشركة بنفسي');
      await shootInto(page, 'standing-approved-by-one-person', 'C1');
      await saved(page, 'unpaid-act-panel', 'closure-decide-submit');
      await expect(
        row.locator('[data-carried-request="APPROVED"]'),
      ).toBeVisible();
      await expect(page.locator('main')).not.toContainText('ليست لديك صلاحية');
    } finally {
      await set(was.stepUpMaxAgeMinutes);
      await manager.dispose();
    }
  });

  test('every screen of this stage shows words and never a stored code', async ({
    page,
  }) => {
    const found: string[] = [];
    for (const [who, paths] of [
      ['manager', [SCREEN, '/insurer-accounting', '/opportunities', '/claims']],
      [
        'finance',
        [
          '/unpaid-premiums?state=carried',
          '/trust-account',
          '/trust-account?tab=papers',
          '/cheques',
          '/refunds',
        ],
      ],
    ] as const) {
      await signInLive(page, who);
      for (const path of paths) {
        await open(page, path);
        const said = await page.locator('main').innerText();
        const codes = said.match(
          /\[object|\bundefined\b|\bNaN\b|\bnull\b|\{[^}\s]+\}|\b[a-z]+(?:_[a-z]+)+\b|\b[A-Z]+(?:_[A-Z]+)+\b|\b(?:SYSTEM|OFFICE(?!-)|CORPORATE|INDIVIDUAL|WAITING|APPROVED|REFUSED|boolean|REOPEN|OPENING)\b/g,
        );
        if (codes) found.push(`${path}: ${[...new Set(codes)].join(' ')}`);
      }
    }
    expect(found).toEqual([]);
  });

  test('decision 237 — the api’s log names no customer, whoever types his name above a screen or in a list', async ({
    page,
  }) => {
    const name = `شركة سجل البحث ${STAMP} للتجارة`;
    await aNewCompany(name);
    await signInLive(page, 'sales');
    await open(page, '/customers');
    const above = page.getByTestId('office-search');
    await above.fill(name);
    await expect(
      page.locator('[data-found-kind="CUSTOMER"]', { hasText: name }),
    ).toBeVisible();
    await above.press('Escape');
    const list = page.locator('main input[name="search"]').first();
    const answered = page.waitForResponse((r) => r.url().includes('search='));
    await list.fill(name);
    await answered;
    await expect(page.locator('main')).toContainText(name);
    const log = readFileSync(API_LOG, 'utf8');
    expect(log).toContain('/office-search');
    const readable = decodeURIComponent(
      log.replace(/\+/g, ' ').replace(/%(?![0-9A-Fa-f]{2})/g, '%25'),
    );
    expect(readable.includes(name), 'a customer in the api’s log').toBe(false);
  });
});
