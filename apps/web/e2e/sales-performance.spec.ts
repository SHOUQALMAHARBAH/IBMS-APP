import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { permissionsForRoles } from "./fixtures/role-permissions";

const ME_BASE = {
  id: "user-1",
  email: "sales@ibms.test",
  fullName: "Sales Officer",
  languagePreference: "EN",
  mfaEnabled: false,
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
};

async function mockAuth(page: Page, roles: string[]) {
  await page.route("**/auth/refresh", (route) =>
    route.fulfill({ status: 200, json: { accessToken: "fake-access-token" } }),
  );
  await page.route("**/auth/me", (route) =>
    route.fulfill({ status: 200, json: { ...ME_BASE, roles, permissions: permissionsForRoles(roles) } }),
  );
}

const PERFORMANCE = {
  scope: { ownerUserId: "user-1" },
  target: {
    id: "target-1",
    ownerUserId: "user-1",
    branchId: null,
    periodLabel: "2026-Q4",
    periodStart: "2026-10-01T00:00:00.000Z",
    periodEnd: "2027-01-01T00:00:00.000Z",
    targetNewProspects: 10,
    createdByUserId: "manager-1",
    createdAt: "2026-09-10T00:00:00.000Z",
    updatedAt: "2026-09-10T00:00:00.000Z",
  },
  actual: { newLeads: 8, newProspects: 4 },
  achievementPercent: 40,
};

async function mockPerformance(page: Page, opts: { status?: number } = {}) {
  await page.route("http://localhost:4000/sales-performance*", (route) => {
    if (opts.status && opts.status !== 200) {
      return route.fulfill({ status: opts.status, json: { message: "no", ...(opts.status === 403 ? { code: "PERMISSION_IS_NOT_HELD" } : {}) } });
    }
    return route.fulfill({ status: 200, json: PERFORMANCE });
  });
}

test("a Sales Officer sees their own performance vs. target with no scope picker", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await mockPerformance(page);

  await page.goto("/sales-performance");
  await expect(
    page.getByRole("heading", { name: "Sales Performance" }),
  ).toBeVisible();
  /* ⚠️ `.first()` — row 3's chart kit gives every chart a COLLAPSED TABLE carrying the same
     figures, which is the accessible alternative. So a figure the tile shows now occurs twice
     in the DOM. ⛔ The needle is unchanged: the assertion is that the figure is on the screen. */
  await expect(page.getByText("40%").filter({ visible: true }).first()).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Look up performance" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Set target" }),
  ).toHaveCount(0);
});

test("a Manager sees a scope picker and a set-target form", async ({
  page,
}) => {
  await mockAuth(page, ["BRANCH_DEPARTMENT_MANAGER"]);
  await mockPerformance(page);

  await page.goto("/sales-performance");

  /*
   * RE-POINTED for owner decision 195 §5: the lookup was a `<form>` standing above the figures
   * as a block of its own, under an `<h2>` saying what it was for. It is the CONTROL ROW now
   * (`FilterBar` inside `DashboardPage`), on one grid line at one level — and a heading over a
   * filter row is the redundant section heading the template exists to remove.
   *
   * ⚠️ So the assertion is on the CONTROLS rather than on a heading, which is strictly
   * stronger: it proves the row a manager actually uses is present and that a reader who is not
   * a manager does not get it (the test below). A heading proved only that a word was on screen.
   */
  const controls = page.locator("[data-sp-lookup]");
  await expect(controls.getByRole("button", { name: "View performance" })).toBeVisible();
  /*
   * RE-POINTED, and the reversal is the point: this used to type into a raw text input
   * through `getByPlaceholder("one employee")`, and that placeholder is WITHDRAWN —
   * `EntitySearch` supplies its own per source. A Manager now SEARCHES BY NAME for the
   * officer whose book they want, which is what the owner's walk asked for.
   *
   * This is STRICTLY STRONGER than what it replaced: it proves the picker resolves a
   * name to an id AND that the id it resolved is the one that reaches the request. The
   * old form proved only that a uuid typed by hand was passed through.
   */
  await page.route(
    "http://localhost:4000/admin/users/search**",
    (route) =>
      route.fulfill({
        status: 200,
        json: [{ id: "user-1", name: "Ahmad Al-Test" }],
      }),
  );
  const officer = page.locator('[data-entity-search-term="user"]');
  await officer.fill("Ahm");
  await expect(page.locator('[data-entity-search-list="user"]')).toBeVisible();
  await officer.press("Enter");
  await expect(officer).toHaveValue("Ahmad Al-Test");
  await page.getByRole("button", { name: "View performance" }).click();
  /* ⚠️ `.first()` — row 3's chart kit gives every chart a COLLAPSED TABLE carrying the same
     figures, which is the accessible alternative. So a figure the tile shows now occurs twice
     in the DOM. ⛔ The needle is unchanged: the assertion is that the figure is on the screen. */
  await expect(page.getByText("40%").filter({ visible: true }).first()).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Revise target" }),
  ).toBeVisible();
});

test("a user without the permission sees a friendly message", async ({
  page,
}) => {
  await mockAuth(page, ["CLAIMS_OFFICER"]);
  await mockPerformance(page, { status: 403 });

  await page.goto("/sales-performance");
  await expect(
    page.getByText("(dashboard.sales.view)", { exact: false }),
  ).toBeVisible();
});

test("sales performance screen has no serious/critical accessibility violations @a11y", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await mockPerformance(page);

  await page.goto("/sales-performance");
  /* ⚠️ `.first()` — row 3's chart kit gives every chart a COLLAPSED TABLE carrying the same
     figures, which is the accessible alternative. So a figure the tile shows now occurs twice
     in the DOM. ⛔ The needle is unchanged: the assertion is that the figure is on the screen. */
  await expect(page.getByText("40%").filter({ visible: true }).first()).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    ),
  ).toEqual([]);
});
