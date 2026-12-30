import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  expect,
  request as playwrightRequest,
  test,
  type APIRequestContext,
  type Locator,
  type Page,
} from '@playwright/test';
import { DOMAIN_REFUSAL_SENTENCE } from '../../lib/i18n/domain-refusal';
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
import { giveMandateReason } from '../support/mandate-reason';
import { addPaper, throughTheScreeningWarning } from '../support/module-7-live';
import {
  apiOf,
  aPolicyNumber,
  asTheOnlyPersonOf,
  call,
  type GateJourney,
  issueByRoute,
  LIVE_COMPANY_ONE,
  openCompanyTab,
  openIssuedPolicy,
  openRequestAtCompany,
  openRequestAtOffice,
  picture,
  readyToIssue,
  submitPanel,
} from '../support/module-19-live';
import { registerOnTheProviderScreen } from '../support/provider-register-live';

/**
 * MODULE 19, PART 2 — THE FOUR STANDING CHECKS (OWNER DECISION 237), the first and the last for an account
 * of the COMPANY too:
 *
 *   an OLD session, past the limit for the second proof — in the office and at the company;
 *   an office registered TODAY, on the provider's own screen;
 *   an office that declared COMBINED duties, with one person;
 *   the api's own LOG — nothing about a customer in it, whoever read him.
 *
 * On the real api, and nothing here intercepts a request.
 */

const ar = (key: TranslationKey, params?: Record<string, string | number>) =>
  translate('AR', key, params);

const COMPANY_ONE_ID = '00000000-0000-0000-0000-0000000019a1';
const ALONE = 'المكتب من شخص واحد، وهو من يقوم بالعمل كلّه.';

/** «You lack the permission», in either of its two sentences, about an act its holder just did. */
async function neverToldItLacksOne(page: Page): Promise<void> {
  await expect(page.locator('main')).not.toContainText(
    ar(DOMAIN_REFUSAL_SENTENCE.PERMISSION_IS_NOT_HELD),
  );
}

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
    `${what} answered ${String(res.status())}: ${text.slice(0, 300)}`,
  ).toBe(true);
  return (text === '' ? null : JSON.parse(text)) as T;
}

/** The company's policy that arrived is received on the screen, with what the act asks for. */
async function receiveAtTheOffice(
  page: Page,
  j: GateJourney,
): Promise<Locator> {
  const line = await openRequestAtOffice(page, j);
  const part = line.getByTestId(`gate-issuance-${j.submissionId}`);
  await part.getByTestId('gate-receive').click();
  const panel = page.getByTestId('gate-receive-panel');
  const missing = panel.locator('[name="missingContentReason"]');
  if (await missing.isVisible())
    await missing.fill('طُلبت البيانات الناقصة من الشركة هاتفياً.');
  await giveMandateReason(page, panel);
  await panel.getByTestId('gate-receive-submit').click();
  await throughTheScreeningWarning(page, panel);
  await expect(part.getByTestId('gate-policy-received')).toBeVisible();
  return part;
}

test.describe('live — module 19 part 2: the four standing checks', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('an office registered today on the provider’s screen, of one person with combined duties: a company’s policy reaches it and is received there, on a session past its limit', async ({
    page,
    browser,
  }) => {
    test.setTimeout(900_000);
    const provider = await browser.newContext({ timezoneId: 'Asia/Amman' });
    const office = await signInNewOfficeAdminLive(page, {}, async (o) =>
      registerOnTheProviderScreen(await provider.newPage(), o),
    );
    await provider.close();

    const api = await bearer(office.accessToken);
    try {
      const codes = await ok<{ code: string; scope?: string }[]>(
        api.get('/rbac/permissions'),
        'GET /rbac/permissions',
      );
      const role = await ok<{ id: string }>(
        api.post('/rbac/roles', {
          data: {
            name: 'ONE_PERSON',
            nameAr: 'صاحب المكتب',
            nameEn: 'The owner',
            permissionCodes: codes
              .filter((c) => c.scope !== 'PLATFORM')
              .map((c) => c.code),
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
        api.patch('/duty-segregation/mode', {
          data: { mode: 'COMBINED', reason: ALONE },
        }),
        'PATCH /duty-segregation/mode',
      );
      for (const [i, name] of ['المتحدة', 'الوطنية', 'الشرق'].entries()) {
        const made = await ok<{ id: string }>(
          api.post('/insurers', {
            data: {
              legalName: `Walk insurer ${String(i + 1)}`,
              legalNameAr: `شركة ${name} (تجريبية)`,
              structure: 'CONVENTIONAL',
              companyPhone: '+962 6 400 0000',
              companyEmail: `walk-${String(i)}-${Date.now().toString(36)}@example.test`,
            },
          }),
          'POST /insurers',
        );
        if (i === 0)
          await ok(
            api.post(`/insurers/${made.id}/company-link`, {
              data: { insuranceCompanyId: COMPANY_ONE_ID },
            }),
            'POST /insurers/:id/company-link',
          );
      }
      // An office registered today has no consent text, and nothing about a customer leaves before it has.
      await ok(
        api.post('/consent-text', {
          data: {
            purposeAr: 'نصّ تجريبي: طلب عروض الأسعار من شركات التأمين.',
            dataCategoriesAr: 'نصّ تجريبي: بيانات العميل وما يطلب تأمينه.',
            sharingPartiesAr: 'نصّ تجريبي: الشركة التي يوافق عليها العميل.',
          },
        }),
        'POST /consent-text',
      );
      // One minute, so the session is old by the time the policy is received.
      await ok(
        api.put('/auth/security-config', { data: { stepUpMaxAgeMinutes: 1 } }),
        'PUT /auth/security-config',
      );
    } finally {
      await api.dispose();
    }

    await asTheOnlyPersonOf(office.accessToken, async () => {
      const j = await readyToIssue(
        LIVE_COMPANY_ONE,
        `شركة الصفا للتجارة ${String(Date.now()).slice(-6)}`,
      );
      const issued = await issueByRoute(j);
      await page.reload();
      await settleLive(page);
      const part = await receiveAtTheOffice(page, j);
      // The office agreed no commission rate with the company yet: received all the same, and it says so.
      await expect(part.getByTestId('gate-issuance-said')).toBeVisible();
      await picture(page, 'new-office-received');
      await part.getByRole('link', { name: ar('m19OiOpenPolicy') }).click();
      await expect(page.locator('main')).toContainText(issued.policyNumber);
      await neverToldItLacksOne(page);
    });
  });

  test('an account of the company on a session past the limit for the second proof: it fills, issues and writes a receipt, and is never told it lacks a permission', async ({
    page,
  }) => {
    test.setTimeout(1_300_000);
    const j = await readyToIssue(
      LIVE_COMPANY_ONE,
      `شركة الرواد للتجارة ${String(Date.now()).slice(-6)}`,
    );
    // A company does not set its own limit, so this one is waited for: ten minutes.
    const administrator = await apiOf('admin', LIVE_COMPANY_ONE);
    await signInLive(page, 'approver', { orgSlug: LIVE_COMPANY_ONE });
    const signedInAt = Date.now();
    await openRequestAtCompany(page, j, 'issuance');
    await expect
      .poll(() => Date.now() - signedInAt, {
        timeout: 700_000,
        intervals: [10_000],
      })
      .toBeGreaterThan(612_000);
    // The limit has passed: an act that asks for a fresh proof says so to a session of the same age.
    const old = await administrator.patch(
      '/rbac/roles/none/security-attributes',
      {
        data: {},
      },
    );
    expect(await old.text()).toContain('STEP_UP_REQUIRED');
    const number = aPolicyNumber();
    await page.getByTestId('company-issuance-start').click();
    await page.getByTestId('company-policy-fill').click();
    const form = page.getByTestId('company-policy-form');
    await form.locator('[name="policyNumber"]').fill(number);
    await addPaper(form, 'company-policy-file');
    await submitPanel(page, 'company-policy-panel', 'company-policy-save');
    await page.getByTestId('company-policy-issue').click();
    await expect(
      page.locator('[data-company-policy-version="1"]'),
    ).toHaveAttribute('data-company-policy-standing', 'ARRIVED');
    const look = await openIssuedPolicy(page, number);
    await expect(look).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(look).toBeHidden();
    await openCompanyTab(page, 'card');
    await expect(page.getByTestId('company-card-form')).toBeVisible();
    await neverToldItLacksOne(page);
  });

  test('an office of combined duties: its one person receives the company’s policy, and reads what it stated beside it', async ({
    page,
  }) => {
    test.setTimeout(420_000);
    const token = await liveAccessToken('manager', LIVE_ORG_SLUG_C);
    await signInLive(page, 'manager', { orgSlug: LIVE_ORG_SLUG_C });
    await asTheOnlyPersonOf(token, async () => {
      const j = await readyToIssue(
        LIVE_COMPANY_ONE,
        `شركة البيادر للتجارة ${String(Date.now()).slice(-6)}`,
      );
      const issued = await issueByRoute(j);
      const part = await receiveAtTheOffice(page, j);
      await part.getByRole('link', { name: ar('m19OiOpenPolicy') }).click();
      await expect(page.locator('main')).toContainText(issued.policyNumber);
      await expect(page.getByTestId('policy-from-company')).toBeVisible();
      await openTab(page, 'stated');
      await expect(page.getByTestId('policy-stated')).toBeVisible();
      await neverToldItLacksOne(page);
    });
  });

  test('the api’s log names no customer, whether the office or the company read him', async ({
    page,
  }) => {
    test.setTimeout(300_000);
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
    const issued = await call<
      | { policyNumber: string; customerName?: string }[]
      | {
          items: { policyNumber: string; customerName?: string }[];
        }
    >(['approver', LIVE_COMPANY_ONE], 'get', '/company-gate/policies');
    const policies = Array.isArray(issued) ? issued : issued.items;
    expect(policies.length).toBeGreaterThan(0);

    await signInLive(page, 'approver', { orgSlug: LIVE_COMPANY_ONE });
    const look = await openIssuedPolicy(page, policies[0].policyNumber);
    await page.keyboard.press('Escape');
    await expect(look).toBeHidden();
    await openCompanyTab(page, 'changes');
    await openCompanyTab(page, 'figures');

    const log = readFileSync(
      join(process.env.TMPDIR ?? '/tmp', 'ibms-live-api.log'),
      'utf8',
    );
    // The reads ARE in the log: an empty log would pass for nothing.
    expect(log).toMatch(/\/company-gate\/policies/u);
    expect(log).toMatch(/\/company-gate\/policy-figures/u);
    const readable = decodeURIComponent(
      log.replace(/\+/g, ' ').replace(/%(?![0-9A-Fa-f]{2})/g, '%25'),
    );
    const leaked = [
      ...body.items.flatMap((c) => [
        c.legalName,
        c.contactPhone ?? '',
        c.contactEmail ?? '',
      ]),
      ...policies.map((p) => p.customerName ?? ''),
    ].filter((value) => value.length > 5 && readable.includes(value));
    expect(leaked.length, 'values about a customer in the api’s log').toBe(0);
  });
});
