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

/**
 * ⚠️ `language` IS A PARAMETER BECAUSE `/auth/me` IS WHAT DECIDES THE LANGUAGE, NOT `localStorage`.
 *
 * The Arabic test below first set `ibms.languagePreference` in an init script and the screen still
 * rendered English — because `ME_BASE.languagePreference` comes back from this mock and wins. ⟶ The
 * language has to be set HERE, which is the same thing `rail-collapse.spec.ts` does.
 */
async function mockAuth(page: Page, roles: string[], language: "AR" | "EN" = "EN") {
  await page.route("**/auth/refresh", (route) =>
    route.fulfill({ status: 200, json: { accessToken: "fake-access-token" } }),
  );
  await page.route("**/auth/me", (route) =>
    route.fulfill({
      status: 200,
      json: {
        ...ME_BASE,
        roles,
        permissions: permissionsForRoles(roles),
        languagePreference: language,
      },
    }),
  );
}

const VENDOR = {
  id: "vendor-1",
  name: "Acme Office Supplies",
  vendorType: "other",
  riskTier: null,
  annualReviewDueAt: null,
  terminationDataReturnConfirmedAt: null,
  accessRevokedAt: null,
  createdAt: "2026-09-18T09:00:00.000Z",
};

test("renders the vendor list with the create form", async ({ page }) => {
  await mockAuth(page, ["BRANCH_DEPARTMENT_MANAGER"]);
  await page.route("http://localhost:4000/vendors", (route) =>
    route.fulfill({ status: 200, json: [VENDOR] }),
  );

  await page.goto("/vendors");
  await expect(page.getByRole("heading", { name: "Vendors" })).toBeVisible();
  const nameCell = page.getByRole("cell", { name: "Acme Office Supplies" });
  await expect(nameCell).toBeVisible();

  /*
   * 🔴 THE CREATE FORM IS BEHIND A NAMED BUTTON NOW — owner decision 195 ruling 2. This asserted
   * the create heading was VISIBLE ON LOAD, which is the defect her walk reports. The old
   * expectation is kept, INVERTED, so this is a test of the change rather than a test rewritten
   * to agree with it.
   */
  const createHeading = page.getByRole("heading", { name: "Record a new vendor" });
  await expect(createHeading).toHaveCount(0);
  await page.getByRole("button", { name: "Record a new vendor" }).click();
  await expect(createHeading).toBeVisible();

  /*
   * ⚠️ THE TYPE COLUMN RENDERED THE STORED ENUM «other» AT A READER. It is a word now, and the raw
   * token is asserted absent — `expectNone` anchored on the name cell from the same render,
   * because a bare `toHaveCount(0)` is satisfied by a blank page.
   */
  await expect(page.getByRole("cell", { name: "Other", exact: true })).toBeVisible();
  await expectNone(page.getByText("other", { exact: true }), nameCell);
});

/*
 * 🔴 THE TIER'S HARDCODED ENGLISH IS ONLY VISIBLE IN ARABIC, WHICH IS WHY THIS TEST EXISTS
 * SEPARATELY — and the first attempt at it asserted the wrong thing.
 *
 * The screen rendered `vendor.riskTier ?? 'unassigned'`: a hardcoded English word, which
 * `check:hardcoded-english` already reported (class 17, «lowercase-rendered»). ⚠️ But
 * `vendUnassigned`'s ENGLISH value **is** the string `unassigned` — so in an English run the fixed
 * screen and the broken one produce the identical text and no assertion can tell them apart. An
 * `expectNone` on «unassigned» in English therefore failed against the CORRECT code.
 *
 * ⟶ In Arabic the two differ completely: the fix reads «غير محدّدة» from the dictionary and the
 *   defect reads the Latin word. That is the only run in which this is testable at all.
 */
test("the unassigned risk tier is Arabic, not the hardcoded English word", async ({ page }) => {
  await mockAuth(page, ["BRANCH_DEPARTMENT_MANAGER"], "AR");
  await page.route("http://localhost:4000/vendors", (route) =>
    route.fulfill({ status: 200, json: [VENDOR] }),
  );

  await page.goto("/vendors");
  const nameCell = page.getByRole("cell", { name: "Acme Office Supplies" });
  await expect(nameCell).toBeVisible();

  await expect(page.getByText("غير محدّدة", { exact: true })).toBeVisible();
  await expectNone(page.getByText("unassigned", { exact: true }), nameCell);
});

// Part F item #6 — bilingual full-text search. Proves the WIRING — the
// real Postgres full-text-search behavior is proven by the api's own e2e
// tests (vendor.e2e-spec.ts), not re-tested here against a mock.
test("the search box re-fetches with a search querystring and renders the filtered result", async ({
  page,
}) => {
  await mockAuth(page, ["BRANCH_DEPARTMENT_MANAGER"]);
  const OTHER_VENDOR = { ...VENDOR, id: "vendor-2", name: "Nour Printing House" };
  let lastUrl = "";
  await page.route("http://localhost:4000/vendors**", (route) => {
    lastUrl = route.request().url();
    const url = new URL(lastUrl);
    if (url.searchParams.get("search") === "Nour") {
      return route.fulfill({ status: 200, json: [OTHER_VENDOR] });
    }
    return route.fulfill({ status: 200, json: [VENDOR, OTHER_VENDOR] });
  });

  await page.goto("/vendors");
  await expect(page.getByRole("cell", { name: "Acme Office Supplies" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Nour Printing House" })).toBeVisible();

  await page.getByLabel("Search", { exact: true }).fill("Nour");
  await page.getByRole("button", { name: "Search" }).click();

  await expect(page.getByRole("cell", { name: "Nour Printing House" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Acme Office Supplies" })).toHaveCount(0);
  expect(new URL(lastUrl).searchParams.get("search")).toBe("Nour");
});

test("a user without the permission sees a friendly message", async ({ page }) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await page.route("http://localhost:4000/vendors", (route) =>
    route.fulfill({ status: 403, json: { code: "PERMISSION_IS_NOT_HELD", message: "no" } }),
  );

  await page.goto("/vendors");
  await expect(
    page.getByText("(vendor.read)", { exact: false }),
  ).toBeVisible();
});

test("renames a vendor inline", async ({ page }) => {
  await mockAuth(page, ["BRANCH_DEPARTMENT_MANAGER"]);
  let current = { ...VENDOR };
  await page.route("http://localhost:4000/vendors", (route) => {
    if (route.request().method() === "GET") {
      return route.fulfill({ status: 200, json: [current] });
    }
    return route.fallback();
  });
  await page.route("http://localhost:4000/vendors/vendor-1", (route) => {
    current = { ...current, name: "Acme Office Supplies Ltd" };
    return route.fulfill({ status: 200, json: current });
  });

  await page.goto("/vendors");
  await expect(page.getByRole("cell", { name: "Acme Office Supplies" })).toBeVisible();
  /*
   * ⚠️ THE OLD LOCATOR ADDRESSED THE ROW BY «Acme Office Supplies other» — the raw enum in its
   * accessible name, i.e. the defect. It cannot be found that way any more BECAUSE the token is
   * gone, and the rename opens the row's own panel (195/2's «السطر يُضغَط فتفتح تفاصيله») rather
   * than swapping an input into the name cell.
   *
   * ⛔ «Rename» is no longer the row's action — «Manage» is, and it navigates. The row itself is
   * what opens the panel, which is the template's shape.
   */
  await page.getByRole("button", { name: "Acme Office Supplies" }).click();
  const panel = page.locator("[data-rename-vendor]");
  await expect(panel).toBeVisible();
  await panel.getByRole("textbox").fill("Acme Office Supplies Ltd");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("cell", { name: "Acme Office Supplies Ltd" })).toBeVisible();
});

test("vendors screen has no serious/critical accessibility violations @a11y", async ({ page }) => {
  await mockAuth(page, ["BRANCH_DEPARTMENT_MANAGER"]);
  await page.route("http://localhost:4000/vendors", (route) =>
    route.fulfill({ status: 200, json: [VENDOR] }),
  );

  await page.goto("/vendors");
  await expect(page.getByRole("cell", { name: "Acme Office Supplies" })).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    ),
  ).toEqual([]);
});
