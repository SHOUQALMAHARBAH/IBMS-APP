import { expect, test, type Page } from "@playwright/test";
import { expectNone } from "./support/anchored";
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

const REQUESTS = [
  {
    id: "sr-1",
    customerId: "11111111-1111-1111-1111-111111111111",
    customerName: "Al-Yarmouk Trading Company",
    policyId: null,
    requestType: "certificate",
    detail: "Certificate of insurance for the landlord",
    status: "in_progress",
    isClosed: false,
    raisedByUserId: "u-sales",
    assignedToUserId: "u-mgr",
    fulfilledByUserId: null,
    outcomeNote: null,
    sla: {
      timerId: "sla-1",
      dueAt: "2026-09-10T00:00:00.000Z",
      escalatedAt: null,
      escalatedTo: "BRANCH_DEPARTMENT_MANAGER",
      resolvedAt: null,
      breached: true,
    },
    createdAt: "2026-09-03T09:00:00.000Z",
    closedAt: null,
  },
];

async function mockRequests(page: Page, opts: { status?: number } = {}) {
  await page.route("http://localhost:4000/service-requests**", (route) => {
    if (opts.status && opts.status !== 200) {
      return route.fulfill({ status: opts.status, json: { message: "no", ...(opts.status === 403 ? { code: "PERMISSION_IS_NOT_HELD" } : {}) } });
    }
    return route.fulfill({ status: 200, json: REQUESTS });
  });
}

test("lists service requests with their SLA state and the log form", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await mockRequests(page);

  await page.goto("/service-requests");
  await expect(
    page.getByRole("heading", { name: "Customer requests" }),
  ).toBeVisible();
  await expect(
    page.getByRole("cell", { name: "Certificate of insurance for the landlord" }),
  ).toBeVisible();
  await expect(page.getByText("BREACHED", { exact: false })).toBeVisible();
  /* The row's own act is still on the row. */
  await expect(page.getByRole("button", { name: "Fulfil" })).toBeVisible();

  /*
   * 🔴 THE LOG FORM IS NOT ON SCREEN AT LOAD SINCE MESSAGE 70 §5 — it was three controls in
   * their own `maxWidth: 30rem` grid ABOVE the queue, so an officer opening the screen to WORK the
   * requests met the form for logging one. ⟶ The queue comes first (195/2) and the named control
   * brings the form.
   *
   * ⚠️ Asserted as a PAIR — absent, then present — because either half alone is satisfied by a
   * screen with no log form at all. Anchored on a worded cell from the same render.
   */
  await expectNone(
    page.getByLabel("Request type"),
    page.getByRole("cell", {
      name: "Certificate of insurance for the landlord",
    }),
  );
  await expect(
    page.getByRole("button", { name: "Log request" }),
  ).toBeVisible();

  await page.getByTestId("sr-new").click();
  await expect(page.getByLabel("Request type")).toBeVisible();
});

test("a user without the permission sees a friendly message", async ({
  page,
}) => {
  await mockAuth(page, ["CLAIMS_OFFICER"]);
  await mockRequests(page, { status: 403 });

  await page.goto("/service-requests");
  await expect(
    page.getByText("(service-request.manage)", { exact: false }),
  ).toBeVisible();
});

test("customer-requests screen has no serious/critical accessibility violations @a11y", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await mockRequests(page);

  await page.goto("/service-requests");
  await expect(
    page.getByRole("cell", { name: "Certificate of insurance for the landlord" }),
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
  await mockAuth(page, ["CLAIMS_OFFICER"]);
  await mockRequests(page);

  await page.goto("/service-requests");

  const main = page.locator("main");
  await expect(main).toContainText("Al-Yarmouk Trading Company");
  await expect(main).not.toContainText("11111111");
});
