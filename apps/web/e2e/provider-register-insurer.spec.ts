import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { reveal, revealAndFill, revealAndSelect } from './support/wizard';
import { openDropdown } from './support/pick';
import { choosePaper, mockPapers, STORED_PAPER_ID } from './support/paper';

/**
 * MODULE 0-ب ITEM (e) — the insurance-company registration screen.
 *
 * The api e2e proves the six refusals over real HTTP and that no constraint reaches the wire. What
 * only these tests can prove is what a reader SEES:
 *
 *   * that the thirteen sheet fields which are NOT on this form are STATED rather than missing,
 *   * that the licensed lines say which fact they are — the licence, not what offices have bought,
 *   * that a server refusal arrives in the SERVER'S own words,
 *   * and that a reader without the code gets the shared refusal sentence rather than a form they
 *     cannot submit.
 */

const ME_BASE = {
  id: 'user-1',
  email: 'operator@ibms.local',
  fullName: 'Platform Operator',
  languagePreference: 'EN',
  mfaEnabled: false,
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
};

async function mockAuth(page: Page, permissions: string[]) {
  await page.route('**/auth/refresh', (route) =>
    route.fulfill({ status: 200, json: { accessToken: 'fake-access-token' } }),
  );
  await page.route('**/auth/me', (route) =>
    route.fulfill({
      status: 200,
      json: { ...ME_BASE, roles: ['PLATFORM_OPERATOR'], permissions },
    }),
  );
}

const ROW = (id: string, code: string, en: string, ar: string) => ({
  id,
  code,
  nameEn: en,
  nameAr: ar,
  descriptionAr: null,
});

const REFERENCE = {
  countries: [ROW('c-1', 'JO', 'Jordan', 'الأردن')],
  cities: [ROW('city-1', 'AMMAN', 'Amman', 'عمّان')],
  banks: [ROW('bank-1', 'ARAB_BANK', 'Arab Bank', 'البنك العربي')],
  currencies: [ROW('cur-1', 'JOD', 'Jordanian Dinar', 'دينار أردني')],
  licensingAuthorities: [
    ROW('auth-1', 'CBJ', 'Central Bank of Jordan', 'البنك المركزي الأردني'),
  ],
  ratingAgencies: [ROW('ra-1', 'AM_BEST', 'AM Best', 'إيه إم بست')],
  legalForms: [
    ROW(
      'lf-1',
      'PUBLIC_SHAREHOLDING',
      'Public shareholding company',
      'شركة مساهمة عامة',
    ),
  ],
  businessModels: [ROW('bm-1', 'COMPOSITE', 'Composite', 'مركّبة')],
};

const LINES = [
  {
    id: 'line-1',
    code: 'MOTOR_COMPREHENSIVE',
    nameEn: 'Motor comprehensive',
    nameAr: 'مركبات شامل',
    category: 'GENERAL',
  },
  {
    id: 'line-2',
    code: 'GROUP_LIFE',
    nameEn: 'Group life',
    nameAr: 'حياة جماعي',
    category: 'LIFE',
  },
];

function registeredBody(over: Record<string, unknown> = {}) {
  return {
    id: 'org-ins-1',
    code: 'INS-1',
    legalName: 'Registered Insurance Company',
    legalNameAr: 'شركة التأمين المسجّلة',
    shortName: 'RegIns',
    certificateDocumentId: 'doc-1',
    licensedLineCount: 2,
    licensedCategories: ['GENERAL', 'LIFE'],
    ...over,
  };
}

/** The API ORIGIN is named, never a bare `**\/...`: a pattern that can also match the screen's own
 *  navigation makes Playwright serve the mock as the document, which looks exactly like a page that
 *  failed to mount. */
async function mockReads(page: Page) {
  await page.route('http://localhost:4000/reference-data', (route) =>
    route.fulfill({ status: 200, json: REFERENCE }),
  );
  await page.route('http://localhost:4000/insurance-lines', (route) =>
    route.fulfill({ status: 200, json: LINES }),
  );
}

async function fillValidForm(page: Page) {
  const value: Record<string, string> = {
    code: 'INS-1',
    legalNameAr: 'شركة التأمين المسجّلة',
    legalName: 'Registered Insurance Company',
    shortName: 'RegIns',
    nationalEstablishmentNo: 'INAT-1',
    commercialRegistrationNo: 'ICR-1',
    taxNumber: 'ITAX-1',
    insurerLicenseNumber: 'CBJ-INS-1',
    // BATCH 5 GROUP 7d — the licence EXPIRY is REQUIRED, so without it the browser blocks
    // submission and nothing posts. That is how both of this file's submit tests failed when the
    // field landed: "element(s) not found" on the result panel, which reads like a broken selector
    // and is not one. The issue date is optional and is filled anyway, so the happy path proves
    // both reach the server.
    insurerLicenseExpiresAt: '2099-12-31',
    insurerLicenseIssuedAt: '2024-01-15',
    address: 'Amman',
    phone: '+962790000001',
    email: 'company@example.test',
    quotationEmail: 'quotes@example.test',
    claimsEmail: 'claims@example.test',
    iban: 'JO94CBJO0010000000000131000302',
    subdomain: 'reg-ins',
  };
  for (const [field, v] of Object.entries(value)) {
    /* 🔴 Row 31 made this form a WIZARD; a field on a later step is mounted and hidden. */
    await revealAndFill(page, page.locator(`[data-field="${field}"]`), v);
  }
  /*
   * ⚠️ THE SIX REFERENCE FIELDS ARE SEARCHABLE PICK-LISTS SINCE MESSAGE 70 §6 (decision 195 ruling
   * 5: «every field whose value is known becomes a SEARCHABLE pick-list»), so they are PRESSED
   * rather than `selectOption`-ed — a `PickList` is not a `<select>` and Playwright says so by
   * name: «Element is not a <select> element».
   *
   * ⛔ Nothing about what is submitted changed: the same six ids reach the same request body, which
   * is what the assertions after this helper read.
   */
  for (const [field, id] of [
    ['legalFormId', 'lf-1'],
    ['licensingAuthorityId', 'auth-1'],
    ['businessModelId', 'bm-1'],
    ['countryId', 'c-1'],
    ['cityId', 'city-1'],
    ['bankId', 'bank-1'],
  ] as const) {
    /* ⚠️ REVEALED FIRST, like every other control here: the box of a later step is mounted and not
       visible. Its list exists only once the box is pressed (module 4). */
    const box = page.locator(`[data-field="${field}"]`);
    await reveal(page, box.locator('[data-pick-open]'));
    await (
      await openDropdown(box)
    )
      .locator(`[data-pick-option="${id}"]`)
      .click();
  }
  for (const line of ['MOTOR_COMPREHENSIVE', 'GROUP_LIFE'] as const) {
    const box = page.locator(`[data-line="${line}"]`);
    await reveal(page, box);
    await box.check();
  }
  const paper = page.getByTestId('provider-certificatePaper-choose');
  await reveal(page, paper);
  await mockPapers(page);
  await choosePaper(page, 'provider-certificatePaper', 'cbj-licence.pdf');
  await expect(page.getByTestId('provider-certificatePaper-name')).toHaveText(
    'cbj-licence.pdf',
  );
}

/**
 * Press this form's submit, wherever the wizard is standing.
 *
 * ⚠️ The fields are filled across several steps and the submit renders on the LAST one only, so
 * a direct click waits for a button the reader has not reached.
 */
async function revealSubmit(page: Page, label: string): Promise<void> {
  // With a paper chosen and not saved yet, the same button says «Save with the paper» (owner
  // decision 241/5). It is one button either way, and its own test reads which words it carries.
  const button = page
    .getByRole('button', { name: label })
    .or(page.getByRole('button', { name: 'Save with the paper' }));
  await reveal(page, button);
  await button.click();
}

test.describe('registering an insurance company', () => {
  test.beforeEach(async ({ page }) => {
    await mockAuth(page, ['provider.insurer.register']);
    await mockReads(page);
  });

  test("is sectioned by the dictionary's own groups", async ({ page }) => {
    await page.goto('/provider-register-insurer');
    for (const section of [
      'Basic identity',
      'Licensing and activity',
      'Address and contact',
      'Integration',
      'Banking',
      'Platform data',
    ]) {
      /* 🔴 Row 31 made this form a WIZARD; each group lives on its own step. */
      const group = page.getByRole('group', { name: section, exact: true });
      await reveal(page, group);
      await expect(group).toBeVisible();
    }
  });

  test('STATES what is recorded by the office instead, rather than leaving gaps', async ({
    page,
  }) => {
    /*
     * THIRTEEN of the sheet's 38 fields are not on this form, and the difference between "absent" and
     * "recorded elsewhere, and here is where" is the difference between thirteen apparent shortfalls
     * and the design. Decision 63 made visible on the screen a person actually reads.
     */
    await page.goto('/provider-register-insurer');
    /*
     * VISIBLE, not merely present — and a plant is what showed the difference. Hiding the note left
     * every `toContainText` assertion green, because text content is readable from a hidden element.
     * For a sentence whose entire purpose is to be READ, "it is in the DOM" is not the claim.
     */
    /* 🔴 On its own wizard step since row 31. */
    await reveal(page, page.getByTestId('office-scoped-note'));
    await expect(page.getByTestId('office-scoped-note')).toBeVisible();
    await expect(page.getByTestId('office-scoped-note')).toContainText(
      'recorded by each office',
    );
    await expect(page.getByTestId('office-scoped-note')).toContainText(
      'financial strength rating',
    );
    /* ⚠️ A SECOND REVEAL, because the two notes are on two different steps — revealing one
       HIDES the other, which is what a wizard is. */
    await reveal(page, page.getByTestId('status-derived-note'));
    await expect(page.getByTestId('status-derived-note')).toBeVisible();
    await expect(page.getByTestId('status-derived-note')).toContainText(
      'neither entered nor stored',
    );
  });

  test('says WHICH FACT the licensed lines are — the licence, not what offices bought', async ({
    page,
  }) => {
    // The two-source rule, on the screen. `InsurerDirectory.lines` renders identically and is a
    // different fact; a reader who confuses them would read a company's licence out of market
    // behaviour.
    await page.goto('/provider-register-insurer');
    // VISIBLE, for the reason the test above records.
    /* 🔴 On its own wizard step since row 31. */
    await reveal(page, page.getByTestId('licensed-lines-hint'));
    await expect(page.getByTestId('licensed-lines-hint')).toBeVisible();
    await expect(page.getByTestId('licensed-lines-hint')).toContainText(
      'permits it to underwrite',
    );
    await expect(page.getByTestId('licensed-lines-hint')).toContainText(
      'NOT what offices have recorded buying',
    );
  });

  test('warns that registering creates a tenant, before the first field', async ({
    page,
  }) => {
    await page.goto('/provider-register-insurer');
    await expect(page.getByTestId('tenant-warning')).toContainText(
      'cannot be deleted',
    );
  });

  test('registers, and reports the DERIVED insurance types', async ({
    page,
  }) => {
    let sent: Record<string, unknown> = {};
    await page.route(
      'http://localhost:4000/provider/insurance-companies',
      (route) => {
        sent = route.request().postDataJSON() as Record<string, unknown>;
        return route.fulfill({ status: 201, json: registeredBody() });
      },
    );
    await page.goto('/provider-register-insurer');
    await fillValidForm(page);
    await revealSubmit(page, 'Register company');
    // The file went to the store first; the registration names it, and types no reference.
    await expect
      .poll(() => sent)
      .toMatchObject({ certificatePaperId: STORED_PAPER_ID });
    expect(JSON.stringify(sent)).not.toContain('torageRef');

    await expect(page.getByTestId('registered-company')).toContainText('INS-1');
    await expect(page.getByTestId('licensed-categories')).toContainText(
      'General, Life',
    );
    await expect(page.getByTestId('invite-first-administrator')).toBeVisible();
    // BOTH types, which says something specific: art. 3/a's one-type rule binds a natural-person
    // BROKER, not a company.
    await expect(page.getByTestId('licensed-lines')).toContainText('2');
  });

  test("renders her sentence - and the SERVER'S own reason is lost with it", async ({
    page,
  }) => {
    await page.route(
      'http://localhost:4000/provider/insurance-companies',
      (route) =>
        route.fulfill({
          status: 422,
          json: {
            statusCode: 422,
            message:
              'An API integration needs its endpoint. Enter the endpoint, or choose a different integration method.',
          },
        }),
    );
    await page.goto('/provider-register-insurer');
    await fillValidForm(page);
    await revealAndSelect(
      page,
      page.locator('[data-field="integrationMethod"]'),
      'API',
    );
    await revealSubmit(page, 'Register company');

    /*
     * 🔴 CORRECTED BY OWNER DECISION 172 — THIS ASSERTED THE SERVER'S OWN ENGLISH («needs its endpoint»).
     * True of the code it named; the api has no message i18n, so it reached an Arabic-first screen
     * in English. ⚠️ The loss is real and reported: closing it needs an error CODE on this refusal.
     * ⛔ Both directions — her sentence present, the api's prose ABSENT.
     */
    await expect(page.getByTestId('submit-error')).toContainText(
      'Something went wrong',
    );
    await expect(page.getByTestId('submit-error')).not.toContainText(
      'needs its endpoint',
    );
    // DECISION 90 on the screen too: whatever reaches the reader, it is not a constraint.
    await expect(page.getByTestId('submit-error')).not.toContainText(
      'violates',
    );
  });

  test('a reader without the code gets the shared refusal sentence, not an empty page', async ({
    page,
  }) => {
    await mockAuth(page, ['provider.office.register']);
    await page.goto('/provider-register-insurer');
    await expect(
      page.getByText('provider.insurer.register', { exact: false }),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Register an insurance company' }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Register company' }),
    ).toHaveCount(0);
  });

  test('@a11y has no detectable accessibility violations', async ({ page }) => {
    await page.goto('/provider-register-insurer');
    await expect(
      page.getByRole('group', { name: 'Basic identity', exact: true }),
    ).toBeVisible();
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa'])
      .analyze();
    expect(results.violations).toEqual([]);
  });
});
