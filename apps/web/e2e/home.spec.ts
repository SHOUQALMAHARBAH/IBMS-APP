import { expect, test, type Page } from "@playwright/test";
import { expectNone } from "./support/anchored";
import AxeBuilder from "@axe-core/playwright";
import { permissionsForRoles } from "./fixtures/role-permissions";

const ME_BASE = {
  id: "user-1",
  email: "officer@ibms.test",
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
    route.fulfill({
      status: 200,
      json: {
        ...ME_BASE,
        roles,
        // DECISION 157 — the home page greets a person with their role's NAME. `roles` is the
        // MACHINE name (`OFFICE_ADMINISTRATOR`); the display names ride beside it. A fixture
        // without this field makes `user.roleNames.length` throw and the home page render
        // "This page couldn't load", which reads as a broken SCREEN rather than a stale mock.
        roleNames: roles.map((r) => ({ ar: `عربي ${r}`, en: `Name of ${r}` })),
        permissions: permissionsForRoles(roles),
      },
    }),
  );
}

test("home page greets the signed-in user and shows the primary nav", async ({ page }) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);

  await page.goto("/");

  /*
   * 🔴 RE-POINTED FOR §3 FINDING 13 — THE GREETING CARRIES NO NAME NOW, WHICH IS HER OWN
   * SENTENCE: «ما بدي هذا الاسم يظهر هيك مرحباً، Platform Operator بدي اياه "مرحبا، كيفك
   * يا هندسة"». `{name}` interpolated `user.fullName`, which on the platform and sample
   * accounts is an ENGLISH ROLE LABEL rather than a person's name.
   *
   * ⚠️ AND THIS IS THE ASSERTION I FAILED TO SWEEP, caught by CI's a11y step — which `npm run
   * e2e` EXCLUDES, so a per-file Playwright run of the screens I changed could not see it. The
   * recorded lesson, paid again: a dictionary change reaches fixtures in files named after
   * something else.
   *
   * ⟶ The reader's NAME is asserted where it actually lives now — the navbar, on every screen —
   * which is a stronger statement than the old one: it proves the account is still identifiable
   * after the greeting stopped naming it.
   */
  /*
   * ⟶ RE-POINTED AGAIN FOR OWNER DECISION 199 RULING 3, AND THE CLAIM GOT STRONGER.
   *
   * «مرحبا، كيفك يا هندسة» (EN «Welcome back») is the PLATFORM OPERATOR'S sentence — she wrote it
   * on that account during her walk — and message 70 shipped it to every reader. This fixture is
   * a SALES OFFICER, so the generic greeting is what they must get, and asserting the operator's
   * sentence ABSENT is what stops it coming back for everybody a third time.
   *
   * ⚠️ Found by the FULL suite, not by a per-file run: `home.spec.ts` is named after a screen I
   * did not think I had touched, and a dictionary change reaches fixtures in files named after
   * something else — the recorded lesson, paid again.
   */
  /*
   * 🔴 RE-POINTED A THIRD TIME, 14 DECEMBER — THE OWNER ASKED FOR THE NAME BACK.
   *
   * *«كانت تظهر اسم المستخدم الي معو الحساب… بتمنى انو رجعها زي ما كانت و بس خلى "مرحبا، كيفك يا
   * هندسة" للمزود فقطططط»*. So the claim is BOTH halves now, and together they are stronger than
   * either version before them: this office reader is greeted BY NAME, and the operator's own
   * sentence is still absent — which is what stops it reaching every reader a third time.
   *
   * ⚠️ `exact: true` is load-bearing on the ABSENCE, not on the presence: «Welcome» is a substring
   * of «Welcome, Sales Officer», so a non-exact match on the old generic heading would have
   * passed against the fixed screen and proven nothing.
   */
  await expect(
    page.getByRole("heading", { name: "Welcome, Sales Officer" }),
  ).toBeVisible();
  await expectNone(page.getByText("كيفك يا هندسة"), page.locator("main"));
  await expectNone(
    page.getByRole("heading", { name: "Welcome", exact: true }),
    page.getByRole("heading", { name: "Welcome, Sales Officer" }),
  );
  await expect(page.getByText("Sales Officer").first()).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Primary" });
  await expect(nav).toBeVisible();

  // Nav groups collapse by default and only the group holding the current
  // route opens. Home belongs to no group, so "Leads" is RENDERED but sits
  // inside a closed <details> — present in the DOM, hidden from the user,
  // which is the whole point of the restructure. Permission-hidden items are
  // a different thing entirely and have count 0 BY HREF — `policies.spec.ts` is the
  // worked example, and it was fixed on 2026-09-28 after a sweep found it asserting
  // count 0 by ROLE, which can never fail for exactly the reason this comment gives.
  // By href, not by role: a closed <details> drops its contents from the
  // accessibility tree, so `getByRole` legitimately finds zero.
  const leads = nav.locator('a[href="/leads"]');
  await expect(leads).toHaveCount(1);
  await expect(leads).toBeHidden();

  await nav.locator("[data-nav-group-toggle]", { hasText: "New business" }).click();
  await expect(leads).toBeVisible();
  await expect(nav.getByRole("link", { name: "Leads" })).toBeVisible();
});

test("redirects to /login when there is no session", async ({ page }) => {
  await page.route("**/auth/refresh", (route) =>
    route.fulfill({ status: 401, json: { message: "no session" } }),
  );

  await page.goto("/");

  await expect(page).toHaveURL(/\/login$/);
});

test("home page has no serious/critical accessibility violations @a11y", async ({ page }) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);

  await page.goto("/");
  /*
   * 🔴 RE-POINTED FOR §3 FINDING 13 — THE GREETING CARRIES NO NAME NOW, WHICH IS HER OWN
   * SENTENCE: «ما بدي هذا الاسم يظهر هيك مرحباً، Platform Operator بدي اياه "مرحبا، كيفك
   * يا هندسة"». `{name}` interpolated `user.fullName`, which on the platform and sample
   * accounts is an ENGLISH ROLE LABEL rather than a person's name.
   *
   * ⚠️ AND THIS IS THE ASSERTION I FAILED TO SWEEP, caught by CI's a11y step — which `npm run
   * e2e` EXCLUDES, so a per-file Playwright run of the screens I changed could not see it. The
   * recorded lesson, paid again: a dictionary change reaches fixtures in files named after
   * something else.
   *
   * ⟶ The reader's NAME is asserted where it actually lives now — the navbar, on every screen —
   * which is a stronger statement than the old one: it proves the account is still identifiable
   * after the greeting stopped naming it.
   */
  /*
   * ⟶ RE-POINTED AGAIN FOR OWNER DECISION 199 RULING 3, AND THE CLAIM GOT STRONGER.
   *
   * «مرحبا، كيفك يا هندسة» (EN «Welcome back») is the PLATFORM OPERATOR'S sentence — she wrote it
   * on that account during her walk — and message 70 shipped it to every reader. This fixture is
   * a SALES OFFICER, so the generic greeting is what they must get, and asserting the operator's
   * sentence ABSENT is what stops it coming back for everybody a third time.
   *
   * ⚠️ Found by the FULL suite, not by a per-file run: `home.spec.ts` is named after a screen I
   * did not think I had touched, and a dictionary change reaches fixtures in files named after
   * something else — the recorded lesson, paid again.
   */
  /*
   * 🔴 RE-POINTED A THIRD TIME, 14 DECEMBER — THE OWNER ASKED FOR THE NAME BACK.
   *
   * *«كانت تظهر اسم المستخدم الي معو الحساب… بتمنى انو رجعها زي ما كانت و بس خلى "مرحبا، كيفك يا
   * هندسة" للمزود فقطططط»*. So the claim is BOTH halves now, and together they are stronger than
   * either version before them: this office reader is greeted BY NAME, and the operator's own
   * sentence is still absent — which is what stops it reaching every reader a third time.
   *
   * ⚠️ `exact: true` is load-bearing on the ABSENCE, not on the presence: «Welcome» is a substring
   * of «Welcome, Sales Officer», so a non-exact match on the old generic heading would have
   * passed against the fixed screen and proven nothing.
   */
  await expect(
    page.getByRole("heading", { name: "Welcome, Sales Officer" }),
  ).toBeVisible();
  await expectNone(page.getByText("كيفك يا هندسة"), page.locator("main"));
  await expectNone(
    page.getByRole("heading", { name: "Welcome", exact: true }),
    page.getByRole("heading", { name: "Welcome, Sales Officer" }),
  );
  await expect(page.getByText("Sales Officer").first()).toBeVisible();

  const results = await new AxeBuilder({ page }).analyze();
  if (results.violations.length > 0) {
    console.log(
      `axe-core found ${results.violations.length} total violation(s):`,
      results.violations.map((v) => `${v.id} (${v.impact})`),
    );
  }
  const seriousOrCritical = results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
  expect(seriousOrCritical).toEqual([]);
});
