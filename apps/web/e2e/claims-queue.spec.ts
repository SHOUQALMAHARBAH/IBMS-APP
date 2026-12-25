import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { expectNone } from "./support/anchored";
import {
  expectLayoutOnlyControl,
  useTheme,
  type BaseTheme,
} from "./fixtures/base-style";
import { permissionsForRoles } from "./fixtures/role-permissions";

/*
 * The claims queue — `/claims` and `/claims/[id]`.
 *
 * These screens exist because a CLAIMS_OFFICER could not reach the one set of
 * forms the role exists to operate. It holds `claim.read`, `claim.register`,
 * `claim.document`, `claim.assess`, `claim.settle.approve` and `claim.close`,
 * but every route to a claim went through `/opportunities/[id]`, a screen
 * behind an `opportunity.read` the role does NOT hold. The API accepted them;
 * no screen offered it. Structurally the same defect as the Policy Checking
 * Officer routing gap, and covered the same way here.
 *
 * The role assertions below are the point of this file: they pin that the
 * screens work for the role that was locked out, using that role's REAL
 * seeded permission set rather than a convenient superset.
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

async function mockAuth(
  page: Page,
  roles: string[] = ["CLAIMS_OFFICER"],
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
        roles,
        // DECISION 157 - the home page greets a person with their role's NAME, so
        // /auth/me carries the display names beside the machine names. A fixture that
        // omits this makes `user.roleNames.length` throw and the shell render
        // "This page couldn't load" - a broken SCREEN rather than a stale mock.
        roleNames: roles.map((r) => ({ ar: r, en: r })),
        languagePreference,
        permissions: permissionsForRoles(roles),
      },
    }),
  );
  await page.route("http://localhost:4000/notifications", (route) =>
    route.fulfill({ status: 200, json: { items: [], total: 0 } }),
  );
}

/**
 * The queue envelope.
 *
 * ⚠️ `stageCounts` IS PART OF IT NOW — owner decision 166's strip (message 66 §4). A fixture
 * without it leaves every stage reading zero, which is indistinguishable from an office with no
 * claims; the default below puts the one fixture claim in its own stage so the strip is non-vacuous
 * in every test that does not override it.
 */
function paged<T>(
  items: T[],
  total = items.length,
  stageCounts: Record<string, number> = { UNDER_ASSESSMENT: 1 },
) {
  return { items, total, page: 0, pageSize: 50, stageCounts };
}

const CLAIM = {
  id: "clm-1",
  policyId: "pol-1",
  customerId: "cust-1",
  policyNumber: "POL-2026-0451",
  insuranceLine: "Property All Risks",
  claimNumber: "CLM-2026-0007",
  insurerClaimReference: "UN-77120",
  status: "UNDER_ASSESSMENT",
  lossDate: "2026-09-05",
  lossLocation: "Amman industrial zone",
  causeOfLoss: "Water damage following a burst riser",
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
    surveyCompletedAt: null,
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
  missingMandatoryDocuments: ["claim_form"],
  assessment: {
    surveyCompletedAt: null,
    investigationCompletedAt: null,
    adjusterWorkComplete: false,
    readyForAssessment: false,
    outcome: null,
  },
  followUp: {
    followUpAlerts: [
      {
        id: "alert-1",
        triggeredAt: "2026-09-14T08:00:00.000Z",
        resolvedAt: null,
      },
    ],
    followUpAlertOpen: true,
    followUpAlertThresholdDays: 7,
    awaitingInsurerResponse: true,
    awaitingInsurerSince: "2026-09-08T08:00:00.000Z",
  },
  settlement: null,
  closedAt: null,
  statusHistory: [],
  // MESSAGE 66 §4 — «في هذه المرحلة منذ», computed by the SERVER (a `Date.now()` during render is
  // impure and a hydration mismatch, which `react-hooks/purity` refused).
  daysInStage: 3,
  createdAt: "2026-09-05T10:00:00.000Z",
  updatedAt: "2026-09-08T10:00:00.000Z",
};

const QUEUE_URL = "http://localhost:4000/claims";
const DETAIL_URL = "http://localhost:4000/claims/clm-1";

test("a Claims Officer lands on the queue and sees the triage signals", async ({
  page,
}) => {
  await mockAuth(page);
  await page.route(`${QUEUE_URL}**`, (route) =>
    route.fulfill({ status: 200, json: paged([CLAIM]) }),
  );

  await page.goto("/claims");
  await expect(page.getByRole("heading", { name: "Claims" })).toBeVisible();
  await expect(page.getByText("CLM-2026-0007")).toBeVisible();
  await expect(page.getByText("POL-2026-0451")).toBeVisible();

  // The row carries STATE, not just a link — this is a queue, not an index.
  await expect(page.locator('[data-claim-status="UNDER_ASSESSMENT"]')).toBeVisible();
  await expect(page.locator('[data-claim-alert="open"]')).toBeVisible();
  await expect(page.locator('[data-claim-docs="incomplete"]')).toBeVisible();

  // The badge shows the LABEL while `data-*` keeps the raw code.
  // Scoped to the badge: the same label is also a stage on the strip, so an unscoped lookup is a
  // strict-mode violation.
  await expect(
    page.locator('[data-claim-status="UNDER_ASSESSMENT"]'),
  ).toHaveText("Under assessment");

  /*
   * ── owner decision 166's strip, on claims (message 66 §4 · decision 187 ruling 4) ──
   *
   * 🔴 AND THE ASSERTION THAT MATTERS IS WHERE `DECLINED` AND `SETTLED` SIT. `CLOSED` is the only
   * terminal claim status in `WORKFLOW_TRANSITIONS.Claim`, so a declined claim is NOT finished —
   * somebody still has to close it. Both therefore appear in the OPEN half of the strip, which is
   * the full walk's «المطالبة بتعلق للأبد» made visible on the screen an officer works all day.
   * ⛔ No claim rule changed; this is the whole of what the new screen does about it.
   */
  await expect(page.locator("[data-pipeline-table='claims']")).toBeVisible();
  await expect(
    page.getByTestId("pipeline-stage-UNDER_ASSESSMENT").locator("[data-step-count]"),
  ).toHaveText("1");
  for (const open of ["NOTIFIED", "REGISTERED", "DECLINED", "SETTLED"]) {
    await expect(page.getByTestId(`pipeline-stage-${open}`)).toBeVisible();
  }
  await expect(page.getByTestId("pipeline-stage-CLOSED")).toBeVisible();
  // «كل المفتوحين» counts the open half only, so the one fixture claim is in it.
  await expect(
    page.getByTestId("pipeline-stage-ALL_OPEN").locator("[data-step-count]"),
  ).toHaveText("1");

  /*
   * ⛔ AND NO «راكد» MARK ON THIS SCREEN — owner message 66 §4: *«if none exists, do not show a
   * stale mark on claims and do not invent a threshold»*. Measured: the office has no claims stale
   * threshold (`Claim.followUpAlertThresholdDays` is per-CLAIM and measures insurer non-response
   * from REGISTERED, which is a different question). The day count IS shown — that is a fact, not
   * a verdict — and the mark is not.
   */
  await expect(page.locator("[data-pipeline-row='clm-1']")).toContainText("3 days");
  await expectNone(
    page.locator("[data-pipeline-stale-mark]"),
    page.locator("[data-pipeline-row='clm-1']"),
  );
});

test("the sidebar offers Claims to a Claims Officer and hides it without claim.read", async ({
  page,
}) => {
  await mockAuth(page);
  await page.route(`${QUEUE_URL}**`, (route) =>
    route.fulfill({ status: 200, json: paged([]) }),
  );
  await page.goto("/claims");
  await expect(
    page.getByRole("link", { name: "Claims", exact: true }),
  ).toBeVisible();

  // A role with no claim.read never sees the entry — the control does not
  // exist on their screen rather than being rendered and then refused.
  await page.unroute("**/auth/me");
  await mockAuth(page, ["FINANCE_COLLECTIONS_OFFICER"]);
  await page.goto("/policies");
  // BY HREF. This assertion did die under a "every role holds every permission" plant, so
  // it was not vacuous — but it passed only because the group holding the current route
  // happened to be expanded, which is luck rather than design. The href is in the DOM
  // whether or not its group is open, so the assertion no longer depends on which page the
  // test happens to be standing on.
  // The anchor is the nav LANDMARK, not another destination: this role holds no
  // `policy.read` either, so anchoring on the Policies link asserted the absence of one
  // thing against the absence of another and failed. The landmark proves the shell
  // hydrated, which is all an anchor has to do.
  const nav = page.getByRole("navigation", { name: "Primary" });
  await expectNone(nav.locator('a[href="/claims"]'), nav);
});

test("the queue filters by status and by needs-follow-up, and both travel with the page", async ({
  page,
}) => {
  await mockAuth(page);
  const seen: string[] = [];
  await page.route(`${QUEUE_URL}**`, (route) => {
    seen.push(route.request().url());
    return route.fulfill({ status: 200, json: paged([CLAIM], 1) });
  });

  await page.goto("/claims");
  await expect(page.getByText("CLM-2026-0007")).toBeVisible();

  /*
   * ⚠️ RE-POINTED, NOT LOOSENED. The property is unchanged — *both filters travel with the
   * request* — and what moved is the CONTROL: the status `<select>` is owner decision 166's stage
   * STRIP, so picking a stage is a press on the strip rather than an option in a dropdown, and it
   * travels as `stage=` because «كل المفتوحين» is a SET and cannot ride in `status=`.
   *
   * ⛔ And the follow-up filter is still asserted TOGETHER with the stage, which is the half that
   * matters: a second filter that silently dropped the first is the defect this test was written
   * for.
   */
  await page.getByTestId("pipeline-stage-SETTLED").click();
  await expect.poll(() => seen.some((u) => u.includes("stage=SETTLED"))).toBe(true);

  await page.locator("[data-claim-alert-filter]").selectOption("true");
  await expect
    .poll(() =>
      seen.some((u) => u.includes("alertOpen=true") && u.includes("stage=SETTLED")),
    )
    .toBe(true);
});

test("opening a claim from the queue reaches the work surface with its forms", async ({
  page,
}) => {
  await mockAuth(page);
  await page.route(`${QUEUE_URL}**`, (route) =>
    route.fulfill({ status: 200, json: paged([CLAIM]) }),
  );
  await page.route(DETAIL_URL, (route) =>
    route.fulfill({ status: 200, json: CLAIM }),
  );

  await page.goto("/claims");
  /*
   * ⚠️ THE WHOLE CARD WAS THE BUTTON; NOW THE ROW HAS A NAMED ONE. The accessible name is the
   * same `claimsQueueViewAria` sentence, so this still asserts what it always did: the officer
   * reaches the work surface from the queue, on a route needing no `opportunity.read`.
   */
  await page.getByRole("button", { name: "Open claim CLM-2026-0007" }).click();

  await expect(page).toHaveURL(/\/claims\/clm-1$/);
  // The forms the role exists to operate, on a route that needs no
  // `opportunity.read` — the whole point of this screen.
  await expect(
    page.getByRole("heading", { name: "Claim CLM-2026-0007" }),
  ).toBeVisible();
  /*
   * 🔴 TWO THINGS SAY «DOCUMENTATION» ON THIS SCREEN NOW, AND BOTH ARE RIGHT.
   *
   * `getByText("Documentation", { exact: false })` resolved to two elements: the claim's STATUS
   * («Documentation in progress») and the journey's current stage with what it is waiting for
   * («Documentation · missing Claim form»), which this message added. ⚠️ A loose substring was
   * fine while only one of them existed.
   *
   * ⟶ Both are asserted, separately, which is a stronger test than the one that broke: the
   *   status word AND the stage the record is standing on.
   */
  await expect(
    page.getByText("Documentation in progress"),
  ).toBeVisible();
  await expect(
    page.locator('[data-testid="claim-journey-DOCUMENTATION_IN_PROGRESS"]'),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "File document" }),
  ).toBeVisible();
});

test("the queue shows a friendly message when the caller lacks claim.read", async ({
  page,
}) => {
  await mockAuth(page);
  await page.route(`${QUEUE_URL}**`, (route) =>
    route.fulfill({
      status: 403,
      json: { message: "forbidden" },
    }),
  );
  await page.goto("/claims");
  await expect(page.locator('main [role="alert"]')).toContainText("claim.read");
});

test("an empty queue explains what belongs there", async ({ page }) => {
  await mockAuth(page);
  await page.route(`${QUEUE_URL}**`, (route) =>
    route.fulfill({ status: 200, json: paged([]) }),
  );
  await page.goto("/claims");
  await expect(
    page.getByText("No claims yet", { exact: false }),
  ).toBeVisible();
});

test("a claim outside the caller's book reads as not found, not as an empty screen", async ({
  page,
}) => {
  await mockAuth(page);
  await page.route(DETAIL_URL, (route) =>
    route.fulfill({ status: 404, json: { message: "Claim not found" } }),
  );
  await page.goto("/claims/clm-1");
  await expect(page.locator('main [role="alert"]')).toContainText("your book");
});

test("the queue renders in Arabic with translated status labels", async ({
  page,
}) => {
  await mockAuth(page, ["CLAIMS_OFFICER"], "AR");
  await page.route(`${QUEUE_URL}**`, (route) =>
    route.fulfill({ status: 200, json: paged([CLAIM]) }),
  );
  await page.goto("/claims");
  await expect(page.getByRole("heading", { name: "المطالبات" })).toBeVisible();
  // The status badge reads an Arabic label while `data-*` keeps the code.
  await expect(page.locator('[data-claim-status="UNDER_ASSESSMENT"]')).toBeVisible();
  await expect(
    page.locator('[data-claim-status="UNDER_ASSESSMENT"]'),
  ).toHaveText("قيد التقييم");
});

/*
 * 🔴 THE FULL WALK §A ITEM 1 — THE STUCK CLAIM, REPRODUCED.
 *
 * The owner's walk left claim `AR-2026-7781` at `UNDER_ASSESSMENT` with the survey stamped
 * and the investigation not. `ClaimCard.tsx` hid both stamp buttons at that status while the
 * verdict button is disabled until BOTH are recorded — so the screen offered nothing, and
 * the claim could not move in any direction.
 *
 * ⚠️ AND THIS FILE ALREADY RENDERED THE DEAD END ON EVERY RUN. `CLAIM` above is
 * `UNDER_ASSESSMENT` with both stamps null, driven by a CLAIMS_OFFICER who holds
 * `claim.assess` — a state even more stuck than the owner's. Nobody asserted the controls,
 * so nine tests walked past it.
 *
 * ⟶ The fixture here carries ONE stamp, which is the owner's state exactly rather than a
 * tidier version of it: a zero-stamp claim would also pass against a fix that only ever
 * showed the FIRST stamp button.
 */
const ONE_STAMP_CLAIM = {
  ...CLAIM,
  adjuster: {
    ...CLAIM.adjuster,
    surveyCompletedAt: "2026-11-25T00:00:00.000Z",
  },
  assessment: {
    ...CLAIM.assessment,
    surveyCompletedAt: "2026-11-25T00:00:00.000Z",
    // Still false, and that is the whole defect: the verdict needs both.
    adjusterWorkComplete: false,
  },
};

test("a claim under assessment with one stamp can still record the other", async ({
  page,
}) => {
  await mockAuth(page);
  await page.route(DETAIL_URL, (route) =>
    route.fulfill({ status: 200, json: ONE_STAMP_CLAIM }),
  );
  await page.goto("/claims/clm-1");
  await expect(
    page.getByRole("heading", { name: "Claim CLM-2026-0007" }),
  ).toBeVisible();

  // THE FIX. The missing stamp is reachable — the route accepts it at this status, and the
  // screen now agrees with the route.
  const investigation = page.getByRole("button", {
    name: "Mark investigation complete",
  });
  await expect(investigation).toBeVisible();

  /*
   * AND IT BECOMES PRESSABLE ONCE THE DATE IS GIVEN, which is what makes this a route back rather
   * than a rendered-but-dead control.
   *
   * ⚠️ MEASURED, AND MY FIRST VERSION OF THIS ASSERTION WAS WRONG. It read
   * `expect(investigation).toBeEnabled()` on the claim as loaded, with a comment claiming the date
   * field defaults to today. It does not — `useState('')` — and the two stamp buttons are disabled
   * on `instant().length === 0`, which is correct: the stamp RECORDS a completion date, and a
   * button that submits an empty one would be the worse control. So the date is filled first, and
   * the before/after pair is the real assertion.
   */
  /*
   * 🔴 WALK 2 ROW 14 — the DATE carries `required`, so the button works and an empty date
   * earns «{الخانة} مطلوبة.» on the box instead of an inert control. ⚠️ The paragraph above
   * records that this assertion was already wrong once, for the opposite reason; what it was
   * right about — that the stamp must not record an empty completion date — is unchanged, and the
   * constraint now lives where the browser reads it.
   */
  await expect(investigation).toBeEnabled();
  await page.getByLabel("Completion date (adjuster survey / investigation)").fill("2026-11-26");
  await expect(investigation).toBeEnabled();

  /*
   * The stamp ALREADY recorded stays disabled — it is write-once on the server (409 on a
   * different value), so offering it again would be a control that can only fail.
   *
   * ⛔ AND IT STAYS DISABLED AFTER ROW 14, DELIBERATELY: that is a FINISHED STATE, not an empty
   * field, and the owner's own carve-out is that such a control SAYS its reason rather than
   * pretending to work. `check:silent-disabled-buttons` exempts a `disabledReason` for exactly
   * this.
   */
  await expect(
    page.getByRole("button", { name: "Mark survey complete" }),
  ).toBeDisabled();

  // The verdict is on the screen and correctly withheld, WITH its reason — so the reader is
  // told what is missing rather than facing a dead button.
  const verdict = page.getByRole("button", { name: "Record verdict" });
  await expect(verdict).toBeVisible();
  /*
   * 🔴 THE REASON MOVED OUT OF `title` AND INTO SOMEWHERE A READER CAN REACH IT.
   *
   * A `title` on a DISABLED button reaches nobody: hover-only, out of the tab order, and a
   * natively disabled control is removed from the accessibility tree entirely — so the one
   * sentence saying what is missing was invisible to a keyboard or screen-reader user. That is the
   * half of row 14 which is not about the press at all.
   *
   * ⟶ `Button.disabledReason` renders it in a `role="note"` and switches the control to
   *   `aria-disabled="true"` — still focusable, still announced, with the click blocked in the
   *   handler. ⚠️ SO `toBeDisabled()` IS NO LONGER THE RIGHT QUESTION HERE: the control is
   *   deliberately not natively disabled, and `Button`'s own header says why.
   *
   * ⛔ BOTH HALVES ARE STILL ASSERTED, and the sentence is unchanged byte for byte.
   */
  await expect(verdict).toHaveAttribute("aria-disabled", "true");
  await expect(
    page.locator(
      '[data-disabled-reason="Record the adjuster survey + investigation first."]',
    ),
  ).toHaveCount(1);

  // ⛔ AND SUBMIT IS GONE, which is the half that really does belong to one status: the
  // route refuses a second submission, so the control must not exist here. Anchored on the
  // verdict button rather than on the page, so an empty render cannot satisfy it.
  await expectNone(
    page.getByRole("button", { name: "Submit for assessment" }),
    verdict,
  );
});

test("a claim still in documentation keeps submit and offers both stamps", async ({
  page,
}) => {
  await mockAuth(page);
  await page.route(DETAIL_URL, (route) =>
    route.fulfill({
      status: 200,
      json: {
        ...CLAIM,
        status: "DOCUMENTATION_IN_PROGRESS",
      },
    }),
  );
  await page.goto("/claims/clm-1");

  // NON-VACUITY for the test above: the earlier status is unchanged by this fix, keeping its
  // submit control and both stamps. Without this, moving `submit` behind a status check could
  // have removed it everywhere and the first test would still pass.
  const submit = page.getByRole("button", { name: "Submit for assessment" });
  await expect(submit).toBeVisible();
  // Both stamps are offered here and neither is recorded, so both become pressable once the date
  // is given — the same date gate as the test above, for the same reason.
  await page.getByLabel("Completion date (adjuster survey / investigation)").fill("2026-11-26");
  await expect(
    page.getByRole("button", { name: "Mark survey complete" }),
  ).toBeEnabled();
  await expect(
    page.getByRole("button", { name: "Mark investigation complete" }),
  ).toBeEnabled();
  await expectNone(
    page.getByRole("button", { name: "Record verdict" }),
    submit,
  );
});

test("claims queue screens have no serious/critical accessibility violations @a11y", async ({
  page,
}) => {
  await mockAuth(page);
  await page.route(`${QUEUE_URL}**`, (route) =>
    route.fulfill({ status: 200, json: paged([CLAIM]) }),
  );
  await page.route(DETAIL_URL, (route) =>
    route.fulfill({ status: 200, json: CLAIM }),
  );

  await page.goto("/claims");
  await expect(page.getByText("CLM-2026-0007")).toBeVisible();
  const queue = await new AxeBuilder({ page }).analyze();
  expect(
    queue.violations.filter((v) =>
      ["serious", "critical"].includes(v.impact ?? ""),
    ),
  ).toEqual([]);

  await page.goto("/claims/clm-1");
  await expect(
    page.getByRole("heading", { name: "Claim CLM-2026-0007" }),
  ).toBeVisible();
  const detail = await new AxeBuilder({ page }).analyze();
  expect(
    detail.violations.filter((v) =>
      ["serious", "critical"].includes(v.impact ?? ""),
    ),
  ).toEqual([]);
});

/*
 * 🔴 MESSAGE 53 §1 ITEM 1 — THE CONTROL(S) ON THIS SCREEN THAT THE BASE SHAPE USED TO SKIP.
 *
 * Decision 161 ruling 2's first selector asked only WHETHER a control had an inline style, so a
 * control whose style names a margin, a width or a cursor and nothing else was left to the
 * browser's own default. The rule now reads the property NAMES; see `globals.css`.
 *
 * ⚠️ RUN HERE rather than in `base-style.spec.ts`, on this file's own PROVEN fixtures — message
 * 44 lost a session to an invented fixture that rendered «This page couldn't load» and read
 * exactly like a product defect. ⚠️ And in BOTH themes, because ruling 4 says the presenter
 * shows the LIGHT one, which is why nobody will be looking at the dark one on the day.
 */
/*
 * ⟶ EMPTIED AND RENAMED ON 2026-12-11, NOT DELETED — the `/customers` and `/rfqs` precedent.
 *
 * Message 70 §5 put `/claims/[id]` on `RecordPage`, and the back `<button>` this probe was
 * pointed at is GONE: `AppNavbar` already draws a `Breadcrumb` fed by `RecordTrailProvider`, so
 * the hand-rolled control was a second navigation affordance beside one the product had.
 *
 * ⛔ THE PROBE IS NOT LOOSENED, because a loosened base-shape probe can no longer tell a
 * `Button` from a hand-styled control — and ⛔ it is not deleted either, because the record of
 * what this screen's navigation IS would go with it.
 *
 * ⟶ It asserts the ABSENCE instead, anchored on the crumb that replaced it, in BOTH themes. So
 * a raw back button reintroduced here fails exactly as it would have before, and the claim is now
 * the stronger one: this screen navigates through the shell's own trail.
 */
for (const theme of ["light", "dark"] as BaseTheme[]) {
  test(`decision 163 §1 — /claims/[id] navigates by the shell's breadcrumb, with no back button of its own, in ${theme}`, async ({
    page,
  }) => {
    await useTheme(page, theme);
    await mockAuth(page, ["CLAIMS_OFFICER"]);
    await page.route(DETAIL_URL, (route) =>
      route.fulfill({ status: 200, json: CLAIM }),
    );
    await page.goto("/claims/clm-1");
    // The anchor is the crumb itself — so the absence below cannot pass against a screen that
    // failed to render, which is the whole point of `expectNone`.
    await expectNone(
      page.getByRole("button", { name: "← All claims" }),
      page.locator('[data-breadcrumb-link="Claims"]'),
    );
  });
}
