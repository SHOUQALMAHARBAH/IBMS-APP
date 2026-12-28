import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { permissionsForRoles } from "./fixtures/role-permissions";

const ME_BASE = {
  id: "user-1",
  email: "manager@ibms.test",
  fullName: "Branch Manager",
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

const SUMMARY = {
  generatedAt: "2026-09-07T00:00:00.000Z",
  asOf: "2026-09-07T00:00:00.000Z",
  openClaimsCount: 14,
  closedClaimsCount: 52,
  outstandingClaimsValueJod: "37500.000",
  ageing: {
    d0_30: { count: 6, valueJod: "12000.000" },
    d31_60: { count: 4, valueJod: "9500.000" },
    d61_90: { count: 2, valueJod: "8000.000" },
    d90_plus: { count: 2, valueJod: "8000.000" },
  },
  lossRatioByClient: [
    { key: "cus-1", label: "Acme Ltd", periodClaims: "20000.000", periodPremium: "40000.000", ratio: "0.5000", ratioCapped: false, claimCount: 2, policyCount: 1 },
  ],
  lossRatioByLine: [
    { key: "motor", label: "motor", periodClaims: "20000.000", periodPremium: "40000.000", ratio: "0.5000", ratioCapped: false, claimCount: 2, policyCount: 1 },
  ],
  lossRatioByInsurer: [
    { key: "ins-1", label: "National Insurance", periodClaims: "20000.000", periodPremium: "40000.000", ratio: "0.5000", ratioCapped: false, claimCount: 2, policyCount: 1 },
  ],
};

test("renders every metric section with real figures", async ({ page }) => {
  await mockAuth(page, ["BRANCH_DEPARTMENT_MANAGER"]);
  await page.route("http://localhost:4000/dashboards/claims**", (route) =>
    route.fulfill({ status: 200, json: SUMMARY }),
  );

  await page.goto("/dashboards/claims");
  await expect(page.getByRole("heading", { name: "Claims Dashboard" })).toBeVisible();
  /*
   * THE RING, NOT TWO TILES. This asserted `14` and `52` as exact text — the open- and
   * closed-claims TILE values — and owner answer 4 moved that proportion into a `Ring`. `14` now
   * appears only inside the caption and `52` does not render as a figure at all: the closed count
   * survives as part of the denominator, 66.
   *
   * Re-pointed at the ring's own content rather than weakened, and it is the stronger claim. The
   * percentage and the caption TOGETHER are what the component exists to make checkable — a
   * percentage that hides its denominator is a figure nobody can check, which is why `caption` is
   * a required prop — so asserting both is asserting the thing the ring is for.
   */
  const ring = page.locator('[data-testid="claims-open-ring"]');
  await expect(ring).toBeVisible();
  await expect(ring).toContainText("21%");
  await expect(ring).toContainText("14");
  await expect(ring).toContainText("66");
  await expect(page.getByText("JOD 37,500.000")).toBeVisible();
  await expect(page.getByText("National Insurance")).toBeVisible();
  await expect(page.getByRole("button", { name: "Apply filters" })).toBeVisible();
});

/*
 * «مش هذا الشكل الغبي المبني» — her words about a uuid field, item 2.3, and this is the
 * same defect across the seven dashboards and the sales-performance screen.
 *
 * THE BRANCH PICKER HAD NO OBSERVER AT ALL, which is why this test exists rather than a
 * richer assertion inside the test above. `branch` was an `ENTITY_SOURCES` entry with
 * ZERO CONSUMERS: the component shipped, `GET /admin/branches/search` shipped,
 * `BRANCH_SEARCH_CODES` named six dashboard codes plus `insurer-performance.view`, and
 * `picker-route-reachability.mjs` reported `0 stuck` over all eleven screens that type a
 * `branchId` — and not one screen reached for it. Fourteen sites now do, and a new view
 * that nothing asserts is a view that can be dropped without anything failing.
 *
 * It asserts the PAIR rather than either half: the picker resolves a NAME to an id, AND
 * that id is what reaches the request. The first alone would pass against a picker whose
 * choice is thrown away; the second alone would pass against a field still typed by hand.
 */
test("the branch filter is a name search, and the id it resolves reaches the request", async ({
  page,
}) => {
  await mockAuth(page, ["BRANCH_DEPARTMENT_MANAGER"]);
  let lastUrl = "";
  await page.route("http://localhost:4000/dashboards/claims**", (route) => {
    lastUrl = route.request().url();
    return route.fulfill({ status: 200, json: SUMMARY });
  });
  await page.route("http://localhost:4000/admin/branches/search**", (route) =>
    route.fulfill({
      status: 200,
      json: [{ id: "br-7", name: "Amman Main", nameAr: "عمّان الرئيسي", retiredAt: null }],
    }),
  );

  await page.goto("/dashboards/claims");
  await expect(page.getByRole("heading", { name: "Claims Dashboard" })).toBeVisible();

  const branch = page.locator('[data-entity-search-term="branch"]');
  await branch.fill("Amm");
  await expect(page.locator('[data-entity-search-list="branch"]')).toBeVisible();
  await branch.press("Enter");
  await expect(branch).toHaveValue("Amman Main");

  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect.poll(() => lastUrl).toContain("branchId=br-7");
});

test("a user without the permission sees the underlying error message", async ({ page }) => {
  await mockAuth(page, ["PLACEMENT_TECHNICAL_OFFICER"]);
  await page.route("http://localhost:4000/dashboards/claims**", (route) =>
    route.fulfill({
      status: 403,
      json: { code: "PERMISSION_IS_NOT_HELD", message: "You do not hold a permission required to perform this action" },
    }),
  );

  await page.goto("/dashboards/claims");
  await expect(
    page.getByText("(dashboard.claims.view)", { exact: false }),
  ).toBeVisible();
});

test("claims dashboard screen has no serious/critical accessibility violations @a11y", async ({
  page,
}) => {
  await mockAuth(page, ["BRANCH_DEPARTMENT_MANAGER"]);
  await page.route("http://localhost:4000/dashboards/claims**", (route) =>
    route.fulfill({ status: 200, json: SUMMARY }),
  );

  await page.goto("/dashboards/claims");
  await expect(page.getByText("National Insurance")).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter((v) => v.impact === "serious" || v.impact === "critical"),
  ).toEqual([]);
});
