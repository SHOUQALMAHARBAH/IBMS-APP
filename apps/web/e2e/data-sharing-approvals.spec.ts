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
    route.fulfill({
      status: 200,
      json: {
        ...ME_BASE,
        roles,
        // DECISION 157 — the home page greets a person by their role's NAME, so `/auth/me` carries
        // the display names. Required of every spec that can reach the app shell, and message 60
        // §2's vendor tests assert the shell's own navigation. `home-shell-fixtures.test.ts` is the
        // guard, and it refused this spec by name the moment those tests landed — rightly: without
        // it the shell renders «This page couldn't load», which reads as a broken screen rather
        // than a stale mock. ⛔ The FIXTURE is what was wrong, never the screen.
        roleNames: roles.map((r) => ({ ar: r, en: r })),
        permissions: permissionsForRoles(roles),
      },
    }),
  );
}

const ROWS = [
  {
    id: "dsa-1",
    vendorId: null,
    description: "Claims documents shared with a one-off external loss adjuster.",
    classification: "CONFIDENTIAL",
    channel: "ENCRYPTED_EMAIL",
    isRegulatoryChannel: false,
    requestedByUserId: "user-2",
    approvedByUserId: null,
    // The endpoint returns this now. Null: nothing has decided this request.
    combinedDutyAct: null,
    slaDueAt: "2026-09-10T00:00:00.000Z",
    decidedAt: null,
    createdAt: "2026-09-07T00:00:00.000Z",
    isApproved: false,
    isDeclined: false,
    isPending: true,
  },
];

test("lists data-sharing requests with the request form and approve/decline actions", async ({
  page,
}) => {
  await mockAuth(page, ["DATA_PROTECTION_OFFICER"]);
  await page.route("http://localhost:4000/data-sharing-approvals**", (route) =>
    route.fulfill({ status: 200, json: ROWS }),
  );

  await page.goto("/data-sharing-approvals");
  await expect(page.getByRole("heading", { name: "Third Parties & Data Sharing" })).toBeVisible();
  await expect(
    page.getByRole("cell", { name: "Claims documents shared with a one-off external loss adjuster." }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Approve" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Decline" })).toBeVisible();
});

test("a user without the permission sees the translated 403 message", async ({ page }) => {
  await mockAuth(page, ["PLACEMENT_TECHNICAL_OFFICER"]);
  await page.route("http://localhost:4000/data-sharing-approvals**", (route) =>
    route.fulfill({
      status: 403,
      json: { code: "PERMISSION_IS_NOT_HELD", message: "You do not hold a permission required to perform this action" },
    }),
  );

  await page.goto("/data-sharing-approvals");
  // The screen's own translated 403 copy, not the API's English message.
  // This page used to pass `err.message` straight through, so the raw
  // server string reached the user in both languages — and this test
  // asserted exactly that. The absence check is what makes it a proof:
  // without it the old behaviour satisfies the new assertion too.
  await expect(
    page.getByText("data-sharing requests", { exact: false }),
  ).toBeVisible();
  await expect(
    page.getByText("You do not hold a permission required", { exact: false }),
  ).toHaveCount(0);
});

test("data-sharing-approvals screen has no serious/critical accessibility violations @a11y", async ({
  page,
}) => {
  await mockAuth(page, ["DATA_PROTECTION_OFFICER"]);
  await page.route("http://localhost:4000/data-sharing-approvals**", (route) =>
    route.fulfill({ status: 200, json: ROWS }),
  );

  await page.goto("/data-sharing-approvals");
  await expect(page.getByRole("button", { name: "Approve" })).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter((v) => v.impact === "serious" || v.impact === "critical"),
  ).toEqual([]);
});

/*
 * THE COMBINED-DUTY ACT ON A DATA-SHARING APPROVAL — Part 4 step 5.
 *
 * `DataSharingApproval_maker_checker_distinct` requires that whoever requests an approval is not
 * whoever decides it, and **this pair guards personal data leaving the office to a third party**.
 *
 * The status cell asserts "Approved", which is only true of a two-person decision — the same shape as
 * the commission override's `(approved)` and the settlement's ` · second-approved`.
 */

/** Decided by the SAME person who requested it, with the reason they gave. */
const SELF_DECIDED = {
  id: "dsa-2",
  vendorId: null,
  description: "Policy schedules shared with a reinsurance broker.",
  classification: "CONFIDENTIAL",
  channel: "ENCRYPTED_EMAIL",
  isRegulatoryChannel: false,
  requestedByUserId: "user-2",
  approvedByUserId: "user-2",
  combinedDutyAct: {
    id: "cda-dsa-1",
    at: "2026-09-09T00:00:00.000Z",
    actorUserId: "user-2",
    reason: "Sole DPO available and the reinsurer's deadline fell inside the closure.",
    pair: "DataSharingApproval_maker_checker_distinct",
    roles: ["DATA_PROTECTION_OFFICER"],
    hatAmbiguous: false,
  },
  slaDueAt: "2026-09-10T00:00:00.000Z",
  decidedAt: "2026-09-09T00:00:00.000Z",
  createdAt: "2026-09-07T00:00:00.000Z",
  isApproved: true,
  isDeclined: false,
  isPending: false,
};

test("shows that one person both requested and approved a data-sharing decision", async ({
  page,
}) => {
  await mockAuth(page, ["DATA_PROTECTION_OFFICER"]);
  await page.route("http://localhost:4000/data-sharing-approvals**", (route) =>
    route.fulfill({ status: 200, json: [SELF_DECIDED] }),
  );
  await page.goto("/data-sharing-approvals");

  const declared = page.getByTestId("combined-duty-sharing-dsa-2");
  await expect(declared).toContainText("Data Protection Officer");
  await expect(declared).toContainText("Sole DPO available");
  // Tied to the database rule it excuses, so the record and the constraint cannot drift apart.
  await expect(declared).toHaveAttribute(
    "data-combined-duty-pair",
    "DataSharingApproval_maker_checker_distinct",
  );
});

test("prints Approved and declares nothing when two people decided it", async ({
  page,
}) => {
  await mockAuth(page, ["DATA_PROTECTION_OFFICER"]);
  await page.route("http://localhost:4000/data-sharing-approvals**", (route) =>
    route.fulfill({
      status: 200,
      // Requested by one person, approved by ANOTHER — the ordinary case.
      json: [{ ...SELF_DECIDED, id: "dsa-3", approvedByUserId: "user-9", combinedDutyAct: null }],
    }),
  );
  await page.goto("/data-sharing-approvals");

  // The POSITIVE claim is the anchor: the cell asserts "Approved", which is only true of a two-person
  // decision. Asserting silence alone would pass on a cell that had stopped printing anything.
  await expect(page.getByText("Approved")).toBeVisible();
  await expect(page.getByTestId("combined-duty-sharing-dsa-3")).toHaveCount(0);
});

/*
 * ── MESSAGE 60 §2 — THE VENDOR PICKER ──────────────────────────────────────────────────────────
 *
 * «معرّف المورّد» was the LAST typed entity identifier in the product. The only way to fill it was
 * to open `/vendors`, open the vendor and copy a uuid out of an address bar — which FOUR of the five
 * roles that may request a data share cannot do, because `vendor.read` is not among their codes.
 *
 * Owner decision 170 widens the ROUTE (`vendor.read` OR `data-sharing.request`) rather than granting
 * anybody a code; `apps/api/src/modules/rbac/route-role-reach.spec.ts` pins the admitted nine by
 * name, in the seeded grid and in a real new office.
 */

/** Two similarly-named counterparties, which is what makes the TYPE load-bearing in the list. */
const VENDOR_MATCHES = [
  { id: "ven-1", name: "Aramex Jordan", vendorType: "printing_archiving" },
  { id: "ven-2", name: "Aramco Risk Advisers", vendorType: "loss_adjuster" },
];

async function mockVendorSearch(page: Page, onTerm?: (term: string) => void) {
  await page.route("http://localhost:4000/vendors/search**", (route) => {
    onTerm?.(new URL(route.request().url()).searchParams.get("q") ?? "");
    return route.fulfill({ status: 200, json: VENDOR_MATCHES });
  });
}

test("a data-sharing request names its vendor by picking it, and sends the id", async ({
  page,
}) => {
  /*
   * SALES_RELATIONSHIP_OFFICER on purpose, and it is the whole point of §2: measured on the seeded
   * grid this role holds `data-sharing.request` and NOT `vendor.read`, so before decision 170 it was
   * refused the vendor register at the gate while this field asked it for a uuid out of that
   * register.
   */
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  const posted: Record<string, unknown>[] = [];
  let searchedFor: string | null = null;
  await page.route("http://localhost:4000/data-sharing-approvals**", (route) => {
    if (route.request().method() === "POST") {
      posted.push(route.request().postDataJSON() as Record<string, unknown>);
      return route.fulfill({ status: 201, json: ROWS[0] });
    }
    return route.fulfill({ status: 200, json: ROWS });
  });
  await mockVendorSearch(page, (term) => {
    searchedFor = term;
  });

  await page.goto("/data-sharing-approvals");

  /*
   * ⚠️ THE REQUEST FORM IS IN THE LIST'S SIDE PANEL SINCE MESSAGE 70 §5 — the queue comes first
   * (195/2), so the form is asked for rather than met. Every assertion below is unchanged.
   */
  await page.getByTestId("dsa-new").click();

  // The field asks for the VENDOR now, not its identifier — the Arabic drops its first word and the
  // English drops ' ID' from the middle (message 59's recorded rule, applied rather than re-derived).
  await expect(page.getByText("Vendor (optional)")).toBeVisible();

  const field = page.locator('[data-entity-search-term="vendor"]');
  const list = page.locator('[data-entity-search-list="vendor"]');

  await field.fill("Aram");
  // The floor is two characters (`PICKER_MIN_CHARS.vendor`), so four sends a request.
  await expect.poll(() => searchedFor).toBe("Aram");
  await expect(list).toBeVisible();

  // BOTH matches are offered WITH THEIR TYPE, which is what tells two similarly-named
  // counterparties apart — a printer from a loss adjuster. The type is translated at RENDER through
  // `ENUM_LABEL.VendorType`, so these are the English words rather than the stored machine values.
  await expect(list).toContainText("Aramex Jordan");
  await expect(list).toContainText("Aramco Risk Advisers");
  await expect(list).toContainText("Printing / archiving");
  await expect(list).toContainText("Loss adjuster");
  // ⛔ AND THE RISK TIER IS NOWHERE IN THE LIST. Decision 170 ruling 3 bounds this result to what
  // the picker displays, and four of the nine roles that reach the route cannot read the register.
  await expect(list).not.toContainText("low");

  await page.locator('[data-entity-search-option="ven-1"]').click();
  await expect(field).toHaveValue("Aramex Jordan");

  await page
    .getByRole("textbox", { name: "Data sharing description" })
    .fill("Policy schedules sent to the archiving vendor for storage.");
  /*
   * ⚠️ THE SUBMIT IS ADDRESSED BY ITS FORM'S TEST ID, NOT BY ITS WORD. «Request share» is now
   * the name of TWO controls — the header button that opens the panel and the submit inside it —
   * because `dsaRequestButton` labels both, which is right: the create button names the act (195/2)
   * and so does the submit that performs it. ⛔ Neither was renamed to suit the locator; an index
   * into a list of same-named controls is the shape this repository has recorded pointing at the
   * wrong one.
   */
  await page
    .getByTestId("dsa-form")
    .getByRole("button", { name: "Request share" })
    .click();

  await expect.poll(() => posted.length).toBe(1);
  // THE ID REACHES THE WIRE and the officer never saw it. That is the whole of the change: the field
  // displays a name and hands back the identifier.
  expect(posted[0]).toMatchObject({ vendorId: "ven-1" });
});

test("a role holding the data-sharing code and NOT vendor.read can still find a vendor", async ({
  page,
}) => {
  /*
   * The same reachability claim as the test above, stated with a NEGATIVE about the register beside
   * it so the two cannot both be satisfied by a screen that ignores permissions: this role must NOT
   * be offered the vendors screen in the navigation, and must still be offered the picker here.
   *
   * CLAIMS_OFFICER — measured on the seeded grid: holds `data-sharing.request`, not `vendor.read`.
   */
  await mockAuth(page, ["CLAIMS_OFFICER"]);
  await page.route("http://localhost:4000/data-sharing-approvals**", (route) =>
    route.fulfill({ status: 200, json: ROWS }),
  );
  await mockVendorSearch(page);

  await page.goto("/data-sharing-approvals");

  /*
   * ⚠️ THE REQUEST FORM IS IN THE LIST'S SIDE PANEL SINCE MESSAGE 70 §5 — the queue comes first
   * (195/2), so the form is asked for rather than met. Every assertion below is unchanged.
   */
  await page.getByTestId("dsa-new").click();

  const field = page.locator('[data-entity-search-term="vendor"]');
  await expect(field).toBeVisible();
  await field.fill("Aram");
  await expect(
    page.locator('[data-entity-search-list="vendor"]'),
  ).toContainText("Aramex Jordan");

  // AND THE VENDOR REGISTER ITSELF IS NOT OFFERED TO THEM. Anchored on the picker that IS present,
  // so a page that failed to load cannot satisfy the absence.
  const primary = page.getByRole("navigation", { name: "Primary" });
  await expectNone(primary.locator('a[href="/vendors"]'), field);
});

test("the vendor field is optional — a request can still be made without one", async ({
  page,
}) => {
  /*
   * `dsaVendorLabel` keeps the owner's «(اختياري)» / '(optional)', and the page's own
   * `vendorId: vendorId.trim() || undefined` means an untouched field sends NOTHING rather than an
   * empty string. A share may be with a one-off third party that is not on the register — which is
   * exactly what the seeded row in this file describes.
   */
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  const posted: Record<string, unknown>[] = [];
  await page.route("http://localhost:4000/data-sharing-approvals**", (route) => {
    if (route.request().method() === "POST") {
      posted.push(route.request().postDataJSON() as Record<string, unknown>);
      return route.fulfill({ status: 201, json: ROWS[0] });
    }
    return route.fulfill({ status: 200, json: ROWS });
  });
  await mockVendorSearch(page);

  await page.goto("/data-sharing-approvals");

  /*
   * ⚠️ THE REQUEST FORM IS IN THE LIST'S SIDE PANEL SINCE MESSAGE 70 §5 — the queue comes first
   * (195/2), so the form is asked for rather than met. Every assertion below is unchanged.
   */
  await page.getByTestId("dsa-new").click();
  await page
    .getByRole("textbox", { name: "Data sharing description" })
    .fill("One-off loss adjuster, not on the vendor register.");
  /*
   * ⚠️ THE SUBMIT IS ADDRESSED BY ITS FORM'S TEST ID, NOT BY ITS WORD. «Request share» is now
   * the name of TWO controls — the header button that opens the panel and the submit inside it —
   * because `dsaRequestButton` labels both, which is right: the create button names the act (195/2)
   * and so does the submit that performs it. ⛔ Neither was renamed to suit the locator; an index
   * into a list of same-named controls is the shape this repository has recorded pointing at the
   * wrong one.
   */
  await page
    .getByTestId("dsa-form")
    .getByRole("button", { name: "Request share" })
    .click();

  await expect.poll(() => posted.length).toBe(1);
  expect(posted[0]).toMatchObject({
    description: "One-off loss adjuster, not on the vendor register.",
  });
  // ABSENT, not empty: an empty string would be stored as a vendor id nobody can resolve.
  expect(posted[0]).not.toHaveProperty("vendorId");
});
