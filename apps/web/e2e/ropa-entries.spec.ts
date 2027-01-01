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
  await page.route("http://localhost:4000/admin/departments", (route) =>
    route.fulfill({
      status: 200,
      json: [{ id: "dep-1", name: "Production", nameAr: null }],
    }),
  );
  await page.route("**/auth/refresh", (route) =>
    route.fulfill({ status: 200, json: { accessToken: "fake-access-token" } }),
  );
  await page.route("**/auth/me", (route) =>
    route.fulfill({ status: 200, json: { ...ME_BASE, roles, permissions: permissionsForRoles(roles) } }),
  );
}

const ENTRIES = [
  {
    id: "ropa-1",
    serial: 1,
    ownerDepartment: { id: "dep-1", name: "Production", nameAr: null },
    subjectCategories: ["Customers"],
    legalBasis: "LEGAL_OBLIGATION",
    crossBorderTransfer: false,
    securityControls: "Encrypted storage",
    lastReviewedOn: "2026-09-07",
    lastReviewedByName: "Data Protection Officer",
    reviewDue: false,
    processingActivity: "KYC identity verification",
    categoriesOfData: ["national_id", "contact_details"],
    purpose: "Regulatory KYC compliance",
    recipients: ["Internal Compliance team"],
    retentionPeriodMonths: 120,
    updatedAt: "2026-09-07T00:00:00.000Z",
    createdAt: "2026-09-01T00:00:00.000Z",
  },
];

test("lists RoPA entries with the create form and export button", async ({ page }) => {
  await mockAuth(page, ["DATA_PROTECTION_OFFICER"]);
  await page.route("http://localhost:4000/ropa-entries", (route) =>
    route.fulfill({ status: 200, json: ENTRIES }),
  );

  await page.goto("/ropa-entries");
  await expect(page.getByRole("heading", { name: "Records of Processing Activities" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "KYC identity verification" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add entry" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Download the register (Excel)" })).toBeVisible();
});

test("a user without the permission sees the translated 403 message", async ({ page }) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await page.route("http://localhost:4000/ropa-entries", (route) =>
    route.fulfill({
      status: 403,
      json: { code: "PERMISSION_IS_NOT_HELD", message: "You do not hold a permission required to perform this action" },
    }),
  );

  await page.goto("/ropa-entries");
  // The screen's own translated 403 copy, not the API's English message.
  // This page used to pass `err.message` straight through, so the raw
  // server string reached the user in both languages — and this test
  // asserted exactly that. The absence check is what makes it a proof:
  // without it the old behaviour satisfies the new assertion too.
  await expect(
    page.getByText("(ropa.manage)", { exact: false }),
  ).toBeVisible();
  await expect(
    page.getByText("You do not hold a permission required", { exact: false }),
  ).toHaveCount(0);
});

test("ropa-entries screen has no serious/critical accessibility violations @a11y", async ({ page }) => {
  await mockAuth(page, ["DATA_PROTECTION_OFFICER"]);
  await page.route("http://localhost:4000/ropa-entries", (route) =>
    route.fulfill({ status: 200, json: ENTRIES }),
  );

  await page.goto("/ropa-entries");
  await expect(page.getByRole("button", { name: "Add entry" })).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter((v) => v.impact === "serious" || v.impact === "critical"),
  ).toEqual([]);
});

/*
 * MODULE 11 item 14 — the entry is corrected where it is read. The route existed and no screen
 * called it. The mock keeps what it is sent, so «saved» is read back after leaving.
 */
test("an entry is corrected in the panel, and the correction is there after leaving", async ({
  page,
}) => {
  await mockAuth(page, ["DATA_PROTECTION_OFFICER"]);
  let entry: Record<string, unknown> = { ...ENTRIES[0] };
  const sent: unknown[] = [];
  await page.route("http://localhost:4000/ropa-entries", (route) =>
    route.fulfill({ status: 200, json: [entry] }),
  );
  await page.route("http://localhost:4000/ropa-entries/ropa-1", (route) => {
    const body = route.request().postDataJSON() as Record<string, unknown>;
    sent.push(body);
    entry = { ...entry, ...body };
    return route.fulfill({ status: 200, json: entry });
  });

  await page.goto("/ropa-entries");
  await page.locator('[data-edit-ropa-entry="ropa-1"]').click();
  await expect(page.locator('input[name="processingActivity"]')).toHaveValue(
    "KYC identity verification",
  );
  await expect(page.locator('input[name="retentionPeriodMonths"]')).toHaveValue("120");
  // The Arabic comma separates two recipients, as the Latin one does.
  await page
    .locator('input[name="recipients"]')
    .fill("Internal Compliance team، External auditor");
  await page.locator('input[name="retentionPeriodMonths"]').fill("");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.locator('input[name="recipients"]')).toBeHidden();
  // An emptied box is sent as «not known», and a list nobody touched goes back as it was.
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({
    categoriesOfData: ["national_id", "contact_details"],
    recipients: ["Internal Compliance team", "External auditor"],
    retentionPeriodMonths: null,
  });

  await page.goto("/dpo-workspace");
  await page.goto("/ropa-entries");
  await expect(
    page.getByRole("cell", { name: "Internal Compliance team، External auditor" }),
  ).toBeVisible();
  // A new entry opens empty after an edit, not with the last one's words.
  await page.getByRole("button", { name: "Add entry" }).click();
  await expect(page.locator('input[name="processingActivity"]')).toHaveValue("");
});

test("a correction that was refused says so in the panel and keeps what was typed", async ({
  page,
}) => {
  await mockAuth(page, ["DATA_PROTECTION_OFFICER"]);
  await page.route("http://localhost:4000/ropa-entries", (route) =>
    route.fulfill({ status: 200, json: ENTRIES }),
  );
  await page.route("http://localhost:4000/ropa-entries/ropa-1", (route) =>
    route.fulfill({ status: 500, json: { statusCode: 500 } }),
  );
  await page.goto("/ropa-entries");
  await page.locator('[data-edit-ropa-entry="ropa-1"]').click();
  await page.locator('input[name="purpose"]').fill("A better purpose");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(
    page.getByText("Something went wrong — try again."),
  ).toBeVisible();
  await expect(page.locator('input[name="purpose"]')).toHaveValue("A better purpose");
});
