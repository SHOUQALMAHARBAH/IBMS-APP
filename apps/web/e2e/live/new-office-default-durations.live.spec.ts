import { expect, request as playwrightRequest, test } from '@playwright/test';
import {
  LIVE_API_URL,
  liveStackReason,
  settleLive,
  signInLive,
  signInNewOfficeAdminLive,
} from '../support/live';

/**
 * MODULE 5, LAST PART — OWNER DECISION 137 §9 (her answer ج): a registered office starts on the
 * default durations, and the durations screen says they are defaults it may change.
 *
 * Against the REAL api on the walk database, no `page.route`. The office is REGISTERED here by
 * the provider operator through the product's own route, and its invited administrator signs in
 * on the real `/login` — because the demo offices are written by the seed, which is a different
 * road and proves nothing about a registration.
 *
 * ⚠️ A new office is born with ONE role, the administrator, who holds none of `sla.policy.read`,
 * `complaint.log`, `dsr.log` or `customer.create`. So the administrator does what a real one
 * does first — builds a role from the matrix and takes it — through the same routes the roles
 * and users screens call. ⛔ That is the office's own act inside a throwaway office this file
 * registered; it is not a grant to any role in any office that exists.
 */
const NOTICE =
  'هذه المُدد قيم افتراضية وضعها النظام. يمكنك تعديلها بما يناسب عمل مكتبك، أو تركها كما هي إن كانت ملائمة.';

test.describe('live — module 5: a registered office starts on the default durations (decision 137 §9)', () => {
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('⛔ a NEW office: the notice, every default row, none marked legal — and a complaint and a data-subject request are both accepted', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const office = await signInNewOfficeAdminLive(page);

    const api = await playwrightRequest.newContext({
      baseURL: LIVE_API_URL,
      extraHTTPHeaders: { Authorization: `Bearer ${office.accessToken}` },
    });
    try {
      const role = await api.post('/rbac/roles', {
        data: {
          name: 'FRONT_DESK',
          nameAr: 'مكتب الاستقبال',
          nameEn: 'Front desk',
          permissionCodes: [
            'sla.policy.read',
            'customer.create',
            'customer.read',
            'complaint.log',
            'dsr.log',
          ],
        },
      });
      expect(role.ok(), `POST /rbac/roles answered ${role.status()}: ${(await role.text()).slice(0, 200)}`).toBe(true);
      const roleId = ((await role.json()) as { id: string }).id;
      const taken = await api.post(`/admin/users/${office.administratorUserId}/roles`, {
        data: { roleId },
      });
      expect(taken.ok(), `POST /admin/users/:id/roles answered ${taken.status()}: ${(await taken.text()).slice(0, 200)}`).toBe(true);

      // ── THE SCREEN ────────────────────────────────────────────────────────────────────────
      await page.goto('/sla-policies');
      await settleLive(page);
      const notice = page.locator('[data-testid="sla-defaults-notice"]');
      await expect(notice).toBeVisible({ timeout: 20_000 });
      await expect(notice).toHaveText(NOTICE);

      const marks = page.locator('main table [data-regulatory]');
      await expect(marks.first()).toBeVisible({ timeout: 20_000 });
      // Every default row is here — forty-six since closing stage 1 brought the twelve durations of the
      // standards and procedures: the registry's own count, not one…
      await expect(marks).toHaveCount(46);
      // …and ⛔ not one of them is marked legal. Anchored to the 46 rows counted above.
      await expect(
        page.locator('main table [data-regulatory="true"]'),
      ).toHaveCount(0);

      // ── THE OWNER'S TEST: neither request is refused `SLA_POLICY_NOT_IN_FORCE` ───────────
      const customer = await api.post('/customers', {
        data: {
          customerType: 'CORPORATE',
          legalName: 'شركة المشية للتجارة',
          registrationNumber: `WK-${Date.now().toString(36)}`,
          registeredAddress: 'عمّان، الأردن',
          natureOfBusiness: 'تجارة عامة',
          nationality: 'JO',
          contactPhone: '+962790000001',
          contactEmail: `customer.${Date.now().toString(36)}@example.test`,
          languagePreference: 'AR',
        },
      });
      expect(customer.ok(), `POST /customers answered ${customer.status()}: ${(await customer.text()).slice(0, 300)}`).toBe(true);
      const customerId = ((await customer.json()) as { id: string }).id;

      const complaint = await api.post('/complaints', {
        data: { customerId, issue: 'تأخّر الردّ على طلبي أسبوعين' },
      });
      expect(
        complaint.status(),
        `the new office's first complaint answered ${complaint.status()}: ${(await complaint.text()).slice(0, 300)}`,
      ).toBe(201);

      const dsr = await api.post('/dsr', {
        data: {
          customerId,
          type: 'ACCESS',
          requestText: 'أطلب نسخة من بياناتي المحفوظة لديكم',
          intakeChannel: 'WEBSITE_FORM',
        },
      });
      expect(
        dsr.status(),
        `the new office's first data-subject request answered ${dsr.status()}: ${(await dsr.text()).slice(0, 300)}`,
      ).toBe(201);
    } finally {
      await api.dispose();
    }
  });

  test('the notice is on the durations screen of an office that already existed, too', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await signInLive(page, 'manager');
    await page.goto('/sla-policies');
    await settleLive(page);
    await expect(page.locator('[data-testid="sla-defaults-notice"]')).toHaveText(NOTICE);
  });
});
