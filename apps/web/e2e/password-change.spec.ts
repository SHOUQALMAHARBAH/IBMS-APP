import { expect, test, type Page } from "@playwright/test";
import { confirmThrough } from "./fixtures/base-style";
import AxeBuilder from "@axe-core/playwright";
import { permissionsForRoles } from "./fixtures/role-permissions";
import { expectAbsentWithin } from "./support/anchored";

/*
 * The two password flows: the mandatory first change (pre-auth) and the
 * self-service change (on /settings/security).
 *
 * The first one is a regression test in the strict sense. Every account made
 * through POST /admin/users carries `mustChangePassword: true`, so login
 * answers it with MUST_CHANGE_PASSWORD and an onboarding token instead of a
 * session — and the web had no branch for that outcome. It pushed to `/` with
 * no token and was bounced back to `/login` with nothing shown, so a
 * provisioned employee could not complete a first sign-in at all. That shipped
 * silently, which is exactly why it is pinned here.
 *
 * The API half of this contract is proven against a REAL provisioned user in
 * apps/api/test/auth-mfa-session.e2e-spec.ts ("Part V auth — the onboarding
 * wizard"), which calls POST /admin/users and then logs in. Web specs cannot
 * reach a live API — `npm run e2e` runs the built frontend alone — so this
 * file pins the browser half against the exact payloads that spec asserts the
 * server returns.
 */

// Pre-auth screens have no `user.languagePreference` to read, so
// LanguageProvider falls back to the schema default, Arabic. The EN pin here
// matches login.spec.ts; the Arabic rendering is asserted at the end.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("ibms.languagePreference", "EN");
  });
});

const ONBOARDING_TOKEN = "onboarding-token-abc";
const GOOD_PASSWORD = "Str0ng-Passphrase!";

const ME = {
  id: "user-new",
  email: "provisioned@ibms.test",
  fullName: "New Employee",
  languagePreference: "EN",
  roles: ["SALES_RELATIONSHIP_OFFICER"],
  // DECISION 157 - the home page greets a person with their role's NAME, so
  // /auth/me carries the display names beside the machine names. A fixture that
  // omits this makes `user.roleNames.length` throw and the shell render
  // "This page couldn't load" - a broken SCREEN rather than a stale mock.
  roleNames: [{ ar: "موظف علاقات العملاء", en: "Sales Relationship Officer" }],
  permissions: permissionsForRoles(["SALES_RELATIONSHIP_OFFICER"]),
  mfaEnabled: true,
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
};

/** What POST /auth/login returns for an account that still owes its first
 *  password change — the shape auth-mfa-session.e2e-spec.ts asserts. */
async function mockProvisionedLogin(page: Page) {
  await page.route("**/auth/login", (route) =>
    route.fulfill({
      status: 200,
      json: { outcome: "MUST_CHANGE_PASSWORD", onboardingToken: ONBOARDING_TOKEN },
    }),
  );
}

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill("provisioned@ibms.test");
  await page.getByLabel("Password", { exact: true }).fill("Temporary-Pass1!");
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("a provisioned employee is taken to the password change, not bounced back to sign-in", async ({
  page,
}) => {
  await mockProvisionedLogin(page);
  await signIn(page);

  // The bug: this used to land back on /login with no message at all.
  await expect(page).toHaveURL(new RegExp(`/change-password\\?token=${ONBOARDING_TOKEN}`));
  await expect(page.getByRole("heading", { name: "Choose a new password" })).toBeVisible();
});

test("the requirements list tracks what has been typed, and gates the button", async ({ page }) => {
  await page.goto(`/change-password?token=${ONBOARDING_TOKEN}`);

  const submit = page.getByRole("button", { name: "Save and continue" });
  await expect(submit).toBeDisabled();

  const list = page.getByRole("list", { name: "Password requirements" });
  // Rendered from PASSWORD_RULES in @ibms/db — the same module the API
  // validates with — so this cannot drift below what the server accepts.
  await expect(list.getByText("At least 12 characters")).toBeVisible();
  /*
   * 🔴 FIVE, AND IT WAS SIX UNTIL 3 DECEMBER 2026 — closure B item 2 (owner decision 146's
   * ratified-strings annex) merged the separate `lowercase` and `uppercase` rules into ONE
   * `letterCase` rule that an Arabic letter satisfies, because an Arabic letter has no case and
   * the old pair was unsatisfiable in Arabic. Measured: `PASSWORD_RULES` declares
   * `minLength`, `maxBytes`, `letterCase`, `digit`, `symbol`.
   *
   * ⚠️ CI step 26 found this, and the reason it was not found here is worth more than the fix:
   * that build swept the api and db suites for the two removed rule IDS and this spec names
   * neither — it pins the COUNT. A figure in a file named after something else, for the third
   * recorded time in this branch.
   */
  await expect(list.getByRole("listitem")).toHaveCount(5);

  // A password missing only the symbol still leaves the button disabled.
  await page.getByLabel("New password").fill("Str0ngPassphrase");
  await expect(page.getByLabel("A symbol — not met")).toBeVisible();
  await expect(submit).toBeDisabled();

  await page.getByLabel("New password").fill(GOOD_PASSWORD);
  await expect(page.getByLabel("A symbol — met")).toBeVisible();
  // Still disabled: confirmation has not been typed.
  await expect(submit).toBeDisabled();

  await page.getByLabel("Confirm password").fill(GOOD_PASSWORD);
  await expect(submit).toBeEnabled();
});

test("a mismatched confirmation is called out before submitting", async ({ page }) => {
  await page.goto(`/change-password?token=${ONBOARDING_TOKEN}`);
  await page.getByLabel("New password").fill(GOOD_PASSWORD);
  await page.getByLabel("Confirm password").fill(`${GOOD_PASSWORD}x`);

  await expect(page.getByText("The two passwords do not match.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Save and continue" })).toBeDisabled();
});

test("completing the change signs the employee in and lands them in the app", async ({ page }) => {
  let sentToken: string | null = null;
  await page.route("**/auth/password/force-change", async (route) => {
    sentToken = (route.request().postDataJSON() as { onboardingToken: string }).onboardingToken;
    await route.fulfill({ status: 200, json: { accessToken: "fresh-token", user: ME } });
  });
  await page.route("**/auth/me", (route) => route.fulfill({ status: 200, json: ME }));
  await page.route("**/auth/refresh", (route) =>
    route.fulfill({ status: 200, json: { accessToken: "fresh-token" } }),
  );

  await page.goto(`/change-password?token=${ONBOARDING_TOKEN}`);
  await page.getByLabel("New password").fill(GOOD_PASSWORD);
  await page.getByLabel("Confirm password").fill(GOOD_PASSWORD);
  await page.getByRole("button", { name: "Save and continue" }).click();

  await expect(page).toHaveURL(/\/$/);
  // The app shell, which only renders with a resolved session.
  await expect(page.getByRole("navigation", { name: "Primary" })).toBeVisible();
  expect(sentToken).toBe(ONBOARDING_TOKEN);
});

test("password reuse is reported as her sentence — ⚠️ indistinguishable from a wrong current one", async ({
  page,
}) => {
  // The last five hashes live only on the server; nothing on the page can
  // anticipate this, which is why the message is surfaced rather than mapped.
  await page.route("**/auth/password/force-change", (route) =>
    route.fulfill({
      status: 422,
      json: { message: "This password was used recently; choose one you have not used before" },
    }),
  );

  await page.goto(`/change-password?token=${ONBOARDING_TOKEN}`);
  await page.getByLabel("New password").fill(GOOD_PASSWORD);
  await page.getByLabel("Confirm password").fill(GOOD_PASSWORD);
  await page.getByRole("button", { name: "Save and continue" }).click();

  await expect(
    /*
     * 🔴 CORRECTED BY OWNER DECISION 172 — THIS ASSERTED THE SERVER'S OWN ENGLISH.
     *
     * ⚠️ AND THE LOSS HERE IS THE SHARPEST OF THE TWENTY-TWO, SO IT IS NAMED: «this password was
     * used recently» and «current password is incorrect» are two DIFFERENT facts a reader acts on
     * differently, and both now read «حدث خطأ ما — حاول مرة أخرى.» Her thirty-four contain neither
     * sentence. ⟶ REPORTED: this pair is the strongest case in the product for error CODES on the
     * domain refusals, which is a build and hers to order.
     */
    page.getByText("Something went wrong — try again."),
  ).toBeVisible();
  await expect(page).toHaveURL(/change-password/);
});

test("arriving without a token explains itself instead of showing an empty form", async ({
  page,
}) => {
  await page.goto("/change-password");
  await expect(
    page.getByText("This step has expired. Sign in again to start over."),
  ).toBeVisible();
  await expect(page.getByLabel("New password")).toHaveCount(0);
});

test("the mandatory change screen renders in Arabic for a user who has not chosen otherwise", async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.removeItem("ibms.languagePreference"));
  await page.goto(`/change-password?token=${ONBOARDING_TOKEN}`);

  await expect(page.getByRole("heading", { name: "اختر كلمة مرور جديدة" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
});

test("the mandatory password change screen has no serious/critical accessibility violations @a11y", async ({
  page,
}) => {
  await page.goto(`/change-password?token=${ONBOARDING_TOKEN}`);
  await page.getByLabel("New password").fill("partial");

  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
  expect(serious).toEqual([]);
});

/* ------------------------------------------------------------------ */
/* Part II §4.7 — the self-service change, on /settings/security       */
/* ------------------------------------------------------------------ */

/**
 * OPEN `/settings/security` AND THE PANE THIS TEST IS ABOUT.
 *
 * ⚠️ Message 70 §5 put that screen on `SettingsPage`: pairing an authenticator, changing a
 * password, reviewing trusted devices and reading the session are four separate tasks and
 * four tabs now, where they were four `<section>`s each spacing itself down a narrow centred
 * column. So the block headings are TAB LABELS and `getByRole('heading')` finds none of them.
 *
 * ⚠️ THE PANE IS A PARAMETER rather than a second helper, because the six tests here split
 * across TWO of the four — and a helper that opened only one would leave the other three
 * reading an unopened pane, which reports a missing element on a perfectly good screen.
 */
async function openSecurity(page: Page, pane: "Password" | "Trusted devices") {
  await page.route("**/auth/refresh", (route) =>
    route.fulfill({ status: 200, json: { accessToken: "token" } }),
  );
  await page.route("**/auth/me", (route) => route.fulfill({ status: 200, json: ME }));
  await page.goto("/settings/security");
  /* ⚠️ NO `exact`: `Tabs` renders a tab's COUNT beside its label, and the devices tab
     carries one — an exact match on the label alone finds nothing there. */
  await page.getByRole("tab", { name: pane }).click();
}

test("the security screen offers a password change beside MFA", async ({ page }) => {
  await openSecurity(page, "Password");
  /* ⟶ THE TAB, not a heading — and the test's own title survives it: «beside MFA» is
     now literally true of the strip, where the two sit side by side. */
  await expect(page.getByRole("tab", { name: "Password" })).toBeVisible();
  await expect(page.getByLabel("Current password")).toBeVisible();
  // Gated until the current password is given — §4.7.2, so a live session on
  // an unlocked machine cannot be used to lock the real owner out.
  await expect(page.getByRole("button", { name: "Change password" })).toBeDisabled();
});

test("a successful change reports how many other sessions were signed out", async ({ page }) => {
  await openSecurity(page, "Password");
  await page.route("**/auth/password/change", (route) =>
    route.fulfill({ status: 200, json: { otherSessionsRevoked: 2 } }),
  );

  await page.getByLabel("Current password").fill("Temporary-Pass1!");
  await page.getByLabel("New password").fill(GOOD_PASSWORD);
  await page.getByLabel("Confirm password").fill(GOOD_PASSWORD);
  await page.getByRole("button", { name: "Change password" }).click();

  await expect(page.getByText("Your password has been changed.")).toBeVisible();
  // Through tPlural, because Arabic needs six forms where English needs two.
  await expect(page.getByText("2 other sessions were signed out.")).toBeVisible();
});

/* ------------------------------------------------------------------ */
/* Part II §4.4 — trusted devices, on the same screen                   */
/* ------------------------------------------------------------------ */

const DEVICES = [
  {
    id: "dev-1",
    label: "Office laptop",
    trustedAt: "2026-09-01T09:00:00.000Z",
    expiresAt: "2026-10-01T09:00:00.000Z",
    lastUsedAt: "2026-09-15T08:00:00.000Z",
  },
  { id: "dev-2", label: null, trustedAt: "2026-09-10T09:00:00.000Z", expiresAt: "2026-10-10T09:00:00.000Z", lastUsedAt: null },
];

test("lists the devices skipping the second factor, naming each revoke button", async ({ page }) => {
  await openSecurity(page, "Trusted devices");
  await page.route("**/auth/trusted-devices", (route) =>
    route.fulfill({ status: 200, json: DEVICES }),
  );
  await page.reload();
  /*
   * 🔴 A RELOAD RESETS THE OPEN TAB — it is client state, not a URL. The recorded lesson,
   * and this is its FIFTH site. The reload here is deliberate (the device route is mocked
   * after the first load), so the pane has to be re-opened after it or every assertion below
   * reads the MFA pane and reports a missing control on a perfectly good screen.
   */
  await page.getByRole("tab", { name: "Trusted devices" }).click();

  /* ⟶ THE TAB, not a heading: the block headings became tab labels in message 70 §5, and
     `openSecurity` has just opened this one. ⚠️ No `exact` — `Tabs` renders the count beside
     the label, and this pane is a collection. */
  await expect(page.getByRole("tab", { name: "Trusted devices" })).toBeVisible();
  await expect(page.getByText("Office laptop")).toBeVisible();
  // A device trusted without a label still needs something to point at.
  await expect(page.getByText("Unnamed device")).toBeVisible();
  // Named per device: five identical "Revoke"s tell a screen-reader user
  // nothing about which one they are about to drop.
  await expect(page.getByRole("button", { name: "Revoke trust for Office laptop" })).toBeVisible();
});

test("revoking a device re-reads the list from the server", async ({ page }) => {
  await openSecurity(page, "Trusted devices");
  let listed = 0;
  await page.route("**/auth/trusted-devices", (route) => {
    listed += 1;
    route.fulfill({ status: 200, json: listed === 1 ? DEVICES : [DEVICES[1]] });
  });
  await page.route("**/auth/trusted-devices/dev-1/revoke", (route) =>
    route.fulfill({ status: 200, json: {} }),
  );
  await page.reload();
  /*
   * 🔴 A RELOAD RESETS THE OPEN TAB — it is client state, not a URL. The recorded lesson, and this
   * is its FIFTH site. The reload here is deliberate (the device routes are mocked after the first
   * load), so the pane has to be re-opened after it or the control below is looked for on the MFA
   * pane and reported missing on a perfectly good screen.
   */
  await page.getByRole("tab", { name: "Trusted devices" }).click();

  await page.getByRole("button", { name: "Revoke trust for Office laptop" }).click();
  /*
   * ⚠️ A SECOND PRESS SINCE 2026-12-01 — message 65 §2 put a confirm dialog in front of this:
   * revoking makes that machine step up again and nothing puts the trust back. ⚠️ And the
   * per-device `aria-label` this test finds the control by is DELIBERATELY KEPT on the trigger —
   * five identical «Revoke»s is what it was written to prevent.
   */
  // ⚠️ `secRevokeDevice` is 'Revoke' in English — READ off the dictionary, not guessed. The
  // trigger's long `aria-label` is `secRevokeDeviceAria`, which is a different key.
  await confirmThrough(page, "trusted-device-revoke", "Revoke");
  // Re-read, not spliced: the server decides what is still live.
  await expect(page.getByText("Office laptop")).toHaveCount(0);
  await expect(page.getByText("Unnamed device")).toBeVisible();
  expect(listed).toBeGreaterThan(1);
});

test("an empty device list says so rather than showing an empty panel", async ({ page }) => {
  await openSecurity(page, "Trusted devices");
  await page.route("**/auth/trusted-devices", (route) => route.fulfill({ status: 200, json: [] }));
  await page.reload();
  /*
   * 🔴 A RELOAD RESETS THE OPEN TAB — it is client state, not a URL. The recorded lesson,
   * and this is its FIFTH site. The reload here is deliberate (the device route is mocked
   * after the first load), so the pane has to be re-opened after it or every assertion below
   * reads the MFA pane and reports a missing control on a perfectly good screen.
   */
  await page.getByRole("tab", { name: "Trusted devices" }).click();
  await expect(page.getByText("No trusted devices.")).toBeVisible();
});

test("a wrong current password shows her sentence and keeps the form", async ({ page }) => {
  await openSecurity(page, "Password");
  await page.route("**/auth/password/change", (route) =>
    route.fulfill({ status: 401, json: { message: "Current password is incorrect" } }),
  );

  await page.getByLabel("Current password").fill("not-the-password");
  await page.getByLabel("New password").fill(GOOD_PASSWORD);
  await page.getByLabel("Confirm password").fill(GOOD_PASSWORD);
  await page.getByRole("button", { name: "Change password" }).click();

  /*
   * 🔴 CORRECTED BY OWNER DECISION 172 — the api's own English. ⚠️ See the note above: this and the
   * reuse refusal are now the SAME sentence, which is a real loss and is reported rather than hidden.
   */
  await expect(page.getByText("Something went wrong — try again.")).toBeVisible();
  /*
   * ⛔ SCOPED, BECAUSE A PAGE-WIDE TEXT ABSENCE CAN MATCH AN ELEMENT THE TEST IS NOT ABOUT.
   * `check:absence` refused the first version of this line — 44 page-wide `getByText` absences
   * against a budget of 42 — and it was right: both of the two I added were the api's own prose
   * asserted absent from the WHOLE PAGE, where what is being claimed is that it is absent from the
   * BANNER. `expectAbsentWithin` takes a Locator, so the compiler refuses a page-wide root, and it
   * asserts the scope VISIBLE first — which is the half that matters, because `toHaveCount(0)`
   * passes on its first poll against a page that has not rendered yet.
   *
   * ⚠️ AND IT SURFACED IN CI RATHER THAN HERE, because I ran that gate BEFORE writing these
   * corrections. A gate run before the last edit has checked the tree before the last edit.
   */
  await expectAbsentWithin(page.locator("main"), (scope) =>
    scope.getByText("Current password is incorrect"),
  );
  await expect(page.getByLabel("Current password")).toBeVisible();
});
