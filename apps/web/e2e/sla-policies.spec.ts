import { expect, test, type Page } from "@playwright/test";
import { shotAuth } from './support/shot';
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

/*
 * ⬛ `captureYearWrites` AND `captureHolidayPosts` WENT WITH THE TESTS THEY SERVED — row 21.
 *
 * Both captured writes to `/sla/holidays*`, which is the route set the retired block posted to.
 * ⚠️ eslint naming them unused is what surfaced it, and an unused helper after a move is a
 * BEHAVIOUR question rather than a tidy-up — the question here is «does anything still write to
 * those routes from this screen», and the answer is that this screen no longer draws a holiday
 * calendar at all. The declare and end writes are `working-calendar.spec.ts`'s, over
 * `/calendar/holidays`.
 */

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

  /*
   * ⛔ AND THE CODE IS GONE TOO — message 73-b row 21, INVERTED rather than deleted.
   *
   * This asserted the code is VISIBLE, «because it is what an inspector cites and what the api
   * filters by». Both halves are facts about the DATA and neither is a reason to print it: the
   * api filters by it without a reader seeing it, and an inspector reading a deadline register
   * needs to know WHICH deadline, which the Arabic name says.
   *
   * 🔴 And it was actively misleading, because a code and a name do not answer the same
   * question — two rows can share one `processType`, and so one Arabic name, under two different
   * codes. A machine code under a repeated name reads as the disambiguator and is not one.
   *
   * ⚠️ The claim is kept and turned over: the whole first column is now the process in Arabic
   * and NOTHING else, which is what «عمود العملية بطلع انجليزي» asked for.
   */
  await expectNone(
    page.getByText("SLA-DSR-ACCESS-DELETION", { exact: true }),
    named,
  );
});
test("offers the create form only where sla.policy.create is held", async ({ page }) => {
  await mockAuthWithCodes(page, ["sla.policy.read"]);
  await mockPolicies(page, [policy()]);
  await page.goto("/sla-policies");

  // Anchored on the list rendering, so the absence is not satisfied by a page that never mounted.
  /*
   * ⚠️ RE-POINTED TO THE POLICY CODE FOR §3 FINDING 12, and the code is a BETTER anchor than
   * what it replaced: the column used to render `policyName` and now renders the process NAME in
   * the reader's language, so a display string anchors differently per language.
   *
   * ⚠️ IT USED TO ANCHOR ON THE POLICY CODE, which was language-free because it was MACHINE text
   * printed under every name. Message 73-b row 21 took that off the screen — one Arabic name per
   * duration and no code — so the anchor is the row's own test hook now: `data-pipeline-row`
   * carries the record's id, which is language-free for the same reason the code was and is not
   * something a reader has to look at.
   */
  await expect(page.locator('[data-pipeline-row="p-1"]')).toBeVisible();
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

  // The list is what the screen opens on. ⚠️ Anchored on the row's own hook rather than on the
  // policy code, which message 73-b row 21 took off the screen.
  const anchor = page.locator('[data-pipeline-row="p-1"]');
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
   *
   * ⚠️ RE-ANCHORED ON `data-pipeline-row` IN MESSAGE 73-b ROW 21 — the code is no longer printed
   * under the name, and a row id is language-free in exactly the way the code was.
   */
  await expect(page.locator('[data-pipeline-row="p-1"]')).toBeVisible();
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

test("a figure typed while the one before it is being saved stays in its box", async ({
  page,
}) => {
  await mockAuthWithCodes(page, ["sla.policy.read", "sla.policy.update"]);
  let stored = 15;
  await page.route("**/sla/policies*", (route) =>
    route.fulfill({ status: 200, json: [policy({ durationValue: stored })] }),
  );
  let answer: () => void = () => undefined;
  const held = new Promise<void>((resolve) => {
    answer = resolve;
  });
  await page.route("**/sla/policies/p-1", async (route) => {
    await held;
    stored = 16;
    await route.fulfill({ status: 200, json: policy({ durationValue: 16 }) });
  });
  await page.goto("/sla-policies");
  const box = page.locator('[data-sla-duration="p-1"]');
  const save = page.getByRole("button", { name: "Save" });
  await box.fill("16");
  await save.click();
  await expect(save).toBeDisabled();
  await box.fill("17");
  answer();
  // Enabled again only when the list was read anew: the box still holds what was typed.
  await expect(save).toBeEnabled();
  await expect(box).toHaveValue("17");
});

// The box went back to the old figure while the list was being read again, and that old figure,
// typed at that moment, was no change at all: the new list then wrote over it.
test("the figure of before, typed while the list is being read again, stays in its box", async ({
  page,
}) => {
  await mockAuthWithCodes(page, ["sla.policy.read", "sla.policy.update"]);
  let stored = 15;
  let answer: () => void = () => undefined;
  const held = new Promise<void>((resolve) => {
    answer = resolve;
  });
  await page.route("**/sla/policies*", async (route) => {
    if (stored === 16) await held;
    await route.fulfill({
      status: 200,
      json: [policy({ durationValue: stored })],
    });
  });
  await page.route("**/sla/policies/p-1", async (route) => {
    stored = 16;
    await route.fulfill({ status: 200, json: policy({ durationValue: 16 }) });
  });
  await page.goto("/sla-policies");
  const box = page.locator('[data-sla-duration="p-1"]');
  const save = page.getByRole("button", { name: "Save" });
  await box.fill("16");
  const readAgain = page.waitForRequest(
    (r) => r.method() === "GET" && /\/sla\/policies(\?|$)/.test(r.url()),
  );
  await save.click();
  await readAgain;
  await expect(box).toHaveValue("16");
  await box.fill("15");
  answer();
  await expect(save).toBeEnabled();
  await expect(box).toHaveValue("15");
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
    route.fulfill({ status: 403, json: { code: "PERMISSION_IS_NOT_HELD", message: "Forbidden" } }),
  );

  await page.goto("/sla-policies");

  await expect(
    page.getByRole("alert").filter({ hasText: "sla.policy.read" }),
  ).toBeVisible();
  await expect(page.getByText("No policies.")).toHaveCount(0);
});

/*
 * ⬛ THE HOLIDAY CALENDAR IS NOT ON THIS SCREEN — message 73-b row 21.
 *
 * Eleven tests stood here, driving `SlaHolidayCalendar` through `/sla-policies`. Their subject
 * left this screen, and the record of WHY is worth more than the tests were:
 *
 * 🔴 **ROW 11 BUILT THE REPLACEMENT AND LEFT THE ORIGINAL MOUNTED.** `/settings/working-calendar`
 * reads `/calendar/holidays`, which is the SAME `SlaHoliday` table this block wrote — so the
 * product carried two holiday user interfaces over one table, and the DURATIONS screen drew the
 * older one. It is also the one that rendered occasion names through `nameEn`, so «Islamic New
 * Year» appeared on an Arabic screen while `nameAr` sat in the same object.
 *
 * ⟶ The listing, declaring and ending tests are not re-homed because the calendar screen already
 *   holds them, in a better form (`working-calendar.spec.ts`): an Arabic name is REQUIRED, a
 *   holiday is ENDED rather than deleted, and the row names who declared it.
 *
 * ⚠️ The two things that had NO home there moved with the block rather than being dropped — the
 *   empty-calendar warning and «what this year still owes» — and they are tested where they now
 *   live. ⛔ A capability does not disappear because the screen that happened to host it was
 *   tidied.
 *
 * ⚠️ AND ONE CLAIM STAYS HERE, INVERTED: the durations screen must not grow a holiday calendar
 *   again. The anchor is the durations table from the same render, because an absence with no
 *   visible anchor is satisfied by a page that failed to load.
 */
test("the durations screen draws no holiday calendar at all", async ({
  page,
}) => {
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await mockPolicies(page, [internalPolicy]);

  await page.goto("/sla-policies");

  /*
   * ⚠️ `data-pipeline-table`, NOT `getByTestId`. `Pipeline` publishes the caller's `testId` as
   * `data-pipeline` on the frame and `data-pipeline-table` on the table — it does not append
   * «-table» to a `data-testid`, which is what the first draft of this assertion assumed.
   */
  const table = page.locator('[data-pipeline-table="sla-policies"]');
  await expect(table).toBeVisible();

  await expectNone(page.getByTestId("sla-holiday-add"), table);
  await expectNone(page.getByTestId("sla-holiday-year-owes"), table);
  await expectNone(page.getByTestId("sla-holidays-empty-warning"), table);
});

test("renders in Arabic with RTL direction", async ({ page }) => {
  await mockAuth(page, ["COMPLIANCE_OFFICER"], "AR");
  await mockPolicies(page, [internalPolicy]);

  await page.goto("/sla-policies");

  await expect(
    page.getByRole("heading", {
      name: "مُدَدُ الخدمةِ التي يضعها مكتبك",
    }),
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
    page.getByRole("heading", {
      name: "مُدَدُ الخدمةِ التي يضعها مكتبك",
    }),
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
/*
 * 🔴 A LOCKED ROW IS A RENDER FIXTURE FOR A STATE THE REGISTRY DOES NOT HOLD — row 21.
 *
 * This cited «PDPL No. 24/2023» + «art. 15/d», and BOTH halves were wrong:
 *
 *   1. **NOTHING IS LOCKED.** Measured over `SLA_POLICY_SOURCES`: 20 entries, **0 locked** —
 *      12 are classified REGULATORY and not one cites a statute, every reference being a
 *      `PRIV-STD-*` or `PRIV-SOP-*` section the office itself wrote. Row 15 says so in its own
 *      proof; the fixture then put a lock on screen anyway, and the capture photographed it.
 *   2. **THE CITATION NAMED TWO DIFFERENT INSTRUMENTS AT ONCE.** In this repository «art. 15/d»
 *      is the CENTRAL BANK's — «تعليمات ترخيص وسيط التأمين … رقم (9) لسنة 2026», the three-insurer
 *      rule, transcribed in `declared-act.config.ts`. PDPL No. 24/2023 is the data-protection
 *      LAW. Gluing one's article number to the other's name produces a reference that looks
 *      checkable and resolves to nothing.
 *
 * ⟶ So the citation is a declared PLACEHOLDER. The two tests below are a RENDER contract — «when
 *   the api says a duration is locked, the screen shows the article and offers no box» — and the
 *   article string is opaque to them. ⛔ The LOCK RULE itself is not tested here: that is
 *   `duration-lock.config.spec.ts`, which drives the real registry.
 *
 * ⛔ AND NO CAPTURE IS TAKEN OVER THIS ROW. A screenshot is evidence a person reads, and a
 *   picture of a deadline marked «تنصّ عليها مادة» is a claim about Jordanian law that this
 *   product must not make while no article has been recorded against any figure.
 */
const PLACEHOLDER_ARTICLE = 'المادة (مثال)';

const ARTICLE_POLICY = {
  ...internalPolicy,
  id: 'sla-locked',
  /*
   * ⚠️ A DIFFERENT `processType` FROM `internalPolicy`, WHICH IS LOAD-BEARING. The screen names a
   * row from its process alone, and this fixture used to override the CODE and the English name
   * while inheriting `sanctions_match_review` — so both rows rendered «البتّ في مطابقة قوائم
   * العقوبات» and the capture showed one register with one name twice.
   */
  policyCode: 'SLA-DSR-ACCESS-DELETION',
  processType: 'dsr_access_deletion',
  policyName: 'Data subject request',
  sourceType: 'REGULATORY',
  isRegulatory: true,
  sourceDocument: 'نصّ تجريبي — ليس مرجعاً حقيقياً',
  sourceSection: PLACEHOLDER_ARTICLE,
  durationLocked: true,
  lockedByArticle: PLACEHOLDER_ARTICLE,
};

const OFFICE_POLICY = {
  ...internalPolicy,
  id: 'sla-office',
  durationLocked: false,
  lockedByArticle: null,
};

/** A second office-owned row, so a capture shows two durations with two DIFFERENT names. */
const OFFICE_POLICY_2 = {
  ...internalPolicy,
  id: 'sla-office-2',
  policyCode: 'SLA-COMPLAINT-RESOLUTION',
  processType: 'complaint_resolution',
  policyName: 'Complaint resolution',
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
  await expect(locked).toContainText(PLACEHOLDER_ARTICLE);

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
    has: page.getByRole('heading', {
      name: 'Service durations your office sets',
    }),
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
   *
   * 🔴 AND THE CAPTURE IS TAKEN OVER TWO OFFICE-OWNED ROWS, WHICH IS THE MEASURED STATE —
   * message 73-b row 21. It used to include `ARTICLE_POLICY`, so the proof shot for «who may
   * change each duration» showed a row marked «تنصّ عليها مادة» beside a citation naming a law
   * nobody has read a duration out of. Measured over the real registry: **20 entries, 0 locked**.
   * ⟶ A picture of this screen that shows a lock is a picture of something the product does not
   *   do, and a coordinator reading it would close the row on a claim the office cannot stand on.
   *
   * ⚠️ TWO ROWS WITH TWO DIFFERENT PROCESSES, so the capture also shows what row 21 fixed: one
   * Arabic name per duration, and no machine code under it.
   */
  await shotAuth(page, ['COMPLIANCE_OFFICER']);
  await mockPolicies(page, [OFFICE_POLICY, OFFICE_POLICY_2]);
  await page.goto('/sla-policies');
  await expect(
    page.locator('[data-duration-locked="false"]').first(),
  ).toBeVisible();
      /*
       * ⛔ THE CAPTURE THAT STOOD HERE WAS REMOVED IN MESSAGE 74 ROW 4, AND THE REASON IS A DEFECT
       * IT WAS CAUSING EVERY RUN.
       *
       * It wrote into `docs/message-73-shots/`, which is a CLOSED message's evidence — read and
       * accepted by the coordinator at those exact bytes. So every run of this spec silently
       * rewrote a picture nobody had asked to re-take, and `git status` came back dirty after a
       * test run. Found exactly that way, while staging row 4.
       *
       * ⚠️ The call was correct when it was written: the natural place to photograph a screen is
       * the spec that already drives it. What makes it wrong is that the message CLOSED — a
       * one-time artefact left behind as a standing side effect.
       *
       * ⛔ The assertions above are untouched. They are what lives on; the picture was evidence for
       * one row, and it is still on disk, unchanged.
       */
});

test('@shot the durations screen, filtered', async ({ page }) => {
  /*
   * ROW 21's PICTURE, AND IT IS A DIFFERENT STATE RATHER THAN A SECOND ANGLE.
   *
   * ⚠️ `check:message-73` compares captures BY BYTES — two rows cannot be proven by one
   * picture — so this opens on «الكل» where row 15's opens on «سارية». That is also the
   * stronger picture for THIS row: the strip used to be a `Stepper` drawing step ORDINALS
   * («4 · 3 · 1») beside the status words, and what replaced it is a real `role="tablist"` whose
   * selection moves. A capture of the same tab as row 15 could not show that it moves.
   */
  await shotAuth(page, ['COMPLIANCE_OFFICER']);
  await mockPolicies(page, [OFFICE_POLICY, OFFICE_POLICY_2]);
  await page.goto('/sla-policies');

  const strip = page.getByTestId('sla-status-tabs');
  await expect(strip).toBeVisible();
  await strip.getByRole('tab', { name: 'الكل' }).click();
  await expect(
    strip.getByRole('tab', { name: 'الكل' }),
  ).toHaveAttribute('aria-selected', 'true');

});
