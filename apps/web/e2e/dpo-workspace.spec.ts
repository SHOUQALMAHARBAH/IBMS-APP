import { NO_DISCOVERY_TIME } from "./fixtures/breach-clocks";
import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { permissionsForRoles } from "./fixtures/role-permissions";

const ME_BASE = {
  id: "user-1",
  email: "dpo@ibms.test",
  fullName: "Data Protection Officer",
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
  consentStatus: { activeCount: 3, withdrawnCount: 1, declinedCount: 0 },
  dsrReferral: { referred: 3, waiting: 1, averageMinutes: 150 },
  dsrQueue: [
    {
      id: "dsr-1",
      recordNumber: "2026/14",
      type: "ACCESS",
      status: "IN_PROGRESS",
      slaDueAt: "2026-09-25T00:00:00.000Z",
      daysUntilDue: 18,
      isOverdue: false,
    },
  ],
  incidentRegister: [
    {
      id: "inc-1",
      title: "Phishing attempt",
      severity: "HIGH",
      status: "CONTAINED",
      breachClocks: NO_DISCOVERY_TIME.breachClocks,
    },
  ],
  dpiaRegister: [
    {
      id: "dpia-1",
      subjectDescription: "New biometric fraud-detection feature.",
      outcome: "DPO_REVIEW_REQUIRED",
      dpoReviewDueAt: "2026-09-14T00:00:00.000Z",
    },
  ],
  legalHoldRegister: [
    { id: "lh-1", scope: "Customer XYZ file", nextReviewDueAt: "2027-03-01T00:00:00.000Z", isActive: true },
  ],
  crossBorderTransferRegister: [
    { id: "cbt-1", destinationCountry: "United Kingdom", legalBasis: "standard_contractual_clauses", transferredAt: "2026-09-01T00:00:00.000Z" },
  ],
};

test("names all six registers on its strip, and each one carries its own rows", async ({
  page,
}) => {
  /*
   * 🔴 RENAMED AND WALKED IN MESSAGE 70 §5, AND THE TITLE IS THE POINT. It read «aggregates all
   * six registers on ONE SCREEN» — which was true and was the defect: six stacked `<section>`s,
   * each with its own `<h2>` and its own horizontally-scrolling table, so her note reads «ولازم
   * انزل لتحت عشان اكتشف شو بالشاشة» — I have to scroll down to discover what is on
   * the screen.
   *
   * ⟶ They are a tab strip now, so the SIX NAMES are the first thing on the screen and the claim
   * splits in two: all six are named at once, and each one still carries its rows when opened.
   *
   * ⛔ EACH TAB IS PRESSED BY ITS OWN NAME, never by an index.
   */
  await mockAuth(page, ["DATA_PROTECTION_OFFICER"]);
  await page.route("http://localhost:4000/dpo-workspace/summary", (route) =>
    route.fulfill({ status: 200, json: SUMMARY }),
  );

  await page.goto("/dpo-workspace");
  await expect(page.getByRole("heading", { name: "DPO Workspace" })).toBeVisible();

  // ALL SIX NAMED AT ONCE, which is what answers her «discover what is on the screen».
  for (const name of [
    "Consent status",
    "DSR queue",
    "Incident / breach register",
    "DPIA register (awaiting review)",
    "Legal Hold register (active)",
    "Cross-border transfer register",
  ]) {
    await expect(page.getByRole("tab", { name })).toBeVisible();
  }

  // And each carries its own rows.
  await expect(page.getByText("Active: 3")).toBeVisible();

  await page.getByRole("tab", { name: "DSR queue" }).click();
  await expect(page.getByText("18d")).toBeVisible();

  await page.getByRole("tab", { name: "Incident / breach register" }).click();
  await expect(
    page.getByRole("cell", { name: "Phishing attempt" }),
  ).toBeVisible();

  await page.getByRole("tab", { name: "DPIA register (awaiting review)" }).click();
  await expect(
    page.getByRole("cell", {
      name: "New biometric fraud-detection feature.",
    }),
  ).toBeVisible();

  await page.getByRole("tab", { name: "Legal Hold register (active)" }).click();
  await expect(
    page.getByRole("cell", { name: "Customer XYZ file" }),
  ).toBeVisible();

  await page.getByRole("tab", { name: "Cross-border transfer register" }).click();
  await expect(
    page.getByRole("cell", { name: "United Kingdom" }),
  ).toBeVisible();
});

test("a user without the permission sees a friendly message", async ({ page }) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await page.route("http://localhost:4000/dpo-workspace/summary", (route) =>
    route.fulfill({
      status: 403,
      json: { code: "PERMISSION_IS_NOT_HELD", message: "You do not hold a permission required to perform this action" },
    }),
  );

  await page.goto("/dpo-workspace");
  // The screen's own translated 403 copy, not the API's English message.
  // This page used to pass `err.message` straight through, so the raw
  // server string reached the user in both languages — and this test
  // asserted exactly that. The absence check is what makes it a proof:
  // without it the old behaviour satisfies the new assertion too.
  await expect(
    page.getByText("(dpo-workspace.view)", { exact: false }),
  ).toBeVisible();
  await expect(
    page.getByText("You do not hold a permission required", { exact: false }),
  ).toHaveCount(0);
});

test("dpo-workspace screen has no serious/critical accessibility violations @a11y", async ({ page }) => {
  await mockAuth(page, ["DATA_PROTECTION_OFFICER"]);
  await page.route("http://localhost:4000/dpo-workspace/summary", (route) =>
    route.fulfill({ status: 200, json: SUMMARY }),
  );

  await page.goto("/dpo-workspace");
  await expect(page.getByText("Active: 3")).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter((v) => v.impact === "serious" || v.impact === "critical"),
  ).toEqual([]);
});
