import { expect, test, type Page } from "@playwright/test";
import { permissionsForRoles } from "./fixtures/role-permissions";
import { expectNone } from "./support/anchored";

/**
 * TWO MORE RECORD FILES, AND THE RECORD TRAIL — owner message 66 §6, decision 182 ruling 8.
 *
 * `record-file.spec.ts` covers the customer's and the opportunity's. This covers
 * `/needs-assessments/[id]` and `/rfqs/[id]`, and the breadcrumb trail they publish.
 *
 * ## ⚠️ EVERY ROUTE NAMES THE api ORIGIN, AND THE FILE READ IS DECLARED BEFORE THE DETAIL
 *
 * Message 65 §5's two scars, together: a bare `**` glob matches the PAGE navigation at port 3000
 * as well as the api at 4000, and Playwright then serves JSON as the DOCUMENT — `getByText`
 * passes against a JSON body while every frame locator fails, which reads exactly like a broken
 * screen. And a glob-prefixed path swallows its own sub-routes, so `/rfqs/**` answers
 * `/rfqs/:id/file` with the DETAIL body.
 *
 * ⟶ One handler per family, branching on the path, so registration order decides nothing.
 */
const ME = {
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

const CUSTOMER_ID = "cust-1";
const NA_ID = "na-1";
const RFQ_ID = "rfq-1";
const OPP_ID = "opp-1";

/** The customer journey a needs assessment sits on. */
const NA_FILE = {
  ownerName: "Sara Khaled",
  tabs: [
    { kind: "insurance_programs", count: 2, href: `/insurance-programs?needsAssessmentId=${NA_ID}` },
    /*
     * 🔴 CORRECTED (owner decision 197 ruling 1) — THESE TWO FIXTURE HREFS NAMED THIS PAGE WHILE
     * COUNTING THE CUSTOMER'S RECORDS, which is what the api really sent. `opportunities` counts
     * `countOpportunitiesFor(CUSTOMER)` and `activity` counts `countInteractionsFor(CUSTOMER)`,
     * and neither list is on `/needs-assessments/[id]` at all -- so a tab read a number and had
     * nowhere to send anybody.
     *
     * ⚠️ So this fixture was FAITHFUL to the api and both tabs were dead in the product. That is
     * this file's own recorded lesson, one screen over: «a spec can only be as right as what it
     * copies, and copying a defect is how one survives review».
     */
    { kind: "opportunities", count: 1, href: `/opportunities?customerId=${CUSTOMER_ID}` },
    { kind: "activity", count: 0, href: `/customers/${CUSTOMER_ID}?pane=activity` },
  ],
  journey: [
    { stage: "customer", state: "done", href: `/customers/${CUSTOMER_ID}` },
    { stage: "needs_assessment", state: "done", href: "/needs-assessments" },
    { stage: "opportunity", state: "current", href: "/opportunities" },
    { stage: "rfq", state: "todo", href: null },
    { stage: "quotations", state: "todo", href: null },
    { stage: "comparison", state: "todo", href: null },
  ],
  nextStep: "opportunity",
};

/** The opportunity journey an RFQ sits on. */
const RFQ_FILE = {
  ownerName: "Sara Khaled",
  tabs: [
    { kind: "insurers", count: 3, href: `/rfqs/${RFQ_ID}` },
    { kind: "quotations", count: 0, href: `/rfqs/${RFQ_ID}` },
    { kind: "activity", count: 0, href: `/rfqs/${RFQ_ID}` },
  ],
  journey: [
    { stage: "customer", state: "done", href: `/customers/${CUSTOMER_ID}` },
    { stage: "needs_assessment", state: "done", href: "/needs-assessments" },
    { stage: "opportunity", state: "done", href: `/opportunities/${OPP_ID}` },
    { stage: "rfq", state: "current", href: `/rfqs/${RFQ_ID}` },
    { stage: "quotations", state: "todo", href: null },
    { stage: "comparison", state: "todo", href: null },
  ],
  nextStep: "quotations",
};

const ASSESSMENT = {
  id: NA_ID,
  customerId: CUSTOMER_ID,
  customer: { legalName: "شركة النور" },
  riskProfileId: "rp-1",
  status: "APPROVED",
  recommendedCoverageLines: [],
  createdByUserId: "user-1",
  reviewedByUserId: null,
  approvedByUserId: null,
  createdAt: "2026-11-01T00:00:00.000Z",
  updatedAt: "2026-11-01T00:00:00.000Z",
};

const RFQ = {
  id: RFQ_ID,
  opportunityId: OPP_ID,
  /*
   * ⚠️ `opportunity` IS REQUIRED BY THE SCREEN AND IS EASY TO LEAVE OUT. It renders
   * `<ConsentCaptureWidget customerId={rfq.opportunity.customerId} …>`, so a fixture with only
   * `opportunityId` crashes the page at render — which the first version of this file did, and
   * which looks exactly like the record-file frame failing rather than the fixture being short.
   */
  opportunity: { id: OPP_ID, customerId: CUSTOMER_ID },
  insuranceLine: "Motor Fleet",
  insuranceLineAr: "تأمين المركبات",
  issuedAt: "2026-11-02T00:00:00.000Z",
  followUpThresholdDays: 5,
  insurerSubmissions: [],
  article15DExemption: null,
  issuedUnderStudyLicenseId: null,
};

async function mock(page: Page, roles: string[] = ["SALES_RELATIONSHIP_OFFICER"]) {
  await page.route("**/auth/refresh", (route) =>
    route.fulfill({ status: 200, json: { accessToken: "t" } }),
  );
  await page.route("**/auth/me", (route) =>
    route.fulfill({
      status: 200,
      json: { ...ME, roles, permissions: permissionsForRoles(roles) },
    }),
  );
  /*
   * ⚠️ THE ENVELOPE SHAPES AND THE BARE-ARRAY SHAPES ARE DIFFERENT, AND GETTING IT WRONG CRASHES
   * THE PAGE RATHER THAN EMPTYING A SECTION. `QuotationsSection` does `(chains ?? []).map(…)`, so
   * answering its read with `{ items: [], total: 0 }` throws «(chains ?? []).map is not a
   * function» — and a crash unmounts the whole shell, which is why the symptom was a MISSING
   * BREADCRUMB two components away rather than an empty quotations list.
   *
   * ⟶ So each stub is the shape its own reader expects. ⛔ Not a blanket `[]` either: the
   *   notification bell and the consent register really do read envelopes.
   */
  for (const path of [
    "http://localhost:4000/notifications",
    "http://localhost:4000/privacy-notices/current**",
    "http://localhost:4000/consent-records**",
  ]) {
    await page.route(path, (route) => route.fulfill({ status: 200, json: { items: [], total: 0 } }));
  }
  for (const path of [
    "http://localhost:4000/insurance-programs**",
    "http://localhost:4000/quotations**",
    "http://localhost:4000/comparisons**",
  ]) {
    await page.route(path, (route) => route.fulfill({ status: 200, json: [] }));
  }

  /*
   * ⚠️ ONE HANDLER FOR THE WHOLE FAMILY, AND `questionnaire` IS A BRANCH OF IT. The screen reads
   * `GET /needs-assessments/questionnaire` and does
   * `(values.questionnaire as { questions: … }).questions` — an unchecked CAST, so a body without
   * `questions` makes `questions` undefined and the render throws at `questions.map`. A fixture
   * that answered it with a generic `{ items: [], total: 0 }` therefore crashed the page, which
   * is what the first version of this file did. ⟶ REPORTED rather than hardened: the real api
   * always sends the right shape, and that cast is `/needs-assessments/[id]`'s own, not this
   * message's.
   *
   * ⚠️ And the `questionnaire` branch must come BEFORE the `:id` one, or «questionnaire» is read
   * as an assessment id — the same ordering rule the api's own controllers carry.
   */
  await page.route("http://localhost:4000/needs-assessments/**", (route) => {
    const p = new URL(route.request().url()).pathname;
    if (p.endsWith("/questionnaire")) {
      return route.fulfill({ status: 200, json: { questions: [] } });
    }
    if (p.endsWith("/file")) return route.fulfill({ status: 200, json: NA_FILE });
    return route.fulfill({ status: 200, json: ASSESSMENT });
  });
  await page.route("http://localhost:4000/rfqs/**", (route) => {
    const p = new URL(route.request().url()).pathname;
    if (p.endsWith("/file")) return route.fulfill({ status: 200, json: RFQ_FILE });
    if (p.endsWith("/communications")) return route.fulfill({ status: 200, json: [] });
    return route.fulfill({ status: 200, json: RFQ });
  });
}

test("the needs assessment wears the record-file frame", async ({ page }) => {
  await mock(page);
  await page.goto(`/needs-assessments/${NA_ID}`);

  // «الموظف المسؤول» BY NAME — decision 183 ruling 1, and ⛔ never an id.
  await expect(page.locator("[data-responsible-employee]")).toHaveText(/Sara Khaled/);
  await expect(page.locator("[data-record-journey]")).toBeVisible();

  // The counted tabs, with a ZERO still shown — decision 186 ruling 4: on a file the count IS
  // the information, so «this assessment has no activity» is a fact a reader opened it to learn.
  await expect(page.locator('[data-record-tab="insurance_programs"]')).toHaveAttribute(
    "data-record-tab-count",
    "2",
  );
  await expect(page.locator('[data-record-tab="activity"]')).toHaveAttribute(
    "data-record-tab-count",
    "0",
  );

  // The ONE primary act — decision 182 ruling 5.
  await expect(page.locator("[data-record-next-step]")).toHaveAttribute(
    "data-record-next-step",
    "opportunity",
  );
});

test("the RFQ file tells the SHORTLIST apart from the REPLIES", async ({ page }) => {
  /*
   * §6: *«The RFQ file shows the three insurers' replies»* — as TWO tabs, which is message 64
   * §1.2's whole subject: a shortlisted company is not a company that has been written to, and a
   * company written to is not one that has answered. One number cannot be true of all three.
   */
  await mock(page);
  await page.goto(`/rfqs/${RFQ_ID}`);

  /*
   * ⚠️ THE HOOK NAMES MOVED AND THE VALUES DID NOT. This screen wears `RecordPage` since
   * message 70 §5, so the strip is the `Tabs` primitive and publishes `data-tab` /
   * `data-tab-count` where `CountedTabs` published `data-record-tab` / `data-record-tab-count`.
   * The KINDS are unchanged, which is the half this test is about — the `/watchlist-sync` call:
   * keep the hook's value, re-point the attribute name.
   *
   * 🔴 AND THE STRIP IS NOW LIVE, which is why it is the record's own tab strip rather than a
   * second one: all three RFQ tabs carry `href: /rfqs/${id}` — the page itself — so they always
   * meant «show that section here», and until this message nothing read the selection.
   */
  await expect(page.locator('[data-tab="insurers"]')).toHaveAttribute(
    "data-tab-count",
    "3",
  );
  await expect(page.locator('[data-tab="quotations"]')).toHaveAttribute(
    "data-tab-count",
    "0",
  );
  // ⛔ AND THE TWO ARE DIFFERENT NUMBERS HERE, which is what makes the distinction visible: three
  // companies were asked and none has answered.
  await expect(page.locator("[data-responsible-employee]")).toHaveText(/Sara Khaled/);
});

test("the record trail names the chain, and only the openable crumbs are links", async ({
  page,
}) => {
  await mock(page);
  await page.goto(`/rfqs/${RFQ_ID}`);

  const crumb = page.locator("[data-breadcrumb]");
  await expect(crumb).toBeVisible();
  // GROUP · the trail. The group comes from the destination catalogue; the trail from the screen.
  await expect(crumb).toHaveAttribute("data-breadcrumb-depth", "2");

  // The opportunity crumb IS a link, because this reader's journey carries an href for it.
  await expect(page.locator("[data-breadcrumb-link]")).toHaveCount(1);
  // ⛔ AND THE LAST CRUMB IS NEVER A LINK — it is the page you are on, so a link here goes
  // nowhere. Decision 182 ruling 6's own shape, on a trail.
  await expect(page.locator("[data-breadcrumb-text]")).toHaveCount(1);
});

test("⛔ a crumb the reader cannot open is PLAIN TEXT, not a link", async ({ page }) => {
  /*
   * Decision 182 ruling 6, and §6's own words: *«each crumb a link, plain text where the reader
   * cannot open it»*. The screen takes the href from the JOURNEY, which the api nulls for a
   * reader without the stage's read code — so the crumb and the journey bar cannot disagree about
   * the same permission.
   *
   * ⚠️ IT REUSES `mock()` AND THEN OVERRIDES ONE ROUTE, which is the shape the first version got
   * wrong: it re-declared its own handful of routes and left `QuotationsSection`'s and
   * `ComparisonSection`'s reads unmocked, so the screen never finished loading and the crumb fell
   * back to its catalogue depth of 1. ⟶ Playwright prefers the LAST registered matching handler,
   * so an override after `mock()` wins — and nothing else is left out by accident.
   */
  await mock(page);
  await page.route("http://localhost:4000/rfqs/**", (route) => {
    const p = new URL(route.request().url()).pathname;
    if (p.endsWith("/file")) {
      return route.fulfill({
        status: 200,
        json: {
          ...RFQ_FILE,
          // The api's answer for a reader without `opportunity.read`.
          journey: RFQ_FILE.journey.map((s) =>
            s.stage === "opportunity" ? { ...s, href: null } : s,
          ),
        },
      });
    }
    if (p.endsWith("/communications")) return route.fulfill({ status: 200, json: [] });
    return route.fulfill({ status: 200, json: RFQ });
  });

  await page.goto(`/rfqs/${RFQ_ID}`);

  const crumb = page.locator("[data-breadcrumb]");
  await expect(crumb).toHaveAttribute("data-breadcrumb-depth", "2");
  // ⛔ NO LINK AT ALL — both crumbs are plain text. Anchored on the crumb itself, so «no link» and
  // «the bar did not render» are distinguishable.
  await expectNone(page.locator("[data-breadcrumb-link]"), crumb);
  await expect(page.locator("[data-breadcrumb-text]")).toHaveCount(2);
});

test("⛔ a file read that fails leaves the screen standing", async ({ page }) => {
  /*
   * The frame is an ADDITION to a screen that already worked. Message 65 §5's blank
   * `/opportunities/[id]` is what this asserts against: there, a 200 of the WRONG SHAPE was cast
   * to a record file and the page threw at the first property access.
   */
  await mock(page);
  await page.route("http://localhost:4000/rfqs/**", (route) => {
    const p = new URL(route.request().url()).pathname;
    // A 200 of the wrong shape — the exact failure, not a 500.
    if (p.endsWith("/file")) return route.fulfill({ status: 200, json: { items: [], total: 0 } });
    if (p.endsWith("/communications")) return route.fulfill({ status: 200, json: [] });
    return route.fulfill({ status: 200, json: RFQ });
  });

  await page.goto(`/rfqs/${RFQ_ID}`);

  // The screen's own heading still renders, which is the whole claim.
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  // ⛔ And the frame simply is not there — no half-built journey from half a payload.
  await expectNone(
    page.locator("[data-record-journey]"),
    page.getByRole("heading", { level: 1 }),
  );
});
