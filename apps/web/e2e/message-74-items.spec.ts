import { expect, test, type Page } from '@playwright/test';

import { openOpportunityPane } from './support/opportunity-pane';
import {
  expectAbsentWithin,
  anchoredCount,
  anchoredEvaluateAll,
  anchoredTexts,
} from './support/anchored';
import { assertLoadedCleanly, shotAuth } from './support/shot';
import { openDropdown, pickByName } from './support/pick';

/*
 * MESSAGE 74's PER-ROW PICTURES, AND THE CLAIMS THAT GO WITH THEM.
 *
 * ## 🔴 WHY THIS FILE IS SEPARATE FROM `customers.spec.ts`
 *
 * That file proves the BEHAVIOUR — thirty-five tests, including row 1's own acceptance criterion
 * walked end to end. This file takes the PICTURE, which is a different artefact for a different
 * reader: decision 199 says a row is done when the screen was opened and looked at, and the
 * coordinator reads the pictures.
 *
 * ⚠️ AND THE CAPTURE REFUSES A LOAD ERROR. `shot()` asserts the shell is there and that no
 * load-failure sentence is on the page before it writes a file — two of message 72's nineteen proof
 * shots had «تعذّر الاتصال بالنظام» behind the thing they proved, and a PNG's header says nothing
 * about what is in the picture.
 */

/** The reader who onboards a customer. */
const SALES = ['SALES_RELATIONSHIP_OFFICER'];

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════
 * ROW 1 — THE ONBOARDING WIZARD WITH FREE NAVIGATION.
 *
 * Message 70, verbatim: «Customer onboarding (individual or company): a wizard with free navigation
 * — «السابق» / «التالي» and a step list she can click in any order, each step saved as she goes;
 * the last button is the only one that creates the customer and starts KYC.»
 *
 * ⚠️ THE PICTURE IS TAKEN ON A RESUMED DRAFT, NOT AN EMPTY FORM. An empty wizard would show the
 * strip and the two buttons and prove nothing about the sentence that matters — «each step saved as
 * she goes» is only visible when there is something saved. So the capture opens a draft that is
 * half-filled, mid-walk, with its «آخر تحديث» line on screen: which is the state a reader who
 * closed her laptop yesterday actually meets.
 */
test('row 1 — the onboarding wizard resumes a saved draft, with a clickable step list and السابق/التالي', async ({
  page,
}) => {
  await shotAuth(page, SALES);

  await page.route('http://localhost:4000/customers/onboarding-draft', (route) =>
    route.fulfill({
      status: 200,
      json: {
        customerType: 'CORPORATE',
        step: 'documents',
        profile: {
          legalName: 'شركة النور للتجارة ذ.م.م',
          registrationNumber: 'CR-99001',
          taxRegistrationNumber: '5512340',
          registeredAddress: 'عمّان — العبدلي، شارع الملكة رانيا، مبنى ١٤',
          natureOfBusiness: 'تجارة مواد البناء والتوريدات',
          contactPhone: '+962-7-9000-0000',
          contactEmail: 'ops@alnoor.test',
          languagePreference: 'AR',
        },
        ubos: [
          {
            givenName: 'سامي',
            fatherName: 'خالد',
            familyName: 'النور',
            nationalId: '9881012345',
            ownershipPercent: '60',
            isPep: false,
          },
          {
            givenName: 'ريم',
            fatherName: 'خالد',
            familyName: 'النور',
            nationalId: '9921054321',
            ownershipPercent: '40',
            isPep: false,
          },
        ],
        documents: [
          {
            fileName: 'السجل التجاري.pdf',
            paperId: '7a1f0c0d-0000-4000-8000-000000000001',
            classification: 'CONFIDENTIAL',
          },
        ],
        updatedAt: '2026-12-15T09:12:00.000Z',
      },
    }),
  );

  await page.goto('/customers/new');

  /*
   * THE THREE THINGS THE PICTURE HAS TO SHOW, ASSERTED BEFORE IT IS TAKEN.
   *
   * ⛔ Not because the gate can read the picture — it cannot, and says so — but because a capture of
   * a screen that failed to resume would be a photograph of an empty form filed as evidence that a
   * draft resumes. That is message 72's own defect, and the harness only refuses a LOAD error.
   */
  // 1. The draft resumed, on the step she left.
  await expect(page.locator('nav [data-step="documents"]')).toHaveAttribute(
    'aria-current',
    'step',
  );
  // 2. Every step is a real control — none disabled, which is «she can click in any order».
  const steps = page.locator('nav [data-step]');
  await expect(steps).toHaveCount(5);
  /*
   * ⚠️ `anchoredEvaluateAll`, NOT `.evaluateAll` — and `e2e-anchored-reads` is what said so.
   * A bare `evaluateAll` does not auto-wait: before the strip has rendered it answers `[]`, so
   * «none of them is disabled» would be TRUE of a page with no steps on it at all. The assertion
   * this row most needs is the one most easily made vacuous.
   */
  expect(
    await anchoredEvaluateAll(steps, (els) =>
      els.filter((e) => (e as HTMLButtonElement).disabled).length,
    ),
  ).toBe(0);
  // 3. Both of her words are on screen, and the row she typed survived.
  await expect(page.getByTestId('wizard-previous')).toBeVisible();
  await expect(page.getByTestId('wizard-next')).toBeVisible();
  await expect(page.getByTestId('draft-saved-at')).toBeVisible();
  await expect(page.getByText('السجل التجاري.pdf')).toBeVisible();

  await assertLoadedCleanly(page, 'row-01-onboarding-wizard-free-navigation');
});

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════
 * ROW 2 — CONSENTS AND DSRs AS PANES IN THE CUSTOMER FILE.
 *
 * Message 70, verbatim: «consents and DSRs live as tabs in the customer file, with the office-wide
 * queue under «حماية البيانات».»
 *
 * 🔴 THE GATING IS THE HALF THAT HAS TO BE PROVEN IN BOTH DIRECTIONS. Message 71 built the counted
 * tab as a LINK and said why it stopped there: «without building a second, ungated path to rows
 * `/consent` gates». The pane answers that by being gated on the SAME code — and a gate is only
 * worth having if its refusal is tested, so the reader without the code is a test of its own.
 */

const CUSTOMER_ID = 'cust-1';

const CUSTOMER_ROW = {
  id: CUSTOMER_ID,
  prospectId: null,
  customerType: 'INDIVIDUAL',
  legalName: 'أحمد الفلاني',
  givenName: 'أحمد',
  fatherName: null,
  grandfatherName: null,
  familyName: 'الفلاني',
  dateOfBirth: '1988-02-29',
  nationality: 'JO',
  registrationNumber: null,
  taxRegistrationNumber: null,
  registeredAddress: null,
  natureOfBusiness: null,
  languagePreference: 'AR',
  status: 'ACTIVE',
  classification: 'CONFIDENTIAL',
  ownerUserId: 'user-1',
  createdAt: '2026-08-26T00:00:00.000Z',
  updatedAt: '2026-08-26T00:00:00.000Z',
  nationalId: '******2345',
  contactPhone: '***-7890',
  contactEmail: '***@example.test',
  hasOnboardingConsent: true,
};

const CONSENT_ROWS = [
  {
    id: 'cons-1',
    customerId: CUSTOMER_ID,
    insuredPersonId: null,
    leadId: null,
    purpose: 'KYC_AML',
    isMarketing: false,
    granted: true,
    consentTextVersion: 'v1',
    grantedAt: '2026-09-01T00:00:00.000Z',
    withdrawnAt: null,
    isActive: true,
    isForTheContract: true,
    withdrawalRequestedAt: null,
    withdrawalReason: null,
    withdrawnByName: null,
    withdrawalToldOn: null,
    withdrawalToldChannel: null,
    withdrawalToldByName: null,
    createdAt: '2026-09-01T00:00:00.000Z',
    subjectName: 'أحمد الفلاني',
  },
  {
    id: 'cons-2',
    customerId: CUSTOMER_ID,
    insuredPersonId: null,
    leadId: null,
    purpose: 'MARKETING',
    isMarketing: true,
    granted: true,
    consentTextVersion: 'v1',
    grantedAt: '2026-09-01T00:00:00.000Z',
    withdrawnAt: '2026-11-02T00:00:00.000Z',
    isActive: false,
    isForTheContract: false,
    withdrawalRequestedAt: null,
    withdrawalReason: null,
    withdrawnByName: null,
    withdrawalToldOn: null,
    withdrawalToldChannel: null,
    withdrawalToldByName: null,
    createdAt: '2026-09-01T00:00:00.000Z',
    subjectName: 'أحمد الفلاني',
  },
];

const DSR_ROWS = [
  {
    id: 'dsr-1',
    recordNumber: '2026/14',
    requesterCapacity: 'SELF',
    otherSubjectKind: null,
    referredToDpoAt: '2026-12-01T00:00:00.000Z',
    customerId: CUSTOMER_ID,
    insuredPersonId: null,
    type: 'ACCESS',
    status: 'IN_PROGRESS',
    receivedAt: '2026-12-01T00:00:00.000Z',
    identityVerifiedAt: '2026-12-02T00:00:00.000Z',
    slaDueAt: '2026-12-31T00:00:00.000Z',
    accessExtensionAppliedAt: null,
    extensionReason: null,
    retentionScheduleReference: null,
    partialFulfilmentJustification: null,
    closedAt: null,
    dpoHandlerUserId: null,
    processedByUserId: null,
    closedByUserId: null,
    combinedDutyAct: null,
    isOverdue: false,
  },
];

/**
 * Everything the customer file reads, so the screen renders rather than photographing a load error.
 *
 * ⚠️ THE GLOB IS REGISTERED FIRST AND THE SPECIFIC ROUTES LAST — `page.route` matches in REVERSE
 * registration order, and message 72 recorded a `**` glob swallowing a specific route twice in one
 * message.
 *
 * 🔴 AND THAT RULE REACHES ACROSS HELPERS, WHICH IS HOW THE FIRST VERSION OF THESE TESTS FAILED.
 * Every caller must run THIS before `shotAuth`, because `shotAuth` registers a glob route for
 * `/auth/me` — and a
 * catch-all registered after it wins. The symptom was all three tests reporting «This page couldn't
 * load» with the identity tab simply absent: the shell had no reader, so the tree threw and Next's
 * boundary replaced it. ⟶ The glob being first INSIDE this function is not enough; the function
 * itself has to be first.
 *
 * ⚠️ AND THE GLOB IS DESCRIBED RATHER THAN QUOTED ABOVE, because a star followed by a slash
 * CLOSES a block comment — this very paragraph did it on its first draft and `tsc` reported a
 * missing semicolon eight lines below, which is the recorded signature.
 */
async function mockCustomerFile(
  page: Page,
  opts: { consents?: unknown; dsrs?: unknown } = {},
) {
  await page.route('http://localhost:4000/**', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route(`http://localhost:4000/customers/${CUSTOMER_ID}`, (route) =>
    route.fulfill({ status: 200, json: CUSTOMER_ROW }),
  );
  await page.route('http://localhost:4000/consent-records**', (route) =>
    route.fulfill({ status: 200, json: opts.consents ?? CONSENT_ROWS }),
  );
  await page.route('http://localhost:4000/dsr**', (route) =>
    route.fulfill({ status: 200, json: opts.dsrs ?? DSR_ROWS }),
  );
}

/*
 * 🔴 THE THREE WITNESSES ARE MEASURED, NOT CHOSEN — AND THE MEASUREMENT CHANGED THE TESTS.
 *
 * The first version of these tests had the COMPLIANCE OFFICER holding both codes and the SALES
 * OFFICER holding neither, which is what the names suggest. `role-permissions.ts` is generated from
 * the seeded database, and it says the opposite:
 *
 *   SALES_RELATIONSHIP_OFFICER    consent.manage ✓   dsr.log ✓   customer.360-view.read ✓
 *   COMPLIANCE_OFFICER            consent.manage ✗   dsr.log ✓   customer.360-view.read ✓
 *   BRANCH_DEPARTMENT_MANAGER     consent.manage ✗   dsr.log ✗   customer.360-view.read ✓
 *   DATA_PROTECTION_OFFICER       consent.manage ✓   dsr.log ✓   customer.360-view.read ✗
 *
 * ⚠️ So the compliance officer is the ONE-PANE witness rather than the two-pane one, and that is
 * the case worth having: a single `canReadPdplPanes` flag covering both tabs would pass the
 * all-or-nothing tests and fail only this one.
 *
 * ⛔ AND THE DPO IS NOT A WITNESS AT ALL, which is a fact about the seed rather than about this
 * row: the holder of both PDPL codes cannot open a customer file, so these panes are not reachable
 * for them — recorded here because it is the kind of gap a test that picked its role by NAME would
 * have hidden.
 */

test('the customer file takes back every consent the contract does without (PRIV-SOP-04)', async ({
  page,
}) => {
  const marketing = {
    ...CONSENT_ROWS[1],
    id: 'cons-3',
    withdrawnAt: null,
    isActive: true,
  };
  await mockCustomerFile(page, { consents: [CONSENT_ROWS[0], marketing] });
  const sent: unknown[] = [];
  await page.route(
    'http://localhost:4000/consent-records/not-for-contract/withdrawal',
    (route) => {
      sent.push(route.request().postDataJSON());
      return route.fulfill({ status: 201, json: [] });
    },
  );
  await shotAuth(page, ['SALES_RELATIONSHIP_OFFICER']);
  await page.goto(`/customers/${CUSTOMER_ID}?pane=consents`);
  await page.getByTestId('consent-withdraw-all').click();
  await expect(page.getByTestId('consent-all-goes')).toBeVisible();
  await expect(page.getByTestId('consent-all-stays')).toBeVisible();
  await page.getByTestId('consent-withdrawal-save').click();
  await expect(page.getByTestId('consent-withdrawal-panel')).toHaveCount(0);
  expect(sent).toEqual([{ customerId: CUSTOMER_ID, consentIds: ['cons-3'] }]);
});

test('row 2 — a reader holding both codes opens this customer consents and DSRs inside the file', async ({
  page,
}) => {
  await mockCustomerFile(page);
  await shotAuth(page, ['SALES_RELATIONSHIP_OFFICER']);
  await page.goto(`/customers/${CUSTOMER_ID}`);

  const consentsTab = page.locator('[data-tab="consents"]');
  const dsrTab = page.locator('[data-tab="dsr"]');
  await expect(consentsTab).toBeVisible();
  await expect(dsrTab).toBeVisible();

  // ── The consents pane shows this customer rows, and its acts ───────────────────────────
  await consentsTab.click();
  await expect(page.getByTestId('customer-consents-table')).toBeVisible();
  /*
   * ⚠️ TWO ROWS IN DIFFERENT STATES, because a pane rendering only ACTIVE consents would pass a
   * one-row fixture and still be wrong about the register: a withdrawn consent is the row a PDPL
   * reader most needs to see, and it is the row whose acts must NOT be offered.
   */
  await expect(
    page.getByTestId('customer-consents-table').locator('tbody tr'),
  ).toHaveCount(2);
  await expect(page.getByTestId('customer-pane-consents')).toContainText(
    'سارية',
  );
  /*
   * The two-step withdrawal is offered on the ACTIVE row and on that row alone.
   *
   * ⚠️ SCOPED TO THE TABLE since walk finding L9 — the pane also carries the CAPTURE card now,
   * three widgets with controls of their own, because a file with no consent on it is exactly the
   * file a consent most needs taking on. ⛔ Counting every button in the pane would make this
   * assertion about the pane's furniture rather than about which ROW offers a withdrawal.
   */
  await expect(
    page.getByTestId('customer-consents-table').getByRole('button'),
  ).toHaveText([
    'النموذج الورقي',
    'طلب السحب',
    'تأكيد السحب',
    // The withdrawn row: its paper, and that the customer was told.
    'النموذج الورقي',
    'سجّل إبلاغ العميل',
  ]);
  await expect(page.getByTestId('consent-told-cons-2')).toBeVisible();

  // ── The DSR pane shows this customer requests, with the way on to the queue ─────────────
  await dsrTab.click();
  await expect(page.getByTestId('customer-dsr-table')).toBeVisible();
  /*
   * 🔴 THE LINK CARRIES THE CUSTOMER, AND THAT WAS NOT ENOUGH BEFORE THIS ROW. `/dsr` never read
   * `?customerId=` — nor did `/consent`, which the api counted tab has been linking to with one
   * since message 71. Both read it now; this asserts the href the pane builds.
   */
  await expect(page.getByTestId('customer-dsr-queue-link')).toHaveAttribute(
    'href',
    `/dsr?customerId=${CUSTOMER_ID}`,
  );

  /*
   * ⚠️ THE PICTURE IS TAKEN ON THE CONSENTS PANE, back where the acts are. Row 2 names capture and
   * withdraw for consents and names no act for DSRs, so that is the pane whose state a reader has
   * to be able to check — and it is the richer one: two rows, two outcomes, and the two-step
   * withdrawal offered on exactly one of them.
   */
  await consentsTab.click();
  await expect(page.getByTestId('customer-consents-table')).toBeVisible();
  await assertLoadedCleanly(page, 'row-02-customer-file-consents-and-dsr');
});

test('row 2 — the compliance officer holds dsr.log and not consent.manage, and gets exactly one of the two panes', async ({
  page,
}) => {
  /*
   * 🔴 THE CASE A SINGLE FLAG WOULD FAIL. Two codes, two gates, and nothing that reads one and
   * shows both. Measured on the seeded grid rather than assumed from the role name.
   */
  await mockCustomerFile(page);
  await shotAuth(page, ['COMPLIANCE_OFFICER']);
  await page.goto(`/customers/${CUSTOMER_ID}`);

  await expect(page.locator('[data-tab="dsr"]')).toBeVisible();
  await expect(page.locator('[data-tab="consents"]')).toHaveCount(0);

  // And the pane behind the tab they DO hold opens.
  await page.locator('[data-tab="dsr"]').click();
  await expect(page.getByTestId('customer-dsr-table')).toBeVisible();
});

test('row 2 — a reader holding neither code gets neither tab, and cannot reach a pane by URL', async ({
  page,
}) => {
  /*
   * 🔴 THE REFUSAL HALF, AND IT IS TWO ASSERTIONS BECAUSE THERE ARE TWO LAYERS.
   *
   * The TAB absence hides the door; each pane own `&& canRead…` is the lock. `pane` is client
   * state and `?pane=consents` is a value anybody can type, so a test that only checked the strip
   * would pass on a screen whose pane opened to whoever asked for it in the URL.
   *
   * ⚠️ The branch manager is the witness by MEASUREMENT: they hold `customer.360-view.read` and
   * neither PDPL code, so the file opens and the panes do not — the only shape that tests the gate
   * rather than the screen.
   */
  await mockCustomerFile(page);
  await shotAuth(page, ['BRANCH_DEPARTMENT_MANAGER']);
  await page.goto(`/customers/${CUSTOMER_ID}?pane=consents`);

  // The file itself opened — without this the absences below would be true of a blank page.
  await expect(page.locator('[data-tab="identity"]')).toBeVisible();

  await expect(page.locator('[data-tab="consents"]')).toHaveCount(0);
  await expect(page.locator('[data-tab="dsr"]')).toHaveCount(0);
  await expect(page.getByTestId('customer-pane-consents')).toHaveCount(0);
  await expect(page.getByTestId('customer-dsr-table')).toHaveCount(0);
});

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════
 * ROW 3 — THE NATIONAL-ID REVEAL IS AN ACTION IN THE FILES, NOT A SIDEBAR ITEM.
 *
 * Message 70, verbatim: «national-ID reveal becomes an action inside the customer and employee
 * files, not a sidebar item.» Her walk: «مش حاسة انو موقعها هون بالقائمة الجانبية».
 *
 * 🔴 ROW 3 SAYS TO REMOVE THE SIDEBAR ITEM «ONLY WHEN BOTH PATHS WORK, PROVEN BY ROLE NAME», so
 * that is exactly what this asserts — the two paths and the absence, with the roles named:
 *
 *   PATH A, in the file. Already shipped and already covered: `customers.spec.ts` and
 *   `employees.spec.ts` each prove the compliance officer gets the real value from the record.
 *
 *   PATH B, the narrow search, for the one reader who CANNOT open the employee file —
 *   `employee.national-id.reveal` is held by a role with no `employee.read`. It was a destination
 *   of its own; it is what `/employees` renders for that reader now (decision 170 ruling 1).
 *
 *   THE ABSENCE. No sidebar entry anywhere offers the reveal, for either role.
 */

/**
 * Every link the rail renders, read off the DOM rather than off `destinations.ts`.
 *
 * ⚠️ ANCHORED ON `main`, NOT ON THE FIRST LINK. The rail's first anchor is inside a collapsed
 * group and reports HIDDEN, so anchoring on it refused the read with «nothing to anchor on» — a
 * guard doing its job about the wrong element. `main` is the thing whose presence means the page
 * rendered, and if the rail then has no links the assertions below fail rather than pass emptily.
 */
async function railHrefs(page: Page): Promise<string[]> {
  return anchoredEvaluateAll(
    page.locator('nav a[href]'),
    (els) => els.map((e) => (e as HTMLAnchorElement).getAttribute('href') ?? ''),
    page.getByRole('main'),
  );
}

test('row 3 — the reveal has no sidebar destination, and the compliance officer door is the employee screen', async ({
  page,
}) => {
  await page.route('http://localhost:4000/**', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await shotAuth(page, ['COMPLIANCE_OFFICER']);
  await page.route('http://localhost:4000/employees/search**', (route) =>
    route.fulfill({
      status: 200,
      json: [
        {
          id: 'emp-7',
          fullName: 'سامية رشيد الزعبي',
          fullNameEn: 'Samia Rashid Al-Zoubi',
          position: 'موظفة اكتتاب',
          isCurrentEmployee: true,
        },
      ],
    }),
  );

  await page.goto('/employees');

  /*
   * 🔴 PATH B. The compliance officer holds `employee.national-id.reveal` and NOT `employee.read`,
   * so this screen gives them the narrow search rather than the register — and rather than the
   * register's own refusal, which is what they met before row 3 if they typed the URL.
   */
  await expect(page.getByTestId('employee-reveal-search')).toBeVisible();

  /*
   * ⛔ AND NOT THE REGISTER. Asserted because the obvious way to «open the screen to them» is an
   * any-of on the route alone, which would hand a role with no `employee.read` a list of every
   * member of staff — the opposite of what the narrow search exists for.
   */
  await expect(page.locator('[data-pipeline="employees"]')).toHaveCount(0);

  // The search works end to end from here, which is the whole of path B.
  /*
   * ⚠️ `data-testid`, NOT A LABEL — the capture runs in ARABIC (decision 199), so an English
   * `getByLabel('Employee name')` times out and reads exactly like a search box that is not there.
   * The recorded `/regulatory-compliance` lesson, for the second time in this message.
   */
  await page.getByTestId('emp-reveal-term').fill('Al-Zoubi');
  await page.getByTestId('emp-reveal-search').click();
  await expect(page.getByTestId('emp-reveal-results')).toBeVisible();

  /*
   * ⛔ THE ABSENCE, READ OFF THE RAIL ITSELF. `destinations.ts` is the source and a test that read
   * IT would pass on a map nothing renders; these are the hrefs on screen for this reader.
   */
  const hrefs = await railHrefs(page);
  expect(hrefs.filter((h) => h.includes('reveal'))).toEqual([]);
  // And the door that replaces it IS on the rail for this role, which is the half that makes the
  // removal safe rather than merely tidy.
  expect(hrefs).toContain('/employees');

  await assertLoadedCleanly(page, 'row-03-reveal-is-an-action-not-a-destination');
});

test('row 3 — the administrator keeps the register, and the reveal is nowhere on their rail either', async ({
  page,
}) => {
  /*
   * ⚠️ THE SECOND ROLE IS WHAT MAKES THE ABSENCE A FACT RATHER THAN A SIDE EFFECT OF ONE GRANT.
   * BRANCH_DEPARTMENT_MANAGER holds `employee.read` and not the reveal — the mirror image — so a
   * rail that still carried a reveal destination for anybody would show it here.
   */
  await page.route('http://localhost:4000/**', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await shotAuth(page, ['BRANCH_DEPARTMENT_MANAGER']);
  await page.goto('/employees');

  /*
   * ⚠️ A POSITIVE ASSERTION FIRST — `e2e-anchored-reads` refused the first version of this test and
   * was right: a bare `toHaveCount(0)` is satisfied just as well by a page that never rendered, so
   * it cannot tell «correctly withheld» from «blank». The rail is what must be there.
   */
  await expect(page.getByRole('main')).toBeVisible();

  // They get the register, not the search — path A's reader, unchanged.
  await expect(page.getByTestId('employee-reveal-search')).toHaveCount(0);

  const hrefs = await railHrefs(page);
  expect(hrefs.filter((h) => h.includes('reveal'))).toEqual([]);
  expect(hrefs).toContain('/employees');
});

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════
 * ROW 4 — THE OFFICE ADMINISTRATOR ADDS AN INSURER.
 *
 * Message 70, verbatim: «measure whether the office–insurer relationship can be created from the
 * UI. If it is built and hidden, surface it as «+ إضافة شركة تأمين» on the company directory.»
 *
 * 🔴 IT WAS BUILT AND HIDDEN, AND «HIDDEN» IS LITERAL. Measured on the seeded grid,
 * OFFICE_ADMINISTRATOR holds `insurer.create`; `POST /insurers` shipped with the insurer CRUD
 * batch; and `/insurers` carried a control for it — as a bare `<Link>` INSIDE THE FILTER BAR,
 * between the search box and the search button. Her walk: «بس في بحث ما في طريقة أضيف اي شركة».
 *
 * ⟶ So this asserts the three things that were wrong: the action is NAMED with her words, it is at
 *   the TOP EDGE rather than in the filter row, and it is on the DIRECTORY — the screen a reader is
 *   on when they decide they want a company.
 */

const DIRECTORY_PAGE = {
  items: [
    {
      directoryKey: 'dir-1',
      name: 'Jordan Insurance Company',
      nameAr: 'الشركة الأردنية للتأمين',
      structure: 'CONVENTIONAL',
      companyPhone: '+962-6-5000-000',
      companyEmail: 'info@jicjo.test',
      companyWebsite: 'https://jicjo.test',
      companyCorrespondenceAddress: 'عمّان — شارع الملك حسين',
      lines: [{ code: 'MOTOR', nameEn: 'Motor', nameAr: 'المركبات' }],
    },
  ],
  total: 1,
  page: 0,
  pageSize: 25,
};

async function mockDirectory(page: Page) {
  await page.route('http://localhost:4000/**', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route('http://localhost:4000/insurer-directory**', (route) =>
    route.fulfill({ status: 200, json: DIRECTORY_PAGE }),
  );
  await page.route('http://localhost:4000/insurance-lines**', (route) =>
    route.fulfill({
      status: 200,
      json: [{ id: 'l-1', code: 'MOTOR', nameEn: 'Motor', nameAr: 'المركبات' }],
    }),
  );
}

test('row 4 — the office administrator gets «+ إضافة شركة تأمين» at the top edge of the company directory', async ({
  page,
}) => {
  await mockDirectory(page);
  await shotAuth(page, ['OFFICE_ADMINISTRATOR']);
  await page.goto('/insurer-directory');

  const add = page.getByTestId('insurer-directory-add');
  await expect(add).toBeVisible();
  // Her words, byte for byte — the name says the act (195/2), not «+ جديد».
  await expect(add).toHaveText('+ إضافة شركة تأمين');

  /*
   * ⛔ AT THE TOP EDGE, NOT IN THE FILTER ROW — which is the whole finding. Asserted by GEOMETRY
   * rather than by markup: a test that checked which element contains it would pass the day
   * somebody moves the filter bar above the header. The control must sit above the search box.
   */
  const addBox = await add.boundingBox();
  const searchBox = await page.locator('[data-filter-bar]').boundingBox();
  expect(addBox).not.toBeNull();
  expect(searchBox).not.toBeNull();
  expect(addBox!.y).toBeLessThan(searchBox!.y);

  await assertLoadedCleanly(page, 'row-04-add-an-insurer-from-the-directory');
});

test('row 4 — a reader without insurer.create gets no add control on either insurer screen', async ({
  page,
}) => {
  /*
   * ⚠️ THE WITNESS IS MEASURED: SALES_RELATIONSHIP_OFFICER holds `insurer.read` and
   * `insurer.directory.read` and NOT `insurer.create`, so both screens open for them and neither
   * offers the act. A control that 403s on press is the dead control the frontend directive rules
   * out, and it is also how this capability looked before row 4 — present and unusable to find.
   */
  await mockDirectory(page);
  await shotAuth(page, ['SALES_RELATIONSHIP_OFFICER']);

  await page.goto('/insurer-directory');
  await expect(page.getByRole('main')).toBeVisible();
  await expect(page.getByTestId('insurer-directory-add')).toHaveCount(0);

  await page.goto('/insurers');
  await expect(page.getByRole('main')).toBeVisible();
  await expect(page.getByTestId('insurer-add')).toHaveCount(0);
});

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════
 * ROW 5 — THE DIRECTORY CARD OPENS A DETAIL PANEL.
 *
 * Message 70, verbatim: «company (directory card opens a detail panel: e-mails and website as
 * links, every value labelled)», and her walk in full:
 *
 *   «دليل الشركات بدي اياه كل كارت لشركة صح بس لما اضغط ع وحدة منهم تظهرلي شاشة أكبر فيها كل
 *   المعلومات بخط أوضح و فيو كل المعلومات بشكل مرتب و هاي القيمة لشو يعني يكون محطوط عناوين بريد
 *   الكتروني موقع الشركة الالكتروني و يكون رابط اضغط عليه يفتحلي الموقع»
 *
 * 🔴 «هاي القيمة لشو» WAS LITERALLY TRUE OF THE MARKUP. The card drew the three contact values as a
 * bare bullet list — a phone number, an address and a URL under one another, nothing saying which
 * was which. So «every value labelled» is the assertion, and it is made on the LABEL being the
 * accessible name of the value rather than merely being present somewhere nearby.
 */

const DIRECTORY_ONE = {
  items: [
    {
      directoryKey: 'dir-1',
      name: 'Jordan Insurance Company',
      nameAr: 'الشركة الأردنية للتأمين',
      structure: 'CONVENTIONAL',
      companyPhone: '+962-6-5000-000',
      companyEmail: 'info@jicjo.test',
      companyWebsite: 'https://jicjo.test',
      companyCorrespondenceAddress: 'عمّان — شارع الملك حسين، مبنى ٣٢',
      lines: [
        { code: 'MOTOR', nameEn: 'Motor', nameAr: 'المركبات' },
        { code: 'MEDICAL', nameEn: 'Medical', nameAr: 'الطبي' },
      ],
    },
  ],
  total: 1,
  page: 0,
  pageSize: 25,
};

async function mockOneCompany(page: Page, entry = DIRECTORY_ONE) {
  await page.route('http://localhost:4000/**', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route('http://localhost:4000/insurer-directory**', (route) =>
    route.fulfill({ status: 200, json: entry }),
  );
  await page.route('http://localhost:4000/insurance-lines**', (route) =>
    route.fulfill({
      status: 200,
      json: [{ id: 'l-1', code: 'MOTOR', nameEn: 'Motor', nameAr: 'المركبات' }],
    }),
  );
}

test('row 5 — pressing a directory card opens a panel where every value is labelled and the contacts are links', async ({
  page,
}) => {
  await mockOneCompany(page);
  await shotAuth(page, ['OFFICE_ADMINISTRATOR']);
  await page.goto('/insurer-directory');

  // ⚠️ THE CARD IS A CONTROL, which is the half decision 195 ruling 2 asks for and the `<article>`
  // did not have. Pressed by role, so a card that merely responds to a click would not satisfy it.
  const card = page.getByRole('button', { name: /الشركة الأردنية للتأمين/ });
  await expect(card).toBeVisible();
  await card.click();

  const panel = page.getByTestId('insurer-directory-panel');
  await expect(panel).toBeVisible();

  /*
   * 🔴 EVERY VALUE LABELLED, AND THE ASSERTION IS ON THE PAIRING RATHER THAN ON THE WORDS BEING
   * SOMEWHERE ON SCREEN. A `<dl>` associates each `<dt>` with the `<dd>` that follows it, so this
   * reads the rendered pairs and compares them — which a test that merely looked for «الهاتف»
   * anywhere in the panel could not do, and which would pass on a panel whose labels had all
   * drifted one row down.
   */
  const pairs = await anchoredEvaluateAll(
    panel.locator('dt'),
    (els) =>
      els.map((dt) => [
        (dt.textContent ?? '').trim(),
        ((dt.nextElementSibling as HTMLElement | null)?.textContent ?? '').trim(),
      ]),
    panel,
  );
  const byLabel = Object.fromEntries(pairs);
  expect(byLabel['الهاتف']).toBe('+962-6-5000-000');
  expect(byLabel['البريد الإلكتروني']).toBe('info@jicjo.test');
  expect(byLabel['الموقع']).toBe('https://jicjo.test');
  expect(byLabel['عنوان المراسلات']).toBe('عمّان — شارع الملك حسين، مبنى ٣٢');
  // The label follows the NAME, not the reader: an Arabic reader gets the English name here.
  expect(byLabel['الاسم القانوني (إنجليزي)']).toBe('Jordan Insurance Company');
  expect(byLabel['فروع التأمين']).toBe('المركبات · الطبي');

  /*
   * ⛔ AND THE TWO CONTACTS ARE REAL LINKS WITH THE RIGHT SCHEME. `mailto:` for an address and
   * `tel:` for a number — a value that merely LOOKS like an email is the thing her sentence asks to
   * stop: «و يكون رابط اضغط عليه يفتحلي الموقع».
   */
  await expect(panel.getByRole('link', { name: 'info@jicjo.test', exact: true })).toHaveAttribute(
    'href',
    'mailto:info@jicjo.test',
  );
  await expect(panel.getByRole('link', { name: '+962-6-5000-000', exact: true })).toHaveAttribute(
    'href',
    'tel:+962-6-5000-000',
  );
  const site = panel.getByRole('link', { name: 'https://jicjo.test', exact: true });
  await expect(site).toHaveAttribute('href', 'https://jicjo.test');
  // ⚠️ A directory URL is a string ANOTHER office typed, so the opened page gets no handle on this
  // window and this product's URL stays out of its referrer.
  await expect(site).toHaveAttribute('rel', 'noopener noreferrer');

  await assertLoadedCleanly(page, 'row-05-directory-card-detail-panel');
});

test('row 5 — a website with no scheme is shown and NOT linked, because a bare host is a relative path', async ({
  page,
}) => {
  /*
   * 🔴 THE CASE THAT LOOKS LIKE A MISSING FEATURE AND IS A REFUSAL.
   *
   * «jicjo.test» as an `href` is a RELATIVE path: the browser resolves it against this app and
   * navigates to `/insurer-directory/jicjo.test`. A link that silently goes somewhere else INSIDE
   * the product is worse than plain text — so the value is shown and not linked, and this is the
   * test that stops somebody «fixing» it by linking everything.
   */
  await mockOneCompany(page, {
    ...DIRECTORY_ONE,
    items: [{ ...DIRECTORY_ONE.items[0]!, companyWebsite: 'jicjo.test' }],
  });
  await shotAuth(page, ['OFFICE_ADMINISTRATOR']);
  await page.goto('/insurer-directory');
  await page.getByRole('button', { name: /الشركة الأردنية للتأمين/ }).click();

  const panel = page.getByTestId('insurer-directory-panel');
  await expect(panel).toContainText('jicjo.test');
  /*
   * 🔴 `exact: true`, AND WITHOUT IT THIS ASSERTION WAS ABOUT THE WRONG ELEMENT.
   *
   * Playwright's `getByRole(..., { name })` matches a SUBSTRING by default, so «jicjo.test»
   * resolved to the EMAIL link — `info@jicjo.test` contains it. The absence read as present and
   * the test failed on a correct product; the same matcher would have PASSED a real regression had
   * the two strings been the other way round, which is the costlier direction of one trap.
   */
  await expect(
    panel.getByRole('link', { name: 'jicjo.test', exact: true }),
  ).toHaveCount(0);
});

test('row 5 — «+ إضافة شركة تأمين» inside the panel carries the company name to the create form', async ({
  page,
}) => {
  /*
   * ⚠️ THIS IS WHAT MAKES THE PANEL'S BUTTON DIFFERENT FROM THE HEADER'S. `POST /insurers` accepts
   * either an `insurerMasterId` or the `legalName` + `legalNameAr` PAIR, and a directory entry
   * carries exactly that pair — so «I want this one» becomes a create form with the company already
   * named, rather than a blank one the reader retypes.
   */
  await mockOneCompany(page);
  await shotAuth(page, ['OFFICE_ADMINISTRATOR']);
  await page.goto('/insurer-directory');
  await page.getByRole('button', { name: /الشركة الأردنية للتأمين/ }).click();
  await page.getByTestId('insurer-directory-panel-add').click();

  /*
   * 🔴 THE DIRECTORY KEY TRAVELS NOW — ROW 23 (walk finding A4), MESSAGE 77.
   *
   * The url reads `?directoryKey=dir-1&legalName=…`: message 74 row 5's own comment said
   * «`directoryKey` is NOT sent and could not be», every clause true and the conclusion wrong,
   * and the form now goes and fetches the company's own facts with it.
   *
   * ⚠️ So the CLAIM is asserted rather than the exact string: the reader lands on the local
   * registration path carrying this company's key and its name. ⛔ An exact url also pins the
   * ORDER of query parameters, which nothing promises.
   */
  await expect(page).toHaveURL(/\/insurers\/new\?/);
  await expect(page).toHaveURL(/directoryKey=dir-1/);
  await expect(page).toHaveURL(/legalName=Jordan\+Insurance\+Company/);
  // And the form arrives filled, on the LOCAL path — the reader already chose a named company, so
  // landing them on the catalogue picker would make them choose it again.
  await expect(page.getByLabel('الاسم القانوني (إنجليزي)')).toHaveValue(
    'Jordan Insurance Company',
  );
  await expect(page.getByLabel('الاسم القانوني (عربي)')).toHaveValue(
    'الشركة الأردنية للتأمين',
  );
});

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════
 * ROW 6 — THE OFFICE MAILBOX CONNECTION SCREEN.
 *
 * Message 70, verbatim: «build the office mailbox connection screen completely; it activates when
 * there is a public address. Say in the report exactly what is waiting on hosting.»
 *
 * Her walk: «بريد المكتب الشاشة مش مرتبة و مش واضحة و مش معروف كيف المستخدم رح يربط البريد أصلا
 * بدنا ux اوضح لهاي الشاشة».
 *
 * 🔴 THE CAPABILITY WAS COMPLETE AND THE SCREEN WAS NOT. Measured: the api has read, authorize-url,
 * connect, verify, test and revoke; the flow runs end to end and `email-integration.spec.ts` has
 * walked it since it shipped. What the screen lacked was ORGANISATION — thirteen raw controls, and
 * a mailbox that CANNOT SEND rendered as «connected, with a note underneath».
 *
 * ⟶ Row 6's own wording is «shows its state (not connected · connected · failing, with what to
 *   do)», so that is what these assert: three states, each named, each carrying its next act.
 */

const EMAIL_DISCONNECTED = {
  connected: false,
  provider: null,
  connectedEmail: null,
  status: null,
  connectedAt: null,
  lastSucceededAt: null,
  lastFailedAt: null,
  lastError: null,
};

const EMAIL_CONNECTED = {
  connected: true,
  provider: 'MICROSOFT365',
  connectedEmail: 'broker@office.test',
  status: 'ACTIVE',
  connectedAt: '2026-12-01T00:00:00.000Z',
  lastSucceededAt: '2026-12-14T00:00:00.000Z',
  lastFailedAt: null,
  lastError: null,
};

/**
 * ⚠️ `status: 'ERROR'` AND A `lastError`, WHICH ARE TWO DIFFERENT FACTS.
 *
 * The screen derives «failing» from the STORED STATUS, never from `lastError` being set — that
 * string survives a recovery, so a mailbox that failed last Tuesday and sends fine today still
 * carries it. The third test below is the one that proves the derivation.
 */
const EMAIL_FAILING = {
  ...EMAIL_CONNECTED,
  status: 'ERROR',
  lastFailedAt: '2026-12-15T06:00:00.000Z',
  lastError: 'AADSTS70000: consent was revoked by an administrator',
};

async function mockEmail(page: Page, status: unknown) {
  await page.route('http://localhost:4000/**', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route('http://localhost:4000/admin/email-integration', (route) =>
    route.fulfill({ status: 200, json: status }),
  );
}

test('row 6 — a mailbox that cannot send is a THIRD state, named, with the two acts in order', async ({
  page,
}) => {
  await mockEmail(page, EMAIL_FAILING);
  await shotAuth(page, ['OFFICE_ADMINISTRATOR']);
  await page.goto('/settings/email');

  /*
   * 🔴 THE STATE IS NAMED, WHERE IT USED TO BE A FOOTNOTE. The screen had every fact — the api sets
   * `status: 'ERROR'` when the provider rejects the stored credential — and printed the provider's
   * complaint UNDER the connected address. A mailbox that cannot send is not a connected one.
   */
  const failing = page.getByTestId('email-failing');
  await expect(failing).toBeVisible();
  // ⚠️ It names VERIFY first and reconnection second, which is the order the acts have to happen
  // in: a transient rejection clears without anybody re-granting consent.
  await expect(failing).toContainText('افحص الاتصال أولاً');

  /*
   * ⛔ AND THE PRIMARY CONTROL FOLLOWS THE SENTENCE. A sentence saying «verify first» beside two
   * identical buttons has told the reader nothing they can act on.
   */
  await expect(page.getByTestId('email-verify')).toHaveAttribute(
    'data-variant',
    'primary',
  );

  await assertLoadedCleanly(page, 'row-06-office-mailbox-three-states');
});

test('row 6 — a connected mailbox that works is NOT shown as failing', async ({
  page,
}) => {
  /*
   * The other direction, and it is the one that makes the first test worth having: a screen that
   * rendered the failing block unconditionally would pass every assertion above and tell every
   * office its mailbox is broken.
   */
  await mockEmail(page, EMAIL_CONNECTED);
  await shotAuth(page, ['OFFICE_ADMINISTRATOR']);
  await page.goto('/settings/email');

  await expect(page.getByTestId('email-connected')).toBeVisible();
  await expect(page.getByTestId('email-failing')).toHaveCount(0);
  // And verify is the ordinary secondary when there is nothing to fix.
  await expect(page.getByTestId('email-verify')).toHaveAttribute(
    'data-variant',
    'secondary',
  );
});

test('row 6 — a mailbox that RECOVERED is not marked broken by a stale lastError', async ({
  page,
}) => {
  /*
   * 🔴 THE DERIVATION, ASSERTED DIRECTLY. `lastError` is the provider's own complaint and it
   * SURVIVES a recovery — the api clears `status` and leaves the string. Keying «failing» on the
   * string being present would mark a working mailbox as broken for ever, and no amount of
   * re-testing the first two cases would catch it.
   */
  await mockEmail(page, {
    ...EMAIL_CONNECTED,
    lastFailedAt: '2026-12-09T06:00:00.000Z',
    lastError: 'AADSTS70000: consent was revoked by an administrator',
  });
  await shotAuth(page, ['OFFICE_ADMINISTRATOR']);
  await page.goto('/settings/email');

  await expect(page.getByTestId('email-connected')).toBeVisible();
  await expect(page.getByTestId('email-failing')).toHaveCount(0);
  // The complaint is still SHOWN — it is the only thing that says why sending once stopped.
  await expect(page.getByTestId('email-last-error')).toBeVisible();
});

test('row 6 — not connected is the third state, and it names the one action that fills it', async ({
  page,
}) => {
  await mockEmail(page, EMAIL_DISCONNECTED);
  await shotAuth(page, ['OFFICE_ADMINISTRATOR']);
  await page.goto('/settings/email');

  await expect(page.getByTestId('email-empty')).toBeVisible();
  await expect(page.getByTestId('email-failing')).toHaveCount(0);
  // The act that fills it is on screen, which is what «with what to do» means for this state.
  await expect(page.getByTestId('email-begin')).toBeVisible();
});

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════
 * ROW 7a — SECTORS. «already a pick-list; re-measured against the census rather than inherited.»
 *
 * 🔴 WHY A ROW AT ALL FOR SOMETHING ALREADY BUILT. Message 74's whole premise is that a gate went
 * green about a list shorter than the message, so «it was already done» is the one claim this
 * message may not inherit. ⟶ The census now reports it, and this re-measures the thing the census
 * reports: twenty-one ISIC Rev.4 sections, A to U, in a searchable picker.
 *
 * ⛔ AND ITS VALUES LIVE IN CODE RATHER THAN IN A REFERENCE TABLE, WHICH IS CORRECT HERE AND IS NOT
 * THE DEFAULT. Row 7 sub-point 2 asks for these lists «seeded as reference data (provider-
 * maintained, retire-able)» — because a bank register changes with every merger and licence. ISIC
 * sections do not: a section is not added without a revision of the standard, and `isic-sections.ts`
 * says so in its own header. ⚠️ The distinction is the one the census makes for the eight selects
 * whose options are literal: a list frozen in a release is a defect ONLY when the list moves.
 */

test('row 7a — the sector is a searchable picker over all twenty-one ISIC sections, found by code', async ({
  page,
}) => {
  await page.route('http://localhost:4000/**', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  /*
   * ⚠️ THE FORM ONLY EXISTS FOR A CHOSEN LEAD, and that is the screen being right rather than an
   * obstacle: without `?leadId=` it says «لم يتم اختيار عميل محتمل» and sends the reader back to
   * the pipeline, because a qualification record with nothing to qualify is not a thing. The first
   * run of this test photographed exactly that sentence.
   */
  await page.route('http://localhost:4000/leads/lead-1', (route) =>
    route.fulfill({
      status: 200,
      json: {
        id: 'lead-1',
        fullName: 'شركة البناء الحديث',
        email: 'info@modern.test',
        phone: '+962-7-9111-1111',
        status: 'QUALIFIED',
        source: 'REFERRAL',
        createdAt: '2026-11-01T00:00:00.000Z',
      },
    }),
  );
  await shotAuth(page, ['SALES_RELATIONSHIP_OFFICER']);
  await page.goto('/prospects/new?leadId=lead-1');

  const sector = page.getByTestId('prospect-sector');
  await expect(sector).toBeVisible();

  /*
   * ⚠️ TWENTY-ONE, ASSERTED AS A NUMBER. «It is a picker» would pass on a picker offering three
   * sections, and the whole point of a classification is that it is complete — a broker whose
   * customer is in section U and cannot find it is back to free text.
   */
  await openDropdown(sector);
  await expect(sector.locator('[data-pick-option]')).toHaveCount(21);

  /*
   * 🔴 AND THE CODE LETTER IS SEARCHABLE, which is the half a count cannot show. `PickList` searches
   * the detail line as well as the label, so a reader who knows the office files things under «K»
   * finds financial activities by typing it — and that is the reason the letter is rendered at all.
   */
  await sector.locator('[data-pick-search]').fill('K');
  /*
   * ⚠️ ASSERTED AS A NARROWING, not as «K appears». Every section's letter is on screen before the
   * search, so «contains K» was true of the unfiltered list too — an assertion satisfied by the
   * thing it was meant to prove changed.
   */
  await expect(sector.locator('[data-pick-option]')).toHaveCount(1);

  await assertLoadedCleanly(page, 'row-07a-sector-isic-picker');
});

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════
 * ROW 7b — COMPANY SIZES.
 *
 * 🔴 AND THE THRESHOLDS ARE NOT OURS, WHICH IS THE WHOLE SHAPE OF THIS ROW. The products
 * instruction art. 2/ب: «يعتمد تعريف كل من المنشأة المتناهية الصغر والمنشأة الصغيرة وفقاً لما جاء
 * في تعميم البنك المركزي رقم (2513/3/28) تاريخ 2026/2/3» — the instrument DEFERS the definition to
 * a Central Bank circular that is not in this repository.
 *
 * ⟶ So the table carries the four tier NAMES, each row's description says whose the threshold is,
 *   and no headcount is invented. ⛔ A band stated as «1–4 employees» here would be the over-claim
 *   message 73 recorded on the durations screen, enforced this time.
 */

const SIZE_BANDS = [
  {
    id: 'bs-1',
    code: 'MICRO',
    nameEn: 'Micro enterprise',
    nameAr: 'منشأة متناهية الصغر',
    descriptionAr:
      'أصغر فئات المنشآت. ⛔ وحدُّها ليس هنا: المادة 2/ب تُحيل التعريف إلى تعميم البنك المركزي رقم (2513/3/28).',
  },
  {
    id: 'bs-2',
    code: 'SMALL',
    nameEn: 'Small enterprise',
    nameAr: 'منشأة صغيرة',
    descriptionAr: 'الفئة التي تلي المتناهية الصغر. ⛔ وحدُّها مُحال إلى تعميم البنك المركزي.',
  },
  {
    id: 'bs-3',
    code: 'MEDIUM',
    nameEn: 'Medium enterprise',
    nameAr: 'منشأة متوسطة',
    descriptionAr: 'الفئة بين الصغيرة والكبرى. ⚠️ ولا تسمّيها المادة 2/ب صراحةً.',
  },
  {
    id: 'bs-4',
    code: 'LARGE',
    nameEn: 'Large enterprise',
    nameAr: 'منشأة كبرى',
    descriptionAr: 'أكبر فئات المنشآت. ⚠️ من النصّ الإرشادي على شاشة التأهيل.',
  },
];

async function mockProspectForm(page: Page, sizes: unknown = SIZE_BANDS) {
  await page.route('http://localhost:4000/**', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route('http://localhost:4000/leads/lead-1', (route) =>
    route.fulfill({
      status: 200,
      json: {
        id: 'lead-1',
        fullName: 'شركة البناء الحديث',
        email: 'info@modern.test',
        phone: '+962-7-9111-1111',
        status: 'QUALIFIED',
        source: 'REFERRAL',
        createdAt: '2026-11-01T00:00:00.000Z',
      },
    }),
  );
  await page.route(
    'http://localhost:4000/reference-data/business-sizes',
    (route) => route.fulfill({ status: 200, json: sizes }),
  );
}

test('row 7b — the size band is a picker over four bands, each carrying whose the threshold is', async ({
  page,
}) => {
  await mockProspectForm(page);
  await shotAuth(page, ['SALES_RELATIONSHIP_OFFICER']);
  await page.goto('/prospects/new?leadId=lead-1');

  const size = page.getByTestId('prospect-business-size');
  await expect(size).toBeVisible();
  await openDropdown(size);
  await expect(size.locator('[data-pick-option]')).toHaveCount(4);

  /*
   * 🔴 THE DESCRIPTION IS ON SCREEN, AND IT IS THE REASON THIS LIST EXISTS AT ALL. A band shown as
   * a bare word («منشأة صغيرة») tells a reader nothing about where the line falls — and the line is
   * the Central Bank's, not ours. ⛔ The assertion names the CIRCULAR rather than just «a
   * description is present», because the sentence that matters is the one that defers.
   */
  await expect(size).toContainText('2513/3/28');

  await assertLoadedCleanly(page, 'row-07b-business-size-picker');
});

test('row 7b — an empty register leaves the field typable rather than unfillable', async ({
  page,
}) => {
  /*
   * ⚠️ THE `bankName` CALL, AND IT IS NOT DEFENSIVE CLUTTER. A closed list over a register nobody
   * populated is a field a reader cannot fill AT ALL, and the api accepts any string — so the
   * honest behaviour for a reference list that may be empty is to fall back to the typing it
   * replaced. ⛔ This is also what stops the picker becoming a reason the screen cannot be used on
   * a database seeded before row 7b.
   */
  await mockProspectForm(page, []);
  await shotAuth(page, ['SALES_RELATIONSHIP_OFFICER']);
  await page.goto('/prospects/new?leadId=lead-1');

  /*
   * ⚠️ THE POSITIVE FIRST — `e2e-anchored-reads` refused this test and was right: «the picker is
   * absent» is satisfied just as well by a page that never rendered. The FALLBACK being on screen
   * is the thing that proves both halves at once.
   */
  const fallback = page.locator('#prospect-business-size-text');
  await expect(fallback).toBeVisible();
  await expect(page.getByTestId('prospect-business-size')).toHaveCount(0);
  await fallback.fill('منشأة متوسطة');
  await expect(fallback).toHaveValue('منشأة متوسطة');
});

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════
 * ROW 7c — CITIES, AS TWO LEVELS.
 *
 * Row 7c, verbatim: «a closed governorate list would drop العبدلي» was your reason for leaving it
 * free text. Then two levels: governorate (pick-list, the twelve) and area (free text). Do not
 * leave the governorate free.»
 *
 * 🔴 AND THE OLD OBJECTION WAS RIGHT ABOUT THE WRONG LEVEL. العبدلي is an AREA of Amman, not a
 * governorate — so «a closed list would drop it» is true of a ONE-level answer and says nothing
 * about picking the level that is closed. Jordan has twelve governorates and `City` has held all
 * twelve since it was seeded.
 */

const GOVERNORATES = [
  { id: 'c-1', code: 'AMMAN', nameEn: 'Amman', nameAr: 'عمّان' },
  { id: 'c-2', code: 'IRBID', nameEn: 'Irbid', nameAr: 'إربد' },
  { id: 'c-3', code: 'ZARQA', nameEn: 'Zarqa', nameAr: 'الزرقاء' },
  { id: 'c-4', code: 'BALQA', nameEn: 'Balqa', nameAr: 'البلقاء' },
  { id: 'c-5', code: 'MAFRAQ', nameEn: 'Mafraq', nameAr: 'المفرق' },
  { id: 'c-6', code: 'KARAK', nameEn: 'Karak', nameAr: 'الكرك' },
  { id: 'c-7', code: 'JERASH', nameEn: 'Jerash', nameAr: 'جرش' },
  { id: 'c-8', code: 'MADABA', nameEn: 'Madaba', nameAr: 'مادبا' },
  { id: 'c-9', code: 'AJLOUN', nameEn: 'Ajloun', nameAr: 'عجلون' },
  { id: 'c-10', code: 'AQABA', nameEn: 'Aqaba', nameAr: 'العقبة' },
  { id: 'c-11', code: 'MAAN', nameEn: "Ma'an", nameAr: 'معان' },
  { id: 'c-12', code: 'TAFILAH', nameEn: 'Tafilah', nameAr: 'الطفيلة' },
];

test('row 7c — the governorate is picked from the twelve and the area is still typed', async ({
  page,
}) => {
  await mockProspectForm(page);
  await page.route('http://localhost:4000/reference-data/cities', (route) =>
    route.fulfill({ status: 200, json: GOVERNORATES }),
  );
  await shotAuth(page, ['SALES_RELATIONSHIP_OFFICER']);
  await page.goto('/prospects/new?leadId=lead-1');

  // ── the level that IS closed ───────────────────────────────────────────────────────────
  const governorate = page.getByTestId('prospect-location');
  await expect(governorate).toBeVisible();
  await openDropdown(governorate);
  await expect(governorate.locator('[data-pick-option]')).toHaveCount(12);

  /*
   * ⛔ AND THE LEVEL THAT IS NOT. العبدلي is the owner's own example of what a closed list would
   * lose — so the test types it, into the field that exists for exactly that. A row 7c that picked
   * the governorate and then ALSO closed the area would have thrown away the thing the original
   * objection was protecting.
   */
  const area = page.locator('#prospect-location-area');
  await expect(area).toBeVisible();
  await area.fill('العبدلي');
  await expect(area).toHaveValue('العبدلي');

  await assertLoadedCleanly(page, 'row-07c-governorate-and-area');
});

test('row 7c — both levels reach the api, as two fields', async ({ page }) => {
  /*
   * ⚠️ THE WIRE IS THE ASSERTION. A screen that picked a governorate and dropped it on submit would
   * pass every rendering check above — and `Prospect.locationArea` is a NEW column, so «it is on
   * the form» says nothing about whether anything stores it.
   */
  await mockProspectForm(page);
  await page.route('http://localhost:4000/reference-data/cities', (route) =>
    route.fulfill({ status: 200, json: GOVERNORATES }),
  );
  let body: Record<string, unknown> | null = null;
  await page.route('http://localhost:4000/prospects', (route) => {
    if (route.request().method() !== 'POST') {
      return route.fulfill({ status: 200, json: [] });
    }
    body = route.request().postDataJSON() as Record<string, unknown>;
    return route.fulfill({ status: 201, json: { id: 'pros-1' } });
  });
  await shotAuth(page, ['SALES_RELATIONSHIP_OFFICER']);
  await page.goto('/prospects/new?leadId=lead-1');

  await pickByName(page.getByTestId('prospect-location'), 'عمّان');
  await page.locator('#prospect-location-area').fill('العبدلي');
  await page.getByRole('button', { name: 'تحويل إلى عميل مرتقب' }).click();

  await expect.poll(() => body !== null).toBe(true);
  expect(body!.location).toBe('عمّان');
  expect(body!.locationArea).toBe('العبدلي');
});

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════
 * ROW 7d — BANKS. Shipped in message 71 item 8; re-measured here rather than inherited.
 *
 * 🔴 AND IT IS THE ONE LIST ROW 7's OWN SUB-POINT 2 WAS WRITTEN ABOUT. `check:known-domain-fields`'
 * header says it in so many words: *«a closed list over a register the engineer cannot verify is
 * WORSE than the free text it replaces — a broker whose bank is missing from the list cannot record
 * the account at all, where before they could type it»*. That is why this field falls back, and why
 * the fallback is tested rather than assumed.
 */

const BANKS = [
  { id: 'b-1', code: 'ARABBANK', nameEn: 'Arab Bank', nameAr: 'البنك العربي' },
  { id: 'b-2', code: 'HBTF', nameEn: 'Housing Bank', nameAr: 'بنك الإسكان' },
  { id: 'b-3', code: 'CAB', nameEn: 'Cairo Amman Bank', nameAr: 'بنك القاهرة عمان' },
];

async function mockPaymentChannels(page: Page, banks: unknown = BANKS) {
  await page.route('http://localhost:4000/**', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route('http://localhost:4000/reference-data/banks', (route) =>
    route.fulfill({ status: 200, json: banks }),
  );
}

test('row 7d — the bank is picked from the office register, and falls back to typing when it is empty', async ({
  page,
}) => {
  await mockPaymentChannels(page);
  await shotAuth(page, ['FINANCE_COLLECTIONS_OFFICER']);
  await page.goto('/payment-channels');

  await page.getByTestId('pc-new').click();
  const bank = page.getByTestId('pc-bank');
  await expect(bank).toBeVisible();
  await openDropdown(bank);
  await expect(bank.locator('[data-pick-option]')).toHaveCount(3);

  await assertLoadedCleanly(page, 'row-07d-bank-picker');
});

test('row 7d — an empty bank register leaves the field typable, which is the whole reason it falls back', async ({
  page,
}) => {
  /*
   * ⛔ THE FALLBACK IS THE POINT, NOT DEFENSIVE CLUTTER. The CBJ's list of licensed banks changes
   * with every merger and licence; a closed list over a register nobody populated is a field a
   * reader cannot fill AT ALL, where before they could type it — and `PaymentChannel.bankName` is a
   * `String?` the api accepts anything into.
   */
  await mockPaymentChannels(page, []);
  await shotAuth(page, ['FINANCE_COLLECTIONS_OFFICER']);
  await page.goto('/payment-channels');

  await page.getByTestId('pc-new').click();
  const fallback = page.locator('[name="bankName"]');
  await expect(fallback).toBeVisible();
  await expect(page.getByTestId('pc-bank')).toHaveCount(0);
  await fallback.fill('بنك لم يُسجَّل بعد');
  await expect(fallback).toHaveValue('بنك لم يُسجَّل بعد');
});

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════
 * ROW 7e — CURRENCIES (ISO 4217).
 *
 * 🔴 THE FIELD WAS A THREE-LETTER BOX THAT UPPER-CASED WHATEVER WAS TYPED, so a quote could carry
 * a currency the invoice cannot read back: `QuotationTermsDto` matches `^[A-Za-z]{3}$`, which
 * accepts «ZZZ» and «QQQ» as readily as «JOD».
 *
 * ⚠️ AND THE OPTION SHOWS THE CODE AND THE NAME, because the CODE is the value the api stores.
 * A picker offering «JOD» alone is the typed box with fewer keystrokes; one offering
 * «دينار أردني» alone could not fill the field at all.
 */

const CURRENCIES = [
  { id: 'cur-1', code: 'JOD', nameEn: 'Jordanian Dinar', nameAr: 'دينار أردني' },
  { id: 'cur-2', code: 'USD', nameEn: 'US Dollar', nameAr: 'دولار أمريكي' },
  { id: 'cur-3', code: 'EUR', nameEn: 'Euro', nameAr: 'يورو' },
];

/*
 * ⚠️ `name` / `nameAr`, NOT THE LEGAL PAIR — `insurerDisplayName` reads those two, and the first
 * draft of this fixture carried `legalName`/`legalNameAr`, which rendered the insurer option with
 * NO TEXT AT ALL. Copied from `rfq.spec.ts`'s own `INSURERS`, which mirrors `insurerIdentity()`'s
 * checked wire shape; ⛔ no Arabic is invented here, not even for test data.
 */
const ROW_7E_INSURER = {
  id: 'ins-1',
  name: 'Jordan Insurance Co',
  nameAr: 'وادي رم التعاونية',
  financialStrengthRating: 'A-',
  isActive: true,
};

const ROW_7E_RFQ = {
  id: 'rfq-1',
  opportunityId: 'opp-1',
  insuranceLine: 'Property All Risks',
  issuedAt: '2026-03-02T00:00:00.000Z',
  followUpThresholdDays: 9,
  issuedByUserId: 'user-1',
  opportunity: { customerId: 'cust-1' },
  insurerSubmissions: [
    {
      id: 'sub-1',
      rfqId: 'rfq-1',
      insurerId: 'ins-1',
      status: 'SENT',
      sentAt: '2026-03-02T00:00:00.000Z',
      respondedAt: null,
      followUpAlertSentAt: null,
      insurer: ROW_7E_INSURER,
    },
  ],
};

/**
 * ⚠️ THE CATCH-ALL IS REGISTERED FIRST AND THE NAMED ROUTES AFTER IT. `page.route` matches in
 * REVERSE registration order, so a glob registered last swallows every specific route under it —
 * the recorded trap, met twice in message 71 and once already in this spec.
 */
async function mockQuotationPanel(
  page: Page,
  opts: { currencies?: unknown; onCapture?: (b: Record<string, unknown>) => void } = {},
) {
  await page.route('http://localhost:4000/**', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route('http://localhost:4000/rfqs/rfq-1', (route) =>
    route.fulfill({ status: 200, json: ROW_7E_RFQ }),
  );
  await page.route('http://localhost:4000/rfqs/rfq-1/communications', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route('http://localhost:4000/quotations**', (route) => {
    if (route.request().method() === 'POST') {
      opts.onCapture?.(route.request().postDataJSON() as Record<string, unknown>);
      return route.fulfill({ status: 201, json: { id: 'q-1' } });
    }
    return route.fulfill({ status: 200, json: [] });
  });
  await page.route('http://localhost:4000/reference-data/currencies', (route) =>
    route.fulfill({ status: 200, json: opts.currencies ?? CURRENCIES }),
  );
}

test('row 7e — the currency is picked from the office register, code and name together', async ({
  page,
}) => {
  await mockQuotationPanel(page);
  await shotAuth(page, ['PLACEMENT_TECHNICAL_OFFICER']);
  await page.goto('/rfqs/rfq-1');

  await page.getByRole('tab', { name: 'العروض المقدَّمة' }).click();

  const picker = page.getByTestId('quote-currency-picker');
  await expect(picker).toBeVisible();

  /*
   * 🔴 THE WORD «العملة» IS ON SCREEN. `PickList` draws no visible label of its own — its
   * `label` prop is an `aria-label` — so without this the three currencies sit between «القسط»
   * and «التحمُّل» with nothing saying what they are. Found by reading the capture, not by a test.
   */
  await expect(page.locator('#quote-currency')).toHaveText('العملة');
  /*
   * ⚠️ THE COUNT IS ASSERTED AS A NUMBER (the row 7a call): «it is a picker» is satisfied by one
   * offering a single currency, which is a field a reader whose quote is in dollars cannot fill.
   */
  await openDropdown(picker);
  await expect(picker.locator('[data-pick-option]')).toHaveCount(3);

  /*
   * 🔴 AND BOTH HALVES ARE ON THE OPTION. The code is what the api stores and the name is what a
   * reader recognises — an assertion on either one alone would pass over a picker that had
   * dropped the other.
   */
  const options = await anchoredTexts(picker.locator('[data-pick-option]'));
  expect(options.some((o: string) => o.includes('JOD') && o.includes('دينار أردني'))).toBe(
    true,
  );
  expect(options.some((o: string) => o.includes('USD') && o.includes('دولار أمريكي'))).toBe(
    true,
  );

  await assertLoadedCleanly(page, 'row-07e-currency-picker');
});

test('row 7e — the CODE is what reaches the api, not the name', async ({ page }) => {
  /*
   * 🔴 THIS IS THE ASSERTION THE ROW TURNS ON. `QuotationTermsDto` matches `^[A-Za-z]{3}$`, so a
   * picker posting «دولار أمريكي» would be refused by the api on every quote — and would pass
   * every rendering assertion above. The sibling pickers in rows 7b and 7c store the NAME; this
   * one must not.
   */
  let body: Record<string, unknown> | null = null;
  await mockQuotationPanel(page, { onCapture: (b) => (body = b) });
  await shotAuth(page, ['PLACEMENT_TECHNICAL_OFFICER']);
  await page.goto('/rfqs/rfq-1');

  await page.getByRole('tab', { name: 'العروض المقدَّمة' }).click();
  await page.locator('#quote-insurer').selectOption('ins-1');
  await page.locator('#quote-premium').fill('125000.500');

  const picker = page.getByTestId('quote-currency-picker');
  await pickByName(picker, 'USD');

  await page.getByRole('button', { name: 'تسجيل العرض' }).click();

  await expect.poll(() => body !== null).toBe(true);
  expect(body!.currency).toBe('USD');
});

test('row 7e — an empty currency register leaves the three-letter box exactly as it was', async ({
  page,
}) => {
  /*
   * ⛔ THE FALLBACK IS THE `bankName` CALL, and here it is stricter than usual: on this branch the
   * control IS the old box, `maxLength={3}` and the upper-casing included. A fallback that quietly
   * became a plain text input would let a currency the api refuses through on exactly the
   * databases where the register is empty — which is every one that has not been seeded.
   */
  await mockQuotationPanel(page, { currencies: [] });
  await shotAuth(page, ['PLACEMENT_TECHNICAL_OFFICER']);
  await page.goto('/rfqs/rfq-1');

  await page.getByRole('tab', { name: 'العروض المقدَّمة' }).click();

  const fallback = page.locator('#quote-currency-text');
  await expect(fallback).toBeVisible();
  await expect(page.getByTestId('quote-currency-picker')).toHaveCount(0);
  await expect(fallback).toHaveAttribute('maxlength', '3');
  await fallback.fill('usd');
  await expect(fallback).toHaveValue('USD');
});

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════
 * ROW 7f — NATIONALITIES.
 *
 * Row 7f, verbatim: «the provider's countries table, complete from ISO 3166-1 with Arabic names;
 * Jordan alone is not it».
 *
 * 🔴 AND «JORDAN ALONE» WAS LITERAL: `Country` held ONE ROW. So both fields that ask a
 * nationality were two-letter boxes a reader had to know the answer to — `Customer.nationality`'s
 * CHECK is `^[A-Z]{2}$`, and the register that could have offered the codes had one of them.
 */

/** A slice of the register, in the order the route sends it: Jordan first, then English A→Z. */
const COUNTRY_SLICE = [
  { id: 'c-jo', code: 'JO', nameEn: 'Jordan', nameAr: 'الأردن' },
  { id: 'c-af', code: 'AF', nameEn: 'Afghanistan', nameAr: 'أفغانستان' },
  { id: 'c-eg', code: 'EG', nameEn: 'Egypt', nameAr: 'مصر' },
  { id: 'c-na', code: 'NA', nameEn: 'Namibia', nameAr: 'ناميبيا' },
  { id: 'c-ph', code: 'PH', nameEn: 'Philippines', nameAr: 'الفلبين' },
  { id: 'c-sa', code: 'SA', nameEn: 'Saudi Arabia', nameAr: 'المملكة العربية السعودية' },
];

/**
 * ⚠️ THE WIZARD IS DRIVEN BY A RESUMED DRAFT rather than by a walk: the nationality field lives
 * on the INDIVIDUAL profile step, and a draft lands on it directly. The catch-all is registered
 * FIRST — `page.route` matches in reverse registration order.
 */
const INDIVIDUAL_DRAFT = {
  customerType: 'INDIVIDUAL',
  step: 'profile',
  profile: {
    givenName: 'سامية',
    fatherName: 'رشيد',
    familyName: 'الزعبي',
    nationalId: '9881012345',
    dateOfBirth: '1990-04-11',
    nationality: '',
    contactPhone: '+962-7-9000-0000',
    contactEmail: 'samia@example.test',
    languagePreference: 'AR',
  },
  ubos: [],
  documents: [],
  updatedAt: '2026-12-15T09:12:00.000Z',
};

async function mockNationalityScreens(page: Page, countries: unknown = COUNTRY_SLICE) {
  await page.route('http://localhost:4000/**', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route('http://localhost:4000/customers/onboarding-draft', (route) =>
    route.fulfill({ status: 200, json: INDIVIDUAL_DRAFT }),
  );
  // Module 3 — the wizard reads both of its lists from one route a salesperson may call.
  await page.route('http://localhost:4000/customers/form-lists', (route) =>
    route.fulfill({ status: 200, json: { countries, legalForms: [] } }),
  );
}

test('row 7f — the nationality is picked, by name, and the code is the value', async ({
  page,
}) => {
  await mockNationalityScreens(page);
  await shotAuth(page, ['SALES_RELATIONSHIP_OFFICER']);
  await page.goto('/customers/new');

  const picker = page.getByTestId('cust-nationality-picker');
  await expect(picker).toBeVisible();

  /*
   * MODULE 3 — THE OPTION IS THE NAME ALONE. It carried the two-letter code beside it until then,
   * and the module's gate is «no raw code or English word shows». The code is still what is stored:
   * `customers.spec.ts` asserts it in the request body.
   */
  await openDropdown(picker);
  const options = await anchoredTexts(picker.locator('[data-pick-option]'));
  expect(options.some((o: string) => o.includes('الأردن'))).toBe(true);
  expect(options.some((o: string) => o.includes('الفلبين'))).toBe(true);
  expect(options.some((o: string) => /[A-Z]{2}/.test(o))).toBe(false);

  /*
   * ⚠️ THE PICTURE IS TAKEN BEFORE THE SEARCH, which is a point about evidence rather than about
   * the product: a capture of a narrowed list shows ONE country and says nothing about «complete
   * from ISO 3166-1». The unfiltered pane is what row 7f is a picture of.
   */
  await assertLoadedCleanly(page, 'row-07f-nationality-picker');

  /*
   * ⚠️ AND THE SEARCH NARROWS, asserted as a narrowing rather than as a presence: every option
   * is on screen before the search runs, so «مصر appears» is true of the unfiltered list too.
   */
  await picker.locator('[data-pick-search]').fill('مصر');
  await expect(picker.locator('[data-pick-option]')).toHaveCount(1);
});

test('row 7f — searching by the Arabic name finds a country whose code shares two letters with a placeholder', async ({
  page,
}) => {
  /*
   * ⚠️ NAMIBIA IS `NA`, which is this row's own sharpest finding wearing its product face.
   * `reference-tables.spec.ts` forbids a placeholder row by CODE — `OTHER`, `TBD`, `NA` — and
   * ISO 3166-1 assigns `NA` to Namibia, so a real country was being refused by a guard written
   * to stop «N/A». The guard reads the NAME too now, and the country is in the picker.
   */
  await mockNationalityScreens(page);
  await shotAuth(page, ['SALES_RELATIONSHIP_OFFICER']);
  await page.goto('/customers/new');

  const picker = page.getByTestId('cust-nationality-picker');
  await openDropdown(picker);
  await picker.locator('[data-pick-search]').fill('ناميبيا');
  await expect(picker.locator('[data-pick-option]')).toHaveCount(1);
  await expect(picker.locator('[data-pick-option]')).toContainText('ناميبيا');
});

test('row 7f — a country list that does not arrive says so, and offers no code box', async ({
  page,
}) => {
  /*
   * MODULE 3 replaces the two-letter fallback box: the seed fills the countries table, so a missing
   * list is a failed read and the reader is told that, instead of being asked for a code.
   */
  await mockNationalityScreens(page);
  await page.route('http://localhost:4000/customers/form-lists', (route) =>
    route.fulfill({ status: 500, json: { message: 'down' } }),
  );
  await shotAuth(page, ['SALES_RELATIONSHIP_OFFICER']);
  await page.goto('/customers/new');

  const field = page.locator('[data-country-field="cust-nationality-picker"]');
  await expect(field.getByRole('alert')).toContainText('تعذّر');
  await expect(field.locator('input')).toHaveCount(0);
});

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════
 * ROW 7g — LOSS CAUSES, AS A CATEGORY BESIDE THE NARRATIVE.
 *
 * ⛔ THE NARRATIVE IS NOT REPLACED AND THAT IS THE DESIGN. `Claim.causeOfLoss` is
 * HIGHLY_CONFIDENTIAL by classification — the api's own `claim.config.ts` records that it «may
 * describe a medical event or name an injured person», which is why its audit snapshot stores
 * PRESENCE and never content. No closed list can hold that sentence.
 */

const LOSS_CAUSES = [
  {
    id: 'lc-1',
    code: 'FIRE',
    nameEn: 'Fire and explosion',
    nameAr: 'حريق وانفجار',
    descriptionAr:
      'اشتعالٌ أو انفجارٌ أتلف المؤمَّنَ عليه. تصنيفٌ للتقارير: لا يترتّب عليه حكمٌ، ولا يُغيّر تغطيةً، ولا يُقرّر قبولَ المطالبة ولا رفضَها. والوصفُ التفصيلي يُكتب في خانة «سبب الخسارة».',
  },
  {
    id: 'lc-2',
    code: 'THEFT',
    nameEn: 'Theft and burglary',
    nameAr: 'سرقة وسطو',
    descriptionAr:
      'أخذُ المؤمَّنِ عليه أو إتلافُه بفعلِ سطو. تصنيفٌ للتقارير: لا يترتّب عليه حكمٌ، ولا يُغيّر تغطيةً، ولا يُقرّر قبولَ المطالبة ولا رفضَها. والوصفُ التفصيلي يُكتب في خانة «سبب الخسارة».',
  },
  {
    id: 'lc-3',
    code: 'VEHICLE_ACCIDENT',
    nameEn: 'Vehicle accident',
    nameAr: 'حادث مركبة',
    descriptionAr:
      'تصادمُ مركبةٍ أو انقلابُها أو اصطدامُها. تصنيفٌ للتقارير: لا يترتّب عليه حكمٌ، ولا يُغيّر تغطيةً، ولا يُقرّر قبولَ المطالبة ولا رفضَها. والوصفُ التفصيلي يُكتب في خانة «سبب الخسارة».',
  },
];

/**
 * The policy `/policies/pol-1` answers with, COPIED from `policies.spec.ts`'s own builder.
 *
 * ⚠️ Copied rather than imported: a spec importing another spec's fixture couples two files
 * that are meant to fail independently, and the shape is what the api sends either way.
 */
const ROW_7G_POLICY = (() => {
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
    expiryDate: '2026-12-31T00:00:00.000Z',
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
  };
})();

/** The claim pane on `/policies/[id]`. Anchored on the strip, which renders only once the policy
 *  read resolves — the recorded `anchoredCount` lesson, which `policies.spec.ts` paid for. */
async function openClaimTab(page: Page): Promise<void> {
  const strip = page.locator('[data-record-tabs]');
  const tab = page.getByRole('tab', { name: 'إشعار بمطالبة', exact: true });
  await anchoredCount(tab, strip);
  await tab.click();
}

/**
 * ⚠️ THE CATCH-ALL IS REGISTERED FIRST. `page.route` matches in REVERSE registration order.
 */
async function mockClaimScreen(
  page: Page,
  opts: { lossCauses?: unknown; onNotify?: (b: Record<string, unknown>) => void } = {},
) {
  await page.route('http://localhost:4000/**', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route('http://localhost:4000/policies/pol-1', (route) =>
    route.fulfill({ status: 200, json: ROW_7G_POLICY }),
  );
  await page.route('http://localhost:4000/claims', (route) => {
    if (route.request().method() === 'POST') {
      opts.onNotify?.(route.request().postDataJSON() as Record<string, unknown>);
      return route.fulfill({ status: 201, json: { id: 'clm-1' } });
    }
    return route.fulfill({ status: 200, json: [] });
  });
  await page.route('http://localhost:4000/reference-data/loss-causes', (route) =>
    route.fulfill({ status: 200, json: opts.lossCauses ?? LOSS_CAUSES }),
  );
}

test('row 7g — the loss cause is a CATEGORY, and the narrative is still there and still required', async ({
  page,
}) => {
  await mockClaimScreen(page);
  await shotAuth(page, ['CLAIMS_OFFICER']);
  await page.goto('/policies/pol-1');
  await openClaimTab(page);

  const picker = page.getByTestId('claim-cause-category');
  await expect(picker).toBeVisible();
  await openDropdown(picker);
  await expect(picker.locator('[data-pick-option]')).toHaveCount(3);

  /*
   * 🔴 THE NARRATIVE IS STILL A FREE BOX AND STILL REQUIRED — the half this row is most likely
   * to get wrong. A category that replaced it would pass every assertion about a picker.
   */
  const narrative = page.locator('#claim-cause');
  await expect(narrative).toBeVisible();
  await narrative.fill('سيارة العميل اصطدمت بعمود إنارة على طريق المطار');
  await expect(narrative).toHaveValue(
    'سيارة العميل اصطدمت بعمود إنارة على طريق المطار',
  );

  /*
   * ⚠️ AND EACH OPTION SHOWS ITS DISCLAIMING SENTENCE, which is why this route carries
   * `descriptionAr` where the banks' deliberately does not: a claim form is exactly where a
   * reader could believe that choosing a category decides a coverage question.
   */
  await expect(picker).toContainText('لا يترتّب عليه حكم');

  await assertLoadedCleanly(page, 'row-07g-loss-cause-category');
});

test('row 7g — the category is optional: a loss with a narrative and no category is notified', async ({
  page,
}) => {
  /*
   * 🔴 THE RIGHT WAY ROUND. A required category would turn a reporting convenience into a reason
   * a loss cannot be notified at all — and a cause nobody listed has nowhere else to go, because
   * the register is provider-maintained and an office cannot add a row to it.
   */
  let body: Record<string, unknown> | null = null;
  await mockClaimScreen(page, { onNotify: (b) => (body = b) });
  await shotAuth(page, ['CLAIMS_OFFICER']);
  await page.goto('/policies/pol-1');
  await openClaimTab(page);

  await page.locator('#claim-loss-date').fill('2026-12-01');
  await page
    .locator('#claim-cause')
    .fill('انفجار خزان مياه في الطابق العلوي، والسبب غير مدرج في التصنيفات');
  await page.locator('#claim-estimate').fill('1200.000');
  await page.getByRole('button', { name: 'الإبلاغ عن مطالبة' }).click();

  await expect.poll(() => body !== null).toBe(true);
  expect(body!.causeOfLoss).toBe(
    'انفجار خزان مياه في الطابق العلوي، والسبب غير مدرج في التصنيفات',
  );
  expect(body!.causeOfLossCode).toBeUndefined();
});

test('row 7g — a chosen category reaches the api as its CODE', async ({ page }) => {
  let body: Record<string, unknown> | null = null;
  await mockClaimScreen(page, { onNotify: (b) => (body = b) });
  await shotAuth(page, ['CLAIMS_OFFICER']);
  await page.goto('/policies/pol-1');
  await openClaimTab(page);

  await page.locator('#claim-loss-date').fill('2026-12-01');
  await page.locator('#claim-cause').fill('تصادم على دوار الواحة');
  await page.locator('#claim-estimate').fill('1200.000');
  const picker = page.getByTestId('claim-cause-category');
  await pickByName(picker, 'حادث مركبة');
  await page.getByRole('button', { name: 'الإبلاغ عن مطالبة' }).click();

  await expect.poll(() => body !== null).toBe(true);
  // ⚠️ The CODE, not the Arabic name: `Claim.causeOfLossCode` stores a `LossCause.code`, and a
  // form posting «حادث مركبة» would group under a label that moves the day somebody edits it.
  expect(body!.causeOfLossCode).toBe('VEHICLE_ACCIDENT');
});

test('row 7g — an empty category register removes the field and leaves the narrative alone', async ({
  page,
}) => {
  /*
   * ⛔ THE FIELD SIMPLY IS NOT THERE, which is different from every other row in this part. The
   * sibling pickers fall back to the TYPED box they replaced, because their field is required
   * and a reader must be able to fill it; this one is optional and the narrative already carries
   * the record, so a fallback box would be a second free-text cause field beside the real one.
   */
  await mockClaimScreen(page, { lossCauses: [] });
  await shotAuth(page, ['CLAIMS_OFFICER']);
  await page.goto('/policies/pol-1');
  await openClaimTab(page);

  await expect(page.locator('#claim-cause')).toBeVisible();
  await expect(page.getByTestId('claim-cause-category')).toHaveCount(0);
});

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════
 * ROW 7h — WHY AN INSURER DECLINED.
 *
 * 🔴 THE PRODUCT RECORDED THE DECLINE AND NOT THE REASON. `RFQInsurer` carried `status: DECLINED`
 * and no column for why, so a broker could see that four companies had said no and nothing about
 * whether they say no to THIS risk, this CUSTOMER, or everything this quarter.
 */

const DECLINE_REASONS = [
  {
    id: 'dr-1',
    code: 'OUTSIDE_APPETITE',
    nameEn: 'Outside appetite',
    nameAr: 'خارج نطاق اكتتابها',
    descriptionAr:
      'الشركةُ لا تكتتب هذا النوعَ من الخطر أصلاً. سببٌ يُسجَّل للتقارير ومتابعة العلاقة مع الشركة: لا يترتّب عليه حكمٌ، ولا يُلزم الشركةَ بشيء، ولا يُغيّر حالةَ الطلب. والتفصيلُ يُكتب في خانة «ملاحظة».',
  },
  {
    id: 'dr-2',
    code: 'CAPACITY_EXHAUSTED',
    nameEn: 'Capacity exhausted',
    nameAr: 'استنفاد الطاقة الاستيعابية',
    descriptionAr:
      'الشركةُ تكتتب هذا الخطرَ ولا تملك طاقةً متاحةً له الآن. سببٌ يُسجَّل للتقارير ومتابعة العلاقة مع الشركة: لا يترتّب عليه حكمٌ، ولا يُلزم الشركةَ بشيء، ولا يُغيّر حالةَ الطلب. والتفصيلُ يُكتب في خانة «ملاحظة».',
  },
  {
    id: 'dr-3',
    code: 'NO_REASON_GIVEN',
    nameEn: 'No reason given',
    nameAr: 'لم تُبدِ سبباً',
    descriptionAr:
      'اعتذرت الشركةُ ولم تذكر سبباً. سببٌ يُسجَّل للتقارير ومتابعة العلاقة مع الشركة: لا يترتّب عليه حكمٌ، ولا يُلزم الشركةَ بشيء، ولا يُغيّر حالةَ الطلب. والتفصيلُ يُكتب في خانة «ملاحظة».',
  },
];

function row7hRfq(over: Record<string, unknown> = {}) {
  return {
    ...ROW_7E_RFQ,
    insurerSubmissions: [
      { ...ROW_7E_RFQ.insurerSubmissions[0], ...over },
    ],
  };
}

async function mockDeclineScreen(
  page: Page,
  opts: {
    reasons?: unknown;
    onTransition?: (b: Record<string, unknown>) => void;
    submission?: Record<string, unknown>;
  } = {},
) {
  await page.route('http://localhost:4000/**', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route('http://localhost:4000/rfqs/rfq-1', (route) =>
    route.fulfill({ status: 200, json: row7hRfq(opts.submission) }),
  );
  await page.route('http://localhost:4000/rfqs/rfq-1/communications', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route('http://localhost:4000/rfq-insurers/**', (route) => {
    if (route.request().method() === 'POST') {
      opts.onTransition?.(
        route.request().postDataJSON() as Record<string, unknown>,
      );
      return route.fulfill({
        status: 201,
        json: { ...ROW_7E_RFQ.insurerSubmissions[0], status: 'DECLINED' },
      });
    }
    return route.fulfill({ status: 200, json: [] });
  });
  await page.route(
    'http://localhost:4000/reference-data/decline-reasons',
    (route) => route.fulfill({ status: 200, json: opts.reasons ?? DECLINE_REASONS }),
  );
}

test('row 7h — choosing «declined» asks why, in a panel, and posts the reason WITH the status', async ({
  page,
}) => {
  let body: Record<string, unknown> | null = null;
  await mockDeclineScreen(page, { onTransition: (b) => (body = b) });
  await shotAuth(page, ['PLACEMENT_TECHNICAL_OFFICER']);
  await page.goto('/rfqs/rfq-1');
  await page.getByRole('tab', { name: 'مشاركات شركات التأمين' }).click();

  /*
   * ⚠️ KEYED ON THE `aria-label`, WHICH NAMES THE COMPANY. `hasText` on a `<select>` matches its
   * concatenated OPTIONS, so «اعتذرت» resolved to nothing a reader would recognise and the
   * locator simply never settled.
   */
  await page
    .getByRole('combobox', { name: /ضبط الحالة/ })
    .selectOption('DECLINED');

  const panel = page.getByTestId('rfq-decline-panel');
  await expect(panel).toBeVisible();
  await openDropdown(panel);
  await expect(panel.locator('[data-pick-option]')).toHaveCount(3);
  /*
   * ⚠️ AND EACH REASON SHOWS ITS DISCLAIMING SENTENCE. A reason recorded against a NAMED COMPANY
   * is the value a reader could most easily take for a judgement about that company, which is why
   * this route carries `descriptionAr` where the banks' deliberately does not.
   */
  await expect(panel).toContainText('لا يترتّب عليه حكم');

  await assertLoadedCleanly(page, 'row-07h-decline-reason-panel');

  await pickByName(panel, 'خارج نطاق');
  await panel.locator('[name="declineNote"]').fill('قالوا إنهم لا يكتتبون المستودعات');
  await page.getByTestId('rfq-decline-confirm').click();

  await expect.poll(() => body !== null).toBe(true);
  /*
   * 🔴 ONE WRITE, NOT TWO. A decline and its reason are one fact; two writes is a window in which
   * a submission is DECLINED with no reason — and the database's own CHECK would not catch it,
   * because the second write would be the one that sets it.
   */
  expect(body!.toStatus).toBe('DECLINED');
  expect(body!.declineReasonCode).toBe('OUTSIDE_APPETITE');
  expect(body!.declineNote).toBe('قالوا إنهم لا يكتتبون المستودعات');
});

test('row 7h — the panel can be confirmed empty, because a company that says nothing is an ordinary outcome', async ({
  page,
}) => {
  let body: Record<string, unknown> | null = null;
  await mockDeclineScreen(page, { onTransition: (b) => (body = b) });
  await shotAuth(page, ['PLACEMENT_TECHNICAL_OFFICER']);
  await page.goto('/rfqs/rfq-1');
  await page.getByRole('tab', { name: 'مشاركات شركات التأمين' }).click();

  /*
   * ⚠️ KEYED ON THE `aria-label`, WHICH NAMES THE COMPANY. `hasText` on a `<select>` matches its
   * concatenated OPTIONS, so «اعتذرت» resolved to nothing a reader would recognise and the
   * locator simply never settled.
   */
  await page
    .getByRole('combobox', { name: /ضبط الحالة/ })
    .selectOption('DECLINED');
  await expect(page.getByTestId('rfq-decline-panel')).toBeVisible();
  await page.getByTestId('rfq-decline-confirm').click();

  await expect.poll(() => body !== null).toBe(true);
  expect(body!.toStatus).toBe('DECLINED');
  // ⛔ NOT `NO_REASON_GIVEN`. That row is for when the silence is what was REPORTED; a reader who
  // simply did not answer the question has recorded nothing, and the product must not invent one.
  expect(body!.declineReasonCode).toBeUndefined();
});

test('row 7h — a recorded reason is READ BACK on the row, which a posting test cannot see', async ({
  page,
}) => {
  /*
   * 🔴 A DECLINE REASON NOBODY CAN FIND ON THE SCREEN IS A COLUMN, NOT A RECORD. Every assertion
   * above is about what the panel SENDS; this is the only one about what a broker chasing the
   * market actually reads.
   */
  await mockDeclineScreen(page, {
    submission: {
      status: 'DECLINED',
      respondedAt: '2026-03-05T00:00:00.000Z',
      declineReasonCode: 'CAPACITY_EXHAUSTED',
      declineNote: 'أعادوا النظر بعد شهر',
    },
  });
  await shotAuth(page, ['PLACEMENT_TECHNICAL_OFFICER']);
  await page.goto('/rfqs/rfq-1');
  await page.getByRole('tab', { name: 'مشاركات شركات التأمين' }).click();

  await expect(page.getByText('استنفاد الطاقة الاستيعابية')).toBeVisible();
  await expect(page.getByText('أعادوا النظر بعد شهر')).toBeVisible();
});

test('row 7h — a RETIRED reason still reads, as its code, rather than vanishing', async ({
  page,
}) => {
  /*
   * ⚠️ THE REGISTER IS RETIRE-ABLE AND THE READ-BACK RESOLVES THROUGH IT, so a reason retired
   * after it was recorded has no row to resolve against. ⛔ Showing nothing there would make a
   * decline WITH a reason read exactly like one without — the stored code is shown instead.
   */
  await mockDeclineScreen(page, {
    reasons: DECLINE_REASONS.filter((r) => r.code !== 'CAPACITY_EXHAUSTED'),
    submission: {
      status: 'DECLINED',
      respondedAt: '2026-03-05T00:00:00.000Z',
      declineReasonCode: 'CAPACITY_EXHAUSTED',
      declineNote: null,
    },
  });
  await shotAuth(page, ['PLACEMENT_TECHNICAL_OFFICER']);
  await page.goto('/rfqs/rfq-1');
  await page.getByRole('tab', { name: 'مشاركات شركات التأمين' }).click();

  await expect(page.getByText('CAPACITY_EXHAUSTED')).toBeVisible();
});

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════
 * ROW 7i — FINANCIAL RATINGS, AND THE AGENCY THAT WAS NEVER SETTABLE.
 *
 * 🔴 `Insurer.ratingAgencyId` has existed since module 0-ب item (e), `UpdateInsurerDto` accepts
 * it, and NO SCREEN rendered a control for it. So every rating in the product was a bare symbol
 * with nothing saying whose scale it is — and an «A» from AM Best is its THIRD grade where S&P's
 * is its SIXTH. A grade without its agency is not a weaker fact, it is a different one.
 */

const RATING_SCALES = [
  {
    id: 'ag-1',
    code: 'AM_BEST',
    nameEn: 'AM Best',
    nameAr: 'إيه إم بست',
    grades: [
      { code: 'AM_BEST:A++', symbol: 'A++' },
      { code: 'AM_BEST:A+', symbol: 'A+' },
      { code: 'AM_BEST:A', symbol: 'A' },
      { code: 'AM_BEST:A-', symbol: 'A-' },
    ],
  },
  {
    id: 'ag-2',
    code: 'SP_GLOBAL',
    nameEn: 'S&P Global Ratings',
    nameAr: 'إس آند بي جلوبال للتصنيف',
    grades: [
      { code: 'SP_GLOBAL:AAA', symbol: 'AAA' },
      { code: 'SP_GLOBAL:AA+', symbol: 'AA+' },
      { code: 'SP_GLOBAL:AA', symbol: 'AA' },
    ],
  },
];

/*
 * ⚠️ THE REAL WIRE SHAPE, COPIED FROM `insurers.spec.ts`. My first fixture carried four fields
 * and the page rendered «This page couldn't load» — the recorded class: a thin fixture is not a
 * smaller version of the payload, it is a different one.
 */
const MOTOR_LINE = {
  id: "line-motor",
  code: "MOTOR_COMPREHENSIVE",
  nameEn: "Motor Comprehensive",
  nameAr: "تأمين المركبات الشامل",
  category: "GENERAL",
  isStandard: true,
};
/** An office's OWN added line — no code, by design. It must render as local vocabulary. */
const OFFICE_LINE = {
  id: "line-drone",
  code: null,
  nameEn: "Drone Hull",
  nameAr: "أجسام الطائرات المسيرة",
  category: "GENERAL",
  isStandard: false,
};

const ROW_7I_INSURER = {
  id: "ins-1",
  name: "Al-Yarmouk Insurance",
  nameAr: "شركة اليرموك للتأمين",
  isOfficeLocal: false,
  insurerMasterId: "master-1",
  isActive: true,
  linesOffered: [MOTOR_LINE, OFFICE_LINE],
  structure: "TAKAFUL",
  companyPhone: "+962 6 500 7000",
  companyEmail: "contact@yarmouk.test",
  companyWebsite: "yarmouk.test",
  companyCorrespondenceAddress: "Amman",
  /*
   * 🔴 OWNER DECISION 200 RULING 2 — the days this company is closed, which its reply deadline
   * skips. Sunday and Monday, deliberately NOT the office's Friday+Saturday: a fixture that
   * matched the office's week could not tell «the company's week is shown» from «the office's week
   * is shown».
   */
  restDays: [0, 1],
  // RELATIONSHIP-level. Present in the fixture precisely so the test can prove these appear under
  // their own heading and not among the company facts.
  financialStrengthRating: "A-",
  // THE DATE THE API HAS ALWAYS SENT AND THE WEB DROPPED. Decision 93's whole point is that the
  // rating and its date move together, and this fixture could not have caught the omission — a mock
  // supplies what the screen reads, so the missing field was invisible from here. It is in the
  // fixture now so the two assertions below can tell a dated rating from a bare one.
  financialStrengthRatingAsOf: "2026-03-01T00:00:00.000Z",
  creditTermsDays: 45,
  rfqContactName: "Rana Q.",
  rfqContactEmail: "rana@yarmouk.test",
  rfqContactPhone: "+962 7 900 0000",
  claimsContactName: "Sami C.",
  claimsContactEmail: "sami@yarmouk.test",
  underwriterContact: "Underwriting desk",
  createdAt: "2026-03-01T00:00:00.000Z",
};

async function mockInsurerEdit(
  page: Page,
  opts: { scales?: unknown; insurer?: Record<string, unknown> } = {},
) {
  await page.route('http://localhost:4000/**', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route('http://localhost:4000/insurers/ins-1', (route) =>
    route.fulfill({
      status: 200,
      json: {
        ...ROW_7I_INSURER,
        ratingAgencyId: null,
        financialStrengthRating: null,
        financialStrengthRatingAsOf: null,
        ...opts.insurer,
      },
    }),
  );
  await page.route('http://localhost:4000/reference-data/rating-scales', (route) =>
    route.fulfill({ status: 200, json: opts.scales ?? RATING_SCALES }),
  );
}

test('row 7i — the agency is chosen first, and the grade picker offers THAT agency’s scale alone', async ({
  page,
}) => {
  await mockInsurerEdit(page);
  await shotAuth(page, ['OFFICE_ADMINISTRATOR']);
  await page.goto('/insurers/ins-1');
  await page.locator('[data-insurer-edit-open]').click();

  const agency = page.getByTestId('insurer-rating-agency');
  const grade = page.getByTestId('insurer-rating');
  await expect(agency).toBeVisible();

  /*
   * 🔴 EMPTY UNTIL AN AGENCY IS CHOSEN, which is the whole point. Offering all 79 grades at once
   * would let a reader file an S&P symbol under AM Best — this row's own defect wearing a picker.
   */
  await expect(grade.locator('[data-pick-option]')).toHaveCount(0);

  /*
   * ⚠️ KEYED ON THE OPTION'S VALUE, WHICH IS LANGUAGE-FREE. `PickList` filters on the rendered
   * LABEL, and this screen runs in Arabic — a search for «AM Best» matches nothing and fails as
   * «element(s) not found», which reads exactly like a missing picker.
   */
  await openDropdown(agency);
  await agency.locator('[data-pick-option="ag-1"]').click();
  await openDropdown(grade);
  await expect(grade.locator('[data-pick-option]')).toHaveCount(4);
  await expect(grade).toContainText('A++');

  /*
   * 🔴 AND THE SYMBOL IS ISOLATED FROM THE PARAGRAPH'S DIRECTION, which the capture is what
   * caught: on this Arabic screen «A++» rendered as «++A» and «A-» as «-A», because bidi gives a
   * trailing `+`/`-` the paragraph's RTL direction. A rating symbol's whole value is that it is
   * quoted exactly as the agency publishes it. ⚠️ Asserted on the ISOLATE CHARACTERS rather than
   * on the visible order: `toContainText('A++')` passes either way, because the DOM string is
   * the same and only the RENDERING differs — which is precisely why no test caught it.
   */
  const minus = grade.locator('[data-pick-option="A-"]');
  await expect(minus).toHaveText('⁦A-⁩');

  // ⛔ AND NOT THE OTHER AGENCY'S. «AAA» is S&P's top grade and AM Best does not issue it.
  await expect(grade).not.toContainText('AAA');

  await assertLoadedCleanly(page, 'row-07i-rating-agency-and-scale');
});

test('row 7i — changing the agency blocks the save until the grade is chosen again', async ({
  page,
}) => {
  /*
   * 🔴 THE DEFECT THIS GUARD EXISTS FOR. Clearing the grade in the FORM cannot clear it on the
   * SERVER: this panel reads a blank field as «leave it alone», deliberately, because there is no
   * wire value meaning «remove this». So a save in that state would store the NEW agency beside
   * the OLD agency's symbol — «AAA» under AM Best — and it would survive, because the api stores
   * the symbol as a string.
   */
  await mockInsurerEdit(page, {
    insurer: {
      ratingAgencyId: 'ag-2',
      financialStrengthRating: 'AAA',
      financialStrengthRatingAsOf: '2026-06-01',
    },
  });
  await shotAuth(page, ['OFFICE_ADMINISTRATOR']);
  await page.goto('/insurers/ins-1');
  await page.locator('[data-insurer-edit-open]').click();

  const agency = page.getByTestId('insurer-rating-agency');
  await openDropdown(agency);
  await agency.locator('[data-pick-option="ag-1"]').click();

  await expect(
    page.locator('[data-field-error="insurer-rating-rescale"]'),
  ).toHaveText(
    'غيّرتَ جهةَ التصنيف، ودرجاتُ كلِّ جهةٍ سلَّمٌ خاصٌّ بها. اختر الدرجةَ من سلَّم الجهة الجديدة قبل الحفظ.',
  );
  await expect(page.locator('[data-insurer-edit-save]')).toBeDisabled();

  // ⟶ AND CHOOSING A GRADE ON THE NEW SCALE RELEASES IT, which is what makes the block a step
  //   rather than a dead end.
  const grade = page.getByTestId('insurer-rating');
  await openDropdown(grade);
  await grade.locator('[data-pick-option="A++"]').click();
  await expect(
    page.locator('[data-field-error="insurer-rating-rescale"]'),
  ).toHaveCount(0);
  await expect(page.locator('[data-insurer-edit-save]')).toBeEnabled();
});

test('row 7i — an empty scale register leaves the typed rating box exactly as it was', async ({
  page,
}) => {
  /*
   * ⛔ THE `bankName` FALLBACK. A rating a reader cannot record at all is worse than one recorded
   * without its agency, which is the state this row found.
   */
  await mockInsurerEdit(page, { scales: [] });
  await shotAuth(page, ['OFFICE_ADMINISTRATOR']);
  await page.goto('/insurers/ins-1');
  await page.locator('[data-insurer-edit-open]').click();

  await expect(page.locator('[data-insurer-rating-input]')).toBeVisible();
  await expect(page.getByTestId('insurer-rating-agency')).toHaveCount(0);
});

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════
 * ROW 7j — LEGAL FORMS. Already a pick-list; re-measured rather than inherited.
 *
 * ⚠️ RE-MEASURED, which is this message's whole premise: a green gate can be green about a list
 * shorter than the message it came from, so «it was already done» is the one claim row 7j may
 * not take on trust.
 *
 * 🔴 AND IT IS THE ONE LIST IN THIS PART WHOSE VALUES CARRY A LEGAL ARTICLE. `LEGAL_FORMS`'
 * descriptions quote تعليمات رقم (٩) لسنة ٢٠٢٦ by article — «المادة 10/أ/1/أ … تشترط تسجيل طالب
 * الترخيص كوسيط تأمين طبيعي كمؤسسة فردية» — where the size bands' say the threshold is the
 * Central Bank's and the loss causes' say that nothing follows at all. The description is
 * therefore not decoration here and the screen SHOWS it on choosing.
 */

const ROW_7J_LEGAL_FORMS = [
  {
    id: 'lf-1',
    code: 'SOLE_ESTABLISHMENT',
    nameEn: 'Sole establishment',
    nameAr: 'مؤسسة فردية',
    descriptionAr:
      'الشكل القانوني لوسيط التأمين الطبيعي. المادة 10/أ/1/أ من تعليمات رقم (9) لسنة 2026 تشترط تسجيل طالب الترخيص كوسيط تأمين طبيعي كمؤسسة فردية. ولا يجوز لهذا الشكل فتح أكثر من خمسة فروع (المادة 13/ب).',
  },
  {
    id: 'lf-2',
    code: 'LIMITED_LIABILITY',
    nameEn: 'Limited liability company',
    nameAr: 'شركة ذات مسؤولية محدودة',
    descriptionAr: 'أحد الأشكال المسموح بها لوسيط التأمين الاعتباري.',
  },
];

const ROW_7J_REFERENCE = {
  countries: [
    { id: 'c-1', code: 'JO', nameEn: 'Jordan', nameAr: 'الأردن', descriptionAr: 'الدولة.' },
  ],
  cities: [
    { id: 'city-1', code: 'AMMAN', nameEn: 'Amman', nameAr: 'عمّان', descriptionAr: 'المدينة.' },
  ],
  banks: [
    { id: 'bank-1', code: 'ARAB_BANK', nameEn: 'Arab Bank', nameAr: 'البنك العربي', descriptionAr: null },
  ],
  currencies: [
    { id: 'cur-1', code: 'JOD', nameEn: 'Jordanian Dinar', nameAr: 'دينار أردني', descriptionAr: 'العملة.' },
  ],
  licensingAuthorities: [
    { id: 'auth-1', code: 'CBJ', nameEn: 'Central Bank of Jordan', nameAr: 'البنك المركزي الأردني', descriptionAr: 'الجهة المرخِّصة.' },
  ],
  ratingAgencies: [],
  legalForms: ROW_7J_LEGAL_FORMS,
  businessModels: [
    { id: 'bm-1', code: 'DIRECT', nameEn: 'Direct', nameAr: 'مباشر', descriptionAr: 'نموذج العمل.' },
  ],
};

test('row 7j — the legal form is picked from the register, and the chosen one shows the ARTICLE that requires it', async ({
  page,
}) => {
  await page.route('http://localhost:4000/**', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route('http://localhost:4000/reference-data', (route) =>
    route.fulfill({ status: 200, json: ROW_7J_REFERENCE }),
  );
  await page.route('http://localhost:4000/insurance-lines', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  /*
   * ⚠️ A PLATFORM CODE, WHICH THE OFFICE-ROLE FIXTURE CANNOT SUPPLY. This screen registers a
   * TENANT and `provider.office.register` reaches `PLATFORM_OPERATOR` in the PROVIDER
   * organisation — an office-scoped grid cannot express it. The reader here is the platform
   * operator, and the capture says so.
   */
  await shotAuth(page, ['PLATFORM_OPERATOR'], 'AR', ['provider.office.register']);
  await page.goto('/provider-register-office');

  const field = page.locator('[data-field="legalFormId"]');
  await expect(field).toBeVisible();
  // ⚠️ THE COUNT AS A NUMBER (the row 7a call), plus the empty option the form opens on.
  await expect(field.locator('option')).toHaveCount(3);

  /*
   * 🔴 AND THE DESCRIPTION APPEARS ON CHOOSING, not beside the label — which is this screen's own
   * recorded reasoning: «the belief that a choice matters forms when the choice is MADE». For a
   * legal form that sentence carries the ARTICLE, so it is the half a reader needs.
   */
  await field.selectOption('lf-1');
  await expect(page.getByText('المادة 10/أ/1/أ')).toBeVisible();
  await expect(page.getByText('المادة 13/ب')).toBeVisible();

  await assertLoadedCleanly(page, 'row-07j-legal-form-and-its-article');
});

test('row 7j — choosing another form replaces the article, rather than leaving the first one on screen', async ({
  page,
}) => {
  /*
   * ⚠️ THE HALF A «the description is shown» TEST CANNOT SEE. A description rendered once and
   * never replaced would tell a reader who picked a limited-liability company that article
   * 10/أ/1/أ requires a sole establishment — a legal claim about the wrong row, which is worse
   * than showing nothing.
   */
  await page.route('http://localhost:4000/**', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route('http://localhost:4000/reference-data', (route) =>
    route.fulfill({ status: 200, json: ROW_7J_REFERENCE }),
  );
  await page.route('http://localhost:4000/insurance-lines', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await shotAuth(page, ['PLATFORM_OPERATOR'], 'AR', ['provider.office.register']);
  await page.goto('/provider-register-office');

  const field = page.locator('[data-field="legalFormId"]');
  await field.selectOption('lf-1');
  await expect(page.getByText('المادة 10/أ/1/أ')).toBeVisible();

  await field.selectOption('lf-2');
  await expect(
    page.getByText('أحد الأشكال المسموح بها لوسيط التأمين الاعتباري.'),
  ).toBeVisible();
  /*
   * ⚠️ SCOPED, AND CI IS WHAT ASKED FOR IT. `check:absence` holds page-wide `getByText`
   * absences at a falling budget, and this one took it 41 → 42 — a ratchet moving in the wrong
   * direction, caught by the frontend job and by nothing I ran locally.
   *
   * 🔴 AND SCOPING MAKES THE CLAIM SHARPER, which is that gate's own argument. Page-wide, this
   * said «that article string is nowhere on the document», which a second mention anywhere on the
   * registration form would have broken for a reason that has nothing to do with the legal form.
   * Inside `[data-value-description="legalFormId"]` it says the thing the test is about: THIS
   * field's note no longer carries the previous form's article. ⚠️ And `expectAbsentWithin`
   * asserts the scope VISIBLE first, so the absence cannot be satisfied by a block that has not
   * rendered — `toHaveCount(0)` passes on its first poll.
   */
  await expectAbsentWithin(
    page.locator('[data-value-description="legalFormId"]'),
    (scope) => scope.getByText('المادة 10/أ/1/أ'),
  );
});

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════
 * ROW 7l — THE THREE FIELDS ROW 7's WORKLIST NAMED AND NO LETTERED ROW COVERED.
 *
 * Row 7's census measured ten fields still owed and rows 7a–7k are eleven LISTS, not eleven
 * FIELDS: three of the ten — the licensed role, the PI insurer and the products of interest —
 * belonged to no lettered row. ⛔ Leaving them would have closed Part B with its own census
 * reporting three outstanding, which is this message's premise wearing a checklist.
 *
 * 🔴 AND TWO OF THE THREE ARE MEASUREMENTS THAT THE CENSUS'S OWN DECISION WAS WRONG, which is
 * why they are here rather than quietly dropped.
 */

const ROW_7L_EMPLOYEE = {
  id: 'emp-1',
  fullName: 'Jane Employee',
  position: 'Placement Officer',
  hireDate: '2020-06-01T00:00:00.000Z',
  terminationDate: null,
  // NOT a CBJ approval any more. Module 0 item (g) moved that fact into a structured marker and
  // the api REFUSES CBJ-ish text here, so a fixture carrying it would be a state the real endpoint
  // can no longer produce — and a mock that cannot happen is a screen tested against fiction.
  licensedRole: 'Chartered Insurance Institute, Dip CII',
};

const ROW_7L_LINES = [
  { id: 'l-1', code: 'MOTOR_COMPREHENSIVE', nameEn: 'Motor comprehensive', nameAr: 'مركبات شامل', category: 'GENERAL' },
  { id: 'l-2', code: 'PROPERTY_ALL_RISKS', nameEn: 'Property all risks', nameAr: 'ممتلكات ضد جميع الأخطار', category: 'GENERAL' },
  { id: 'l-3', code: 'GROUP_LIFE', nameEn: 'Group life', nameAr: 'حياة جماعي', category: 'LIFE' },
];

test('row 7l — the prospect’s products of interest are picked from the office’s own lines, several at once', async ({
  page,
}) => {
  await mockProspectForm(page);
  await page.route('http://localhost:4000/insurance-lines', (route) =>
    route.fulfill({ status: 200, json: ROW_7L_LINES }),
  );
  await shotAuth(page, ['SALES_RELATIONSHIP_OFFICER']);
  await page.goto('/prospects/new?leadId=lead-1');

  const picker = page.getByTestId('prospect-products');
  await expect(picker).toBeVisible();
  await openDropdown(picker);
  await expect(picker.locator('[data-pick-option]')).toHaveCount(3);

  /*
   * 🔴 SEVERAL AT ONCE, which is the half a single-choice picker would get wrong: a prospect is
   * interested in more than one line, and the field it replaces was prose precisely because of
   * that. ⛔ The stored value stays a STRING — `Prospect.productsOfInterest` is prose today and
   * nothing is migrated — so the chosen names are joined.
   */
  await picker.locator('[data-pick-option="مركبات شامل"]').click();
  await picker.locator('[data-pick-option="حياة جماعي"]').click();

  await assertLoadedCleanly(page, 'row-07l-products-of-interest');
});

test('row 7l — both chosen lines reach the api, in one string', async ({ page }) => {
  await mockProspectForm(page);
  await page.route('http://localhost:4000/insurance-lines', (route) =>
    route.fulfill({ status: 200, json: ROW_7L_LINES }),
  );
  let body: Record<string, unknown> | null = null;
  await page.route('http://localhost:4000/prospects', (route) => {
    if (route.request().method() !== 'POST') {
      return route.fulfill({ status: 200, json: [] });
    }
    body = route.request().postDataJSON() as Record<string, unknown>;
    return route.fulfill({ status: 201, json: { id: 'pros-1' } });
  });
  await shotAuth(page, ['SALES_RELATIONSHIP_OFFICER']);
  await page.goto('/prospects/new?leadId=lead-1');

  const picker = page.getByTestId('prospect-products');
  await openDropdown(picker);
  await picker.locator('[data-pick-option="مركبات شامل"]').click();
  await picker.locator('[data-pick-option="حياة جماعي"]').click();
  await page.getByRole('button', { name: 'تحويل إلى عميل مرتقب' }).click();

  await expect.poll(() => body !== null).toBe(true);
  // ⚠️ IN THE OPTIONS' ORDER, NOT THE CLICKING ORDER — `PickList` orders a multiple selection by
  //    the list, so two readers who tick the same lines produce the same stored string.
  // ⚠️ AN ARRAY, which the column is (`String[]`), and in the OPTIONS' order rather than the
  //    clicking order — `PickList` orders a multiple selection by the list, so two readers who
  //    tick the same lines store the same thing.
  expect(body!.productsOfInterest).toEqual(['مركبات شامل', 'حياة جماعي']);
});

test('row 7l — the licensed-role placeholder no longer suggests the one value the api refuses', async ({
  page,
}) => {
  /*
   * 🔴 IT READ «e.g. CBJ-licensed Broker Representative» — VERBATIM one of the two spellings
   * module 0 item (g) migrated OUT of this column, and the one `looksLikeCbjApproval` refuses on
   * sight. A reader following the example was refused and told to use a different field.
   *
   * ⛔ AND THE FIELD STAYS FREE TEXT. The census had it down as a closed legal set; it is the
   * opposite — the CBJ capacity is a structured field of its own since item (g), and what is
   * left here is other regulated certifications, which no instrument enumerates.
   */
  await page.route('http://localhost:4000/**', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  /*
   * ⚠️ ONE REAL ROW, NOT AN EMPTY LIST. With nothing to show the screen draws its empty state
   * and the create control it carries is a different one — so an empty fixture tests a control
   * no reader with employees ever presses.
   */
  await page.route('http://localhost:4000/employees', (route) =>
    route.fulfill({ status: 200, json: [ROW_7L_EMPLOYEE] }),
  );
  await shotAuth(page, ['OFFICE_ADMINISTRATOR']);
  await page.goto('/employees');
  /*
   * ⚠️ THE LIST IS WAITED FOR BEFORE THE BUTTON IS PRESSED. The button renders before the
   * employees read resolves and is REPLACED when it does — «element was detached from the DOM,
   * retrying» for thirty seconds. Anchoring on the loaded list is what makes the press land on
   * the control a reader would press.
   */
  await expect(page.getByRole('cell', { name: 'Jane Employee' })).toBeVisible();
  await page.getByTestId('emp-new').click();

  const field = page.locator('[name="licensedRole"]');
  await expect(field).toBeVisible();
  const placeholder = await field.getAttribute('placeholder');
  expect(placeholder).not.toMatch(/cbj/i);
  expect(placeholder).not.toContain('البنك المركزي الأردني');
  // ⚠️ AND IT STILL SAYS SOMETHING. An empty placeholder would pass both absences above and
  //    leave a reader with no idea what the field is for.
  expect((placeholder ?? '').trim().length).toBeGreaterThan(10);
});

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════
 * ROW 8 — MODULE 2 §٤.٥'s FOUR DEADLINES HAVE A PLACE, AND NOT A FIGURE.
 *
 * §٤.٥'s last sentence is the instruction this row is built against: «وكلُّها قيمٌ من جدولِ م١،
 * لا أرقامٌ هنا». ⛔ So the test asserts the ABSENCE of a figure as hard as the presence of a
 * place — a screen that helpfully defaulted «7» would satisfy every presence check and would be
 * the exact thing §٤.٥ forbids.
 */

const ROW_8_PLACES = [
  {
    code: 'REMITTANCE_TO_INSURER',
    nameAr: 'مهلةُ التوريد',
    nameEn: 'Remittance to the insurer',
    unitFromThePaper: 'أيام عمل',
    clock: { startsAt: 'the collection', wiredAt: 'module 8' },
    value: null,
    kind: null,
    article: null,
    instrument: null,
    readOnly: false,
  },
  {
    code: 'CLAIM_NOTIFICATION_TO_INSURER',
    nameAr: 'مهلةُ المطالبات',
    nameEn: 'Claim notification to the insurer',
    unitFromThePaper: null,
    clock: { startsAt: 'the claim notification', wiredAt: 'claim.service.ts' },
    value: null,
    kind: null,
    article: null,
    instrument: null,
    readOnly: false,
  },
  {
    code: 'CUSTOMER_NOTICE_PERIOD',
    nameAr: 'مهلةُ إشعارِ العميل',
    nameEn: 'Notice period to the customer',
    unitFromThePaper: 'شهر',
    clock: { startsAt: null, wiredAt: 'module 4' },
    value: null,
    kind: null,
    article: null,
    instrument: null,
    readOnly: false,
  },
  {
    code: 'ANNUAL_TRAINING_HOURS',
    nameAr: 'ساعاتُ التدريبِ السنوية',
    nameEn: 'Annual training hours',
    unitFromThePaper: 'ساعة سنوياً',
    clock: { startsAt: null, wiredAt: 'module 12' },
    value: null,
    kind: null,
    article: null,
    instrument: null,
    readOnly: false,
  },
];

async function mockDurationsScreen(page: Page, places: unknown = ROW_8_PLACES) {
  await page.route('http://localhost:4000/**', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route(
    'http://localhost:4000/sla/policies/statutory-places',
    (route) => route.fulfill({ status: 200, json: places }),
  );
}

test('row 8 — the four places are on the durations screen, each saying it has no figure yet', async ({
  page,
}) => {
  await mockDurationsScreen(page);
  await shotAuth(page, ['COMPLIANCE_OFFICER']);
  await page.goto('/sla-policies');

  const block = page.getByTestId('statutory-deadline-places');
  await expect(block).toBeVisible();
  await expect(block.locator('[data-place]')).toHaveCount(4);

  /*
   * 🔴 THE SENTENCE, NOT A DASH. «—» on a statutory deadline reads as «there is none», and what
   * is true is that nobody has entered it yet: one is a fact about the law, the other about this
   * database.
   */
  await expect(block.locator('[data-place="REMITTANCE_TO_INSURER"]')).toContainText(
    'لم تُدخَل بعد',
  );

  /*
   * ⛔ AND THE FIGURES §٤.٥ NAMES ARE NOT ON SCREEN. This is the assertion the row turns on: the
   * paper says «٧ أيامِ عملٍ للتوريد … ١٥ ساعةَ تدريبٍ سنوياً» and «لا أرقامٌ هنا», so a screen
   * that helpfully showed the figure from anywhere — a default, a placeholder, a constant — would
   * pass every presence check above and be the exact thing the paper forbids.
   */
  const text = (await block.textContent()) ?? '';
  for (const figure of ['٧', '٣', '١٥', '7', '3', '15']) {
    expect(text.includes(figure)).toBe(false);
  }

  await assertLoadedCleanly(page, 'row-08-statutory-deadline-places');
});

test('row 8 — a place that HAS its figure and article shows both, read-only', async ({
  page,
}) => {
  /*
   * ⚠️ THE OTHER DIRECTION, which a «says nothing yet» test cannot see on its own: once the owner
   * enters a figure with its article, the place must print it. A block that always said «لم
   * تُدخَل بعد» would pass the test above for ever.
   *
   * ⛔ AND THERE IS NO CONTROL. Decision 137: a duration whose source cites an ARTICLE is
   * read-only, and «a disabled number box reads as "you could change this if you tried harder"
   * where the figure alone reads as what it is: a fact».
   */
  await mockDurationsScreen(page, [
    {
      ...ROW_8_PLACES[0],
      value: '7',
      kind: 'CALENDAR_DAYS',
      article: 'المادة (12)',
      instrument: 'تعليمات رقم (9) لسنة 2026',
      readOnly: true,
    },
    ...ROW_8_PLACES.slice(1),
  ]);
  await shotAuth(page, ['COMPLIANCE_OFFICER']);
  await page.goto('/sla-policies');

  const row = page.locator('[data-place="REMITTANCE_TO_INSURER"]');
  await expect(row).toContainText('7');
  await expect(row).toContainText('المادة (12)');
  await expect(row).not.toContainText('لم تُدخَل بعد');
  // ⛔ No input, no save — the figure is a fact, not a field.
  await expect(row.locator('input')).toHaveCount(0);
  await expect(row.locator('button')).toHaveCount(0);
});

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════
 * ROW 9b — SUSPENSION BY GEOGRAPHIC BRANCH (ART. 21/b/6).
 *
 * The instrument carries TWO partial sanctions and they are not the same: «5- … في جميع فروع
 * التأمين المرخص له … أو بأي منها» stops a LINE OF BUSINESS, and «6- … في فرع أو أكثر داخل
 * المملكة أو خارجها» closes an ADDRESS.
 *
 * ⛔ BOTH SAY «فرع», which is why every layer keeps them apart — and why the sharpest assertion
 * here is that a reader can tell the two sentences apart on one screen.
 */

/*
 * ⚠️ A REAL LICENCE TERM, copied from `regulatory-compliance.spec.ts`. The suspension block sits
 * inside the licence panel, and with `current: null` the screen draws «no licence term on record»
 * instead — a fixture short of a term tests the wrong screen, which is the row 7i lesson again.
 */
const ROW_9B_LICENSE = {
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

function row9bLicence(over: Record<string, unknown> = {}) {
  return {
    terms: [ROW_9B_LICENSE],
    current: ROW_9B_LICENSE,
    standing: {
      status: 'ACTIVE',
      mayPractise: true,
      standingActDecisionRef: null,
      deemedCancelledUnderArticle14C: false,
      blockedInsuranceBranches: [],
      blockedGeographicBranches: [],
      renewalUnderStudy: { state: 'NOT_PAST_EXPIRY' },
    },
    suspensionState: { branches: [], geographicBranches: [] },
    renewalNotice: {
      stage: 'NONE',
      daysToExpiry: 400,
      expiresAt: '2027-01-01T00:00:00.000Z',
      applicationDueBy: '2026-11-17T00:00:00.000Z',
      renewalFiled: false,
    },
    ...over,
  };
}

async function mockRegulatoryCompliance(
  page: Page,
  licence: Record<string, unknown>,
) {
  await page.route('http://localhost:4000/**', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route('http://localhost:4000/broker-license', (route) =>
    route.fulfill({ status: 200, json: licence }),
  );
}

test('row 9b — a stopped OFFICE branch and a stopped INSURANCE branch read as two different things', async ({
  page,
}) => {
  await mockRegulatoryCompliance(
    page,
    row9bLicence({
      suspensionState: {
        branches: [
          {
            key: 'std:line-1',
            nameAr: 'تأمين المركبات',
            nameEn: 'Motor',
            since: '2026-11-01',
            kind: 'SUSPENSION',
            decisionRef: 'CBJ/2026/41',
          },
        ],
        geographicBranches: [
          {
            key: 'br-1',
            name: 'فرع إربد',
            since: '2026-12-01',
            kind: 'SUSPENSION',
            decisionRef: 'CBJ/2026/47',
          },
        ],
      },
    }),
  );
  await shotAuth(page, ['COMPLIANCE_OFFICER']);
  await page.goto('/regulatory-compliance');

  const panel = page.locator('[data-suspension-state]');
  await expect(panel).toBeVisible();

  /*
   * 🔴 THE TWO SENTENCES SAY WHICH KIND OF «فرع» THEY MEAN. Art. 21/b uses one word for both
   * sanctions, so a screen that printed «موقوف في الفرع «إربد»» beside «موقوف في الفرع
   * «المركبات»» would leave a compliance officer unable to tell which limit their office is
   * under — and the two are different instructions to the business.
   */
  await expect(panel).toContainText('فرع التأمين «تأمين المركبات»');
  await expect(panel).toContainText('فرع المكتب «فرع إربد»');

  /*
   * ⚠️ AND THE PREPOSITION DIFFERS, which carries the whole distinction for a reader: business is
   * issued IN an insurance branch and FROM an office branch.
   */
  await expect(panel).toContainText('الإصدار في فرع التأمين');
  await expect(panel).toContainText('الإصدار من فرع المكتب');

  // ⛔ AND «لا إيقاف على مكتبك» IS ABSENT — two suspensions stand.
  await expect(panel).not.toContainText('لا إيقاف على مكتبك');

  await assertLoadedCleanly(page, 'row-09b-suspension-by-geographic-branch');
});

test('row 9b — a GEOGRAPHIC suspension alone still ends «no suspension», which one list could not do', async ({
  page,
}) => {
  /*
   * 🔴 THE CASE A SINGLE LIST WOULD HAVE GOT WRONG. Before row 9b the screen's «nothing is
   * stopped» sentence was decided by `branches.length === 0` alone — so an office closed in
   * Irbid by art. 21/b/6, with no insurance-branch act at all, would have been told «لا إيقاف
   * على مكتبك» on the one screen that exists to report a suspension.
   */
  await mockRegulatoryCompliance(
    page,
    row9bLicence({
      suspensionState: {
        branches: [],
        geographicBranches: [
          {
            key: 'br-1',
            name: 'فرع العقبة',
            since: '2026-12-01',
            kind: 'CANCELLATION',
            decisionRef: 'CBJ/2026/48',
          },
        ],
      },
    }),
  );
  await shotAuth(page, ['COMPLIANCE_OFFICER']);
  await page.goto('/regulatory-compliance');

  const panel = page.locator('[data-suspension-state]');
  await expect(panel).toContainText('فرع المكتب «فرع العقبة»');
  await expect(panel).not.toContainText('لا إيقاف على مكتبك');
});

test('row 9b — and an office with neither still reads «لا إيقاف على مكتبك»', async ({
  page,
}) => {
  /*
   * ⚠️ THE NON-VACUITY HALF. A screen that had simply stopped printing «nothing is stopped»
   * would pass both tests above, and would leave every office in the product unable to tell
   * «nothing is stopped» from «I could not find out» — this product's four-state rule.
   */
  await mockRegulatoryCompliance(page, row9bLicence());
  await shotAuth(page, ['COMPLIANCE_OFFICER']);
  await page.goto('/regulatory-compliance');

  await expect(
    page.locator('[data-suspension-state-none]'),
  ).toContainText('لا إيقاف على مكتبك');
});
