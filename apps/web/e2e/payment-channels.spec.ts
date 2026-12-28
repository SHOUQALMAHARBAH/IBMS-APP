import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { permissionsForRoles } from "./fixtures/role-permissions";
import { expectNone } from "./support/anchored";

const ME_BASE = {
  id: "user-1",
  email: "finance@ibms.test",
  fullName: "Finance Officer",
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

/**
 * Four-action Phase 4 — an EXACT permission set, not a role's.
 *
 * `payment-channel.manage` became `.read` / `.create` / `.deactivate`, and every seeded role that held the
 * umbrella received all three. So no role name can express "can see the list, cannot add a destination for
 * client money" — which is precisely the state an office creates the moment it uses the Role screen, and
 * the only state in which the split is observable at all. The api-side equivalent is
 * `four-action-separability.e2e-spec.ts`, which builds a real role for the same reason.
 */
async function mockAuthWithCodes(page: Page, permissions: string[]) {
  await page.route("**/auth/refresh", (route) =>
    route.fulfill({ status: 200, json: { accessToken: "fake-access-token" } }),
  );
  await page.route("**/auth/me", (route) =>
    route.fulfill({
      status: 200,
      json: { ...ME_BASE, roles: ["FINANCE_COLLECTIONS_OFFICER"], permissions },
    }),
  );
}

const CHANNELS = [
  {
    id: "pc-1",
    ownerType: "customer",
    customerId: "cust-1",
    insurerId: null,
    // Item 1 — the owner's name, whichever kind of owner. ONE field for the either-or.
    ownerName: "شركة اليرموك للتأمين",
    channelType: "bank_transfer",
    label: "Client — Cairo Amman JOD",
    bankName: "Cairo Amman Bank",
    accountLast4: "4321",
    currency: "JOD",
    status: "active",
    isActive: true,
    disabledAt: null,
    createdAt: "2026-09-01T00:00:00.000Z",
  },
  {
    id: "pc-2",
    ownerType: "insurer",
    customerId: null,
    insurerId: "ins-1",
    // The INSURER side of the same either-or, resolved through the insurer view's own resolver.
    ownerName: "شركة الأردن للتأمين",
    channelType: "cheque",
    label: "Insurer settlement",
    bankName: null,
    accountLast4: null,
    currency: "JOD",
    status: "disabled",
    isActive: false,
    disabledAt: "2026-09-20T00:00:00.000Z",
    createdAt: "2026-09-02T00:00:00.000Z",
  },
];

async function mockChannels(page: Page, opts: { status?: number } = {}) {
  await page.route("http://localhost:4000/payment-channels**", (route) => {
    if (opts.status && opts.status !== 200) {
      return route.fulfill({ status: opts.status, json: { message: "no", ...(opts.status === 403 ? { code: "PERMISSION_IS_NOT_HELD" } : {}) } });
    }
    return route.fulfill({ status: 200, json: CHANNELS });
  });
}

test("lists customer + insurer channels with masked account fragments", async ({
  page,
}) => {
  await mockAuth(page, ["FINANCE_COLLECTIONS_OFFICER"]);
  await mockChannels(page);

  await page.goto("/payment-channels");
  await expect(
    page.getByRole("heading", { name: "Payment channels" }),
  ).toBeVisible();

  await expect(page.getByRole("cell", { name: "••••4321" })).toBeVisible();

  /*
   * ⚠️ THE FORM'S OWN FIELDS ARE NOT ON SCREEN AT LOAD SINCE MESSAGE 70 §5, and that is this
   * screen's whole §5 finding: a seven-control form for adding a destination for CLIENT MONEY was
   * the first thing on a screen her walk already said she could not understand («قنوات الدفع
   * شاشتهم مش مفهومة»). The register comes first (195/2).
   *
   * ⚠️ Anchored on the masked account fragment above, so the absence cannot be satisfied by a
   * screen that never loaded.
   */
  await expectNone(
    page.getByLabel("Owner"),
    page.getByRole("cell", { name: "••••4321" }),
  );
  await expect(
    page.getByRole("cell", { name: "Active", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("cell", { name: "Deactivated", exact: true }),
  ).toBeVisible();

  /*
   * ITEM 1 — THE OWNER, BY NAME, BOTH KINDS. Written because the spec passed the moment the field
   * landed without observing it: nothing here read the owner column at all.
   *
   * BOTH KINDS ARE ASSERTED, which is the whole design: one `ownerName` field resolved from a
   * single Map keyed on whichever of `customerId`/`insurerId` is set. A test exercising only the
   * customer row would pass against an implementation that read `customerId` alone and left every
   * insurer channel nameless — and this screen is where client money is SENT, so an unnamed
   * destination is the worst row on it.
   *
   * Plus the pair: neither uuid may survive.
   */
  await expect(
    page.getByRole("cell", { name: "شركة اليرموك للتأمين" }),
  ).toBeVisible();
  await expect(
    page.getByRole("cell", { name: "شركة الأردن للتأمين" }),
  ).toBeVisible();
  await expect(
    page.getByRole("cell", { name: "cust-1", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("cell", { name: "ins-1", exact: true }),
  ).toHaveCount(0);

  /*
   * ⚠️ AND FINANCE CAN STILL OPEN THE ADD FORM — asked for, not met. The absence above and these
   * two assertions are the pair that makes the §5 claim: the form's fields are NOT on screen at
   * load AND the named control brings them. Either alone would be satisfied by a screen with no
   * create form at all.
   */
  await page.getByTestId("pc-new").click();

  // RE-POINTED by the design pass: the select carried `aria-label="Owner type"` over a visible
  // label reading "Owner", and an aria-label REPLACES the accessible name. The key was a
  // character-for-character duplicate of the column heading and is withdrawn; the control is now
  // named by its own `<label>`.
  await expect(page.getByLabel("Owner")).toBeVisible();
  // RE-POINTED: `aria-label="Account last 4"` said FOUR over a visible label saying two to
  // four, and the visible one was right. The aria key is withdrawn and the field is named by its
  // own label.
  await expect(page.getByLabel("Account (last 2–4 digits)")).toBeVisible();
});

test("a user without the permission sees a friendly message", async ({
  page,
}) => {
  await mockAuth(page, ["PLACEMENT_TECHNICAL_OFFICER"]);
  await mockChannels(page, { status: 403 });

  await page.goto("/payment-channels");
  await expect(
    // Four-action Phase 4 — the load failed, so the refusal names the READ code, not a write one. Telling
    // somebody they lack the permission to ADD a channel when what they cannot do is SEE the list would
    // send them to ask for the wrong grant.
    page.getByText("(payment-channel.read)", { exact: false }),
  ).toBeVisible();
});

test("the read code alone shows the list and NEITHER write control", async ({
  page,
}) => {
  // The state no role name can express, and the only one in which Phase 4's split is visible on screen.
  await mockAuthWithCodes(page, ["payment-channel.read"]);
  await mockChannels(page);

  await page.goto("/payment-channels");

  // The anchor, asserted FIRST: the list rendered. Without it the two absences below are satisfied by a
  // page that never loaded, which cannot tell "the control is correctly withheld" from "nothing rendered".
  await expect(page.getByRole("cell", { name: "••••4321" })).toBeVisible();

  await expectNone(page.getByLabel("Account (last 2–4 digits)"), page.getByRole("cell", { name: "••••4321" }));
  await expectNone(
    page.getByRole("button", { name: "Deactivate" }),
    page.getByRole("cell", { name: "••••4321" }),
  );
});

test("the create code adds the form back without the disable button", async ({
  page,
}) => {
  // The inverse, which is the direction that would go unnoticed: a create code quietly carrying the
  // deactivate is the umbrella surviving under a narrower name.
  await mockAuthWithCodes(page, ["payment-channel.read", "payment-channel.create"]);
  await mockChannels(page);

  await page.goto("/payment-channels");

  /*
   * ⚠️ THE CREATE CONTROL IS THE CLAIM NOW, AND THE FORM IS WHAT IT OPENS. The test's subject is
   * unchanged — a create code must not quietly carry the deactivate, which is the umbrella
   * surviving under a narrower name — and the form moved into the list's side panel in §5.
   */
  await expect(page.getByTestId("pc-new")).toBeVisible();
  await page.getByTestId("pc-new").click();
  await expect(page.getByLabel("Account (last 2–4 digits)")).toBeVisible();
  await expectNone(
    page.getByRole("button", { name: "Deactivate" }),
    page.getByLabel("Account (last 2–4 digits)"),
  );
});

test("payment-channels screen has no serious/critical accessibility violations @a11y", async ({
  page,
}) => {
  await mockAuth(page, ["FINANCE_COLLECTIONS_OFFICER"]);
  await mockChannels(page);

  await page.goto("/payment-channels");
  await expect(page.getByRole("cell", { name: "••••4321" })).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    ),
  ).toEqual([]);
});
