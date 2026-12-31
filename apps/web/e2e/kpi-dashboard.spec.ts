import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { permissionsForRoles } from "./fixtures/role-permissions";
import { expectAbsentWithin } from "./support/anchored";
import { expectNoCardCutsItsText } from "./support/nothing-cut";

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
  generatedAt: "2026-09-17T10:00:00.000Z",
  sales: {
    totalCustomers: 128,
    leadsByStatus: { NEW: 4, QUALIFIED: 2 },
    prospectsByStatus: { qualifying: 3 },
    opportunitiesByStatus: { PLACEMENT: 1 },
  },
  policy: {
    policiesByStatus: { ACTIVE: 10, ISSUED: 2 },
    totalIssuedPremiumJod: "125000.000",
  },
  claims: { claimsByStatus: { NOTIFIED: 1, CLOSED: 5 } },
  finance: {
    outstandingInvoicedJod: "3400.500",
    invoicesByStatus: { INVOICED: 2, REMITTED: 8 },
    commissionThisMonthJod: "875.250",
  },
  customerService: {
    complaintsByStatus: { LOGGED: 1 },
    openServiceRequests: 3,
  },
  complianceRisk: {
    openRiskRegisterItems: 2,
    openIncidents: 0,
    openInternalAuditFindings: 1,
  },
};

async function mockSummary(page: Page, opts: { status?: number } = {}) {
  await page.route("http://localhost:4000/kpi-dashboard", (route) => {
    if (opts.status && opts.status !== 200) {
      return route.fulfill({ status: opts.status, json: { message: "no", ...(opts.status === 403 ? { code: "PERMISSION_IS_NOT_HELD" } : {}) } });
    }
    return route.fulfill({ status: 200, json: SUMMARY });
  });
}

test("renders the cross-module summary with per-domain stats and status tables", async ({
  page,
}) => {
  await mockAuth(page, ["BRANCH_DEPARTMENT_MANAGER"]);
  await mockSummary(page);

  await page.goto("/kpi-dashboard");
  await expect(
    page.getByRole("heading", { name: "General KPI Dashboard" }),
  ).toBeVisible();
  await expect(page.getByText("128")).toBeVisible();
  /*
   * 🔴 WAS `getByText("125000.000")` — the raw decimal string. Message 49 §3 item 1 put the
   * three money tiles on this screen through `formatMoney`, so it reads «JOD 125,000.000»
   * and the old substring cannot survive the grouping comma. ⚠️ The ABSENCE of the raw
   * form is asserted too: a presence check alone passes against a screen printing both.
   */
  await expect(page.getByText("JOD 125,000.000")).toBeVisible();
  await expect(page.getByText("JOD 3,400.500")).toBeVisible();
  await expect(page.getByText("JOD 875.250")).toBeVisible();
  await expectAbsentWithin(page.getByRole("main"), (s) =>
    s.getByText("125000.000", { exact: false }),
  );
  // ⛔ And the COUNTS beside them stay unformatted — 128 customers is a number of people,
  // and `formatMoney` would stamp «JOD» on it.
  await expectAbsentWithin(page.getByRole("main"), (s) =>
    s.getByText("JOD 128", { exact: false }),
  );
  await expect(page.getByRole("cell", { name: "NEW" })).toBeVisible();

  /*
   * ALL SIX DOMAIN HEADINGS SURVIVED THE RESTRUCTURE, ASSERTED BY NAME — owner decision 195 §5.
   *
   * This screen is the one her walk is harshest about («شكلها عرة و بيخزي … كل وحدة تصميم ومش ع
   * قريد واحد») and it was six stacked `<section>`s. They are cards on one grid inside
   * `DashboardPage` now, in three rows of differing widths.
   *
   * ⚠️ WIDENED FROM TWO HEADINGS TO SIX BECAUSE THE OLD PAIR CAUGHT A REAL MISTAKE OF MINE: my
   * first restructure put the four open-work counts in one unheaded grid, which dropped
   * «Compliance & Risk» from the screen altogether, and this file's existing assertion named it.
   * A layout change is exactly where a section goes missing quietly, so the other four are
   * pinned too rather than left to the next attempt.
   */
  for (const domain of [
    "Sales",
    "Policy",
    "Claims",
    "Finance",
    "Customer Service",
    "Compliance & Risk",
  ]) {
    await expect(page.getByRole("heading", { name: domain, exact: true })).toBeVisible();
  }
});

test("a user without the permission sees a friendly message", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await mockSummary(page, { status: 403 });

  await page.goto("/kpi-dashboard");
  await expect(
    page.getByText("(kpi-dashboard.view)", { exact: false }),
  ).toBeVisible();
});

test("kpi dashboard screen has no serious/critical accessibility violations @a11y", async ({
  page,
}) => {
  await mockAuth(page, ["EXECUTIVE_MANAGEMENT"]);
  await mockSummary(page);

  await page.goto("/kpi-dashboard");
  await expect(page.getByText("128")).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    ),
  ).toEqual([]);
});

test("at 390 every figure is read whole: the cards stand one under the other", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockAuth(page, ["EXECUTIVE_MANAGEMENT"]);
  await mockSummary(page);

  await page.goto("/kpi-dashboard");
  await expectNoCardCutsItsText(page);
});

test("at 1440 a book of a hundred millions is read whole in its tile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockAuth(page, ["EXECUTIVE_MANAGEMENT"]);
  await page.route("http://localhost:4000/kpi-dashboard", (route) =>
    route.fulfill({
      status: 200,
      json: {
        ...SUMMARY,
        policy: { ...SUMMARY.policy, totalIssuedPremiumJod: "123456789.000" },
        finance: {
          ...SUMMARY.finance,
          outstandingInvoicedJod: "123456789.000",
          commissionThisMonthJod: "123456789.000",
        },
      },
    }),
  );

  await page.goto("/kpi-dashboard");
  // The first figure counts up; the test reads it once it stands.
  await expect(page.getByText("JOD 123,456,789.000")).toHaveCount(3);
  await expectNoCardCutsItsText(page);
});
