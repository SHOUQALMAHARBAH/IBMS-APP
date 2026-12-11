import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { permissionsForRoles } from './fixtures/role-permissions';

/*
 * THE TWO ROUTES NO SPEC HAD EVER VISITED — §8's measurement found them.
 *
 * ## 🔴 109 OF 111, AND THESE WERE THE TWO
 *
 * Measured by walking every `goto(` in `apps/web/e2e/` and folding each path onto the route it
 * resolves to: 109 of the 111 routes under `app/(app)/` are reached by some spec, and
 * `/cross-sell/[id]` (242 lines) and `/up-sell/[id]` (262 lines) are reached by none. Both have a
 * list spec — `cross-sell.spec.ts` and `up-sell.spec.ts` — and both of those stop at the list.
 *
 * ⚠️ AND §8's OWN SWEEP CANNOT CLOSE THIS, which is why it is a spec of its own: that file skips
 * every `[param]` route deliberately, because a `[id]` segment visited literally renders the
 * record-not-found state and would make its figure a claim about ten error pages.
 *
 * ## ⟶ WHAT THESE ASSERT: THAT THE SCREEN EXISTS, IN BOTH THEMES, FOR A READER WHO HOLDS IT
 *
 * Deliberately not a behaviour suite — the two screens' acts belong with the modules that own
 * them. What was missing is the first thing any screen owes: that it renders its own record for
 * somebody entitled to see it, says so when it cannot, and is readable in either theme.
 */
const ME_BASE = {
  id: 'u-1',
  email: 'officer@ibms.test',
  fullName: 'Sales Officer',
  roleNames: [{ ar: 'موظف مبيعات', en: 'Sales officer' }],
  organizationId: 'org-1',
  organizationName: { en: 'Test Office', ar: 'مكتب الاختبار' },
  organizationType: 'BROKERAGE_OFFICE',
  mfaEnabled: true,
  mustChangePassword: false,
  languagePreference: 'EN',
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
};

async function mockAuth(page: Page, roles: string[]) {
  await page.route('**/auth/refresh', (route) =>
    route.fulfill({ status: 200, json: { accessToken: 'fake-access-token' } }),
  );
  await page.route('**/auth/me', (route) =>
    route.fulfill({
      status: 200,
      json: { ...ME_BASE, roles, permissions: permissionsForRoles(roles) },
    }),
  );
  await page.route('http://localhost:4000/notifications', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
}

const CROSS_SELL = {
  id: 'xs-1',
  customerId: 'cust-1',
  gapLine: 'Motor Comprehensive',
  status: 'OPEN',
  detectedAt: '2026-11-02T09:00:00.000Z',
  dismissReason: null,
  convertedOpportunityId: null,
};

const UP_SELL = {
  id: 'us-1',
  customerId: 'cust-1',
  status: 'OPEN',
  detectedAt: '2026-11-02T09:00:00.000Z',
  policyId: 'pol-1',
  currentSumInsured: '180000.000',
  surveyedSumInsured: '250000.000',
  dismissReason: null,
  convertedOpportunityId: null,
};

for (const [label, path, route, body, heading] of [
  [
    'cross-sell',
    '/cross-sell/xs-1',
    'http://localhost:4000/cross-sell-opportunities/xs-1',
    CROSS_SELL,
    'Motor Comprehensive',
  ],
  [
    'up-sell',
    '/up-sell/us-1',
    'http://localhost:4000/up-sell-recommendations/us-1',
    UP_SELL,
    null,
  ],
] as const) {
  test(`🔴 /${label}/[id] renders its record — a route no spec had visited`, async ({ page }) => {
    await mockAuth(page, ['SALES_RELATIONSHIP_OFFICER']);
    await page.route(route, (r) => r.fulfill({ status: 200, json: body }));
    await page.goto(path);

    /*
     * ⚠️ THE HEADING IS THE ANCHOR, AND THE TWO SCREENS NAME THEMSELVES DIFFERENTLY — measured
     * rather than assumed: `/cross-sell/[id]` puts the GAP LINE in its own `<h1>`, and
     * `/up-sell/[id]` uses `PageHeader` with a fixed title. ⟶ So the cross-sell case asserts the
     * record's own words and the up-sell case asserts a level-1 heading exists, which is the
     * strongest claim each shape supports.
     */
    if (heading !== null) {
      await expect(page.getByRole('heading', { name: heading })).toBeVisible();
    } else {
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    }

    /*
     * ⚠️ AND THE RECORD'S OWN STATUS, WHICH IS WHAT PROVES THE READ REACHED THE SCREEN. My first
     * version asserted the CUSTOMER'S NAME — and measured, neither record carries one:
     * `CrossSellOpportunity` has a `customerId` and the screen hands it to a child that resolves
     * the name itself. ⟶ A test asserting a field the api does not send fails on correct code,
     * which is the shape that wastes a round rather than finding anything.
     *
     * ⛔ And the status is read as its WORDED label, never the stored token — «Open», not «OPEN».
     */
    await expect(page.getByText('Open', { exact: true }).first()).toBeVisible();
  });

  test(`⛔ /${label}/[id] says so when the record cannot be read`, async ({ page }) => {
    /*
     * A 404 rather than a 403, because the FOUR-STATES requirement is about the load failing for
     * any reason — and a record a reader may not see must not leave them on a blank page. ⛔ And
     * the assertion is scoped to `main`: Next renders its own empty `role="alert"` route announcer,
     * and a page-wide match finds THAT, which is the trap IMPROVEMENTS § 1.85 records.
     */
    await mockAuth(page, ['SALES_RELATIONSHIP_OFFICER']);
    await page.route(route, (r) =>
      r.fulfill({ status: 404, json: { statusCode: 404, message: 'not found' } }),
    );
    await page.goto(path);

    await expect(page.locator('main')).not.toHaveText('');
    await expect(page.locator('main [role="alert"]').first()).toBeVisible();
  });

  test(`${label}: the detail screen has no serious/critical accessibility violations @a11y`, async ({
    browser,
  }) => {
    /*
     * ⚠️ BOTH THEMES, because §8's measurement is what put these two routes on the list and its
     * subject is both. axe's colour-contrast rule reads the COMPOSITED colour, so the dark pass is
     * a different measurement rather than the same one twice.
     */
    for (const colorScheme of ['light', 'dark'] as const) {
      const context = await browser.newContext({ colorScheme });
      const page = await context.newPage();
      try {
        await mockAuth(page, ['SALES_RELATIONSHIP_OFFICER']);
        await page.route(route, (r) => r.fulfill({ status: 200, json: body }));
        await page.goto(path);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

        const results = await new AxeBuilder({ page }).analyze();
        expect(
          results.violations.filter(
            (v) => v.impact === 'serious' || v.impact === 'critical',
          ),
          `${label} in ${colorScheme}`,
        ).toEqual([]);
      } finally {
        await context.close();
      }
    }
  });
}
