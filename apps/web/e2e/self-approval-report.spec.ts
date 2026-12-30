import { expect, test, type Page } from "@playwright/test";
import { permissionsForRoles } from "./fixtures/role-permissions";
import {
  anchoredAttributes,
  anchoredTexts,
  expectNone,
} from "./support/anchored";

/**
 * PART 4 STEP 6 — the self-approval report on screen, which is the shipping gate for COMBINED mode.
 *
 * The API spec proves the ORDERING against a real database. This proves the part only a browser can: that the
 * access row is FLAGGED and not merely first, that "nobody has done this" and "the report could not be read"
 * are different things on the page, and that one half failing does not blank the other.
 *
 * The empty state lives here rather than in the api e2e on purpose: db-test is cumulative and an office with
 * no declared acts is a state that database cannot be in, so the only place that claim can be tested honestly
 * is where the response is constructed.
 */

const ME_BASE = {
  id: "user-1",
  email: "compliance@ibms.test",
  fullName: "Compliance Officer",
  languagePreference: "EN",
  mfaEnabled: false,
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
  dutySegregationMode: "SEGREGATED",
};

/** The silent-self-approval scan, which should always find nothing. Mocked minimally so the page renders. */
const SCAN = {
  generatedAt: "2026-09-26T08:00:00.000Z",
  pairsScanned: 16,
  totalRowsChecked: 512,
  violations: [],
  // `byPair`, not `pairs`, and every field the table reads. A mock whose SHAPE differs from the endpoint's
  // crashes the component — which surfaces as Chrome's own "This page couldn't load", not a React error
  // boundary, and looks nothing like a wrong fixture. Third time this project has been bitten by it.
  byPair: [
    {
      entityType: "KYCRecord",
      pairLabel: "createdByUserId / approvedByUserId",
      rowsChecked: 40,
      violationCount: 0,
      dbCheckConstraint: "KYCRecord_maker_checker_distinct",
      dormant: false,
      truncated: false,
    },
  ],
};

const ACCESS_ROW = {
  id: "act-access",
  actorUserId: "user-9",
  actorName: "Shouq Al Maharbah",
  at: "2026-03-01T09:00:00.000Z",
  entity: "AccessRecertificationItem",
  entityId: "item-1",
  pair: "AccessRecertificationItem_maker_checker_distinct",
  // OWNER DECISION 242 — the wire carries the registry's own key for the pair and each role as the
  // office named it. The first role is one the office defined; the second is one of the eleven.
  pairLabel: "subjectUserId / reviewerUserId",
  reason: "The only person in this office reviewed her own access.",
  roles: ["OFFICE_ADMINISTRATOR", "BRANCH_DEPARTMENT_MANAGER"],
  roleNames: [
    { name: "OFFICE_ADMINISTRATOR", nameAr: "مدير المكتب", nameEn: "Office administrator" },
    {
      name: "BRANCH_DEPARTMENT_MANAGER",
      nameAr: "مدير فرع المكتب أو القسم",
      nameEn: "Branch / Department Manager",
    },
  ],
  hatAmbiguous: true,
  accessSelfReview: true,
};
const REFUND_ROW = {
  id: "act-refund",
  actorUserId: "user-9",
  actorName: "Shouq Al Maharbah",
  // NEWER than the access row on purpose: the page must render what the API ordered, not re-sort by date.
  at: "2026-09-20T09:00:00.000Z",
  entity: "Refund",
  entityId: "refund-1",
  pair: "Refund_maker_checker_distinct",
  pairLabel: "raisedByUserId / approvedByUserId",
  reason: "The owner raised and approved this refund herself.",
  roles: ["BRANCH_DEPARTMENT_MANAGER"],
  roleNames: [
    {
      name: "BRANCH_DEPARTMENT_MANAGER",
      nameAr: "مدير فرع المكتب أو القسم",
      nameEn: "Branch / Department Manager",
    },
  ],
  hatAmbiguous: false,
  accessSelfReview: false,
};

async function mockReport(
  page: Page,
  opts: {
    rows?: unknown[];
    declaredStatus?: number;
    scanStatus?: number;
    office?: Record<string, unknown>;
    language?: "AR" | "EN";
  } = {},
) {
  const roles = ["COMPLIANCE_OFFICER"];
  await page.route("**/auth/refresh", (route) =>
    route.fulfill({ status: 200, json: { accessToken: "fake-access-token" } }),
  );
  await page.route("**/auth/me", (route) =>
    route.fulfill({
      status: 200,
      json: {
        ...ME_BASE,
        languagePreference: opts.language ?? ME_BASE.languagePreference,
        roles,
        permissions: permissionsForRoles(roles),
      },
    }),
  );
  await page.route(
    "http://localhost:4000/internal-controls/self-approval-audit**",
    (route) =>
      route.fulfill({
        status: opts.scanStatus ?? 200,
        json: opts.scanStatus && opts.scanStatus >= 400 ? { message: "scan down" } : SCAN,
      }),
  );
  await page.route(
    "http://localhost:4000/internal-controls/combined-duty-acts**",
    (route) => {
      if (opts.declaredStatus && opts.declaredStatus >= 400) {
        return route.fulfill({
          status: opts.declaredStatus,
          json: { message: "the report could not be produced" },
        });
      }
      const rows = opts.rows ?? [];
      return route.fulfill({
        status: 200,
        json: {
          office: opts.office ?? {
            mode: "SEGREGATED",
            declaredAt: null,
            declaredByUserId: null,
            declaredByName: null,
          },
          rows,
          accessSelfReviewCount: rows.filter(
            (r) => (r as { accessSelfReview: boolean }).accessSelfReview,
          ).length,
          totalCount: rows.length,
          truncated: false,
        },
      });
    },
  );
}

test.describe("the self-approval report", () => {
  test("the access self-review is FLAGGED and rendered first, above a newer refund", async ({
    page,
  }) => {
    // The API returns them already ordered. The page must not re-sort — so the fixture lists them in the
    // API's order with the refund newer, and the assertion is about what a reader sees top to bottom.
    await mockReport(page, {
      rows: [ACCESS_ROW, REFUND_ROW],
      office: {
        mode: "COMBINED",
        declaredAt: "2026-02-01T09:00:00.000Z",
        declaredByUserId: "user-1",
        declaredByName: "Office Administrator",
      },
    });
    await page.goto("/internal-controls");
    /*
     * ⚠️ THE DECLARED REGISTER IS THE SECOND TAB SINCE MESSAGE 71 ITEM 5, so it is OPENED.
     *
     * It used to be the first, and message 70's argument for that was about a different screen:
     * the other two panes were a violations list and a by-pair breakdown, two tables of mostly
     * zeroes. There is ONE other pane now and it is the register of CONTROLS -- what this office
     * checks and whether each is holding -- which is the question «mesh mafhoomeh» is really
     * asking, so it is what a reader lands on. ⚠️ This register keeps its own COUNT on the strip,
     * so a reader still sees how many declared acts there are without opening it.
     *
     * ⚠️ AND NO `exact`: `Tabs` renders a tab's COUNT beside its label, so an exact match on the
     * label alone finds nothing on a tab carrying one.
     */
    await page.getByRole("tab", { name: "Declared self-approvals" }).click();

    const rows = page.getByTestId(/^declared-row/);
    await expect(rows.first()).toBeVisible();
    // FLAGGED, not merely positioned: a position is something a reader re-sorts away, and the requirement
    // says the row has to be marked as the highest-attention one.
    await expect(page.getByTestId("access-flag")).toBeVisible();
    await expect(page.getByTestId("access-flag")).toContainText(
      "Reviewed their own access",
    );

    // First row is the access one; both are present. Order asserted through the DOM, which is what a person
    // actually reads.
    await expect(rows.first()).toHaveAttribute(
      "data-testid",
      "declared-row-access",
    );
    await expect(page.getByText("reviewed her own access")).toBeVisible();
    await expect(page.getByText("approved this refund herself")).toBeVisible();

    // "We cannot tell which hat" surfaced rather than hidden behind a picked-first role.
    await expect(page.getByText("more than one role grants this")).toBeVisible();

    // The office's posture beside the acts, and WHO declared it.
    await expect(page.getByTestId("declared-office-mode")).toContainText(
      "one person may perform both halves",
    );
    await expect(page.getByTestId("declared-office-mode")).toContainText(
      "Office Administrator",
    );
  });

  test("owner decision 242 — a declared act is named in words and its roles by the office's own names", async ({
    page,
  }) => {
    /*
     * The row read «AccessRecertificationItem · AccessRecertificationItem_maker_checker_distinct»
     * and «OFFICE_ADMINISTRATOR, BRANCH_DEPARTMENT_MANAGER»: an entity's member name, a database
     * constraint's name and two machine names, at a compliance officer.
     *
     * The third row is an act nobody has worded and a role whose name is not held — the two cases
     * where the screen has nothing of its own to say and must still print nothing of ours.
     */
    const UNNAMED_ROW = {
      ...REFUND_ROW,
      id: "act-unnamed",
      entity: "SomethingNew",
      pair: "SomethingNew_maker_checker_distinct",
      pairLabel: null,
      roles: ["CLAIMS_TRIAGE_DESK"],
      roleNames: [{ name: "CLAIMS_TRIAGE_DESK", nameAr: null, nameEn: null }],
    };
    await mockReport(page, {
      rows: [ACCESS_ROW, REFUND_ROW, UNNAMED_ROW],
      language: "AR",
    });
    await page.goto("/internal-controls");
    await page.getByRole("tab", { name: "اعتمادات ذاتية معلنة" }).click();

    const access = page.getByTestId("declared-row-access");
    await expect(access).toBeVisible();
    await expect(access.locator("[data-declared-act]")).toHaveText(
      "إعادة اعتماد الصلاحيات · صاحب الوصول المُراجَع / من راجعه",
    );
    // The office's own role first, by ITS name; then one of the eleven, by its translated word.
    await expect(access.locator("[data-declared-roles]")).toHaveText(
      "مدير المكتب، مدير فرع المكتب أو القسم — أكثر من دور يمنح الاعتماد",
    );

    const refund = page.getByTestId("declared-row").first();
    await expect(refund.locator("[data-declared-act]")).toHaveText(
      "استرداد · من طلب الاسترداد / من اعتمده",
    );
    await expect(refund.locator("[data-declared-roles]")).toHaveText(
      "مدير فرع المكتب أو القسم",
    );

    const unnamed = page.getByTestId("declared-row").nth(1);
    await expect(unnamed.locator("[data-declared-act]")).toHaveText(
      "عملية لم تُسمَّ بعد",
    );
    await expect(unnamed.locator("[data-declared-roles]")).toHaveText(
      "دور لم يعد اسمه محفوظاً",
    );

    /*
     * ⛔ AND NO LATIN IDENTIFIER IN EITHER CELL, OR ON A `title`. Anchored on the three rows above,
     * all asserted visible — a table that never rendered has no Latin in it either.
     */
    const cells = page.locator("[data-declared-act], [data-declared-roles]");
    const drawn = await anchoredTexts(cells, access);
    expect(drawn).toHaveLength(6);
    for (const text of drawn) expect(text).not.toMatch(/[A-Za-z_]{2,}/);
    const titles = await anchoredAttributes(cells, "title", access);
    expect(titles.filter((title) => title !== null)).toEqual([]);
  });

  test('"nobody has done this" is not the same as "the report failed"', async ({
    page,
  }) => {
    await mockReport(page, { rows: [] });
    await page.goto("/internal-controls");
    /*
     * ⚠️ THE DECLARED REGISTER IS THE SECOND TAB SINCE MESSAGE 71 ITEM 5, so it is OPENED.
     *
     * It used to be the first, and message 70's argument for that was about a different screen:
     * the other two panes were a violations list and a by-pair breakdown, two tables of mostly
     * zeroes. There is ONE other pane now and it is the register of CONTROLS -- what this office
     * checks and whether each is holding -- which is the question «mesh mafhoomeh» is really
     * asking, so it is what a reader lands on. ⚠️ This register keeps its own COUNT on the strip,
     * so a reader still sees how many declared acts there are without opening it.
     *
     * ⚠️ AND NO `exact`: `Tabs` renders a tab's COUNT beside its label, so an exact match on the
     * label alone finds nothing on a tab carrying one.
     */
    await page.getByRole("tab", { name: "Declared self-approvals" }).click();

    const empty = page.getByTestId("declared-empty");
    await expect(empty).toContainText("No declared self-approvals");
    // No rows, no error — anchored on the empty statement so the absence cannot be satisfied by a page that
    // never rendered.
    await expectNone(page.getByTestId(/^declared-row/), empty);
    await expect(page.getByTestId("declared-office-mode")).toContainText(
      "Nobody has declared this explicitly",
    );
  });

  test("the report failing does not blank the scan, and says so in HER words", async ({
    page,
  }) => {
    await mockReport(page, { declaredStatus: 500 });
    await page.goto("/internal-controls");
    /*
     * ⚠️ THE DECLARED REGISTER IS THE SECOND TAB SINCE MESSAGE 71 ITEM 5, so it is OPENED.
     *
     * It used to be the first, and message 70's argument for that was about a different screen:
     * the other two panes were a violations list and a by-pair breakdown, two tables of mostly
     * zeroes. There is ONE other pane now and it is the register of CONTROLS -- what this office
     * checks and whether each is holding -- which is the question «mesh mafhoomeh» is really
     * asking, so it is what a reader lands on. ⚠️ This register keeps its own COUNT on the strip,
     * so a reader still sees how many declared acts there are without opening it.
     *
     * ⚠️ AND NO `exact`: `Tabs` renders a tab's COUNT beside its label, so an exact match on the
     * label alone finds nothing on a tab carrying one.
     */
    await page.getByRole("tab", { name: "Declared self-approvals" }).click();

    // Its own error, in the API's words — and the section that still works is still there. Two questions,
    // two answers: a reviewer needs whichever half is available.
    const section = page.getByTestId("declared-acts");
    /*
     * 🔴 CORRECTED BY OWNER DECISION 172 — THIS ASSERTED THE SERVER'S OWN ENGLISH («could not be produced»).
     * True of the code it named; the api has no message i18n, so it reached an Arabic-first screen
     * in English. ⚠️ The loss is real and reported: closing it needs an error CODE on this refusal.
     * ⛔ Both directions — her sentence present, the api's prose ABSENT.
     */
    await expect(section.getByRole("alert")).toContainText(
      "Something went wrong",
    );
    await expect(section.getByRole("alert")).not.toContainText(
      "could not be produced",
    );
    /*
     * ⚠️ THE CONTROLS PANE IS OPENED — RE-POINTED BY MESSAGE 71 ITEM 5, and this test's point is
     * intact. Its claim is that a FAILED declared-report read does not blank the scan, so the scan
     * has to be REACHABLE for that to mean anything.
     *
     * What changed is which tab holds it: the violations list and the by-pair breakdown were the
     * same subject split in half and are ONE register of controls now, which is also the tab a
     * reader lands on. ⟶ So this walks BACK to it, which is a stronger claim than before: the
     * reader can leave the failed register and return to the working scan.
     */
    await page.getByRole("tab", { name: "Controls" }).click();

    await expect(page.getByText("Pairs scanned")).toBeVisible();
  });
});
