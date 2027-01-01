import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { permissionsForRoles } from "./fixtures/role-permissions";
import { expectNone } from "./support/anchored";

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
    missingContents: [],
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

/*
 * MESSAGE 70 §5 — THE NOTICES COME BEFORE THE PUBLISH FORM, AND THIS IS THE ASSERTION THAT KEEPS
 * THEM THERE.
 *
 * ⚠️ IT IS INVERTED ON PURPOSE. What was wrong with this screen is that its three-control publish
 * form was the first thing in the viewport, above the table — so the claim worth holding is that
 * the form's own fields are NOT on screen at load and that the named button is what brings them.
 *
 * 🔴 AND `check:form-first-viewport` CANNOT SEE THIS SCREEN, which is why the test matters more
 * than usual here: that gate's population is forms whose submit handler writes, and this one's
 * `onSubmit` only called `preventDefault()`, so the screen sat outside the very measurement
 * written to find it.
 *
 * ⚠️ The absence is anchored on a row that must be there, so it cannot be satisfied by a screen
 * that failed to render at all — `check:absence`'s own rule.
 */
test("the notices come first and the publish form opens from the named button", async ({
  page,
}) => {
  await mockAuth(page, ["DATA_PROTECTION_OFFICER"]);
  await page.route("http://localhost:4000/privacy-notices**", (route) =>
    route.fulfill({ status: 200, json: NOTICES }),
  );

  await page.goto("/privacy-notices");

  // The list is what the screen opens on.
  const anchor = page.getByRole("cell", { name: "Onboarding / KYC" });
  await expect(anchor).toBeVisible();

  // And neither text box is on screen until it is asked for.
  await expectNone(page.getByLabel("Text (Arabic)"), anchor);
  await expectNone(page.getByLabel("Text (English)"), anchor);

  await page.getByRole("button", { name: "Publish new version" }).first().click();
  await expect(page.getByLabel("Text (Arabic)")).toBeVisible();
  await expect(page.getByLabel("Text (English)")).toBeVisible();
});

/*
 * ⚠️ AND AN EMPTY ARABIC TEXT IS REFUSED IN ARABIC BEFORE ANY REQUEST, which is what changed
 * besides the layout: the publish used to be a plain button that called `submit()` with no
 * validity check at all, so an empty box reached the api and came back «حدث خطأ ما» over a form
 * whose one empty field nothing named.
 *
 * ⚠️ AND THE DIALOG MUST NOT OPEN, which is the half that proves the validation ran rather than
 * merely that a sentence appeared.
 */
test("an empty notice text is refused in the reader's language, and nothing is published", async ({
  page,
}) => {
  await mockAuth(page, ["DATA_PROTECTION_OFFICER"]);
  await page.route("http://localhost:4000/privacy-notices**", (route) => {
    if (route.request().method() === "POST") {
      throw new Error("the screen must not post an empty notice");
    }
    return route.fulfill({ status: 200, json: NOTICES });
  });

  await page.goto("/privacy-notices");
  await page.getByRole("button", { name: "Publish new version" }).first().click();

  const textAr = page.getByLabel("Text (Arabic)");
  await expect(textAr).toBeVisible();

  // Submit with both boxes empty.
  await page.getByRole("button", { name: "Publish new version" }).last().click();

  // Decision 172 #3's own sentence, named per field.
  await expect(page.getByText("Text (Arabic) is required.")).toBeVisible();
  /*
   * And the CONFIRMATION never opened, so nothing could have been published.
   *
   * ⚠️ IT IS ADDRESSED BY ITS OWN TEST ID RATHER THAN BY a dialog role, and the first
   * version of this line failed because of it: the side panel holding the form IS a dialog, so a
   * role-based absence read the panel it had just opened and reported «unexpected value 1»
   * against correct code.
   */
  await expectNone(
    page.getByTestId("privacy-notice-publish"),
    page.getByText("Text (Arabic) is required."),
  );
});

test("a user without the permission sees the translated 403 message", async ({ page }) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await page.route("http://localhost:4000/privacy-notices**", (route) =>
    route.fulfill({
      status: 403,
      json: { code: "PERMISSION_IS_NOT_HELD", message: "You do not hold a permission required to perform this action" },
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
