import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { permissionsForRoles } from "./fixtures/role-permissions";
import { expectNone } from "./support/anchored";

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

/*
 * ⚠️ IT TAKES THE LANGUAGE NOW. Every test in this file ran in English, which cannot see an Arabic
 * sentence at all — and owner decision 172's sentences ARE the Arabic halves; the English ones are
 * the engineer's. Message 61 hit the same thing on `policies.spec.ts` and recorded it: an assertion
 * about her words, made on the English half, is a true assertion about the wrong half.
 *
 * The parameter DEFAULTS to "EN", so the twelve existing tests are untouched.
 */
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
      json: { ...ME_BASE, languagePreference, roles, permissions: permissionsForRoles(roles) },
    }),
  );
}

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════════
 * OWNER DECISION 166's PIPELINE — the shape, re-pointed from the five-column board.
 *
 * Message 66 §3 built `/leads` on the `Pipeline` piece, which changed the SHAPE of the response
 * this screen reads: `GET /leads` now answers a paged envelope with per-stage counts, the office's
 * «راكد» threshold, and whether this reader may filter by owner at all.
 *
 * ⛔ NOT ONE ASSERTION BELOW WAS LOOSENED. Every test that existed before this message is still
 * here and still asserts the same PROPERTY — the intake form is offered to a Sales Officer and not
 * to a Claims Officer, the refusal names its code, the detail screen is REACHED, a transition is
 * offered only on the officer's own lead, the form's fields are keyboard-reachable, and decisions
 * 172/176 put her sentences under the right boxes. What moved is where each of those lives: the
 * form is in a side panel behind «+ عميل محتمل جديد», and the name opens the panel rather than
 * navigating straight out.
 *
 * ## 🔴 ONE HANDLER FOR THE WHOLE `/leads` FAMILY, AND THAT IS MESSAGE 65 §5's SCAR
 *
 * A bare `**` glob before `/customers/cust-1` matched the api call at port 4000 AND the page
 * navigation at port 3000, so Playwright served JSON as the DOCUMENT: `getByText` passed against a JSON body while every frame
 * locator failed, which reads exactly like a screen that did not render. And a glob-prefixed path
 * swallows its own sub-routes, so `/leads**` answers `/leads/:id/history` with the LIST.
 *
 * ⟶ So every route here names the api ORIGIN, and ONE handler branches on the path. That removes
 *   registration-order ambiguity entirely rather than relying on which handler Playwright prefers.
 * ═══════════════════════════════════════════════════════════════════════════════════════════════
 */

/** A row as the pipeline read returns it. */
function row(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: "lead-1",
    fullName: "Ahmad Al-Test",
    source: "referral",
    status: "NEW",
    ownerUserId: "user-1",
    ownerName: "Sales Officer",
    daysInStage: 2,
    stale: false,
    disqualificationReason: null,
    ...overrides,
  };
}

const MINE = row();
const NOT_MINE = row({
  id: "lead-2",
  fullName: "Not Mine",
  source: "website",
  status: "CONTACTED",
  ownerUserId: "some-other-officer",
  ownerName: "Another Officer",
  daysInStage: 4,
});

interface PipelineMock {
  items?: ReturnType<typeof row>[];
  stageCounts?: Record<string, number>;
  staleAfterDays?: number;
  canFilterByOwner?: boolean;
  history?: unknown[];
  /** Status for the LIST read, so the 403 branch can be exercised. */
  listStatus?: number;
  /** Status + body for a POST/transition/disqualify. */
  write?: { status: number; json: unknown };
  onListUrl?: (url: string) => void;
  /** Fires on any non-GET to `/leads`, so a test can assert a write did NOT happen. */
  onWrite?: (body: unknown) => void;
}

async function mockPipeline(page: Page, mock: PipelineMock = {}) {
  const {
    items = [MINE, NOT_MINE],
    stageCounts = { NEW: 1, CONTACTED: 1, QUALIFIED: 0, CONVERTED_TO_PROSPECT: 0, DISQUALIFIED: 0 },
    staleAfterDays = 10,
    canFilterByOwner = false,
    history = [],
    listStatus = 200,
    write,
    onWrite,
  } = mock;

  await page.route("http://localhost:4000/privacy-notices/current**", (route) =>
    route.fulfill({ status: 200, json: { notice: null } }),
  );
  // The owner picker's route. Mocked even where the filter does not render, so an unexpected
  // request cannot be the reason a test passes.
  await page.route("http://localhost:4000/admin/users/search**", (route) =>
    route.fulfill({ status: 200, json: [{ id: "user-1", name: "Sales Officer" }] }),
  );

  await page.route("http://localhost:4000/leads**", (route) => {
    const url = new URL(route.request().url());
    const method = route.request().method();

    if (url.pathname.endsWith("/history")) {
      return route.fulfill({ status: 200, json: history });
    }
    if (method !== "GET") {
      onWrite?.(route.request().postDataJSON());
      return route.fulfill(write ?? { status: 201, json: { id: "lead-1", status: "CONTACTED" } });
    }
    // `GET /leads/:id` — the detail screen's own read, reached from the panel's link.
    if (/\/leads\/[^/]+$/.test(url.pathname)) {
      return route.fulfill({
        status: 200,
        json: {
          ...MINE,
          contactPhone: "+962-7-0000-0000",
          contactEmail: null,
          marketingConsentGranted: false,
          firstContactAt: "2026-01-01T00:00:00.000Z",
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
        },
      });
    }

    mock.onListUrl?.(route.request().url());
    if (listStatus !== 200) {
      return route.fulfill({
        status: listStatus,
        json: { code: 'PERMISSION_IS_NOT_HELD', message: "You do not hold a permission required to perform this action" },
      });
    }
    // The stage the strip asked for decides which rows come back, the way the server's own
    // `statusIn` / `status` filter does.
    const stage = url.searchParams.get("stage") ?? "ALL_OPEN";
    const shown =
      stage === "ALL_OPEN"
        ? items.filter((r) => !["CONVERTED_TO_PROSPECT", "DISQUALIFIED"].includes(r.status as string))
        : items.filter((r) => r.status === stage);
    return route.fulfill({
      status: 200,
      json: {
        items: shown,
        total: shown.length,
        page: 0,
        pageSize: 25,
        stageCounts,
        staleAfterDays,
        canFilterByOwner,
      },
    });
  });
}

/* ── the strip, the table and the ordering ─────────────────────────────────────────────────── */

test("renders ONE table under a stage strip, not a column per stage", async ({ page }) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await mockPipeline(page);

  await page.goto("/leads");

  await expect(page.getByRole("heading", { name: "Leads" })).toBeVisible();
  await expect(page.locator("[data-pipeline-table='leads']")).toBeVisible();
  await expect(page.getByText("Ahmad Al-Test")).toBeVisible();
  await expect(page.getByText("Not Mine")).toBeVisible();

  /*
   * The four fixed headings the piece owns, plus this screen's two middle columns.
   *
   * ⚠️ `exact: true`, AND THE FIRST VERSION WITHOUT IT FAILED ON ITS OWN AMBIGUITY: «Stage»
   * matched both «Stage» and «In this stage for», so a strict-mode violation reported two
   * columnheaders for one name. The same substring class as message 65 §3's «Cus-TO-mer», where
   * `getByLabel('To')` resolved to three elements two screens away.
   */
  for (const heading of ["Name", "Source", "Responsible employee", "Stage", "In this stage for", "Action"]) {
    await expect(
      page.getByRole("columnheader", { name: heading, exact: true }),
    ).toBeVisible();
  }
});

test("the boxes of the filter row stand on one line — the drop-down and the person's box", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await mockPipeline(page, { canFilterByOwner: true });
  await page.goto("/leads");
  const list = await page.locator("main [data-dropdown-face]").first().boundingBox();
  const person = await page.locator('[data-entity-search-term="user"]').boundingBox();
  expect(list).not.toBeNull();
  expect(person).not.toBeNull();
  expect(Math.abs((list?.y ?? 0) - (person?.y ?? 99))).toBeLessThan(1);
});

test("the strip carries the SERVER's count per stage, and «all open» is the sum of the open ones", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await mockPipeline(page, {
    stageCounts: { NEW: 14, CONTACTED: 10, QUALIFIED: 6, CONVERTED_TO_PROSPECT: 40, DISQUALIFIED: 22 },
  });

  await page.goto("/leads");

  // ⛔ NOT `rows.length`: the page holds two rows and the stages hold 92 leads between them. This
  // is the assertion that the counts are the server's.
  await expect(page.getByTestId("pipeline-stage-NEW").locator("[data-step-count]")).toHaveText("14");
  await expect(page.getByTestId("pipeline-stage-CONVERTED_TO_PROSPECT").locator("[data-step-count]")).toHaveText("40");
  // 14 + 10 + 6 — the open stages only, so the 62 terminal leads are not counted as open work.
  await expect(page.getByTestId("pipeline-stage-ALL_OPEN").locator("[data-step-count]")).toHaveText("30");
});

test("a terminal stage is reachable ONLY from the strip, and its rows are not in the open list", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  const excluded = row({
    id: "lead-3",
    fullName: "Excluded Person",
    status: "DISQUALIFIED",
    disqualificationReason: "CHOSE_ANOTHER_BROKER",
  });
  await mockPipeline(page, { items: [MINE, excluded] });

  await page.goto("/leads");

  /*
   * ⚠️ SCOPED TO THE TABLE, NOT THE PAGE — `check:absence` refused the page-wide form (42 → 44)
   * and its reason applies exactly here: a name is ordinary text, and a page-wide `getByText`
   * absence matches anything anywhere, including the rail. ⟶ `[data-pipeline-table]` is the one
   * region this test is about, and the anchor proves it rendered before any absence is read —
   * which is the half that matters, because `toHaveCount(0)` passes on its first poll against a
   * table that has not arrived yet.
   */
  const table = page.locator("[data-pipeline-table]");

  // 1 — the open list does not carry it, and the anchor proves the table rendered at all.
  await expectNone(table.getByText("Excluded Person"), table.getByText("Ahmad Al-Test"));

  // 2 — pressing its stage on the strip is how a reader gets to it.
  await page.getByTestId("pipeline-stage-DISQUALIFIED").click();
  await expect(table.getByText("Excluded Person")).toBeVisible();
  await expectNone(
    table.getByText("Ahmad Al-Test"),
    table.getByText("Excluded Person"),
  );
});

test("an excluded row shows its reason, and «—» where the reason was never recorded", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await mockPipeline(page, {
    items: [
      row({ id: "a", fullName: "With Reason", status: "DISQUALIFIED", disqualificationReason: "COULD_NOT_REACH" }),
      row({ id: "b", fullName: "Before The Column", status: "DISQUALIFIED", disqualificationReason: null }),
    ],
  });

  await page.goto("/leads");
  await page.getByTestId("pipeline-stage-DISQUALIFIED").click();

  await expect(page.locator("[data-lead-exclusion-reason='COULD_NOT_REACH']")).toContainText(
    "We could not reach them",
  );
  // ⛔ A lead excluded before decision 166 has NO reason, and the screen says so rather than
  // choosing one — which would put a reason nobody gave on somebody's record.
  await expect(page.locator("[data-lead-exclusion-reason='none']")).toContainText("—");
});

/* ── «راكد» — owner decision 167/15 ───────────────────────────────────────────────────────── */

test("«راكد» marks the row the SERVER called stale, as a WORD, and names the office's own number", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await mockPipeline(page, {
    staleAfterDays: 14,
    items: [
      row({ id: "fresh", fullName: "Moved Recently", daysInStage: 3, stale: false }),
      row({ id: "stuck", fullName: "Sat Here", daysInStage: 40, stale: true }),
    ],
  });

  await page.goto("/leads");

  // 1 — the mark is on the stale row and NOT on the fresh one.
  await expect(page.locator("[data-pipeline-row='stuck'] [data-pipeline-stale-mark]")).toHaveText("Stalled");
  await expect(page.locator("[data-pipeline-row='fresh'] [data-pipeline-stale-mark]")).toHaveCount(0);

  // 2 — ⛔ IT IS A WORD, not colour alone. A mark carried by colour is invisible to the reader
  //     most likely to be scanning a long list quickly, and is WCAG 1.4.1.
  await expect(page.locator("[data-pipeline-row='stuck']")).toContainText("Stalled");

  // 3 — the legend names the OFFICE's number, not a constant. 14 here, and the server said 14.
  await expect(page.locator("[data-pipeline-legend]")).toContainText("14 days or more");
  await expect(page.locator("[data-pipeline-legend]")).toContainText("Longest in stage first");
});

test("the day count is rendered in words, not as a bare number", async ({ page }) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"], "AR");
  await mockPipeline(page, {
    items: [
      row({ id: "one", fullName: "واحد", daysInStage: 1 }),
      row({ id: "two", fullName: "اثنان", daysInStage: 2 }),
      row({ id: "five", fullName: "خمسة", daysInStage: 5 }),
      row({ id: "twenty", fullName: "عشرون", daysInStage: 20 }),
    ],
  });

  await page.goto("/leads");

  /*
   * ARABIC SELECTS BETWEEN SIX FORMS WHERE ENGLISH SELECTS BETWEEN TWO, and this is the assertion
   * that `translatePlural` is doing the work rather than a `{n} يوم` template — which would be a
   * wrong answer for four of the six. ⛔ No new Arabic was written for this: `secCfgUnitDays`
   * already ships all six forms.
   */
  await expect(page.locator("[data-pipeline-row='one']")).toContainText("يوم واحد");
  await expect(page.locator("[data-pipeline-row='two']")).toContainText("يومان");
  await expect(page.locator("[data-pipeline-row='five']")).toContainText("5 أيام");
  await expect(page.locator("[data-pipeline-row='twenty']")).toContainText("20 يوماً");
});

/* ── the filters, and the owner filter's own gate ──────────────────────────────────────────── */

test("the search box and the source filter reach the server", async ({ page }) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  const urls: string[] = [];
  await mockPipeline(page, { onListUrl: (u) => urls.push(u) });

  await page.goto("/leads");
  await expect(page.getByText("Ahmad Al-Test")).toBeVisible();

  await page.locator("[data-lead-search]").fill("ahmad");
  await page.locator("[data-lead-source-filter]").selectOption("website");

  // The filters are the SERVER's, not a client-side array filter: a client filter over one page of
  // 25 would silently search only what is already on screen.
  await expect.poll(() => urls.some((u) => u.includes("search=ahmad"))).toBe(true);
  await expect.poll(() => urls.some((u) => u.includes("source=website"))).toBe(true);
});

test("⚠️ the owner filter renders ONLY for an all-owners holder — because otherwise it would lie", async ({
  page,
}) => {
  /*
   * NOT TIDINESS. Without `lead.all-owners.read` the server FORCES the owner filter to the
   * caller's own id, so the control would return the reader's own leads whoever they picked — a
   * wrong answer rather than a refusal, which is decision 170's empty-beneath-its-own-gate defect
   * in its quietest form.
   */
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await mockPipeline(page, { canFilterByOwner: false });
  await page.goto("/leads");
  await expectNone(page.locator("[data-lead-owner-filter]"), page.locator("[data-lead-search]"));

  await mockAuth(page, ["BRANCH_DEPARTMENT_MANAGER"]);
  await mockPipeline(page, { canFilterByOwner: true });
  await page.goto("/leads");
  await expect(page.locator("[data-lead-owner-filter]")).toBeVisible();
});

test("«الموظف المسؤول» is shown by NAME, never as an id", async ({ page }) => {
  await mockAuth(page, ["BRANCH_DEPARTMENT_MANAGER"]);
  await mockPipeline(page, { canFilterByOwner: true });

  await page.goto("/leads");

  await expect(page.locator("[data-pipeline-row='lead-2']")).toContainText("Another Officer");
  // ⛔ Decision 183 ruling 1 and the design system's own rule: never an internal id on a screen.
  await expectNone(
    page.getByText("some-other-officer"),
    page.locator("[data-pipeline-row='lead-2']"),
  );
});

/* ── «+ عميل محتمل جديد» and the panel ────────────────────────────────────────────────────── */

test("the intake form is in a SIDE PANEL behind the header button, for a Sales Officer and not a Claims Officer", async ({
  page,
}) => {
  /*
   * RE-POINTED, NOT LOOSENED. The old test asserted the «New lead» heading was on the page for a
   * Sales Officer and absent for a Claims Officer. That property is unchanged — what moved is that
   * the form is behind «+ New lead» in a panel rather than standing above the pipeline, which is
   * decision 166 ruling 5. Both halves are still asserted, and the panel is OPENED so the heading
   * assertion still measures the form rather than its absence.
   */
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await mockPipeline(page, { items: [] });
  await page.goto("/leads");

  /*
   * ⛔ THE FORM IS NOT ABOVE THE LIST — the shape decision 166 removes. ⚠️ Anchored on the
   * «+ New lead» BUTTON, which must be there for this reader: without an anchor «the form is in a
   * panel» and «the page did not render» are the same observation.
   */
  await expectNone(
    page.getByRole("heading", { name: "New lead" }),
    page.locator("[data-lead-new]"),
  );
  await page.locator("[data-lead-new]").click();
  await expect(page.getByTestId("leads-panel")).toBeVisible();
  await expect(page.getByRole("heading", { name: "New lead" })).toBeVisible();
  // ⛔ ONCE. The form's own `<h2>` is suppressed when embedded, because the panel supplies the
  // heading — one fact twice under two elements is decision 153 ruling 1's defect.
  await expect(page.getByRole("heading", { name: "New lead" })).toHaveCount(1);

  await mockAuth(page, ["CLAIMS_OFFICER"]);
  await mockPipeline(page, { items: [] });
  await page.goto("/leads");
  /*
   * ⚠️ ANCHORED, AND `e2e-anchored-reads.test.ts` REFUSED THE FIRST VERSION — correctly. A bare
   * `toHaveCount(0)` cannot tell «the control is correctly withheld» from «the page never
   * rendered»: it passes either way. The heading is what MUST be there for a reader who can open
   * the screen at all, so the absence below is about the CONTROL.
   */
  await expectNone(
    page.locator("[data-lead-new]"),
    page.getByRole("heading", { name: "Leads" }),
  );
  await expectNone(
    page.getByRole("heading", { name: "New lead" }),
    page.getByRole("heading", { name: "Leads" }),
  );
});

test("the name opens the panel with «سجلّ التنقّلات», and the detail screen is reached from it", async ({
  page,
}) => {
  /*
   * 🔴 THIS IS THE RE-POINTED MODULE 0-c ROW 59 TEST, AND ITS PROPERTY IS INTACT.
   *
   * `/leads/[id]` was built, worked, and nothing in the application linked to it — a whole screen
   * unreachable, with nobody reporting it missing because nobody knew it was there. Decision 166
   * makes the NAME open the panel («كبسة على السجل بتفتح تفاصيله بنافذة جانبية»), so the link to
   * the detail screen now lives INSIDE the panel. ⛔ The test still asserts ARRIVAL rather than
   * the link's presence: an assertion on an anchor passes against an `href` pointing anywhere.
   */
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await mockPipeline(page, {
    history: [
      { fromStatus: null, toStatus: "NEW", at: "2026-11-01T09:00:00.000Z", movedByUserId: "user-1", movedByName: "Sales Officer" },
      { fromStatus: "NEW", toStatus: "CONTACTED", at: "2026-11-05T09:00:00.000Z", movedByUserId: "user-1", movedByName: "Sales Officer" },
    ],
  });

  await page.goto("/leads");
  await page.locator("[data-pipeline-name='lead-1']").click();

  // 1 — the panel, with the log and its own note that the log cannot be edited.
  await expect(page.getByTestId("leads-panel")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Stage history" })).toBeVisible();
  await expect(page.locator("[data-lead-history]")).toContainText("It cannot be edited");
  // The first entry is «أضافه» and the later ones «نقله» — a lead's first row has no previous
  // stage, which is a real state rather than an edge case.
  await expect(page.locator("[data-lead-history]")).toContainText("Added by Sales Officer");
  await expect(page.locator("[data-lead-history]")).toContainText("Moved by Sales Officer");

  // 2 — AND THE DETAIL SCREEN IS STILL REACHED FROM THIS LIST.
  await page.locator("[data-lead-detail-link='lead-1']").click();
  await expect(page).toHaveURL(/\/leads\/lead-1$/);
  /*
   * "Marketing Consent" is rendered by the DETAIL page and by nothing on the pipeline, which is
   * what makes it evidence of arrival. The lead's NAME would not be: it is on the row the click
   * started from, so an assertion on it passes against a navigation that never happened.
   */
  await expect(page.getByText("Marketing Consent")).toBeVisible();
});

/* ── the row action ───────────────────────────────────────────────────────────────────────── */

test("only offers a step on the officer's own lead, and moving it re-reads the pipeline", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await mockPipeline(page);

  await page.goto("/leads");

  /*
   * Anchored on the officer's OWN action, which must be present: otherwise "no action on someone
   * else's lead" and "the table has not rendered" are indistinguishable.
   *
   * ⚠️ AND IT NAMES THE TWO ACTIONS RATHER THAN «any button mentioning Not Mine», which is how
   * the first version of this read and why it failed. Decision 166 makes the NAME a button — it
   * opens the panel — so every row now has a control carrying the lead's name, and the old
   * assertion was true only while names were plain links. ⟶ The property is unchanged and the
   * locator is now precise about WHICH control must be absent.
   */
  await expectNone(
    page.getByRole("button", { name: /Mark qualified — Not Mine/ }),
    page.getByRole("button", { name: "Mark contacted — Ahmad Al-Test" }),
  );
  await expect(page.getByRole("button", { name: /Disqualify — Not Mine/ })).toHaveCount(0);
  // ⚠️ Non-vacuity for the two above: the row IS on screen, and its name IS a control — so the
  // absence is about the ACTIONS rather than about the row having failed to render.
  await expect(page.locator("[data-pipeline-name='lead-2']")).toBeVisible();

  // The move re-reads rather than patching a row in place: the stage counts and the «راكد» marks
  // all move with it, and a local patch would leave the strip saying the old numbers.
  let reads = 0;
  await mockPipeline(page, {
    items: [row({ status: "CONTACTED", daysInStage: 0 }), NOT_MINE],
    onListUrl: () => { reads += 1; },
  });
  await page.getByRole("button", { name: "Mark contacted — Ahmad Al-Test" }).click();

  await expect(page.getByRole("button", { name: "Mark qualified — Ahmad Al-Test" })).toBeVisible();
  await expect.poll(() => reads).toBeGreaterThan(0);
});

test("🔴 the QUALIFIED row's next step NAVIGATES to the qualification form — it does not post", async ({
  page,
}) => {
  /*
   * 🔴 THE ONE STAGE WHERE «one next-step button» IS NOT ONE IMPLEMENTATION, AND THE SERVER IS
   * WHAT SAYS SO.
   *
   * `LeadService.transition` REFUSES `CONVERTED_TO_PROSPECT` with a 422 in its own words — *«going
   * through this generic transition endpoint would flip the Lead to a terminal status with no
   * Prospect ever created … POST /prospects is the only legal path»*. So a uniform «post the next
   * transition» button on this row hands the reader a refusal where the old board handed them the
   * qualification form, and the first version of this screen did exactly that. `prospects.spec.ts`
   * is what caught it; this is the assertion that keeps it caught from the pipeline's own side.
   *
   * ⛔ ASSERTED IN BOTH DIRECTIONS: it navigates, AND no write reaches `/leads`. Without the
   * second half a screen that posted AND navigated would pass.
   */
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  let writes = 0;
  await mockPipeline(page, {
    items: [row({ status: "QUALIFIED", daysInStage: 3 })],
    stageCounts: { NEW: 0, CONTACTED: 0, QUALIFIED: 1, CONVERTED_TO_PROSPECT: 0, DISQUALIFIED: 0 },
    onWrite: () => { writes += 1; },
  });

  await page.goto("/leads");
  await page
    .getByRole("button", { name: "Convert to prospect — Ahmad Al-Test" })
    .click();

  await expect(page).toHaveURL(/\/prospects\/new\?leadId=lead-1$/);
  /*
   * ⛔ AND THE NAME IS NOT IN THE URL. The destination reads `GET /leads/:id`; a name in a query
   * string is a customer's name in a browser history and in every server log on the way.
   */
  expect(page.url()).not.toContain("Ahmad");
  expect(writes, "the generic transition was posted, and the server refuses it").toBe(0);
});

test("«استبعاد» asks for a reason from the closed list before it will act", async ({ page }) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  const posts: unknown[] = [];
  await mockPipeline(page);
  await page.route("http://localhost:4000/leads/lead-1/disqualify", async (route) => {
    posts.push(route.request().postDataJSON());
    await route.fulfill({ status: 201, json: { id: "lead-1", status: "DISQUALIFIED" } });
  });

  await page.goto("/leads");

  // 1 — pressing «استبعاد» offers the five and does NOT act yet.
  await page.getByRole("button", { name: "Disqualify — Ahmad Al-Test" }).click();
  await expect(page.getByLabel("Exclusion reason")).toBeVisible();
  expect(posts).toEqual([]);

  // 2 — the five, and only the five. A sixth would mean somebody invented one.
  const options = page.getByLabel("Exclusion reason").locator("option");
  await expect(options).toHaveCount(5);

  // 3 — choosing one and confirming sends the CODE, never the sentence.
  await page.getByLabel("Exclusion reason").selectOption("OUTSIDE_OFFICE_LICENCE");
  await page.locator("[data-lead-exclude-confirm='lead-1']").click();
  await expect.poll(() => posts).toEqual([{ reason: "OUTSIDE_OFFICE_LICENCE" }]);
});

/* ── the four states ─────────────────────────────────────────────────────────────────────── */

test("an empty stage and an empty SEARCH say two different true things", async ({ page }) => {
  /*
   * ⚠️ TWO DIFFERENT EMPTY STATES, because they are two different facts. Telling a reader who has
   * just typed a name that the STAGE is empty sends them to look for a stage problem they do not
   * have — and the old screen's one message said «add one above», which is now false in two ways.
   */
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await mockPipeline(page, { items: [] });

  await page.goto("/leads");
  await expect(page.getByText("No lead is in this stage.")).toBeVisible();

  await page.locator("[data-lead-search]").fill("nobody");
  /*
   * ⚠️ `expectNone(target, anchor)` RATHER THAN A BARE `toHaveCount(0)` — `check:absence`
   * refused the page-wide form, and the anchor is the load-bearing half: the two sentences are
   * alternatives in ONE branch, so asserting the first is VISIBLE before asserting the second is
   * gone is what tells «the search re-rendered and chose the other sentence» apart from «the
   * search has not come back yet», which `toHaveCount(0)` passes on its first poll.
   */
  await expectNone(
    page.getByText("No lead is in this stage."),
    page.getByText("No lead matches what you entered."),
  );
});

test("shows a friendly message when the user lacks list permission", async ({ page }) => {
  await mockAuth(page, ["CLAIMS_OFFICER"]);
  await mockPipeline(page, { listStatus: 403 });

  await page.goto("/leads");

  await expect(page.locator('main [role="alert"]')).toContainText("(lead.list.read)");
});

test("leads page has no serious/critical accessibility violations @a11y", async ({ page }) => {
  await mockAuth(page, ["BRANCH_DEPARTMENT_MANAGER"]);
  await mockPipeline(page, { canFilterByOwner: true, items: [MINE, row({ id: "s", fullName: "Stale One", daysInStage: 30, stale: true })] });

  await page.goto("/leads");
  await expect(page.getByText("Ahmad Al-Test")).toBeVisible();

  const results = await new AxeBuilder({ page }).analyze();
  const seriousOrCritical = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(seriousOrCritical).toEqual([]);
});

test("the intake form's fields are reachable via keyboard inside the panel", async ({ page }) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await mockPipeline(page, { items: [] });

  await page.goto("/leads");
  await page.locator("[data-lead-new]").click();

  /*
   * ⚠️ `SidePanel` PUTS FOCUS ON THE FIRST FIELD, which is the half that makes the panel usable at
   * all — and is why this test opens the panel and does not then click into it. A panel that takes
   * focus is also a panel a keyboard reader can leave: Escape closes it and focus returns.
   */
  /*
   * ⚠️ SCOPED TO THE PANEL, AND THE FIRST VERSION WITHOUT IT WAS AMBIGUOUS: the filter strip's
   * source select and the form's source select are BOTH labelled «Source», so a page-wide
   * `getByLabel("Source")` resolved to two elements. That is the second ambiguity this one spec
   * found in its own locators, and both are the recorded substring/ambiguity class.
   *
   * ⛔ The labels are NOT renamed to make the test easier: a filter called «Source» beside a form
   * field called «Source» is what each of them is, the panel is `aria-modal` so a screen reader
   * meets only one of them at a time, and bending shipped copy to suit a locator is the tail
   * wagging the dog.
   */
  const panel = page.getByTestId("leads-panel");
  const fullNameInput = panel.getByLabel("Full name");
  await expect(fullNameInput).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(panel.getByLabel("Source")).toBeFocused();
});

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════════
 * OWNER DECISIONS 172 AND 176 ON THE LEAD INTAKE FORM.
 *
 * Before those, `POST /leads` refusing a mistyped telephone printed
 * `contactPhone must match /^[+0-9()\s-]{7,20}$/ regular expression` on an Arabic screen.
 *
 * These RENDER the screen rather than reading the dictionary: `decision-172.strings.test.ts` proves
 * the sentences are hers and `field-error.test.ts` proves the map cannot produce a column name, and
 * neither can see a CALL SITE — message 58's recorded lesson.
 *
 * ⚠️ RE-POINTED INTO THE PANEL AND NOT LOOSENED. Every id, every `aria-*` attribute and every
 * sentence below is the one that was asserted before message 66; what changed is that the form is
 * opened first. That is exactly why `LeadIntakeForm` grew an `embedded` FLAG rather than a
 * panel-shaped copy: a second form would have left these two tests covering the old one.
 * ═══════════════════════════════════════════════════════════════════════════════════════════════
 */
test("decision 172 — a refused lead field shows her sentence under that field", async ({ page }) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"], "AR");
  await mockPipeline(page, {
    write: {
      status: 400,
      json: {
        statusCode: 400,
        // Still the English array — three things depend on that shape and none is a reader.
        message: ["contactPhone must match /^[+0-9()\\s-]{7,20}$/ regular expression"],
        error: "Bad Request",
        code: "VALIDATION_FAILED",
        fields: [{ field: "contactPhone", rule: "matches" }],
      },
    },
  });

  await page.goto("/leads");
  await page.locator("[data-lead-new]").click();
  await page.getByLabel("الاسم الكامل").fill("أحمد الزعبي");
  await page.getByLabel("رقم الهاتف (اختياري)").fill("12");
  await page.getByRole("button", { name: "إضافة عميل محتمل" }).click();

  // HER #17, byte for byte, UNDER the field, with «{الخانة}» filled from this form's own label.
  const underField = page.locator('[data-field-error="lead-phone-error"]');
  await expect(underField).toHaveText("صيغة رقم الهاتف (اختياري) غير صحيحة.");

  // AND THE WIRING IS REAL, NOT MERELY ADJACENT.
  await expect(page.locator("#lead-phone")).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#lead-phone")).toHaveAttribute("aria-describedby", "lead-phone-error");

  // ⛔ AND NEITHER OUR COLUMN NAME NOR THE REGULAR EXPRESSION IS ON THE SCREEN.
  await expectNone(page.getByText("contactPhone", { exact: false }), underField);
  await expectNone(page.getByText("regular expression", { exact: false }), underField);
});

test("decision 176 — two refused lead fields: the line, both sentences, focus on the first", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"], "AR");
  await mockPipeline(page, {
    write: {
      status: 400,
      json: {
        statusCode: 400,
        message: [
          "fullName must be longer than or equal to 3 characters",
          "contactPhone must match /^[+0-9()\\s-]{7,20}$/ regular expression",
        ],
        error: "Bad Request",
        code: "VALIDATION_FAILED",
        /*
         * ⚠️ TWO PLAIN TEXT INPUTS, AND NOT THE EMAIL. `#lead-email` is `type="email"`, so Chromium's
         * own constraint validation refuses an invalid address and nothing is POSTed — the page then
         * shows no error at all, which reads exactly like the screen failing to render her sentence.
         */
        fields: [
          { field: "fullName", rule: "minLength", params: [3] },
          { field: "contactPhone", rule: "matches" },
        ],
      },
    },
  });

  await page.goto("/leads");
  await page.locator("[data-lead-new]").click();
  await page.getByLabel("الاسم الكامل").fill("أ");
  await page.getByLabel("رقم الهاتف (اختياري)").fill("12");
  await page.getByRole("button", { name: "إضافة عميل محتمل" }).click();

  // 1 — HER LINE, above the form.
  await expect(page.getByText("بعض الخانات تحتاج تصحيحاً.")).toBeVisible();

  // 2 — AND BOTH FIELDS KEEP THEIR OWN SENTENCES, each naming its own box, and #5 carrying its FIGURE.
  const nameError = page.locator('[data-field-error="lead-full-name-error"]');
  const phoneError = page.locator('[data-field-error="lead-phone-error"]');
  await expect(nameError).toHaveText("الاسم الكامل 3 أحرف على الأقل.");
  await expect(phoneError).toHaveText("صيغة رقم الهاتف (اختياري) غير صحيحة.");

  // 3 — AND BOTH ARE MARKED, while a field the server did not name is NOT.
  await expect(page.locator("#lead-full-name")).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#lead-phone")).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#lead-source")).toHaveAttribute("aria-invalid", "false");

  // 4 — AND FOCUS IS ON THE FIRST WRONG FIELD IN DOCUMENT ORDER, which is the full name.
  await expect(page.locator("#lead-full-name")).toBeFocused();

  await expectNone(page.getByText("must be longer than", { exact: false }), nameError);
});

/* ── module 11 item 11 — his marketing consent, against the office's own published text ─────── */

function consentText(inForce: boolean) {
  const version = {
    id: "text-4",
    versionNumber: 4,
    purposeAr: "لتقديم خدمات الوساطة",
    purposeEn: "To provide brokerage services",
    dataCategoriesAr: "الاسم",
    dataCategoriesEn: "The name",
    sharingPartiesAr: "شركات التأمين",
    sharingPartiesEn: "Insurance companies",
    publishedAt: "2026-12-01T09:00:00.000Z",
    publishedByNameShown: "Office Admin",
  };
  return inForce ? { inForce: version, series: [version] } : { inForce: null, series: [] };
}

async function openNewLead(page: Page, published: boolean, sent: Record<string, unknown>[]) {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await mockPipeline(page, {
    onWrite: (body) => {
      sent.push(body as Record<string, unknown>);
    },
  });
  await page.route("http://localhost:4000/consent-text", (route) =>
    route.fulfill({ status: 200, json: consentText(published) }),
  );
  await page.goto("/leads");
  await page.getByRole("button", { name: "New lead" }).click();
  await page.locator("#lead-full-name").fill("Consent Case");
}

test("a new lead shows the office's text, asks how he agreed, and sends no typed version", async ({
  page,
}) => {
  const sent: Record<string, unknown>[] = [];
  await openNewLead(page, true, sent);

  await expect(page.locator("[data-consent-text-shown]")).toContainText("To provide brokerage services");
  await page.locator("#lead-marketing-consent").check();
  await page.locator('form button[type="submit"]').click();
  await expect(page.getByText("Choose how the consent was obtained", { exact: false })).toBeVisible();
  expect(sent).toHaveLength(0);

  await page.locator('[data-consent-channel-option="PHONE"]').check();
  await page.locator('form button[type="submit"]').click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toMatchObject({ marketingConsentGranted: true, marketingConsentChannel: "PHONE" });
  expect(sent[0]).not.toHaveProperty("consentTextVersion");
});

test("with no published text the lead is still taken, and the screen says why no consent is", async ({
  page,
}) => {
  const sent: Record<string, unknown>[] = [];
  await openNewLead(page, false, sent);

  const said = page.locator("[data-consent-no-text]");
  await expect(said).toBeVisible();
  await expectNone(page.locator("#lead-marketing-consent"), said);
  await page.locator('form button[type="submit"]').click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toMatchObject({ marketingConsentGranted: false });
});
