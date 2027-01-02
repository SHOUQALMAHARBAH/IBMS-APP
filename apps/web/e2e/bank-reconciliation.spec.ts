import { expect, test, type Page } from "@playwright/test";
import { expectNone } from "./support/anchored";
import AxeBuilder from "@axe-core/playwright";
import { permissionsForRoles } from "./fixtures/role-permissions";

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

/*
 * 🔴 THE VARIANCE IS MONEY ON SCREEN NOW — WALK FINDING F5, THIS MESSAGE'S OWN ROW 37.
 *
 * These three cells printed the api's raw decimal strings (`5000.000`) beside every other figure
 * in the product rendered as the reader's own locale money; on the one screen whose whole subject
 * is a DIFFERENCE between two amounts, the two being compared were drawn least like money.
 *
 * ⚠️ So the assertions follow the VALUE rather than the old spelling. `formatMoney` renders
 * «JOD 5,000.000» at `en-JO` with three fraction digits — matched as a substring, because the
 * currency's position is the formatter's business and not this test's claim.
 *
 * ⛔ AND THIS WAS CAUGHT BY CI's a11y STEP, NOT BY THE FIXTURE SUITE — `npm run e2e` excludes
 * `@a11y`, the a11y step runs FIRST, and a failure there SKIPS the e2e step entirely. So two of
 * the three sites below had never been reported at all.
 */
const VARIANCE_CELL = /5,000\.000/;

const EXCEPTIONS = [
  {
    id: "re-1",
    invoiceId: "inv-1",
    invoiceNumber: { series: "GENERAL", year: 2026, sequence: 14 },
    instalmentSequence: 2,
    insurerStatementAmount: "110600.000",
    brokerRecordAmount: "105600.000",
    varianceAmount: "5000.000",
    status: "open",
    isResolved: false,
    raisedByUserId: "fin-1",
    investigatedByUserId: null,
    resolvedByUserId: null,
    resolutionNote: null,
    resolvedAt: null,
    createdAt: "2026-09-03T10:00:00.000Z",
  },
];

async function mockRecon(page: Page, opts: { status?: number } = {}) {
  await page.route(
    "http://localhost:4000/reconciliation-exceptions**",
    (route) => {
      if (opts.status && opts.status !== 200) {
        return route.fulfill({ status: opts.status, json: { message: "no", ...(opts.status === 403 ? { code: "PERMISSION_IS_NOT_HELD" } : {}) } });
      }
      return route.fulfill({ status: 200, json: EXCEPTIONS });
    },
  );
}

test("lists open exceptions with the exact variance amount", async ({
  page,
}) => {
  await mockAuth(page, ["FINANCE_COLLECTIONS_OFFICER"]);
  await mockRecon(page);

  await page.goto("/bank-reconciliation");
  await expect(
    page.getByRole("heading", { name: "Bank reconciliation" }),
  ).toBeVisible();

  await expect(page.getByRole("cell", { name: VARIANCE_CELL })).toBeVisible();
  // Module 7 item 17: which invoice, by its number, and which instalment of it.
  await expect(page.locator("main")).toContainText(/2026\/14.* · Instalment 2/);
  await expect(page.getByRole("cell", { name: "Open", exact: true })).toBeVisible();

  /*
   * 🔴 CORRECTED, NOT DELETED — DECISION 167/13 / MESSAGE B §1 ITEM 2.
   *
   * This asserted `getByLabel("Statement lines")`, the TEXTAREA that asked a finance officer to
   * paste `invoiceId, amount` lines — with a literal uuid as its placeholder. It was right about
   * the screen as it stood, and the screen it described is the defect: there was no way for an
   * officer to obtain those uuids.
   *
   * ⟶ The insurer is PICKED now and its open invoices listed, so what is asserted is the picker.
   *   The per-row actions assertion is unchanged.
   */
  /*
   * ⚠️ AND THE STATEMENT SHEET IS IN THE LIST'S SIDE PANEL SINCE MESSAGE 70 §5 — the exceptions
   * come first (195/2), so the picker is asked for rather than met. Asserted as a PAIR: absent at
   * load, present after the named control, because either half alone is satisfied by a screen
   * with no statement sheet at all.
   */
  await expectNone(
    page.getByLabel("Insurer"),
    page.getByRole("cell", { name: VARIANCE_CELL }),
  );
  await expect(page.getByRole("button", { name: "Investigate" })).toBeVisible();

  await page.getByTestId("br-new").click();
  await expect(page.getByLabel("Insurer")).toBeVisible();
});

test("the closing note and the state the invoice goes back to each say their name above the box", async ({
  page,
}) => {
  await mockAuth(page, ["FINANCE_COLLECTIONS_OFFICER"]);
  await mockRecon(page);
  await page.goto("/bank-reconciliation");
  await page.getByRole("button", { name: "Resolve", exact: true }).first().click();
  const panel = page.getByTestId("resolve-panel-re-1");
  await expect(panel.locator("label", { hasText: "Closing note" })).toBeVisible();
  await expect(panel.locator("label", { hasText: "The state the invoice goes back to" })).toBeVisible();
  await expect(panel.getByLabel("Closing note")).toBeEditable();
});

test("a user without the permission sees a friendly message", async ({
  page,
}) => {
  await mockAuth(page, ["PLACEMENT_TECHNICAL_OFFICER"]);
  await mockRecon(page, { status: 403 });

  await page.goto("/bank-reconciliation");
  await expect(
    page.getByText("(reconciliation-exception.investigate)", {
      exact: false,
    }),
  ).toBeVisible();
});

test("bank-reconciliation screen has no serious/critical accessibility violations @a11y", async ({
  page,
}) => {
  await mockAuth(page, ["FINANCE_COLLECTIONS_OFFICER"]);
  await mockRecon(page);

  await page.goto("/bank-reconciliation");
  await expect(page.getByRole("cell", { name: VARIANCE_CELL })).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    ),
  ).toEqual([]);
});
