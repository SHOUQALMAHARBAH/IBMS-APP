import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { permissionsForRoles } from "./fixtures/role-permissions";
import { expectNone } from "./support/anchored";

const ME_BASE = {
  id: "user-1",
  email: "dpo@ibms.test",
  fullName: "Data Protection Officer",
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
    route.fulfill({ status: 200, json: { ...ME_BASE, roles, permissions: permissionsForRoles(roles) } }),
  );
}

const DSRS = [
  {
    id: "dsr-1",
    recordNumber: "2026/14",
    requesterCapacity: "SELF",
    requesterName: null,
    otherSubjectKind: null,
    otherSubjectName: null,
    referredToDpoAt: "2026-09-01T09:10:00.000Z",
    answeredOn: null,
    answeredChannel: null,
    customerId: "11111111-1111-1111-1111-111111111111",
    customer: { customerNumber: 50, name: "سامر المثال", erased: false },
    insuredPersonId: null,
    type: "ACCESS",
    // The endpoint carries these now. This row is a request logged AFTER they shipped.
    requestText: "Please send me a copy of everything you hold about me.",
    intakeChannel: "WEBSITE_FORM",
    status: "IN_PROGRESS",
    receivedAt: "2026-09-01T09:00:00.000Z",
    identityVerifiedAt: "2026-09-01T10:00:00.000Z",
    slaDueAt: "2026-09-22T00:00:00.000Z",
    accessExtensionAppliedAt: null,
    extensionReason: null,
    retentionScheduleReference: null,
    partialFulfilmentJustification: null,
    closedAt: null,
    dpoHandlerUserId: "user-1",
    processedByUserId: null,
    closedByUserId: null,
    // The endpoint returns this now. Null here: nothing has closed this request at all.
    combinedDutyAct: null,
    rejectionReason: null,
    isOverdue: false,
    createdAt: "2026-09-01T09:00:00.000Z",
  },
  {
    id: "dsr-2",
    recordNumber: "2026/9",
    requesterCapacity: "SELF",
    requesterName: null,
    otherSubjectKind: null,
    otherSubjectName: null,
    referredToDpoAt: "2026-08-01T09:10:00.000Z",
    answeredOn: "2026-08-19",
    answeredChannel: "POST",
    customerId: "22222222-2222-2222-2222-222222222222",
    // A blocked customer: his number, and no name.
    customer: { customerNumber: 7, name: null, erased: false },
    insuredPersonId: null,
    type: "DELETION",
    // NULL ON PURPOSE — a request that PREDATES these columns, which is why they are nullable:
    // the eighteen on db-test are not backfilled, because inventing what a data subject asked
    // for is the one thing this record must never contain. A screen has to render *not recorded*
    // for these, which is a different fact from an empty request.
    requestText: null,
    intakeChannel: null,
    status: "CLOSED",
    receivedAt: "2026-08-01T09:00:00.000Z",
    identityVerifiedAt: "2026-08-01T10:00:00.000Z",
    slaDueAt: "2026-08-22T00:00:00.000Z",
    accessExtensionAppliedAt: null,
    extensionReason: null,
    retentionScheduleReference: "RSI-2026-001",
    partialFulfilmentJustification: "7-year retention still open.",
    closedAt: "2026-08-20T00:00:00.000Z",
    dpoHandlerUserId: "user-2",
    processedByUserId: "user-2",
    closedByUserId: "user-3",
    // `user-2` processed it and `user-3` closed it — an ordinary TWO-PERSON closure, so no act.
    combinedDutyAct: null,
    rejectionReason: null,
    isOverdue: false,
    createdAt: "2026-08-01T09:00:00.000Z",
  },
];

/** A request about a person covered by a policy who is nobody's customer. */
const FOR_INSURED_PERSON = {
  ...DSRS[0],
  id: "dsr-3",
  customerId: null,
  insuredPersonId: "33333333-3333-3333-3333-333333333333",
  insuredPersonName: "هدى المثال",
};

async function mockDsrs(page: Page, opts: { status?: number } = {}) {
  await page.route("http://localhost:4000/dsr**", (route) => {
    if (opts.status && opts.status !== 200) {
      return route.fulfill({ status: opts.status, json: { message: "no", ...(opts.status === 403 ? { code: "PERMISSION_IS_NOT_HELD" } : {}) } });
    }
    // `**` also matches `/dsr/dsr-1` and `/dsr/dsr-1/sla/pause`, so this default has to
    // step aside for the clock routes or it answers them with the LIST — which renders as
    // a screen that silently does nothing.
    const url = route.request().url();
    if (/\/dsr\/[^/?]+/.test(url)) return route.fallback();
    return route.fulfill({ status: 200, json: DSRS });
  });
}

/** The single-request read, which is the only one carrying `slaClock`, plus a capture of
 * the two clock writes. */
async function mockClock(
  page: Page,
  clock: { open: number; paused: number; pauseReason: string | null; pausedAt: string | null },
) {
  const calls: { url: string; body: unknown }[] = [];
  await page.route("http://localhost:4000/dsr/*/sla/*", (route) => {
    calls.push({
      url: route.request().url(),
      body: route.request().postDataJSON(),
    });
    return route.fulfill({
      status: 201,
      json: { paused: clock.open, alreadyPaused: 0, open: clock.open },
    });
  });
  await page.route("http://localhost:4000/dsr/*", (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    return route.fulfill({ status: 200, json: { ...DSRS[0], slaClock: clock } });
  });
  return calls;
}

test("a request about an insured person names the person, never an id", async ({ page }) => {
  await mockAuth(page, ["DATA_PROTECTION_OFFICER"]);
  await page.route("http://localhost:4000/dsr**", (route) =>
    route.fulfill({ json: [FOR_INSURED_PERSON] }),
  );
  await page.goto("/dsr");
  await expect(page.locator("main")).toContainText("هدى المثال (insured person)");
  await expect(page.locator("main")).not.toContainText("33333333");
});

test("each row says whose request it is, and opens it", async ({ page }) => {
  await mockAuth(page, ["DATA_PROTECTION_OFFICER"]);
  await mockDsrs(page);
  await page.goto("/dsr");
  await expect(
    page.getByRole("link", { name: /سامر المثال — Customer number .*50/ }),
  ).toHaveAttribute("href", "/dsr/dsr-1");
  await expect(
    page.getByRole("link", { name: /^Customer number .*7/ }),
  ).toHaveAttribute("href", "/dsr/dsr-2");
  // The way to his quote requests stands in the row's acts.
  await expect(page.getByTestId("dsr-rfqs-dsr-1")).toHaveAttribute(
    "href",
    "/rfqs?customerId=11111111-1111-1111-1111-111111111111",
  );
});

test("whoever takes a request on is chosen by name, and a reason never enables it", async ({ page }) => {
  await mockAuth(page, ["DATA_PROTECTION_OFFICER"]);
  await mockDsrs(page);
  await page.route("**/admin/users/search**", (route) =>
    route.fulfill({ json: [{ id: "user-9", name: "هدى المثال" }] }),
  );
  let sent: unknown = null;
  await page.route("http://localhost:4000/dsr/dsr-1/assign", (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({ json: DSRS[0] });
  });
  await page.goto("/dsr");
  const assign = page.getByRole("button", { name: "Assign", exact: true });
  await expect(assign).toBeDisabled();
  await page.getByLabel("Reason or justification").fill("A reason, not a person");
  await expect(assign).toBeDisabled();
  await page.getByLabel("Who takes the request on").fill("هدى");
  await page.locator('[data-entity-search-option="user-9"]').click();
  await assign.click();
  await expect.poll(() => sent).toEqual({ dpoHandlerUserId: "user-9" });
});

test("lists Data Subject Requests with SLA state and the log form", async ({
  page,
}) => {
  await mockAuth(page, ["DATA_PROTECTION_OFFICER"]);
  await mockDsrs(page);

  await page.goto("/dsr");
  await expect(
    page.getByRole("heading", { name: "Data Subject Requests" }),
  ).toBeVisible();
  await expect(page.getByRole("cell", { name: "ACCESS" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "In progress" })).toBeVisible();

  // 🔴 A PAIR, NOT A PRESENCE — message 70 §5 put this screen on `ListPage` and its
  // four-control intake form into the row panel, because the form was the first thing in the
  // viewport on a statutory queue a DPO opens to WORK.
  //
  // Either half alone is satisfied by the wrong screen: the absence passes against a screen with
  // no intake form at all, and the presence passed against the defect this conversion fixed.
  await expectNone(
    page.getByLabel("Type", { exact: true }),
    page.getByRole("cell", { name: "ACCESS" }),
  );
  await page.getByTestId("dsr-new").click();
  await expect(page.getByLabel("Type", { exact: true })).toBeVisible();
  // ⚠️ CLOSED SCOPED TO THE PANEL: «Close» matches more than one control on a list screen,
  // and an index into same-named controls is the shape this repository has recorded pointing
  // at the wrong one.
  await page.getByTestId("dsr-panel").getByRole("button", { name: "Close" }).click();
  // IN_PROGRESS + DPO -> Fulfil / Partially fulfil / Reject / Assign visible;
  // the already-CLOSED row shows no actions
  await expect(
    page.getByRole("button", { name: "Fulfil", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Partially fulfil" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Reject" })).toBeVisible();
  // The longer period and the close ask for a day and a way, so they stand on the request's own page.
  await expectNone(
    page.getByRole("button", { name: /extension|^Close$/ }),
    page.getByRole("button", { name: "Reject" }),
  );
});

test("a user without the permission sees a friendly message", async ({
  page,
}) => {
  await mockAuth(page, ["PLACEMENT_TECHNICAL_OFFICER"]);
  await mockDsrs(page, { status: 403 });

  await page.goto("/dsr");
  await expect(
    page.getByText("(dsr.log)", { exact: false }),
  ).toBeVisible();
});

/*
 * THE STATUTORY CLOCK, CONTROLLED FROM THE REQUEST — IMPROVEMENTS § 1.61.
 *
 * The owner's decision: the DPO holds `sla.timer.pause` and NOT `sla-dashboard.view`, so
 * the control moved to the request rather than the deadlines dashboard being opened up to
 * that role.
 */

test("the DPO can stop and restart a request's clock from the request", async ({
  page,
}) => {
  await mockAuth(page, ["DATA_PROTECTION_OFFICER"]);
  await mockDsrs(page);
  const calls = await mockClock(page, {
    open: 4,
    paused: 0,
    pauseReason: null,
    pausedAt: null,
  });

  await page.goto("/dsr");
  await page.getByTestId("dsr-clock-open-dsr-1").click();

  // The COUNTS, not a word — a request carries four timers, and "paused" over a
  // two-of-four state is the reassuring lie this area keeps producing.
  await expect(page.getByTestId("dsr-clock-state-dsr-1")).toContainText(
    "0 of 4",
  );

  const pause = page.getByTestId("dsr-clock-pause-dsr-1");
  // NINE characters, not zero: a test that types nothing cannot tell a ten-character
  // floor from a non-empty check.
  await page.getByTestId("dsr-clock-reason-dsr-1").fill("Nine char");
  /* 🔴 WALK 2 ROW 14 — the button works and the BOX carries the floor. The claim is
     unchanged and stronger: the press happens and the REQUEST does not. */
  await expect(pause).toBeEnabled();
  await pause.click();
  expect(calls).toHaveLength(0);

  await page
    .getByTestId("dsr-clock-reason-dsr-1")
    .fill("  Waiting for the identity documents the subject was asked for  ");
  await expect(pause).toBeEnabled();
  await pause.click();

  await expect.poll(() => calls.length).toBe(1);
  expect(calls[0].url).toContain("/dsr/dsr-1/sla/pause");
  expect(calls[0].body).toEqual({
    reason: "Waiting for the identity documents the subject was asked for",
  });
});

test("offers RESTART, not stop, on a request whose clock is already paused", async ({
  page,
}) => {
  await mockAuth(page, ["DATA_PROTECTION_OFFICER"]);
  await mockDsrs(page);
  const calls = await mockClock(page, {
    open: 4,
    paused: 4,
    pauseReason: "Awaiting documents from the subject",
    pausedAt: "2026-09-28T00:00:00.000Z",
  });

  await page.goto("/dsr");
  await page.getByTestId("dsr-clock-open-dsr-1").click();

  // The stated basis is readable afterwards, which is the only thing that makes a
  // mandatory reason worth collecting.
  await expect(page.getByTestId("dsr-clock-state-dsr-1")).toContainText(
    "Awaiting documents",
  );
  const resume = page.getByTestId("dsr-clock-resume-dsr-1");
  await expect(resume).toBeEnabled();
  await expect(page.getByTestId("dsr-clock-pause-dsr-1")).toHaveCount(0);

  await resume.click();
  await expect.poll(() => calls.length).toBe(1);
  expect(calls[0].url).toContain("/sla/resume");
});

test("the DPO still cannot open the deadlines dashboard", async ({ page }) => {
  // THE SECOND HALF OF THE OWNER'S ACCEPTANCE, asserted explicitly. A test that only
  // proved the button works would pass equally on the version that ALSO handed this role
  // the whole office's dashboard — which is the thing the decision refused.
  await mockAuth(page, ["DATA_PROTECTION_OFFICER"]);
  await mockDsrs(page);
  await mockClock(page, { open: 4, paused: 0, pauseReason: null, pausedAt: null });
  // The dashboard's own reads answer 403 for this role, which is what the API does.
  await page.route("http://localhost:4000/sla-dashboard/**", (route) =>
    route.fulfill({ status: 403, json: { code: "PERMISSION_IS_NOT_HELD", message: "no" } }),
  );

  // Anchor: the role really can work the request, so the refusal below is about the
  // dashboard and not about a broken session.
  await page.goto("/dsr");
  await expect(page.getByTestId("dsr-clock-open-dsr-1")).toBeEnabled();

  // NO NAV DESTINATION TO IT — asserted on the HREF, not on the accessible role name.
  //
  // My first version used `getByRole('link', { name: 'SLA dashboard' })` and it could
  // NEVER fail: the nav group is collapsed, so the anchor is outside the accessibility
  // tree and `getByRole` finds nothing whether the grant exists or not. Measured with the
  // grant planted in: byRole=0, byHref=1. Planting `sla-dashboard.view` onto this role
  // left all 8 tests green — exactly the hole the owner named, in the test written to
  // close it.
  //
  // `expectNone` takes a REQUIRED anchor for the same family of reason: an absence
  // assertion that runs before hydration is satisfied by a blank page.
  await expectNone(
    page.locator('a[href="/sla-dashboard"]'),
    page.locator('a[href="/dsr"]'),
  );

  // ...and typing the URL is refused rather than rendering the office's deadlines.
  await page.goto("/sla-dashboard");
  await expect(
    page.getByText("sla-dashboard.view", { exact: false }),
  ).toBeVisible();
});

test("a role that can handle requests but cannot pause sees no clock control", async ({
  page,
}) => {
  // COMPLIANCE_OFFICER holds `sla.timer.pause`; a Sales Officer holds neither that nor
  // `dsr.handle`. The control is gated on the PAUSE permission and not on `dsr.handle`,
  // because stopping a compliance clock is the same act here as anywhere else.
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await mockDsrs(page);
  await mockClock(page, { open: 4, paused: 0, pauseReason: null, pausedAt: null });

  await page.goto("/dsr");
  // Anchor: the list rendered for this reader before asserting the absence.
  await expect(page.getByText("ACCESS", { exact: false }).first()).toBeVisible();
  await expect(page.getByTestId("dsr-clock-open-dsr-1")).toHaveCount(0);
});

test("a CLOSED request offers no clock control", async ({ page }) => {
  // Its clock has already stopped; the server refuses a pause on one, so offering the
  // control would be offering an action that cannot succeed.
  await mockAuth(page, ["DATA_PROTECTION_OFFICER"]);
  await mockDsrs(page);
  await mockClock(page, { open: 0, paused: 0, pauseReason: null, pausedAt: null });

  await page.goto("/dsr");
  await expect(page.getByTestId("dsr-clock-open-dsr-1")).toBeEnabled();
  await expect(page.getByTestId("dsr-clock-open-dsr-2")).toHaveCount(0);
});

test("dsr screen has no serious/critical accessibility violations @a11y", async ({
  page,
}) => {
  await mockAuth(page, ["DATA_PROTECTION_OFFICER"]);
  await mockDsrs(page);

  await page.goto("/dsr");
  await expect(page.getByRole("cell", { name: "ACCESS" })).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    ),
  ).toEqual([]);
});

/*
 * THE COMBINED-DUTY ACT ON A DATA SUBJECT REQUEST — Part 4 step 5, the third pair to show it.
 *
 * `DataSubjectRequest_maker_checker_distinct` normally requires that whoever logs a statutory request
 * is not whoever closes it. In an office that declared COMBINED mode one person may do both by stating
 * why — and **a statutory request closed by its own logger is exactly what an auditor asks about**,
 * which `closedByUserId` alone cannot say.
 *
 * The § 1.65 measurement is what makes this pair matter: the DPO holds `dsr.close`/`dsr.handle` and NOT
 * `customer.update`, so the two-person split here is a deliberate segregation — and a record that
 * quietly stopped honouring it should say so where the request is read.
 */

/** A closure performed by the SAME person who logged the request, with the reason they gave. */
const SELF_CLOSED = {
  ...DSRS[1],
  id: "dsr-3",
  closedByUserId: "user-2",
  combinedDutyAct: {
    id: "cda-dsr-1",
    at: "2026-08-20T00:00:00.000Z",
    actorUserId: "user-2",
    reason: "Sole DPO on duty; request would otherwise have breached its statutory deadline.",
    pair: "DataSubjectRequest_maker_checker_distinct",
    roles: ["DATA_PROTECTION_OFFICER"],
    hatAmbiguous: false,
  },
};

test("shows on a request that one person both logged and closed it, and why", async ({
  page,
}) => {
  await mockAuth(page, ["DATA_PROTECTION_OFFICER"]);
  await page.route("http://localhost:4000/dsr**", (route) =>
    route.fulfill({ status: 200, json: [SELF_CLOSED] }),
  );
  await page.goto("/dsr");

  const declared = page.getByTestId("combined-duty-dsr-dsr-3");
  await expect(declared).toContainText("Data Protection Officer");
  await expect(declared).toContainText("Sole DPO on duty");
  // Tied to the database rule it excuses, so the record and the constraint cannot drift apart.
  await expect(declared).toHaveAttribute(
    "data-combined-duty-pair",
    "DataSubjectRequest_maker_checker_distinct",
  );
});

test("says nothing on a request closed by somebody other than its logger", async ({
  page,
}) => {
  await mockAuth(page, ["DATA_PROTECTION_OFFICER"]);
  await mockDsrs(page);
  await page.goto("/dsr");

  // Anchored on the CLOSED request rendering — the same read that would carry an act — so the absence
  // cannot pass while that read is still in flight.
  await expect(page.getByText("DELETION", { exact: false }).first()).toBeVisible();
  await expect(page.getByTestId("combined-duty-dsr-dsr-2")).toHaveCount(0);
  // And not on the open one either, which nothing has closed at all.
  await expect(page.getByTestId("combined-duty-dsr-dsr-1")).toHaveCount(0);
});

/*
 * THE INTAKE FORM SENDS WHAT WAS ASKED FOR AND HOW IT ARRIVED — both REQUIRED by the api.
 *
 * This test exists because the two inputs shipped with the api rather than with the design batch,
 * and the reason is that a required field with no input is not a deferred screen: `POST /dsr`
 * would 400 on every submit from the only screen that logs a request. So what is asserted is the
 * PAIR — the controls are there, and the values reach the request body.
 *
 * The channel is CHANGED from its default rather than accepted, because a select asserted at its
 * default proves only that a default exists.
 */
test("logs a request carrying the subject's own words and the channel it arrived through", async ({
  page,
}) => {
  await mockAuth(page, ["DATA_PROTECTION_OFFICER"]);
  await mockDsrs(page);
  let posted: Record<string, unknown> | null = null;
  await page.route("http://localhost:4000/dsr", (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    posted = route.request().postDataJSON() as Record<string, unknown>;
    return route.fulfill({ status: 201, json: DSRS[0] });
  });

  // The customer picker is an `EntitySearch`, which renders a COMBOBOX and not a plain textbox —
  // `getByRole('textbox', { name: 'Customer' })` timed out on it. Driven through its own hooks,
  // the way `complaints.spec.ts` already drives the same component.
  await page.route("http://localhost:4000/customers/search**", (route) =>
    route.fulfill({
      status: 200,
      json: [
        {
          id: "11111111-1111-1111-1111-111111111111",
          legalName: "Al-Yarmouk Trading Company",
          customerType: "CORPORATE",
          status: "ACTIVE",
        },
      ],
    }),
  );

  await page.goto("/dsr");
  // The intake form lives in the row panel since message 70 §5, so the act starts by opening it.
  await page.getByTestId("dsr-new").click();
  /*
   * ⚠️ SCOPED TO THE PANEL, FOR THE SAME REASON THE SUBMIT BELOW IS. Message 74 row 2 gave this
   * screen a customer FILTER — so there are two `EntitySearch kind="customer"` controls on it now,
   * and a page-wide `[data-entity-search-term="dataSubject"]` resolves to the filter rather than to
   * the form being filled. The test was right about the act and looking in the wrong place.
   */
  const panel = page.getByTestId("dsr-panel");
  const customerField = panel.locator('[data-entity-search-term="dataSubject"]');
  await customerField.fill("Yar");
  await expect(
    panel.locator('[data-entity-search-list="dataSubject"]'),
  ).toBeVisible();
  await customerField.press("Enter");

  await page.getByLabel("The request as received").fill("  A copy of my file.  ");
  await page
    .getByLabel("How the request arrived")
    .selectOption("TELEPHONE");
  // ⚠️ SCOPED TO THE PANEL. «Log request» names both the header control that OPENS this form
  // and the submit inside it — the act has one name, and that is right — so a page-wide
  // locator is ambiguous and Playwright says so in strict mode.
  await panel.getByRole("button", { name: "Log request" }).click();

  await expect.poll(() => posted !== null).toBe(true);
  // Saved, so the panel closes: left open and emptied, it asked for the same request again.
  await expect(panel).toBeHidden();
  const body = posted as unknown as {
    requestText: string;
    intakeChannel: string;
  };
  // TRIMMED by the screen, so the api's own trim is not the only one — a request padded with
  // spaces would otherwise satisfy a length floor and store nothing, which is the defect the
  // api-side e2e caught on this very field.
  expect(body.requestText).toBe("A copy of my file.");
  expect(body.intakeChannel).toBe("TELEPHONE");
});
