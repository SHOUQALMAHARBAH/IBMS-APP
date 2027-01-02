import { expect, test, type Locator, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { anchoredCount } from './support/anchored';
import { reveal, revealAndFill, revealAndSelect } from './support/wizard';
import { choosePaper, mockPapers, STORED_PAPER_ID } from './support/paper';

/**
 * 🔴 THE SUBMIT IS ON THE WIZARD'S LAST STEP — ROW 31.
 *
 * The fields are filled across several steps, so by the time a test presses «Register office» the
 * reader may be standing anywhere. ⚠️ `reveal` walks to whichever step holds it, which is what a
 * reader does: they finish the form and then submit it.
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

/**
 * MODULE 0-ب ITEM (d) — the registration screen.
 *
 * The api e2e proves the four refusals over real HTTP and the grant set on the real database. What
 * only these tests can prove is what a reader SEES:
 *
 *   * that the form is sectioned by the data dictionary's own groups rather than regrouped,
 *   * that the three fields nobody enters are STATED ABSENCES and not missing fields,
 *   * that "no capital recorded" and "capital short" render as different things,
 *   * that the art. 10/b expiry warning appears AFTER a successful registration — the warning and
 *     the success together, which is the whole claim that it does not block,
 *   * and that a server refusal reaches the reader in the SERVER'S own words.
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

/** By explicit CODES: no role name in this fixture can express "platform operator", because
 *  `permissionsForRoles` is built from the twelve seeded OFFICE roles and the provider's role lives
 *  in a different organization. Same reason `provider-offices.spec.ts` does it this way. */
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

/** Shaped from `ReferenceData`, not approximated. */
const REFERENCE = {
  countries: [
    {
      id: 'c-1',
      code: 'JO',
      nameEn: 'Jordan',
      nameAr: 'الأردن',
      descriptionAr:
        'الدولة التي يقع فيها المكتب. لا يترتّب على اختيارها أيُّ فحص.',
    },
  ],
  cities: [
    {
      id: 'city-1',
      code: 'AMMAN',
      nameEn: 'Amman',
      nameAr: 'عمّان',
      descriptionAr:
        'المدينة. لا يترتّب على اختيارها أيُّ فحص، ولا تُطابَق مع الدولة.',
    },
  ],
  banks: [
    {
      id: 'bank-1',
      code: 'ARAB_BANK',
      nameEn: 'Arab Bank',
      nameAr: 'البنك العربي',
      descriptionAr: null,
    },
  ],
  currencies: [
    {
      id: 'cur-1',
      code: 'JOD',
      nameEn: 'Jordanian Dinar',
      nameAr: 'دينار أردني',
      descriptionAr: null,
    },
  ],
  licensingAuthorities: [
    {
      id: 'auth-1',
      code: 'CBJ',
      nameEn: 'Central Bank of Jordan',
      nameAr: 'البنك المركزي الأردني',
      descriptionAr: null,
    },
  ],
  ratingAgencies: [
    {
      id: 'ra-1',
      code: 'AM_BEST',
      nameEn: 'AM Best',
      nameAr: 'إيه إم بست',
      descriptionAr: null,
    },
  ],
  legalForms: [
    {
      id: 'lf-1',
      code: 'SOLE_ESTABLISHMENT',
      nameEn: 'Sole establishment',
      nameAr: 'مؤسسة فردية',
      descriptionAr: 'الشكل الذي تقتضيه م١٠/أ/١/أ للوسيط الطبيعي.',
    },
    /*
     * A SECOND row, and the test below is why it exists: with one option, an implementation
     * rendering `rows[0].descriptionAr` instead of the SELECTED row's passes every assertion. Two
     * rows with different descriptions is the smallest fixture that can tell those apart.
     */
    {
      id: 'lf-2',
      code: 'LLC',
      nameEn: 'Limited liability company',
      nameAr: 'شركة ذات مسؤولية محدودة',
      descriptionAr: 'شكلٌ اعتباري، ولا تقتضيه م١٠/أ/١/أ إلا للوسيط الاعتباري.',
    },
  ],
  businessModels: [
    {
      id: 'bm-1',
      code: 'COMPOSITE',
      nameEn: 'Composite',
      nameAr: 'مركّبة',
      descriptionAr: 'شركة تكتب التأمين العام والحياة معاً.',
    },
  ],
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
    id: 'org-new',
    code: 'OFF-1',
    legalName: 'New Brokerage Office',
    legalNameAr: 'مكتب وساطة جديد',
    administratorRoleId: 'role-new',
    administratorGrantCount: 45,
    licensedTypes: ['GENERAL'],
    registrationPack: { missing: [], complete: true },
    capital: {
      requiredCapital: '5000.000',
      paidUpCapital: null,
      shortfall: null,
      meetsRequirement: false,
      capitalIsUnrecorded: true,
    },
    expiryIsEndOfCalendarYear: true,
    expiryMatchesThreeYearTerm: true,
    ...over,
  };
}

/** The API ORIGIN is named, never `**\/reference-data`: a bare pattern can also match the screen's
 *  own navigation when the path shares a noun, and Playwright then serves the mock as the document —
 *  which looks exactly like a page that failed to mount. */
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
    code: 'OFF-1',
    legalNameAr: 'مكتب وساطة جديد',
    legalName: 'New Brokerage Office',
    nationalEstablishmentNo: 'NAT-1',
    commercialRegistrationNo: 'CR-1',
    taxNumber: 'TAX-1',
    licenseNumber: 'CBJ-L-1',
    licenseIssuedAt: '2026-03-01',
    licenseExpiresAt: '2028-12-31',
    address: 'Amman',
    phone: '+962790000000',
    email: 'office@example.test',
    generalManagerName: 'A Manager',
    complianceOfficerName: 'A Compliance Officer',
    complianceOfficerEmail: 'compliance@example.test',
    piPolicyNumber: 'PI-1',
    piInsurerName: 'An Insurer',
    piCoverageLimit: '250000.000',
    piExpiresAt: '2027-12-31',
    iban: 'JO94CBJO0010000000000131000302',
    subdomain: 'new-office',
  };
  for (const [field, v] of Object.entries(value)) {
    /* 🔴 Row 31 made this form a WIZARD; a field on a later step is mounted and hidden. */
    await revealAndFill(page, page.locator(`[data-field="${field}"]`), v);
  }
  await revealAndSelect(
    page,
    page.locator('[data-field="legalFormId"]'),
    'lf-1',
  );
  await revealAndSelect(
    page,
    page.locator('[data-field="licensingAuthorityId"]'),
    'auth-1',
  );
  await revealAndSelect(page, page.locator('[data-field="countryId"]'), 'c-1');
  await revealAndSelect(page, page.locator('[data-field="cityId"]'), 'city-1');
  await revealAndSelect(page, page.locator('[data-field="bankId"]'), 'bank-1');
  await revealAndSelect(
    page,
    page.locator('[data-field="currencyId"]'),
    'cur-1',
  );
  const line = page.locator('[data-line="MOTOR_COMPREHENSIVE"]');
  await reveal(page, line);
  await line.check();
  const paper = page.getByTestId('provider-certificatePaper-choose');
  await reveal(page, paper);
  await mockPapers(page);
  await choosePaper(page, 'provider-certificatePaper', 'cbj-licence.pdf');
  await expect(page.getByTestId('provider-certificatePaper-name')).toHaveText(
    'cbj-licence.pdf',
  );
}

test.describe('registering a brokerage office', () => {
  test.beforeEach(async ({ page }) => {
    await mockAuth(page, ['provider.office.register']);
    await mockReads(page);
  });

  test("is sectioned by the data dictionary's own groups", async ({ page }) => {
    await page.goto('/provider-register-office');
    // The person filling this in has the sheet or the certificate in front of them. A form that
    // regroups the fields by what is convenient to render makes them hunt.
    for (const section of [
      'Basic identity',
      'Licence',
      'Address and contact',
      'Key people',
      'Regulatory guarantees',
      'Banking',
      'Platform data',
    ]) {
      const group = page.getByRole('group', { name: section, exact: true });
      await reveal(page, group);
      await expect(group).toBeVisible();
    }
  });

  test('explains the value CHOSEN — and the explanation follows the choice', async ({
    page,
  }) => {
    /*
     * THE FORTY-FOUR DESCRIPTIONS THE OWNER WROTE REACHED NO SCREEN UNTIL THIS RENDERED THEM.
     *
     * Measured at module 0-ب's close: the api view sent `descriptionAr`, the web client typed it, and
     * the only occurrences of the field anywhere in `apps/web` were this file's own fixtures and that
     * type declaration. No screen read it. That is the shape the owner refused when she chose
     * description TABLES over i18n keys for the eleven enum members, and it was already true of the
     * forty-four she had just written for the reference tables.
     *
     * Her reason for them existing decides what this test asserts: "a person who believes his choice
     * changes the system's behaviour, and later finds it does not, stops trusting every list after
     * it." So the description must be about the value actually chosen — the third assertion is the
     * load-bearing one, because an implementation rendering `rows[0].descriptionAr` satisfies the
     * first two and is wrong for every option but the first.
     */
    await page.goto('/provider-register-office');
    const legalForm = page.locator('[data-value-description="legalFormId"]');

    // 1. NOTHING before a choice. A description with no selection would be describing a value the
    //    person has not considered, which is the "stops reading descriptions" failure one step early.
    await expect(
      page.locator('[data-field="legalFormId"]'),
      'anchor: the select is on the page, so the absence below is a real absence',
    ).toBeVisible();
    await expect(legalForm).toHaveCount(0);

    /*
     * 2 and 3. EACH NEEDLE IS UNIQUE TO ONE ROW, which took two corrections worth keeping.
     *
     * The first version asserted «م١٠/أ/١/أ» for lf-1 and `not.toContainText` of the same article for
     * lf-2 — but BOTH fixture descriptions cite that article, so the negative could never hold however
     * right the code was. And the second needle was «الوسيط الاعتباري», which does not occur: the
     * rendered text reads «للوسيط», where the preposition assimilates the article, so the bare
     * «الوسيط» is absent from a string that plainly says it. An Arabic assertion has to be checked
     * against the rendered bytes, not composed from the words one expects to be there.
     *
     * So: «الطبيعي» occurs in lf-1's line alone and «اعتباري» in lf-2's alone.
     */
    await revealAndSelect(
      page,
      page.locator('[data-field="legalFormId"]'),
      'lf-1',
    );
    await expect(legalForm).toBeVisible();
    await expect(legalForm).toContainText('الطبيعي');

    // IT FOLLOWS THE SELECTION — the new sentence is there AND the old one is gone rather than
    // merely joined, which is what separates this from an append.
    await page.locator('[data-field="legalFormId"]').selectOption('lf-2');
    await expect(legalForm).toContainText('اعتباري');
    await expect(legalForm).not.toContainText('الطبيعي');

    // 4. A LIST THAT CARRIES NO CONSEQUENCE SAYS SO, and it reaches the screen too — this is the half
    //    the owner reversed her own earlier decision to add, so it is the half most worth pinning.
    await revealAndSelect(
      page,
      page.locator('[data-field="cityId"]'),
      'city-1',
    );
    await expect(
      page.locator('[data-value-description="cityId"]'),
    ).toContainText('لا يترتّب');
  });

  test('an empty form sent from the last step comes back to the first step that holds an empty box', async ({
    page,
  }) => {
    await page.goto('/provider-register-office');
    const submit = page.getByRole('button', { name: 'Register office' });
    await reveal(page, submit);
    const wizard = page.locator('[data-wizard-at]').first();
    await expect(wizard).not.toHaveAttribute('data-wizard-at', '0');
    await submit.click();
    // The certificate, on the second step, is the only box that marks itself.
    await expect(
      page.locator('[data-wizard-step="1"] [aria-invalid="true"]'),
    ).toHaveCount(1);
    await expect(wizard).toHaveAttribute('data-wizard-at', '0');
    await expect(page.locator('[data-field="code"]')).toBeVisible();
  });

  test('STATES the three things nobody enters, rather than omitting them', async ({
    page,
  }) => {
    await page.goto('/provider-register-office');
    // An absent field reads as an oversight; a stated absence reads as a decision — and all three
    // are decisions (71, 67, and "created_by is the server's").
    /* 🔴 Both notes sit on their own steps since row 31 made this form a wizard. */
    const statusNote = page.getByTestId('status-derived-note');
    await reveal(page, statusNote);
    await expect(statusNote).toContainText('neither entered nor stored');
    const branchNote = page.getByText('derived from these branches');
    await reveal(page, branchNote);
    await expect(branchNote).toBeVisible();
  });

  test('warns that registering creates a tenant, before the first field', async ({
    page,
  }) => {
    await page.goto('/provider-register-office');
    await expect(page.getByTestId('tenant-warning')).toContainText(
      'cannot be deleted',
    );
  });

  test('says the bank guarantee is NOT a regulatory requirement', async ({
    page,
  }) => {
    await page.goto('/provider-register-office');
    // The dictionary's correction 1, on the screen rather than only in a migration comment: an
    // operator who sees four guarantee fields will assume the regulation asks for them.
    await expect(page.getByTestId('guarantee-note')).toContainText(
      'does not appear in CBJ Instructions No. 9 of 2026',
    );
    await expect(page.getByTestId('pi-note')).toContainText(
      'mandatory without condition',
    );
  });

  test('registers, and reports the administrator grants and the DERIVED types', async ({
    page,
  }) => {
    let sent: Record<string, unknown> = {};
    await page.route(
      'http://localhost:4000/provider/brokerage-offices',
      (route) => {
        sent = route.request().postDataJSON() as Record<string, unknown>;
        return route.fulfill({ status: 201, json: registeredBody() });
      },
    );
    await page.goto('/provider-register-office');
    await fillValidForm(page);
    await revealSubmit(page, 'Register office');
    // The file went to the store first; the registration names it, and types no reference.
    await expect
      .poll(() => sent)
      .toMatchObject({ certificatePaperId: STORED_PAPER_ID });
    expect(JSON.stringify(sent)).not.toContain('torageRef');

    await expect(page.getByTestId('administrator-grants')).toContainText('45');
    await expect(page.getByTestId('administrator-grants')).toContainText(
      'computed from the permission catalogue',
    );
    await expect(page.getByTestId('licensed-types')).toContainText('General');
    await expect(page.getByTestId('licensed-types')).not.toContainText('GENERAL');
    // What comes next is a button on the page that says it is registered.
    await page.getByTestId('invite-first-administrator').click();
    await expect(page).toHaveURL(/\/provider-offices\?invite=/);
  });

  test('the last step lists what was entered before an office that cannot be deleted is registered', async ({
    page,
  }) => {
    await page.goto('/provider-register-office');
    await fillValidForm(page);
    const submit = page.locator('form button[type="submit"]');
    await reveal(page, submit);
    await expect(submit).toHaveAttribute('data-variant', 'primary');
    const review = page.getByTestId('wizard-review');
    await expect(review).toContainText('Check what you entered before registering');
    await expect(review).toContainText('New Brokerage Office');
  });

  test('🔴 «next» walks to the last step and sends nothing: the office is registered by its own button alone', async ({
    page,
  }) => {
    let sent = 0;
    await page.route(
      'http://localhost:4000/provider/brokerage-offices',
      (route) => {
        sent += 1;
        return route.fulfill({ status: 201, json: registeredBody() });
      },
    );
    await page.goto('/provider-register-office');
    await fillValidForm(page);
    const wizard = page.locator('[data-wizard-at]').first();
    await page.getByTestId('wizard-step-0').click();
    for (let step = 1; step < 8; step += 1) {
      await page.locator('[data-wizard-next]').click();
      await expect(wizard).toHaveAttribute('data-wizard-at', String(step));
    }
    await expect(page.getByTestId('wizard-review')).toBeVisible();
    await expect(page.locator('form button[type="submit"]')).toBeEnabled();
    expect(sent).toBe(0);
  });

  test('with the licence paper chosen the form’s button says it saves with the paper, in sight on a phone', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 600 });
    await page.goto('/provider-register-office');
    const submit = page.locator('form button[type="submit"]');
    await reveal(page, submit);
    await expect(submit).toHaveText('Register office');

    await fillValidForm(page);
    await expect(
      page
        .getByTestId('provider-certificatePaper-choose')
        .locator('xpath=ancestor::*[@data-paper-box][1]')
        .locator('[data-paper-unsaved]'),
    ).toHaveText('Not saved yet');
    await reveal(page, submit);
    await expect(submit).toHaveText('Save with the paper');
    // Wherever the reader stands in the form, its foot is on the screen: read from the form's top,
    // in a window shorter than the step, the button is still there.
    const form = page.locator('form:has([data-wizard-controls])');
    const height = await form.evaluate((el) =>
      Math.round(el.getBoundingClientRect().height),
    );
    expect(height, 'a step this short proves nothing').toBeGreaterThan(300);
    await page.setViewportSize({ width: 390, height: height - 120 });
    await form.evaluate((el) => el.scrollIntoView({ block: 'start' }));
    await expect(submit).toBeInViewport({ ratio: 1 });
  });

  test('opened from the bell, the wizard stands on the step of the paper left behind and offers it there', async ({
    page,
  }) => {
    const left = {
      id: '7a1f0c0d-0000-4000-8000-0000000000bb',
      fileName: 'cbj-licence.pdf',
      boxName: 'certificatePaperId',
    };
    const calls = await mockPapers(page, undefined, [left]);
    await page.goto(`/provider-register-office?unsavedPaper=${left.id}`);
    const offer = page.locator(`[data-paper-offer="${left.id}"]`);
    await expect(offer).toBeVisible();
    await expect(offer).toContainText('cbj-licence.pdf');
    await page.getByTestId('provider-certificatePaper-offer-use').click();
    await expect(page.getByTestId('provider-certificatePaper-name')).toHaveText(
      'cbj-licence.pdf',
    );
    await expect(page).toHaveURL(/\/provider-register-office$/);
    expect(calls.uploads).toEqual([]);
  });

  test('renders "no capital recorded" and "capital short" as DIFFERENT facts', async ({
    page,
  }) => {
    // Conflating them tells an office it is undercapitalised when nobody typed the number. Asserted
    // as a pair in one test, because the claim is that they differ.
    await page.route(
      'http://localhost:4000/provider/brokerage-offices',
      (route) => route.fulfill({ status: 201, json: registeredBody() }),
    );
    await page.goto('/provider-register-office');
    await fillValidForm(page);
    await revealSubmit(page, 'Register office');
    await expect(page.getByTestId('capital-unrecorded')).toContainText(
      'missing fact about the office',
    );
    await expect(page.getByTestId('capital-short')).toHaveCount(0);

    await page.getByRole('button', { name: 'Register another office' }).click();
    await page.route(
      'http://localhost:4000/provider/brokerage-offices',
      (route) =>
        route.fulfill({
          status: 201,
          json: registeredBody({
            capital: {
              requiredCapital: '5000.000',
              paidUpCapital: '1000.000',
              shortfall: '4000.000',
              meetsRequirement: false,
              capitalIsUnrecorded: false,
            },
          }),
        }),
    );
    await fillValidForm(page);
    await revealSubmit(page, 'Register office');
    await expect(page.getByTestId('capital-short')).toContainText('4,000.000');
    await expect(page.getByTestId('capital-unrecorded')).toHaveCount(0);
  });

  test('shows the art. 10/b expiry warning AND the registration that was not blocked', async ({
    page,
  }) => {
    /*
     * THE PAIR IS THE CLAIM. A test that only asserted the warning would pass against an
     * implementation that also refused — which is the version somebody writes when they read art.
     * 10/b as a gate. The certificate is the authority.
     */
    await page.route(
      'http://localhost:4000/provider/brokerage-offices',
      (route) =>
        route.fulfill({
          status: 201,
          json: registeredBody({
            expiryIsEndOfCalendarYear: false,
            expiryMatchesThreeYearTerm: false,
          }),
        }),
    );
    await page.goto('/provider-register-office');
    await fillValidForm(page);
    await revealSubmit(page, 'Register office');

    await expect(page.getByTestId('expiry-not-year-end')).toContainText(
      '31 December',
    );
    await expect(page.getByTestId('expiry-not-three-years')).toBeVisible();
    // AND the office exists. Both halves, in one test.
    await expect(page.getByTestId('registered-office')).toContainText('OFF-1');
  });

  test('renders her sentence - and the art. 3/a citation is lost with it', async ({
    page,
  }) => {
    /*
     * Four different refusals reach this screen and each names what to do about it. Replacing them
     * with "could not register" would make a duplicate establishment number indistinguishable from
     * an art. 3/a breach — and the second needs a different person to fix it.
     */
    await page.route(
      'http://localhost:4000/provider/brokerage-offices',
      (route) =>
        route.fulfill({
          status: 422,
          json: {
            statusCode: 422,
            message:
              'a natural-person broker may be licensed for ONE insurance type (CBJ Instructions No. 9 of 2026, art. 3/a), and the branches chosen span 2: GENERAL and LIFE. Register this office as CORPORATE, or choose branches within a single type.',
          },
        }),
    );
    await page.goto('/provider-register-office');
    await fillValidForm(page);
    await revealSubmit(page, 'Register office');

    /*
     * 🔴 CORRECTED BY OWNER DECISION 172 — THIS ASSERTED THE SERVER'S OWN ENGLISH, and it cited a
     * LEGAL ARTICLE: «art. 3/a». ⚠️ That is the sharpest loss on this screen and it is reported —
     * a registration refused under a named article is a refusal whose reason a reader must be able
     * to look up, and her #32 carries none of it. The repair is a code on that refusal.
     */
    await expect(page.getByTestId('submit-error')).toContainText(
      'Something went wrong',
    );
    await expect(page.getByTestId('submit-error')).not.toContainText(
      'art. 3/a',
    );
    /*
     * 🔴 CORRECTED BY OWNER DECISION 172 — the api's own English, on the same screen and for the
     * same reason as the article citation above.
     */
    await expect(page.getByTestId('submit-error')).toContainText(
      'Something went wrong',
    );
    await expect(page.getByTestId('submit-error')).not.toContainText(
      'single type',
    );
  });

  test('a reader without the code gets the shared refusal sentence, not an empty page', async ({
    page,
  }) => {
    await mockAuth(page, ['provider.office-state.read']);
    await page.goto('/provider-register-office');
    await expect(
      page.getByText('provider.office.register', { exact: false }),
    ).toBeVisible();
    // And no form to fill in. Anchored on the heading, which IS rendered, so an unhydrated page
    // cannot satisfy the absence.
    await expect(
      page.getByRole('heading', { name: 'Register a brokerage office' }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Register office' }),
    ).toHaveCount(0);
  });

  test('@a11y has no detectable accessibility violations', async ({ page }) => {
    await page.goto('/provider-register-office');
    await expect(
      page.getByRole('group', { name: 'Basic identity', exact: true }),
    ).toBeVisible();
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa'])
      .analyze();
    expect(results.violations).toEqual([]);
  });
});

/**
 * DECISION 88 — THE MARKER, AND ITS ASSERTIONS ARE VISIBILITY ASSERTIONS.
 *
 * The owner's canonical form of the rule, and this is the first case where the hidden thing would be
 * THE DELIVERABLE ITSELF: a marker present in the DOM and invisible satisfies decision 88 on paper and
 * fails it entirely in practice — the office would be none the wiser that we are missing a document,
 * which is the one thing the marker exists to say.
 *
 * So both assertions below are `toBeVisible()` first: that it is VISIBLE and names what is missing,
 * and that the VISIBLE text carries no word of breach.
 */
const FORBIDDEN = [
  'breach',
  'non-compliant',
  'noncompliant',
  'non-compliance',
  'violation',
  'violates',
  'fails art',
  'in default',
  'مخالف',
  'إخلال',
  'عدم التزام',
  'انتهاك',
];

test.describe('decision 88 — the registration pack marker', () => {
  test.beforeEach(async ({ page }) => {
    await mockAuth(page, ['provider.office.register']);
    await mockReads(page);
  });

  test('neither document: the save SUCCEEDS and the marker names BOTH', async ({
    page,
  }) => {
    /*
     * THE NON-REFUSAL, which is the inverse shape of every other test in this file and therefore
     * needs its own witness: absence must NOT block. Both halves in one test — the office exists AND
     * the marker names what is missing — because a test asserting only the marker would pass against
     * an implementation that also refused the save.
     */
    await page.route(
      'http://localhost:4000/provider/brokerage-offices',
      (route) =>
        route.fulfill({
          status: 201,
          json: registeredBody({
            registrationPack: {
              missing: ['premisesTenure', 'associationMembership'],
              complete: false,
            },
          }),
        }),
    );
    await page.goto('/provider-register-office');
    await fillValidForm(page);
    await revealSubmit(page, 'Register office');

    // THE SAVE SUCCEEDED.
    await expect(page.getByTestId('registered-office')).toBeVisible();
    await expect(page.getByTestId('registered-office')).toContainText('OFF-1');

    // AND THE MARKER IS VISIBLE AND NAMES BOTH, by name and never by count.
    const marker = page.getByTestId('registration-pack-missing');
    await expect(marker).toBeVisible();
    await expect(marker).toContainText('lease contract or title deed');
    await expect(marker).toContainText(
      'proof of membership of the Jordanian Insurance Brokers Association',
    );
    /*
     * THE DICTIONARY GIVES THIS WORDING VERBATIM (v4 broker sheet, field 48:
     * «هذه الوثيقة غير محفوظة في النظام»), so it is asserted rather than paraphrased. I had
     * reworded it for symmetry with the complete-side correction and put it back on reading the
     * sheet: the overclaim was on the COMPLETE side, which the sheet does not specify, and the
     * missing side is accurate as the owner wrote it.
     */
    await expect(marker).toContainText('not stored in the system');
    // NEVER A COUNT.
    await expect(marker).not.toContainText('2 documents');
  });

  test('one uploaded: the marker names the REMAINING one alone', async ({
    page,
  }) => {
    await page.route(
      'http://localhost:4000/provider/brokerage-offices',
      (route) =>
        route.fulfill({
          status: 201,
          json: registeredBody({
            registrationPack: {
              missing: ['associationMembership'],
              complete: false,
            },
          }),
        }),
    );
    await page.goto('/provider-register-office');
    await fillValidForm(page);
    await revealSubmit(page, 'Register office');

    const marker = page.getByTestId('registration-pack-missing');
    await expect(marker).toBeVisible();
    await expect(marker).toContainText(
      'proof of membership of the Jordanian Insurance Brokers Association',
    );
    // ALONE — the one we now hold is not named. Without this the test would pass on a marker that
    // always lists both.
    await expect(marker).not.toContainText('lease contract or title deed');
  });

  test('both uploaded: NO marker at all — the non-empty negative case', async ({
    page,
  }) => {
    await page.route(
      'http://localhost:4000/provider/brokerage-offices',
      (route) => route.fulfill({ status: 201, json: registeredBody() }),
    );
    await page.goto('/provider-register-office');
    await fillValidForm(page);
    await revealSubmit(page, 'Register office');

    // Anchored on something that IS visible from the same render, so an unmounted page cannot satisfy
    // the absence.
    const complete = page.getByTestId('registration-pack-complete');
    await expect(complete).toBeVisible();
    await expect(page.getByTestId('registration-pack-missing')).toHaveCount(0);

    /*
     * AND IT DOES NOT OVERCLAIM. Decision 88 rule 4 forbids the marker making a finding about the
     * OFFICE; this is its mirror, and it is the owner's standing rule that what the system SAYS
     * stays accurate. An office registered before papers were uploaded (walk 3, part 2) has a typed
     * reference and no file, so the sentence that is true of every office is RECORDED, not held.
     */
    await expect(complete).toContainText('recorded in the system');
    await expect(complete).not.toContainText('held in the system');
  });

  test('the VISIBLE text carries no word of breach or non-compliance', async ({
    page,
  }) => {
    /*
     * THE CLAUSE THAT MATTERS MOST, and it is asserted on what a person can SEE rather than on what
     * the document contains. An office licensed by the Central Bank has already submitted these to
     * the regulator; our not holding a copy is OUR gap, not its violation. A marker worded the other
     * way is the system making a false regulatory finding against a compliant office.
     *
     * Not cosmetic, and not skipped for looking so.
     */
    await page.route(
      'http://localhost:4000/provider/brokerage-offices',
      (route) =>
        route.fulfill({
          status: 201,
          json: registeredBody({
            registrationPack: {
              missing: ['premisesTenure', 'associationMembership'],
              complete: false,
            },
          }),
        }),
    );
    await page.goto('/provider-register-office');
    await fillValidForm(page);
    await revealSubmit(page, 'Register office');

    const section = page.getByTestId('registration-pack');
    await expect(section).toBeVisible();
    // `innerText` is what a reader sees — it excludes hidden subtrees, where `textContent` would not.
    const visible = (await section.innerText()).toLowerCase();
    expect(visible.length).toBeGreaterThan(40);
    for (const word of FORBIDDEN) {
      expect(
        visible,
        `the registration-pack marker says "${word}". It states what WE hold and never a finding about the office — an office licensed by the Central Bank has already submitted these documents to the regulator`,
      ).not.toContain(word.toLowerCase());
    }
    // AND it says whose gap it is, which is the positive half of the same clause.
    await expect(page.getByTestId('registration-pack-scope')).toBeVisible();
    await expect(page.getByTestId('registration-pack-scope')).toContainText(
      'gap in our own record',
    );
  });
});
