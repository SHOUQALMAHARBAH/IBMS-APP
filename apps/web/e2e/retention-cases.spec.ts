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

const RETENTION_CASES = [
  {
    id: "rc-1",
    customerId: "11111111-1111-1111-1111-111111111111",
    customerName: "Al-Yarmouk Trading Company",
    reason: "lapse_risk",
    status: "open",
    isClosed: false,
    createdAt: "2026-09-04T09:00:00.000Z",
    closedAt: null,
  },
  {
    id: "rc-2",
    customerId: "11111111-1111-1111-1111-111111111111",
    customerName: "Al-Yarmouk Trading Company",
    reason: "renewal_inactivity",
    status: "closed",
    isClosed: true,
    createdAt: "2026-08-01T09:00:00.000Z",
    closedAt: "2026-08-15T09:00:00.000Z",
  },
];

async function mockRetentionCases(page: Page, opts: { status?: number } = {}) {
  await page.route("http://localhost:4000/retention-cases**", (route) => {
    if (opts.status && opts.status !== 200) {
      return route.fulfill({ status: opts.status, json: { message: "no", ...(opts.status === 403 ? { code: "PERMISSION_IS_NOT_HELD" } : {}) } });
    }
    return route.fulfill({ status: 200, json: RETENTION_CASES });
  });
}

test("lists retention cases with reason/status and the open form", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await mockRetentionCases(page);

  await page.goto("/retention-cases");
  await expect(
    page.getByRole("heading", { name: "Customer retention" }),
  ).toBeVisible();
  await expect(page.getByRole("cell", { name: "Lapse risk" })).toBeVisible();
  await expect(
    page.getByRole("cell", { name: "Renewal inactivity" }),
  ).toBeVisible();
  // the open case shows a Close action, the closed one does not
  await expect(page.getByRole("button", { name: "Close" })).toHaveCount(1);
  /*
   * ⚠️ THE SWEEP IS ON THE LIST'S OWN CONTROL LINE AND THE FORM IS BEHIND ITS NAMED CONTROL —
   * message 74 row 9c put this screen on `ListPage`: the register comes first, the create form
   * opens in a panel (195/2), and the sweep is an act over the list rather than a second create.
   */
  await expect(
    page.getByRole("button", { name: "Run detection sweep now" }),
  ).toBeVisible();
  await expect(page.getByLabel("Reason")).toBeHidden();
  await page.locator("[data-new-retention-case]").click();
  await expect(page.getByLabel("Reason")).toBeVisible();
  await expect(
    page
      .locator("[data-panel], form")
      .getByRole("button", { name: "Open retention case" }),
  ).toBeVisible();
});

test("a user without the permission sees a friendly message", async ({
  page,
}) => {
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await mockRetentionCases(page, { status: 403 });

  await page.goto("/retention-cases");
  await expect(
    page.getByText("(retention-case.manage)", { exact: false }),
  ).toBeVisible();
});

test("retention screen has no serious/critical accessibility violations @a11y", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await mockRetentionCases(page);

  await page.goto("/retention-cases");
  // The LABEL, not the raw enum token. This assertion still read "lapse_risk"
  // after the bilingual pass relabelled it — the non-@a11y test above was
  // corrected and this copy was not, and `npm run e2e` is
  // `--grep-invert @a11y`, so nothing ran it until the a11y suite did.
  await expect(page.getByRole("cell", { name: "Lapse risk" })).toBeVisible();
  await expect(
    page.getByRole("cell", { name: "lapse_risk", exact: true }),
  ).toHaveCount(0);
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    ),
  ).toEqual([]);
});

test("RULE 2 — the Customer column names the customer, and never shows the id", async ({
  page,
}) => {
  /*
   * MEASURED BEFORE THIS WAS WRITTEN: with the screen changed and the build forced, every existing
   * test in this file still passed — nothing was looking at the Customer column, so the column
   * rendering eight characters of a uuid had no observer at all and neither would the fix.
   *
   * ASSERTED AS A PAIR. The name alone passes against a screen that renders BOTH, and the absence
   * alone passes against a screen that renders NEITHER — which is what an empty cell looks like.
   */
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await mockRetentionCases(page);

  await page.goto("/retention-cases");

  const main = page.locator("main");
  await expect(main).toContainText("Al-Yarmouk Trading Company");
  await expect(main).not.toContainText("11111111");
});
