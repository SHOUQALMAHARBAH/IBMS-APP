import { expect, test, type Page } from "@playwright/test";
import { expectNone } from "./support/anchored";

/*
 * «المستخدمون والأدوار» — THE MERGE ITSELF, owner message 70 §5: «merge users + roles + duty
 * segregation on ONE page».
 *
 * ## ⚠️ WHY THIS IS A SPEC OF ITS OWN RATHER THAN ADDITIONS TO THREE
 *
 * `roles.spec.ts`, `users.spec.ts` and `duty-segregation-mode.spec.ts` are each about what their
 * panel DOES, and all three pass unchanged against the merged screen — which is the result a
 * layout change should produce. What none of them can see is the thing the merge introduced: that
 * three audiences now share one page. The gating is the whole risk of a merge, so it is tested
 * where it lives.
 *
 * ## 🔴 THE THREE AUDIENCES BARELY OVERLAP, AND THAT IS MEASURED RATHER THAN ASSUMED
 *
 *   - users → `user.manage`
 *   - roles → `role.read`
 *   - duty  → `duty-segregation.mode.declare` OR `internal-controls.view`
 *
 * So a reader holding one code must see ONE tab. A page gated on an any-of would show them three,
 * two of them empty beneath their own gate — decision 170's defect arriving as a consequence of a
 * layout change, which is exactly the class §5 keeps finding.
 */
const ME_BASE = {
  id: "u-1",
  email: "someone@ibms.test",
  fullName: "Test Reader",
  organizationId: "org-1",
  organizationName: { en: "Test Office", ar: "مكتب الاختبار" },
  organizationType: "BROKERAGE_OFFICE",
  mfaEnabled: true,
  mustChangePassword: false,
  languagePreference: "EN",
};

async function signIn(page: Page, permissions: string[]) {
  await page.route("**/auth/refresh", (route) =>
    route.fulfill({ status: 200, json: { accessToken: "fake-access-token" } }),
  );
  await page.route("**/auth/me", (route) =>
    route.fulfill({ status: 200, json: { ...ME_BASE, roles: ["X"], permissions } }),
  );
  /*
   * ⚠️ EVERY PANEL'S READ IS ANSWERED EMPTY, deliberately: this spec is about which panel is
   * REACHABLE, and a 403 or a timeout from one of them would make a missing tab ambiguous between
   * «not permitted» and «failed to load».
   */
  for (const path of [
    "http://localhost:4000/rbac/roles",
    "http://localhost:4000/rbac/permissions",
    "http://localhost:4000/admin/users**",
    "http://localhost:4000/admin/duty-segregation**",
    "http://localhost:4000/notifications",
  ]) {
    await page.route(path, (route) => route.fulfill({ status: 200, json: [] }));
  }
}

const TABS = {
  users: "Users",
  roles: "Roles and permissions",
  duty: "Separation of duties",
} as const;

test("🔴 one page, and a reader sees ONLY the tabs their codes open — §5", async ({
  page,
}) => {
  await signIn(page, ["user.manage"]);
  await page.goto("/settings/users");

  const strip = page.getByRole("tablist");
  await expect(strip).toBeVisible();
  await expect(strip.getByRole("tab", { name: TABS.users })).toBeVisible();

  /*
   * ⚠️ ANCHORED ABSENCES. A bare `toHaveCount(0)` cannot tell «correctly withheld» from «never
   * rendered» — it passes against a page that failed to mount, which is the one thing this
   * assertion must not do.
   */
  await expectNone(
    strip.getByRole("tab", { name: TABS.roles }),
    strip.getByRole("tab", { name: TABS.users }),
  );
  await expectNone(
    strip.getByRole("tab", { name: TABS.duty }),
    strip.getByRole("tab", { name: TABS.users }),
  );
});

test("🔴 and the route decides which panel opens — §5", async ({ page }) => {
  /*
   * The three paths are three doors into one page. ⚠️ Asserted per route rather than once, because
   * «the default tab» is exactly the fact that changes silently — and the nav offers all three.
   */
  await signIn(page, [
    "user.manage",
    "role.read",
    "duty-segregation.mode.declare",
  ]);

  for (const [path, label] of [
    ["/settings/users", TABS.users],
    ["/settings/roles", TABS.roles],
    ["/settings/duty-segregation", TABS.duty],
  ] as const) {
    await page.goto(path);
    await expect(
      page.getByRole("tab", { name: label }),
      `${path} opens on ${label}`,
    ).toHaveAttribute("aria-selected", "true");
  }

  // And all three are on the strip for a reader holding all three codes.
  for (const label of Object.values(TABS)) {
    await expect(page.getByRole("tab", { name: label })).toBeVisible();
  }
});

test("🔴 a reader who asks for a panel they do not hold is TOLD, not silently moved — §5", async ({
  page,
}) => {
  /*
   * 🔴 THIS IS THE REGRESSION MY FIRST VERSION OF THE MERGE SHIPPED, and `users.spec.ts` is what
   * caught it: the external auditor holds `internal-controls.view` and not `user.manage`, so
   * asking for `/settings/users` moved them to separation of duties with no word about the list
   * they had asked for. Before the merge they met that screen's own refusal naming `user.manage`.
   *
   * ⟶ Two facts now: this is not yours, and here is what is. ⛔ And the refused panel is still not
   * in the strip — a tab a reader may not open is the control-they-cannot-use the frontend
   * directive forbids.
   */
  await signIn(page, ["internal-controls.view"]);
  await page.goto("/settings/users");

  await expect(page.getByRole("tab", { name: TABS.duty })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  const refused = page.locator("[data-access-refused='users']");
  await expect(refused).toBeVisible();
  await expect(refused).toContainText("user.manage");

  await expectNone(
    page.getByRole("tab", { name: TABS.users }),
    page.getByRole("tab", { name: TABS.duty }),
  );
});

test("⛔ a reader holding none of the three codes gets a heading and ONE refusal — §5", async ({
  page,
}) => {
  /*
   * ⚠️ THE HEADING IS PART OF THE ASSERTION, and `roles.spec.ts` already required it before the
   * merge: a bare sentence on an otherwise empty page does not tell a reader where they are.
   *
   * ⟶ And the sentence is about the panel the ROUTE named. A reader who opened `/settings/users`
   * holding nothing is told about users, not about roles — which is what makes the URL mean
   * something even when it is refused.
   */
  await signIn(page, ["claim.read"]);
  await page.goto("/settings/users");

  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("main")).toContainText("user.manage");
  await expectNone(page.getByRole("tab"), page.getByRole("heading", { level: 1 }));
});

test("the merged screen has no serious/critical accessibility violations @a11y", async ({
  page,
}) => {
  const AxeBuilder = (await import("@axe-core/playwright")).default;
  await signIn(page, ["user.manage", "role.read", "internal-controls.view"]);
  await page.goto("/settings/roles");
  await expect(page.getByRole("tablist")).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    ),
  ).toEqual([]);
});
