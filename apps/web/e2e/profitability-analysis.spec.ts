import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { permissionsForRoles } from "./fixtures/role-permissions";

const ME_BASE = {
  id: "user-1",
  email: "exec@ibms.test",
  fullName: "Executive Manager",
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
      json: {
        ...ME_BASE,
        // `/auth/me`'s own `languagePreference` is the source of truth for the language the
        // shell renders in — `language-context.tsx` says so in its own words, and localStorage
        // is only a pre-auth guess. So this is what switches the screen to Arabic.
        languagePreference,
        roles,
        permissions: permissionsForRoles(roles),
      },
    }),
  );
}

const SUMMARY = {
  generatedAt: "2026-09-13T06:00:00.000Z",
  byLine: [
    {
      key: "Motor",
      // CLOSURE B ITEM 9 — the server sends the line's Arabic name beside the stored English.
      keyAr: "تأمين المركبات",
      commissionIncomeJod: "1000.000",
      costToServeJod: "5000.000",
      netProfitabilityJod: "-4000.000",
      policyCount: 3,
      claimCount: 2,
    },
    {
      key: "Property",
      // ⚠️ DELIBERATELY NULL — a line with no catalogue Arabic name. The screen must fall back
      // to the stored English rather than render an empty cell, and the assertions below pin
      // both branches from one fixture.
      keyAr: null,
      commissionIncomeJod: "9000.000",
      costToServeJod: "1000.000",
      netProfitabilityJod: "8000.000",
      policyCount: 5,
      claimCount: 1,
    },
  ],
  bySegment: [
    {
      key: "CORPORATE",
      // ⛔ NULL BY DESIGN: a segment key is an enum the SCREEN maps.
      keyAr: null,
      commissionIncomeJod: "8000.000",
      costToServeJod: "3000.000",
      netProfitabilityJod: "5000.000",
      policyCount: 6,
      claimCount: 2,
    },
    {
      key: "INDIVIDUAL",
      // ⛔ NULL BY DESIGN: a segment key is an enum the SCREEN maps.
      keyAr: null,
      commissionIncomeJod: "2000.000",
      costToServeJod: "3000.000",
      netProfitabilityJod: "-1000.000",
      policyCount: 2,
      claimCount: 1,
    },
  ],
  totals: {
    commissionIncomeJod: "10000.000",
    costToServeJod: "6000.000",
    netProfitabilityJod: "4000.000",
    policyCount: 8,
    claimCount: 3,
  },
};

async function mockSummary(page: Page, opts: { status?: number } = {}) {
  await page.route("http://localhost:4000/profitability-analysis", (route) => {
    if (opts.status && opts.status !== 200) {
      return route.fulfill({ status: opts.status, json: { message: "no", ...(opts.status === 403 ? { code: "PERMISSION_IS_NOT_HELD" } : {}) } });
    }
    return route.fulfill({ status: 200, json: SUMMARY });
  });
}


/**
 * Open a chart's own numbers table and return it.
 *
 * 🔴 ROW 3 REPLACED THIS SCREEN'S TABLES WITH CHARTS, and `ChartFrame` keeps every figure in a
 * collapsed `<details>` — the accessible alternative, which is what makes a drawing readable to
 * somebody who cannot see it. ⟶ A test that asserted a CELL now has to open the disclosure, which
 * is exactly what a reader wanting the number does.
 *
 * ⛔ Not a page-wide `.first()`: the cells are HIDDEN until the summary is clicked, so that shape
 * fails «Received: hidden» and reads as a missing figure rather than a closed disclosure.
 */
async function openChartNumbers(page: Page, testId: string) {
  const table = page.getByTestId(`${testId}-table`);
  await table.getByRole("group").or(table.locator("summary")).first().click();
  return table;
}

test("renders both breakdowns", async ({ page }) => {
  await mockAuth(page, ["EXECUTIVE_MANAGEMENT"]);
  await mockSummary(page);

  await page.goto("/profitability-analysis");
  await expect(
    page.getByRole("heading", { name: "Profitability Analysis" }),
  ).toBeVisible();
  /*
   * 🔴 CLOSURE B ITEMS 9 AND 28 (OWNER DECISION 190 RULING 2) — THIS BLOCK USED TO ASSERT THE
   * DEFECT. It read `cell { name: "CORPORATE" }` and `cell { name: "INDIVIDUAL" }` — the RAW
   * enum tokens — so it would have gone green for as long as the screen printed them.
   *
   * ⛔ Not deleted and not weakened: the property it tests is unchanged (both breakdowns render
   *    a row per group), and what moved is the WORD in the cell.
   */
  // ⚠️ THIS TEST RUNS IN ENGLISH, so the LINE table correctly shows the stored English on both
  // rows — `lineDisplayName` prefers the Arabic only for an Arabic reader. Item 9's own change
  // is asserted in the Arabic test below; what is asserted HERE is item 28.
  /*
   * ⚠️ INSIDE THE CHART'S OWN NUMBERS TABLE. Row 3 made this screen DRAW (decision 204 ruling 3),
   * and `ChartFrame` keeps every figure in a collapsed `<details>` — the accessible alternative.
   * ⛔ So a page-wide cell query finds a HIDDEN `<td>` and fails «Received: hidden», which reads
   * as a missing figure rather than a closed disclosure. The claims below are unchanged.
   */
  const lineNumbers = await openChartNumbers(page, "pra-chart-income-cost");
  await expect(
    lineNumbers.getByRole("cell", { name: "Motor", exact: true }),
  ).toBeVisible();
  await expect(
    lineNumbers.getByRole("cell", { name: "Property", exact: true }),
  ).toBeVisible();
  // The SEGMENT table: the mapped label, never the token. ⚠️ In the segment CHART's own numbers
  // table, for the same reason as the line table above.
  const segmentNumbers = await openChartNumbers(page, "pra-chart-segment");
  await expect(
    segmentNumbers.getByRole("cell", { name: "Corporate" }),
  ).toBeVisible();
  await expect(
    segmentNumbers.getByRole("cell", { name: "Individual" }),
  ).toBeVisible();
  // And the raw tokens are GONE — the half an updated expectation alone would not prove.
  // ⚠️ `exact: true` IS LOAD-BEARING ON EVERY ONE OF THESE ABSENCES. Playwright's role `name`
  // is case-INSENSITIVE and substring-matching by default, so `{ name: "CORPORATE" }` matches
  // the mapped label «Corporate» — and these assertions failed on their first run for exactly
  // that reason. Without it they would report the raw token absent while it was on screen.
  await expect(
    segmentNumbers.getByRole("cell", { name: "CORPORATE", exact: true }),
  ).toHaveCount(0);
  await expect(
    segmentNumbers.getByRole("cell", { name: "INDIVIDUAL", exact: true }),
  ).toHaveCount(0);
  // RE-POINTED 2026-11-06 (module 0-c batch 6), and the reversal is the point: this asserted the
  // RAW api string "-4000.000", so it was pinning unformatted money as correct on the screen that
  // says whether a book makes money. All three money columns go through `formatMoney` now — the
  // same house function `/claims-analytics` already uses for the same kind of table — so the cell
  // carries its currency and its thousands separator.
  await expect(
    lineNumbers.getByRole("cell", { name: "JOD -4,000.000" }),
  ).toBeVisible();
  // And the raw form is GONE, which is the half an updated expectation alone would not prove.
  await expect(page.getByRole("cell", { name: "-4000.000" })).toHaveCount(0);
});

/**
 * 🔴 CLOSURE B ITEM 9 (OWNER DECISION 190 RULING 2) — «اسم فرع التأمين بالعربي حيث لا يرسله
 * الخادم … ربحية الفروع». An Arabic reader saw «Motor» on this screen.
 *
 * ⚠️ AND THE FALLBACK IS ASSERTED IN THE SAME TEST, which is the half that matters: the
 * fixture's second line carries `keyAr: null` on purpose. A line with no catalogue Arabic name
 * must render the STORED ENGLISH, never an empty cell — `lib/i18n/names.ts` says in its own
 * words that a null «is not a cue to invent one», and an empty cell is what a reader would get
 * from a lookup that returned undefined.
 */
test("an Arabic reader sees the line's Arabic name, and the English where there is none", async ({
  page,
}) => {
  await mockAuth(page, ["EXECUTIVE_MANAGEMENT"], "AR");
  // ⚠️ THE api ORIGIN IS NAMED, AND THAT IS NOT TIDINESS. A bare double-star glob ending in
  // the path matches the PAGE NAVIGATION at port 3000 as well as the api call at 4000, so
  // Playwright serves this JSON as the DOCUMENT: the first version of this test did exactly
  // that and the browser rendered a page whose whole body was the payload. The tell was
  // `<html lang>` reading null and `getByRole("cell")` finding ZERO elements — which reads
  // like a screen that failed to render, not like a mocked route. The recorded lesson, and
  // the test above this one already had it right.
  //
  // ⚠️ AND THE GLOB IS WRITTEN IN WORDS ABOVE ON PURPOSE: a star-star-slash inside a /* */
  // block comment CLOSES it, so the first version of this note broke the file and Playwright
  // reported «No tests found» rather than a parse error. Also a recorded fault.
  await page.route("http://localhost:4000/profitability-analysis", (route) =>
    route.fulfill({ status: 200, json: SUMMARY }),
  );
  await page.goto("/profitability-analysis");

  // The catalogue HAS an Arabic name for this one.
  const lineNumbersAr = await openChartNumbers(page, "pra-chart-income-cost");
  await expect(
    lineNumbersAr.getByRole("cell", { name: "تأمين المركبات" }),
  ).toBeVisible();
  // NON-VACUOUS: the stored English for that same row is gone, so this is a substitution
  // rather than an addition. ⚠️ Scoped to the same table, so «absent» cannot be satisfied by a
  // closed disclosure somewhere else on the screen.
  await expect(
    lineNumbersAr.getByRole("cell", { name: "Motor", exact: true }),
  ).toHaveCount(0);
  // And the row with no Arabic name keeps its stored English rather than going blank.
  await expect(
    lineNumbersAr.getByRole("cell", { name: "Property", exact: true }),
  ).toBeVisible();
  // The segment labels are the Arabic ones here, and never the tokens.
  const segmentNumbersAr = await openChartNumbers(page, "pra-chart-segment");
  await expect(
    segmentNumbersAr.getByRole("cell", { name: "شركة" }),
  ).toBeVisible();
  await expect(segmentNumbersAr.getByRole("cell", { name: "فرد" })).toBeVisible();
  await expect(
    segmentNumbersAr.getByRole("cell", { name: "CORPORATE", exact: true }),
  ).toHaveCount(0);
});

test("a user without the permission sees a friendly message", async ({
  page,
}) => {
  await mockAuth(page, ["BRANCH_DEPARTMENT_MANAGER"]);
  await mockSummary(page, { status: 403 });

  await page.goto("/profitability-analysis");
  await expect(
    page.getByText("(profitability-analysis.view)", {
      exact: false,
    }),
  ).toBeVisible();
});

test("profitability analysis screen has no serious/critical accessibility violations @a11y", async ({
  page,
}) => {
  await mockAuth(page, ["EXECUTIVE_MANAGEMENT"]);
  await mockSummary(page);

  await page.goto("/profitability-analysis");
  /* ⚠️ `.first()` — row 3's chart kit gives every chart a COLLAPSED TABLE carrying the same
     figures, which is the accessible alternative. So a figure the tile shows now occurs twice
     in the DOM. ⛔ The needle is unchanged: the assertion is that the figure is on the screen. */
  await expect((await openChartNumbers(page, "pra-chart-income-cost")).getByRole("cell", { name: "Motor" }).first()).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    ),
  ).toEqual([]);
});
