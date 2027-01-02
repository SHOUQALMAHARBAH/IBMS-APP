import { expect, test, type Page } from '@playwright/test';
import { expectAbsentWithin } from './support/anchored';
import {
  expectLayoutOnlyControl,
  useTheme,
  type BaseTheme,
} from './fixtures/base-style';
import AxeBuilder from '@axe-core/playwright';
import { permissionsForRoles } from './fixtures/role-permissions';

const ME_BASE = {
  id: 'user-1',
  email: 'officer@ibms.test',
  fullName: 'Sales Officer',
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

/*
 * `promptAr` is REQUIRED on the api's question type since the thirteen Arabic prompts landed.
 * The Arabic BELOW IS FIXTURE TEXT, deliberately not the owner's wording: hers lives in
 * `needs-assessment.config.ts` and is pinned there by sha256, and a mock carrying it would be a
 * second copy of her prose free to drift from the pinned one. What a fixture has to prove is
 * WHICH FIELD the screen reads, and distinct nonsense proves that better than a faithful copy.
 */
const QUESTIONNAIRE = {
  questions: [
    {
      id: 'ownsOrLeasesPremises',
      prompt: 'Own or lease premises?',
      promptAr: 'سؤالُ المقرِّ للاختبار',
      type: 'boolean',
    },
    {
      id: 'employeeCount',
      prompt: 'How many staff?',
      promptAr: 'سؤالُ العددِ للاختبار',
      type: 'number',
    },
    {
      id: 'handlesPersonalOrPaymentData',
      prompt: 'Holds card data?',
      promptAr: 'سؤالُ البياناتِ للاختبار',
      type: 'boolean',
    },
  ],
  coverageLines: ['Property All Risks (Fire)', 'Workers Compensation', 'Cyber'],
};

const DRAFT_ASSESSMENT = {
  id: 'na-1',
  riskProfileId: 'rp-1',
  customerId: 'cust-1',
  // §W4 — the list card says WHICH client. Identity only, as the policy list does.
  customer: { id: 'cust-1', legalName: 'Acme Trading Co' },
  questionnaireAnswers: {
    ownsOrLeasesPremises: true,
    employeeCount: 10,
    handlesPersonalOrPaymentData: false,
  },
  recommendedCoverageLines: [
    'Property All Risks (Fire)',
    'Workers Compensation',
  ],
  /*
   * 🔴 CONTENTS §ج ROW ٢١ — AND THIS FIXTURE IS WHY THE WHOLE SUITE WAS OWED.
   *
   * The api sends this on EVERY needs-assessment route (`withNames` is the one place that builds
   * the wire shape, and both `get` and `list` go through it). Without it here the Arabic render
   * read `assessment.recommendedCoverageLineNamesAr[line]` off `undefined` and the detail page
   * became «This page couldn't load» — which is the trap message 47 §33 already recorded for
   * `/insurance-programs` under a catch-all fixture.
   *
   * ⛔ THE SCREEN IS NOT MADE DEFENSIVE. A `?? {}` there would hide a wire shape the api is
   * asserted to send; the FIXTURE is what was wrong.
   *
   * ⚠️ DELIBERATELY PARTIAL — one of the two lines has an Arabic name and the other does not, so
   * the Arabic render exercises BOTH the resolved name and the English fallback. A fixture that
   * named both could not tell the fallback from a bug.
   */
  recommendedCoverageLineNamesAr: {
    'Property All Risks (Fire)': 'تأمين جميع أخطار الممتلكات',
  },
  status: 'DRAFT',
  createdByUserId: 'user-1',
  reviewedByUserId: null,
  approvedByUserId: null,
  // The endpoint returns both now. Null on a DRAFT: nothing has reviewed or approved it.
  reviewerCombinedDutyAct: null,
  approverCombinedDutyAct: null,
  reviewerApproverCombinedDutyAct: null,
  createdAt: '2026-02-01T00:00:00.000Z',
  updatedAt: '2026-02-01T00:00:00.000Z',
};

/** 🔴 OWNER DECISION 150 RULING 1 — the three lists return a PAGE now, every branch. */
function listPage<T>(items: T[]) {
  return { items, total: items.length, page: 0, pageSize: 50 };
}

async function mockQuestionnaire(page: Page) {
  await page.route(/*
     * 🔴 THE GLOB MUST TAKE A QUERY — ROW 28 (walk finding L15) ADDED ONE.
     *
     * `getQuestionnaire` now sends `?riskProfileId=…` so the api can answer with the set
     * for THIS customer's kind — an individual is no longer asked a business survey. ⚠️ A
     * glob ending at the path does not match a URL carrying a query, so this route stopped
     * intercepting and the screen rendered no questions at all: three clicks and one focus
     * timed out on controls that were correctly absent.
     */
    '**/needs-assessments/questionnaire**', (route) =>
    route.fulfill({ status: 200, json: QUESTIONNAIRE }),
  );
}

test('renders the needs assessments list and opens a detail on click', async ({
  page,
}) => {
  await mockAuth(page, ['SALES_RELATIONSHIP_OFFICER']);
  await mockQuestionnaire(page);
  await page.route('http://localhost:4000/needs-assessments', (route) =>
    route.fulfill({ status: 200, json: [DRAFT_ASSESSMENT] }),
  );
  await page.route('http://localhost:4000/needs-assessments/na-1', (route) =>
    route.fulfill({ status: 200, json: DRAFT_ASSESSMENT }),
  );
  await page.route('http://localhost:4000/consent-records**', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route('http://localhost:4000/privacy-notices/current**', (route) =>
    route.fulfill({ status: 200, json: { notice: null } }),
  );

  await page.goto('/needs-assessments');
  await expect(
    page.getByRole('heading', { name: 'Needs assessments' }),
  ).toBeVisible();
  /*
   * ⚠️ RE-POINTED BY MESSAGE 74 ROW 9c, WITH THE CLAIM INTACT. The row used to be a
   * `<button aria-label="View the needs assessment recorded on …">` whose VISIBLE text was the
   * status; on `ListPage` it is a LINK named by the customer, which is both what a reader looks
   * for and what `PipelineRow` documents: «`href` → a link, because it navigates».
   *
   * 🔴 AND THAT IS A BETTER ANCHOR, NOT JUST A DIFFERENT ONE. The old accessible name carried
   * a DATE formatted by the test's own locale — `01/02/2026` — so the assertion was one locale
   * change away from failing for a reason that had nothing to do with opening a record.
   */
  await page.getByRole('link', { name: 'Acme Trading Co' }).click();

  await expect(page).toHaveURL('/needs-assessments/na-1');
  await expect(page.getByText('Property All Risks (Fire)')).toBeVisible();
});

test('shows an empty state when there are none', async ({ page }) => {
  await mockAuth(page, ['SALES_RELATIONSHIP_OFFICER']);
  await page.route('http://localhost:4000/needs-assessments', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );

  await page.goto('/needs-assessments');
  await expect(page.getByText('No needs assessments yet.')).toBeVisible();
});

test('shows a friendly message when the user lacks read permission', async ({
  page,
}) => {
  await mockAuth(page, ['CLAIMS_OFFICER']);
  await page.route('http://localhost:4000/needs-assessments', (route) =>
    route.fulfill({
      status: 403,
      json: {code: 'PERMISSION_IS_NOT_HELD',
        message: 'You do not hold a permission required to perform this action',
      },
    }),
  );

  await page.goto('/needs-assessments');
  await expect(page.locator('main [role="alert"]')).toContainText(
    '(needs-assessment.read)',
  );
});

test('the new-assessment flow: pick a risk profile, answer the questionnaire, land on the detail', async ({
  page,
}) => {
  await mockAuth(page, ['SALES_RELATIONSHIP_OFFICER']);
  await mockQuestionnaire(page);
  await page.route('**/risk-profiles*', (route) =>
    route.fulfill({
      status: 200,
      json: [
        {
          id: 'rp-1',
          customerId: 'cust-1',
          siteLabel: 'Head office',
          priorClaimsHistorySummary: null,
          createdAt: '',
          updatedAt: '',
        },
      ],
    }),
  );
  await page.route('http://localhost:4000/needs-assessments', (route) => {
    if (route.request().method() === 'POST') {
      return route.fulfill({ status: 201, json: DRAFT_ASSESSMENT });
    }
    return route.fulfill({ status: 200, json: [] });
  });
  await page.route('http://localhost:4000/needs-assessments/na-1', (route) =>
    route.fulfill({ status: 200, json: DRAFT_ASSESSMENT }),
  );
  await page.route('http://localhost:4000/consent-records**', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route('http://localhost:4000/privacy-notices/current**', (route) =>
    route.fulfill({ status: 200, json: { notice: null } }),
  );

  await page.goto('/needs-assessments/new?customerId=cust-1');
  await expect(
    page.getByRole('heading', { name: 'New needs assessment' }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Risk questionnaire' }),
  ).toBeVisible();

  // A new site sent with its box empty says so under the box, and nothing leaves the screen.
  await page.getByRole('button', { name: 'Add risk profile' }).click();
  const site = page.locator('input[name="siteLabel"]');
  await expect(site).toHaveAttribute('aria-invalid', 'true');
  await expect(site).toBeFocused();

  await page
    .getByRole('button', { name: 'Save draft & see recommended cover' })
    .click();
  await expect(page).toHaveURL('/needs-assessments/na-1');
  await expect(page.getByText('Recommended coverage')).toBeVisible();
});

test('a manager sees the review panel for an assessment pending review', async ({
  page,
}) => {
  await mockAuth(page, ['BRANCH_DEPARTMENT_MANAGER']);
  await mockQuestionnaire(page);
  const pending = {
    ...DRAFT_ASSESSMENT,
    status: 'PENDING_REVIEW',
    createdByUserId: 'someone-else',
  };
  await page.route('http://localhost:4000/needs-assessments/na-1', (route) =>
    route.fulfill({ status: 200, json: pending }),
  );
  await page.route('http://localhost:4000/consent-records**', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route('http://localhost:4000/privacy-notices/current**', (route) =>
    route.fulfill({ status: 200, json: { notice: null } }),
  );

  await page.goto('/needs-assessments/na-1');
  await expect(
    page.getByRole('heading', { name: 'Review & approval' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Mark reviewed' }),
  ).toBeVisible();
});

test('needs assessment list and detail screens have no serious/critical accessibility violations @a11y', async ({
  page,
}) => {
  await mockAuth(page, ['SALES_RELATIONSHIP_OFFICER']);
  await mockQuestionnaire(page);
  await page.route('http://localhost:4000/needs-assessments', (route) =>
    route.fulfill({ status: 200, json: [DRAFT_ASSESSMENT] }),
  );
  await page.route('http://localhost:4000/needs-assessments/na-1', (route) =>
    route.fulfill({ status: 200, json: DRAFT_ASSESSMENT }),
  );
  await page.route('http://localhost:4000/consent-records**', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route('http://localhost:4000/privacy-notices/current**', (route) =>
    route.fulfill({ status: 200, json: { notice: null } }),
  );

  await page.goto('/needs-assessments');
  // ⚠️ RE-POINTED BY MESSAGE 74 ROW 9c, WITH THE CLAIM INTACT. The list is on `ListPage` now, so
  // the status is the ROW's stage badge rather than a bold «Status: DRAFT» line above a muted
  // customer name. The assertion that matters is unchanged — the list has rendered and the status
  // is on it — and the anchor is stronger: the stage column is where a reader looks for it.
  await expect(page.getByRole('cell', { name: 'Draft', exact: true })).toBeVisible();
  const listResults = await new AxeBuilder({ page }).analyze();
  expect(
    listResults.violations.filter(
      (v) => v.impact === 'serious' || v.impact === 'critical',
    ),
  ).toEqual([]);

  await page.goto('/needs-assessments/na-1');
  await expect(page.getByText('Recommended coverage')).toBeVisible();
  const detailResults = await new AxeBuilder({ page }).analyze();
  expect(
    detailResults.violations.filter(
      (v) => v.impact === 'serious' || v.impact === 'critical',
    ),
  ).toEqual([]);
});

test("the questionnaire's first control is reachable via keyboard", async ({
  page,
}) => {
  await mockAuth(page, ['SALES_RELATIONSHIP_OFFICER']);
  await mockQuestionnaire(page);
  await page.route('**/risk-profiles*', (route) =>
    route.fulfill({
      status: 200,
      json: [
        {
          id: 'rp-1',
          customerId: 'cust-1',
          siteLabel: 'Head office',
          priorClaimsHistorySummary: null,
          createdAt: '',
          updatedAt: '',
        },
      ],
    }),
  );
  await page.route('http://localhost:4000/needs-assessments', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );

  await page.goto('/needs-assessments/new?customerId=cust-1');
  const firstRadio = page.getByRole('radio', { name: 'Yes' }).first();
  await firstRadio.focus();
  await expect(firstRadio).toBeFocused();
});

/*
 * THE TWO COMBINED-DUTY ACTS ON A NEEDS ASSESSMENT — Part 4 step 5, pairs fourteen and fifteen.
 *
 * `NeedsAssessment` is the ONLY table of the sixteen carrying two pairs:
 * `NeedsAssessment_reviewer_maker_checker_distinct` (the capturer is not the reviewer) and
 * `NeedsAssessment_approver_maker_checker_distinct` (the capturer is not the approver). It therefore has
 * two escape columns, deliberately — one shared column would let a declared combined REVIEW excuse a
 * self-APPROVAL, which is why there are fifteen columns and not fourteen.
 *
 * **So the record shows them SEPARATELY**, and the test that matters is the third one below: a declared
 * review on an assessment whose approval was ordinary must declare under the REVIEWER row and stay silent
 * under the approver row. A single merged field would pass the first two tests and fail that one.
 */

const REVIEWER_ACT = {
  id: 'cda-na-rev',
  at: '2026-02-03T00:00:00.000Z',
  actorUserId: 'user-1',
  reason:
    'Sole officer covering this branch; the client needed the programme the same week.',
  pair: 'NeedsAssessment_reviewer_maker_checker_distinct',
  roles: ['BRANCH_DEPARTMENT_MANAGER'],
  hatAmbiguous: false,
};

const APPROVER_ACT = {
  id: 'cda-na-app',
  at: '2026-02-04T00:00:00.000Z',
  actorUserId: 'user-1',
  reason:
    'Same officer approved it; no second senior officer is employed in this office.',
  pair: 'NeedsAssessment_approver_maker_checker_distinct',
  roles: ['BRANCH_DEPARTMENT_MANAGER'],
  hatAmbiguous: false,
};

/*
 * 🔴 OWNER DECISION 193 RULING 1 — the THIRD act. One manager recorded the review and then
 * approved it, in an office that has declared COMBINED, with a reason.
 */
const REVIEWER_APPROVER_ACT = {
  id: 'cda-na-revapp',
  at: '2026-02-05T00:00:00.000Z',
  actorUserId: 'user-1',
  reason:
    'I reviewed this myself and approved it; the other manager is on leave all week.',
  pair: 'NeedsAssessment_reviewer_approver_maker_checker_distinct',
  roles: ['BRANCH_DEPARTMENT_MANAGER'],
  hatAmbiguous: false,
};

async function openAssessment(page: Page, over: Record<string, unknown>) {
  const assessment = { ...DRAFT_ASSESSMENT, ...over };
  await mockQuestionnaire(page);
  await page.route('http://localhost:4000/needs-assessments', (route) =>
    route.fulfill({ status: 200, json: [assessment] }),
  );
  await page.route('http://localhost:4000/needs-assessments/na-1', (route) =>
    route.fulfill({ status: 200, json: assessment }),
  );
  await page.route('http://localhost:4000/consent-records**', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route('http://localhost:4000/privacy-notices/current**', (route) =>
    route.fulfill({ status: 200, json: { notice: null } }),
  );
  await page.goto('/needs-assessments/na-1');
}

test('shows that one person both captured and reviewed an assessment, and why', async ({
  page,
}) => {
  await mockAuth(page, ['SALES_RELATIONSHIP_OFFICER']);
  await openAssessment(page, {
    status: 'REVIEWED',
    reviewedByUserId: 'user-1',
    reviewerCombinedDutyAct: REVIEWER_ACT,
    reviewerApproverCombinedDutyAct: null,
  });

  const declared = page.getByTestId('combined-duty-assessment-reviewer');
  await expect(declared).toContainText('Branch / Department Manager');
  await expect(declared).toContainText('Sole officer covering this branch');
  await expect(declared).toHaveAttribute(
    'data-combined-duty-pair',
    'NeedsAssessment_reviewer_maker_checker_distinct',
  );
});

test('shows that one person both captured and approved an assessment, and why', async ({
  page,
}) => {
  await mockAuth(page, ['SALES_RELATIONSHIP_OFFICER']);
  await openAssessment(page, {
    status: 'APPROVED',
    reviewedByUserId: 'user-9',
    approvedByUserId: 'user-1',
    approverCombinedDutyAct: APPROVER_ACT,
    reviewerApproverCombinedDutyAct: null,
  });

  const declared = page.getByTestId('combined-duty-assessment-approver');
  await expect(declared).toContainText('no second senior officer');
  await expect(declared).toHaveAttribute(
    'data-combined-duty-pair',
    'NeedsAssessment_approver_maker_checker_distinct',
  );
});

test('a declared REVIEW does not declare anything about the approval', async ({
  page,
}) => {
  await mockAuth(page, ['SALES_RELATIONSHIP_OFFICER']);
  await openAssessment(page, {
    status: 'APPROVED',
    // The capturer reviewed her own assessment and said why; somebody ELSE approved it.
    reviewedByUserId: 'user-1',
    reviewerCombinedDutyAct: REVIEWER_ACT,
    reviewerApproverCombinedDutyAct: null,
    approvedByUserId: 'user-9',
    // Decision 48's resolved name. The api sends it; the screen renders it INSTEAD of the
    // id, which is the whole of group 7.
    approvedByName: 'Layla Al-Checker',
    approverCombinedDutyAct: null,
  });

  // THIS IS WHAT THE TWO COLUMNS ARE FOR. The reviewer row declares; the approver row does not. A single
  // merged field would satisfy the two tests above and fail here — it would report the approval as
  // doubled up when a second person really did approve it.
  await expect(
    page.getByTestId('combined-duty-assessment-reviewer'),
  ).toBeVisible();
  await expect(
    page.getByTestId('combined-duty-assessment-approver'),
  ).toHaveCount(0);
  /*
   * RE-POINTED, and this one is a REAL REVERSAL rather than a moved selector. It asserted
   * `getByText('user-9')` — the uuid — as a READY ANCHOR from the same read, which worked
   * only because the uuid WAS the text in that cell. That is the defect the owner read with
   * her own eyes under «اعتمده», and `rendered-identifiers.py` reported this screen clean
   * because its ternary exclusion treated `??` as a ternary.
   *
   * The anchor's JOB is unchanged — prove the approver row rendered, from the same read, so
   * the absence assertion above cannot pass against an unhydrated page. What changed is that
   * the cell now holds a NAME, and the id is additionally asserted ABSENT, because an anchor
   * that merely moved would not catch the fallback coming back.
   */
  const approverCell = page.locator('[data-approver-value]');
  await expect(approverCell).toContainText('Layla Al-Checker');
  // SCOPED, not page-wide: `check:absence` refuses the page-wide form and was right to
  // here, because the fixture's own `approvedByUserId` is still on the wire and a
  // page-wide match could find it in a `data-*` attribute rather than in the cell.
  await expectAbsentWithin(approverCell, (s) => s.getByText('user-9'));
});

test('193/1 — the reviewer approving their own review is declared on its OWN line', async ({
  page,
}) => {
  await mockAuth(page, ['SALES_RELATIONSHIP_OFFICER']);
  await openAssessment(page, {
    status: 'APPROVED',
    // Somebody ELSE captured it, so the capturer pairs are satisfied. One manager did the two
    // MANAGER halves, which is the only thing this act is about.
    reviewedByUserId: 'user-1',
    approvedByUserId: 'user-1',
    approvedByName: 'Ahmad Al-Manager',
    reviewerCombinedDutyAct: null,
    approverCombinedDutyAct: null,
    reviewerApproverCombinedDutyAct: REVIEWER_APPROVER_ACT,
  });

  const declared = page.getByTestId(
    'combined-duty-assessment-reviewer-approver',
  );
  await expect(declared).toContainText('the other manager is on leave');
  await expect(declared).toHaveAttribute(
    'data-combined-duty-pair',
    'NeedsAssessment_reviewer_approver_maker_checker_distinct',
  );

  /*
   * ⛔ AND THE OTHER TWO LINES ARE ABSENT, WHICH IS WHY THERE ARE THREE COLUMNS AND NOT TWO.
   *
   * Before decision 193 ruling 1 this record would have carried no declaration at all — nothing
   * separated the reviewer from the approver, so one manager doing both was the ordinary path and
   * the record read as two signatures. A merged field would now say «somebody doubled up here»
   * and leave a reader unable to tell this case from «the capturer approved her own assessment»,
   * which is a different fact with a different remedy.
   */
  await expect(
    page.getByTestId('combined-duty-assessment-reviewer'),
  ).toHaveCount(0);
  await expect(
    page.getByTestId('combined-duty-assessment-approver'),
  ).toHaveCount(0);
});

/*
 * ONE TEST, THREE RENDER SITES, AND THE SPLIT I FIRST WROTE WAS BASED ON A MISREADING.
 *
 * I had two tests on the belief that the read-back answer list was APPROVED-only. It is not:
 * `assessment.status === 'APPROVED' && !isPlacement` gates a NOTE above it, and the answers
 * section renders unconditionally. A DRAFT therefore shows the FORM and the ANSWER LIST at once,
 * which Playwright reported as a strict-mode violation — the third prompt resolving to a
 * `<legend>` and an `<li>` — rather than my reading catching it.
 *
 * SO EACH HALF IS SCOPED TO ITS OWN SURFACE. Two legitimate elements carrying one string is not
 * a defect, and `.first()` would have hidden which surface was being asserted about.
 *
 * The sites, all three of which printed `{q.prompt}` unconditionally before this:
 *   the form's number branch   a <label>
 *   the form's boolean branch  a <legend>
 *   the read-back answer list  an <li>
 *
 * NO GATE COULD SEE ANY OF THEM: these strings arrive from the API at runtime and
 * `hardcoded-ui-english.py` reads SOURCE, so it is blind to every server-supplied display
 * string in the product. The questionnaire is the instance that was found, not the class.
 *
 * A PAIR PER SURFACE: the Arabic present AND the English gone. Presence alone passes against a
 * screen rendering both; absence alone passes against one rendering neither.
 */
const AR_FIXTURE_PROMPTS = [
  'سؤالُ المقرِّ للاختبار',
  'سؤالُ العددِ للاختبار',
  'سؤالُ البياناتِ للاختبار',
];
const EN_FIXTURE_PROMPTS = [
  'Own or lease premises?',
  'How many staff?',
  'Holds card data?',
];

async function mockAuthAr(page: Page, roles: string[]) {
  await page.route('**/auth/refresh', (route) =>
    route.fulfill({ status: 200, json: { accessToken: 'fake-access-token' } }),
  );
  await page.route('**/auth/me', (route) =>
    route.fulfill({
      status: 200,
      json: {
        ...ME_BASE,
        languagePreference: 'AR',
        roles,
        permissions: permissionsForRoles(roles),
      },
    }),
  );
}

test('asks the questions in Arabic at all three render sites, and answers them in Arabic too', async ({
  page,
}) => {
  await mockAuthAr(page, ['SALES_RELATIONSHIP_OFFICER']);
  // A DRAFT the viewer created: the only state that renders the form, and it renders the
  // answer list beside it.
  await openAssessment(page, {});

  const form = page.locator('main form');
  // `main ul` is AMBIGUOUS here: the recommended-coverage list is a `<ul>` too, which
  // Playwright reported as a strict-mode violation rather than my reading catching it.
  const answers = page.getByTestId('assessment-answers');

  for (const ar of AR_FIXTURE_PROMPTS) {
    await expect(form.getByText(ar)).toBeVisible();
    await expect(answers.getByText(ar)).toBeVisible();
  }
  for (const english of EN_FIXTURE_PROMPTS) {
    await expectAbsentWithin(form, (scope) => scope.getByText(english));
    await expectAbsentWithin(answers, (scope) => scope.getByText(english));
  }

  /*
   * AND THE ANSWERS THEMSELVES — found while converting the prompts, on the same row.
   * `Yes`/`No` were hardcoded English in that `<li>`, so an Arabic question was answered in
   * English while `commonYes`/`commonNo` had shipped in both languages for months. Asserted as
   * a pair for the same reason the prompts are.
   */
  // EXACT, and the reason is the fixture's own text: «لا» is a SUBSTRING of «للاختبار», so a
  // substring match resolved to three elements. Playwright reported it; my reading did not.
  await expect(answers.getByText('لا', { exact: true })).toBeVisible();
  await expect(answers.getByText('نعم', { exact: true })).toBeVisible();
  for (const english of ['Yes', 'No']) {
    await expectAbsentWithin(answers, (scope) =>
      scope.getByText(english, { exact: true }),
    );
  }
});

test('🔴 §P2 — an APPROVED assessment that already has a programme LINKS to it', async ({
  page,
}) => {
  /*
   * ## What the owner's walk found, 2026-11-17
   *
   * This control always pushed to `/insurance-programs/new`. The server allows ONE live
   * programme per risk profile, so on every assessment that had already produced one the only
   * control on the screen led to a refusal — a placement officer with no way through.
   *
   * ⛔ The label is NOT a new Arabic phrase. It is the destination screen's own heading, so a
   * link named after where it goes needs nothing ratified.
   */
  await mockAuth(page, ['PLACEMENT_TECHNICAL_OFFICER']);
  await mockQuestionnaire(page);
  const approved = { ...DRAFT_ASSESSMENT, status: 'APPROVED' };
  await page.route('http://localhost:4000/needs-assessments/na-1', (route) =>
    route.fulfill({ status: 200, json: approved }),
  );
  await page.route('http://localhost:4000/insurance-programs?**', (route) =>
    route.fulfill({
      status: 200,
      json: listPage([
        {
          id: 'prog-9',
          riskProfileId: 'rp-1',
          needsAssessmentId: 'na-1',
          status: 'DRAFT',
          lines: [],
          createdAt: '2026-02-02T00:00:00.000Z',
          updatedAt: '2026-02-02T00:00:00.000Z',
        },
      ]),
    }),
  );
  await page.route('http://localhost:4000/consent-records**', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route('http://localhost:4000/privacy-notices/current**', (route) =>
    route.fulfill({ status: 404, json: { message: 'none' } }),
  );

  await page.goto('/needs-assessments/na-1');

  // The link, by the destination's own name — and the «assemble» button is GONE, which is the
  // half that matters: offering both would leave the refusal one click away.
  const open = page.getByRole('button', { name: 'Insurance program' });
  await expect(open).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Assemble insurance program →' }),
  ).toHaveCount(0);

  await open.click();
  await expect(page).toHaveURL('/insurance-programs/prog-9');
});

test('§P2 — and with NO programme yet, the assemble button is what stands', async ({
  page,
}) => {
  // Non-vacuity for the test above: without this, removing the assemble button entirely would
  // also pass, and an assessment that has produced nothing would have no way forward at all.
  await mockAuth(page, ['PLACEMENT_TECHNICAL_OFFICER']);
  await mockQuestionnaire(page);
  await page.route('http://localhost:4000/needs-assessments/na-1', (route) =>
    route.fulfill({
      status: 200,
      json: { ...DRAFT_ASSESSMENT, status: 'APPROVED' },
    }),
  );
  await page.route('http://localhost:4000/insurance-programs?**', (route) =>
    route.fulfill({ status: 200, json: listPage([]) }),
  );
  await page.route('http://localhost:4000/consent-records**', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route('http://localhost:4000/privacy-notices/current**', (route) =>
    route.fulfill({ status: 404, json: { message: 'none' } }),
  );

  await page.goto('/needs-assessments/na-1');
  await expect(
    page.getByRole('button', { name: 'Assemble insurance program →' }),
  ).toBeVisible();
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
for (const theme of ['light', 'dark'] as BaseTheme[]) {
  test(`decision 163 §1 — the needs-assessment back button takes the base shape in ${theme}`, async ({
    page,
  }) => {
    await useTheme(page, theme);
    await mockAuth(page, ['SALES_RELATIONSHIP_OFFICER']);
    await mockQuestionnaire(page);
    await page.route('http://localhost:4000/needs-assessments/na-1', (route) =>
      route.fulfill({ status: 200, json: DRAFT_ASSESSMENT }),
    );
    await page.route('http://localhost:4000/consent-records**', (route) =>
      route.fulfill({ status: 200, json: [] }),
    );
    await page.route(
      'http://localhost:4000/privacy-notices/current**',
      (route) => route.fulfill({ status: 200, json: { notice: null } }),
    );
    await page.goto('/needs-assessments/na-1');
    await expectLayoutOnlyControl(
      page.getByRole('button', { name: '← All needs assessments' }),
      theme,
      '/needs-assessments/[id] back button',
    );
  });
}

/*
 * 🔴 OWNER DECISION 163 RULING 1 — «تقييم الاحتياجات — {اسم العميل}».
 *
 * ⛔ No query changed for this: the wire has carried the customer since message 45 §4, resolved
 * off the parent risk profile and flattened. What was missing was the title reading it.
 */
test('decision 163 ruling 1 — the needs-assessment title names its customer', async ({
  page,
}) => {
  await mockAuth(page, ['SALES_RELATIONSHIP_OFFICER']);
  await mockQuestionnaire(page);
  await page.route('http://localhost:4000/needs-assessments/na-1', (route) =>
    route.fulfill({ status: 200, json: DRAFT_ASSESSMENT }),
  );
  await page.route('http://localhost:4000/consent-records**', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route('http://localhost:4000/privacy-notices/current**', (route) =>
    route.fulfill({ status: 200, json: { notice: null } }),
  );
  await page.goto('/needs-assessments/na-1');
  await expect(
    page.getByRole('heading', { name: 'Needs assessment — Acme Trading Co' }),
  ).toBeVisible();
});
