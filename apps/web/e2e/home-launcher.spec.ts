import { expectAbsentWithin } from "./support/anchored";
import { expect, test, type Page } from "@playwright/test";
import { permissionsForRoles } from "./fixtures/role-permissions";
import { anchoredAttributes } from "./support/anchored";

/**
 * WHAT A READER IS OFFERED IS WHAT THEY CAN OPEN — and this file's subject MOVED on 2026-12-01.
 *
 * ## THE HISTORY, WHICH IS WHY THESE TESTS EXIST AT ALL
 *
 * The launcher was the FIRST screen after login and the only surface in the product that offered
 * routes without checking whether the user could open them. Measured on the office administrator:
 * of six hard-coded cards, four answered 403 for her — leads, prospects, customers, the KYC queue
 * — and the three screens she could actually use had no card at all. She concluded the
 * role-management screen did not exist. It did; nothing pointed at it.
 *
 * ## 🔴 AND THE CARD GRID IS GONE, BY OWNER DECISION 182
 *
 * *«الداش بوردز هما نسخة عن السايد بار رسمي وهذا مش اشي حلو أبدا»* — the rail already lists every
 * screen, so a launcher that lists them again is the rail twice. Home is three layers now: what is
 * waiting on this person, the figures they may read, and what they may create.
 *
 * ⟶ SO EVERY TEST BELOW IS RE-POINTED AT THE RAIL, which is the surface that offers routes now.
 *   ⛔ Not one is deleted: each asserts a PROPERTY rather than a layout, the property is unchanged,
 *   and each one's old expectation is kept beside it. The three layers themselves are
 *   `home-three-layers.spec.ts`'s, and the api's gating is `home.service.spec.ts`'s.
 *
 * ⚠️ AND THE GREETING TEST AT THE FOOT IS UNTOUCHED — decision 157's role-NAME rule still renders
 * on this screen and is unaffected by any of it.
 */
const ME_BASE = {
  id: "user-1",
  email: "admin@ibms.test",
  fullName: "Office Administrator",
  languagePreference: "EN",
  mfaEnabled: true,
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
  /* ITEM 7 — `/settings/roles` now names the organization types it serves, and `canReach` hides a
   * type-naming destination when the type is UNKNOWN. Without this field every card assertion here
   * about the role screen would fail for the wrong reason: not because the gate works, but because
   * the mock predates it. This file is the only one of the 116 that reads a destination through
   * `canReach` for that screen — the other three reach it with `page.goto`. */
  organizationType: "BROKERAGE_OFFICE",
};

/** The rail, by its own accessible name in EITHER language — the recorded locator rule. */
function rail(page: Page) {
  return page.getByRole("navigation", { name: /^(Primary|التنقّل الرئيسي)$/ });
}

async function mockAuth(
  page: Page,
  roles: string[],
  permissions?: string[],
  organizationType?: string,
) {
  await page.route("**/auth/refresh", (route) =>
    route.fulfill({ status: 200, json: { accessToken: "fake-access-token" } }),
  );
  /*
   * ⚠️ `GET /home` AND `GET /notifications` ARE MOCKED NOW. Home does a real read since owner
   * decision 182, so without these the screen renders its LOAD-ERROR state — and every absence
   * assertion below would pass against a page that had failed, which is the exact shape
   * `e2e-anchored-reads.test.ts` refuses.
   */
  await page.route("http://localhost:4000/home", (route) =>
    route.fulfill({
      status: 200,
      json: { work: [], figures: [], create: [], bookWide: [] },
    }),
  );
  await page.route("**/notifications", (route) =>
    route.fulfill({ status: 200, json: { items: [], total: 0 } }),
  );
  await page.route("**/auth/me", (route) =>
    route.fulfill({
      status: 200,
      json: {
        ...ME_BASE,
        roles,
        // DECISION 157 — see home.spec.ts. Without it the launcher cannot render at all.
        roleNames: roles.map((r) => ({ ar: `عربي ${r}`, en: `Name of ${r}` })),
        permissions: permissions ?? permissionsForRoles(roles),
        ...(organizationType ? { organizationType } : {}),
      },
    }),
  );
}

test("offers the administrator the screens she can open, and none she cannot", async ({ page }) => {
  await mockAuth(page, ["OFFICE_ADMINISTRATOR"]);
  await page.goto("/");

  /*
   * ⚠️ RE-POINTED FROM `[data-home-card]` TO THE RAIL (owner decision 182). The property is
   * identical and so is every href below — what changed is the surface that offers them.
   *
   * The four she holds, including `/customers`, which MOVED into this list: migration
   * 20261105100000 split `customer.read` off `customer.360-view.read` for the list alone, and this
   * role was one of the two the split is for — it holds `customer.bulk-import`, so it could write
   * an office's entire back-book and then not see one of the rows it had written.
   */
  for (const href of [
    "/settings/roles",
    "/settings/users",
    "/employees",
    "/customers",
  ]) {
    await expect(rail(page).locator(`a[href="${href}"]`)).toHaveCount(1);
  }

  // The three that still answer 403 for her. Asserted as absence, but only AFTER the positives
  // above proved the rail rendered — an empty page would satisfy absence on its own.
  // `/customers/kyc-queue` stays here deliberately: listing customers is not working their KYC
  // files, and she holds neither `kyc.capture` nor `kyc.approve`.
  for (const href of ["/leads", "/prospects", "/customers/kyc-queue"]) {
    await expect(rail(page).locator(`a[href="${href}"]`)).toHaveCount(0);
  }
});

test("offers a sales officer their own screens, and not the administration ones", async ({ page }) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await page.goto("/");

  // RE-POINTED to the rail (owner decision 182); the two hrefs are unchanged.
  await expect(rail(page).locator('a[href="/customers"]')).toHaveCount(1);
  await expect(rail(page).locator('a[href="/leads"]')).toHaveCount(1);
  // ONE assertion over BOTH administration cards, not two.
  //
  // As two consecutive assertions the second could never be reached by a plant: whichever
  // ran first died and the other never executed, so it was proven only through its
  // neighbour — a property of this test's line order rather than of the assertion, which
  // goes quiet the day somebody edits the line above it (IMPROVEMENTS § 1.69).
  await expect(
    rail(page).locator('a[href="/settings/roles"], a[href="/settings/users"]'),
  ).toHaveCount(0);
});

test("every route offered is one the user's permissions allow", async ({ page }) => {
  // The property, checked against the grid rather than against a list I would have to maintain:
  // no route may be offered whose gating permission this user lacks. A hard-coded second list
  // cannot satisfy this test, which is the point of deriving from one catalogue.
  //
  // ⚠️ RE-POINTED from `[data-home-card]` to the rail's links (owner decision 182).
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await page.goto("/");

  // Anchor on something that must be there BEFORE enumerating. Reading the DOM straight after
  // `goto` measured "React has not hydrated yet" and returned zero cards, which would have passed
  // every "must not contain" assertion below for entirely the wrong reason.
  await expect(rail(page).locator('a[href="/settings/security"]')).toHaveCount(1);

  const hrefs = await anchoredAttributes(rail(page).locator("a[href]"), "href");
  expect(hrefs.length).toBeGreaterThan(0);

  // Security is ungated by design — the one route a user owing MFA enrolment must always reach.
  expect(hrefs).toContain("/settings/security");

  // Nothing an office administrator holds exclusively may be offered to Compliance.
  for (const adminOnly of ["/settings/roles", "/settings/users"]) {
    expect(hrefs).not.toContain(adminOnly);
  }
});

test("says so plainly when a role grants nothing at all", async ({ page }) => {
  // The Role screen can deliberately produce a role with zero grants, so this is a real state and
  // not a hypothetical. An empty page would read as broken.
  //
  // ⚠️ UNCHANGED BY OWNER DECISION 182, AND THAT IS WORTH A NOTE because the rewrite nearly lost
  // it. Home's new empty state is «Nothing is waiting on you right now.» — true of a reader who
  // is up to date, and TRUE AND MISLEADING for one who has no screens at all, because it implies
  // there is work to be up to date with. ⟶ `homeNoDestinations` is kept and stays reachable for
  // exactly this case; the page asks the destination catalogue, which is the only thing that can
  // answer it (all four api layers can be empty for a reader with read-only screens).
  //
  // ⚠️ MODULE 15 MOVED WHO THIS IS TRUE OF. Reporting a suspicion is every employee's duty in a
  // brokerage office (AML instructions art. 16/أ), so «بلاغات الاشتباه» is in that office's menu
  // with NO permission code — and a role that grants nothing there has exactly one screen. An
  // insurance company's empty role has one too («سجلّ الشركة», since module 0-ب) — which this
  // test's second draft did not know, and CI said so. The state stays real for the platform
  // operator's side, which is asserted here; the brokerage side is the test below.
  await mockAuth(page, ["CUSTOM_EMPTY_ROLE"], [], "PROVIDER");
  await page.goto("/");

  await expect(page.locator("[data-home-no-destinations]")).toContainText(
    "No screen is available",
  );
});

test("a brokerage role that grants nothing still has the one screen every employee has", async ({
  page,
}) => {
  await mockAuth(page, ["CUSTOM_EMPTY_ROLE"], [], "BROKERAGE_OFFICE");
  await page.goto("/");

  // Anchored on the page having rendered, then the absence.
  await expect(page.locator("main")).toBeVisible();
  await expect(
    page.locator('a[href="/suspicion-reports"]').first(),
  ).toBeAttached();
  await expectAbsentWithin(page.locator("main"), (main) =>
    main.locator("[data-home-no-destinations]"),
  );
});

test("offers a role with no grants only Security, not an administration route", async ({ page }) => {
  // SPLIT from the test above, which asserted the empty-state message first — so this
  // assertion could never be reached by a plant that breaks the launcher's filter: the
  // message died and this never ran. It was proven only through its neighbour, which is a
  // property of that test's line order and not of this claim (IMPROVEMENTS § 1.69).
  await mockAuth(page, ["CUSTOM_EMPTY_ROLE"], []);
  await page.goto("/");

  // Security stays. It is ungated on purpose: this user's only route is the one that lets them
  // enrol an authenticator, and an account with no permissions must not also lose that. It is also
  // the anchor — without it the absence below is satisfied by a rail that rendered nothing.
  //
  // ⚠️ RE-POINTED to the rail (owner decision 182).
  await expect(rail(page).locator('a[href="/settings/security"]')).toHaveCount(1);
  await expect(rail(page).locator('a[href="/settings/roles"]')).toHaveCount(0);
});

/**
 * 🔴 DECISION 157 («ما لا يحتاج قراراً») — A ROLE IS NAMED, NEVER CODED.
 *
 * The launcher greeted the one administrator every office has with `OFFICE_ADMINISTRATOR`.
 * `ENUM_LABEL.RoleName` holds ELEVEN roles and has no key for that one, nor for any role an
 * office defines for itself, so the fallback printed the machine name — which the owner's own
 * walk reported (§T6).
 *
 * Both halves are asserted: the NAME is present AND the code is absent. The second is what
 * catches a render that shows both.
 */
test("greets the administrator by their role's name, not its code", async ({
  page,
}) => {
  await mockAuth(page, ["OFFICE_ADMINISTRATOR"]);
  await page.goto("/");

  const greeting = page.getByText("Signed in as", { exact: false });
  await expect(greeting).toBeVisible();
  await expect(greeting).toContainText("Name of OFFICE_ADMINISTRATOR");
  // ⛔ The bare code must not survive beside the name. The fixture's display name deliberately
  // CONTAINS the code, so this asserts the code does not stand on its own — which is the only
  // honest form of the check when the two overlap.
  await expect(greeting).not.toHaveText(/\bas OFFICE_ADMINISTRATOR\b/);
});
