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

const FEEDBACK = [
  {
    id: "fb-1",
    customerId: "11111111-1111-1111-1111-111111111111",
    customerName: "Al-Yarmouk Trading Company",
    context: "post_claim",
    score: 4,
    comments: "The adjuster was responsive throughout.",
    submittedAt: "2026-09-04T09:00:00.000Z",
  },
  {
    id: "fb-2",
    customerId: "11111111-1111-1111-1111-111111111111",
    customerName: "Al-Yarmouk Trading Company",
    context: "post_issuance",
    score: null,
    comments: null,
    submittedAt: "2026-09-05T09:00:00.000Z",
  },
];

async function mockFeedback(page: Page, opts: { status?: number } = {}) {
  await page.route("http://localhost:4000/feedback**", (route) => {
    if (opts.status && opts.status !== 200) {
      return route.fulfill({ status: opts.status, json: { message: "no", ...(opts.status === 403 ? { code: "PERMISSION_IS_NOT_HELD" } : {}) } });
    }
    return route.fulfill({ status: 200, json: FEEDBACK });
  });
}

test("lists feedback with score/comments and the log form", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await mockFeedback(page);

  await page.goto("/feedback");
  await expect(
    page.getByRole("heading", { name: "Customer feedback" }),
  ).toBeVisible();
  await expect(
    page.getByRole("cell", { name: "The adjuster was responsive throughout." }),
  ).toBeVisible();
  await expect(page.getByRole("cell", { name: "After policy issuance" })).toBeVisible();

  /*
   * ⚠️ THE FORM IS BEHIND ITS NAMED CONTROL NOW — message 74 row 9c put this screen on
   * `ListPage`, so the feedback comes first and the create form opens in a side panel (195/2).
   * 🔴 AND THE CLAIM IS STRONGER FOR IT: the assertion used to prove the fields were on screen
   * beside the list, which is the very shape the template removes; it now proves the named
   * control OPENS them, which is what a reader actually does.
   */
  await expect(page.getByLabel("Context")).toBeHidden();
  await page.locator("[data-new-feedback]").click();
  await expect(page.getByLabel("Context")).toBeVisible();
  await expect(page.getByLabel("Score")).toBeVisible();
  /*
   * ⚠️ SCOPED TO THE PANEL. «Log feedback» names the act, so it is on BOTH the control that
   * opens the panel and the submit inside it — which is correct on screen (the header button
   * STARTS the act, the submit COMMITS it) and a strict-mode violation for a page-wide query.
   */
  await expect(
    page.locator("[data-panel], form").getByRole("button", { name: "Log feedback" }),
  ).toBeVisible();
});

test("a user without the permission sees a friendly message", async ({
  page,
}) => {
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await mockFeedback(page, { status: 403 });

  await page.goto("/feedback");
  await expect(
    page.getByText("(feedback.log)", { exact: false }),
  ).toBeVisible();
});

test("feedback screen has no serious/critical accessibility violations @a11y", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await mockFeedback(page);

  await page.goto("/feedback");
  await expect(
    page.getByRole("cell", { name: "The adjuster was responsive throughout." }),
  ).toBeVisible();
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
  await mockFeedback(page);

  await page.goto("/feedback");

  const main = page.locator("main");
  await expect(main).toContainText("Al-Yarmouk Trading Company");
  await expect(main).not.toContainText("11111111");
});
