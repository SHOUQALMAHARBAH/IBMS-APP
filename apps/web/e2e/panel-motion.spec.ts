import { expect, test, type Page } from "@playwright/test";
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
