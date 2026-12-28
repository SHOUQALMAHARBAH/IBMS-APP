import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { expectAbsentWithin, expectNone } from "./support/anchored";
import {
  useTheme,
  type BaseTheme,
} from "./fixtures/base-style";
import { permissionsForRoles } from "./fixtures/role-permissions";
import {
  CLAIMS_API,
  CLAIM_FILE_URL,
  claimFile,
  claimsPage,
  decidedClaim,
  followFacts,
  lightClaim,
  sentClaim,
} from "./fixtures/claim-file";
import { MODULE10 } from "../lib/i18n/translations/module10";

/*
 * The claims queue — `/claims` and `/claims/[id]`.
 *
 * These screens exist because a CLAIMS_OFFICER could not reach the one set of
 * forms the role exists to operate: every route to a claim went through
 * `/opportunities/[id]`, a screen behind an `opportunity.read` the role does NOT
 * hold. Structurally the same defect as the Policy Checking Officer routing gap,
 * and covered the same way here.
 *
 * ## MODULE 10 — THE LIGHT FORM («قرارات ٩ تشرين الأول» رقم ٤٣)
 *
 * The office no longer registers, assesses, approves or settles a claim: it FOLLOWS it. So the
 * fixtures here are in the six light states, the record is read from `GET /claims/:id/file`, and
 * the two tests that proved the ASSESSMENT path had no dead end (one stamp recorded, the other
 * still reachable; a claim in documentation keeping submit) are REPLACED by the same property on
 * the path that exists now — see the two tests under «no dead end» below, which name what they
 * replaced.
 *
 * The role assertions below are the point of this file: they pin that the
 * screens work for the role that was locked out, using that role's REAL
 * seeded permission set rather than a convenient superset.
 */

const ME_BASE = {
  id: "user-1",
  email: "claims@ibms.test",
  fullName: "Claims Officer",
  languagePreference: "EN",
  mfaEnabled: false,
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
};

async function mockAuth(
  page: Page,
  roles: string[] = ["CLAIMS_OFFICER"],
  languagePreference: "AR" | "EN" = "EN",
) {
  await page.route("**/auth/refresh", (route) =>
    route.fulfill({ status: 200, json: { accessToken: "fake-access-token" } }),
  );
  await page.route("**/auth/me", (route) =>
    route.fulfill({
      status: 200,
      json: {
        ...ME_BASE,
        roles,
        // DECISION 157 - the home page greets a person with their role's NAME, so
        // /auth/me carries the display names beside the machine names. A fixture that
        // omits this makes `user.roleNames.length` throw and the shell render
        // "This page couldn't load" - a broken SCREEN rather than a stale mock.
        roleNames: roles.map((r) => ({ ar: r, en: r })),
        languagePreference,
        permissions: permissionsForRoles(roles),
      },
    }),
  );
  await page.route("http://localhost:4000/notifications", (route) =>
    route.fulfill({ status: 200, json: { items: [], total: 0 } }),
  );
}

/*
 * ⚠️ `stageCounts` IS PART OF THE ENVELOPE — owner decision 166's strip (message 66 §4). A fixture
 * without it leaves every stage reading zero, which is indistinguishable from an office with no
 * claims; `ONE_AT_THE_COMPANY` puts the one fixture claim in its own stage so the strip is
 * non-vacuous in every test that uses it.
 */
const ONE_AT_THE_COMPANY = { stageCounts: { SENT_TO_COMPANY: 1 } };

/**
 * A claim WITH THE COMPANY that the company has not answered in its agreed period — the one state
 * that carries both things the list exists to show: where the claim stands, and that somebody has
 * to chase it.
 */
const CLAIM = sentClaim(
  {},
  { late: true, lateSince: "2026-09-19T00:00:00.000Z", daysWaiting: 14 },
);

const QUEUE_URL = CLAIMS_API;

const EN = MODULE10.EN;
const AR = MODULE10.AR;

test("a Claims Officer lands on the queue and sees the triage signals", async ({
  page,
}) => {
  await mockAuth(page);
  await page.route(`${QUEUE_URL}**`, (route) =>
    route.fulfill({ status: 200, json: claimsPage([CLAIM], ONE_AT_THE_COMPANY) }),
  );

  await page.goto("/claims");
  await expect(page.getByRole("heading", { name: "Claims" })).toBeVisible();
  const row = page.locator("[data-pipeline-row='clm-1']");
  await expect(row).toContainText("CLM-2026-0007");

  /*
   * MODULE 10 PART 3 — company · customer · policy · responsible employee. The company's name is
   * the one the resolver gives for the reader's language; this reader is English.
   */
  await expect(row).toContainText("Jordan Insurance Company");
  await expect(row).toContainText("Acme Trading Co");
  await expect(row).toContainText("POL-2026-0451");
  await expect(row).toContainText("Lina Haddad");

  // The row carries STATE, not just a link — this is a queue, not an index.
  // The badge shows the LABEL while `data-*` keeps the raw code. Scoped to the badge: the same
  // label is also a stage on the strip, so an unscoped lookup is a strict-mode violation.
  await expect(row.locator('[data-claim-status="SENT_TO_COMPANY"]')).toHaveText(
    EN.m10StateSent,
  );
  /*
   * THE ONE TRIAGE SIGNAL OF THE LIGHT FORM. The two old ones — «awaiting insurer» and
   * «documentation incomplete» — were the office's own assessment path; what the office acts on
   * now is that the company did not answer in time, in the owner's words.
   */
  await expect(row.locator("[data-claim-late]")).toHaveText(EN.m10LateBadge);

  /*
   * ── owner decision 166's strip, on claims — in the SIX light states ──
   *
   * `CLOSED` is still the only terminal one, so a claim the company decided and a claim whose
   * customer was told both sit in the OPEN half: somebody still has to close them.
   */
  await expect(page.locator("[data-pipeline-table='claims']")).toBeVisible();
  await expect(
    page.getByTestId("pipeline-stage-SENT_TO_COMPANY").locator("[data-step-count]"),
  ).toHaveText("1");
  for (const open of [
    "REPORTED",
    "COMPANY_ASKED_FOR_PAPERS",
    "COMPANY_DECIDED",
    "CUSTOMER_TOLD",
  ]) {
    await expect(page.getByTestId(`pipeline-stage-${open}`)).toBeVisible();
  }
  await expect(page.getByTestId("pipeline-stage-CLOSED")).toBeVisible();
  // «كل المفتوحين» counts the open half only, so the one fixture claim is in it.
  await expect(
    page.getByTestId("pipeline-stage-ALL_OPEN").locator("[data-step-count]"),
  ).toHaveText("1");
  /*
   * ⛔ AND NONE OF THE EIGHT OLD WORDS IS A STAGE ANY MORE. They survive as labels for the status
   * history only; a strip that still offered «Under assessment» would offer a stage no claim can
   * be in. Scoped to the strip, which is asserted visible first.
   */
  const strip = page.locator("[data-pipeline-strip]");
  for (const gone of [
    "NOTIFIED",
    "REGISTERED",
    "DOCUMENTATION_IN_PROGRESS",
    "UNDER_ASSESSMENT",
    "APPROVED",
    "PARTIALLY_APPROVED",
    "DECLINED",
    "SETTLED",
  ]) {
    await expectAbsentWithin(strip, (s) => s.getByTestId(`pipeline-stage-${gone}`));
  }

  /*
   * «أيام الانتظار» — how long the claim has been WITH THE COMPANY, from the server. And ⛔ no
   * «راكد» mark on the LIST: the office's own stale limit is shown on the claim's record, and the
   * list's `Pipeline` stale machinery stays switched off.
   */
  await expect(row).toContainText("14 days");
  await expectNone(page.locator("[data-pipeline-stale-mark]"), row);
});

test("a claim that is not with the company says so instead of showing a day count", async ({
  page,
}) => {
  /*
   * NON-VACUITY for the «14 days» above, and the other half of the column: a REPORTED claim has
   * not been sent, so a zero would be a false statement about the company.
   */
  await mockAuth(page);
  await page.route(`${QUEUE_URL}**`, (route) =>
    route.fulfill({
      status: 200,
      json: claimsPage([lightClaim()], { stageCounts: { REPORTED: 1 } }),
    }),
  );
  await page.goto("/claims");
  const row = page.locator("[data-pipeline-row='clm-1']");
  await expect(row).toContainText(EN.m10NotWaiting);
  // And a claim the company is NOT late on carries no late badge.
  await expectNone(row.locator("[data-claim-late]"), row);
});

test("the sidebar offers Claims to a Claims Officer and hides it without claim.read", async ({
  page,
}) => {
  await mockAuth(page);
  await page.route(`${QUEUE_URL}**`, (route) =>
    route.fulfill({ status: 200, json: claimsPage([]) }),
  );
  await page.goto("/claims");
  await expect(
    page.getByRole("link", { name: "Claims", exact: true }),
  ).toBeVisible();

  // A role with no claim.read never sees the entry — the control does not
  // exist on their screen rather than being rendered and then refused.
  await page.unroute("**/auth/me");
  await mockAuth(page, ["FINANCE_COLLECTIONS_OFFICER"]);
  await page.goto("/policies");
  // BY HREF. This assertion did die under a "every role holds every permission" plant, so
  // it was not vacuous — but it passed only because the group holding the current route
  // happened to be expanded, which is luck rather than design. The href is in the DOM
  // whether or not its group is open, so the assertion no longer depends on which page the
  // test happens to be standing on.
  // The anchor is the nav LANDMARK, not another destination: this role holds no
  // `policy.read` either, so anchoring on the Policies link asserted the absence of one
  // thing against the absence of another and failed. The landmark proves the shell
  // hydrated, which is all an anchor has to do.
  const nav = page.getByRole("navigation", { name: "Primary" });
  await expectNone(nav.locator('a[href="/claims"]'), nav);
});

test("the queue filters by stage, by late-only and by responsible, and all three travel with the page", async ({
  page,
}) => {
  await mockAuth(page);
  const seen: string[] = [];
  await page.route(`${QUEUE_URL}**`, (route) => {
    seen.push(route.request().url());
    return route.fulfill({
      status: 200,
      json: claimsPage([CLAIM], ONE_AT_THE_COMPANY),
    });
  });

  await page.goto("/claims");
  await expect(page.locator("[data-pipeline-row='clm-1']")).toBeVisible();

  /*
   * ⚠️ RE-POINTED, NOT LOOSENED. The property is unchanged — *the filters travel with the
   * request, together* — and what moved with module 10 is WHICH filters: the stage is one of the
   * six light states, «needs follow-up» (`alertOpen=true`) became «the company did not answer in
   * time» (`late=true`), and «my claims» (`responsible=me`) is new.
   *
   * ⛔ Each later filter is asserted TOGETHER with the earlier ones, which is the half that
   * matters: a second filter that silently dropped the first is the defect this test was written
   * for.
   */
  await page.getByTestId("pipeline-stage-COMPANY_DECIDED").click();
  await expect
    .poll(() => seen.some((u) => u.includes("stage=COMPANY_DECIDED")))
    .toBe(true);

  await page.locator("[data-claim-alert-filter]").selectOption("true");
  await expect
    .poll(() =>
      seen.some((u) => u.includes("late=true") && u.includes("stage=COMPANY_DECIDED")),
    )
    .toBe(true);

  await page.locator("[data-claim-mine-filter]").selectOption("me");
  await expect
    .poll(() =>
      seen.some(
        (u) =>
          u.includes("responsible=me") &&
          u.includes("late=true") &&
          u.includes("stage=COMPANY_DECIDED"),
      ),
    )
    .toBe(true);
  // ⛔ AND THE OLD PARAMETER IS NOT SENT — the api no longer answers to it.
  expect(seen.some((u) => u.includes("alertOpen"))).toBe(false);
});

test("the day home's three claim rows open the queue already filtered to what each counted", async ({
  page,
}) => {
  /*
   * `?stage=`, `?late=1` and `?responsible=me` are read from the URL into the SAME three controls,
   * so the figure on the home and the list it opens cannot disagree. Asserted on the FIRST request
   * the page makes — a filter applied one render late would show the unfiltered book first.
   */
  await mockAuth(page);
  const seen: string[] = [];
  await page.route(`${QUEUE_URL}**`, (route) => {
    seen.push(route.request().url());
    return route.fulfill({ status: 200, json: claimsPage([CLAIM], ONE_AT_THE_COMPANY) });
  });

  await page.goto("/claims?stage=COMPANY_DECIDED&late=1&responsible=me");
  await expect(page.locator("[data-pipeline-row='clm-1']")).toBeVisible();
  expect(seen.length).toBeGreaterThan(0);
  for (const url of seen) {
    expect(url).toContain("stage=COMPANY_DECIDED");
    expect(url).toContain("late=true");
    expect(url).toContain("responsible=me");
  }
  // And the controls SHOW what was applied, so the reader can take a filter off.
  await expect(page.locator("[data-claim-alert-filter]")).toHaveValue("true");
  await expect(page.locator("[data-claim-mine-filter]")).toHaveValue("me");
});

test("opening a claim from the queue reaches the work surface with its acts", async ({
  page,
}) => {
  await mockAuth(page);
  await page.route(`${QUEUE_URL}**`, (route) =>
    route.fulfill({ status: 200, json: claimsPage([CLAIM], ONE_AT_THE_COMPANY) }),
  );
  await page.route(CLAIM_FILE_URL, (route) =>
    route.fulfill({ status: 200, json: claimFile(CLAIM) }),
  );

  await page.goto("/claims");
  /*
   * ⚠️ THE WHOLE CARD WAS THE BUTTON; NOW THE ROW HAS A NAMED ONE. The accessible name is the
   * same `claimsQueueViewAria` sentence, so this still asserts what it always did: the officer
   * reaches the work surface from the queue, on a route needing no `opportunity.read`.
   */
  await page.getByRole("button", { name: "Open claim CLM-2026-0007" }).click();

  await expect(page).toHaveURL(/\/claims\/clm-1$/);
  await expect(
    page.getByRole("heading", { name: "Claim CLM-2026-0007" }),
  ).toBeVisible();
  /*
   * WHERE THE CLAIM STANDS, TWICE AND BOTH RIGHT: the record head's status word and the journey
   * stage the record is standing on. Asserted separately — a loose text match resolves to both.
   */
  await expect(page.locator("[data-record-status]")).toHaveText(EN.m10StateSent);
  await expect(page.getByTestId("claim-journey-SENT_TO_COMPANY")).toBeVisible();

  /*
   * THE ACTS THE ROLE EXISTS TO PERFORM, on a route that needs no `opportunity.read` — the whole
   * point of this screen. In the light form those are: record what the company decided (the next
   * step of a claim that is with the company), and record that it asked for papers.
   */
  const next = page.getByTestId("claim-next-step");
  await expect(next).toHaveAttribute("data-claim-next", "AWAIT_COMPANY");
  await expect(next.getByTestId("claim-act-decision")).toBeEnabled();
  await expect(page.getByTestId("claim-act-asked")).toBeEnabled();
  // And the late warning the queue showed is on the record too, as a sentence.
  await expect(page.getByTestId("claim-late")).toBeVisible();
});

test("the queue shows a friendly message when the caller lacks claim.read", async ({
  page,
}) => {
  await mockAuth(page);
  await page.route(`${QUEUE_URL}**`, (route) =>
    route.fulfill({
      status: 403,
      json: { code: "PERMISSION_IS_NOT_HELD", message: "forbidden" },
    }),
  );
  await page.goto("/claims");
  await expect(page.locator('main [role="alert"]')).toContainText("claim.read");
});

test("an empty queue explains what belongs there", async ({ page }) => {
  await mockAuth(page);
  await page.route(`${QUEUE_URL}**`, (route) =>
    route.fulfill({ status: 200, json: claimsPage([]) }),
  );
  await page.goto("/claims");
  await expect(
    page.getByText("No claims yet", { exact: false }),
  ).toBeVisible();
});

test("a claim outside the caller's book reads as not found, not as an empty screen", async ({
  page,
}) => {
  await mockAuth(page);
  await page.route(CLAIM_FILE_URL, (route) =>
    route.fulfill({ status: 404, json: { message: "Claim not found" } }),
  );
  await page.goto("/claims/clm-1");
  await expect(page.locator('main [role="alert"]')).toContainText("your book");
});

test("the queue renders in Arabic with translated status labels", async ({
  page,
}) => {
  await mockAuth(page, ["CLAIMS_OFFICER"], "AR");
  await page.route(`${QUEUE_URL}**`, (route) =>
    route.fulfill({ status: 200, json: claimsPage([CLAIM], ONE_AT_THE_COMPANY) }),
  );
  await page.goto("/claims");
  await expect(page.getByRole("heading", { name: "المطالبات" })).toBeVisible();
  const row = page.locator("[data-pipeline-row='clm-1']");
  // The status badge reads an Arabic label while `data-*` keeps the code.
  await expect(row.locator('[data-claim-status="SENT_TO_COMPANY"]')).toHaveText(
    AR.m10StateSent,
  );
  /*
   * THE LATE BADGE IN THE OWNER'S OWN WORDS — «لم يتم الرد في الوقت المحدد», sliced from the
   * dictionary rather than retyped, and the company under its ARABIC name for an Arabic reader.
   */
  await expect(row.locator("[data-claim-late]")).toHaveText(AR.m10LateBadge);
  expect(AR.m10LateBadge).toBe("لم يتم الرد في الوقت المحدد");
  await expect(row).toContainText("شركة التأمين الأردنية");
  // The column is «أيام الانتظار», and its figure is Arabic with Western digits.
  await expect(
    page.locator("[data-pipeline-table='claims']").getByRole("columnheader", {
      name: AR.m10ColWaiting,
    }),
  ).toBeVisible();
  await expect(row).toContainText("14 يوماً");
});

/*
 * 🔴 NO DEAD END — THE FULL WALK §A ITEM 1, ON THE PATH THAT EXISTS NOW.
 *
 * The owner's walk left a claim at `UNDER_ASSESSMENT` with the survey stamped and the
 * investigation not; the card hid both stamp buttons at that status while the verdict needed both,
 * so the screen offered nothing and the claim could not move in any direction. Two tests held the
 * repair:
 *
 *   «a claim under assessment with one stamp can still record the other»
 *   «a claim still in documentation keeps submit and offers both stamps»
 *
 * ⛔ BOTH ARE REPLACED, NOT DELETED, BY «قرارات ٩ تشرين الأول» رقم ٤٣. The office no longer assesses a claim:
 * there is no stamp, no submission and no verdict to offer. The PROPERTY those tests held is
 * unchanged and is what the two tests below assert on the light path — at every state, every act
 * is either pressable or says in a sentence what has to come first, and the act that moves the
 * claim forward is one of the pressable ones.
 */
test("no dead end — a claim at the company offers «asked for papers» and «papers complete», and records the first", async ({
  page,
}) => {
  await mockAuth(page);
  let file = claimFile(sentClaim());
  const posted: unknown[] = [];
  await page.route(CLAIM_FILE_URL, (route) =>
    route.fulfill({ status: 200, json: file }),
  );
  await page.route(`${CLAIMS_API}/clm-1/papers-asked`, (route) => {
    posted.push(route.request().postDataJSON());
    // The route answers with the CLAIM; the page reads the FILE again, which is what moves.
    const asked = lightClaim({
      status: "COMPANY_ASKED_FOR_PAPERS",
      follow: followFacts({
        sentToCompanyOn: "2026-09-08T00:00:00.000Z",
        daysWaiting: 4,
        nextStep: "COMPLETE_PAPERS",
        papersEvents: [
          {
            kind: "ASKED",
            onDate: "2026-09-12T00:00:00.000Z",
            note: "The police report and two repair estimates.",
            recordedByName: "Lina Haddad",
            recordedAt: "2026-09-12T09:00:00.000Z",
          },
        ],
      }),
    });
    file = claimFile(asked);
    return route.fulfill({ status: 201, json: asked });
  });

  await page.goto("/claims/clm-1");
  const company = page.getByTestId("claim-company");
  await expect(company).toBeVisible();

  // BOTH paper acts are offered and pressable while the claim is with the company…
  const asked = company.getByTestId("claim-act-asked");
  await expect(asked).toBeEnabled();
  await expect(company.getByTestId("claim-act-complete")).toBeEnabled();
  // …and so is the act that moves the claim forward: the company's decision, as the next step.
  await expect(
    page.getByTestId("claim-next-step").getByTestId("claim-act-decision"),
  ).toBeEnabled();

  /*
   * THE TWO ACTS THAT CANNOT HAPPEN YET ARE NAMED WITH THEIR REASON, never absent and never a
   * dead button: the customer is not told before a decision, and that sentence is on the screen.
   */
  await expect(page.getByTestId("claim-act-tell")).toBeDisabled();
  await expect(page.locator('[data-claim-act-reason="tell"]')).toHaveText(
    EN.m10WhyTellNeedsDecision,
  );

  // RECORD IT. The note is required: «asked for papers» with no papers named is not a record.
  await asked.click();
  const panel = page.getByTestId("claim-act-panel");
  await expect(panel).toBeVisible();
  await panel.getByTestId("claim-field-note").fill(
    "The police report and two repair estimates.",
  );
  await panel.getByTestId("claim-act-save").click();

  await expect
    .poll(() => posted.length)
    .toBe(1);
  expect(posted[0]).toMatchObject({
    note: "The police report and two repair estimates.",
  });

  // The record is read again and stands on the next state, with ITS next step and ITS act.
  const next = page.getByTestId("claim-next-step");
  await expect(next).toHaveAttribute("data-claim-next", "COMPLETE_PAPERS");
  await expect(next.getByTestId("claim-act-complete")).toBeEnabled();
  await expect(company.locator('[data-claim-papers-event="ASKED"]')).toContainText(
    "The police report and two repair estimates.",
  );
  /*
   * ⛔ AND «papers complete» IS OFFERED ONCE, as the next step — not a second time inside the
   * company card. Scoped to the card, which is on screen.
   */
  await expectAbsentWithin(company, (c) => c.getByTestId("claim-act-complete"));
  // The company may ask AGAIN, so that act stays.
  await expect(company.getByTestId("claim-act-asked")).toBeEnabled();
});

test("no dead end — a decided claim cannot be closed before the customer is told, says why, and offers the telling", async ({
  page,
}) => {
  await mockAuth(page);
  await page.route(CLAIM_FILE_URL, (route) =>
    route.fulfill({ status: 200, json: claimFile(decidedClaim()) }),
  );
  await page.goto("/claims/clm-1");

  // THE ACT THAT MOVES IT: telling the customer, as the next step, pressable.
  const next = page.getByTestId("claim-next-step");
  await expect(next).toHaveAttribute("data-claim-next", "TELL_CUSTOMER");
  await expect(next.getByTestId("claim-act-tell")).toBeEnabled();
  // And the record SAYS the customer has not been told of the decision in force.
  await expect(page.getByTestId("claim-not-told")).toBeVisible();

  /*
   * CLOSING IS ON THE SCREEN AND WITHHELD, WITH ITS REASON — so the reader is told what is
   * missing rather than facing a dead button (the old verdict button's `title`, as a sentence a
   * touch screen can read too).
   */
  const close = page.getByTestId("claim-act-close");
  await expect(close).toBeVisible();
  await expect(close).toBeDisabled();
  await expect(page.locator('[data-claim-act-reason="close"]')).toHaveText(
    EN.m10WhyCloseNeedsTold,
  );

  // The decision is shown as it arrived, and can be CORRECTED — never overwritten.
  const decided = page.getByTestId("claim-decision");
  await expect(decided.locator('[data-claim-decision="in-force"]')).toContainText(
    EN.m10DecisionPartlyApproved,
  );
  await expect(decided.getByTestId("claim-act-correct")).toBeEnabled();

  /*
   * ⛔ AND THE PAPER ACTS ARE GONE, which is the half that really does belong to the states
   * before a decision: the api refuses them on a decided claim, so the controls must not exist
   * here. Anchored on the company card rather than on the page, so an empty render cannot
   * satisfy it.
   */
  const company = page.getByTestId("claim-company");
  await expectAbsentWithin(company, (c) => c.getByTestId("claim-act-asked"));
  await expectAbsentWithin(company, (c) => c.getByTestId("claim-act-complete"));
});

test("claims queue screens have no serious/critical accessibility violations @a11y", async ({
  page,
}) => {
  await mockAuth(page);
  await page.route(`${QUEUE_URL}**`, (route) =>
    route.fulfill({ status: 200, json: claimsPage([CLAIM], ONE_AT_THE_COMPANY) }),
  );
  await page.route(CLAIM_FILE_URL, (route) =>
    route.fulfill({ status: 200, json: claimFile(CLAIM) }),
  );

  await page.goto("/claims");
  await expect(page.locator("[data-pipeline-row='clm-1']")).toBeVisible();
  const queue = await new AxeBuilder({ page }).analyze();
  expect(
    queue.violations.filter((v) =>
      ["serious", "critical"].includes(v.impact ?? ""),
    ),
  ).toEqual([]);

  await page.goto("/claims/clm-1");
  await expect(
    page.getByRole("heading", { name: "Claim CLM-2026-0007" }),
  ).toBeVisible();
  // ALL THREE TABS — the record is three panes now, and axe reads only the one on screen.
  for (const tab of ["follow", "papers", "history"]) {
    await page.locator(`[data-record-tabs] [data-tab="${tab}"]`).click();
    await expect(page.getByTestId(`claim-tab-${tab}`)).toBeVisible();
    const detail = await new AxeBuilder({ page }).analyze();
    expect(
      detail.violations.filter((v) =>
        ["serious", "critical"].includes(v.impact ?? ""),
      ),
      `the ${tab} tab`,
    ).toEqual([]);
  }
});

/*
 * 🔴 MESSAGE 53 §1 ITEM 1 — THE CONTROL(S) ON THIS SCREEN THAT THE BASE SHAPE USED TO SKIP.
 *
 * Decision 161 ruling 2's first selector asked only WHETHER a control had an inline style, so a
 * control whose style names a margin, a width or a cursor and nothing else was left to the
 * browser's own default. The rule now reads the property NAMES; see `globals.css`.
 *
 * ⚠️ RUN HERE rather than in `base-style.spec.ts`, on this file's own PROVEN fixtures — message
 * 44 lost a session to an invented fixture that rendered «This page couldn't load» and read
 * exactly like a product defect. ⚠️ And in BOTH themes, because ruling 4 says the presenter
 * shows the LIGHT one, which is why nobody will be looking at the dark one on the day.
 */
/*
 * ⟶ EMPTIED AND RENAMED ON 2026-12-11, NOT DELETED — the `/customers` and `/rfqs` precedent.
 *
 * Message 70 §5 put `/claims/[id]` on `RecordPage`, and the back `<button>` this probe was
 * pointed at is GONE: `AppNavbar` already draws a `Breadcrumb` fed by `RecordTrailProvider`, so
 * the hand-rolled control was a second navigation affordance beside one the product had.
 *
 * ⛔ THE PROBE IS NOT LOOSENED, because a loosened base-shape probe can no longer tell a
 * `Button` from a hand-styled control — and ⛔ it is not deleted either, because the record of
 * what this screen's navigation IS would go with it.
 *
 * ⟶ It asserts the ABSENCE instead, anchored on the crumb that replaced it, in BOTH themes. So
 * a raw back button reintroduced here fails exactly as it would have before, and the claim is now
 * the stronger one: this screen navigates through the shell's own trail.
 */
for (const theme of ["light", "dark"] as BaseTheme[]) {
  test(`decision 163 §1 — /claims/[id] navigates by the shell's breadcrumb, with no back button of its own, in ${theme}`, async ({
    page,
  }) => {
    await useTheme(page, theme);
    await mockAuth(page, ["CLAIMS_OFFICER"]);
    await page.route(CLAIM_FILE_URL, (route) =>
      route.fulfill({ status: 200, json: claimFile(CLAIM) }),
    );
    await page.goto("/claims/clm-1");
    // The anchor is the crumb itself — so the absence below cannot pass against a screen that
    // failed to render, which is the whole point of `expectNone`.
    await expectNone(
      page.getByRole("button", { name: "← All claims" }),
      page.locator('[data-breadcrumb-link="Claims"]'),
    );
  });
}
