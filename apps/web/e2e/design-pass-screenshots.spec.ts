import { test, type Page } from "@playwright/test";
import { NO_DISCOVERY_TIME } from "./fixtures/breach-clocks";
import { ROLE_PERMISSIONS, permissionsForRoles } from "./fixtures/role-permissions";

/*
 * THE DESIGN PASS'S OWN EVIDENCE — one capture per screen, per theme, per width, in ARABIC.
 *
 * The owner asked for this precisely, and her reason is the whole design: she will not re-walk a
 * system to discover nothing changed, and **the screenshots are how she reviews 113 screens
 * without opening 113 screens**. They are also how a design pass catches its own regressions,
 * because a design pass breaks things silently and a diff of two pictures does not.
 *
 * ARABIC, NOT ENGLISH. The product sets `dir="rtl"` for Arabic and that is its first language, so
 * a pass reviewed in English is a pass that has not been reviewed: icon direction, chevrons, table
 * alignment and anything that only looks right in LTR are invisible in an English capture. The
 * Latin-numeral columns are expected to stay LTR — that rule is already in `globals.css`.
 *
 * BOTH THEMES AND PHONE WIDTH, because neither is optional and both are in the reference pages.
 * `data-theme` is set before the first paint by the root layout's own inline script reading
 * `localStorage`, so the theme is seeded there rather than toggled after load — a toggle would
 * capture whatever the transition happened to be mid-way through.
 *
 * PLAIN PNG EVIDENCE, not `toHaveScreenshot()`. The same decision `four-state-screenshots.spec.ts`
 * made and for the same reason: this is proof of existence for a human reviewer, not a pixel-diff
 * test, and a pixel baseline on a bilingual RTL app fails noisily on cross-platform font rendering.
 *
 * Saved under `design-pass-captures/<screen>/<theme>-<width>.png` at the repo root — NOT under
 * `test-results/`, which Playwright CLEARS at the start of every run. Gitignored all the same:
 * these are evidence to look at, not an artefact to carry in the tree.
 * `docs/design-pass-register.md` links to the folder.
 */

const ME_BASE = {
  id: "user-1",
  email: "officer@ibms.test",
  fullName: "ھدى الشوابكة",
  languagePreference: "AR" as const,
  mfaEnabled: true,
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
  organizationName: { en: "GO Global", ar: "جو جلوبال" },
};

type Theme = "light" | "dark";
type Width = "desktop" | "phone";

const SIZES: Record<Width, { width: number; height: number }> = {
  desktop: { width: 1360, height: 1000 },
  phone: { width: 390, height: 900 },
};

async function mockAuth(page: Page, roles: string[]) {
  await page.route("**/auth/refresh", (route) =>
    route.fulfill({ status: 200, json: { accessToken: "fake-access-token" } }),
  );
  await page.route("**/auth/me", (route) =>
    route.fulfill({
      status: 200,
      json: { ...ME_BASE, roles, permissions: permissionsForRoles(roles) },
    }),
  );
}

/** Seeds the theme BEFORE first paint, the way the root layout's own script reads it. */
async function seedTheme(page: Page, theme: Theme) {
  await page.addInitScript(
    (value) => window.localStorage.setItem("ibms.theme", value),
    theme,
  );
}

/** A capture may not be taller than this. A screen whose content runs past it is a finding in
 *  itself, and a 40,000px PNG is not a thing anybody reviews. */
const MAX_CAPTURE_HEIGHT = 12_000;

async function capture(page: Page, screen: string, theme: Theme, width: Width) {
  /*
   * THE VIEWPORT IS GROWN TO THE CONTENT COLUMN BEFORE THE SHOT, AND THAT IS NOT COSMETIC.
   *
   * `fullPage: true` captures the DOCUMENT'S scrollable extent. The shell is `100dvh` with
   * `overflow: hidden` now, so on a desktop the document is exactly one viewport and `fullPage`
   * silently became a viewport shot — every desktop capture in this set stopped showing anything
   * below the fold, with nothing failing and the files still being written. The phone keeps the
   * page scroller (the 64rem block in `globals.css`), so half the set was unaffected, which is
   * why a glance at a phone capture would have said everything was fine.
   *
   * Growing the viewport rather than taking an ELEMENT screenshot of `[data-app-content]`: the
   * rail and the top bar are a third of what is being reviewed, and an element shot drops them.
   */
  const needed = await page.evaluate(() => {
    const col = document.querySelector("[data-app-content]");
    if (!col) return 0; // the sign-in screen has no shell
    return col.scrollHeight - col.clientHeight;
  });
  if (needed > 0) {
    const size = page.viewportSize();
    if (size) {
      await page.setViewportSize({
        width: size.width,
        height: Math.min(size.height + needed, MAX_CAPTURE_HEIGHT),
      });
    }
  }

  await page.screenshot({
    // NOT `test-results/` — Playwright CLEARS that directory at the start of every run, so
    // captures written there survive only until the next `npx playwright test`. These are
    // the owner's review of 113 screens; a file a later command silently deletes cannot be
    // that, and an empty folder looks exactly like a run that was never taken.
    path: `../../design-pass-captures/${screen}/${theme}-${width}.png`,
    fullPage: true,
  });
}

/**
 * One screen, four captures. `prepare` installs that screen's own mocks and `settle` is the one
 * positive signal that proves the page rendered — never a bare timeout, because a capture taken
 * before hydration is a picture of a skeleton and is indistinguishable from a picture of a
 * screen that failed to mount.
 */
function screenshots(
  name: string,
  path: string,
  roles: string[],
  prepare: (page: Page) => Promise<void>,
  settle: (page: Page) => Promise<void>,
) {
  // A ROLE NAME THAT DOES NOT EXIST YIELDS NO PERMISSIONS, SILENTLY - and a capture has no
  // expected value, so the picture shows a reader holding nothing and looks like the product.
  // `FINANCE_OFFICER` was passed on TWO screens for a batch; the seeded name is
  // `FINANCE_COLLECTIONS_OFFICER`, and the nav in both captures was two links long. Refusing by
  // name is the only thing that could have caught it - the same property the api e2e helper
  // already asserts one layer down, where a mistyped CODE must grant nothing.
  for (const role of roles) {
    if (!ROLE_PERMISSIONS[role]) {
      throw new Error(
        `design-pass screenshots: "${role}" is not a seeded role, so this capture would show a ` +
          `reader holding NOTHING. Known: ${Object.keys(ROLE_PERMISSIONS).join(", ")}`,
      );
    }
  }

  for (const theme of ["light", "dark"] as Theme[]) {
    for (const width of ["desktop", "phone"] as Width[]) {
      test(`${name} — ${theme}, ${width}`, async ({ page }) => {
        await page.setViewportSize(SIZES[width]);
        await seedTheme(page, theme);
        await mockAuth(page, roles);
        await prepare(page);
        await page.goto(path);
        await settle(page);
        await capture(page, name, theme, width);
      });
    }
  }
}

/* ------------------------------------------------------------------ the sign-in screen */

test.describe("design pass — screenshots", () => {
  for (const theme of ["light", "dark"] as Theme[]) {
    for (const width of ["desktop", "phone"] as Width[]) {
      test(`login — ${theme}, ${width}`, async ({ page }) => {
        await page.setViewportSize(SIZES[width]);
        await seedTheme(page, theme);
        await page.goto("/login");
        // The mark's own arrival ends at 1.84s (the last delay plus its duration), so the capture
        // waits past it: a screenshot taken mid-draw shows half a logo and says nothing about
        // whether the final state is right. The ambient pulse keeps running, which is the point.
        await page.getByRole("button", { name: /دخول|Sign in/ }).waitFor();
        await page.waitForTimeout(2200);
        await capture(page, "login", theme, width);
      });
    }
  }

  /* ------------------------------------------------------------------ /dashboards/claims */

  /*
   * THE FIGURES SHAPE. Three tiles, the ageing as one distribution, and three breakdown tables in
   * one card — the figures are byte-for-byte the ones the api sends, which is §7's limit.
   */
  const CLAIMS_SUMMARY = {
    generatedAt: "2026-09-07T00:00:00.000Z",
    asOf: "2026-09-07T00:00:00.000Z",
    openClaimsCount: 14,
    closedClaimsCount: 52,
    outstandingClaimsValueJod: "37500.000",
    ageing: {
      d0_30: { count: 6, valueJod: "12000.000" },
      d31_60: { count: 4, valueJod: "9500.000" },
      d61_90: { count: 2, valueJod: "8000.000" },
      d90_plus: { count: 2, valueJod: "8000.000" },
    },
    lossRatioByClient: [
      { key: "cus-1", label: "شركة الأمل للتجارة", periodClaims: "20000.000", periodPremium: "40000.000", ratio: "0.5000", ratioCapped: false, claimCount: 2, policyCount: 1 },
      { key: "cus-2", label: "مؤسسة النور", periodClaims: "6000.000", periodPremium: "30000.000", ratio: "0.2000", ratioCapped: false, claimCount: 1, policyCount: 2 },
    ],
    lossRatioByLine: [
      { key: "motor", label: "مركبات", periodClaims: "20000.000", periodPremium: "40000.000", ratio: "0.5000", ratioCapped: false, claimCount: 2, policyCount: 1 },
    ],
    lossRatioByInsurer: [
      { key: "ins-1", label: "الشركة الوطنية للتأمين", periodClaims: "20000.000", periodPremium: "40000.000", ratio: "0.5000", ratioCapped: false, claimCount: 2, policyCount: 1 },
    ],
  };

  screenshots(
    "dashboards-claims",
    "/dashboards/claims",
    ["BRANCH_DEPARTMENT_MANAGER"],
    async (page) => {
      await page.route("http://localhost:4000/dashboards/claims**", (route) =>
        route.fulfill({ status: 200, json: CLAIMS_SUMMARY }),
      );
    },
    async (page) => {
      // THE RING'S CAPTION, which is what this capture is now for. The anchor was `52` — the
      // closed-claims TILE's value — and owner answer 4 moved open-and-closed into a `Ring`, so
      // that text no longer exists on the screen. The caption is the stronger anchor anyway: it
      // is the half of the component that cannot be rendered without the denominator, which is
      // the whole reason `caption` is a required prop.
      //
      // `66` is the denominator and appears nowhere else on this screen. The fixture's own
      // 14 open / 52 closed makes it 14 of 66 — the owner's example verbatim — so the capture is
      // a picture of her own sentence.
      //
      // WESTERN DIGITS, even in Arabic: `AR_LOCALE` is `'ar'` rather than `'ar-JO'` precisely so
      // every figure in the product reads in Western numerals, which `format.ts` records. Waiting
      // for the Arabic-Indic form here timed out once and confirmed that decision is live.
      await page
        .locator('[data-testid="claims-open-ring"]')
        .getByText("66", { exact: false })
        .first()
        .waitFor();
    },
  );

  /* ------------------------------------------------------------------ /client-accounting */

  /*
   * THE MONEY SHAPE, and the screen whose COLUMN HEADERS changed language. Four of the five
   * ageing buckets converted in one batch and the fifth was left in English, because the nearest
   * shipping string covered DAY ZERO — which on a receivables report is the `current` column one
   * place to the left, so pointing at it would have been a false label rather than an English one.
   *
   * ALL FIVE READ IN ARABIC NOW (owner answer 1, `caAgeing1To30`), and her word turned out to be
   * byte-identical to `frAgeing1To30`, which had been on `/financial-report` the whole time. The
   * capture is the evidence.
   */
  const AGEING = {
    asOf: "2026-09-03T00:00:00.000Z",
    currency: "JOD",
    rows: [
      {
        customerId: "acme",
        customerLegalName: "شركة الأمل للتجارة",
        currency: "JOD",
        current: "0.000",
        d1_30: "0.000",
        d31_60: "0.000",
        d61_90: "0.000",
        d90_plus: "115350.000",
        outstandingTotal: "115350.000",
        invoiceCount: 1,
        oldestDueDate: "2026-05-01T00:00:00.000Z",
        oldestDaysOverdue: 125,
      },
      {
        customerId: "noor",
        customerLegalName: "مؤسسة النور",
        currency: "JOD",
        current: "4000.000",
        d1_30: "2000.000",
        d31_60: "0.000",
        d61_90: "0.000",
        d90_plus: "0.000",
        outstandingTotal: "6000.000",
        invoiceCount: 2,
        oldestDueDate: "2026-08-20T00:00:00.000Z",
        oldestDaysOverdue: 14,
      },
    ],
    totals: {
      current: "4000.000",
      d1_30: "2000.000",
      d31_60: "0.000",
      d61_90: "0.000",
      d90_plus: "115350.000",
      outstandingTotal: "121350.000",
      invoiceCount: 3,
      customerCount: 2,
    },
  };

  screenshots(
    "client-accounting",
    "/client-accounting",
    ["FINANCE_COLLECTIONS_OFFICER"],
    async (page) => {
      await page.route("http://localhost:4000/client-accounting/ageing**", (route) =>
        route.fulfill({ status: 200, json: AGEING }),
      );
    },
    async (page) => {
      await page.getByText("مؤسسة النور").first().waitFor();
    },
  );

  /* ------------------------------------------------------------------ /customers/[id] */

  /*
   * THE RECORD SHAPE. Copied from `customers.spec.ts` rather than approximated — the two
   * screening discriminators, the masked contact fields and the DRAFT KYC record are all the
   * states this screen exists to show at once.
   */
  const CUSTOMER = {
    id: "cust-1",
    prospectId: null,
    customerType: "INDIVIDUAL",
    legalName: "أحمد الفلاني",
    givenName: "أحمد",
    fatherName: null,
    grandfatherName: null,
    familyName: "الفلاني",
    dateOfBirth: "1988-02-29",
    nationality: "JO",
    registrationNumber: null,
    taxRegistrationNumber: null,
    registeredAddress: null,
    natureOfBusiness: null,
    languagePreference: "AR",
    status: "PENDING_KYC",
    classification: "CONFIDENTIAL",
    ownerUserId: "user-1",
    createdAt: "2026-08-26T00:00:00.000Z",
    updatedAt: "2026-08-26T00:00:00.000Z",
    nationalId: "******2345",
    contactPhone: "***-7890",
    contactEmail: "***@example.test",
  };

  const KYC_RECORD = {
    id: "kyc-1",
    customerId: "cust-1",
    status: "DRAFT",
    isEdd: false,
    submittedAt: null,
    createdByUserId: "user-1",
    approvedByUserId: null,
    combinedDutyAct: null,
    approvedAt: null,
    nextReviewDueAt: null,
    createdAt: "2026-08-26T00:00:00.000Z",
    updatedAt: "2026-08-26T00:00:00.000Z",
  };

  screenshots(
    "customer-record",
    "/customers/cust-1",
    ["SALES_RELATIONSHIP_OFFICER"],
    async (page) => {
      await page.route("http://localhost:4000/customers/cust-1", (route) =>
        route.fulfill({ status: 200, json: CUSTOMER }),
      );
      await page.route("http://localhost:4000/customers/cust-1/ubos", (route) =>
        route.fulfill({ status: 200, json: [] }),
      );
      await page.route("http://localhost:4000/customers/cust-1/documents", (route) =>
        route.fulfill({ status: 200, json: [] }),
      );
      await page.route("http://localhost:4000/kyc/customers/cust-1**", (route) =>
        route.fulfill({ status: 200, json: KYC_RECORD }),
      );
      // Anything else this record page reads answers EMPTY rather than hanging: a capture of a
      // screen still waiting on a request is a capture of a skeleton.
      await page.route("http://localhost:4000/customers/cust-1/**", (route) =>
        route.fulfill({ status: 200, json: [] }),
      );
    },
    async (page) => {
      await page.getByText("أحمد الفلاني").first().waitFor();
    },
  );

  /* ------------------------------------------------------------------ /screening-health */

  /*
   * THE SMALL-FACTS SHAPE. Ten stacked panels of label/value rows, no tables and no tiles, where
   * the thing that matters most is whether any panel is saying something is wrong. The fixture is
   * `screening-health.spec.ts`'s own, with a threshold problem and an unresolved screening left in
   * so the capture shows both an ordinary panel and an alarmed one.
   */
  const SCREENING_HEALTH = {
    provider: "built_in",
    providerName: "Built-in watchlist cache (OFAC SDN + UN Consolidated)",
    status: "HEALTHY",
    /*
     * THE PRODUCER'S OWN STRING, not a shortened one. This read `Sanctions cache refreshed
     * 2h ago.` and dropped the clause the built-in adapter actually sends — *Covers SANCTIONS
     * only … no PEP source is configured* — so the capture showed a shorter and less alarming
     * health line than the product does, on a compliance screen. Fourth fixture defect in this
     * file; found by checking it against the producer, which is the question that found the
     * nine invented notes one field down.
     *
     * IT IS ALSO STILL ENGLISH, deliberately: `ProviderHealth.detail` is the api display-string
     * class this batch counted and did not close, and the capture should show that rather than
     * hide it.
     */
    detail:
      "Sanctions cache refreshed 2h ago. Covers SANCTIONS only (OFAC SDN + UN Consolidated) — no PEP source is configured.",
    datasetVersion: "local-2026-09-10T00:00:00.000Z",
    datasetUpdatedAt: "2026-09-10T00:00:00.000Z",
    checkedAt: "2026-09-10T12:00:00.000Z",
    thresholds: { high: 0.9, review: 0.7, low: 0.5 },
    missing: [],
    thresholdProblems: [],
    sendIdentifiers: false,
    state: "HEALTHY",
    authenticationValid: null,
    /*
     * ALL NINE, because the product renders all nine — every provider adapter reports the whole
     * `ProviderCapability` union. The two-row version of this fixture is what the owner walked,
     * and it is why her note reads "a THIRD capability": a capture with fewer rows than the screen
     * has is a believable picture of a product that does not exist. `operational` and `note` are
     * carried too; without them the table showed a dash and an empty cell in every row.
     */
    capabilities: [
      /*
       * THE NOTES ARE KEYS NOW, AND THE NINE THAT WERE HERE WERE ALL INVENTED. Six of them --
       * `Local watchlist.`, `Recurring sweep.`, `Four-hourly re-screen.`, `No callback endpoint.`,
       * `No PEP source is configured.` and a mis-cased OFAC line -- are sentences that appear
       * NOWHERE in the product. Third instance of this class in this file on this screen: two
       * capability rows where the product renders nine, three outcome tokens that are not members
       * of the enum, and nine notes the api never sends.
       *
       * These are what `built-in-watchlist.provider.ts` actually builds, in its order, and a wrong
       * key is now a compile error rather than a believable picture of a product that does not
       * exist.
       */
      { capability: "SANCTIONS", supported: true, configured: true, operational: true, note: { key: "BUILT_IN_SANCTIONS_SYNCED", kind: "DESCRIPTION" } },
      { capability: "PEP", supported: false, configured: false, operational: false, note: { key: "BUILT_IN_NO_PEP_DATA", kind: "CAUTION" } },
      { capability: "WATCHLIST", supported: false, configured: false, operational: false, note: { key: "BUILT_IN_SANCTIONS_ONLY", kind: "DESCRIPTION" } },
      { capability: "ADVERSE_MEDIA", supported: false, configured: false, operational: false, note: { key: "BUILT_IN_ADVERSE_MEDIA_UNAVAILABLE", kind: "DESCRIPTION" } },
      { capability: "INDIVIDUAL", supported: true, configured: true, operational: true, note: { key: "BUILT_IN_INDIVIDUAL_NAMES", kind: "DESCRIPTION" } },
      { capability: "ENTITY", supported: true, configured: true, operational: true, note: { key: "BUILT_IN_ENTITY_LEGAL_NAMES", kind: "DESCRIPTION" } },
      { capability: "BATCH", supported: true, configured: true, operational: true, note: { key: "BUILT_IN_BATCH_LOCAL", kind: "DESCRIPTION" } },
      { capability: "ONGOING_MONITORING", supported: true, configured: true, operational: true, note: { key: "BUILT_IN_MONITORING_SCHEDULE", kind: "DESCRIPTION" } },
      { capability: "WEBHOOKS", supported: false, configured: false, operational: false, note: { key: "BUILT_IN_WEBHOOKS_NOT_APPLICABLE", kind: "DESCRIPTION" } },
    ],
  };

  const SCREENING_OVERVIEW = {
    windowDays: 30,
    since: "2026-08-11T00:00:00.000Z",
    attempts: {
      total: 412,
      /*
       * THE REAL MEMBERS. This read `{ CLEAR: 388, POTENTIAL_MATCH: 21, ERROR: 3 }` — and `CLEAR`
       * and `ERROR` are not members of `ScreeningAttemptOutcome` at all. The owner read those
       * three token names off the picture this fixture produced and wrote Arabic for two tokens
       * that cannot occur. A screenshot has no expected value, which is exactly what makes a wrong
       * one so quiet.
       */
      byOutcome: {
        NO_MATCH: 388,
        POTENTIAL_MATCH: 21,
        SCREENING_FAILED: 2,
        UNABLE_TO_SCREEN: 1,
      },
      byProvider: { built_in: 412 },
      unresolved: 3,
      unresolvedRate: 0.0073,
      recentUnresolved: [],
    },
    matchQueue: {
      pending: 4,
      pendingByAlgorithmVersion: { "2.0.0": 4 },
      currentAlgorithmVersion: "2.0.0",
    },
    caseWorkload: {},
    datasets: [],
    schedules: {
      rescreenBatch: { cron: "0 */4 * * *", nextRunAt: "2026-09-11T00:00:00.000Z" },
      listSync: {
        cron: "0 */12 * * *",
        nextRunAt: "2026-09-11T00:00:00.000Z",
        lastSuccessAt: "2026-09-10T00:00:00.000Z",
      },
    },
    holds: {
      activeHolds: 2,
      decidableFiles: 1,
      releasedInWindow: 5,
      policy: {},
      staleAfterDays: 7,
      configurationProblems: [],
    },
    listSync: [],
  };

  screenshots(
    "screening-health",
    "/screening-health",
    ["COMPLIANCE_OFFICER"],
    async (page) => {
      await page.route("**/screening/providers/health", (route) =>
        route.fulfill({ status: 200, json: SCREENING_HEALTH }),
      );
      await page.route("**/screening/overview*", (route) =>
        route.fulfill({ status: 200, json: SCREENING_OVERVIEW }),
      );
    },
    async (page) => {
      await page.getByTestId("ops-attempts").waitFor();
    },
  );

  /* ------------------------------------------------------------------ /incidents */

  const INCIDENTS = [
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
      notifiedRegulators: [],
      containmentActions: [
        {
          id: "act-1",
          description: "عزل خادم البريد عن الشبكة.",
          actionTakenByName: "عمر الرفاعي",
          takenAt: "2026-10-28T09:31:00.000Z",
        },
        {
          id: "act-2",
          description: "تعطيل الحساب المخترَق وإلغاء جلساته المفتوحة.",
          actionTakenByName: "عمر الرفاعي",
          takenAt: "2026-10-28T09:48:00.000Z",
        },
      ],
      ...NO_DISCOVERY_TIME,
    },
    {
      id: "incident-2",
      title: "فقدان حاسوب محمول يحتوي ملفات عملاء",
      description: "فُقد الجهاز خارج المكتب.",
      severity: "high",
      status: "IMPACT_ASSESSED",
      classification: "MATERIAL",
      isContainmentOverdue: false,
      reportedAt: "2026-10-26T14:02:00.000Z",
      impactAssessedAt: "2026-10-26T16:40:00.000Z",
      touchesPersonalData: true,
      dataCategoriesAffected: "أسماء · عناوين بريد · أرقام وثائق تأمين",
      subjectsAffectedEstimate: 41,
      seniorManagementCoSignUserId: null,
      seniorManagementNotifiedAt: null,
      affectedDataSubjectsNotifiedAt: null,
      classifiedByDpoUserId: "user-1",
      classificationCombinedDutyAct: null,
      notifiedRegulators: [],
      containmentActions: [],
      ...NO_DISCOVERY_TIME,
    },
    {
      id: "incident-3",
      title: "رسالة تصيّد وصلت لثلاثة موظفين",
      description: "رسالة تحمل رابطاً خارجياً.",
      severity: "medium",
      status: "CLOSED",
      classification: "NON_MATERIAL",
      isContainmentOverdue: false,
      reportedAt: "2026-10-19T11:27:00.000Z",
      impactAssessedAt: "2026-10-19T12:05:00.000Z",
      touchesPersonalData: false,
      dataCategoriesAffected: "لا شيء",
      subjectsAffectedEstimate: 0,
      seniorManagementCoSignUserId: "user-2",
      seniorManagementNotifiedAt: "2026-10-19T13:00:00.000Z",
      affectedDataSubjectsNotifiedAt: null,
      classifiedByDpoUserId: "user-1",
      classificationCombinedDutyAct: null,
      notifiedRegulators: [],
      containmentActions: [],
      ...NO_DISCOVERY_TIME,
    },
  ];

  screenshots(
    "incidents",
    "/incidents",
    ["DATA_PROTECTION_OFFICER"],
    async (page) => {
      /*
       * THE API ORIGIN IS NAMED, never `**\/incidents`. A bare glob also matches the PAGE path
       * `/incidents`, so Playwright intercepts the NAVIGATION and serves the mocked JSON as the
       * document — a screen of raw JSON with no heading and no error, which is indistinguishable
       * from a page that failed to mount. This repository has paid for that once already; the
       * sibling specs name the origin for the same reason.
       */
      await page.route("http://localhost:4000/incidents**", (route) =>
        route.fulfill({ status: 200, json: INCIDENTS }),
      );
    },
    async (page) => {
      await page
        .getByRole("cell", { name: "وصول غير مصرَّح به إلى صندوق بريد المكتب" })
        .waitFor();
    },
  );

  /* ------------------------------------------------------------- /operational-pi-risk */

  /*
   * 🔴 HER WALK SENTENCE 152 — «شوف شكل هاي الصفحة بس يعني بحياتك هاي شاشة تنشاف؟» — AND THE
   * SCREEN SHE ASKED THAT ABOUT WAS NOT IN THIS CAPTURE SET AT ALL.
   *
   * ⚠️ So there was no picture of it anywhere in the repository, and decision 199 makes the
   * picture the evidence. A question about whether a screen is fit to be seen cannot be answered
   * from its source.
   *
   * ⚠️ THE ROWS ARE THE SEEDER'S OWN, not thinner English ones. `seed-demo-part-c.ts` writes these
   * exact Arabic sentences to the owner's database, and a capture carrying «A phishing email
   * reached three staff mailboxes.» would be a picture of a screen she will never open — Latin
   * text sets its own line lengths and never wraps where Arabic does.
   */
  const PI_RISKS = [
    {
      id: "risk-1",
      riskType: "operational",
      description:
        "اعتماد إصدار الوثائق على موظّف واحد في فرع واحد، فغيابه يوقف الإصدار في ذلك الفرع.",
      mitigationAction:
        "تدريب موظّف ثانٍ على الإصدار في كل فرع، ومراجعة التغطية كل ربع سنة.",
      status: "open",
      loggedAt: "2026-09-01T09:00:00.000Z",
      closedAt: null,
      acceptance: "NONE",
      acceptedUntil: null,
      acceptedReason: null,
      acceptedByName: null,
    },
    {
      id: "risk-2",
      riskType: "cyber",
      description:
        "وصول بيانات العملاء من أجهزة شخصية خارج المكتب دون تشفير القرص.",
      mitigationAction: "إلزام تشفير القرص على كل جهاز يصل إلى بيانات العملاء.",
      /* ⚠️ `open`, because `RISK_REGISTER_STATUSES` is exactly `['open', 'closed']`. The first
         draft of this fixture invented a third value and the screen rendered the status cell
         BLANK — a defect I nearly reported as the product's, when the row could never exist. */
      status: "open",
      loggedAt: "2026-08-04T09:00:00.000Z",
      closedAt: null,
      acceptance: "NONE",
      acceptedUntil: null,
      acceptedReason: null,
      acceptedByName: null,
    },
    {
      id: "risk-3",
      riskType: "compliance",
      description:
        "تأخّر تجديد وثيقة المسؤولية المهنية للمكتب عن موعد الاستحقاق.",
      mitigationAction: null,
      status: "closed",
      loggedAt: "2026-07-02T09:00:00.000Z",
      closedAt: "2026-09-20T09:00:00.000Z",
      acceptance: "NONE",
      acceptedUntil: null,
      acceptedReason: null,
      acceptedByName: null,
    },
  ];

  const PI_POLICIES = [
    {
      id: "pi-1",
      insurerName: "شركة الأردن للتأمين",
      coverageLimit: "1000000.000",
      expiresAt: "2027-03-01T00:00:00.000Z",
      claimsHistorySummary: "لا مطالبات مسجّلة على الوثيقة حتى تاريخه.",
      isCurrentlyLapsed: false,
      isCurrent: true,
    },
  ];

  const PI_EVENTS = [
    {
      id: "event-1",
      piPolicyId: "pi-1",
      sourcePolicyCheckingId: "check-1",
      description:
        "مبلغ التأمين المطلوب لا يطابق المبلغ المرسل إلى شركة التأمين.",
      mitigationAction: null,
      loggedAt: "2026-09-01T09:00:00.000Z",
      isAutoLogged: true,
    },
  ];

  screenshots(
    "operational-pi-risk",
    "/operational-pi-risk",
    ["COMPLIANCE_OFFICER"],
    async (page) => {
      /* The api origin is named on all three, for the reason the `/incidents` entry states. */
      await page.route("http://localhost:4000/risk-register**", (route) =>
        route.fulfill({ status: 200, json: PI_RISKS }),
      );
      await page.route("http://localhost:4000/pi-policy**", (route) =>
        route.fulfill({ status: 200, json: PI_POLICIES }),
      );
      await page.route("http://localhost:4000/pi-risk-events**", (route) =>
        route.fulfill({ status: 200, json: PI_EVENTS }),
      );
    },
    async (page) => {
      await page
        .getByText("اعتماد إصدار الوثائق على موظّف واحد", { exact: false })
        .first()
        .waitFor();
    },
  );

  /* --------------------------------------------------- /data-sharing-approvals · /privacy-notices */

  /*
   * 🔴 HER WALK SENTENCES 53, 54 AND 132 — «مشاركة البيانات و الاشعارات بدهم بيانات عشان نشوف شكلهم
   * مش يضلوا فاضيين هيك و بدهم تصميم جديد و تكون المسافات موحدة ع مستوى واحد مش اشي طالع و اشي
   * نازل».
   *
   * ⚠️ THE DATA HALF IS ALREADY TRUE AND WAS MEASURED BEFORE ANYTHING WAS DRAWN: on her own
   * database, 2026-12-16, `dataSharingApproval` reads 3 and 3 and `privacyNotice` 7 and 7 across
   * BOTH demo offices. So neither screen is empty, and ⛔ nothing was seeded for them. What was
   * missing is a PICTURE: she asks for even spacing, and spacing is not a thing source can report.
   *
   * ⚠️ THE ROWS ARE THE STATES A READER MUST TELL APART — pending, approved and declined for the
   * one, published and awaiting legal review for the other. A single row of one state shows
   * nothing about whether the rows line up.
   */
  const SHARES = [
    {
      id: "dsa-1",
      vendorId: null,
      description: "مستندات مطالبة تُشارَك مع خبير معاينة خارجي لمرّة واحدة.",
      classification: "CONFIDENTIAL",
      channel: "ENCRYPTED_EMAIL",
      isRegulatoryChannel: false,
      noSecureChannelReason: null,
      regulatorVerifiedHow: null,
      recipient: "مكتب الخبراء (تجريبي)",
      note: null,
      waitsForInformation: false,
      requestedByMe: false,
      requestedByName: "رنا الحداد",
      decidedByName: null,
      serialYear: 2026,
      serialNumber: 4,
      requestedByUserId: "user-2",
      approvedByUserId: null,
      combinedDutyAct: null,
      slaDueAt: "2026-09-10T00:00:00.000Z",
      decidedAt: null,
      createdAt: "2026-09-07T00:00:00.000Z",
      isApproved: false,
      isDeclined: false,
      isPending: true,
    },
    {
      id: "dsa-2",
      vendorId: null,
      description: "كشف أقساط يُرسَل إلى شركة التأمين عبر القناة الرقابيّة.",
      classification: "INTERNAL",
      /* ⚠️ `CBJ_REGULATORY_PORTAL` — the enum's own member. A first draft wrote
         `REGULATOR_PORTAL`, which does not exist, and the channel cell rendered BLANK: a fixture
         value the api could never return, nearly reported as a product defect. */
      channel: "CBJ_REGULATORY_PORTAL",
      isRegulatoryChannel: true,
      noSecureChannelReason: null,
      regulatorVerifiedHow: null,
      recipient: "مكتب الخبراء (تجريبي)",
      note: null,
      waitsForInformation: false,
      requestedByMe: false,
      requestedByName: "رنا الحداد",
      decidedByName: null,
      serialYear: 2026,
      serialNumber: 4,
      requestedByUserId: "user-2",
      approvedByUserId: "user-1",
      combinedDutyAct: null,
      slaDueAt: "2026-09-12T00:00:00.000Z",
      decidedAt: "2026-09-09T00:00:00.000Z",
      createdAt: "2026-09-06T00:00:00.000Z",
      isApproved: true,
      isDeclined: false,
      isPending: false,
    },
    {
      id: "dsa-3",
      vendorId: null,
      description: "طلب مشاركة بيانات عملاء لغرض تسويقي، وقد رُفِض.",
      classification: "HIGHLY_CONFIDENTIAL",
      channel: "ENCRYPTED_EMAIL",
      isRegulatoryChannel: false,
      noSecureChannelReason: null,
      regulatorVerifiedHow: null,
      recipient: "مكتب الخبراء (تجريبي)",
      note: null,
      waitsForInformation: false,
      requestedByMe: false,
      requestedByName: "رنا الحداد",
      decidedByName: null,
      serialYear: 2026,
      serialNumber: 4,
      requestedByUserId: "user-2",
      approvedByUserId: "user-1",
      combinedDutyAct: null,
      slaDueAt: "2026-09-14T00:00:00.000Z",
      decidedAt: "2026-09-11T00:00:00.000Z",
      createdAt: "2026-09-05T00:00:00.000Z",
      isApproved: false,
      isDeclined: true,
      isPending: false,
    },
  ];

  screenshots(
    "data-sharing-approvals",
    "/data-sharing-approvals",
    ["DATA_PROTECTION_OFFICER"],
    async (page) => {
      await page.route(
        "http://localhost:4000/data-sharing-approvals**",
        (route) => route.fulfill({ status: 200, json: SHARES }),
      );
      await page.route(
        "http://localhost:4000/data-sharing-approvals/channels",
        (route) =>
          route.fulfill({
            status: 200,
            json: { approved: 1, secure: 1, topGradeByPlainMail: 0 },
          }),
      );
    },
    async (page) => {
      await page
        .getByText("مستندات مطالبة تُشارَك مع خبير معاينة", { exact: false })
        .first()
        .waitFor();
    },
  );

  const PRIVACY_NOTICES = [
    {
      id: "pn-1",
      touchpoint: "onboarding_kyc",
      versionNumber: 2,
      textAr: "نصّ تجريبي — يشرح هذا الإشعار البياناتِ التي يجمعها المكتب عند تهيئة العميل.",
      textEn: "Sample text — what the office collects at customer onboarding.",
      legallyReviewedAt: "2026-09-02T00:00:00.000Z",
      missingContents: [],
      publishedAt: "2026-09-07T00:00:00.000Z",
    },
    {
      id: "pn-2",
      /* ⚠️ `claims` — the member `PRIVACY_NOTICE_TOUCHPOINTS` actually declares. A first draft
         wrote `claim_notification`, which does not exist, and the touchpoint cell rendered BLANK.
         THIRD invented enum value in one sitting (`mitigated`, `REGULATOR_PORTAL`, this one), each
         producing an empty cell that looked exactly like a product defect. ⟶ Read the enum. */
      touchpoint: "claims",
      versionNumber: 1,
      textAr: "نصّ تجريبي — يشرح هذا الإشعار معالجةَ البيانات عند الإبلاغ عن مطالبة.",
      textEn: "Sample text — processing at claim notification.",
      legallyReviewedAt: null,
      missingContents: [],
      publishedAt: "2026-09-08T00:00:00.000Z",
    },
  ];

  screenshots(
    "privacy-notices",
    "/privacy-notices",
    ["DATA_PROTECTION_OFFICER"],
    async (page) => {
      await page.route("http://localhost:4000/privacy-notices**", (route) =>
        route.fulfill({ status: 200, json: PRIVACY_NOTICES }),
      );
    },
    async (page) => {
      /* ⚠️ The row's NAME is the touchpoint through `ENUM_LABEL`, not the notice text — a first
         settle locator waited on the Arabic body and timed out over a perfectly correct screen. */
      await page.getByText("التهيئة واعرف عميلك", { exact: false }).first().waitFor();
    },
  );

  /* ------------------------------------------------------------------ /payment-channels */

  const CHANNELS = [
    {
      id: "pc-1",
      ownerType: "customer",
      ownerName: "شركة اليرموك للتأمين",
      channelType: "bank_transfer",
      label: "الحساب الرئيسي",
      bankName: "البنك العربي",
      accountLast4: "4321",
      isActive: true,
    },
    {
      id: "pc-2",
      ownerType: "insurer",
      ownerName: "شركة الأردن للتأمين",
      channelType: "cheque",
      label: "شيكات التحويل",
      bankName: null,
      accountLast4: null,
      isActive: true,
    },
    {
      id: "pc-3",
      ownerType: "customer",
      ownerName: null,
      channelType: "cash",
      label: "صندوق المكتب",
      bankName: null,
      accountLast4: null,
      isActive: false,
    },
  ];

  /* ------------------------------------------------------------------ /internal-controls */

  const AUDIT = {
    generatedAt: "2026-10-28T22:15:00.000Z",
    pairsScanned: 16,
    totalRowsChecked: 4182,
    violations: [],
    byPair: [
      {
        entityType: "KYCRecord",
        pairLabel: "capturedBy / approvedBy",
        rowsChecked: 912,
        violationCount: 0,
        dbCheckConstraint: "KYCRecord_maker_checker_distinct",
        dormant: false,
        truncated: false,
      },
      {
        entityType: "Refund",
        pairLabel: "raisedBy / approvedBy",
        rowsChecked: 38,
        violationCount: 0,
        dbCheckConstraint: "Refund_maker_checker_distinct",
        dormant: false,
        truncated: false,
      },
      {
        entityType: "DisposalBatch",
        pairLabel: "nominatedBy / dpoApprovedBy",
        rowsChecked: 0,
        violationCount: 0,
        dbCheckConstraint: "DisposalBatch_maker_checker_distinct",
        dormant: true,
        truncated: false,
      },
    ],
  };

  /*
   * THE SHAPE IS COPIED FROM `CombinedDutyReport`, NOT PARAPHRASED — and the first version was
   * paraphrased and silently rendered nothing, because it was missing `entityId`, `actorUserId`,
   * `accessSelfReviewCount` and `totalCount`. `/internal-controls/combined-duty-acts` is mocked by
   * NO other Playwright spec, so there was no working fixture to copy and no assertion covering
   * the declared-acts half at all. That is its own small finding: the section the whole COMBINED
   * mode rests on has never been exercised in a browser.
   */
  const DECLARED = {
    office: {
      mode: "COMBINED",
      declaredAt: "2026-09-02T08:00:00.000Z",
      declaredByUserId: "user-1",
      declaredByName: "هدى الشوابكة",
    },
    accessSelfReviewCount: 1,
    totalCount: 2,
    truncated: false,
    rows: [
      {
        id: "act-1",
        actorUserId: "user-1",
        entityId: "ari-9",
        at: "2026-10-21T10:12:00.000Z",
        actorName: "هدى الشوابكة",
        // OWNER DECISION 242 — this fixture had typed an Arabic word where the api sends the
        // entity's member name, and an Arabic name where it sends a machine name, so the picture
        // could not show that the row printed both raw. It mirrors the wire now.
        entity: "AccessRecertificationItem",
        pair: "AccessRecertificationItem_maker_checker_distinct",
        pairLabel: "subjectUserId / reviewerUserId",
        roles: ["DATA_PROTECTION_OFFICER"],
        roleNames: [
          {
            name: "DATA_PROTECTION_OFFICER",
            nameAr: "مسؤول حماية البيانات",
            nameEn: "Data Protection Officer",
          },
        ],
        reason: "المكتب شخص واحد، ولا يوجد زميل آخر يراجع صلاحياتي.",
        hatAmbiguous: false,
        accessSelfReview: true,
      },
      {
        id: "act-2",
        actorUserId: "user-2",
        entityId: "ref-4",
        at: "2026-10-18T14:40:00.000Z",
        actorName: "عمر الرفاعي",
        entity: "Refund",
        pair: "Refund_maker_checker_distinct",
        pairLabel: "raisedByUserId / approvedByUserId",
        roles: ["FINANCE_COLLECTIONS_OFFICER", "BRANCH_DEPARTMENT_MANAGER"],
        roleNames: [
          {
            name: "FINANCE_COLLECTIONS_OFFICER",
            nameAr: "موظف المالية والتحصيل",
            nameEn: "Finance & Collections Officer",
          },
          {
            name: "BRANCH_DEPARTMENT_MANAGER",
            nameAr: "مدير فرع المكتب أو القسم",
            nameEn: "Branch / Department Manager",
          },
        ],
        reason: "اعتمدتُ الاسترداد الذي رفعتُه بنفسي بعد مغادرة المدير.",
        hatAmbiguous: true,
        accessSelfReview: false,
      },
    ],
  };

  screenshots(
    "internal-controls",
    "/internal-controls",
    ["COMPLIANCE_OFFICER"],
    async (page) => {
      await page.route("http://localhost:4000/internal-controls/self-approval-audit**", (route) =>
        route.fulfill({ status: 200, json: AUDIT }),
      );
      await page.route("http://localhost:4000/internal-controls/combined-duty-acts**", (route) =>
        route.fulfill({ status: 200, json: DECLARED }),
      );
    },
    async (page) => {
      /*
       * ⚠️ THE DECLARED REGISTER IS THE SECOND TAB SINCE MESSAGE 71 ITEM 5, so it is opened before
       * this photograph. `/internal-controls` was three tabs and is two: the violations list and
       * the by-pair breakdown were the same subject split in half and are ONE register of controls
       * now, which is what a reader lands on.
       *
       * ⛔ AND THE SHOT IS STILL OF THE DECLARED ACTS rather than re-pointed at the controls: this
       * case's own comment records that `/internal-controls/combined-duty-acts` is mocked by no
       * other spec, so this is the only place the COMBINED-mode register is exercised in a
       * browser at all. Photographing the other pane instead would quietly drop that.
       *
       * ⚠️ Keyed on `data-tab`, which is language-free.
       */
      await page.locator('[data-tab="declared"]').click();
      await page.getByTestId("declared-row-access").waitFor();
    },
  );

  screenshots(
    "payment-channels",
    "/payment-channels",
    ["FINANCE_COLLECTIONS_OFFICER"],
    async (page) => {
      await page.route("http://localhost:4000/payment-channels**", (route) =>
        route.fulfill({ status: 200, json: CHANNELS }),
      );
    },
    async (page) => {
      await page.getByRole("cell", { name: "الحساب الرئيسي" }).waitFor();
    },
  );
});
