import { readFileSync } from 'node:fs';
import {
  expect,
  request as playwrightRequest,
  test,
  type APIRequestContext,
  type APIResponse,
  type Page,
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
import { aNewCompany, shoot as shootInto } from '../support/module-7-live';
import { open } from '../support/module-8-live';
import { throughTheRail } from '../support/module-16-live';

/**
 * DECISION 237 — the four situations every stage is walked in, on the office's forms, its standards and its
 * rounds. ⛔ Nothing is intercepted.
 */
const STAMP = String(Date.now()).slice(-9);
const API_LOG = `${process.env.TMPDIR ?? '/tmp'}/ibms-live-api.log`;
const NEW_CODES = [
  'office-form.manage',
  'office-application.read',
  'office-application.fill',
  'field-grade.read',
  'privacy-round.record',
  'access.temporary.grant',
  'access.request',
  'privacy-report.issue',
  'office-standard.manage',
  'office-standard.read',
];
const SCREENS = [
  '/insurance-applications',
  '/settings/forms',
  '/settings/forms?tab=uses',
  '/settings/forms?tab=operations',
  '/field-grades',
  '/office-standards',
  '/privacy-report',
  '/privacy-rounds',
  '/privacy-rounds?tab=samples',
  '/access-requests',
  '/access-requests?tab=temporary',
];
const shoot = (page: Page, name: string) =>
  shootInto(page, `standing-${name}`, 'closing-1');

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

/** The round of the cabinets, written and saved in one press, whatever the age of the session. */
async function recordARound(page: Page): Promise<void> {
  await throughTheRail(page, '/privacy-rounds');
  const round = page.locator('[data-round="CABINET_INSPECTION"]');
  await round.getByTestId('round-record-CABINET_INSPECTION').click();
  const panel = page.getByTestId('round-panel');
  await panel.getByTestId('check-result').selectOption('IN_ORDER');
  await panel.getByTestId('round-save').click();
  await expect(page.getByTestId('round-saved')).toBeVisible();
}

test.describe('live — closing stage 1: the four standing checks', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });
  test.beforeEach(async () => {
    test.setTimeout(600_000);
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('decision 237 — an office registered today has the fourteen forms and none of the codes; its administrator gives them, and in an old session he records a round with nothing retyped', async ({
    page,
  }) => {
    const office = await signInNewOfficeAdminLive(page);
    const api = await apiWith(office.accessToken);
    try {
      // A new office is born with one role that holds none of this stage's codes (decision 131).
      const own = await ok<{ permissions: string[] }>(
        api.get('/auth/me'),
        'GET /auth/me',
      );
      expect(own.permissions.filter((p) => NEW_CODES.includes(p))).toEqual([]);
      const role = await ok<{ id: string }>(
        api.post('/rbac/roles', {
          data: {
            name: 'FORMS_DESK',
            nameAr: 'مسؤول نماذج المكتب',
            nameEn: 'Forms officer',
            permissionCodes: NEW_CODES,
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
      const forms = await ok<{ items?: unknown[] } | unknown[]>(
        api.get('/office-forms?pageSize=100'),
        'GET /office-forms',
      );
      expect(Array.isArray(forms) ? forms : forms.items).toHaveLength(14);
    } finally {
      await api.dispose();
    }
    const signedInAt = Date.now();
    await page.reload();
    await settleLive(page);
    for (const path of SCREENS) {
      await open(page, path);
      await expect(page.locator('main')).not.toContainText(
        /ليست لديك صلاحية|تعذّر/,
      );
    }
    await throughTheRail(page, '/settings/forms');
    await shoot(page, 'new-office-forms');
    await open(page, '/office-standards');
    await shoot(page, 'new-office-standards');

    // From here on the session is older than its limit.
    await expect
      .poll(() => Date.now() - signedInAt, {
        timeout: 90_000,
        intervals: [5_000],
      })
      .toBeGreaterThan(65_000);
    await recordARound(page);
    await shoot(page, 'new-office-old-session');
  });

  test('decision 237 — an office of combined duties, in an old session: one person records a round, and no screen says he lacks a permission he holds', async ({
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
    try {
      await set(1);
      await signInLive(page, 'manager', { orgSlug: LIVE_ORG_SLUG_C });
      await page.waitForTimeout(65_000);
      for (const path of SCREENS) {
        await open(page, path);
        const said = await page.locator('main').innerText();
        if (said.includes('ليست لديك صلاحية'))
          // Only what his roles do not hold may say so, and then it names the code.
          expect(said).toMatch(/[a-z]+(-[a-z]+)*\.[a-z.-]+/);
      }
      await recordARound(page);
      await shoot(page, 'combined-duties');
    } finally {
      await set(was.stepUpMaxAgeMinutes);
      await manager.dispose();
    }
  });

  test('every screen of this stage shows words and never a stored code', async ({
    page,
  }) => {
    const found: string[] = [];
    for (const who of ['manager', 'dpo'] as const) {
      await signInLive(page, who);
      for (const path of [
        ...SCREENS,
        '/vendors',
        '/data-sharing-approvals',
        '/dpia-screenings',
        '/ropa-entries',
        '/retention-disposal?tab=batches',
        '/dsr',
        '/incidents',
      ]) {
        await open(page, path);
        const said = await page.locator('main').innerText();
        if (said.includes('ليست لديك صلاحية')) continue;
        const codes = said.match(
          /\[object|\bundefined\b|\bNaN\b|\bnull\b|\{[^}\s]+\}|\b[a-z]+(?:_[a-z]+)+\b|\b[A-Z]+(?:_[A-Z]+)+\b|\b(?:PUBLIC|INTERNAL|CONFIDENTIAL|DRAFT|COMPLETE|SIGNED|WAITING|GRANTED|REFUSED|RENEWAL|ENDORSEMENT|CANCELLATION)\b/g,
        );
        if (codes) found.push(`${path}: ${[...new Set(codes)].join(' ')}`);
      }
    }
    expect(found).toEqual([]);
  });

  test('decision 237 — the api’s log names no customer, whoever searches the applications by his name', async ({
    page,
  }) => {
    const name = `شركة سجل الطلبات ${STAMP} للتجارة`;
    await aNewCompany(name);
    await signInLive(page, 'sales');
    await open(page, '/insurance-applications');
    const search = page.locator('main input[type="search"]').first();
    const answered = page.waitForResponse((r) =>
      r.url().includes('/application-forms?'),
    );
    await search.fill(name);
    await search.press('Enter');
    await answered;
    const log = readFileSync(API_LOG, 'utf8');
    expect(log).toContain('/application-forms');
    const readable = decodeURIComponent(
      log.replace(/\+/g, ' ').replace(/%(?![0-9A-Fa-f]{2})/g, '%25'),
    );
    expect(readable.includes(name), 'a customer in the api’s log').toBe(false);
  });
});
