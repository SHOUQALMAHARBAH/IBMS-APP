import { expect, test, type Page } from "@playwright/test";
import { permissionsForRoles } from "./fixtures/role-permissions";
import { expectNone } from "./support/anchored";
import { openDropdown, pickByName } from "./support/pick";

/**
 * «نقل العميل» — OWNER DECISIONS 185 AND 187, owner message 66 §7.
 *
 * `owner-transfer.e2e-spec.ts` proves the server half on real rows: visibility moves, the three
 * refusals, the audit row and the one notification. `transfer.service.spec.ts` proves the order.
 *
 * ⟶ What only this can prove is the half her ruling 2 is about — **one button in the same shape**
 *   on all three records — and the half the frontend directive is about: without the code the
 *   control DOES NOT EXIST, rather than being disabled.
 *
 * ## ⚠️ EVERY ROUTE NAMES THE api ORIGIN
 *
 * Message 65 §5's scar: a bare `**` glob matches the PAGE navigation at port 3000 as well as the
 * api at 4000, and Playwright then serves JSON as the DOCUMENT — `getByText` passes against a JSON
 * body while every other locator fails, which reads exactly like a broken screen.
 *
 * ⚠️ AND PLAYWRIGHT PREFERS THE **LAST** REGISTERED MATCHING HANDLER, which is why the per-test
 * overrides below are registered AFTER `mock()` rather than before it.
 */
const ME = {
  id: "user-1",
  email: "manager@ibms.test",
  fullName: "Branch Manager",
  languagePreference: "EN",
  mfaEnabled: false,
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
};

const CUSTOMER_ID = "cust-1";
const LEAD_ID = "lead-1";
const PROSPECT_ID = "pros-1";

const CUSTOMER = {
  id: CUSTOMER_ID,
  customerType: "CORPORATE",
  legalName: "شركة النور",
  tradeName: null,
  hasOnboardingConsent: true,
  registrationNumber: "CR-1",
  taxRegistrationNumber: null,
  registeredAddress: "عمّان",
  natureOfBusiness: "تجارة",
  languagePreference: "AR",
  status: "ACTIVE",
  classification: "CORPORATE",
  ownerUserId: "owner-1",
  ownerName: "Sara Khaled",
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
};

const CUSTOMER_FILE = {
  recordKind: "customer",
  recordId: CUSTOMER_ID,
  heading: "شركة النور",
  ownerName: "Sara Khaled",
  journey: [
    { stage: "customer", state: "done", count: 1, href: `/customers/${CUSTOMER_ID}` },
  ],
  nextStep: null,
  tabs: [],
};

const LEAD = {
  id: LEAD_ID,
  fullName: "خالد العلي",
  source: "REFERRAL",
  status: "NEW",
  contactPhone: null,
  contactEmail: null,
  marketingConsentGranted: false,
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
  ownerUserId: "owner-1",
  ownerName: "Sara Khaled",
};

const PROSPECT = {
  id: PROSPECT_ID,
  leadId: LEAD_ID,
  companyName: "مؤسسة الفجر",
  sector: null,
  activity: null,
  employeeCount: null,
  businessSize: null,
  location: null,
  contactPerson: null,
  productsOfInterest: [],
  expectedPremium: null,
  salesOwnerUserId: "owner-1",
  salesOwnerName: "Sara Khaled",
  status: "IDENTIFIED",
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
};

/** The office's own employees, as `GET /admin/users/search` answers. */
const USERS = [
  { id: "owner-1", name: "Sara Khaled" },
  { id: "owner-2", name: "Hana Odeh" },
  { id: "owner-3", name: "Omar Nasser" },
];

/** One past transfer, as the api sends it — NAMES beside the ids, and one name unresolved. */
const HISTORY = [
  {
    id: "xfer-1",
    fromUserId: "owner-9",
    fromName: null,
    toUserId: "owner-1",
    toName: "Sara Khaled",
    transferredByUserId: "user-1",
    transferredByName: "Branch Manager",
    reason: "Cover while the officer was on leave",
    at: "2026-11-20T09:00:00Z",
  },
];

async function mock(page: Page, roles: string[] = ["BRANCH_DEPARTMENT_MANAGER"]) {
  await page.route("**/auth/refresh", (route) =>
    route.fulfill({ status: 200, json: { accessToken: "t" } }),
  );
  await page.route("**/auth/me", (route) =>
    route.fulfill({
      status: 200,
      json: { ...ME, roles, permissions: permissionsForRoles(roles) },
    }),
  );
  for (const path of [
    "http://localhost:4000/notifications",
    "http://localhost:4000/privacy-notices/current**",
    "http://localhost:4000/consent-records**",
  ]) {
    await page.route(path, (route) =>
      route.fulfill({ status: 200, json: { items: [], total: 0 } }),
    );
  }
  for (const path of [
    "http://localhost:4000/insurance-programs**",
    "http://localhost:4000/quotations**",
    "http://localhost:4000/comparisons**",
    "http://localhost:4000/opportunities**",
    "http://localhost:4000/risk-profiles**",
    "http://localhost:4000/cross-sell**",
    "http://localhost:4000/documents**",
    "http://localhost:4000/ubos**",
    "http://localhost:4000/kyc-records**",
    "http://localhost:4000/interactions**",
  ]) {
    await page.route(path, (route) => route.fulfill({ status: 200, json: [] }));
  }
  await page.route("http://localhost:4000/admin/users/search**", (route) =>
    route.fulfill({ status: 200, json: USERS }),
  );
  /*
   * ⚠️ THE HISTORY READ, WHICH THE PANEL MAKES ON OPEN. Without this stub it 404s against the dev
   * server, the `.catch` sets `[]`, and the history block renders nothing — so the test below
   * would pass against a panel that never asked. ⛔ Registered BEFORE the per-test POST override,
   * because Playwright prefers the LAST registered matching handler.
   */
  await page.route("http://localhost:4000/owner-transfers/**", (route) =>
    route.request().method() === "GET"
      ? route.fulfill({ status: 200, json: HISTORY })
      : route.fulfill({ status: 201, json: {} }),
  );
  await page.route("http://localhost:4000/customers/**", (route) => {
    const p = new URL(route.request().url()).pathname;
    if (p.endsWith("/file")) return route.fulfill({ status: 200, json: CUSTOMER_FILE });
    if (p.endsWith("/documents")) return route.fulfill({ status: 200, json: [] });
    if (p.endsWith("/ubos")) return route.fulfill({ status: 200, json: [] });
    return route.fulfill({ status: 200, json: CUSTOMER });
  });
  await page.route("http://localhost:4000/leads/**", (route) =>
    route.fulfill({ status: 200, json: LEAD }),
  );
  await page.route("http://localhost:4000/prospects/**", (route) =>
    route.fulfill({ status: 200, json: PROSPECT }),
  );
}

/*
 * ⛔ THE THREE SCREENS CARRY THE SAME CONTROL, WHICH IS HER RULING 2 — «صلاحية واحدة وزرّ واحد
 * بالشكل نفسه». Asserted as three cases of ONE table rather than three hand-written tests, so a
 * fourth record kind cannot be added with a different panel and a passing suite.
 */
const RECORDS = [
  { kind: "CUSTOMER", path: `/customers/${CUSTOMER_ID}` },
  { kind: "LEAD", path: `/leads/${LEAD_ID}` },
  { kind: "PROSPECT", path: `/prospects/${PROSPECT_ID}` },
] as const;

for (const record of RECORDS) {
  test(`«نقل العميل» is on the ${record.kind.toLowerCase()} in the same shape`, async ({
    page,
  }) => {
    await mock(page);
    await page.goto(record.path);

    const open = page.getByTestId("transfer-owner-open");
    await expect(open).toBeVisible();
    await expect(open).toHaveText("Transfer customer");

    await open.click();

    const panel = page.getByTestId("transfer-owner-panel");
    await expect(panel).toBeVisible();
    // ⚠️ THE KIND IS ON THE PANEL, so this test cannot pass by finding the customer's panel on
    // the lead's screen — which is exactly what one shared component makes possible.
    await expect(panel).toHaveAttribute("data-transfer-panel", record.kind);

    /*
     * THE CURRENT OWNER IS STATED, BY NAME. ⛔ Never an id (182 ruling 6) — asserted both ways,
     * because a panel printing `owner-1` would satisfy «names the owner» and fail the rule.
     */
    const current = panel.locator("[data-transfer-current-owner]");
    await expect(current).toContainText("Sara Khaled");
    await expect(current).not.toContainText("owner-1");
  });
}

test("the confirm is blocked until an employee and a reason are given, and says which is missing", async ({
  page,
}) => {
  await mock(page);
  await page.goto(`/leads/${LEAD_ID}`);
  await page.getByTestId("transfer-owner-open").click();

  const submit = page.getByTestId("transfer-owner-submit");
  /*
   * ⚠️ `aria-disabled`, NOT `disabled` — the design system's own rule: the native attribute takes
   * the element out of the tab order and has its description SKIPPED, so a reason on one is a
   * sentence nobody can reach. Asserting the attribute is asserting the reason is reachable.
   */
  await expect(submit).toHaveAttribute("aria-disabled", "true");
  /*
   * ⚠️ THE REASON IS A SIBLING `role="note"`, NOT THE BUTTON'S TEXT — which is what makes it
   * reachable: `aria-describedby` points at it and it is always rendered, off-screen while the
   * button is not hovered or focused. A test reading the button's own text would have found
   * nothing and would have been right to.
   */
  const reason = page.locator("[data-disabled-reason]");
  await expect(reason).toHaveAttribute(
    "data-disabled-reason",
    "Choose the new employee from the list.",
  );
  await expect(submit).toHaveAttribute("aria-describedby", /.+/);

  // Pick somebody — and the reason is then the ONE thing missing, which the button must say.
  await pickByName(page.getByTestId("transfer-owner-picklist"), "Hana Odeh");
  await expect(submit).toHaveAttribute("aria-disabled", "true");
  await expect(page.locator("[data-disabled-reason]")).toHaveAttribute(
    "data-disabled-reason",
    "Write why it is moving, at least ten characters.",
  );

  // ⚠️ NINE CHARACTERS IS STILL BLOCKED — the floor is a number, so the test uses the number.
  await page.getByTestId("transfer-owner-reason").fill("too short");
  await expect(submit).toHaveAttribute("aria-disabled", "true");

  await page
    .getByTestId("transfer-owner-reason")
    .fill("The officer has left the branch");
  await expect(submit).not.toHaveAttribute("aria-disabled", "true");
});

test("⛔ the current owner is NOT offered, because that transfer would change nothing", async ({
  page,
}) => {
  await mock(page);
  await page.goto(`/customers/${CUSTOMER_ID}`);
  await page.getByTestId("transfer-owner-open").click();

  const list = await openDropdown(page.getByTestId("transfer-owner-picklist"));
  // Non-vacuity first: the other two ARE offered, so an empty list cannot pass this.
  await expect(list.getByRole("option", { name: "Hana Odeh" })).toBeVisible();
  await expect(list.getByRole("option", { name: "Omar Nasser" })).toBeVisible();
  await expectNone(list.getByRole("option", { name: "Sara Khaled" }), list);
});

test("the transfer posts the kind, the chosen employee and the reason — and nothing else", async ({
  page,
}) => {
  await mock(page);

  const posts: { url: string; body: unknown }[] = [];
  await page.route("http://localhost:4000/owner-transfers/**", (route) => {
    /*
     * ⚠️ POSTS ONLY. The panel also READS its history on open, through the same path — so a
     * recorder that took every request counted two and this assertion read «2 posts». That is the
     * handler being right about the traffic and the assertion being about the WRITE.
     */
    if (route.request().method() !== "POST") {
      return route.fulfill({ status: 200, json: [] });
    }
    posts.push({
      url: route.request().url(),
      body: route.request().postDataJSON(),
    });
    return route.fulfill({
      status: 201,
      json: {
        recordKind: "LEAD",
        recordId: LEAD_ID,
        fromUserId: "owner-1",
        toUserId: "owner-2",
        at: "2026-12-02T09:00:00Z",
      },
    });
  });

  await page.goto(`/leads/${LEAD_ID}`);
  await page.getByTestId("transfer-owner-open").click();
  await pickByName(page.getByTestId("transfer-owner-picklist"), "Hana Odeh");
  await page
    .getByTestId("transfer-owner-reason")
    .fill("The officer has left the branch");
  await page.getByTestId("transfer-owner-submit").click();

  await expect(page.getByTestId("transfer-owner-panel")).toBeHidden();

  expect(posts).toHaveLength(1);
  expect(posts[0].url).toContain(`/owner-transfers/LEAD/${LEAD_ID}`);
  /*
   * ⛔ NO `fromUserId` IN THE BODY. The old owner is READ by the server, never supplied — a
   * caller-supplied `from` would turn the repository's race guard into the caller's own
   * assertion about who owns the record.
   */
  expect(posts[0].body).toEqual({
    toUserId: "owner-2",
    reason: "The officer has left the branch",
  });
});

test("🔴 without the code the control does not exist at all — not disabled", async ({
  page,
}) => {
  /*
   * SALES_RELATIONSHIP_OFFICER does not hold `customer.owner.transfer`. ⚠️ And the anchor is the
   * page's own heading rather than the body: an absence asserted against a page that failed to
   * render is an absence that proves nothing, which is this suite's own recorded rule.
   */
  await mock(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await page.goto(`/leads/${LEAD_ID}`);

  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toBeVisible();
  await expectNone(page.getByTestId("transfer-owner-open"), heading);
  await expectNone(page.getByTestId("transfer-owner-panel"), heading);
});

test("@a11y the transfer panel traps focus and names itself", async ({ page }) => {
  await mock(page);
  await page.goto(`/customers/${CUSTOMER_ID}`);
  await page.getByTestId("transfer-owner-open").click();

  const panel = page.getByTestId("transfer-owner-panel");
  await expect(panel).toHaveAttribute("role", "dialog");
  await expect(panel).toHaveAttribute("aria-modal", "true");

  /*
   * ⚠️ FOCUS LANDS IN THE CONTENT, not on the close button — which was a real defect in
   * `SidePanel` until this message: its `querySelector` found the panel's own close control
   * first, so every panel in the product opened with focus on «dismiss this».
   */
  const focused = page.locator(":focus");
  await expect(focused).toBeVisible();
  await expect(panel.locator(":focus")).toHaveCount(1);

  // Escape closes it, and the trigger gets focus back.
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(page.getByTestId("transfer-owner-open")).toBeFocused();
});

test("🔴 the panel shows who moved this record before, by NAME and never by id", async ({
  page,
}) => {
  /*
   * 🔴 WHY THIS IS NOT DECORATION: measured, BRANCH_DEPARTMENT_MANAGER — the one seeded role
   * that can transfer — holds NO audit-reading code, so this panel is the only place in the
   * product where the manager can see what they or a colleague moved and why.
   */
  await mock(page);
  await page.goto(`/customers/${CUSTOMER_ID}`);
  await page.getByTestId("transfer-owner-open").click();

  const log = page.locator("[data-transfer-history]");
  await expect(log).toBeVisible();
  await expect(log).toContainText("Sara Khaled");
  await expect(log).toContainText("Branch Manager");
  await expect(log).toContainText("Cover while the officer was on leave");

  /*
   * ⛔ AND NO ID REACHES THE SCREEN. `fromName` is null in the fixture — the case of a past owner
   * whose account is gone — so a fallback to the id would show `owner-9` here. Asserted on BOTH
   * of the panel's ids, because one of them IS resolved and would hide the other.
   */
  await expect(log).not.toContainText("owner-9");
  await expect(log).not.toContainText("owner-1");
});
