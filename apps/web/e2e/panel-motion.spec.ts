import { expect, test, type Page } from "@playwright/test";
import { NO_DISCOVERY_TIME } from "./fixtures/breach-clocks";
import { permissionsForRoles } from "./fixtures/role-permissions";

/**
 * 🔴 §2 — «بدي اشي لما اشوفه انصدم من جماله بدي اشياء فيها حركة بالنظام تنقلات الحركات الاكشينز».
 *
 * MEASURED RATHER THAN ASSUMED, and the measurement is the finding: `sidePanel` declares
 * `transition: transform var(--transition-open)` — and `SidePanel` returns `null` while closed,
 * so the element MOUNTS already at its final position. **A transition needs two states on a
 * living element; a mounting element has one.** So the declaration could never fire and the panel
 * appeared instantly, with the token, the easing and the duration all correctly declared beside
 * it. That is the same class as the `--space-6` reference `globals.css` records: a declaration
 * nothing can see doing nothing.
 *
 * ⟶ A KEYFRAME, which is what animates a mounting element — and a keyframe PER DIRECTION, because
 * of the second finding:
 *
 * ⚠️ `transform: translateX()` IS NOT DIRECTION-AWARE. `SidePanel`'s own header claimed «the
 * transform follows the writing direction because the browser flips the X axis in RTL», and that
 * is FALSE: positive X is rightward in both directions. The panel is docked with
 * `inset-inline-end: 0`, which really does mirror — so in Arabic it sits at the LEFT edge, and a
 * single `translateX(100%)` would have slid it in from the wrong side. The comment is corrected
 * and the keyframe is chosen by direction.
 */

const ME_BASE = {
  id: "user-1",
  email: "officer@ibms.test",
  fullName: "Sales Officer",
  languagePreference: "EN",
  mfaEnabled: false,
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
};

async function mockAuth(page: Page, roles: string[], language = "EN") {
  await page.route("**/auth/refresh", (route) =>
    route.fulfill({ status: 200, json: { accessToken: "fake-access-token" } }),
  );
  await page.route("**/auth/me", (route) =>
    route.fulfill({
      status: 200,
      json: {
        ...ME_BASE,
        languagePreference: language,
        roles,
        permissions: permissionsForRoles(roles),
      },
    }),
  );
}

const COVERAGE = [
  { scenario: "system_outage", hasPlan: true, plans: [] },
  { scenario: "office_site_loss", hasPlan: false, plans: [] },
  { scenario: "cyberattack_ransomware", hasPlan: false, plans: [] },
  { scenario: "key_staff_unavailability", hasPlan: false, plans: [] },
  { scenario: "insurer_service_interruption", hasPlan: false, plans: [] },
];

async function openThePanel(page: Page, language: "AR" | "EN") {
  await mockAuth(page, ["SYSTEM_SECURITY_ADMINISTRATOR"], language);
  await page.route("http://localhost:4000/bcp-dr-plans/coverage", (route) =>
    route.fulfill({ status: 200, json: COVERAGE }),
  );
  await page.goto("/bcp-dr-plans");
  await page
    .getByRole("button", {
      name: language === "AR" ? "تسجيل خطة جديدة" : "Record a new plan",
    })
    .click();
  return page.getByTestId("bcp-create-panel");
}

for (const language of ["EN", "AR"] as const) {
  test(`🔴 the side panel SLIDES in, in ${language} — §2 motion`, async ({
    page,
  }) => {
    const panel = await openThePanel(page, language);
    await expect(panel).toBeVisible();

    /*
     * THE ANIMATION IS NAMED AND RUNNING. ⚠️ Asserted on the computed `animation-name` rather
     * than by sampling positions over time: a position sample is a race against the 320ms it is
     * measuring, and this repository has paid for flaky geometry assertions before. The NAME is
     * what was missing — there was no animation at all — so the name is what proves the repair.
     */
    const name = await panel.evaluate(
      (el) => getComputedStyle(el).animationName,
    );
    expect(name, "the panel must animate on mount, not merely declare a transition").not.toBe(
      "none",
    );

    /*
     * ⛔ AND IT IS THE DIRECTION'S OWN KEYFRAME. `translateX` is not flipped by `direction`, and
     * the panel is docked with a logical property that IS — so one keyframe would slide it in
     * from the wrong edge in one of the two languages. This is the assertion that would catch
     * somebody "simplifying" the pair back into one.
     */
    expect(name).toBe(language === "AR" ? "ws-panel-in-rtl" : "ws-panel-in");

    // AND IT DOES NOT LOOP. The design system's principles name exactly one looping animation —
    // the current-step hub — so a panel that kept sliding would break that rule.
    const iterations = await panel.evaluate(
      (el) => getComputedStyle(el).animationIterationCount,
    );
    expect(iterations).toBe("1");
  });
}

test("⛔ the panel does not animate under prefers-reduced-motion — §2 motion", async ({
  browser,
}) => {
  /*
   * «و بتتوقف تحت «تقليل الحركة»» — her own condition, and the one a motion batch most easily
   * ships broken, because the author never sets the preference.
   *
   * ⚠️ A SEPARATE CONTEXT, because `prefers-reduced-motion` is a browser-level media feature and
   * cannot be toggled on a live page.
   */
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const page = await context.newPage();
  try {
    const panel = await openThePanel(page, "EN");
    await expect(panel).toBeVisible();

    /*
     * ⚠️ A BOUND AND NOT AN EQUALITY, measured rather than guessed: `globals.css` writes
     * `animation-duration: 0.01ms`, and `getComputedStyle` reports duration in SECONDS — so the
     * string is a serialisation of 0.00001s whose exact spelling is the browser's business, not
     * this test's. What the assertion is about is that the panel does not visibly move, which a
     * bound says and an equality would merely pin.
     */
    const seconds = await panel.evaluate((el) =>
      parseFloat(getComputedStyle(el).animationDuration),
    );
    expect(
      seconds,
      "globals.css zeroes every animation under reduced motion; a panel that still slides for 320ms means the keyframe was added outside that block",
    ).toBeLessThan(0.05);
  } finally {
    await context.close();
  }
});

/* ------------------------------------------------------------------------------------------
 * THE 700ms FIGURE COUNT-UP — `docs/design-system/components/KpiTile/README.md`: «The figure
 * counts up once (700ms) the first time the tile appears … Neither repeats on revisit.»
 *
 * 🔴 IT WAS DESCRIBED IN `KpiTile`'s OWN HEADER AND NEVER BUILT. That header ended «the count-up
 * is keyed on mount and the rendered value is the real one from the first frame onwards» — a
 * sentence that reads like a decision and is self-contradictory: if the value is final at frame
 * one, nothing counts. Measured, `{value}` was interpolated plain.
 *
 * ⚠️ AND IT CANNOT BE A CSS KEYFRAME, which is why it needs a test of its own: what changes is
 * TEXT CONTENT, and CSS cannot interpolate a number into a string. So this is the one piece of
 * motion in the system that asks `prefers-reduced-motion` itself — `globals.css` zeroes CSS
 * durations and cannot reach a JavaScript loop.
 * ------------------------------------------------------------------------------------------ */

async function openTheDashboard(page: Page) {
  await mockAuth(page, ["BRANCH_DEPARTMENT_MANAGER"]);
  await page.route("http://localhost:4000/kpi-dashboard", (route) =>
    route.fulfill({
      status: 200,
      json: {
        generatedAt: "2026-12-10T09:00:00.000Z",
        sales: {
          totalCustomers: 128,
          leadsByStatus: {},
          prospectsByStatus: {},
          opportunitiesByStatus: {},
        },
        policy: { totalIssuedPremiumJod: "125000.000", policiesByStatus: {} },
        claims: { claimsByStatus: {} },
        finance: {
          outstandingInvoicedJod: "3400.500",
          commissionThisMonthJod: "875.250",
          invoicesByStatus: {},
        },
        customerService: { openServiceRequests: 4, complaintsByStatus: {} },
        complianceRisk: {
          openRiskRegisterItems: 2,
          openIncidents: 1,
          openInternalAuditFindings: 3,
        },
      },
    }),
  );
  await page.goto("/kpi-dashboard");
}

/*
 * ⚠️ RECORDING EVERY FRAME THE FIGURE RENDERS, FROM BEFORE THE PAGE'S OWN JAVASCRIPT RUNS.
 *
 * 🔴 TWO EARLIER VERSIONS OF THIS TEST WERE WRONG, AND BOTH WERE FOUND BY THE PLANT RATHER THAN
 * BY READING THEM:
 *
 *   1. It asserted the PRESENCE of the `data-kpi-counting` marker. The plant — the figure rendered
 *      plain, exactly as it shipped — PASSED, because the marker is set by the element while the
 *      interpolation is the text inside it. Two things that can disagree, so one is not evidence
 *      of the other.
 *   2. It held time with `page.clock` and asserted the text mid-count. `clock.install()` fakes
 *      `requestAnimationFrame` AND starves React's own scheduler, so nothing re-rendered at all
 *      and the hero read its FINAL figure at 350ms of fake time — a correct component failing.
 *
 * ⟶ So the frames are collected by a `MutationObserver` installed by an INIT SCRIPT, which runs
 * before any of the page's own code: it cannot miss the first frame, and it is not a race, because
 * the assertion runs after the count has demonstrably finished. ⚠️ And it reads the text only
 * while the marker is present, so every value it holds is by construction an INTERMEDIATE one.
 */
type FrameWindow = Window & { __kpiFrames?: string[] };

async function recordTheFrames(page: Page) {
  await page.addInitScript(() => {
    const w = window as FrameWindow;
    w.__kpiFrames = [];
    const take = () => {
      const el = document.querySelector("[data-kpi-hero] [data-kpi-counting]");
      if (el !== null) w.__kpiFrames?.push(el.textContent ?? "");
    };
    new MutationObserver(take).observe(document, {
      childList: true,
      subtree: true,
      characterData: true,
    });
  });
}

const framesOf = (page: Page) =>
  page.evaluate(() => (window as FrameWindow).__kpiFrames ?? []);

test("🔴 the hero figure COUNTS UP and settles on the real value — §2 motion", async ({
  page,
}) => {
  await recordTheFrames(page);
  await openTheDashboard(page);

  /*
   * ⟶ IT SETTLES ON THE REAL VALUE, assigned exactly rather than computed from elapsed time.
   * A figure ending at 99.97% of itself is a WRONG figure on a screen whose subject is figures.
   * ⚠️ And this is the non-vacuity floor for everything below: with no figure on screen there are
   * no frames either, and «0 frames» would otherwise read as «it did not animate».
   */
  await expect(page.locator("[data-kpi-hero]")).toContainText(
    "JOD 125,000.000",
  );
  await expect(
    page.locator("[data-kpi-counting]"),
    "and it stops: the marker is gone once the real string is what is rendered",
  ).toHaveCount(0);

  const frames = await framesOf(page);

  /*
   * ⚠️ TWO ASSERTIONS, AND NEITHER COUNTS FRAMES — WHICH IS THE THIRD CORRECTION THIS TEST HAS
   * TAKEN AND THE ONE WORTH READING.
   *
   * It began as «more than five DISTINCT intermediate figures», then «more than two», and the
   * plant run reduced it to exactly **2** — on a correct component. At 60fps a 700ms count renders
   * about forty figures; on a host that has just finished a production build it renders two or
   * three. ⟶ A frame count is a measurement OF THE HOST, so no threshold over it can be both
   * robust and meaningful, and each lowering was buying flake-resistance with refusing power.
   *
   * ⟶ What is actually being claimed is «the figure interpolated rather than appearing final», and
   * that is a statement about the FIRST frame, which is frame-rate-independent: the marker element
   * comes into existence on the first `setCounting`, so the recorder catches it carrying the figure
   * at t≈0. The plant — `{value}` rendered plain — produces exactly one frame and it IS the final
   * figure, so both of these refuse it.
   */
  expect(
    frames.length,
    "the hero must interpolate at all — no frames means no count-up",
  ).toBeGreaterThan(0);
  expect(
    frames[0],
    "and the count must START somewhere other than its own answer",
  ).not.toBe("JOD 125,000.000");
});

test("⛔ the count-up does not run under prefers-reduced-motion — §2 motion", async ({
  browser,
}) => {
  /*
   * «و بتتوقف تحت «تقليل الحركة»». ⚠️ THIS IS THE ONE THE GLOBAL CSS BLOCK CANNOT COVER: it
   * zeroes `animation-duration`, and a `requestAnimationFrame` loop has none. The component asks
   * `matchMedia` itself, and this is what proves it asked.
   */
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const page = await context.newPage();
  try {
    await recordTheFrames(page);
    await openTheDashboard(page);
    await expect(page.locator("[data-kpi-hero]")).toContainText(
      "JOD 125,000.000",
    );
    expect(
      await framesOf(page),
      "a reader who asked for less motion must get the figure, not an interpolation of it",
    ).toEqual([]);
  } finally {
    await context.close();
  }
});

/* ------------------------------------------------------------------------------------------
 * THE HOVER LAYER — `docs/design-system/README.md`: *«Hover: surfaces go to `surface-hover`,
 * borders to `border-strong`, interactive cards lift 2px»*, at *«180ms for hover lifts»*.
 *
 * 🔴 MEASURED BEFORE BUILDING: `grep ":hover" apps/web/app/globals.css` returned exactly ONE
 * match, and it was the safety net for unstyled buttons. So the whole layer was on paper.
 *
 * ⚠️ AND THE REASON IS WHY THIS TEST IS A BROWSER TEST RATHER THAN A UNIT ONE: every style in
 * this product is an inline object and `:hover` is not expressible inline, so the only thing that
 * can answer «does it lift» is a browser with a pointer over it.
 * ------------------------------------------------------------------------------------------ */

async function openIncidents(page: Page) {
  /*
   * ⚠️ `DATA_PROTECTION_OFFICER` AND THE ORIGIN NAMED, both copied from the sibling spec rather
   * than guessed: a bare `**` glob also matches the PAGE path `/incidents`, so Playwright serves
   * the mocked JSON as the document — a screen of raw JSON, which looks exactly like a page that
   * failed to mount.
   */
  await mockAuth(page, ["DATA_PROTECTION_OFFICER"]);
  /* ⚠️ ONE ROW AND NOT `[]`: with nothing to count the screen renders its empty state and the
     figure tiles are not on it at all, so an empty fixture would fail for the wrong reason. */
  await page.route("http://localhost:4000/incidents**", (route) =>
    route.fulfill({
      status: 200,
      json: [
        {
          id: "incident-1",
          title: "وصول غير مصرَّح به إلى صندوق بريد المكتب",
          description: "تم الوصول إلى صندوق البريد من عنوان غير معروف.",
          severity: "critical",
          status: "CONTAINED",
          classification: "NOT_YET_CLASSIFIED",
          isContainmentOverdue: true,
          reportedAt: "2026-10-28T09:14:00.000Z",
          impactAssessedAt: null,
          touchesPersonalData: null,
          dataCategoriesAffected: null,
          subjectsAffectedEstimate: null,
          seniorManagementCoSignUserId: null,
          seniorManagementNotifiedAt: null,
          affectedDataSubjectsNotifiedAt: null,
          classifiedByDpoUserId: null,
          classificationCombinedDutyAct: null,
          containmentActions: [],
          ...NO_DISCOVERY_TIME,
        },
      ],
    }),
  );
  await page.goto("/incidents");
}

test("🔴 a tile that OPENS something lifts on hover — §2 hover layer", async ({
  page,
}) => {
  await openIncidents(page);

  const tile = page.locator("button.ws-lift").first();
  await expect(tile).toBeVisible();

  /*
   * ⚠️ THE RESTING STATE FIRST, which is the non-vacuity floor: a tile already carrying the lift
   * would satisfy the hover assertion without hovering, and that is exactly what a wrong resting
   * style looks like.
   */
  expect(
    await tile.evaluate((el) => getComputedStyle(el).transform),
    "a tile at rest is not lifted",
  ).toBe("none");

  await tile.hover();

  /*
   * ⚠️ POLLED TO THE SETTLED VALUE, NOT READ ONCE AFTER THE FIRST CHANGE — which is what my first
   * version did and it read «matrix(1, 0, 0, 1, 0, -0.522848)»: the tile was a quarter of the way
   * up. ⟶ So this assertion carries both halves of the specification at once: the lift is exactly
   * the design system's 2px, AND it TRAVELLED there rather than snapping, which is the 180ms.
   *
   * It is the COMPUTED value rather than the declaration, because a `translateY` losing to an
   * inline style would still declare and still not move. That precedence is the whole reason this
   * layer had to become a stylesheet.
   */
  await expect
    .poll(() => tile.evaluate((el) => getComputedStyle(el).transform))
    .toBe("matrix(1, 0, 0, 1, 0, -2)");

  expect(
    await tile.evaluate((el) => getComputedStyle(el).boxShadow),
    "and the elevation goes with it",
  ).not.toBe("none");
});

test("🔴 the PRIMARY button darkens to `--brand-700` on hover — message 71 item 9", async ({
  page,
}) => {
  /*
   * 🔴 MESSAGE 70 §8 REPORTED THIS AS UNBUILDABLE, and the reason it gave was half wrong.
   *
   * `bundle.css` has specified `--brand-700` for the primary button's hover since the design
   * system landed, and the report read: «`Button` sets its `background` inline, and changing it
   * needs the four variant fills to leave inline styles across every button in the product.» The
   * premise is right — an inline declaration beats a stylesheet rule — and the conclusion does
   * not follow: the inline declaration is `background: var(--btn-fill)` now, so it still WINS the
   * cascade while the VALUE it resolves is the stylesheet's to move.
   *
   * ⚠️ READ AS A COMPUTED COLOUR, never as a declaration: a `--btn-fill` that lost to an inline
   * literal would still declare and still paint the old colour, which is the precedence this
   * whole layer exists to work around.
   */
  /*
   * ⚠️ ON `/login`, AND THE FIRST VERSION OF THIS TEST USED `/incidents` AND FOUND NOTHING. That
   * screen declares four `variant="primary"` buttons and the fixture's role reaches none of them
   * — which is the product being RIGHT (a control a reader cannot use does not exist on their
   * screen) and the test looking for a button nobody is shown.
   *
   * ⟶ The sign-in submit is the one primary button in the product behind no permission at all:
   * it renders before there is a session to gate it, which is why `/settings/security` and this
   * screen are the two the frontend directive treats specially. ⛔ And no mock is needed, so the
   * assertion cannot fail for a fixture's reason.
   */
  await page.goto("/login");

  const button = page.locator("button.ws-btn-primary").first();
  await expect(button).toBeVisible();

  /*
   * ⚠️ THE RESTING COLOUR FIRST, which is the non-vacuity floor twice over: it proves the button
   * is painted at all (a dropped `var()` would leave it transparent — the `--surface-raised`
   * lesson), and it proves the hover assertion below is reading a CHANGE rather than a colour
   * that was always there.
   */
  const resting = await button.evaluate(
    (el) => getComputedStyle(el).backgroundColor,
  );
  expect(resting, "a primary button is not painted at rest").not.toBe(
    "rgba(0, 0, 0, 0)",
  );

  await button.hover();

  await expect
    .poll(() => button.evaluate((el) => getComputedStyle(el).backgroundColor))
    .not.toBe(resting);

  /*
   * ⛔ AND IT IS `--brand-700` AND NOT MERELY «different», which is what makes this the
   * specification rather than any hover at all. The token is resolved off `:root` through the
   * live document, so this stays true when the theme moves it — ⛔ a hard-coded `#1a5e99` would
   * pin today's value and fail the day the brand changes, which is the opposite of what a design
   * system is for.
   */
  const brand700 = await page.evaluate(() => {
    const probe = document.createElement("span");
    probe.style.color = "var(--brand-700)";
    document.body.appendChild(probe);
    const resolved = getComputedStyle(probe).color;
    probe.remove();
    return resolved;
  });
  await expect
    .poll(() => button.evaluate((el) => getComputedStyle(el).backgroundColor))
    .toBe(brand700);
});

test("🔴 a rail link tints on hover, which `--nav-item-hover` was declared for — §2", async ({
  page,
}) => {
  await openIncidents(page);

  const link = page.locator("a.ws-nav-item").first();
  await expect(link).toBeVisible();

  const before = await link.evaluate(
    (el) => getComputedStyle(el).backgroundColor,
  );
  await link.hover();
  await expect
    .poll(() => link.evaluate((el) => getComputedStyle(el).backgroundColor))
    .not.toBe(before);
});

/* ------------------------------------------------------------------------------------------
 * THE ANIMATED SIGN-IN — `docs/design-system/templates/Login.dc.html`, which decision 195 ruling 1
 * makes «شكل كل شاشة» for this screen.
 *
 * ⚠️ NO `mockAuth` HERE, and that is the point: `/login` renders BEFORE there is anyone to
 * authenticate, so this is one of the four screens in the product with no session behind it.
 * `test/signin-board.test.ts` holds the board's own figures; this holds what reaches the browser.
 * ------------------------------------------------------------------------------------------ */

test("🔴 the sign-in form RISES in, staggered, and closes with her own line — §2", async ({
  page,
}) => {
  await page.goto("/login");

  const footnote = page.locator("[data-auth-footnote]");
  await expect(footnote).toBeVisible();

  /*
   * ⚠️ THE ANIMATION NAME AND THE DELAY, read off the COMPUTED style. A `className` assertion
   * would pass against a stylesheet that had lost the rule — which is exactly the state this
   * screen was in for the hover layer, where `transition: background` was declared for a change
   * nothing made.
   */
  const rising = await footnote.evaluate((el) => ({
    name: getComputedStyle(el).animationName,
    delay: getComputedStyle(el).animationDelay,
    fill: getComputedStyle(el).animationFillMode,
  }));
  expect(rising.name).toBe("ws-rise");
  expect(rising.delay, "the board's 720ms slot").toBe("0.72s");
  /*
   * ⚠️ `both` IS LOAD-BEARING AND NOT A DETAIL: without it the element is VISIBLE at full opacity
   * during its own delay and then jumps to the start of the keyframe. `ws-delay-in`'s own header
   * records what the wrong fill mode cost one component over.
   */
  expect(rising.fill).toBe("both");

  /* ⟶ And the four slots above it, each on the control the board puts it on. */
  for (const [selector, delay] of [
    /*
     * ⚠️ `h1` AND NOT `h1.ws-rise`, which is the board arriving rather than a loosening.
     * Owner decision 199 ruling 1: `Login.dc.html` puts the heading and its one line
     * («سجّل دخولك إلى مكتبك.») in ONE rising block at 300ms, so the class is on their
     * shared wrapper now. The walk below already climbs to whichever ancestor carries
     * `ws-rise`, so the claim -- «the heading rises at the board's 300ms» -- is unchanged
     * and is now true however the block is composed.
     */
    ["h1", "0.3s"],
    ["#email", "0.42s"],
    ["#password", "0.52s"],
    ['button[type="submit"]', "0.62s"],
  ] as const) {
    const at = page.locator(selector).first();
    await expect(at, selector).toBeVisible();
    /*
     * ⚠️ The delay is read from the element the class is ON. `#email` is the INPUT and the class is
     * on the `IconField` wrapper, so this walks up — which is also the assertion that the wrapper
     * is what carries it, rather than the borderless input inside.
     */
    const found = await at.evaluate((el) => {
      let node: Element | null = el;
      while (node !== null) {
        if (node.classList.contains("ws-rise")) {
          return getComputedStyle(node).animationDelay;
        }
        node = node.parentElement;
      }
      return null;
    });
    expect(found, `${selector} rises at ${delay}`).toBe(delay);
  }
});

test("🔴 the two orbit rings turn behind the brand panel, counter to each other — §2", async ({
  page,
}) => {
  await page.goto("/login");

  const orbits = page.locator("[data-auth-orbits]");
  await expect(orbits).toBeAttached();

  const rings = await orbits.evaluate((el) => {
    const read = (cls: string) => {
      const g = el.querySelector(`.${cls}`);
      if (g === null) return null;
      const cs = getComputedStyle(g);
      return {
        name: cs.animationName,
        duration: cs.animationDuration,
        direction: cs.animationDirection,
        count: cs.animationIterationCount,
      };
    };
    return { inner: read("ws-orbit"), outer: read("ws-orbit-outer") };
  });

  /* The board's own figures: 38s forward, 60s reversed, both looping. */
  expect(rings.inner).toEqual({
    name: "ws-orbit",
    duration: "38s",
    direction: "normal",
    count: "infinite",
  });
  expect(rings.outer).toEqual({
    name: "ws-orbit",
    duration: "60s",
    direction: "reverse",
    count: "infinite",
  });
});

test("⛔ the sign-in screen is still motionless under prefers-reduced-motion — §2", async ({
  browser,
}) => {
  /*
   * ⚠️ THE RINGS LOOP, AND A LOOP IS THE ONE THING A READER WHO ASKED FOR LESS MOTION CANNOT GET
   * AWAY FROM — it never finishes. `globals.css`'s global block collapses every duration to
   * 0.01ms, so this asserts that the block really does reach a CLASS added later rather than only
   * the keyframes that existed when it was written.
   */
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const page = await context.newPage();
  try {
    await page.goto("/login");
    await expect(page.locator("[data-auth-footnote]")).toBeVisible();

    const durations = await page.evaluate(() =>
      [".ws-orbit", ".ws-orbit-outer", "[data-auth-footnote]"].map((sel) => {
        const el = document.querySelector(sel);
        return el === null ? null : getComputedStyle(el).animationDuration;
      }),
    );
    /*
     * ⚠️ `1e-05s` AND NOT `0.01ms`, WHICH IS A SERIALISATION AND NOT A VALUE. `globals.css` writes
     * `animation-duration: 0.01ms !important`; Chromium's computed style returns it in SECONDS in
     * exponential form. ⟶ My first expectation was the declaration's own text and the code was
     * already right — so this is pinned as the browser reports it, with the declaration named here
     * so the next reader is not sent looking for `1e-05s` in the stylesheet.
     */
    expect(durations).toEqual(["1e-05s", "1e-05s", "1e-05s"]);
  } finally {
    await context.close();
  }
});
