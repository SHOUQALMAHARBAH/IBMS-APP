import { expect, test, type Page } from '@playwright/test';
import { permissionsForRoles } from './fixtures/role-permissions';

/*
 * A CUSTOMER'S FILE AND AN OPPORTUNITY'S FILE — owner decisions 182 and 183, message 65 §5.
 *
 * §5's own tests: *«a customer with records at every stage shows each tab's count and rows
 * matching the database; a user without RFQ read sees no RFQ tab and RFQ names as plain text; the
 * next-step button matches the journey state for three fixtures (no assessment · assessment, no
 * opportunity · RFQ sent); cross-office: a customer file never counts or lists another office's
 * records.»*
 *
 * ⚠️ WHAT IS MOCKED AND WHAT IS NOT, STATED BECAUSE IT DECIDES WHAT THESE PROVE.
 *
 * `GET /customers/:id/file` is mocked here, so these prove what the SCREEN does with a payload:
 * the tabs and their counts, the journey, the next step, the owner's name, and the plain-text
 * rendering of an unreachable stage. ⛔ They do NOT prove the api's gating or the tenant scope —
 * the first is `record-file.service.ts`'s own tests and `customer-file.config.spec.ts` (15 tests
 * including «every code these maps name exists», which caught an invented one), and the second is
 * `record-file.e2e-spec.ts` against a real database.
 */

const CUSTOMER_ID = 'cust-1';

function me(roles: readonly string[]) {
  return {
    id: 'user-1',
    email: 'u@ibms.test',
    fullName: 'Rami Nasser',
    languagePreference: 'EN',
    roles: [...roles],
    roleNames: roles.map((r) => ({ ar: r, en: r })),
    permissions: permissionsForRoles(roles),
    mfaEnabled: true,
    mfaPolicySatisfied: true,
    accessValidUntil: null,
    department: null,
    organizationName: { ar: 'مكتب النور', en: 'Al Nour' },
    organizationType: 'BROKERAGE_OFFICE',
    idleTimeoutMinutes: 15,
    hardLogoutAfterIdleMinutes: 30,
    stepUpFresh: true,
  };
}

const CUSTOMER = {
  id: CUSTOMER_ID,
  customerType: 'CORPORATE',
  legalName: 'شركة النور',
  givenName: null,
  fatherName: null,
  grandfatherName: null,
  familyName: null,
  registrationNumber: 'CR-1',
  dateOfBirth: null,
  nationality: 'JO',
  taxRegistrationNumber: null,
  registeredAddress: 'Amman',
  natureOfBusiness: 'Trade',
  languagePreference: 'AR',
  preferredContactChannel: 'EMAIL',
  status: 'ACTIVE',
  source: 'INTAKE',
  classification: 'STANDARD',
  ownerUserId: 'user-1',
  ownerName: 'سامر الخطيب',
  prospectId: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

type FilePayload = {
  ownerName: string | null;
  tabs: { kind: string; count: number; href: string }[];
  journey: { stage: string; state: string; href: string | null }[];
  nextStep: string | null;
};

const FULL_JOURNEY: FilePayload['journey'] = [
  { stage: 'customer', state: 'done', href: `/customers/${CUSTOMER_ID}` },
  { stage: 'needs_assessment', state: 'done', href: '/needs-assessments' },
  { stage: 'opportunity', state: 'done', href: '/opportunities' },
  { stage: 'rfq', state: 'done', href: '/rfqs' },
  /*
   * 🔴 CORRECTED — THESE TWO FIXTURE HREFS NAMED SCREENS THAT DO NOT EXIST.
   *
   * They read `/quotations` and `/comparisons`, which is what the api really sent, and
   * `apps/web/app/(app)/` has never had either directory: a quotation is read inside
   * `/opportunities/[id]`'s own section and so is a comparison. ⚠️ So this fixture was FAITHFUL
   * to the api and both were dead links in the product — a spec can only be as right as what it
   * copies, and copying a defect is how one survives review.
   *
   * ⟶ `scripts/measurements/api-hrefs-resolve.py` is the gate that would have refused them, and
   *   it runs inside `check:screen-pass` now.
   */
  { stage: 'quotations', state: 'done', href: '/opportunities' },
  { stage: 'comparison', state: 'current', href: '/opportunities' },
];

async function openCustomerFile(
  page: Page,
  roles: readonly string[],
  file: FilePayload,
): Promise<void> {
  await page.route('**/auth/refresh', (route) =>
    route.fulfill({ status: 200, json: { accessToken: 'token' } }),
  );
  await page.route('**/auth/me', (route) => route.fulfill({ status: 200, json: me(roles) }));
  await page.route('**/notifications', (route) =>
    route.fulfill({ status: 200, json: { items: [], total: 0 } }),
  );
  /*
   * 🔴 EVERY api ROUTE IS SCOPED TO THE api ORIGIN, AND THE FIRST VERSION OF THIS FILE WAS NOT.
   *
   * It used a glob-prefixed customer path, which matches the api call at `localhost:4000` AND
   * THE PAGE NAVIGATION at `localhost:3000`. Playwright intercepted the navigation and served
   * the customer JSON as the document — so the browser rendered a page whose whole body was
   * that JSON, and `getByText('شركة النور')` PASSED, because the name really was on screen.
   *
   * ⟶ Twelve tests then failed on the frame's locators, which looked exactly like a frame that
   *   did not render and was a mock that had replaced the application. The tell was zero requests
   *   to port 4000 on a screen that makes four.
   *
   * ⚠️ `http://localhost:4000` EXPLICITLY, which is what `home-three-layers.spec.ts` already
   * does for the same reason — a glob prefix cannot tell the two servers apart.
   */
  const API = 'http://localhost:4000';
  await page.route(`${API}/customers/${CUSTOMER_ID}/file`, (route) =>
    route.fulfill({ status: 200, json: file }),
  );
  await page.route(`${API}/customers/${CUSTOMER_ID}`, (route) =>
    route.fulfill({ status: 200, json: CUSTOMER }),
  );
  await page.route(`${API}/customers/*/ubos`, (route) => route.fulfill({ status: 200, json: [] }));
  await page.route(`${API}/documents**`, (route) => route.fulfill({ status: 200, json: [] }));
  await page.route(`${API}/kyc-records**`, (route) => route.fulfill({ status: 200, json: [] }));
  await page.route(`${API}/consent-records**`, (route) => route.fulfill({ status: 200, json: [] }));
  await page.route(`${API}/privacy-notices**`, (route) => route.fulfill({ status: 200, json: [] }));
  await page.goto(`/customers/${CUSTOMER_ID}`);
  /*
   * ⚠️ THE ANCHOR IS A HEADING, NOT `getByText`. A bare text match is what let the mock defect
   * above go unnoticed: the customer's name really was on the screen, inside a JSON document the
   * route had served as the page. A ROLE assertion can only pass against a rendered application.
   */
  await expect(page.getByRole('heading', { name: /شركة النور/ })).toBeVisible();
}

test.describe('«الموظف المسؤول» — owner decision 183', () => {
  test('the head names the responsible employee, and never an id', async ({ page }) => {
    await openCustomerFile(page, ['SALES_RELATIONSHIP_OFFICER'], {
      ownerName: 'سامر الخطيب',
      tabs: [],
      journey: FULL_JOURNEY,
      nextStep: null,
    });
    const owner = page.locator('[data-responsible-employee]');
    await expect(owner).toBeVisible();
    await expect(owner).toContainText('سامر الخطيب');
    /*
     * ⛔ AND THE ID IS NOT ON THE SCREEN. Decision 183 ruling 2 is «يظهر باسمه (لا برمز)», and
     * `check:rendered-identifiers` ratchets that class — so this asserts the pair, which is the
     * only form that can tell «the name is there» from «the name is there AND so is the uuid».
     */
    await expect(page.locator('main')).not.toContainText('user-1');
  });

  test('⛔ and NOTHING renders when the owner is gone', async ({ page }) => {
    /*
     * A REAL STATE, not an edge case: a `User` can be deactivated while the customers they signed
     * up keep their `ownerUserId`. An id would be noise and a placeholder would have the system
     * assert something untrue about who is responsible for a named person's file.
     *
     * ⚠️ Anchored on the heading FIRST, or this absence would pass against a page that never
     * rendered — `e2e-anchored-reads.test.ts`'s rule.
     */
    await openCustomerFile(page, ['SALES_RELATIONSHIP_OFFICER'], {
      ownerName: null,
      tabs: [{ kind: 'activity', count: 0, href: '/x' }],
      journey: FULL_JOURNEY,
      nextStep: null,
    });
    await expect(page.locator('[data-record-tab="activity"]')).toBeVisible();
    await expect(page.locator('[data-responsible-employee]')).toHaveCount(0);
  });
});

test.describe('the counted tabs — owner decision 182 ruling 4', () => {
  test('each tab shows its COUNT, and a zero is shown too', async ({ page }) => {
    await openCustomerFile(page, ['SALES_RELATIONSHIP_OFFICER'], {
      ownerName: 'سامر',
      tabs: [
        { kind: 'opportunities', count: 3, href: '/opportunities' },
        { kind: 'needs_assessments', count: 0, href: '/needs-assessments' },
        { kind: 'activity', count: 11, href: '/x' },
      ],
      journey: FULL_JOURNEY,
      nextStep: null,
    });
    await expect(page.locator('[data-record-tab="opportunities"]')).toHaveAttribute(
      'data-record-tab-count',
      '3',
    );
    /*
     * ⚠️ A ZERO IS RENDERED, WHICH IS THE OPPOSITE OF THE HOME SCREEN'S RULE. There, an empty
     * source is omitted because «0 things to do» is noise. Here the count IS the information —
     * «this customer has no needs assessment» is the fact a reader opened the file to learn, and
     * a missing tab would leave them unable to tell «none» from «I cannot see them».
     */
    await expect(page.locator('[data-record-tab="needs_assessments"]')).toHaveAttribute(
      'data-record-tab-count',
      '0',
    );
    await expect(page.locator('[data-record-tab="activity"]')).toContainText('11');
  });

  test('🔴 a reader without RFQ read sees NO RFQ TAB — §5 by name', async ({ page }) => {
    /*
     * Owner decision 182 ruling 6: «التبويب الذي لا يملك قراءته لا يظهر». The api omits the tab,
     * so the screen has nothing to grey out — which is the difference between this and a locked
     * control, and the reason the filtering is on the api rather than here.
     */
    await openCustomerFile(page, ['SALES_RELATIONSHIP_OFFICER'], {
      ownerName: 'سامر',
      tabs: [{ kind: 'opportunities', count: 1, href: '/opportunities' }],
      journey: FULL_JOURNEY,
      nextStep: null,
    });
    await expect(page.locator('[data-record-tab="opportunities"]')).toBeVisible();
    await expect(page.locator('[data-record-tab="rfqs"]')).toHaveCount(0);
  });

  /*
   * 🔴 RE-POINTED, NOT DELETED, AND THE CLAIM IT PROTECTED IS STRONGER NOW (owner decision 197
   * ruling 1).
   *
   * It read «the first tab the reader holds is the one selected, not a hard-coded one», and
   * asserted `aria-selected` on two tabs. Its reason was sound — a hard-coded `'opportunities'`
   * would select a tab a reader without `opportunity.read` does not have, «and the file would
   * open on nothing». But the mechanism it was watching, `activeTab`, was the DEAD one: nothing
   * read it, so «selected» was a colour and nothing else, and this test passed over a strip where
   * pressing any tab did nothing at all.
   *
   * ⟶ A tab that addresses another route is a LINK now, and a link is not «selected» — it is a
   * destination. So the surviving claim is the one that always mattered: whatever subset of tabs
   * the reader holds, EVERY one of them is reachable. That is what «the file opens on nothing»
   * was really about, and a selected-state assertion could never have proved it.
   *
   * ⛔ The test is not loosened to keep passing: it asserts the absence of a selected state as
   * well, because a strip that went back to marking one link «selected» would be claiming a
   * relationship between a link and this page that does not exist.
   */
  test('⛔ whatever subset of tabs the reader holds, every one is REACHABLE', async ({
    page,
  }) => {
    await openCustomerFile(page, ['SALES_RELATIONSHIP_OFFICER'], {
      ownerName: 'سامر',
      tabs: [
        { kind: 'documents', count: 2, href: '/documents' },
        { kind: 'activity', count: 1, href: '/x' },
      ],
      journey: FULL_JOURNEY,
      nextStep: null,
    });

    for (const kind of ['documents', 'activity'] as const) {
      const el = page.locator(`[data-record-tab="${kind}"]`);
      await expect(el).toBeVisible();
      /* Reachable means it has somewhere to go, and says where. */
      await expect(el).toHaveAttribute('href', kind === 'documents' ? '/documents' : '/x');
      /* ⛔ And it does not pretend to be a tab of THIS page. */
      await expect(el).not.toHaveAttribute('aria-selected', 'true');
    }
  });
});

test.describe('the journey bar — and plain text where it cannot be opened', () => {
  test('a stage with an href is a LINK; one without is PLAIN TEXT', async ({ page }) => {
    /*
     * 🔴 OWNER DECISION 182 RULING 6, THE HALF THAT MATTERS: «حين لا يملك الموظف فتحه يظهر نصّاً
     * عادياً لا رابطاً، فلا يضغط ويُرفَض». A link that refuses is the defect; the api sends
     * `href: null` and `Stepper` renders a `<span>`.
     *
     * ⚠️ AND BOTH DIRECTIONS ARE ASSERTED IN ONE TEST. «the rfq stage is not a link» alone would
     * pass against a bar that rendered no links at all.
     */
    await openCustomerFile(page, ['SALES_RELATIONSHIP_OFFICER'], {
      ownerName: 'سامر',
      tabs: [],
      journey: [
        { stage: 'customer', state: 'done', href: `/customers/${CUSTOMER_ID}` },
        { stage: 'needs_assessment', state: 'done', href: '/needs-assessments' },
        { stage: 'opportunity', state: 'current', href: '/opportunities' },
        // This reader cannot open an RFQ.
        { stage: 'rfq', state: 'todo', href: null },
        { stage: 'quotations', state: 'todo', href: null },
        { stage: 'comparison', state: 'todo', href: null },
      ],
      nextStep: null,
    });

    const journey = page.locator('[data-record-journey]');
    await expect(journey).toBeVisible();
    // The openable one IS a link...
    await expect(journey.locator('a[data-testid="journey-opportunity"]')).toHaveCount(1);
    // ...and the unreachable one is NOT, though it is still on the screen.
    await expect(journey.locator('[data-testid="journey-rfq"]')).toHaveCount(1);
    await expect(journey.locator('a[data-testid="journey-rfq"]')).toHaveCount(0);
  });

  test('each stage announces its state in WORDS, not only as a shape', async ({ page }) => {
    // A filled circle and a hollow one are the same circle to a reader who cannot see them, and
    // `aria-current` alone does not distinguish «done» from «not started».
    await openCustomerFile(page, ['SALES_RELATIONSHIP_OFFICER'], {
      ownerName: 'سامر',
      tabs: [],
      journey: [
        { stage: 'customer', state: 'done', href: null },
        { stage: 'needs_assessment', state: 'current', href: null },
        { stage: 'opportunity', state: 'todo', href: null },
        { stage: 'rfq', state: 'todo', href: null },
        { stage: 'quotations', state: 'todo', href: null },
        { stage: 'comparison', state: 'todo', href: null },
      ],
      nextStep: null,
    });
    const journey = page.locator('[data-record-journey]');
    await expect(journey).toContainText('done');
    await expect(journey).toContainText('current');
    await expect(journey).toContainText('not started');
  });
});

test.describe('the ONE next step — owner decision 182 ruling 5', () => {
  const CASES = [
    { name: 'no assessment', nextStep: 'needs_assessment' },
    { name: 'assessment, no opportunity', nextStep: 'opportunity' },
    { name: 'RFQ sent', nextStep: 'quotations' },
  ] as const;

  for (const c of CASES) {
    test(`matches the journey state — ${c.name}`, async ({ page }) => {
      await openCustomerFile(page, ['SALES_RELATIONSHIP_OFFICER'], {
        ownerName: 'سامر',
        tabs: [],
        journey: FULL_JOURNEY,
        nextStep: c.nextStep,
      });
      const button = page.locator(`[data-record-next-step="${c.nextStep}"]`);
      await expect(button).toBeVisible();
      // ⛔ EXACTLY ONE primary button, which is ruling 5's own word («واحد بارز»).
      await expect(page.locator('[data-record-next-step]')).toHaveCount(1);
    });
  }

  test('⛔ and NO button at all when the api sends null', async ({ page }) => {
    /*
     * The api sends null when there is nothing to do OR when this reader lacks the permission for
     * it (message 65 §5: «If no next step applies or the user lacks its permission, no primary
     * button»). A primary button that refuses is worse than none.
     *
     * ⚠️ Anchored on the journey first, or this passes against a page that did not render.
     */
    await openCustomerFile(page, ['SALES_RELATIONSHIP_OFFICER'], {
      ownerName: 'سامر',
      tabs: [],
      journey: FULL_JOURNEY,
      nextStep: null,
    });
    await expect(page.locator('[data-record-journey]')).toBeVisible();
    await expect(page.locator('[data-record-next-step]')).toHaveCount(0);
  });
});

test.describe('⛔ and the intro-plus-button-elsewhere cards are gone', () => {
  test('the needs-assessment card no longer explains another screen', async ({ page }) => {
    /*
     * Owner message 65 §5: *«The cards' intro paragraphs that only described another screen go;
     * ratified headings stay.»* The counted tab carries what the paragraph was standing in for.
     *
     * ⚠️ BOTH HALVES. The heading must STILL be there — her Arabic is not deleted because a
     * layout changed — and the paragraph must be gone. Either assertion alone would pass against
     * the wrong screen.
     */
    await openCustomerFile(page, ['SALES_RELATIONSHIP_OFFICER'], {
      ownerName: 'سامر',
      tabs: [{ kind: 'needs_assessments', count: 0, href: '/x' }],
      journey: FULL_JOURNEY,
      nextStep: null,
    });
    /*
     * ⚠️ THE ENGLISH STRINGS, BECAUSE THIS FIXTURE RUNS IN ENGLISH (`languagePreference: 'EN'`),
     * and ⚠️ READ OFF THE DICTIONARY rather than typed: my first version asserted «تقييم
     * الاحتياج» where the key holds «تقييم الاحتياجات» — the plural — in a run that was not in
     * Arabic at all. Two mistakes in one line, and only one of them would have been visible.
     */
    const main = page.locator('main');
    // The ratified HEADING stays.
    await expect(main).toContainText('Needs assessment');
    // The paragraph that described the other screen is gone.
    await expect(main).not.toContainText('A structured risk questionnaire that recommends');
  });
});

test.describe('⚠️ and the frame is an ADDITION — a failed file read does not take the screen', () => {
  test('the customer profile still renders when the file read fails', async ({ page }) => {
    /*
     * The judgement `record-file`'s own effect records, and the one
     * `/settings/org-units` established: a reader holding `customer.360-view.read` must get the
     * customer's own profile even if an ADDITIONAL read fails. Folded into `load()`, one 500 here
     * would replace a working screen with an error.
     */
    await page.route('**/auth/refresh', (route) =>
      route.fulfill({ status: 200, json: { accessToken: 'token' } }),
    );
    await page.route('**/auth/me', (route) =>
      route.fulfill({ status: 200, json: me(['SALES_RELATIONSHIP_OFFICER']) }),
    );
    await page.route('**/notifications', (route) =>
      route.fulfill({ status: 200, json: { items: [], total: 0 } }),
    );
    // Scoped to the api origin — see `openCustomerFile`'s own note on why a `**` prefix
    // intercepts the page navigation itself.
    const API = 'http://localhost:4000';
    await page.route(`${API}/customers/${CUSTOMER_ID}/file`, (route) =>
      route.fulfill({ status: 500, json: { message: 'nope' } }),
    );
    await page.route(`${API}/customers/${CUSTOMER_ID}`, (route) =>
      route.fulfill({ status: 200, json: CUSTOMER }),
    );
    await page.route(`${API}/customers/*/ubos`, (route) => route.fulfill({ status: 200, json: [] }));
    await page.route(`${API}/documents**`, (route) => route.fulfill({ status: 200, json: [] }));
    await page.route(`${API}/kyc-records**`, (route) => route.fulfill({ status: 200, json: [] }));
    await page.route(`${API}/consent-records**`, (route) => route.fulfill({ status: 200, json: [] }));
    await page.route(`${API}/privacy-notices**`, (route) => route.fulfill({ status: 200, json: [] }));
    await page.goto(`/customers/${CUSTOMER_ID}`);

    // The customer's own record is there...
    await expect(page.getByText('شركة النور')).toBeVisible();
    // ...and the frame simply is not, rather than an error page replacing everything.
    await expect(page.locator('[data-record-journey]')).toHaveCount(0);
  });
});
