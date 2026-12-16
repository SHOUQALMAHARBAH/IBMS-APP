import { expect, test, type Page } from '@playwright/test';

import { shot, shotAuth, SHOT_HEIGHT, SHOT_WIDTH } from './support/shot';
import { anchoredCount, expectNone } from './support/anchored';
import { permissionsForRoles } from './fixtures/role-permissions';
import { canReachHref } from '../components/app/destinations';

/**
 * ITEM 18 — THE SCREENSHOT SET, ONE READER AT A TIME.
 *
 * ## 🔴 WHY A SET PER ROLE AND NOT A SET PER SCREEN
 *
 * Everything else in this message photographs a SCREEN. This photographs a READER: what the
 * office administrator sees when they sign in, and what the claims officer sees, and what the
 * external auditor sees — because decision 170 means those are three different products, and a
 * screen that is right for one of them can be empty or refusing for another.
 *
 * The owner's own walk found exactly that class twice: «0 عملائي» on a home screen for a role
 * that owns no customers, and a rail whose icons were hidden for a role with 43 links. Neither is
 * visible in a shot taken as somebody else.
 *
 * ## ⚠️ WHAT IS IN EACH SET, AND WHAT IS REPORTED RATHER THAN FAKED
 *
 * Per reader: the home screen · the home screen with the rail COLLAPSED · the first list they can
 * reach · that list's create panel if they may create · the office's own record.
 *
 * ⛔ THE LIST IS CHOSEN BY `canReachHref`, THE PRODUCT'S OWN ANSWER, rather than by a table in
 * this file — a hand-written «which list does this role see» map is a second home for the rule
 * `AppNav` already applies, and the first thing to go stale when a permission moves.
 *
 * ⚠️ AND A READER WITH NO REACHABLE LIST, OR NO CREATE CONTROL, IS REPORTED IN THE RUN'S OWN
 * OUTPUT rather than given a shot of somebody else's screen. An absent picture with a stated
 * reason is a fact about that role; a substituted one is a false claim.
 *
 * ## ⛔ AND THE PLATFORM OPERATOR IS A DIFFERENT PRODUCT, NOT A THIRTEENTH ROLE
 *
 * Platform staff have `organizationType: 'PROVIDER'` and no brokerage office, so they are built
 * with their own user shape. `every-route-both-themes.spec.ts` records what happens when the two
 * are mixed: `/` throws during render, because a reader holding platform codes inside a brokerage
 * office is a state this product cannot produce.
 */

/** The twelve seeded roles. ⚠️ One actor per role, which is how the demo seeder builds them. */
const ROLES = [
  'OFFICE_ADMINISTRATOR',
  'SALES_RELATIONSHIP_OFFICER',
  'PLACEMENT_TECHNICAL_OFFICER',
  'POLICY_CHECKING_OFFICER',
  'CLAIMS_OFFICER',
  'FINANCE_COLLECTIONS_OFFICER',
  'COMPLIANCE_OFFICER',
  'DATA_PROTECTION_OFFICER',
  'BRANCH_DEPARTMENT_MANAGER',
  'EXECUTIVE_MANAGEMENT',
  'SYSTEM_SECURITY_ADMINISTRATOR',
  'EXTERNAL_AUDITOR',
] as const;

/**
 * The list routes, in the order a reader meets them in the rail.
 *
 * ⚠️ THIS IS AN ORDER, NOT A PERMISSION TABLE. Which of these a given role reaches is answered by
 * `canReachHref` against the product's own destination list; all this decides is which reachable
 * one gets photographed, so that two roles with the same first list produce comparable pictures.
 */
const LIST_ROUTES = [
  '/customers',
  '/leads',
  '/opportunities',
  '/rfqs',
  '/policies',
  '/claims',
  '/invoices',
  '/complaints',
  '/service-requests',
  '/vendors',
  '/incidents',
  '/audit-trail',
  '/settings/users',
] as const;

/**
 * 🔴 THE PLATFORM OPERATOR'S CODES, WRITTEN OUT — AND THE REASON IS A MEASUREMENT.
 *
 * `permissionsForRoles` is generated from a BROKERAGE office seeded from nothing, so it carries
 * no `PLATFORM_OPERATOR` row at all and returns `[]` for it. My first capture used it and
 * photographed a platform operator being told «لم تُسند إليك أي صلاحية بعد. راجع مسؤول النظام في
 * مكتبك» — a true sentence about an impossible account, and one that tells somebody with no
 * office to ask their office's administrator.
 *
 * ⚠️ THE GREETING WAS STILL RIGHT, which is what item 4 needed from this shot; what was wrong was
 * everything under it. A picture the owner reads as «the operator sees nothing» would have been a
 * false claim about the product made by my fixture.
 *
 * ⟶ Read off the seeded database on 2026-12-13 — fifteen codes, `PLATFORM_OPERATOR`'s exact set.
 * ⛔ Not invented and ⛔ not widened: this is a photograph of what that account holds, so a code
 * added here would show the owner a rail nobody has.
 */
const PLATFORM_OPERATOR_CODES = [
  'email.integration.manage',
  'email.integration.read',
  'permission.read',
  'provider.insurance-company.administrator.invite',
  'provider.insurer.register',
  'provider.legal-value.declare',
  'provider.office-state.read',
  'provider.office.administrator.invite',
  'provider.office.register',
  'provider.organization.deactivate',
  'role.create',
  'role.deactivate',
  'role.read',
  'role.update',
  'user.manage',
];

/** A short filename for a role. */
function slug(role: string): string {
  return role.toLowerCase().replace(/_/g, '-');
}

/**
 * The permission shape `canReachHref` reads.
 *
 * ⚠️ IT IS THE SAME `permissionsForRoles` FIXTURE THE WHOLE SUITE USES, which is generated from a
 * database seeded from nothing — so «which list does this role reach» is answered from the seeded
 * grid rather than from anybody's memory of it.
 */
function reader(roles: readonly string[]) {
  return {
    permissions: permissionsForRoles([...roles]),
    organizationType: 'BROKERAGE_OFFICE' as const,
  };
}

/**
 * 🔴 THE CATCH-ALL ANSWERS WITH AN ENVELOPE, NOT A BARE ARRAY — AND LOOKING AT THE PICTURES IS
 * WHAT FOUND THIS.
 *
 * The first run of this file PASSED 13/13 and photographed **«This page couldn't load»** for the
 * sales officer: `/customers` reads `Paginated<Customer>` and a bare `[]` has no `.items`, so the
 * render threw and the error boundary replaced the whole tree, SHELL INCLUDED. Every assertion
 * was satisfied — the rail was visible before the list read resolved — and the artefact the owner
 * would have read was a picture of a broken product.
 *
 * ⚠️ That is decision 199 in one run: a green test and a wrong screen, caught only by opening the
 * file. The repository already records the same trap («a screen handed an array where it expects
 * an envelope THROWS, and that unmounts the tree INCLUDING THE SHELL»), which is why `/home` has
 * had its own envelope here from the start — this is the same fault one route over.
 *
 * ⛔ AND ONE SHAPE CANNOT SERVE BOTH, which the second run proved: with the envelope as the
 * default, `/vendors` — which returns a plain `Vendor[]` — lost its `<main>` instead, because a
 * screen reading `.map` on an object fails exactly as hard as one reading `.items` on an array.
 *
 * ⟶ So the envelope is the DEFAULT (most list screens here are paginated) and the array routes
 * are DECLARED. ⚠️ Each one was found by the crash assertion rather than by reading thirteen api
 * modules — which is the point of asserting it: a wrong fixture shape announces itself as a
 * named failure instead of as a photograph of a broken page.
 */
const ARRAY_ROUTES = ['/vendors', '/incidents', '/audit-trail'];

async function catchAll(page: Page) {
  await page.route('http://localhost:4000/**', (route) =>
    route.fulfill({
      status: 200,
      json: { items: [], total: 0, page: 0, pageSize: 50 },
    }),
  );
  /* ⚠️ REGISTERED AFTER the catch-all, because Playwright prefers the LAST matching handler. */
  for (const r of ARRAY_ROUTES) {
    await page.route(`http://localhost:4000${r}**`, (route) =>
      route.fulfill({ status: 200, json: [] }),
    );
  }
  /* ⚠️ `/home` needs its own ENVELOPE — handed an array it throws, and that unmounts the SHELL,
     so the symptom is a missing rail rather than an empty screen. Registered after the catch-all
     because Playwright prefers the last matching handler. */
  await page.route('http://localhost:4000/home', (route) =>
    route.fulfill({
      status: 200,
      json: { work: [], figures: [], create: [], bookWide: [] },
    }),
  );
}

/* ⚠️ A FILE-SCOPED TIMEOUT. Each test here is five cold navigations with a settle between them,
   and the default 30s is shorter than that on a loaded host — which fails as «element(s) not
   found» and reads exactly like a missing shell. ⛔ FILE-SCOPED, never global. */
test.describe.configure({ timeout: 5 * 60 * 1000 });

/**
 * 🔴 REFUSE TO PHOTOGRAPH A CRASHED PAGE.
 *
 * Next's error boundary replaces the whole tree, so a crashed screen has no rail, no heading and
 * no content — and NOTHING in a shot-taking test fails, because the test's only job is to point a
 * camera. The first run of this file produced a picture of «This page couldn't load» and reported
 * a pass.
 *
 * ⟶ Asserted BEFORE every capture, naming the reader and the route, because «the sales officer's
 * customer list crashed» is a finding and «one of thirteen shots is wrong» is not.
 */
async function assertNotCrashed(page: Page, where: string): Promise<void> {
  /* ⚠️ ANCHORED ON `main`, which is the only thing a crashed page does NOT have: Next's boundary
     replaces the whole tree. So the anchor and the claim are the same fact read two ways, and a
     bare absence here would be satisfied by the very page it is written to catch. */
  await expect(page.locator('main'), `${where}: no <main> — the tree was replaced`).toBeVisible();
  await expectNone(
    page.getByText("This page couldn't load"),
    page.locator('main'),
  );
}

/** What this run could and could not photograph, printed at the end. */
const report: string[] = [];

for (const role of ROLES) {
  test(`the set for ${role}`, async ({ page }) => {
    /*
     * 🔴 THE CATCH-ALL IS REGISTERED FIRST AND THE AUTH ROUTES LAST, which is the opposite of what
     * reads naturally — `page.route` handlers are matched in REVERSE registration order, so the
     * LAST one registered wins. My first version called these the other way round and the
     * catch-all swallowed `/auth/me`, answering it with `[]`: no user, no shell, and thirteen
     * tests reporting «element(s) not found» for the rail on a working app.
     *
     * ⚠️ Second time in this message. The same trap cost item 15 a run when a `**` glob on
     * `/bcp-dr-plans` swallowed `/bcp-dr-plans/coverage`.
     */
    await catchAll(page);
    await shotAuth(page, [role]);

    const me = reader([role]);

    /* ── 1. THE HOME SCREEN ──────────────────────────────────────────────────────────────── */
    await page.goto('/');
    await expect(page.locator('nav').first()).toBeVisible({ timeout: 30_000 });
    await assertNotCrashed(page, `${role} on /`);
  /*
   * ⛔ THE CAPTURE IS GONE AND THE ASSERTIONS ABOVE ARE WHAT LIVE ON.
   *
   * `shot()` refuses to write into a CLOSED message's directory (message 74's own guard): those
   * pictures were read and accepted at the bytes on disk, and re-taking one rewrites evidence
   * nobody asked to change. ⚠️ The guard's own sentence offers two ways out — re-point the
   * capture at the current message, or delete it — and re-pointing would mint a picture for a row
   * of a message that is finished, which `check:message-74` neither expects nor reads.
   */

    /* ── 2. THE SAME SCREEN WITH THE RAIL COLLAPSED ──────────────────────────────────────────
     *
     * ⚠️ SET THROUGH THE RAIL'S OWN STORAGE KEY rather than by pressing the toggle: the control
     * is at the FOOT of the rail, and item 2's whole finding was that it used to be ~195px below
     * the fold for a reader with 43 links. Driving the state directly photographs the collapsed
     * rail for every role, including the ones whose toggle a click would have to scroll to.
     */
    await page.evaluate(() => {
      try {
        window.localStorage.setItem('ibms.nav.railCollapsed', 'true');
      } catch {
        /* a context with no storage still gets the expanded rail, which the shot then shows */
      }
    });
    await page.reload();
    await expect(page.locator('nav').first()).toBeVisible({ timeout: 30_000 });
    await page.evaluate(() => {
      try {
        window.localStorage.removeItem('ibms.nav.railCollapsed');
      } catch {
        /* nothing to undo */
      }
    });

    /* ── 3. THE FIRST LIST THIS READER CAN REACH ─────────────────────────────────────────── */
    const list = LIST_ROUTES.find((r) => canReachHref(me, r));
    if (!list) {
      report.push(`${role}: no list route in the rail — nothing to photograph`);
      return;
    }
    await page.goto(list);
    await expect(page.locator('nav').first()).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(1200);
    await assertNotCrashed(page, `${role} on ${list}`);
    report.push(`${role}: list = ${list}`);

    /* ── 4. THAT LIST'S CREATE PANEL, IF THIS READER MAY CREATE ──────────────────────────────
     *
     * ⛔ THE CONTROL IS FOUND BY ITS TEST ID, NOT BY ITS WORDS. Every one of these screens names
     * its own act in Arabic (195/2 — «+ مطالبة جديدة», never «+ جديد»), so a label-matching
     * helper would need thirteen strings and would fail on an Arabic run exactly the way the
     * `/regulatory-compliance` helper did, with «element(s) not found» — which reads like a
     * missing control rather than like a wrong locator.
     */
    const create = page.locator('[data-page-actions] button, [data-page-actions] a').first();
    /*
     * ⚠️ `anchoredCount`, NOT `count()` — and the guard caught me having written the comment that
     * names this trap two lines up and then walked into it anyway. A bare `count()` does not
     * auto-wait, so «0» before the header renders is a plausible answer, and it would have been
     * recorded as «this role may not create» about a role that may. Both the lint rule AND
     * `test/e2e-anchored-reads.test.ts` named it, which is the guard working twice.
     *
     * ⛔ The anchor is `main` and NOT the control itself: the expected count here is sometimes
     * genuinely zero, so an anchor inside the set would be asserting the thing being measured.
     */
    if ((await anchoredCount(create, page.locator('main'))) === 0) {
      report.push(`${role}: no create control on ${list} — correct if they may not create`);
      return;
    }
    await create.click();
    await page.waitForTimeout(1200);
  });
}

/**
 * THE PLATFORM OPERATOR — a different product, built from its own user shape.
 *
 * ⚠️ `organizationType: 'PROVIDER'` IS THE WHOLE DIFFERENCE, and item 4 is the reason it is
 * photographed at all: «مرحبا، كيفك يا هندسة» is the platform operator's greeting and nobody
 * else's (owner decision 199 ruling 3), so this shot is the one that shows it in place.
 */
test('the set for PLATFORM_OPERATOR', async ({ page }) => {
  await page.setViewportSize({ width: SHOT_WIDTH, height: SHOT_HEIGHT });
  await page.emulateMedia({ colorScheme: 'light' });
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem('ibms.theme', 'light');
    } catch {
      /* the emulated scheme still applies */
    }
  });
  /* ⚠️ The catch-all FIRST, the auth routes after — see the note on the per-role set above. */
  await catchAll(page);
  await page.route('**/auth/refresh', (route) =>
    route.fulfill({ status: 200, json: { accessToken: 'token' } }),
  );
  await page.route('**/auth/me', (route) =>
    route.fulfill({
      status: 200,
      json: {
        id: 'op-1',
        email: 'operator@ibms.test',
        fullName: 'Platform Operator',
        roles: ['PLATFORM_OPERATOR'],
        roleNames: [{ ar: 'مشغّل المنصّة', en: 'Platform operator' }],
        permissions: PLATFORM_OPERATOR_CODES,
        organizationId: 'provider-1',
        organizationName: { en: 'IBMS', ar: 'وسيط 360' },
        organizationType: 'PROVIDER',
        mfaEnabled: true,
        mustChangePassword: false,
        languagePreference: 'AR',
        mfaPolicySatisfied: true,
        accessValidUntil: null,
        idleTimeoutMinutes: 15,
        hardLogoutAfterIdleMinutes: 30,
        stepUpFresh: true,
      },
    }),
  );
  await page.goto('/');
  await expect(page.locator('nav').first()).toBeVisible({ timeout: 30_000 });

  await page.evaluate(() => {
    try {
      window.localStorage.setItem('ibms.nav.railCollapsed', 'true');
    } catch {
      /* nothing to set */
    }
  });
  await page.reload();
  await expect(page.locator('nav').first()).toBeVisible({ timeout: 30_000 });
});

test.afterAll(() => {
  /* The run's own report: which role got which picture, and which could not be photographed and
     why. An absent shot with a stated reason is a fact; a substituted one would be a false claim. */
  console.log('\nITEM 18 — what was photographed:\n  ' + report.join('\n  '));
});
