import { expect, test, type Page } from '@playwright/test';
import { permissionsForRoles } from './fixtures/role-permissions';
import { expectNone } from './support/anchored';

/**
 * 🔴 `/opportunities/[id]` STOPS SCROLLING — owner decision 197 ruling 1, message 71 item 4.
 *
 * Her note on this row: *«بتفتحلك شاشة فيها كثير اقسام و بتضلك تنزل لتحت»*. Measured, eight
 * `<h2>` sections stacked in one column — the RFQs, the recommendation, the client's decision, the
 * policy, its endorsements, the finance, the commission, the claims — so a reader answering one
 * question scrolled past seven others.
 *
 * ## ⚠️ WHAT HAD TO BE FIXED BEFORE THE PANES COULD EXIST, WHICH IS WHAT THIS FILE MOSTLY PROVES
 *
 * Message 70 measured the blocker and was right: FOUR of the eight sections decided whether to
 * render from a POLICY they read THEMSELVES, and returned `null` when there was none. The page
 * holds no policy, so on an early-stage opportunity a reader would have met four tabs opening
 * onto nothing — decision 170's defect in another costume.
 *
 * ⟶ So each of the four now renders its own empty state, saying what is absent and what makes it
 * appear. The two halves are tested separately and both matter:
 *
 *   - an EARLY-STAGE opportunity (no policy at all) — all four panes say why they are empty;
 *   - an ISSUED one — the same four panes carry content, so the sentences are not simply always on.
 *
 * ⛔ THE SECOND HALF IS NOT OPTIONAL. An empty-state test alone passes against a section that
 * renders its empty sentence unconditionally, which would be a worse screen than the one that
 * rendered `null`.
 *
 * ## ⚠️ EVERY ROUTE NAMES THE api ORIGIN
 *
 * The recorded scar: a bare `**` glob matches the PAGE navigation at port 3000 as well as the api
 * at 4000, and Playwright then serves JSON as the DOCUMENT — which reads exactly like a broken
 * screen while `getByText` passes.
 */

const API = 'http://localhost:4000';
const OPP_ID = 'opp-1';
const CUSTOMER_ID = 'cust-1';
const POLICY_ID = 'pol-1';

const ME = {
  id: 'user-1',
  email: 'officer@ibms.test',
  fullName: 'Sales Officer',
  languagePreference: 'EN',
  mfaEnabled: false,
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  department: null,
  organizationName: { ar: 'مكتب النور', en: 'Al Nour' },
  organizationType: 'BROKERAGE_OFFICE',
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
  dutySegregationMode: 'SEGREGATED',
};

const OPPORTUNITY = {
  id: OPP_ID,
  customerId: CUSTOMER_ID,
  status: 'RFQ_ISSUED',
  context: {
    customerLegalName: 'شركة النور',
    customerId: CUSTOMER_ID,
    insuranceProgramId: null,
    insuranceProgramName: null,
    needsAssessmentId: null,
  },
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
};

const OPPORTUNITY_FILE = {
  ownerName: 'Sara Khaled',
  tabs: [],
  journey: [
    { stage: 'customer', state: 'done', href: `/customers/${CUSTOMER_ID}` },
    { stage: 'needs_assessment', state: 'done', href: '/needs-assessments' },
    { stage: 'opportunity', state: 'done', href: `/opportunities/${OPP_ID}` },
    { stage: 'rfq', state: 'current', href: '/rfqs' },
    { stage: 'quotations', state: 'todo', href: null },
    { stage: 'comparison', state: 'todo', href: null },
  ],
  nextStep: null,
};

/** An ISSUED policy — the state in which all four late panes have content. */
const ISSUED_POLICY = {
  id: POLICY_ID,
  opportunityId: OPP_ID,
  customerId: CUSTOMER_ID,
  customer: { id: CUSTOMER_ID, legalName: 'شركة النور' },
  insurerId: 'ins-1',
  insurer: { id: 'ins-1', name: 'Jordan Insurance', nameAr: 'التأمين الأردنية' },
  policyNumber: 'POL-2026-1',
  insuranceLine: 'Motor Fleet',
  insuranceLineAr: 'تأمين المركبات',
  issuedFromBranch: null,
  status: 'ACTIVE',
  inceptionDate: '2026-11-10T00:00:00.000Z',
  expiryDate: '2027-11-09T00:00:00.000Z',
  requestedPremium: '12000.000',
  issuedPremium: '12500.000',
  premiumVariance: '500.000',
  currency: 'JOD',
  placedByUserId: 'user-1',
  issuedByUserId: 'user-1',
  schedules: [],
  documents: [],
  checking: null,
  delivery: null,
  issuanceComplete: true,
  checkingComplete: false,
  deliveryComplete: false,
  createdAt: '2026-11-10T00:00:00.000Z',
  updatedAt: '2026-11-10T00:00:00.000Z',
  discard: null,
};

/**
 * @param policies what `GET /policies?opportunityId=` answers — `[]` is the early stage.
 */
async function open(
  page: Page,
  policies: unknown[],
  roles: string[] = ['SALES_RELATIONSHIP_OFFICER', 'FINANCE_COLLECTIONS_OFFICER'],
): Promise<void> {
  await page.route('**/auth/refresh', (route) =>
    route.fulfill({ status: 200, json: { accessToken: 't' } }),
  );
  await page.route('**/auth/me', (route) =>
    route.fulfill({
      status: 200,
      json: {
        ...ME,
        roles,
        roleNames: roles.map((r) => ({ ar: r, en: r })),
        permissions: permissionsForRoles(roles),
      },
    }),
  );

  for (const path of [
    `${API}/notifications`,
    `${API}/privacy-notices/current**`,
    `${API}/consent-records**`,
  ]) {
    await page.route(path, (route) => route.fulfill({ status: 200, json: { items: [], total: 0 } }));
  }

  /*
   * 🔴 THE ENVELOPE SHAPES AND THE BARE-ARRAY SHAPES ARE DIFFERENT, AND GETTING IT WRONG CRASHES
   * THE PAGE RATHER THAN EMPTYING A SECTION — the first version of this file did exactly that and
   * the symptom was «This page couldn't load», two components away from the cause.
   *
   * `listPoliciesForOpportunity`, `listRfqs`, `listInvoicesForPolicy` and `listClaimsForPolicy`
   * all read `page.items`, so a bare `[]` makes `items` undefined and the `.map` throws -- and a
   * throw unmounts the whole shell. `GET /commission/entries` and `GET /policies/:id/endorsements`
   * really do answer bare arrays. ⟶ Each stub is the shape its own reader expects.
   */
  const envelope = (json: unknown[]) => ({ items: json, total: json.length });

  /*
   * ⚠️ ONE HANDLER FOR THE `/policies` FAMILY, BRANCHING ON THE PATH -- the recorded trap, which
   * bit here: a glob-prefixed path SWALLOWS its own sub-routes, so `/policies**` answered
   * `/policies/:id/endorsements` with the paginated envelope the LIST sends, and
   * `EndorsementSection` then called `.map` on an object.
   */
  await page.route(`${API}/policies**`, (route) => {
    const p = new URL(route.request().url()).pathname;
    if (p.endsWith('/endorsements')) return route.fulfill({ status: 200, json: [] });
    return route.fulfill({ status: 200, json: envelope(policies) });
  });

  for (const path of [`${API}/rfqs**`, `${API}/invoices**`, `${API}/claims**`]) {
    await page.route(path, (route) => route.fulfill({ status: 200, json: envelope([]) }));
  }
  for (const path of [
    `${API}/commission/entries**`,
    `${API}/recommendations**`,
    `${API}/comparisons**`,
    `${API}/quotations**`,
    /*
     * `/client-decisions` WAS MISSING, and that is why the decision pane's state was a race
     * rather than a fact: the read went unmocked, so every run exercised the ERROR path and the
     * two hosts differed only in how fast the failure arrived. On this host it was slow enough
     * that the assertion caught the LOADING paragraph and passed; on CI it failed instantly and
     * the pane rendered empty. An empty array is what an early-stage opportunity really answers.
     */
    `${API}/client-decisions**`,
  ]) {
    await page.route(path, (route) => route.fulfill({ status: 200, json: [] }));
  }

  await page.route(`${API}/opportunities/**`, (route) => {
    const p = new URL(route.request().url()).pathname;
    if (p.endsWith('/file')) return route.fulfill({ status: 200, json: OPPORTUNITY_FILE });
    return route.fulfill({ status: 200, json: OPPORTUNITY });
  });

  await page.goto(`/opportunities/${OPP_ID}`);
  /*
   * ⚠️ THE ANCHOR IS A ROLE ASSERTION, not `getByText`. A bare text match is what let the
   * serve-JSON-as-the-document defect go unnoticed on a sibling screen: the name really was on
   * screen, inside a JSON body. A ROLE can only pass against a rendered application.
   */
  await expect(page.getByRole('tablist')).toBeVisible();
}

function pane(page: Page, key: string) {
  return page.getByTestId(`opportunity-pane-${key}`);
}

const PANES = [
  'rfqs',
  'recommendation',
  'decision',
  'policy',
  'endorsements',
  'finance',
  'commission',
  'claims',
] as const;

test.describe('the eight panes', () => {
  test('🔴 the screen opens on ONE pane, and the other seven are not on it', async ({ page }) => {
    /*
     * This is her complaint, asserted directly: «بتضلك تنزل لتحت» is eight blocks in one column,
     * and the fix is that seven of them are not rendered at all. ⚠️ Anchored on the open pane
     * FIRST, or these absences would pass against a screen that rendered nothing — the
     * `e2e-anchored-reads` rule.
     */
    await open(page, []);
    await expect(pane(page, 'rfqs')).toBeVisible();
    for (const key of PANES.slice(1)) {
      await expectNone(pane(page, key), pane(page, 'rfqs'));
    }
  });

  test('🔴 a decision read that FAILS says so, and does not say «nothing yet»', async ({
    page,
  }) => {
    /*
     * THE BRANCH CI FOUND, AND THE ONE NOTHING DROVE. `load`'s catch sets `decision` to null AND
     * `loadError`, and the stage test used to run first — so a failed read returned `null` and
     * the pane rendered EMPTY, which is what CI reported as «the decision tab opened nothing».
     * `check:four-states` could not see it: it reads the source, and the `loadError` branch WAS
     * there — merely unreachable.
     *
     * ⛔ AND THE SECOND ASSERTION IS THE ONE THAT MATTERS. With an empty state below the stage
     * test, this pane would tell an office whose read had just failed that no recommendation has
     * been sent yet — a false claim about their own book, which is decision 170's defect. So the
     * empty-state sentence is asserted ABSENT.
     */
    await open(page, [ISSUED_POLICY]);

    /*
     * ⚠️ REGISTERED AFTER `open()`, because when two Playwright routes match THE LAST ONE
     * REGISTERED WINS and `open()`'s own fixture answers this path with an empty array. The
     * reload is what makes the read fire again against this override.
     */
    await page.route(`${API}/client-decisions**`, (route) =>
      route.fulfill({ status: 500, json: { message: 'boom' } }),
    );
    await page.reload();
    await page.getByRole('tablist').locator('[data-tab="decision"]').click();

    const decisionPane = pane(page, 'decision');
    // The DECISION's own alert, by its sentence. Module 6 put two more reads in this pane (the
    // quotations' validity, and the application/letters/cover notes), and this fixture answers
    // neither — so each says so too, which is right and is not what this test is about.
    await expect(
      decisionPane.getByRole('alert').filter({ hasText: 'Something went wrong' }),
    ).toBeVisible();
    await expect(
      decisionPane.getByText('has not been sent to the client yet'),
      'a failed read must not read as «no recommendation sent yet»',
    ).toHaveCount(0);
  });

  test('🔴 all eight tabs are there, and each one opens its own pane', async ({ page }) => {
    await open(page, [ISSUED_POLICY]);
    const strip = page.getByRole('tablist');

    for (const key of PANES) {
      /*
       * ⚠️ ADDRESSED BY ITS OWN KEY rather than by index. An index into a list of same-shaped
       * controls is the shape this repository has recorded pointing at the wrong one, twice.
       */
      const tab = strip.locator(`[data-tab="${key}"]`);
      await expect(tab, `the ${key} tab is missing`).toBeVisible();
      await tab.click();
      await expect(pane(page, key), `the ${key} tab opened nothing`).toBeVisible();
      /*
       * AND IT MUST NOT STILL BE LOADING, which is why this line exists. `toBeVisible()` on the
       * pane wrapper is satisfied by ANY content including a spinner -- and that is exactly how
       * this test passed locally over a `ClientDecisionSection` that rendered `null` once its
       * read resolved: the assertion caught the loading paragraph and never saw the empty box CI
       * reported. A pane claim a loading state can satisfy is not a claim about the pane.
       *
       * NON-EMPTINESS is the claim, and it is deliberately not «the loading sentence is absent»:
       * a loading state is legitimate and transient on every one of these panes, where an EMPTY
       * pane is legitimate on none of them. What the component side guarantees is that there is
       * no state in which a pane has nothing in it -- a stage says what is absent, and only a
       * PERMISSION returns `null`.
       */
      await expect(
        pane(page, key),
        `the ${key} pane never got past its loading state`,
      ).not.toHaveText(/^\s*$/);
      await expect(tab).toHaveAttribute('aria-selected', 'true');
    }
  });

  test('⛔ and no pane draws its own heading, the tab carrying the word', async ({ page }) => {
    /*
     * Decision 153 ruling 1: two copies of one fact in one viewport. Every pane's `<h2>` had to go
     * when its tab gained the same word — the call `/retention-disposal` and `/bcp-dr-plans` both
     * record for their own panes.
     *
     * ⚠️ Asserted as «no heading INSIDE the open pane», not «no heading on the page»: the record
     * head is an `<h1>` and must stay.
     */
    await open(page, [ISSUED_POLICY]);
    const strip = page.getByRole('tablist');

    for (const key of ['endorsements', 'finance', 'commission', 'claims'] as const) {
      await strip.locator(`[data-tab="${key}"]`).click();
      await expect(pane(page, key)).toBeVisible();
      await expectNone(
        pane(page, key).getByRole('heading', { level: 2 }),
        pane(page, key),
      );
    }
  });
});

test.describe('🔴 the four sections that rendered `null` now say why they are empty', () => {
  /*
   * The four sentences, owner decision 191 (the engineer writes the Arabic, matched to the
   * situation) and registered in `docs/arabic-written-by-engineer.md`. ⚠️ Asserted in ENGLISH
   * here because that is the run's language; the Arabic halves are read by
   * `apps/web/test/` against the dictionary, which is where a string's own text belongs.
   */
  const CASES = [
    ['endorsements', 'An endorsement is recorded against an active policy'],
    ['finance', 'The invoice and its collection appear here'],
    ['commission', 'Commission is not calculated before the policy issuance'],
    ['claims', 'A claim is notified once this opportunity policy issuance is complete'],
  ] as const;

  for (const [key, sentence] of CASES) {
    test(`the ${key} pane says what is absent and what makes it appear`, async ({ page }) => {
      await open(page, []);
      await page.getByRole('tablist').locator(`[data-tab="${key}"]`).click();
      await expect(pane(page, key)).toBeVisible();
      await expect(pane(page, key)).toContainText(sentence);
    });
  }

  test('⛔ and NONE of the four says it on an ISSUED policy, or the sentence means nothing', async ({
    page,
  }) => {
    /*
     * THE HALF THAT MAKES THE FOUR ABOVE WORTH HAVING. A section that rendered its empty sentence
     * unconditionally would pass every test above and be a worse screen than the one that
     * rendered `null` — it would tell a reader with a live policy that there is none.
     */
    await open(page, [ISSUED_POLICY]);
    const strip = page.getByRole('tablist');

    for (const [key, sentence] of CASES) {
      await strip.locator(`[data-tab="${key}"]`).click();
      await expect(pane(page, key)).toBeVisible();
      await expect(pane(page, key)).not.toContainText(sentence);
    }
  });
});
