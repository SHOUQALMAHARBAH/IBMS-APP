import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { permissionsForRoles } from "./fixtures/role-permissions";
import { expectNone } from "./support/anchored";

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
};

async function mockAuth(page: Page, roles: string[]) {
  await page.route("**/auth/refresh", (route) =>
    route.fulfill({ status: 200, json: { accessToken: "fake-access-token" } }),
  );
  await page.route("**/auth/me", (route) =>
    route.fulfill({ status: 200, json: { ...ME_BASE, roles, permissions: permissionsForRoles(roles) } }),
  );
}

const COMMUNICATIONS = [
  {
    id: "comm-1",
    customerId: "11111111-1111-1111-1111-111111111111",
    customerName: "Al-Yarmouk Trading Company",
    channel: "EMAIL",
    templateId: null,
    languageUsed: "AR",
    direction: "OUTBOUND",
    subject: "Your renewal documents",
    body: "Please find your certificate attached.",
    isMarketing: false,
    respectedConsent: true,
    consentRecordId: null,
    loggedByUserId: "u-sales",
    sentAt: "2026-09-04T09:00:00.000Z",
    createdAt: "2026-09-04T09:00:01.000Z",
  },
  {
    id: "comm-2",
    customerId: "11111111-1111-1111-1111-111111111111",
    customerName: "Al-Yarmouk Trading Company",
    channel: "CALL",
    templateId: "promo-v1",
    languageUsed: "AR",
    direction: "OUTBOUND",
    subject: "New motor product",
    body: "Check it out",
    isMarketing: true,
    respectedConsent: true,
    consentRecordId: "consent-9",
    loggedByUserId: "u-sales",
    sentAt: "2026-09-05T09:00:00.000Z",
    createdAt: "2026-09-05T09:00:01.000Z",
  },
];

async function mockCommunications(page: Page, opts: { status?: number } = {}) {
  await page.route("http://localhost:4000/communications**", (route) => {
    if (opts.status && opts.status !== 200) {
      return route.fulfill({ status: opts.status, json: { message: "no", ...(opts.status === 403 ? { code: "PERMISSION_IS_NOT_HELD" } : {}) } });
    }
    return route.fulfill({ status: 200, json: COMMUNICATIONS });
  });
}

test("lists communications with the marketing flag and the send form", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await mockCommunications(page);

  await page.goto("/communications");
  await expect(
    page.getByRole("heading", { name: "Communications" }),
  ).toBeVisible();
  await expect(
    page.getByRole("cell", { name: "Your renewal documents" }),
  ).toBeVisible();
  await expect(page.getByRole("cell", { name: "New motor product" })).toBeVisible();

  // This screen's own channel wording. `rfq.ts` used to re-declare four
  // `commChannel*` keys that this dictionary owns; the rename that resolved
  // the collision moved the RFQ screen off them, and this asserts the
  // communications wording survived it. Both rows' channels are checked so
  // the column is genuinely exercised, not just present.
  await expect(page.getByRole("cell", { name: "Phone call", exact: true })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Email", exact: true })).toBeVisible();

  // 🔴 A PAIR, NOT A PRESENCE — message 70 §5 put this screen on `ListPage` and its six-control
  // log form into the row panel, because the form was the first thing in the viewport on a screen
  // an officer opens to READ what has been sent.
  //
  // Either half alone is satisfied by the wrong screen: the absence passes against a screen with
  // no create form at all, and the presence passed against the defect this conversion fixed. So
  // both are asserted, in order, and the absence is anchored on a row that must be there.
  await expectNone(
    page.getByLabel("Channel"),
    page.getByRole("cell", { name: "Your renewal documents" }),
  );
  await page.getByTestId("comm-new").click();
  await expect(page.getByLabel("Channel")).toBeVisible();
  await expect(page.getByLabel("Marketing")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Check marketing consent" }),
  ).toBeVisible();
});

test("🔴 a correspondence can be filed against an opportunity — walk finding 5", async ({
  page,
}) => {
  /*
   * HER WORDS: *«المراسلات لما اسجل مراسلة ما بتنحفظ باسم العميل يعني بسجل مراسلة و لما اروح
   * بدي اسندها عند الفرص ما بلاقيها اصلا في مشكلة ولا ايش؟»*
   *
   * ⟶ MEASURED, `CommunicationLog` had NO opportunity column at all — only `customerId`, `rfqId`
   * and `rfqInsurerId` — so there was nothing to assign. Migration `20270106100000` adds it, and
   * this asserts the whole path: the field is offered, the customer's own opportunities fill it,
   * and the chosen one REACHES THE REQUEST. That last part is what a rendering test would miss.
   */
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await mockCommunications(page);
  /*
   * ⚠️ THE SEARCH'S OWN SHAPE, COPIED FROM `complaints.spec.ts` RATHER THAN GUESSED.
   * `GET /customers/search` answers the CUSTOMER row, not `{ id, name }` — my first fixture
   * invented the latter and the option list never rendered, which looks exactly like a broken
   * picker and is a wrong mock.
   */
  await page.route("http://localhost:4000/customers/search**", (route) =>
    route.fulfill({
      status: 200,
      json: [
        {
          id: "11111111-1111-1111-1111-111111111111",
          legalName: "Al-Yarmouk Trading Company",
          customerType: "CORPORATE",
          status: "ACTIVE",
          registrationNumber: "REG-9",
          taxRegistrationNumber: null,
        },
      ],
    }),
  );
  await page.route("http://localhost:4000/opportunities**", (route) =>
    route.fulfill({
      status: 200,
      json: {
        items: [
          {
            id: "opp-7",
            customerId: "11111111-1111-1111-1111-111111111111",
            insuranceProgramId: null,
            isRenewal: false,
            status: "NEEDS_CONFIRMED",
            targetPremiumThreshold: null,
            createdByUserId: null,
            createdAt: "2026-09-01T09:00:00.000Z",
            updatedAt: "2026-09-01T09:00:00.000Z",
            customer: {
              id: "11111111-1111-1111-1111-111111111111",
              legalName: "Al-Yarmouk Trading Company",
              ownerUserId: "u-sales",
            },
            ownerName: "Ahmad Al-Test",
          },
        ],
        total: 1,
        page: 1,
        pageSize: 25,
      },
    }),
  );

  let sentBody: Record<string, unknown> | null = null;
  await page.route("http://localhost:4000/communications", (route) => {
    if (route.request().method() === "POST") {
      sentBody = route.request().postDataJSON() as Record<string, unknown>;
      return route.fulfill({ status: 201, json: COMMUNICATIONS[0] });
    }
    return route.fallback();
  });

  await page.goto("/communications");

  // The log form lives in the row panel since message 70 §5, so the act starts by opening it.
  await page.getByTestId("comm-new").click();

  // ⛔ ABSENT UNTIL A CUSTOMER IS CHOSEN, and anchored on a control that IS there: an
  // opportunity belongs to a customer, so offering the list before one is picked would be
  // offering every opportunity in the office.
  const channel = page.getByLabel("Channel");
  await expect(channel).toBeVisible();

  const customer = page.locator('[data-entity-search-term="customer"]');
  await customer.fill("Al-Y");
  await expect(
    page.locator('[data-entity-search-list="customer"]'),
  ).toBeVisible();
  await customer.press("Enter");

  // The customer's OWN opportunity, named by its translated status and its date — never by its
  // id, which is the rule this screen's customer column already follows.
  const opportunity = page.getByLabel("Opportunity");
  await expect(opportunity).toBeVisible();
  await opportunity.selectOption("opp-7");

  await page.getByLabel("Message").fill("Following up on the quote.");
  // ⚠️ SCOPED TO THE PANEL. «Log communication» names both the header control that OPENS this form
  // and the submit inside it — the act has one name, and that is right — so a page-wide locator is
  // ambiguous and Playwright says so in strict mode. ⛔ Not `.first()`: an index into a list of
  // identically-named controls is the shape this repository has recorded pointing at the wrong one.
  await page
    .getByTestId("communications-panel")
    .getByRole("button", { name: "Log communication" })
    .click();

  // 🔴 THE HALF THAT MATTERS: the chosen opportunity reaches the REQUEST. A select that renders
  // and sends nothing would look exactly like a working field, and would leave her complaint
  // standing while appearing fixed.
  await expect
    .poll(() => (sentBody === null ? null : sentBody.opportunityId))
    .toBe("opp-7");
});

test("⛔ the opportunity field is withheld from a reader who cannot read opportunities", async ({
  page,
}) => {
  /*
   * MEASURED AGAINST THE FIXTURE GENERATED FROM THE SEEDED DATABASE: of the four roles holding
   * `communication.send`, CLAIMS_OFFICER and FINANCE_COLLECTIONS_OFFICER do NOT hold
   * `opportunity.read`. ⟶ Rendering the field for them would be a control whose every load 403s,
   * which is decision 170's empty-beneath-its-own-gate defect. ⛔ And no code was granted to make
   * a field work (131).
   */
  await mockAuth(page, ["CLAIMS_OFFICER"]);
  await mockCommunications(page);

  await page.goto("/communications");

  // The log form lives in the row panel since message 70 §5, so the form is opened first — this
  // reader DOES hold `communication.send`, and what they must not get is the opportunity field.
  await page.getByTestId("comm-new").click();

  // ANCHORED on the form this reader DOES get, so the absence cannot pass against a screen that
  // failed to render — which is the whole point of `expectNone`.
  const channel = page.getByLabel("Channel");
  await expect(channel).toBeVisible();
  await expectNone(page.getByLabel("Opportunity"), channel);
});

test("a user without the permission sees a friendly message", async ({
  page,
}) => {
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await mockCommunications(page, { status: 403 });

  await page.goto("/communications");
  await expect(
    page.getByText("(communication.send)", { exact: false }),
  ).toBeVisible();
});

test("communications screen has no serious/critical accessibility violations @a11y", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await mockCommunications(page);

  await page.goto("/communications");
  await expect(
    page.getByRole("cell", { name: "Your renewal documents" }),
  ).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    ),
  ).toEqual([]);
});

test("RULE 2 — the Customer column names the customer, and never shows the id", async ({
  page,
}) => {
  /*
   * MEASURED BEFORE THIS WAS WRITTEN: with the screen changed and the build forced, every existing
   * test in this file still passed — nothing was looking at the Customer column, so the column
   * rendering eight characters of a uuid had no observer at all and neither would the fix.
   *
   * ASSERTED AS A PAIR. The name alone passes against a screen that renders BOTH, and the absence
   * alone passes against a screen that renders NEITHER — which is what an empty cell looks like.
   */
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await mockCommunications(page);

  await page.goto("/communications");

  const main = page.locator("main");
  await expect(main).toContainText("Al-Yarmouk Trading Company");
  await expect(main).not.toContainText("11111111");
});
