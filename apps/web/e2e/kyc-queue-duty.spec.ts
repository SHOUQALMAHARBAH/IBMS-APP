import { expect, test, type Page } from "@playwright/test";
import { expectAbsentWithin } from "./support/anchored";
import { permissionsForRoles } from "./fixtures/role-permissions";
import type { KycQueueRecord } from "../lib/kyc/kyc-api";

/*
 * 🔴 THE KYC LIST IS A PAGE, NOT AN ARRAY — ROW 29 (walk finding L11) CHANGED IT.
 *
 * `listKycRecords` returns `Paginated<KycQueueRecord>` since the compliance queue started
 * paging, and these fixtures were still fulfilling a bare array — so `records.items` was
 * `undefined`, the queue rendered no rows and the customer page read `data-kyc-stage="none"`.
 *
 * ⚠️ FOUND BY CI's E2E STEP, WHICH HAD NOT RUN SINCE `8ab73d4a`: the a11y step runs first and
 * a failure there SKIPS it, so a payload-shape change went unreported for the whole message.
 *
 * ⛔ One helper, so the next shape change has one place to land.
 */
function kycPage<T>(items: T[]) {
  return { items, total: items.length, page: 1, pageSize: 25 };
}


/**
 * THE COMBINED-DUTY ACT ON A KYC FILE — Part 4 step 5.
 *
 * `KYCRecord_maker_checker_distinct` requires that whoever creates a KYC file is not whoever approves
 * it. In an office that declared COMBINED mode one person may do both by stating why.
 *
 * ## In scope rather than deferred, by the owner's ruling
 *
 * The money-and-screening deferral covers screening work, and **showing who performed an act and who
 * approved it is neither** — it does not touch the screening engine, does not extend it, and adds no
 * screening claim anywhere. It is the same line as the other pairs, on a record that happens to be a
 * KYC record.
 *
 * ## The first spec to render the queue at all
 *
 * `customers.spec.ts` mocks a single KYC record for the customer detail flow; nothing rendered
 * `/customers/kyc-queue`, where the approve control and the maker/checker pair actually live.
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

/** Approved by SOMEBODY ELSE — the ordinary two-person case. */
const TWO_PERSON: KycQueueRecord = {
  id: "kyc-1",
  customerId: "cust-1",
  status: "APPROVED",
  isEdd: false,
  submittedAt: "2026-09-01T00:00:00.000Z",
  createdByUserId: "user-7",
  approvedByUserId: "user-9",
  combinedDutyAct: null,
  approvedAt: "2026-09-02T00:00:00.000Z",
  nextReviewDueAt: "2027-09-02T00:00:00.000Z",
  createdAt: "2026-08-26T00:00:00.000Z",
  updatedAt: "2026-09-02T00:00:00.000Z",
  customer: { legalName: "Rawabi Trading Co.", customerType: "CORPORATE" },
};

/** The SAME person created and approved it, with the reason they gave. */
const SELF_APPROVED: KycQueueRecord = {
  ...TWO_PERSON,
  id: "kyc-2",
  approvedByUserId: "user-7",
  customer: { legalName: "Yarmouk Contracting", customerType: "CORPORATE" },
  combinedDutyAct: {
    id: "cda-kyc-1",
    at: "2026-09-02T00:00:00.000Z",
    actorUserId: "user-7",
    reason: "Sole compliance officer on duty during the Eid closure.",
    pair: "KYCRecord_maker_checker_distinct",
    roles: ["COMPLIANCE_OFFICER"],
    hatAmbiguous: false,
  },
};

/**
 * The EXACT list path, not a wildcard.
 *
 * `**\/kyc-records**` would also catch `/kyc-records/:id/submit` and every other action route and
 * answer them with the list shape — which is what crashed the claims detail page in the settlement
 * spec on the same day.
 */
/*
 * 🔴 «بدها شغل» IS A QUERY NOW, NOT A CLIENT-SIDE FILTER — ROW 29 (walk finding L11).
 *
 * The queue PAGES, so filtering it in the browser would show fewer rows than the page claims
 * beside a total that counts files the reader cannot see. ⟶ The screen sends `?needsWork=true`
 * and the api answers with the six non-terminal stages.
 *
 * ⚠️ So the mock has to answer the question it was ASKED. It returned the same list whatever the
 * url said, and the test that ticks the box and expects two terminal files to disappear watched
 * them stay — which is the mock lying, not the screen.
 */
const TERMINAL_STATUSES = new Set(["APPROVED", "REJECTED"]);

async function mockQueue(page: Page, records: KycQueueRecord[]) {
  const answer = (route: import("@playwright/test").Route) => {
    const needsWork = new URL(route.request().url()).searchParams.get(
      "needsWork",
    );
    const rows =
      needsWork === "true"
        ? records.filter((r) => !TERMINAL_STATUSES.has(r.status))
        : records;
    return route.fulfill({ status: 200, json: kycPage(rows) });
  };
  await page.route("http://localhost:4000/kyc-records", answer);
  await page.route("http://localhost:4000/kyc-records?*", answer);
}

test("shows that one person both created and approved a KYC file, and why", async ({
  page,
}) => {
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await mockQueue(page, [SELF_APPROVED]);
  await page.goto("/customers/kyc-queue");
  /*
   * 🔴 THE QUEUE OPENS WITH «بدها شغل» TICKED — ROW 29 (walk finding L11), and the filter is a
   * SERVER query now. So a file this test is about because it was APPROVED is correctly absent
   * on load: the six non-terminal stages are what the reader asked for.
   *
   * ⛔ The tick is cleared rather than the mock loosened — loosening it would make the mock
   * answer a question nobody asked, which is the fault this spec just finished paying for.
   */
  await page.locator("[data-kyc-needs-work-filter]").uncheck();

  const declared = page.getByTestId("combined-duty-kyc-kyc-2");
  // The role by its word, never by its code (module 18, left from module 11 item 7).
  await expect(declared).toContainText("Compliance Officer");
  await expect(declared).not.toContainText("COMPLIANCE_OFFICER");
  await expect(declared).toContainText("Sole compliance officer on duty");
  // Tied to the database rule it excuses, so the record and the constraint cannot drift apart.
  await expect(declared).toHaveAttribute(
    "data-combined-duty-pair",
    "KYCRecord_maker_checker_distinct",
  );
});

test("says nothing on a KYC file approved by somebody other than its creator", async ({
  page,
}) => {
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await mockQueue(page, [TWO_PERSON]);
  await page.goto("/customers/kyc-queue");
  /*
   * 🔴 THE QUEUE OPENS WITH «بدها شغل» TICKED — ROW 29 (walk finding L11), and the filter is a
   * SERVER query now. So a file this test is about because it was APPROVED is correctly absent
   * on load: the six non-terminal stages are what the reader asked for.
   *
   * ⛔ The tick is cleared rather than the mock loosened — loosening it would make the mock
   * answer a question nobody asked, which is the fault this spec just finished paying for.
   */
  await page.locator("[data-kyc-needs-work-filter]").uncheck();

  // Anchored on the row rendering, from the same read that would carry the act, so the absence cannot
  // pass while that read is in flight.
  await expect(page.getByText("Rawabi Trading Co.")).toBeVisible();
  await expect(page.getByTestId("combined-duty-kyc-kyc-1")).toHaveCount(0);
});

/*
 * «لما نضغط ع الأزرار الموظف رح يشعر بالضياع لأن فش اشي بيظهر اله ولا كأنه عمل
 *  اشي… بس بنضغط زر وبنضيع فيه»
 * — the owner's walk, 2026-10-26, about this queue.
 *
 * The act RAN. `KycQueue.run()` calls the route, hands the updated record to the
 * parent and re-reads the screening hold — so a badge three columns away changed
 * and nothing said why. A status cell quietly becoming a different word is not a
 * statement that your action succeeded, which is the whole of what she reported.
 *
 * The request is HELD OPEN so the pending state is observable; fulfilling
 * immediately would pass against a screen that is still silent to a person.
 */
const AWAITING_SCREENING: KycQueueRecord = {
  ...TWO_PERSON,
  id: "kyc-3",
  status: "SUBMITTED",
  approvedByUserId: null,
  approvedAt: null,
  customer: { legalName: "Petra Logistics", customerType: "CORPORATE" },
};

test("states what running the screening did, and says so while it is running", async ({
  page,
}) => {
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await mockQueue(page, [AWAITING_SCREENING]);
  await page.route(
    "http://localhost:4000/kyc-records/kyc-3/screening-hold",
    (route) =>
      route.fulfill({
        status: 200,
        json: {
          kycRecordId: "kyc-3",
          level: "NO_HOLD",
          releasable: false,
          reasons: [],
          releases: [],
          lastScreenedAt: null,
          configurationProblems: [],
        },
      }),
  );

  let release: () => void = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    "http://localhost:4000/kyc-records/kyc-3/run-screening",
    async (route) => {
      await held;
      await route.fulfill({
        status: 201,
        json: { ...AWAITING_SCREENING, status: "SCREENING" },
      });
    },
  );

  await page.goto("/customers/kyc-queue");
  await page.getByRole("button", { name: "Run screening" }).click();

  // IN FLIGHT, in the row the act belongs to.
  await expect(page.getByTestId("kyc-queue-kyc-3-pending")).toHaveText(
    "Working…",
  );

  release();

  // AND THEN IT SAYS WHAT IT DID — naming the state the record is now in, which
  // is composed from the column heading and the badge's own label, so not one
  // word of it is newly written.
  const outcome = page.getByTestId("kyc-queue-kyc-3-outcome");
  await expect(outcome).toHaveText("Status: Screening");
  await expect(outcome).toHaveAttribute("role", "status");
  await expect(page.getByTestId("kyc-queue-kyc-3-pending")).toHaveCount(0);
});

test("a refused screening is announced in the row as her sentence, not swallowed", async ({
  page,
}) => {
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await mockQueue(page, [AWAITING_SCREENING]);
  await page.route(
    "http://localhost:4000/kyc-records/kyc-3/screening-hold",
    (route) =>
      route.fulfill({
        status: 200,
        json: {
          kycRecordId: "kyc-3",
          level: "NO_HOLD",
          releasable: false,
          reasons: [],
          releases: [],
          lastScreenedAt: null,
          configurationProblems: [],
        },
      }),
  );
  await page.route(
    "http://localhost:4000/kyc-records/kyc-3/run-screening",
    (route) =>
      route.fulfill({
        status: 422,
        json: { message: "The watchlist has never been synced." },
      }),
  );

  await page.goto("/customers/kyc-queue");
  /*
   * 🔴 THE QUEUE OPENS WITH «بدها شغل» TICKED — ROW 29 (walk finding L11), and the filter is a
   * SERVER query now. So a file this test is about because it was APPROVED is correctly absent
   * on load: the six non-terminal stages are what the reader asked for.
   *
   * ⛔ The tick is cleared rather than the mock loosened — loosening it would make the mock
   * answer a question nobody asked, which is the fault this spec just finished paying for.
   */
  await page.locator("[data-kyc-needs-work-filter]").uncheck();
  await page.getByRole("button", { name: "Run screening" }).click();

  const failed = page.getByTestId("kyc-queue-kyc-3-error");
  /*
   * 🔴 CORRECTED BY OWNER DECISION 172 — THIS ASSERTED THE SERVER'S OWN ENGLISH, and it was TRUE of
   * the code it named. The api has no message i18n, so that sentence reached an Arabic-first screen
   * in English; the screen shows one of her thirty-four now.
   *
   * ⚠️ AND THE LOSS IS REAL AND REPORTED: the old sentence said something a reader could act on and
   * #32 does not. Closing that needs an error CODE on this refusal, the way the email deployment
   * gap got one in this batch — a build per refusal, and a decision about which are worth one.
   *
   * ⛔ Both directions: her sentence asserted present, the api's prose asserted ABSENT.
   */
  await expect(failed).toContainText("Something went wrong");
  await expect(failed).not.toContainText("watchlist has never been synced");
  await expect(failed).toHaveAttribute("role", "alert");
  await expect(page.getByTestId("kyc-queue-kyc-3-outcome")).toHaveCount(0);
});

/* ─────────────────────────────────────────────────────────────────────────────────────────────
 * 🔴 CLOSURE B ITEM 20 (decision 191) — «قائمة «اعرف عميلك» بفلتر «بدها شغل»، والعملاء «بانتظار»
 * يظهرون فيها».
 *
 * The queue had NO filter at all: it called `listKycRecords()` with nothing and rendered every
 * row, so a compliance officer looking for work read approved and rejected files beside it.
 *
 * ⚠️ THE SECOND HALF OF HER ROW IS THE ONE THAT DECIDED THE IMPLEMENTATION. «العملاء بانتظار» is
 * `CustomerStatus.PENDING_KYC`, and `schema.prisma` says the import «leaves them at status
 * PENDING_KYC with a DRAFT KYCRecord». The bell's `KYC_AWAITING_DECISION` EXCLUDES `DRAFT` by
 * design — so reusing it would have filtered out exactly the customers her row says must appear.
 * `KYC_NEEDS_WORK` is derived by excluding the two TERMINAL stages instead, and this test is what
 * holds that apart.
 * ───────────────────────────────────────────────────────────────────────────────────────────── */

/** A customer «بانتظار اعرف عميلك» — PENDING_KYC, carrying a DRAFT file. This is the row the
 *  bell's set would have hidden. */
const DRAFT_PENDING: KycQueueRecord = {
  ...TWO_PERSON,
  id: "kyc-draft",
  status: "DRAFT",
  approvedByUserId: null,
  approvedAt: null,
  combinedDutyAct: null,
  customer: { legalName: "Zarqa Mills", customerType: "CORPORATE" },
};

/** Finished, and therefore NOT work. */
const REJECTED: KycQueueRecord = {
  ...TWO_PERSON,
  id: "kyc-rejected",
  status: "REJECTED",
  customer: { legalName: "Aqaba Freight", customerType: "CORPORATE" },
};

test("item 20 — the queue filters to «بدها شغل», and a DRAFT file survives the filter", async ({
  page,
}) => {
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await mockQueue(page, [TWO_PERSON, DRAFT_PENDING, REJECTED]);

  await page.goto("/customers/kyc-queue");

  /*
   * 🔴 THE DEFAULT IS TICKED NOW, AND THAT IS THE OWNER'S OWN WALK ROW, NOT A REGRESSION.
   *
   * This asserted the opposite — «the default is unfiltered», on 67-B item 19's lesson that a
   * default must not make a claim nobody made. ⚠️ The coordinator's walk then asked for
   * ««بدها شغل» مُعلّمةٌ عند الفتح» — the queue is a WORKLIST, and the files it exists to
   * hand somebody are the ones still needing work. ⟶ The later instruction is hers and it wins;
   * `useState(true)` is the shipped state, and this test asserted a screen that was replaced.
   *
   * ⛔ AND THE CLAIM BELOW IS UNCHANGED: a DRAFT file survives the filter, the two terminal files
   * do not, and the tick is a filter rather than a one-way door — which is now proved by CLEARING
   * it first and ticking it back, the same two directions in the other order.
   */
  const needsWork = page.locator("[data-kyc-needs-work-filter]");
  await expect(needsWork).toBeChecked();

  // 🔴 The DRAFT row is here with the filter ON — the half of her row the bell's set would
  //    have broken.
  await expect(page.getByText("Zarqa Mills")).toBeVisible();
  // And the two terminal files are gone.
  /* Scoped to `main` — `check:absence` refuses a page-wide text absence, and its two reasons
     both apply: a stray match outside the subject, and `toHaveCount(0)` passing before the
     table re-renders. `expectAbsentWithin` asserts the scope visible first. */
  await expectAbsentWithin(page.locator("main"), (scope) =>
    scope.getByText("Rawabi Trading Co."),
  );
  await expectAbsentWithin(page.locator("main"), (scope) =>
    scope.getByText("Aqaba Freight"),
  );

  // Unticking restores them, so the filter is a filter and not a one-way door.
  await needsWork.uncheck();
  await expect(page.getByText("Aqaba Freight")).toBeVisible();
  await expect(page.getByText("Rawabi Trading Co.")).toBeVisible();
  await expect(page.getByText("Zarqa Mills")).toBeVisible();

  /* ⚠️ AND TICKING IT BACK HIDES THEM AGAIN, so the door swings both ways rather than the
     screen simply having loaded everything once. */
  await needsWork.check();
  await expectAbsentWithin(page.locator("main"), (scope) =>
    scope.getByText("Aqaba Freight"),
  );
});
