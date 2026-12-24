import { expect, test, type Page } from "@playwright/test";
import { permissionsForRoles } from "./fixtures/role-permissions";
import type { Claim } from "../lib/claim/claim-api";
import { expectNone } from "./support/anchored";

/**
 * THE COMBINED-DUTY ACT ON A CLAIM SETTLEMENT — Part 4 step 5.
 *
 * `Settlement_maker_checker_distinct` requires that whoever records a settlement is not whoever gives
 * the mandatory second approval, and that second approval exists at all **because this is where a
 * claim payment leaves the office**.
 *
 * `ClaimCard.tsx` prints ` · second-approved` once an approver exists, and **that claim is only true
 * of a two-person approval** — the same half-truth the commission override had. Equal
 * `approvedByUserId` and `secondApproverUserId` are visible only to somebody who compares two uuids.
 *
 * ## Its own spec, rather than `rfq.spec.ts`
 *
 * That file's claims fixture is a stateful mock with no seeding path: a claim exists only after a POST
 * walks the flow, and its ids are generated. Adding a seed to a 3000-line mock to reach one render is
 * more risk than a focused spec with a typed fixture — and the fixture below is TYPED for the reason
 * the fourth "This page couldn't load" taught: a mock whose shape differs from the endpoint's crashes
 * the component instead of failing an assertion.
 */

const ME_BASE = {
  id: "user-1",
  email: "claims@ibms.test",
  fullName: "Claims Officer",
  languagePreference: "EN",
  mfaEnabled: false,
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
};

async function mockAuth(page: Page, roles: string[], languagePreference: "AR" | "EN" = "EN") {
  await page.route("**/auth/refresh", (route) =>
    route.fulfill({ status: 200, json: { accessToken: "fake-access-token" } }),
  );
  await page.route("**/auth/me", (route) =>
    route.fulfill({
      status: 200,
      json: { ...ME_BASE, languagePreference, roles, permissions: permissionsForRoles(roles) },
    }),
  );
}

/**
 * Copied VERBATIM from `part-g-core-screens.spec.ts`, then adjusted to a SETTLED claim.
 *
 * My first attempt authored one from memory and the type rejected four invented fields — which is the
 * annotation working, and the reason not to author fixtures at all when a verified one exists.
 */
const CLAIM: Claim = {
  id: "clm-1",
  discard: null,
  policyId: "pol-1",
  customerId: "cust-1",
  customerLegalName: "Acme Trading Co",
  policyNumber: "POL-2026-0451",
  insuranceLine: "Property All Risks",
  claimNumber: "CLM-2026-0007",
  insurerClaimReference: "UN-77120",
  status: "UNDER_ASSESSMENT",
  lossDate: "2026-09-05",
  lossLocation: "عمّان — المنطقة الصناعية",
  causeOfLoss: "Water damage following a burst riser",
    causeOfLossCode: null,
  estimatedLoss: "48000.000",
  isThirdPartyInvolved: false,
  isLargeClaim: false,
  classification: "HIGHLY_CONFIDENTIAL",
  followUpAlertThresholdDays: 7,
  thirdParty: null,
  adjuster: {
    name: "Rami Haddad",
    firm: "Levant Loss Adjusters",
    assignedAt: "2026-09-06T08:00:00.000Z",
    surveyCompletedAt: "2026-09-08T08:00:00.000Z",
    investigationCompletedAt: null,
  },
  coverage: {
    scheduleId: "sch-1",
    effectiveFrom: "2026-10-01T00:00:00.000Z",
    effectiveTo: null,
  },
  coverageResolvedAtLossDate: true,
  documents: [],
  documentChecklist: [],
  documentationComplete: false,
  missingMandatoryDocuments: [],
  assessment: {
    surveyCompletedAt: "2026-09-08T08:00:00.000Z",
    investigationCompletedAt: null,
    adjusterWorkComplete: false,
    readyForAssessment: false,
    outcome: null,
  },
  followUp: {
    followUpAlerts: [],
    followUpAlertOpen: false,
    followUpAlertThresholdDays: 7,
    awaitingInsurerResponse: true,
    awaitingInsurerSince: "2026-09-08T08:00:00.000Z",
  },
  settlement: null,
  closedAt: null,
  statusHistory: [],
  // MESSAGE 66 §4 — «في هذه المرحلة منذ», computed by the server. An empty trail means the
  // claim has not moved, so the figure is its age; this fixture does not assert on it.
  daysInStage: 0,
  createdAt: "2026-09-05T10:00:00.000Z",
  updatedAt: "2026-09-08T10:00:00.000Z",
};

/** A SETTLED claim whose two approvals are TWO PEOPLE — the ordinary case, derived from the fixture
 *  above so only the settlement differs. */
const TWO_PERSON: Claim = {
  ...CLAIM,
  status: "SETTLED",
  settlement: {
    estimatedLoss: "42000.000",
    approvedAmount: "38000.000",
    deductible: "1000.000",
    netSettlement: "37000.000",
    brokerProcessedPayment: false,
    approvedByUserId: "user-1",
    secondApproverUserId: "user-2",
    combinedDutyAct: null,
    secondApproverRequired: true,
    settled: true,
    clientPaymentConfirmedAt: null,
  },
};

/** The SAME person recorded it and gave the second approval, with the reason they gave. */
const SELF_APPROVED: Claim = {
  ...TWO_PERSON,
  settlement: {
    ...TWO_PERSON.settlement!,
    secondApproverUserId: "user-1",
    combinedDutyAct: {
      id: "cda-set-1",
      at: "2026-09-20T00:00:00.000Z",
      actorUserId: "user-1",
      reason:
        "Claims officer covering alone; insurer had already remitted the agreed amount.",
      pair: "Settlement_maker_checker_distinct",
      roles: ["CLAIMS_OFFICER"],
      hatAmbiguous: false,
    },
  },
};

/**
 * `/claims/:id` returns ONE claim, not a list.
 *
 * My first version answered `**\/claims**` with an array, which matched this path and handed the page
 * an array where it expected an object — Chrome's own "This page couldn't load" again, on the same day
 * as two others. The lesson is narrower than "type your fixtures": **match the exact path, because a
 * wildcard that also catches a detail route answers it with the list shape.**
 */
async function mockClaim(page: Page, claim: Claim) {
  await page.route("http://localhost:4000/claims/clm-1", (route) =>
    route.fulfill({ status: 200, json: claim }),
  );
}

test("shows that one person both recorded a settlement and second-approved it", async ({
  page,
}) => {
  await mockAuth(page, ["CLAIMS_OFFICER"]);
  await mockClaim(page, SELF_APPROVED);
  await page.goto("/claims/clm-1");

  const declared = page.getByTestId("combined-duty-settlement-clm-1");
  await expect(declared).toContainText("CLAIMS_OFFICER");
  await expect(declared).toContainText("Claims officer covering alone");
  // Tied to the database rule it excuses, so the record and the constraint cannot drift apart.
  await expect(declared).toHaveAttribute(
    "data-combined-duty-pair",
    "Settlement_maker_checker_distinct",
  );
});

test("prints second-approved and declares nothing when the two approvals are two people", async ({
  page,
}) => {
  await mockAuth(page, ["CLAIMS_OFFICER"]);
  await mockClaim(page, TWO_PERSON);
  await page.goto("/claims/clm-1");

  // The POSITIVE claim is the anchor and it is the point: the card asserts ` · second-approved`, which
  // is only true of a two-person approval. Asserting silence alone would pass on a card that had
  // quietly stopped printing anything.
  await expect(page.getByText("second-approved")).toBeVisible();
  await expect(
    page.getByTestId("combined-duty-settlement-clm-1"),
  ).toHaveCount(0);
});

/**
 * A claim APPROVED and not yet settled, so the settlement FORM renders rather than the summary
 * sentence. Derived from `CLAIM` so only the status differs.
 */
const AWAITING_SETTLEMENT: Claim = { ...CLAIM, status: "APPROVED", settlement: null };

test("the settlement amount a customer BEARS is labelled «مبلغ التحمّل», on the input itself", async ({
  page,
}) => {
  /*
   * MESSAGE 28 ITEM 1. `poldDeductible` shipped as «الخصم» -- *a discount* -- and `ClaimCard`
   * renders it as the `<label>` of this input. So a claims officer read "discount" over a box and
   * typed into it an amount that is CHARGED to the customer: the opposite direction of money.
   *
   * ## MESSAGE 34 §3.4 REFINED IT: the INPUT takes «مبلغ التحمّل», the summary line keeps «التحمّل»
   *
   * The owner's ruling, confirmed 2026-11-10. The input is a box an amount is typed into, so it is
   * named for the amount; the summary sentence is naming the concept. **And it settles the
   * structural question message 28 raised and deliberately left open** -- `poldDeductible` and
   * `claimDeductibleShort` carried one identical Arabic string between two keys, agreeing only by
   * convention. They now differ in BOTH languages, so there is nothing left to keep in step.
   *
   * ## Why the assertion is on the CONTROL and not on the page's text
   *
   * The same card renders `claimDeductibleShort` 38 lines above, in the summary sentence of an
   * ALREADY-settled claim. A text assertion would pass on either one, so it would not distinguish
   * the label from the sentence, and the label is the half that was wrong. `toHaveAccessibleName`
   * resolves what a screen reader announces FOR THIS INPUT, which is exactly the claim being made.
   * It is also why the refinement is safe: «التحمّل» is a SUBSTRING of «مبلغ التحمّل», so a text
   * assertion could not have told the two labels apart at all.
   *
   * ⚠️ IT USED TO ASSERT THE PLACEHOLDER IN THE SAME BREATH, «because an accessible name proves
   * what the control is CALLED and not which control it is». The reasoning is right and the
   * EVIDENCE is gone: walk pattern ن٥ removed every numeric placeholder in the product, because
   * grey text inside a box reads as the value — «193712.000» was read as a filled figure and an
   * issued policy compared against it.
   *
   * ⟶ The `id` is what pins the label to THIS control and it always was: `#stl-ded-clm-1` cannot
   *   be the approved-amount field, and the assertion below is already made against that id. ⛔ So
   *   nothing is lost and no weaker substitute is invented.
   */
  await mockAuth(page, ["CLAIMS_OFFICER"], "AR");
  await mockClaim(page, AWAITING_SETTLEMENT);
  await page.goto("/claims/clm-1");

  const deductibleInput = page.locator("#stl-ded-clm-1");
  await expect(deductibleInput).toBeVisible();
  /* ⛔ AND NO PLACEHOLDER AT ALL — walk pattern ن٥, asserted rather than merely unasked. */
  await expect(deductibleInput).not.toHaveAttribute("placeholder", /.+/);
  await expect(deductibleInput).toHaveAccessibleName("مبلغ التحمّل");

  // The approved-amount input beside it keeps its own distinct name, so this is one label per
  // control rather than one word landing on both.
  await expect(page.locator("#stl-appr-clm-1")).toHaveAccessibleName("المبلغ المعتمد");
});


/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════════
 * OWNER DECISIONS 172 AND 176 ON THE SETTLEMENT FORM — message 62 §2's fourth priority group.
 *
 * THIS IS THE LARGEST SUM IN THE PRODUCT A BROKER TYPES, and before this a figure with four decimal
 * places printed `approvedAmount must be a decimal string with at most 3 decimal places (fils
 * precision)` beside it: our own column name, in English, with a parenthetical written for a
 * developer. Her #10 is the owner's own worked example of exactly this.
 *
 * ⚠️ The refusal route is registered AFTER `mockClaim`, so it takes precedence for the POST while
 * the helper still serves the claim read the card is built from.
 */
test("decision 172 — a refused settlement amount shows her sentence under that field", async ({
  page,
}) => {
  await mockAuth(page, ["CLAIMS_OFFICER"], "AR");
  await mockClaim(page, AWAITING_SETTLEMENT);
  await page.route("**/claims/clm-1/settlement", (route) =>
    route.fulfill({
      status: 400,
      json: {
        statusCode: 400,
        // Still the English array — three things depend on that shape and none is a reader.
        message: [
          "approvedAmount must be a decimal string with at most 3 decimal places (fils precision)",
        ],
        error: "Bad Request",
        code: "VALIDATION_FAILED",
        fields: [{ field: "approvedAmount", rule: "isMoneyString" }],
      },
    }),
  );

  await page.goto("/claims/clm-1");
  await page.locator("#stl-appr-clm-1").fill("17500.5000");
  await page.locator("#stl-ded-clm-1").fill("2500.000");
  await page.getByRole("button", { name: "تسجيل التسوية" }).click();

  // HER #10, byte for byte, UNDER the box the figure was typed into.
  const underField = page.locator('[data-field-error="stl-appr-clm-1-error"]');
  await expect(underField).toHaveText(
    "المبلغ المعتمد مبلغ بالأرقام، وبثلاث خانات عشرية على الأكثر (مثل 1100.500).",
  );

  // AND THE WIRING IS REAL, NOT MERELY ADJACENT.
  await expect(page.locator("#stl-appr-clm-1")).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#stl-appr-clm-1")).toHaveAttribute(
    "aria-describedby",
    "stl-appr-clm-1-error",
  );
  // ⛔ AND THE DEDUCTIBLE BESIDE IT IS NOT MARKED — the server did not name it.
  await expect(page.locator("#stl-ded-clm-1")).toHaveAttribute("aria-invalid", "false");

  // ⛔ AND NEITHER OUR COLUMN NAME NOR THE DEVELOPER'S PARENTHETICAL IS ON THE SCREEN.
  await expectNone(page.getByText("approvedAmount", { exact: false }), underField);
  await expectNone(page.getByText("fils precision", { exact: false }), underField);
});

test("decision 176 — both settlement amounts refused: the line, both sentences, focus on the first", async ({
  page,
}) => {
  await mockAuth(page, ["CLAIMS_OFFICER"], "AR");
  await mockClaim(page, AWAITING_SETTLEMENT);
  await page.route("**/claims/clm-1/settlement", (route) =>
    route.fulfill({
      status: 400,
      json: {
        statusCode: 400,
        message: [
          "approvedAmount must be a decimal string with at most 3 decimal places",
          "deductible must be a decimal string with at most 3 decimal places",
        ],
        error: "Bad Request",
        code: "VALIDATION_FAILED",
        fields: [
          { field: "approvedAmount", rule: "isMoneyString" },
          { field: "deductible", rule: "isMoneyString" },
        ],
      },
    }),
  );

  await page.goto("/claims/clm-1");
  await page.locator("#stl-appr-clm-1").fill("17500.5000");
  await page.locator("#stl-ded-clm-1").fill("2500.5000");
  await page.getByRole("button", { name: "تسجيل التسوية" }).click();

  // 1 — HER LINE, above the form.
  await expect(page.getByText("بعض الخانات تحتاج تصحيحاً.")).toBeVisible();

  /*
   * 2 — AND EACH BOX NAMES ITSELF. One rule, two sentences, because «{الخانة}» is filled from each
   * input's OWN label — «المبلغ المعتمد» and «مبلغ التحمّل», the two the message-34 ruling separated.
   * A single-field test cannot show that.
   */
  const appr = page.locator('[data-field-error="stl-appr-clm-1-error"]');
  const ded = page.locator('[data-field-error="stl-ded-clm-1-error"]');
  await expect(appr).toHaveText(
    "المبلغ المعتمد مبلغ بالأرقام، وبثلاث خانات عشرية على الأكثر (مثل 1100.500).",
  );
  await expect(ded).toHaveText(
    "مبلغ التحمّل مبلغ بالأرقام، وبثلاث خانات عشرية على الأكثر (مثل 1100.500).",
  );

  // 3 — AND BOTH ARE MARKED.
  await expect(page.locator("#stl-appr-clm-1")).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#stl-ded-clm-1")).toHaveAttribute("aria-invalid", "true");

  // 4 — AND FOCUS IS ON THE FIRST WRONG FIELD IN DOCUMENT ORDER, the approved amount.
  await expect(page.locator("#stl-appr-clm-1")).toBeFocused();

  await expectNone(page.getByText("decimal string", { exact: false }), appr);
});
