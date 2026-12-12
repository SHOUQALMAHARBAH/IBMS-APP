import { expect, test, type Page } from "@playwright/test";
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

const RISKS = [
  {
    id: "risk-1",
    riskType: "cyber",
    description: "A phishing email reached three staff mailboxes.",
    mitigationAction: null,
    status: "open",
    loggedAt: "2026-09-01T09:00:00.000Z",
    closedAt: null,
  },
];

const POLICIES = [
  {
    id: "pi-1",
    insurerName: "Jordan Insurance Co.",
    coverageLimit: "1000000.000",
    expiresAt: "2027-01-01T00:00:00.000Z",
    claimsHistorySummary: "No claims to date.",
    isCurrentlyLapsed: false,
    isCurrent: true,
  },
];

const EVENTS = [
  {
    id: "event-1",
    piPolicyId: "pi-1",
    sourcePolicyCheckingId: "check-1",
    description: "Requested Sum Insured did not match amount sent to insurer.",
    mitigationAction: null,
    loggedAt: "2026-09-01T09:00:00.000Z",
    isAutoLogged: true,
  },
];

async function mockData(page: Page, opts: { status?: number } = {}) {
  await page.route("http://localhost:4000/risk-register**", (route) => {
    if (opts.status && opts.status !== 200) {
      return route.fulfill({ status: opts.status, json: { message: "no" } });
    }
    return route.fulfill({ status: 200, json: RISKS });
  });
  await page.route("http://localhost:4000/pi-policy**", (route) => {
    if (opts.status && opts.status !== 200) {
      return route.fulfill({ status: opts.status, json: { message: "no" } });
    }
    return route.fulfill({ status: 200, json: POLICIES });
  });
  await page.route("http://localhost:4000/pi-risk-events**", (route) => {
    if (opts.status && opts.status !== 200) {
      return route.fulfill({ status: opts.status, json: { message: "no" } });
    }
    return route.fulfill({ status: 200, json: EVENTS });
  });
}

test("lists risk register items, PI policy, and PI risk events with their forms", async ({
  page,
}) => {
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await mockData(page);

  await page.goto("/operational-pi-risk");
  await expect(
    page.getByRole("heading", { name: "Operational & Professional Indemnity Risk" }),
  ).toBeVisible();
  /*
   * ⚠️ A TAB WALK SINCE MESSAGE 70 §5, AND THE CREATE CONTROL FOLLOWS THE OPEN TAB. The three
   * registers were three stacked `<section>`s, each with a bare `<form>` ABOVE its own table — her
   * note is «طويلة بشكل مش حلو» — so a reader scrolled past two forms to reach the third
   * register.
   *
   * ⟶ Three tabs, and ONE create control whose label names the thing the open tab lists. ⛔ So
   * the three submit labels are NOT all on screen at once, and asserting that they were is what
   * this test used to do: each is reached through its own tab now, which is the claim worth
   * holding.
   */
  await expect(page.getByRole("cell", { name: "cyber" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Log risk", exact: true }),
  ).toBeVisible();
  await page.getByTestId("op-new").click();
  await expect(page.getByLabel("Risk type")).toBeVisible();

  /*
   * ⚠️ THE PANEL IS CLOSED BEFORE THE TAB CHANGES, AND THAT IS THE PRODUCT BEING RIGHT RATHER
   * THAN THE TEST BEING AWKWARD. `SidePanel` is a modal: its backdrop covers the strip, so the tab
   * never becomes «visible, enabled and stable» and Playwright times out on it. A create form that
   * could be left open while the reader walks to another register is a form that writes to the
   * wrong one.
   *
   * ⛔ SCOPED TO THE PANEL. «Close» matches the panel's own control AND anything else named that,
   * and `.first()` is the index-into-same-named-controls shape this repository has recorded
   * pointing at the wrong one.
   */
  await page
    .getByTestId("op-panel")
    .getByRole("button", { name: "Close" })
    .click();

  await page.getByRole("tab", { name: "Professional Indemnity policy" }).click();
  await expect(page.getByRole("cell", { name: "Jordan Insurance Co." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Log PI policy" })).toBeVisible();

  await page.getByRole("tab", { name: "PI risk events" }).click();
  await expect(
    page.getByRole("cell", {
      name: "Requested Sum Insured did not match amount sent to insurer.",
    }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Log risk event" })).toBeVisible();
});

test("a user without the permission sees a friendly message", async ({ page }) => {
  await mockAuth(page, ["PLACEMENT_TECHNICAL_OFFICER"]);
  await mockData(page, { status: 403 });

  await page.goto("/operational-pi-risk");

  /*
   * ⚠️ EACH REFUSAL IS READ IN ITS OWN TAB SINCE MESSAGE 70 §5, and that is NOT weaker — the
   * same call `/regulatory-compliance` records for its two refusals in this message. The claim was
   * never «both sentences are simultaneously visible» but «neither register is silently empty for
   * a reader holding neither code», and reading each in its own panel proves exactly that.
   */
  await expect(
    page.getByText("(risk-register.manage)", { exact: false }),
  ).toBeVisible();

  await page.getByRole("tab", { name: "Professional Indemnity policy" }).click();
  await expect(
    page.getByText("(pi-policy.manage)", { exact: false }).first(),
  ).toBeVisible();
});

test("operational/PI risk screen has no serious/critical accessibility violations @a11y", async ({
  page,
}) => {
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await mockData(page);

  await page.goto("/operational-pi-risk");
  await expect(page.getByRole("cell", { name: "cyber" })).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    ),
  ).toEqual([]);
});
test("the PI expiry field says WHOSE expiry, which only its aria-label used to", async ({
  page,
}) => {
  // «تنتهي في» seen, «تاريخ انتهاء المسؤولية المهنية» spoken. The invisible one names the policy
  // it is about; the visible one did not say what expires at all.
  await mockAuth(page, ["COMPLIANCE_OFFICER"], "AR");

  await page.goto("/operational-pi-risk");

  /* The field lives in the PI tab's create form, which opens from the named control. */
  await page.getByRole("tab", { name: "وثيقة المسؤولية المهنية" }).click();
  await page.getByTestId("op-new").click();

  const field = page.getByLabel("تاريخ انتهاء المسؤولية المهنية");
  await expect(field).toBeVisible();
  await expect(field).not.toHaveAttribute("aria-label", /./);
});
