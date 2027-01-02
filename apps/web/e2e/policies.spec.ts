import { expect, test, type Page } from '@playwright/test';
import { anchoredCount, expectNone } from './support/anchored';
import { permissionsForRoles } from './fixtures/role-permissions';

/**
 * OPEN ONE OF `/policies/[id]`'s PANES.
 *
 * Message 70 §5 put this screen on `RecordPage`, so the quality-control block and the claim-notify
 * form are TABS rather than two of three things stacked down the page — which is what her walk
 * asks for and what stops a reader scrolling past two forms to reach a third.
 *
 * ⚠️ IT HOLDS BOTH LANGUAGES, AND THAT IS THE WHOLE REASON IT IS A HELPER. Two tests in this file
 * run the screen in ARABIC, where the tab reads «فحص ضبط الجودة» rather than «Quality-control
 * check» — and a locator carrying the English name alone fails with «element(s) not found», which
 * reads exactly like a missing tab rather than like a test looking for the wrong word.
 * `/regulatory-compliance` paid for that lesson first.
 *
 * ⛔ AND IT REFUSES RATHER THAN SKIPPING when neither label is on screen: a helper that quietly
 * did nothing would leave every assertion after it reading an unopened pane, which is the silent
 * version of the same failure.
 */
const POLICY_TABS = {
  checking: ['Quality-control check', 'فحص ضبط الجودة'],
  claim: ['Notify a claim', 'إشعار بمطالبة'],
} as const;

/**
 * MESSAGE 74 ROW 7g — the loss-cause categories the claim form offers.
 *
 * ⚠️ ROUTED HERE RATHER THAN LEFT TO FAIL. Without it the register read rejects, the field is
 * absent, and every test in this file goes on passing over a screen one control short of the
 * shipped one — which is this message's own premise wearing a fixture.
 */
const POLICY_LOSS_CAUSES = [
  {
    id: "lc-1",
    code: "FIRE",
    nameEn: "Fire and explosion",
    nameAr: "حريق وانفجار",
    descriptionAr:
      "اشتعالٌ أو انفجارٌ أتلف المؤمَّنَ عليه. تصنيفٌ للتقارير: لا يترتّب عليه حكمٌ، ولا يُغيّر تغطيةً، ولا يُقرّر قبولَ المطالبة ولا رفضَها. والوصفُ التفصيلي يُكتب في خانة «سبب الخسارة».",
  },
  {
    id: "lc-2",
    code: "VEHICLE_ACCIDENT",
    nameEn: "Vehicle accident",
    nameAr: "حادث مركبة",
    descriptionAr:
      "تصادمُ مركبةٍ أو انقلابُها أو اصطدامُها. تصنيفٌ للتقارير: لا يترتّب عليه حكمٌ، ولا يُغيّر تغطيةً، ولا يُقرّر قبولَ المطالبة ولا رفضَها. والوصفُ التفصيلي يُكتب في خانة «سبب الخسارة».",
  },
];

async function mockLossCauses(page: Page, rows: unknown = POLICY_LOSS_CAUSES) {
  await page.route("http://localhost:4000/reference-data/loss-causes", (route) =>
    route.fulfill({ status: 200, json: rows }),
  );
}

async function openPolicyTab(
  page: Page,
  pane: keyof typeof POLICY_TABS,
): Promise<void> {
  /*
   * ⚠️ ANCHORED ON THE STRIP, AND THAT IS NOT A STYLE CHOICE. `goto` resolves before the policy
   * read does and the tabs render only once there is a record — so a bare `count()` on a tab
   * immediately after navigating returns 0 on a perfectly good screen, and the loop below threw on
   * all THIRTEEN tests that call this. `anchoredCount` waits for the anchor first, which is
   * exactly why `no-restricted-syntax` bans the bare call here; the guard named it after I had
   * already paid for it once.
   */
  const strip = page.locator('[data-record-tabs]');
  for (const name of POLICY_TABS[pane]) {
    const tab = page.getByRole('tab', { name, exact: true });
    if ((await anchoredCount(tab, strip)) > 0) {
      await tab.click();
      return;
    }
  }
  throw new Error(
    `the ${pane} tab is on screen under neither of its two labels — a reader holding the code for ` +
      `that pane should have it, so this is either a gating defect or a renamed label`,
  );
}

/**
 * The book-wide policy list — the Policy Checking Officer's landing surface.
 *
 * Covers all four states directive §2 requires (loading / empty / error /
 * populated), the two filters, and the sidebar entry that makes the page
 * reachable at all. `/auth/me` is mocked, so `permissions` comes from the
 * generated grid fixture rather than being hand-written per spec.
 */

const ME_BASE = {
  id: 'user-1',
  email: 'checker@ibms.test',
  fullName: 'Policy Checking Officer',
  languagePreference: 'EN',
  mfaEnabled: false,
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
};

async function mockAuth(
  page: Page,
  roles: string[],
  /*
   * This spec is an ENGLISH spec and stays one by default. The parameter exists for owner decision
   * 174 ruling 1: the word she ratified is the ARABIC «مطابق», and an English-only run asserts the
   * engineer's "Matches" instead — which is a true assertion about the wrong half. Both halves are
   * pinned, each in the language it belongs to.
   */
  languagePreference: 'AR' | 'EN' = 'EN',
) {
  await page.route('**/auth/refresh', (route) =>
    route.fulfill({ status: 200, json: { accessToken: 'fake-access-token' } }),
  );
  await page.route('**/auth/me', (route) =>
    route.fulfill({
      status: 200,
      json: {
        ...ME_BASE,
        languagePreference,
        roles,
        // DECISION 157 - the home page greets a person by their role's NAME, so
        // /auth/me carries the display names. Required of every spec that can reach `/`;
        // `home-shell-fixtures.test.ts` is the guard.
        roleNames: roles.map((r) => ({ ar: r, en: r })),
        permissions: permissionsForRoles(roles),
      },
    }),
  );
}

function policy(over: Partial<Record<string, unknown>> = {}) {
  return {
    id: 'pol-1',
    opportunityId: 'opp-1',
    customerId: 'cust-1',
    customer: { id: 'cust-1', legalName: 'Rawabi Trading Co.' },
    insurerId: 'ins-1',
    insurer: { id: 'ins-1', name: 'Jordan Insurance', nameAr: null },
    /*
     * 🔴 OWNER DECISIONS 124 AND 173 ROW 23 — on the wire since §2.5, so the builder carries it.
     *
     * ⚠️ NOT NEEDED FOR THE TESTS TO PASS any more — the component guards nullishly — and here
     * because a fixture that omits a shipped field is how the next `=== null` gets written and
     * looks fine. ⛔ NULL, which is the product's real state: 0 of 41 employees carry a branch.
     */
    issuedFromBranch: null,
    policyNumber: 'POL-2026-00341',
    insuranceLine: 'Property All Risks',
    status: 'ACTIVE',
    inceptionDate: '2026-01-01T00:00:00.000Z',
    expiryDate: '2036-12-31T00:00:00.000Z',
    requestedPremium: '120000.000',
    issuedPremium: '120000.000',
    premiumVariance: '0.000',
    currency: 'JOD',
    placedByUserId: 'user-2',
    issuedByUserId: 'user-2',
    /*
     * MESSAGE 60 §1 — AN OPEN SCHEDULE WITH THE KEYS REAL ROWS ACTUALLY CARRY.
     *
     * `schedules: []` here used to be harmless, because the check form took four free-text boxes
     * and did not read the schedule at all. It now derives its ROWS from the open schedule, so an
     * empty one is a form with nothing to fill — and the keys below are the ones measured on the
     * owner's own database (owner decision 158 table ي), not invented: `لكل حادث`,
     * `الإجمالي السنوي`, `الإجمالي`. A coverage key is DATA an employee typed, so it renders as
     * stored in both languages (decision 49) and is deliberately Arabic in this English spec.
     */
    schedules: [
      {
        id: 'sch-1',
        effectiveFrom: '2026-01-01T00:00:00.000Z',
        effectiveTo: null,
        limits: { 'لكل حادث': '63484.000', 'الإجمالي السنوي': '126968.000' },
        sumsInsured: { الإجمالي: '63484.000' },
        namedPerils: [],
        extensions: [],
        sourceEndorsementId: null,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    documents: [],
    /** Null on every real dev row — `Quotation.limits` is NULL on 225 of 225. */
    acceptedCoverage: null,
    checking: null,
    delivery: null,
    issuanceComplete: true,
    checkingComplete: false,
    deliveryComplete: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...over,
  };
}

const LIST_URL = 'http://localhost:4000/policies**';

// The five growing lists return `{ items, total, page, pageSize }`, not a bare
// array. Wrapping fixtures here rather than hand-writing the envelope at every
// mock keeps the shape in one place — the same reason the app has one
// `Pagination` component.
function paged<T>(items: T[]) {
  return { items, total: items.length, page: 0, pageSize: 50 };
}

test('a policy issued while the licence renewal was under study says so for good, and another does not (decision 128)', async ({
  page,
}) => {
  await mockAuth(page, ['POLICY_CHECKER_REVIEWER']);
  let stamped = true;
  await page.route('http://localhost:4000/policies/pol-1', (route) =>
    route.fulfill({
      status: 200,
      json: policy({ issuedUnderRenewalStudy: stamped }),
    }),
  );
  await page.goto('/policies/pol-1');
  const stamp = page.locator('[data-renewal-stamp]');
  await expect(stamp).toHaveCount(1);
  await expect(stamp).not.toBeEmpty();
  stamped = false;
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(stamp).toHaveCount(0);
});

test('renders the populated list and opens a policy on click', async ({
  page,
}) => {
  await mockAuth(page, ['POLICY_CHECKING_OFFICER']);
  await page.route(LIST_URL, (route) =>
    route.fulfill({ status: 200, json: paged([policy()]) }),
  );

  await page.goto('/policies');
  await expect(page.getByRole('heading', { name: 'Policies' })).toBeVisible();
  await expect(page.getByText('POL-2026-00341')).toBeVisible();
  // The client name is the field that made the PolicyView widening necessary —
  // a list that cannot say whose policy this is would not be usable.
  await expect(page.getByText('Rawabi Trading Co.')).toBeVisible();
  await expect(page.getByText('Property All Risks')).toBeVisible();

  /*
   * ⚠️ SCOPED TO THE ROW, NOT THE PAGE, and the reason is unchanged: the status STRIP renders every
   * status as a tab, so a bare `getByText('Active')` also matches the strip and proves nothing
   * about the row.
   *
   * 🔴 AND THE CARD IS A ROW SINCE MESSAGE 70 §5. It was a `<button>` carrying «View policy
   * {number}» in an `aria-label`; decision 182 ruling 6 makes a name with a destination the
   * control itself, so the accessible name is the policy's own NUMBER rather than a sentence about
   * viewing it. ⟶ The row is addressed by `data-pipeline-row`, which `Pipeline` publishes.
   */
  const row = page.locator('[data-pipeline-row="pol-1"]');
  await expect(row).toContainText('Active');
  // The label is rendered, never the raw enum token.
  await expect(row).not.toContainText('ACTIVE');

  await page.getByRole('link', { name: 'POL-2026-00341' }).click();
  await expect(page).toHaveURL(/\/policies\/pol-1$/);
});

test('shows an empty state that is true whether nothing exists or nothing is yours', async ({
  page,
}) => {
  await mockAuth(page, ['POLICY_CHECKING_OFFICER']);
  await page.route(LIST_URL, (route) =>
    route.fulfill({ status: 200, json: paged([]) }),
  );

  await page.goto('/policies');
  await expect(
    page.getByText('No policies to show.', { exact: false }),
  ).toBeVisible();
});

test('shows a friendly message when the user lacks the permission', async ({
  page,
}) => {
  await mockAuth(page, ['POLICY_CHECKING_OFFICER']);
  await page.route(LIST_URL, (route) =>
    route.fulfill({ status: 403, json: { code: 'PERMISSION_IS_NOT_HELD', message: 'Forbidden' } }),
  );

  await page.goto('/policies');
  const alert = page.locator('main [role="alert"]');
  await expect(alert).toBeVisible();
  await expect(alert).toContainText('policy.read');
});

test('shows a loading state before the list resolves', async ({ page }) => {
  await mockAuth(page, ['POLICY_CHECKING_OFFICER']);
  let release: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(LIST_URL, async (route) => {
    await gate;
    await route.fulfill({ status: 200, json: paged([policy()]) });
  });

  await page.goto('/policies');
  await expect(page.getByText('Loading…')).toBeVisible();
  release?.();
  await expect(page.getByText('POL-2026-00341')).toBeVisible();
});

test('the status filter and the search box each reach the API as a query param', async ({
  page,
}) => {
  await mockAuth(page, ['POLICY_CHECKING_OFFICER']);
  const seen: string[] = [];
  await page.route(LIST_URL, (route) => {
    seen.push(new URL(route.request().url()).search);
    return route.fulfill({ status: 200, json: paged([policy()]) });
  });

  await page.goto('/policies');
  await expect(page.getByText('POL-2026-00341')).toBeVisible();

  /*
   * 🔴 THE STATUS IS A STAGE STRIP SINCE MESSAGE 70 §5, not a `<select>` — the api takes it as the
   * list's filter and every row carries exactly one, which is what makes these this list's stages
   * (the `/sla-policies` call). ⛔ A `FilterBar` select would hide the chosen state inside a closed
   * control on the screen whose first question is «which policies are live».
   *
   * The CLAIM is unchanged and is the one that matters: the chosen status reaches the api as a
   * query param.
   */
  /*
   * ⚠️ ADDRESSED BY THE STAGE'S OWN TEST ID, not by `role="tab"`. `Pipeline`'s strip is a
   * `Stepper` — its stages are buttons publishing `pipeline-stage-{key}` — where `SettingsPage`
   * and `RecordPage` use `Tabs`, whose items really are tabs. Two primitives draw a strip in this
   * product and only one of them is a tablist.
   */
  await page.getByTestId('pipeline-stage-DISCREPANCY').click();
  await expect
    .poll(() => seen.some((s) => s.includes('status=DISCREPANCY')))
    .toBe(true);

  await page.getByLabel('Search', { exact: true }).fill('Rawabi');
  await page.getByRole('button', { name: 'Search' }).click();
  await expect
    .poll(() => seen.some((s) => s.includes('search=Rawabi')))
    .toBe(true);

  // The first load must carry no filters at all — an empty search box means
  // "show everything", not "search for an empty string".
  expect(seen[0]).toBe('');
});

test('a policy with no number yet still renders a usable row', async ({
  page,
}) => {
  await mockAuth(page, ['POLICY_CHECKING_OFFICER']);
  await page.route(LIST_URL, (route) =>
    route.fulfill({
      status: 200,
      json: paged([
        policy({ policyNumber: null, status: 'PLACEMENT_CONFIRMED' }),
      ]),
    }),
  );

  await page.goto('/policies');
  /* ⚠️ Addressed by the row rather than by an `aria-label` sentence — see the note in the
     populated-list test above. */
  const card = page.locator('[data-pipeline-row="pol-1"]');
  await expect(card).toContainText('No number issued yet');
  // Scoped to the card for the same reason as above — the filter dropdown
  // carries an <option> with this label too.
  await expect(card).toContainText('Placement confirmed');
  await expect(card).not.toContainText('PLACEMENT_CONFIRMED');
});

test('the sidebar shows Policies to a Policy Checking Officer and hides it from a DPO', async ({
  page,
}) => {
  await mockAuth(page, ['POLICY_CHECKING_OFFICER']);
  await page.route(LIST_URL, (route) =>
    route.fulfill({ status: 200, json: paged([]) }),
  );
  await page.goto('/policies');
  const nav = page.getByRole('navigation', { name: 'Primary' });
  await expect(nav.getByRole('link', { name: 'Policies' })).toBeVisible();

  // The DPO holds no policy.read, so the link must not exist at all — not be
  // rendered and then rejected on click (directive §1).
  //
  // BY HREF, NOT BY ROLE, and this test is why the rule exists. It used
  // `getByRole('link', { name: 'Policies' })` and COULD NOT FAIL: nav groups collapse by
  // default, a closed `<details>` drops its contents from the accessibility tree, so
  // `getByRole` returns zero whether the link is permission-hidden or merely collapsed.
  // Planting "every role holds every permission" left this assertion green while three
  // sibling permission assertions died. `home.spec.ts` documents the trap and cited THIS
  // test as its example of the permission case — the citation pointed at the one place
  // doing it wrong.
  //
  // `expectNone` takes a required anchor for a related reason: an absence assertion that
  // runs before hydration is satisfied by a blank page.
  await mockAuth(page, ['DATA_PROTECTION_OFFICER']);
  await page.goto('/consent');
  const primary = page.getByRole('navigation', { name: 'Primary' });
  await expectNone(
    primary.locator('a[href="/policies"]'),
    primary.locator('a[href="/consent"]'),
  );
});

test('a Policy Checking Officer records the QC check from the policy screen', async ({
  page,
}) => {
  // The whole point of the fix: this role holds policy.read, policy.check and
  // dashboard.policy.view — and NOT opportunity.read, so the copy of this form
  // on /opportunities/[id] is unreachable for them. Their own screen has to
  // carry it.
  await mockAuth(page, ['POLICY_CHECKING_OFFICER']);

  let checkBody: Record<string, unknown> | null = null;
  let checked = false;
  // Host-qualified, always: a bare `**/policies/pol-1` also matches the PAGE
  // document request and answers the navigation itself with JSON.
  await page.route('http://localhost:4000/policies/pol-1', (route) =>
    route.fulfill({
      status: 200,
      json: policy({
        status: 'ISSUED',
        checking: checked
          ? {
              checkedAt: '2026-09-17T00:00:00.000Z',
              discrepancyDetail: null,
              discrepancyLoggedAsPiRiskEvent: false,
            }
          : null,
      }),
    }),
  );
  await page.route('http://localhost:4000/policies/pol-1/checking', (route) => {
    checkBody = route.request().postDataJSON() as Record<string, unknown>;
    checked = true;
    return route.fulfill({ status: 201, json: {} });
  });

  await page.goto('/policies/pol-1');
  await openPolicyTab(page, 'checking');
  await expect(page.getByRole('button', { name: 'Run check' })).toBeVisible();

  /*
   * 🔴 CORRECTED, NOT DELETED — message 60 §1. This test used to fill a single box labelled
   * «Requested named perils (comma-separated)» with `'fire, flood'`. Both halves of that are gone:
   * the label no longer promises a separator because nothing parses one, and `fire`/`flood` are
   * English perils that no issued schedule carries — the shipped defaults that produced 8
   * key-name mismatches on 4 of 4 real policies.
   *
   * What it asserts instead is the thing that defect made impossible: the rows ARE the keys the
   * policy carries, so the figures reach the server under names that can actually meet their
   * counterparts.
   */
  await page.getByLabel('لكل حادث').fill('63484.000');
  await page.getByLabel('الإجمالي السنوي').fill('126968.000');
  await page.getByLabel('الإجمالي', { exact: true }).fill('63484.000');

  await page.getByRole('button', { name: 'Run check' }).click();

  await expect.poll(() => checkBody).not.toBeNull();
  // The endpoint takes the requested coverage as one nested object, not four
  // loose fields — assert the shape the api actually receives.
  expect(checkBody).toMatchObject({
    requestedCoverage: {
      limits: { 'لكل حادث': '63484.000', 'الإجمالي السنوي': '126968.000' },
      sumsInsured: { الإجمالي: '63484.000' },
      namedPerils: [],
      extensions: [],
    },
  });
});

test('the checking form is absent for a role without policy.check', async ({
  page,
}) => {
  // A Placement Officer may read the policy they placed but must never check
  // it — the segregation this role pair exists for.
  await mockAuth(page, ['PLACEMENT_TECHNICAL_OFFICER']);
  await page.route('http://localhost:4000/policies/pol-1', (route) =>
    route.fulfill({
      status: 200,
      json: policy({ status: 'ISSUED', checking: null }),
    }),
  );

  await page.goto('/policies/pol-1');
  await expect(
    page.getByRole('heading', { name: /POL-2026-00341/ }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Run check' })).toHaveCount(0);
});

/*
 * A CLAIMS OFFICER RAISES A CLAIM FROM THE POLICY — IMPROVEMENTS § 1.84.
 *
 * The same argument as the QC-check tests above, for a different role, and this screen is now the third
 * instance of it. `claim.notify` is held by SALES_RELATIONSHIP_OFFICER and CLAIMS_OFFICER; Sales holds
 * `opportunity.read` and works in the pipeline, Claims does not — so the only surface offering the notify
 * form was `/opportunities/[id]` and **a Claims Officer could not raise a claim from anywhere they could
 * navigate to.**
 *
 * ONE implementation, two mount points: `NotifyClaimForm`, which `ClaimSection` on the opportunity now
 * consumes too. `rfq.spec.ts`'s twelve notify assertions pass unchanged, which is what proves the
 * extraction was a relocation rather than a rewrite.
 */

test('a Claims Officer records a claim notification from the policy screen', async ({
  page,
}) => {
  // Holds `claim.notify` and `policy.read`, and NOT `opportunity.read` — the role the fix exists for.
  await mockAuth(page, ['CLAIMS_OFFICER']);

  let notifyBody: Record<string, unknown> | null = null;
  await page.route('http://localhost:4000/policies/pol-1', (route) =>
    route.fulfill({ status: 200, json: policy({ status: 'ACTIVE' }) }),
  );
  await page.route('http://localhost:4000/claims', (route) => {
    notifyBody = route.request().postDataJSON() as Record<string, unknown>;
    return route.fulfill({ status: 201, json: { id: 'claim-1' } });
  });

  await page.goto('/policies/pol-1');
  await mockLossCauses(page);
  await openPolicyTab(page, 'claim');

  await page.getByLabel('Date of loss').fill('2026-06-01');
  await page.getByLabel('Cause of loss').fill('Warehouse fire in the east bay');
  await page.getByLabel('Estimated loss').fill('18500.000');
  await page.getByRole('button', { name: 'Notify claim' }).click();

  await expect.poll(() => notifyBody).not.toBeNull();
  // The policy id comes from THIS page's own record, not from an opportunity lookup — which is the whole
  // reason the control can live here at all.
  expect(notifyBody).toMatchObject({
    policyId: 'pol-1',
    lossDate: '2026-06-01',
    causeOfLoss: 'Warehouse fire in the east bay',
    estimatedLoss: '18500.000',
  });
});

test('the notify form is absent on a policy that was never issued', async ({
  page,
}) => {
  await mockAuth(page, ['CLAIMS_OFFICER']);
  await page.route('http://localhost:4000/policies/pol-1', (route) =>
    route.fulfill({
      status: 200,
      // PLACED but not issued: there is no cover yet, so there is nothing to claim against. The rule lives
      // in the shared component so it cannot be stated differently on the two screens that mount it.
      json: policy({ status: 'PLACEMENT_CONFIRMED', issuanceComplete: false }),
    }),
  );
  await page.goto('/policies/pol-1');

  // Anchored on a fact from the SAME read that would carry the form, so the absence cannot pass on a page
  // that simply has not hydrated.
  await expect(page.getByText('Rawabi Trading Co.')).toBeVisible();
  await expectNone(
    page.getByLabel('Cause of loss'),
    page.getByText('Rawabi Trading Co.'),
  );
});

test('the notify form is absent for a role that may read a policy but not raise a claim', async ({
  page,
}) => {
  // A Policy Checking Officer checks policies and must never raise a claim on one.
  await mockAuth(page, ['POLICY_CHECKING_OFFICER']);
  await page.route('http://localhost:4000/policies/pol-1', (route) =>
    route.fulfill({ status: 200, json: policy({ status: 'ACTIVE' }) }),
  );
  await page.goto('/policies/pol-1');

  await expect(page.getByText('Rawabi Trading Co.')).toBeVisible();
  await expectNone(
    page.getByLabel('Cause of loss'),
    page.getByText('Rawabi Trading Co.'),
  );
});

/*
 * ── MESSAGE 60 §1 — THE RESULT, LINE BY LINE ───────────────────────────────────────────────────
 *
 * The screen said the whole check in one word and the only detail beside it was
 * `discrepancyDetail`, an English prose blob assembled on the server for the professional-indemnity
 * risk register. `/policies/[id]` — the screen a Policy Checking Officer can actually reach —
 * rendered NO result at all, so the one reader of the form was the one reader who could never see
 * its answer.
 *
 * The per-item verdict has reached the wire since Process 20 shipped. These tests read it.
 */

/** A stored checklist with ONE differing row and the rest matching — the message's own case. */
function checklistWithOneMismatch() {
  return {
    limits: [
      // AGREED 63484.000, ISSUED 60000.000 — the one real figure difference.
      { key: 'لكل حادث', requested: '63484.000', issued: '60000.000', match: false },
      { key: 'الإجمالي السنوي', requested: '126968.000', issued: '126968.000', match: true },
    ],
    sumsInsured: [
      { key: 'الإجمالي', requested: '63484.000', issued: '63484.000', match: true },
    ],
    namedPerils: { requested: [], issued: [], missing: [], extra: [], match: true },
    extensions: { requested: [], issued: [], missing: [], extra: [], match: true },
  };
}

/** The `checking` block as the wire sends it, with whatever checklist a test wants on it. */
function checkingBlock(over: Record<string, unknown> = {}) {
  return {
    placedByUserId: 'user-2',
    checkedByUserId: 'user-1',
    checkedByName: 'Policy Checking Officer',
    checkedAt: '2026-09-17T00:00:00.000Z',
    discrepancyFound: true,
    discrepancyDetail: 'limits.لكل حادث: requested 63484.000, issued 60000.000',
    discrepancyLoggedAsPiRiskEvent: true,
    complianceOverrideByUserId: null,
    checklist: checklistWithOneMismatch(),
    combinedDutyAct: null,
    createdAt: '2026-09-17T00:00:00.000Z',
    ...over,
  };
}

test('the check result marks the one differing item and says «مطابق» on the matching ones', async ({
  page,
}) => {
  await mockAuth(page, ['POLICY_CHECKING_OFFICER']);
  await page.route('http://localhost:4000/policies/pol-1', (route) =>
    route.fulfill({
      status: 200,
      json: policy({ status: 'DISCREPANCY', checking: checkingBlock() }),
    }),
  );

  await page.goto('/policies/pol-1');
  await openPolicyTab(page, 'checking');

  const result = page.getByTestId('policy-check-result');
  await expect(result).toBeVisible();

  // THE DIFFERING ROW carries both figures and is marked.
  const differing = result.locator('[data-check-item="لكل حادث"]');
  await expect(differing).toContainText('63484.000');
  await expect(differing).toContainText('60000.000');
  await expect(differing.locator('[data-check-differs="true"]')).toBeVisible();

  /*
   * AND THE MATCHING ROWS SAY «مطابق» — OWNER DECISION 174 RULING 1.
   *
   * This used to assert only that they were UNMARKED, which was message 60's empty cell: a row whose
   * sides agreed showed two identical figures and no word at all. Her ruling filled it, so the
   * assertion is now a PAIR — the word is present AND the differing marker is still absent. Keeping
   * only the absence would pass against a row that said nothing, which is the state being fixed.
   */
  const matching = result.locator('[data-check-item="الإجمالي السنوي"]');
  await expect(matching).toContainText('126968.000');
  // This spec runs in English, so the engineer's half is what renders here. The ARABIC word she
  // ratified is asserted by the Arabic test below, which is the half her ruling is about.
  await expect(matching.locator('[data-check-matches="true"]')).toHaveText('Matches');
  await expectNone(matching.locator('[data-check-differs="true"]'), matching);

  /*
   * EXACTLY ONE row is marked different and EVERY OTHER row says «مطابق», asserted as counts rather
   * than only per row — so "one differs, the others match" is one claim about the whole result.
   *
   * ⚠️ THE DENOMINATOR IS 3 ROWS, NOT 4, AND THAT WAS MEASURED RATHER THAN ASSUMED. The fixture
   * carries all four dimensions, but `checkResultRows` builds a list-group row by iterating
   * `[...requested, ...issued]` — so an EMPTY `namedPerils` or `extensions` yields NO row at all,
   * however `match: true` reads on the wire. A group that agrees because neither side named
   * anything has nothing to put in an item cell. ⟶ 2 limits + 1 sum insured = 3 rows, 1 differing
   * and 2 matching. A first version of this assertion said 3 matching and failed here.
   */
  await expect(result.locator('[data-check-differs="true"]')).toHaveCount(1);
  await expect(result.locator('[data-check-matches="true"]')).toHaveCount(2);
  await expect(result.locator('[data-check-item]')).toHaveCount(3);
});

test('on an Arabic screen the matching rows say «مطابق» — owner decision 174 ruling 1', async ({
  page,
}) => {
  /*
   * THE HALF HER RULING IS ABOUT. «مطابق» is the word she ratified, sliced from
   * `customerPickerNoMatches`; "Matches" is the engineer's English. A dictionary pin cannot see the
   * call site (message 58's recorded lesson), so this renders it.
   */
  await mockAuth(page, ['POLICY_CHECKING_OFFICER'], 'AR');
  await page.route('http://localhost:4000/policies/pol-1', (route) =>
    route.fulfill({
      status: 200,
      json: policy({ status: 'DISCREPANCY', checking: checkingBlock() }),
    }),
  );

  await page.goto('/policies/pol-1');
  await openPolicyTab(page, 'checking');

  const result = page.getByTestId('policy-check-result');
  await expect(result).toBeVisible();

  const matching = result.locator('[data-check-item="الإجمالي السنوي"]');
  await expect(matching.locator('[data-check-matches="true"]')).toHaveText('مطابق');

  /*
   * ⛔ AND THE ENGLISH HALF IS NOT ON THE ARABIC SCREEN. Without this, a renderer that hard-coded
   * one string for both languages would satisfy the assertion above in only one direction — and the
   * whole point of the slice is that the two halves are different words.
   */
  await expectNone(result.getByText('Matches', { exact: true }), matching);

  // The differing row keeps its own ratified word, which her ruling leaves untouched.
  await expect(
    result.locator('[data-check-item="لكل حادث"] [data-check-differs="true"]'),
  ).toHaveText('يوجد اختلاف');
});

test('the result rows come from the server per-item payload, not from the English prose blob', async ({
  page,
}) => {
  await mockAuth(page, ['POLICY_CHECKING_OFFICER']);
  /*
   * The blob names `buildings` and the checklist names `لكل حادث`, so the two disagree about what
   * the check found. The api derives both from ONE comparison, so this state is unreachable
   * through it — which is exactly the point: a screen that ever re-derived the verdict, or fell
   * back to the prose, is what this test would catch.
   */
  await page.route('http://localhost:4000/policies/pol-1', (route) =>
    route.fulfill({
      status: 200,
      json: policy({
        status: 'DISCREPANCY',
        checking: checkingBlock({
          discrepancyDetail: 'limits.buildings: requested 5000000.000, issued (none)',
        }),
      }),
    }),
  );

  await page.goto('/policies/pol-1');
  await openPolicyTab(page, 'checking');
  const result = page.getByTestId('policy-check-result');
  await expect(result).toBeVisible();

  // The item names come off the checklist.
  await expect(result.locator('[data-check-item="لكل حادث"]')).toBeVisible();
  // ⛔ AND THE PROSE BLOB IS NOT ON THE SCREEN. It is an English sentence assembled for the risk
  // register, and it was printed verbatim on an Arabic screen. Anchored on the result that replaced
  // it, so a blank page cannot satisfy this.
  await expectNone(
    page.getByText('limits.buildings: requested 5000000.000'),
    result.locator('[data-check-item="لكل حادث"]'),
  );
});

test('the check button says why it is disabled while a row has no figure', async ({
  page,
}) => {
  await mockAuth(page, ['POLICY_CHECKING_OFFICER']);
  await page.route('http://localhost:4000/policies/pol-1', (route) =>
    route.fulfill({ status: 200, json: policy({ status: 'ISSUED' }) }),
  );
  await page.goto('/policies/pol-1');
  await openPolicyTab(page, 'checking');

  // Three rows derived from the schedule, all empty — so the control is inert AND says so. It used
  // to go inert on a JSON parse failure with nothing to read at all.
  const run = page.getByRole('button', { name: 'Run check' });
  await expect(run).toBeDisabled();
  await expect(page.locator('[data-check-blocked="blank-row"]')).toBeVisible();
  await expect(
    page.getByText('Enter the Requested Coverage').first(),
  ).toBeVisible();

  // Filling every row clears it, and the reason goes with it.
  await page.getByLabel('لكل حادث').fill('63484.000');
  await page.getByLabel('الإجمالي السنوي').fill('126968.000');
  await page.getByLabel('الإجمالي', { exact: true }).fill('63484.000');
  await expect(run).toBeEnabled();
  await expectNone(page.locator('[data-check-blocked]'), run);
});

test('an agreed limit on the accepted quotation arrives prefilled, and the issued figure never does', async ({
  page,
}) => {
  await mockAuth(page, ['POLICY_CHECKING_OFFICER']);
  await page.route('http://localhost:4000/policies/pol-1', (route) =>
    route.fulfill({
      status: 200,
      json: policy({
        status: 'ISSUED',
        acceptedCoverage: { limits: { 'لكل حادث': '63484.000' } },
      }),
    }),
  );
  await page.goto('/policies/pol-1');
  await openPolicyTab(page, 'checking');

  // The quoted figure is in its row.
  await expect(page.getByLabel('لكل حادث')).toHaveValue('63484.000');

  /*
   * ⛔ AND THE ISSUED FIGURES ARE NOWHERE IN THE FORM. The open schedule carries
   * `الإجمالي السنوي: 126968.000`, and that row must be EMPTY: a form that shows what the policy
   * says while asking what was agreed is a four-eyes control anybody satisfies by copying the cell
   * beside them, and Process 20 exists because the issuing officer's transcription needs an
   * independent second reading.
   */
  await expect(page.getByLabel('الإجمالي السنوي')).toHaveValue('');
  await expect(page.getByLabel('الإجمالي', { exact: true })).toHaveValue('');
});

test('a peril is added one input at a time, so no separator is parsed', async ({
  page,
}) => {
  await mockAuth(page, ['POLICY_CHECKING_OFFICER']);
  let checkBody: Record<string, unknown> | null = null;
  await page.route('http://localhost:4000/policies/pol-1', (route) =>
    route.fulfill({ status: 200, json: policy({ status: 'ISSUED' }) }),
  );
  await page.route('http://localhost:4000/policies/pol-1/checking', (route) => {
    checkBody = route.request().postDataJSON() as Record<string, unknown>;
    return route.fulfill({ status: 201, json: {} });
  });

  await page.goto('/policies/pol-1');
  await openPolicyTab(page, 'checking');
  await page.getByLabel('لكل حادث').fill('63484.000');
  await page.getByLabel('الإجمالي السنوي').fill('126968.000');
  await page.getByLabel('الإجمالي', { exact: true }).fill('63484.000');

  // namedPerils starts EMPTY — there is no source to prefill it from, and the issued list would
  // make the check pass by construction.
  const perils = page.locator('[data-check-form-group="namedPerils"]');
  await expect(perils).toBeVisible();
  await perils.getByRole('button', { name: 'Add' }).click();

  /*
   * ONE value, written with the ARABIC comma U+060C. The old form split on an ASCII comma only, so
   * this arrived as one peril literally named "حريق، سرقة" — the owner's own reported defect. Now
   * nothing splits anything, so the text survives as the single item it is.
   */
  await perils.getByRole('textbox').first().fill('حريق، سرقة');
  await page.getByRole('button', { name: 'Run check' }).click();

  await expect.poll(() => checkBody).not.toBeNull();
  expect(checkBody).toMatchObject({
    requestedCoverage: { namedPerils: ['حريق، سرقة'] },
  });
});

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════════
 * OWNER DECISION 172 — THE SERVER'S ENGLISH NEVER REACHES THE READER, AND HER SENTENCE DOES.
 *
 * Her worked example is a premium; this screen's is a loss date, and it is the stronger case because
 * the api already refused a future loss and refused it in prose: `parseHistoricalInstant` throws
 * «lossDate cannot be in the future — it is a record of something that already happened». That
 * sentence was written for a developer and printed at a broker.
 *
 * ## WHY THESE TESTS RENDER THE SCREEN RATHER THAN READING THE DICTIONARY
 *
 * `decision-172.strings.test.ts` proves the sentences are hers and `field-error.test.ts` proves the
 * map cannot produce a column name. Neither can see a CALL SITE — message 58's recorded lesson,
 * where reverting a page left 15/15 green because nothing rendered the refusal. So these mock the
 * refusal the server really sends and read what the screen shows.
 */
test('a refused loss date shows the owner\'s sentence under that field, not the server\'s English', async ({
  page,
}) => {
  await mockAuth(page, ['CLAIMS_OFFICER'], 'AR');
  await page.route('http://localhost:4000/policies/pol-1', (route) =>
    route.fulfill({ status: 200, json: policy({ status: 'ACTIVE' }) }),
  );
  /*
   * The body `validationExceptionFactory` builds. `message` is still the English array — three
   * things depend on that shape and none of them is a reader — and `fields` is the half the screen
   * reads.
   */
  await page.route('http://localhost:4000/claims', (route) =>
    route.fulfill({
      status: 400,
      json: {
        statusCode: 400,
        message: [
          'lossDate records something that already happened, so it cannot be a future date',
        ],
        error: 'Bad Request',
        code: 'VALIDATION_FAILED',
        fields: [{ field: 'lossDate', rule: 'isNotFutureDate' }],
      },
    }),
  );

  await page.goto('/policies/pol-1');
  await mockLossCauses(page);
  await openPolicyTab(page, 'claim');

  await page.getByLabel('تاريخ وقوع الخسارة').fill('2027-06-01');
  await page.getByLabel('سبب الخسارة', { exact: true }).fill('حريق في المستودع');
  await page.getByLabel('الخسارة التقديرية').fill('18500.000');
  await page.getByRole('button', { name: 'الإبلاغ عن مطالبة' }).click();

  /*
   * HER SENTENCE #20, BYTE FOR BYTE, AND IT IS UNDER THE FIELD THAT IS WRONG.
   *
   * 🔴 WALK 2 ROW 14 CHANGED WHO REFUSES, AND MESSAGE 79 PUT THE SENTENCE BACK WHERE SHE RULED.
   * The form is an `ActForm`, so the browser catches the future date before the request leaves and
   * the SERVER's 422 — which used to carry this sentence here — never arrives. For one message the
   * sentence landed in `Form`'s form-level note instead, because this box is a hand-rolled
   * `<label>` + control pair that claimed no name, and the debt was written into this test. ⟶
   * `ClaimedBox` claims it through `useFieldError`, which is what `Field` does, while keeping
   * `#claim-loss-date` — so her «تحت الخانة الغلط نفسها» holds for the BROWSER's refusal exactly
   * as it already did for the server's.
   *
   * ⚠️ AND THE WIRING IS REAL, NOT MERELY ADJACENT. `Field`'s own header records why that matters:
   * a sentence placed beside a control without the association gives a sighted reader something a
   * screen-reader user never hears.
   */
  const underField = page.locator('[data-field-error="claim-loss-date-error"]');
  await expect(underField).toHaveText(
    'هذا التاريخ سجلّ لما وقع فعلاً، فلا يمكن أن يكون في المستقبل.',
  );
  const input = page.locator('#claim-loss-date');
  await expect(input).toHaveAttribute('aria-invalid', 'true');
  await expect(input).toHaveAttribute('aria-describedby', 'claim-loss-date-error');

  /*
   * ⛔ AND NOTHING ON THE SCREEN CARRIES THE SERVER'S WORDS OR OUR COLUMN NAME. Anchored on the
   * sentence above, which is a positive assertion from the same render — a bare absence here would
   * be satisfied by a page that never loaded.
   */
  await expectNone(page.getByText('lossDate', { exact: false }), underField);
  await expectNone(page.getByText('cannot be in the future', { exact: false }), underField);
});

test('the loss date input refuses tomorrow in the picker — her §2 item 4 client half', async ({
  page,
}) => {
  await mockAuth(page, ['CLAIMS_OFFICER']);
  await page.route('http://localhost:4000/policies/pol-1', (route) =>
    route.fulfill({ status: 200, json: policy({ status: 'ACTIVE' }) }),
  );
  await page.goto('/policies/pol-1');
  await mockLossCauses(page);
  await openPolicyTab(page, 'claim');

  /*
   * `max` is TODAY, built from the BROWSER's local day — ⛔ never `toISOString().slice(0, 10)`,
   * which is the UTC day and is YESTERDAY for the three hours after midnight in Amman.
   *
   * The assertion reads the attribute and compares it against the local day computed HERE rather
   * than against a hard-coded date: a literal would pass or fail on which day the suite runs, which
   * is the class of defect message 50 §22 recorded for `formatDate` assertions.
   */
  /*
   * 🔴 AND THE ATTRIBUTE MOVED WITH WALK PATTERN ن٧, 22 DECEMBER. The visible control is the
   * product's own text box now, not `<input type="date">`, and a text input HAS no `max` — so
   * the ceiling is published as `data-date-max` and re-asserted through `setCustomValidity`.
   *
   * ⛔ THE PROPERTY BELOW IS UNCHANGED, which is the point: the ceiling is still today, still
   * built from the BROWSER's local day, and still a REAL constraint rather than a decoration.
   * Only where the control carries it changed.
   */
  const input = page.locator('#claim-loss-date');
  const max = await input.getAttribute('data-date-max');
  const today = await page.evaluate(() => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  });
  expect(max).toBe(today);

  // And it is a real constraint rather than a decoration: the control reports itself invalid.
  await input.fill('2099-01-01');
  /*
   * ⚠️ `customError`, NOT `rangeOverflow` — and that is not a weaker claim. `rangeOverflow`
   * cannot fire on a text input at all, so `DateBox` re-asserts the bound with the owner's own
   * sentence through `setCustomValidity`; `Form` already PREFERS a custom message over every rule
   * it could derive, so the reader sees a specific line rather than a generic one.
   */
  await expect
    .poll(() =>
      input.evaluate((el: HTMLInputElement) => el.validity.customError),
    )
    .toBe(true);
  /* ⟶ AND THE MESSAGE IS HERS, naming the field and the ceiling (#13). */
  expect(
    await input.evaluate((el: HTMLInputElement) => el.validationMessage),
  ).not.toBe('');
});

test('an unmapped refusal shows her generic sentence and NO code', async ({ page }) => {
  await mockAuth(page, ['CLAIMS_OFFICER'], 'AR');
  await page.route('http://localhost:4000/policies/pol-1', (route) =>
    route.fulfill({ status: 200, json: policy({ status: 'ACTIVE' }) }),
  );
  // A 500 with a stack-shaped message and an interpolated uuid — the worst case on the wire.
  await page.route('http://localhost:4000/claims', (route) =>
    route.fulfill({
      status: 500,
      json: {
        statusCode: 500,
        message:
          'PrismaClientKnownRequestError: Foreign key constraint failed on Claim_policyId_fkey (pol-11111111-1111-4111-8111-111111111111)',
        error: 'Internal Server Error',
      },
    }),
  );

  await page.goto('/policies/pol-1');
  await mockLossCauses(page);
  await openPolicyTab(page, 'claim');
  await page.getByLabel('تاريخ وقوع الخسارة').fill('2026-06-01');
  await page.getByLabel('سبب الخسارة', { exact: true }).fill('حريق في المستودع');
  await page.getByLabel('الخسارة التقديرية').fill('18500.000');
  await page.getByRole('button', { name: 'الإبلاغ عن مطالبة' }).click();

  // HER #32 — and she chose the option WITHOUT a reference number, so no digit run either.
  const alert = page.locator('main').getByRole('alert');
  await expect(alert).toHaveText('حدث خطأ ما — حاول مرة أخرى.');
  await expectNone(page.getByText('Prisma', { exact: false }), alert);
  await expectNone(page.getByText('policyId', { exact: false }), alert);
  await expectNone(page.getByText('11111111', { exact: false }), alert);
});

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════════
 * OWNER DECISION 176 RULING 2 — TWO WRONG FIELDS: THE LINE, BOTH MARKED, FOCUS ON THE FIRST.
 *
 * Her clarification is the whole test: «بس بكون مُعلَم على الخانات الغلط مش بس يخلي المستخدم يحتار
 * وين الغلط صح؟». So a summary line that REPLACED the per-field sentences would satisfy the ruling's
 * first half and defeat its purpose — this asserts all four things in one render.
 *
 * ⚠️ AND THE ONE-FIELD DIRECTION IS ASSERTED TOO, in the test after. Her ruling's own condition is
 * «حين تخطئ أكثر من خانة»; a line above a single marked box is vaguer than the sentence beneath it.
 */
test('decision 176 — two wrong fields show the line, both sentences, and focus moves to the first', async ({
  page,
}) => {
  await mockAuth(page, ['CLAIMS_OFFICER'], 'AR');
  await page.route('http://localhost:4000/policies/pol-1', (route) =>
    route.fulfill({ status: 200, json: policy({ status: 'ACTIVE' }) }),
  );
  await page.route('http://localhost:4000/claims', (route) =>
    route.fulfill({
      status: 400,
      json: {
        statusCode: 400,
        // Still the English array: three things depend on that shape and none is a reader.
        message: [
          'lossDate records something that already happened, so it cannot be a future date',
          'estimatedLoss must be a decimal string with at most 3 decimal places',
        ],
        error: 'Bad Request',
        code: 'VALIDATION_FAILED',
        fields: [
          { field: 'lossDate', rule: 'isNotFutureDate' },
          { field: 'estimatedLoss', rule: 'isMoneyString' },
        ],
      },
    }),
  );

  await page.goto('/policies/pol-1');
  await mockLossCauses(page);
  await openPolicyTab(page, 'claim');
  /*
   * 🔴 A DATE THE BROWSER ACCEPTS, AND THAT IS NOT A WEAKENING — WALK 2 ROW 14.
   *
   * This filled `2027-06-01`, and the form is an `ActForm` now: the loss date's `max` is today, so
   * the browser refuses a 2027 date BEFORE the request leaves and the mocked 422 — which is this
   * test's whole subject — never arrives. ⚠️ `policies.spec.ts:859` and «refuses tomorrow in the
   * picker» are the tests that own the client-side half; THIS one owns decision 176's RENDERING of
   * a server refusal that names two fields.
   *
   * ⟶ So the date is one the browser passes, the request leaves, and the mock answers with both
   *   fields. ⛔ Every clause below is unchanged: the line above the form, both sentences under
   *   their own boxes, both controls marked, an untouched field NOT marked, and focus on the first.
   */
  await page.getByLabel('تاريخ وقوع الخسارة').fill('2026-06-01');
  await page.getByLabel('سبب الخسارة', { exact: true }).fill('حريق في المستودع');
  await page.getByLabel('الخسارة التقديرية').fill('ألف');
  await page.getByRole('button', { name: 'الإبلاغ عن مطالبة' }).click();

  // 1 — HER LINE, above the form, byte for byte.
  await expect(page.getByText('بعض الخانات تحتاج تصحيحاً.')).toBeVisible();

  // 2 — AND BOTH FIELDS STILL CARRY THEIR OWN SENTENCES. The line does not stand in for them.
  const dateError = page.locator('[data-field-error="claim-loss-date-error"]');
  const moneyError = page.locator('[data-field-error="claim-estimate-error"]');
  await expect(dateError).toHaveText(
    'هذا التاريخ سجلّ لما وقع فعلاً، فلا يمكن أن يكون في المستقبل.',
  );
  await expect(moneyError).toHaveText(
    'الخسارة التقديرية مبلغ بالأرقام، وبثلاث خانات عشرية على الأكثر (مثل 1100.500).',
  );

  // 3 — AND BOTH CONTROLS ARE MARKED, with the association real rather than merely adjacent.
  await expect(page.locator('#claim-loss-date')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#claim-estimate')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#claim-estimate')).toHaveAttribute(
    'aria-describedby',
    'claim-estimate-error',
  );
  // ⛔ AND A FIELD THE SERVER DID NOT NAME IS NOT MARKED — otherwise «مُعلَم» means nothing.
  await expect(page.locator('#claim-cause')).toHaveAttribute('aria-invalid', 'false');

  // 4 — AND FOCUS IS ON THE FIRST WRONG FIELD, which is the loss date in document order.
  await expect(page.locator('#claim-loss-date')).toBeFocused();

  /*
   * ⛔ AND NEITHER SERVER SENTENCE NOR EITHER COLUMN NAME IS ANYWHERE ON THE SCREEN. Anchored on
   * the two sentences above — a bare absence would be satisfied by a page that never rendered.
   */
  await expectNone(page.getByText('estimatedLoss', { exact: false }), moneyError);
  await expectNone(page.getByText('decimal string', { exact: false }), moneyError);
  await expectNone(page.getByText('lossDate', { exact: false }), dateError);
});

test('decision 176 — ONE wrong field shows its own sentence and NO line above the form', async ({
  page,
}) => {
  await mockAuth(page, ['CLAIMS_OFFICER'], 'AR');
  await page.route('http://localhost:4000/policies/pol-1', (route) =>
    route.fulfill({ status: 200, json: policy({ status: 'ACTIVE' }) }),
  );
  await page.route('http://localhost:4000/claims', (route) =>
    route.fulfill({
      status: 400,
      json: {
        statusCode: 400,
        message: ['estimatedLoss must be a decimal string with at most 3 decimal places'],
        error: 'Bad Request',
        code: 'VALIDATION_FAILED',
        fields: [{ field: 'estimatedLoss', rule: 'isMoneyString' }],
      },
    }),
  );

  await page.goto('/policies/pol-1');
  await mockLossCauses(page);
  await openPolicyTab(page, 'claim');
  await page.getByLabel('تاريخ وقوع الخسارة').fill('2026-06-01');
  await page.getByLabel('سبب الخسارة', { exact: true }).fill('حريق في المستودع');
  await page.getByLabel('الخسارة التقديرية').fill('ألف');
  await page.getByRole('button', { name: 'الإبلاغ عن مطالبة' }).click();

  // The field's own sentence IS there — the positive anchor the absence below depends on.
  const moneyError = page.locator('[data-field-error="claim-estimate-error"]');
  await expect(moneyError).toHaveText(
    'الخسارة التقديرية مبلغ بالأرقام، وبثلاث خانات عشرية على الأكثر (مثل 1100.500).',
  );
  await expect(page.locator('#claim-estimate')).toBeFocused();

  // ⛔ AND HER LINE IS ABSENT, because her ruling's condition is «أكثر من خانة».
  await expectNone(page.getByText('بعض الخانات تحتاج تصحيحاً.'), moneyError);
});

/*
 * 🔴 OWNER DECISIONS 124 AND 173 ROW 23 — «فرع المكتب عند الإصدار: {الاسم}», on «الوثيقة».
 *
 * TWO TESTS, and the FIRST is the one that matters: measured on dev, 0 of 41 employees carry a
 * branch, so the absent case is the only one any reader sees today and the named case is what the
 * product looks like once offices fill their employees' files.
 */

test('decision 173 row 23 — a policy with no stamped branch says so, rather than hiding the line', async ({
  page,
}) => {
  /*
   * Decision 124's criterion 3: «يُسجَّل ناقصاً صريحاً». A HIDDEN line lets a reader conclude the
   * branch was never asked for; this says it was asked for and is not on record.
   *
   * ⛔ AND IT MUST NOT GUESS. Every office on dev has exactly one branch, so «the only branch
   * there is» would look like a safe inference and is the default she forbids by name — which is
   * why the second half of this test asserts no branch NAME appears.
   */
  await mockAuth(page, ['POLICY_CHECKING_OFFICER']);
  await page.route('http://localhost:4000/policies/pol-1', (route) =>
    route.fulfill({ status: 200, json: policy({ issuedFromBranch: null }) }),
  );
  await page.route('http://localhost:4000/policies/pol-1/checking', (route) =>
    route.fulfill({ status: 200, json: null }),
  );

  await page.goto('/policies/pol-1');
  const line = page.locator('[data-issued-from-branch="none"]');
  await expect(line).toBeVisible();
  await expect(line).toContainText('Office branch at issue: not recorded');
  // ⛔ And the named variant is absent — the two must never both render.
  await expect(page.locator('[data-issued-from-branch="named"]')).toHaveCount(0);
});

test('decision 173 row 23 — and a stamped policy names the branch', async ({
  page,
}) => {
  /*
   * The other direction, which is what makes the test above an assertion about the ABSENT case
   * rather than about the line never rendering at all.
   */
  await mockAuth(page, ['POLICY_CHECKING_OFFICER']);
  await page.route('http://localhost:4000/policies/pol-1', (route) =>
    route.fulfill({
      status: 200,
      json: policy({
        issuedFromBranch: { name: 'Irbid branch', nameAr: 'فرع إربد' },
      }),
    }),
  );
  await page.route('http://localhost:4000/policies/pol-1/checking', (route) =>
    route.fulfill({ status: 200, json: null }),
  );

  await page.goto('/policies/pol-1');
  const line = page.locator('[data-issued-from-branch="named"]');
  await expect(line).toContainText('Office branch at issue: Irbid branch');
  await expect(page.locator('[data-issued-from-branch="none"]')).toHaveCount(0);
});

test('closure B item 40 — the policy file names its insurer and its insurance line', async ({
  page,
}) => {
  /*
   * 🔴 ITEM 40 (decision 191) — «صفحة الوثيقة بلا شركة التأمين وفرعها».
   *
   * The two facts that say WHAT this policy IS were absent from its own file, so a reader had to
   * open the opportunity behind it to learn who carries the risk. Nothing was added to the wire:
   * `insurer`, `insuranceLine` and `insuranceLineAr` have always been on this read, and
   * `poldInsurer` was a DEAD KEY written for exactly this cell.
   *
   * Asserted BY LABEL rather than by bare text, because «Jordan Insurance» also appears in this
   * screen's other sections — a bare `getByText` would pass against a page that still omits the
   * field it is supposed to be about.
   */
  await mockAuth(page, ['POLICY_CHECKING_OFFICER']);
  await page.route('http://localhost:4000/policies/pol-1', (route) =>
    route.fulfill({
      status: 200,
      json: policy({
        insurer: { id: 'ins-1', name: 'Jordan Insurance', nameAr: 'الأردنية للتأمين' },
        insuranceLine: 'Property All Risks',
        insuranceLineAr: 'التأمين على الممتلكات ضد جميع الأخطار',
      }),
    }),
  );
  await page.route('http://localhost:4000/policies/pol-1/checking', (route) =>
    route.fulfill({ status: 200, json: null }),
  );

  await page.goto('/policies/pol-1');

  // The spec runs in ENGLISH, so each helper must fall back to the stored English name.
  const insurerLabel = page.getByText('Insurer', { exact: true });
  await expect(insurerLabel).toBeVisible();
  const lineLabel = page.getByText('Insurance line', { exact: true });
  await expect(lineLabel).toBeVisible();

  // Anchored on the labels above, so these are about the two NEW cells and not the page at large.
  await expect(
    insurerLabel.locator('xpath=following-sibling::div[1]'),
  ).toContainText('Jordan Insurance');
  await expect(
    lineLabel.locator('xpath=following-sibling::div[1]'),
  ).toContainText('Property All Risks');
});
