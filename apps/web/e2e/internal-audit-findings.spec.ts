import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { permissionsForRoles } from "./fixtures/role-permissions";
import { expectNone } from "./support/anchored";
import { expectAbsentWithin } from "./support/anchored";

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
  await page.route("**/auth/refresh", (route) =>
    route.fulfill({ status: 200, json: { accessToken: "fake-access-token" } }),
  );
  await page.route("**/auth/me", (route) =>
    route.fulfill({ status: 200, json: { ...ME_BASE, roles, permissions: permissionsForRoles(roles) } }),
  );
}

const FINDINGS = [
  {
    id: "finding-1",
    auditPeriodLabel: "Q3 2026 Internal Audit",
    /*
     * 🔴 §3 FINDING 8 — `null` BOTH, which is what the EIGHT rows already on the owner's
     * database look like: a label and no dates. A MOCKED ENDPOINT CANNOT DROP A FIELD THE API
     * SENDS, and this is the row that proves the screen's «label where the dates do not exist»
     * branch is reachable.
     */
    auditPeriodStart: null,
    auditPeriodEnd: null,
    finding: "Two officers shared a login during a system outage.",
    remediationAction: null,
    status: "open",
    loggedAt: "2026-09-01T09:00:00.000Z",
    closedAt: null,
  },
];

async function mockFindings(
  page: Page,
  opts: { status?: number; findings?: unknown[] } = {},
) {
  await page.route("http://localhost:4000/internal-audit-findings**", (route) => {
    if (opts.status && opts.status !== 200) {
      return route.fulfill({ status: opts.status, json: { message: "no", ...(opts.status === 403 ? { code: "PERMISSION_IS_NOT_HELD" } : {}) } });
    }
    return route.fulfill({ status: 200, json: opts.findings ?? FINDINGS });
  });
}

test("lists internal audit findings with the record form for Compliance", async ({
  page,
}) => {
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await mockFindings(page);

  await page.goto("/internal-audit-findings");
  await expect(
    page.getByRole("heading", { name: "Internal Audit Findings" }),
  ).toBeVisible();
  await expect(
    page.getByRole("cell", { name: "Q3 2026 Internal Audit" }),
  ).toBeVisible();
  /*
   * 🔴 THE FORM IS NOT ON SCREEN AT LOAD, WHICH IS THE CHANGE MESSAGE 70 §5 MADE AND THIS
   * ASSERTION NOW HOLDS. The record form was four controls above the register — so an auditor
   * opening this screen to READ the findings met the form for adding one — and it is in the row
   * panel behind the named button now (195/2: «المعلومات قبل النموذج»).
   *
   * ⚠️ The absence is anchored on the row that must be there, so it cannot be satisfied by a
   * screen that failed to render — `check:absence`'s own rule.
   */
  await expectNone(
    page.getByLabel("Audit period", { exact: true }),
    page.getByRole("cell", { name: "Q3 2026 Internal Audit" }),
  );
  await expect(page.getByRole("button", { name: "Record finding" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Save remediation" })).toBeVisible();

  /*
   * ⚠️ `exact` IS STILL LOAD-BEARING, AND §3 FINDING 8 IS WHAT MADE IT SO. Playwright's label
   * match is a SUBSTRING, so the period resolves to THREE controls once the panel is open —
   * «Audit period», «Audit period from» and «Audit period to». ⛔ No shipped label was renamed to
   * suit the locator; the recorded rule.
   */
  await page.getByTestId("iaf-new").click();
  await expect(
    page.getByLabel("Audit period", { exact: true }),
  ).toBeVisible();
});

test("🔴 the audit period is two dates, and an old row still reads its label — walk finding 8", async ({
  page,
}) => {
  /*
   * HER WORDS: *«نتائج التدقيق الداخلي فترة التدقيق ما بتطلع تاريخ بكون هيك شكلها 2026-H2 و مش
   * مفهوم بالزبط شو يسجل الموظف»* — the audit period does not come out as a date, it looks like
   * that, and it is not clear what the employee is meant to record.
   *
   * ⟶ Measured, `auditPeriodLabel` is free text (`@IsString() @Length(1, 300)`) and **all eight
   * rows on her own database carried the exact string `2026-H2`** — her screenshot is every row,
   * not an outlier. Migration `20270106110000` adds the period as two dates.
   *
   * The two halves asserted here are the two that matter: a NEW finding gets date CONTROLS (so
   * «what do I record» is answered by the control itself), and an OLD row still reads its label
   * rather than an invented range.
   */
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await mockFindings(page, {
    findings: [
      FINDINGS[0],
      {
        ...FINDINGS[0],
        id: "finding-2",
        auditPeriodLabel: "ignored when the dates are there",
        auditPeriodStart: "2026-07-01T00:00:00.000Z",
        auditPeriodEnd: "2026-09-30T00:00:00.000Z",
        finding: "A disposal certificate was filed after the batch closed.",
      },
    ],
  });

  await page.goto("/internal-audit-findings");

  // THE DATE CONTROLS, which are what answer «مش مفهوم شو يسجل الموظف»: a box labelled «period»
  // accepts anything; two date fields say exactly what is wanted.
  //
  // ⚠️ THE FORM OPENS FROM THE NAMED BUTTON SINCE §5 — the register comes first (195/2), so the
  // controls are asked for rather than met. The CLAIM is unchanged: a new finding gets dates.
  await page.getByTestId("iaf-new").click();
  await expect(page.getByLabel("Audit period from")).toBeVisible();
  await expect(page.getByLabel("Audit period to")).toBeVisible();

  /*
   * ⚠️ THE PANEL IS LEFT OPEN AND THE ROW ASSERTIONS BELOW STILL READ THE TABLE, which is a
   * property of the panel worth knowing: it OVERLAYS the list rather than replacing it, so the
   * register is still in the DOM behind it. My first version closed it first and timed out —
   * «Close» matches the row's own close button as well as the panel's, and `.first()` is exactly
   * the index-into-same-named-controls shape this repository has recorded pointing at the wrong
   * one.
   */

  // ⟶ A ROW WITH DATES READS AS A FORMATTED RANGE, day-first (`EN_LOCALE` is 'en-GB' — measured,
  // not predicted; this repository has got that wrong once by reasoning from en-US).
  await expect(
    page.getByRole("cell", { name: "01/07/2026 — 30/09/2026" }),
  ).toBeVisible();

  // ⛔ AND THE LABEL IS NOT RENDERED BESIDE IT. The stored label on that row is deliberately a
  // different string, so a screen showing both would fail here — one period, one place.
  await expectNone(
    page.getByText("ignored when the dates are there"),
    page.getByRole("cell", { name: "01/07/2026 — 30/09/2026" }),
  );

  // ⟶ AND AN OLD ROW STILL READS ITS LABEL. «2026-H2» cannot be turned into a range without
  // guessing the office's fiscal calendar, so nothing was back-filled and nothing is invented.
  await expect(
    page.getByRole("cell", { name: "Q3 2026 Internal Audit" }),
  ).toBeVisible();
});

test("a Branch/Department Manager can see and close a finding but not record one", async ({
  page,
}) => {
  await mockAuth(page, ["BRANCH_DEPARTMENT_MANAGER"]);
  await mockFindings(page);

  await page.goto("/internal-audit-findings");
  await expect(
    page.getByRole("cell", { name: "Q3 2026 Internal Audit" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Close" })).toBeVisible();
  await expect(page.getByLabel("Audit period")).not.toBeVisible();
  await expect(page.getByRole("button", { name: "Save remediation" })).not.toBeVisible();
});

test("a user without the permission sees a friendly message", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await mockFindings(page, { status: 403 });

  await page.goto("/internal-audit-findings");
  await expect(
    page.getByText("(internal-audit.record, internal-audit.close)", {
      exact: false,
    }),
  ).toBeVisible();
});

test("internal audit findings screen has no serious/critical accessibility violations @a11y", async ({
  page,
}) => {
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await mockFindings(page);

  await page.goto("/internal-audit-findings");
  await expect(
    page.getByRole("cell", { name: "Q3 2026 Internal Audit" }),
  ).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    ),
  ).toEqual([]);
});

/*
 * «ما بتظهر شي الي، بس بكون مكتوب عليها جارِ التحميل»
 * — the owner's walk, 2026-10-26, on this screen.
 *
 * The list loaded perfectly and came back EMPTY. The loading line hung off the
 * `findings.length > 0` ternary as its fallback, so an empty array fell straight
 * into it — and rendered BESIDE the empty state two lines above, which is why a
 * reader concludes the screen never finished.
 *
 * The comment on that branch said it was guarded so an error and a Loading line
 * never appear together. The ERROR coexistence had been thought about; the EMPTY
 * one had not. Three states now have three independent conditions, no fallback.
 */
test("an empty register says it is empty, and does not go on saying it is loading", async ({
  page,
}) => {
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await page.route("http://localhost:4000/internal-audit-findings**", (route) =>
    route.fulfill({ status: 200, json: [] }),
  );

  await page.goto("/internal-audit-findings");

  // The EMPTY state, anchored on the heading so the absence below cannot pass
  // while the read is still in flight.
  await expect(
    page.getByRole("heading", { name: "Internal audit findings" }),
  ).toBeVisible();
  await expect(page.getByText("No internal audit finding")).toBeVisible();
  // And the loading line is GONE. Scoped to `main` through the shared helper,
  // which asserts the scope VISIBLE first — `toHaveCount(0)` passes on its own
  // first poll, so an unrendered page would satisfy this absence trivially.
  await expectAbsentWithin(page.locator("main"), (s) =>
    s.getByText("Loading…"),
  );
});
