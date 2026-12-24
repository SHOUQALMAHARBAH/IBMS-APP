import { expect, test, type Page } from '@playwright/test';
import {
  LIVE_API_URL,
  liveStackReason,
  settleLive,
  signInInsuranceCompanyAdminLive,
} from '../support/live';
import { anchoredCount } from '../support/anchored';

/**
 * MODULE 5 — AN INSURANCE COMPANY'S ADMINISTRATOR WALKS THE USERS AND ROLES SCREENS.
 *
 * The brief: «First, sign in as an insurance company and walk its users and roles screens; fix
 * what is broken there, because the insurer portal (module 19) is built on them.»
 *
 * ⛔ No `page.route` (decision 206). The company and its administrator are created by the
 * product's own routes — `signInInsuranceCompanyAdminLive` records how — and the sign-in is the
 * real `/login` with a real code.
 *
 * ## HOW «BROKEN» IS DETECTED, SO THIS IS A WALK AND NOT A CHECK OF WHAT I EXPECTED
 *
 * Two listeners run for the whole walk: every uncaught page error, and EVERY response from the
 * api with a status of 400 or above. A company administrator holds eight codes and nothing else;
 * a screen that asks a route those eight do not open is exactly the defect a broker-shaped screen
 * has when a company signs in to it — and no assertion written in advance would name it.
 */

function watch(page: Page) {
  const crashes: string[] = [];
  const refused: string[] = [];
  page.on('pageerror', (err) => crashes.push(err.message));
  page.on('response', (res) => {
    const url = res.url();
    if (!url.startsWith(LIVE_API_URL)) return;
    if (res.status() >= 400) {
      refused.push(`${res.status()} ${res.request().method()} ${url.slice(LIVE_API_URL.length)}`);
    }
  });
  return { crashes, refused };
}

/**
 * Reach a screen through the rail, the way a person does. The rail's groups start folded, so a
 * link is in the DOM and hidden until its group is opened — an act that navigated by address
 * would prove the screen exists and not that anybody can get to it.
 */
async function throughTheRail(page: Page, href: string, what: string) {
  const rail = page.locator('[data-app-rail]');
  const door = rail.locator(`a[href="${href}"]`).first();
  await expect(door, `no door to the ${what} screen`).toHaveCount(1);
  if (!(await door.isVisible())) {
    await rail
      .locator('[data-nav-group]')
      .filter({ has: page.locator(`a[href="${href}"]`) })
      .locator('[data-nav-group-toggle]')
      .click();
  }
  await expect(door, `opening its group did not reveal the ${what} door`).toBeVisible();
  await door.click();
}

test.describe('live — module 5: an insurance company signs in and walks its users and roles', () => {
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('⛔ the company administrator reaches both screens from the rail, and nothing on them is refused or broken', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const seen = watch(page);
    const company = await signInInsuranceCompanyAdminLive(page);
    /*
     * ⚠️ THE COUNT STARTS HERE — measured on this act's first complete run. The sign-in page asks
     * `POST /auth/refresh` before anybody has signed in, to find out whether a session already
     * exists, and the honest answer is 401. That is the product working, on a page that is not
     * one of the screens this act walks; everything after the shell is up is counted.
     */
    seen.refused.length = 0;
    await settleLive(page);

    /* ── the home screen a company lands on ─────────────────────────────────────────────── */
    const rail = page.locator('[data-app-rail]');
    await expect(rail).toBeVisible({ timeout: 20_000 });
    expect(
      await anchoredCount(rail.locator('a[href]'), rail),
      'the rail carries no links for a company administrator',
    ).toBeGreaterThan(0);
    /* A company is not a brokerage office: none of the broker's working screens is offered. */
    for (const href of ['/customers', '/policies', '/claims', '/commission', '/leads']) {
      await expect(
        rail.locator(`a[href="${href}"]`),
        `a company administrator is offered ${href}`,
      ).toHaveCount(0);
    }
    expect(seen.refused, `the home screen was refused: ${seen.refused.join(' | ')}`).toEqual([]);

    /* ── users ──────────────────────────────────────────────────────────────────────────── */
    await throughTheRail(page, '/settings/users', 'users');
    await expect(page).toHaveURL(/\/settings\/users/);
    await settleLive(page);
    const main = page.locator('main');
    await expect(
      main,
      'the administrator’s own account is not on the company’s users screen',
    ).toContainText(company.administratorEmail, { timeout: 20_000 });
    await expect(main.locator('[role="alert"]').filter({ hasText: /\S/ })).toHaveCount(0);

    /*
     * AND THE SCREEN IS USED, NOT ONLY OPENED: the administrator adds a second person. A new
     * company is registered with one department, one branch and one role — measured — and a
     * create form whose required pick-lists were empty would be a screen that opens and cannot
     * be used, which is the defect a status-200 check cannot see.
     */
    await main.getByRole('button', { name: 'إنشاء المستخدم' }).first().click();
    const createPanel = page.locator('[data-testid="user-create-panel"]');
    await expect(createPanel).toBeVisible();
    const colleague = `colleague.${Date.now().toString(36)}@example.test`;
    await createPanel.locator('input[name="fullName"]').fill('موظفة الشركة التجريبية');
    await createPanel.locator('input[name="email"]').fill(colleague);
    await createPanel.locator('input[name="password"]').fill(`Walk!${Date.now().toString(36)}aZ9#x`);
    await createPanel.locator('select[name="departmentId"]').selectOption({ index: 1 });
    await createPanel.locator('select[name="branchId"]').selectOption({ index: 1 });
    await createPanel.getByLabel('مدير شركة التأمين').check();
    await createPanel.locator('button[type="submit"]').click();
    /*
     * 🔴 THE PANEL CLOSES AND SAYS SO — the second thing this walk found. It stayed open on an
     * emptied form with no confirmation anywhere; a refusal, had there been one, was drawn behind
     * the panel's own scrim. The refusal is read first, so a real «no» is reported as what it is.
     */
    await expect(
      createPanel.locator('[data-user-create-error]'),
      'creating a user was refused',
    ).toHaveCount(0);
    await expect(createPanel, 'the panel stayed open after the user was created').toBeHidden({
      timeout: 20_000,
    });
    await expect(page.getByText('تم إنشاء المستخدم بنجاح')).toBeVisible();
    await expect(main, 'the new person is not on the users screen').toContainText(colleague, {
      timeout: 20_000,
    });
    expect(seen.refused, `the users screen was refused: ${seen.refused.join(' | ')}`).toEqual([]);

    /* ── roles ──────────────────────────────────────────────────────────────────────────── */
    await throughTheRail(page, '/settings/roles', 'roles');
    await expect(page).toHaveURL(/\/settings\/roles/);
    await settleLive(page);
    /* The company's one role is listed, under its Arabic name … */
    const ownRole = main.locator('[data-role="INSURANCE_COMPANY_ADMINISTRATOR"]');
    await expect(ownRole, 'the company’s own role is not on its roles screen').toBeVisible({
      timeout: 20_000,
    });
    await expect(ownRole).toContainText('مدير شركة التأمين');
    /*
     * 🔴 … AND THE BROKERAGE'S TWO-PERSON OPERATIONS ARE NOT — found by this walk. A company
     * performs none of the eighteen, and was shown all eighteen as «لا يمكن إتمامها». Anchored to
     * `main`, which the role row above proves has rendered its content.
     */
    await expect(
      main.locator('[data-duty-segregation]'),
      'an insurance company is shown the brokerage’s dual-control list',
    ).toHaveCount(0);
    await expect(main).not.toContainText('لا يمكن إتمامها');
    await expect(main.locator('[role="alert"]').filter({ hasText: /\S/ })).toHaveCount(0);
    expect(seen.refused, `the roles screen was refused: ${seen.refused.join(' | ')}`).toEqual([]);

    expect(seen.crashes, `the page threw: ${seen.crashes.join(' | ')}`).toEqual([]);
  });
});
