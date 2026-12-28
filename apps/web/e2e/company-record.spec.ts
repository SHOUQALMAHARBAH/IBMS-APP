import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { expectNone } from './support/anchored';

/**
 * MODULE 0-ب ITEM (f), COMPANY HALF — the company's own registry record screen.
 *
 * ## THIS FILE CARRIES THE 200 PATH, AND THAT IS NOT A CONVENIENCE
 *
 * `company-administrator-invitation.e2e-spec.ts` deliberately never authenticates as a company
 * administrator: signing in writes `AuditLogEntry` rows into that organization's own tenant, the
 * organization FK is `ON DELETE RESTRICT`, and DELETE on that table is refused by a trigger — so one
 * login makes the company permanent and db-test accumulates one per run. Two brokerage offices were
 * stranded proving it. So the api spec covers the REFUSALS, which need no company, and the populated
 * screen is covered here against a mocked response.
 *
 * ## WHAT THESE TESTS ARE ACTUALLY FOR
 *
 *   * the four DELIBERATE ABSENCES are absent — no rating, no linked offices, no customer/money/
 *     policy data. Each is a decision, and a decision nothing asserts is a decision that gets
 *     undone by the next person who adds a field "while they are in there".
 *   * the record-state clause is VISIBLE, not merely present. `toContainText` passes on a hidden
 *     element, which this repository has already paid for once.
 *   * the screen is READ-ONLY — no form, no save.
 *   * the nav entry is gated BOTH WAYS: a company sees it, a brokerage office does not.
 */

const ME_BASE = {
  id: 'user-1',
  email: 'admin@company.test',
  fullName: 'Company Administrator',
  languagePreference: 'EN',
  mfaEnabled: false,
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
};

/** The six self-administration codes a company administrator actually holds. */
const COMPANY_CODES = [
  'permission.read',
  'role.create',
  'role.deactivate',
  'role.read',
  'role.update',
  'user.manage',
];

async function mockAuth(
  page: Page,
  organizationType: string,
  permissions: string[] = COMPANY_CODES,
) {
  await page.route('**/auth/refresh', (route) =>
    route.fulfill({ status: 200, json: { accessToken: 'fake-access-token' } }),
  );
  await page.route('**/auth/me', (route) =>
    route.fulfill({
      status: 200,
      json: {
        ...ME_BASE,
        roles: ['INSURANCE_COMPANY_ADMINISTRATOR'],
        // DECISION 157 - the home page greets a person by their role's NAME, so
        // /auth/me carries the display names. Required of every spec that can reach `/`;
        // `home-shell-fixtures.test.ts` is the guard.
        roleNames: [
          { ar: 'مدير شركة التأمين', en: 'Insurance Company Administrator' },
        ],
        permissions,
        organizationType,
      },
    }),
  );
}

const RECORD = {
  identity: {
    id: 'org-1',
    legalName: 'Jordan Insurance Company',
    legalNameAr: 'شركة التأمين الأردنية',
    shortName: 'JIC',
    code: 'JIC',
    nationalEstablishmentNo: 'NE-1',
    commercialRegistrationNo: 'CR-1',
    taxNumber: 'TX-1',
    insurerLicenseNumber: 'IL-1',
    // BATCH 5 GROUP 7d — the DERIVED licence standing. A mock's SHAPE must match the endpoint's:
    // an approximation crashes the component and the browser shows its own error page, which this
    // project has mis-diagnosed three times.
    licenseStanding: {
      standing: 'CURRENT',
      currentTerm: {
        licenseNumber: 'IL-1',
        issuedAt: '2024-01-15T00:00:00.000Z',
        expiresAt: '2099-12-31T00:00:00.000Z',
      },
      termCount: 2,
    },
    legalForm: {
      code: 'PUBLIC_SHAREHOLDING',
      nameEn: 'Public shareholding company',
      nameAr: 'شركة مساهمة عامة',
    },
    licensingAuthority: {
      code: 'CBJ',
      nameEn: 'Central Bank of Jordan',
      nameAr: 'البنك المركزي الأردني',
    },
    businessModel: {
      code: 'CONVENTIONAL',
      nameEn: 'Conventional insurance',
      nameAr: 'تأمين تقليدي',
    },
    country: { code: 'JO', nameEn: 'Jordan', nameAr: 'الأردن' },
    city: { code: 'AMMAN', nameEn: 'Amman', nameAr: 'عمّان' },
    address: 'Amman',
    phone: '+962-6-0000000',
    email: 'info@company.test',
    website: null,
    quotationEmail: 'quotes@company.test',
    claimsEmail: 'claims@company.test',
    integrationMethod: 'EMAIL',
    registeredAt: '2026-10-15T00:00:00.000Z',
  },
  licensedLines: [
    {
      code: 'MOTOR_COMPREHENSIVE',
      nameEn: 'Motor comprehensive',
      nameAr: 'تأمين المركبات الشامل',
      category: 'GENERAL',
    },
    {
      code: 'GROUP_LIFE',
      nameEn: 'Group life',
      nameAr: 'تأمين الحياة الجماعي',
      category: 'LIFE',
    },
  ],
  licensedCategories: ['GENERAL', 'LIFE'],
  certificate: {
    id: 'doc-1',
    fileName: 'licence.pdf',
    recordedAt: '2026-10-15T00:00:00.000Z',
  },
  recordState: { certificateOnRecord: true, licensedLineCount: 2 },
};

async function mockRecord(page: Page, body: unknown = RECORD) {
  await page.route('http://localhost:4000/company/registry-record', (route) =>
    route.fulfill({ status: 200, json: body }),
  );
}

/**
 * 🔴 THE FIRST ANCHOR AFTER A NAVIGATION, WITH A BUDGET THAT SAYS WHAT IT IS WAITING FOR.
 *
 * Message 68 §3 row 6: two tests in this file stumbled under load. One cause was the nav absence
 * below; the other is this assertion, which every test in the file makes and which the five-second
 * `expect` DEFAULT has to cover three things for: the route being served, React hydrating, and the
 * mocked `GET /company/registry-record` resolving into a render.
 *
 * ⚠️ NONE OF THOSE THREE IS A PROPERTY OF THE PRODUCT. A five-second ceiling on them is a
 * statement about the MACHINE, so on a busy one it fails and reports a screen that renders
 * perfectly as broken. That is the recorded host-pressure class — and the fix belongs on this one
 * assertion rather than on `expect` globally, because every OTHER assertion in this suite is about
 * a property and five seconds is a real signal for those.
 *
 * ⛔ AND IT IS NOT A `waitForTimeout`, which would slow every run to the worst case and still race.
 * An auto-waiting matcher with a longer ceiling returns the instant the element is there.
 */
const FIRST_PAINT_MS = 20_000;

async function anchorOnTheRecord(page: Page): Promise<void> {
  await expect(
    page.getByTestId('company-identity'),
    'the record never painted — this budget covers hydration and the mocked read, not a product property',
  ).toBeVisible({ timeout: FIRST_PAINT_MS });
}

test.describe('the company reads its own registry record', () => {
  test('renders identity, licensed lines, the certificate and the record state', async ({
    page,
  }) => {
    await mockAuth(page, 'INSURANCE_COMPANY');
    await mockRecord(page);
    await page.goto('/company-record');

    /*
     * ⚠️ THE HEADING IS THE RECORD'S OWN NAME SINCE MESSAGE 70 §5, which is what `RecordPage`
     * draws — the company's legal name, not a page title.
     *
     * ⛔ AND THE SCREEN'S TITLE IS NOT LOST: `AppNavbar` renders «‹section› · ‹screen›» on every
     * screen (measured — the shell's own body text reads «Administration · …»), so an `<h1>`
     * repeating it was decision 153 ruling 1's two copies in one viewport. A record file is
     * headed by the record.
     */
    await expect(
      page.getByRole('heading', { name: 'Jordan Insurance Company' }),
    ).toBeVisible();

    /*
     * ⚠️ A TAB WALK SINCE MESSAGE 70 §5. The four sections were four stacked `<section>`s, each
     * with its own `<h2>` — four scrolls of page for four questions a reader asks one at a time —
     * and they are `RecordPage`'s tabs now. The CLAIM is unchanged: all four exist and carry these
     * facts. What changed is that only one is on screen at a time, which is the whole point.
     *
     * ⛔ EACH TAB IS PRESSED BY ITS OWN NAME, never by an index: a position in a strip is the shape
     * this repository has recorded silently pointing at the wrong control.
     */
    const identity = page.getByTestId('company-identity');
    await expect(identity).toContainText('Jordan Insurance Company');
    await expect(identity).toContainText('IL-1');
    await expect(identity).toContainText('Central Bank of Jordan');
    await expect(identity).toContainText('Public shareholding company');

    await page.getByRole('tab', { name: 'Licensed insurance lines' }).click();
    const lines = page.getByTestId('company-licensed-lines');
    await expect(lines).toContainText('MOTOR_COMPREHENSIVE');
    await expect(lines).toContainText('GROUP_LIFE');
    // The CATEGORIES are derived from the lines, never stored — decision 67.
    await expect(lines).toContainText('GENERAL');
    await expect(lines).toContainText('LIFE');

    await page.getByRole('tab', { name: 'Licence certificate' }).click();
    await expect(page.getByTestId('company-certificate')).toContainText(
      'licence.pdf',
    );

    await page.getByRole('tab', { name: 'Record state' }).click();
    const state = page.getByTestId('company-record-state');
    await expect(state).toContainText('Licence certificate recorded');
    await expect(state).toContainText('Yes');
  });

  test('the record-state clause is VISIBLE and never makes a finding about the company', async ({
    page,
  }) => {
    await mockAuth(page, 'INSURANCE_COMPANY');
    await mockRecord(page);
    await page.goto('/company-record');

    /*
     * `toBeVisible()` FIRST. `toContainText` passes on a hidden element, so a clause moved into a
     * collapsed block would still satisfy a text assertion — which is exactly how the office's
     * registration-pack marker was once "asserted" without being shown.
     */
    // The clause lives on the record-state tab since §5 — pressed by name.
    await page.getByRole('tab', { name: 'Record state' }).click();

    const scope = page.getByTestId('company-record-state-scope');
    await expect(scope).toBeVisible();
    await expect(scope).toContainText('what the system records');
    await expect(scope).toContainText('not a finding about the company');
    // And what "recorded" is allowed to mean: this product has no object storage.
    await expect(scope).toContainText('never that the file can be retrieved');
  });

  test('says our not holding a certificate is OUR gap, not a breach by the company', async ({
    page,
  }) => {
    await mockAuth(page, 'INSURANCE_COMPANY');
    await mockRecord(page, {
      ...RECORD,
      certificate: null,
      recordState: { certificateOnRecord: false, licensedLineCount: 2 },
    });
    await page.goto('/company-record');

    await page.getByRole('tab', { name: 'Licence certificate' }).click();

    const certificate = page.getByTestId('company-certificate');
    await expect(certificate).toBeVisible();
    await expect(certificate).toContainText('a gap in OUR record');
    // It must NOT read as a compliance finding against the company.
    await expect(certificate).not.toContainText(
      /breach|violation|non-complian/i,
    );
  });

  test('the four deliberate absences are absent', async ({ page }) => {
    await mockAuth(page, 'INSURANCE_COMPANY');
    await mockRecord(page);
    await page.goto('/company-record');
    await anchorOnTheRecord(page);

    const body = page.locator('main');
    /*
     * NO RATING. There is none at company level — `Organization` has no `%rating%` column — and the
     * only rating in the database is an OFFICE's private assessment of a counterparty. Showing it
     * would disclose one office's judgement to the company it judged.
     */
    await expect(body).not.toContainText(/rating|financial strength/i);
    // NO LINKED OFFICES. Which offices work with this company is each office's own commercial fact.
    await expect(body).not.toContainText(
      /linked offic|brokerage offices|offices working/i,
    );
    /*
     * NO CUSTOMER, MONEY OR POLICY DATA — and the terms are chosen precisely rather than broadly.
     * `/claim/` would FAIL on "Claims email", which is a CONTACT field the insurer sheet requires
     * and not claims data; a test that forbids a legitimate label teaches the next person to delete
     * the test. So this names the data that must never appear: a customer, a premium, a commission,
     * a policy number.
     */
    await expect(body).not.toContainText(
      /customer|premium|commission|policy number|claim amount|claims paid/i,
    );
  });

  test('is READ-ONLY — no form and no save', async ({ page }) => {
    await mockAuth(page, 'INSURANCE_COMPANY');
    await mockRecord(page);
    await page.goto('/company-record');
    await anchorOnTheRecord(page);

    // Anchored on a POSITIVE read from the same render, so an unhydrated page cannot satisfy these.
    await expect(page.locator('main form')).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: /save|submit|update|correct/i }),
    ).toHaveCount(0);
    await expect(
      page.locator('main input, main textarea, main select'),
    ).toHaveCount(0);
  });

  test('a BROKERAGE OFFICE user is refused in words that name where their own licence lives', async ({
    page,
  }) => {
    await mockAuth(page, 'BROKERAGE_OFFICE', ['customer.read']);
    await page.route('http://localhost:4000/company/registry-record', (route) =>
      route.fulfill({
        status: 403,
        json: {code: 'PERMISSION_IS_NOT_HELD',
          statusCode: 403,
          message:
            'This screen shows an insurance company its own registry record, and your organization is a BROKERAGE_OFFICE. A brokerage office sees its own licence and scope at /regulatory-compliance; the platform provider sees every office at /provider/offices.',
        },
      }),
    );
    await page.goto('/company-record');

    const error = page.getByTestId('company-record-error');
    await expect(error).toBeVisible();
    // NEVER an empty screen: a reader who cannot use this is told where to go instead.
    await expect(error).toContainText('not an insurance company');
    await expect(error).toContainText('regulatory-compliance');
  });

  test('the nav entry is gated BOTH WAYS — a company sees it, a brokerage office does not', async ({
    page,
  }) => {
    await mockAuth(page, 'INSURANCE_COMPANY');
    await mockRecord(page);
    await page.goto('/company-record');
    await anchorOnTheRecord(page);
    /*
     * BY HREF, never by accessible role: a nav group is a `<details>` that collapses by default, so
     * `getByRole('link')` returns zero whether the entry is gated out or merely closed. That
     * distinction cost this repository a test that could never fail.
     */
    /*
     * SCOPED TO THE PRIMARY NAV. A bare `locator('nav')` is a STRICT-MODE VIOLATION here — this
     * shell renders two, "Primary" and "Account and settings" — and that is how the first version of
     * this test failed. Scoping is the fix; loosening the selector would have let it pass against
     * whichever nav happened to match first.
     */
    const primary = page.getByRole('navigation', { name: 'Primary' });
    await expect(primary.locator('a[href="/company-record"]')).toHaveCount(1);

    await mockAuth(page, 'BROKERAGE_OFFICE', ['customer.read']);
    await page.goto('/customers');
    /*
     * 🔴 THE ANCHOR WAS THE NAV ITSELF, AND THAT IS WHY THIS TEST STUMBLED UNDER LOAD.
     *
     * It read `await expect(primary).toBeVisible()` under the note «anchored on a POSITIVE read of
     * the same nav, so a zero below is a gate and not an unrendered page». ⚠️ The shell's nav
     * ELEMENT renders before `/auth/me` resolves, and the links are what the permissions decide —
     * so «the nav is visible» is satisfied by an EMPTY nav. Under load the window between those
     * two widens, which is the whole of the flake: on a quiet machine the links happen to be
     * there; on a busy one the absence is read against a nav that has not been populated yet.
     *
     * ⚠️ AND THE DIRECTION IT FAILS IN IS THE DANGEROUS ONE: it PASSES. An absence satisfied by a
     * nav with no links cannot tell «the entry is correctly gated out» from «nothing rendered»,
     * which is `expectNone`'s own documented reason for existing.
     *
     * ⟶ `expectNone`, with an anchor that is NOT the set under test: `/customers` is the link this
     * reader's one permission DOES earn, from the same render. A zero now means the gate, because
     * something the gate let through is on screen beside it.
     */
    await expectNone(
      primary.locator('a[href="/company-record"]'),
      primary.locator('a[href="/customers"]'),
    );
  });

  test('@a11y the populated record has no violations', async ({ page }) => {
    await mockAuth(page, 'INSURANCE_COMPANY');
    await mockRecord(page);
    await page.goto('/company-record');
    await anchorOnTheRecord(page);

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa'])
      .analyze();
    expect(results.violations).toEqual([]);
  });
});

test('BATCH 5 GROUP 7d — shows the DERIVED licence standing with the term it was derived from, and says it gates nothing', async ({
  page,
}) => {
  await mockAuth(page, 'INSURANCE_COMPANY');
  await mockRecord(page);

  await page.goto('/company-record');

  const main = page.locator('main');
  /*
   * ⚠️ THE STANDING IS THE RECORD'S STATUS BADGE SINCE MESSAGE 70 §5, beside the company's name,
   * where it was a field among thirty. ⛔ So the LABEL «Licence standing» is gone and is not
   * asserted: a record's status badge is the record's status, and repeating the words beside it
   * would be decision 153 ruling 1's two copies in one viewport.
   */
  await expect(main).toContainText('Current');

  /*
   * 🔴 AND THE TWO DATES WERE ASSERTED IN ISO, WHICH WAS ASSERTING THE DEFECT.
   *
   * This screen SLICED both out of their ISO strings — `.slice(0, 10)` — so the test required
   * «2099-12-31» and passed. `check:date-formatting` has a budget of ZERO and reported zero,
   * because it scanned LINE BY LINE and prettier had wrapped the slice across four lines: no
   * single line held the pattern. The gate reads the whole body now and named both.
   *
   * ⟶ `formatDate` renders the reader's own shape, which under `EN_LOCALE` ('en-GB' — measured,
   * not predicted) is day-first. The claim is unchanged and stronger: a reader can still check the
   * arithmetic behind the badge, in the one date shape decision 156 ruling 1 allows.
   */
  await expect(main).toContainText('31/12/2099');
  await expect(main).toContainText('15/01/2024');
  await expect(main).toContainText('Licence terms on record');

  // AND THE TWO CLAUSES THAT STOP A READER INFERRING A GATE THEY CANNOT SEE.
  const note = page.getByTestId('company-license-standing-derived');
  await expect(note).toBeVisible();
  await expect(note).toContainText(
    'derived from the recorded expiry date, not stored',
  );
  await expect(note).toContainText(
    'Nothing in the system is refused or warned about because of it',
  );
});

test('BATCH 5 GROUP 7d — NO TERM ON RECORD is worded as a fact about our records, never as an expiry', async ({
  page,
}) => {
  /*
   * The distinction the broker side learned the hard way: `isCurrentlyLapsed === null` collapsed
   * into `true` reports an expiry nobody recorded. Telling a company its licence has EXPIRED when
   * what is true is that nobody wrote one down is a false statement about its regulatory standing.
   */
  await mockAuth(page, 'INSURANCE_COMPANY');
  await mockRecord(page, {
    ...RECORD,
    identity: {
      ...RECORD.identity,
      licenseStanding: {
        standing: 'NO_TERM_ON_RECORD',
        currentTerm: null,
        termCount: 0,
      },
    },
  });

  await page.goto('/company-record');

  const main = page.locator('main');
  await expect(main).toContainText('We hold no licence term on record');
  /*
   * THE ANCHOR FIRST, from the same render — without it the absence below is satisfied by a page
   * that has not hydrated.
   *
   * ⚠️ RE-POINTED IN MESSAGE 70 §5: the anchor was the field LABEL «Licence standing», which is
   * gone now that the standing is the record's status badge. The company's own name is the better
   * anchor anyway — it is what `RecordPage` draws first and it does not move when a field does.
   */
  await expect(main).toContainText('Jordan Insurance Company');
  await expect(main).not.toContainText('Expired');
  // And with no term there is nothing to show the arithmetic from, so those rows are absent.
  await expect(main).not.toContainText('Licence terms on record');
});

test('BATCH 5 GROUP 7d — EXPIRED reads as expired, and still shows the term behind it', async ({
  page,
}) => {
  await mockAuth(page, 'INSURANCE_COMPANY');
  await mockRecord(page, {
    ...RECORD,
    identity: {
      ...RECORD.identity,
      licenseStanding: {
        standing: 'EXPIRED',
        currentTerm: {
          licenseNumber: 'IL-OLD',
          issuedAt: null,
          expiresAt: '2020-12-31T00:00:00.000Z',
        },
        termCount: 1,
      },
    },
  });

  await page.goto('/company-record');

  const main = page.locator('main');
  await expect(main).toContainText('Expired');
  /* ⚠️ The reader's own date shape, not the ISO slice this screen used to print — see the
     derived-standing test above for why the ISO form was asserting the defect. */
  await expect(main).toContainText('31/12/2020');
  // A NULL issue date does not blank the whole block — the expiry is the only date the standing
  // needs, which is why `issuedAt` is nullable.
  await expect(main).toContainText('Licence terms on record');
});
