import { expect, test, type Page } from "@playwright/test";
import { expectNone } from "./support/anchored";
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
  generatedAt: "2026-09-13T06:00:00.000Z",
  byLine: [
    { key: "property", policyCount: 5, totalIssuedPremiumJod: "50000.000" },
    { key: "motor", policyCount: 3, totalIssuedPremiumJod: "9000.000" },
  ],
  byInsurer: [
    { key: "Jordan Insurance Co", policyCount: 6, totalIssuedPremiumJod: "45000.000" },
  ],
  byClientSegment: [
    { key: "CORPORATE", policyCount: 6, totalIssuedPremiumJod: "52000.000" },
    { key: "INDIVIDUAL", policyCount: 2, totalIssuedPremiumJod: "7000.000" },
  ],
  byGeography: [
    { key: "Amman Branch", policyCount: 8, totalIssuedPremiumJod: "59000.000" },
  ],
};

async function mockSummary(page: Page, opts: { status?: number } = {}) {
  await page.route("http://localhost:4000/portfolio-analysis", (route) => {
    if (opts.status && opts.status !== 200) {
      return route.fulfill({ status: opts.status, json: { message: "no" } });
    }
    return route.fulfill({ status: 200, json: SUMMARY });
  });
}

test("renders all four breakdowns", async ({ page }) => {
  await mockAuth(page, ["BRANCH_DEPARTMENT_MANAGER"]);
  await mockSummary(page);

  await page.goto("/portfolio-analysis");
  await expect(
    page.getByRole("heading", { name: "Portfolio Analysis" }),
  ).toBeVisible();
  await expect(page.getByRole("cell", { name: "property" })).toBeVisible();
  await expect(
    page.getByRole("cell", { name: "Jordan Insurance Co" }),
  ).toBeVisible();

  /*
   * ALL FOUR PARTITIONS SURVIVED THE RESTRUCTURE, ASSERTED BY NAME (owner decision 195 §5).
   *
   * The screen was four full-width tables stacked in `<section>`s — «بدي اضل
   * انزززززززززل لتحت» — and it is a 2×2 of `Card`s inside `DashboardPage` now. A layout
   * change is exactly where a section goes missing quietly, and each heading is what tells a
   * reader which partition they are looking at: four tables of identical columns with three
   * headings would be worse than the stack it replaced.
   */
  for (const partition of [
    "By line",
    "By insurer",
    "By client segment",
    "By geography (branch)",
  ]) {
    await expect(page.getByRole("heading", { name: partition, exact: true })).toBeVisible();
  }

  /*
   * 🔴 THIS ASSERTED THE DEFECT, AND IT WENT ON PASSING AFTER THE FIX — WHICH IS THE WORSE HALF.
   *
   * It required the cell named «CORPORATE» to be VISIBLE: the raw enum token the owner's walk
   * reports («و بتطلع في عمود المفتاح انجليزي»). The screen words it «Corporate» / «شركة» now, and
   * this assertion STILL PASSED — because `getByRole`'s name match is case-INSENSITIVE and a
   * substring, so «Corporate» satisfies a query for «CORPORATE». The recorded `exact: true` trap,
   * and it is why a fix can land under a green test that claims to be about the thing fixed.
   *
   * ⟶ The worded label is pinned with `exact`, and the token asserted ABSENT — which is the only
   *   pair of assertions that can tell the two states apart.
   */
  const wordedSegment = page.getByRole("cell", { name: "Corporate", exact: true });
  await expect(wordedSegment).toBeVisible();
  // `expectNone` with the worded cell as the anchor — see `information-assets.spec.ts` for why a
  // bare `toHaveCount(0)` is satisfied by a blank page. `check:absence` refused the bare form.
  await expectNone(page.getByText("CORPORATE", { exact: true }), wordedSegment);
  await expect(page.getByRole("cell", { name: "Amman Branch" })).toBeVisible();
});

test("a user without the permission sees a friendly message", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await mockSummary(page, { status: 403 });

  await page.goto("/portfolio-analysis");
  await expect(
    page.getByText("(portfolio-analysis.view)", { exact: false }),
  ).toBeVisible();
});

test("portfolio analysis screen has no serious/critical accessibility violations @a11y", async ({
  page,
}) => {
  await mockAuth(page, ["EXECUTIVE_MANAGEMENT"]);
  await mockSummary(page);

  await page.goto("/portfolio-analysis");
  await expect(page.getByRole("cell", { name: "property" })).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    ),
  ).toEqual([]);
});
