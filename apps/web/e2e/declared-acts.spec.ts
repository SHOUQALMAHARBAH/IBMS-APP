import { expect, test, type Page } from "@playwright/test";
import { permissionsForRoles } from "./fixtures/role-permissions";
import { expectNone } from "./support/anchored";

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════════
 * 🔴 «دفتر الإقرارات» — OWNER DECISION 126 element 8, words from decision 173 rows 13-16.
 *
 * The register an inspector reads: every act an employee took after a warning citing an article,
 * with the reason they wrote and the acknowledgement they ticked.
 *
 * ## WHAT THESE TESTS ARE ABOUT, AND IT IS NOT THE LAYOUT
 *
 * Four properties, each of which would be a real defect on an inspection record:
 *
 *   1 — the default state is the WHOLE register, not a default date range;
 *   2 — the «الإجراء» column shows a WORD, never the site's own code;
 *   3 — the total is shown beside the page, so a page is never read as the whole;
 *   4 — and the reason and the acknowledgement are shown WHOLE, never truncated.
 *
 * ## ⚠️ AND `exact` IS RIGHT ON A BUTTON AND WRONG ON A `Field` LABEL — BOTH LEARNED HERE
 *
 * «تصفية» is a substring of «إزالة التصفية», so the filter button needs `exact: true` and said so
 * by resolving to two elements. ⛔ The sibling `legal-values.spec.ts` must NOT copy that: a
 * `required` `Field` renders its `*` INSIDE the `<label>`, so `exact` there matches nothing. The
 * rule is per ROLE, not per file — a button's accessible name is its own text, and a field's is
 * its label plus whatever the component put beside it.
 *
 * ## ⚠️ ORIGIN-SCOPED ROUTES, as everywhere
 *
 * Message 65 §5: a bare `**` glob before a path matches the PAGE NAVIGATION too, and Playwright
 * will serve JSON as the document — `getByText` then passes against a JSON body while every frame
 * locator fails. The anchor is a HEADING, which cannot pass against JSON.
 * ═══════════════════════════════════════════════════════════════════════════════════════════════
 */

const API = "http://localhost:4000";
const CODE = "internal-controls.view";

const ME_BASE = {
  id: "user-1",
  email: "compliance@ibms.test",
  fullName: "Compliance Officer",
  languagePreference: "AR",
  mfaEnabled: false,
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
};

async function mockAuth(page: Page, codes: string[] = [CODE]) {
  /*
   * ⚠️ EXPLICIT CODES rather than a role, so the ABSENCE test is honest: it withholds the NAMED
   * code rather than relying on a role that happens not to have it. COMPLIANCE_OFFICER does hold
   * `internal-controls.view` in the seeded grid — measured — which is why the positive tests take
   * that role's own permission set and add nothing.
   */
  await page.route("**/auth/refresh", (route) =>
    route.fulfill({ status: 200, json: { accessToken: "fake-access-token" } }),
  );
  await page.route("**/auth/me", (route) =>
    route.fulfill({
      status: 200,
      json: {
        ...ME_BASE,
        roles: ["COMPLIANCE_OFFICER"],
        permissions: [
          ...new Set([
            ...permissionsForRoles(["COMPLIANCE_OFFICER"]).filter(
              (c) => c !== CODE,
            ),
            ...codes,
          ]),
        ],
      },
    }),
  );
  await page.route(`${API}/notifications`, (route) =>
    route.fulfill({ status: 200, json: { items: [], total: 0 } }),
  );
}

const LONG_REASON =
  "الشركتان الأخريان رفضتا الاكتتاب في هذا الخطر خطّياً، وأرفقنا ردّيهما مع الطلب، " +
  "وقرّر المكتب المتابعة بشركتين على مسؤوليته الكاملة بعد مراجعة الالتزام.";

function row(over: Record<string, unknown> = {}) {
  return {
    id: "da-1",
    site: "ARTICLE_15_D_FEWER_THAN_THREE_INSURERS",
    articleRef: "15/d",
    articleTextShown: "نصّ المادة كما عُرض على الموظف.",
    acknowledgementTextShown:
      "أقرّ بأنّ المسؤولية التنظيمية على المكتب، وأنّ هذا الإقرار لا يُسقِط المسؤوليةَ الجزائية.",
    responsibilitySentence: "المسؤولية التنظيمية على المكتب.",
    reason: LONG_REASON,
    permissionCode: "article-15-d.declare",
    entity: "RFQ",
    entityId: "rfq-1",
    transactionRef: "TRX-2026-0001",
    actorUserId: "user-9",
    actorNameShown: "خالد العمري",
    actedAt: "2026-11-20T09:30:00.000Z",
    networkAddress: "203.0.113.7",
    ...over,
  };
}

/** Collects every request so a test can assert the FIRST read carries no filter. */
async function mockRegister(
  page: Page,
  options: {
    rows?: unknown[];
    total?: number;
    articlesDeclared?: string[];
    /** 🔴 Owner decision 173 row 21 — the second figure of «{العدد} إقراراً على {العدد} إجراء.» */
    distinctActs?: number;
    status?: number;
    seen?: string[];
  } = {},
) {
  const seen = options.seen ?? [];
  await page.route(`${API}/declared-acts**`, (route) => {
    seen.push(new URL(route.request().url()).search);
    const status = options.status ?? 200;
    if (status !== 200) {
      return route.fulfill({
        status,
        json: {
          ...(status === 403 ? { code: "PERMISSION_IS_NOT_HELD" } : {}),
          message: "no",
        },
      });
    }
    const rows = options.rows ?? [row()];
    return route.fulfill({
      status,
      json: {
        rows,
        total: options.total ?? rows.length,
        articlesDeclared: options.articlesDeclared ?? ["15/d"],
        /*
         * 🔴 OWNER DECISION 173 ROW 21. Defaults to the ROW COUNT rather than to `total`, so a
         * test that sets neither gets the one-declaration-per-act case — which is what a fixture
         * of distinct rows actually represents. A test about the two figures differing sets it.
         */
        distinctActs: options.distinctActs ?? rows.length,
      },
    });
  });
  return seen;
}

test.describe("«دفتر الإقرارات» — the register for inspection", () => {
  test("her title, her paragraph, and all six of her column headings", async ({
    page,
  }) => {
    await mockAuth(page);
    await mockRegister(page);
    await page.goto("/declared-acts");

    await expect(
      page.getByRole("heading", { name: "دفتر الإقرارات" }),
    ).toBeVisible();
    await expect(
      page.getByText(
        "كل إجراء نفّذه موظف بعد تنبيه بمادة من التعليمات، ومعه سببه المكتوب وإقراره. يُعرَض كما سُجِّل، ولا يُعدَّل.",
      ),
    ).toBeVisible();

    const table = page.locator('[data-pipeline-table="declared-acts"]');
    for (const heading of [
      "التاريخ",
      "الموظف",
      "الإجراء",
      "المادة",
      "السبب المكتوب",
      "الإقرار",
    ]) {
      await expect(
        table.getByRole("columnheader", { name: heading, exact: true }),
      ).toBeVisible();
    }
  });

  test("🔴 the FIRST read carries no filter at all — the default is the whole register", async ({
    page,
  }) => {
    /*
     * THE PROPERTY THAT MATTERS MOST ON AN INSPECTION SCREEN. A default date range would make the
     * default state a SUBSET and the subset look like the total — and an inspector who filtered
     * nothing is entitled to see everything the office declared.
     *
     * ⚠️ Asserted on the QUERY STRING rather than on what rendered, because a screen could send a
     * range and then happen to show every row the fixture has. What is being tested is what the
     * screen ASKS FOR.
     */
    await mockAuth(page);
    const seen = await mockRegister(page);
    await page.goto("/declared-acts");
    await expect(
      page.getByRole("heading", { name: "دفتر الإقرارات" }),
    ).toBeVisible();

    await expect.poll(() => seen.length).toBeGreaterThan(0);
    expect(seen[0]).not.toContain("from=");
    expect(seen[0]).not.toContain("to=");
    expect(seen[0]).not.toContain("articleRef=");
  });

  test("🔴 the «الإجراء» column shows a WORD, never the site's own code", async ({
    page,
  }) => {
    /*
     * `ARTICLE_15_D_FEWER_THAN_THREE_INSURERS` on an inspector's screen is the defect the design
     * system's content rules forbid in as many words. ⚠️ And the total `Record` that normally
     * prevents it has one blind spot — a MISSPELLED union member is internally consistent — which
     * is why `declared-act-site-parity.test.ts` exists and why this asserts the absence too.
     */
    await mockAuth(page);
    await mockRegister(page);
    await page.goto("/declared-acts");

    const table = page.locator('[data-pipeline-table="declared-acts"]');
    await expect(
      table.getByText("طلب عروض وصل أقلّ من ثلاث شركات تأمين"),
    ).toBeVisible();
    await expectNone(
      table.getByText("ARTICLE_15_D"),
      table.getByText("طلب عروض وصل أقلّ من ثلاث شركات تأمين"),
    );
  });

  test("⛔ the written reason and the acknowledgement are shown WHOLE", async ({
    page,
  }) => {
    /*
     * The adviser asked for «النصُّ الحرفيُّ للإقرارِ والسببِ لا كلمةُ «نعم»». A register that cut
     * a reason at forty characters would be showing an inspector a sentence nobody wrote — and a
     * tick in place of the acknowledgement would be the «نعم» he refused.
     */
    await mockAuth(page);
    await mockRegister(page);
    await page.goto("/declared-acts");

    const table = page.locator('[data-pipeline-table="declared-acts"]');
    await expect(table).toContainText(LONG_REASON);
    await expect(table).toContainText(
      "وأنّ هذا الإقرار لا يُسقِط المسؤوليةَ الجزائية",
    );
  });

  test("the TOTAL is shown beside the page, so a page is never read as the whole", async ({
    page,
  }) => {
    await mockAuth(page);
    await mockRegister(page, { rows: [row()], total: 137 });
    await page.goto("/declared-acts");

    await expect(
      page.locator("[data-declared-acts-total]"),
    ).toContainText("137");
  });

  /*
   * 🔴 OWNER DECISION 173 ROW 21 — «في هذه الفترة: {العدد} إقراراً على {العدد} إجراء.»
   *
   * Her sentence replaced the engineer's `declaredActsTotal: '{count} إقراراً'` at this site. The
   * test above still asserts what it always did — a page is never read as the whole — and these
   * two assert the part that is new, which is the SECOND figure.
   */
  test("decision 173 row 21 — BOTH figures appear, and in her order", async ({
    page,
  }) => {
    /*
     * ⚠️ TWO DIFFERENT NUMBERS, deliberately. Her sentence carries «{العدد}» TWICE and
     * `translate` is `replaceAll` over a params object — one token name means one value — so an
     * implementation that went through `translate` would print ONE of these twice and pass any
     * test whose two figures were equal. `declaredActReportLine` fills them positionally.
     *
     * ⛔ ASSERTED BY POSITION IN THE RENDERED TEXT, not merely by both being present: swapping
     * them would say seven acts carried four declarations, which is the reverse claim.
     */
    await mockAuth(page);
    await mockRegister(page, { rows: [row()], total: 7, distinctActs: 4 });
    await page.goto("/declared-acts");

    const line = page.locator("[data-declared-acts-total]");
    await expect(line).toContainText("7");
    await expect(line).toContainText("4");
    /*
     * ⚠️ HER ARABIC, BECAUSE THIS SPEC RUNS IN ARABIC — and my first version of this line asserted
     * the English half and failed against a screen that was right. `mockAuth` here serves the
     * default `languagePreference`, which is AR, so what renders is
     * «في هذه الفترة: 7 إقراراً على 4 إجراء.» — her ratified sentence with both figures in her
     * order.
     *
     * ⟶ And asserting the Arabic is the STRONGER test: it is the text decision 173 ratified, so
     *   this fails if the dictionary value drifts from her paper as well as if the helper breaks.
     *   ⛔ The shipped sentence was NOT reworded to suit a locator.
     */
    await expect(line).toContainText("في هذه الفترة:");
    await expect(line).toContainText("إقراراً على");
    const text = (await line.textContent()) ?? "";
    expect(text.indexOf("7")).toBeLessThan(text.indexOf("4"));
    // ⛔ And no placeholder survived — a literal «{العدد}» on an inspection screen is the whole
    // failure mode of positional filling.
    expect(text).not.toContain("{");
  });

  test("decision 173 row 21 — the figures and the rows describe ONE set, under the same filters", async ({
    page,
  }) => {
    /*
     * «في هذه الفترة» is only true if the line counts what the rows show. Both figures are
     * computed server-side from the page's OWN four filters, so this asserts the mechanism that
     * makes that so: the screen sends the filter and reads the figures back from THE SAME
     * response, rather than calling a second endpoint with its own idea of the period.
     *
     * ⚠️ The assertion is on the REQUEST, because that is where the property lives. A screen that
     * fetched totals separately would still render two numbers here and look right.
     */
    const seen: string[] = [];
    await mockAuth(page);
    await mockRegister(page, {
      rows: [row()],
      total: 7,
      distinctActs: 4,
      seen,
    });
    await page.goto("/declared-acts");
    await expect(page.locator("[data-declared-acts-total]")).toContainText("7");

    // Exactly one read of the register, and no second route was needed to get the figures.
    expect(seen.length).toBe(1);
  });

  test("⛔ the article filter offers only what this office has declared under", async ({
    page,
  }) => {
    /*
     * Decision 170 ruling 3's shape: a picker shows what the screen can answer for. A filter
     * offering all seven sites where the office has declared under one teaches an inspector that
     * six of its options return nothing.
     */
    await mockAuth(page);
    await mockRegister(page, { articlesDeclared: ["15/d"] });
    await page.goto("/declared-acts");
    await expect(
      page.getByRole("heading", { name: "دفتر الإقرارات" }),
    ).toBeVisible();

    const select = page.getByLabel("المادة");
    await expect(select.getByRole("option", { name: "15/d" })).toHaveCount(1);
    await expect(select.getByRole("option", { name: "الكل" })).toHaveCount(1);
    // ⛔ And nothing for the six the office has never declared under.
    await expect(select.getByRole("option")).toHaveCount(2);
  });

  test("filtering sends the three filters and resets to page 1", async ({
    page,
  }) => {
    await mockAuth(page);
    const seen = await mockRegister(page);
    await page.goto("/declared-acts");
    await expect(
      page.getByRole("heading", { name: "دفتر الإقرارات" }),
    ).toBeVisible();

    await page.getByLabel("من تاريخ").fill("2026-11-01");
    await page.getByLabel("إلى تاريخ").fill("2026-11-30");
    await page.getByLabel("المادة").selectOption("15/d");
    await page.getByRole("button", { name: "تصفية", exact: true }).click();

    await expect.poll(() => seen.length).toBeGreaterThan(1);
    const last = seen[seen.length - 1];
    expect(last).toContain("from=2026-11-01");
    expect(last).toContain("to=2026-11-30");
    expect(last).toContain("articleRef=15%2Fd");
    expect(last).toContain("page=1");
  });

  test("her row-16 sentence for a period with nothing in it", async ({
    page,
  }) => {
    await mockAuth(page);
    await mockRegister(page, { rows: [], total: 0, articlesDeclared: [] });
    await page.goto("/declared-acts");

    await expect(
      page.getByText("لا إقرارات مسجّلة في هذه الفترة."),
    ).toBeVisible();
    /*
     * ⚠️ THE ABSENCE IS THE ROWS, NOT THE TABLE, AND THE CHANGE MAKES THE CLAIM STRONGER.
     *
     * It asserted the TABLE was absent — true of the old layout, which rendered an `EmptyState`
     * INSTEAD of the table. The template puts her sentence INSIDE the table frame, spanning its
     * columns, which is what `columnCount` exists for. So «no table» was a property of a layout
     * rather than a claim about the register.
     *
     * ⟶ What actually matters, and what is asserted now: an empty period shows her sentence and
     * NOT ONE DECLARATION. A row is `data-pipeline-row`, so this fails if any row renders beside
     * the sentence — which the old assertion could not have caught.
     */
    await expectNone(
      page.locator("[data-pipeline-row]"),
      page.getByText("لا إقرارات مسجّلة في هذه الفترة."),
    );
  });

  test("⛔ without the code the screen names the ACT and offers no filter", async ({
    page,
  }) => {
    await mockAuth(page, []);
    await mockRegister(page, { status: 403 });
    await page.goto("/declared-acts");

    await expect(page.getByText("عرض دفتر الإقرارات")).toBeVisible();
    /*
     * AND THE FILTER IS GONE TOO. Filtering a register that could not be read would answer with
     * the same refusal and teach nothing — so the controls are hidden on a failed read rather
     * than left to be pressed.
     */
    await expectNone(
      page.getByRole("button", { name: "تصفية", exact: true }),
      page.getByText("عرض دفتر الإقرارات"),
    );
  });

  test("⛔ and there is no write control anywhere on the screen", async ({
    page,
  }) => {
    /*
     * 🔴 THE PROPERTY ELEMENT 7 IS ABOUT, asserted on the screen rather than only in the database.
     * «السجلُّ إضافةٌ فقط: لا يُحذَف ولا يُعدَّل بأيِّ صلاحية» — two BEFORE triggers enforce it,
     * and a screen offering an edit that the database then refuses would be worse than no screen:
     * it would teach an inspector that the register is editable and merely locked.
     *
     * ⚠️ ANCHORED on the table, so this cannot pass against a page that failed to render.
     */
    await mockAuth(page);
    await mockRegister(page);
    await page.goto("/declared-acts");

    const table = page.locator('[data-pipeline-table="declared-acts"]');
    await expect(table).toBeVisible();
    for (const name of ["تعديل", "حذف", "تصحيح"]) {
      await expectNone(page.getByRole("button", { name }), table);
    }
  });
});
