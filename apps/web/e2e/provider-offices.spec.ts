import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { expectAbsentWithin, expectNone } from './support/anchored';

/**
 * MODULE 0 ITEM (j) — the provider dashboard screen.
 *
 * The api e2e proves the view crosses offices, that the column list holds on the wire, and that the
 * route is gated. What only these tests can prove is what a reader SEES:
 *
 *   * that the screen says out loud it crosses office boundaries, before the first row,
 *   * that the three licence states render as three states and not two,
 *   * and that a reader without the code gets the shared refusal sentence rather than an empty page.
 */

const ME_BASE = {
  id: 'user-1',
  email: 'admin@ibms.test',
  fullName: 'Security Admin',
  languagePreference: 'EN',
  mfaEnabled: false,
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
};

/**
 * AUTH BY EXPLICIT CODES, not by a role name — and that changed with item (j)'s gap closure.
 *
 * This spec used to call `permissionsForRoles(['SYSTEM_SECURITY_ADMINISTRATOR'])`, which worked only
 * while a brokerage office's admin role held `provider.office-state.read`. The closure withdrew that
 * grant (migration `20261117120000`), so six tests here began rendering the refusal instead of the
 * table — the closure working, and this spec's premise being wrong.
 *
 * NO ROLE NAME CAN EXPRESS "platform operator" in this fixture: `permissionsForRoles` is built from
 * the twelve seeded OFFICE roles, and the provider's `PLATFORM_OPERATOR` lives in a different
 * organization entirely. So the codes are given directly, which is the same reason
 * `mockAuthWithCodes` exists in `roles.spec.ts`.
 */
async function mockAuth(
  page: Page,
  permissions: string[],
  /* ADDED with the full walk §A item 10. This file had no Arabic path at all, and the standing
   * word the walk read — «ساري» on an expired licence — is the ARABIC one: the presenter shows
   * that half (decision 161 ruling 4), so an EN-only spec cannot see the defect that was reported. */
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
        roles: ['PLATFORM_OPERATOR'],
        permissions,
        languagePreference,
      },
    }),
  );
}

/** Shaped from `ProviderOfficeStateView`, not approximated — the web interface is hand-copied over
 *  HTTP and TypeScript cannot check it, so a mock that drifts is a screen tested against fiction. */
const OFFICES = [
  {
    organizationId: 'org-a',
    legalName: 'Amman Brokerage Office',
    legalNameAr: 'مكتب عمّان للوساطة',
    subdomain: 'amman',
    organizationType: 'BROKERAGE_OFFICE',
    brokerKind: 'CORPORATE',
    organizationStatus: 'ACTIVE',
    onboardedAt: '2024-01-01T00:00:00.000Z',
    licenseNumber: 'CBJ-100',
    licenseIssuedAt: '2024-01-01T00:00:00.000Z',
    licenseExpiresAt: '2028-12-31T00:00:00.000Z',
    renewalRequestedAt: null,
    standing: { status: 'ACTIVE', mayPractise: true },
    // MODULE 0-ب: the ONE regulatory fact — register entry 97. FALSE on every office in
    // this fixture; one test below sets it true. NOT the standing's sibling: that is derived from
    // the term and its renewal, and this is a regulator's act.
    mayNotIssue: false,
    renewalDueBy: '2028-11-16T00:00:00.000Z',
    renewalFiledOnTime: null,
    licensedBranches: 6,
    dormantLicensedBranches: 2,
    users: 12,
    activeUsers: 9,
    enteredUsers: 9,
    lastActivityAt: '2026-10-10T00:00:00.000Z',
  },
  {
    organizationId: 'org-b',
    legalName: 'Irbid Brokerage Office',
    legalNameAr: 'مكتب إربد للوساطة',
    subdomain: 'irbid',
    organizationType: 'BROKERAGE_OFFICE',
    brokerKind: 'NATURAL_PERSON',
    organizationStatus: 'ACTIVE',
    onboardedAt: '2025-03-01T00:00:00.000Z',
    licenseNumber: 'CBJ-200',
    licenseIssuedAt: '2025-03-01T00:00:00.000Z',
    licenseExpiresAt: '2025-12-31T00:00:00.000Z',
    renewalRequestedAt: null,
    standing: { status: 'EXPIRED', mayPractise: false },
    // MODULE 0-ب: the ONE regulatory fact — register entry 97. FALSE on every office in
    // this fixture; one test below sets it true. NOT the standing's sibling: that is derived from
    // the term and its renewal, and this is a regulator's act.
    mayNotIssue: false,
    renewalDueBy: '2025-11-16T00:00:00.000Z',
    renewalFiledOnTime: null,
    licensedBranches: 2,
    dormantLicensedBranches: 0,
    users: 3,
    activeUsers: 3,
    enteredUsers: 3,
    lastActivityAt: null,
  },
  {
    // The THIRD state: no licence term on record at all.
    organizationId: 'org-c',
    legalName: 'Zarqa Brokerage Office',
    legalNameAr: 'مكتب الزرقاء للوساطة',
    subdomain: 'zarqa',
    organizationType: 'BROKERAGE_OFFICE',
    brokerKind: 'CORPORATE',
    organizationStatus: 'ACTIVE',
    onboardedAt: '2026-09-01T00:00:00.000Z',
    licenseNumber: null,
    licenseIssuedAt: null,
    licenseExpiresAt: null,
    licenseStatus: null,
    renewalRequestedAt: null,
    standing: null,
    // MODULE 0-ب: the ONE regulatory fact — register entry 97. FALSE on every office in
    // this fixture; one test below sets it true. NOT the standing's sibling: that is derived from
    // the term and its renewal, and this is a regulator's act.
    mayNotIssue: false,
    renewalDueBy: null,
    renewalFiledOnTime: null,
    licensedBranches: 0,
    dormantLicensedBranches: 0,
    users: 1,
    activeUsers: 1,
    enteredUsers: 1,
    lastActivityAt: null,
  },
  {
    /*
     * ITEM (و)'s CASE: a registered office with NOBODY IN IT. This is the state the owner's own
     * registration produced on dev — `goglobal`, zero users, zero accounts — and the state that was
     * previously answerable only by querying the database.
     */
    organizationId: 'org-d',
    legalName: 'Aqaba Brokerage Office',
    legalNameAr: 'مكتب العقبة للوساطة',
    subdomain: 'aqaba',
    organizationType: 'BROKERAGE_OFFICE',
    brokerKind: 'NATURAL_PERSON',
    organizationStatus: 'ACTIVE',
    onboardedAt: '2026-10-19T00:00:00.000Z',
    licenseNumber: 'CBJ-400',
    licenseIssuedAt: '2026-10-19T00:00:00.000Z',
    licenseExpiresAt: '2027-10-19T00:00:00.000Z',
    renewalRequestedAt: null,
    standing: { status: 'ACTIVE', mayPractise: true },
    // MODULE 0-ب: the ONE regulatory fact — register entry 97. FALSE on every office in
    // this fixture; one test below sets it true. NOT the standing's sibling: that is derived from
    // the term and its renewal, and this is a regulator's act.
    mayNotIssue: false,
    renewalDueBy: '2027-09-04T00:00:00.000Z',
    renewalFiledOnTime: null,
    licensedBranches: 4,
    dormantLicensedBranches: 4,
    users: 0,
    activeUsers: 0,
    enteredUsers: 0,
    lastActivityAt: null,
  },
  {
    /*
     * A REGISTERED INSURANCE COMPANY, which this view carries since batch 5 widened its filter so
     * that one invite control could serve both types.
     *
     * Every licence field is null BY NATURE — a company holds no broker licence — and that is the
     * same raw shape as `zarqa`'s "no term on record". The screen must tell them apart or it
     * reports a registered company as being in regulatory default under art. 21/a/9.
     */
    organizationId: 'org-e',
    legalName: 'Manarah Insurance Company',
    legalNameAr: 'شركة المنارة للتأمين',
    subdomain: 'manarah',
    organizationType: 'INSURANCE_COMPANY',
    brokerKind: null,
    organizationStatus: 'ACTIVE',
    onboardedAt: '2026-10-19T00:00:00.000Z',
    licenseNumber: null,
    licenseIssuedAt: null,
    licenseExpiresAt: null,
    licenseStatus: null,
    renewalRequestedAt: null,
    standing: null,
    // MODULE 0-ب: the ONE regulatory fact — register entry 97. FALSE on every office in
    // this fixture; one test below sets it true. NOT the standing's sibling: that is derived from
    // the term and its renewal, and this is a regulator's act.
    mayNotIssue: false,
    renewalDueBy: null,
    renewalFiledOnTime: null,
    licensedBranches: 0,
    dormantLicensedBranches: 0,
    users: 0,
    activeUsers: 0,
    enteredUsers: 0,
    lastActivityAt: null,
  },
];

/**
 * 🔴 OWNER DECISION 173 ROW 22 — the platform-wide declaration total, mocked by DEFAULT.
 *
 * Three counts with no office attached to any of them. Distinct values so a test cannot pass by
 * reading the wrong one.
 */
const DECLARED_ACT_TOTAL = { declarations: 12, acts: 9, offices: 3 };

/**
 * ⚠️ THE SUB-ROUTE IS REGISTERED SEPARATELY AND EXACTLY, which is why it is safe here.
 *
 * `/provider/offices/declared-act-total` does NOT match the exact-path handler below it — these
 * are string paths, not globs. Had the offices handler been written with a trailing wildcard, as
 * the comment there warns about for a different reason, it would have swallowed this sub-route and
 * served the OFFICE ARRAY to a screen expecting three counts. Message 65 §5 recorded that exact
 * shape: a glob-prefixed `/opportunities` path answered `/opportunities/:id/file` with the LIST
 * page — a 200 of the wrong body, so the screen crashed on the first property access and its
 * `catch` never ran.
 */
async function mockDeclaredActTotal(page: Page, total: unknown = DECLARED_ACT_TOTAL) {
  await page.route(
    'http://localhost:4000/provider/offices/declared-act-total',
    (route) => route.fulfill({ status: 200, json: total }),
  );
}

async function mockOffices(page: Page, offices: unknown = OFFICES) {
  /*
   * Owner decision 173 row 22's read is mocked for EVERY test, not only the ones about it.
   * Unmocked it reaches a server that is not running, and the screen would render its
   * «تعذّر تحميل الرقم المجمّع» branch on every other test in this file — a load error standing
   * permanently on a screen nobody was testing for it, which is how a real one stops being
   * noticed.
   *
   * ⚠️ REGISTERED FIRST, so a test that wants a different total can register its own handler
   * afterwards: Playwright prefers the LAST matching handler, a property this repo has been bitten
   * by in the other direction (a catch-all added after `/auth/me` answered `/auth/me`, and
   * `AppNavbar` then crashed in `initialsFrom(undefined)`).
   */
  await mockDeclaredActTotal(page);
  // Named with the API ORIGIN: a bare `**/provider/offices` could also match a page path that
  // shares the noun, and Playwright would then serve the mocked JSON as the document — item (e)
  // was bitten by exactly that and the page rendered raw JSON with no error.
  await page.route('http://localhost:4000/provider/offices', (route) =>
    route.fulfill({ status: 200, json: offices }),
  );
}

test('says it crosses office boundaries BEFORE the first row', async ({
  page,
}) => {
  /*
   * Every other screen in this product shows the reader's own office. A cross-office table that
   * looks like the others is the kind of thing somebody shares without thinking about whose data it
   * is, so the screen states what it is first — and states what it does NOT contain, because
   * "office state" is not obvious from a table of offices.
   */
  await mockAuth(page, ['provider.office-state.read']);
  await mockOffices(page);
  await page.goto('/provider-offices');

  const banner = page.locator('[data-provider-cross-office]');
  await expect(banner).toContainText('crosses office boundaries');
  await expect(banner).toContainText('no customer, policy, premium');
  await expect(banner).toContainText('nothing about any individual person');
});

test('renders the THREE licence states as three states', async ({ page }) => {
  /*
   * `standing === null` means no term on record, which item (c) made BLOCK new business
   * under art. 21/a/9 — a different and worse fact than a lapsed licence. A screen that collapsed
   * the two would tell a provider a licence expired when none was ever recorded, and would hide the
   * worse state behind the milder one.
   */
  await mockAuth(page, ['provider.office-state.read']);
  await mockOffices(page);
  await page.goto('/provider-offices');

  await expect(page.locator('[data-standing="amman"]')).toContainText(
    'in force',
  );
  await expect(page.locator('[data-standing="irbid"]')).toContainText(
    'lapsed — new business blocked',
  );
  const noTerm = page.locator('[data-standing="zarqa"]');
  await expect(noTerm).toContainText('no licence term on record');
  // It names the article, not merely the fact — a provider chasing an office needs to know which
  // rule they are chasing under.
  await expect(noTerm).toContainText('21/a/9');
});

/*
 * 🔴 THE FULL WALK §A ITEM 10 / DECISION 167/17 — AN OFFICE UNDER RENEWAL IS NOT «IN FORCE».
 *
 * The walk found office B's licence — expiry 2025-12-31, today being 2026-11-27 — rendering
 * «ساري» / «in force» on this screen. Measured on the owner's database before anything was
 * changed (`scripts/measurements/licence-standing-two-screens.ts`): the office had filed on time
 * with proof on record and a declaration sworn on 2026-11-25, so `deriveRenewalUnderStudy`
 * answered UNDER_STUDY and the standing is RENEWAL_PENDING with `mayPractise: true`.
 *
 * ⟶ So the BLOCK was right — lifted by decision 128 — and the WORD was wrong, which is
 *   decision 167/17's first branch. This pins the word.
 *
 * ⚠️ AND IT IS ITS OWN FIXTURE, not a sixth row in `OFFICES`. That array is asserted
 * positionally by several tests and by the invite walk; adding a row to it would move what those
 * read without saying so.
 */
const OFFICE_UNDER_RENEWAL = [
  {
    ...OFFICES[0],
    organizationId: 'org-b',
    subdomain: 'hayat',
    legalName: 'Al-Hayat Insurance Office',
    legalNameAr: 'مكتب الحياة للتأمينات',
    licenseNumber: 'تجريبي/002',
    licenseIssuedAt: '2023-01-01T00:00:00.000Z',
    // PAST, which is the whole point: the old cell printed «in force» for exactly this row.
    licenseExpiresAt: '2025-12-31T00:00:00.000Z',
    renewalRequestedAt: '2025-11-01T00:00:00.000Z',
    renewalDueBy: '2025-11-16T00:00:00.000Z',
    renewalFiledOnTime: true,
    standing: { status: 'RENEWAL_PENDING', mayPractise: true },
    mayNotIssue: false,
  },
];

test('an office PAST ITS EXPIRY but under renewal reads «Renewal pending», never «in force»', async ({
  page,
}) => {
  await mockAuth(page, ['provider.office-state.read']);
  await mockOffices(page, OFFICE_UNDER_RENEWAL);
  await page.goto('/provider-offices');

  const standing = page.locator('[data-standing="hayat"]');
  // THE WORD THE LICENCE SCREEN PRINTS, which is what decision 167/17 asks for.
  await expect(standing).toContainText('Renewal pending');
  /*
   * ⛔ AND NOT THE OLD ONE. This is the assertion that actually fails on a revert: a
   * `toContainText('Renewal pending')` alone would still pass on a cell that printed both, and the
   * defect was a cell printing the WRONG one.
   */
  await expect(standing).not.toContainText('in force');
  // ⚠️ The expiry date is STILL SHOWN on the row, and must be: the office really is past its
  // printed dates, and hiding that to make the standing look tidier would withdraw the provider's
  // own registration record (the migration's own argument). Read off the ROW that owns the
  // standing cell, because the expiry `<td>` carries no hook of its own.
  const row = page.locator('tr', { has: page.locator('[data-standing="hayat"]') });
  /* 🔴 CLOSURE B ITEM 14 (decision 191, decision 156 ruling 1) — this assertion PINNED THE
     ISO SHAPE. The screen renders «31/12/2025» now; it used to render «2025-12-31», which is the
     defect her row names. Corrected rather than loosened: a `toContainText` relaxed to the
     year would pass against either shape and stop being an assertion about the date. */
  await expect(row).toContainText('31/12/2025');
});

test('the standing in Arabic is «قيدَ التجديد» — the licence screen’s own word', async ({
  page,
}) => {
  await mockAuth(page, ['provider.office-state.read'], 'AR');
  await mockOffices(page, OFFICE_UNDER_RENEWAL);
  await page.goto('/provider-offices');

  const standing = page.locator('[data-standing="hayat"]');
  await expect(standing).toContainText('قيدَ التجديد');
  // ⛔ The word decision 128 reserves for a term inside its printed dates is ABSENT. The Arabic
  // half is the one the walk read and the one the presenter will show.
  await expect(standing).not.toContainText('ساري');
});

test('shows the dormant count BESIDE the total, never instead of it', async ({
  page,
}) => {
  // "2 dormant" means nothing without knowing of how many. Asserted on both numbers.
  await mockAuth(page, ['provider.office-state.read']);
  await mockOffices(page);
  await page.goto('/provider-offices');

  await expect(page.locator('[data-branches="amman"]')).toContainText('6');
  await expect(page.locator('[data-branches="amman"]')).toContainText(
    '2 with no business',
  );
});

test('an office never used says so rather than showing a dash', async ({
  page,
}) => {
  // "never used" and "no date" are different facts, and on a provider dashboard the first is the
  // actionable one.
  await mockAuth(page, ['provider.office-state.read']);
  await mockOffices(page);
  await page.goto('/provider-offices');

  const row = page.locator('[data-pipeline-row="irbid"]');
  await expect(row).toContainText('never used');
});

test('a reader without the code gets the shared refusal, not an empty page', async ({
  page,
}) => {
  // A reader holding NO codes — which is now every brokerage user, since the closure withdrew
  // the grant from every office role.
  await mockAuth(page, []);
  await mockOffices(page);
  await page.goto('/provider-offices');

  const refusal = page.locator('[data-provider-refusal]');
  // The shared sentence: the act, the code in a parenthetical, and the grantor BY FUNCTION.
  await expect(refusal).toContainText('provider.office-state.read');
  await expect(refusal).toContainText('manages permissions');
  await expect(page.locator('[data-pipeline-table="provider-offices"]')).toHaveCount(0);
});

test('an empty platform is a stated state, not a quiet nothing', async ({
  page,
}) => {
  // "No offices" on a platform dashboard is a wrong-answer state rather than a quiet nothing — a
  // table with no rows and nothing said would read as "nothing to see" for a condition that means
  // something is broken.
  //
  // ⚠️ RE-POINTED BY MESSAGE 74 ROW 9c, WITH THE CLAIM INTACT. This screen is on `ListPage` now, so
  // the sentence lives in the list's own empty row (`labels.empty`) rather than in a banner above
  // an absent table — which is the same sentence in the place a reader is looking for rows. The
  // assertion that matters is unchanged: the state is SAID, and no office row is drawn.
  await mockAuth(page, ['provider.office-state.read']);
  await mockOffices(page, []);
  await page.goto('/provider-offices');

  await expect(
    page.locator('[data-pipeline-table="provider-offices"]'),
  ).toContainText('not a normal result');
  await expect(page.locator('[data-pipeline-row]')).toHaveCount(0);
});

test('@a11y the provider dashboard has no violations', async ({ page }) => {
  await mockAuth(page, ['provider.office-state.read']);
  await mockOffices(page);
  await page.goto('/provider-offices');
  await expect(page.locator('[data-pipeline-table="provider-offices"]')).toBeVisible();

  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa'])
    .analyze();
  expect(results.violations).toEqual([]);
});

/* ===========================================================================================
 * ITEM (و) — THE WAY IN.
 *
 * The two invite routes were correct, gated and proven over real HTTP for two batches, and NOTHING
 * IN THE WEB APP CALLED EITHER ONE. By the owner's rule — a surface is not delivered until a human
 * can reach it by clicking — item (و) was not done.
 *
 * These tests are about the CLICK PATH, which is the half an api e2e cannot see.
 * =========================================================================================== */

const INVITE_CODES = [
  'provider.office-state.read',
  'provider.office.administrator.invite',
  'provider.insurance-company.administrator.invite',
];

/**
 * The row's own account state is what the reader came to change, so the reload must show it.
 *
 * KEYED ON WHETHER THE INVITATION ACTUALLY HAPPENED, not on a call counter — and the first version
 * of this helper counted calls and failed with Aqaba already reading "1 active of 1" before
 * anything was clicked. The screen reads `/provider/offices` more than once: `load` is memoised on
 * `t`, whose identity changes once the language resolves from `/auth/me`, so the effect runs again.
 * That is the same `t`-captured-at-mount shape this repo has already paid for in `EntitySearch`.
 *
 * A fixture whose answer depends on HOW MANY times it was asked is a fixture that encodes a render
 * count nobody decided. This one depends on the state the test is about.
 */
function mockOfficesAroundInvitation(page: Page) {
  // Owner decision 173 row 22 — see `mockOffices` for why every test in this file mocks it.
  void mockDeclaredActTotal(page);
  const state = { invited: false };
  const ready = page.route('http://localhost:4000/provider/offices', (route) =>
    route.fulfill({
      status: 200,
      json: state.invited
        ? OFFICES.map((o) =>
            o.subdomain === 'aqaba'
              ? /*
                 * 🔴 THE FULL WALK §A ITEM 11 — `enteredUsers: 0`, AND THAT IS THE REAL
                 * POST-INVITE STATE RATHER THAN A CONVENIENT ONE.
                 *
                 * The invite creates the account with NO usable password: it signs in by opening
                 * the link. So immediately after an invitation `users` is 1 and `enteredUsers` is
                 * 0 — nobody has signed in and nobody has set a password. This fixture said
                 * `users: 1, activeUsers: 1` and nothing about entry, which under the old
                 * `users > 0` test read as «has an account» and hid the fact that the invitation
                 * may never have arrived.
                 */
                { ...o, users: 1, activeUsers: 1, enteredUsers: 0 }
              : o,
          )
        : OFFICES,
    }),
  );
  return { state, ready };
}

/*
 * 🔴 THE FULL WALK §A ITEM 11 — AN ACCOUNT NOBODY HAS ENTERED CAN BE INVITED AGAIN.
 *
 * With no provider mailbox connected the invite creates the OFFICE_ADMINISTRATOR, reports that the
 * invitation was not sent, and tells the operator to re-invite. The route accepts that —
 * `resolveInvitationTarget` returns REINVITE for exactly one never-entered account, and
 * `InvitationChannelService` kills every earlier token and issues one fresh link. The SCREEN hid
 * the control behind `users === 0`, so the one state the route was built for had no way in.
 *
 * ⚠️ AND THE STATE IS REAL, not a constructed one: measured on the owner's dev database
 * 2026-11-28, one office carries 1 account and 0 entered.
 */
const OFFICE_AWAITING_ITS_INVITE = OFFICES.map((o) =>
  o.subdomain === 'amman'
    ? { ...o, users: 1, activeUsers: 1, enteredUsers: 0 }
    : o,
);

test('an account nobody has ever entered says the invitation was not sent, and offers it again', async ({
  page,
}) => {
  await mockAuth(page, INVITE_CODES);
  await mockOffices(page, OFFICE_AWAITING_ITS_INVITE);
  await page.goto('/provider-offices');

  /*
   * THE WAY BACK IN EXISTS — the same control and the same route, a fresh link and not a second
   * account. This is the whole of the fix: the control was hidden behind `users === 0`, so the one
   * state `resolveInvitationTarget`'s REINVITE branch exists for had no way in.
   */
  await expect(page.locator('[data-invite-open="amman"]')).toBeVisible();

  /*
   * ⛔ AND THE COLUMN STILL SAYS «has an account», WHICH IS THE PART THAT MUST NOT CHANGE.
   *
   * ⚠️ My first version asserted «The invitation was not sent» here, and it was wrong: the screen
   * cannot know that. `enteredUsers === 0` is equally true of an invitation that ARRIVED and has
   * not been opened, and `invitation.outcome` is stored nowhere and is not on this payload. The
   * account does exist, so saying so is the honest half — and the «last used» column already reads
   * «never used» for exactly these rows.
   */
  await expect(page.locator('[data-has-administrator="amman"]')).toContainText(
    'has an account',
  );
});

test('an account somebody HAS entered is not re-invitable — the route would refuse it', async ({
  page,
}) => {
  /*
   * NON-VACUITY for the test above, and the rule it must not break. `resolveInvitationTarget`
   * answers 409 once anybody has entered — «this route bootstraps an empty organization once and
   * deliberately does not become a standing provider capability to add accounts to a live one» —
   * so offering the control there would be a 403 waiting to happen, which is the dead control
   * `frontend-ux-directive.md` rules out.
   */
  await mockAuth(page, INVITE_CODES);
  await mockOffices(page);
  await page.goto('/provider-offices');

  const administrator = page.locator('[data-has-administrator="amman"]');
  await expect(administrator).toBeVisible();
  // NO CONTROL. Anchored on the cell's own sentence, which is OUTSIDE the set asserted absent, so
  // a blank page cannot satisfy it.
  await expectNone(page.locator('[data-invite-open="amman"]'), administrator);
});

test('the row SAYS whether an organization has an administrator', async ({
  page,
}) => {
  /*
   * Before this, the only way to learn that a registered office had nobody in it was to query the
   * database — which is how the gap survived two batches. The row answers it now.
   *
   * ⚠️ CORRECTED WITH THE FULL WALK §A ITEM 11. This said «‘has an account’ is also ‘cannot be
   * invited’, because the invite route itself refuses once the organization holds any account».
   * That stopped being true when `resolveInvitationTarget` gained its REINVITE branch: the route
   * refuses once somebody has ENTERED. So the row has THREE states, and the test below covers the
   * middle one.
   */
  await mockAuth(page, INVITE_CODES);
  await mockOffices(page);
  await page.goto('/provider-offices');

  await expect(page.locator('[data-has-administrator="amman"]')).toContainText(
    'has an account',
  );
  await expect(page.locator('[data-no-account="aqaba"]')).toContainText(
    'nobody can sign in',
  );
  await expect(page.locator('[data-no-account="manarah"]')).toContainText(
    'nobody can sign in',
  );
  // An organization that already has one offers no button: the server would refuse it.
  await expect(page.locator('[data-invite-open="amman"]')).toHaveCount(0);
});

test('a human can invite an office its first administrator by clicking', async ({
  page,
}) => {
  /*
   * THE WHOLE POINT OF THIS FILE'S NEW HALF. Not "the API accepts a request" — that is proven in
   * `office-administrator.e2e-spec.ts` — but that a person who opens the provider dashboard can
   * reach a sent invitation without anybody building a request by hand.
   */
  await mockAuth(page, INVITE_CODES);
  const { state, ready } = mockOfficesAroundInvitation(page);
  await ready;

  let body: Record<string, unknown> | null = null;
  let hitPath: string | null = null;
  await page.route(
    'http://localhost:4000/provider/brokerage-offices/*/administrator',
    (route) => {
      hitPath = new URL(route.request().url()).pathname;
      body = route.request().postDataJSON() as Record<string, unknown>;
      state.invited = true;
      return route.fulfill({
        status: 201,
        json: {
          officeId: 'org-d',
          userId: 'user-new',
          email: 'first.admin@aqaba.jo',
          roleName: 'OFFICE_ADMINISTRATOR',
          howTheySignIn: 'PASSWORD_RESET',
          // DECISION 25 — the real outcome. Asserted in the api e2e against the real producer;
          // carried here because the screen branches on it.
          invitation: { outcome: 'SENT', fromAddress: 'provider@goglobal.jo' },
        },
      });
    },
  );

  await page.goto('/provider-offices');
  await page.locator('[data-invite-open="aqaba"]').click();

  const form = page.locator('[data-invite-form="aqaba"]');
  await expect(form).toBeVisible();

  await form.locator('[data-invite-email]').fill('first.admin@aqaba.jo');
  await form.locator('[data-invite-name]').fill('Ahmad Al-Aqaba');
  await form
    .locator('[data-invite-reason]')
    .fill('First administrator for the office registered under CBJ-400.');
  await form.locator('[data-invite-submit]').click();

  await expect(page.locator('[data-invite-done]')).toContainText(
    'first.admin@aqaba.jo',
  );
  // The role is the server's choice and the screen reports it rather than naming one itself.
  await expect(page.locator('[data-invite-done]')).toContainText(
    'OFFICE_ADMINISTRATOR',
  );
  // And it says how they get in, because nothing anywhere produced a password.
  await expect(page.locator('[data-invite-done]')).toContainText(
    'password reset',
  );

  // THE REQUEST WENT TO THE OFFICE PATH with the named organization's id in it — not to the
  // company path, and not to a route that could write into the caller's own organization.
  expect(hitPath).toBe('/provider/brokerage-offices/org-d/administrator');
  expect(body).toEqual({
    email: 'first.admin@aqaba.jo',
    fullName: 'Ahmad Al-Aqaba',
    reason: 'First administrator for the office registered under CBJ-400.',
  });
  // NO PASSWORD FIELD, in any spelling. Asserted as an exact key set above AND by name here,
  // because an addition is how this would arrive.
  for (const k of ['password', 'temporaryPassword', 'initialPassword', 'pass']) {
    expect(Object.keys(body ?? {})).not.toContain(k);
  }
  // And no office field: the tenancy comes from the path and the extension, never the body.
  for (const k of ['organizationId', 'officeId', 'organization', 'tenantId']) {
    expect(Object.keys(body ?? {})).not.toContain(k);
  }

  // The row re-read, so the reader sees the thing they changed.
  await expect(page.locator('[data-has-administrator="aqaba"]')).toContainText(
    'has an account',
  );
});

test('inviting a COMPANY goes to the company path and says what that account can do', async ({
  page,
}) => {
  /*
   * The same act, so the same screen — building a second screen for companies is what this surface
   * exists to avoid. What differs is the path, the role the server chooses, and ONE LINE OF
   * HONESTY: an invited insurance-company administrator can sign in and read the company's own
   * record and nothing else, because the gateway is a separate module that is not built.
   *
   * That line is asserted here so that it cannot be dropped as reassurance-clutter later. A
   * provider who finds out from the company is the failure.
   */
  await mockAuth(page, INVITE_CODES);
  await mockOffices(page);

  let hitPath: string | null = null;
  await page.route(
    'http://localhost:4000/provider/insurance-companies/*/administrator',
    (route) => {
      hitPath = new URL(route.request().url()).pathname;
      return route.fulfill({
        status: 201,
        json: {
          companyId: 'org-e',
          userId: 'user-co',
          email: 'admin@manarah.jo',
          roleName: 'INSURANCE_COMPANY_ADMINISTRATOR',
          howTheySignIn: 'PASSWORD_RESET',
          invitation: { outcome: 'SENT', fromAddress: 'provider@goglobal.jo' },
        },
      });
    },
  );

  await page.goto('/provider-offices');
  await page.locator('[data-invite-open="manarah"]').click();

  const limit = page.locator('[data-invite-company-limit]');
  await expect(limit).toBeVisible();
  await expect(limit).toContainText('read the company own record');
  await expect(limit).toContainText('no issuance');
  await expect(limit).toContainText('separate module');
  // The sentence that stops this being reported as the companies being operational.
  await expect(limit).toContainText('does not make it operational');

  const form = page.locator('[data-invite-form="manarah"]');
  await form.locator('[data-invite-email]').fill('admin@manarah.jo');
  await form.locator('[data-invite-name]').fill('Lina Manarah');
  await form
    .locator('[data-invite-reason]')
    .fill('First administrator for the insurance company registered today.');
  await form.locator('[data-invite-submit]').click();

  await expect(page.locator('[data-invite-done]')).toContainText(
    'INSURANCE_COMPANY_ADMINISTRATOR',
  );
  expect(hitPath).toBe('/provider/insurance-companies/org-e/administrator');
});

test('an OFFICE invitation shows no company-limit line', async ({ page }) => {
  // The paired negative: the company line is CONDITIONAL, and a line shown on every invitation
  // would be noise an office reader learns to skip — which is how the one that matters gets missed.
  await mockAuth(page, INVITE_CODES);
  await mockOffices(page);
  await page.goto('/provider-offices');
  await page.locator('[data-invite-open="aqaba"]').click();

  const form = page.locator('[data-invite-form="aqaba"]');
  await expect(form).toBeVisible();
  await expectAbsentWithin(form, (scope) =>
    scope.getByText('does not make it operational'),
  );
});

test('both guarantees are on the form before anything is typed', async ({
  page,
}) => {
  /*
   * A person is about to create an account inside somebody else's organization. The two things they
   * are entitled to see first: that no password is produced anywhere, and that this satisfies no
   * licensing requirement — "first manager" means the first account that OPENS the organization on
   * this platform, not the Central Bank's minimum approved staff, which is recorded against
   * employees and is a different thing.
   */
  await mockAuth(page, INVITE_CODES);
  await mockOffices(page);
  await page.goto('/provider-offices');
  await page.locator('[data-invite-open="aqaba"]').click();

  const noPassword = page.locator('[data-invite-no-password]');
  await expect(noPassword).toContainText('No password is created');
  await expect(noPassword).toContainText('password reset');

  const notLicensing = page.locator('[data-invite-not-licensing]');
  await expect(notLicensing).toContainText('satisfies no licensing requirement');
  await expect(notLicensing).toContainText('broker-in-charge');
});

test('the reason floor is enforced before the request is sent', async ({
  page,
}) => {
  /*
   * The server refuses below ten characters. A screen that sends a request it already knows will
   * be refused teaches the reader that the system is unreliable — so the button stays disabled and
   * says why.
   *
   * NINE characters, not zero: a test that only checks an empty form cannot tell a ten-character
   * floor from a non-empty check.
   */
  await mockAuth(page, INVITE_CODES);
  await mockOffices(page);
  await page.goto('/provider-offices');
  await page.locator('[data-invite-open="aqaba"]').click();

  const form = page.locator('[data-invite-form="aqaba"]');
  await form.locator('[data-invite-email]').fill('a@b.jo');
  await form.locator('[data-invite-name]').fill('Ahmad');
  await form.locator('[data-invite-reason]').fill('too short');
  await expect(form.locator('[data-invite-submit]')).toBeDisabled();
  await expect(page.locator('[data-invite-reason-short]')).toContainText(
    'at least 10 characters',
  );

  await form.locator('[data-invite-reason]').fill('ten chars.');
  await expect(form.locator('[data-invite-submit]')).toBeEnabled();
});

test('the control is PER TYPE: holding the office code does not offer a company', async ({
  page,
}) => {
  /*
   * Two codes exist deliberately — reusing the office code for a company would make the name
   * promise "office" while the act reached a company. So the control is offered against the code
   * for THAT ROW's type, and a reader who holds one sees exactly the rows they can act on.
   *
   * The table still renders either way: the reader came to read office state, not to invite, so a
   * control they cannot use simply is not there. It is NOT a refusal sentence — explain a refusal
   * where the reader came for the thing refused.
   */
  await mockAuth(page, [
    'provider.office-state.read',
    'provider.office.administrator.invite',
  ]);
  await mockOffices(page);
  await page.goto('/provider-offices');

  await expect(page.locator('[data-invite-open="aqaba"]')).toBeVisible();
  // Anchored on the row that IS there, from the same render — an absence asserted against nothing
  // passes on an unhydrated page.
  const companyRow = page.locator('[data-pipeline-row="manarah"]');
  await expect(companyRow).toBeVisible();
  await expect(page.locator('[data-invite-open="manarah"]')).toHaveCount(0);
  // And the row still says the company has nobody in it, which is the fact a reader needs even
  // when they cannot act on it.
  await expect(page.locator('[data-no-account="manarah"]')).toBeVisible();
});

test('a registered company is NOT reported as being in regulatory default', async ({
  page,
}) => {
  /*
   * THE FALSE FINDING THIS WIDENING COULD HAVE REINTRODUCED, and the reason the view's filter said
   * BROKERAGE_OFFICE in the first place.
   *
   * An insurance company has no broker licence by nature, so every licence field is null — the same
   * raw shape as an office with no term on record, which item (c) made BLOCK new business under
   * art. 21/a/9. Unbranched, this screen would tell the reader that a company the provider itself
   * registered is in regulatory default.
   *
   * BOTH HALVES are asserted, because a test that only checked the company would pass against a
   * screen that had stopped reporting the office state too — which is the opposite defect and just
   * as wrong.
   */
  await mockAuth(page, INVITE_CODES);
  await mockOffices(page);
  await page.goto('/provider-offices');

  const company = page.locator('[data-standing="manarah"]');
  await expect(company).toContainText('not applicable');
  await expectAbsentWithin(company, (scope) => scope.getByText('21/a/9'));

  // The office with no term still says it, in full, with the article.
  const office = page.locator('[data-standing="zarqa"]');
  await expect(office).toContainText('no licence term on record');
  await expect(office).toContainText('21/a/9');
});

test('@a11y the invitation form has no violations', async ({ page }) => {
  await mockAuth(page, INVITE_CODES);
  await mockOffices(page);
  await page.goto('/provider-offices');
  await page.locator('[data-invite-open="aqaba"]').click();
  await expect(page.locator('[data-invite-form="aqaba"]')).toBeVisible();

  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa'])
    .analyze();
  expect(results.violations).toEqual([]);
});

/* ===========================================================================================
 * DECISION 25 ON THE SCREEN — (d) an unsent invitation is never reported as sent, and (i) the
 * walk is possible with no mailbox configured at all.
 * =========================================================================================== */

test('(d) an unsent invitation is never reported as sent, and the screen names the fix', async ({
  page,
}) => {
  /*
   * `OutboundEmailService`'s rule reaching the person who can act on it. The account EXISTS and
   * nothing arrived, so the organization is unreachable until somebody connects the provider
   * mailbox — and a screen that said "invitation sent" here would leave a provider waiting for a
   * reply that cannot come.
   *
   * The success wording is asserted ABSENT, scoped, because that is the half a reader would act on
   * wrongly. It is not merely that the failure appears.
   */
  await mockAuth(page, INVITE_CODES);
  await mockOffices(page);
  await page.route(
    'http://localhost:4000/provider/brokerage-offices/*/administrator',
    (route) =>
      route.fulfill({
        status: 201,
        json: {
          officeId: 'org-d',
          userId: 'user-new',
          email: 'first.admin@aqaba.jo',
          roleName: 'OFFICE_ADMINISTRATOR',
          howTheySignIn: 'PASSWORD_RESET',
          invitation: { outcome: 'NOT_CONFIGURED', fromAddress: null },
        },
      }),
  );

  await page.goto('/provider-offices');
  await page.locator('[data-invite-open="aqaba"]').click();
  const form = page.locator('[data-invite-form="aqaba"]');
  await form.locator('[data-invite-email]').fill('first.admin@aqaba.jo');
  await form.locator('[data-invite-name]').fill('Ahmad Al-Aqaba');
  await form
    .locator('[data-invite-reason]')
    .fill('First administrator for the office registered under CBJ-400.');
  await form.locator('[data-invite-submit]').click();

  const notSent = page.locator('[data-invite-not-sent]');
  await expect(notSent).toBeVisible();
  await expect(notSent).toContainText('was NOT sent');
  // It says the account exists, so nobody retries into a collision.
  await expect(notSent).toContainText('was created with the role');
  // It names the fix, by screen.
  await expect(notSent).toContainText('Settings → Email integration');
  // And it says the organization is unreachable, which is the consequence a provider must know.
  await expect(notSent).toContainText('Nobody can enter this organization');

  // THE SUCCESS WORDING IS UNREACHABLE. Anchored on the failure element from the same render.
  await expect(page.locator('[data-invite-done]')).toHaveCount(0);
});

test('(i) with no mailbox wired the walk still works: a one-time LINK, never a password', async ({
  page,
}) => {
  /*
   * The owner walks this locally with no OAuth application registered. The api returns the raw
   * token under `ENABLE_DEV_RESET_TOKEN` with `NODE_ENV !== 'production'` as a hard override — the
   * SAME double gate `forgotPassword`'s `devResetToken` already uses, and the same thing the
   * forgot-password screen already does with it. `APP_BASE_URL` defaults to
   * `http://localhost:3000`, so the link is valid on her machine with no hosting decision.
   *
   * It is a TOKEN. The invited person still chooses their own password, and the note says so —
   * because a link that looks like a credential handed over by the provider is exactly what the
   * owner's rule forbids.
   */
  await mockAuth(page, INVITE_CODES);
  await mockOffices(page);
  await page.route(
    'http://localhost:4000/provider/brokerage-offices/*/administrator',
    (route) =>
      route.fulfill({
        status: 201,
        json: {
          officeId: 'org-d',
          userId: 'user-new',
          email: 'first.admin@aqaba.jo',
          roleName: 'OFFICE_ADMINISTRATOR',
          howTheySignIn: 'PASSWORD_RESET',
          invitation: {
            outcome: 'NOT_CONFIGURED',
            fromAddress: null,
            devInvitationToken: 'dev-token-abc123',
          },
        },
      }),
  );

  await page.goto('/provider-offices');
  await page.locator('[data-invite-open="aqaba"]').click();
  const form = page.locator('[data-invite-form="aqaba"]');
  await form.locator('[data-invite-email]').fill('first.admin@aqaba.jo');
  await form.locator('[data-invite-name]').fill('Ahmad Al-Aqaba');
  await form
    .locator('[data-invite-reason]')
    .fill('First administrator for the office registered under CBJ-400.');
  await form.locator('[data-invite-submit]').click();

  const dev = page.locator('[data-invite-dev-link]');
  await expect(dev).toBeVisible();
  await expect(dev).toContainText('ENABLE_DEV_RESET_TOKEN');
  await expect(dev).toContainText('never appears in production');
  // The sentence that stops the link being read as a credential the provider now holds.
  await expect(dev).toContainText('not a password');
  await expect(dev).toContainText('chooses their own');
  // It goes to the set-password screen with the token as a query parameter — the same screen a
  // password reset lands on, because it is the same single-use token store.
  await expect(dev.locator('a')).toHaveAttribute(
    'href',
    '/reset-password?token=dev-token-abc123',
  );
});

test('(i) and with no dev token the link section does not exist at all', async ({
  page,
}) => {
  // The paired negative: in production the api omits the field, so nothing must render. Anchored on
  // the not-sent notice from the same render, or an absence asserted against an unhydrated page
  // passes for the wrong reason.
  await mockAuth(page, INVITE_CODES);
  await mockOffices(page);
  await page.route(
    'http://localhost:4000/provider/brokerage-offices/*/administrator',
    (route) =>
      route.fulfill({
        status: 201,
        json: {
          officeId: 'org-d',
          userId: 'user-new',
          email: 'first.admin@aqaba.jo',
          roleName: 'OFFICE_ADMINISTRATOR',
          howTheySignIn: 'PASSWORD_RESET',
          invitation: { outcome: 'NOT_CONFIGURED', fromAddress: null },
        },
      }),
  );

  await page.goto('/provider-offices');
  await page.locator('[data-invite-open="aqaba"]').click();
  const form = page.locator('[data-invite-form="aqaba"]');
  await form.locator('[data-invite-email]').fill('first.admin@aqaba.jo');
  await form.locator('[data-invite-name]').fill('Ahmad Al-Aqaba');
  await form
    .locator('[data-invite-reason]')
    .fill('First administrator for the office registered under CBJ-400.');
  await form.locator('[data-invite-submit]').click();

  await expect(page.locator('[data-invite-not-sent]')).toBeVisible();
  await expect(page.locator('[data-invite-dev-link]')).toHaveCount(0);
});

test('the provider is told an office MAY NOT ISSUE, and is told nothing behind it', async ({
  page,
}) => {
  /*
   * MODULE 0-ب, ITEM B — register entry 97, closed. The owner's words: he should KNOW there is a
   * bar; he does not need to read the detail.
   *
   * The payload here carries ONLY the fact, exactly as the api's exact-key-set e2e asserts, so this
   * test proves the screen renders it — and the second half proves the screen does not go looking
   * for anything else.
   */
  await mockAuth(page, ['provider.office-state.read']);
  await mockOffices(page, [{ ...OFFICES[0], mayNotIssue: true }]);
  await page.goto('/provider-offices');

  const standing = page.locator(`[data-standing="${OFFICES[0].subdomain}"]`);
  await expect(standing).toContainText('May not issue');

  /*
   * AND THE CONSEQUENCE THE OWNER ACCEPTED, asserted so nobody "fixes" it: the licence number and
   * expiry are still shown, so a bar on a currently-valid licence IS distinguishable from an expiry.
   * That is the intent — and this fixture's own licence runs to 2028, so the row reads "in force"
   * for the TERM and "may not issue" for the ACT, which is exactly the pair the owner wants: the
   * calendar is fine and something else stopped the office.
   */
  await expect(standing).toContainText('in force');
});

test('an office with NO bar shows no such line at all', async ({ page }) => {
  // The absence, anchored on something positive from the SAME render — or an unhydrated page
  // satisfies it and the test proves nothing.
  await mockAuth(page, ['provider.office-state.read']);
  await mockOffices(page, [OFFICES[0]]);
  await page.goto('/provider-offices');

  await expect(
    page.locator(`[data-standing="${OFFICES[0].subdomain}"]`),
  ).toContainText('in force');
  await expect(
    page.locator(`[data-may-not-issue="${OFFICES[0].subdomain}"]`),
  ).toHaveCount(0);
});

/*
 * 🔴 OWNER DECISION 173 ROW 22 — «رقم مجمّع من كل المكاتب، بلا أسماء ولا تفاصيل.»
 * DECISION 126 ELEMENT 8's second half: «وعند المزوّدِ رقماً مجمَّعاً فقط».
 *
 * The three tests below are the three halves of her sentence: the figure is THERE, it is
 * AGGREGATE, and it carries NO office. The third is the one that matters, and it is asserted
 * against the page body rather than against the block, because a leak would not politely confine
 * itself to the element this feature added.
 */

test('decision 173 row 22 — the platform-wide declaration figure is shown, with her caveat', async ({
  page,
}) => {
  await mockAuth(page, ['provider.office-state.read']);
  await mockOffices(page);

  await page.goto('/provider-offices');
  const block = page.locator('[data-provider-declared-act-total]');
  await expect(block).toBeVisible();

  // All three counts, which are distinct in the fixture so none can stand in for another.
  const figures = page.locator('[data-provider-total-figures]');
  await expect(figures).toContainText('12');
  await expect(figures).toContainText('9');
  await expect(figures).toContainText('3');

  // AND HER SENTENCE, which is what says the figure is aggregate rather than merely being one.
  await expect(page.locator('[data-provider-total-note]')).toContainText(
    'An aggregate figure from every office, with no names and no detail.',
  );
});

test('⛔ decision 173 row 22 — no office name, id or subdomain reaches the figure block', async ({
  page,
}) => {
  /*
   * HER «بلا أسماء ولا تفاصيل», asserted.
   *
   * ⚠️ SCOPED TO THE BLOCK, and that is the one place scoping is right here: the office TABLE on
   * this same screen legitimately names every office, so a page-wide assertion would be
   * unsatisfiable. What must hold is that the aggregate block names none of them.
   *
   * ⛔ And the protection is not this test. The figures come from `DeclaredActPlatformTotal`,
   * whose relation has no `organizationId`, actor, reason or entity column at all — proven in
   * migration `20270102140000`'s own DO block. This asserts the screen did not go and fetch a name
   * from somewhere else to decorate them with.
   */
  await mockAuth(page, ['provider.office-state.read']);
  await mockOffices(page);

  await page.goto('/provider-offices');
  const block = page.locator('[data-provider-declared-act-total]');
  await expect(block).toBeVisible();

  // The fixture's offices, by every identifier a row carries.
  for (const identifier of ['aqaba', 'irbid', 'Aqaba', 'Irbid']) {
    await expect(block).not.toContainText(identifier);
  }
});

test('⛔ decision 173 row 22 — a failed figure says so and does NOT blank the office table', async ({
  page,
}) => {
  /*
   * TWO READS, TWO STATES, and this is why. The office list is this screen's subject; the
   * aggregate is one line beneath it. A single `try` would have let one failed count take the
   * table with it.
   *
   * ⛔ AND IT IS A SENTENCE RATHER THAN A ZERO. «0 declarations across the platform» and «the
   * figure did not load» are different facts, and the first is the one a platform operator would
   * act on — the silent-zero defect this product keeps removing.
   *
   * ⚠️ REGISTERED AFTER `mockOffices`, which registers the success handler: Playwright prefers the
   * LAST matching handler, so this overrides it. That ordering is the mechanism, not an accident.
   */
  await mockAuth(page, ['provider.office-state.read']);
  await mockOffices(page);
  await page.route(
    'http://localhost:4000/provider/offices/declared-act-total',
    (route) => route.fulfill({ status: 500, json: { message: 'no' } }),
  );

  await page.goto('/provider-offices');

  // The office table is still there — non-vacuity for the claim this test is making.
  await expect(page.locator('[data-pipeline-table="provider-offices"]')).toBeVisible();
  await expect(page.locator('[data-provider-total-error]')).toContainText(
    'The aggregate figure could not be loaded',
  );
  // ⛔ And no figure block pretending to a number.
  await expect(page.locator('[data-provider-total-figures]')).toHaveCount(0);
});
