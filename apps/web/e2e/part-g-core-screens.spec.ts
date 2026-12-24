import { expect, test, type Page } from "@playwright/test";
import { permissionsForRoles } from "./fixtures/role-permissions";
import type { Lead } from "../lib/lead/lead-api";
import type { Policy } from "../lib/policy/policy-api";
import type { Claim } from "../lib/claim/claim-api";
import type { RenewalCase } from "../lib/renewal/renewal-api";
import type { OpportunityWithDetailContext } from "../lib/opportunity/opportunity-api";
import type { LeadPipelineRow } from "../lib/lead/lead-api";
import { openOpportunityPane } from "./support/opportunity-pane";

/*
 * Part G, checklist item 7 — "The core screens (Lead→Policy→Claim→Renewal)
 * work in both Arabic and English across all four states, with screenshots."
 *
 * This is the LAST item on Part G's final verification checklist, and it is
 * deliberately a separate file from `four-state-screenshots.spec.ts` (Part F
 * item #8) rather than an extension of it. Part F item #8's own scope note in
 * README says why the earlier sweep does not satisfy this one: it captures ONE
 * language per screen (chosen per screen to demonstrate RTL/bidi), and it has
 * no `/leads` capture at all. Item 7 asks for BOTH languages on FOUR named
 * workflow stages. Keeping them apart also keeps each part's evidence
 * separately attributable.
 *
 * Four states, as Part F item #8's own backlog line defines them:
 * loading / empty / error / populated. 4 screens x 2 languages x 4 states =
 * 32 captures, which is exactly the "up to 32" this item was scoped at.
 *
 * ONE ROLE drives all four screens. `SALES_RELATIONSHIP_OFFICER` is the only
 * seeded role holding every permission the chain needs — `lead.list.read`,
 * `policy.read`, `claim.read`, `renewal.read`, plus the `opportunity.read`
 * that the claims screen sits behind. That is not a convenience: item 7 says
 * the core screens WORK, and a superuser fixture stitched from several roles
 * would prove the pages render without proving any real user can walk the
 * chain. This is also the check that caught the Policy Checking Officer
 * routing gap (README § Known gaps) — a role that cannot reach a screen is a
 * broken workflow even when every page renders correctly on its own.
 *
 * Captures land in `test-results/part-g-core-screens/<screen>/<lang>-<state>.png`,
 * covered by the existing `test-results/` gitignore entry — the same treatment
 * Part F item #8's evidence and Playwright's own traces get.
 */

const LANGS = ["EN", "AR"] as const;
type Lang = (typeof LANGS)[number];

/**
 * Copy asserted on per language. Every value is read from
 * `lib/i18n/translations/`, never transcribed by ear — an assertion on a
 * hand-typed Arabic string is an assertion on the typist.
 */
const COPY = {
  loading: { EN: "Loading…", AR: "جارٍ التحميل…" },
  leadsHeading: { EN: "Leads", AR: "العملاء المحتملون" },
  /*
   * 🔴 THE EMPTY STATE IS A DIFFERENT SENTENCE NOW. `leadsNoneYet` («add one above to start your
   * pipeline») belonged to the five-column board owner decision 166 replaced, and that board is
   * gone — ⛔ its KEY is kept in the dictionary (the `oppListCustomerLabel` precedent: her Arabic
   * is not deleted because a layout changed), but no screen renders it.
   *
   * ⟶ `/leads` renders `leadsStageEmpty` when a stage holds nothing, and `leadsNoMatches` when a
   *   SEARCH matched nothing — two different true things, which is the point. This gate's empty
   *   state is the first of the two.
   */
  leadsStageEmpty: {
    EN: "No lead is in this stage.",
    AR: "لا يوجد عميل محتمل في هذه المرحلة.",
  },
  policiesHeading: { EN: "Policies", AR: "الوثائق" },
  policiesNoneYet: {
    EN: "No policies to show. A policy appears here once an accepted opportunity has been placed and issued.",
    AR: "لا توجد وثائق لعرضها. تظهر الوثيقة هنا بعد وضع فرصة مقبولة من العميل وإصدارها.",
  },
  policiesNoneForYourCustomers: {
    EN: "No policies for your customers. This list shows the policies of the customers assigned to you.",
    AR: "لا توجد وثائق لعملائك. هذه القائمة تعرض وثائق العملاء المُسنَدين إليك فقط.",
  },
  claimsHeading: { EN: "Claims", AR: "المطالبات" },
  claimsNoneYet: { EN: "No claims yet.", AR: "لا توجد مطالبات بعد." },
  renewalHeading: { EN: "Renewal cases", AR: "حالات التجديد" },
  renewalNoneYet: {
    EN: "No renewal cases — nothing is inside the lead-time window yet.",
    AR: "لا توجد حالات تجديد.",
  },
} satisfies Record<string, Record<Lang, string>>;

const ME_BASE = {
  id: "user-1",
  email: "officer@ibms.test",
  fullName: "Verification Officer",
  mfaEnabled: false,
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
};

/** The one role that can walk the whole chain. */
const ROLE = "SALES_RELATIONSHIP_OFFICER";

async function mockAuth(page: Page, languagePreference: Lang) {
  await page.route("**/auth/refresh", (route) =>
    route.fulfill({ status: 200, json: { accessToken: "fake-access-token" } }),
  );
  await page.route("**/auth/me", (route) =>
    route.fulfill({
      status: 200,
      json: {
        ...ME_BASE,
        roles: [ROLE],
        languagePreference,
        permissions: permissionsForRoles([ROLE]),
      },
    }),
  );
  // The bell renders inside the navbar on EVERY screen in this sweep.
  await page.route("http://localhost:4000/notifications", (route) =>
    route.fulfill({ status: 200, json: { items: [], total: 0 } }),
  );
}

async function capture(page: Page, screen: string, lang: Lang, state: string) {
  await page.screenshot({
    path: `test-results/part-g-core-screens/${screen}/${lang}-${state}.png`,
    fullPage: true,
  });
}

/**
 * Holds a route open so a navigation can be photographed mid-flight, then
 * released. Same helper shape as `four-state-screenshots.spec.ts`.
 */
function gate<T>(json: T, status = 200) {
  let resolve!: () => void;
  const wait = new Promise<void>((r) => (resolve = r));
  return {
    route: async (route: Parameters<Parameters<Page["route"]>[1]>[0]) => {
      await wait;
      await route.fulfill({ status, json });
    },
    resolve,
  };
}

/** Every paged list endpoint returns this envelope on every branch. */
function paged<T>(items: T[]) {
  return { items, total: items.length, page: 0, pageSize: 50 };
}

/**
 * `GET /leads` — the STAGED envelope, which carries more than `paged()` does.
 *
 * ⚠️ A staged screen's list read answers with the server's own stage counts and the office's
 * «راكد» threshold as well as the rows (owner decision 166 ruling 7), because the strip and the
 * mark must not be able to disagree with the filter. ⛔ So `paged()` is NOT enough here, and the
 * five stage keys are spelled out: `stageCounts[stage]` is read per stage, and a missing key
 * renders `undefined` in the strip rather than 0.
 */
function leadPipeline<T>(items: T[]) {
  return {
    ...paged(items),
    stageCounts: {
      NEW: items.length,
      CONTACTED: 0,
      QUALIFIED: 0,
      CONVERTED_TO_PROSPECT: 0,
      DISQUALIFIED: 0,
    },
    staleAfterDays: 10,
    canFilterByOwner: false,
  };
}

/**
 * The 403 an officer sees when the permission behind a screen is missing —
 * the error state these screens are actually built to show, rather than an
 * invented 500.
 */
const FORBIDDEN = {
  status: 403,
  json: {
    message: "You do not hold a permission required to perform this action",
  },
};

// --- Lead -----------------------------------------------------------------

/*
 * 🔴 `LeadPipelineRow`, NOT `Lead` — owner message 66 §3 changed what `GET /leads` returns.
 *
 * The rows carry FOUR fields the old shape did not: `ownerName` («الموظف المسؤول» BY NAME,
 * decision 183 ruling 1), `daysInStage` and `stale` (the server's verdict against the office's own
 * threshold, so the mark cannot drift from the filter), and `disqualificationReason`.
 *
 * ⚠️ AND THE OLD FIELDS ARE GONE FROM THE LIST read — `contactPhone`, `contactEmail`,
 * `marketingConsentGranted` and `firstContactAt` are the DETAIL screen's, and a list that carried
 * a lead's phone number would be putting contact details on a screen whose question is «whose turn
 * is it». They are dropped here rather than left as fields nothing reads.
 *
 * ⛔ `stale: false` ON BOTH, deliberately: this gate captures the four STATES of the screen, and a
 * «راكد» mark in a reference screenshot would make the mark look like part of the resting shape.
 * `leads.spec.ts` is where the mark is tested, against a row built to earn it.
 */
const LEADS: LeadPipelineRow[] = [
  {
    id: "lead-1",
    fullName: "مؤسسة النخيل التجارية",
    source: "referral",
    ownerUserId: "user-1",
    ownerName: "Sales Officer",
    status: "NEW",
    daysInStage: 2,
    stale: false,
    disqualificationReason: null,
  },
  {
    id: "lead-2",
    fullName: "Cedar Logistics PLC",
    source: "campaign",
    ownerUserId: "user-1",
    ownerName: "Sales Officer",
    status: "CONTACTED",
    daysInStage: 1,
    stale: false,
    disqualificationReason: null,
  },
];

/*
 * 🔴 A GLOB, NOT AN EXACT PATH — and this is the second half of the §3 shape change.
 *
 * `listLeadPipeline` ALWAYS sends a query string now (`?stage=ALL_OPEN&page=1`, owner decision 166
 * ruling 7), and `page.route("http://localhost:4000/leads")` matches the bare path ONLY. So the
 * request fell through to no handler and the rows never arrived — which looks exactly like a table
 * that rendered empty, and is not one.
 *
 * ⚠️ The trailing `**` also matches `/leads/:id`. Harmless here: this gate never opens a lead's
 * detail. A spec that does must register the by-id route AFTER this one, because Playwright
 * prefers the LAST matching handler.
 */
const LEADS_URL = "http://localhost:4000/leads**";

for (const lang of LANGS) {
  test(`Part G item 7 — Lead (/leads) four states in ${lang}`, async ({
    page,
  }) => {
    await mockAuth(page, lang);

    // loading
    /*
     * 🔴 THE PIPELINE ENVELOPE, NOT A BARE ARRAY. Owner message 66 §3 changed this read's
     * shape; the bare `LEADS` array made the screen throw, which unmounted the tree and took the
     * heading this test asserts with it. `leadPipeline` below is the one place the shape is built.
     */
    const g = gate(leadPipeline(LEADS));
    await page.route(LEADS_URL, g.route);
    await page.goto("/leads");
    await expect(
      page.getByRole("heading", { name: COPY.leadsHeading[lang] }),
    ).toBeVisible();
    await expect(page.getByText(COPY.loading[lang]).first()).toBeVisible();
    await capture(page, "lead", lang, "loading");

    // populated — released from the same navigation, so this is genuinely the
    // loading state resolving rather than a second page load.
    g.resolve();
    await expect(page.getByText("مؤسسة النخيل التجارية")).toBeVisible();
    await expect(page.getByText("Cedar Logistics PLC")).toBeVisible();
    await capture(page, "lead", lang, "populated");
    await page.unroute(LEADS_URL);

    // empty
    await page.route(LEADS_URL, (route) =>
      route.fulfill({ status: 200, json: leadPipeline([]) }),
    );
    await page.goto("/leads");
    await expect(page.getByText(COPY.leadsStageEmpty[lang])).toBeVisible();
    await capture(page, "lead", lang, "empty");
    await page.unroute(LEADS_URL);

    // error
    await page.route(LEADS_URL, (route) => route.fulfill(FORBIDDEN));
    await page.goto("/leads");
    await expect(page.locator('main [role="alert"]').first()).toBeVisible();
    await capture(page, "lead", lang, "error");
  });
}

// --- Policy ---------------------------------------------------------------

const POLICY: Policy = {
  id: "pol-1",
  discard: null,
  opportunityId: "opp-1",
  customerId: "cust-1",
  insurerId: "ins-1",
  insurer: { id: "ins-1", name: "Union Insurance", nameAr: "الاتحاد للتأمين" },
  policyNumber: "POL-2026-0451",
  insuranceLine: "Property All Risks",
  insuranceLineAr: null,
  /*
   * 🔴 OWNER DECISION 124 / 173 ROW 23 — and `tsc` ASKED FOR THIS FIXTURE BY NAME.
   *
   * `Policy.issuedFromBranch` is required-but-nullable rather than optional, so a wire-shape change
   * reached this file at COMPILE time. ⚠️ That is the repair for the class message 66 recorded
   * twice in one batch: a paged-envelope change reached seven fixtures in files named after the
   * SHELL, and the symptom was 43 Playwright failures none of which looked like their cause. An
   * optional field would have left this mock silently short.
   *
   * ⛔ NULL, which is the product's real state: measured, 0 of 41 employees carry a branch, so every
   * policy in the system is stamped absent.
   */
  issuedFromBranch: null,
  status: "ACTIVE",
  inceptionDate: "2026-10-01",
  expiryDate: "2027-10-01",
  requestedPremium: "120000.000",
  issuedPremium: "118500.000",
  premiumVariance: "-1500.000",
  currency: "JOD",
  placedByUserId: "user-1",
  issuedByUserId: "user-1",
  customer: { id: "cust-1", legalName: "شركة الأفق للتأمين" },
  schedules: [
    {
      id: "sch-1",
      effectiveFrom: "2026-10-01T00:00:00.000Z",
      effectiveTo: null,
      limits: { buildings: "5000000.000" },
      sumsInsured: { total: "6200000.000" },
      namedPerils: ["fire", "flood"],
      extensions: [],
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

const POLICIES_URL = "http://localhost:4000/policies";

for (const lang of LANGS) {
  test(`Part G item 7 — Policy (/policies) four states in ${lang}`, async ({
    page,
  }) => {
    await mockAuth(page, lang);

    // loading
    const g = gate(paged([POLICY]));
    await page.route(POLICIES_URL, g.route);
    await page.goto("/policies");
    await expect(
      page.getByRole("heading", { name: COPY.policiesHeading[lang] }),
    ).toBeVisible();
    await expect(page.getByText(COPY.loading[lang]).first()).toBeVisible();
    await capture(page, "policy", lang, "loading");

    // populated
    g.resolve();
    await expect(page.getByText("POL-2026-0451")).toBeVisible();
    await capture(page, "policy", lang, "populated");
    await page.unroute(POLICIES_URL);

    // empty
    await page.route(POLICIES_URL, (route) =>
      route.fulfill({ status: 200, json: paged([]) }),
    );
    await page.goto("/policies");
    /*
     * 🔴 OWNER DECISION 209 — THIS SCREEN SAYS *WHICH* EMPTY IT IS, AND THIS ROLE GETS THE
     * THIRD SENTENCE.
     *
     * `policiesNoneYet` («تظهر الوثيقة هنا بعد … وإصدارها») is TRUE ABOUT ANOTHER THING: it
     * describes an office that has issued nothing. `GET /policies/search` filters to the actor's
     * OWN customers unless they hold `policy.all-owners.read` — and measured against this spec's
     * own fixture, `SALES_RELATIONSHIP_OFFICER` does not hold it. ⛔ So telling this reader «no
     * policy has been issued yet» would be the false sentence the owner's walk read as a broken
     * screen, and the list is NOT widened to make the old assertion true again.
     */
    await expect(
      page.getByText(COPY.policiesNoneForYourCustomers[lang]),
    ).toBeVisible();
    await capture(page, "policy", lang, "empty");
    await page.unroute(POLICIES_URL);

    // error
    await page.route(POLICIES_URL, (route) => route.fulfill(FORBIDDEN));
    await page.goto("/policies");
    await expect(page.locator('main [role="alert"]').first()).toBeVisible();
    await capture(page, "policy", lang, "error");
  });
}

// --- Claim ----------------------------------------------------------------

/*
 * CORRECTED 2026-11-06 (module 0-c batch 5). THIS COMMENT SAID "There is NO
 * standalone claims screen in this app, and that is a real finding rather than
 * an omission in this sweep". **`/claims` EXISTS.**
 *
 * Measured: `apps/web/app/(app)/claims/page.tsx` is 347 lines
 * (`wc -l`), and it is wired into navigation —
 * `apps/web/components/app/destinations.ts` names `'/claims'`.
 * `docs/scope-and-gaps.md:1488` records it as "CLOSED — the Claims Officer now
 * has a screen (`/claims`)". The claim was true when this sweep was written:
 * the "Claims" nav group had been dissolved for holding only an analytics
 * screen, and that history is real. It stopped being true when the operational
 * screen landed, and nothing re-read this file.
 *
 * WHAT IS STILL OWED, AND IT IS NOT A ONE-LINE FIX: the captures below still
 * exercise `ClaimSection` on `/opportunities/[id]`, which is a legitimate
 * surface and worth keeping — a claim IS operated there. But the "Claim" stage
 * of this sweep should capture `/claims` itself, four states × two languages,
 * and that needs route mocks for the claims LIST endpoint (this file has none;
 * every mock here is opportunity-shaped), then a forced rebuild and a
 * Playwright run. Sized and recorded rather than half-done, because a capture
 * set pointed at a screen whose empty and error states were never mocked would
 * produce eight believable pictures of the wrong thing — the recorded
 * screenshot-fixture defect, which this repository has already paid for twice.
 *
 * The pointer is also fixed: README § Known gaps moved to
 * `docs/scope-and-gaps.md` on 2026-10-30.
 */

const OPPORTUNITY: OpportunityWithDetailContext = {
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

const CLAIM: Claim = {
  id: "clm-1",
  discard: null,
  policyId: "pol-1",
  customerLegalName: "Acme Trading Co",
  customerId: "cust-1",
  policyNumber: "POL-2026-0451",
  insuranceLine: "Property All Risks",
  claimNumber: "CLM-2026-0007",
  insurerClaimReference: "UN-77120",
  status: "UNDER_ASSESSMENT",
  lossDate: "2026-09-05",
  lossLocation: "عمّان — المنطقة الصناعية",
  causeOfLoss: "Water damage following a burst riser",
    causeOfLossCode: null,
  estimatedLoss: "48000.000",
  isThirdPartyInvolved: false,
  isLargeClaim: false,
  classification: "HIGHLY_CONFIDENTIAL",
  followUpAlertThresholdDays: 7,
  thirdParty: null,
  adjuster: {
    name: "Rami Haddad",
    firm: "Levant Loss Adjusters",
    assignedAt: "2026-09-06T08:00:00.000Z",
    surveyCompletedAt: "2026-09-08T08:00:00.000Z",
    investigationCompletedAt: null,
  },
  coverage: {
    scheduleId: "sch-1",
    effectiveFrom: "2026-10-01T00:00:00.000Z",
    effectiveTo: null,
  },
  coverageResolvedAtLossDate: true,
  documents: [],
  documentChecklist: [],
  documentationComplete: false,
  missingMandatoryDocuments: [],
  assessment: {
    surveyCompletedAt: "2026-09-08T08:00:00.000Z",
    investigationCompletedAt: null,
    adjusterWorkComplete: false,
    readyForAssessment: false,
    outcome: null,
  },
  followUp: {
    followUpAlerts: [],
    followUpAlertOpen: false,
    followUpAlertThresholdDays: 7,
    awaitingInsurerResponse: true,
    awaitingInsurerSince: "2026-09-08T08:00:00.000Z",
  },
  settlement: null,
  closedAt: null,
  statusHistory: [],
  // MESSAGE 66 §4 — «في هذه المرحلة منذ», computed by the server. An empty trail means the
  // claim has not moved, so the figure is its age; this fixture does not assert on it.
  daysInStage: 0,
  createdAt: "2026-09-05T10:00:00.000Z",
  updatedAt: "2026-09-08T10:00:00.000Z",
};

const OPP_URL = "http://localhost:4000/opportunities/opp-1";
const OPP_POLICIES_URL = "http://localhost:4000/policies?opportunityId=opp-1";
const OPP_RFQS_URL = "http://localhost:4000/rfqs?opportunityId=opp-1";
const CLAIMS_URL = "http://localhost:4000/claims?policyId=pol-1";

/**
 * Everything the opportunity screen fetches apart from the pieces each state
 * varies. Host-qualified throughout: a bare glob route also matches the PAGE
 * document and answers the navigation itself with JSON.
 */
async function mockOpportunityBase(page: Page) {
  for (const url of [
    "http://localhost:4000/client-decisions?opportunityId=opp-1",
    "http://localhost:4000/recommendations?opportunityId=opp-1",
    "http://localhost:4000/policies/pol-1/endorsements",
    "http://localhost:4000/commission/agreements**",
    "http://localhost:4000/commission/entries**",
    "http://localhost:4000/consent-records**",
  ]) {
    await page.route(url, (route) => route.fulfill({ status: 200, json: [] }));
  }
  /* DECISION 167/13 — `GET /invoices` answers in an ENVELOPE on every branch now, as `/policies`
     does. ⛔ The screen is NOT made defensive about it: a `?? []` would hide a wire shape the api
     is asserted to send (the message-47 §33 lesson), so the FIXTURE is what was wrong — it crashed
     the opportunity page into «This page couldn't load». */
  await page.route("http://localhost:4000/invoices**", (route) =>
    route.fulfill({
      status: 200,
      json: { items: [], total: 0, page: 0, pageSize: 50 },
    }),
  );
  await page.route("http://localhost:4000/privacy-notices/current**", (route) =>
    route.fulfill({ status: 200, json: { notice: null } }),
  );
}

for (const lang of LANGS) {
  test(`Part G item 7 — Claim (/opportunities/[id]) four states in ${lang}`, async ({
    page,
  }) => {
    await mockAuth(page, lang);
    await mockOpportunityBase(page);
    await page.route(OPP_URL, (route) =>
      route.fulfill({ status: 200, json: OPPORTUNITY }),
    );

    // loading — the claims block reads the opportunity's policy first, so
    // holding BOTH that and the RFQ list open photographs the screen with a
    // visible loading indicator and the Claims block not yet rendered.
    // `ClaimSection` returns null until its policy resolves, which is why the
    // ABSENCE of the heading is what proves this capture is genuinely
    // mid-flight rather than just an empty screen.
    const gPolicies = gate(paged([POLICY]));
    // 🔴 OWNER DECISION 150 RULING 1 — `/rfqs` returns a PAGE now.
    const gRfqs = gate(paged([]));
    await page.route(OPP_POLICIES_URL, gPolicies.route);
    await page.route(OPP_RFQS_URL, gRfqs.route);
    await page.route(CLAIMS_URL, (route) =>
      route.fulfill({ status: 200, json: paged([CLAIM]) }),
    );
    await page.goto("/opportunities/opp-1");
    await expect(page.getByText(COPY.loading[lang]).first()).toBeVisible();
    /*
     * ⚠️ THE CLAIMS PANE IS OPENED -- the eight sections are PANES since message 71
     * item 4. ⚠️ The helper is keyed on `data-tab`, which is LANGUAGE-FREE, and this test runs in
     * both: a helper taking the English heading would fail the Arabic run with «element(s) not
     * found», which reads exactly like a missing tab (the recorded `/regulatory-compliance`
     * lesson).
     *
     * ⚠️ AND IT GOES AFTER THE LOADING ASSERTION, not before: this test photographs the screen
     * MID-FLIGHT, and the loading indicator it reads belongs to the screen rather than to the
     * pane. Opening the pane first would have raced the capture it exists to make.
     */
    await openOpportunityPane(page, "claims");
    /*
     * 🔴 WHAT PROVES THIS CAPTURE IS MID-FLIGHT, RE-POINTED TWICE AND THE FIRST TRY WAS WRONG.
     *
     * It read «the claims HEADING is absent», which was true while `ClaimSection` returned `null`
     * until its policy resolved. Message 71 item 4 made that heading the TAB'S label -- and the
     * first re-point asserted the tab absent, which is false BY CONSTRUCTION: the strip renders
     * from `PANE_KEYS` rather than from a read, so the claims tab is there before anything loads.
     *
     * ⟶ What is true, and is a stronger statement than a missing heading ever was, is that the
     * CLAIM A READER CAME FOR is not on screen yet. The pane shows its loading shape instead
     * (item 4 made that a `SkeletonList`, because a pane rendering nothing while its read is in
     * flight is a blank panel).
     *
     * ⚠️ Anchored on the pane being OPEN first, so this absence cannot pass against a pane that
     * never rendered -- and it stays bilingual, which is this test's whole subject.
     */
    await expect(page.getByTestId("opportunity-pane-claims")).toBeVisible();
    await expect(
      page.getByTestId("opportunity-pane-claims").getByText(CLAIM.claimNumber!),
    ).toHaveCount(0);
    await capture(page, "claim", lang, "loading");

    // populated
    gPolicies.resolve();
    gRfqs.resolve();
    /*
     * THE WORD FOLLOWED THE HEADING ONTO THE TAB (message 71 item 4, decision 153 ruling 1),
     * so this assertion follows it there. The claims block no longer draws an `<h2>`.
     *
     * ⛔ NOT re-pointed at `data-tab` alone, which is language-free: this test's whole
     * subject is that the screen reads correctly in BOTH languages, and a key-only locator
     * would quietly drop that half. Reading the tab's own TEXT keeps it.
     */
    await expect(
      page.locator('[data-tab="claims"]').filter({
        hasText: COPY.claimsHeading[lang],
      }),
    ).toBeVisible();
    await expect(page.getByText("CLM-2026-0007")).toBeVisible();
    // The Arabic card must render Arabic LABELS. Each of these three was
    // hardcoded English until item 7's own AR screenshot showed them sitting
    // in the middle of the Arabic claim card — the screenshot caught what the
    // passing test did not, which is the argument for capturing evidence and
    // then looking at it, rather than only asserting.
    //
    // Asserted POSITIVELY, on the Arabic label, rather than as "the English
    // word is absent": `getByText` matches case-insensitive substrings, so a
    // negative check for "adjuster" also matches the adjuster FIRM's name
    // ("Levant Loss Adjusters") — real English data, which stays English by
    // design. A label is translated; a name is not.
    if (lang === "AR") {
      for (const label of [
        "الخسارة بتاريخ", // claimLossOnLabel
        "الخسارة التقديرية", // claimEstimatedLossLabel
        "مُقيِّم الخسائر", // claimAdjusterInlineLabel
      ]) {
        await expect(page.getByText(label, { exact: false }).first()).toBeVisible();
      }
    }
    await capture(page, "claim", lang, "populated");
    await page.unroute(OPP_POLICIES_URL);
    await page.unroute(OPP_RFQS_URL);
    await page.unroute(CLAIMS_URL);

    // empty — an issued policy with no claim against it yet
    await page.route(OPP_POLICIES_URL, (route) =>
      route.fulfill({ status: 200, json: paged([POLICY]) }),
    );
    await page.route(OPP_RFQS_URL, (route) =>
      route.fulfill({ status: 200, json: paged([]) }),
    );
    await page.route(CLAIMS_URL, (route) =>
      route.fulfill({ status: 200, json: paged([]) }),
    );
    await page.goto("/opportunities/opp-1");
    /* A fresh `goto` resets the pane to the one a reader lands on, so the claims pane is
       re-opened -- the fifth recorded site of «a reload resets the tab», here as a navigation. */
    await openOpportunityPane(page, "claims");
    await expect(page.getByText(COPY.claimsNoneYet[lang])).toBeVisible();
    await capture(page, "claim", lang, "empty");
    await page.unroute(CLAIMS_URL);

    // error — the claims read fails while the rest of the screen is fine,
    // which is the failure this block's own alert exists for.
    await page.route(CLAIMS_URL, (route) => route.fulfill(FORBIDDEN));
    await page.goto("/opportunities/opp-1");
    /* A fresh `goto` resets the pane to the one a reader lands on, so the claims pane is
       re-opened -- the fifth recorded site of «a reload resets the tab», here as a navigation. */
    await openOpportunityPane(page, "claims");
    await expect(page.locator('main [role="alert"]').first()).toBeVisible();
    await capture(page, "claim", lang, "error");
  });
}

// --- Renewal --------------------------------------------------------------

const RENEWAL_CASES: RenewalCase[] = [
  {
    id: "ren-1",
    policyId: "pol-1",
    customerId: "cust-1",
    customerLegalName: "شركة الأفق للتأمين",
    policyNumber: "POL-2026-0451",
    insuranceLine: "Property All Risks",
    insuranceLineAr: null,
    insurerId: "ins-1",
    policyStatus: "ACTIVE",
    inceptionDate: "2026-10-01",
    expiryDate: "2027-10-01",
    status: "IN_PROGRESS",
    leadTimeDays: 90,
    triggeredAt: "2027-07-03T00:00:00.000Z",
    riskChangedSinceLastRenewal: true,
    insurerTermsWorsened: false,
    retentionEscalatedAt: null,
    open: true,
    requiresRemarketing: true,
    lossRatio: {
      periodClaims: "48000.000",
      periodPremium: "118500.000",
      ratio: "0.4051",
    },
  },
  {
    id: "ren-2",
    policyId: "pol-2",
    customerId: "cust-2",
    customerLegalName: "Cedar Logistics PLC",
    policyNumber: "POL-2026-0388",
    insuranceLine: "Marine Cargo",
    insuranceLineAr: null,
    insurerId: "ins-2",
    policyStatus: "ACTIVE",
    inceptionDate: "2026-09-15",
    expiryDate: "2027-09-15",
    status: "RENEWAL_DUE",
    leadTimeDays: 90,
    triggeredAt: "2027-06-17T00:00:00.000Z",
    riskChangedSinceLastRenewal: false,
    insurerTermsWorsened: false,
    retentionEscalatedAt: null,
    open: true,
    requiresRemarketing: false,
    lossRatio: null,
  },
];

const RENEWAL_URL = "http://localhost:4000/renewal-cases";

for (const lang of LANGS) {
  test(`Part G item 7 — Renewal (/renewal-cases) four states in ${lang}`, async ({
    page,
  }) => {
    await mockAuth(page, lang);

    // loading
    const g = gate(RENEWAL_CASES);
    await page.route(RENEWAL_URL, g.route);
    await page.goto("/renewal-cases");
    await expect(
      page.getByRole("heading", { name: COPY.renewalHeading[lang] }),
    ).toBeVisible();
    await expect(page.getByText(COPY.loading[lang]).first()).toBeVisible();
    await capture(page, "renewal", lang, "loading");

    // populated
    g.resolve();
    await expect(page.getByText("POL-2026-0451")).toBeVisible();
    await expect(page.getByText("POL-2026-0388")).toBeVisible();
    await capture(page, "renewal", lang, "populated");
    await page.unroute(RENEWAL_URL);

    // empty
    await page.route(RENEWAL_URL, (route) =>
      route.fulfill({ status: 200, json: [] }),
    );
    await page.goto("/renewal-cases");
    await expect(page.getByText(COPY.renewalNoneYet[lang])).toBeVisible();
    await capture(page, "renewal", lang, "empty");
    await page.unroute(RENEWAL_URL);

    // error
    await page.route(RENEWAL_URL, (route) => route.fulfill(FORBIDDEN));
    await page.goto("/renewal-cases");
    await expect(page.locator('main [role="alert"]').first()).toBeVisible();
    await capture(page, "renewal", lang, "error");
  });
}
