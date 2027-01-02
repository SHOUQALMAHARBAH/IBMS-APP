import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { permissionsForRoles } from './fixtures/role-permissions';
import {
  anchoredAttributes,
  anchoredCount,
  expectAbsentWithin,
  expectNone,
} from './support/anchored';

/**
 * Office-scoped custom RBAC, PHASE 3 — the Role screen.
 *
 * The screen the whole rework exists for: an office defining its own roles and
 * deciding what each one can do. Everything asserted here is a decision that was
 * made deliberately and would be invisible in a snapshot:
 *
 *  - `role.read` shows the catalogue; `role.create`/`.update`/`.deactivate` turn the controls
 *    on. Two names, split by the prep step precisely so a caller who may look
 *    but not edit gets a usable read-only screen rather than a 403.
 *  - A system role is read-only, and its retire button is ABSENT rather than
 *    present-and-refused.
 *  - The classify/co-sign pair WARNS and saves anyway. That was an explicit
 *    decision, not a half-built refusal.
 *  - The two MFA attributes are editable, behind a step-up challenge, because
 *    the alternative was every custom role demanding MFA forever.
 */

const ME_BASE = {
  id: 'user-1',
  email: 'office.admin@ibms.test',
  fullName: 'Office Administrator',
  languagePreference: 'EN',
  mfaEnabled: true,
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
};

async function mockAuth(page: Page, roles: string[], language = 'EN') {
  await page.route('**/auth/refresh', (route) =>
    route.fulfill({ status: 200, json: { accessToken: 'fake-access-token' } }),
  );
  await page.route('**/auth/me', (route) =>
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

/**
 * A caller whose permissions are named directly rather than derived from a
 * seeded role.
 *
 * Needed for exactly one case: `role.read` WITHOUT the write codes. No seeded role
 * holds that combination — every holder of `role.read` in the grid also holds
 * the write codes — so the read-only caller is a role an OFFICE would define, which
 * is the entire point of the phase. Deriving it from a legacy role name would be
 * asserting against a role that cannot exist.
 */
async function mockAuthWithPermissions(page: Page, permissions: string[]) {
  await page.route('**/auth/refresh', (route) =>
    route.fulfill({ status: 200, json: { accessToken: 'fake-access-token' } }),
  );
  await page.route('**/auth/me', (route) =>
    route.fulfill({
      status: 200,
      json: { ...ME_BASE, roles: ['CLAIMS_AUDIT_VIEWER'], permissions },
    }),
  );
}

/** Two roles: one the office defined, one the platform did. The pair is the
 *  point — every protection assertion needs both to mean anything. */
const CUSTOM_ROLE = {
  id: 'role-custom',
  name: 'CLAIMS_TRIAGE_DESK',
  nameEn: 'Claims Triage Desk',
  nameAr: 'مكتب فرز المطالبات',
  description: 'First look at every new claim before it reaches an adjuster.',
  status: 'ACTIVE' as const,
  isSystem: false,
  requiresMfaAlways: true,
  requiresHardwareToken: true,
  holderCount: 3,
  permissionCount: 2,
};

const SYSTEM_ROLE = {
  id: 'role-system',
  name: 'OFFICE_ADMINISTRATOR',
  nameEn: 'Office Administrator',
  nameAr: 'مدير المكتب',
  description: "Provisions users and defines the office's own roles.",
  status: 'ACTIVE' as const,
  isSystem: true,
  requiresMfaAlways: true,
  requiresHardwareToken: true,
  holderCount: 1,
  permissionCount: 22,
  // Module 0 item (h). `null` is UNRESTRICTED, which is every role's state until an office sets a
  // scope — so that is what the fixtures carry.
  insuranceLineCategory: null,
  scopeBranchCount: 0,
};

/** The line catalogue the scope section ticks. */
const INSURANCE_LINES = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    code: 'MOTOR_COMPREHENSIVE',
    nameEn: 'Motor comprehensive',
    nameAr: 'تأمين المركبات الشامل',
    category: 'GENERAL',
    isStandard: true,
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    code: 'LIFE_INDIVIDUAL',
    nameEn: 'Individual life',
    nameAr: 'تأمين الحياة الفردي',
    category: 'LIFE',
    isStandard: true,
  },
];

const CATALOGUE = [
  {
    code: 'claim.read',
    module: 'claims',
    description: 'View a claim and its documents',
  },
  {
    code: 'claim.register',
    module: 'claims',
    description: 'Register a notified claim',
  },
  {
    code: 'incident.classify',
    module: 'compliance-risk',
    description: 'Classify a security incident',
  },
  {
    code: 'incident.classification.co-sign',
    module: 'compliance-risk',
    description: 'Countersign an incident classification',
  },
];

async function mockRoles(
  page: Page,
  options: {
    grants?: string[];
    roles?: unknown[];
    /** Module 0 item (h) — pre-set the scope so the section can be read in each state. */
    scopeCategory?: 'GENERAL' | 'LIFE' | null;
    scopeLineIds?: string[];
  } = {},
) {
  const roles = options.roles ?? [CUSTOM_ROLE, SYSTEM_ROLE];
  await page.route('http://localhost:4000/rbac/roles', (route) =>
    route.fulfill({ status: 200, json: roles }),
  );
  await page.route('http://localhost:4000/rbac/permissions', (route) =>
    route.fulfill({ status: 200, json: CATALOGUE }),
  );
  // Named with the API ORIGIN: a bare `**/insurance-lines` also matches a page path that shares the
  // noun, and Playwright then serves the mocked JSON as the document — item (e) was bitten by that.
  await page.route('http://localhost:4000/insurance-lines**', (route) =>
    route.fulfill({ status: 200, json: INSURANCE_LINES }),
  );
  await page.route(
    `http://localhost:4000/rbac/roles/${CUSTOM_ROLE.id}`,
    (route) =>
      route.fulfill({
        status: 200,
        json: {
          ...CUSTOM_ROLE,
          permissionCodes: options.grants ?? ['claim.read', 'claim.register'],
          // Module 0 item (h): the DETAIL read carries the branch ids so the matrix can pre-tick.
          scopeLineIds: options.scopeLineIds ?? [],
          scopeOfficeLineIds: [],
          insuranceLineCategory: options.scopeCategory ?? null,
        },
      }),
  );
  await page.route(
    `http://localhost:4000/rbac/roles/${SYSTEM_ROLE.id}`,
    (route) =>
      route.fulfill({
        status: 200,
        json: {
          ...SYSTEM_ROLE,
          permissionCodes: ['user.manage'],
          scopeLineIds: [],
          scopeOfficeLineIds: [],
        },
      }),
  );
}
/**
 * Open the role-creation panel.
 *
 * ⟶ OWNER DECISION 199 RULING 2, ITEM 8: «Roles tab: opens on the LIST of roles. «+ دور جديد»
 * opens the form.» The form's CONTENT is unchanged -- the generated machine name, the permission
 * matrix inside it, the one-request creation -- so every claim below is intact and each test now
 * reaches the form the way a reader does.
 *
 * ⚠️ KEYED ON `data-access-create`, NOT on the button's label: several tests in this file run the
 * screen in ARABIC, and a label-taking helper fails there with «element(s) not found», which
 * reads exactly like a missing control.
 */
async function openRoleCreate(page: Page) {
  await page.locator('[data-access-create="roles"]').click();
  await expect(page.locator('[data-testid="role-create-panel"]')).toBeVisible();
}


test("lists the office's own roles, retired ones included, with holder counts", async ({
  page,
}) => {
  await mockAuth(page, ['OFFICE_ADMINISTRATOR']);
  await mockRoles(page, {
    roles: [
      CUSTOM_ROLE,
      SYSTEM_ROLE,
      {
        ...CUSTOM_ROLE,
        id: 'role-retired',
        name: 'SEASONAL_TEMP',
        nameEn: 'Seasonal Temp',
        status: 'INACTIVE',
        holderCount: 0,
      },
    ],
  });

  await page.goto('/settings/roles');
  await expect(
    page.getByRole('tab', { name: 'Roles and permissions' }),
  ).toBeVisible();

  // A retired role MUST be listed: deactivating is the only removal there is, and
  // a screen that hid retired roles would leave an office unable to reactivate
  // one — the only way back.
  await expect(page.locator('[data-role="SEASONAL_TEMP"]')).toHaveCount(1);
  await expect(
    page.locator('[data-role="SEASONAL_TEMP"] [data-status="INACTIVE"]'),
  ).toHaveCount(1);
  await expect(
    page.locator('[data-role="SEASONAL_TEMP"]').getByRole('button', {
      name: 'Reactivate',
    }),
  ).toHaveCount(1);

  // The holder count is what makes retiring a role an informed decision.
  await expect(
    page.locator('[data-role="CLAIMS_TRIAGE_DESK"]').getByText('3', {
      exact: true,
    }),
  ).toHaveCount(1);
});

test('role.read alone renders the catalogue with no editing controls', async ({
  page,
}) => {
  // The reason the write codes were split out of it. A caller who may audit the
  // office's roles but not change them is a real caller, and must get a usable
  // screen rather than a 403 or a row of buttons that fail.
  await mockAuthWithPermissions(page, ['role.read', 'permission.read']);
  await page.route('http://localhost:4000/rbac/roles', (route) =>
    route.fulfill({ status: 200, json: [CUSTOM_ROLE, SYSTEM_ROLE] }),
  );
  await page.route('http://localhost:4000/rbac/permissions', (route) =>
    route.fulfill({ status: 200, json: CATALOGUE }),
  );

  await page.goto('/settings/roles');
  await expect(page.locator('[data-role="CLAIMS_TRIAGE_DESK"]')).toHaveCount(1);

  await expect(
    page.getByRole('heading', { name: 'Create a role' }),
  ).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Permissions' })).toHaveCount(
    0,
  );
  await expect(page.getByRole('button', { name: 'Retire role' })).toHaveCount(
    0,
  );
});

test('a system role is read-only, and its retire button is absent rather than refused', async ({
  page,
}) => {
  await mockAuth(page, ['OFFICE_ADMINISTRATOR']);
  await mockRoles(page);

  await page.goto('/settings/roles');

  // The badge explains itself on hover — `isSystem` grants nothing, and saying
  // so where an administrator reads it is the only defence against the flag being
  // understood as a privilege.
  const systemRow = page.locator('[data-role="OFFICE_ADMINISTRATOR"]');
  await expect(systemRow.locator('[data-system-badge]')).toHaveCount(1);
  await expect(
    systemRow.getByRole('button', { name: 'Retire role' }),
  ).toHaveCount(0);
  // The office's own role keeps its button.
  await expect(
    page
      .locator('[data-role="CLAIMS_TRIAGE_DESK"]')
      .getByRole('button', { name: 'Retire role' }),
  ).toHaveCount(1);

  await systemRow.getByRole('button', { name: 'Permissions' }).click();
  await expect(
    page.locator('[data-matrix-for="OFFICE_ADMINISTRATOR"]'),
  ).toHaveCount(1);
  await expect(page.getByText('This is a system role')).toBeVisible();
  // Every checkbox disabled, and no save control at all.
  const boxes = page.locator(
    '[data-matrix-for] input[type="checkbox"][data-code]',
  );
  await expect(boxes).toHaveCount(CATALOGUE.length);
  for (let i = 0; i < CATALOGUE.length; i += 1) {
    await expect(boxes.nth(i)).toBeDisabled();
  }
  await expect(
    page.getByRole('button', { name: 'Save permissions' }),
  ).toHaveCount(0);
});

test('saves the whole grant set at once, grouped by module', async ({
  page,
}) => {
  await mockAuth(page, ['OFFICE_ADMINISTRATOR']);
  await mockRoles(page);
  let saved: string[] | null = null;
  await page.route(
    `http://localhost:4000/rbac/roles/${CUSTOM_ROLE.id}/permissions`,
    async (route) => {
      saved = (route.request().postDataJSON() as { permissionCodes: string[] })
        .permissionCodes;
      return route.fulfill({ status: 200, json: { ok: true } });
    },
  );

  await page.goto('/settings/roles');
  await page
    .locator('[data-role="CLAIMS_TRIAGE_DESK"]')
    .getByRole('button', { name: 'Permissions' })
    .click();

  // Grouped by module, and each module is now a collapsible section carrying its own count — the
  // matrix renders 186 permissions in the real catalogue, so it opens collapsed and nobody scrolls
  // 159 lines to see what a role holds. The module headings are `summary` elements now, not `h3`s.
  const matrix = page.locator('[data-matrix-for] [data-permission-matrix]');
  await expect(matrix.locator('details[data-module="claims"]')).toBeVisible();
  await expect(
    matrix.locator('details[data-module="compliance-risk"]'),
  ).toBeVisible();
  // The permanent summary answers "what can this role do?" without expanding anything.
  await expect(matrix.locator('[data-matrix-summary]')).toContainText('2 of 4');

  // Add one, remove one — then the PUT must carry the state the screen believes, not a delta. The
  // modules have to be opened first, which is the collapsed default working as intended.
  await matrix
    .locator('details[data-module="compliance-risk"] summary')
    .click();
  await matrix.locator('details[data-module="claims"] summary').click();
  await matrix.locator('[data-code="incident.classify"]').check();
  await matrix.locator('[data-code="claim.register"]').uncheck();
  await page.getByRole('button', { name: 'Save permissions' }).click();
  await expect(page.getByText('Permissions saved.')).toBeVisible();

  expect(saved).not.toBeNull();
  expect([...(saved as unknown as string[])].sort()).toEqual([
    'claim.read',
    'incident.classify',
  ]);
});

test('warns — and still saves — when one role both classifies and co-signs', async ({
  page,
}) => {
  // The decision this test exists to pin down. A small office may legitimately
  // want one role for both, and `assertDifferentActors` still refuses a co-sign
  // by whoever recorded the classification, so instance-level independence holds
  // however the roles are arranged. The warning exists because role-level
  // independence becomes a configuration choice in this phase, and a choice
  // nobody was told about is not a choice.
  await mockAuth(page, ['OFFICE_ADMINISTRATOR']);
  await mockRoles(page, { grants: ['incident.classify'] });
  let saved: string[] | null = null;
  await page.route(
    `http://localhost:4000/rbac/roles/${CUSTOM_ROLE.id}/permissions`,
    async (route) => {
      saved = (route.request().postDataJSON() as { permissionCodes: string[] })
        .permissionCodes;
      return route.fulfill({ status: 200, json: { ok: true } });
    },
  );

  await page.goto('/settings/roles');
  await page
    .locator('[data-role="CLAIMS_TRIAGE_DESK"]')
    .getByRole('button', { name: 'Permissions' })
    .click();

  // One half checked: no warning yet.
  await expect(page.locator('[data-segregation-warning]')).toHaveCount(0);

  // Scoped to the edit panel and opened first: the page now has a matrix in the creation form too,
  // so an unscoped `[data-code]` matches twice, and modules start collapsed by design.
  await page
    .locator('[data-matrix-for] details[data-module="compliance-risk"] summary')
    .click();
  await page
    .locator('[data-matrix-for] [data-code="incident.classification.co-sign"]')
    .check();
  await expect(page.locator('[data-segregation-warning]')).toHaveCount(1);
  await expect(
    page.getByText('classifies an incident and co-signs'),
  ).toBeVisible();

  // And it saves anyway — a warning, never a refusal.
  await page.getByRole('button', { name: 'Save permissions' }).click();
  await expect(page.getByText('Permissions saved.')).toBeVisible();
  expect([...(saved as unknown as string[])].sort()).toEqual([
    'incident.classification.co-sign',
    'incident.classify',
  ]);
});

test('the MFA attributes are editable, and only after a step-up challenge', async ({
  page,
}) => {
  // Finding F5. Not exposing these would leave every custom role demanding MFA on
  // every login forever, pushing offices back onto the legacy roles and defeating
  // the point of the phase. Exposing them lets an administrator RELAX a security
  // control from a screen — so the endpoint carries `@RequireStepUp()`, and this
  // screen is its first consumer anywhere in the app.
  await mockAuth(page, ['OFFICE_ADMINISTRATOR']);
  await mockRoles(page);
  let stepUpBody: unknown = null;
  let attributes: unknown = null;
  await page.route('http://localhost:4000/auth/step-up', async (route) => {
    stepUpBody = route.request().postDataJSON();
    return route.fulfill({ status: 201, json: {} });
  });
  await page.route(
    `http://localhost:4000/rbac/roles/${CUSTOM_ROLE.id}/security-attributes`,
    async (route) => {
      // What the api answers a session whose last confirmation is older than the office's limit.
      if (stepUpBody === null) {
        return route.fulfill({
          status: 403,
          json: { code: 'STEP_UP_REQUIRED', message: 'x' },
        });
      }
      attributes = route.request().postDataJSON();
      return route.fulfill({
        status: 200,
        json: { ...CUSTOM_ROLE, requiresMfaAlways: false },
      });
    },
  );

  await page.goto('/settings/roles');
  await page
    .locator('[data-role="CLAIMS_TRIAGE_DESK"]')
    .getByRole('button', { name: 'Permissions' })
    .click();

  // Relax the strict default, then save: the challenge appears BEFORE the write.
  await page.getByLabel('Always require MFA').uncheck();
  await page.getByRole('button', { name: 'Save security attributes' }).click();
  await expect(page.locator('[data-identity="step-up"]')).toHaveCount(1);
  expect(attributes, 'nothing may be written before the challenge').toBeNull();

  await page.getByLabel('Password').fill('Correct-Horse-Battery-Staple-9');
  // This account has an authenticator, so its code is asked for too.
  await page.getByLabel('Authentication code').fill('123456');
  await page.getByRole('button', { name: 'Confirm and continue' }).click();

  await expect.poll(() => attributes).not.toBeNull();
  expect(stepUpBody).toMatchObject({
    password: 'Correct-Horse-Battery-Staple-9',
  });
  expect(attributes).toEqual({
    requiresMfaAlways: false,
    requiresHardwareToken: true,
  });
  // The challenge closes on success.
  await expect(page.locator('[data-identity="step-up"]')).toHaveCount(0);
});

test('the last-administrator refusal shows her sentence - the reason is lost', async ({
  page,
}) => {
  // The API refuses to retire the last role granting user administration, under an
  // advisory lock, and its message says what to do instead. Replacing that with
  // "could not load roles" would leave an administrator with no idea why the
  // button did nothing.
  await mockAuth(page, ['OFFICE_ADMINISTRATOR']);
  await mockRoles(page);
  const refusal =
    'Refusing to retire the last role that grants user administration — grant user.manage to another role first.';
  await page.route(
    `http://localhost:4000/rbac/roles/${CUSTOM_ROLE.id}/retire`,
    (route) =>
      route.fulfill({
        status: 422,
        json: { statusCode: 422, message: refusal },
      }),
  );

  await page.goto('/settings/roles');
  await page
    .locator('[data-role="CLAIMS_TRIAGE_DESK"]')
    .getByRole('button', { name: 'Retire role' })
    .click();
  await expect(
    /*
     * 🔴 CORRECTED BY OWNER DECISION 172 — THIS ASSERTED THE SERVER'S OWN ENGLISH «verbatim», which
     * is what its own name says. ⚠️ And the loss is real: that refusal explains WHY the role cannot
     * be retired, which is the whole point of a last-administrator guard. Reported; the repair is a
     * code on that refusal.
     */
    page.getByText('Something went wrong — try again.'),
  ).toBeVisible();
});

test('a permission save that would remove the last administrator shows her sentence', async ({
  page,
}) => {
  // The FOURTH route to the administrator lockout, and the one this screen opens:
  // unchecking `user.manage` does not look like an access action, but it takes the
  // capability away exactly as a revoke does. A different handler from the retire
  // button above, so its own test — and the API's message, not a generic one,
  // because it says what to do instead.
  await mockAuth(page, ['OFFICE_ADMINISTRATOR']);
  await mockRoles(page);
  const refusal =
    'Refusing to remove user administration from the last role whose holders have it — nobody would be able to grant it back. Give another role that permission, and somebody that role, first.';
  await page.route(
    `http://localhost:4000/rbac/roles/${CUSTOM_ROLE.id}/permissions`,
    (route) =>
      route.fulfill({
        status: 422,
        json: { statusCode: 422, message: refusal },
      }),
  );

  await page.goto('/settings/roles');
  await page
    .locator('[data-role="CLAIMS_TRIAGE_DESK"]')
    .getByRole('button', { name: 'Permissions' })
    .click();
  await page.getByRole('button', { name: 'Save permissions' }).click();

  /*
   * 🔴 CORRECTED BY OWNER DECISION 172 — the api's own English. ⚠️ Same loss as the test above, and
   * reported with it.
   */
  await expect(page.getByText('Something went wrong — try again.')).toBeVisible();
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
  await expectAbsentWithin(page.locator('main'), (scope) =>
    scope.getByText('last role whose holders have it'),
  );
  // And the save is NOT reported as having succeeded.
  await expect(page.getByText('Permissions saved.')).toHaveCount(0);
});

test('creates a role the office named itself', async ({ page }) => {
  await mockAuth(page, ['OFFICE_ADMINISTRATOR']);
  await mockRoles(page);
  let created: unknown = null;
  await page.route('http://localhost:4000/rbac/roles', async (route) => {
    if (route.request().method() === 'POST') {
      created = route.request().postDataJSON();
      return route.fulfill({ status: 201, json: CUSTOM_ROLE });
    }
    return route.fulfill({ status: 200, json: [CUSTOM_ROLE, SYSTEM_ROLE] });
  });

  await page.goto('/settings/roles');
  await openRoleCreate(page);
  // The machine name is no longer typed — it is generated from the English name and shown read-only.
  // Owner decision, 2026-09-24: an office administrator must not be asked to invent an immutable
  // identifier that lands in the audit log.
  await page.getByLabel('Name (English)').fill('Renewals Desk');
  await page.getByLabel('Name (Arabic)').fill('مكتب التجديدات');
  await page.getByRole('button', { name: 'Create role' }).click();

  await expect.poll(() => created).not.toBeNull();
  expect(created).toMatchObject({
    // Generated from "Renewals Desk", not typed.
    name: 'RENEWALS_DESK',
    nameEn: 'Renewals Desk',
    nameAr: 'مكتب التجديدات',
  });
});

test("renders a custom role's Arabic display name on an Arabic page", async ({
  page,
}) => {
  // A role an office defines has no translation key and never will, so the
  // bilingual display names stored ON the role are the only thing standing
  // between an Arabic page and a Latin-script name mid-sentence. The legacy roles
  // keep their translated labels, which is why both are checked here.
  await mockAuth(page, ['OFFICE_ADMINISTRATOR'], 'AR');
  await mockRoles(page);

  await page.goto('/settings/roles');
  await expect(page.getByText('مكتب فرز المطالبات')).toBeVisible();
  await expect(page.getByText('Claims Triage Desk')).toHaveCount(0);
});

test('roles screen has no serious/critical accessibility violations @a11y', async ({
  page,
}) => {
  await mockAuth(page, ['OFFICE_ADMINISTRATOR']);
  await mockRoles(page);

  await page.goto('/settings/roles');
  await expect(
    page.getByRole('tab', { name: 'Roles and permissions' }),
  ).toBeVisible();
  const list = await new AxeBuilder({ page }).analyze();
  expect(
    list.violations.filter(
      (v) => v.impact === 'serious' || v.impact === 'critical',
    ),
  ).toEqual([]);

  await page
    .locator('[data-role="CLAIMS_TRIAGE_DESK"]')
    .getByRole('button', { name: 'Permissions' })
    .click();
  await expect(page.locator('[data-matrix-for]')).toHaveCount(1);
  const matrix = await new AxeBuilder({ page }).analyze();
  expect(
    matrix.violations.filter(
      (v) => v.impact === 'serious' || v.impact === 'critical',
    ),
  ).toEqual([]);
});

/**
 * The owner reported this screen rendering blank, and 454 green Playwright tests had not caught a
 * screen that renders nothing — because a navigation test that stops at the href shares the
 * assumption it should be checking.
 *
 * These two assert CONTENT. Neither asserts a status code and neither asserts an href.
 */
test("shows the office's roles as CONTENT — a heading and real rows, not just a reachable route", async ({
  page,
}) => {
  await mockAuth(page, ['OFFICE_ADMINISTRATOR']);
  await mockRoles(page);
  await page.goto('/settings/roles');

  // The heading alone is not evidence the screen works: it renders before any data arrives, which
  // is exactly how a blank-looking screen still passes a smoke test.
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('tbody tr')).not.toHaveCount(0);
  await expect(page.locator(`[data-role="${CUSTOM_ROLE.name}"]`)).toBeVisible();
});

test('a caller who cannot read roles is TOLD so, rather than left on a near-empty screen', async ({
  page,
}) => {
  // Holding nothing relevant. The client knows this before it asks the API, so it never asks — and
  // the no-permission message lived only in the failed-request path, which therefore never ran.
  // Result: a heading, one sentence of intro, and nothing else: no table, no empty state, no
  // explanation. The requirement is explicit — no screen leaves a person facing a blank page.
  await mockAuthWithPermissions(page, ['claim.read']);
  await page.goto('/settings/roles');

  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  // Scoped to `main`, and to the sentence itself. The first version of this test asserted a
  // page-wide role=status|alert and PASSED on cb24c60 — satisfied by an empty-text live region
  // outside the content area, while `main` held 157 characters of heading and intro and nothing
  // else. A test that can be satisfied from outside the screen is not testing the screen.
  await expect(
    page.locator('main').getByText(/role\.read|صلاحية role\.read/),
  ).toBeVisible();
  await expect(page.locator('tbody tr')).toHaveCount(0);
});

test('says so when the API answers with something it cannot parse', async ({
  page,
}) => {
  // The reported symptom shape: 200, a body that is not JSON (an HTML page document), nothing to
  // render. A screen that cannot parse a response must say so, not fall silent.
  await mockAuth(page, ['OFFICE_ADMINISTRATOR']);
  await page.route('http://localhost:4000/rbac/roles', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: '<!doctype html><html></html>',
    }),
  );
  await page.route('http://localhost:4000/rbac/permissions', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.goto('/settings/roles');

  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  // SCOPED to the roles list's own error, not a page-wide text match. This screen has TWO error surfaces —
  // the roles list and the duty-segregation readiness panel — so a loose `/Could not load/i` is ambiguous
  // BY CONSTRUCTION. It passed only because the second one happened to be phrased passively ("the list …
  // could not be loaded"); a rule-7 fix that made it active, like its 104 siblings, turned the assertion
  // into a strict-mode violation. Weakening the regex would have let it pass on the wrong element.
  await expect(page.getByTestId('roles-load-error')).toBeVisible();
  await expect(page.getByTestId('roles-load-error')).toContainText(
    /تعذّر تحميل الأدوار|Could not load roles/i,
  );
});

/**
 * Piece 2: permissions belong to CREATION, the machine name is generated, and delete is immediate.
 *
 * Every test here asserts what a person sees or what the API was asked to store — not a status code.
 */
test('creation carries the permissions with it, in ONE request', async ({
  page,
}) => {
  await mockAuth(page, ['OFFICE_ADMINISTRATOR']);
  await mockRoles(page);

  let posted: Record<string, unknown> | null = null;
  await page.route('http://localhost:4000/rbac/roles', async (route) => {
    if (route.request().method() !== 'POST') {
      return route.fulfill({ status: 200, json: [CUSTOM_ROLE, SYSTEM_ROLE] });
    }
    posted = route.request().postDataJSON() as Record<string, unknown>;
    return route.fulfill({
      status: 201,
      json: { ...CUSTOM_ROLE, id: 'role-new' },
    });
  });

  await page.goto('/settings/roles');
  await openRoleCreate(page);
  // Scoped to the creation form: the edit panel carries its own English/Arabic name fields, so an
  // unscoped label query matches twice once a role is open.
  await page.locator('[data-create-name-en]').fill('Claims Triage Desk');
  await page.locator('[data-create-name-ar]').fill('مكتب فرز المطالبات');

  // The matrix is INSIDE the creation form.
  const matrix = page.locator('form [data-permission-matrix]');
  await expect(matrix).toBeVisible();
  await matrix.locator('[data-module="claims"]').locator('summary').click();
  const firstCode = matrix
    .locator('[data-module="claims"] input[type=checkbox]')
    .first();
  await firstCode.check();

  await page.getByRole('button', { name: /Create role|إنشاء الدور/ }).click();
  await expect.poll(() => posted !== null).toBe(true);

  const body = posted as unknown as { name: string; permissionCodes: string[] };
  // The machine name was GENERATED from the English name, not typed.
  expect(body.name).toBe('CLAIMS_TRIAGE_DESK');
  // And the permissions travelled with it.
  expect(body.permissionCodes.length).toBeGreaterThan(0);
});

/**
 * 🔴 OWNER DECISION 164 RULING 1 — THE ROLE-CREATED CONFIRMATION, SEEN.
 *
 * Her walk found that pressing «إنشاء الدور» said nothing at all, and decision 163 ruling 5 asked
 * for a shipped sentence or nothing. There was none; decision 164 gives «تم إنشاء الدور بنجاح».
 *
 * Driven in ARABIC, because the Arabic is the ratified half — the English comes from her paper's
 * engineer section and is the weaker provenance.
 *
 * Every assertion here is a property of her ruling rather than of the implementation:
 *
 *   - the sentence is on screen after the act, and NOT before it (non-vacuity);
 *   - it is announced — `role="status"`, so a screen reader reaches it politely;
 *   - it does NOT block: the form's own controls stay usable while it shows.
 */
test('decision 164 — creating a role shows «تم إنشاء الدور بنجاح», announced and non-blocking', async ({
  page,
}) => {
  await mockAuth(page, ['OFFICE_ADMINISTRATOR'], 'AR');
  await mockRoles(page);

  await page.route('http://localhost:4000/rbac/roles', async (route) => {
    if (route.request().method() !== 'POST') {
      return route.fulfill({ status: 200, json: [CUSTOM_ROLE, SYSTEM_ROLE] });
    }
    return route.fulfill({
      status: 201,
      json: { ...CUSTOM_ROLE, id: 'role-new' },
    });
  });

  await page.goto('/settings/roles');
  await openRoleCreate(page);

  const toast = page.locator('[data-testid="role-created-toast"]');

  /*
   * NON-VACUITY FIRST — and ⚠️ THROUGH `expectNone`, WHICH A GUARD INSISTED ON AND WAS RIGHT.
   *
   * The first version wrote `await expect(toast).toHaveCount(0)` straight after `goto()`, and
   * `test/e2e-anchored-reads.test.ts` failed it by name: an absence satisfied by a page that has
   * not rendered cannot tell «the toast is correctly absent» from «the screen never loaded». The
   * anchor is the creation form's own English-name field, which is OUTSIDE the set under test —
   * an empty set cannot vouch for itself.
   */
  const nameEn = page.locator('[data-create-name-en]');
  await expectNone(toast, nameEn);

  await nameEn.fill('Claims Triage Desk');
  await page.locator('[data-create-name-ar]').fill('مكتب فرز المطالبات');

  const create = page.getByRole('button', {
    name: /Create role|إنشاء الدور/,
  });
  await create.click();

  // HER SENTENCE, byte-for-byte. `decision-164.strings.test.ts` is what pins it to her paper;
  // this is what proves a person sees it.
  await expect(toast).toContainText('تم إنشاء الدور بنجاح');

  // ⛔ AND NO FULL STOP. `roleDeleted` on this same screen carries one and hers does not, so a
  // «tidied» sentence would be caught here as well as in the unit pin.
  await expect(toast).not.toContainText('تم إنشاء الدور بنجاح.');

  // ANNOUNCED. `ActionStatus` owns the role, and the toast composes it rather than declaring a
  // second one — a nested `role="status"` would read the sentence twice.
  await expect(
    page.locator('[data-testid="role-created-toast-outcome"]'),
  ).toHaveAttribute('role', 'status');

  /*
   * ⛔ NOT BLOCKING — «لا تمنع الشاشة ولا تحتاج كبسة».
   *
   * 🔴 AND THE FIRST VERSION ASSERTED THIS WRONG, which the full suite caught. It read
   * `await expect(create).toBeEnabled()` — and the create button is legitimately DISABLED after
   * a successful create, because the form CLEARS and an empty English name generates no machine
   * name. So that assertion was about the form's own post-create state and not about the toast
   * at all; it would have failed on a perfectly non-blocking toast and passed on a modal one.
   *
   * ⟶ What «not blocking» actually means here is that the page BEHIND the toast is still usable
   *   and that the confirmation needs no press. Both are asserted: a control on the page is
   *   usable (so nothing traps focus or overlays it), and the toast carries no control.
   *
   * The anchor for that absence is the toast ITSELF, which is the right one — the set under test
   * is the buttons INSIDE it, so the toast is outside that set and its visibility is proven above.
   *
   * 🔴 AND THE FIRST PROOF HAS NOW BEEN WRONG TWICE, IN THE SAME DIRECTION. It read
   * `await expect(nameEn).toBeEditable()` — and walk 2 row 45 CLOSES the panel on success, which
   * is the coordinator's own finding («اللوحة تبقى مفتوحة وتُفرَّغ وتظهر جملة حمراء»), so
   * `[data-create-name-en]` is correctly absent and the assertion failed «element(s) not found».
   *
   * ⚠️ AN ELEMENT INSIDE THE SURFACE THE ACT DISMISSES CANNOT WITNESS THAT THE PAGE BEHIND THE
   * TOAST IS USABLE. The paragraph above records the identical mistake on `create` one version
   * earlier — both times the assertion was about the FORM's post-create state rather than about
   * the toast.
   *
   * ⟶ The witness is the page's own create control, which outlives the panel and is what a reader
   *   presses next. ⛔ The claim is unchanged.
   */
  await expect(page.locator('[data-access-create]')).toBeEnabled();
  await expectNone(toast.getByRole('button'), toast);
});

test('does NOT show the generated machine name, and refuses an unreadable one', async ({
  page,
}) => {
  await mockAuth(page, ['OFFICE_ADMINISTRATOR']);
  await mockRoles(page);
  await page.goto('/settings/roles');
  await openRoleCreate(page);

  const english = page.locator('[data-create-name-en]');

  /*
   * 🔴 THE GENERATED IDENTIFIER IS NO LONGER SHOWN, AND THAT WAS DECIDED — MESSAGE 77.
   *
   * An `<output data-generated-machine-name>` printed `senior_underwriter` as the reader typed,
   * under «nothing is written that she never saw». Every clause held and the conclusion showed a
   * broker a snake_case identifier on a form about naming a role; her own sentence for this
   * screen is that the programmatic name does not belong on it.
   *
   * ⛔ NOTHING ABOUT THE IDENTIFIER CHANGED — still derived from the English name, still
   * immutable, still what lands in every audit row — so what this test asserts now is the
   * REFUSAL, which is the half that protects the reader, and the derivation is pinned by
   * `role-name`'s own unit tests rather than by a label on a screen.
   */
  /* ⚠️ ANCHORED ON THE BOX ITSELF, from the same render — `check:absence`'s own rule: an
     absence with nothing positive before it cannot tell «correctly withheld» from «never
     rendered», and the panel having opened is exactly what makes this absence mean something. */
  await expect(english).toBeVisible();
  await expect(page.locator('[data-generated-machine-name]')).toHaveCount(0);

  await english.fill('Senior Underwriter');
  await expect(page.locator('[data-machine-name-problem]')).toHaveCount(0);

  // Arabic in the English-name field folds to nothing — the measured real-world failure. The form
  // must refuse rather than store an identifier nobody can read back to a role.
  await english.fill('دور جديد');
  await expect(page.locator('[data-machine-name-problem]')).toBeVisible();
  await expect(
    page.getByRole('button', { name: /Create role|إنشاء الدور/ }),
  ).toBeDisabled();

  // Digits alone say nothing about which role this is.
  await english.fill('2024');
  await expect(page.locator('[data-machine-name-problem]')).toBeVisible();

  await english.fill('HR');
  /* ⚠️ Two letters are enough to derive an identifier from, so the sentence goes. */
  await expect(page.locator('[data-machine-name-problem]')).toHaveCount(0);
});

test('the matrix opens collapsed, counts each module, and searches across all of them', async ({
  page,
}) => {
  await mockAuth(page, ['OFFICE_ADMINISTRATOR']);
  await mockRoles(page);
  await page.goto('/settings/roles');
  await openRoleCreate(page);

  const matrix = page.locator('form [data-permission-matrix]');
  // The answer to "what can this role do?" without expanding anything.
  await expect(matrix.locator('[data-matrix-summary]')).toBeVisible();
  const modules = matrix.locator('details[data-module]');
  await expect(modules).not.toHaveCount(0);
  // Collapsed on arrival: no module is open until someone opens it.
  expect(
    (await anchoredAttributes(modules, 'open')).filter((v) => v !== null),
  ).toEqual([]);
  // Every module carries its own count.
  await expect(matrix.locator('[data-module-count]').first()).toBeVisible();

  // Search reaches a permission without knowing which module owns it, and opens what it matched.
  await matrix.locator('[data-matrix-search]').fill('incident.classify');
  await expect(
    matrix.locator('input[data-code="incident.classify"]'),
  ).toBeVisible();
  await matrix.locator('[data-matrix-search]').fill('zzz-nothing-matches');
  await expect(matrix.getByRole('status')).toBeVisible();
});

test('deleting a role withdraws it immediately, and says what that means first', async ({
  page,
}) => {
  await mockAuth(page, ['OFFICE_ADMINISTRATOR']);
  await mockRoles(page);
  let deleted: string | null = null;
  await page.route(
    `http://localhost:4000/rbac/roles/${CUSTOM_ROLE.id}`,
    async (route) => {
      if (route.request().method() === 'DELETE') {
        deleted = CUSTOM_ROLE.id;
        return route.fulfill({ status: 204, body: '' });
      }
      return route.fallback();
    },
  );

  await page.goto('/settings/roles');
  await page.locator(`[data-delete-role="${CUSTOM_ROLE.name}"]`).click();

  /*
   * The confirmation states the two consequences the owner accepted, rather than asking to
   * reassign.
   *
   * 🔴 AND IT IS A DIALOG SINCE 2026-12-22 — walk finding A25: «التأكيد يظهر أعلى الصفحة والموظف
   * في أسفلها — يضغط ولا يرى شيئاً». It was a `<section>` after the table, so a reader at the
   * bottom of a long role list pressed «حذف» and saw nothing. ⟶ `ConfirmButton`.
   *
   * ⛔ THE PROPERTY BELOW IS UNCHANGED — the two consequences are still asserted, and the role is
   * still named. Only where the words live moved.
   */
  const confirm = page.locator('[data-testid^="role-delete-"][role="dialog"]');
  await expect(confirm).toBeVisible();
  await expect(confirm).toContainText(/no reassignment|بلا إعادة إسناد/);
  /* ⚠️ AND THE DIALOG NAMES THE ROLE — by its DISPLAY name, «Claims Triage Desk», not its machine
     name `CLAIMS_TRIAGE_DESK`, which my first draft asserted. That is the heading going through
     `roleLabel`, which is right: «never show an internal id» is this product's own rule, and a
     confirmation that named the machine value would be breaking it at the moment of deletion. */
  await expect(confirm).toContainText(CUSTOM_ROLE.nameEn);
  await confirm.locator('[data-confirm="true"]').click();
  await expect.poll(() => deleted).toBe(CUSTOM_ROLE.id);
});

test('a system role offers no delete control at all', async ({ page }) => {
  await mockAuth(page, ['OFFICE_ADMINISTRATOR']);
  await mockRoles(page);
  await page.goto('/settings/roles');

  // Positive anchor first, so the absence below means something.
  await expect(
    page.locator(`[data-delete-role="${CUSTOM_ROLE.name}"]`),
  ).toBeVisible();
  await expect(
    page.locator(`[data-delete-role="${SYSTEM_ROLE.name}"]`),
  ).toHaveCount(0);
});

/**
 * Part 1 — the four things the owner hit while using the screen. Every one of these asserts what she
 * would see, and each corresponds to a sentence in her feedback.
 */
test('opens on the LIST of roles, with the create form behind a named control', async ({
  page,
}) => {
  /*
   * 🔴 INVERTED, AND THE OLD CLAIM IS KEPT IN THE SAME TEST — owner decision 199 ruling 2, item 8:
   * «Roles tab: opens on the LIST of roles. «+ دور جديد» opens the form.»
   *
   * This used to read «puts the create form ABOVE the table, so adding a role needs no scrolling
   * past it», and it was RIGHT about the comparison it was making: the form had been BELOW the
   * table, so adding a role meant scrolling past every existing one. Ruling 2 settles it a third
   * way — the form is not on the screen until it is asked for, which satisfies the old claim
   * (nothing to scroll past) AND the new one (nothing in the way of the list).
   *
   * ⚠️ IT WOULD HAVE PASSED UNCHANGED, which is why it is rewritten rather than left: once the
   * form opens in a panel docked at the top, its box really is above the table's, so the old
   * assertion was true for a reason that had nothing to do with what it was written to protect.
   */
  await mockAuth(page, ['OFFICE_ADMINISTRATOR']);
  await mockRoles(page);
  await page.goto('/settings/roles');

  /* ⚠️ IDENTIFIED BY THE SLOT THAT SURVIVED, not by the `<output>` that was deliberately
     removed: `data-machine-name-slot` is always rendered on this form — its own comment says
     why, a conditional element in a long child list being a reconciliation hazard — so it is
     the stable way to name «the create form». */
  const createForm = page.locator('form:has([data-machine-name-slot])');
  const table = page.locator('table');

  // The list is what the screen opens on; the form is not on it.
  await expect(table).toBeVisible();
  await expect(createForm).toHaveCount(0);

  // And the named control brings it, so the old claim still holds: nothing is scrolled past.
  await openRoleCreate(page);
  await expect(createForm).toBeVisible();
  const formBox = await createForm.boundingBox();
  const tableBox = await table.boundingBox();
  expect(formBox!.y).toBeLessThanOrEqual(tableBox!.y);
});

test("the row's permissions button opens the editor and shows what that role holds", async ({
  page,
}) => {
  await mockAuth(page, ['OFFICE_ADMINISTRATOR']);
  await mockRoles(page, { grants: ['claim.read', 'claim.register'] });
  await page.goto('/settings/roles');

  // It appeared to "do nothing" because the editor rendered below everything else. Anchored on the
  // row whose button is about to be pressed: otherwise "no editor yet" and "nothing rendered yet"
  // are the same observation.
  await expectNone(
    page.locator('[data-matrix-for]'),
    page.locator(`[data-role="${CUSTOM_ROLE.name}"]`),
  );
  await page
    .locator(`[data-role="${CUSTOM_ROLE.name}"]`)
    .getByRole('button', { name: 'Permissions' })
    .click();

  const editor = page.locator('[data-matrix-for]');
  await expect(editor).toBeVisible();
  // And it shows what the role currently holds, not an empty matrix.
  await expect(editor.locator('[data-matrix-summary]')).toContainText('2 of 4');
  await editor.locator('details[data-module="claims"] summary').click();
  await expect(editor.locator('input[data-code="claim.read"]')).toBeChecked();

  // Above the table, so the click lands somewhere visible.
  const editorBox = await editor.boundingBox();
  const tableBox = await page.locator('table').boundingBox();
  expect(editorBox!.y).toBeLessThan(tableBox!.y);
});

test('the section-level control selects EVERY permission in that section', async ({
  page,
}) => {
  await mockAuth(page, ['OFFICE_ADMINISTRATOR']);
  await mockRoles(page);
  await page.goto('/settings/roles');
  await openRoleCreate(page);

  const matrix = page.locator('form [data-permission-matrix]');
  const claims = matrix.locator('details[data-module="claims"]');
  await claims.locator('summary').click();
  const boxes = claims.locator('input[type=checkbox][data-code]');
  const count = await anchoredCount(boxes);
  expect(count).toBeGreaterThan(1);

  await matrix.locator('[data-select-all="claims"]').check();
  // EVERY one, not the first, and not only the CRUD-shaped rows.
  for (let i = 0; i < count; i += 1) await expect(boxes.nth(i)).toBeChecked();
  await expect(matrix.locator('[data-module-count="claims"]')).toContainText(
    `${count} / ${count}`,
  );

  // And it clears the whole section again.
  await matrix.locator('[data-select-all="claims"]').uncheck();
  for (let i = 0; i < count; i += 1)
    await expect(boxes.nth(i)).not.toBeChecked();
});

test('explains a permission in a line of prose beneath its name, not as the code repeated', async ({
  page,
}) => {
  await mockAuth(page, ['OFFICE_ADMINISTRATOR']);
  await mockRoles(page);
  await page.goto('/settings/roles');
  await openRoleCreate(page);

  const matrix = page.locator('form [data-permission-matrix]');
  await matrix.locator('details[data-module="claims"] summary').click();

  // The slot exists and carries the stored description until the reviewed Arabic line arrives.
  const explanation = matrix.locator('[data-describes="claim.register"]');
  await expect(explanation).toBeVisible();
  const text = (await explanation.innerText()).trim();
  expect(text.length).toBeGreaterThan(0);
  // Not the code restated — that would look like an explanation and say nothing.
  expect(text).not.toBe('claim.register');
});

test('lists the operations that need two people, WORST first', async ({
  page,
}) => {
  // Part 5's first honesty fix. The office found out which operations need two people by being refused
  // halfway through one; this is the list, on the screen where an office arranges exactly that.
  //
  // The ordering is the property. A row saying "nobody can complete this" is the reason the list exists,
  // and the API returns them in registry order — Refund (READY) first — so rendering that order would bury
  // the one row that matters.
  await mockAuth(page, ['OFFICE_ADMINISTRATOR']);
  await mockRoles(page);
  await page.route(
    'http://localhost:4000/rbac/duty-segregation-readiness',
    (route) =>
      route.fulfill({
        status: 200,
        json: [
          {
            entityType: 'Refund',
            pairLabel: 'raisedByUserId / approvedByUserId',
            constraint: 'Refund_maker_checker_distinct',
            checkerPermission: 'refund.approve',
            holderCount: 3,
            status: 'READY',
          },
          {
            entityType: 'DisposalBatch',
            pairLabel: 'nominatedByUserId / dpoApprovedByUserId',
            constraint: 'DisposalBatch_maker_checker_distinct',
            checkerPermission: 'retention.dispose.approve',
            holderCount: 0,
            status: 'NOBODY',
          },
          {
            entityType: 'PolicyChecking',
            pairLabel: 'placedByUserId / checkedByUserId',
            constraint: 'PolicyChecking_maker_checker_distinct',
            checkerPermission: 'policy.check',
            holderCount: 1,
            status: 'SINGLE_HOLDER',
          },
        ],
      }),
  );

  await page.goto('/settings/roles');
  const section = page.locator('[data-duty-segregation]');
  await expect(
    section.getByRole('heading', {
      name: 'Operations that need two different people',
    }),
  ).toBeVisible();

  const statuses = await anchoredAttributes(
    section.locator('[data-duty-row]'),
    'data-duty-row',
    section,
  );
  expect(statuses).toEqual(['NOBODY', 'SINGLE_HOLDER', 'READY']);

  // And each row says what to do about it: the permission a second person needs.
  await expect(section.getByText('retention.dispose.approve')).toBeVisible();
  await expect(
    section.getByText('Cannot be completed', { exact: false }),
  ).toBeVisible();
});

/*
 * MODULE 0 ITEM (h) — THE ROLE'S INSURANCE-LINE SCOPE.
 */

const SCOPE_ROW = '[data-role="CLAIMS_TRIAGE_DESK"]';

test('an unscoped role SAYS it is unrestricted rather than showing a blank field', async ({
  page,
}) => {
  /*
   * § 5 of `docs/decision-role-scope.md` names the cost of NULL-means-everything: a role somebody
   * MEANT to scope and left blank is unrestricted and nothing warns. This sentence is the half that
   * makes it visible — an administrator can disagree with "applies in every insurance type", and
   * cannot disagree with an empty select.
   */
  await mockAuthWithPermissions(page, [
    'role.read',
    'role.update',
    'permission.read',
  ]);
  await mockRoles(page);
  await page.goto('/settings/roles');
  await page
    .locator(SCOPE_ROW)
    .getByRole('button', { name: 'Permissions' })
    .click();

  await expect(page.locator('[data-role-scope-unrestricted]')).toContainText(
    'unrestricted',
  );
  await expect(page.locator('[data-role-scope-unrestricted]')).toContainText(
    'every insurance type',
  );
});

test("choosing a type offers only that type's branches", async ({ page }) => {
  // The branch list is filtered by the catalogue's own category, so a GENERAL-scoped role cannot be
  // given a LIFE branch from the screen at all — the api refuses that contradiction too, which
  // `role-scope.e2e-spec.ts` proves over HTTP, and the screen does not offer the refusal.
  await mockAuthWithPermissions(page, [
    'role.read',
    'role.update',
    'permission.read',
  ]);
  await mockRoles(page);
  await page.goto('/settings/roles');
  await page
    .locator(SCOPE_ROW)
    .getByRole('button', { name: 'Permissions' })
    .click();

  await page
    .getByLabel('Insurance type', { exact: true })
    .selectOption('GENERAL');
  const scope = page.locator('[data-role-scope]');
  await expect(scope).toContainText('Motor comprehensive');
  await expect(scope).not.toContainText('Individual life');

  // Nothing ticked is a real answer and is said out loud rather than left as an empty list.
  await expect(page.locator('[data-role-scope-every-branch]')).toContainText(
    'every branch of this type',
  );
});

test('the unrestricted option sends an explicit NULL, which is what clears a scope', async ({
  page,
}) => {
  /*
   * The api treats an ABSENT `insuranceLineCategory` as "leave the scope alone". If this screen
   * sent `{}` for the unrestricted option, clearing a scope would report success and change
   * nothing — a control that does nothing, which is the worst kind.
   */
  await mockAuthWithPermissions(page, [
    'role.read',
    'role.update',
    'permission.read',
  ]);
  await mockRoles(page, { scopeCategory: 'GENERAL' });
  let body: unknown = null;
  await page.route(
    `http://localhost:4000/rbac/roles/${CUSTOM_ROLE.id}/scope`,
    async (route) => {
      body = route.request().postDataJSON();
      return route.fulfill({
        status: 200,
        json: {
          ...CUSTOM_ROLE,
          permissionCodes: [],
          scopeLineIds: [],
          scopeOfficeLineIds: [],
        },
      });
    },
  );
  await page.goto('/settings/roles');
  await page
    .locator(SCOPE_ROW)
    .getByRole('button', { name: 'Permissions' })
    .click();
  await page.getByLabel('Insurance type', { exact: true }).selectOption('');
  await page.getByRole('button', { name: 'Save scope' }).click();

  await expect
    .poll(() => body)
    .toEqual({
      insuranceLineCategory: null,
      insuranceLineIds: [],
      officeInsuranceLineIds: [],
    });
});

test('a chosen branch is sent as a STANDARD catalogue id, not an office one', async ({
  page,
}) => {
  // The two catalogues are addressed by different fields and exactly one may name a branch, so the
  // screen decides which from the catalogue itself. A standard id in the office slot would be a 404
  // the screen could have avoided.
  await mockAuthWithPermissions(page, [
    'role.read',
    'role.update',
    'permission.read',
  ]);
  await mockRoles(page);
  let body: unknown = null;
  await page.route(
    `http://localhost:4000/rbac/roles/${CUSTOM_ROLE.id}/scope`,
    async (route) => {
      body = route.request().postDataJSON();
      return route.fulfill({
        status: 200,
        json: {
          ...CUSTOM_ROLE,
          permissionCodes: [],
          scopeLineIds: [],
          scopeOfficeLineIds: [],
        },
      });
    },
  );
  await page.goto('/settings/roles');
  await page
    .locator(SCOPE_ROW)
    .getByRole('button', { name: 'Permissions' })
    .click();
  await page
    .getByLabel('Insurance type', { exact: true })
    .selectOption('GENERAL');
  await page.getByText('Motor comprehensive', { exact: true }).click();
  await page.getByRole('button', { name: 'Save scope' }).click();

  await expect
    .poll(() => body)
    .toEqual({
      insuranceLineCategory: 'GENERAL',
      insuranceLineIds: [INSURANCE_LINES[0].id],
      officeInsuranceLineIds: [],
    });
});

/*
 * MODULE 0 ITEM (i) — THE GRANT-REACHABILITY WARNING.
 */

test('warns when a ticked permission opens no screen, and does not block saving', async ({
  page,
}) => {
  /*
   * A WARNING, never a refusal. A grant that opens no screen is often correct — the code may gate a
   * control on a screen reached by another permission (7 do, measured), be exercised by an
   * integration, or have no screen yet. So the sentence says what it knows and the Save button
   * stays live; this test asserts the PAIR, because a test that only checked the warning would pass
   * against an implementation that also blocked.
   */
  await mockAuthWithPermissions(page, [
    'role.read',
    'role.update',
    'permission.read',
  ]);
  // `incident.classify` gates a destination; `claim.read` does too. The catalogue in this fixture is
  // small, so the warning is driven by a code the nav map genuinely does not list.
  await mockRoles(page, { grants: ['claim.read'] });
  await page.goto('/settings/roles');
  await page
    .locator(SCOPE_ROW)
    .getByRole('button', { name: 'Permissions' })
    .click();

  // No warning on a grant that opens a screen.
  await expect(page.locator('[data-unreachable-grants]')).toHaveCount(0);

  // Tick one that opens nothing. `incident.classification.co-sign` is in this screen's catalogue
  // and gates no navigation destination.
  //
  // The module panel has to be OPENED first: the matrix renders each module in a `<details>`, so the
  // checkbox exists in the DOM and is not visible — the click timed out on an element Playwright
  // could resolve but not reach, which reads like a broken selector and is not one.
  await page
    .locator('[data-matrix-for] details[data-module="compliance-risk"] summary')
    .click();
  await page
    .locator('[data-matrix-for] [data-code="incident.classification.co-sign"]')
    .check();
  const warning = page.locator('[data-unreachable-grants]');
  await expect(warning).toContainText('open no screen in the navigation');
  await expect(warning).toContainText('incident.classification.co-sign');
  // It says it is a warning, out loud. A warning that reads like a refusal gets escalated.
  await expect(warning).toContainText('does not block saving');

  // And Save is still available — the half that proves it warns rather than refuses.
  await expect(
    page.getByRole('button', { name: 'Save permissions' }),
  ).toBeEnabled();
});

/*
 * OWNER DECISION 134 — the «إزالة علامة جديدة» button, which is the OTHER half of decision 131.
 *
 * «يعطيها لدور، أو يقرّر فيها». The grant half has always had a control — the checkbox. The
 * ruling half had a route, enforced and e2e-tested, and NO WAY IN FROM THE SCREEN, which is why
 * `unreachable-routes.py` carried it as a declared debt with one Arabic word as the creditor.
 *
 * Asserted here and not only in the api e2e because what was missing was the SCREEN. The api
 * spec proves the mark clears, that a reader without `role.update` is refused, and that another
 * office's row is invisible at the database. None of that is evidence that an administrator can
 * reach it.
 */
test('OWNER DECISION 134 — the dismiss button clears the mark without granting the code', async ({
  page,
}) => {
  await mockAuth(page, ['OFFICE_ADMINISTRATOR']);
  await mockRoles(page);

  // The catalogue answers MARKED first and UNMARKED after the dismissal, which is what the real
  // api does: `isNew` is DERIVED per office from the dismissal row, never stored on the catalogue.
  let dismissed: string | null = null;
  await page.route('http://localhost:4000/rbac/permissions', (route) =>
    route.fulfill({
      status: 200,
      json: CATALOGUE.map((entry) =>
        entry.code === 'incident.classify'
          ? { ...entry, isNew: dismissed !== 'incident.classify' }
          : entry,
      ),
    }),
  );
  await page.route(
    'http://localhost:4000/rbac/permissions/incident.classify/dismiss',
    async (route) => {
      dismissed = 'incident.classify';
      return route.fulfill({
        status: 201,
        json: { code: 'incident.classify', dismissed: true },
      });
    },
  );

  await page.goto('/settings/roles');
  // Whoever comes from the home row is told which ones, and in which section, before opening a role.
  const undecided = page.getByTestId('undecided-permissions');
  await expect(undecided).toContainText('incident.classify');
  await page
    .locator('[data-role="CLAIMS_TRIAGE_DESK"]')
    .getByRole('button', { name: 'Permissions' })
    .click();

  const matrix = page.locator('[data-matrix-for] [data-permission-matrix]');
  await matrix
    .locator('details[data-module="compliance-risk"] summary')
    .click();

  // The badge and the button are ONE statement — «this is new» and «I have looked at it» — so the
  // test reads them together. A button beside no badge would be a control for a decision nobody
  // is being asked to make.
  await expect(
    matrix.locator('[data-new-permission="incident.classify"]'),
  ).toBeVisible();
  const button = matrix.locator('[data-dismiss-new="incident.classify"]');
  await expect(button).toBeVisible();

  await button.click();

  // THE MARK IS GONE, and it is gone because the catalogue was RE-READ. The screen does not flip
  // the flag itself: `isNew` is derived from three facts it does not hold.
  await expect(
    matrix.locator('[data-new-permission="incident.classify"]'),
  ).toHaveCount(0);
  await expect(button).toHaveCount(0);
  expect(dismissed).toBe('incident.classify');
  await expect(undecided).toHaveCount(0);

  /*
   * AND THE CODE IS STILL UNGRANTED AND STILL GRANTABLE — the half that makes this a DECISION
   * rather than a grant. Decision 131's whole point is that the office may say "I have seen this
   * and I am not handing it out"; a dismissal that quietly granted, or that locked the code out
   * of the matrix, would be a different decision from the one she took.
   */
  const checkbox = matrix.locator('[data-code="incident.classify"]');
  await expect(checkbox).not.toBeChecked();
  await expect(checkbox).toBeEnabled();
  await checkbox.check();
  await expect(checkbox).toBeChecked();
});

/*
 * THE SAME CONTROL, ABSENT — and the case is `role.create` WITHOUT `role.update`, not read-only.
 *
 * A read-only caller never reaches the matrix at all (no «Permissions» button), so asserting the
 * dismiss button is absent for them would pass for the wrong reason. The real case is the CREATE
 * form: it renders the same matrix, with the same marks, and is reached on `role.create` — while
 * the dismiss route is gated on `role.update`. `frontend-ux-directive.md` says a control a role
 * cannot use does not exist on their screen, so the page passes the handler to the EDITOR matrix
 * only, and this proves the create matrix renders the mark without the button.
 */
test('OWNER DECISION 134 — the create form shows the mark and no dismiss button', async ({
  page,
}) => {
  await mockAuthWithPermissions(page, [
    'role.read',
    'role.create',
    'permission.read',
  ]);
  await page.route('http://localhost:4000/rbac/roles', (route) =>
    route.fulfill({ status: 200, json: [CUSTOM_ROLE, SYSTEM_ROLE] }),
  );
  await page.route('http://localhost:4000/rbac/permissions', (route) =>
    route.fulfill({
      status: 200,
      json: CATALOGUE.map((entry) =>
        entry.code === 'incident.classify' ? { ...entry, isNew: true } : entry,
      ),
    }),
  );

  await page.goto('/settings/roles');
  await openRoleCreate(page);
  const create = page.locator('[data-permission-matrix]').first();
  await create
    .locator('details[data-module="compliance-risk"] summary')
    .click();

  // The mark IS shown: knowing a code is new is reading, and the create form is where a new role
  // most needs it. Non-vacuity for the assertion below — without this the absence proves nothing.
  await expect(
    create.locator('[data-new-permission="incident.classify"]'),
  ).toBeVisible();
  await expect(
    create.locator('[data-dismiss-new="incident.classify"]'),
  ).toHaveCount(0);
});

/*
 * 🔴 OWNER DECISION 127 — NO PERMISSION CODE REACHES AN ARABIC READER.
 *
 * «ما في رمز صلاحية يظهر للمستخدم في أي شاشة أو رسالة: لكل صلاحية اسم عربي قصير صريح مقتطَع من
 * شرحها.» The matrix was a wall of dotted machine identifiers, and the demo's whole point is an
 * office manager granting a permission in front of the people who will have to use it.
 *
 * Asserted as an ABSENCE over the matrix's own rendered text, ANCHORED twice — the matrix must be
 * visible and it must have rows — because an absence over a scope that never rendered is
 * trivially true, which is how this class of test passes against the defect it names.
 */
test('the Arabic matrix renders names, and not one permission code', async ({
  page,
}) => {
  await mockAuth(page, ['OFFICE_ADMINISTRATOR'], 'AR');
  await mockRoles(page);
  await page.goto('/settings/roles');
  await openRoleCreate(page);

  const matrix = page.locator('form [data-permission-matrix]');
  await expect(matrix).toBeVisible();

  // Open every module: a collapsed matrix hides the very rows this test is about.
  const modules = matrix.locator('details[data-module]');
  await expect(modules).not.toHaveCount(0);
  for (const detail of await modules.all()) {
    await detail.locator('summary').click();
  }
  const rows = matrix.locator('[data-code], [data-crud-family]');
  await expect(rows).not.toHaveCount(0);

  // The NAME is there — «المطالبات · عرض» is `claim.read`, which the fixture renders as a toggle
  // because `claim.register` is not a CRUD verb, so its name comes from its family.
  await expect(matrix).toContainText('المطالبات · عرض');

  // And no code is. Read from the rendered text rather than from a locator, so a code appearing
  // anywhere in the matrix — a label, a heading, a description — fails this.
  const shown = (await matrix.innerText()).trim();
  expect(shown.length).toBeGreaterThan(0);
  for (const code of [
    'claim.read',
    'claim.register',
    'incident.classify',
    'incident.classification.co-sign',
  ]) {
    expect(shown, `the Arabic matrix renders the code ${code}`).not.toContain(
      code,
    );
  }
});

/*
 * The search had to move with the names. It matched the CODE alone, so on an Arabic screen full of
 * Arabic an administrator typing an Arabic word would have found nothing — a search over text that
 * is no longer on the page.
 */
test('the Arabic search finds a row by a word from its name', async ({
  page,
}) => {
  await mockAuth(page, ['OFFICE_ADMINISTRATOR'], 'AR');
  await mockRoles(page);
  await page.goto('/settings/roles');
  await openRoleCreate(page);

  const matrix = page.locator('form [data-permission-matrix]');
  await expect(matrix).toBeVisible();

  // «المطالبات» is the `claim` family's ratified name (annex 144 §٢). Typing it finds the row,
  // which the old code-only search could not do.
  await matrix.locator('[data-matrix-search]').fill('المطالبات');
  await expect(matrix.locator('input[data-code="claim.read"]')).toBeVisible();

  // The code stays matchable: it is what a support conversation names, and keeping the haystack
  // wider than the page costs nothing.
  await matrix.locator('[data-matrix-search]').fill('incident.classify');
  await expect(
    matrix.locator('input[data-code="incident.classify"]'),
  ).toBeVisible();

  // And a word that is in neither still finds nothing, so the search is not matching everything.
  await matrix.locator('[data-matrix-search]').fill('zzz-nothing-matches');
  await expect(matrix.getByRole('status')).toBeVisible();
});

/*
 * 🔴 THE FINAL WALK §ب-١ — A RATIFIED ARABIC NAME IS NOT AN IDENTIFIER.
 *
 * «أسماء الصلاحيات بخطّ الرموز: الحروف العربية متفرّقة («يُقرّ بـأن تـرخـيـص»)». Every name sat
 * inside `<code>` — correct while the name WAS the code, which decision 127 replaced — and a
 * monospace family picked for Latin identifiers has no Arabic face, so the browser falls back
 * glyph by glyph and the letters lose their joins. This is the screen the presenter grants the
 * declaration permission on, in front of the brokers.
 *
 * ⚠️ ASSERTED ON THE ELEMENT AND ON THE COMPUTED FONT, because either alone is weak: a `<span>`
 * that inherited a monospace rule from an ancestor would pass a tag check, and a `<code>`
 * overridden with a proportional `font-family` would pass a font check while still being marked
 * up as an identifier for a screen reader.
 */
test('THE FINAL WALK §ب-١ — the Arabic matrix renders a name as text, not in a code element', async ({
  page,
}) => {
  await mockAuth(page, ['OFFICE_ADMINISTRATOR'], 'AR');
  await mockRoles(page);
  /*
   * ⚠️ A CATALOGUE OF ITS OWN, AND IT IS NOT A CONVENIENCE. Whether a family becomes a CRUD
   * ROW is DERIVED — `MIN_CRUD_CODES` is two verb-shaped codes — and the shared `CATALOGUE`
   * above has exactly one (`claim.read`), so it renders no family header at all and half of
   * this test's subject does not exist on that screen. ⛔ The shared fixture is NOT widened:
   * two tests assert «2 of 4» against its size, and growing it to reach one row here would
   * change what they measure. Registered AFTER `mockRoles`, which is what makes it win.
   */
  await page.route('http://localhost:4000/rbac/permissions', (route) =>
    route.fulfill({
      status: 200,
      json: [
        { code: 'claim.read', module: 'claims', description: 'View a claim' },
        { code: 'claim.update', module: 'claims', description: 'Amend a claim' },
        {
          code: 'claim.register',
          module: 'claims',
          description: 'Register a notified claim',
        },
      ],
    }),
  );
  await page.goto('/settings/roles');
  await openRoleCreate(page);

  const matrix = page.locator('form [data-permission-matrix]');
  await expect(matrix).toBeVisible();
  for (const detail of await matrix.locator('details[data-module]').all()) {
    await detail.locator('summary').click();
  }

  /*
   * A TOGGLE ROW's name and a FAMILY HEADER's name — the two sites the walk named.
   *
   * ⚠️ FOUND BY THEIR ATTRIBUTE RATHER THAN BY A CHOSEN CODE. Which codes become a CRUD family
   * is DERIVED (`MIN_CRUD_CODES`, two verb-shaped codes), so naming one here would pin this test
   * to an arrangement the matrix is free to change — the first version did and failed on
   * `claim`, which has one CRUD verb and so has no family row at all. The counts below are what
   * keep it non-vacuous.
   */
  const toggleName = matrix.locator('[data-permission-name]');
  const familyName = matrix.locator('[data-permission-family-name]');
  await expect(toggleName).not.toHaveCount(0);
  await expect(familyName).not.toHaveCount(0);

  for (const name of [toggleName.first(), familyName.first()]) {
    await expect(name).toBeVisible();
    // POSITIVE FIRST, from the same render: there is a ratified Arabic name in it.
    await expect(name).not.toBeEmpty();
    // ⛔ Not a `<code>`.
    expect(
      await name.evaluate((el) => el.tagName.toLowerCase()),
    ).not.toBe('code');
    // ⛔ And not monospace, however it got there.
    const family = await name.evaluate((el) =>
      getComputedStyle(el).fontFamily.toLowerCase(),
    );
    expect(family, `an Arabic permission name is set in ${family}`).not.toContain(
      'mono',
    );
  }

  // NON-VACUITY, and it is what keeps the rule honest rather than a blanket ban: in ENGLISH
  // `permissionDisplayName` still renders the CODE — the empty cell decision 127 left — and a
  // code IS an identifier, so there the `<code>` element is right.
  await mockAuth(page, ['OFFICE_ADMINISTRATOR'], 'EN');
  await page.goto('/settings/roles');
  await openRoleCreate(page);
  const enMatrix = page.locator('form [data-permission-matrix]');
  await expect(enMatrix).toBeVisible();
  for (const detail of await enMatrix.locator('details[data-module]').all()) {
    await detail.locator('summary').click();
  }
  // Every name on the English screen is still a `<code>`, and there are no name spans at all.
  await expect(enMatrix.locator('code')).not.toHaveCount(0);
  await expect(enMatrix.locator('[data-permission-name]')).toHaveCount(0);
  await expect(enMatrix.locator('[data-permission-family-name]')).toHaveCount(0);
  /* And it really is the CODE in there, which is what makes `<code>` right for that half.
     ⚠️ `claim.register`, the TOGGLE — a code inside a CRUD family is rendered as the family
     string plus its verb label, so `claim.read` never appears as a dotted code anywhere. */
  await expect(enMatrix).toContainText('claim.register');
});

/**
 * 🔴 OWNER DECISION 171 — «أعطِ الشاشة كاملة», ON THE SCREEN.
 *
 * The unit tests prove the rules over a code set; these prove the control EXISTS, is reachable,
 * carries her words, and is absent where it must be. A pin on a pure function cannot see a call
 * site — message 58's lesson, which cost a whole batch of green runs.
 */
test.describe('@screens the per-screen grant control', () => {
  test('carries her phrase, lists screens, and grants one whole', async ({
    page,
  }) => {
    await mockAuth(page, ['OFFICE_ADMINISTRATOR'], 'AR');
    await mockRoles(page);
    await page.goto('/settings/roles');
    await openRoleCreate(page);

    const toggle = page.getByTestId('screen-grants-toggle');
    // Presence first, which anchors the absence asserted below.
    await expect(toggle.first()).toBeVisible();
    await expect(toggle.first()).toHaveText('أعطِ الشاشة كاملة');

    // The list is CLOSED until it is asked for — 86 screens unfolded over a permission matrix is
    // not a screen anybody can read.
    await expectNone(page.getByTestId('screen-grants-list'), toggle.first());

    /*
     * ⚠️ THE PANEL IS CLOSED BEFORE REACHING THE TABLE BEHIND IT. `SidePanel` is a modal, so its
     * backdrop covers the role rows and the next click never finds an element that is «visible,
     * enabled and stable» — it times out, which reads like a missing button. The same call
     * `/operational-pi-risk` records.
     */
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-testid="role-create-panel"]')).toBeHidden();

    await page
      .locator('[data-role="CLAIMS_TRIAGE_DESK"]')
      .getByRole('button', { name: 'الصلاحيات' })
      .click();
    /*
     * 🔴 THE EDIT PANEL'S LIST BY NAME, NOT `.last()` — CI ON `main` IS WHY. `RoleAdminScreen`
     * mounts `ScreenGrants` TWICE (the creation form and the edit panel) and both publish the same
     * hooks, so `.last()` followed whatever was last in the DOM. This test read the CREATION
     * form's grant button, which is correctly ENABLED, and reported
     * «Expected: disabled / Received: enabled» on a screen that was behaving perfectly.
     */
    const panel = page.locator('[data-screen-grants="edit"]');
    const panelToggle = panel.getByTestId('screen-grants-toggle');
    await panelToggle.click();
    const list = panel.getByTestId('screen-grants-list');
    await expect(list).toBeVisible();

    const row = list.locator('[data-screen-grant="/invoices"]');
    await expect(row).toHaveAttribute('data-screen-grant-state', 'none');
    await row.getByTestId('screen-grant-/invoices').click();
    await expect(row).toHaveAttribute('data-screen-grant-state', 'all');

    // And taking it away puts it back, which is the pair her ruling asks for.
    await row.getByTestId('screen-revoke-/invoices').click();
    await expect(row).toHaveAttribute('data-screen-grant-state', 'none');
  });

  test('🔴 a screen holding both halves of a pair says two people are still needed', async ({
    page,
  }) => {
    await mockAuth(page, ['OFFICE_ADMINISTRATOR'], 'AR');
    await mockRoles(page);
    await page.goto('/settings/roles');
    await page
      .locator('[data-role="CLAIMS_TRIAGE_DESK"]')
      .getByRole('button', { name: 'الصلاحيات' })
      .click();
    /*
     * 🔴 THE EDIT PANEL'S LIST BY NAME, NOT `.last()` — CI ON `main` IS WHY. `RoleAdminScreen`
     * mounts `ScreenGrants` TWICE (the creation form and the edit panel) and both publish the same
     * hooks, so `.last()` followed whatever was last in the DOM. This test read the CREATION
     * form's grant button, which is correctly ENABLED, and reported
     * «Expected: disabled / Received: enabled» on a screen that was behaving perfectly.
     */
    const panel = page.locator('[data-screen-grants="edit"]');
    await panel.getByTestId('screen-grants-toggle').click();
    const list = panel.getByTestId('screen-grants-list');

    /*
     * `/retention-disposal` carries BOTH halves of two pairs — set/confirm a period, and
     * nominate/approve a disposal. The line is `dutySegIntro`'s own clause, sliced at render.
     */
    const withPair = list.locator('[data-screen-grant-duty="/retention-disposal"]');
    await expect(withPair).toHaveCount(1);
    await expect(withPair).toContainText(
      'من يسجّل الإجراء لا يمكن أن يكون من يعتمده.',
    );

    // ⛔ And a screen with no pair carries no line — anchored on a row that IS present, so a
    // blank list cannot satisfy this.
    const noPair = list.locator('[data-screen-grant="/insurers"]');
    await expect(noPair).toHaveCount(1);
    await expectAbsentWithin(noPair, (scope) =>
      scope.locator('[data-screen-grant-duty]'),
    );
  });

  test('⛔ a system role gets the list read-only, never a grant button that works', async ({
    page,
  }) => {
    await mockAuth(page, ['OFFICE_ADMINISTRATOR'], 'AR');
    await mockRoles(page);
    await page.goto('/settings/roles');
    await page
      .locator('[data-role="OFFICE_ADMINISTRATOR"]')
      .getByRole('button', { name: 'الصلاحيات' })
      .click();
    /*
     * 🔴 THE EDIT PANEL'S LIST BY NAME, NOT `.last()` — CI ON `main` IS WHY. `RoleAdminScreen`
     * mounts `ScreenGrants` TWICE (the creation form and the edit panel) and both publish the same
     * hooks, so `.last()` followed whatever was last in the DOM. This test read the CREATION
     * form's grant button, which is correctly ENABLED, and reported
     * «Expected: disabled / Received: enabled» on a screen that was behaving perfectly.
     */
    const panel = page.locator('[data-screen-grants="edit"]');
    await panel.getByTestId('screen-grants-toggle').click();
    const list = panel.getByTestId('screen-grants-list');
    const row = list.locator('[data-screen-grant="/invoices"]');
    /*
     * 🔴 THE ANCHOR, AND THE COMMENT BELOW HAD ALREADY NAMED IT — «exactly as the matrix
     * beside them is». `ScreenGrants` takes its `disabled` from `isSystem`, which arrives with the
     * role data AFTER the list renders, so asserting the button's state with nothing waited on is
     * a RACE: this host won it and CI step 26 lost it on all three attempts.
     *
     * ⚠️ This sentence renders only once `isSystem` is known, and it is the SAME signal that
     * disables both controls — so waiting on it makes the two assertions below a statement about
     * the control rather than about which render arrived first. ⛔ Not a `waitForTimeout`, which
     * would re-lose the race on a slower runner, and ⛔ no shipped markup was changed to suit it.
     *
     * It was recorded as a pre-existing flaky in message 66 §75 — «a correct fix needs an anchor
     * on that screen's load sequence». This is that anchor; the AR half, because this test mocks
     * the session in Arabic.
     *
     * ⚠️ THE SENTENCE IS COPIED FROM `roleMatrixReadOnly`, NOT TYPED. My first attempt typed it
     * and put ط where the dictionary has ظ — one letter, and the locator found nothing, which
     * reads exactly like the screen not rendering the badge at all. Keep it byte-identical to
     * `lib/i18n/translations/operations.ts`; if that sentence is ever reworded, this is one of the
     * two places to follow it (line 310 holds the EN half).
     */
    await expect(
      page.getByText('هذا دور نظامي، لذلك تُعرض صلاحياته للقراءة فقط.'),
    ).toBeVisible();

    // Both controls disabled, exactly as the matrix beside them is: a system role's permissions
    // are read-only and the route refuses the write.
    await expect(row.getByTestId('screen-grant-/invoices')).toBeDisabled();
    await expect(row.getByTestId('screen-revoke-/invoices')).toBeDisabled();
  });
});

