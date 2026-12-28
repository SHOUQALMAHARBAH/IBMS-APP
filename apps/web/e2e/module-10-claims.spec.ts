import { expect, test, type Locator, type Page, type Route } from "@playwright/test";
import { permissionsForRoles } from "./fixtures/role-permissions";
import { anchoredCount, expectAbsentWithin } from "./support/anchored";
import {
  CLAIMS_API,
  CLAIM_FILE_URL,
  claimFile,
  claimsPage,
  decidedClaim,
  decision,
  followFacts,
  lightClaim,
  notice,
  sentClaim,
} from "./fixtures/claim-file";
import type { Claim, ClaimFile } from "../lib/claim/claim-api";
import { translate, type TranslationKey } from "../lib/i18n/translations";
import { permissionNameAr } from "../lib/admin/permission-names";

/*
 * MODULE 10 — THE STATES GATE FOR THE THREE CLAIM SCREENS («قرارات ٩ تشرين الأول» رقم ٤٣ and owner decision 223).
 *
 *     /claims            the list            `ListPage`
 *     /claims/[id]       the record          `RecordPage` + `ClaimFollowRecord`, three tabs
 *     /settings/claims   the office's own    `SettingsPage`, three tabs
 *
 * `docs/frontend-ux-directive.md` asks four states of every screen. This file drives each of the
 * three through them — loading, empty WITH ITS NEXT STEP, an error in plain Arabic, a refusal
 * WITH ITS REASON — and through the three things a fixture suite otherwise never meets: a name of
 * two hundred characters, a book of two hundred claims, and a phone.
 *
 * ## WHY EVERY STATE RUNS AT TWO WIDTHS
 *
 * 1440 is the desk the screen was drawn on and 390 is the phone an officer opens it on at a
 * garage. A state that is fine at one is not thereby fine at the other: an error sentence wraps, a
 * disabled button's reason wraps under it, a `<select>` is as wide as its longest option.
 *
 * ⚠️ TWO MEASUREMENTS OF «NO SIDEWAYS SCROLL», AND THE SECOND IS THE ONE THAT CAN FAIL ON A
 * DESK. The shell is `100dvh` with `overflow: hidden` above 64rem, so horizontal overflow is
 * clipped there and never reaches `<html>` — `permission-description-length.spec.ts` records that
 * a `documentElement` read is permanently true on that layout. So the document is measured AND
 * the content column a reader actually scrolls, `[data-app-content]`.
 *
 * ## WHY THE READER IS ARABIC
 *
 * These are the screens a broker reads, and the gate's third column is «in plain Arabic». Every
 * expected sentence is SLICED from the dictionary through the product's own `translate`, never
 * retyped: a retyped sentence is a second home for one fact.
 *
 * ## THE WIRE-SHAPE TESTS, AND WHAT A FAILURE THERE MEANS
 *
 * The house rule since module 6: a screen reads a wire payload as `?.x ?? []`, because a fixture
 * (or an api one release behind) that answers a new route with an older body must not take the
 * page down. `follow`, `papers`, `motorReference` and `decisionPeriod.applies` are each removed in
 * turn. ⛔ A crash in one of those tests is a PRODUCT defect and the test stays.
 */

const WIDTHS = [1440, 390] as const;

const ar = (key: TranslationKey, params?: Record<string, string | number>) =>
  translate("AR", key, params);

const ME_BASE = {
  id: "user-1",
  email: "claims@ibms.test",
  fullName: "لينا حداد",
  languagePreference: "AR",
  mfaEnabled: false,
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  department: null,
  organizationName: { ar: "مكتب النور", en: "Al Nour" },
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
};

async function mockAuth(page: Page, roles: string[]) {
  await page.route("**/auth/refresh", (route) =>
    route.fulfill({ status: 200, json: { accessToken: "fake-access-token" } }),
  );
  await page.route("**/auth/me", (route) =>
    route.fulfill({
      status: 200,
      json: {
        ...ME_BASE,
        roles,
        // Decision 157 — the shell greets by the role's display name; a fixture without this
        // renders «This page couldn't load», which reads exactly like a product defect.
        roleNames: roles.map((r) => ({ ar: r, en: r })),
        permissions: permissionsForRoles(roles),
      },
    }),
  );
  await page.route("http://localhost:4000/notifications", (route) =>
    route.fulfill({ status: 200, json: { items: [], total: 0 } }),
  );
}

/** A route that answers only when the test lets it — which is what makes «loading» a STATE. */
function heldRoute(answer: (route: Route) => Promise<void>) {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  return {
    handler: async (route: Route) => {
      await gate;
      await answer(route);
    },
    release,
  };
}

async function expectNoSidewaysScroll(page: Page, what: string) {
  const m = await page.evaluate(() => {
    const col = document.querySelector("[data-app-content]");
    return {
      doc: document.documentElement.scrollWidth,
      inner: window.innerWidth,
      column: col ? col.scrollWidth - col.clientWidth : null,
    };
  });
  expect(m.doc, `${what}: the DOCUMENT scrolls sideways`).toBeLessThanOrEqual(m.inner + 1);
  expect(m.column, `${what}: no [data-app-content] — the shell changed shape`).not.toBeNull();
  expect(m.column, `${what}: the CONTENT COLUMN scrolls sideways`).toBeLessThanOrEqual(1);
}

/** Plain Arabic: Arabic letters, and not one Latin word, code, status or field name. */
async function expectPlainArabic(target: Locator) {
  const text = (await target.innerText()).trim();
  expect(text, "the sentence is empty").not.toBe("");
  expect(text, "no Arabic in the sentence").toMatch(/[\u0600-\u06FF]/);
  expect(text, "a Latin word reached the reader").not.toMatch(/[A-Za-z]{2,}/);
  expect(text, "Arabic-Indic digits — the product prints Western ones").not.toMatch(
    /[\u0660-\u0669]/,
  );
}

const LONG_NAME = Array.from({ length: 12 }, () => "شركة الأردن الأولى للتجارة العامة").join(
  " و",
);

const tabOfRecord = (page: Page, key: string) =>
  page.locator(`[data-record-tabs] [data-tab="${key}"]`);
const tabOfSettings = (page: Page, key: string) =>
  page.locator(`[data-settings-tabs] [data-tab="${key}"]`);

async function openRecordTab(page: Page, key: "follow" | "papers" | "history") {
  await tabOfRecord(page, key).click();
  const pane = page.getByTestId(`claim-tab-${key}`);
  await expect(pane).toBeVisible();
  return pane;
}

const SETTINGS_API = "http://localhost:4000/claim-settings";

/** Everything `/settings/claims` reads, answered — each test overrides the one it is about. */
async function mockSettings(
  page: Page,
  over: {
    papers?: unknown;
    stale?: unknown;
    holders?: unknown;
    users?: unknown;
  } = {},
) {
  await page.route(`${SETTINGS_API}/required-papers`, (route) =>
    route.fulfill({ status: 200, json: over.papers ?? [] }),
  );
  await page.route(`${SETTINGS_API}/stale-limit`, (route) =>
    route.fulfill({ status: 200, json: over.stale ?? { days: null } }),
  );
  await page.route(`${SETTINGS_API}/open-claim-holders`, (route) =>
    route.fulfill({ status: 200, json: over.holders ?? [] }),
  );
  await page.route(`${SETTINGS_API}/assignable-users`, (route) =>
    route.fulfill({ status: 200, json: over.users ?? [] }),
  );
}

/** A reader who holds all three settings codes: the manager's two and the officer's one. */
const SETTINGS_READER = ["BRANCH_DEPARTMENT_MANAGER", "CLAIMS_OFFICER"];

test("the fixture's long name really is two hundred characters", () => {
  // The «very long name» tests below are only as strong as this figure.
  expect(LONG_NAME.length).toBeGreaterThan(200);
});

for (const width of WIDTHS) {
  test.describe(`at ${width}px`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
    });

    // ═══════════════════════════════════════════════════════════════════════════════════════
    // THE LIST — /claims
    // ═══════════════════════════════════════════════════════════════════════════════════════

    test("the list — loading shows a skeleton that says so, then the rows", async ({ page }) => {
      await mockAuth(page, ["CLAIMS_OFFICER"]);
      const held = heldRoute((route) =>
        route.fulfill({
          status: 200,
          json: claimsPage([sentClaim()], { stageCounts: { SENT_TO_COMPANY: 1 } }),
        }),
      );
      await page.route(`${CLAIMS_API}**`, held.handler);
      await page.goto("/claims");

      const list = page.locator('[data-pipeline="claims"]');
      const loading = list.locator('[role="status"]').filter({ hasText: ar("commonLoading") });
      await expect(loading).toBeVisible();
      // ⛔ And nothing is CLAIMED while it loads: no range, no table, no empty sentence.
      await expectAbsentWithin(list, (l) => l.locator("[data-pipeline-paging]"));
      await expectAbsentWithin(list, (l) => l.locator("[data-pipeline-table]"));
      await expectNoSidewaysScroll(page, "list, loading");

      held.release();
      await expect(list.locator("[data-pipeline-row='clm-1']")).toBeVisible();
    });

    test("the list — empty says what belongs there and offers the next step", async ({ page }) => {
      await mockAuth(page, ["CLAIMS_OFFICER"]);
      await page.route(`${CLAIMS_API}**`, (route) =>
        route.fulfill({ status: 200, json: claimsPage([]) }),
      );
      await page.goto("/claims");

      const list = page.locator('[data-pipeline="claims"]');
      await expect(list.getByText(ar("claimsQueueNoneYet"))).toBeVisible();
      // THE NEXT STEP is the act that makes the list non-empty, on the same screen.
      await expect(page.locator("[data-claim-new]")).toHaveText(ar("claimNotifySubmitButton"));
      await expect(page.locator("[data-claim-new]")).toBeEnabled();
      await expectNoSidewaysScroll(page, "list, empty");
    });

    test("the list — a filter that matches nothing says THAT, not «no claims yet»", async ({
      page,
    }) => {
      // Two different empties, and the reader's next step differs: take the filter off.
      await mockAuth(page, ["CLAIMS_OFFICER"]);
      await page.route(`${CLAIMS_API}**`, (route) =>
        route.fulfill({ status: 200, json: claimsPage([]) }),
      );
      await page.goto("/claims?late=1");
      const list = page.locator('[data-pipeline="claims"]');
      await expect(list.getByText(ar("claimsQueueNoneMatch"))).toBeVisible();
      await expectAbsentWithin(list, (l) => l.getByText(ar("claimsQueueNoneYet")));
    });

    test("the list — a failed load is an error in plain Arabic", async ({ page }) => {
      await mockAuth(page, ["CLAIMS_OFFICER"]);
      await page.route(`${CLAIMS_API}**`, (route) =>
        route.fulfill({
          status: 500,
          json: { statusCode: 500, message: "Internal server error" },
        }),
      );
      await page.goto("/claims");
      const alert = page.locator('[data-pipeline="claims"] [role="alert"]');
      await expect(alert).toBeVisible();
      await expectPlainArabic(alert);
      // ⛔ The server's own English sentence is not what the reader is handed.
      await expect(alert).not.toContainText("Internal server error");
      await expectNoSidewaysScroll(page, "list, error");
    });

    test("the list — a 403 is a refusal that names the permission and who grants it", async ({
      page,
    }) => {
      await mockAuth(page, ["CLAIMS_OFFICER"]);
      await page.route(`${CLAIMS_API}**`, (route) =>
        route.fulfill({
          status: 403,
          json: {code: "PERMISSION_IS_NOT_HELD",
            statusCode: 403,
            message: "You do not hold a permission required to perform this action",
          },
        }),
      );
      await page.goto("/claims");
      const alert = page.locator('[data-pipeline="claims"] [role="alert"]');
      // WHICH refusal: the shipped sentence, with THIS screen's act and THIS permission's name.
      await expect(alert).toHaveText(
        ar("permissionRefusal", {
          act: ar("claimsQueueRefusalAct"),
          code: "claim.read",
          name: permissionNameAr("claim.read"),
        }),
      );
      await expectPlainArabic(alert);
      await expectNoSidewaysScroll(page, "list, refused");
    });

    test("the list — two-hundred-character names do not push the page sideways", async ({
      page,
    }) => {
      await mockAuth(page, ["CLAIMS_OFFICER"]);
      const long = sentClaim(
        { customerLegalName: LONG_NAME, policyNumber: "POL-2026-0451" },
        {
          insurerLegalName: LONG_NAME,
          insurerLegalNameAr: LONG_NAME,
          responsible: { userId: "user-2", name: LONG_NAME },
          late: true,
          lateSince: "2026-09-19T00:00:00.000Z",
          daysWaiting: 14,
        },
      );
      await page.route(`${CLAIMS_API}**`, (route) =>
        route.fulfill({
          status: 200,
          json: claimsPage([long], { stageCounts: { SENT_TO_COMPANY: 1 } }),
        }),
      );
      await page.goto("/claims");
      const row = page.locator("[data-pipeline-row='clm-1']");
      await expect(row).toBeVisible();
      // THE WHOLE NAME IS THERE — not truncated to make it fit.
      await expect(row).toContainText(LONG_NAME);
      await expectNoSidewaysScroll(page, "list, long names");
    });

    test("the list — two hundred claims are paged twenty-five at a time, and the next page is asked for", async ({
      page,
    }) => {
      await mockAuth(page, ["CLAIMS_OFFICER"]);
      const pageOf = (n: number): Claim[] =>
        Array.from({ length: 25 }, (_, i) => {
          const index = n * 25 + i + 1;
          return sentClaim({
            id: `clm-${index}`,
            claimNumber: `CLM-2026-${String(index).padStart(4, "0")}`,
          });
        });
      const asked: (string | null)[] = [];
      await page.route(`${CLAIMS_API}**`, (route) => {
        const n = Number(new URL(route.request().url()).searchParams.get("page") ?? "0");
        asked.push(new URL(route.request().url()).searchParams.get("page"));
        return route.fulfill({
          status: 200,
          json: claimsPage(pageOf(n), {
            total: 200,
            page: n,
            pageSize: 25,
            stageCounts: { SENT_TO_COMPANY: 200 },
          }),
        });
      });
      await page.goto("/claims");

      const list = page.locator('[data-pipeline="claims"]');
      const rows = list.locator("[data-pipeline-row]");
      await expect(rows).toHaveCount(25);
      // The range is ABOVE the rows (decision 195/2), in Arabic with Western digits.
      const paging = list.locator('[data-pipeline-paging="above"]');
      await expect(paging).toContainText(
        ar("pagingRange", { from: "1", to: "25", total: "200" }),
      );
      // The strip counts the BOOK, not the page.
      await expect(
        page.getByTestId("pipeline-stage-ALL_OPEN").locator("[data-step-count]"),
      ).toHaveText("200");
      await expectNoSidewaysScroll(page, "list, 200 claims");

      await paging.getByRole("button", { name: ar("pagingNext") }).click();
      await expect(paging).toContainText(
        ar("pagingRange", { from: "26", to: "50", total: "200" }),
      );
      await expect(list.locator("[data-pipeline-row='clm-26']")).toBeVisible();
      await expect(rows).toHaveCount(25);
      expect(asked).toContain("1");
      // The first request sends no `page` at all — the server's default decides.
      expect(asked[0]).toBeNull();
    });

    test("the list — a claim row with no `follow` on the wire still renders, and opens", async ({
      page,
    }) => {
      /*
       * AN OLDER BODY. `follow` is optional on the wire by the type's own comment, so the row
       * must fall back to the three sentences that say «not known» rather than throw.
       */
      await mockAuth(page, ["CLAIMS_OFFICER"]);
      const { follow: _follow, ...older } = sentClaim();
      void _follow;
      await page.route(`${CLAIMS_API}**`, (route) =>
        route.fulfill({
          status: 200,
          json: claimsPage([older as Claim], { stageCounts: { SENT_TO_COMPANY: 1 } }),
        }),
      );
      await page.goto("/claims");

      const row = page.locator("[data-pipeline-row='clm-1']");
      await expect(row).toBeVisible();
      await expect(row).toContainText("CLM-2026-0007");
      await expect(row).toContainText(ar("commonNameNotResolved")); // the company
      await expect(row).toContainText(ar("m10NoResponsible"));
      await expect(row).toContainText(ar("m10NotWaiting"));
      await expectAbsentWithin(row, (r) => r.locator("[data-claim-late]"));

      // And the row's own side panel opens on it, with the way to the record.
      await row.locator("[data-pipeline-name='clm-1']").click();
      await expect(page.locator("[data-claim-detail-link='clm-1']")).toBeVisible();
    });

    // ═══════════════════════════════════════════════════════════════════════════════════════
    // THE RECORD — /claims/[id]
    // ═══════════════════════════════════════════════════════════════════════════════════════

    test("the record — loading shows a skeleton that says so, then the claim", async ({ page }) => {
      await mockAuth(page, ["CLAIMS_OFFICER"]);
      const held = heldRoute((route) =>
        route.fulfill({ status: 200, json: claimFile(sentClaim()) }),
      );
      await page.route(CLAIM_FILE_URL, held.handler);
      await page.goto("/claims/clm-1");

      const main = page.locator("main");
      const loading = main.locator('[role="status"]').filter({ hasText: ar("commonLoading") });
      await expect(loading).toBeVisible();
      await expectAbsentWithin(main, (m) => m.locator("[data-record-head]"));
      await expectNoSidewaysScroll(page, "record, loading");

      held.release();
      await expect(page.getByTestId("claim-next-step")).toBeVisible();
      await expectAbsentWithin(main, (m) =>
        m.locator('[role="status"]').filter({ hasText: ar("commonLoading") }),
      );
    });

    test("the record — a claim with nothing on it yet says so in every block, and names the next step", async ({
      page,
    }) => {
      /*
       * THE RECORD'S EMPTY STATE is a claim just reported: not sent, no decision, nobody told, no
       * papers, no list of required papers, no adjuster. Each block SAYS it is empty, and the
       * next step is one sentence with its act under it.
       *
       * The reader holds the manager's code too, so the «write the list» link — the next step of
       * an office with no required-papers list — is offered.
       */
      await mockAuth(page, ["CLAIMS_OFFICER", "BRANCH_DEPARTMENT_MANAGER"]);
      await page.route(CLAIM_FILE_URL, (route) =>
        route.fulfill({ status: 200, json: claimFile(lightClaim()) }),
      );
      await page.goto("/claims/clm-1");

      const next = page.getByTestId("claim-next-step");
      await expect(next).toHaveAttribute("data-claim-next", "SEND_TO_COMPANY");
      await expect(next).toContainText(ar("m10NextSend"));
      await expect(next.getByTestId("claim-act-send")).toBeEnabled();
      await expect(next.getByTestId("claim-act-send")).toHaveText(ar("m10ActSend"));

      await expect(page.getByTestId("claim-company")).toContainText(ar("m10NotSentLine"));
      await expect(page.getByTestId("claim-decision")).toContainText(ar("m10DecisionNone"));
      await expectNoSidewaysScroll(page, "record, empty, follow tab");

      const papers = await openRecordTab(page, "papers");
      const required = papers.getByTestId("claim-required-papers");
      await expect(required).toContainText(ar("m10PapersNoList"));
      await expect(required.getByRole("link", { name: ar("m10PapersWriteList") })).toHaveAttribute(
        "href",
        "/settings/claims",
      );
      await expect(papers.getByTestId("claim-uploaded-papers")).toContainText(ar("m10PapersNone"));
      await expect(papers.getByTestId("claim-adjuster")).toContainText(ar("m10AdjNone"));
      // The vehicle periods are for VEHICLE claims: a property claim does not carry the block.
      await expectAbsentWithin(papers, (p) => p.getByTestId("claim-motor-reference"));
      await expectNoSidewaysScroll(page, "record, empty, papers tab");

      const history = await openRecordTab(page, "history");
      await expect(history.getByTestId("claim-status-history")).toBeVisible();
      await expectNoSidewaysScroll(page, "record, empty, history tab");
    });

    test("the record — the «write the list» link is not offered to a reader who cannot write it", async ({
      page,
    }) => {
      // A control a role cannot use does not exist on their screen (directive, rule 2).
      await mockAuth(page, ["CLAIMS_OFFICER"]);
      await page.route(CLAIM_FILE_URL, (route) =>
        route.fulfill({ status: 200, json: claimFile(lightClaim()) }),
      );
      await page.goto("/claims/clm-1");
      const papers = await openRecordTab(page, "papers");
      const required = papers.getByTestId("claim-required-papers");
      await expect(required).toContainText(ar("m10PapersNoList"));
      await expectAbsentWithin(required, (r) => r.locator('a[href="/settings/claims"]'));
    });

    test("the record — a failed load is an error in plain Arabic", async ({ page }) => {
      await mockAuth(page, ["CLAIMS_OFFICER"]);
      await page.route(CLAIM_FILE_URL, (route) =>
        route.fulfill({
          status: 500,
          json: { statusCode: 500, message: "Internal server error" },
        }),
      );
      await page.goto("/claims/clm-1");
      const alert = page.locator('main [role="alert"]');
      await expect(alert).toBeVisible();
      await expectPlainArabic(alert);
      await expect(alert).not.toContainText("Internal server error");
      await expectNoSidewaysScroll(page, "record, error");
    });

    test("the record — a 403 is a refusal that names the permission, not «something went wrong»", async ({
      page,
    }) => {
      /*
       * THE GATE'S FOURTH STATE. A reader refused the record has to be told it is a REFUSAL and
       * which permission is missing — the list beside it does (`permissionRefusal`, `claim.read`).
       * «حدث خطأ ما — حاول مرة أخرى» tells him to retry something that will never work.
       */
      await mockAuth(page, ["CLAIMS_OFFICER"]);
      await page.route(CLAIM_FILE_URL, (route) =>
        route.fulfill({
          status: 403,
          json: {code: "PERMISSION_IS_NOT_HELD",
            statusCode: 403,
            message: "You do not hold a permission required to perform this action",
          },
        }),
      );
      await page.goto("/claims/clm-1");
      const alert = page.locator('main [role="alert"]');
      await expect(alert).toBeVisible();
      await expectPlainArabic(alert);
      await expect(alert).toContainText(permissionNameAr("claim.read"));
      await expect(alert).not.toHaveText(ar("authGenericError"));
      await expectNoSidewaysScroll(page, "record, refused");
    });

    test("the record — two-hundred-character names do not push any tab sideways", async ({
      page,
    }) => {
      await mockAuth(page, ["CLAIMS_OFFICER", "BRANCH_DEPARTMENT_MANAGER"]);
      const d = decision({ companyReason: LONG_NAME, hasPaper: true, paperFileName: "قرار.pdf" });
      const claim = decidedClaim(
        { customerLegalName: LONG_NAME },
        {
          insurerLegalName: LONG_NAME,
          insurerLegalNameAr: LONG_NAME,
          responsible: { userId: "user-2", name: LONG_NAME },
          decisions: [d],
          decisionInForce: d,
          customerToldOfDecisionInForce: true,
          notices: [notice({ toldByName: LONG_NAME, whatWasTold: LONG_NAME })],
          responsibleChanges: [
            {
              fromName: LONG_NAME,
              toName: LONG_NAME,
              reason: LONG_NAME,
              changedByName: LONG_NAME,
              changedAt: "2026-09-10T08:00:00.000Z",
            },
          ],
        },
      );
      const file = claimFile(claim, {
        papers: {
          lineFamily: "property",
          required: [{ id: "req-1", title: LONG_NAME, isMedical: true, received: false }],
          missing: 1,
          uploaded: [
            {
              id: "pap-1",
              title: LONG_NAME,
              fileName: "ورقة.pdf",
              isMedical: false,
              hasFile: true,
              canOpen: true,
              requiredPaperId: null,
              uploadedAt: "2026-09-09T08:00:00.000Z",
            },
          ],
        },
        adjuster: {
          name: LONG_NAME,
          firm: LONG_NAME,
          licenceNumber: "LA-2025-118",
          licenceExpiresOn: "2026-06-30T00:00:00.000Z",
          licenceExpired: true,
        },
      });
      await page.route(CLAIM_FILE_URL, (route) => route.fulfill({ status: 200, json: file }));
      await page.goto("/claims/clm-1");

      // The head carries the company, the customer and the responsible employee — all three long.
      await expect(page.locator("[data-record-facts]")).toContainText(LONG_NAME);
      await expect(page.getByTestId("claim-company")).toContainText(LONG_NAME);
      await expectNoSidewaysScroll(page, "record, long names, follow tab");

      const papers = await openRecordTab(page, "papers");
      await expect(papers.locator("[data-claim-paper='pap-1']")).toContainText(LONG_NAME);
      await expect(papers.getByTestId("claim-adjuster-expired")).toBeVisible();
      await expectNoSidewaysScroll(page, "record, long names, papers tab");

      const history = await openRecordTab(page, "history");
      await expect(history.getByTestId("claim-responsible-changes")).toContainText(LONG_NAME);
      await expectNoSidewaysScroll(page, "record, long names, history tab");
    });

    // ═══════════════════════════════════════════════════════════════════════════════════════
    // THE OFFICE'S OWN SETTINGS — /settings/claims
    // ═══════════════════════════════════════════════════════════════════════════════════════

    test("settings — each tab shows a skeleton while its own read is in flight", async ({ page }) => {
      await mockAuth(page, SETTINGS_READER);
      await mockSettings(page);
      const papers = heldRoute((route) => route.fulfill({ status: 200, json: [] }));
      const stale = heldRoute((route) => route.fulfill({ status: 200, json: { days: null } }));
      const holders = heldRoute((route) => route.fulfill({ status: 200, json: [] }));
      await page.route(`${SETTINGS_API}/required-papers`, papers.handler);
      await page.route(`${SETTINGS_API}/stale-limit`, stale.handler);
      await page.route(`${SETTINGS_API}/open-claim-holders`, holders.handler);
      await page.goto("/settings/claims");

      const main = page.locator("main");
      const loading = main.locator('[role="status"]').filter({ hasText: ar("commonLoading") });
      await expect(tabOfSettings(page, "papers")).toBeVisible();
      await expect(loading).toBeVisible();
      await expectAbsentWithin(main, (m) => m.getByTestId("claim-settings-papers"));
      await expectNoSidewaysScroll(page, "settings, loading");

      await tabOfSettings(page, "stale").click();
      await expect(loading).toBeVisible();
      await expectAbsentWithin(main, (m) => m.getByTestId("claim-settings-stale"));

      await tabOfSettings(page, "handover").click();
      await expect(loading).toBeVisible();

      // Released one at a time: a tab's content arrives when ITS read does.
      holders.release();
      await expect(main.getByText(ar("m10HoNoHolders"))).toBeVisible();
      stale.release();
      await tabOfSettings(page, "stale").click();
      await expect(main.getByTestId("claim-settings-stale")).toBeVisible();
      papers.release();
      await tabOfSettings(page, "papers").click();
      await expect(main.getByTestId("claim-settings-papers")).toBeVisible();
    });

    test("settings — an office that has written nothing sees three honest empties, each with its next step", async ({
      page,
    }) => {
      await mockAuth(page, SETTINGS_READER);
      await mockSettings(page);
      await page.goto("/settings/claims");

      /*
       * PAPERS — no list is invented for the office (item 11): every line of insurance says it
       * has none yet, and the next step is the create button at the top edge.
       */
      const papers = page.getByTestId("claim-settings-papers");
      await expect(papers).toBeVisible();
      const families = papers.locator("[data-claim-family]");
      expect(await anchoredCount(families)).toBe(6);
      for (let i = 0; i < 6; i += 1) {
        await expect(families.nth(i)).toContainText(ar("m10SetFamEmpty"));
      }
      const add = page.getByTestId("required-paper-add");
      await expect(add).toHaveText(ar("m10SetAddPaper"));
      await expect(add).toBeEnabled();
      await expectNoSidewaysScroll(page, "settings, empty, papers");

      /* STALE — no limit means NO claim is marked, said in words; the box to set one is there. */
      await tabOfSettings(page, "stale").click();
      const stale = page.getByTestId("claim-settings-stale");
      await expect(stale.getByTestId("claim-stale-now")).toHaveText(ar("m10StaleNoLimit"));
      await expect(stale.getByTestId("claim-stale-days")).toHaveValue("");
      await expect(stale.getByTestId("claim-stale-save")).toBeEnabled();
      await expectNoSidewaysScroll(page, "settings, empty, stale");

      /* HAND-OVER — nobody holds an open claim, so there is nothing to pass on, and it says so. */
      await tabOfSettings(page, "handover").click();
      await expect(page.locator("main").getByText(ar("m10HoNoHolders"))).toBeVisible();
      await expectAbsentWithin(page.locator("main"), (m) =>
        m.getByTestId("claim-settings-handover"),
      );
      await expectNoSidewaysScroll(page, "settings, empty, hand-over");
    });

    test("settings — a failed read is an error in plain Arabic, on the tab it belongs to", async ({
      page,
    }) => {
      await mockAuth(page, SETTINGS_READER);
      await mockSettings(page);
      const fail = (route: Route) =>
        route.fulfill({
          status: 500,
          json: { statusCode: 500, message: "Internal server error" },
        });
      await page.route(`${SETTINGS_API}/required-papers`, fail);
      await page.route(`${SETTINGS_API}/stale-limit`, fail);
      await page.route(`${SETTINGS_API}/open-claim-holders`, fail);
      await page.goto("/settings/claims");

      const alert = page.locator('main [role="alert"]');
      for (const key of ["papers", "stale", "handover"]) {
        await tabOfSettings(page, key).click();
        await expect(alert, `the ${key} tab`).toBeVisible();
        await expectPlainArabic(alert);
        await expect(alert).not.toContainText("Internal server error");
        await expectNoSidewaysScroll(page, `settings, error, ${key}`);
      }
    });

    test("settings — a reader who holds none of the three codes is told so, and is asked for nothing", async ({
      page,
    }) => {
      /*
       * THE REFUSAL, AND ITS REASON. ⚠️ And the screen does not ASK on that reader's behalf: a
       * request the api would refuse is not sent (module 5's rule — assert the REQUEST, not the
       * pixels).
       */
      await mockAuth(page, ["FINANCE_COLLECTIONS_OFFICER"]);
      const asked: string[] = [];
      await page.route(`${SETTINGS_API}/**`, (route) => {
        asked.push(route.request().url());
        return route.fulfill({ status: 403, json: { code: "PERMISSION_IS_NOT_HELD", statusCode: 403, message: "forbidden" } });
      });
      await page.goto("/settings/claims");

      const alert = page.locator('main [role="alert"]');
      await expect(alert).toHaveText(ar("m10SetNoTab"));
      await expectPlainArabic(alert);
      await expectAbsentWithin(page.locator("main"), (m) => m.locator("[data-settings-tabs]"));
      expect(asked).toEqual([]);
      await expectNoSidewaysScroll(page, "settings, refused");
    });

    test("settings — a 403 from the api on a tab is a refusal with its reason, not «something went wrong»", async ({
      page,
    }) => {
      // The screen offered the tab and the server refused it: the reader is owed WHICH permission.
      await mockAuth(page, SETTINGS_READER);
      await mockSettings(page);
      await page.route(`${SETTINGS_API}/required-papers`, (route) =>
        route.fulfill({
          status: 403,
          json: {code: "PERMISSION_IS_NOT_HELD",
            statusCode: 403,
            message: "You do not hold a permission required to perform this action",
          },
        }),
      );
      await page.goto("/settings/claims");
      const alert = page.locator('main [role="alert"]');
      await expect(alert).toBeVisible();
      await expectPlainArabic(alert);
      await expect(alert).not.toHaveText(ar("authGenericError"));
      const text = await alert.innerText();
      expect(
        [
          permissionNameAr("claim.required-papers.manage"),
          permissionNameAr("claim.read"),
        ].some((name) => text.includes(name)),
        `the refusal names neither permission that opens this tab: «${text}»`,
      ).toBe(true);
    });

    test("settings — a reader with `claim.read` alone reads the list and the limit, and is told why he cannot change them", async ({
      page,
    }) => {
      /*
       * SALES holds `claim.read` and none of the three settings codes: two tabs, both read-only,
       * and no third. ⛔ No add button, no remove button, no limit box — and the limit's tab says
       * which permission changes it, by its Arabic name.
       */
      await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
      await mockSettings(page, {
        papers: [
          {
            lineFamily: "motor",
            papers: [{ id: "req-1", title: "تقرير الشرطة", isMedical: false }],
          },
        ],
        stale: { days: 30 },
      });
      await page.goto("/settings/claims");

      const main = page.locator("main");
      const papers = page.getByTestId("claim-settings-papers");
      await expect(papers.locator("[data-required-paper='req-1']")).toContainText("تقرير الشرطة");
      await expectAbsentWithin(main, (m) => m.getByTestId("required-paper-add"));
      await expectAbsentWithin(papers, (p) => p.locator("[data-testid^='required-paper-remove-']"));
      await expectAbsentWithin(main, (m) => m.locator('[data-settings-tabs] [data-tab="handover"]'));

      await tabOfSettings(page, "stale").click();
      const stale = page.getByTestId("claim-settings-stale");
      await expect(stale.getByTestId("claim-stale-now")).toHaveText(
        ar("m10StaleNow", { الأيام: 30 }),
      );
      await expect(stale).toContainText(
        ar("m10StaleReadOnly", { الصلاحية: permissionNameAr("claim.followup.manage") }),
      );
      await expectAbsentWithin(stale, (s) => s.getByTestId("claim-stale-days"));
      await expectNoSidewaysScroll(page, "settings, read-only");
    });

    test("settings — two-hundred-character names do not push any tab sideways", async ({ page }) => {
      await mockAuth(page, SETTINGS_READER);
      await mockSettings(page, {
        papers: [
          {
            lineFamily: "medical",
            papers: [{ id: "req-1", title: LONG_NAME, isMedical: true }],
          },
        ],
        stale: { days: 30 },
        holders: [
          { id: "user-2", fullName: LONG_NAME, openClaims: 12, openRequests: 2, isActive: false },
          { id: "user-3", fullName: "سامي خوري", openClaims: 3, openRequests: 0, isActive: true },
        ],
        users: [
          { id: "user-3", fullName: LONG_NAME, openClaims: 3 },
          { id: "user-4", fullName: "رنا عيسى", openClaims: 0 },
        ],
      });
      await page.goto("/settings/claims");

      await expect(page.locator("[data-required-paper='req-1']")).toContainText(LONG_NAME);
      await expectNoSidewaysScroll(page, "settings, long names, papers");

      await tabOfSettings(page, "handover").click();
      const handover = page.getByTestId("claim-settings-handover");
      await expect(handover).toBeVisible();
      // An employee who LEFT is in the «from» list and is marked — that is who the tab is for.
      await expect(handover.getByTestId("claim-handover-from").locator("option")).toContainText([
        ar("m10ChooseOne"),
        ar("m16oHoPersonLeft", { الاسم: LONG_NAME, المطالبات: 12, الطلبات: 2 }),
        ar("m16oHoPerson", { الاسم: "سامي خوري", المطالبات: 3, الطلبات: 0 }),
      ]);
      await expectNoSidewaysScroll(page, "settings, long names, hand-over");
    });
  });
}

// ═══════════════════════════════════════════════════════════════════════════════════════════
// EVERY DISABLED ACT SAYS WHY
// ═══════════════════════════════════════════════════════════════════════════════════════════

/*
 * `ClaimFollowRecord`'s own rule: «EVERY ACT A READER MAY NOT PERFORM IS STILL NAMED, with the
 * reason under it — the missing permission by its Arabic name, or the step that has to come
 * first. A button that is simply absent tells an employee nothing about why the claim is not
 * moving.»
 *
 * Held two ways. The WALKER reads every `[data-claim-act]` on the pane and asserts the pair
 * without knowing which acts exist — so an act added later is covered the day it lands. The NAMED
 * expectations then pin WHICH reason, because a walker alone would pass on a screen that gave
 * every disabled button the same sentence.
 */
async function expectEveryActIsPressableOrSaysWhy(pane: Locator): Promise<Record<string, string | null>> {
  const acts = pane.locator("[data-claim-act]");
  const count = await anchoredCount(acts);
  expect(count, "the pane offers no act at all — nothing was checked").toBeGreaterThan(0);
  const seen: Record<string, string | null> = {};
  for (let i = 0; i < count; i += 1) {
    const act = acts.nth(i);
    const kind = (await act.getAttribute("data-claim-act")) ?? "";
    const button = act.getByTestId(`claim-act-${kind}`);
    await expect(button, `act «${kind}» has no button`).toBeVisible();
    await expectPlainArabic(button);
    if (await button.isDisabled()) {
      const reason = act.locator(`[data-claim-act-reason="${kind}"]`);
      await expect(reason, `act «${kind}» is disabled and says nothing`).toBeVisible();
      await expectPlainArabic(reason);
      seen[kind] = (await reason.innerText()).trim();
    } else {
      // ⛔ And an act that CAN be pressed carries no reason — a reason under a working button
      // would teach the reader to ignore the sentence.
      await expectAbsentWithin(act, (a) => a.locator("[data-claim-act-reason]"));
      seen[kind] = null;
    }
  }
  return seen;
}

const noCode = (code: string) => ar("m10WhyNoCode", { الصلاحية: permissionNameAr(code) });

for (const width of WIDTHS) {
  test.describe(`every disabled act says why, at ${width}px`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
    });

    test("a manager who may only reassign is told, act by act, which permission each one needs", async ({
      page,
    }) => {
      // BRANCH_DEPARTMENT_MANAGER: `claim.read`, `claim.reassign`, `claim.required-papers.manage`.
      await mockAuth(page, ["BRANCH_DEPARTMENT_MANAGER"]);
      await page.route(CLAIM_FILE_URL, (route) =>
        route.fulfill({ status: 200, json: claimFile(sentClaim()) }),
      );
      await page.goto("/claims/clm-1");

      const follow = await openRecordTab(page, "follow");
      expect(await expectEveryActIsPressableOrSaysWhy(follow)).toEqual({
        decision: noCode("claim.decision.record"),
        asked: noCode("claim.document"),
        complete: noCode("claim.document"),
        // A step that has to come first outranks a missing permission: it is true for everybody.
        tell: ar("m10WhyTellNeedsDecision"),
        reassign: null,
        close: noCode("claim.close"),
      });
      await expectNoSidewaysScroll(page, "disabled acts, manager, follow");

      const papers = await openRecordTab(page, "papers");
      expect(await expectEveryActIsPressableOrSaysWhy(papers)).toEqual({
        upload: noCode("claim.document"),
        adjuster: noCode("claim.adjuster.record"),
      });
      await expectNoSidewaysScroll(page, "disabled acts, manager, papers");
    });

    test("a claims officer on a claim not yet sent is told which step comes first", async ({
      page,
    }) => {
      await mockAuth(page, ["CLAIMS_OFFICER"]);
      await page.route(CLAIM_FILE_URL, (route) =>
        route.fulfill({ status: 200, json: claimFile(lightClaim()) }),
      );
      await page.goto("/claims/clm-1");

      const follow = await openRecordTab(page, "follow");
      expect(await expectEveryActIsPressableOrSaysWhy(follow)).toEqual({
        send: null,
        decision: ar("m10WhyDecisionNeedsSend"),
        tell: ar("m10WhyTellNeedsDecision"),
        reassign: noCode("claim.reassign"),
        // Closing a claim the company never decided is allowed — with a reason, in the panel.
        close: null,
      });

      const papers = await openRecordTab(page, "papers");
      expect(await expectEveryActIsPressableOrSaysWhy(papers)).toEqual({
        upload: null,
        adjuster: null,
      });
    });

    test("a decided claim says the customer must be told before it is closed", async ({ page }) => {
      await mockAuth(page, ["CLAIMS_OFFICER", "BRANCH_DEPARTMENT_MANAGER"]);
      await page.route(CLAIM_FILE_URL, (route) =>
        route.fulfill({ status: 200, json: claimFile(decidedClaim()) }),
      );
      await page.goto("/claims/clm-1");

      const follow = await openRecordTab(page, "follow");
      expect(await expectEveryActIsPressableOrSaysWhy(follow)).toEqual({
        tell: null,
        correct: null,
        reassign: null,
        close: ar("m10WhyCloseNeedsTold"),
        // Decision 229 answer 5 — the second way out, for a customer who cannot be reached.
        closeUnreached: null,
      });
    });

    test("on a closed claim every act that remains says the claim is closed", async ({ page }) => {
      // Both roles together, so «closed» is the ONLY reason any of these could be disabled.
      await mockAuth(page, ["CLAIMS_OFFICER", "BRANCH_DEPARTMENT_MANAGER"]);
      const d = decision();
      const closed = lightClaim({
        status: "CLOSED",
        closedAt: "2026-10-02T09:00:00.000Z",
        follow: followFacts({
          sentToCompanyOn: "2026-09-08T00:00:00.000Z",
          decisions: [d],
          decisionInForce: d,
          notices: [notice()],
          customerToldOfDecisionInForce: true,
          nextStep: null,
        }),
      });
      await page.route(CLAIM_FILE_URL, (route) =>
        route.fulfill({ status: 200, json: claimFile(closed) }),
      );
      await page.goto("/claims/clm-1");

      const follow = await openRecordTab(page, "follow");
      await expect(page.getByTestId("claim-next-step")).toHaveAttribute("data-claim-next", "NONE");
      await expect(page.getByTestId("claim-next-step")).toContainText(ar("m10NextNone"));
      const followActs = await expectEveryActIsPressableOrSaysWhy(follow);
      // Decision 231 — the ONE act a closed claim takes is the one that opens it again.
      expect(Object.keys(followActs).sort()).toEqual(["correct", "reassign", "reopen", "tell"]);
      for (const [kind, reason] of Object.entries(followActs)) {
        expect(reason, kind).toBe(kind === "reopen" ? null : ar("m10WhyClosed"));
      }

      const papers = await openRecordTab(page, "papers");
      expect(await expectEveryActIsPressableOrSaysWhy(papers)).toEqual({
        upload: ar("m10WhyClosed"),
        adjuster: ar("m10WhyClosed"),
      });
      await expectNoSidewaysScroll(page, "disabled acts, closed");
    });
  });
}

// ═══════════════════════════════════════════════════════════════════════════════════════════
// A WIRE PAYLOAD MISSING A PART DOES NOT TAKE THE RECORD DOWN
// ═══════════════════════════════════════════════════════════════════════════════════════════

function without<T extends object, K extends keyof T>(value: T, key: K): Omit<T, K> {
  const copy = { ...value };
  delete copy[key];
  return copy;
}

const FULL: ClaimFile = claimFile(sentClaim(), {
  decisionPeriod: {
    applies: true,
    days: 14,
    papersCompleteOn: null,
    lastDay: null,
    daysElapsed: null,
    passed: false,
    sourceReference: "تعليمات مطالبات المركبات",
  },
  motorReference: [
    {
      code: "MOTOR_CLAIM_DECISION_DAYS",
      name: "مهلة ردّ الشركة",
      kind: "CALENDAR_DAYS",
      value: "14",
      sourceReference: "تعليمات مطالبات المركبات",
    },
  ],
});

const OLDER_BODIES: { name: string; body: unknown }[] = [
  { name: "the claim has no `follow`", body: { ...FULL, claim: without(FULL.claim, "follow") } },
  { name: "the file has no `papers`", body: without(FULL, "papers") },
  { name: "the file has no `motorReference`", body: without(FULL, "motorReference") },
  {
    name: "`decisionPeriod` has no `applies`",
    body: { ...FULL, decisionPeriod: without(FULL.decisionPeriod, "applies") },
  },
  {
    name: "none of the four, and no `stale`, `adjuster` or `decisionPeriod` either",
    body: { claim: without(FULL.claim, "follow") },
  },
];

for (const { name, body } of OLDER_BODIES) {
  test(`an older body — ${name} — still renders the record and all three tabs`, async ({
    page,
  }) => {
    await mockAuth(page, ["CLAIMS_OFFICER", "BRANCH_DEPARTMENT_MANAGER"]);
    await page.route(CLAIM_FILE_URL, (route) => route.fulfill({ status: 200, json: body }));
    await page.goto("/claims/clm-1");

    // The head rendered: the claim is named and its state is worded.
    await expect(
      page.getByRole("heading", { name: ar("claimsDetailHeading", { name: "CLM-2026-0007" }) }),
    ).toBeVisible();
    await expect(page.locator("[data-record-status]")).toHaveText(ar("m10StateSent"));

    const follow = await openRecordTab(page, "follow");
    await expect(follow.getByTestId("claim-next-step")).toBeVisible();
    await expect(follow.getByTestId("claim-company")).toBeVisible();
    await expect(follow.getByTestId("claim-fourteen")).toBeVisible();
    await expect(follow.getByTestId("claim-decision")).toBeVisible();
    await expect(follow.getByTestId("claim-customer")).toBeVisible();
    await expect(follow.getByTestId("claim-responsible")).toBeVisible();

    const papers = await openRecordTab(page, "papers");
    await expect(papers.getByTestId("claim-required-papers")).toBeVisible();
    await expect(papers.getByTestId("claim-uploaded-papers")).toBeVisible();
    await expect(papers.getByTestId("claim-adjuster")).toBeVisible();

    const history = await openRecordTab(page, "history");
    await expect(history.getByTestId("claim-status-history")).toBeVisible();

    // And an act panel still opens on it: the record is usable, not merely drawn.
    await openRecordTab(page, "follow");
    await page.getByTestId("claim-act-reassign").click();
    await expect(page.getByTestId("claim-act-panel")).toBeVisible();
  });
}

test("the full body — the fourteen days and the vehicle periods are shown when the wire carries them", async ({
  page,
}) => {
  /*
   * NON-VACUITY for the five tests above: the SAME record with nothing removed shows the two
   * blocks the removed parts feed, so «it still renders» was not «it never rendered them».
   */
  await mockAuth(page, ["CLAIMS_OFFICER"]);
  await page.route(CLAIM_FILE_URL, (route) => route.fulfill({ status: 200, json: FULL }));
  await page.goto("/claims/clm-1");

  const fourteen = page.getByTestId("claim-fourteen");
  await expect(fourteen).toContainText(ar("m10FourteenHeading", { الأيام: 14 }));
  await expect(fourteen.locator("[data-claim-fourteen-state]")).toHaveAttribute(
    "data-claim-fourteen-state",
    "not-started",
  );
  await expect(fourteen).toContainText(ar("m10FourteenNotStarted"));

  const papers = await openRecordTab(page, "papers");
  const motor = papers.getByTestId("claim-motor-reference");
  await expect(motor).toContainText(ar("m10MotorNote"));
  await expect(motor.locator("[data-claim-motor='MOTOR_CLAIM_DECISION_DAYS']")).toContainText(
    ar("m10UnitCalendarDays", { العدد: 14 }),
  );
});

test("settings — an older or empty body on each of its reads does not take the screen down", async ({
  page,
}) => {
  await mockAuth(page, SETTINGS_READER);
  await mockSettings(page, {
    // A group with no `papers`, and a family the screen does not know.
    papers: [{ lineFamily: "motor" }, { lineFamily: "aviation", papers: [] }],
    stale: {},
    holders: [{ id: "user-2", fullName: "سامي خوري", openClaims: 2, openRequests: 1, isActive: true }],
    users: null,
  });
  await page.goto("/settings/claims");

  await expect(page.getByTestId("claim-settings-papers")).toBeVisible();
  await expect(page.locator("[data-claim-family='motor']")).toContainText(ar("m10SetFamEmpty"));

  await tabOfSettings(page, "stale").click();
  await expect(page.getByTestId("claim-stale-now")).toHaveText(ar("m10StaleNoLimit"));

  await tabOfSettings(page, "handover").click();
  await expect(page.getByTestId("claim-settings-handover")).toBeVisible();
  await expect(page.getByTestId("claim-handover-to").locator("option")).toHaveCount(1);
});

// ═══════════════════════════════════════════════════════════════════════════════════════════
// THE DAY HOME'S THREE CLAIM ROWS
// ═══════════════════════════════════════════════════════════════════════════════════════════

test("the day home words its three claim rows, and each opens the list filtered to what it counted", async ({
  page,
}) => {
  /*
   * `GET /home` gained three work kinds. `WORK_LABEL` and `WORK_ACT` are total maps, so a kind
   * with no word cannot compile — what a test adds is that the word is the RIGHT one for each
   * row, and that the row's link lands on a list showing the same claims the figure counted.
   * The hrefs are the server's own (`home.config.ts`), copied here as the api sends them.
   */
  await mockAuth(page, ["CLAIMS_OFFICER"]);
  await page.route("http://localhost:4000/home", (route) =>
    route.fulfill({
      status: 200,
      json: {
        work: [
          {
            kind: "claim_decided_customer_not_told",
            count: 2,
            href: "/claims?stage=COMPANY_DECIDED",
            severity: "action",
          },
          { kind: "claim_mine_open", count: 5, href: "/claims?responsible=me", severity: "action" },
          { kind: "claim_company_late", count: 1, href: "/claims?late=1", severity: "action" },
        ],
        figures: [],
        create: [],
        bookWide: [],
      },
    }),
  );
  const seen: string[] = [];
  await page.route(`${CLAIMS_API}**`, (route) => {
    seen.push(route.request().url());
    return route.fulfill({ status: 200, json: claimsPage([]) });
  });
  await page.goto("/");

  const queue = page.locator("[data-home-queue]");
  await expect(queue).toBeVisible();
  const rows: [string, TranslationKey, TranslationKey, string][] = [
    ["claim_decided_customer_not_told", "m10HomeDecidedNotTold", "m10HomeActTell", "/claims?stage=COMPANY_DECIDED"],
    ["claim_mine_open", "m10HomeMyClaims", "m10HomeActMine", "/claims?responsible=me"],
    ["claim_company_late", "m10HomeLateClaims", "m10HomeActLate", "/claims?late=1"],
  ];
  for (const [kind, label, act, href] of rows) {
    const row = queue.locator(`[data-queue-row="${kind}"]`);
    await expect(row).toContainText(ar(label));
    await expect(row.locator(`[data-queue-act="${kind}"]`)).toContainText(ar(act));
    await expect(row).toHaveAttribute("href", href);
    await expectPlainArabic(row);
  }
  await expectNoSidewaysScroll(page, "home, three claim rows");

  // FOLLOW ONE: the late row lands on the list with the late filter ON and SENT.
  await queue.locator('[data-queue-row="claim_company_late"]').click();
  await expect(page).toHaveURL(/\/claims\?late=1$/);
  await expect(page.locator("[data-claim-alert-filter]")).toHaveValue("true");
  await expect.poll(() => seen.some((u) => u.includes("late=true"))).toBe(true);
  expect(seen.every((u) => u.includes("late=true"))).toBe(true);
});
