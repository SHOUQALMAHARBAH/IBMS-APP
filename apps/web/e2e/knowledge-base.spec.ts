import { expect, test, type Page } from "@playwright/test";
import { expectNone } from "./support/anchored";
import AxeBuilder from "@axe-core/playwright";
import { permissionsForRoles } from "./fixtures/role-permissions";

const ME_BASE = {
  id: "user-1",
  email: "compliance@ibms.test",
  fullName: "Compliance Officer",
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

const ARTICLE = {
  id: "article-1",
  title: "Property All Risks Overview",
  titleAr: null as string | null,
  category: "product_knowledge",
  bodyEn: "Coverage summary.",
  bodyAr: null as string | null,
  publishedAt: "2026-09-06T09:00:00.000Z",
};

test("renders the knowledge base list with the publish form", async ({ page }) => {
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await page.route("http://localhost:4000/knowledge-base-articles", (route) =>
    route.fulfill({ status: 200, json: [ARTICLE] }),
  );

  await page.goto("/knowledge-base");
  await expect(page.getByRole("heading", { name: "Knowledge Base" })).toBeVisible();
  const nameCell = page.getByRole("cell", { name: "Property All Risks Overview" });
  await expect(nameCell).toBeVisible();

  /*
   * 🔴 THE PUBLISH FORM IS BEHIND ITS NAMED BUTTON — owner decision 195 ruling 2. This asserted
   * the heading was VISIBLE ON LOAD, which is the defect her walk reports; the old expectation is
   * kept, INVERTED, so this tests the change rather than agreeing with it.
   */
  const createHeading = page.getByRole("heading", { name: "Publish a new article" });
  await expect(createHeading).toHaveCount(0);
  await page.getByRole("button", { name: "Publish a new article" }).click();
  await expect(createHeading).toBeVisible();
});

test("a user without the permission sees a friendly message", async ({ page }) => {
  await mockAuth(page, ["CLAIMS_OFFICER"]);
  await page.route("http://localhost:4000/knowledge-base-articles", (route) =>
    route.fulfill({ status: 403, json: { code: "PERMISSION_IS_NOT_HELD", message: "no" } }),
  );

  await page.goto("/knowledge-base");
  await expect(
    page.getByText("(kb.publish)", { exact: false }),
  ).toBeVisible();
});

test("edits an article to add an Arabic title", async ({ page }) => {
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  let current = { ...ARTICLE };
  await page.route("http://localhost:4000/knowledge-base-articles", (route) => {
    if (route.request().method() === "GET") {
      return route.fulfill({ status: 200, json: [current] });
    }
    return route.fallback();
  });
  await page.route("http://localhost:4000/knowledge-base-articles/article-1", (route) => {
    current = { ...current, titleAr: "نظرة عامة" };
    return route.fulfill({ status: 200, json: current });
  });

  await page.goto("/knowledge-base");
  await expect(page.getByRole("cell", { name: "Property All Risks Overview" })).toBeVisible();

  /*
   * ⚠️ THE EDIT IS IN THE ROW'S OWN PANEL NOW — owner decision 195 ruling 2 — rather than an
   * `<input>` swapped into a table cell. The panel is addressed by its own hook so this cannot
   * accidentally fill the create form instead.
   */
  await page.getByRole("button", { name: "Edit" }).click();
  const panel = page.locator("[data-edit-article]");
  await expect(panel).toBeVisible();
  await panel.getByLabel("Title in Arabic (optional)").fill("نظرة عامة");
  await page.getByRole("button", { name: "Save" }).click();

  /*
   * 🔴 AND THE ASSERTION MOVED FROM A CELL TO THE PANEL HEADING, BECAUSE THE TABLE NO LONGER HAS
   * AN ARABIC-TITLE COLUMN — and that is the fix rather than a loss.
   *
   * It drew TWO title columns: `title` under `kbColTitle` and `titleAr` under a heading written
   * into the markup as «العنوان». Measured, `kbColTitle`'s own Arabic value IS «العنوان», so an
   * Arabic reader met two adjacent columns with the same name and an English reader met «Title»
   * beside an untranslated Arabic word. ⟶ ONE column, in the reader's language.
   *
   * ⟶ So in this ENGLISH run the cell keeps showing the English title, which is correct, and what
   *   proves the Arabic title was SAVED is that it comes back on the record. The `/[id]`-less
   *   panel heading is the reader's-language title, so re-opening the row shows it.
   */
  await page.getByRole("button", { name: "Property All Risks Overview" }).click();
  await expect(page.locator("[data-edit-article]").getByLabel("Title in Arabic (optional)")).toHaveValue(
    "نظرة عامة",
  );
});

test("publishes a new bilingual article", async ({ page }) => {
  await mockAuth(page, ["PLACEMENT_TECHNICAL_OFFICER"]);
  await page.route("http://localhost:4000/knowledge-base-articles", (route) => {
    if (route.request().method() === "POST") {
      return route.fulfill({
        status: 201,
        json: { ...ARTICLE, id: "article-2", title: "Motor Rate Guide", category: "rate_guide" },
      });
    }
    return route.fulfill({ status: 200, json: [ARTICLE] });
  });

  await page.goto("/knowledge-base");

  /*
   * ⚠️ THE CREATE FORM IS BEHIND ITS NAMED BUTTON — decision 195 ruling 2. The form is not on the
   * page at load, which is the defect her walk reports, so it is OPENED first. The old assertions
   * are otherwise unchanged.
   *
   * ⚠️ `expectNone` RATHER THAN A BARE `toHaveCount(0)`, and `e2e-anchored-reads.test.ts` refused
   * the bare form by name: with nothing positive asserted first, an absence cannot tell
   * «correctly withheld» from «never rendered» — it passes either way, including against a page
   * that failed to load. The anchor is the row that must be there.
   */
  const anchorCell = page.getByRole("cell", { name: "Property All Risks Overview" });
  await expectNone(page.getByLabel("Title (English)"), anchorCell);
  await page.getByRole("button", { name: "Publish a new article" }).click();

  await page.getByLabel("Title (English)").fill("Motor Rate Guide");
  await page.getByLabel("Category").selectOption("rate_guide");
  await page.getByRole("button", { name: "Publish article" }).click();
  await expect(page.getByText("Could not publish the article.")).not.toBeVisible();
});

test("knowledge-base screen has no serious/critical accessibility violations @a11y", async ({ page }) => {
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await page.route("http://localhost:4000/knowledge-base-articles", (route) =>
    route.fulfill({ status: 200, json: [ARTICLE] }),
  );

  await page.goto("/knowledge-base");
  await expect(page.getByRole("cell", { name: "Property All Risks Overview" })).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    ),
  ).toEqual([]);
});
