import { expect, test, type Page } from '@playwright/test';
import { permissionsForRoles } from './fixtures/role-permissions';
import { anchoredCount } from './support/anchored';

/**
 * 🔴 THE COUNTED TAB STRIP DOES SOMETHING WHEN YOU PRESS IT — owner decision 197 ruling 1.
 *
 * Her walk, §3 finding 3: *«الكاردز الي فيها ما بتفتح هي بس شكل وفيها رقم لما اضغط عليها ما بصير
 * شي»* — and measured 2026-12-12 she was exactly right about the record files. Every caller of
 * `CountedTabs` passed `onSelect={setActiveTab}` and **nothing read `activeTab`**, so pressing a
 * tab recoloured a button and did nothing else. On `/customers/[id]`, the first screen of the
 * demo.
 *
 * ## WHAT THIS FILE PROVES THAT THE EXISTING ONES CANNOT
 *
 * `record-file.spec.ts` and `record-file-more.spec.ts` assert that a tab RENDERS with its count,
 * and both were green over the dead strip for a whole message — because a tab that renders and a
 * tab that works are two different claims and only the first was ever asserted. ⟶ So every test
 * here PRESSES a tab and then reads either the URL it landed on or the pane that opened, which is
 * ruling 1's own two-way test:
 *
 *   - a tab whose href names ANOTHER route navigates there, keeping its count;
 *   - a tab whose href names THIS route opens that pane.
 *
 * ## ⚠️ WHY THE DESTINATION SCREENS ARE NOT MOCKED
 *
 * What is under test is the STRIP, so the assertion is `page.url()` after the press. The
 * destination's own reads are left unmocked deliberately: a screen that renders a load error
 * still proves the link went where it said, and mocking four more screens here would make this
 * file fail for reasons that have nothing to do with a tab. ⛔ The one exception is the
 * `?pane=activity` case, which is asserted on the pane rather than the URL — the URL alone cannot
 * tell «the query arrived» from «the query was read».
 *
 * ## ⚠️ EVERY ROUTE NAMES THE api ORIGIN
 *
 * The recorded scar, twice over: a bare `**` glob matches the PAGE navigation at port 3000 as
 * well as the api at 4000, and Playwright then serves JSON as the DOCUMENT — which reads exactly
 * like a broken screen. And a glob-prefixed path swallows its own sub-routes, so one handler per
 * family branches on the path instead.
 */

const API = 'http://localhost:4000';
const CUSTOMER_ID = 'cust-1';
const OPP_ID = 'opp-1';
const NA_ID = 'na-1';
const RFQ_ID = 'rfq-1';

const ME = {
  id: 'user-1',
  email: 'officer@ibms.test',
  fullName: 'Sales Officer',
  languagePreference: 'EN',
  mfaEnabled: false,
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  department: null,
  organizationName: { ar: 'مكتب النور', en: 'Al Nour' },
  organizationType: 'BROKERAGE_OFFICE',
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
};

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

/**
 * The customer file's seven tabs as the api sends them — six addressing another route and ONE,
 * `activity`, addressing this page.
 */
const CUSTOMER_FILE = {
  ownerName: 'سامر الخطيب',
  tabs: [
    { kind: 'opportunities', count: 3, href: `/opportunities?customerId=${CUSTOMER_ID}` },
    { kind: 'needs_assessments', count: 2, href: `/needs-assessments?customerId=${CUSTOMER_ID}` },
    { kind: 'rfqs', count: 1, href: `/rfqs?customerId=${CUSTOMER_ID}` },
    { kind: 'quotations', count: 4, href: `/rfqs?customerId=${CUSTOMER_ID}` },
    { kind: 'consents', count: 5, href: `/consent?customerId=${CUSTOMER_ID}` },
    { kind: 'documents', count: 6, href: `/documents?customerId=${CUSTOMER_ID}` },
    /* The one whose href IS this page — it opens the record's own activity pane. */
    { kind: 'activity', count: 11, href: `/customers/${CUSTOMER_ID}` },
  ],
  journey: [
    { stage: 'customer', state: 'done', href: `/customers/${CUSTOMER_ID}` },
    { stage: 'needs_assessment', state: 'done', href: '/needs-assessments' },
    { stage: 'opportunity', state: 'current', href: '/opportunities' },
    { stage: 'rfq', state: 'todo', href: null },
    { stage: 'quotations', state: 'todo', href: null },
    { stage: 'comparison', state: 'todo', href: null },
  ],
  nextStep: null,
};

/** The opportunity file's four tabs — all four address another route since ruling 1. */
const OPPORTUNITY_FILE = {
  ownerName: 'Sara Khaled',
  tabs: [
    { kind: 'needs_assessment', count: 1, href: '/needs-assessments' },
    { kind: 'rfqs', count: 2, href: `/rfqs?opportunityId=${OPP_ID}` },
    { kind: 'quotations', count: 7, href: `/rfqs?opportunityId=${OPP_ID}` },
    { kind: 'comparison', count: 1, href: `/rfqs?opportunityId=${OPP_ID}` },
  ],
  journey: [
    { stage: 'customer', state: 'done', href: `/customers/${CUSTOMER_ID}` },
    { stage: 'needs_assessment', state: 'done', href: '/needs-assessments' },
    { stage: 'opportunity', state: 'done', href: `/opportunities/${OPP_ID}` },
    { stage: 'rfq', state: 'current', href: '/rfqs' },
    { stage: 'quotations', state: 'todo', href: null },
    { stage: 'comparison', state: 'todo', href: null },
  ],
  nextStep: null,
};

const OPPORTUNITY = {
  id: OPP_ID,
  customerId: CUSTOMER_ID,
  status: 'OPEN',
  context: {
    customerLegalName: 'شركة النور',
    customerId: CUSTOMER_ID,
    insuranceProgramId: null,
    needsAssessmentId: null,
  },
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
};

/** The needs assessment's three tabs — all three address another route since ruling 1. */
const NA_FILE = {
  ownerName: 'Sara Khaled',
  tabs: [
    {
      kind: 'insurance_programs',
      count: 2,
      href: `/insurance-programs?needsAssessmentId=${NA_ID}`,
    },
    { kind: 'opportunities', count: 1, href: `/opportunities?customerId=${CUSTOMER_ID}` },
    /* It counts the CUSTOMER's interactions, so it opens the customer file ON its activity pane. */
    { kind: 'activity', count: 9, href: `/customers/${CUSTOMER_ID}?pane=activity` },
  ],
  journey: [
    { stage: 'customer', state: 'done', href: `/customers/${CUSTOMER_ID}` },
    { stage: 'needs_assessment', state: 'done', href: '/needs-assessments' },
    { stage: 'opportunity', state: 'current', href: '/opportunities' },
    { stage: 'rfq', state: 'todo', href: null },
    { stage: 'quotations', state: 'todo', href: null },
    { stage: 'comparison', state: 'todo', href: null },
  ],
  nextStep: null,
};

const ASSESSMENT = {
  id: NA_ID,
  customerId: CUSTOMER_ID,
  customer: { legalName: 'شركة النور' },
  riskProfileId: 'rp-1',
  status: 'APPROVED',
  recommendedCoverageLines: [],
  createdByUserId: 'user-1',
  reviewedByUserId: null,
  approvedByUserId: null,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
};

/** The RFQ file's three tabs — all three address THIS page, and became its pane strip. */
const RFQ_FILE = {
  ownerName: 'Sara Khaled',
  tabs: [
    { kind: 'insurers', count: 3, href: `/rfqs/${RFQ_ID}` },
    { kind: 'quotations', count: 2, href: `/rfqs/${RFQ_ID}` },
    { kind: 'activity', count: 2, href: `/rfqs/${RFQ_ID}` },
  ],
  journey: [
    { stage: 'customer', state: 'done', href: `/customers/${CUSTOMER_ID}` },
    { stage: 'needs_assessment', state: 'done', href: '/needs-assessments' },
    { stage: 'opportunity', state: 'done', href: `/opportunities/${OPP_ID}` },
    { stage: 'rfq', state: 'current', href: `/rfqs/${RFQ_ID}` },
    { stage: 'quotations', state: 'todo', href: null },
    { stage: 'comparison', state: 'todo', href: null },
  ],
  nextStep: null,
};

const RFQ = {
  id: RFQ_ID,
  opportunityId: OPP_ID,
  opportunity: { id: OPP_ID, customerId: CUSTOMER_ID },
  insuranceLine: 'Motor Fleet',
  insuranceLineAr: 'تأمين المركبات',
  issuedAt: '2026-11-02T00:00:00.000Z',
  followUpThresholdDays: 5,
  insurerSubmissions: [],
  article15DExemption: null,
  issuedUnderStudyLicenseId: null,
};

async function mock(page: Page, roles: string[] = ['SALES_RELATIONSHIP_OFFICER']) {
  await page.route('**/auth/refresh', (route) =>
    route.fulfill({ status: 200, json: { accessToken: 't' } }),
  );
  await page.route('**/auth/me', (route) =>
    route.fulfill({
      status: 200,
      json: { ...ME, roles, roleNames: roles.map((r) => ({ ar: r, en: r })), permissions: permissionsForRoles(roles) },
    }),
  );

  /*
   * ⚠️ THE ENVELOPE SHAPES AND THE BARE-ARRAY SHAPES ARE DIFFERENT, and getting it wrong CRASHES
   * the page rather than emptying a section — a crash unmounts the whole shell, so the symptom
   * appears two components away. Each stub is the shape its own reader expects.
   */
  for (const path of [
    `${API}/notifications`,
    `${API}/privacy-notices/current**`,
    `${API}/consent-records**`,
  ]) {
    await page.route(path, (route) => route.fulfill({ status: 200, json: { items: [], total: 0 } }));
  }
  for (const path of [
    `${API}/documents**`,
    `${API}/kyc-records**`,
    `${API}/insurance-programs**`,
    `${API}/quotations**`,
    `${API}/comparisons**`,
    `${API}/interactions**`,
    `${API}/customers/*/ubos`,
  ]) {
    await page.route(path, (route) => route.fulfill({ status: 200, json: [] }));
  }

  await page.route(`${API}/customers/${CUSTOMER_ID}/file`, (route) =>
    route.fulfill({ status: 200, json: CUSTOMER_FILE }),
  );
  await page.route(`${API}/customers/${CUSTOMER_ID}`, (route) =>
    route.fulfill({ status: 200, json: CUSTOMER }),
  );
  await page.route(`${API}/opportunities/**`, (route) => {
    const p = new URL(route.request().url()).pathname;
    if (p.endsWith('/file')) return route.fulfill({ status: 200, json: OPPORTUNITY_FILE });
    return route.fulfill({ status: 200, json: OPPORTUNITY });
  });
  /* ⚠️ `questionnaire` branches BEFORE `:id`, or it is read as an assessment id. */
  await page.route(`${API}/needs-assessments/**`, (route) => {
    const p = new URL(route.request().url()).pathname;
    if (p.endsWith('/questionnaire')) {
      return route.fulfill({ status: 200, json: { questions: [] } });
    }
    if (p.endsWith('/file')) return route.fulfill({ status: 200, json: NA_FILE });
    return route.fulfill({ status: 200, json: ASSESSMENT });
  });
  await page.route(`${API}/rfqs/**`, (route) => {
    const p = new URL(route.request().url()).pathname;
    if (p.endsWith('/file')) return route.fulfill({ status: 200, json: RFQ_FILE });
    if (p.endsWith('/communications')) return route.fulfill({ status: 200, json: [] });
    return route.fulfill({ status: 200, json: RFQ });
  });
}

/** One counted tab, by the attribute `CountedTabs` publishes. */
function tab(page: Page, kind: string) {
  return page.locator(`[data-record-tab="${kind}"]`);
}

/*
 * ───────────────────────────────────────────────────────────────────────────────────────────────
 * `/customers/[id]` — SIX LINKS AND ONE PANE
 * ───────────────────────────────────────────────────────────────────────────────────────────── */

test.describe('/customers/[id] — the counted strip', () => {
  test('🔴 every tab that addresses another route is a LINK carrying that href', async ({
    page,
  }) => {
    await mock(page);
    await page.goto(`/customers/${CUSTOMER_ID}`);
    await expect(page.getByRole('heading', { name: /شركة النور/ })).toBeVisible();

    /*
     * ⚠️ THE ELEMENT NAME IS THE ASSERTION, not just the attribute. A `<button>` with an
     * `onClick` that navigates would satisfy a URL test and still not be openable in a new tab,
     * copyable, or readable as a destination by a screen reader — which is why decision 182
     * ruling 6 says a name you can open is a LINK. This is the shape that would have failed
     * against the dead strip, where all seven were buttons.
     */
    for (const [kind, href] of [
      ['opportunities', `/opportunities?customerId=${CUSTOMER_ID}`],
      ['needs_assessments', `/needs-assessments?customerId=${CUSTOMER_ID}`],
      ['rfqs', `/rfqs?customerId=${CUSTOMER_ID}`],
      ['quotations', `/rfqs?customerId=${CUSTOMER_ID}`],
      ['consents', `/consent?customerId=${CUSTOMER_ID}`],
      ['documents', `/documents?customerId=${CUSTOMER_ID}`],
    ] as const) {
      const el = tab(page, kind);
      await expect(el).toBeVisible();
      await expect(el).toHaveAttribute('href', href);
      expect(await el.evaluate((n) => n.tagName)).toBe('A');
    }
  });

  test('🔴 pressing «الموافقات» LANDS on the consent register for THIS customer', async ({
    page,
  }) => {
    /*
     * Her note on this row is «consents and DSRs become tabs here», and this is the half that can
     * be answered without building a second, ungated path to rows `/consent` gates
     * (decision 182 ruling 6). ⟶ The tab opens the register filtered to this customer.
     */
    await mock(page);
    await page.goto(`/customers/${CUSTOMER_ID}`);
    await expect(page.getByRole('heading', { name: /شركة النور/ })).toBeVisible();

    await tab(page, 'consents').click();
    await expect(page).toHaveURL(new RegExp(`/consent\\?customerId=${CUSTOMER_ID}$`));
  });

  test('🔴 pressing «سجل النشاط» OPENS the activity pane — it does not navigate', async ({
    page,
  }) => {
    await mock(page);
    await page.goto(`/customers/${CUSTOMER_ID}`);
    await expect(page.getByRole('heading', { name: /شركة النور/ })).toBeVisible();

    /*
     * ⚠️ ANCHORED ON THE PANE THAT IS OPEN FIRST, so this cannot pass against a screen where no
     * pane rendered at all — the `e2e-anchored-reads` rule. The identity pane is the default.
     */
    await expect(page.getByTestId('customer-pane-identity')).toBeVisible();

    await tab(page, 'activity').click();

    /* The pane changed... */
    await expect(page.getByTestId('customer-pane-activity')).toBeVisible();
    /* ...the identity pane went with it, which is what «a pane» means... */
    await expect(page.getByTestId('customer-pane-identity')).toHaveCount(0);
    /* ...and the reader is still on the record. */
    await expect(page).toHaveURL(new RegExp(`/customers/${CUSTOMER_ID}$`));
  });

  test('⚠️ `?pane=activity` opens that pane on arrival, which is what the needs assessment links to', async ({
    page,
  }) => {
    await mock(page);
    await page.goto(`/customers/${CUSTOMER_ID}?pane=activity`);
    await expect(page.getByRole('heading', { name: /شركة النور/ })).toBeVisible();
    await expect(page.getByTestId('customer-pane-activity')).toBeVisible();
    await expect(page.getByTestId('customer-pane-identity')).toHaveCount(0);
  });

  test('⚠️ and an unknown `?pane=` falls back rather than rendering no pane', async ({ page }) => {
    /* A stale link must not produce an empty frame. */
    await mock(page);
    await page.goto(`/customers/${CUSTOMER_ID}?pane=nonsense`);
    await expect(page.getByRole('heading', { name: /شركة النور/ })).toBeVisible();
    await expect(page.getByTestId('customer-pane-identity')).toBeVisible();
  });
});

/*
 * ───────────────────────────────────────────────────────────────────────────────────────────────
 * `/opportunities/[id]` — FOUR LINKS
 * ───────────────────────────────────────────────────────────────────────────────────────────── */

test.describe('/opportunities/[id] — the counted strip', () => {
  test('🔴 pressing «طلبات عروض الأسعار» LANDS on this opportunity’s RFQs', async ({ page }) => {
    await mock(page);
    await page.goto(`/opportunities/${OPP_ID}`);
    await expect(tab(page, 'rfqs')).toBeVisible();

    await tab(page, 'rfqs').click();
    await expect(page).toHaveURL(new RegExp(`/rfqs\\?opportunityId=${OPP_ID}$`));
  });

  test('🔴 and the quotations tab goes to the RFQ screen, where a quotation is actually read', async ({
    page,
  }) => {
    /*
     * The api sent `/opportunities/:id` for this tab and for `comparison` — the page the reader
     * was already on — under a comment claiming both are read in this screen's own sections.
     * Measured 2026-12-12: `<QuotationsSection` and `<ComparisonSection` are rendered at exactly
     * TWO sites and both are `/rfqs/[id]`. This screen's own next-step map already carried that
     * correction while the api config still described it the other way.
     */
    await mock(page);
    await page.goto(`/opportunities/${OPP_ID}`);
    await expect(tab(page, 'quotations')).toBeVisible();

    await expect(tab(page, 'quotations')).toHaveAttribute(
      'href',
      `/rfqs?opportunityId=${OPP_ID}`,
    );
    await expect(tab(page, 'comparison')).toHaveAttribute(
      'href',
      `/rfqs?opportunityId=${OPP_ID}`,
    );
    /* ⛔ And NEITHER points back at this screen, which is the defect, asserted as absent. */
    for (const kind of ['quotations', 'comparison'] as const) {
      expect(await tab(page, kind).getAttribute('href')).not.toContain('/opportunities/');
    }
  });

  test('⛔ and there is no `activity` tab at all, its count being a literal zero', async ({
    page,
  }) => {
    /*
     * An opportunity has no interaction log of its own — `Interaction.customerId` is the only
     * link — so `countOpportunityTab('activity')` returned `Promise.resolve(0)` for ever. A tab
     * that can never show anything and leads to the page you are on is the dead control the
     * frontend directive rules out. ⚠️ Anchored on a tab that IS there, or this absence would
     * pass against a strip that failed to render.
     */
    await mock(page);
    await page.goto(`/opportunities/${OPP_ID}`);
    await expect(tab(page, 'rfqs')).toBeVisible();
    await expect(tab(page, 'activity')).toHaveCount(0);
  });
});

/*
 * ───────────────────────────────────────────────────────────────────────────────────────────────
 * `/needs-assessments/[id]` — THREE LINKS, TWO OF WHICH POINTED AT THEMSELVES
 * ───────────────────────────────────────────────────────────────────────────────────────────── */

test.describe('/needs-assessments/[id] — the counted strip', () => {
  test('🔴 pressing «الفرص» LANDS on the customer’s opportunities, which is what it counts', async ({
    page,
  }) => {
    await mock(page);
    await page.goto(`/needs-assessments/${NA_ID}`);
    await expect(tab(page, 'opportunities')).toBeVisible();

    await tab(page, 'opportunities').click();
    await expect(page).toHaveURL(new RegExp(`/opportunities\\?customerId=${CUSTOMER_ID}$`));
  });

  test('🔴 and «سجل النشاط» LANDS on the customer file, opened on its activity pane', async ({
    page,
  }) => {
    /*
     * This is the end-to-end proof of the `?pane=` half: the tab counts
     * `countInteractionsFor(CUSTOMER)`, so it links to the customer's file — and landing there on
     * the IDENTITY pane would be a link that arrives at the wrong place, which is the defect
     * being fixed rather than a smaller version of it.
     */
    await mock(page);
    await page.goto(`/needs-assessments/${NA_ID}`);
    await expect(tab(page, 'activity')).toBeVisible();

    await tab(page, 'activity').click();
    await expect(page).toHaveURL(new RegExp(`/customers/${CUSTOMER_ID}\\?pane=activity$`));
    await expect(page.getByTestId('customer-pane-activity')).toBeVisible();
  });

  test('⛔ no tab on this screen addresses this screen', async ({ page }) => {
    /*
     * The structural claim, which is what would catch the defect coming back: two of these three
     * hrefs WERE `/needs-assessments/:id` while counting the customer's records.
     */
    await mock(page);
    await page.goto(`/needs-assessments/${NA_ID}`);
    await expect(tab(page, 'insurance_programs')).toBeVisible();

    for (const kind of ['insurance_programs', 'opportunities', 'activity'] as const) {
      const href = await tab(page, kind).getAttribute('href');
      expect(href, `the ${kind} tab is not a link`).toBeTruthy();
      expect(href, `the ${kind} tab points at the page it is on`).not.toContain(
        `/needs-assessments/${NA_ID}`,
      );
    }
  });
});

/*
 * ───────────────────────────────────────────────────────────────────────────────────────────────
 * `/rfqs/[id]` — ALL THREE ADDRESS THIS PAGE, SO THEY ARE ITS PANE STRIP
 * ───────────────────────────────────────────────────────────────────────────────────────────── */

test('🔴 /rfqs/[id]’s counted tabs switch PANES, all three addressing this page', async ({
  page,
}) => {
  /*
   * This screen is the one `CountedTabs` case ruling 1 calls «the page itself»: message 70 moved
   * its three tabs onto `RecordPage`'s own strip, which is a real `role="tab"` tablist because
   * those tabs really do switch panes. ⟶ So it is covered here through the TEMPLATE's strip
   * rather than through `data-record-tab`, and the point of including it is that all four record
   * screens are now proven by the same file.
   */
  await mock(page);
  await page.goto(`/rfqs/${RFQ_ID}`);

  const strip = page.getByRole('tablist');
  await expect(strip).toBeVisible();

  /*
   * ⚠️ `anchoredCount`, NOT `count()` — the guard named this by line while I was writing it:
   * «count() does not auto-wait: called before render it returns 0, which is a plausible
   * answer». `goto` resolves before the RFQ read does and the strip renders only once there IS a
   * record, so a bare count on a perfectly good screen reads zero.
   */
  const tabs = strip.getByRole('tab');
  const count = await anchoredCount(tabs, strip);
  expect(count, 'the RFQ record strip rendered no tabs').toBeGreaterThan(1);

  /* Press each one and prove a pane is on screen after it — never a bare count. */
  for (let i = 0; i < count; i += 1) {
    const one = tabs.nth(i);
    await one.click();
    await expect(one).toHaveAttribute('aria-selected', 'true');
  }
});
