import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { permissionsForRoles } from "./fixtures/role-permissions";
import { expectNone } from "./support/anchored";

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════════
 * 🔴 THE TWO LEGAL-VALUE SCREENS — OWNER DECISIONS 135 and 138, words from decision 173.
 *
 * `/provider-legal-values` is the figures Instructions No. 9 STATES, entered once for every office
 * by the platform operator. `/office-legal-values` is the three it DEFERS to a Central Bank
 * decision nobody has issued, which each office supplies for itself. Decision 123 splits the table
 * by CODE and these are its two halves.
 *
 * ## 🔴 EVERY ROUTE NAMES THE api ORIGIN, AND ONE HANDLER BRANCHES
 *
 * Message 65 §5's scar, re-read before writing this file: a bare `**` glob before a path matches
 * the api call at port 4000 AND THE PAGE NAVIGATION at port 3000, so Playwright serves JSON as the
 * DOCUMENT — `getByText` then passes against a JSON body while every frame locator fails, which
 * reads exactly like a screen that did not render. And a glob-PREFIXED path swallows its own
 * sub-routes, so `/legal-values**` would answer `/legal-values/instrument` with the office list.
 *
 * ⟶ So the handler is origin-scoped and branches on the EXACT path, in longest-first order. That
 *   removes registration-order ambiguity entirely rather than relying on which handler Playwright
 *   prefers (it prefers the LAST registered, which message 66 §37 paid for).
 *
 * ## ⚠️ AND THE ANCHOR IS A HEADING, NEVER A FIGURE
 *
 * `getByRole('heading')` cannot pass against a JSON body, which is the tell §5 reported having
 * missed: the customer's NAME really was on screen, because the screen WAS the JSON.
 *
 * ## 🔴 TWO THINGS THIS FILE'S FIRST VERSION GOT WRONG, BOTH MEASURED RATHER THAN GUESSED
 *
 * **1 — A FIGURE RENDERS IN WESTERN DIGITS WITH GROUPING, EVEN IN ARABIC.** The first version
 * asserted «٢٠٠٠» and found nothing. Measured: `AR_LOCALE` is `'ar'` and
 * `(2000).toLocaleString('ar')` is `'2,000'` — which is decision 146 ruling 1-أ («الأرقام:
 * غربيّةٌ كلُّها») working exactly as ruled, and `format.ts`'s own note says a full region tag
 * would switch every numeral in the app to Eastern Arabic-Indic and is deliberately not used.
 * ⟶ The SCREEN was right and the TEST was wrong. ⛔ Nothing on the screen was changed to suit it.
 *
 * **2 — A `required` `Field` CANNOT BE MATCHED WITH `{ exact: true }`.** `Field` renders the `*`
 * as a `<span aria-hidden="true">` INSIDE its `<label>`, so the text Playwright matches is
 * «القيمة*» and an exact query finds nothing — while the same query without `exact` succeeds,
 * which is why two fills passed and the third timed out in the same panel.
 * ⟶ So the queries here are substring queries, and uniqueness comes from the PANEL SCOPE instead:
 *   every label in a panel is distinct, and the panel locator is what keeps them from colliding
 *   with the table's «الرقم» / «المادة» / «الصفحة» headings. ⛔ The shipped labels were NOT
 *   renamed to suit a locator, and the component was not changed: `aria-hidden` is correct for a
 *   decorative asterisk, and a screen reader does not announce it.
 * ═══════════════════════════════════════════════════════════════════════════════════════════════
 */

const API = "http://localhost:4000";

const ME_BASE = {
  id: "user-1",
  email: "operator@ibms.test",
  fullName: "Platform Operator",
  languagePreference: "AR",
  mfaEnabled: false,
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
};

/**
 * ⚠️ IT TAKES EXPLICIT CODES, not only roles — and that is forced rather than convenient.
 *
 * `provider.legal-value.declare` is PLATFORM-scoped and held by `PLATFORM_OPERATOR` in the PROVIDER
 * organization, which `permissionsForRoles` does not model: that fixture is the twelve seeded roles
 * of the default BROKERAGE office, and its own header says the provider's role is built separately.
 * So a test about the provider's screen cannot get its code from a role name here.
 *
 * ⛔ AND THE SAME IS TRUE OF THE OFFICE SCREEN, for a different reason: MEASURED,
 * `legal-value.read` and `legal-value.declare` hold ZERO grants across all twelve seeded roles
 * (decision 138 ruling 4 — «من لا يحمل الصلاحية لا يرى التنبيه ولا الشاشة»). So every test below
 * states the codes it is about, which also makes the ABSENCE tests honest: they withhold a named
 * code rather than relying on a role that happens not to have it.
 */
async function mockAuth(
  page: Page,
  options: {
    roles?: string[];
    codes?: string[];
    languagePreference?: "AR" | "EN";
  } = {},
) {
  const roles = options.roles ?? ["OFFICE_ADMINISTRATOR"];
  const permissions = [
    ...new Set([...permissionsForRoles(roles), ...(options.codes ?? [])]),
  ];
  await page.route("**/auth/refresh", (route) =>
    route.fulfill({ status: 200, json: { accessToken: "fake-access-token" } }),
  );
  await page.route("**/auth/me", (route) =>
    route.fulfill({
      status: 200,
      json: {
        ...ME_BASE,
        languagePreference: options.languagePreference ?? "AR",
        roles,
        permissions,
      },
    }),
  );
  // Every screen in the shell reads the bell. Without this the header renders its load-error state
  // and an absence assertion could pass against a page that failed rather than one that withheld.
  await page.route(`${API}/notifications`, (route) =>
    route.fulfill({ status: 200, json: { items: [], total: 0 } }),
  );
}

/** One instrument row as `GET /legal-values/instrument` returns it. */
function instrumentRow(over: Record<string, unknown> = {}) {
  return {
    id: "lv-1",
    organizationId: null,
    code: "SINGLE_INSURER_EXEMPTION_PREMIUM_CEILING_JOD",
    name: "Single-insurer exemption premium ceiling",
    kind: "MONEY_JOD",
    numericValue: "2000",
    dateValue: null,
    sourceType: "INSTRUMENT",
    sourceInstrument: "CBJ Instructions No. 9 of 2026",
    sourceArticle: "art. 15/d/4",
    sourcePrintedPage: 17,
    sourceReference: null,
    effectiveFrom: "2026-06-24",
    effectiveTo: null,
    note: null,
    correctedAt: null,
    correctedByNameShown: null,
    correctsLegalValueId: null,
    ...over,
  };
}

/** One office declaration as `GET /legal-values` returns it. */
function officeRow(over: Record<string, unknown> = {}) {
  return {
    ...instrumentRow(),
    id: "lv-office-1",
    organizationId: "org-1",
    code: "COMMISSION_BASIS_AND_CEILING",
    name: "Commission bases and ceilings",
    kind: "TEXT_LIST",
    numericValue: "12",
    sourceType: "OFFICE_DECLARATION",
    sourceInstrument: null,
    sourceArticle: null,
    sourcePrintedPage: null,
    sourceReference: "CBJ letter 2026/44",
    ...over,
  };
}

/**
 * ONE HANDLER FOR THE WHOLE FAMILY, longest path first.
 *
 * `posted` collects every write so a test can assert the EXACT body — which is the only way to
 * prove a correction sends no `effectiveFrom` and no `code`, both of which are absences.
 */
async function mockLegalValues(
  page: Page,
  options: {
    instrument?: unknown[];
    inForce?: unknown[];
    instrumentStatus?: number;
    inForceStatus?: number;
    posted?: { url: string; body: unknown }[];
    /** What `GET /legal-values/:code/history` answers, by code; a number is a failure's status. */
    history?: Record<string, unknown[] | number>;
  } = {},
) {
  const posted = options.posted ?? [];
  await page.route(`${API}/legal-values**`, async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const method = route.request().method();

    if (method === "POST") {
      posted.push({ url: path, body: route.request().postDataJSON() });
      return route.fulfill({ status: 201, json: instrumentRow() });
    }
    if (path === "/legal-values/instrument") {
      const status = options.instrumentStatus ?? 200;
      if (status !== 200)
        return route.fulfill({
          status,
          json: {
            ...(status === 403 ? { code: "PERMISSION_IS_NOT_HELD" } : {}),
            message: "no",
          },
        });
      return route.fulfill({
        status,
        json: options.instrument ?? [instrumentRow()],
      });
    }
    const historyOf = /^\/legal-values\/([A-Z_]+)\/history$/.exec(path);
    if (historyOf && options.history) {
      const answer = options.history[historyOf[1]] ?? [];
      if (typeof answer === "number")
        return route.fulfill({ status: answer, json: { message: "no" } });
      return route.fulfill({ status: 200, json: answer });
    }
    if (path === "/legal-values") {
      const status = options.inForceStatus ?? 200;
      if (status !== 200)
        return route.fulfill({
          status,
          json: {
            ...(status === 403 ? { code: "PERMISSION_IS_NOT_HELD" } : {}),
            message: "no",
          },
        });
      return route.fulfill({ status, json: options.inForce ?? [] });
    }
    // An exact-path handler must still ANSWER an unexpected path, or the screen hangs and the
    // failure reads as a slow render rather than as a route this file did not model.
    return route.fulfill({ status: 404, json: { message: "unmodelled" } });
  });
  return posted;
}

const PROVIDER_CODE = "provider.legal-value.declare";

/*
 * ⚠️ THE TABLE SCOPE MOVED WITH THE TEMPLATE, AND THE HOOK'S VALUE IS KEPT.
 *
 * Message 70 §5 put both legal-value screens on `ListPage`, and `Pipeline` publishes its own
 * `testId` as `data-pipeline` on the frame and `data-pipeline-table` on the table — so
 * `[data-legal-values-table]` and `[data-office-values-table]` found nothing. ⛔ The VALUES
 * are unchanged (`legal-values`, `office-values`), which is the same call `/watchlist-sync`
 * recorded: a renamed hook is a second thing to keep in step for no gain.
 */
test.describe("«الأرقام القانونية» — the provider's screen (decision 135)", () => {
  test("her title, her five column headings, and the figure a reader came for", async ({
    page,
  }) => {
    await mockAuth(page, { codes: [PROVIDER_CODE] });
    await mockLegalValues(page);
    await page.goto("/provider-legal-values");

    // THE ANCHOR. A heading cannot pass against a JSON body.
    await expect(
      page.getByRole("heading", { name: "الأرقام القانونية" }),
    ).toBeVisible();

    const table = page.locator('[data-pipeline-table="legal-values"]');
    /*
     * ⚠️ `exact` ON EVERY ONE, which message 66 §14 paid for: a role query matches by SUBSTRING,
     * and «الرقم» is a substring of «اسم الرقم» on the same screen's own form. Without `exact`
     * this would resolve to two elements and Playwright would call it a strict-mode violation —
     * the gentler failure, but still a failure that reads as a wrong assertion.
     */
    for (const heading of [
      "الرقم",
      "المادة",
      "الصفحة",
      "تاريخ العمل به",
      "انتهى العمل به في",
    ]) {
      await expect(
        table.getByRole("columnheader", { name: heading, exact: true }),
      ).toBeVisible();
    }

    // The figure in the reader's own digits, and the article beside it.
    await expect(table.getByText("2,000")).toBeVisible();
    await expect(table.getByText("art. 15/d/4")).toBeVisible();
  });

  test("🔴 a corrected row carries her row-4 sentence, with the corrector's NAME", async ({
    page,
  }) => {
    /*
     * «صُحِّح في {التاريخ}، صحّحه {الاسم}». The NAME is the half that needs asserting: the column
     * exists because a corrector who left the office is unrecoverable from a uuid, and decision 48's
     * resolver is what fills it.
     */
    await mockAuth(page, { codes: [PROVIDER_CODE] });
    await mockLegalValues(page, {
      instrument: [
        instrumentRow({
          id: "lv-wrong",
          numericValue: "2000",
          correctedAt: "2026-07-01",
          correctedByNameShown: "نادر الشريف",
        }),
        instrumentRow({
          id: "lv-right",
          numericValue: "2400",
          correctsLegalValueId: "lv-wrong",
        }),
      ],
    });
    await page.goto("/provider-legal-values");

    const table = page.locator('[data-pipeline-table="legal-values"]');
    await expect(table.getByText("نادر الشريف")).toBeVisible();
    await expect(table.getByText("صُحِّح", { exact: true })).toBeVisible();
    // AND BOTH ROWS ARE THERE — «التغييرُ يُضاف ولا يُمحى». A screen that hid the wrong figure
    // would be erasing it, which is decision 123's third condition broken at the last step.
    await expect(table.getByText("2,000")).toBeVisible();
    await expect(table.getByText("2,400")).toBeVisible();
  });

  test("⛔ and a corrected row offers no «تصحيح» — a control that exists to be refused", async ({
    page,
  }) => {
    await mockAuth(page, { codes: [PROVIDER_CODE] });
    await mockLegalValues(page, {
      instrument: [
        instrumentRow({
          correctedAt: "2026-07-01",
          correctedByNameShown: "نادر الشريف",
        }),
      ],
    });
    await page.goto("/provider-legal-values");
    await expect(
      page.getByRole("heading", { name: "الأرقام القانونية" }),
    ).toBeVisible();

    /*
     * ANCHORED, not a bare `toHaveCount(0)` — `check:absence`'s own rule and the reason it has a
     * budget: a page-wide absence passes on its first poll against a table that has not rendered
     * yet. The anchor is the corrected row's own mark, which only renders once the row is there.
     */
    const table = page.locator('[data-pipeline-table="legal-values"]');
    await expect(table.getByText("نادر الشريف")).toBeVisible();
    await expectNone(
      table.getByRole("button", { name: "تصحيح", exact: true }),
      table.getByText("نادر الشريف"),
    );
  });

  test("a superseded row shows the day it stopped applying, not «صُحِّح»", async ({
    page,
  }) => {
    /*
     * 🔴 THE DISTINCTION THE WHOLE MIGRATION IS ABOUT, asserted on a screen. `effectiveTo` means
     * the instrument changed and this figure stopped being the law that day; `correctedAt` means it
     * was never the law at all. A screen that rendered them alike would throw away the difference
     * that `findAllInForce` depends on.
     */
    await mockAuth(page, { codes: [PROVIDER_CODE] });
    await mockLegalValues(page, {
      instrument: [instrumentRow({ effectiveTo: "2027-01-01" })],
    });
    await page.goto("/provider-legal-values");

    const table = page.locator('[data-pipeline-table="legal-values"]');
    await expect(table.getByText("2,000")).toBeVisible();
    await expectNone(
      table.getByText("صُحِّح", { exact: true }),
      table.getByText("2,000"),
    );
  });

  test("«إضافة رقم جديد» opens a panel and POSTs the citation triple", async ({
    page,
  }) => {
    await mockAuth(page, { codes: [PROVIDER_CODE] });
    const posted = await mockLegalValues(page);
    await page.goto("/provider-legal-values");

    await page.getByRole("button", { name: "إضافة رقم جديد" }).click();
    const panel = page.locator('[data-testid="legal-value-panel"]');
    await expect(panel).toBeVisible();

    await panel.getByLabel("رمز الرقم").fill("MIN_INSURERS_PER_REQUEST");
    await panel.getByLabel("اسم الرقم بالإنجليزية").fill("Minimum insurers");
    await panel.getByLabel("القيمة").fill("3");
    await panel.getByLabel("الصكّ").fill("CBJ Instructions No. 9 of 2026");
    await panel.getByLabel("المادة").fill("art. 15/d");
    await panel.getByLabel("الصفحة").fill("17");
    await panel.getByLabel("تاريخ العمل به").fill("2027-01-01");
    await panel.getByRole("button", { name: "حفظ" }).click();

    await expect.poll(() => posted.length).toBeGreaterThan(0);
    expect(posted[0].url).toBe("/legal-values/instrument");
    expect(posted[0].body).toMatchObject({
      code: "MIN_INSURERS_PER_REQUEST",
      sourceInstrument: "CBJ Instructions No. 9 of 2026",
      sourceArticle: "art. 15/d",
      // A NUMBER on the wire, not the input's string — the DTO is `@IsInt()`.
      sourcePrintedPage: 17,
      effectiveFrom: "2027-01-01",
    });
    await expect(page.getByTestId("legal-value-saved")).toContainText("حُفظت القيمة القانونية.");
  });

  test("🔴 «تصحيح» sends NO code, NO name and NO effectiveFrom — all three absences asserted", async ({
    page,
  }) => {
    /*
     * ⚠️ THE ABSENCES ARE THE POINT, and a `toMatchObject` cannot see them: the right figure was
     * owed from the moment the wrong one was entered, so a correction takes the ORIGINAL day. A
     * date field on that form would let somebody "correct" a figure into a different period —
     * exactly the dated history decision 123's criterion 3 reads an old transaction against.
     */
    await mockAuth(page, { codes: [PROVIDER_CODE] });
    const posted = await mockLegalValues(page);
    await page.goto("/provider-legal-values");

    await page.getByRole("button", { name: "تصحيح", exact: true }).click();
    const panel = page.locator('[data-testid="legal-value-panel"]');
    await expect(panel).toBeVisible();
    await expect(
      panel.getByRole("heading", { name: "تصحيح رقم أُدخل خطأً" }),
    ).toBeVisible();

    // The citation opens PRE-FILLED, because a misread PAGE is the likeliest reason to be here.
    await expect(panel.getByLabel("الصفحة")).toHaveValue("17");
    // ⛔ AND THE VALUE DOES NOT, so the form's default state is not a refusal.
    await expect(panel.getByLabel("القيمة")).toHaveValue("");

    await panel.getByLabel("القيمة").fill("2400");
    await panel.getByRole("button", { name: "حفظ" }).click();

    await expect.poll(() => posted.length).toBeGreaterThan(0);
    expect(posted[0].url).toBe("/legal-values/instrument/lv-1/correction");
    const body = posted[0].body as Record<string, unknown>;
    expect(body.numericValue).toBe("2400");
    expect(Object.keys(body)).not.toContain("code");
    expect(Object.keys(body)).not.toContain("name");
    expect(Object.keys(body)).not.toContain("effectiveFrom");
  });

  test("⛔ without the code the screen names the ACT and offers nothing", async ({
    page,
  }) => {
    /*
     * The 403 branch. ⚠️ The api's own English must not appear: `check:error-sentences`' budget is
     * ZERO, and this screen's refusal names what the reader was trying to DO.
     */
    await mockAuth(page, { codes: [] });
    await mockLegalValues(page, { instrumentStatus: 403 });
    await page.goto("/provider-legal-values");

    await expect(page.getByText("إدخال الأرقام القانونية")).toBeVisible();
    await expectNone(
      page.getByRole("button", { name: "إضافة رقم جديد" }),
      page.getByText("إدخال الأرقام القانونية"),
    );
  });

  test("@a11y the panel is reachable and announced", async ({ page }) => {
    await mockAuth(page, { codes: [PROVIDER_CODE] });
    await mockLegalValues(page);
    await page.goto("/provider-legal-values");
    await page.getByRole("button", { name: "إضافة رقم جديد" }).click();
    await expect(
      page.locator('[data-testid="legal-value-panel"]'),
    ).toBeVisible();

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa"])
      .analyze();
    expect(results.violations).toEqual([]);
  });
});

test.describe("«أرقام يقرّرها مكتبك» — the office's screen (decision 138)", () => {
  const READ = "legal-value.read";
  const DECLARE = "legal-value.declare";

  test("her title, her paragraph, and the reminder with all three names", async ({
    page,
  }) => {
    await mockAuth(page, { codes: [READ, DECLARE] });
    await mockLegalValues(page, { inForce: [] });
    await page.goto("/office-legal-values");

    await expect(
      page.getByRole("heading", { name: "أرقام يقرّرها مكتبك" }),
    ).toBeVisible();
    await expect(
      page.getByText(
        "هذه أرقام أحالتها التعليمات إلى قرار لم يصدر بعد عن البنك المركزي",
      ),
    ).toBeVisible();

    const reminder = page.locator("[data-office-values-reminder]");
    await expect(reminder).toBeVisible();
    await expect(
      reminder.getByText("على مكتبك أن يقرّر هذه بنفسه"),
    ).toBeVisible();
    /*
     * ALL THREE OF HER NAMES, from decision 123's own sentence. ⚠️ Scoped to the reminder, because
     * the table below lists the same three — a page-wide query would resolve to two elements each
     * and Playwright would report a strict-mode violation rather than the thing being tested.
     */
    for (const name of [
      "أسسُ احتسابِ العمولةِ وسقوفُها",
      "شروطُ عقدِ المسؤوليةِ المهنية",
      "قائمةُ العقودِ محدَّدةِ المنافعِ والتغطيات",
    ]) {
      await expect(reminder.getByText(name)).toBeVisible();
    }
    // Her row 12 — the line that says the office works anyway.
    await expect(
      reminder.getByText(
        "المكتب يعمل قبل أن تُعبّأ، لكنها تلزم ليمشي المكتب كله على ما قرّره.",
      ),
    ).toBeVisible();
  });

  test("and it reminds of the claims' stale limit until the office writes one (decision 229/10)", async ({
    page,
  }) => {
    await mockAuth(page, { codes: [READ, DECLARE, "claim.read"] });
    await mockLegalValues(page, { inForce: [] });
    let days: number | null = null;
    await page.route("**/claim-settings/stale-limit", (route) =>
      route.fulfill({ status: 200, json: { days } }),
    );
    await page.goto("/office-legal-values");
    const note = page.getByTestId("claim-stale-undecided");
    await expect(note).toBeVisible();
    await expect(note.getByRole("link")).toHaveAttribute(
      "href",
      "/settings/claims",
    );
    days = 20;
    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(note).toHaveCount(0);
  });

  test("🔴 a filled value leaves the reminder, and only the unfilled ones stay", async ({
    page,
  }) => {
    /*
     * THE PROPERTY THAT MAKES THE REMINDER A REMINDER rather than wallpaper. Decision 131's own
     * mark records the measurement: a notice an office sees every day is one its administrator
     * learns to dismiss, and «the mark only works while it is rare».
     */
    await mockAuth(page, { codes: [READ, DECLARE] });
    await mockLegalValues(page, { inForce: [officeRow()] });
    await page.goto("/office-legal-values");

    const reminder = page.locator("[data-office-values-reminder]");
    await expect(reminder).toBeVisible();
    await expect(
      reminder.getByText("شروطُ عقدِ المسؤوليةِ المهنية"),
    ).toBeVisible();
    await expectNone(
      reminder.getByText("أسسُ احتسابِ العمولةِ وسقوفُها"),
      reminder.getByText("شروطُ عقدِ المسؤوليةِ المهنية"),
    );

    // And the TABLE shows it filled, with the office's own reference beside it.
    const table = page.locator('[data-pipeline-table="office-values"]');
    await expect(
      table.locator('[data-pipeline-row="COMMISSION_BASIS_AND_CEILING"]'),
    ).toContainText("CBJ letter 2026/44");
  });

  test("⛔ a PROVIDER row for the same code does not count as the office having decided", async ({
    page,
  }) => {
    /*
     * 🔴 THE SUBTLE ONE, AND IT IS WHY `officeRowFor` TESTS `organizationId !== null`.
     *
     * `GET /legal-values` returns the provider's rows AND this office's together — the tenant
     * extension's declared read-widening for this model. So a lookup by CODE alone would match an
     * instrument figure and report the office as having decided something it never did, which is
     * the worst possible answer on this screen: the reminder would vanish and the table would show
     * a figure the office is on the hook for and never chose.
     */
    await mockAuth(page, { codes: [READ, DECLARE] });
    await mockLegalValues(page, {
      inForce: [
        instrumentRow({
          code: "COMMISSION_BASIS_AND_CEILING",
          organizationId: null,
          numericValue: "99",
        }),
      ],
    });
    await page.goto("/office-legal-values");

    const reminder = page.locator("[data-office-values-reminder]");
    await expect(reminder).toBeVisible();
    // STILL UNFILLED, which is the assertion.
    await expect(
      reminder.getByText("أسسُ احتسابِ العمولةِ وسقوفُها"),
    ).toBeVisible();
  });

  test("«عبّئه الآن» POSTs the office's own reference and date", async ({
    page,
  }) => {
    await mockAuth(page, { codes: [READ, DECLARE] });
    const posted = await mockLegalValues(page, { inForce: [] });
    await page.goto("/office-legal-values");

    const reminder = page.locator("[data-office-values-reminder]");
    await reminder.getByRole("button", { name: "عبّئه الآن" }).first().click();
    const panel = page.locator('[data-testid="office-value-panel"]');
    await expect(panel).toBeVisible();

    await panel.getByLabel("القيمة").fill("12");
    await panel
      .getByLabel("مرجع القرار في مكتبك")
      .fill("قرار مجلس الإدارة 2026/7");
    await panel
      .getByLabel("تاريخ العمل به")
      .fill("2027-01-01");
    await panel.getByRole("button", { name: "حفظ" }).click();

    await expect.poll(() => posted.length).toBeGreaterThan(0);
    expect(posted[0].url).toBe("/legal-values");
    expect(posted[0].body).toMatchObject({
      code: "COMMISSION_BASIS_AND_CEILING",
      // ⚠️ THE CATALOGUE'S ENGLISH, not her Arabic: the column is documented «English only», and
      // sending the Arabic would give the screen two sources for one name.
      name: "Commission bases and ceilings",
      sourceReference: "قرار مجلس الإدارة 2026/7",
      effectiveFrom: "2027-01-01",
    });
  });

  test("⛔ a reader with the READ and not the DECLARE gets the screen and no way in", async ({
    page,
  }) => {
    /*
     * The split `/settings/roles` makes with `role.read`, and for the same reason: somebody who may
     * see what the office decided but not change it is better served read-only than refused. ⚠️ And
     * the reminder still renders — knowing what the office has not decided is a READ.
     */
    await mockAuth(page, { codes: [READ] });
    await mockLegalValues(page, { inForce: [] });
    await page.goto("/office-legal-values");

    const reminder = page.locator("[data-office-values-reminder]");
    await expect(reminder).toBeVisible();
    await expectNone(
      reminder.getByRole("button", { name: "عبّئه الآن" }),
      reminder.getByText("أسسُ احتسابِ العمولةِ وسقوفُها"),
    );
  });

  test("⚠️ and when all three are filled the screen SAYS so rather than going quiet", async ({
    page,
  }) => {
    await mockAuth(page, { codes: [READ, DECLARE] });
    await mockLegalValues(page, {
      inForce: [
        officeRow({ code: "COMMISSION_BASIS_AND_CEILING" }),
        officeRow({ id: "o2", code: "PROFESSIONAL_INDEMNITY_CONDITIONS" }),
        officeRow({ id: "o3", code: "DEFINED_BENEFIT_CONTRACT_LIST" }),
      ],
    });
    await page.goto("/office-legal-values");

    await expect(
      page.getByText("عبّأ مكتبك كل الأرقام الثلاثة."),
    ).toBeVisible();
    await expectNone(
      page.locator("[data-office-values-reminder]"),
      page.getByText("عبّأ مكتبك كل الأرقام الثلاثة."),
    );
  });

  test("module 8 — a figure's row opens everything the office declared for it, the one dated ahead included", async ({
    page,
  }) => {
    /*
     * `GET /legal-values/:code/history` had no screen. The list reads what is in force TODAY, so a
     * declaration dated ahead read «لم يُعبَّأ بعد» and the value applied before the present one
     * was nowhere. A reader with the READ alone opens it: nothing here writes.
     */
    await mockAuth(page, { codes: [READ] });
    await mockLegalValues(page, {
      inForce: [officeRow({ id: "now", numericValue: "12" })],
      history: {
        COMMISSION_BASIS_AND_CEILING: [
          officeRow({
            id: "ahead",
            numericValue: "15",
            effectiveFrom: "2027-06-01",
            sourceReference: "CBJ letter 2027/9",
            note: "بعد قرار مجلس الإدارة",
          }),
          officeRow({
            id: "now",
            numericValue: "12",
            effectiveFrom: "2026-06-24",
            effectiveTo: "2027-06-01",
          }),
          // The provider's own row for a code is answered beside the office's, and is not «what
          // your office declared».
          instrumentRow({
            id: "provider",
            code: "COMMISSION_BASIS_AND_CEILING",
            sourceArticle: "art. 22/g",
          }),
        ],
        PROFESSIONAL_INDEMNITY_CONDITIONS: [],
        DEFINED_BENEFIT_CONTRACT_LIST: 500,
      },
    });
    await page.goto("/office-legal-values");

    const table = page.locator('[data-pipeline-table="office-values"]');
    await table
      .locator('[data-pipeline-name="COMMISSION_BASIS_AND_CEILING"]')
      .click();
    const panel = page.locator('[data-testid="office-value-history-panel"]');
    await expect(
      panel.getByText("كل ما أدخله مكتبك لهذا الرقم، الأحدث أولاً."),
    ).toBeVisible();
    await expect(panel.locator("[data-office-value-history-row]")).toHaveCount(2);
    const ahead = panel.locator('[data-office-value-history-row="ahead"]');
    await expect(ahead).toContainText("CBJ letter 2027/9");
    await expect(ahead).toContainText("بلا تاريخ انتهاء");
    await expect(ahead).toContainText("بعد قرار مجلس الإدارة");
    await expectNone(ahead.getByText("المعمول به اليوم"), ahead);
    await expect(
      panel.locator('[data-office-value-history-row="now"]'),
    ).toContainText("المعمول به اليوم");
    await expectNone(
      panel.locator('[data-office-value-history-row="provider"]'),
      ahead,
    );
    // Reading only: the panel offers nothing that declares.
    await expectNone(panel.getByRole("button", { name: "حفظ" }), ahead);
    await panel.getByRole("button", { name: "إغلاق" }).first().click();

    // A figure the office never declared says so in words.
    await table
      .locator('[data-pipeline-name="PROFESSIONAL_INDEMNITY_CONDITIONS"]')
      .click();
    await expect(
      panel.getByText("لم يُدخل مكتبك هذا الرقم بعد."),
    ).toBeVisible();
    await panel.getByRole("button", { name: "إغلاق" }).first().click();

    // And a read that failed says that, in the panel's own place for a refusal, never «none».
    await table
      .locator('[data-pipeline-name="DEFINED_BENEFIT_CONTRACT_LIST"]')
      .click();
    const refusal = panel.locator("[data-side-panel-error]");
    await expect(refusal).toContainText("حدث خطأ ما");
    await expectNone(
      panel.getByText("لم يُدخل مكتبك هذا الرقم بعد."),
      refusal,
    );
  });
});
