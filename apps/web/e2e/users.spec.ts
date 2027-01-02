import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { permissionsForRoles } from "./fixtures/role-permissions";
import { expectNone } from "./support/anchored";
import { anchoredAttributes, anchoredCount, anchoredTexts } from "./support/anchored";
import {
  confirmThrough,
  expectBaseShapedPrimitive,
  useTheme,
  type BaseTheme,
} from "./fixtures/base-style";

/**
 * Office-scoped custom RBAC, PHASE 3 — the unified User/Employee screen.
 *
 * `/settings/users` had NO web e2e coverage at all before this file, which is how
 * a real defect survived the move to id-addressed role assignment: the grant
 * dropdown's options carried the role NAME while `grantRole` posts that value as
 * `roleId`, and the API validates it as a UUID. Every grant an administrator made
 * from that dropdown was a 400. The last test here is the one that would have
 * caught it.
 *
 * The screen is one row per PERSON. `User.employeeId` is unique, and once linked
 * the HR record's four-part official name becomes the display name everywhere —
 * so the link is the organising idea rather than a field on a form, and the state
 * of the link is visible when only one half exists.
 */

const ME_BASE = {
  id: "user-1",
  email: "office.admin@ibms.test",
  fullName: "Office Administrator",
  languagePreference: "EN",
  mfaEnabled: true,
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
};

async function mockAuth(page: Page, roles: string[], language = "EN") {
  await page.route("**/auth/refresh", (route) =>
    route.fulfill({ status: 200, json: { accessToken: "fake-access-token" } }),
  );
  await page.route("**/auth/me", (route) =>
    route.fulfill({
      status: 200,
      json: {
        ...ME_BASE,
        languagePreference: language,
        roles,
        permissions: permissionsForRoles(roles),
      },
    }),
  );
}

const ROLE_CATALOGUE = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    name: "SALES_RELATIONSHIP_OFFICER",
    nameEn: "Sales / Relationship Officer",
    nameAr: "موظف المبيعات وعلاقات العملاء",
    description: null,
    status: "ACTIVE",
  },
  {
    // A role the OFFICE defined. It has no translation key and never will, so its
    // own display names are the only thing standing between an Arabic page and a
    // Latin-script name mid-sentence.
    id: "22222222-2222-4222-8222-222222222222",
    name: "CLAIMS_TRIAGE_DESK",
    nameEn: "Claims Triage Desk",
    nameAr: "مكتب فرز المطالبات",
    description: "First look at every new claim.",
    status: "ACTIVE",
  },
  {
    // RETIRED. The endpoint returns it (an office must be able to reactivate one), and this screen
    // must not OFFER it: permission resolution filters on `role.status = 'ACTIVE'`, so granting it
    // would hand someone a row that reads as access and confers none.
    id: "33333333-3333-4333-8333-333333333333",
    name: "OLD_DESK",
    nameEn: "Old Desk",
    nameAr: "مكتب قديم",
    description: "Retired last year.",
    status: "INACTIVE",
  },
];

/** Three people, covering the three states the unified screen exists to show:
 *  linked with roles, linked with none, and an account with no HR record. */
const USERS = [
  {
    id: "u-linked",
    fullName: "Nadia Haddad",
    email: "nadia@ibms.test",
    isActive: true,
    mfaEnabled: true,
    languagePreference: "AR",
    lastLoginAt: "2026-09-18T08:00:00.000Z",
    accessValidFrom: null,
    accessValidUntil: null,
    createdAt: "2026-01-05T09:00:00.000Z",
    roles: [{ id: ROLE_CATALOGUE[1].id, name: "CLAIMS_TRIAGE_DESK" }],
    employeeId: "emp-1",
  },
  {
    id: "u-no-roles",
    fullName: "Omar Saleh",
    email: "omar@ibms.test",
    isActive: true,
    mfaEnabled: false,
    languagePreference: "AR",
    lastLoginAt: null,
    accessValidFrom: null,
    accessValidUntil: null,
    createdAt: "2026-02-02T09:00:00.000Z",
    roles: [],
    employeeId: "emp-2",
  },
  {
    id: "u-unlinked",
    fullName: "Layla Mansour",
    email: "layla@ibms.test",
    isActive: false,
    mfaEnabled: false,
    languagePreference: "EN",
    lastLoginAt: null,
    accessValidFrom: null,
    accessValidUntil: null,
    createdAt: "2026-03-03T09:00:00.000Z",
    roles: [{ id: ROLE_CATALOGUE[0].id, name: "SALES_RELATIONSHIP_OFFICER" }],
    employeeId: null,
  },
];

const EMPLOYEES = [
  {
    id: "emp-1",
    fullName: "Nadia Ahmad Khalil Haddad",
    givenName: "Nadia",
    fatherName: "Ahmad",
    grandfatherName: "Khalil",
    familyName: "Haddad",
    position: "Claims Officer",
    hireDate: "2020-06-01T00:00:00.000Z",
    terminationDate: null,
    licensedRole: null,
  },
];

async function mockAdmin(page: Page, users: unknown[] = USERS) {
  await page.route("http://localhost:4000/admin/users**", (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    return route.fulfill({ status: 200, json: { users, total: users.length } });
  });
  await page.route("http://localhost:4000/admin/departments", (route) =>
    route.fulfill({
      status: 200,
      json: [{ id: "dept-1", name: "Claims", nameAr: "المطالبات", retiredAt: null }],
    }),
  );
  await page.route("http://localhost:4000/admin/branches", (route) =>
    route.fulfill({
      status: 200,
      json: [{ id: "branch-1", name: "Amman", nameAr: "عمّان", retiredAt: null }],
    }),
  );
  await page.route("http://localhost:4000/employees", (route) =>
    route.fulfill({ status: 200, json: EMPLOYEES }),
  );
  await page.route("http://localhost:4000/rbac/roles", (route) =>
    route.fulfill({ status: 200, json: ROLE_CATALOGUE }),
  );
}

/**
 * THE CREATE BUTTON WAS PERMANENTLY GREY AND NOTHING SAID WHY.
 *
 * `disabled` has always required a department AND a branch, while the only helper line under it
 * talks about ROLES. With either list empty the two selects offer nothing to pick, the button never
 * enables, and the real blocker is never named — which is how this reached the owner as "the create
 * button is broken".
 *
 * The notice is `/employees`' own, reused verbatim in both languages rather than reworded, so there
 * is one answer to one question. The `data-account-blocked` hook is that screen's too.
 */
test("names the missing prerequisite when the office has no departments or branches", async ({
  page,
}) => {
  await mockAuth(page, ["OFFICE_ADMINISTRATOR"]);
  await page.route("http://localhost:4000/admin/users**", (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    return route.fulfill({ status: 200, json: { users: USERS, total: USERS.length } });
  });
  // The whole point: BOTH lists empty, which is what an office created before default org units
  // looked like and what the screen had no words for.
  await page.route("http://localhost:4000/admin/departments", (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route("http://localhost:4000/admin/branches", (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route("http://localhost:4000/employees", (route) =>
    route.fulfill({ status: 200, json: EMPLOYEES }),
  );
  await page.route("http://localhost:4000/rbac/roles", (route) =>
    route.fulfill({ status: 200, json: ROLE_CATALOGUE }),
  );

  await page.goto("/settings/users");

  /*
   * ⟶ THE FORM IS IN A PANEL NOW — owner decision 199 ruling 2, item 8: the users tab «opens on
   * the TABLE», and «+ مستخدم جديد» opens the create form. So this refusal is read where a reader
   * meets it: after asking to create somebody. ⚠️ The claim is unchanged, and it is now also a
   * statement that the panel OPENS, which the old flat render could not make.
   */
  await page.locator('[data-access-create="users"]').click();

  const blocked = page.locator("[data-account-blocked]");
  await expect(blocked).toBeVisible();
  // The sentence names the two things that are missing — not roles, which is what the old helper
  // line said — and carries the way forward as a real link.
  await expect(blocked).toContainText("department");
  await expect(blocked).toContainText("branch");
  await expect(
    blocked.getByRole("link", { name: "Departments & branches" }),
  ).toHaveAttribute("href", "/settings/org-units");
});

test("shows one row per person, with the state of the HR link on each", async ({
  page,
}) => {
  await mockAuth(page, ["OFFICE_ADMINISTRATOR"]);
  await mockAdmin(page);

  await page.goto("/settings/users");
  await expect(page.getByText("nadia@ibms.test")).toBeVisible();

  // Linked: a way into the HR record. Not linked: said plainly, because somebody
  // still owes this person an employee record — and an HR record is where the
  // official four-part name, licensing and training live.
  const linked = page.locator('[data-hr-link="linked"]');
  const unlinked = page.locator('[data-hr-link="none"]');
  await expect(linked).toHaveCount(2);
  await expect(unlinked).toHaveCount(1);
  await expect(linked.first().getByRole("link", { name: "Open record" })).toHaveAttribute(
    "href",
    "/employees/emp-1",
  );
  await expect(page.getByText("No linked employee record")).toBeVisible();
});

test("badges an account with no roles instead of writing 'none'", async ({
  page,
}) => {
  // This stops being a rare state in Phase 3: a new office starts with ONE role,
  // and `POST /auth/signup` has always created accounts with zero. An account with
  // no roles can sign in and reach nothing, which reads as a broken system rather
  // than an unfinished setup.
  await mockAuth(page, ["OFFICE_ADMINISTRATOR"]);
  await mockAdmin(page);

  await page.goto("/settings/users");
  await expect(page.locator("[data-no-roles]")).toHaveCount(1);
  await expect(page.getByText("No roles assigned")).toBeVisible();
  // And only the one account: a row WITH roles must not carry the badge.
  await expect(page.locator("[data-no-roles]")).toHaveText("No roles assigned");
});

test("labels a custom role from the role's own display names, in Arabic", async ({
  page,
}) => {
  // The legacy roles keep their translated labels — real Arabic copy the office
  // did not write. A role an office DEFINES has no translation key, so it falls
  // back to its own `nameAr`, then the machine name. Both are on screen here.
  await mockAuth(page, ["OFFICE_ADMINISTRATOR"], "AR");
  await mockAdmin(page);

  await page.goto("/settings/users");
  // Scoped to the TABLE. Each role label also appears in the provisioning
  // fieldset's checkbox list and in every row's grant dropdown, so an unscoped
  // `getByText` resolves to five elements and says nothing about the cell.
  const nadia = page.locator("tr", { hasText: "nadia@ibms.test" });
  const layla = page.locator("tr", { hasText: "layla@ibms.test" });
  await expect(nadia.getByText("مكتب فرز المطالبات").first()).toBeVisible();
  await expect(
    layla.getByText("موظف المبيعات وعلاقات العملاء").first(),
  ).toBeVisible();
  // The machine name is the LAST resort and must not leak when display names
  // exist — nowhere on the page, dropdowns included.
  await expect(page.getByText("CLAIMS_TRIAGE_DESK")).toHaveCount(0);
});

/**
 * Open one account's management panel.
 *
 * ⟶ OWNER DECISION 199 RULING 2, ITEM 8 moved grant, revoke and disable out of the table cell and
 * into the row's own panel: «one «إدارة» action that opens the row's panel». The acts did not
 * change -- `grantRole` still posts a role ID, a retired role is still not offered -- so these
 * tests keep their claims and reach the controls the way a reader does.
 *
 * ⚠️ KEYED ON `data-manage-user`, NOT on the button's label, because this screen renders in both
 * languages in this very file and a label-taking helper fails an Arabic run with «element(s) not
 * found» -- which reads exactly like a missing control.
 */
async function openManagePanel(page: Page, email: string) {
  const row = page.locator('tr', { hasText: email });
  await row.locator('[data-manage-user]').click();
  const panel = page.locator('[data-testid="user-manage-panel"]');
  await expect(panel).toBeVisible();
  return panel;
}

/* The code is held by nobody until an office gives it, so the live stack can only prove that the block is absent. */
test("the provider's own user is asked for no department and no branch, and a typed day moves nothing under it", async ({
  page,
}) => {
  await mockAuth(page, ["OFFICE_ADMINISTRATOR"]);
  await page.route("**/auth/me", (route) =>
    route.fulfill({
      status: 200,
      json: {
        ...ME_BASE,
        languagePreference: "EN",
        organizationType: "PROVIDER",
        roles: ["OFFICE_ADMINISTRATOR"],
        permissions: permissionsForRoles(["OFFICE_ADMINISTRATOR"]),
      },
    }),
  );
  await mockAdmin(page);
  await page.goto("/settings/users");
  await page.locator('[data-access-create="users"]').click();
  const panel = page.getByTestId("user-create-panel");
  const until = panel.getByLabel("Access ends on");
  await expect(until).toBeVisible();
  await expectNone(panel.getByLabel("Department"), until);
  await expectNone(panel.getByLabel("Branch"), until);
  const before = (await panel.locator("form").boundingBox())!.height;
  await until.fill("2030-01-15");
  await expect(panel).toContainText("2030");
  expect((await panel.locator("form").boundingBox())!.height).toBe(before);
});

test("clearing a lost authenticator asks why, and says what the account is now", async ({
  page,
}) => {
  await mockAuth(page, ["OFFICE_ADMINISTRATOR"], "AR");
  await page.route("**/auth/me", (route) =>
    route.fulfill({
      status: 200,
      json: {
        ...ME_BASE,
        languagePreference: "AR",
        roles: ["OFFICE_ADMINISTRATOR"],
        permissions: [
          ...permissionsForRoles(["OFFICE_ADMINISTRATOR"]),
          "user.mfa.reset",
        ],
      },
    }),
  );
  await mockAdmin(page);
  let body: unknown = null;
  await page.route("**/admin/users/u-no-roles/mfa/reset", (route) => {
    body = route.request().postDataJSON();
    return route.fulfill({ status: 201, json: {} });
  });
  await page.goto("/settings/users");
  const panel = await openManagePanel(page, "omar@ibms.test");
  const block = panel.locator("[data-mfa-reset]");
  await page.getByTestId("mfa-reset-u-no-roles").click();
  await expect(block.locator('[aria-invalid="true"]')).toHaveCount(1);
  expect(body).toBeNull();
  await block.getByRole("textbox").fill("أضاع هاتفه وتحقّقنا منه");
  await page.getByTestId("mfa-reset-u-no-roles").click();
  await expect(page.getByText("أُزيل المُصادِق عن هذا الحساب")).toBeVisible();
  expect(body).toEqual({ reason: "أضاع هاتفه وتحقّقنا منه" });
});

test("grants a role by ID, not by name", async ({ page }) => {
  // The defect this file exists for. `grantRole` posts the dropdown's value as
  // `roleId`, and the API validates it with `@IsUUID()` — so an option carrying
  // the role NAME made every grant a 400, and the dropdown's default (set from
  // the catalogue's first id) matched no option at all.
  await mockAuth(page, ["OFFICE_ADMINISTRATOR"]);
  await mockAdmin(page);
  let granted: unknown = null;
  await page.route(
    "http://localhost:4000/admin/users/u-no-roles/roles",
    async (route) => {
      granted = route.request().postDataJSON();
      return route.fulfill({
        status: 201,
        json: { userId: "u-no-roles", roles: [] },
      });
    },
  );

  await page.goto("/settings/users");
  const row = await openManagePanel(page, "omar@ibms.test");
  await row
    .getByLabel("Role to grant")
    .selectOption({ label: "Claims Triage Desk" });
  await row.getByRole("button", { name: "Grant", exact: true }).click();

  await expect.poll(() => granted).not.toBeNull();
  // A UUID, and specifically the one whose label was chosen.
  expect(granted).toEqual({ roleId: ROLE_CATALOGUE[1].id });
});

test("revokes by the role's id, so a rename between requests cannot mislabel it", async ({
  page,
}) => {
  await mockAuth(page, ["OFFICE_ADMINISTRATOR"]);
  await mockAdmin(page);
  let revoked: unknown = null;
  await page.route(
    "http://localhost:4000/admin/users/u-linked/roles/revoke",
    async (route) => {
      revoked = route.request().postDataJSON();
      return route.fulfill({
        status: 201,
        json: { userId: "u-linked", roles: [] },
      });
    },
  );

  await page.goto("/settings/users");
  const row = page.locator("tr", { hasText: "nadia@ibms.test" });
  await row.getByRole("button", { name: "Revoke" }).click();
  /*
   * ⚠️ A SECOND PRESS SINCE 2026-12-01. Message 65 §2 put a confirm dialog in front of this act:
   * taking a role off somebody changes what they can do on their next request and the grid gives
   * no way back. The ASSERTION below is untouched — it still proves the request carries the
   * role's ID rather than its name, which is what this test is about.
   */
  await confirmThrough(page, "user-role-revoke", "Revoke");

  await expect.poll(() => revoked).not.toBeNull();
  expect(revoked).toEqual({ roleId: ROLE_CATALOGUE[1].id });
});

test("a caller without user.manage sees the list read-only, not a 403 page", async ({
  page,
}) => {
  // `user.manage` is what turns the controls on. The screen itself is reachable by
  // anyone the nav shows it to, and a caller who cannot provision must still get a
  // readable page rather than a wall.
  await mockAuth(page, ["EXTERNAL_AUDITOR"]);
  await page.route("http://localhost:4000/admin/users**", (route) =>
    route.fulfill({
      status: 403,
      json: { code: "PERMISSION_IS_NOT_HELD", statusCode: 403, message: "forbidden" },
    }),
  );

  await page.goto("/settings/users");
  await expect(page.getByText("user.manage", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Grant", exact: true })).toHaveCount(
    0,
  );
});

test("users screen has no serious/critical accessibility violations @a11y", async ({
  page,
}) => {
  await mockAuth(page, ["OFFICE_ADMINISTRATOR"]);
  await mockAdmin(page);

  await page.goto("/settings/users");
  await expect(page.getByText("nadia@ibms.test")).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    ),
  ).toEqual([]);
});

/**
 * The two defects the owner hit on this screen, and the scope line for the new org units.
 */
test("does not offer a RETIRED role to grant, and does not offer one when provisioning", async ({
  page,
}) => {
  await mockAuth(page, ["OFFICE_ADMINISTRATOR"]);
  await mockAdmin(page);
  await page.goto("/settings/users");

  /*
   * ⟶ BOTH CONTROLS ARE IN PANELS NOW (item 8), so both are opened the way a reader opens them.
   * The claim is untouched: a retired role is offered in NEITHER place, because an account
   * created with one would have no access on its first sign-in.
   */
  const panel = await openManagePanel(page, "omar@ibms.test");

  // Positive anchor: the active roles ARE offered, so the absence below is a filter and not an
  // empty screen.
  const grant = panel.locator("[data-grant-select]");
  // The anchor is the SELECT, not its options: an option inside a closed select has no bounding box,
  // so it could never anchor itself.
  const options = await anchoredTexts(grant.locator("option"), grant);
  expect(options.length).toBeGreaterThan(0);
  expect(options.join(" | ")).not.toContain("Old Desk");

  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();

  // The provisioning fieldset too: a new account created with a retired role would have no access
  // on its first sign-in.
  await page.locator('[data-access-create="users"]').click();
  const create = page.locator('[data-testid="user-create-panel"]');
  await expect(create).toBeVisible();
  await expect(create.getByText("Old Desk")).toHaveCount(0);
});

test('a role picked in one row does NOT appear selected in every other row', async ({
  page,
}) => {
  /*
   * ⟶ RE-POINTED FOR ITEM 8, AND THE CLAIM IS STRONGER THAN IT WAS.
   *
   * The defect was ONE shared value rendered inside every row's `<select>`, so picking a role in
   * one row showed it selected in all of them. With the control in the row's own panel there is
   * only ever one `<select>` on screen -- which could make this test vacuous, so it now walks:
   * open row A, pick the other role, CLOSE, open row B, and assert B shows its own default.
   *
   * ⚠️ That is a harder thing to get right than the old version: shared state would survive the
   * close and reappear in B, and nothing but opening a second row can see it.
   */
  await mockAuth(page, ['OFFICE_ADMINISTRATOR']);
  await mockAdmin(page);
  await page.goto('/settings/users');

  const rows = page.locator('[data-manage-user]');
  const count = await anchoredCount(rows);
  expect(
    count,
    'this test needs at least two rows to mean anything',
  ).toBeGreaterThan(1);

  const firstPanel = await openManagePanel(page, 'omar@ibms.test');
  const firstSelect = firstPanel.locator('[data-grant-select]');
  const firstValue = await firstSelect.inputValue();
  const options = await anchoredAttributes(
    firstSelect.locator('option'),
    'value',
    firstSelect,
  );
  const other = options.find((v) => v !== firstValue);
  expect(
    other,
    'the fixture must offer at least two ACTIVE roles',
  ).toBeTruthy();
  await firstSelect.selectOption(other!);
  expect(await firstSelect.inputValue()).toBe(other);

  await page.keyboard.press('Escape');
  await expect(firstPanel).toBeHidden();

  const secondPanel = await openManagePanel(page, 'nadia@ibms.test');
  expect(
    await secondPanel.locator('[data-grant-select]').inputValue(),
    "the second account shows the first account's pick, so the choice is shared state again",
  ).toBe(firstValue);
});

/*
 * 🔴 MESSAGE 53 §1 ITEM 1 — THE CONTROL(S) ON THIS SCREEN THAT THE BASE SHAPE USED TO SKIP.
 *
 * Decision 161 ruling 2's first selector asked only WHETHER a control had an inline style, so a
 * control whose style names a margin, a width or a cursor and nothing else was left to the
 * browser's own default. The rule now reads the property NAMES; see `globals.css`.
 *
 * ⚠️ RUN HERE rather than in `base-style.spec.ts`, on this file's own PROVEN fixtures — message
 * 44 lost a session to an invented fixture that rendered «This page couldn't load» and read
 * exactly like a product defect. ⚠️ And in BOTH themes, because ruling 4 says the presenter
 * shows the LIGHT one, which is why nobody will be looking at the dark one on the day.
 */
for (const theme of ["light", "dark"] as BaseTheme[]) {
  test(`decision 163 §1 — the role-revoke button takes the base shape in ${theme}`, async ({
    page,
  }) => {
    await useTheme(page, theme);
    await mockAuth(page, ["SYSTEM_SECURITY_ADMINISTRATOR"]);
    await mockAdmin(page);
    await page.goto("/settings/users");
    await expect(
      page.getByRole("heading", { name: "Users" }),
    ).toBeVisible();
    /*
     * ⚠️ `expectBaseShapedPrimitive`, NOT `expectLayoutOnlyControl`, SINCE 2026-12-01.
     *
     * This control is the `Button` primitive now (message 65 §2 put a confirm dialog in front of
     * the revoke, which was a one-click act). The old probe asserted the control's inline style
     * names NONE of `background` / `color` / `border` — which is how `globals.css`'s base rule
     * decides whether to apply — and `Button` writes all three by design.
     *
     * ⛔ THE DECISION IS UNCHANGED AND SO IS THE PIXEL. Measured: `Button`'s `secondary` variant
     * and the base rule are the same declarations, because the rule was derived from the variant.
     * The new probe asserts the PAINTED colour still equals `--surface-card` in both themes, and
     * asserts the inline look words ARE present — so a wrong variant fails here rather than
     * silently repainting the control.
     */
    // One row carries a held role, so one revoke control exists; `.first()` names which.
    await expectBaseShapedPrimitive(
      page.getByRole("button", { name: "Revoke" }).first(),
      theme,
      "/settings/users role-revoke button",
    );
  });
}
