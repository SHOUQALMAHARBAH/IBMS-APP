import { expect, test, type Page } from '@playwright/test';

import { shotAuth } from './support/shot';
import AxeBuilder from '@axe-core/playwright';
import { permissionsForRoles } from './fixtures/role-permissions';
import { expectNone } from './support/anchored';
import { openDropdown } from './support/pick';

/**
 * The insurer screens — list, register, detail, and the deactivation step.
 *
 * Two properties carry most of the weight here, and both are about what a screen must NOT do:
 *
 *  1. **The company / relationship split.** An insurer row mixes public company facts with this
 *     office's own commercial terms, and only the first group may ever cross an office boundary.
 *     The screens keep them in separate headed sections; a test that only checked "the fields
 *     render" would pass on a layout that mixed them.
 *  2. **Deactivation shows what the record will say, before it acts.** The five impact counts come
 *     from the same endpoint the audit row is written from, and the two policy counts stay
 *     SEPARATE — one is cover running on its own, the other is work the insurer still owes. A
 *     single total would hide the half that should give an administrator pause.
 */

const ME_BASE = {
  id: 'user-1',
  email: 'admin@ibms.test',
  fullName: 'Office Administrator',
  languagePreference: 'EN',
  mfaEnabled: false,
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
};

async function mockAuth(page: Page, roles: string[]) {
  await page.route('**/auth/refresh', (route) =>
    route.fulfill({ status: 200, json: { accessToken: 'fake-access-token' } }),
  );
  await page.route('**/auth/me', (route) =>
    route.fulfill({
      status: 200,
      json: { ...ME_BASE, roles, permissions: permissionsForRoles(roles) },
    }),
  );
}

const MOTOR_LINE = {
  id: 'line-motor',
  code: 'MOTOR_COMPREHENSIVE',
  nameEn: 'Motor Comprehensive',
  nameAr: 'تأمين المركبات الشامل',
  category: 'GENERAL',
  isStandard: true,
};
/** An office's OWN added line — no code, by design. It must render as local vocabulary. */
const OFFICE_LINE = {
  id: 'line-drone',
  code: null,
  nameEn: 'Drone Hull',
  nameAr: 'أجسام الطائرات المسيرة',
  category: 'GENERAL',
  isStandard: false,
};

const ACTIVE_INSURER = {
  id: 'ins-1',
  name: 'Al-Yarmouk Insurance',
  nameAr: 'شركة اليرموك للتأمين',
  isOfficeLocal: false,
  insurerMasterId: 'master-1',
  isActive: true,
  linesOffered: [MOTOR_LINE, OFFICE_LINE],
  structure: 'TAKAFUL',
  companyPhone: '+962 6 500 7000',
  companyEmail: 'contact@yarmouk.test',
  companyWebsite: 'yarmouk.test',
  companyCorrespondenceAddress: 'Amman',
  /*
   * 🔴 OWNER DECISION 200 RULING 2 — the days this company is closed, which its reply deadline
   * skips. Sunday and Monday, deliberately NOT the office's Friday+Saturday: a fixture that
   * matched the office's week could not tell «the company's week is shown» from «the office's week
   * is shown».
   */
  restDays: [0, 1],
  // RELATIONSHIP-level. Present in the fixture precisely so the test can prove these appear under
  // their own heading and not among the company facts.
  financialStrengthRating: 'A-',
  // THE DATE THE API HAS ALWAYS SENT AND THE WEB DROPPED. Decision 93's whole point is that the
  // rating and its date move together, and this fixture could not have caught the omission — a mock
  // supplies what the screen reads, so the missing field was invisible from here. It is in the
  // fixture now so the two assertions below can tell a dated rating from a bare one.
  financialStrengthRatingAsOf: '2026-03-01T00:00:00.000Z',
  creditTermsDays: 45,
  rfqContactName: 'Rana Q.',
  rfqContactEmail: 'rana@yarmouk.test',
  rfqContactPhone: '+962 7 900 0000',
  claimsContactName: 'Sami C.',
  claimsContactEmail: 'sami@yarmouk.test',
  underwriterContact: 'Underwriting desk',
  createdAt: '2026-03-01T00:00:00.000Z',
  // Module 5 part 1 — the wire shape since the update trail and the three broker-relations fields.
  // `updatedAt: null` is «this office has never edited the record», which the file says in words.
  updatedAt: null,
  brokerRelationsName: null,
  brokerRelationsEmail: null,
  brokerRelationsPhone: null,
};

const LOCAL_INSURER = {
  ...ACTIVE_INSURER,
  id: 'ins-2',
  name: 'Local Only Insurance',
  nameAr: 'شركة محلية للتأمين',
  isOfficeLocal: true,
  insurerMasterId: null,
  isActive: false,
  linesOffered: [],
};

const IMPACT = {
  policiesInForce: 3,
  policiesInIssuance: 2,
  openRenewalCases: 1,
  pendingRfqSubmissions: 4,
  unsettledInvoices: 5,
};

async function mockList(page: Page, items: unknown[]) {
  await page.route('http://localhost:4000/insurers?**', (route) =>
    route.fulfill({
      status: 200,
      json: { items, total: items.length, page: 0, pageSize: 50 },
    }),
  );
  await page.route('http://localhost:4000/insurers', (route) =>
    route.fulfill({
      status: 200,
      json: { items, total: items.length, page: 0, pageSize: 50 },
    }),
  );
}

test('lists insurers with their lines, and shows a deactivated one rather than hiding it', async ({
  page,
}) => {
  await mockAuth(page, ['OFFICE_ADMINISTRATOR']);
  await mockList(page, [ACTIVE_INSURER, LOCAL_INSURER]);

  await page.goto('/insurers');
  await expect(page.getByRole('heading', { name: 'Insurers' })).toBeVisible();

  await expect(
    page.getByRole('link', { name: 'Al-Yarmouk Insurance' }),
  ).toBeVisible();
  // A deactivated insurer is NOT hidden from the default view: it keeps its policies, claims and
  // invoices, and it is the row an administrator most needs to find. Hiding it would read as
  // deletion.
  await expect(
    page.getByRole('link', { name: 'Local Only Insurance' }),
  ).toBeVisible();
  await expect(page.locator('[data-deactivated-insurer]')).toHaveCount(1);

  // Both kinds of line render, and the office's own is marked as local vocabulary.
  await expect(page.getByText('Motor Comprehensive')).toBeVisible();
  await expect(page.getByText('Drone Hull')).toBeVisible();
  await expect(page.getByText('Registered locally')).toBeVisible();
});

/**
 * Open the office's own half of an insurer's file.
 *
 * 🔴 MESSAGE 74 ROW 9c MADE THE TWO GROUPS TABS. `Insurer` carries two KINDS of fact — what is
 * true of the company for every broker in the country, and what is true of THIS office's
 * relationship with it — and the view-split pin exists so the two are never mixed. On `RecordPage`
 * that split is a tab strip, so only one half is on screen at a time.
 *
 * ⚠️ WHICH MEANS EVERY TEST ABOUT THE RATING, THE CREDIT TERMS OR THE CONTACTS HAS TO ASK FOR
 * THEM. That is the point rather than an inconvenience: before this, a test asserting the rating
 * was «not in the company section» was satisfied by markup grouping while the element sat a
 * scroll below.
 */
async function openOfficeTerms(page: Page): Promise<void> {
  await page
    .getByRole('tab', { name: "Your office's terms and contacts" })
    .click();
}

test("keeps company facts and the office's own terms in SEPARATE sections", async ({
  page,
}) => {
  await mockAuth(page, ['OFFICE_ADMINISTRATOR']);
  await page.route('http://localhost:4000/insurers/ins-1', (route) =>
    route.fulfill({ status: 200, json: ACTIVE_INSURER }),
  );

  await page.goto('/insurers/ins-1');
  await expect(
    page.getByRole('heading', { name: 'Al-Yarmouk Insurance' }),
  ).toBeVisible();

  // The split asserted STRUCTURALLY — each fact under its own heading — rather than by checking
  // that both merely appear somewhere on the page. Only the company group may cross an office
  // boundary, so "these render" is not the property that matters; "these are grouped as public vs
  // ours" is.
  /*
   * ⚠️ RE-POINTED BY MESSAGE 74 ROW 9c, AND THE PROPERTY IS STRONGER THAN IT WAS. The two
   * groups were stacked `<section>`s under their own `<h2>`s; on `RecordPage` they are TABS, so
   * «the company» and «our relationship with it» are not merely grouped apart — only one of them
   * is on the screen at a time.
   *
   * 🔴 WHICH IS WHY THE RATING ABSENCE IS NOW A REAL ABSENCE. It used to mean «not inside that
   * section's markup» while the element sat a few hundred pixels below; it now means the office's
   * own solvency judgement is not rendered at all while the company's public facts are open.
   */
  await expect(page.getByText('Takaful', { exact: true })).toBeVisible();
  await expect(page.getByText('contact@yarmouk.test')).toBeVisible();
  // The rating must not be here AT ALL, and the locator is the rating's own hook rather than its
  // text: owner decision 43 made the rating render WITH its as-of date, so an `exact: true` text
  // match on "A-" would now pass for the wrong reason — it would find nothing because the string
  // changed, not because the rating is absent from the company section. The hook cannot drift that
  // way. (`data-insurer-rating` is the element itself; `toHaveCount(0)` here is a real absence.)
  await expect(page.locator('[data-insurer-rating]')).toHaveCount(0);

  await page
    .getByRole('tab', { name: "Your office's terms and contacts" })
    .click();
  const relationship = page.locator('main');
  await expect(relationship.getByText('45 days')).toBeVisible();
  // RE-POINTED, NOT WEAKENED. This read `getByText("A-", { exact: true })` and went red the moment
  // the rating started rendering its as-of date beside it — a real reversal rather than a break, and
  // the property the test is about (the rating is grouped with OUR terms, never with the company's
  // public facts) is unchanged. Asserting on the rating's own element keeps that property while the
  // value is free to carry its date.
  await expect(relationship.locator('[data-insurer-rating]')).toContainText(
    'A-',
  );
  await expect(relationship.getByText('Rana Q.')).toBeVisible();
  await expect(relationship.getByText('contact@yarmouk.test')).toHaveCount(0);
  await expect(
    relationship.getByText('None of these fields crosses an office boundary.'),
  ).toBeVisible();
});

test('shows all five impact counts before a deactivation, keeping the two policy figures apart', async ({
  page,
}) => {
  await mockAuth(page, ['OFFICE_ADMINISTRATOR']);
  await page.route('http://localhost:4000/insurers/ins-1', (route) =>
    route.fulfill({ status: 200, json: ACTIVE_INSURER }),
  );
  await page.route(
    'http://localhost:4000/insurers/ins-1/status-impact',
    (route) => route.fulfill({ status: 200, json: IMPACT }),
  );

  await page.goto('/insurers/ins-1');
  await openOfficeTerms(page);
  await page.getByRole('button', { name: 'Stop dealing with them' }).click();

  const panel = page.locator('[data-impact-panel]');
  await expect(panel).toBeVisible();
  // Each count asserted individually, by its own hook. A total would be satisfied by 3+2=5 in one
  // row — which is exactly the conflation the API refuses to do, since one figure is cover running
  // on its own and the other is work the INSURER still owes.
  await expect(panel.locator('[data-impact="in-force"]')).toHaveText('3');
  await expect(panel.locator('[data-impact="in-issuance"]')).toHaveText('2');
  await expect(panel.locator('[data-impact="renewals"]')).toHaveText('1');
  await expect(panel.locator('[data-impact="rfqs"]')).toHaveText('4');
  await expect(panel.locator('[data-impact="invoices"]')).toHaveText('5');

  // And the copy says what stopping does NOT do: it is allow-and-record, never a refusal, so
  // nothing here is cancelled.
  await expect(
    panel.getByText('None of these obligations is cancelled or stopped', {
      exact: false,
    }),
  ).toBeVisible();
});

test('refuses to confirm a deactivation with no reason', async ({ page }) => {
  await mockAuth(page, ['OFFICE_ADMINISTRATOR']);
  await page.route('http://localhost:4000/insurers/ins-1', (route) =>
    route.fulfill({ status: 200, json: ACTIVE_INSURER }),
  );
  await page.route(
    'http://localhost:4000/insurers/ins-1/status-impact',
    (route) => route.fulfill({ status: 200, json: IMPACT }),
  );
  // Fails the test if it is ever called: the reason guard must stop the request client-side rather
  // than let the API refuse it, so an administrator is not told "required" by a round trip.
  let posted = false;
  await page.route(
    'http://localhost:4000/insurers/ins-1/deactivate',
    (route) => {
      posted = true;
      return route.fulfill({
        status: 200,
        json: { insurer: ACTIVE_INSURER, impact: IMPACT },
      });
    },
  );

  await page.goto('/insurers/ins-1');
  await openOfficeTerms(page);
  await page.getByRole('button', { name: 'Stop dealing with them' }).click();
  await page.getByRole('button', { name: 'Confirm — stop dealing' }).click();

  await expect(
    page.getByText('A reason is required to stop dealing with an insurer.'),
  ).toBeVisible();
  expect(posted).toBe(false);
});

test('a reader without the insurer write codes sees no register or deactivate control', async ({
  page,
}) => {
  // Compliance holds `insurer.read` and NOT `insurer.create`/`insurer.deactivate` — the split this feature
  // deliberately keeps, so reading the panel never implies changing it.
  await mockAuth(page, ['COMPLIANCE_OFFICER']);
  await mockList(page, [ACTIVE_INSURER]);
  await page.route('http://localhost:4000/insurers/ins-1', (route) =>
    route.fulfill({ status: 200, json: ACTIVE_INSURER }),
  );

  // Each absence assertion is ANCHORED on something that proves the page actually rendered first.
  // `toHaveCount(0)` is satisfied by a blank page, so without the anchor this test passes whether
  // the control is correctly withheld or the screen simply has not loaded — and it raced under
  // parallel workers for exactly that reason, failing once in two runs before this was added. Same
  // defect class as an exclusion filter that cannot tell "excluded" from "never returned".
  await page.goto('/insurers');
  await expect(page.getByRole('heading', { name: 'Insurers' })).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Al-Yarmouk Insurance' }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Register an insurer' }),
  ).toHaveCount(0);

  await page.goto('/insurers/ins-1');
  await openOfficeTerms(page);
  await expect(
    page.getByRole('heading', { name: 'Al-Yarmouk Insurance' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Stop dealing with them' }),
  ).toHaveCount(0);
  /*
   * AND NO CLEAR CONTROL ON THE RATING — owner decision 43. Compliance holds `insurer.read` and not
   * `insurer.update`, so it reads this office's own judgement about an insurer's solvency and cannot
   * remove it. Anchored on the rating VALUE being on screen, which proves both that the page
   * rendered and that there is something to clear: without the second half the absence would be
   * satisfied by a fixture with no rating at all, and the test would pass for the wrong reason.
   */
  await expect(page.locator('[data-insurer-rating]')).toContainText('A-');
  await expect(page.getByTestId('insurer-clear-rating')).toHaveCount(0);
});

test('registration offers ONE identity path at a time', async ({ page }) => {
  await mockAuth(page, ['OFFICE_ADMINISTRATOR']);
  await page.route('http://localhost:4000/insurer-masters', (route) =>
    route.fulfill({
      status: 200,
      json: [
        {
          id: 'master-1',
          legalName: 'Al-Yarmouk Insurance',
          legalNameAr: null,
          linesOffered: [],
        },
      ],
    }),
  );
  await page.route('http://localhost:4000/insurance-lines', (route) =>
    route.fulfill({ status: 200, json: [MOTOR_LINE, OFFICE_LINE] }),
  );

  await page.goto('/insurers/new');
  // The catalogue path is the default and its picker is shown; the local name fields are NOT, so
  // the both-paths combination the API refuses cannot be typed in the first place.
  await expect(page.getByLabel('Company in the catalogue')).toBeVisible();
  await expect(page.getByLabel('Legal name (English)')).toHaveCount(0);

  await page
    .getByRole('radio', { name: 'A company only my office knows' })
    .click();
  await expect(page.getByLabel('Legal name (English)')).toBeVisible();
  await expect(page.getByLabel('Legal name (Arabic)')).toBeVisible();
  await expect(page.getByLabel('Company in the catalogue')).toHaveCount(0);
});

/**
 * THE FINANCIAL RATING COULD NEVER BE SAVED FROM THIS FORM.
 *
 * `Insurer_rating_carries_its_date` is a CHECK — both fields or neither — and
 * `InsurerService.assertRatingCarriesItsDate` is its form-level twin, whose message says "Enter the
 * as-of date beside the rating". There WAS no such field, and `CreateInsurerInput` had nowhere to
 * carry one, so every rating typed here was answered 422 and the instruction in that answer named
 * something that did not exist.
 *
 * The named workaround — "enter it from the company page" — did not exist either: measured,
 * `updateInsurer` has no caller anywhere in `apps/web`, so a rating could be CLEARED from
 * /insurers/[id] and never set. A one-way door.
 *
 * Asserted in BOTH directions, because the CHECK is symmetric and a one-way guard would let the
 * other half through.
 */
test('🔴 the rating pair is asked for on the RECORD, never on the create form', async ({
  page,
}) => {
  /*
   * ## WHAT THIS TEST USED TO ASSERT, AND WHY IT CHANGED
   *
   * It drove `/insurers/new` and checked that the rating and its as-of date each set `required`
   * on the other — `Insurer_rating_carries_its_date` demands BOTH columns or NEITHER, and two
   * text inputs expressed that in the markup.
   *
   * 🔴 AND THE CREATE FORM HELD A FREE TEXT RATING BOX WHILE THE RECORD HELD A PICKER PAIR.
   * Message 74 row 7i built the agency picker and its scale on `InsurerEditPanel`, because a
   * grade means nothing without its agency: an «A» from AM Best is its THIRD grade where S&P's
   * is its SIXTH. This screen was never changed, so an office could file a bare symbol here.
   *
   * ⚠️ PORTING THE PICKERS HERE BROKE THIS TEST, WHICH IS HOW THE REAL PROBLEM SURFACED: a
   * `PickList` has no `required` to mirror, so «a date needs its grade» would have been lost —
   * a 422 the reader could not have avoided.
   *
   * ⟶ ONE HOME FOR THE PAIR, AND IT IS THE RECORD, which carries the agency, its scale, the
   *   bidirectional `required`, AND the rule that changing the agency blocks the save. ⛔ Two
   *   screens cannot hold half a rule each.
   */
  await mockAuth(page, ['OFFICE_ADMINISTRATOR']);
  await page.route('http://localhost:4000/insurer-masters**', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route('http://localhost:4000/insurance-lines', (route) =>
    route.fulfill({ status: 200, json: [MOTOR_LINE, OFFICE_LINE] }),
  );

  await page.goto('/insurers/new');
  /* ⚠️ ANCHORED, AND ON A FIELD BOTH IDENTITY PATHS SHOW: the legal-name pair belongs to the
     LOCAL path alone, and this screen opens on the CATALOGUE path — so anchoring there would
     make both absences below trivially true for the wrong reason. */
  await expect(
    page.getByLabel('Company structure', { exact: true }),
  ).toBeVisible();

  /* ⛔ NEITHER HALF OF THE PAIR IS HERE — and a half would be worse than both. */
  await expect(
    page.getByLabel('Financial strength rating', { exact: true }),
  ).toHaveCount(0);
  await expect(page.getByLabel('Financial strength rating date')).toHaveCount(
    0,
  );
});

test('insurer screens have no serious/critical accessibility violations @a11y', async ({
  page,
}) => {
  await mockAuth(page, ['OFFICE_ADMINISTRATOR']);
  await mockList(page, [ACTIVE_INSURER, LOCAL_INSURER]);
  await page.route('http://localhost:4000/insurers/ins-1', (route) =>
    route.fulfill({ status: 200, json: ACTIVE_INSURER }),
  );

  for (const path of ['/insurers', '/insurers/ins-1']) {
    await page.goto(path);
    const results = await new AxeBuilder({ page }).analyze();
    const serious = results.violations.filter(
      (v) => v.impact === 'serious' || v.impact === 'critical',
    );
    expect(serious, `${path}: ${serious.map((v) => v.id).join(', ')}`).toEqual(
      [],
    );
  }
});

/**
 * A 403 reaches these screens for two unrelated reasons and they used to report both as the same
 * thing. Measured on a real first sign-in: an administrator who held `insurer.read` was told she did
 * not, because the refusal had actually come from the forced-MFA-enrolment guard, and she went
 * looking for a permissions problem that did not exist.
 *
 * The status is identical in both cases; only the response `code` separates them. These two tests
 * are a pair on purpose — either one alone passes against a screen that has gone back to guessing.
 */
test('tells an unenrolled user to pair an authenticator, not that she lacks the permission', async ({
  page,
}) => {
  await mockAuth(page, ['OFFICE_ADMINISTRATOR']);
  await page.route('http://localhost:4000/insurers**', (route) =>
    route.fulfill({
      status: 403,
      json: {
        code: 'MFA_ENROLLMENT_REQUIRED',
        message:
          'Multi-factor authentication must be enrolled before continuing.',
      },
    }),
  );

  await page.goto('/insurers');
  await expect(
    page.getByText(/not paired an authenticator app yet/i),
  ).toBeVisible();
  await expect(page.getByText(/NOT a permissions problem/i)).toBeVisible();
  await expect(page.getByText(/\(insurer\.read\)/)).toHaveCount(0);
});

test('still says so plainly when the 403 really is a missing permission', async ({
  page,
}) => {
  await mockAuth(page, ['OFFICE_ADMINISTRATOR']);
  await page.route('http://localhost:4000/insurers**', (route) =>
    route.fulfill({
      status: 403,
      // The code the api's permission guard sends, and nothing else says «not held».
      json: { code: 'PERMISSION_IS_NOT_HELD', message: 'Forbidden' },
    }),
  );

  await page.goto('/insurers');
  await expect(page.getByText(/\(insurer\.read\)/)).toBeVisible();
  await expect(
    page.getByText(/not paired an authenticator app yet/i),
  ).toHaveCount(0);
});

test('OWNER DECISION 43 — the rating shows WHEN it was formed, and one control clears both halves', async ({
  page,
}) => {
  /*
   * DECISION 93 HAD A ROUTE AND NO BUTTON, which is why this was one of the 27: `/insurers/[id]`
   * RENDERED the rating and offered no way to clear it, so the only ways out of a stale solvency
   * judgement were a migration and a seed.
   *
   * AND THE SCREEN WAS DROPPING THE DATE. `financialStrengthRatingAsOf` has always been on the wire
   * and this screen's hand-copied interface did not declare it, so the office's own judgement about
   * an insurer rendered with no date on it — the exact state decision 93 exists to prevent, one
   * layer above the clear. Nothing could see it: TypeScript cannot check an interface declared by
   * hand over HTTP, and a mock supplies whatever the screen reads.
   */
  await mockAuth(page, ['OFFICE_ADMINISTRATOR']);
  await mockList(page, [ACTIVE_INSURER]);

  let cleared = false;
  await page.route('http://localhost:4000/insurers/ins-1', (route) =>
    route.fulfill({
      status: 200,
      json: cleared
        ? {
            ...ACTIVE_INSURER,
            financialStrengthRating: null,
            financialStrengthRatingAsOf: null,
          }
        : ACTIVE_INSURER,
    }),
  );
  await page.route(
    'http://localhost:4000/insurers/ins-1/financial-strength-rating',
    (route) => {
      if (route.request().method() === 'DELETE') {
        cleared = true;
        return route.fulfill({
          status: 200,
          json: {
            ...ACTIVE_INSURER,
            financialStrengthRating: null,
            financialStrengthRatingAsOf: null,
          },
        });
      }
      return route.fallback();
    },
  );

  await page.goto('/insurers/ins-1');
  await openOfficeTerms(page);

  const rating = page.locator('[data-insurer-rating]');
  await expect(rating).toContainText('A-');
  // THE DATE, BESIDE THE RATING. Derived wording, not invented: the parentheses-and-placeholder
  // shape comes from `dcmpScanAsOf` and the words from `dashAsOf`.
  /* 🔴 CLOSURE B ITEM 14 (decision 191, decision 156 ruling 1) — this assertion PINNED THE
     ISO SHAPE. The screen renders «(as of 01/03/2026)» now; it used to render «(as of 2026-03-01)», which is the
     defect her row names. Corrected rather than loosened: a `toContainText` relaxed to the
     year would pass against either shape and stop being an assertion about the date. */
  await expect(rating).toContainText('(as of 01/03/2026)');

  // ---------------------------------------------- ONE CONTROL, AND IT CLEARS BOTH HALVES
  await page.getByTestId('insurer-clear-rating').click();

  // The em dash for an empty field, and NOT a dated blank: a date with no rating beside it would be
  // the stale-judgement state wearing different clothes.
  await expect(rating).toHaveText('—');
  await expect(rating).not.toContainText('as of');
  // AND THE CONTROL IS GONE, because there is nothing left to clear — which also keeps the api's own
  // no-op branch unreachable from the screen rather than merely harmless.
  await expect(page.getByTestId('insurer-clear-rating')).toHaveCount(0);
});

/* ===================================================================================================
 * MODULE 0-c BATCH 2 ITEM 1 — THE CORRECTION PANEL, the first caller `updateInsurer` ever had.
 *
 * Measured before it was built: `updateInsurer` existed with its route and its permission, and
 * NOTHING in `apps/web` called it, so the office could not edit an insurer record at all. The
 * sharpest consequence is the one the decision-43 test covers from the other side — the clear control
 * could remove the office's own solvency judgement and no screen could put one back.
 *
 * Both reachability gates counted `PATCH /insurers/:id` as REACHED throughout, because each reads the
 * path and verb out of every resolvable client call INCLUDING the one inside the helper's own
 * declaration. That is a declared, gated number in both passes now.
 * =================================================================================================*/

/** Opens the panel and resolves once its inputs are on screen. */
async function openEditPanel(page: Page) {
  await page.route('http://localhost:4000/insurance-lines', (route) =>
    route.fulfill({ status: 200, json: [MOTOR_LINE, OFFICE_LINE] }),
  );
  await page.goto('/insurers/ins-1');
  await openOfficeTerms(page);
  await expect(
    page.getByRole('heading', { name: 'Al-Yarmouk Insurance' }),
  ).toBeVisible();
  await page.locator('[data-insurer-edit-open]').click();
  await expect(page.locator('[data-insurer-edit-panel]')).toBeVisible();
}

test('an office administrator can correct an insurer record, which nothing could do before', async ({
  page,
}) => {
  await mockAuth(page, ['OFFICE_ADMINISTRATOR']);
  await page.route('http://localhost:4000/insurers/ins-1', (route) =>
    route.fulfill({ status: 200, json: ACTIVE_INSURER }),
  );
  await openEditPanel(page);

  // The panel is PRE-FILLED from the record. A blank form would be a different product — it would
  // read as "register again" and, because the payload is a diff, would send nothing at all.
  await expect(page.locator('[data-insurer-rating-input]')).toHaveValue('A-');
  await expect(page.locator('[data-insurer-rating-as-of-input]')).toHaveValue(
    '2026-03-01',
  );
});

/*
 * THE SINGLE MOST DEFECT-PRONE PROPERTY, so it is asserted on the REQUEST BODY rather than on the
 * screen: only the field that CHANGED is sent.
 *
 * `UpdateInsurerDto` validates each optional field when present, so `companyEmail: ''` is a 400 from
 * `@IsEmail()` and `companyWebsite: ''` a 400 from `@IsUrl()`. A regression into "send the whole
 * form" would therefore refuse every record carrying a blank optional field — which is almost all of
 * them — and it would do so with a validation message naming a field the user never touched.
 */
test('sends ONLY the changed field, because a full-form PATCH would 400 on any blank optional', async ({
  page,
}) => {
  await mockAuth(page, ['OFFICE_ADMINISTRATOR']);
  await page.route('http://localhost:4000/insurers/ins-1', (route) => {
    if (route.request().method() !== 'PATCH')
      return route.fulfill({ status: 200, json: ACTIVE_INSURER });
    return route.fulfill({
      status: 200,
      json: { ...ACTIVE_INSURER, companyPhone: '+962 6 500 9999' },
    });
  });
  await openEditPanel(page);

  await page.getByLabel('Phone', { exact: true }).fill('+962 6 500 9999');

  const [request] = await Promise.all([
    page.waitForRequest(
      (r) => r.url().endsWith('/insurers/ins-1') && r.method() === 'PATCH',
    ),
    page.locator('[data-insurer-edit-save]').click(),
  ]);

  const body = request.postDataJSON() as Record<string, unknown>;
  // An EXACT key set, not `toHaveProperty`. The defect being guarded is an ADDITION — every other
  // field riding along — and only an exact set fails on one.
  expect(Object.keys(body).sort()).toEqual(['companyPhone']);
  expect(body.companyPhone).toBe('+962 6 500 9999');
});

/*
 * THE RATING AND ITS DATE REQUIRE EACH OTHER — the form-level twin of
 * `Insurer_rating_carries_its_date`, which is a CHECK over the MERGED row and so cannot live in the
 * DTO.
 *
 * ASSERTED ON THE POSITIVE SIGNAL. A blocked native submit FOCUSES the first invalid control, so
 * `toBeFocused` is something a slow page cannot fake — where an absence assertion straight after a
 * click cannot tell *refused* from *not yet*. That is this repository's own recorded lesson from the
 * onboarding-wizard guard, applied rather than relearned.
 */
test('refuses a rating with no as-of date, and points at the empty control', async ({
  page,
}) => {
  await mockAuth(page, ['OFFICE_ADMINISTRATOR']);

  // A record with NEITHER half set, so what is tested is typing a rating onto a record that has no
  // date — not clearing an existing one.
  let patches = 0;
  await page.route('http://localhost:4000/insurers/ins-1', (route) => {
    if (route.request().method() === 'PATCH') {
      patches += 1;
      return route.fulfill({ status: 200, json: ACTIVE_INSURER });
    }
    return route.fulfill({
      status: 200,
      json: {
        ...ACTIVE_INSURER,
        financialStrengthRating: null,
        financialStrengthRatingAsOf: null,
      },
    });
  });

  await openEditPanel(page);
  await page.locator('[data-insurer-rating-input]').fill('BBB+');
  await page.locator('[data-insurer-edit-save]').click();

  // The browser blocked the submit and moved focus to the control it is blocked on.
  await expect(page.locator('[data-insurer-rating-as-of-input]')).toBeFocused();
  expect(patches).toBe(0);

  // AND THE OTHER DIRECTION, which is what makes the refusal above mean something rather than
  // describing a form that can never be submitted: filling the date lets it through.
  await page.locator('[data-insurer-rating-as-of-input]').fill('2026-09-01');
  const [request] = await Promise.all([
    page.waitForRequest(
      (r) => r.url().endsWith('/insurers/ins-1') && r.method() === 'PATCH',
    ),
    page.locator('[data-insurer-edit-save]').click(),
  ]);
  const body = request.postDataJSON() as Record<string, unknown>;
  expect(Object.keys(body).sort()).toEqual([
    'financialStrengthRating',
    'financialStrengthRatingAsOf',
  ]);
});

test('offers nothing to save until something changes', async ({ page }) => {
  await mockAuth(page, ['OFFICE_ADMINISTRATOR']);
  await page.route('http://localhost:4000/insurers/ins-1', (route) =>
    route.fulfill({ status: 200, json: ACTIVE_INSURER }),
  );
  await openEditPanel(page);

  // A no-op PATCH writes an audit row saying somebody changed an insurer record when nothing did.
  await expect(page.locator('[data-insurer-edit-save]')).toBeDisabled();
  await page.getByLabel('Phone', { exact: true }).fill('+962 6 500 1111');
  await expect(page.locator('[data-insurer-edit-save]')).toBeEnabled();
});

/*
 * THE PANEL REPLACES THE READ-ONLY SECTIONS rather than sitting beside them. Two copies of the same
 * field on screen at once — one stale, one being edited — is the state where a reader cannot tell
 * which value the record holds.
 */
test('replaces the read-only view while editing, so no stale copy sits beside an input', async ({
  page,
}) => {
  await mockAuth(page, ['OFFICE_ADMINISTRATOR']);
  await page.route('http://localhost:4000/insurers/ins-1', (route) =>
    route.fulfill({ status: 200, json: ACTIVE_INSURER }),
  );
  await openEditPanel(page);

  /*
   * `expectNone`, NOT a bare `toHaveCount(0)` — and the first version of this test was the bare
   * form with its anchor inside `openEditPanel`. `test/e2e-anchored-reads.test.ts` killed it, and it
   * was right twice over: the guard reads each test BLOCK, so an anchor hidden in a helper is
   * invisible to it, and a reader of this test sees a body that opens with an absence. Worse, an
   * anchor in a helper silently disappears the day somebody edits the helper.
   *
   * THE ANCHOR COMES FROM THE SAME RENDER AS THE ABSENT THING, which is the rule `expectNone`'s own
   * comment states and which that helper cannot enforce for itself. The read-only rating and the
   * panel's rating INPUT are the two branches of ONE conditional render, so the input being visible
   * is proof the swap has HAPPENED — not merely that something on the page rendered.
   */
  await expectNone(
    page.locator('[data-insurer-rating]'),
    page.locator('[data-insurer-rating-input]'),
  );

  // And cancelling brings it back, which proves the absence above was the swap rather than a crash.
  // Same rule in the other direction: the read-only rating is the anchor for the panel's absence,
  // because the two appear and disappear together.
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expectNone(
    page.locator('[data-insurer-edit-panel]'),
    page.locator('[data-insurer-rating]'),
  );
  await expect(page.locator('[data-insurer-rating]')).toContainText('A-');
});

test('a reader with insurer.read and not insurer.update sees no correction control', async ({
  page,
}) => {
  await mockAuth(page, ['COMPLIANCE_OFFICER']);
  await page.route('http://localhost:4000/insurers/ins-1', (route) =>
    route.fulfill({ status: 200, json: ACTIVE_INSURER }),
  );

  await page.goto('/insurers/ins-1');
  await openOfficeTerms(page);
  // Anchored twice: the page rendered, AND there is a record with fields to correct. Without the
  // second half this absence would pass against an empty insurer.
  await expect(
    page.getByRole('heading', { name: 'Al-Yarmouk Insurance' }),
  ).toBeVisible();
  await expect(page.locator('[data-insurer-rating]')).toContainText('A-');
  await expect(page.locator('[data-insurer-edit-open]')).toHaveCount(0);
});

test('the correction panel has no serious/critical accessibility violations @a11y', async ({
  page,
}) => {
  await mockAuth(page, ['OFFICE_ADMINISTRATOR']);
  await page.route('http://localhost:4000/insurers/ins-1', (route) =>
    route.fulfill({ status: 200, json: ACTIVE_INSURER }),
  );
  // Its own test rather than a path in the loop above: this markup renders only after a button is
  // pressed, and the a11y suite has never seen a state like that on this screen. The
  // `/bcp-dr-plans` input with no label at all is the recorded precedent — invisible to axe because
  // it appears only after a click.
  await openEditPanel(page);

  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter(
    (v) => v.impact === 'serious' || v.impact === 'critical',
  );
  expect(serious, serious.map((v) => v.id).join(', ')).toEqual([]);
});

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════════
 * OWNER DECISION 200 RULING 2 — THE COMPANY'S OWN WEEK, message 73 row 10
 * ═══════════════════════════════════════════════════════════════════════════════════════════════
 *
 * *«ولكلِّ شركةِ تأمينٍ أيامُها، ومهلةُ ردِّها تُعَدُّ على أيامِها هي لا أيامِ المكتب.»*
 */
test("shows the company's own rest days among its company facts", async ({
  page,
}) => {
  await mockAuth(page, ['BRANCH_DEPARTMENT_MANAGER']);
  await page.route('http://localhost:4000/insurers/ins-1', (route) =>
    route.fulfill({ status: 200, json: ACTIVE_INSURER }),
  );
  await page.goto('/insurers/ins-1');
  // ⛔ NO `openOfficeTerms` — the working week is a COMPANY fact (message 73 #3), so it
  //   belongs to the half of the file that may leave this office, and asking for the
  //   office's own terms would look for it on the wrong tab.

  await expect(
    /*
     * ⚠️ A TAB, NOT A HEADING — message 74 row 9c made the two halves of an insurer's file
     * panes of `RecordPage`, and a pane draws no `<h2>` because its TAB carries the word (153/1).
     * 🔴 The claim is stronger: it proves the company half is REACHABLE and selected, where a
     * heading only proved some markup had rendered somewhere on the page.
     */
    page.getByRole('tab', { name: 'Company details' }),
  ).toBeVisible();
  // Sunday and Monday — the COMPANY's week, which is not this office's.
  await expect(page.getByText('Sunday، Monday')).toBeVisible();
});

test('says what an UNRECORDED week falls back to, rather than drawing a dash', async ({
  page,
}) => {
  await mockAuth(page, ['BRANCH_DEPARTMENT_MANAGER']);
  await page.route('http://localhost:4000/insurers/ins-1', (route) =>
    route.fulfill({ status: 200, json: { ...ACTIVE_INSURER, restDays: [] } }),
  );
  await page.goto('/insurers/ins-1');
  // ⛔ NO `openOfficeTerms` — the working week is a COMPANY fact (message 73 #3), so it
  //   belongs to the half of the file that may leave this office, and asking for the
  //   office's own terms would look for it on the wrong tab.

  /*
   * 🔴 THE HALF THAT MATTERS. An unrecorded week is NOT «open every day»: the reply deadline falls
   * back to this office's own week, and a reader looking at an em dash would have no way to know
   * which. ⛔ A test asserting only the first case would pass against exactly that screen.
   */
  await expect(
    page.getByText("counts on your office's working days", { exact: false }),
  ).toBeVisible();
});

test("@shot the insurer's own working week", async ({ page }) => {
  /*
   * ⚠️ `shotAuth` RATHER THAN THIS FILE'S `mockAuth`: the capture needs the ordered viewport, the
   * light theme and Arabic, and decision 199 is about what a reader's screen shows.
   */
  await shotAuth(page, ['BRANCH_DEPARTMENT_MANAGER']);
  await page.route('http://localhost:4000/insurers/ins-1', (route) =>
    route.fulfill({ status: 200, json: ACTIVE_INSURER }),
  );
  await page.goto('/insurers/ins-1');
  // ⛔ NO `openOfficeTerms` — the working week is a COMPANY fact (message 73 #3), so it
  //   belongs to the half of the file that may leave this office, and asking for the
  //   office's own terms would look for it on the wrong tab.
  await expect(page.getByText('الأحد، الاثنين')).toBeVisible();
  /*
   * ⛔ THE CAPTURE THAT STOOD HERE WAS REMOVED IN MESSAGE 74 ROW 4, AND THE REASON IS A DEFECT
   * IT WAS CAUSING EVERY RUN.
   *
   * It wrote into `docs/message-73-shots/`, which is a CLOSED message's evidence — read and
   * accepted by the coordinator at those exact bytes. So every run of this spec silently
   * rewrote a picture nobody had asked to re-take, and `git status` came back dirty after a
   * test run. Found exactly that way, while staging row 4.
   *
   * ⚠️ The call was correct when it was written: the natural place to photograph a screen is
   * the spec that already drives it. What makes it wrong is that the message CLOSED — a
   * one-time artefact left behind as a standing side effect.
   *
   * ⛔ The assertions above are untouched. They are what lives on; the picture was evidence for
   * one row, and it is still on disk, unchanged.
   */
});

/**
 * MODULE 19 PART 1, WHAT WAS LEFT — THE LINK TO A REGISTERED COMPANY, ON THE INSURER'S FILE.
 *
 * ⚠️ The route answers a link with TWO IDS, not with the file. The first live run found the
 * panel still open after a successful link, because the screen put that answer where the file
 * goes; so the fixture answers exactly as the api does, and the test asserts what the FILE says
 * after it is read again.
 */
const REGISTERED_COMPANY = {
  id: '19c10000-0000-4000-8000-0000000019c1',
  nameAr: 'شركة التأمين التجريبية الثالثة (وهمية)',
  name: 'Demo Insurance Company Three (fictional)',
  commercialRegistrationNo: 'تجريبي-0003',
  nationalEstablishmentNo: null,
};

test('an office links its own insurer record to a registered company: what changes is said first, the registration number confirms the choice, and unlinking needs a written reason', async ({
  page,
}) => {
  await mockAuth(page, ['OFFICE_ADMINISTRATOR']);
  let linked = false;
  const sent: { method: string; body: unknown }[] = [];
  await page.route('http://localhost:4000/insurers/ins-2', (route) =>
    route.fulfill({
      status: 200,
      json: linked
        ? {
            ...LOCAL_INSURER,
            insuranceCompanyId: REGISTERED_COMPANY.id,
            linkedCompany: REGISTERED_COMPANY,
          }
        : { ...LOCAL_INSURER, insuranceCompanyId: null, linkedCompany: null },
    }),
  );
  await page.route(
    'http://localhost:4000/insurers/registered-companies',
    (route) => route.fulfill({ status: 200, json: [REGISTERED_COMPANY] }),
  );
  await page.route(
    'http://localhost:4000/insurers/ins-2/company-link',
    (route) => {
      const method = route.request().method();
      sent.push({ method, body: route.request().postDataJSON() });
      linked = method === 'POST';
      return route.fulfill({
        status: 200,
        json: {
          insurerId: 'ins-2',
          insuranceCompanyId: linked ? REGISTERED_COMPANY.id : null,
        },
      });
    },
  );

  await page.goto('/insurers/ins-2');
  const section = page.locator('[data-insurer-company-link]');
  await expect(section).toHaveAttribute(
    'data-insurer-company-link',
    'not-linked',
  );

  await section.locator('[data-insurer-link-open]').click();
  const panel = page.getByTestId('insurer-company-link-panel');
  await expect(panel.locator('[data-insurer-link-what-changes]')).toContainText(
    'answered by the company itself',
  );
  // Nothing chosen: nothing is sent, and the panel says what is missing.
  await panel.locator('[data-insurer-link-submit]').click();
  await expect(panel.locator('[data-insurer-link-error]')).toContainText(
    'Choose the registered company first.',
  );
  expect(sent).toHaveLength(0);

  await openDropdown(panel.getByTestId('insurer-company-link-pick'));
  await panel
    .locator(`[data-pick-option="${REGISTERED_COMPANY.id}"]`)
    .click();
  await expect(
    panel.locator('[data-insurer-link-chosen] [data-company-registration-no]'),
  ).toHaveText('تجريبي-0003');
  await panel.locator('[data-insurer-link-submit]').click();
  await expect(panel).toBeHidden();
  await expect(section).toHaveAttribute('data-insurer-company-link', 'linked');
  await expect(section.locator('[data-company-registration-no]')).toHaveText(
    'تجريبي-0003',
  );
  expect(sent[0]).toEqual({
    method: 'POST',
    body: { insuranceCompanyId: REGISTERED_COMPANY.id },
  });

  // Unlinking: a reason too short to be one is refused HERE and nothing is sent.
  await section.locator('[data-insurer-unlink-open]').click();
  const unlink = page.getByTestId('insurer-company-unlink-panel');
  await unlink
    .locator('input[name="reason"], textarea[name="reason"]')
    .fill('no');
  await unlink.locator('[data-insurer-unlink-submit]').click();
  await expect(unlink.locator('[data-insurer-unlink-error]')).toContainText(
    'at least ten characters',
  );
  expect(sent).toHaveLength(1);
  await unlink
    .locator('input[name="reason"], textarea[name="reason"]')
    .fill('Linked by mistake to the wrong company.');
  await unlink.locator('[data-insurer-unlink-submit]').click();
  await expect(unlink).toBeHidden();
  await expect(section).toHaveAttribute(
    'data-insurer-company-link',
    'not-linked',
  );
  expect(sent[1]).toEqual({
    method: 'DELETE',
    body: { reason: 'Linked by mistake to the wrong company.' },
  });
});

test('a reader who holds neither link code sees whether the record is linked and is offered neither act', async ({
  page,
}) => {
  await mockAuth(page, ['FINANCE_COLLECTIONS_OFFICER']);
  await page.route('http://localhost:4000/insurers/ins-2', (route) =>
    route.fulfill({
      status: 200,
      json: {
        ...LOCAL_INSURER,
        insuranceCompanyId: REGISTERED_COMPANY.id,
        linkedCompany: REGISTERED_COMPANY,
      },
    }),
  );
  await page.goto('/insurers/ins-2');
  const section = page.locator('[data-insurer-company-link]');
  await expect(section).toHaveAttribute('data-insurer-company-link', 'linked');
  await expect(section.locator('[data-insurer-link-open]')).toHaveCount(0);
  await expect(section.locator('[data-insurer-unlink-open]')).toHaveCount(0);
});
