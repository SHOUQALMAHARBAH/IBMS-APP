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
  liveStackReason,
  settleLive,
  signInLive,
  signInNewOfficeAdminLive,
  signInProviderLive,
} from '../support/live';
import { throughTheRail } from '../support/module-16-live';
import {
  aNewCompany,
  read,
  shoot as shootInto,
} from '../support/module-7-live';
import { fils, open, saved } from '../support/module-8-live';

/**
 * DECISION 237 — the four situations every module is walked in, on what the closing stage's second message built: an
 * old session, an office registered today, an office where one person holds every duty, and the api's own log.
 * ⛔ Nothing is intercepted.
 */
const STAMP = String(Date.now()).slice(-9);
const API_LOG = `${process.env.TMPDIR ?? '/tmp'}/ibms-live-api.log`;
const CHAIN = 'ClaimMoneyAboveDecision_maker_checker_distinct';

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

test.describe('live — the closing stage, second message: the four standing checks', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });

  test.beforeEach(async () => {
    test.setTimeout(480_000);
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('decision 237 — an office registered today does not hold the new code; its empty screens say what they are for, and in an old session it sets its own chain of approvals', async ({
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
        own.permissions.filter((p) => p.startsWith('claim-money.excess')),
        'no real office is given a new code (decision 131)',
      ).toEqual([]);
      const role = await ok<{ id: string }>(
        api.post('/rbac/roles', {
          data: {
            name: 'MONEY_APPROVER',
            nameAr: 'من يوافق على المال',
            nameEn: 'Approves money',
            permissionCodes: [
              'claim-money.excess.approve',
              'customer.360-view.read',
              'customer.read',
              'duty-segregation.mode.declare',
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

    for (const [address, name] of [
      ['/approvals', 'nothing-waits'],
      ['/work-hand-overs', 'nothing-handed-over'],
    ]) {
      await throughTheRail(page, address);
      await settleLive(page);
      await expect(page.locator('main')).not.toContainText(
        /ليست لديك صلاحية|تعذّر/,
      );
      await shootInto(page, `standing-new-office-${name}`, 'C2');
    }

    // From here on the session is older than its limit.
    await expect
      .poll(() => Date.now() - signedInAt, {
        timeout: 90_000,
        intervals: [5_000],
      })
      .toBeGreaterThan(65_000);
    await throughTheRail(page, '/settings/approval-chains');
    const card = page.locator(`[data-chain="${CHAIN}"]`);
    await card.getByTestId(`chain-change-${CHAIN}`).click();
    await page.getByTestId('chain-add').click();
    await page.getByTestId('chain-stage-1').selectOption({ index: 1 });
    await page.getByTestId('chain-save').click();
    await expect(card.locator('ol li')).toHaveCount(1);
    await expect(page.locator('main')).not.toContainText('ليست لديك صلاحية');
  });

  test('decision 237 — an office of combined duties: one person records claim money above the decision and answers it with his reason, and both are on the record', async ({
    page,
  }) => {
    await signInLive(page, 'manager', { orgSlug: LIVE_ORG_SLUG_C });
    await open(page, '/refunds?tab=claims&state=expected');
    const receive = page.locator('[data-claim-money-receive]').first();
    await expect(
      receive,
      'the demo’s office C has a claim decided and not paid',
    ).toBeVisible();
    const claimId = await receive.getAttribute('data-claim-money-receive');
    await receive.click();
    const panel = page.getByTestId('claim-money-panel');
    const box = panel.getByTestId('claim-money-amount');
    await box.fill(((fils(await box.inputValue()) + 50_000) / 1000).toFixed(3));
    await expect(panel.locator('[data-claim-above]')).toBeVisible();
    await panel
      .getByTestId('claim-money-means-reference')
      .fill(`C2-ONE-${STAMP}`);
    const mandate = panel.locator('[name="mandateReason"]');
    if (await mandate.isVisible())
      await mandate.fill('وقّع تفويض القبض ورقياً وسيُرفَع (تجريبي)');
    await saved(page, 'claim-money-panel', 'claim-money-submit');

    await open(page, '/refunds?tab=claims&state=above');
    const row = page.locator(`[data-claim-money="${String(claimId)}"]`);
    await row.locator('[data-claim-above-approve]').click();
    await panel
      .getByTestId('claim-above-reason')
      .fill('كتبت الشركة أنها أضافت بدل تأخير (تجريبي)');
    await panel
      .locator('[data-testid^="combined-duty-reason-"]')
      .fill('المكتب من شخص واحد، وراجعت كتاب الشركة بنفسي');
    await shootInto(page, 'standing-approved-by-one-person', 'C2');
    await saved(page, 'claim-money-panel', 'claim-above-submit');
    await open(page, '/refunds?tab=claims&state=held');
    await expect(
      row.locator('[data-claim-above-request="APPROVED"]'),
    ).toBeVisible();
    await expect(
      row.locator('[data-testid^="claim-above-combined-"]'),
    ).toBeVisible();
  });

  test('every screen of this message shows words and never a stored code', async ({
    page,
  }) => {
    const found: string[] = [];
    const look = async (paths: readonly string[]) => {
      for (const path of paths) {
        await open(page, path);
        const said = await page.locator('main').innerText();
        const codes = said.match(
          /\[object|\bundefined\b|\bNaN\b|\bnull\b|\{[^}\s]+\}|\b[a-z]+(?:_[a-z]+)+\b|\b[A-Z]+(?:_[A-Z]+)+\b|\b(?:GOVERNMENT|RUNNING|ENDED|WAITING|APPROVED|REFUSED|SOME|ALL|HOURS|DAYS)\b/g,
        );
        if (codes) found.push(`${path}: ${[...new Set(codes)].join(' ')}`);
      }
    };
    for (const [who, paths] of [
      [
        'manager',
        [
          '/approvals',
          '/work-hand-overs',
          '/customers',
          '/settings/customer-import',
        ],
      ],
      ['officeAdmin', ['/settings/approval-chains', '/sla-policies']],
      [
        'finance',
        ['/client-accounting', '/refunds?tab=claims&state=above', '/approvals'],
      ],
    ] as const) {
      await signInLive(page, who);
      await look(paths);
    }
    await signInProviderLive(page);
    await look(['/provider-reference-lists', '/provider-insurer-forms']);
    expect(found).toEqual([]);
  });

  test('decision 237 — the api’s log names no customer, whoever hands his file over or opens his money', async ({
    page,
  }) => {
    const name = `شركة سجل التسليم ${STAMP} للتجارة`;
    const company = await aNewCompany(name);
    await signInLive(page, 'sales');
    await throughTheRail(page, '/work-hand-overs');
    await page.getByTestId('hand-over-new').click();
    const me = await read<{ id: string }>('manager', '/auth/me');
    await page.getByTestId('hand-over-to').selectOption(me.id);
    await page.getByTestId('hand-over-which').selectOption('SOME');
    await page.getByTestId('hand-over-pick-customers').click();
    await page.keyboard.type(name);
    await page.getByRole('option', { name }).click();
    await open(page, `/customers/${company.id}?pane=money`);
    await expect(page.locator('main')).toContainText(name);
    const log = readFileSync(API_LOG, 'utf8');
    expect(log).toContain(`/customer-money/${company.id}`);
    const readable = decodeURIComponent(
      log.replace(/\+/g, ' ').replace(/%(?![0-9A-Fa-f]{2})/g, '%25'),
    );
    expect(readable.includes(name), 'a customer in the api’s log').toBe(false);
  });
});
