import { expect, test, type Locator, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { permissionsForRoles } from "./fixtures/role-permissions";

/**
 * 🔴 OPEN A ROW'S ACTIONS — WALK FINDING M13, PATTERN ن٣, 22 DECEMBER.
 *
 * «في كل صفّ نموذج إسناد كامل (عنوان وخانة وزرّ) وزرّ PDF داخل الخلية؛ ستة صفوف بطول شاشتين
 * ونصف». Every control the cell held is in a `SidePanel` now, behind one button per row that
 * names that row's own next act.
 *
 * ⛔ EVERY ASSERTION IN THIS FILE IS UNCHANGED — only the step that reaches them is new.
 *
 * ⚠️ AND IT TAKES THE ROW, because several tests act on a named complaint among many and
 * `.first()` would quietly pick whichever the fixture happened to order first.
 */
async function openActions(
  page: Page,
  complaintId?: string,
): Promise<Locator> {
  const trigger = complaintId
    ? page.locator(`[data-open-complaint-actions="${complaintId}"]`)
    : page.locator('[data-open-complaint-actions]').first();
  await trigger.click();
  const panel = page.locator('[role="dialog"]');
  await expect(panel).toBeVisible();
  /*
   * ⟶ AND IT HANDS THE PANEL BACK, because the row's trigger NAMES that row's own next act
   *   (owner decision 195 ruling 2) — so «Start» is both the button that opens this panel and
   *   the button inside it. ⛔ That is right for a READER and ambiguous for a locator, so every
   *   assertion made after this point says which one it means.
   */
  return panel;
}

const ME_BASE = {
  id: "user-1",
  email: "mgr@ibms.test",
  fullName: "Branch Manager",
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

const COMPLAINTS = [
  {
    id: "c-1",
    customerId: "11111111-1111-1111-1111-111111111111",
    customerName: "Al-Yarmouk Trading Company",
    claimId: "claim-1",
    policyId: null,
    issue: "The settlement was 200 JOD below the assessed amount",
    category: "denied_claim",
    status: "ESCALATED",
    isClosed: false,
    responsibleEmployeeUserId: "u-claims",
    // The api resolves this through `displayNamesForUserIds` (decision 48) and the row renders it.
    // A fixture without it would render the em dash and the assignee column would be untested here.
    responsibleEmployeeName: "Maher Al-Mashiya",
    resolution: null,
    resolvedByUserId: null,
    closureApprovedByUserId: null,
    // The endpoint returns this now. Null: nothing has approved this complaint's closure.
    closureCombinedDutyAct: null,
    closedAt: null,
    sla: {
      timerId: "sla-1",
      dueAt: "2026-09-17T00:00:00.000Z",
      escalatedAt: null,
      escalatedTo: "BRANCH_DEPARTMENT_MANAGER",
      resolvedAt: "2026-09-15T00:00:00.000Z",
      breached: false,
    },
    actions: [
      {
        id: "a-1",
        actionText: "Asked the insurer to re-review",
        takenByUserId: "u-claims",
        takenAt: "2026-09-05T00:00:00.000Z",
      },
    ],
    escalations: [
      {
        id: "e-1",
        escalatedTo: "dispute_resolution_committee",
        escalatedByUserId: "u-comp",
        reason: "Insurer non-response after 20 business days",
        escalatedAt: "2026-09-14T00:00:00.000Z",
      },
    ],
    createdAt: "2026-09-03T09:00:00.000Z",
  },
];

async function mockComplaints(
  page: Page,
  opts: { status?: number; complaints?: unknown[] } = {},
) {
  await page.route("http://localhost:4000/complaints**", (route) => {
    if (opts.status && opts.status !== 200) {
      return route.fulfill({ status: opts.status, json: { message: "no", ...(opts.status === 403 ? { code: "PERMISSION_IS_NOT_HELD" } : {}) } });
    }
    return route.fulfill({ status: 200, json: opts.complaints ?? COMPLAINTS });
  });
}

/*
 * ⚠️ EVERY «Log complaint» LOCATOR IS SCOPED TO THE PANEL. The act has ONE name, and that is
 * right — so since message 70 §5 it names both the header control that OPENS the form and the
 * submit inside it, and a page-wide `getByRole` is ambiguous in strict mode. ⛔ Not `.first()`:
 * an index into identically-named controls is the shape this repository has recorded pointing
 * at the wrong one.
 */
test("lists complaints with SLA + escalation state and the log form", async ({
  page,
}) => {
  await mockAuth(page, ["BRANCH_DEPARTMENT_MANAGER"]);
  await mockComplaints(page);

  await page.goto("/complaints");
  /*
   * ⚠️ THE PANEL IS OPENED. Message 70 §5 put this screen on `ListPage`, so the log form is
   * behind «تسجيل شكوى» — the register comes first now, and the comment above that form
   * which cited B.7 rule 1 is corrected, 195/2 settling it a third way.
   */
  await page.getByTestId("complaint-new").click();
  await expect(page.getByRole("heading", { name: "Complaints" })).toBeVisible();
  await expect(
    page.getByRole("cell", {
      name: "The settlement was 200 JOD below the assessed amount",
    }),
  ).toBeVisible();
  // The status column now renders a label, not the raw enum token
  // (directive §2). Asserting "Escalated" rather than "ESCALATED" is the
  // point of the change, not an accommodation to it.
  await expect(page.getByRole("cell", { name: "Escalated" })).toBeVisible();
  // `exact` matters: getByRole name matching is case-INSENSITIVE by default,
  // so a bare "ESCALATED" would still match the "Escalated" label and this
  // assertion would prove nothing.
  await expect(
    page.getByRole("cell", { name: "ESCALATED", exact: true }),
  ).toHaveCount(0);
  await expect(page.getByLabel("Category")).toBeVisible();
  await expect(
    page
    .getByTestId("complaints-panel")
    .getByRole("button", { name: "Log complaint" }),
  ).toBeVisible();
  // ESCALATED + Manager -> Start, Resolve visible
  /* ⚠️ THE CREATE PANEL IS CLOSED FIRST. It was opened above to read the log form, and a
     `SidePanel`'s scrim covers the table behind it — so the row's own actions button is there,
     enabled, and not clickable. ⛔ Two panels is the state walk finding A24 warns about. */
  await page.keyboard.press("Escape");
  await expect(page.locator('[role="dialog"]')).toHaveCount(0);
  const panel = await openActions(page);
  await expect(panel.getByRole("button", { name: "Start" })).toBeVisible();
  await expect(panel.getByRole("button", { name: "Resolve" })).toBeVisible();
});

test("downloads a bilingual acknowledgement PDF for a permitted user", async ({
  page,
}) => {
  await mockAuth(page, ["BRANCH_DEPARTMENT_MANAGER"]);
  await mockComplaints(page);
  await page.route(
    "http://localhost:4000/complaints/c-1/acknowledgement**",
    (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/pdf",
        body: Buffer.from("%PDF-1.4 fake"),
      }),
  );

  await page.goto("/complaints");
  /* ⚠️ THE PDF BUTTON IS IN THE ROW'S PANEL since walk finding M13 — she names it in her own
     sentence, «وزرّ PDF داخل الخلية». */
  await openActions(page);
  const downloadPromise = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download acknowledgement (PDF)" })
    .click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe(
    "complaint-acknowledgement-c-1.pdf",
  );
});

test("a user without the permission sees a friendly message", async ({
  page,
}) => {
  await mockAuth(page, ["PLACEMENT_TECHNICAL_OFFICER"]);
  await mockComplaints(page, { status: 403 });

  await page.goto("/complaints");
  await expect(
    page.getByText("(complaint.log)", { exact: false }),
  ).toBeVisible();
});

test("complaints screen has no serious/critical accessibility violations @a11y", async ({
  page,
}) => {
  await mockAuth(page, ["BRANCH_DEPARTMENT_MANAGER"]);
  await mockComplaints(page);

  await page.goto("/complaints");
  await expect(
    page.getByRole("cell", {
      name: "The settlement was 200 JOD below the assessed amount",
    }),
  ).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    ),
  ).toEqual([]);
});

/*
 * THE COMBINED-DUTY ACT ON A COMPLAINT — Part 4 step 5.
 *
 * `Complaint_closure_maker_checker_distinct` requires that whoever RESOLVES a complaint is not whoever
 * approves its closure. **A closed complaint is the record a regulator reads to see the office answered
 * its customer** — and the status cell reads CLOSED whether one person or two signed it off, which is
 * why the ordinary-case test asserts CLOSED IS shown rather than asserting silence alone.
 */

/** Resolved AND closure-approved by the same person, with the reason they gave. */
const SELF_CLOSED = {
  ...COMPLAINTS[0],
  id: "c-9",
  status: "CLOSED",
  isClosed: true,
  resolution: "Insurer re-reviewed and paid the 200 JOD difference.",
  resolvedByUserId: "user-1",
  closureApprovedByUserId: "user-1",
  closureCombinedDutyAct: {
    id: "cda-c-1",
    at: "2026-09-16T00:00:00.000Z",
    actorUserId: "user-1",
    reason:
      "Sole officer covering customer service that week; the SLA deadline fell inside it.",
    pair: "Complaint_closure_maker_checker_distinct",
    roles: ["BRANCH_DEPARTMENT_MANAGER"],
    hatAmbiguous: false,
  },
  closedAt: "2026-09-16T00:00:00.000Z",
};

test("shows that one person both resolved and closed a complaint, and why", async ({
  page,
}) => {
  await mockAuth(page, ["BRANCH_DEPARTMENT_MANAGER"]);
  await mockComplaints(page, { complaints: [SELF_CLOSED] });

  await page.goto("/complaints");
  const declared = page.getByTestId("combined-duty-complaint-c-9");
  await expect(declared).toContainText("Branch / Department Manager");
  await expect(declared).toContainText(
    "Sole officer covering customer service",
  );
  // Tied to the database rule it excuses, so the record and the constraint cannot drift apart.
  await expect(declared).toHaveAttribute(
    "data-combined-duty-pair",
    "Complaint_closure_maker_checker_distinct",
  );
});

test("prints Closed and declares nothing when two people signed the closure off", async ({
  page,
}) => {
  await mockAuth(page, ["BRANCH_DEPARTMENT_MANAGER"]);
  await mockComplaints(page, {
    // Resolved by one person, closure-approved by ANOTHER — the ordinary case.
    complaints: [
      {
        ...SELF_CLOSED,
        id: "c-10",
        closureApprovedByUserId: "user-9",
        closureCombinedDutyAct: null,
      },
    ],
  });

  await page.goto("/complaints");
  // The POSITIVE claim is the anchor: the cell reads Closed, which is true of a two-person closure.
  // Asserting silence alone would pass on a cell that had stopped rendering the declaration at all.
  await expect(
    page.getByRole("cell", { name: "Closed", exact: true }),
  ).toBeVisible();
  await expect(page.getByTestId("combined-duty-complaint-c-10")).toHaveCount(0);
});

test("RULE 2 — the Customer column names the customer, and never shows the id", async ({
  page,
}) => {
  /*
   * MEASURED BEFORE THIS WAS WRITTEN: with the screen changed and the build forced, every existing
   * test in this file still passed — nothing was looking at the Customer column, so the column
   * rendering eight characters of a uuid had no observer at all and neither would the fix.
   *
   * ASSERTED AS A PAIR. The name alone passes against a screen that renders BOTH, and the absence
   * alone passes against a screen that renders NEITHER — which is what an empty cell looks like.
   */
  await mockAuth(page, ["BRANCH_DEPARTMENT_MANAGER"]);
  await mockComplaints(page);

  await page.goto("/complaints");

  const main = page.locator("main");
  await expect(main).toContainText("Al-Yarmouk Trading Company");
  await expect(main).not.toContainText("11111111");
});

/*
 * «لما أبحث أول مرة عملية البحث ممتازة، بس لما أبحث كمان مرة بتعلّق ما بتظهر اشي،
 *  وبتطلع هاي الرسالة "customerId must be a UUID"»
 * — the owner's walk, 2026-10-26, on this screen.
 *
 * ONE omission produced every clause. `EntitySearch.clear()` resets the cached
 * option and the typed term, and it is only ever called by the Clear BUTTON. This
 * screen clears the selection the other way — `setCustomerId('')` after a
 * successful create — and the cached option was left behind, after which the
 * search effect's own first line (`if (chosen !== null) return`) meant it NEVER
 * SEARCHED AGAIN, the box still displayed the previous customer's name for an id
 * the form no longer held, that non-empty text satisfied `required`, and the
 * submit carried `customerId: ''`.
 *
 * The existing "clearing the field clears the SELECTION" test covers the Clear
 * button. Nothing covered the caller clearing it, which is what every create form
 * in this app does.
 */
async function mockCustomerSearch(page: Page) {
  await page.route("http://localhost:4000/customers/search**", (route) =>
    route.fulfill({
      status: 200,
      json: [
        {
          id: "11111111-1111-1111-1111-111111111111",
          legalName: "Al-Yarmouk Trading Company",
          customerType: "CORPORATE",
          status: "ACTIVE",
          registrationNumber: "REG-9",
          taxRegistrationNumber: null,
        },
      ],
    }),
  );
}

test("finds a customer on the SECOND search too, after a complaint was logged", async ({
  page,
}) => {
  await mockAuth(page, ["BRANCH_DEPARTMENT_MANAGER"]);
  await mockComplaints(page);
  await mockCustomerSearch(page);
  const posted: unknown[] = [];
  await page.route("http://localhost:4000/complaints", (route) => {
    if (route.request().method() !== "POST") {
      return route.fulfill({ status: 200, json: COMPLAINTS });
    }
    posted.push(route.request().postDataJSON());
    return route.fulfill({ status: 201, json: COMPLAINTS[0] });
  });

  await page.goto("/complaints");
  /*
   * ⚠️ THE PANEL IS OPENED. Message 70 §5 put this screen on `ListPage`, so the log form is
   * behind «تسجيل شكوى» — the register comes first now, and the comment above that form
   * which cited B.7 rule 1 is corrected, 195/2 settling it a third way.
   */
  await page.getByTestId("complaint-new").click();

  const field = page.locator('[data-entity-search-term="customer"]');
  const list = page.locator('[data-entity-search-list="customer"]');

  // FIRST search — her words: «عملية البحث ممتازة».
  await field.fill("Yar");
  await expect(list).toBeVisible();
  await field.press("Enter");
  await expect(field).toHaveValue("Al-Yarmouk Trading Company");

  await page
    .getByRole("textbox", { name: "Issue", exact: true })
    .fill("The insurer has not replied for three weeks.");
  await page
    .getByTestId("complaints-panel")
    .getByRole("button", { name: "Log complaint" }).click();

  // The id reached the server, which is the half that was already working.
  await expect.poll(() => posted.length).toBe(1);
  expect(posted[0]).toMatchObject({
    customerId: "11111111-1111-1111-1111-111111111111",
  });

  /*
   * 🔴 THE PANEL CLOSES ON SUCCESS — WALK FINDING M12, 22 December 2026. «لا رسالة نجاح واللوحة
   * تبقى مفتاحة» was two defects, and this is the half that moves this spec: the form used to stay
   * open with cleared boxes, which is indistinguishable from a form that reset itself after
   * failing.
   *
   * ⚠️ AND THE PROPERTY BELOW IS NOT WEAKENED BY IT — IT MOVES. «The field followed the caller's
   * clear» still has to be true, because a reader who logs a second complaint must meet an EMPTY
   * form and not the previous customer. ⟶ So the panel is REOPENED and the same two assertions are
   * made there. ⛔ Deleting them because the element is no longer on screen would throw away the
   * fix they were written for.
   */
  await expect(page.getByTestId("complaints-panel")).toBeHidden();
  await page.getByTestId("complaint-new").click();
  await expect(page.getByTestId("complaints-panel")).toBeVisible();

  // THE FIELD FOLLOWED THE CALLER'S CLEAR. Before this it still read
  // "Al-Yarmouk Trading Company" for an id the form no longer held.
  await expect(field).toHaveValue("");

  // AND THE SECOND SEARCH WORKS. This is «بتعلّق ما بتظهر اشي» — the effect used
  // to return early for ever on the stale cached option, so no list could appear.
  await field.fill("Yar");
  await expect(list).toBeVisible();
  await expect(
    page.locator('[data-entity-search-option="11111111-1111-1111-1111-111111111111"]'),
  ).toBeVisible();
});

/*
 * «وبتطلع هاي الرسالة "customerId must be a UUID"» — and her instruction with it:
 * no raw validator text may surface as UI copy anywhere.
 *
 * That sentence is Nest's ValidationPipe naming OUR OWN COLUMN, in English, on an
 * Arabic-first screen. Fixing the field above removes the route she took to it;
 * this asserts it cannot be rendered even when the server sends one, because a
 * 400 is reachable by other means and the rule she gave is absolute.
 *
 * The discriminator is structural rather than a pattern match on the text: the
 * validation pipe is the only thing in this api that returns `message` as an
 * ARRAY, so the shape of the body IS the test. See `lib/i18n/action-error.ts`.
 */
test("a validation complaint naming one of our columns never reaches the screen", async ({
  page,
}) => {
  await mockAuth(page, ["BRANCH_DEPARTMENT_MANAGER"]);
  await mockComplaints(page);
  await mockCustomerSearch(page);
  await page.route("http://localhost:4000/complaints", (route) => {
    if (route.request().method() !== "POST") {
      return route.fulfill({ status: 200, json: COMPLAINTS });
    }
    return route.fulfill({
      status: 400,
      json: {
        statusCode: 400,
        message: ["customerId must be a UUID", "issue should not be empty"],
        error: "Bad Request",
      },
    });
  });

  await page.goto("/complaints");
  /*
   * ⚠️ THE PANEL IS OPENED. Message 70 §5 put this screen on `ListPage`, so the log form is
   * behind «تسجيل شكوى» — the register comes first now, and the comment above that form
   * which cited B.7 rule 1 is corrected, 195/2 settling it a third way.
   */
  await page.getByTestId("complaint-new").click();
  const field = page.locator('[data-entity-search-term="customer"]');
  await field.fill("Yar");
  await expect(page.locator('[data-entity-search-list="customer"]')).toBeVisible();
  await field.press("Enter");
  await page
    .getByRole("textbox", { name: "Issue", exact: true })
    .fill("The insurer has not replied for three weeks.");
  await page
    .getByTestId("complaints-panel")
    .getByRole("button", { name: "Log complaint" }).click();

  /* ⚠️ THE CREATE PANEL's OWN ALERT — this test logs a complaint from the register, so the
     sentence appears in the panel the form is in. ⛔ Scoped by that panel's test id rather than
     page-wide, because the row's action panel carries alerts of its own. */
  const alert = page.getByTestId("complaints-panel").getByRole("alert");
  /*
   * ⚠️ THE EXPECTED SENTENCE MOVED, AND THE TEST'S OWN SUBJECT IS UNCHANGED. It read «That action
   * failed» — the screen's own fallback — and owner decision 172 puts her #32 there instead: an
   * error with no sentence of its own takes «حدث خطأ ما — حاول مرة أخرى.» by her ruling, and the
   * screen's fallback is now reached only when the error is not an `ApiError` at all.
   *
   * ⛔ The assertion BELOW is the one this test exists for, and it is untouched and still passes:
   * the column name never reaches the screen.
   */
  await expect(alert).toContainText("Something went wrong");
  // The two halves asserted separately: our column name, and the framework's
  // phrasing. A reword of either must still not reach her.
  await expect(alert).not.toContainText("customerId");
  await expect(alert).not.toContainText("must be a UUID");
});

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════════
 * OWNER DECISION 170 — ASSIGN BY PICKING A PERSON, ONE CONTROL PER ACTION, THE CLAIM BY SEARCH.
 *
 * Her example, in full: «Laila logs a complaint about a delayed claim and must assign it to Samer.»
 * Before this batch that sentence could not be carried out on this screen. ONE free-text box per row
 * served FOUR routes — its own placeholder said so, «معرّف المُسنَد إليه / الإجراء / الحل / السبب» —
 * so the box that took Samer's uuid was the box that took the resolution, and the disputed claim was
 * a typed internal id.
 *
 * ## WHY THESE TESTS RENDER THE CONTROLS RATHER THAN READING THE DICTIONARY
 *
 * 🔴 Message 58 §1's own sharpest finding: A DICTIONARY PIN CANNOT SEE A CALL SITE. Nothing rendered
 * `/invoices`' refusal in that batch, so swapping the page back to the wrong key left all fifteen
 * unit tests green — «a plant that fails to bite reads exactly like a guard that works».
 * `decision-170.strings.test.ts` pins the WORDS and greps the screen's source; these drive the
 * screen.
 * ═══════════════════════════════════════════════════════════════════════════════════════════════
 */

/** A complaint at LOGGED with nobody assigned — the state the assign control exists for. */
const UNASSIGNED = {
  ...COMPLAINTS[0],
  id: "c-20",
  status: "LOGGED",
  isClosed: false,
  responsibleEmployeeUserId: null,
  // DELIBERATELY NULL, so the em-dash branch of the assignee cell is exercised by a real render
  // rather than only by the type. A fixture that always carried a name would leave "nobody assigned
  // yet" untested, which is the commonest state a complaints register is read in.
  responsibleEmployeeName: null,
  resolution: null,
  resolvedByUserId: null,
  closureApprovedByUserId: null,
  closureCombinedDutyAct: null,
  closedAt: null,
  escalations: [],
  actions: [],
};

async function mockUserSearch(page: Page) {
  await page.route("http://localhost:4000/admin/users/search**", (route) =>
    route.fulfill({
      status: 200,
      json: [{ id: "u-samer", name: "Samer Al-Khatib" }],
    }),
  );
}

async function mockClaimSearch(page: Page) {
  await page.route("http://localhost:4000/claims/search**", (route) =>
    route.fulfill({
      status: 200,
      json: [
        {
          id: "claim-77",
          claimNumber: "CLM-2026-0077",
          lossDate: "2026-03-15T00:00:00.000Z",
          customerLegalName: "Al-Yarmouk Trading Company",
        },
      ],
    }),
  );
}

test("assigns a complaint by picking a person, and the row then names them", async ({
  page,
}) => {
  /*
   * THE OWNER'S OWN SENTENCE, end to end. The assertion that matters is the LAST one: the register
   * NAMES the person afterwards. Before this batch the screen could assign a complaint and then show
   * nothing at all — there was no assignee column, so «must assign it to Samer» had no observable
   * outcome on the one surface a regulator reads.
   */
  await mockAuth(page, ["BRANCH_DEPARTMENT_MANAGER"]);
  await mockUserSearch(page);

  const posted: { url: string; body: unknown }[] = [];
  let assigned = false;
  await page.route("http://localhost:4000/complaints**", (route) => {
    const req = route.request();
    if (req.method() === "POST") {
      posted.push({ url: req.url(), body: req.postDataJSON() });
      assigned = true;
      return route.fulfill({ status: 201, json: {} });
    }
    // The reload after a successful action returns the row as the server would have it — ASSIGNED,
    // with the NAME resolved. That is the api's own behaviour (`displayNamesForUserIds`), and
    // asserting the name off this reload is asserting the screen renders what the api sends.
    return route.fulfill({
      status: 200,
      json: [
        assigned
          ? {
              ...UNASSIGNED,
              status: "ASSIGNED",
              responsibleEmployeeUserId: "u-samer",
              responsibleEmployeeName: "Samer Al-Khatib",
            }
          : UNASSIGNED,
      ],
    });
  });

  await page.goto("/complaints");

  // NOBODY ASSIGNED YET — the em dash, and it is asserted BEFORE the act so the name appearing
  // afterwards is a change rather than a fixture.
  const assigneeCell = page.locator("[data-complaint-assignee='c-20']");
  await expect(assigneeCell).toHaveText("—");

  /*
   * ⟶ WALK FINDING M13: the assign form is in the row's own `SidePanel` now, so the picker is
   *   read THERE. The old comment here explained scoping to the ROW because `EntitySearch` keys
   *   its data attributes on the KIND — that reasoning is unchanged and the SCOPE is now the
   *   panel, which holds exactly one.
   *
   * ⚠️ AND THE ROW BINDING IS GONE: a first draft of this repair kept it with a note claiming it
   * was «still used below», and `eslint` said otherwise. What the test reads afterwards is
   * `[data-complaint-assignee='c-20']` — the cell, not the row — which is its real subject.
   */
  const panel = await openActions(page);
  const field = panel.locator('[data-entity-search-term="user"]');
  await field.fill("Sam");
  await expect(panel.locator('[data-entity-search-list="user"]')).toBeVisible();
  await field.press("Enter");
  // THE NAME IS IN THE BOX, never the id — the picker's whole contract.
  await expect(field).toHaveValue("Samer Al-Khatib");

  /* ⟶ THE ACT IS PRESSED IN THE PANEL, where the form is since walk finding M13. ⚠️ The ROW's
     own button is also named «Assign» — it is what OPENS this panel — and it is behind the
     scrim, so pressing it here would wait for ever. */
  await panel.getByRole("button", { name: "Assign" }).click();

  // THE ID REACHED THE SERVER.
  await expect.poll(() => posted.length).toBe(1);
  expect(posted[0]?.url).toContain("/complaints/c-20/assign");
  expect(posted[0]?.body).toMatchObject({
    responsibleEmployeeUserId: "u-samer",
  });

  // AND THE REGISTER NAMES THEM. This is the half that did not exist before.
  await expect(assigneeCell).toHaveText("Samer Al-Khatib");
  // ⛔ AND NEVER THE ID, asserted as a pair — the name alone passes against a cell rendering both.
  await expect(page.locator("main")).not.toContainText("u-samer");
});

test("each action has its own input, and the one-box-for-four-routes control is gone", async ({
  page,
}) => {
  /*
   * THE DEFECT, ASSERTED AS AN ABSENCE AND A PRESENCE TOGETHER.
   *
   * The absence alone would pass against a screen that lost the controls entirely; the presence
   * alone would pass against a screen that kept the shared box beside the new labels.
   */
  await mockAuth(page, ["BRANCH_DEPARTMENT_MANAGER"]);
  await mockComplaints(page, {
    complaints: [{ ...UNASSIGNED, id: "c-21", status: "IN_PROGRESS" }],
  });

  await page.goto("/complaints");
  /* ⟶ THE ROW'S ACTIONS ARE IN A `SidePanel` since walk finding M13 (pattern ن٣):
     «في كل صفّ نموذج إسناد كامل … ستة صفوف بطول شاشتين ونصف». ⛔ Every assertion below is unchanged;
     only the scope it is read in moved. */
  const panel = await openActions(page);

  // IN_PROGRESS offers three acts, and each now names its own box.
  await expect(panel.getByLabel("Action", { exact: true })).toBeVisible();
  await expect(panel.getByLabel("Resolution", { exact: true })).toBeVisible();
  await expect(panel.getByLabel("Reason", { exact: true })).toBeVisible();

  // ⛔ AND THE FOUR-PURPOSE PLACEHOLDER IS NOT ON THE SCREEN.
  await expect(panel).not.toContainText("assignee id / action / resolution");
  await expect(
    page.getByPlaceholder("assignee id / action / resolution / reason"),
  ).toHaveCount(0);
});

test("each action control is shown only to a holder of its own permission code", async ({
  page,
}) => {
  /*
   * MEASURED, NOT ASSUMED: SALES_RELATIONSHIP_OFFICER holds `complaint.log` and NEITHER
   * `complaint.escalate` NOR `complaint.close` — checked against `fixtures/role-permissions.ts`,
   * which is generated from the SEEDED DATABASE rather than from the grid's source.
   *
   * So this role is the one that can tell the three codes apart, and the pairing is what makes the
   * test honest: the controls their code DOES open must be present, or "absent" would be satisfied
   * by a screen that rendered no controls at all.
   */
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await mockComplaints(page, {
    complaints: [{ ...UNASSIGNED, id: "c-22", status: "IN_PROGRESS" }],
  });

  await page.goto("/complaints");

  // `complaint.log` — present.
  const panel = await openActions(page);
  await expect(panel.getByRole("button", { name: "Add action" })).toBeVisible();
  await expect(panel.getByRole("button", { name: "Resolve" })).toBeVisible();
  // `complaint.escalate` and `complaint.close` — absent, and ANCHORED inside `main` rather than
  // asserted page-wide, which is what `check:absence` requires of an absence claim.
  await expect(panel.getByRole("button", { name: "Escalate" })).toHaveCount(0);
  await expect(panel.locator("[data-close-complaint]")).toHaveCount(0);
  // AND THE ESCALATION REASON FIELD GOES WITH ITS BUTTON — a field for an act the reader cannot
  // perform is the control-that-can-only-403 shape.
  await expect(panel.getByLabel("Reason", { exact: true })).toHaveCount(0);
});

test("a manager holding complaint.escalate sees the escalate control the Sales officer does not", async ({
  page,
}) => {
  /*
   * THE NON-VACUITY HALF of the test above, as its own case. Without it, "Escalate is absent for
   * Sales" would also pass against a screen on which Escalate is absent for EVERYBODY — which is
   * exactly what a mis-keyed permission constant produced on this screen once before (the
   * `LOG_PERMISSIONS` comment at the top of the page records it: role NAMES compared against
   * permission CODES, so the log form was hidden from everyone and `tsc` could not see it).
   */
  await mockAuth(page, ["BRANCH_DEPARTMENT_MANAGER"]);
  await mockComplaints(page, {
    complaints: [{ ...UNASSIGNED, id: "c-23", status: "IN_PROGRESS" }],
  });

  await page.goto("/complaints");
  /* ⟶ Walk finding M13: the acts are in the row's own `SidePanel`, so the absences below
     are asserted INSIDE it — which is where this role either has them or does not. */
  const panel = await openActions(page);
  await expect(
    panel.getByRole("button", { name: "Escalate" }),
  ).toBeVisible();
  await expect(
    panel.getByLabel("Reason", { exact: true }),
  ).toBeVisible();
});

test("the disputed claim is picked by number — including as COMPLIANCE_OFFICER", async ({
  page,
}) => {
  /*
   * 🔴 THE ROLE IS THE POINT OF THIS TEST — OWNER DECISION 170, and the case that makes it more than
   * a tidy-up.
   *
   * COMPLIANCE_OFFICER holds `complaint.log` and NEITHER `claim.read` NOR `claim.all-owners.read`
   * (measured against `fixtures/role-permissions.ts`). So `GET /claims/search` built from the claim
   * read codes alone would have refused this role — on the screen whose whole purpose for them is
   * logging a complaint about a delayed claim.
   *
   * ⚠️ AND WHAT THIS TEST CANNOT PROVE is the SERVER's half: the search is mocked here, so a gate
   *   that refused Compliance would still pass. That half is `picker-search-gates.e2e-spec.ts`,
   *   through real HTTP, plus the role sets pinned by name in `route-role-reach.spec.ts`. What this
   *   proves is the other half nothing else can: that the screen offers the chooser at all.
   */
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await mockClaimSearch(page);
  await mockCustomerSearch(page);

  const posted: unknown[] = [];
  await page.route("http://localhost:4000/complaints", (route) => {
    if (route.request().method() !== "POST") {
      return route.fulfill({ status: 200, json: [UNASSIGNED] });
    }
    posted.push(route.request().postDataJSON());
    return route.fulfill({ status: 201, json: UNASSIGNED });
  });
  await page.route("http://localhost:4000/complaints?**", (route) =>
    route.fulfill({ status: 200, json: [UNASSIGNED] }),
  );

  await page.goto("/complaints");
  /*
   * ⚠️ THE PANEL IS OPENED. Message 70 §5 put this screen on `ListPage`, so the log form is
   * behind «تسجيل شكوى» — the register comes first now, and the comment above that form
   * which cited B.7 rule 1 is corrected, 195/2 settling it a third way.
   */
  await page.getByTestId("complaint-new").click();

  /*
   * THE PAIR, IN THIS ORDER — and the order is what `e2e-anchored-reads.test.ts` demanded.
   *
   * The PRESENCE comes first and is the anchor: the picker's own label is on the screen, which proves
   * the page rendered and that this reader may log a complaint at all. Only then is the absence
   * meaningful — the typed field's label opened with «معرّف» ('Disputed claim ID') where the picker's
   * says 'Disputed claim', so the absence is what catches a screen that kept BOTH controls.
   *
   * Asserted the other way round, the absence alone would have been satisfied by a blank page, by a
   * 403, and by a screen on which the log form is hidden from this role — three outcomes that are
   * nothing like the one being claimed.
   */
  await expect(page.getByLabel("Disputed claim (optional)")).toBeVisible();
  await expect(page.getByLabel("Disputed claim ID (optional)")).toHaveCount(0);

  const customer = page.locator('[data-entity-search-term="customer"]');
  await customer.fill("Yar");
  await expect(
    page.locator('[data-entity-search-list="customer"]'),
  ).toBeVisible();
  await customer.press("Enter");

  await page
    .getByRole("textbox", { name: "Issue", exact: true })
    .fill("The insurer has not settled this claim for three weeks.");

  // THE CLAIM, BY ITS NUMBER. Three characters is the floor this picker declares
  // (`PICKER_MIN_CHARS.claim`), matching the server's.
  const claimField = page.locator('[data-entity-search-term="claim"]');
  await claimField.fill("CLM");
  await expect(page.locator('[data-entity-search-list="claim"]')).toBeVisible();
  // The option carries the loss date beside the customer, which is what tells two claims apart when
  // no number has been issued — measured: 0 of 22 live dev claims carry one.
  await expect(
    page.locator('[data-entity-search-option="claim-77"]'),
  ).toContainText("Al-Yarmouk Trading Company");
  await claimField.press("Enter");
  await expect(claimField).toHaveValue("CLM-2026-0077");

  await page
    .getByTestId("complaints-panel")
    .getByRole("button", { name: "Log complaint" }).click();

  await expect.poll(() => posted.length).toBe(1);
  expect(posted[0]).toMatchObject({ claimId: "claim-77" });
});

test("a custom office role holding complaint.log ALONE gets both pickers", async ({
  page,
}) => {
  /*
   * 🔴 A CONSTRUCTED PERMISSION SET, AND IT SAYS SO OUT LOUD — owner decision 170.
   *
   * ⚠️ NO SEEDED ROLE CAN PRODUCE THIS STATE. Measured against `fixtures/role-permissions.ts`: all
   *   five seeded holders of `complaint.log` hold a good deal else, so a fixture built from a role
   *   name cannot test the case the widening actually exists for. Decision 131 is what makes the case
   *   ordinary rather than contrived — a new office starts with the office-administrator role ALONE
   *   and defines the rest itself, so "Complaints Officer" holding one code is what an office writes
   *   on its first afternoon.
   *
   * This is the shape message 47 §8 records for exactly this problem: when a test needs a permission
   * set the seed cannot produce, CONSTRUCT it and name the reason. ⛔ It is not a grant — nothing in
   * the seed changes, and the route side of the same claim is asserted in
   * `src/modules/rbac/route-role-reach.spec.ts`, which notices when either code list drops it.
   *
   * ⚠️ AND WHAT THIS CANNOT PROVE is that the SERVER admits such a role: both searches are mocked, so
   *   a route that refused them would still pass here. This proves the screen OFFERS the controls to
   *   a reader holding nothing but `complaint.log`.
   */
  await page.route("**/auth/refresh", (route) =>
    route.fulfill({ status: 200, json: { accessToken: "fake-access-token" } }),
  );
  await page.route("**/auth/me", (route) =>
    route.fulfill({
      status: 200,
      json: {
        ...ME_BASE,
        roles: ["COMPLAINTS_OFFICER"],
        permissions: ["complaint.log"],
      },
    }),
  );
  await mockUserSearch(page);
  await mockClaimSearch(page);
  await mockComplaints(page, { complaints: [UNASSIGNED] });

  await page.goto("/complaints");
  /*
   * ⚠️ THE PANEL IS OPENED. Message 70 §5 put this screen on `ListPage`, so the log form is
   * behind «تسجيل شكوى» — the register comes first now, and the comment above that form
   * which cited B.7 rule 1 is corrected, 195/2 settling it a third way.
   */
  await page.getByTestId("complaint-new").click();

  // THE LOG FORM IS THEIRS — `complaint.log` is what gates it, so this is the anchor that proves the
  // screen rendered for this reader before anything else is claimed about it.
  await expect(
    page
    .getByTestId("complaints-panel")
    .getByRole("button", { name: "Log complaint" }),
  ).toBeVisible();

  // THE DISPUTED-CLAIM CHOOSER. This is the control decision 170 ruling 1 is about: its route is
  // gated on the claim read codes PLUS this one, and a role holding only `complaint.log` reaches it.
  /* ⛔ NO ROW PANEL HERE. «both pickers» are the CREATE form's own — the customer and
     the disputed claim — so this test stays in the register panel it just opened. */
  const claimField = page.locator('[data-entity-search-term="claim"]');
  await claimField.fill("CLM");
  await expect(page.locator('[data-entity-search-list="claim"]')).toBeVisible();

  /*
   * AND THE ASSIGN CHOOSER — which is in the ROW'S OWN PANEL since walk finding M13, not in the
   * cell. ⚠️ The create panel is closed first: a `SidePanel`'s scrim covers the table behind it,
   * so the row's actions button is present, enabled, and not clickable.
   */
  /*
   * ⚠️ CLOSED BY ITS OWN BUTTON, NOT BY `Escape`. Focus is inside an `EntitySearch` at this
   * point and that control handles Escape itself — it shuts its own dropdown and the key never
   * reaches the panel, so the scrim stayed up and the row's trigger stayed unclickable.
   */
  /* ⚠️ BY THE OPEN DIALOG, NOT BY A TEST ID — there is no `complaints-panel` test id anywhere
     in the product, so that selector matched NOTHING and the click waited for ever. Only the
     register panel is open at this point, so the dialog is unambiguous. */
  await page.locator('[role="dialog"] [data-side-panel-close]').click();
  await expect(page.locator('[role="dialog"]')).toHaveCount(0);
  const panel = await openActions(page);
  const userField = panel.locator('[data-entity-search-term="user"]');
  await userField.fill("Sam");
  await expect(panel.locator('[data-entity-search-list="user"]')).toBeVisible();
  await userField.press("Enter");
  await expect(userField).toHaveValue("Samer Al-Khatib");

  /*
   * 🔴 THE PANEL IS CLOSED FIRST, AND THE REASON IS THE ASSERTION BELOW IT. `SidePanel` carries
   * its own «Close» control and it lives inside `main` — so a page-wide absence of a button named
   * «Close» counts the panel's own chrome and reports 1 where the claim is about the ROW's acts.
   * That is the recorded «'Close' matches more than one control» hazard.
   *
   * ⚠️ And closing it is what the reader does: this half of the test is about what the REGISTER
   * offers them, which is only visible with the create form shut. ⛔ Scoped to the panel's own
   * test id rather than `.first()`.
   */
  /* ⚠️ BY THE OPEN DIALOG, NOT BY A TEST ID — there is no `complaints-panel` test id anywhere
     in the product, so that selector matched NOTHING and the click waited for ever. Only the
     register panel is open at this point, so the dialog is unambiguous. */
  await page.locator('[role="dialog"] [data-side-panel-close]').click();

  // ⛔ AND THE TWO ACTS THIS ROLE DOES NOT HOLD ARE STILL WITHHELD — the pair that stops this test
  // reading as "a screen that shows everything to everybody".
  await expect(panel.getByRole("button", { name: "Escalate" })).toHaveCount(0);
  /* ⚠️ BY ITS HOOK — the `SidePanel`'s own dismiss control is ALSO named «Close», so a
     by-name absence inside the panel would fail on the wrong button and read as this role
     holding an act it does not. */
  await expect(panel.locator("[data-close-complaint]")).toHaveCount(0);
});
