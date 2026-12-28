import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { permissionsForRoles } from './fixtures/role-permissions';
import {
  expectLayoutOnlyControl,
  useTheme,
  type BaseTheme,
  expectBaseShapedPrimitive,
} from './fixtures/base-style';

const ME_BASE = {
  id: 'user-1',
  email: 'officer@ibms.test',
  fullName: 'Placement Officer',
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

/** 🔴 OWNER DECISION 150 RULING 1 — one envelope per endpoint now, both branches. */
function paged<T>(items: T[]) {
  return { items, total: items.length, page: 0, pageSize: 50 };
}

const PROGRAM_LIST = [
  {
    id: 'prog-1',
    riskProfileId: 'rp-1',
    needsAssessmentId: 'na-1',
    assembledByUserId: 'user-1',
    status: 'DRAFT',
    createdAt: '2026-03-01T00:00:00.000Z',
    /* 🔴 OWNER DECISION 150 RULING 1 — every list row names its customer, reached through the
       risk profile, because `InsuranceProgram` carries no customer column of its own. */
    riskProfile: { customer: { id: 'cust-1', legalName: 'Acme Trading' } },
    lines: [
      {
        id: 'l1',
        insuranceProgramId: 'prog-1',
        insuranceLine: 'Property All Risks',
        sumInsuredBasis: '500000.000',
      },
      {
        id: 'l2',
        insuranceProgramId: 'prog-1',
        insuranceLine: 'Public Liability',
        sumInsuredBasis: null,
      },
    ],
  },
];

const PROGRAM_DETAIL = {
  ...PROGRAM_LIST[0],
  context: {
    needsAssessmentId: 'na-1',
    needsAssessmentStatus: 'APPROVED',
    recommendedCoverageLines: ['Property All Risks (Fire)', 'Public Liability'],
    riskProfileId: 'rp-1',
    customerId: 'cust-1',
    // 🔴 OWNER DECISION 163 RULING 1 — «برنامج التأمين — {اسم البرنامج} — {اسم العميل}».
    customerLegalName: 'Acme Trading Co',
    siteLabel: 'Head office',
    sumInsured: {
      propertySumInsured: '500000.000',
      businessInterruptionSumInsured: '0.000',
      totalSumInsured: '500000.000',
      indemnityPeriodMonths: null,
      fleetVehicleCount: 0,
      assetCount: 1,
    },
    surveyComplete: true,
  },
};

const APPROVED_NA = {
  id: 'na-1',
  riskProfileId: 'rp-1',
  questionnaireAnswers: {},
  recommendedCoverageLines: ['Property All Risks (Fire)', 'Public Liability'],
  // Contents §ج row ٢١ — the api sends this on EVERY needs-assessment route, and this fixture
  // is served at `/needs-assessments/na-1`. Empty is the honest value here: this spec is about
  // the programme and asserts the English line names, so no Arabic name is needed — but the KEY
  // must exist, or an Arabic render of that route reads it off `undefined`.
  recommendedCoverageLineNamesAr: {},
  status: 'APPROVED',
  createdByUserId: 'sales-1',
  reviewedByUserId: 'mgr-1',
  approvedByUserId: 'mgr-1',
  createdAt: '2026-02-01T00:00:00.000Z',
  updatedAt: '2026-02-15T00:00:00.000Z',
};

async function mockPrograms(
  page: Page,
  opts: { listStatus?: number; list?: unknown; onFinalize?: () => void } = {},
) {
  await page.route('http://localhost:4000/insurance-programs**', (route) => {
    const url = route.request().url();
    const method = route.request().method();

    if (/\/insurance-programs\/prog-1\/finalize/.test(url)) {
      opts.onFinalize?.();
      return route.fulfill({
        status: 201,
        json: { ...PROGRAM_DETAIL, status: 'FINALIZED' },
      });
    }
    if (/\/insurance-programs\/prog-1(\?|$)/.test(url)) {
      return route.fulfill({ status: 200, json: PROGRAM_DETAIL });
    }
    if (method === 'POST') {
      return route.fulfill({ status: 201, json: PROGRAM_DETAIL });
    }
    return route.fulfill({
      status: opts.listStatus ?? 200,
      json:
        opts.listStatus === 403
          ? {
              code: 'PERMISSION_IS_NOT_HELD', message:
                'You do not hold a permission required to perform this action',
            }
          : paged((opts.list ?? PROGRAM_LIST) as unknown[]),
    });
  });
  await page.route('http://localhost:4000/needs-assessments/na-1**', (route) =>
    route.fulfill({ status: 200, json: APPROVED_NA }),
  );
}

test("lists a customer's programs and opens one", async ({ page }) => {
  await mockAuth(page, ['PLACEMENT_TECHNICAL_OFFICER']);
  await mockPrograms(page);

  await page.goto('/insurance-programs?customerId=cust-1');
  await expect(
    page.getByRole('heading', { name: 'Insurance programs' }),
  ).toBeVisible();
  /*
   * 🔴 THE ROW IS OPENED BY THE CUSTOMER'S NAME SINCE MESSAGE 70 §5. The card was a `<button>`
   * carrying «Open the insurance program assembled on {date}» in an `aria-label`, with the status
   * as its visible heading and the customer as a meta row — so the one thing a reader scans for was
   * the third line, and the accessible name was a sentence about a date.
   *
   * ⟶ Decision 182 ruling 6: a name with a destination IS the control, so the row's own name is
   * the customer's and `iprogOpenProgramAria` is no longer read. ⛔ That key is KEPT, the Arabic
   * in it being hers — the `oppListCustomerLabel` precedent.
   */
  await page.getByRole('link', { name: 'Acme Trading', exact: true }).click();

  await expect(page).toHaveURL('/insurance-programs/prog-1');
  await expect(
    // 🔴 OWNER DECISION 163 RULING 1 — the customer's name joined the title. CORRECTED to the
    // ruled three-part shape rather than loosened to a prefix match.
    page.getByRole('heading', {
      name: 'Insurance program — Head office — Acme Trading Co',
    }),
  ).toBeVisible();
  await expect(
    page.getByRole('cell', { name: 'Property All Risks' }),
  ).toBeVisible();
  await expect(
    page.getByRole('cell', { name: 'set at quotation' }),
  ).toBeVisible();
});

test('shows an empty state when the customer has no program yet', async ({
  page,
}) => {
  await mockAuth(page, ['PLACEMENT_TECHNICAL_OFFICER']);
  await mockPrograms(page, { list: [] });

  await page.goto('/insurance-programs?customerId=cust-1');
  await expect(
    page.getByText('No insurance program yet for this customer'),
  ).toBeVisible();
});

/*
 * 🔴 OWNER DECISION 150 RULING 1 — THIS TEST IS INVERTED, AND THAT IS THE RULING.
 *
 * It used to assert that opening `/insurance-programs` from the sidebar showed «No customer
 * selected» and nothing else. That sentence WAS the defect the owner's second walk reported: the
 * navigation led to a screen with one line of prose on it. The screen now lists everything the
 * caller may read, so what is asserted is the list — and, because the old behaviour is the thing
 * being removed, that the prompt is GONE.
 */
test('lists everything the caller may read when no customer is in the URL', async ({
  page,
}) => {
  await mockAuth(page, ['PLACEMENT_TECHNICAL_OFFICER']);
  await mockPrograms(page);

  await page.goto('/insurance-programs');
  await expect(
    page.getByRole('heading', { name: 'Insurance programs' }),
  ).toBeVisible();
  // The row is there AND it names its customer — the half that makes a book-wide row usable.
  await expect(page.getByText('Acme Trading')).toBeVisible();
  await expect(page.locator('main [role="alert"]')).toHaveCount(0);
  // And the search control the ruling asks for.
  await expect(page.getByRole('button', { name: 'Search' })).toBeVisible();
});

test('the book-wide list searches, and the term reaches the server', async ({
  page,
}) => {
  await mockAuth(page, ['PLACEMENT_TECHNICAL_OFFICER']);
  const asked: string[] = [];
  await page.route('http://localhost:4000/insurance-programs**', (route) => {
    asked.push(route.request().url());
    return route.fulfill({ status: 200, json: paged(PROGRAM_LIST) });
  });

  await page.goto('/insurance-programs');
  await expect(page.getByText('Acme Trading')).toBeVisible();
  /* ⚠️ BY ITS LABEL, NOT BY AN `id`: the search box is a `Field` now, which generates the id
     and owns the association — a caller setting its own `id` after the spread orphans the label,
     which is recorded in `Field`'s header. */
  await page.getByLabel('Search', { exact: true }).fill('Acme');
  await page.getByRole('button', { name: 'Search' }).click();
  // ⛔ The SERVER does the filtering. A screen that narrowed the rows it already had would
  // disagree with the page control beside it the moment the book outgrew one page.
  await expect
    .poll(() => asked.some((u) => u.includes('search=Acme')))
    .toBe(true);
});

test('shows a friendly message when the user lacks read permission', async ({
  page,
}) => {
  await mockAuth(page, ['CLAIMS_OFFICER']);
  await mockPrograms(page, { listStatus: 403 });

  await page.goto('/insurance-programs?customerId=cust-1');
  await expect(page.locator('main [role="alert"]')).toContainText(
    "(program.read)",
  );
});

test('a Placement Officer can finalize a DRAFT program', async ({ page }) => {
  await mockAuth(page, ['PLACEMENT_TECHNICAL_OFFICER']);
  let finalized = false;
  await mockPrograms(page, {
    onFinalize: () => {
      finalized = true;
    },
  });

  await page.goto('/insurance-programs/prog-1');
  await page.getByRole('button', { name: 'Finalize' }).click();
  await expect.poll(() => finalized).toBe(true);
  /*
   * ⚠️ RE-POINTED BY MESSAGE 74 ROW 9c, WITH THE CLAIM INTACT. The status was a
   * `<p style={{ opacity: 0.8 }}>` reading «Status: FINALIZED» under the heading; on `RecordPage`
   * it is the record's BADGE, which is both where a reader looks for it and legible — the faded
   * line was `check:opacity-muting`'s own subject on the one fact saying where the programme is.
   */
  /*
   * ⚠️ «Finalized», THE WORDED VALUE — and the case matters here where it did not before.
   * The old assertion used `getByText('Status: FINALIZED')`, and `getByText` with a STRING is
   * case-insensitive substring matching, so it passed over a screen rendering «Status: Finalized».
   * `toContainText` is case-SENSITIVE, which is the stricter reading and the one worth having.
   */
  await expect(page.locator('[data-record-status]')).toContainText('Finalized');
});

test('assembles a program from an approved needs assessment', async ({
  page,
}) => {
  await mockAuth(page, ['PLACEMENT_TECHNICAL_OFFICER']);
  await mockPrograms(page);

  await page.goto('/insurance-programs/new?needsAssessmentId=na-1');
  await expect(
    page.getByRole('heading', { name: 'Assemble an insurance program' }),
  ).toBeVisible();
  await expect(page.getByText('Property All Risks (Fire)')).toBeVisible();
  await page
    .getByRole('button', { name: 'Assemble insurance program' })
    .click();
  await expect(page).toHaveURL('/insurance-programs/prog-1');
});

test('program list and detail screens have no serious/critical accessibility violations @a11y', async ({
  page,
}) => {
  await mockAuth(page, ['PLACEMENT_TECHNICAL_OFFICER']);
  await mockPrograms(page);

  await page.goto('/insurance-programs?customerId=cust-1');
  await expect(
    page.getByRole('link', { name: 'Acme Trading', exact: true }),
  ).toBeVisible();
  const listResults = await new AxeBuilder({ page }).analyze();
  expect(
    listResults.violations.filter(
      (v) => v.impact === 'serious' || v.impact === 'critical',
    ),
  ).toEqual([]);

  await page.goto('/insurance-programs/prog-1');
  await expect(page.getByText('Program lines')).toBeVisible();
  const detailResults = await new AxeBuilder({ page }).analyze();
  expect(
    detailResults.violations.filter(
      (v) => v.impact === 'serious' || v.impact === 'critical',
    ),
  ).toEqual([]);
});

test('the finalize control is reachable via keyboard', async ({ page }) => {
  await mockAuth(page, ['PLACEMENT_TECHNICAL_OFFICER']);
  await mockPrograms(page);

  await page.goto('/insurance-programs/prog-1');
  const finalize = page.getByRole('button', { name: 'Finalize' });
  await finalize.focus();
  await expect(finalize).toBeFocused();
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
  test(`decision 163 §1 — the programme back button takes the base shape in ${theme}`, async ({
    page,
  }) => {
    await useTheme(page, theme);
    await mockAuth(page, ['PLACEMENT_TECHNICAL_OFFICER']);
    await mockPrograms(page);
    await page.goto('/insurance-programs/prog-1');
    /*
     * ⚠️ `expectBaseShapedPrimitive`, NOT `expectLayoutOnlyControl` — message 74 row 9c made
     * this control the `Button` PRIMITIVE, where it was a bare `<button style={{cursor}}>`.
     * 🔴 The decision's claim is unchanged: the back control takes the BASE shape in both
     * themes. What changed is which probe can see it — the bare-control one refuses anything
     * with a className by design, and the primitive carries one.
     */
    await expectBaseShapedPrimitive(
      page.getByRole('button', { name: '← All insurance programs' }),
      theme,
      '/insurance-programs/[id] back button',
    );
  });
}
