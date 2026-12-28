import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { permissionsForRoles } from "./fixtures/role-permissions";
import { EMPTY_LEAD_PIPELINE } from "./support/leads-pipeline-fixture";
import { openDropdown } from './support/pick';

const ME_BASE = {
  id: "user-1",
  email: "officer@ibms.test",
  fullName: "Sales Officer",
  languagePreference: "EN",
  mfaEnabled: false,
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
};

async function mockAuth(page: Page, roles: string[], languagePreference: "AR" | "EN" = "EN") {
  await page.route("**/auth/refresh", (route) =>
    route.fulfill({ status: 200, json: { accessToken: "fake-access-token" } }),
  );
  await page.route("**/auth/me", (route) =>
    route.fulfill({
      status: 200,
      json: { ...ME_BASE, languagePreference, roles, permissions: permissionsForRoles(roles) },
    }),
  );
}

/*
 * 🔴 A `LeadPipelineRow`, NOT THE OLD `Lead` — owner message 66 §3 changed what `GET /leads`
 * returns, and the row carries `ownerName`, `daysInStage`, `stale` and `disqualificationReason`
 * where it used to carry contact details. ⚠️ `ownerName` is what makes the row «mine» for the
 * row-action gate, so without it the «Convert to prospect» button this test clicks never renders.
 *
 * ⛔ The contact fields are dropped rather than kept: they are the DETAIL screen's, and a list
 * carrying a lead's phone number would be contact details on a screen whose question is «whose
 * turn is it».
 */
const QUALIFIED_LEAD = {
  id: "lead-1",
  fullName: "Ready Trading Co. Contact",
  source: "referral",
  ownerUserId: "user-1",
  ownerName: "Sales Officer",
  status: "QUALIFIED",
  daysInStage: 3,
  stale: false,
  disqualificationReason: null,
};

const PROSPECT = {
  id: "prospect-1",
  leadId: "lead-1",
  companyName: "Ready Trading Co.",
  sector: "Manufacturing",
  activity: "Steel fabrication",
  employeeCount: 42,
  businessSize: "SME",
  location: "Amman",
  contactPerson: "Ready Trading Co. Contact",
  productsOfInterest: ["Medical", "Motor"],
  expectedPremium: "1250.5",
  salesOwnerUserId: "user-1",
  status: "qualifying",
  createdAt: "2026-01-02T00:00:00.000Z",
  updatedAt: "2026-01-02T00:00:00.000Z",
};

test("clicking Convert to prospect on a QUALIFIED lead navigates to the qualification form, prefilled with the lead's name", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  /*
   * 🔴 THE PIPELINE ENVELOPE, NOT A BARE ARRAY. Owner message 66 §3 changed this read's shape, and
   * this spec went on sending `[QUALIFIED_LEAD]` — so `/leads` threw and the «Convert to prospect»
   * button never rendered, which read as a removed control rather than a crashed screen.
   *
   * ⚠️ `stageCounts` IS SPELLED OUT, and `QUALIFIED: 1` matters: the stage strip reads the count
   * per stage, and the row below is QUALIFIED. A zero there would be a strip disagreeing with its
   * own table, which is the one thing decision 166 ruling 7 puts the counts on the server to stop.
   */
  /*
   * 🔴 A GLOB, NOT AN EXACT PATH: `listLeadPipeline` always sends `?stage=…`, so the bare path
   * matched nothing and the rows never arrived. ⚠️ The by-id route below is registered AFTER this
   * one on purpose — Playwright prefers the LAST matching handler, which is what keeps
   * `/leads/lead-1` answering ONE record rather than the envelope.
   */
  await page.route("http://localhost:4000/leads**", (route) =>
    route.fulfill({
      status: 200,
      json: {
        ...EMPTY_LEAD_PIPELINE,
        items: [QUALIFIED_LEAD],
        total: 1,
        stageCounts: { ...EMPTY_LEAD_PIPELINE.stageCounts, QUALIFIED: 1 },
      },
    }),
  );
  // §A item 8 — the destination reads the lead BY ID now, so the single-record route has to be
  // mocked. ⚠️ Named with the exact id rather than a wildcard: a glob over the leads path would
  // also match the list route above, and Playwright takes the LAST matching handler — which would
  // serve an array where the screen expects one record.
  // (Written as line comments on purpose: a glob containing a star-slash closes a block comment,
  //  which is how the first version of this broke the whole file's parse.)
  await page.route("http://localhost:4000/leads/lead-1", (route) =>
    route.fulfill({ status: 200, json: QUALIFIED_LEAD }),
  );

  await page.goto("/leads");
  await page
    .getByRole("button", { name: `Convert to prospect — ${QUALIFIED_LEAD.fullName}` })
    .click();

  /*
   * 🔴 THE FULL WALK §A ITEM 8 — CORRECTED IN BOTH DIRECTIONS, AND THIS ASSERTION PINNED THE
   * DEFECT.
   *
   * It read `toHaveURL(/\?leadId=lead-1&leadFullName=/)` — so it DEMANDED the customer's name be
   * in the query string, and would have passed forever. The name now travels in the record: the
   * destination reads `GET /leads/:id` on `lead.list.read`, the same code this board holds.
   *
   * ⛔ BOTH DIRECTIONS. The id is still there and the NAME IS NOT, because a `toHaveURL` on the
   * id alone would pass on a URL that carried both.
   */
  await expect(page).toHaveURL(/\/prospects\/new\?leadId=lead-1$/);
  await expect(page.url()).not.toContain("leadFullName");
  await expect(page.url()).not.toContain(
    encodeURIComponent(QUALIFIED_LEAD.fullName),
  );
  // AND THE PREFILL STILL WORKS, from the record. Without this the change could have been made by
  // simply dropping the prefill, which would pass the two assertions above and lose the feature.
  await expect(page.getByLabel("Company name")).toHaveValue(
    QUALIFIED_LEAD.fullName,
  );
});

test("submitting the qualification form creates the prospect and redirects to its profile", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await page.route("http://localhost:4000/prospects", (route) =>
    route.fulfill({ status: 201, json: PROSPECT }),
  );
  await page.route("http://localhost:4000/prospects/prospect-1", (route) =>
    route.fulfill({ status: 200, json: PROSPECT }),
  );

  // §A item 8: the id only. The prefill now comes from `GET /leads/:id`, and this test fills the
  // field itself anyway, so it needs no prefill and must not depend on one.
  await page.goto("/prospects/new?leadId=lead-1");
  await expect(page.getByRole("heading", { name: "Qualify prospect" })).toBeVisible();
  await page.getByLabel("Company name").fill("Ready Trading Co.");
  await page.getByRole("button", { name: "Convert to prospect" }).click();

  await expect(page).toHaveURL("/prospects/prospect-1");
  await expect(page.getByRole("heading", { name: "Ready Trading Co." })).toBeVisible();
});

test("renders the prospects list and navigates to a profile on click", async ({ page }) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await page.route("http://localhost:4000/prospects", (route) =>
    route.fulfill({ status: 200, json: [PROSPECT] }),
  );
  await page.route("http://localhost:4000/prospects/prospect-1", (route) =>
    route.fulfill({ status: 200, json: PROSPECT }),
  );

  await page.goto("/prospects");
  await expect(page.getByRole("heading", { name: "Prospects" })).toBeVisible();
  /*
   * ⚠️ A LINK NAMED BY THE COMPANY, not a button carrying «View profile — {name}» in an
   * `aria-label`. `/prospects` is on `ListPage` since message 70 §5, and `Pipeline` renders a row's
   * name as an `<a href>` where the record has a destination — which is decision 182 ruling 6: a
   * name WITH an href is a link, and a link is middle-clickable and announced as one. ⛔ The
   * `aria-label` is gone with the card, and that is a gain: the accessible name is now the
   * company's own name rather than a sentence about a profile.
   */
  await page.getByRole("link", { name: "Ready Trading Co." }).click();

  await expect(page).toHaveURL("/prospects/prospect-1");
  await expect(page.getByText("Manufacturing")).toBeVisible();
  await expect(page.getByText("Medical, Motor")).toBeVisible();
});

// Part F item #6 — bilingual full-text search. Proves the WIRING — the
// real Postgres full-text-search behavior is proven by the api's own e2e
// tests (prospect.e2e-spec.ts), not re-tested here against a mock.
test("the search box re-fetches with a search querystring and renders the filtered result", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  const OTHER_PROSPECT = { ...PROSPECT, id: "prospect-2", companyName: "Nour Trading" };
  let lastUrl = "";
  await page.route("http://localhost:4000/prospects**", (route) => {
    lastUrl = route.request().url();
    const url = new URL(lastUrl);
    if (url.searchParams.get("search") === "Nour") {
      return route.fulfill({ status: 200, json: [OTHER_PROSPECT] });
    }
    return route.fulfill({ status: 200, json: [PROSPECT, OTHER_PROSPECT] });
  });

  await page.goto("/prospects");
  await expect(page.getByText("Ready Trading Co.")).toBeVisible();
  await expect(page.getByText("Nour Trading")).toBeVisible();

  await page.getByLabel("Search", { exact: true }).fill("Nour");
  await page.getByRole("button", { name: "Search" }).click();

  await expect(page.getByText("Nour Trading")).toBeVisible();
  await expect(page.getByText("Ready Trading Co.")).toHaveCount(0);
  expect(new URL(lastUrl).searchParams.get("search")).toBe("Nour");
});

test("shows an empty state when there are no prospects yet", async ({ page }) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await page.route("http://localhost:4000/prospects", (route) =>
    route.fulfill({ status: 200, json: [] }),
  );

  await page.goto("/prospects");

  await expect(page.getByText("No prospects yet.")).toBeVisible();
});

test("shows a friendly message when the user lacks list permission", async ({ page }) => {
  await mockAuth(page, ["CLAIMS_OFFICER"]);
  await page.route("http://localhost:4000/prospects", (route) =>
    route.fulfill({
      status: 403,
      json: { code: "PERMISSION_IS_NOT_HELD", message: "You do not hold a permission required to perform this action" },
    }),
  );

  await page.goto("/prospects");

  await expect(page.locator('main [role="alert"]')).toContainText("(prospect.read)");
});

test("prospects list and profile screens have no serious/critical accessibility violations @a11y", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await page.route("http://localhost:4000/prospects", (route) =>
    route.fulfill({ status: 200, json: [PROSPECT] }),
  );
  await page.route("http://localhost:4000/prospects/prospect-1", (route) =>
    route.fulfill({ status: 200, json: PROSPECT }),
  );

  await page.goto("/prospects");
  await expect(page.getByText("Ready Trading Co.")).toBeVisible();
  const listResults = await new AxeBuilder({ page }).analyze();
  expect(listResults.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual([]);

  await page.goto("/prospects/prospect-1");
  await expect(page.getByRole("heading", { name: "Ready Trading Co." })).toBeVisible();
  const profileResults = await new AxeBuilder({ page }).analyze();
  expect(profileResults.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual(
    [],
  );
});

test("the qualification form's fields are reachable via keyboard", async ({ page }) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);

  await page.goto("/prospects/new?leadId=lead-1");
  const companyNameInput = page.getByLabel("Company name");
  await companyNameInput.focus();
  await expect(companyNameInput).toBeFocused();
  await page.keyboard.press("Tab");
  /*
   * ⚠️ THE SECTOR IS A `PickList` SINCE MESSAGE 70 §6 (decision 195 ruling 5), so the next
   * focusable thing is that list's own SEARCH box rather than a text input named after the field.
   * ⛔ The claim is unchanged and is still the one that matters — the next field is reachable by
   * keyboard alone — and it is now a stronger claim, because a picked list that could not be
   * reached from the keyboard would be a field only a mouse can fill.
   */
  const sector = page.getByTestId('prospect-sector');
  await expect(sector).toBeVisible();
  await openDropdown(sector);
  await expect(sector.locator('[data-pick-search="true"]')).toBeFocused();

  /*
   * ⟶ AND THE OFFICIAL CLASSIFICATION IS WHAT IT OFFERS. «الصناعات التحويلية» / «Manufacturing» is
   * ISIC section C, and it is the string this field's own placeholder used to suggest typing.
   */
  await expect(
    sector.locator('[data-pick-option="Manufacturing"]'),
  ).toBeVisible();
});

test("the back link on a prospect profile NAMES the prospects list in Arabic, and goes there", async ({
  page,
}) => {
  /*
   * MESSAGE 28 ITEM 3. `prospdBackToList` shipped as «→ كل العملاء المحتملين» -- *all LEADS* --
   * with a correct English half and a correct destination. So only the Arabic reader was misled,
   * and only about where the button goes.
   *
   * ## The name and the destination are asserted TOGETHER, which is the whole property
   *
   * Either half alone passes against the defect: the button was always visible with some name, and
   * it always went to /prospects. What was wrong is that the two DISAGREED. So the test clicks the
   * button it has just named and asserts where it lands.
   *
   * There was no test on this string at all, in either language, which is why a label naming the
   * wrong list shipped unnoticed.
   */
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"], "AR");
  await page.route("http://localhost:4000/prospects", (route) =>
    route.fulfill({ status: 200, json: [PROSPECT] }),
  );
  await page.route("http://localhost:4000/prospects/prospect-1", (route) =>
    route.fulfill({ status: 200, json: PROSPECT }),
  );

  await page.goto("/prospects/prospect-1");
  await expect(page.getByRole("heading", { name: "Ready Trading Co." })).toBeVisible();

  // ⟶ RE-POINTED AT THE BREADCRUMB, AND THE PROPERTY IS STRONGER FOR IT.
  //
  // Message 70 §5 put this screen on `RecordPage` and replaced its own raw back `<button>` with a
  // crumb published through `RecordTrailProvider`, which `AppNavbar` draws on every screen — so
  // the button was a second navigation affordance beside one the product already had.
  //
  // The claim is unchanged: THE NAME AND THE DESTINATION ARE ASSERTED TOGETHER, because what was
  // wrong in message 28 was that the two DISAGREED. And a crumb cannot disagree by construction:
  // its label is `navProspects`, the nav's own word for the destination it points at, where the
  // old button carried a sentence of its own that could drift from where it went.
  const back = page.locator('[data-breadcrumb-link="العملاء المرتقبون"]');
  await expect(back).toBeVisible();
  await back.click();
  await expect(page).toHaveURL("/prospects");
});
