import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { permissionsForRoles } from './fixtures/role-permissions';
import { choosePaper, mockPapers, STORED_PAPER_ID } from './support/paper';

const ME_BASE = {
  id: 'user-1',
  email: 'compliance@ibms.test',
  fullName: 'Compliance Officer',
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
  // OWNER DECISION 128 criterion 8 is about the word «ساري», so two tests render this screen in
  // ARABIC. Defaulted, so every existing caller is untouched.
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
        /*
         * ⚠️ REQUIRED, AND `home-shell-fixtures.test.ts` DEMANDED IT BY NAME WHEN §2.4's TESTS
         * LANDED.
         *
         * That guard's fourth matcher is the `navigation, { name: 'Primary' }` locator — which
         * owner decision 173's «حالة الإيقاف» tests use to prove the SHELL survives a response
         * with no `suspensionState` field. So this spec now reads as one that can reach `/`, and
         * the home page does `user.roleNames.length`: an absent field THROWS there and the screen
         * renders «This page couldn't load», which looks like a broken screen rather than a stale
         * mock.
         *
         * ⛔ THE FIELD WAS ADDED, NOT THE SCREEN MADE DEFENSIVE — that guard's own failure message
         * says so in as many words, because a defensive screen would hide a wire shape the api is
         * asserted to send.
         *
         * ⚠️ The shape is `{ ar, en }` per role, copied from `claims-queue.spec.ts` rather than
         * guessed. A bare `string[]` typechecks nowhere here and would render a role name twice in
         * one language.
         */
        roleNames: roles.map((r) => ({ ar: r, en: r })),
        permissions: permissionsForRoles(roles),
      },
    }),
  );
}

const LICENSE = {
  // A uuid-shaped id, not "the-broker-license": Module 0 item (c) retired that constant, which had
  // been the table's PRIMARY KEY and therefore allowed one licence row per PLATFORM.
  id: 'b1f0c0de-0000-4000-8000-000000000001',
  licenseNumber: 'CBJ-2026-001',
  scopeOfAuthorization: 'General insurance brokerage',
  issuedAt: '2026-01-01T00:00:00.000Z',
  expiresAt: '2027-01-01T00:00:00.000Z',
  // `status` IS GONE from the api view — module 0-ب's licence batch dropped the column. It was the
  // third of three answers to whether the office may practise, and this screen rendered it BESIDE
  // the live-derived `isCurrentlyLapsed` in one cell.
  isCurrentlyLapsed: false,
  certificateDocumentId: 'doc-certificate-1',
  renewalRequestedAt: null,
  // Module 0 item (d). Shaped from the endpoint: art. 11's deadline is 45 calendar days before
  // expiry, and 2027-01-01 minus 45 days is 2026-11-17.
  renewalDueBy: '2026-11-17T00:00:00.000Z',
  renewalFiledOnTime: false,
  validPendingRenewalDecision: false,
  expiryIsEndOfCalendarYear: false,
  expectedExpiryForThreeYearTerm: '2028-12-31T00:00:00.000Z',
  // FALSE, and accurate rather than convenient: this fixture's term runs 2026-01-01 to
  // 2027-01-01, which is neither a 31 December nor the three-year term art. 10/b requires.
  expiryMatchesThreeYearTerm: false,
};

/*
 * THE ENVELOPE `GET /broker-license` ACTUALLY RETURNS since Module 0 item (c): the current term
 * plus the series.
 *
 * Shaped from the endpoint rather than approximated. A mock whose shape differs from the real
 * response crashes the component it feeds and surfaces as Chrome's own "This page couldn't load"
 * rather than a React error — which this project has been bitten by three times — and the screen
 * reads `series.current`, so a flat body would leave it `undefined`.
 */
/**
 * THE DERIVED STANDING — the ONE answer, which `LicenseGateService` also refuses on.
 *
 * ACTIVE here, because every test below but one is about a licensed office. `mayPractise` is read
 * by the screen rather than the label, exactly as the gate does, so the two cannot disagree.
 */
const STANDING_ACTIVE = {
  status: 'ACTIVE',
  mayPractise: true,
  standingActDecisionRef: null,
  deemedCancelledUnderArticle14C: false,
};

/** Far from the expiry, so the renewal series is silent — `NONE` renders nothing at all, which is
 *  deliberate: a panel that says "nothing due" every day is one a reader stops looking at. */
const NOTICE_NONE = {
  stage: 'NONE',
  daysToExpiry: 400,
  expiresAt: '2027-01-01T00:00:00.000Z',
  applicationDueBy: '2026-11-17T00:00:00.000Z',
  renewalFiled: false,
};

/**
 * 🔴 OWNER DECISION 173 ROWS 18-20 — «حالة الإيقاف», EMPTY, WHICH IS THE COMMON CASE.
 *
 * MEASURED on dev: `RegulatoryAction` holds 0 rows, so every office in the product reads an empty
 * list today and the screen renders her row 20, «لا إيقاف على مكتبك.» — a SENTENCE rather than an
 * empty table, because an empty table cannot tell a reader «nothing is stopped» apart from «I could
 * not find out».
 *
 * ⚠️ IT IS IN THE FIXTURE RATHER THAN LEFT OUT. The screen reads `series.suspensionState`, and an
 * absent field is `undefined` — which message 66 §69's lesson says reaches a property access and
 * throws, unmounting the SHELL. The screen now guards nullishly as well, so this fixture and that
 * guard are two independent reasons the same defect cannot happen.
 */
const SUSPENSION_NONE = { branches: [] };

const LICENSE_SERIES = {
  current: LICENSE,
  terms: [LICENSE],
  standing: STANDING_ACTIVE,
  renewalNotice: NOTICE_NONE,
  suspensionState: SUSPENSION_NONE,
};

/** Module 0 item (e). `code` is null for an office's own line; `isStandard` decides which id the
 *  screen sends, because the two catalogues are addressed by different fields. */
const LINES = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    code: 'MOTOR_COMPREHENSIVE',
    nameEn: 'Motor comprehensive',
    nameAr: 'تأمين المركبات الشامل',
    category: 'GENERAL',
    isStandard: true,
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    code: 'LIFE_INDIVIDUAL',
    nameEn: 'Individual life',
    nameAr: 'تأمين الحياة الفردي',
    category: 'LIFE',
    isStandard: true,
  },
];

const SCOPE = {
  brokerLicenseId: LICENSE.id,
  types: ['GENERAL'],
  branches: [
    {
      id: '33333333-3333-4333-8333-333333333333',
      brokerLicenseId: LICENSE.id,
      insuranceLineId: LINES[0].id,
      officeInsuranceLineId: null,
      category: 'GENERAL',
      nameEn: LINES[0].nameEn,
      nameAr: LINES[0].nameAr,
      code: LINES[0].code,
    },
  ],
  branchCountByType: { GENERAL: 1 },
  // Module 0 item (f). ONE type, so one approved person is required — and the office records none,
  // which is db-test's measured real state and the one the warning exists for.
  staffing: {
    requiredApprovedStaff: 1,
    currentApprovedStaff: 0,
    meetsRequirement: false,
  },
  brokerKind: 'CORPORATE',
  capital: {
    requiredCapital: '5000.000',
    paidUpCapital: null,
    shortfall: null,
    meetsRequirement: false,
    capitalIsUnrecorded: true,
  },
};

const CALENDAR_ITEMS = [
  {
    id: 'item-1',
    obligationName: 'Annual AML training attestation',
    ownerUserId: 'user-1',
    dueDate: '2026-01-01T00:00:00.000Z',
    evidenceOfSubmissionRef: null,
    submittedAt: null,
    isSubmitted: false,
    isOverdue: true,
  },
  {
    id: 'item-2',
    obligationName: 'Quarterly CBJ prudential return',
    ownerUserId: 'user-1',
    dueDate: '2026-12-01T00:00:00.000Z',
    evidenceOfSubmissionRef: 'doc://ref-1',
    submittedAt: '2026-11-15T00:00:00.000Z',
    isSubmitted: true,
    isOverdue: false,
  },
];

async function mockRegulatoryCompliance(
  page: Page,
  opts: {
    licenseStatus?: number;
    calendarStatus?: number;
    /** Module 0 item (c) — override the series to exercise a different licence state. */
    licenseSeries?: unknown;
    /** Module 0 item (e) — override the scope to exercise a different capital or art. 3/a state. */
    scope?: unknown;
  } = {},
) {
  await page.route('http://localhost:4000/insurance-lines', (route) =>
    route.fulfill({ status: 200, json: LINES }),
  );
  await page.route('http://localhost:4000/broker-license/scope', (route) =>
    route.fulfill({ status: 200, json: opts.scope ?? SCOPE }),
  );
  await page.route('http://localhost:4000/broker-license', (route) => {
    if (opts.licenseStatus && opts.licenseStatus !== 200) {
      return route.fulfill({
        status: opts.licenseStatus,
        json: {
          ...(opts.licenseStatus === 403
            ? { code: 'PERMISSION_IS_NOT_HELD' }
            : {}),
          message: 'no',
        },
      });
    }
    return route.fulfill({
      status: 200,
      json: opts.licenseSeries ?? LICENSE_SERIES,
    });
  });
  await page.route('http://localhost:4000/compliance-calendar**', (route) => {
    if (opts.calendarStatus && opts.calendarStatus !== 200) {
      return route.fulfill({
        status: opts.calendarStatus,
        json: {
          ...(opts.calendarStatus === 403
            ? { code: 'PERMISSION_IS_NOT_HELD' }
            : {}),
          message: 'no',
        },
      });
    }
    return route.fulfill({ status: 200, json: CALENDAR_ITEMS });
  });
}

/*
 * THE SCREEN IS THREE TABS NOW — owner message 70 §5, decision 195 ruling 2, on her note «كثير
 * طويلة و فيها اقسام كثيرة و لازم انزل كثيرررررر».
 *
 * ⚠️ WHAT CHANGED IS WHERE A REGISTER IS, NOT WHAT IT SAYS. 1,579 lines of stacked sections became
 * `SettingsPage` over the screen's own three `<h2>` boundaries — the licence, its scope, and the
 * compliance calendar. ⛔ Nothing was renamed to suit a locator and no assertion was weakened: each
 * of these still reads the same sentence, the same figure and the same refusal.
 */
/*
 * ⚠️ THE LABEL IS PER LANGUAGE, AND THAT IS NOT A CONVENIENCE. Two of these tests run the screen in
 * ARABIC (`mockAuth(page, [...], 'AR')`), where the tab reads «تقويم الالتزامات» — so a helper
 * taking the English name found nothing and failed with «element(s) not found», which reads exactly
 * like a missing tab. ⟶ The caller names the PANEL and this names the tab in both languages, so a
 * test cannot address a tab in a language the screen is not in.
 */
const PANEL_LABEL = {
  licence: { EN: 'Broker license', AR: 'ترخيص الوسيط' },
  scope: { EN: 'Licence scope', AR: 'نطاق الترخيص' },
  calendar: { EN: 'Compliance calendar', AR: 'تقويم الالتزامات' },
} as const;

async function openPanel(
  page: Page,
  panel: keyof typeof PANEL_LABEL,
  language: 'EN' | 'AR' = 'EN',
) {
  const tab = page.getByRole('tab', { name: PANEL_LABEL[panel][language] });
  await expect(tab).toBeVisible();
  await tab.click();
  await expect(tab).toHaveAttribute('aria-selected', 'true');
}

test('shows the broker license status and the compliance calendar with the create forms', async ({
  page,
}) => {
  await mockAuth(page, ['COMPLIANCE_OFFICER']);
  await mockRegulatoryCompliance(page);

  await page.goto('/regulatory-compliance');
  await expect(
    page.getByRole('heading', { name: 'Regulatory compliance' }),
  ).toBeVisible();
  await expect(page.getByText('CBJ-2026-001')).toBeVisible();
  /*
   * RE-POINTED, not relaxed. This asserted a **Mark lapsed** button — one click, no body, which
   * flipped a two-value `BrokerLicense.status` column. The office's record of a CBJ suspension
   * therefore carried no basis, no effective date, no decision reference and no letter, and the
   * derivation read it as SUSPENDED with a NULL reference.
   *
   * What the control IS now is a form that records the DECISION, so what is asserted is the form
   * and the fields that make the row answerable a year later.
   */
  const actForm = page.locator('[data-regulatory-action-form]');
  await expect(actForm).toBeVisible();
  await expect(
    actForm.getByRole('button', { name: 'Record the decision' }),
  ).toBeVisible();
  await expect(actForm.getByLabel('Decision reference')).toBeVisible();
  /*
   * AND IT REFUSES RATHER THAN SENDING A REQUEST IT KNOWS WILL 400 — the reference is NOT NULL in
   * the database and required by the DTO.
   *
   * 🔴 WALK 2 ROW 14 — THE REFUSAL MOVED FROM THE BUTTON TO THE BOX. This read
   * `toBeDisabled()`, which was true and was the defect the coordinator named: the reader presses,
   * nothing happens, and nothing says WHICH field is missing. ⟶ `Decision reference` carries
   * `required`, so the button works and the empty box earns its own sentence.
   *
   * ⚠️ ASSERTED AS THE REFUSAL BEING SHOWN rather than as a request not sent: this test mocks no
   * route for the decision endpoint, and inventing one for a screen that is still being changed
   * would be a locator that names nothing. The refusal's VISIBILITY is the half row 14 is about.
   */
  const recordDecision = actForm.getByRole('button', {
    name: 'Record the decision',
  });
  await expect(recordDecision).toBeEnabled();
  await recordDecision.click();
  await expect(
    actForm.locator('[data-field-error], [role="alert"]').first(),
  ).toBeVisible();
  /*
   * ⚠️ AND THE LICENCE FORM IS IN THE LICENCE PANEL NOW, which is a FIX this test records: before
   * message 70 §5 `submitLicense` sat BELOW the scope register in the file, so recording the
   * office's licence number meant scrolling past the scope to reach the form that writes it.
   */
  await expect(page.getByLabel('License number')).toBeVisible();

  // ⟶ The calendar and its own create form are the third panel.
  await openPanel(page, 'calendar');
  await expect(
    page.getByRole('cell', { name: 'Annual AML training attestation' }),
  ).toBeVisible();
  await expect(
    page.getByRole('cell', { name: 'Quarterly CBJ prudential return' }),
  ).toBeVisible();
  await expect(page.getByLabel('Obligation')).toBeVisible();
  // the overdue, unsubmitted item shows a record-submission control; the
  // already-submitted one does not
  await expect(
    page.getByRole('button', { name: 'Record submission' }),
  ).toHaveCount(1);
});

test('a user without either permission sees friendly messages', async ({
  page,
}) => {
  await mockAuth(page, ['SALES_RELATIONSHIP_OFFICER']);
  await mockRegulatoryCompliance(page, {
    licenseStatus: 403,
    calendarStatus: 403,
  });

  await page.goto('/regulatory-compliance');
  /*
   * ⚠️ TWO REFUSALS, ONE PER PANEL, AND THE TEST READS EACH WHERE IT IS. They used to sit on one
   * page and both were on screen at once; the screen is three tabs now, so each refusal is in the
   * panel whose register it is about — which is where a reader meets it.
   *
   * ⛔ AND THAT IS NOT WEAKER THAN THE OLD ASSERTION. The claim was never «both sentences are
   * simultaneously visible»: it was «neither register is silently empty for a reader who holds
   * neither code», and reading both in their own panels is the same claim about the same two
   * sentences.
   */
  await expect(
    page.getByText('(license.manage)', { exact: false }),
  ).toBeVisible();
  await openPanel(page, 'calendar');
  await expect(
    page.getByText('(compliance-calendar.manage)', { exact: false }),
  ).toBeVisible();
});

test('regulatory compliance screen has no serious/critical accessibility violations @a11y', async ({
  page,
}) => {
  await mockAuth(page, ['COMPLIANCE_OFFICER']);
  await mockRegulatoryCompliance(page);

  await page.goto('/regulatory-compliance');
  await expect(page.getByText('CBJ-2026-001')).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter(
      (v) => v.impact === 'serious' || v.impact === 'critical',
    ),
  ).toEqual([]);
});

test('an office with NO licence term is told so, and told that new business is blocked', async ({
  page,
}) => {
  /*
   * Module 0 item (c). This is the state that MATTERS most on this screen and the one that could
   * not be rendered before: the route used to 404 for an office with no licence, which a reader
   * cannot tell apart from a broken page.
   *
   * It is also the state that now BLOCKS new business, so the screen has to say that rather than
   * just showing an empty panel — otherwise Compliance sees nothing wrong here and the refusal
   * surfaces later, on a placement, as an unexplained 422.
   */
  await mockAuth(page, ['COMPLIANCE_OFFICER']);
  await mockRegulatoryCompliance(page, {
    licenseSeries: {
      current: null,
      terms: [],
      // NO_TERM_ON_RECORD is a real standing and the one that BLOCKS under art. 21/a/9 — and there
      // is no term to hang it on, which is why the standing is a fact about the OFFICE rather than
      // a column on a term.
      standing: {
        status: 'NO_TERM_ON_RECORD',
        mayPractise: false,
        standingActDecisionRef: null,
        deemedCancelledUnderArticle14C: false,
      },
      // Silent: there is no date to count down to, and inventing one would give a reader a
      // countdown to an expiry nobody recorded.
      renewalNotice: {
        stage: 'NONE',
        daysToExpiry: null,
        expiresAt: null,
        applicationDueBy: null,
        renewalFiled: false,
      },
    },
  });
  await page.goto('/regulatory-compliance');

  const alert = page.locator('main').getByRole('alert');
  await expect(alert).toContainText('no licence term on record');
  // The refusal names the REGULATION, not just the fact. A reader who is told only "no licence"
  // has to guess whether it matters.
  await expect(alert).toContainText('art. 21/a/9');

  // The form is still offered — this is a screen for fixing the problem, not only reporting it.
  await expect(
    page.getByTestId('license-certificate-paper-choose'),
  ).toBeVisible();
});

test('the licence is a SERIES: earlier terms stay visible, with the current one marked', async ({
  page,
}) => {
  // The claim the old implementation could not satisfy. Renewal was an updateMany over one row, so
  // the previous term was erased and the office could not show a regulator what it once held.
  const previous = {
    ...LICENSE,
    id: 'b1f0c0de-0000-4000-8000-000000000000',
    licenseNumber: 'CBJ-2023-OLD',
    expiresAt: '2025-12-31T00:00:00.000Z',
    // NO `status` — the column is gone, and A TERM HAS NO STATUS OF ITS OWN. `pickCurrentTerm`
    // decides which term governs by LATEST EXPIRY, so a superseded term needs no flag to stop
    // governing, and the office's STANDING is one answer about the office rather than a column per
    // row.
    isCurrentlyLapsed: true,
  };
  await mockAuth(page, ['COMPLIANCE_OFFICER']);
  await mockRegulatoryCompliance(page, {
    licenseSeries: {
      current: LICENSE,
      terms: [LICENSE, previous],
      standing: STANDING_ACTIVE,
      renewalNotice: NOTICE_NONE,
    },
  });
  await page.goto('/regulatory-compliance');

  // Scoped by test id, not by position: this screen renders three tables and `.last()`
  // silently followed the compliance calendar.
  const terms = page.getByTestId('licence-terms');
  await expect(terms.getByText('CBJ-2023-OLD')).toBeVisible();
  // Which term is in force has to be legible, not inferred from row order.
  await expect(terms.getByText(/CBJ-2026-001 \(Current term\)/)).toBeVisible();
});

test('an expiry that is not a 31 December WARNS and does not block (art. 10/b)', async ({
  page,
}) => {
  /*
   * Module 0 item (d). The requirement is precise about this: the date is entered as printed on the
   * certificate, the certificate is the authority, and the system asks a human to verify rather
   * than refusing. So the assertion is a PAIR — the warning is present AND the term is still
   * treated as usable.
   */
  await mockAuth(page, ['COMPLIANCE_OFFICER']);
  await mockRegulatoryCompliance(page);
  await page.goto('/regulatory-compliance');

  const warning = page.locator('[data-expiry-not-end-of-year]');
  await expect(warning).toContainText('not a 31 December');
  await expect(warning).toContainText('art. 10/b');
  // Not refused: the entry stands and the licence still reads active.
  await expect(warning).toContainText('was not refused');
  await expect(page.locator('main')).toContainText('CBJ-2026-001');
});

test('an expiry that is not the three-year term WARNS, and names the part-year rule (art. 10/b)', async ({
  page,
}) => {
  /*
   * Correction 0.3. Module 0 item (d) surfaced the expected expiry and deliberately warned about
   * NOTHING, on the stated ground that "three calendar years" was ambiguous for a term issued
   * mid-year. Art. 10/b answers it in its own sentence — part of a calendar year counts as a year —
   * so the ambiguity was never there and the screen now says when the dates disagree.
   *
   * Same pair as the sibling above: the warning appears AND nothing is refused.
   */
  await mockAuth(page, ['COMPLIANCE_OFFICER']);
  await mockRegulatoryCompliance(page);
  await page.goto('/regulatory-compliance');

  const warning = page.locator('[data-expiry-not-three-year-term]');
  await expect(warning).toContainText('art. 10/b');
  // The RULE, not just the article number — an officer reading "does not match art. 10/b" with no
  // explanation cannot tell whether the entry or the regulation is being described.
  await expect(warning).toContainText('part of a calendar year counts as a year');
  await expect(warning).toContainText('was not refused');
  await expect(page.locator('main')).toContainText('CBJ-2026-001');
});

test('NO three-year warning when the issue date was never recorded — a blank field is not a discrepancy', async ({
  page,
}) => {
  /*
   * THE THREE-STATE HALF, and the one that would rot silently. `expiryMatchesThreeYearTerm` is
   * null when no issue date is on record, and collapsing that into `false` would accuse every
   * office that left the field blank of disagreeing with the regulation.
   *
   * The absence is anchored on a positive read from the SAME render — without it an unhydrated
   * page satisfies the absence and the test passes proving nothing.
   */
  await mockAuth(page, ['COMPLIANCE_OFFICER']);
  await mockRegulatoryCompliance(page, {
    licenseSeries: {
      standing: STANDING_ACTIVE,
      renewalNotice: NOTICE_NONE,
      current: {
        ...LICENSE,
        issuedAt: null,
        expectedExpiryForThreeYearTerm: null,
        expiryMatchesThreeYearTerm: null,
      },
      terms: [LICENSE],
    },
  });
  await page.goto('/regulatory-compliance');

  // Anchor: the page rendered and the term is on it.
  await expect(page.locator('main')).toContainText('CBJ-2026-001');
  await expect(page.locator('[data-expiry-not-three-year-term]')).toHaveCount(0);
});

test('an expired term with a timely application says it is still valid, and does NOT cite art. 11', async ({
  page,
}) => {
  // Without this the screen would show an expiry in the past beside a licence the system is
  // content with, and explain neither.
  await mockAuth(page, ['COMPLIANCE_OFFICER']);
  const extended = {
    ...LICENSE,
    expiresAt: '2026-12-31T00:00:00.000Z',
    expiryIsEndOfCalendarYear: true,
    renewalRequestedAt: '2026-11-16T00:00:00.000Z',
    renewalFiledOnTime: true,
    validPendingRenewalDecision: true,
    isCurrentlyLapsed: false,
  };
  await mockRegulatoryCompliance(page, {
    licenseSeries: {
      current: extended,
      terms: [extended],
      // RENEWAL_PENDING — and `mayPractise` is TRUE, which is the whole reason that state exists
      // separately from EXPIRED: both are past the printed expiry and only one may trade.
      standing: {
        status: 'RENEWAL_PENDING',
        mayPractise: true,
        standingActDecisionRef: null,
        deemedCancelledUnderArticle14C: false,
        /*
         * 🔴 OWNER DECISION 159 RULING 1-ب ADDED THIS, AND THE FIXTURE WAS WRONG WITHOUT IT.
         *
         * This test's whole subject is a sentence that says the licence is treated as still
         * valid. Her ruling is that it renders only once the DECLARATION is on record — so the
         * state that makes the sentence true is `UNDER_STUDY`, and a fixture carrying no
         * `renewalUnderStudy` at all describes an office the screen is now silent for. It was
         * written before decision 128 existed; what it asserts is unchanged.
         */
        renewalUnderStudy: {
          state: 'UNDER_STUDY',
          declaredByName: 'مراد سالم الخطيب',
          declaredAt: '2026-12-20T00:00:00.000Z',
        },
      },
      // AND THE SERIES IS STILL RUNNING even though the application is filed, which is the
      // brief's own instruction: a filing is not a decision, so `renewalFiled` is reported BESIDE
      // the stage rather than suppressing it.
      renewalNotice: {
        stage: 'CONTINUING',
        daysToExpiry: 5,
        expiresAt: '2026-12-31T00:00:00.000Z',
        applicationDueBy: '2026-11-16T00:00:00.000Z',
        renewalFiled: true,
      },
    },
  });
  await page.goto('/regulatory-compliance');

  const notice = page.locator('[data-valid-pending-renewal-decision]');
  // The rule still holds and the notice still explains it.
  await expect(notice).toContainText('treated as still valid');
  await expect(notice).toContainText('filed on time');
  // AND IT NO LONGER CLAIMS A LEGAL AUTHORITY IT DOES NOT HAVE. This is the half that would
  // rot silently: the behaviour is unchanged, so only an assertion on the ABSENCE of the
  // citation can catch somebody putting it back.
  await expect(notice).not.toContainText('art. 11');
  await expect(notice).not.toContainText('by operation of law');
  await expect(notice).toContainText('no provision of Instructions No. 9 of 2026');
  // And the two warnings are distinct states, not one: a 31-December expiry raises no art. 10/b
  // warning even while this one is showing.
  await expect(page.locator('[data-expiry-not-end-of-year]')).toHaveCount(0);
});

test('an application filed AFTER the deadline is called out while there is still time', async ({
  page,
}) => {
  await mockAuth(page, ['COMPLIANCE_OFFICER']);
  const late = {
    ...LICENSE,
    expiresAt: '2026-12-31T00:00:00.000Z',
    expiryIsEndOfCalendarYear: true,
    renewalRequestedAt: '2026-12-20T00:00:00.000Z',
    renewalFiledOnTime: false,
    validPendingRenewalDecision: false,
  };
  await mockRegulatoryCompliance(page, {
    licenseSeries: {
      current: late,
      terms: [late],
      standing: STANDING_ACTIVE,
      // The series IS running here — this term expires inside 30 days — and the filing is on
      // record but LATE, which is the thing the test is about. The notice carries the filing as a
      // fact; `[data-renewal-filed-late]` is the separate art. 11 consequence.
      renewalNotice: {
        stage: 'CONTINUING',
        daysToExpiry: 20,
        expiresAt: late.expiresAt,
        applicationDueBy: '2026-11-16T00:00:00.000Z',
        renewalFiled: true,
      },
    },
  });
  await page.goto('/regulatory-compliance');

  const notice = page.locator('[data-renewal-filed-late]');
  await expect(notice).toContainText('after the deadline');
  // The consequence, not just the fact: the extension will not apply.
  await expect(notice).toContainText('will not remain valid');
});

test('the licence scope shows derived TYPES and its branches', async ({
  page,
}) => {
  // Module 0 item (e). The type is never sent or stored — it is the category of the branch — so
  // what the screen shows is the derivation's output.
  await mockAuth(page, ['COMPLIANCE_OFFICER']);
  await mockRegulatoryCompliance(page);
  await page.goto('/regulatory-compliance');
  await openPanel(page, 'scope');

  await expect(page.locator('[data-licence-types]')).toContainText('General');
  // The count beside the type, because art. 4/a's requirement is driven by it.
  await expect(page.locator('[data-licence-types]')).toContainText('(1)');
  await expect(page.locator('[data-licence-branches]')).toContainText(
    'Motor comprehensive',
  );
  // OWNER DECISION 156 ruling 1 — the capital cells go through `formatMoney`, the one money
  // format message 49 settled. This asserted the RAW decimal `5000.000`, which cannot survive
  // the currency prefix or the grouping comma.
  await expect(page.locator('[data-required-capital]')).toContainText(
    'JOD 5,000.000',
  );
});

test('capital has THREE states, and unrecorded is not the same as too low', async ({
  page,
}) => {
  /*
   * The distinction the config insists on, asserted on screen: "nobody has typed a capital figure"
   * is a missing fact about the office, while "the figure is below the requirement" is a finding
   * about its capital. A screen that conflated them would tell an office it is undercapitalised
   * when nobody has entered anything.
   */
  await mockAuth(page, ['COMPLIANCE_OFFICER']);
  await mockRegulatoryCompliance(page);
  await page.goto('/regulatory-compliance');
  await openPanel(page, 'scope');
  await expect(page.locator('[data-capital-unrecorded]')).toContainText(
    'No paid-up capital is recorded',
  );
  // And it says it blocks nothing — a warning that reads like a refusal gets escalated.
  await expect(page.locator('[data-capital-unrecorded]')).toContainText(
    'blocks nothing',
  );
  await expect(page.locator('[data-capital-shortfall]')).toHaveCount(0);
  await expect(page.locator('[data-capital-ok]')).toHaveCount(0);

  // Recorded and SHORT -> a different warning.
  await mockRegulatoryCompliance(page, {
    scope: {
      ...SCOPE,
      capital: {
        requiredCapital: '5000.000',
        paidUpCapital: '3000.000',
        shortfall: '2000.000',
        meetsRequirement: false,
        capitalIsUnrecorded: false,
      },
    },
  });
  await page.reload();
  /* ⚠️ A RELOAD RESETS THE TAB to the one that opens by default — the tab is
     client state and not a URL, which is the decision this screen's own header
     records. ⟶ So the panel is re-opened, exactly as a reader would. */
  await openPanel(page, 'scope');
  await expect(page.locator('[data-capital-shortfall]')).toContainText(
    'below what art. 4/a requires',
  );
  await expect(page.locator('[data-capital-unrecorded]')).toHaveCount(0);

  // Recorded and SUFFICIENT -> no warning at all.
  await mockRegulatoryCompliance(page, {
    scope: {
      ...SCOPE,
      capital: {
        requiredCapital: '5000.000',
        paidUpCapital: '5000.000',
        shortfall: '0.000',
        meetsRequirement: true,
        capitalIsUnrecorded: false,
      },
    },
  });
  await page.reload();
  /* ⚠️ A RELOAD RESETS THE TAB to the one that opens by default — the tab is
     client state and not a URL, which is the decision this screen's own header
     records. ⟶ So the panel is re-opened, exactly as a reader would. */
  await openPanel(page, 'scope');
  await expect(page.locator('[data-capital-ok]')).toBeVisible();
  await expect(page.locator('[data-capital-shortfall]')).toHaveCount(0);
  await expect(page.locator('[data-capital-unrecorded]')).toHaveCount(0);
});

test('a sole establishment is told the one-type limit BEFORE it hits the refusal', async ({
  page,
}) => {
  // Art. 3/a. The api refuses a second type with a 422, but a screen that only surfaces the
  // refusal teaches the limit by failure. This says it while the form is still empty.
  await mockAuth(page, ['COMPLIANCE_OFFICER']);
  await mockRegulatoryCompliance(page, {
    scope: { ...SCOPE, brokerKind: 'NATURAL_PERSON' },
  });
  await page.goto('/regulatory-compliance');
  await openPanel(page, 'scope');

  const note = page.locator('[data-sole-establishment]');
  await expect(note).toContainText('sole establishment');
  await expect(note).toContainText('art. 3/a');

  // And it is absent for a corporate broker, which may hold both.
  await mockRegulatoryCompliance(page);
  await page.reload();
  await expect(page.locator('[data-sole-establishment]')).toHaveCount(0);
});

test('the one-type refusal DECLARES ITS BASIS — that the rule is applied however the office brokes', async ({
  page,
}) => {
  /*
   * REGISTER ENTRY 20, DECLARED RATHER THAN RESOLVED (owner's instruction, 2026-10-16).
   *
   * Art. 3/a's refusal is keyed on `brokerKind === 'NATURAL_PERSON'` and reads nothing about
   * `brokerageKind`, so it fires on a reinsurance broker exactly as on a direct one — while whether
   * Instructions No. 9 of 2026 govern a reinsurance broker at all is unresolved, and that column's
   * own comment once claimed these guards "must not fire" for one. Entry 20 stays open; what this
   * asserts is that the refusal is no longer SILENT about the basis on which it is being applied.
   *
   * THE THREE CLAUSES ARE ASSERTED SEPARATELY because each is a different promise, and a single
   * `toContainText` of the whole sentence would pass against a reword that dropped any one of them:
   * that it applies to EVERY office, WHY (no separate text for reinsurance brokerage), and that the
   * question is NOT SETTLED here. The last is the one a well-meaning edit would delete as hedging.
   */
  await mockAuth(page, ['COMPLIANCE_OFFICER']);
  await mockRegulatoryCompliance(page, {
    scope: { ...SCOPE, brokerKind: 'NATURAL_PERSON' },
  });
  await page.goto('/regulatory-compliance');
  await openPanel(page, 'scope');

  const basis = page.locator('[data-one-type-basis]');
  await expect(basis).toBeVisible();
  await expect(basis).toContainText('every brokerage office');
  await expect(basis).toContainText('reinsurance brokerage');
  await expect(basis).toContainText('not settled here');

  /*
   * IT IS NOT A SECOND REFUSAL, and that is a visibility property rather than a wording one: the
   * sole-establishment note states the limit and this states the basis of it, so both must be on the
   * page together. A basis rendered where the limit is not would explain a rule nobody was told about.
   */
  await expect(page.locator('[data-sole-establishment]')).toBeVisible();

  // Absent for a corporate broker, because the refusal cannot fire there and a basis with no refusal
  // behind it is an unexplained paragraph about reinsurance on an unrelated office's screen.
  await mockRegulatoryCompliance(page);
  await page.reload();
  /* ⚠️ A RELOAD RESETS THE TAB to the one that opens by default — the tab is
     client state and not a URL, which is the decision this screen's own header
     records. ⟶ So the panel is re-opened, exactly as a reader would. */
  await openPanel(page, 'scope');
  // ANCHORED: the licence types are read from the same response, so this proves the scope section
  // rendered before the two absences below are read as absences rather than as an unmounted page.
  await expect(page.locator('[data-licence-types]')).toBeVisible();
  await expect(page.locator('[data-sole-establishment]')).toHaveCount(0);
  await expect(page.locator('[data-one-type-basis]')).toHaveCount(0);
});

test('the minimum-staff requirement is stated BEFORE the refusal, with both numbers', async ({
  page,
}) => {
  /*
   * Module 0 item (f). The refusal only fires on the branch that would add a SECOND insurance type,
   * so a screen that waited for it would teach the rule by failure — and the one-type shortfall
   * would never be mentioned at all, because it is reported rather than refused.
   */
  await mockAuth(page, ['COMPLIANCE_OFFICER']);
  await mockRegulatoryCompliance(page);
  await page.goto('/regulatory-compliance');
  await openPanel(page, 'scope');

  // Both numbers, because a warning that states only the requirement cannot be acted on.
  await expect(page.locator('[data-staffing]')).toContainText('1');
  await expect(page.locator('[data-staffing]')).toContainText('0');
  await expect(page.locator('[data-staffing-short]')).toContainText(
    'one approved person for one insurance type, two for both',
  );
  // It names WHERE the fact is recorded — a warning that does not is a dead end.
  await expect(page.locator('[data-staffing-short]')).toContainText(
    'employee record',
  );
  await expect(page.locator('[data-staffing-ok]')).toHaveCount(0);
});

test('a staffed office is told so, and gets no warning', async ({ page }) => {
  await mockAuth(page, ['COMPLIANCE_OFFICER']);
  await mockRegulatoryCompliance(page, {
    scope: {
      ...SCOPE,
      staffing: {
        requiredApprovedStaff: 2,
        currentApprovedStaff: 2,
        meetsRequirement: true,
      },
    },
  });
  await page.goto('/regulatory-compliance');
  await openPanel(page, 'scope');

  await expect(page.locator('[data-staffing-ok]')).toContainText(
    'meets the minimum approved staff',
  );
  await expect(page.locator('[data-staffing-short]')).toHaveCount(0);
});

/*
 * MODULE 0-ب, THE LICENCE — the screen shows the DERIVED standing and the renewal series.
 *
 * Both are hand-copied over HTTP, so a dropped field is invisible to `tsc` and to every unit test;
 * these two tests plus the api e2e's response-body assertion are the only layers that can see it.
 */

test('the licence panel shows the DERIVED six-state standing, and names the CBJ decision behind it', async ({
  page,
}) => {
  await mockAuth(page, ['COMPLIANCE_OFFICER']);
  await mockRegulatoryCompliance(page, {
    licenseSeries: {
      current: LICENSE,
      terms: [LICENSE],
      // A recorded CBJ suspension against an otherwise perfectly current term — the case that used
      // to be invisible, because the derivation knew about it and the gate never asked.
      standing: {
        status: 'SUSPENDED',
        mayPractise: false,
        standingActDecisionRef: 'CBJ/2026/77',
        deemedCancelledUnderArticle14C: false,
      },
      renewalNotice: NOTICE_NONE,
    },
  });
  await page.goto('/regulatory-compliance');

  const standing = page.getByTestId('rc-standing');
  await expect(standing).toContainText('Suspended');
  // CITABLE — the whole difference from the two-value flag this replaced, whose suspension carried
  // no reference at all and which the derivation's own comment called "the finding".
  await expect(standing).toContainText('CBJ/2026/77');

  // AND THE BLOCK NAMES WHAT IS AND IS NOT AFFECTED. The second half is not decoration: an office
  // told only that it is blocked has no way to know whether it may still collect a premium, and an
  // over-wide reading of the block is a worse defect than the block missing.
  const block = page.locator('[data-standing-may-not-practise]');
  await expect(block).toContainText('may not place new business');
  await expect(block).toContainText('Collection');
  await expect(block).toContainText('claims');

  // The standing is DERIVED, and the screen says so rather than letting a reader take it for a
  // stored field somebody can correct.
  await expect(page.locator('main')).toContainText('not stored as a field');
});

test('the renewal notice fires 45 days out, and a FILED application does not quieten it', async ({
  page,
}) => {
  await mockAuth(page, ['COMPLIANCE_OFFICER']);
  await mockRegulatoryCompliance(page, {
    licenseSeries: {
      current: { ...LICENSE, renewalRequestedAt: '2026-11-16T00:00:00.000Z' },
      terms: [LICENSE],
      standing: STANDING_ACTIVE,
      renewalNotice: {
        stage: 'FIRST',
        daysToExpiry: 45,
        expiresAt: '2027-01-01T00:00:00.000Z',
        applicationDueBy: '2026-11-17T00:00:00.000Z',
        // FILED. The brief forbids this suppressing the series, and the direction of the error is
        // the reason: a filing is not a decision, so the office that applied on time and heard
        // nothing is the one that most needs to keep being told.
        renewalFiled: true,
      },
    },
  });
  await page.goto('/regulatory-compliance');
  await openPanel(page, 'calendar');

  const notice = page.locator('[data-renewal-notice]');
  await expect(notice).toBeVisible();
  await expect(notice).toContainText('45 days');
  await expect(notice).toContainText('art. 11');
  // The filing is reported BESIDE the stage, saying plainly that it does not lift the block.
  await expect(page.locator('[data-renewal-notice-filing]')).toContainText(
    'does NOT lift the block',
  );
  // AND THE 30-DAY POINT DECLARES THAT IT RESTS ON NO PROVISION. A number shown beside a citation
  // it does not have is this product telling a broker the law says something it does not.
  await expect(notice).toContainText('rests on no provision');
});

test('the renewal notice is SILENT while the expiry is far off', async ({
  page,
}) => {
  // NONE renders nothing at all, deliberately: a panel that says "nothing due" every day is one a
  // reader learns to skip, and this one has to be believed on the day it changes.
  await mockAuth(page, ['COMPLIANCE_OFFICER']);
  await mockRegulatoryCompliance(page, { licenseSeries: LICENSE_SERIES });
  await page.goto('/regulatory-compliance');

  // Anchored on something positive from the SAME render, or an unhydrated page satisfies the
  // absence and the test passes proving nothing.
  await expect(page.getByTestId('rc-standing')).toContainText('Current');
  await expect(page.locator('[data-renewal-notice]')).toHaveCount(0);
});


/* ─────────────────────────────────────────────────────────────────────────────────────────────
 * 🔴 OWNER DECISION 128 §٧ CRITERION 8 — «الشاشة لا تعرض «ساري» لمكتب في هذه الحالة».
 *
 * `renewal-under-study.criteria.spec.ts` proves the DERIVATION never returns `ACTIVE` for an
 * office past its printed expiry, and names this file as the other half: what a derivation
 * returns and what a screen renders are different claims, and the status word is rendered from a
 * map the derivation knows nothing about.
 *
 * ⚠️ RENDERED IN ARABIC. «ساري» is the word her criterion forbids, and the English screen says
 * «Current» — so an English render would assert the absence of a word that was never going to
 * appear, which is the vacuous shape this repository has paid for before.
 * ───────────────────────────────────────────────────────────────────────────────────────────── */

/** Past the printed expiry with the renewal genuinely under study: all four conditions hold. */
const STANDING_UNDER_STUDY = {
  status: 'RENEWAL_PENDING',
  mayPractise: true,
  standingActDecisionRef: null,
  deemedCancelledUnderArticle14C: false,
  /* 🔴 OWNER DECISION 159 RULING 3 — the two facts the state carries, and only this state
     has them: the name AS STORED on the day, and the instant. */
  renewalUnderStudy: {
    state: 'UNDER_STUDY',
    declaredByName: 'مراد سالم الخطيب',
    declaredAt: '2026-12-20T00:00:00.000Z',
  },
};

/** Everything in order EXCEPT the declaration — decision 136(ب)'s sentence belongs here. */
const STANDING_AWAITING_DECLARATION = {
  status: 'EXPIRED',
  mayPractise: false,
  standingActDecisionRef: null,
  deemedCancelledUnderArticle14C: false,
  renewalUnderStudy: { state: 'AWAITING_DECLARATION' },
};

test('OWNER DECISION 128 criterion 8 — an office under study is «قيدَ التجديد», never «ساري»', async ({
  page,
}) => {
  await mockAuth(page, ['COMPLIANCE_OFFICER'], 'AR');
  await mockRegulatoryCompliance(page, {
    licenseSeries: {
      ...LICENSE_SERIES,
      standing: STANDING_UNDER_STUDY,
    },
  });

  await page.goto('/regulatory-compliance');
  const standing = page.getByTestId('rc-standing');
  // POSITIVE FIRST. Anchored on something from the SAME render, or an unhydrated page satisfies
  // the absence below and the test passes proving nothing.
  await expect(standing).toBeVisible();
  await expect(standing).toContainText('قيدَ التجديد');
  // ⛔ And her forbidden word is not there.
  await expect(standing).not.toContainText('ساري');
});

test('OWNER DECISION 136(ب) — the office awaiting a declaration is told what is missing', async ({
  page,
}) => {
  /*
   * The sentence sends the employee to their own administrator, not to the Central Bank — so it
   * is shown to a reader who CANNOT declare, which is who it is addressed to. §T2 withheld it
   * from the holder of `license-renewal.declare`, and ⚠️ this caller is not one: measured, NO
   * SEEDED ROLE holds that code (decision 151 ruling 6), so a Compliance Officer meets this
   * sentence and never the button.
   */
  await mockAuth(page, ['COMPLIANCE_OFFICER'], 'AR');
  await mockRegulatoryCompliance(page, {
    licenseSeries: {
      ...LICENSE_SERIES,
      standing: STANDING_AWAITING_DECLARATION,
    },
  });

  await page.goto('/regulatory-compliance');
  const note = page.locator('[data-renewal-awaiting-declaration]');
  await expect(note).toBeVisible();
  await expect(note).toContainText('ولم يُسجَّل الإقرار بعد');
  await expect(note).toContainText('راجع مسؤول النظام');
  // ⛔ It does NOT say the licence has expired — that would send them to the regulator.
  await expect(note).not.toContainText('منتهٍ');
  // And criterion 8 holds here too: this office is past its printed expiry.
  await expect(page.getByTestId('rc-standing')).not.toContainText('ساري');
});

/* ─────────────────────────────────────────────────────────────────────────────────────────────
 * 🔴 DECISIONS 159 AND 160 — THE LICENCE SCREEN AFTER THE DECLARATION.
 *
 * The final walk recorded office B's screen after the presenter's live declaration: state
 * «قيدَ التجديد», the block lifted, issuing open — and the renewal notice still saying «وهذا لا
 * يَرفعُ المنعَ». That answers decision 159's own open question, and decision 160 ruling 1 is
 * the answer: a CONDITION, and not one word of hers.
 *
 * ⚠️ RENDERED IN ARABIC on purpose. Both rulings are about Arabic sentences and the English
 * halves are unruled, so an English render would assert the presence and absence of words
 * nobody has ruled on — the vacuous shape this file already records paying for once.
 * ───────────────────────────────────────────────────────────────────────────────────────────── */

/** `UNDER_STUDY` with a running notice: past the expiry, filed, proven and declared. */
const UNDER_STUDY_WITH_NOTICE = {
  ...LICENSE_SERIES,
  current: {
    ...LICENSE,
    expiresAt: '2026-12-31T00:00:00.000Z',
    expiryIsEndOfCalendarYear: true,
    renewalRequestedAt: '2026-11-16T00:00:00.000Z',
    renewalFiledOnTime: true,
    validPendingRenewalDecision: true,
  },
  standing: STANDING_UNDER_STUDY,
  renewalNotice: {
    stage: 'EXPIRED',
    daysToExpiry: -3,
    expiresAt: '2026-12-31T00:00:00.000Z',
    applicationDueBy: '2026-11-16T00:00:00.000Z',
    // FILED — which is what makes `rcNoticeFiled` the sentence at issue.
    renewalFiled: true,
  },
};

test('OWNER DECISION 159 ruling 1-ب — «ما زال ساريًا» names the proof AND the declaration', async ({
  page,
}) => {
  await mockAuth(page, ['COMPLIANCE_OFFICER'], 'AR');
  await mockRegulatoryCompliance(page, { licenseSeries: UNDER_STUDY_WITH_NOTICE });
  await page.goto('/regulatory-compliance');

  const note = page.locator('[data-valid-pending-renewal-decision]');
  await expect(note).toBeVisible();
  await expect(note).toContainText('بإثباته وسُجِّل الإقرار');
  // ⛔ And the pre-159 reason is gone. A presence check alone passes against a sentence
  // carrying both halves.
  await expect(note).not.toContainText('قُدّم في موعده، إلى حين');
});

test('OWNER DECISION 159 ruling 1-ب — and it is SILENT before the declaration', async ({
  page,
}) => {
  /*
   * THE OTHER DIRECTION, and it is the ruling. `validPendingRenewalDecision` is TRUE here — the
   * date-only rule is satisfied — and the office still may not practise, because nobody has
   * declared. Before this ruling the screen said «ما زال ساريًا» while the gate refused all six
   * issuance acts.
   */
  await mockAuth(page, ['COMPLIANCE_OFFICER'], 'AR');
  await mockRegulatoryCompliance(page, {
    licenseSeries: {
      ...UNDER_STUDY_WITH_NOTICE,
      standing: STANDING_AWAITING_DECLARATION,
    },
  });
  await page.goto('/regulatory-compliance');

  // POSITIVE FIRST, from the SAME render — an unhydrated page satisfies any absence.
  await expect(page.locator('[data-renewal-awaiting-declaration]')).toBeVisible();
  await expect(page.locator('[data-valid-pending-renewal-decision]')).toHaveCount(0);
});

test('OWNER DECISION 159 ruling 3 — who declared, and when, under the standing', async ({
  page,
}) => {
  await mockAuth(page, ['COMPLIANCE_OFFICER'], 'AR');
  await mockRegulatoryCompliance(page, { licenseSeries: UNDER_STUDY_WITH_NOTICE });
  await page.goto('/regulatory-compliance');

  const line = page.locator('[data-renewal-declared-by]');
  await expect(line).toBeVisible();
  // The NAME AS STORED on the day of the declaration, not the account's name today.
  await expect(line).toContainText('مراد سالم الخطيب');
  /*
   * Through `formatDate` (decision 156 ruling 1) — ⛔ never the ISO string or a slice of it.
   *
   * ⚠️ A REGEX, BECAUSE THE ARABIC RENDER CARRIES BIDI MARKS. `ar-JO-u-nu-latn` produces
   * «20‏/12‏/2026» — a RIGHT-TO-LEFT MARK (U+200F) before each solidus — so a plain
   * `toContainText('20/12/2026')` fails against a date that is perfectly correct. Measured on
   * this run rather than guessed at.
   */
  await expect(line).toContainText(/20.?\/12.?\/2026/);
  await expect(line).not.toContainText('2026-12-20');
});

test('OWNER DECISION 160 ruling 1 — the filing notice goes once the block is lifted', async ({
  page,
}) => {
  await mockAuth(page, ['COMPLIANCE_OFFICER'], 'AR');
  await mockRegulatoryCompliance(page, { licenseSeries: UNDER_STUDY_WITH_NOTICE });
  await page.goto('/regulatory-compliance');
  await openPanel(page, 'calendar', 'AR');

  // POSITIVE FIRST: the notice panel itself IS on the screen, so the absence below is about
  // one paragraph inside it and not about a panel that failed to render.
  const notice = page.locator('[data-renewal-notice]');
  await expect(notice).toBeVisible();
  // ⛔ AND THE FILING PARAGRAPH IS NOT THERE AT ALL — not replaced by the not-filed sentence,
  // which would be a second false statement: the filing IS on record.
  await expect(page.locator('[data-renewal-notice-filing]')).toHaveCount(0);
  await expect(notice).not.toContainText('لا يَرفعُ المنعَ');
  await expect(notice).not.toContainText('لا يوجدُ طلبُ تجديدٍ');
});

test('OWNER DECISION 160 ruling 1 — and it still says so in every other state', async ({
  page,
}) => {
  /*
   * NON-VACUITY. Without this the implementation could satisfy the test above by never
   * rendering the paragraph, which would delete a sentence of hers rather than condition it —
   * and `rcNoticeFiled` is the sentence an office that applied on time and heard nothing most
   * needs to keep being told.
   */
  await mockAuth(page, ['COMPLIANCE_OFFICER'], 'AR');
  await mockRegulatoryCompliance(page, {
    licenseSeries: {
      ...UNDER_STUDY_WITH_NOTICE,
      standing: STANDING_AWAITING_DECLARATION,
    },
  });
  await page.goto('/regulatory-compliance');
  await openPanel(page, 'calendar', 'AR');

  const filing = page.locator('[data-renewal-notice-filing]');
  await expect(filing).toBeVisible();
  // OWNER DECISION 159 ruling 2-أ — and the declaration is now one of the two things it names.
  await expect(filing).toContainText('هو تسجيلُ الإقرار، أو تدوينُ');
});

/*
 * 🔴 OWNER DECISION 173 ROWS 18-20 — «حالة الإيقاف».
 *
 * ## WHAT THESE TESTS ARE FOR, WHICH IS NOT «DOES THE SENTENCE RENDER»
 *
 * `standing.blockedInsuranceBranches` has been derived since art. 21/b/5's table landed and is
 * read by `LicenseGateService.assertMayPractise`, which REFUSES an act in a blocked branch. On
 * 2 December 2026 it was rendered by NO screen — measured, `blockedInsuranceBranch*` appeared in
 * `apps/web` zero times. So a CBJ decision stopping an office in motor insurance blocked every
 * motor issuance and appeared nowhere a reader could see it.
 *
 * Each test below is one way the fix could still leave a reader uninformed or misinformed.
 */

/** A SANCTION limited to motor, as the api now serves it — named, dated and cited. */
const SUSPENDED_IN_MOTOR = {
  branches: [
    {
      key: 'std:11111111-1111-4111-8111-111111111111',
      nameAr: 'تأمين المركبات الشامل',
      nameEn: 'Motor comprehensive',
      since: '2026-03-01',
      kind: 'SUSPENSION',
      decisionRef: 'CBJ-2026-91',
    },
  ],
};

test('decision 173 row 20 — an office with no suspension is told so in words, not by an empty table', async ({
  page,
}) => {
  await mockAuth(page, ['COMPLIANCE_OFFICER']);
  await mockRegulatoryCompliance(page);

  await page.goto('/regulatory-compliance');
  const block = page.locator('[data-suspension-state]');
  await expect(block).toBeVisible();
  await expect(
    block.getByRole('heading', { name: 'Suspension state' }),
  ).toBeVisible();
  /*
   * HER ROW 20 AS A SENTENCE. The whole point of asserting the text rather than
   * `toHaveCount(0)` on the branch rows: an empty region cannot tell a reader «nothing is
   * stopped» apart from «I could not find out», and on a regulatory screen those are not close.
   */
  await expect(page.locator('[data-suspension-state-none]')).toContainText(
    'No suspension applies to your office.',
  );
  await expect(page.locator('[data-suspension-state-branch]')).toHaveCount(0);
});

test('decision 173 row 19 — a partial suspension names the BRANCH and the date it began', async ({
  page,
}) => {
  await mockAuth(page, ['COMPLIANCE_OFFICER']);
  await mockRegulatoryCompliance(page, {
    licenseSeries: { ...LICENSE_SERIES, suspensionState: SUSPENDED_IN_MOTOR },
  });

  await page.goto('/regulatory-compliance');
  const row = page.locator('[data-suspension-state-branch]');
  await expect(row).toHaveCount(1);
  // The branch by NAME, which is the half the api refuses to serve without.
  await expect(row).toContainText('Motor comprehensive');
  // And the date, through `formatDate` rather than an ISO slice.
  await expect(row).toContainText('2026');
  // ⛔ AND THE «none» SENTENCE IS GONE. Both rendering at once would be a screen saying a branch
  // is stopped and that no suspension applies, which is the contradiction this asserts away.
  await expect(page.locator('[data-suspension-state-none]')).toHaveCount(0);
});

test('⛔ decision 173 row 19 — the internal branch KEY never reaches the screen', async ({
  page,
}) => {
  /*
   * Decision 182's content rule, in as many words: «Never show an internal id or a permission
   * code». `key` is `std:<uuid>` and it is the React key and the join to the gate's own list —
   * the api REFUSES to serve a blocked branch it cannot name rather than falling back to it.
   *
   * ⚠️ ASSERTED ON THE WHOLE PAGE BODY, deliberately: scoping this to the row would pass if a
   * future change printed the key somewhere else on the screen.
   */
  await mockAuth(page, ['COMPLIANCE_OFFICER']);
  await mockRegulatoryCompliance(page, {
    licenseSeries: { ...LICENSE_SERIES, suspensionState: SUSPENDED_IN_MOTOR },
  });

  await page.goto('/regulatory-compliance');
  await expect(page.locator('[data-suspension-state-branch]')).toHaveCount(1);
  await expect(page.locator('body')).not.toContainText('std:');
  await expect(page.locator('body')).not.toContainText(
    '11111111-1111-4111-8111-111111111111',
  );
});

test('⛔ decision 173 — an office that may not practise at all gets no suspension-state block', async ({
  page,
}) => {
  /*
   * `license-standing.config.ts`: an office wholly suspended «is not "suspended in three
   * branches"; it is suspended». The panel above already says it may not practise, and rendering
   * «No suspension applies to your office.» beside that would be two sentences contradicting
   * each other on one screen.
   *
   * ⚠️ The fixture carries an EMPTY branch list beside `mayPractise: false`, which is exactly
   * what the derivation produces in that state — so this test would still pass if the api were
   * right and the screen wrong, and fails only on the screen's own branch.
   */
  await mockAuth(page, ['COMPLIANCE_OFFICER']);
  await mockRegulatoryCompliance(page, {
    licenseSeries: {
      ...LICENSE_SERIES,
      standing: {
        ...STANDING_ACTIVE,
        status: 'SUSPENDED',
        mayPractise: false,
        standingActDecisionRef: 'CBJ-2026-12',
      },
      suspensionState: { branches: [] },
    },
  });

  await page.goto('/regulatory-compliance');
  // Non-vacuity FIRST: the page really did load and really is reporting the office-wide stop.
  await expect(
    page.locator('[data-standing-may-not-practise]'),
  ).toBeVisible();
  await expect(page.locator('[data-suspension-state]')).toHaveCount(0);
});

test('⚠️ decision 173 — a response with no suspensionState field degrades to her row 20, not a blank page', async ({
  page,
}) => {
  /*
   * MESSAGE 66 §69's LESSON, asserted rather than trusted. An older `GET /broker-license` body
   * leaves the field `undefined`; a `=== null` check does not catch that, the next line reads
   * `.branches` off nothing and THROWS — and a throw here unmounts the entire tree including the
   * navbar and the rail. That failure cost 43 Playwright failures across ten spec files named
   * after the shell, none of which looked like its cause.
   *
   * ⟶ So the SHELL is what this test asserts on, because the shell is what breaks.
   */
  const { suspensionState: _omitted, ...withoutTheField } = LICENSE_SERIES;
  await mockAuth(page, ['COMPLIANCE_OFFICER']);
  await mockRegulatoryCompliance(page, { licenseSeries: withoutTheField });

  await page.goto('/regulatory-compliance');
  /*
   * The shell survived — and the landmark is NAMED, which this spec's own run insisted on.
   * `getByRole('navigation')` resolved to TWO elements: the rail (`AppNav`) and the top bar
   * (`AppNavbar`, whose own comment says «This is a SECOND <nav> landmark, so it carries its own
   * accessible name»). ⟶ The house form across five other specs is `{ name: 'Primary' }`.
   */
  await expect(
    page.getByRole('navigation', { name: 'Primary' }),
  ).toBeVisible();
  // And the screen rendered its own heading plus her row 20.
  await expect(
    page.getByRole('heading', { name: 'Regulatory compliance' }),
  ).toBeVisible();
  await expect(page.locator('[data-suspension-state-none]')).toBeVisible();
});

/* ─────────────────────────────────────────────────────────────────────────────────────────────
 * 🔴 CLOSURE B ITEM 26 (decision 191, decision 159) — the two barred states that had no sentence.
 *
 * `license-standing.config.ts` says what is left past the printed expiry: «NOT_FILED_ON_TIME,
 * NO_PROOF, ENDED_BY_ACT — is an office that genuinely may not practise, and the state is what
 * lets a screen say WHICH». Only `AWAITING_DECLARATION` had a sentence, so for these two the
 * screen reported the office barred and said nothing about what to do.
 * ───────────────────────────────────────────────────────────────────────────────────────────── */

/** Filed on time, no certificate attached — the office owes a document. */
const STANDING_NO_PROOF = {
  status: 'EXPIRED',
  mayPractise: false,
  standingActDecisionRef: null,
  deemedCancelledUnderArticle14C: false,
  renewalUnderStudy: { state: 'NO_PROOF' },
};

/** Ended by a regulatory act — nothing in this product lifts it. */
const STANDING_ENDED_BY_ACT = {
  status: 'EXPIRED',
  mayPractise: false,
  standingActDecisionRef: null,
  deemedCancelledUnderArticle14C: false,
  renewalUnderStudy: { state: 'ENDED_BY_ACT', kind: 'RENEWAL_REFUSAL' },
};

test('item 26 — «بلا إثبات» tells the employee which document is missing', async ({
  page,
}) => {
  await mockAuth(page, ['COMPLIANCE_OFFICER'], 'AR');
  await mockRegulatoryCompliance(page, {
    licenseSeries: { ...LICENSE_SERIES, standing: STANDING_NO_PROOF },
  });

  await page.goto('/regulatory-compliance');
  // POSITIVE FIRST, from the same render, or the absences below pass against an unhydrated page.
  await expect(page.getByTestId('rc-standing')).toBeVisible();

  const line = page.locator('[data-renewal-no-proof]');
  await expect(line).toBeVisible();
  await expect(line).toContainText('شهادة الترخيص الجديدة');
  // ⛔ And the OTHER state's sentence is not also on screen — one state, one sentence.
  await expect(page.locator('[data-renewal-ended-by-act]')).toHaveCount(0);
  await expect(
    page.locator('[data-renewal-awaiting-declaration]'),
  ).toHaveCount(0);
});

test('item 26 — «انتهت بفعل» says no screen here lifts it, and does not name the act kind twice', async ({
  page,
}) => {
  await mockAuth(page, ['COMPLIANCE_OFFICER'], 'AR');
  await mockRegulatoryCompliance(page, {
    licenseSeries: { ...LICENSE_SERIES, standing: STANDING_ENDED_BY_ACT },
  });

  await page.goto('/regulatory-compliance');
  await expect(page.getByTestId('rc-standing')).toBeVisible();

  const line = page.locator('[data-renewal-ended-by-act]');
  await expect(line).toBeVisible();
  await expect(line).toContainText('الجهة الرقابية');
  await expect(page.locator('[data-renewal-no-proof]')).toHaveCount(0);

  /*
   * ⛔ ONE SENTENCE FOR BOTH `kind`s, asserted: the state carries RENEWAL_REFUSAL here and the
   * sentence must not repeat it. What the reader must DO is identical either way, and the kind is
   * already named in its own column — saying it twice is decision 153 ruling 1's defect.
   */
  await expect(line).not.toContainText('رفض التجديد');
});

/*
 * OWNER DECISION 241/5 — a paper uploaded and not yet saved reminds the employee. This is the form
 * that stands in the page itself (no side panel), so the two ways out of a page are proved here: a
 * link of the app, and the browser's «back».
 */
test.describe('a paper chosen in the licence form and not saved yet', () => {
  const form = (page: Page) =>
    page.locator('form:has([data-testid="license-certificate-paper"])');

  async function withPaper(page: Page) {
    await mockAuth(page, ['COMPLIANCE_OFFICER']);
    await mockRegulatoryCompliance(page);
    const calls = await mockPapers(page);
    // Two addresses of this same screen, so «back» has somewhere inside the app to go.
    await page.goto('/regulatory-compliance?from=list');
    await expect(page.getByTestId('license-certificate-paper-choose')).toBeVisible();
    await page.goto('/regulatory-compliance');
    const save = form(page).locator('button[type="submit"]');
    await expect(save).not.toHaveText('Save with the paper');
    await choosePaper(page, 'license-certificate-paper', 'cbj-licence.pdf');
    await expect(page.getByTestId('license-certificate-paper-name')).toHaveText(
      'cbj-licence.pdf',
    );
    return { calls, save };
  }

  test('the box says so beside the file, and the button says it saves with the paper', async ({
    page,
  }) => {
    const { calls, save } = await withPaper(page);
    await expect(form(page).locator('[data-paper-unsaved]')).toHaveText(
      'Not saved yet',
    );
    await expect(save).toHaveText('Save with the paper');
    expect(calls.origins).toEqual([
      { formPath: '/regulatory-compliance', boxName: 'certificatePaperId' },
    ]);
  });

  test('at 390 the button stays in sight while the form is read from its top', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const { save } = await withPaper(page);
    // A window shorter than the form, so that only a button that follows the reader is in sight.
    const height = await form(page).evaluate((el) =>
      Math.round(el.getBoundingClientRect().height),
    );
    expect(height, 'a form this short proves nothing').toBeGreaterThan(300);
    await page.setViewportSize({ width: 390, height: height - 120 });
    await form(page).evaluate((el) => el.scrollIntoView({ block: 'start' }));
    await expect(save).toBeInViewport({ ratio: 1 });
    const box = await save.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(390);
  });

  test('a link of the app asks first: staying keeps the page and the paper', async ({
    page,
  }) => {
    const { calls } = await withPaper(page);
    await page.locator('[data-app-rail] a.ws-nav-item[href="/"]').click();
    const question = page.getByTestId('unsaved-paper-leave');
    await expect(question).toBeVisible();
    await question.getByRole('button', { name: 'Stay in the form' }).click();
    await expect(question).toHaveCount(0);
    await expect(page).toHaveURL(/\/regulatory-compliance$/);
    await expect(page.getByTestId('license-certificate-paper-name')).toHaveText(
      'cbj-licence.pdf',
    );
    expect(calls.removed).toEqual([]);
  });

  test('a link of the app asks first: «leave and delete» removes the paper and follows the link', async ({
    page,
  }) => {
    const { calls } = await withPaper(page);
    await page.locator('[data-app-rail] a.ws-nav-item[href="/"]').click();
    await page
      .getByTestId('unsaved-paper-leave')
      .getByRole('button', { name: 'Leave and delete the paper' })
      .click();
    await expect(page).toHaveURL(/localhost:\d+\/$/);
    expect(calls.removed).toEqual([STORED_PAPER_ID]);
  });

  test('the browser’s «back» asks too, and leaves only when told to', async ({
    page,
  }) => {
    const { calls } = await withPaper(page);
    // The guard's own entry goes on the history after the paper is drawn.
    await page.waitForFunction(
      () => Boolean((window.history.state as Record<string, unknown> | null)?.unsavedPaperGuard),
    );
    await page.goBack();
    const question = page.getByTestId('unsaved-paper-leave');
    await expect(question).toBeVisible();
    // Still on the form, with the paper in its box.
    await expect(page).toHaveURL(/\/regulatory-compliance$/);
    await question.getByRole('button', { name: 'Stay in the form' }).click();
    await expect(page.getByTestId('license-certificate-paper-name')).toHaveText(
      'cbj-licence.pdf',
    );

    await page.goBack();
    await question
      .getByRole('button', { name: 'Leave and delete the paper' })
      .click();
    await expect(page).toHaveURL(/\/regulatory-compliance\?from=list$/);
    expect(calls.removed).toEqual([STORED_PAPER_ID]);
  });

  test('the bell brings the licence tab forward, with the paper left behind offered in its box', async ({
    page,
  }) => {
    await mockAuth(page, ['COMPLIANCE_OFFICER']);
    await mockRegulatoryCompliance(page);
    const left = {
      id: '7a1f0c0d-0000-4000-8000-0000000000ff',
      fileName: 'cbj-licence.pdf',
      boxName: 'certificatePaperId',
    };
    await mockPapers(page, undefined, [left]);
    await page.route('http://localhost:4000/notifications**', (route) =>
      route.fulfill({
        json: {
          items: [
            {
              kind: 'unsaved_paper_waiting',
              count: 1,
              severity: 'action',
              href: `/regulatory-compliance?unsavedPaper=${left.id}`,
            },
          ],
          total: 1,
        },
      }),
    );
    await page.goto('/regulatory-compliance');
    // The reader stands on another tab of this same screen when the bell is pressed.
    await openPanel(page, 'calendar');
    await expect(page.getByTestId('license-certificate-paper-choose')).toHaveCount(0);
    await page.getByRole('button', { name: /^Notifications/ }).click();
    await page
      .getByRole('button', {
        name: /Papers you uploaded in a form and did not save/,
      })
      .click();
    await expect(page.locator(`[data-paper-offer="${left.id}"]`)).toContainText(
      'cbj-licence.pdf',
    );
    await page.getByTestId('license-certificate-paper-offer-use').click();
    await expect(page.getByTestId('license-certificate-paper-name')).toHaveText(
      'cbj-licence.pdf',
    );
  });

  test('with no paper in the form a link is followed with no question', async ({
    page,
  }) => {
    await mockAuth(page, ['COMPLIANCE_OFFICER']);
    await mockRegulatoryCompliance(page);
    await page.goto('/regulatory-compliance');
    await expect(page.getByTestId('license-certificate-paper-choose')).toBeVisible();
    await page.locator('[data-app-rail] a.ws-nav-item[href="/"]').click();
    await expect(page).toHaveURL(/localhost:\d+\/$/);
    await expect(page.getByTestId('unsaved-paper-leave')).toHaveCount(0);
  });
});
