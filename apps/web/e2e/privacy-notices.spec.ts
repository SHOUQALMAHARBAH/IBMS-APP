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

const NOTICES = [
  {
    id: "pn-1",
    touchpoint: "onboarding_kyc",
    versionNumber: 1,
    textAr: "نص عربي",
    textEn: "We collect your data to perform KYC checks.",
    legallyReviewedAt: null,
    publishedAt: "2026-09-07T00:00:00.000Z",
  },
];

test("lists privacy notices with the publish form and legal-review action", async ({ page }) => {
  await mockAuth(page, ["DATA_PROTECTION_OFFICER"]);
  await page.route("http://localhost:4000/privacy-notices**", (route) =>
    route.fulfill({ status: 200, json: NOTICES }),
  );

  await page.goto("/privacy-notices");
  await expect(page.getByRole("heading", { name: "Notices" })).toBeVisible();
  /*
   * 🔴 CLOSURE B ITEM 13 (decision 191) — THIS ASSERTION WAS PINNING THE DEFECT.
   *
   * It read `cell { name: "onboarding_kyc" }` and required the STORED TOKEN to be visible, so the
   * raw-code render was not merely unnoticed: it was held in place by a passing test. Third time
   * this class has appeared in two messages, after items 9/28's `cell { name: "CORPORATE" }` and
   * item 19's false empty-state sentence.
   *
   * ⚠️ AND `exact: true` IS LOAD-BEARING ON THE ABSENCE. A role-name match is case-INSENSITIVE
   * and SUBSTRING, so a bare `{ name: "onboarding_kyc" }` absence would also have to not-match
   * «Onboarding / KYC» — and it does not, which is luck rather than design. The exact flag makes
   * the absence about the token and nothing else.
   */
  await expect(
    page.getByRole("cell", { name: "Onboarding / KYC" }),
  ).toBeVisible();
  await expect(
    page.getByRole("cell", { name: "onboarding_kyc", exact: true }),
  ).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Publish new version" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Record legal review" })).toBeVisible();
});

test("a user without the permission sees the translated 403 message", async ({ page }) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await page.route("http://localhost:4000/privacy-notices**", (route) =>
    route.fulfill({
      status: 403,
      json: { message: "You do not hold a permission required to perform this action" },
    }),
  );

  await page.goto("/privacy-notices");
  // The screen's own translated 403 copy, not the API's English message.
  // This page used to pass `err.message` straight through, so the raw
  // server string reached the user in both languages — and this test
  // asserted exactly that. The absence check is what makes it a proof:
  // without it the old behaviour satisfies the new assertion too.
  await expect(
    page.getByText("(privacy-notice.read)", { exact: false }),
  ).toBeVisible();
  await expect(
    page.getByText("You do not hold a permission required", { exact: false }),
  ).toHaveCount(0);
});

test("privacy-notices screen has no serious/critical accessibility violations @a11y", async ({
  page,
}) => {
  await mockAuth(page, ["DATA_PROTECTION_OFFICER"]);
  await page.route("http://localhost:4000/privacy-notices**", (route) =>
    route.fulfill({ status: 200, json: NOTICES }),
  );

  await page.goto("/privacy-notices");
  await expect(page.getByRole("button", { name: "Publish new version" })).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter((v) => v.impact === "serious" || v.impact === "critical"),
  ).toEqual([]);
});
