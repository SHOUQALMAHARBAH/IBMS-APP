import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { permissionsForRoles } from "./fixtures/role-permissions";
import { agreement, PDF, relationship, servePapers } from "./support/closing-1-records";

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

async function mockAuth(page: Page, roles: string[]) {
  await mockFile(page);
  await page.route("**/auth/refresh", (route) =>
    route.fulfill({ status: 200, json: { accessToken: "fake-access-token" } }),
  );
  await page.route("**/auth/me", (route) =>
    route.fulfill({
      status: 200,
      json: { ...ME_BASE, roles, permissions: permissionsForRoles(roles) },
    }),
  );
}

/** The rest of the vendor's file. A test that means it gives its own. */
async function mockFile(page: Page) {
  await page.route("http://localhost:4000/vendors/vendor-1/relationship", (route) =>
    route.fulfill({ status: 200, json: relationship() }),
  );
}

const VENDOR = {
  id: "vendor-1",
  name: "High Risk Cloud Vendor",
  vendorType: "it_cloud",
  riskTier: "high",
  annualReviewDueAt: "2027-09-06T09:00:00.000Z",
  terminationDataReturnConfirmedAt: null as string | null,
  accessRevokedAt: null as string | null,
  createdAt: "2026-09-06T09:00:00.000Z",
};

test("shows the vendor profile, risk tier, and readiness check", async ({
  page,
}) => {
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await page.route("http://localhost:4000/vendors/vendor-1", (route) =>
    route.fulfill({ status: 200, json: VENDOR }),
  );
  await page.route(
    "http://localhost:4000/vendors/vendor-1/data-processing-agreements",
    (route) => route.fulfill({ status: 200, json: [] }),
  );
  await page.route(
    "http://localhost:4000/vendors/vendor-1/data-share-readiness",
    (route) =>
      route.fulfill({
        status: 200,
        json: {
          vendorId: "vendor-1",
          riskTier: "high",
          ready: false,
          /*
           * 🔴 OWNER DECISION 167/14, THEN 180. Was "…is on file for this tier." — the api stopped
           * saying "for this tier" when the requirement stopped being tier-dependent — and then
           * stopped sending PROSE at all: `DataShareReadiness.reasons` is a CLOSED UNION of three
           * CODES now, and the web keys its own three sentences on them.
           *
           * ⚠️ A fixture that lies about the wire is the message-54 class, and this one lied
           * TWICE: the test asserts only "Not ready" and stayed green through both changes. It is
           * corrected rather than left because the next reader believes it.
           */
          reasons: ["NO_SIGNED_DPA"],
        },
      }),
  );

  await page.goto("/vendors/vendor-1");
  await expect(
    page.getByRole("heading", { name: "High Risk Cloud Vendor" }),
  ).toBeVisible();
  await expect(page.getByText("high", { exact: false }).first()).toBeVisible();
  await page.getByRole("button", { name: "Check readiness" }).click();
  await expect(page.getByText("Not ready", { exact: false })).toBeVisible();
});

test("a user without the permission sees a friendly message", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await page.route("http://localhost:4000/vendors/vendor-1", (route) =>
    route.fulfill({ status: 403, json: { code: "PERMISSION_IS_NOT_HELD", message: "no" } }),
  );

  await page.goto("/vendors/vendor-1");
  await expect(
    page.getByText("(vendor.read)", { exact: false }),
  ).toBeVisible();
});

/*
 * ROW 28 — THE GATES, PROVEN. Added 2026-11-06 (module 0-c batch 6).
 *
 * This screen checked NO permission until this batch: eight controls, including "terminate
 * contract" and the DPO's own DPA approval, rendered for anybody who could open the page and
 * answered 403 when pressed.
 *
 * The permission set is routed DIRECTLY rather than through `permissionsForRoles`, because no
 * seeded role holds `vendor.read` WITHOUT also holding `vendor.update` and `vendor.deactivate` —
 * all four readers are COMPLIANCE / MANAGER / ADMIN / OFFICE_ADMIN. That is a fact about the seed,
 * not about the screen, and the screen's gating has to be correct for an office that defines its
 * own roles, which is exactly what office-scoped RBAC lets it do. `screenshots()`-style role
 * refusal does not apply here: this is a permission set, not a role name.
 */
test("a reader who cannot manage vendors sees the record and NONE of the management controls", async ({
  page,
}) => {
  await mockFile(page);
  await page.route("**/auth/refresh", (route) =>
    route.fulfill({ status: 200, json: { accessToken: "fake-access-token" } }),
  );
  await page.route("**/auth/me", (route) =>
    route.fulfill({
      status: 200,
      json: { ...ME_BASE, roles: ["COMPLIANCE_OFFICER"], permissions: ["vendor.read"] },
    }),
  );
  await page.route("http://localhost:4000/vendors/vendor-1", (route) =>
    route.fulfill({ status: 200, json: VENDOR }),
  );
  await page.route(
    "http://localhost:4000/vendors/vendor-1/data-processing-agreements",
    (route) => route.fulfill({ status: 200, json: [] }),
  );

  await page.goto("/vendors/vendor-1");

  // THE ANCHOR, from the same render as the absences below: the record itself is on screen, so the
  // page loaded and the controls are missing because they are GATED — not because nothing rendered.
  // ⚠️ SCOPED TO THE RECORD HEAD. Since message 70 §5 this screen is `RecordPage`, and the
  // vendor's name is in the head AND in the shell's breadcrumb — whose last crumb is the page
  // the reader is on — so a page-wide text match hits two elements and fails strict mode on
  // correct code. The head is what this anchor means.
  await expect(
    page.locator("[data-record-head]").getByText("High Risk Cloud Vendor"),
  ).toBeVisible();

  for (const name of [
    "Terminate (confirm data return/destruction)",
    "Revoke access",
    "Create a new DPA",
  ]) {
    await expect(page.getByRole("button", { name })).toHaveCount(0);
  }
});

test("creates and signs a Data Processing Agreement", async ({ page }) => {
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await page.route("http://localhost:4000/vendors/vendor-1", (route) =>
    route.fulfill({ status: 200, json: VENDOR }),
  );
  await servePapers(page);
  let dpas: Array<Record<string, unknown>> = [];
  await page.route(
    "http://localhost:4000/vendors/vendor-1/data-processing-agreements",
    (route) => {
      if (route.request().method() === "GET") {
        return route.fulfill({ status: 200, json: dpas });
      }
      dpas = [{ ...agreement({ vendorId: "vendor-1" }) }];
      return route.fulfill({ status: 201, json: dpas[0] });
    },
  );
  await page.route(
    "http://localhost:4000/data-processing-agreements/dpa-1/sign",
    (route) => {
      dpas = [{ ...dpas[0], signedAt: "2026-09-06T09:00:00.000Z" }];
      return route.fulfill({ status: 201, json: dpas[0] });
    },
  );

  await page.goto("/vendors/vendor-1");
  // ⚠️ THE PANE IS OPENED FIRST. Message 70 §5 put this screen on `RecordPage`, so its
  // five stacked sections are four TABS — a compliance officer answering one question no
  // longer scrolls past the other four.
  await page.getByRole("tab", { name: "Data Processing Agreements" }).click();
  await page.getByRole("button", { name: "Create a new DPA" }).click();
  const card = page.locator('[data-agreement="dpa-1"]');
  await expect(card).toContainText("unsigned");
  /* CLOSING STAGE 1 — an agreement is signed WITH its paper, its day and what it holds. */
  await card.getByRole("button", { name: "Sign", exact: true }).click();
  const form = page.getByTestId("sign-form");
  await form.getByTestId("agreement-paper").setInputFiles(PDF);
  await form.locator('input[name="signedOn"]').fill("2026-09-06");
  await form.getByTestId("missing-clauses-reason").fill("The annex is signed next month");
  await form.getByTestId("sign-save").click();
  /* 🔴 CLOSURE B ITEM 14 (decision 191, decision 156 ruling 1) — the reader's date, not the ISO one. */
  await expect(card).toContainText("06/09/2026");
});

test("terminates a vendor and then revokes access", async ({ page }) => {
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  let current = { ...VENDOR };
  await page.route("http://localhost:4000/vendors/vendor-1", (route) =>
    route.fulfill({ status: 200, json: current }),
  );
  await page.route(
    "http://localhost:4000/vendors/vendor-1/data-processing-agreements",
    (route) => route.fulfill({ status: 200, json: [] }),
  );
  await page.route(
    "http://localhost:4000/vendors/vendor-1/terminate",
    (route) => {
      current = {
        ...current,
        terminationDataReturnConfirmedAt: "2026-09-06T09:00:00.000Z",
      };
      return route.fulfill({ status: 201, json: current });
    },
  );
  await page.route(
    "http://localhost:4000/vendors/vendor-1/revoke-access",
    (route) => {
      current = { ...current, accessRevokedAt: "2026-09-06T10:00:00.000Z" };
      return route.fulfill({ status: 201, json: current });
    },
  );

  await page.goto("/vendors/vendor-1");
  // ⚠️ THE PANE IS OPENED FIRST. Message 70 §5 put this screen on `RecordPage`, so its
  // five stacked sections are four TABS — a compliance officer answering one question no
  // longer scrolls past the other four.
  await page.getByRole("tab", { name: "Termination" }).click();

  /*
   * ROW 29 — THE ATTESTATION IS TICKED BY A PERSON NOW. Re-pointed 2026-11-07, with the reversal
   * stated.
   *
   * This clicked Terminate straight away, because `terminateVendor` hardcoded
   * `confirmDataReturnOrDestruction: true` — so the record said an officer had attested that the
   * vendor returned or destroyed the data, and nobody had been asked. The DTO's own comment calls
   * that flag *"a deliberate, conscious attestation by the officer… not a system-verified fact"*.
   *
   * The checkbox is UNTICKED by default and the button is disabled until it is ticked, so the two
   * assertions below are the control: the button cannot be pressed first, and the attestation
   * sentence names the vendor.
   */
  const terminate = page.getByRole("button", {
    name: "Terminate (confirm data return/destruction)",
  });
  await expect(terminate).toBeDisabled();
  const attestation = page.getByRole("checkbox");
  await expect(attestation).not.toBeChecked();
  // Her sentence, rendered with the vendor's own name where her placeholder sat.
  await expect(
    page.getByText("High Risk Cloud Vendor", { exact: false }).first(),
  ).toBeVisible();
  await attestation.check();
  await expect(terminate).toBeEnabled();
  await terminate.click();
  await expect(
  /* 🔴 CLOSURE B ITEM 14 — these two PINNED THE STAMP SHAPE. The screen rendered
     `.replace("T", " ").slice(0, 16)` («2026-09-06 09:00») — an ISO datetime in UTC, which
     is the same defect class as item 35's audit-trail finding. It goes through
     `formatDateTime` now, so the day is the reader's shape and the instant is their zone.
     Corrected rather than loosened: dropping the date from the assertion would leave it
     proving only that a label exists. */
    page.getByText("Termination confirmed: 06/09/2026", { exact: false }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Revoke access" }).click();
  await expect(
    page.getByText("Access revoked: 06/09/2026", { exact: false }),
  ).toBeVisible();
});

test("vendor detail screen has no serious/critical accessibility violations @a11y", async ({
  page,
}) => {
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await page.route("http://localhost:4000/vendors/vendor-1", (route) =>
    route.fulfill({ status: 200, json: VENDOR }),
  );
  await page.route(
    "http://localhost:4000/vendors/vendor-1/data-processing-agreements",
    (route) => route.fulfill({ status: 200, json: [] }),
  );

  await page.goto("/vendors/vendor-1");
  await expect(
    page.getByRole("heading", { name: "High Risk Cloud Vendor" }),
  ).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    ),
  ).toEqual([]);
});

/*
 * THE COMBINED-DUTY ACT ON A DATA PROCESSING AGREEMENT — Part 4 step 5.
 *
 * `DataProcessingAgreement_maker_checker_distinct` requires that whoever ASSESSES a processor's data
 * protection is not whoever DPO-approves the agreement. **A DPA is what makes a third party lawful to
 * send personal data to at all** — the readiness gate on this very screen refuses a data share without
 * one — so whether two people agreed is what the row is for.
 *
 * The DPO-approved column prints "Yes" for a self-approved agreement and for a two-person one alike,
 * which is why the ordinary-case test asserts that "Yes" IS shown beside the absent declaration rather
 * than asserting silence on its own.
 */

/** Assessed AND DPO-approved by the same person, with the reason they gave. */
const SELF_APPROVED_DPA = {
  ...agreement(),
  id: "dpa-9",
  vendorId: "vendor-1",
  signedAt: "2026-09-06T09:00:00.000Z",
  assessedByUserId: "user-1",
  dpoApprovedByUserId: "user-1",
  // Item 4(a) — the two people by NAME, resolved by the api. Here they are the SAME person, which
  // is what makes this fixture the self-approval case.
  assessedByName: "سامر عبدالله الحوراني",
  dpoApprovedByName: "سامر عبدالله الحوراني",
  combinedDutyAct: {
    id: "cda-dpa-1",
    at: "2026-09-08T00:00:00.000Z",
    actorUserId: "user-1",
    reason:
      "Sole compliance officer in this office; the vendor go-live was inside the review window.",
    pair: "DataProcessingAgreement_maker_checker_distinct",
    roles: ["COMPLIANCE_OFFICER"],
    hatAmbiguous: false,
  },
  expiresAt: null,
};

test("shows that one person both assessed and DPO-approved an agreement, and why", async ({
  page,
}) => {
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await page.route("http://localhost:4000/vendors/vendor-1", (route) =>
    route.fulfill({ status: 200, json: VENDOR }),
  );
  await page.route(
    "http://localhost:4000/vendors/vendor-1/data-processing-agreements",
    (route) => route.fulfill({ status: 200, json: [SELF_APPROVED_DPA] }),
  );

  await page.goto("/vendors/vendor-1");
  // ⚠️ THE PANE IS OPENED FIRST. Message 70 §5 put this screen on `RecordPage`, so its
  // five stacked sections are four TABS — a compliance officer answering one question no
  // longer scrolls past the other four.
  await page.getByRole("tab", { name: "Data Processing Agreements" }).click();
  const declared = page.getByTestId("combined-duty-dpa-dpa-9");
  await expect(declared).toContainText("Compliance Officer");
  await expect(declared).toContainText("Sole compliance officer");
  // Tied to the database rule it excuses, so the record and the constraint cannot drift apart.
  await expect(declared).toHaveAttribute(
    "data-combined-duty-pair",
    "DataProcessingAgreement_maker_checker_distinct",
  );

  /*
   * ITEM 4(a) — WHO APPROVED IT, which this register did not say.
   *
   * A DPA is what makes sending personal data to a third party lawful at all, and its approval is
   * a maker/checker decision with a database CHECK behind it — so the screen reported WHETHER it
   * was approved and never BY WHOM. Both sides are named now, because a reader cannot see that
   * two people were involved from one name.
   *
   * This is also why BOTH halves are asserted here rather than one: on this fixture the assessor
   * and the approver are the SAME person, so a test reading only one name could not tell a
   * self-approval from a two-person agreement — which is exactly what the combined-duty act above
   * exists to make visible.
   */
  await expect(
    page.locator('[data-dpa-approver="dpa-9"]'),
  ).toContainText("approved by سامر عبدالله الحوراني");
  await expect(
    page.locator('[data-dpa-assessor="dpa-9"]'),
  ).toContainText("سامر عبدالله الحوراني");
  // Each row carries its OWN hook keyed on the agreement id, so a vendor with several agreements
  // cannot have one row's approver read as another's — and so neither assertion can pass by
  // matching text anywhere on the page, which `check:absence` exists to forbid.
  // The budget does NOT move for this: `/vendors/[id]`'s counted identifier is the PRESENCE TEST
  // gating the approve control, which never reached a reader. Register entry 134.
});

test("prints DPO approved and declares nothing when two people agreed", async ({
  page,
}) => {
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await page.route("http://localhost:4000/vendors/vendor-1", (route) =>
    route.fulfill({ status: 200, json: VENDOR }),
  );
  await page.route(
    "http://localhost:4000/vendors/vendor-1/data-processing-agreements",
    (route) =>
      route.fulfill({
        status: 200,
        // Assessed by one person, DPO-approved by ANOTHER — the ordinary case.
        json: [
          {
            ...SELF_APPROVED_DPA,
            id: "dpa-10",
            dpoApprovedByUserId: "user-9",
            // Item 4(a) — a DIFFERENT person, and therefore a different NAME. Spreading
            // SELF_APPROVED_DPA would otherwise carry user-1's name onto user-9's approval, so
            // the fixture would be asserting data the api could never produce.
            dpoApprovedByName: "ليلى محمود الزعبي",
            combinedDutyAct: null,
          },
        ],
      }),
  );

  await page.goto("/vendors/vendor-1");
  // ⚠️ THE PANE IS OPENED FIRST. Message 70 §5 put this screen on `RecordPage`, so its
  // five stacked sections are four TABS — a compliance officer answering one question no
  // longer scrolls past the other four.
  await page.getByRole("tab", { name: "Data Processing Agreements" }).click();
  /*
   * RE-POINTED BY ITEM 4(a), AND THE REVERSAL IS STATED. This asserted the approved cell's
   * accessible name was EXACTLY "yes", and its own comment explained why: the self-approved cell
   * carried that word PLUS a declaration, so `exact` was what told the two rows apart.
   *
   * Item 4(a) adds the APPROVER'S NAME to every approved cell, so neither row's name is "yes" any
   * more and the old anchor cannot match either. The property it was about is kept and
   * STRENGTHENED: the two-person case is now visible AS two people — a different name from the
   * assessor's — where before it was only inferable from the ABSENCE of a declaration.
   *
   * The silence half (no combined-duty declaration on this row) is asserted immediately below and
   * is unchanged; it is the assertion that would pass vacuously on its own, which is why the
   * positive anchor comes first.
   */
  await expect(
    page.locator('[data-dpa-approver="dpa-10"]'),
  ).toContainText("approved by ليلى محمود الزعبي");
  await expect(
    page.locator('[data-dpa-assessor="dpa-10"]'),
  ).toContainText("سامر عبدالله الحوراني");
  await expect(page.getByTestId("combined-duty-dpa-dpa-10")).toHaveCount(0);
});
