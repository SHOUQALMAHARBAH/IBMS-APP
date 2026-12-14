import { expect, test, type Page } from "@playwright/test";
import { shot, shotAuth, SHOTS_DIR_73 } from './support/shot';
import AxeBuilder from "@axe-core/playwright";
import { permissionsForRoles } from "./fixtures/role-permissions";
import { expectAbsentWithin, expectNone } from "./support/anchored";

// Configurable SLA policies (task Part A).
//
// The behaviour worth pinning here is NOT the table markup. It is that the
// screen never presents an internal target as a legal requirement — that is
// the entire reason SLA provenance became a structured field, and a UI that
// blurs it puts the whole feature back where it started.

const ME_BASE = {
  id: "user-1",
  email: "officer@ibms.test",
  fullName: "Compliance Officer",
  languagePreference: "EN",
  mfaEnabled: false,
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
};

async function mockAuth(
  page: Page,
  roles: string[],
  languagePreference: "AR" | "EN" = "EN",
) {
  await page.route("**/auth/refresh", (route) =>
    route.fulfill({ status: 200, json: { accessToken: "fake-access-token" } }),
  );
  await page.route("**/auth/me", (route) =>
    route.fulfill({
      status: 200,
      json: { ...ME_BASE, roles, languagePreference, permissions: permissionsForRoles(roles) },
    }),
  );
}

/**
 * An EXACT permission set rather than a role's.
 *
 * `sla.policy.manage` became `.create` / `.update` / `.deactivate` plus `sla.holiday.create`, and every
 * seeded role holding the umbrella received all four. So the states where the split is observable at all
 * are ones no role name describes — which is precisely what an office creates the first time it uses the
 * Role screen. The api-side equivalent is `four-action-separability.e2e-spec.ts`.
 */
async function mockAuthWithCodes(page: Page, permissions: string[]) {
  await page.route("**/auth/refresh", (route) =>
    route.fulfill({ status: 200, json: { accessToken: "fake-access-token" } }),
  );
  await page.route("**/auth/me", (route) =>
    route.fulfill({
      status: 200,
      json: { ...ME_BASE, roles: ["COMPLIANCE_OFFICER"], permissions },
    }),
  );
}

function policy(over: Record<string, unknown> = {}) {
  return {
    id: "p-1",
    policyCode: "SLA-DSR-ACCESS-DELETION",
    policyName: "DSR — Access / Deletion",
    processType: "dsr_access_deletion",
    workflowState: null,
    description: null,
    durationValue: 15,
    durationUnit: "BUSINESS_DAYS",
    calendarType: "JORDAN_STANDARD",
    customWeekendDays: [],
    workingHoursStart: null,
    workingHoursEnd: null,
    timezone: "Asia/Amman",
    sourceType: "REGULATORY",
    sourceReference: "DSR — Access / Deletion (M04)",
    sourceDocument: "PRIV-STD-01",
    sourceSection: "§6.4",
    isRegulatory: true,
    sourceLabel: "Regulatory — PRIV-STD-01 §6.4",
    effectiveFrom: "2026-01-01T00:00:00.000Z",
    effectiveTo: null,
    escalationEnabled: true,
    warningThreshold: 0.8,
    status: "ACTIVE",
    escalations: [],
    createdByUserId: "system",
    updatedByUserId: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...over,
  };
}

const internalPolicy = policy({
  id: "p-2",
  policyCode: "SLA-SANCTIONS-MATCH-REVIEW",
  policyName: "Sanctions match review (Compliance adjudication)",
  processType: "sanctions_match_review",
  durationValue: 3,
  sourceType: "INTERNAL_POLICY",
  sourceReference: null,
  sourceDocument: null,
  sourceSection: null,
  isRegulatory: false,
  sourceLabel: "Internal policy",
});

async function mockPolicies(page: Page, rows: Record<string, unknown>[]) {
  await page.route("**/sla/policies*", (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    return route.fulfill({ status: 200, json: rows });
  });
  // The screen now also loads the non-working-day calendar, so every test needs
  // it mocked or the request escapes to a server that is not running and the
  // section renders a load error over the policies the test is about.
  await mockHolidays(page, []);
}

function holidayRow(over: Record<string, unknown> = {}) {
  return {
    id: "hol-1",
    observedOn: "2026-05-25T00:00:00.000Z",
    name: "Independence Day",
    calendarType: null,
    createdByUserId: "user-1",
    createdAt: "2026-01-02T00:00:00.000Z",
    ...over,
  };
}

const ALL_OCCASIONS = [
  { key: "islamic_new_year", nameEn: "Islamic New Year", nameAr: "رأس السنة الهجرية", days: 1 },
  { key: "prophets_birthday", nameEn: "Prophet's Birthday", nameAr: "المولد النبوي الشريف", days: 1 },
  { key: "eid_al_fitr", nameEn: "Eid al-Fitr", nameAr: "عيد الفطر", days: 4 },
  { key: "eid_al_adha", nameEn: "Eid al-Adha", nameAr: "عيد الأضحى", days: 5 },
];

const ALL_FIXED = [
  { nameEn: "New Year's Day", nameAr: "رأس السنة الميلادية", observedOn: "2026-01-01" },
  { nameEn: "Labour Day", nameAr: "عيد العمال", observedOn: "2026-05-01" },
  { nameEn: "Independence Day", nameAr: "عيد الاستقلال", observedOn: "2026-05-25" },
  { nameEn: "Christmas", nameAr: "عيد الميلاد المجيد", observedOn: "2026-12-25" },
];

/** The calendar is read PER YEAR, because the Islamic occasions are entered from each
 * year's official announcement rather than computed. Re-routable: a later `page.route`
 * for the same pattern wins, so a test can override the default. */
async function mockHolidays(
  page: Page,
  rows: Record<string, unknown>[],
  over: Partial<{ missingFixed: unknown[]; missingOccasions: unknown[] }> = {},
) {
  await page.route("http://localhost:4000/sla/holidays/year/*", (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    return route.fulfill({
      status: 200,
      json: {
        year: 2026,
        holidays: rows,
        missingFixed: over.missingFixed ?? (rows.length === 0 ? ALL_FIXED : []),
        missingOccasions: over.missingOccasions ?? ALL_OCCASIONS,
      },
    });
  });
}

/** The two per-year writes, captured so assertions are about the wire. */
async function captureYearWrites(page: Page) {
  const calls: { url: string; body: unknown }[] = [];
  for (const pattern of [
    "http://localhost:4000/sla/holidays/year/*/fixed",
    "http://localhost:4000/sla/holidays/occasion",
  ]) {
    await page.route(pattern, (route) => {
      calls.push({
        url: route.request().url(),
        body: route.request().postDataJSON(),
      });
      return route.fulfill({ status: 201, json: { created: [], skipped: 0 } });
    });
  }
  return calls;
}

/** Every POST to the calendar, captured so an assertion is about the wire. */
async function captureHolidayPosts(page: Page, status = 201) {
  const calls: { body: unknown }[] = [];
  await page.route("http://localhost:4000/sla/holidays", (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    calls.push({ body: route.request().postDataJSON() });
    return route.fulfill({
      status,
      json:
        status === 409
          ? { message: "2026-05-25 is already recorded as a non-working day for every calendar." }
          : holidayRow(),
    });
  });
  return calls;
}

/*
 * DEFINING AN SLA POLICY — `POST /sla/policies`, which had no web caller, so an office could edit
 * the duration of a seeded policy and never state a target of its own.
 *
 * The load-bearing property is `sourceType`. REGULATORY claims LEGAL force, and the API gates the
 * whole route on `sla.policy.create` alone while changing an EXISTING policy's source type needs
 * `sla.policy.regulatory` on top — so two roles can create as REGULATORY what they could not
 * change to REGULATORY. The server is deliberately not tightened (a refusal change on a route
 * with a passing e2e); the FORM is what keeps the two paths consistent, which is why these tests
 * drive it through exact permission sets rather than role names.
 */

test("🔴 the operation column reads the process in Arabic — walk finding 12", async ({
  page,
}) => {
  /*
   * HER WORDS: *«سياسات مستوى الخدمة هاي الشاشة فيها سبعة مليون معلومة و معجقة بيانات عمود
   * العملية بطلع انجليزي مش بالعربي»*.
   *
   * ⟶ MEASURED ON HER OWN DATABASE: twenty `SlaPolicy` rows, every `processType` a `snake_case`
   * identifier AND **every `policyName` an English sentence beside it** — so the whole first
   * column was English, not one cell of it. And `workflowState` is NULL on all twenty, so the
   * third line never rendered anything.
   *
   * ⚠️ TESTED IN ARABIC, because that is where the defect is visible: in English the column
   * already read as a sentence, so an English assertion would be about wording rather than about
   * her complaint. That is the `vendUnassigned` lesson from §5 applied — pick the run in which
   * the fix and the defect differ.
   *
   * ⚠️ AND A CORRECTION TO MY OWN FIRST CLAIM: the English half of each key is `policyName`'s
   * wording for MOST of the twenty but not all — the two DSR rows expand «DSR» to «Data subject
   * request», because an abbreviation is not a name to a reader meeting it for the first time.
   * Two existing tests anchored on the old string and failed here; they anchor on the CODE now.
   */
  await mockAuth(page, ["COMPLIANCE_OFFICER"], "AR");
  await mockPolicies(page, [policy()]);

  await page.goto("/sla-policies");

  // The process, named — «طلب صاحب البيانات — الوصول أو الحذف».
  const named = page.getByText("طلب صاحب البيانات — الوصول أو الحذف", {
    exact: true,
  });
  await expect(named).toBeVisible();

  /*
   * ⛔ AND THE IDENTIFIER IS GONE. `expectNone` anchored on the named cell from the same render:
   * a bare count of zero cannot tell «named correctly» from «the table never rendered», which is
   * the defect this assertion exists to prove absent.
   */
  await expectNone(page.getByText("dsr_access_deletion", { exact: true }), named);

  /*
   * ⛔ AND `policyName` IS NOT RENDERED BESIDE IT. The two say the same thing in two languages, so
   * showing both is decision 153 ruling 1's two-copies defect — and in Arabic the second copy
   * would be the ENGLISH one, which is the complaint.
   */
  await expectNone(page.getByText("DSR — Access / Deletion", { exact: true }), named);

  // ⚠️ AND THE CODE STAYS, because it is what an inspector cites and what the api filters by.
  // It is machine text and reads as such (decision 49).
  await expect(
    page.getByText("SLA-DSR-ACCESS-DELETION", { exact: true }),
  ).toBeVisible();
});
test("offers the create form only where sla.policy.create is held", async ({ page }) => {
  await mockAuthWithCodes(page, ["sla.policy.read"]);
  await mockPolicies(page, [policy()]);
  await page.goto("/sla-policies");

  // Anchored on the list rendering, so the absence is not satisfied by a page that never mounted.
  /*
   * ⚠️ RE-POINTED TO THE POLICY CODE FOR §3 FINDING 12, and the code is a BETTER anchor than
   * what it replaced: the column used to render `policyName` and now renders the process NAME in
   * the reader's language, so a display string anchors differently per language. The code does
   * not — it is what an inspector cites and what the api filters by, identical in both runs.
   */
  await expect(
    page.getByText("SLA-DSR-ACCESS-DELETION", { exact: true }),
  ).toBeVisible();
  /*
   * ⚠️ RE-POINTED TO THE PAGE'S OWN CREATE BUTTON IN MESSAGE 70 §5. The control used to be the
   * form's own disclosure (`new-sla-policy-open`), rendered by `NewSlaPolicyForm` itself; now the
   * page draws it and the form lives in the list's side panel, so there is ONE disclosure instead
   * of a button that opens a panel containing a button that opens a form.
   *
   * 🔴 AND THE PAGE HAD TO LEARN THE PERMISSION, which it did not know before. The form gated
   * itself and returned `null`, which was right while it was an always-present block and is wrong
   * behind a button: a reader without `sla.policy.create` would have met a named create control
   * opening an EMPTY panel, which is decision 170's empty-beneath-its-own-gate defect. ⛔ The form
   * KEEPS its own gate too, so a second caller cannot render it ungated.
   */
  await expect(page.getByTestId("new-sla-policy")).toHaveCount(0);

  await mockAuthWithCodes(page, ["sla.policy.read", "sla.policy.create"]);
  await page.goto("/sla-policies");
  await expect(page.getByTestId("new-sla-policy")).toBeVisible();
});

/*
 * 🔴 THIS TEST IS INVERTED, AND THE REASON IS A RULING RATHER THAN A PREFERENCE.
 *
 * It read «the create form sits ABOVE the list it adds to», citing *«B.7 rule 1. A create form
 * below its own table is a control the reader scrolls past, and four screens were fixed for
 * exactly this»* — and that reasoning was sound about the choice it was comparing against.
 *
 * **Decision 195 ruling 2 settles the question a third way**: «المعلومات قبل النموذج» — the data
 * first, and the create form in a side panel behind a button at the top edge that names its
 * object. So neither «above» nor «below» is the shape any more.
 *
 * ⚠️ THE OLD EXPECTATION IS KEPT IN THE HALF THAT SURVIVES IT: the create CONTROL is still above
 * the table, because that is where `ListPage` puts it. What changed is that the FORM is not on
 * screen until it is asked for — so the claim is now about the form's own fields, which is the
 * defect the gate `check:form-first-viewport` was written to find and the reason that gate's
 * figure fell by one in this commit.
 */
test("the data comes first and the create form opens from the named button", async ({
  page,
}) => {
  await mockAuthWithCodes(page, ["sla.policy.read", "sla.policy.create"]);
  await mockPolicies(page, [policy()]);
  await page.goto("/sla-policies");

  // The list is what the screen opens on.
  const anchor = page.getByText("SLA-DSR-ACCESS-DELETION", { exact: true });
  await expect(anchor).toBeVisible();

  // And no field of the create form is, until it is asked for.
  await expectNone(page.getByTestId("new-sla-code"), anchor);
  await expectNone(page.getByTestId("new-sla-policy-form"), anchor);

  // The control that brings it IS still above the table — `ListPage` puts it in the header.
  const trigger = await page.getByTestId("new-sla-policy").boundingBox();
  const table = await page.getByRole("table").first().boundingBox();
  expect(trigger).not.toBeNull();
  expect(table).not.toBeNull();
  expect(trigger!.y).toBeLessThan(table!.y);

  await page.getByTestId("new-sla-policy").click();
  await expect(page.getByTestId("new-sla-policy-form")).toBeVisible();
  await expect(page.getByTestId("new-sla-code")).toBeVisible();
});

test("sends the policy, with an untouched optional field absent rather than empty", async ({
  page,
}) => {
  await mockAuthWithCodes(page, ["sla.policy.read", "sla.policy.create"]);
  await mockPolicies(page, [policy()]);

  let body: unknown = null;
  await page.route("**/sla/policies", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    body = route.request().postDataJSON();
    return route.fulfill({ status: 201, json: policy() });
  });
  await page.goto("/sla-policies");

  await page.getByTestId("new-sla-policy").click();
  await page.getByTestId("new-sla-code").fill("sla-quote-response");
  await page.getByTestId("new-sla-name").fill("  Quote response  ");
  await page.getByTestId("new-sla-process").fill("rfq_response");
  await page.getByTestId("new-sla-duration").fill("2");
  await page.getByTestId("new-sla-save").click();

  await expect(page.getByTestId("new-sla-policy-form")).toHaveCount(0);
  expect(body).toMatchObject({
    // Upper-cased for the server's pattern rather than 422'd back at the reader.
    policyCode: "SLA-QUOTE-RESPONSE",
    policyName: "Quote response",
    processType: "rfq_response",
    durationValue: 2,
    durationUnit: "BUSINESS_DAYS",
    sourceType: "INTERNAL_POLICY",
  });
  // An untouched optional field must be ABSENT, never ''. An empty string would store a workflow
  // state of "" instead of meaning "the whole process".
  expect(body).not.toHaveProperty("workflowState");
  expect(body).not.toHaveProperty("description");
});

test("does NOT offer REGULATORY without sla.policy.regulatory, and says why", async ({
  page,
}) => {
  // Measured: BRANCH_DEPARTMENT_MANAGER and EXECUTIVE_MANAGEMENT hold `sla.policy.create` and NOT
  // `sla.policy.regulatory` — so on the API they cannot change a policy to REGULATORY and could
  // create one that way. The form is what closes that.
  await mockAuthWithCodes(page, ["sla.policy.read", "sla.policy.create"]);
  await mockPolicies(page, [policy()]);
  await page.goto("/sla-policies");

  await page.getByTestId("new-sla-policy").click();
  const sourceType = page.getByTestId("new-sla-source-type");
  // Anchored on an option that IS offered, so "no REGULATORY option" cannot pass on an empty
  // select that never rendered.
  //
  // RE-POINTED, decision 59: the anchor named the raw ENUM MEMBER, which the select stopped
  // rendering once «داخلي» / "Internal policy" arrived. The ABSENCE half below needed no
  // change and that is not luck — `getByRole(name)` matches case-insensitive substrings, so
  // "REGULATORY" still matches a "Regulatory" option if one is ever wrongly offered. The
  // anchor is the half that had to move, which is the right way round: a stale ANCHOR fails
  // loudly, where a stale absence assertion would quietly stop being able to fail at all.
  await expect(
    sourceType.getByRole("option", { name: "Internal policy" }),
  ).toHaveCount(1);
  await expect(
    sourceType.getByRole("option", { name: "REGULATORY" }),
  ).toHaveCount(0);
  // Silence would read as "there is no such thing". The reader came here to state a target and
  // needs to know which grant they lack.
  await expect(page.getByTestId("new-sla-regulatory-note")).toContainText(
    "sla.policy.regulatory",
  );
});

test("REGULATORY demands BOTH citations before it will save", async ({ page }) => {
  await mockAuthWithCodes(page, [
    "sla.policy.read",
    "sla.policy.create",
    "sla.policy.regulatory",
  ]);
  await mockPolicies(page, [policy()]);
  await page.goto("/sla-policies");

  await page.getByTestId("new-sla-policy").click();
  await page.getByTestId("new-sla-code").fill("SLA-BREACH-NOTIFY");
  await page.getByTestId("new-sla-name").fill("Breach notification");
  await page.getByTestId("new-sla-process").fill("breach_notification");
  await page.getByTestId("new-sla-duration").fill("72");
  await page.getByTestId("new-sla-unit").selectOption("HOURS");

  await page.getByTestId("new-sla-source-type").selectOption("REGULATORY");
  await expect(page.getByTestId("new-sla-regulatory-warning")).toContainText(
    "naming the instrument",
  );
  await expect(page.getByTestId("new-sla-save")).toBeDisabled();

  // ONE citation at a time. Filling both at once cannot tell "both are required" from "one is" —
  // the same reason the insurance-line form asserts the English-only case is refused.
  await page.getByTestId("new-sla-source-reference").fill("PDPL 24/2023 art. 27");
  await expect(page.getByTestId("new-sla-save")).toBeDisabled();

  await page.getByTestId("new-sla-source-document").fill("PRIV-STD-01");
  await expect(page.getByTestId("new-sla-save")).toBeEnabled();
});

test("marks an internal SLA as NOT a legal requirement", async ({ page }) => {
  // The 3-business-day sanctions-match figure: drafted in this repo, tighter
  // than the standard KYC review, on reasoning that is the broker's and not a
  // regulator's. It must never read as law.
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await mockPolicies(page, [internalPolicy]);

  await page.goto("/sla-policies");

  await expect(
    page.getByText("Sanctions match review", { exact: false }),
  ).toBeVisible();
  await expect(
    page.getByText("Internal policy", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Not a legal requirement")).toBeVisible();
  await expect(page.locator('[data-regulatory="false"]')).toHaveCount(1);
});

test("shows a regulatory SLA with the instrument that requires it", async ({
  page,
}) => {
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await mockPolicies(page, [policy()]);

  await page.goto("/sla-policies");

  await expect(page.getByText("Regulatory — PRIV-STD-01 §6.4")).toBeVisible();
  await expect(page.locator('[data-regulatory="true"]')).toHaveCount(1);
  // A regulatory row must NOT carry the internal disclaimer.
  await expect(page.getByText("Not a legal requirement")).toHaveCount(0);
});

test("distinguishes the two side by side", async ({ page }) => {
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await mockPolicies(page, [policy(), internalPolicy]);

  await page.goto("/sla-policies");

  await expect(page.locator('[data-regulatory="true"]')).toHaveCount(1);
  await expect(page.locator('[data-regulatory="false"]')).toHaveCount(1);
});

test("shows business days as the unit, not raw hours", async ({ page }) => {
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await mockPolicies(page, [policy()]);

  await page.goto("/sla-policies");

  // SCOPED to the policies table, not weakened. This test is about the DURATION
  // rendering as a unit rather than raw hours, and the phrase now also appears in
  // the non-working-days section's own intro ("every deadline measured in business
  // days is counted against this calendar") — a second legitimate match, which
  // makes a page-wide query ambiguous rather than wrong.
  await expect(
    page.getByRole("table").first().getByText("business days"),
  ).toBeVisible();
});

test("a read-only role sees the policies but cannot edit them", async ({
  page,
}) => {
  await mockAuth(page, ["EXTERNAL_AUDITOR"]);
  await mockPolicies(page, [policy()]);

  await page.goto("/sla-policies");

  /*
   * ⚠️ RE-POINTED TO THE POLICY CODE FOR §3 FINDING 12, and the code is a BETTER anchor than
   * what it replaced: the column used to render `policyName` and now renders the process NAME in
   * the reader's language, so a display string anchors differently per language. The code does
   * not — it is what an inspector cites and what the api filters by, identical in both runs.
   */
  await expect(
    page.getByText("SLA-DSR-ACCESS-DELETION", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Read only")).toBeVisible();
  await expect(page.getByRole("button", { name: "Deactivate" })).toHaveCount(0);
});

test("the update code alone offers Save and NOT the off switch", async ({
  page,
}) => {
  // Four-action Phase 4, owner-ruled. No ROLE NAME can express "may correct a deadline, may not switch
  // the SLA off" — every seeded role that held the umbrella received all four successors — so this mocks
  // an exact permission set, the same reason `payment-channels.spec.ts` does.
  await mockAuthWithCodes(page, ["sla.policy.read", "sla.policy.update"]);
  await mockPolicies(page, [policy()]);

  await page.goto("/sla-policies");

  // The anchor, asserted first: the write control this role DOES hold rendered. Without it the absence
  // below is satisfied by a page that never hydrated.
  await expect(page.getByRole("button", { name: "Save" })).toBeVisible();
  await expectNone(
    page.getByRole("button", { name: "Deactivate" }),
    page.getByRole("button", { name: "Save" }),
  );
});

test("the deactivate code alone offers the off switch and NOT Save", async ({
  page,
}) => {
  // The inverse, and the direction that would go unnoticed: a deactivate code quietly carrying the edit
  // is the umbrella surviving under a narrower name.
  await mockAuthWithCodes(page, ["sla.policy.read", "sla.policy.deactivate"]);
  await mockPolicies(page, [policy()]);

  await page.goto("/sla-policies");

  await expect(page.getByRole("button", { name: "Deactivate" })).toBeVisible();
  await expectNone(
    page.getByRole("button", { name: "Save" }),
    page.getByRole("button", { name: "Deactivate" }),
  );
});

test("surfaces a permission failure rather than an empty list", async ({
  page,
}) => {
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await page.route("**/sla/policies*", (route) =>
    route.fulfill({ status: 403, json: { message: "Forbidden" } }),
  );

  await page.goto("/sla-policies");

  await expect(
    page.getByRole("alert").filter({ hasText: "sla.policy.read" }),
  ).toBeVisible();
  await expect(page.getByText("No policies.")).toHaveCount(0);
});

/*
 * THE NON-WORKING-DAY CALENDAR — `GET`/`POST /sla/holidays`, which had no web
 * caller at all (IMPROVEMENTS § 1.44, § 1.57).
 *
 * The empty state is the interesting one and it is not an empty state: the dev
 * database holds zero holiday rows, so every business-day deadline in the system
 * is computed as though Fridays were the only non-working days of the year, and
 * the resulting figures overstate the brokerage's lateness against itself.
 */

test("says plainly that an EMPTY calendar makes every business-day deadline wrong", async ({
  page,
}) => {
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await mockPolicies(page, [internalPolicy]);

  await page.goto("/sla-policies");
  // Anchor: the section rendered at all.
  await expect(page.getByTestId("sla-holidays")).toBeVisible();

  const warning = page.getByTestId("sla-holidays-empty-warning");
  await expect(warning).toBeVisible();
  // The DIRECTION of the error is the part that matters to the owner, so it is
  // asserted rather than just the presence of a warning.
  await expect(warning).toContainText("overstate lateness");
});

test("does NOT warn once the calendar has days in it", async ({ page }) => {
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await mockPolicies(page, [internalPolicy]);
  await mockHolidays(page, [holidayRow()]);

  await page.goto("/sla-policies");
  // Positive anchor from the same render before asserting the absence.
  await expect(page.getByTestId("sla-holiday-hol-1")).toContainText(
    "Independence Day",
  );
  await expect(page.getByTestId("sla-holidays-empty-warning")).toHaveCount(0);
  /* 🔴 CLOSURE B ITEM 14 — AND THIS COMMENT WAS RIGHT ABOUT THE HAZARD AND WRONG ABOUT THE
     SHAPE, exactly as the helper it was describing. «Rendered as the stored UTC day, never shifted
     by a local-time conversion» is the real danger — a whole-day value parsed as midnight UTC
     renders the PREVIOUS day in any negative offset. The old answer was to print the ISO slice,
     which avoided the shift and left an ISO date on screen.
     ⟶ `formatWholeDay` is BOTH halves: the reader's shape AND `timeZone: 'UTC'`, so the day is
       still unshifted. The assertion moves to the shape and the guarantee is unchanged. */
  await expect(page.getByTestId("sla-holiday-hol-1")).toContainText(
    "25/05/2026",
  );
  await expect(page.getByTestId("sla-holiday-hol-1")).toContainText(
    "All calendars",
  );
});

test("records a non-working day, defaulting to every calendar", async ({
  page,
}) => {
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await mockPolicies(page, [internalPolicy]);
  const calls = await captureHolidayPosts(page);

  await page.goto("/sla-policies");
  const add = page.getByTestId("sla-holiday-add");
  // Neither field filled: the button must not send a request the DTO refuses.
  await expect(add).toBeDisabled();

  await page.getByTestId("sla-holiday-date").fill("2026-05-25");
  await expect(add).toBeDisabled(); // a date with no occasion is still refused
  await page.getByTestId("sla-holiday-name").fill("  Independence Day  ");
  await expect(add).toBeEnabled();
  await add.click();

  await expect.poll(() => calls.length).toBe(1);
  // No `calendarType` at all rather than a null: omitted means every calendar,
  // and the DTO whitelist refuses a field it does not declare.
  expect(calls[0].body).toEqual({
    observedOn: "2026-05-25",
    name: "Independence Day",
  });
});

test("sends the named calendar when one is chosen", async ({ page }) => {
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await mockPolicies(page, [internalPolicy]);
  const calls = await captureHolidayPosts(page);

  await page.goto("/sla-policies");
  await page.getByTestId("sla-holiday-date").fill("2026-05-25");
  await page.getByTestId("sla-holiday-name").fill("Office closure");
  await page.getByTestId("sla-holiday-calendar").selectOption("CUSTOM");
  await page.getByTestId("sla-holiday-add").click();

  await expect.poll(() => calls.length).toBe(1);
  expect(calls[0].body).toEqual({
    observedOn: "2026-05-25",
    name: "Office closure",
    calendarType: "CUSTOM",
  });
});

test("shows her #29 when the day is already recorded - not #30, and not the day", async ({
  page,
}) => {
  // A duplicate used to be an unhandled P2002 and a 500. Two people working from
  // the same published holiday list is ordinary, and "the system is broken" is
  // the wrong thing to tell the second one.
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await mockPolicies(page, [internalPolicy]);
  await captureHolidayPosts(page, 409);

  await page.goto("/sla-policies");
  await page.getByTestId("sla-holiday-date").fill("2026-05-25");
  await page.getByTestId("sla-holiday-name").fill("Independence Day");
  await page.getByTestId("sla-holiday-add").click();

  /*
   * 🔴 CORRECTED BY OWNER DECISION 172 — THIS ASSERTED THE SERVER'S OWN ENGLISH, and its own name
   * said so: «shows the API's own sentence when the day is already recorded». A duplicate day is a
   * 409, so it now takes her #29.
   *
   * ⚠️ AND #29 IS A STATED JUDGEMENT THE MAP ITSELF RECORDS. A 409 is both «somebody else edited
   * this» (#29) and «that is a duplicate» (#30); nothing on the wire tells them apart, so
   * `refusalSentence` chooses the one that says what to DO. Here the truth is #30, and the day's
   * own date is lost with it. ⚠️ REPORTED — `SlaHolidayCalendar`'s comment used to call the api's
   * sentence «more useful than a generic failure», which was true and was true IN ENGLISH.
   */
  await expect(page.getByTestId("sla-holiday-add-error")).toContainText(
    "Someone else edited this record",
  );
  await expect(page.getByTestId("sla-holiday-add-error")).not.toContainText(
    "non-working day",
  );
});

test("a reader without sla.holiday.create sees the calendar and no form", async ({
  page,
}) => {
  // The External Auditor holds sla.policy.read and not sla.holiday.create.
  await mockAuthWithCodes(page, ["sla.policy.read"]);
  await mockPolicies(page, [internalPolicy]);
  await mockHolidays(page, [holidayRow()]);

  await page.goto("/sla-policies");
  // Anchor: they can read the calendar.
  await expect(page.getByTestId("sla-holiday-hol-1")).toBeVisible();
  await expect(page.getByTestId("sla-holiday-add")).toHaveCount(0);
  await expect(page.getByText("sla.holiday.create")).toBeVisible();
});

test("names what the year still owes, in occasions and in days", async ({ page }) => {
  // THE POINT OF THE PER-YEAR VIEW. Jordan's Islamic holidays are set by official
  // announcement and can differ by a day from any calendar conversion, so the system
  // does not compute them — which means an office has to be TOLD which ones it has not
  // entered. A calendar that only lists what is present cannot say that.
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await mockPolicies(page, [internalPolicy]);
  await mockHolidays(page, [holidayRow()]);

  await page.goto("/sla-policies");
  await expect(page.getByTestId("sla-holiday-year-owes")).toBeVisible();

  // The LENGTHS are shown, because an officer entering Eid al-Adha has to know it is
  // five days and not four.
  await expect(page.getByTestId("sla-holiday-missing-eid_al_adha")).toContainText(
    "5 days",
  );
  await expect(page.getByTestId("sla-holiday-missing-eid_al_fitr")).toContainText(
    "4 days",
  );
  await expect(page.getByTestId("sla-holiday-missing-islamic_new_year")).toContainText(
    "1 days",
  );
});

/*
 * 🔴 INVERTED, NOT DELETED — owner decision 200 ruling 3, message 73 row 11.
 *
 * This test used to press «add the fixed holidays for this year» and assert the call went out. The
 * four fixed national dates are the PLATFORM's now — one `OfficialHoliday` row per date for every
 * office, written by the seed — and migration `20270107100000` deduplicated twenty-four per-office
 * copies away. The button would have re-created them one press at a time.
 *
 * ⟶ So the claim is now the ABSENCE, which is the thing that must stay true. ⛔ A deleted test
 * would lose the record that this control ever existed and why it went; a loosened one would no
 * longer distinguish anything. The `/customers` and `/rfqs` base-shape probes are the precedent.
 *
 * ⚠️ AND THE ANCHOR IS THE MOVING-OCCASION PROMPT, which is still on this screen: an absence with
 * no visible anchor is satisfied by a page that failed to load, which is the defect
 * `check:absence` exists to refuse.
 */
test("does NOT offer to fill the four fixed dates — those are the platform's", async ({
  page,
}) => {
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await mockPolicies(page, [internalPolicy]);
  await mockHolidays(page, []);

  await page.goto("/sla-policies");
  await expectNone(
    page.getByTestId("sla-holiday-add-fixed"),
    page.getByTestId("sla-holiday-year-owes"),
  );
});

test("enters a moving occasion from its FIRST day only", async ({ page }) => {
  // Only the start date is collected. The server supplies the length from the
  // occasion, so a five-day Eid cannot be entered as four by a screen that forgot —
  // and no date is ever computed from a Hijri conversion.
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await mockPolicies(page, [internalPolicy]);
  await mockHolidays(page, [holidayRow()]);
  const calls = await captureYearWrites(page);

  await page.goto("/sla-policies");
  const add = page.getByTestId("sla-holiday-add-occasion");
  await expect(add).toBeDisabled();

  await page.getByTestId("sla-holiday-occasion").selectOption("eid_al_adha");
  await expect(add).toBeDisabled(); // an occasion with no date is still refused
  await page.getByTestId("sla-holiday-occasion-start").fill("2026-05-27");
  await expect(add).toBeEnabled();
  await add.click();

  await expect.poll(() => calls.length).toBe(1);
  // No `days` field: the length is a fact about the occasion, not a caller's input.
  expect(calls[0].body).toEqual({
    occasionKey: "eid_al_adha",
    startDate: "2026-05-27",
  });
});

test("says a year is complete when nothing is missing", async ({ page }) => {
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await mockPolicies(page, [internalPolicy]);
  await mockHolidays(page, [holidayRow()], {
    missingFixed: [],
    missingOccasions: [],
  });

  await page.goto("/sla-policies");
  await expect(page.getByTestId("sla-holiday-year-complete")).toBeVisible();
  // Positive anchor above, so this absence cannot pass on an unrendered section.
  await expect(page.getByTestId("sla-holiday-year-owes")).toHaveCount(0);
});

test("a reader without the write code is told what is missing but cannot fill it", async ({
  page,
}) => {
  // The missing list is information an auditor wants even when they cannot act on it.
  await mockAuthWithCodes(page, ["sla.policy.read"]);
  await mockPolicies(page, [internalPolicy]);
  await mockHolidays(page, []);

  await page.goto("/sla-policies");
  await expect(page.getByTestId("sla-holiday-year-owes")).toBeVisible();
  await expect(page.getByTestId("sla-holiday-add-fixed")).toHaveCount(0);
  await expect(page.getByTestId("sla-holiday-add-occasion")).toHaveCount(0);
});

test("renders in Arabic with RTL direction", async ({ page }) => {
  await mockAuth(page, ["COMPLIANCE_OFFICER"], "AR");
  await mockPolicies(page, [internalPolicy]);

  await page.goto("/sla-policies");

  await expect(
    page.getByRole("heading", { name: "سياسات مستوى الخدمة" }),
  ).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  // The distinction must survive translation — this is the claim that matters.
  /*
   * 🔴 CLOSURE B ITEM 5 — THIS ASSERTION PINNED THE SCREEN'S OWN UNRATIFIED COPY.
   *
   * It read «سياسة داخلية», which was in a hand-written map inside the page. The dictionary has
   * carried `slapSourceInternalPolicy: 'داخلي'` since decision 153, and `ENUM_LABEL.SlaSourceType`
   * points at it — so the screen and the register disagreed and the SCREEN was winning, with this
   * test holding it in place.
   *
   * ⛔ THE ASSERTION IS CORRECTED, NOT DELETED, and the old expectation is kept here: a test named
   * for a source label that pinned the wrong one is the record of how it survived.
   *
   *   was: «سياسة داخلية»  (the page's own map)
   *   now: «داخلي»          (`slapSourceInternalPolicy`, ratified)
   */
  await expect(page.getByText("داخلي", { exact: true })).toBeVisible();
  // Scoped to the TABLE: the intro paragraph also explains what a
  // non-regulatory SLA means, so a page-wide match is ambiguous. The claim
  // being tested is that the ROW carries the disclaimer.
  await expect(
    page.locator("table").getByText("ليست إلزاماً قانونياً"),
  ).toBeVisible();
});

test("sla-policies screen has no serious/critical accessibility violations @a11y", async ({
  page,
}) => {
  /*
   * THE SECOND OF THE TWO COMPLIANCE SCREENS THAT HAD NO @a11y TEST AT ALL. Measured when
   * `/screening-health` gained its own: 84 of 121 specs carry one, and of the 37 that did not,
   * these two were the only COMPLIANCE screens. One was written then; this is the other.
   *
   * IN ARABIC, for the same two reasons as its sibling: these words were written for that reading
   * direction, and this screen is three TABLES — the policies, the holiday calendar and the
   * occasions it still owes. `Table`'s own history here is a keyboard trap axe raised ONLY once a
   * region actually overflowed, and this batch removed sixteen redundant scrollers across nine
   * screens, so the markup around every table in the product moved.
   *
   * Anchored on content from each of the two surfaces the screen loads independently, so a run
   * where one request escaped the mocks cannot pass as a clean a11y result over half a screen.
   */
  await mockAuth(page, ["COMPLIANCE_OFFICER"], "AR");
  await mockPolicies(page, [internalPolicy, policy({ id: "p-1" })]);
  await mockHolidays(page, [holidayRow()]);

  await page.goto("/sla-policies");
  await expect(
    page.getByRole("heading", { name: "سياسات مستوى الخدمة" }),
  ).toBeVisible();
  await expect(
    page.locator("table").first().getByText("ليست إلزاماً قانونياً"),
  ).toBeVisible();

  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    ),
  ).toEqual([]);
});

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════════
 * WHO MAY CHANGE EACH DURATION — OWNER DECISION 137, message 73 row 15
 * ═══════════════════════════════════════════════════════════════════════════════════════════════
 *
 * A duration a legal ARTICLE states is read-only and shows the article; everything else is an
 * internal standard the office sets and changes.
 *
 * ⚠️ THE FIXTURE CARRIES ONE OF EACH, because the two render different sentences — and a fixture
 * with only the office's kind could not tell «the lock renders» from «nothing is ever locked».
 */
const ARTICLE_POLICY = {
  ...internalPolicy,
  id: 'sla-locked',
  policyCode: 'dsr_access_deletion',
  policyName: 'Data subject request',
  sourceType: 'REGULATORY',
  isRegulatory: true,
  sourceDocument: 'PDPL No. 24/2023',
  sourceSection: 'art. 15/d',
  durationLocked: true,
  lockedByArticle: 'art. 15/d',
};

const OFFICE_POLICY = {
  ...internalPolicy,
  id: 'sla-office',
  durationLocked: false,
  lockedByArticle: null,
};

test('says which durations are the office OWN and which an article states', async ({
  page,
}) => {
  await mockAuth(page, ['COMPLIANCE_OFFICER']);
  await mockPolicies(page, [ARTICLE_POLICY, OFFICE_POLICY]);
  await page.goto('/sla-policies');

  const locked = page.locator('[data-duration-locked="true"]').first();
  await expect(locked).toBeVisible();
  // 🔴 AND THE ARTICLE IS NAMED. «Read-only» without it is an assertion a reader cannot check.
  await expect(locked).toContainText('art. 15/d');

  /*
   * ⛔ AND THE LOCKED ROW OFFERS NO EDITABLE FIGURE AND NO SAVE. The api refuses a locked
   * duration by name, so a box on screen would be a control whose every use is refused — the
   * frontend directive's own rule, and the one `SlaRowActions` would otherwise inherit.
   *
   * ⚠️ The OTHER row keeps both, which is what makes this an absence rather than a screen with no
   * controls at all.
   */
  await expect(page.locator('[data-sla-duration="sla-locked"]')).toHaveCount(0);
  await expect(page.locator('[data-sla-duration="sla-office"]')).toHaveCount(1);

  await expect(
    page.locator('[data-duration-locked="false"]').first(),
  ).toBeVisible();
});

test('🔴 no longer claims a legal text requires a deadline whose citation is our own standard', async ({
  page,
}) => {
  /*
   * THE DEFECT THE MEASUREMENT EXPOSED. The intro used to read «"تنظيمي" يعني أنّ هناك نصاً
   * قانونياً يوجبها ويُذكر مرجعه» — a legal text requires it and its reference is given — while
   * twelve of the twenty shipped rows cite a `PRIV-STD-*` section, which is the office's OWN
   * privacy-management document. A compliance officer was told twelve deadlines are legally
   * required with the office's own standard offered as the proof.
   */
  await mockAuth(page, ['COMPLIANCE_OFFICER']);
  await mockPolicies(page, [OFFICE_POLICY]);
  await page.goto('/sla-policies');

  /*
   * ⚠️ ANCHORED ON THE PAGE'S OWN HEADING rather than a test id: `ListPage` draws the description
   * and the screen adds no hook of its own, and inventing one for an assertion is a test hook that
   * exists only for the test.
   */
  /*
   * ⚠️ SCOPED TO `PageHeader`'s OWN `<header>` — `check:absence` refused a page-wide `getByText`
   * here, and rightly: a page-wide text absence can match an element the test is not about, and
   * the sentence under test lives in exactly one place.
   */
  const header = page.locator('header').filter({
    has: page.getByRole('heading', { name: 'SLA policies' }),
  });
  await expect(header).toBeVisible();
  await expect(header.getByText('who may change it')).toBeVisible();
  /*
   * ⛔ THE OLD CLAIM IS ASSERTED ABSENT, which is the half that matters: a test for the new
   * sentence alone would pass against a screen carrying both.
   */
  await expectAbsentWithin(header, (scope) =>
    scope.getByText('an instrument requires it'),
  );
});

test('@shot the durations screen', async ({ page }) => {
  /*
   * ⚠️ `shotAuth` AND ARABIC — decision 199 is about what a reader's screen shows, and the
   * sentence row 15 rewrote is the Arabic one.
   */
  await shotAuth(page, ['COMPLIANCE_OFFICER']);
  await mockPolicies(page, [ARTICLE_POLICY, OFFICE_POLICY]);
  await page.goto('/sla-policies');
  await expect(page.locator('[data-duration-locked="true"]').first()).toBeVisible();
  await shot(page, 'row-15-durations', SHOTS_DIR_73);
});
