import { choosePaper, mockPapers } from "./support/paper";
import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { permissionsForRoles } from "./fixtures/role-permissions";
import { expectAbsentWithin } from "./support/anchored";
import { pickEntity } from "./support/pick-entity";

const ME_BASE = {
  id: "user-1",
  email: "sales@ibms.test",
  fullName: "Sales Officer",
  languagePreference: "EN",
  mfaEnabled: false,
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
  /*
   * 🔴 OWNER DECISION 173 ROW 17 — the office's own name, which her consent box names.
   *
   * ⚠️ ADDED BECAUSE THIS SPEC CAUGHT ITS OWN ABSENCE: the first run rendered the box's accessible
   * name as «I consent to processing my…» with the slot empty. `/auth/me` really does send this
   * field (nullable, so the component also refuses when it is absent) — a fixture that omits a
   * shipped field is how the next reader concludes the product does not have it.
   */
  organizationName: { en: 'Nasser Insurance Office', ar: 'مكتب ناصر للتأمينات' },
};

async function mockAuth(page: Page, roles: string[]) {
  await page.route("**/auth/refresh", (route) =>
    route.fulfill({ status: 200, json: { accessToken: "fake-access-token" } }),
  );
  await page.route("**/auth/me", (route) =>
    route.fulfill({ status: 200, json: { ...ME_BASE, roles, permissions: permissionsForRoles(roles) } }),
  );
}

const CONSENT_RECORDS = [
  {
    id: "consent-1",
    customerId: "11111111-1111-1111-1111-111111111111",
    insuredPersonId: null,
    leadId: null,
    // Batch six item 2 — whichever subject the record names, BY NAME.
    subjectName: "شركة اليرموك للتأمين",
    purpose: "MARKETING",
    isMarketing: true,
    granted: true,
    consentTextVersion: "privacy-notice-v1.2",
    grantedAt: "2026-09-04T09:00:00.000Z",
    withdrawnAt: null,
    isActive: true,
    isForTheContract: true,
    withdrawalRequestedAt: null,
    withdrawalReason: null,
    withdrawnByName: null,
    withdrawalToldOn: null,
    withdrawalToldChannel: null,
    withdrawalToldByName: null,
    hasSignedPaper: false,
    signedPaperErased: false,
    createdAt: "2026-09-04T09:00:00.000Z",
  },
  {
    id: "consent-2",
    customerId: "11111111-1111-1111-1111-111111111111",
    insuredPersonId: null,
    leadId: null,
    // Batch six item 2 — whichever subject the record names, BY NAME.
    subjectName: "شركة اليرموك للتأمين",
    purpose: "KYC_AML",
    isMarketing: false,
    granted: false,
    consentTextVersion: "kyc-notice-v1",
    grantedAt: null,
    withdrawnAt: null,
    isActive: false,
    isForTheContract: true,
    withdrawalRequestedAt: null,
    withdrawalReason: null,
    withdrawnByName: null,
    withdrawalToldOn: null,
    withdrawalToldChannel: null,
    withdrawalToldByName: null,
    hasSignedPaper: false,
    signedPaperErased: false,
    createdAt: "2026-08-01T09:00:00.000Z",
  },
];

async function mockConsentRecords(page: Page, opts: { status?: number } = {}) {
  /*
   * 🔴 OWNER DECISION 189 — THE OFFICE'S PUBLISHED CONSENT TEXT, which the capture widget now reads
   * before it will let anybody press Grant.
   *
   * ⚠️ ADDED BECAUSE THIS SPEC CAUGHT ITS OWN ABSENCE: «Grant» resolved to `<button disabled>` and
   * the click timed out. That is the capture REFUSING correctly — her ruling 3 is that a consent
   * points at the version actually shown, so with no published text there is nothing to point at
   * and nothing to display. ⛔ The screen was not loosened to make the old fixture pass.
   */
  await page.route("http://localhost:4000/consent-text", (route) =>
    route.fulfill({
      status: 200,
      json: {
        inForce: {
          id: "ctv-1",
          versionNumber: 1,
          purposeAr: "لتقديم خدمات الوساطة التأمينية",
          purposeEn: "To provide insurance brokerage services",
          dataCategoriesAr: "الاسم · الرقم الوطني",
          dataCategoriesEn: "Name, national ID",
          sharingPartiesAr: "شركات التأمين المرشَّحة",
          sharingPartiesEn: "Shortlisted insurers",
          publishedAt: "2026-12-01T00:00:00.000Z",
          publishedByNameShown: "DPO",
        },
        series: [],
      },
    }),
  );
  await page.route("http://localhost:4000/consent-records**", (route) => {
    if (opts.status && opts.status !== 200) {
      return route.fulfill({ status: opts.status, json: { message: "no", ...(opts.status === 403 ? { code: "PERMISSION_IS_NOT_HELD" } : {}) } });
    }
    return route.fulfill({ status: 200, json: CONSENT_RECORDS });
  });
}

test("lists consent records with the capture form and withdrawal actions", async ({
  page,
}) => {
  await mockAuth(page, ["DATA_PROTECTION_OFFICER"]);
  await mockConsentRecords(page);

  await page.goto("/consent");
  await expect(
    page.getByRole("heading", { name: "Consent management" }),
  ).toBeVisible();
  // The capture form lives in the row panel since message 70 §5, so reaching it starts by
  // opening it — the register is what the screen shows first now.
  await page.getByTestId("consent-new").click();
  // RE-POINTED, decision 59, and the reversal is real: both lines asserted the raw ENUM
  // MEMBER in a Purpose cell, which was correct until the labels arrived. Asserted as a
  // PAIR now — the label present AND the member name gone — because the first of the two
  // went on passing for the WRONG REASON: `getByRole(name)` matches case-insensitive
  // substrings, so "MARKETING" matched the new label "Marketing" and only `KYC_AML`,
  // whose label is "KYC / AML", actually failed. Half a reversal caught is how a screen
  // ends up half-converted.
  await expect(page.getByRole("cell", { name: "Marketing", exact: true })).toBeVisible();
  await expect(page.getByRole("cell", { name: "KYC / AML", exact: true })).toBeVisible();
  await expect(page.getByRole("cell", { name: "KYC_AML" })).toHaveCount(0);
  /*
   * ⚠️ `exact` — AND THE RECORDED SUBSTRING CLASS CAUGHT THIS FOR THE THIRD TIME IN THIS BATCH.
   *
   * `getByLabel` matches by SUBSTRING, and owner decision 173 row 17's ratified box text contains
   * the word «purpose» («…for the purpose stated above»). So this resolved to TWO elements: the
   * purpose SELECT and the processing CHECKBOX.
   *
   * ⛔ THE SHIPPED LABEL WAS NOT RENAMED, and here it could not be: her row 17 is her form
   * `PRIV-FRM-04` verbatim with the office's name substituted by her own ruling. The locator is
   * what gives way — the same correction `getByLabel('To')` and the «Stage» columnheader both
   * record, and the rule is per ROLE rather than per file.
   */
  await expect(page.getByLabel("Purpose", { exact: true })).toBeVisible();
  // ⚠️ SCOPED TO THE PANEL. «Record decision» names both the header control that OPENS this
  // form and the submit inside it — the act has one name, and that is right — so a page-wide
  // locator is ambiguous and Playwright says so in strict mode.
  await expect(
    page.getByTestId("consent-panel").getByRole("button", { name: "Record decision" }),
  ).toBeVisible();
  // ⚠️ AND THE PANEL IS CLOSED BEFORE THE ROW'S OWN ACTS ARE READ: `SidePanel` is a modal, so
  // its backdrop covers the table — a count would still pass against the DOM, but what this half
  // of the test is about is what a reader can PRESS.
  await page
    .getByTestId("consent-panel")
    .getByRole("button", { name: "Close" })
    .click();
  // only the active (granted, not withdrawn) row gets withdrawal actions
  await expect(
    page.getByRole("button", { name: "Request withdrawal" }),
  ).toHaveCount(1);
  await expect(
    page.getByRole("button", { name: "Confirm withdrawal" }),
  ).toHaveCount(1);

  /*
   * RULE 2 (batch six item 2) — WHOSE consent, by name. This column rendered `Lead <8 chars>` or a
   * bare sliced uuid on the one screen whose whole subject is who agreed to what.
   *
   * THE PAIR: the name present AND the uuid gone. And the `Lead ` prefix is asserted ABSENT too,
   * because it was hardcoded ENGLISH inside a template literal — an Arabic reader saw it as well,
   * and removing it is a second fix rather than a side effect.
   */
  /*
   * ASSERTED ON THE CELL WITH `exact: true`, NOT PAGE-WIDE, and the first version taught me why:
   * `getByText("Lead ")` matched the CAPTURE FORM's own «Lead ID» label — a correct element that
   * must stay — so the test failed on a correct screen. That is the page-wide-absence class
   * `check:absence` exists for, met inside a test written to check rule 2.
   *
   * `exact: true` on the cell is strictly stronger than what the page-wide pair could say: it
   * fails if the name is there AND fails if anything is prefixed to it, so the removed `Lead `
   * prefix and the removed uuid are both covered by one assertion about one element.
   */
  await expect(
    page.getByRole("cell", { name: "شركة اليرموك للتأمين", exact: true }).first(),
  ).toBeVisible();
  await expect(page.getByRole("cell", { name: /11111111/ })).toHaveCount(0);

  /*
   * OWNER DECISION 51 — the kind marker. Removing the old `Lead ` prefix was right (it was
   * hardcoded ENGLISH inside a template literal, so an Arabic reader saw it too) but it left the
   * register unable to tell a lead from a customer, and that distinction is PDPL-significant:
   * consent captured at LEAD CAPTURE pre-dates the customer record.
   *
   * BOTH HALVES IN ONE TEST: the marker appears on the LEAD row and NOT on the customer row.
   * Asserting only its presence would pass against a marker stamped on every row, which says
   * nothing and would be worse than none.
   */
  /*
   * ⚠️ THE EXACT PATH PLUS A QUERY GLOB, NOT `/consent**` — AND THE OLD GLOB SWALLOWED A SUB-ROUTE.
   *
   * `/consent**` matches `/consent-records` (intended) AND `/consent-text` (not), and Playwright
   * prefers the LAST registered matching handler — so this sub-test answered the consent-TEXT read
   * with an array of consent RECORDS. A 200 of the wrong shape then threw inside the capture
   * surface and unmounted the page, and the failure read as «cell not found» in the records table.
   *
   * ⟶ Message 65 §5's lesson, one route family over: a glob-prefixed path answers its sub-routes
   *   too, and a 200 of the wrong body is worse than a rejection because no `catch` runs.
   */
  await page.route("http://localhost:4000/consent-records**", (route) =>
    route.fulfill({
      status: 200,
      json: [
        {
          ...CONSENT_RECORDS[0],
          id: "consent-lead",
          customerId: null,
          leadId: "22222222-2222-2222-2222-222222222222",
          subjectName: "سامر عبدالله",
        },
        CONSENT_RECORDS[1],
      ],
    }),
  );
  await page.reload();
  await expect(
    page.getByRole("cell", { name: /سامر عبدالله.*Lead/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("cell", { name: /شركة اليرموك للتأمين.*Lead/ }),
  ).toHaveCount(0);
});

test("a user without the permission sees a friendly message", async ({
  page,
}) => {
  await mockAuth(page, ["FINANCE_COLLECTIONS_OFFICER"]);
  await mockConsentRecords(page, { status: 403 });

  await page.goto("/consent");
  await expect(
    page.getByText("(consent.manage)", { exact: false }),
  ).toBeVisible();
});

test("consent screen has no serious/critical accessibility violations @a11y", async ({
  page,
}) => {
  await mockAuth(page, ["DATA_PROTECTION_OFFICER"]);
  await mockConsentRecords(page);

  await page.goto("/consent");
  await expect(page.getByRole("cell", { name: "MARKETING" })).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    ),
  ).toEqual([]);
});

/*
 * 🔴 A FAILED CONSENT-TEXT READ IS NOT «NOTHING IS PUBLISHED».
 *
 * ⚠️ THIS TEST EXISTS BECAUSE NOTHING ASSERTED THE BRANCH, which is why the defect shipped:
 * `/consent` captured the load-error sentence into state and rendered `ConsentTextShown`
 * regardless, so a 500 on the text read drew the «your office has not published one» wording.
 * That is a FALSE STATEMENT ABOUT THE OFFICE — an officer would go and ask an administrator to
 * publish a text that already exists — and the Grant button is inert in both states, so nothing
 * else on the screen contradicts it. eslint named the captured sentence as assigned-and-never-read;
 * this is the assertion that keeps it rendered.
 *
 * ⛔ BOTH DIRECTIONS, because the whole point is that the two states are told apart: the
 * load-error sentence present AND the not-published sentence absent.
 */
test("a failed consent-text read shows the load error, not the never-published sentence", async ({
  page,
}) => {
  await mockAuth(page, ["DATA_PROTECTION_OFFICER"]);
  await mockConsentRecords(page);
  // AFTER `mockConsentRecords`, deliberately: Playwright prefers the LAST registered matching
  // handler, so this overrides its 200 with the failure this test is about.
  await page.route("http://localhost:4000/consent-text", (route) =>
    route.fulfill({ status: 500, json: { message: "no" } }),
  );

  await page.goto("/consent");
  await expect(
    page.getByRole("heading", { name: "Consent management" }),
  ).toBeVisible();
  // The capture form lives in the row panel since message 70 §5, so reaching it starts by
  // opening it — the register is what the screen shows first now.
  await page.getByTestId("consent-new").click();

  /*
   * ⚠️ HER #32, NOT THE SCREEN'S OWN KEY — measured rather than assumed. A 500 is an
   * `ApiError`, so `refusalSentence` answers it and `actionErrorText`'s `fallbackKey`
   * (`consentTextLoadError`) is reached only for a non-`ApiError`. The assertion that matters is
   * that A SENTENCE ABOUT A FAILED READ renders where the never-published sentence used to.
   */
  await expect(
    page.getByText("Something went wrong", { exact: false }),
  ).toBeVisible();
  await expectAbsentWithin(page.locator("[data-consent-capture]"), (scope) =>
    scope.getByText("has not published a consent text yet", { exact: false }),
  );
});

test("an insured person and a lead are found by name, and changing the kind drops the chosen person", async ({
  page,
}) => {
  await mockAuth(page, ["DATA_PROTECTION_OFFICER"]);
  await mockConsentRecords(page);
  await page.goto("/consent");
  await page.getByTestId("consent-new").click();
  const panel = page.getByTestId("consent-panel");
  const kind = panel.getByLabel("Data subject kind");

  await kind.selectOption("insuredPerson");
  await pickEntity(
    page,
    "insuredPerson",
    { id: "ip-7", fullName: "Rania Odeh", customerName: "Al-Ufuq Trading Co." },
    { route: "http://localhost:4000/insured-persons/search**", term: "Rania" },
  );
  await expect(
    panel.locator('[data-entity-search-term="insuredPerson"]'),
  ).toHaveValue(/Rania Odeh/);

  await kind.selectOption("lead");
  await expect(
    panel.locator('[data-entity-search-term="lead"]'),
  ).toHaveValue("");
  await pickEntity(
    page,
    "lead",
    { id: "lead-3", fullName: "Omar Saleh", status: "CONTACTED" },
    { route: "http://localhost:4000/leads/search**", term: "Omar" },
  );

  let body: Record<string, unknown> | null = null;
  await page.route("http://localhost:4000/consent-records", (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    body = route.request().postDataJSON() as Record<string, unknown>;
    return route.fulfill({ status: 201, json: { id: "consent-new" } });
  });
  await panel.locator('[data-consent-box="processing"]').check();
  await panel.locator('[data-consent-channel-option="PHONE"]').check();
  await panel.getByRole("button", { name: "Record decision" }).click();
  await expect.poll(() => body).not.toBeNull();
  expect(body).toMatchObject({ leadId: "lead-3", channel: "PHONE" });
  expect(body).not.toHaveProperty("insuredPersonId");
  // Owner decision 242/4: the paper is optional, and without one nothing is sent about one.
  expect(body).not.toHaveProperty("signedPaperId");
});

/*
 * OWNER DECISION 242/4 — the signed consent paper: an OPTIONAL box beside the consent. What the api
 * keeps and refuses is proved in `module-18-left-b.e2e-spec.ts`.
 */
test("a signed paper goes with the consent by its id, nothing is saved while it uploads, and a consent that holds one opens it from its row", async ({
  page,
}) => {
  await mockAuth(page, ["DATA_PROTECTION_OFFICER"]);
  await mockConsentRecords(page);
  await page.route("http://localhost:4000/consent-records**", (route) =>
    route.request().method() === "GET"
      ? route.fulfill({
          status: 200,
          json: CONSENT_RECORDS.map((row) =>
            row.id === "consent-1"
              ? { ...row, hasSignedPaper: true }
              : { ...row, signedPaperErased: true },
          ),
        })
      : route.fallback(),
  );
  await page.route(
    "http://localhost:4000/consent-records/consent-1/signed-paper",
    (route) =>
      route.fulfill({
        contentType: "application/pdf",
        body: "%PDF-1.4 the signed consent",
      }),
  );
  let release: () => void = () => undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("http://localhost:4000/papers", async (route) => {
    await held;
    return route.fulfill({
      status: 201,
      json: { id: "paper-9", fileName: "signed-consent.pdf" },
    });
  });
  await page.goto("/consent");

  // The consent that holds a paper offers it; the one whose paper was erased says so and offers none.
  const saved = page.waitForEvent("download");
  await page.getByTestId("consent-signed-paper-open-consent-1").click();
  await saved;
  await expect(page.getByTestId("consent-signed-paper-open-consent-1")).toBeVisible();
  await expect(page.getByTestId("consent-signed-paper-open-consent-2")).toHaveCount(0);
  await expect(page.getByTestId("consent-signed-paper-erased-consent-2")).toHaveText(
    "The signed paper was erased",
  );

  await page.getByTestId("consent-new").click();
  const panel = page.getByTestId("consent-panel");
  await panel.getByLabel("Data subject kind").selectOption("lead");
  await pickEntity(
    page,
    "lead",
    { id: "lead-3", fullName: "Omar Saleh", status: "CONTACTED" },
    { route: "http://localhost:4000/leads/search**", term: "Omar" },
  );
  let body: Record<string, unknown> | null = null;
  await page.route("http://localhost:4000/consent-records", (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    body = route.request().postDataJSON() as Record<string, unknown>;
    return route.fulfill({ status: 201, json: { id: "consent-new" } });
  });
  await panel.locator('[data-consent-box="processing"]').check();
  await panel.locator('[data-consent-channel-option="IN_PERSON"]').check();
  const record = panel.getByRole("button", { name: "Record decision" });
  await expect(record).toBeEnabled();
  await expect(panel).toContainText("The signed consent paper (optional)");
  await panel.getByTestId("consent-signed-paper").setInputFiles({
    name: "signed-consent.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4 fixture"),
  });
  // While the file is on its way the consent cannot be saved without it.
  await expect(record).toBeDisabled();
  release();
  await expect(panel.getByTestId("consent-signed-paper-name")).toHaveText(
    "signed-consent.pdf",
  );
  // With a paper in it, the button says it is saved with the consent (owner decision 241/5).
  const withPaper = panel.locator('button[type="submit"]');
  await expect(withPaper).toHaveText("Save with the paper");
  await expect(withPaper).toBeEnabled();
  await withPaper.click();
  await expect.poll(() => body).not.toBeNull();
  expect(body).toMatchObject({ leadId: "lead-3", signedPaperId: "paper-9" });
});

test("the bell opens the consent form for a signed paper left behind in it", async ({ page }) => {
  await mockAuth(page, ["DATA_PROTECTION_OFFICER"]);
  await mockConsentRecords(page);
  const papers = await mockPapers(page, undefined, [
    { id: "left-behind", fileName: "signed-consent.pdf", boxName: "signedPaper" },
  ]);
  await page.goto("/consent?unsavedPaper=left-behind");
  const panel = page.getByTestId("consent-panel");
  await panel.getByTestId("consent-signed-paper-offer-use").click();
  await expect(panel.getByTestId("consent-signed-paper-name")).toHaveText("signed-consent.pdf");
  await choosePaper(panel, "consent-signed-paper", "other.pdf");
  await expect
    .poll(() => papers.origins)
    .toEqual([{ formPath: "/consent", boxName: "signedPaper" }]);
});
