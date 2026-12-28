import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { permissionsForRoles } from "./fixtures/role-permissions";
import { anchoredCount, expectNone } from "./support/anchored";

/**
 * `/dashboards/executive`, COMPOSED — owner message 66 §5, against
 * `docs/design-system/components/ExecutiveDashboard` (decision 183 ruling 5).
 *
 * ## 🔴 THIS SCREEN HAD NO SPEC AT ALL, WHICH IS WHY ITS FIGURES COULD BE REARRANGED FREELY
 *
 * Measured before writing it: the only Playwright file naming `/dashboards/executive` was
 * `sidebar-executive.spec.ts`, and it uses the href to assert NAVIGATION ORDER — it never loads
 * the page. So nothing in the suite would have noticed a figure disappearing from an executive's
 * dashboard during a layout change.
 *
 * ⟶ The assertion that matters most here is therefore the BORING one: **all eleven figures are
 *   still on the page**, each exactly once. §5's constraint is *«same figures and same queries as
 *   today — no new figure, no change to how any figure is computed»*, and a rebuild is exactly
 *   when a figure goes missing quietly.
 */
const ME = {
  id: "user-1",
  email: "exec@ibms.test",
  fullName: "Executive",
  languagePreference: "EN",
  mfaEnabled: false,
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
};

/** Every headline figure, with values a reader could tell apart. */
const HEADLINES = {
  newLeadsCount: 14,
  leadConversionRatePercent: 42.5,
  commissionIncomeJod: "18250.000",
  activePoliciesCount: 263,
  expiringPoliciesCount: 7,
  openClaimsCount: 11,
  outstandingClaimsValueJod: "96400.000",
  receivablesOutstandingJod: "154300.000",
  payablesOutstandingJod: "88100.000",
  openDsrCount: 2,
  openComplianceExceptionsCount: 5,
};

/**
 * The eleven, with the SCOPE the api declares for each.
 *
 * ⚠️ THREE ARE `period` AND EIGHT ARE `asOf`, which is the mix that makes the per-figure clause
 * necessary rather than decorative — and the three are the SALES ones, which is what
 * `EXECUTIVE_DASHBOARD_METRIC_SCOPE` derives from the sales dashboard's own declaration.
 */
const METRIC_SCOPE = {
  newLeadsCount: "period",
  leadConversionRatePercent: "period",
  commissionIncomeJod: "period",
  activePoliciesCount: "asOf",
  expiringPoliciesCount: "asOf",
  openClaimsCount: "asOf",
  outstandingClaimsValueJod: "asOf",
  receivablesOutstandingJod: "asOf",
  payablesOutstandingJod: "asOf",
  openDsrCount: "asOf",
  openComplianceExceptionsCount: "asOf",
};

const FIGURES = Object.keys(METRIC_SCOPE);

function summary(overrides: Record<string, unknown> = {}) {
  const empty = { generatedAt: "2026-12-01T09:00:00.000Z" };
  return {
    generatedAt: "2026-12-01T09:00:00.000Z",
    metricScope: METRIC_SCOPE,
    periodLabel: "2026-11",
    periodStart: "2026-11-01T00:00:00.000Z",
    periodEnd: "2026-11-30T23:59:59.999Z",
    asOf: "2026-12-01T09:00:00.000Z",
    headlines: { ...HEADLINES, ...overrides },
    /*
     * The five section summaries ride along in the real payload.
     *
     * 🔴 AND THE PARAGRAPH THAT STOOD HERE STOPPED BEING TRUE ON 2026-12-22. It read: *«⛔ The
     * screen reads NOTHING out of them — every figure comes from `headlines` — so they are stubbed
     * as the minimum the type needs … which is itself the assertion that the screen does not reach
     * past the headlines for a figure.»*
     *
     * ⟶ Message 77 part 3 row 42 put FIVE CHARTS on this board, and four of them read from these
     *   sections: the loss ratio by line, the premium split, the lead funnel and the claims
     *   ageing. The stubs are filled in because the screen genuinely reaches them now, and the
     *   old assertion — «it does not» — is withdrawn rather than quietly left in place.
     *
     * ⚠️ AND LEAVING THEM EMPTY TOOK THE WHOLE BOARD DOWN: seven tests failed, including one about
     * the «كما في …» clauses, because `summary.trend.every(...)` threw on `undefined`. The screen
     * reads every section defensively now, so a missing one costs its own chart — but a mock that
     * does not match the contract is still a stale mock.
     */
    sales: {
      ...empty,
      premiumWritten: { newJod: '8000.000', renewalJod: '2000.000', totalJod: '10000.000' },
      leads: { newLeadsCount: 40, convertedToProspectCount: 12, conversionRatePercent: 30 },
    },
    policy: empty,
    claims: {
      ...empty,
      lossRatioByLine: [
        { label: 'motor', labelAr: 'المركبات', ratio: '0.4200' },
        { label: 'property', labelAr: 'الممتلكات', ratio: '0.1500' },
      ],
      ageing: {
        d0_30: { count: 3, valueJod: '1000.000' },
        d31_60: { count: 1, valueJod: '500.000' },
        d61_90: { count: 0, valueJod: '0.000' },
        d90_plus: { count: 2, valueJod: '7000.000' },
      },
    },
    financial: empty,
    compliance: empty,
    /* 🔴 Twelve months — the api always sends twelve, including the empty ones. */
    trend: Array.from({ length: 12 }, (_, i) => ({
      month: `2026-${String(i + 1).padStart(2, '0')}`,
      premiumWrittenJod: i % 3 === 0 ? '1500.000' : '0.000',
      claimsNotified: i % 4,
    })),
  };
}

async function mockExec(
  page: Page,
  body: unknown = summary(),
  status = 200,
  roles: string[] = ["EXECUTIVE_MANAGEMENT"],
) {
  await page.route("**/auth/refresh", (route) =>
    route.fulfill({ status: 200, json: { accessToken: "fake-access-token" } }),
  );
  await page.route("**/auth/me", (route) =>
    route.fulfill({
      status: 200,
      json: { ...ME, roles, permissions: permissionsForRoles(roles) },
    }),
  );
  await page.route("http://localhost:4000/notifications", (route) =>
    route.fulfill({ status: 200, json: { items: [], total: 0 } }),
  );
  await page.route("http://localhost:4000/admin/branches/search**", (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  // ⚠️ ORIGIN-SCOPED. A bare glob matches the PAGE navigation at port 3000 too, and Playwright
  // then serves this JSON as the document — message 65 §5's scar.
  await page.route("http://localhost:4000/dashboards/executive**", (route) =>
    route.fulfill({ status, json: body }),
  );
}

test("every one of the eleven headline figures is on the page, exactly once", async ({
  page,
}) => {
  await mockExec(page);
  await page.goto("/dashboards/executive");

  await expect(
    page.getByRole("heading", { name: "Executive dashboard" }),
  ).toBeVisible();

  // ⛔ EXACTLY ONCE EACH. A rebuild is where a figure gets rendered twice under two labels
  // (decision 153 ruling 1) or quietly dropped, and a count catches both.
  for (const figure of FIGURES) {
    await expect(
      page.locator(`[data-exec-figure="${figure}"]`),
      `${figure} is missing or duplicated`,
    ).toHaveCount(1);
  }
  expect(FIGURES).toHaveLength(11);
});

test("each figure carries its OWN «كما في …» clause, from the api's scope", async ({
  page,
}) => {
  await mockExec(page);
  await page.goto("/dashboards/executive");
  await expect(page.locator('[data-exec-figure="activePoliciesCount"]')).toBeVisible();

  /*
   * 🔴 THE ASSERTION OWNER DECISION 58 IS ABOUT. `FigurePeriod` stamps `data-figure-scope` from
   * the payload, so this proves the SCREEN DID NOT DECIDE: a period-scoped figure gets the
   * «خلال» clause and an as-of one gets «كما في», and the three that differ from the other eight
   * are the sales figures the api derives from the sales dashboard.
   *
   * ⛔ Before this message the page printed ONE line over all eleven, which reads as a statement
   * about all of them and was true of three.
   */
  for (const [figure, scope] of Object.entries(METRIC_SCOPE)) {
    await expect(
      page.locator(`[data-testid="exec-scope-${figure}"]`),
      `${figure} has no period clause`,
    ).toHaveAttribute("data-figure-scope", scope);
  }

  // Non-vacuity: the mix is real, so the loop above compared two different words.
  const periodScoped = page.locator('[data-figure-scope="period"]');
  const asOfScoped = page.locator('[data-figure-scope="asOf"]');
  await expect(periodScoped).toHaveCount(3);
  await expect(asOfScoped).toHaveCount(8);
});

test("the hero, the ring, the ranked bars and the segmented bar are all drawn", async ({
  page,
}) => {
  await mockExec(page);
  await page.goto("/dashboards/executive");

  // The design source's own composition: a hero across half the width, supporting tiles, a Ring
  // beside a ranked BarList, and a SegmentedBar.
  await expect(page.locator('[data-exec-grid]').first()).toBeVisible();
  await expect(page.locator('[data-exec-barlist]')).toBeVisible();
  await expect(page.locator('[data-exec-compliance]')).toBeVisible();

  // The ring prints its percentage AND the count it is a percentage OF — `Ring`'s own rule, that
  // a percentage hiding its denominator is a figure nobody can check.
  const sales = page.locator('[data-exec-figure="leadConversionRatePercent"]');
  await expect(sales).toContainText("42.5%");
  await expect(sales).toContainText("14");
});

/* ------------------------------------------------------------------------------------------
 * «AND THE CHARTS DRAW» — owner message 70 §2, and the design system's own figure: *«640ms for
 * charts drawing in on first view (bars grow from the start edge with an 80ms stagger; a Ring's
 * arc draws)»*.
 *
 * 🔴 MEASURED BEFORE BUILDING: `Ring`, `BarList` and `SegmentedBar` carried NO animation at all.
 * The sparkline drew (`ws-draw`) and the stepper's join grew (`ws-grow`) and nothing else did.
 *
 * 🔴 AND THE JOIN THAT DID GREW BACKWARDS IN ARABIC, which is why these assertions are about the
 * MECHANISM and not only about the presence of an animation. `ws-grow` is a `scaleX`, which needs
 * a `transform-origin`, and `transform-origin` takes PHYSICAL keywords only — so `stepJoin` wrote
 * `transformOrigin: 'left center'` under a comment claiming «the pair below mirrors itself, so one
 * rule is right in both directions». ⟶ Everything that grows now animates `inline-size`, which is
 * logical by construction and therefore cannot be backwards, and the test below asserts THAT
 * rather than «it moves».
 * ------------------------------------------------------------------------------------------ */

test("🔴 the ring's arc draws and the bars grow from the start edge, staggered — §2", async ({
  page,
}) => {
  await mockExec(page);
  await page.goto("/dashboards/executive");

  const ringBox = page.locator('[data-exec-figure="leadConversionRatePercent"]');
  await expect(ringBox, "non-vacuity: the ring must be on the page to be measured").toBeVisible();

  const ring = await page.evaluate(() => {
    const arcs = Array.from(
      document.querySelectorAll(
        '[data-exec-figure="leadConversionRatePercent"] circle',
      ),
    );
    /*
     * ⚠️ THE ARC IS THE ONE OF THE TWO CIRCLES THAT CARRIES THE ANIMATION, and the ATTRIBUTE is
     * carried back beside the computed name on purpose: when this test first failed, the attribute
     * said `ws-ring-draw` and the computed name said «none», because the shorthand named a timing
     * function twice (`var(--transition-draw)` already is `640ms var(--ease-out)`) and the browser
     * dropped the whole declaration. Reporting both is what turned «it does not animate» into
     * «the declaration is present and invalid» in one run.
     */
    const el = arcs.find((c) => getComputedStyle(c).animationName !== "none");
    const declared = arcs.map((c) => c.getAttribute("style"));
    if (el === undefined) return { name: "none", from: "", declared };
    const cs = getComputedStyle(el);
    return {
      /* ⚠️ The circumference reaching the keyframe is the half that can silently fail: a dropped
         custom property takes the WHOLE `stroke-dashoffset` declaration with it. */
      name: cs.animationName,
      from: cs.getPropertyValue("--ring-from").trim(),
      declared,
    };
  });
  expect(
    ring.name,
    `declared on the two circles: ${JSON.stringify(ring.declared)}`,
  ).toBe("ws-ring-draw");
  expect(Number(ring.from), "the arc must know its own circumference").toBeGreaterThan(0);

  /* The ranked bars: the design system's 80ms per row, and the FIRST one carries no delay. */
  const bars = page.locator('[data-exec-barlist] li span > span');
  expect(
    await anchoredCount(bars, page.locator("[data-exec-barlist]")),
    "non-vacuity: the ranked list must have rendered rows",
  ).toBeGreaterThan(1);

  const grown = await page.evaluate(() =>
    Array.from(
      document.querySelectorAll("[data-exec-barlist] li span > span"),
    ).map((el) => {
      const cs = getComputedStyle(el);
      return { name: cs.animationName, delay: cs.animationDelay };
    }),
  );
  for (const [i, bar] of grown.entries()) {
    expect(bar.name, `bar ${i} grows`).toBe("ws-grow-inline");
    expect(bar.delay, `bar ${i} is staggered 80ms behind the one before it`).toBe(
      i === 0 ? "0s" : `${(i * 0.08).toFixed(2)}s`,
    );
  }
});

test("⛔ nothing grows with a `scaleX`, which cannot be right in both directions — §2", async ({
  page,
}) => {
  /*
   * ⚠️ THE ASSERTION IS AN ABSENCE AND IT IS ANCHORED, which `check:absence` requires: the
   * positive fact is read FIRST, so «no scaleX» cannot pass against a page that rendered nothing.
   *
   * ⟶ And it is the one assertion that would catch the defect coming back: a future bar given
   * `ws-grow` would still animate, still look right in English, and be backwards in Arabic — the
   * state the stepper was in.
   */
  await mockExec(page);
  await page.goto("/dashboards/executive");
  await expect(page.locator("[data-exec-barlist]")).toBeVisible();

  const scaled = await page.evaluate(() =>
    Array.from(document.querySelectorAll("*")).filter(
      (el) => getComputedStyle(el).animationName === "ws-grow",
    ).length,
  );
  expect(scaled, "a growing bar animates `inline-size`, never `scaleX`").toBe(0);
});

test("⛔ a NULL conversion rate draws no ring and no zero", async ({ page }) => {
  /*
   * The api's own comment: null when no leads arrived — *«there is no conversion rate, rather than
   * a rate of zero … a substituted 0% here reads as a measured result»*. A ring drawn at zero is
   * exactly that substitution, in a shape that looks more authoritative than the text did.
   */
  await mockExec(page, summary({ leadConversionRatePercent: null, newLeadsCount: 0 }));
  await page.goto("/dashboards/executive");

  const sales = page.locator('[data-exec-figure="leadConversionRatePercent"]');
  await expect(sales).toContainText("—");
  await expectNone(page.getByText("0%", { exact: true }), sales);
});

test("shows a friendly message when the caller lacks dashboard.executive.view", async ({
  page,
}) => {
  await mockExec(page, { code: "PERMISSION_IS_NOT_HELD", message: "forbidden" }, 403, ["SALES_RELATIONSHIP_OFFICER"]);
  await page.goto("/dashboards/executive");
  await expect(page.locator('main [role="alert"]')).toContainText(
    "dashboard.executive.view",
  );
});

test("the executive dashboard has no serious/critical accessibility violations @a11y", async ({
  page,
}) => {
  await mockExec(page);
  await page.goto("/dashboards/executive");
  await expect(page.locator('[data-exec-figure="activePoliciesCount"]')).toBeVisible();

  const results = await new AxeBuilder({ page }).analyze();
  const seriousOrCritical = results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
  expect(seriousOrCritical).toEqual([]);
});
