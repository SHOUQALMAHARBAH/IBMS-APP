import { expect, test, type Page } from "@playwright/test";
import { expectNone } from "./support/anchored";
import AxeBuilder from "@axe-core/playwright";
import { permissionsForRoles } from "./fixtures/role-permissions";

const ME_BASE = {
  id: "user-1",
  email: "admin@ibms.test",
  fullName: "Security Administrator",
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

const ASSET = {
  id: "asset-1",
  name: "Customer Data Warehouse",
  assetType: "customer_data",
  ownerUserId: "user-2",
  // Item 1 — the accountable colleague's name, resolved by the api through decision 48's resolver.
  ownerName: "سامر عبدالله الحوراني",
  classification: "HIGHLY_CONFIDENTIAL",
  createdAt: "2026-09-20T09:00:00.000Z",
};

test("renders the information asset list with the create form", async ({ page }) => {
  await mockAuth(page, ["SYSTEM_SECURITY_ADMINISTRATOR"]);
  await page.route("http://localhost:4000/information-assets", (route) =>
    route.fulfill({ status: 200, json: [ASSET] }),
  );

  await page.goto("/information-assets");
  await expect(page.getByRole("heading", { name: "Information Assets" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Customer Data Warehouse" })).toBeVisible();

  /*
   * ITEM 1 — THE ACCOUNTABLE COLLEAGUE BY NAME. Written because the spec passed the moment the
   * view landed without observing it: every assertion here reads the asset's own NAME, so the raw
   * row and the view are indistinguishable to them.
   *
   * This is the register whose whole purpose is saying WHO is accountable for a classified asset,
   * and it was answering with a uuid. THE PAIR — the name present AND the uuid gone — because a
   * screen rendering both would satisfy a name-only check.
   */
  await expect(
    page.getByRole("cell", { name: "سامر عبدالله الحوراني" }),
  ).toBeVisible();
  await expect(
    page.getByRole("cell", { name: "user-2", exact: true }),
  ).toHaveCount(0);

  /*
   * 🔴 THE CREATE FORM IS BEHIND A NAMED BUTTON NOW — owner decision 195 ruling 2, and this
   * assertion is STRONGER than the one it replaces rather than merely different.
   *
   * It used to assert the create heading was VISIBLE ON LOAD, which is the defect her walk
   * reports: *«الشاشات بتستنى انا اعمل اشي عشان تتعبى»*. ⟶ So the absence is asserted FIRST — the
   * form is not on the page — and then that the named button opens it. The old expectation is
   * kept, inverted, which is what makes this a test of the change and not a test rewritten to
   * agree with it.
   */
  const createHeading = page.getByRole("heading", {
    name: "Record a new information asset",
  });
  await expect(createHeading).toHaveCount(0);

  await page.getByRole("button", { name: "Record a new information asset" }).click();
  await expect(createHeading).toBeVisible();
});

test("a user without the permission sees a friendly message", async ({ page }) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await page.route("http://localhost:4000/information-assets", (route) =>
    route.fulfill({ status: 403, json: { code: "PERMISSION_IS_NOT_HELD", message: "no" } }),
  );

  await page.goto("/information-assets");
  await expect(
    page.getByText("(information-asset.manage)", { exact: false }),
  ).toBeVisible();
});

test("renames an information asset inline", async ({ page }) => {
  await mockAuth(page, ["SYSTEM_SECURITY_ADMINISTRATOR"]);
  let current = { ...ASSET };
  await page.route("http://localhost:4000/information-assets", (route) => {
    if (route.request().method() === "GET") {
      return route.fulfill({ status: 200, json: [current] });
    }
    return route.fallback();
  });
  await page.route("http://localhost:4000/information-assets/asset-1", (route) => {
    current = { ...current, name: "Customer Data Lake" };
    return route.fulfill({ status: 200, json: current });
  });

  await page.goto("/information-assets");
  await expect(page.getByRole("cell", { name: "Customer Data Warehouse" })).toBeVisible();

  /*
   * ⚠️ AND THE OLD LOCATOR WAS ASSERTING A DEFECT, which is why it had to change. It addressed the
   * row by the accessible name «Customer Data Warehouse customer_data» — and `customer_data` is the
   * RAW ENUM, which this screen was rendering in its type column while its own create `<select>`
   * translated the identical values. The row cannot be found that way any more BECAUSE the token
   * is gone, so the assertion below pins the translated word instead and the raw one is asserted
   * absent. Third instance of this class recorded in this repository.
   */
  const wordedType = page.getByRole("cell", { name: "Customer data", exact: true });
  await expect(wordedType).toBeVisible();
  /*
   * ⚠️ `expectNone`, NOT A BARE `toHaveCount(0)` — and `check:absence` refused this by name,
   * correctly, taking the page-wide text-locator class 42 -> 44 on CI (a step `check:screen-pass`
   * does not cover, which is why it was green locally).
   *
   * A bare absence is satisfied by a BLANK PAGE, so it cannot tell "the raw token is gone" from
   * "the screen never rendered". The anchor is the WORDED cell from the same render — deliberately
   * something other than the set under test — so the absence is proven against a page that is
   * really there.
   */
  await expectNone(page.getByText("customer_data", { exact: true }), wordedType);

  // The rename opens the row's own panel — decision 195 ruling 2's «السطر يُضغَط فتفتح تفاصيله».
  await page.getByRole("button", { name: "Rename" }).click();
  const panel = page.locator("[data-rename-asset]");
  await expect(panel).toBeVisible();
  await panel.getByRole("textbox").fill("Customer Data Lake");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("cell", { name: "Customer Data Lake" })).toBeVisible();
});

test("information assets screen has no serious/critical accessibility violations @a11y", async ({
  page,
}) => {
  await mockAuth(page, ["SYSTEM_SECURITY_ADMINISTRATOR"]);
  await page.route("http://localhost:4000/information-assets", (route) =>
    route.fulfill({ status: 200, json: [ASSET] }),
  );

  await page.goto("/information-assets");
  await expect(page.getByRole("cell", { name: "Customer Data Warehouse" })).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    ),
  ).toEqual([]);
});
