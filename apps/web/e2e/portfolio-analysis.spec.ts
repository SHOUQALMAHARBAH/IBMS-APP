import { expect, test, type Page } from "@playwright/test";
import { expectNone } from "./support/anchored";
import AxeBuilder from "@axe-core/playwright";
import { permissionsForRoles } from "./fixtures/role-permissions";

const ME_BASE = {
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

async function mockAuth(page: Page, roles: string[]) {
  await page.route("**/auth/refresh", (route) =>
    route.fulfill({ status: 200, json: { accessToken: "fake-access-token" } }),
  );
  await page.route("**/auth/me", (route) =>
    route.fulfill({ status: 200, json: { ...ME_BASE, roles, permissions: permissionsForRoles(roles) } }),
  );
}

const SUMMARY = {
  generatedAt: "2026-09-13T06:00:00.000Z",
  byLine: [
    { key: "property", policyCount: 5, totalIssuedPremiumJod: "50000.000" },
    { key: "motor", policyCount: 3, totalIssuedPremiumJod: "9000.000" },
  ],
  byInsurer: [
    { key: "Jordan Insurance Co", policyCount: 6, totalIssuedPremiumJod: "45000.000" },
  ],
  byClientSegment: [
    { key: "CORPORATE", policyCount: 6, totalIssuedPremiumJod: "52000.000" },
    { key: "INDIVIDUAL", policyCount: 2, totalIssuedPremiumJod: "7000.000" },
  ],
  byGeography: [
    { key: "Amman Branch", policyCount: 8, totalIssuedPremiumJod: "59000.000" },
  ],
};

async function mockSummary(page: Page, opts: { status?: number } = {}) {
  await page.route("http://localhost:4000/portfolio-analysis", (route) => {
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

test("renders all four breakdowns", async ({ page }) => {
  await mockAuth(page, ["BRANCH_DEPARTMENT_MANAGER"]);
  await mockSummary(page);

  await page.goto("/portfolio-analysis");
  await expect(
    page.getByRole("heading", { name: "Portfolio Analysis" }),
  ).toBeVisible();
  /* ⚠️ `.first()` — row 3's chart kit gives every chart a COLLAPSED TABLE carrying the same
     figures, which is the accessible alternative. So a figure the tile shows now occurs twice
     in the DOM. ⛔ The needle is unchanged: the assertion is that the figure is on the screen. */
  await expect((await openChartNumbers(page, "pa-chart-line")).getByRole("cell", { name: "property" }).first()).toBeVisible();
  await expect(
    (await openChartNumbers(page, "pa-chart-insurer")).getByRole("cell", { name: "Jordan Insurance Co" }).first(),
  ).toBeVisible();

  /*
   * ALL FOUR PARTITIONS SURVIVED THE RESTRUCTURE, ASSERTED BY NAME (owner decision 195 §5).
   *
   * The screen was four full-width tables stacked in `<section>`s — «بدي اضل
   * انزززززززززل لتحت» — and it is a 2×2 of `Card`s inside `DashboardPage` now. A layout
   * change is exactly where a section goes missing quietly, and each heading is what tells a
   * reader which partition they are looking at: four tables of identical columns with three
   * headings would be worse than the stack it replaced.
   */
  /*
   * 🔴 AND ROW 3 MOVED WHAT A HEADING IS. Owner decision 204 ruling 3 made this screen DRAW, and
   * `ChartFrame`'s title is a QUESTION the drawing answers — «Where is your book concentrated
   * across lines?» — so «By line» is not a heading on this screen any more. ⟶ The four partitions
   * are asserted by their CHART, which is the stronger claim: a partition whose chart is missing
   * is a partition nobody can see, heading or no heading.
   */
  for (const chart of [
    "pa-chart-line",
    "pa-chart-insurer",
    "pa-chart-segment",
    "pa-chart-geography",
  ]) {
    await expect(page.getByTestId(chart)).toBeVisible();
  }
  /* ⚠️ And ONE title asserted by its words, so «a chart is present» cannot pass over a frame
     that draws nothing and says nothing. */
  await expect(
    page.getByRole("heading", {
      name: "Where is your book concentrated across lines?",
    }),
  ).toBeVisible();

  /*
   * 🔴 THIS ASSERTED THE DEFECT, AND IT WENT ON PASSING AFTER THE FIX — WHICH IS THE WORSE HALF.
   *
   * It required the cell named «CORPORATE» to be VISIBLE: the raw enum token the owner's walk
   * reports («و بتطلع في عمود المفتاح انجليزي»). The screen words it «Corporate» / «شركة» now, and
   * this assertion STILL PASSED — because `getByRole`'s name match is case-INSENSITIVE and a
   * substring, so «Corporate» satisfies a query for «CORPORATE». The recorded `exact: true` trap,
   * and it is why a fix can land under a green test that claims to be about the thing fixed.
   *
   * ⟶ The worded label is pinned with `exact`, and the token asserted ABSENT — which is the only
   *   pair of assertions that can tell the two states apart.
   */
  /* ⚠️ INSIDE THE CHART'S OWN NUMBERS TABLE, because row 3 is where this screen's cells moved.
     ⛔ The pair of assertions is unchanged — the worded label pinned with `exact`, the TOKEN
     asserted absent — which is still the only pair that can tell the two states apart. */
  const segmentNumbers = await openChartNumbers(page, "pa-chart-segment");
  const wordedSegment = segmentNumbers.getByRole("cell", {
    name: "Corporate",
    exact: true,
  });
  await expect(wordedSegment).toBeVisible();
  // `expectNone` with the worded cell as the anchor — see `information-assets.spec.ts` for why a
  // bare `toHaveCount(0)` is satisfied by a blank page. `check:absence` refused the bare form.
  await expectNone(
    segmentNumbers.getByText("CORPORATE", { exact: true }),
    wordedSegment,
  );
  const geographyNumbers = await openChartNumbers(page, "pa-chart-geography");
  await expect(
    geographyNumbers.getByRole("cell", { name: "Amman Branch" }),
  ).toBeVisible();
});

test("each slice of a ring wears the colour its legend gives it", async ({
  page,
}) => {
  await mockAuth(page, ["BRANCH_DEPARTMENT_MANAGER"]);
  await mockSummary(page);
  await page.goto("/portfolio-analysis");
  for (const chart of ["pa-chart-line", "pa-chart-segment"]) {
    const frame = page.getByTestId(chart);
    await expect(frame.locator('[data-plot="donut"] circle[stroke]').first()).toBeVisible();
    const [slices, swatches] = await frame.evaluate((el) => [
      [...el.querySelectorAll('[data-plot="donut"] circle[stroke]')].map(
        (c) => getComputedStyle(c).stroke,
      ),
      [...el.querySelectorAll('ul li > span[aria-hidden="true"]')].map(
        (c) => getComputedStyle(c).backgroundColor,
      ),
    ]);
    if (chart === "pa-chart-segment") expect(swatches).toHaveLength(2);
    expect(slices.slice(0, swatches.length)).toEqual(swatches);
  }
});

test("a user without the permission sees a friendly message", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await mockSummary(page, { status: 403 });

  await page.goto("/portfolio-analysis");
  await expect(
    page.getByText("(portfolio-analysis.view)", { exact: false }),
  ).toBeVisible();
});

test("portfolio analysis screen has no serious/critical accessibility violations @a11y", async ({
  page,
}) => {
  await mockAuth(page, ["EXECUTIVE_MANAGEMENT"]);
  await mockSummary(page);

  await page.goto("/portfolio-analysis");
  /* ⚠️ `.first()` — row 3's chart kit gives every chart a COLLAPSED TABLE carrying the same
     figures, which is the accessible alternative. So a figure the tile shows now occurs twice
     in the DOM. ⛔ The needle is unchanged: the assertion is that the figure is on the screen. */
  await expect((await openChartNumbers(page, "pa-chart-line")).getByRole("cell", { name: "property" }).first()).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    ),
  ).toEqual([]);
});
