import { paidAtOnce } from "./support/instalments";
import { expect, test, type Page } from "@playwright/test";
import { permissionsForRoles } from "./fixtures/role-permissions";
import { openOpportunityPane } from "./support/opportunity-pane";

// Part F item #8 — "Four-state (loading/empty/error/populated) screenshot
// evidence per screen" — a verification DISCIPLINE overlay on items #1-7,
// not a separate build item (ibms-brain/meta/context/bilingual-ui.md).
// Scoped, per the user's own confirmed decision, to the screens items #1-7
// actually built/touched — not a blanket sweep of every page in the app.
// Captures whichever of the 4 states are genuinely applicable per screen
// (verification-contract.md's own "Only applicable states need to be
// implemented for a specific page" allowance) as plain PNG evidence
// (`page.screenshot()`, no pixel-diff baseline — a lower-maintenance choice
// than `toHaveScreenshot()` on a bilingual RTL/LTR app where font-rendering
// differences across platforms would otherwise cause noisy false failures),
// saved under `test-results/four-state-screenshots/<screen>/<state>.png`
// (already covered by the existing `test-results/` gitignore entry — not
// committed, the same treatment Playwright's own trace/video artifacts get).

const ME_BASE = {
  id: "user-1",
  email: "officer@ibms.test",
  fullName: "Verification Officer",
  languagePreference: "EN",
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
  languagePreference: "AR" | "EN" = "EN",
) {
  await page.route("**/auth/refresh", (route) =>
    route.fulfill({ status: 200, json: { accessToken: "fake-access-token" } }),
  );
  await page.route("**/auth/me", (route) =>
    route.fulfill({ status: 200, json: { ...ME_BASE, roles, languagePreference, permissions: permissionsForRoles(roles) } }),
  );
}

async function capture(page: Page, screen: string, state: string) {
  await page.screenshot({
    path: `test-results/four-state-screenshots/${screen}/${state}.png`,
    fullPage: true,
  });
}

/** Delays the route's fulfillment until `resolve()` is called, so a
 * navigation can be captured mid-flight (the loading state) before the
 * caller lets the mocked response resolve. */
function gate<T>(json: T, status = 200): { route: (route: Parameters<Parameters<Page["route"]>[1]>[0]) => Promise<void>; resolve: () => void } {
  let resolve!: () => void;
  const wait = new Promise<void>((r) => (resolve = r));
  return {
    route: async (route) => {
      await wait;
      await route.fulfill({ status, json });
    },
    resolve,
  };
}

// --- /customers — item #6 (bilingual search) + item #3 (bidi) -------------

const CUSTOMER_AR = {
  id: "cust-1",
  prospectId: null,
  customerType: "CORPORATE",
  legalName: "شركة الأفق للتأمين",
  givenName: null,
  fatherName: null,
  grandfatherName: null,
  familyName: null,
  registrationNumber: "REG-2026-0451",
  taxRegistrationNumber: null,
  registeredAddress: "عمّان، الأردن — شارع الملكة رانيا",
  natureOfBusiness: "Insurance intermediation",
  languagePreference: "AR",
  status: "ACTIVE",
  classification: "CONFIDENTIAL",
  ownerUserId: "user-1",
  createdAt: "2026-08-26T00:00:00.000Z",
  updatedAt: "2026-08-26T00:00:00.000Z",
  nationalId: null,
  contactPhone: "***-7890",
  contactEmail: "***@example.test",
};

// `/customers` and `/policies` are among the five paged lists: they return
// `{ items, total, page, pageSize }`, on its scoped branches too, so the
// client has one response shape rather than one per branch.
function paged<T>(items: T[]) {
  return { items, total: items.length, page: 0, pageSize: 50 };
}

/** The list is asked for with its filters in the address, so the page and nothing below it is matched. */
const CUSTOMER_LIST = /^http:\/\/localhost:4000\/customers(\?.*)?$/;

test("four-state screenshots: /customers (item #6 search, item #3 bidi)", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"], "AR");

  await page.route("http://localhost:4000/customers/form-lists", (route) =>
    route.fulfill({ status: 200, json: { countries: [], legalForms: [] } }),
  );

  // loading
  const g = gate(paged([CUSTOMER_AR]));
  await page.route(CUSTOMER_LIST, g.route);
  await page.goto("/customers");
  // The list's own; the two country filters say the same while their lists arrive.
  await expect(page.locator("main span", { hasText: "جارٍ التحميل…" })).toBeVisible();
  await capture(page, "customers", "loading");
  g.resolve();
  await expect(page.getByText("شركة الأفق للتأمين")).toBeVisible();
  await capture(page, "customers", "populated");
  await page.unroute(CUSTOMER_LIST);

  // empty
  await page.route(CUSTOMER_LIST, (route) =>
    route.fulfill({ status: 200, json: paged([]) }),
  );
  await page.goto(page.url());
  /* 🔴 CLOSURE B ITEM 19 — THIS RAN AS A SALES_RELATIONSHIP_OFFICER, so the mine-scoped
     sentence is the correct one here: without `customer.all-owners.read` the api forces the
     owner filter to the caller, and «لا يوجد عملاء بعد.» was a claim about the OFFICE.
     ⚠️ FOUND BY CI STEP 26, not here — my full local Playwright run predates the item-19 change,
     and a label change reaches fixtures in files named after something else. Recorded again. */
  await expect(page.getByText("لا يوجد عملاء مسندون إليك")).toBeVisible();
  await capture(page, "customers", "empty");
  await page.unroute(CUSTOMER_LIST);

  // error
  await page.route(CUSTOMER_LIST, (route) =>
    route.fulfill({
      status: 403,
      json: { code: "PERMISSION_IS_NOT_HELD", message: "You do not hold a permission required to perform this action" },
    }),
  );
  await page.goto(page.url());
  await expect(page.locator('main [role="alert"]')).toBeVisible();
  await capture(page, "customers", "error");
});

// --- /customers/[id] — item #3 (bidi) + item #4 (national-ID name split) --

test("four-state screenshots: /customers/[id] (item #3 bidi, item #4 name split)", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"], "AR");
  await page.route("http://localhost:4000/customers/cust-1/documents", (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route("http://localhost:4000/consent-records**", (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route("http://localhost:4000/privacy-notices/current**", (route) =>
    route.fulfill({ status: 200, json: { notice: null } }),
  );

  // error (not found / no visibility)
  await page.route("http://localhost:4000/customers/cust-1", (route) =>
    route.fulfill({ status: 404, json: { message: "Customer not found" } }),
  );
  await page.route("http://localhost:4000/customers/cust-1/ubos", (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.goto("/customers/cust-1");
  await expect(page.locator('main [role="alert"]')).toBeVisible();
  await capture(page, "customers-detail", "error");
  await page.unroute("http://localhost:4000/customers/cust-1");

  // populated — the Arabic legal name renders inside a <bdi> isolate, and
  // the UBO's split national-ID name parts render as distinct fields.
  await page.route("http://localhost:4000/customers/cust-1", (route) =>
    route.fulfill({ status: 200, json: CUSTOMER_AR }),
  );
  await page.route("http://localhost:4000/customers/cust-1/ubos", (route) =>
    route.fulfill({
      status: 200,
      json: [
        {
          id: "ubo-1",
          customerId: "cust-1",
          fullName: "يوسف أحمد الفاخوري",
          givenName: "يوسف",
          fatherName: "أحمد",
          grandfatherName: null,
          familyName: "الفاخوري",
          ownershipPercent: "60.00",
          isAuthorizedSignatory: true,
          isPep: false,
          createdAt: "2026-08-26T00:00:00.000Z",
          nationalId: "******6789",
        },
      ],
    }),
  );
  await page.goto("/customers/cust-1");
  await expect(page.getByRole("heading", { name: "شركة الأفق للتأمين" })).toBeVisible();
  await expect(page.getByText("يوسف أحمد الفاخوري")).toBeVisible();
  await capture(page, "customers-detail", "populated");
});

// --- /watchlist-sync — item #2 (full RTL layout mirroring) -----------------

const SYNC_RUNS = [
  {
    id: "run-1",
    source: "OFAC_SDN",
    startedAt: "2026-09-05T00:00:00.000Z",
    completedAt: "2026-09-05T00:00:05.000Z",
    status: "succeeded",
    recordCount: 19329,
    errorMessage: null,
  },
  {
    id: "run-2",
    source: "UN_CONSOLIDATED",
    startedAt: "2026-09-05T00:00:00.000Z",
    completedAt: "2026-09-05T00:00:03.000Z",
    status: "succeeded",
    recordCount: 1011,
    errorMessage: null,
  },
];

test("four-state screenshots: /watchlist-sync (item #2 RTL layout mirroring)", async ({
  page,
}) => {
  // AR — this screen is the RTL-layout-mirroring proof (rtl-layout.spec.ts's
  // own representative page); rendered in Arabic so the screenshot itself
  // shows the mirrored table, not just an English page that happens to work.
  await mockAuth(page, ["COMPLIANCE_OFFICER"], "AR");

  // empty
  await page.route("http://localhost:4000/watchlist-sync/status**", (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.goto("/watchlist-sync");
  // Rendered in AR, so the Arabic empty state is what proves the state.
  await expect(page.getByText("لم تُنفَّذ أي مزامنة بعد.")).toBeVisible();
  await capture(page, "watchlist-sync", "empty");
  await page.unroute("http://localhost:4000/watchlist-sync/status**");

  // error
  await page.route("http://localhost:4000/watchlist-sync/status**", (route) =>
    route.fulfill({ status: 403, json: { code: "PERMISSION_IS_NOT_HELD", message: "no" } }),
  );
  await page.goto(page.url());
  // TWO alerts now, and both are correct: the sync-runs load and the list-generations
  // load are independent reads of the same screen, and a 403 fails both. Asserting a
  // COUNT rather than `.first()` keeps this honest — it says "the error state is
  // reported", and it would notice a section that silently rendered nothing.
  await expect(page.locator('main [role="alert"]')).toHaveCount(2);
  await capture(page, "watchlist-sync", "error");
  await page.unroute("http://localhost:4000/watchlist-sync/status**");

  // populated
  await page.route("http://localhost:4000/watchlist-sync/status**", (route) =>
    route.fulfill({ status: 200, json: SYNC_RUNS }),
  );
  await page.goto(page.url());
  // The label, not the stored code — and this screen renders in Arabic, so
  // asserting the Arabic label is what proves the enum is actually translated
  // rather than merely relabelled in English.
  await expect(
    page.getByRole("cell", { name: "قائمة OFAC للمصنّفين" }),
  ).toBeVisible();
  await capture(page, "watchlist-sync", "populated");
});

// --- /complaints — item #7 slice 1 (complaint acknowledgement PDF) --------

const COMPLAINTS = [
  {
    id: "c-1",
    customerId: "11111111-1111-1111-1111-111111111111",
    claimId: "claim-1",
    policyId: null,
    issue: "The settlement was 200 JOD below the assessed amount",
    category: "denied_claim",
    status: "ESCALATED",
    isClosed: false,
    responsibleEmployeeUserId: "u-claims",
    // The POPULATED screenshot must show the screen as it really is, and the assignee column is
    // part of it now.
    responsibleEmployeeName: "Maher Al-Mashiya",
    resolution: null,
    resolvedByUserId: null,
    closureApprovedByUserId: null,
    closedAt: null,
    sla: {
      timerId: "sla-1",
      dueAt: "2026-09-17T00:00:00.000Z",
      escalatedAt: null,
      escalatedTo: "BRANCH_DEPARTMENT_MANAGER",
      resolvedAt: "2026-09-15T00:00:00.000Z",
      breached: false,
    },
    actions: [],
    escalations: [],
    createdAt: "2026-09-03T09:00:00.000Z",
  },
];

test("four-state screenshots: /complaints (item #7 slice — complaint acknowledgement)", async ({
  page,
}) => {
  await mockAuth(page, ["BRANCH_DEPARTMENT_MANAGER"]);

  // loading
  const g = gate(COMPLAINTS);
  await page.route("http://localhost:4000/complaints**", g.route);
  await page.goto("/complaints");
  await expect(page.getByText("Loading…")).toBeVisible();
  await capture(page, "complaints", "loading");
  g.resolve();
  await expect(page.getByRole("heading", { name: "Complaints" })).toBeVisible();
  await page.unroute("http://localhost:4000/complaints**");

  // empty
  await page.route("http://localhost:4000/complaints**", (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.goto(page.url());
  await expect(page.getByText("No complaints.")).toBeVisible();
  await capture(page, "complaints", "empty");
  await page.unroute("http://localhost:4000/complaints**");

  // error
  await page.route("http://localhost:4000/complaints**", (route) =>
    route.fulfill({ status: 403, json: { code: "PERMISSION_IS_NOT_HELD", message: "no" } }),
  );
  await page.goto(page.url());
  await expect(page.locator('main [role="alert"]')).toBeVisible();
  await capture(page, "complaints", "error");
  await page.unroute("http://localhost:4000/complaints**");

  // populated — with the download button visible
  await page.route("http://localhost:4000/complaints**", (route) =>
    route.fulfill({ status: 200, json: COMPLAINTS }),
  );
  await page.goto(page.url());
  /*
   * 🔴 THE PDF BUTTON MOVED INTO THE ROW'S PANEL — WALK FINDING M13, PATTERN ن٣, 22 December.
   * She names it in her own sentence: «وزرّ PDF داخل الخلية». ⛔ The CAPTURE is still of the
   * populated LIST, which is what this four-state slice is about; the button is proven present
   * behind its row and the panel is closed again so the picture shows the screen a reader meets.
   */
  const actions = page.locator("[data-open-complaint-actions]").first();
  await expect(actions).toBeVisible();
  await actions.click();
  await expect(
    page.getByRole("button", { name: "Download acknowledgement (PDF)" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator('[role="dialog"]')).toHaveCount(0);
  await capture(page, "complaints", "populated");
});

// --- /rfqs/[id] — item #7 slice 2 (quotation comparison PDF) --------------

const INSURER = {
  id: "ins-1",
  name: "Union Insurance",
  nameAr: "الاتحاد للتأمين",
  financialStrengthRating: "A-",
};

const RFQ = {
  id: "rfq-1",
  opportunityId: "opp-1",
  insuranceLine: "Property All Risks",
  issuedAt: "2026-09-01T00:00:00.000Z",
  followUpThresholdDays: 10,
  issuedByUserId: "user-1",
  insurerSubmissions: [
    {
      id: "sub-1",
      rfqId: "rfq-1",
      insurerId: "ins-1",
      status: "QUOTE_RECEIVED",
      sentAt: "2026-09-01T00:00:00.000Z",
      respondedAt: "2026-09-03T00:00:00.000Z",
      followUpAlertSentAt: null,
      insurer: INSURER,
    },
  ],
  opportunity: { customerId: "cust-1" },
};

const QUOTATION = {
  id: "q-1",
  rfqId: "rfq-1",
  insurerId: "ins-1",
  versionNumber: 1,
  previousVersionId: null,
  isCurrentVersion: true,
  premium: "120000.000",
  currency: "JOD",
  deductible: "1000.000",
  limits: null,
  biPeriodMonths: 12,
  liabilityLimit: "5000000.000",
  exclusions: "War, nuclear risks",
  conditions: "Standard subrogation clause",
  commissionRatePercent: "12.00",
  receivedAt: "2026-09-03T00:00:00.000Z",
  capturedByUserId: "user-1",
  negotiationNotes: null,
  insurer: INSURER,
  rfq: { id: "rfq-1", opportunityId: "opp-1", insuranceLine: "Property All Risks" },
};

const COMPARISON_MATRIX = {
  id: "cm-1",
  rfqId: "rfq-1",
  insuranceLine: "Property All Risks",
  builtAt: "2026-09-04T00:00:00.000Z",
  builtByUserId: "user-1",
  rows: [
    {
      id: "row-1",
      quotationId: "q-1",
      insurerQualityScore: "4.5",
      serviceScore: "4.0",
      quotation: QUOTATION,
    },
  ],
  missingInsurers: [],
  declinedInsurers: [],
};

async function mockRfqDetailBase(page: Page) {
  await page.route("http://localhost:4000/rfqs/rfq-1/communications", (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  // GET /quotations?rfqId= returns QuotationChain[] (grouped by insurer, with
  // current/versions/history), never a flat QuotationVersion[] — feeding
  // QuotationsSection.tsx the wrong shape here crashes it (`chain.current` is
  // undefined), found via a diagnostic pageerror listener while debugging
  // this exact test.
  await page.route("http://localhost:4000/quotations**", (route) =>
    route.fulfill({
      status: 200,
      json: [
        {
          rfqId: "rfq-1",
          insurerId: "ins-1",
          insuranceLine: "Property All Risks",
          insurer: INSURER,
          current: QUOTATION,
          versions: [QUOTATION],
          history: [],
        },
      ],
    }),
  );
  await page.route("http://localhost:4000/consent-records**", (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route("http://localhost:4000/privacy-notices/current**", (route) =>
    route.fulfill({ status: 200, json: { notice: null } }),
  );
}

// Split into 3 separate tests (a fresh page per state) rather than chaining
// navigations within one test, unlike the other screens in this file — this
// specific page hit a genuine browser-level navigation failure ("This page
// couldn't load") on a same-URL re-navigation after swapping mocks mid-test,
// not reproducible on any other screen here. Splitting matches this
// codebase's own established per-state-test convention anyway (see
// customers.spec.ts, complaints.spec.ts) and sidesteps the issue entirely.

test("four-state screenshots: /rfqs/[id] — error (item #7 slice — quotation comparison)", async ({
  page,
}) => {
  await mockAuth(page, ["PLACEMENT_TECHNICAL_OFFICER"]);
  await mockRfqDetailBase(page);
  await page.route("http://localhost:4000/rfqs/rfq-1", (route) =>
    route.fulfill({ status: 404, json: { message: "RFQ not found" } }),
  );
  await page.goto("/rfqs/rfq-1");
  await expect(page.locator('main [role="alert"]')).toBeVisible();
  await capture(page, "rfq-detail", "error");
});

test("four-state screenshots: /rfqs/[id] — empty (item #7 slice — quotation comparison)", async ({
  page,
}) => {
  await mockAuth(page, ["PLACEMENT_TECHNICAL_OFFICER"]);
  await mockRfqDetailBase(page);
  await page.route("http://localhost:4000/rfqs/rfq-1", (route) =>
    route.fulfill({ status: 200, json: RFQ }),
  );
  await page.route("http://localhost:4000/comparison-matrices**", (route) =>
    route.fulfill({ status: 404, json: { message: "no matrix yet" } }),
  );
  await page.goto("/rfqs/rfq-1");
  /*
   * ⚠️ THE COMPARISON IS ITS OWN PANE SINCE MESSAGE 70 §5, and that is what the SHOT is of —
   * this slice's subject is the quotation comparison, so the screenshot must be taken with that
   * pane open. The tab's accessible name carries no count (the api sends no `comparison` tab), so
   * the plain label is unambiguous here.
   */
  await page.getByRole("tab", { name: "Comparison" }).click();
  await expect(
    page.getByRole("button", { name: "Build comparison" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Download comparison (PDF)" }),
  ).toHaveCount(0);
  await capture(page, "rfq-detail", "empty");
});

test("four-state screenshots: /rfqs/[id] — populated (item #7 slice — quotation comparison)", async ({
  page,
}) => {
  await mockAuth(page, ["PLACEMENT_TECHNICAL_OFFICER"]);
  await mockRfqDetailBase(page);
  await page.route("http://localhost:4000/rfqs/rfq-1", (route) =>
    route.fulfill({ status: 200, json: RFQ }),
  );
  await page.route("http://localhost:4000/comparison-matrices**", (route) =>
    route.fulfill({ status: 200, json: COMPARISON_MATRIX }),
  );
  await page.goto("/rfqs/rfq-1");
  /*
   * ⚠️ THE COMPARISON IS ITS OWN PANE SINCE MESSAGE 70 §5, and that is what the SHOT is of —
   * this slice's subject is the quotation comparison, so the screenshot must be taken with that
   * pane open. The tab's accessible name carries no count (the api sends no `comparison` tab), so
   * the plain label is unambiguous here.
   */
  await page.getByRole("tab", { name: "Comparison" }).click();
  await expect(
    page.getByRole("button", { name: "Download comparison (PDF)" }),
  ).toBeVisible();
  await capture(page, "rfq-detail", "populated");
});

// --- /opportunities/[id] — item #7 slices 3-6 (recommendation, policy
// schedule, certificate, invoice) --------------------------------------

const RECOMMENDATION = {
  id: "rec-1",
  opportunityId: "opp-1",
  customerId: "cust-1",
  recommendedQuotation: {
    id: "q-1",
    insurerId: "ins-1",
    insurer: INSURER,
    insuranceLine: "Property All Risks",
    premium: "120000.000",
    currency: "JOD",
    commissionRatePercent: "12.00",
  },
  rationale: "Best combination of coverage, price and insurer strength.",
  rationaleFactors: {
    coverage: "Matches every requested peril.",
    price: "Lowest premium of the shortlist.",
    financialStrength: "A- rated carrier.",
    claimsService: "Ten-day average settlement.",
    deductible: "JOD 1,000, in line with the market.",
    policyConditions: "Standard subrogation clause.",
  },
  approvalRequired: false,
  approvedByUserId: null,
  approvedAt: null,
  conflictOfInterestFlagged: false,
  coiCompetingQuotationId: null,
  coiCommissionDiffPercent: null,
  conflictOfInterestDisclosure: null,
  sentToClientAt: "2026-09-05T00:00:00.000Z",
  sentByUserId: "user-1",
  draftedByUserId: "user-1",
  createdAt: "2026-09-04T00:00:00.000Z",
  blockedFromSend: [],
};

const POLICY = {
  id: "pol-1",
  opportunityId: "opp-1",
  customerId: "cust-1",
  insurerId: "ins-1",
  // `isActive` is part of `insurerIdentity()`'s contract — a deactivated insurer's
  // quote stays comparable and gets a badge, so a mock without it renders the
  // wrong thing in the evidence screenshots.
  insurer: {
    id: "ins-1",
    name: "Union Insurance",
    nameAr: "الاتحاد للتأمين",
    isActive: true,
  },
  policyNumber: "POL-2026-0451",
  insuranceLine: "Property All Risks",
  status: "ACTIVE",
  inceptionDate: "2026-10-01",
  expiryDate: "2027-10-01",
  requestedPremium: "120000.000",
  issuedPremium: "118500.000",
  premiumVariance: "-1500.000",
  currency: "JOD",
  placedByUserId: "user-1",
  issuedByUserId: "user-1",
  schedules: [
    {
      id: "sch-1",
      effectiveFrom: "2026-10-01T00:00:00.000Z",
      effectiveTo: null,
      limits: { buildings: "5000000.000", contents: "1200000.000" },
      sumsInsured: { total: "6200000.000" },
      namedPerils: ["fire", "flood", "theft"],
      extensions: ["debris removal"],
      sourceEndorsementId: null,
      createdAt: "2026-09-08T00:00:00.000Z",
    },
  ],
  documents: [],
  checking: null,
  delivery: null,
  issuanceComplete: true,
  checkingComplete: false,
  deliveryComplete: false,
  createdAt: "2026-09-07T00:00:00.000Z",
  updatedAt: "2026-09-08T00:00:00.000Z",
};

const INVOICE = {
  id: "inv-1",
  policyId: "pol-1",
  customerId: "cust-1",
  invoiceType: "new_business_premium",
  premiumAmount: "118500.000",
  taxAmount: "9480.000",
  feesAmount: "150.000",
  commissionAmount: "14220.000",
  totalAmount: "128130.000",
  currency: "JOD",
  dueDate: "2026-10-15T00:00:00.000Z",
  status: "INVOICED",
  createdAt: "2026-09-08T00:00:00.000Z",
  invoiceNumber: { series: "GENERAL", year: 2026, sequence: 14 },
  premiumToInsurer: "118500.000",
  grossCorrection: null,
  cancellation: null,
  // Process 32 — an invoice may be settled in instalments; the view carries
  // the running totals alongside the receipt list.
  receipts: [],
  receipt: null,
  collectedAmount: "0.000",
  outstandingAmount: "128130.000",
  fullyCollected: false,
  remittance: null,
};

const OPPORTUNITY = {
  id: "opp-1",
  customerId: "cust-1",
  insuranceProgramId: "prog-1",
  isRenewal: false,
  status: "PLACEMENT",
  targetPremiumThreshold: null,
  createdByUserId: "user-1",
  createdAt: "2026-09-01T00:00:00.000Z",
  updatedAt: "2026-09-08T00:00:00.000Z",
  context: {
    insuranceProgramId: "prog-1",
    customerId: "cust-1",
    // 🔴 OWNER DECISION 163 RULING 1 — the two names the title is made of. A fixture
    // without them renders «Opportunity — undefined», so they are not optional.
    customerLegalName: "Acme Trading",
    insuranceProgramName: "Head office",
  },
};

async function mockOpportunityDetailBase(page: Page) {
  // 🔴 OWNER DECISION 150 RULING 1 — `/rfqs` returns a PAGE now.
  await page.route("http://localhost:4000/rfqs?opportunityId=opp-1", (route) =>
    route.fulfill({ status: 200, json: paged([]) }),
  );
  await page.route(
    "http://localhost:4000/client-decisions?opportunityId=opp-1",
    (route) => route.fulfill({ status: 200, json: [] }),
  );
  await page.route("http://localhost:4000/policies/pol-1/endorsements", (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route("http://localhost:4000/commission/agreements**", (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route("http://localhost:4000/commission/entries**", (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route("http://localhost:4000/consent-records**", (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route("http://localhost:4000/privacy-notices/current**", (route) =>
    route.fulfill({ status: 200, json: { notice: null } }),
  );
  await page.route("http://localhost:4000/claims**", (route) =>
    route.fulfill({
      status: 200,
      json: { items: [], total: 0, page: 0, pageSize: 50 },
    }),
  );
}

test("four-state screenshots: /opportunities/[id] (item #7 slices — recommendation, policy schedule, certificate, invoice)", async ({
  page,
}) => {
  await mockAuth(page, [
    "PLACEMENT_TECHNICAL_OFFICER",
    "BRANCH_DEPARTMENT_MANAGER",
    "SALES_RELATIONSHIP_OFFICER",
    "FINANCE_COLLECTIONS_OFFICER",
  ]);
  await mockOpportunityDetailBase(page);

  // error
  await page.route("http://localhost:4000/opportunities/opp-1", (route) =>
    route.fulfill({ status: 404, json: { message: "not found" } }),
  );
  await page.goto("/opportunities/opp-1");
  await expect(page.locator('main [role="alert"]')).toBeVisible();
  await capture(page, "opportunity-detail", "error");
  await page.unroute("http://localhost:4000/opportunities/opp-1");

  // empty — a fresh opportunity with no recommendation/policy/invoice yet
  await page.route("http://localhost:4000/opportunities/opp-1", (route) =>
    route.fulfill({ status: 200, json: OPPORTUNITY }),
  );
  await page.route(
    "http://localhost:4000/recommendations?opportunityId=opp-1",
    (route) => route.fulfill({ status: 200, json: [] }),
  );
  await page.route("http://localhost:4000/policies?opportunityId=opp-1", (route) =>
    route.fulfill({ status: 200, json: paged([]) }),
  );
  await page.goto("/opportunities/opp-1");
  await expect(page.getByText("No RFQs yet.", { exact: false })).toBeVisible();
  // NOT at risk of the anchored-read race, checked rather than assumed: the download button is
  // produced by a RECOMMENDATION, and the recommendations mock two lines above returns `[]`. So the
  // button is absent while that read is in flight AND absent after it lands — the assertion reaches
  // the same verdict either way. The race only gives a WRONG answer where the absent element would
  // be produced by data the mock actually returns. See `e2e/anchored-helper.spec.ts`.
  await expect(
    page.getByRole("button", { name: "Download report (PDF)" }),
  ).toHaveCount(0);
  await capture(page, "opportunity-detail", "empty");
  await page.unroute("http://localhost:4000/recommendations?opportunityId=opp-1");
  await page.unroute("http://localhost:4000/policies?opportunityId=opp-1");

  // populated — every item #7 download button on this page visible at once
  await page.route(
    "http://localhost:4000/recommendations?opportunityId=opp-1",
    (route) => route.fulfill({ status: 200, json: [RECOMMENDATION] }),
  );
  await page.route("http://localhost:4000/policies?opportunityId=opp-1", (route) =>
    route.fulfill({ status: 200, json: paged([POLICY]) }),
  );
  /* DECISION 167/13 — `GET /invoices` answers in an ENVELOPE on every branch now, as `/policies`
     does. ⛔ The screen is NOT made defensive about it: a `?? []` would hide a wire shape the api
     is asserted to send (the message-47 §33 lesson), so the FIXTURE is what was wrong — it crashed
     the opportunity page into «This page couldn't load». */
  await page.route("http://localhost:4000/invoices?policyId=pol-1", (route) =>
    route.fulfill({
      status: 200,
      json: { items: [paidAtOnce(INVOICE)], total: 1, page: 0, pageSize: 50 },
    }),
  );
  await page.goto(page.url());
  /*
   * 🔴 RE-POINTED BY MESSAGE 71 ITEM 4, AND NOT WEAKENED.
   *
   * This asserted all four download buttons VISIBLE AT ONCE, and the eight sections are PANES now
   * -- so "at once" has stopped being true of a screen whose whole complaint was that a reader had
   * to keep scrolling. The four buttons are NOT dropped and the test is NOT loosened: each is
   * asserted in ITS OWN pane, which additionally proves every one is REACHABLE.
   *
   * This is the same call `/regulatory-compliance` records for its two-refusal test: the claim here
   * was never "these four are simultaneously on screen" but "item #7 produced all four downloads on
   * this record", and walking the panes proves that AND that each pane opens.
   */
  for (const [pane, button] of [
    ["recommendation", "Download report (PDF)"],
    ["policy", "Download schedule summary (PDF)"],
    ["policy", "Download certificate (PDF)"],
    ["finance", "Download invoice (PDF)"],
  ] as const) {
    await openOpportunityPane(page, pane);
    await expect(
      page.getByRole("button", { name: button }),
      `${button} is not in the ${pane} pane`,
    ).toBeVisible();
  }
  await capture(page, "opportunity-detail", "populated");
});

// --- /prospects — item #6 (bilingual search) -------------------------------

const PROSPECT_AR = {
  id: "pros-1",
  leadId: null,
  companyName: "شركة النخبة للتجارة",
  sector: "Trading",
  activity: "Wholesale distribution",
  employeeCount: 40,
  businessSize: "medium",
  location: "Amman",
  contactPerson: "Layla Odeh",
  productsOfInterest: ["Property", "Marine Cargo"],
  expectedPremium: "45000.000",
  salesOwnerUserId: "user-1",
  status: "QUALIFIED",
  createdAt: "2026-08-20T00:00:00.000Z",
  updatedAt: "2026-08-20T00:00:00.000Z",
};

test("four-state screenshots: /prospects (item #6 bilingual search)", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"], "AR");

  const g = gate([PROSPECT_AR]);
  await page.route("http://localhost:4000/prospects**", g.route);
  await page.goto("/prospects");
  // Rendered in AR, so the Arabic loading text is what proves the state.
  await expect(page.getByText("جارٍ التحميل…")).toBeVisible();
  await capture(page, "prospects", "loading");
  g.resolve();
  await expect(page.getByText("شركة النخبة للتجارة")).toBeVisible();
  await capture(page, "prospects", "populated");
  await page.unroute("http://localhost:4000/prospects**");

  await page.route("http://localhost:4000/prospects**", (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.goto(page.url());
  await expect(page.getByText("لا يوجد عملاء مرتقبون بعد.")).toBeVisible();
  await capture(page, "prospects", "empty");
  await page.unroute("http://localhost:4000/prospects**");

  await page.route("http://localhost:4000/prospects**", (route) =>
    route.fulfill({ status: 403, json: { code: "PERMISSION_IS_NOT_HELD", message: "no" } }),
  );
  await page.goto(page.url());
  await expect(page.locator('main [role="alert"]')).toBeVisible();
  await capture(page, "prospects", "error");
});

// --- /vendors — item #6 (bilingual search) ---------------------------------

const VENDOR_AR = {
  id: "vend-1",
  name: "شركة الأمان لخدمات تقييم الأضرار",
  vendorType: "loss_adjuster",
  riskTier: "low",
  annualReviewDueAt: "2027-01-01T00:00:00.000Z",
  terminationDataReturnConfirmedAt: null,
  accessRevokedAt: null,
  createdAt: "2026-08-20T00:00:00.000Z",
};

test("four-state screenshots: /vendors (item #6 bilingual search)", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"], "AR");

  const g = gate([VENDOR_AR]);
  await page.route("http://localhost:4000/vendors**", g.route);
  await page.goto("/vendors");
  // Rendered in AR, so the Arabic loading text is what proves the state.
  await expect(page.getByText("جارٍ التحميل…")).toBeVisible();
  await capture(page, "vendors", "loading");
  g.resolve();
  await expect(page.getByText("شركة الأمان لخدمات تقييم الأضرار")).toBeVisible();
  await capture(page, "vendors", "populated");
  await page.unroute("http://localhost:4000/vendors**");

  await page.route("http://localhost:4000/vendors**", (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.goto(page.url());
  await expect(page.getByText("لا توجد سجلات مورّدين بعد.")).toBeVisible();
  await capture(page, "vendors", "empty");
  await page.unroute("http://localhost:4000/vendors**");

  await page.route("http://localhost:4000/vendors**", (route) =>
    route.fulfill({ status: 403, json: { code: "PERMISSION_IS_NOT_HELD", message: "no" } }),
  );
  await page.goto(page.url());
  await expect(page.locator('main [role="alert"]')).toBeVisible();
  await capture(page, "vendors", "error");
});
