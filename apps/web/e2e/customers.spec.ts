import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { permissionsForRoles } from "./fixtures/role-permissions";
import { expectAbsentWithin, expectNone } from "./support/anchored";
import {
  useTheme,
  type BaseTheme,
} from "./fixtures/base-style";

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

async function mockAuth(
  page: Page,
  roles: string[],
  languagePreference: "AR" | "EN" = "EN",
) {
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

const CUSTOMER = {
  id: "cust-1",
  prospectId: null,
  customerType: "INDIVIDUAL",
  legalName: "Ahmad Al-Fulani",
  givenName: "Ahmad",
  fatherName: null,
  grandfatherName: null,
  familyName: "Al-Fulani",
  // The two screening discriminators. Absent from this fixture until the
  // detail page started rendering them — an unread field is one a mock never
  // has to supply, which is why its absence cost nothing and proved nothing.
  dateOfBirth: "1988-02-29",
  nationality: "JO",
  registrationNumber: null,
  taxRegistrationNumber: null,
  registeredAddress: null,
  natureOfBusiness: null,
  languagePreference: "AR",
  status: "PENDING_KYC",
  classification: "CONFIDENTIAL",
  ownerUserId: "user-1",
  createdAt: "2026-08-26T00:00:00.000Z",
  updatedAt: "2026-08-26T00:00:00.000Z",
  nationalId: "******2345",
  contactPhone: "***-7890",
  contactEmail: "***@example.test",
};

const KYC_RECORD = {
  id: "kyc-1",
  customerId: "cust-1",
  status: "DRAFT",
  isEdd: false,
  submittedAt: null,
  createdByUserId: "user-1",
  approvedByUserId: null,
  // The endpoint returns this now. Null: nothing has approved this draft.
  combinedDutyAct: null,
  approvedAt: null,
  nextReviewDueAt: null,
  createdAt: "2026-08-26T00:00:00.000Z",
  updatedAt: "2026-08-26T00:00:00.000Z",
};

// The five growing lists return `{ items, total, page, pageSize }`, not a bare
// array. Wrapping fixtures here rather than hand-writing the envelope at every
// mock keeps the shape in one place — the same reason the app has one
// `Pagination` component.
function paged<T>(items: T[]) {
  return { items, total: items.length, page: 0, pageSize: 50 };
}

test("renders the customer list and navigates to a profile on click", async ({ page }) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await page.route("http://localhost:4000/customers", (route) =>
    route.fulfill({ status: 200, json: paged([CUSTOMER]) }),
  );
  await page.route("http://localhost:4000/customers/cust-1", (route) =>
    route.fulfill({ status: 200, json: CUSTOMER }),
  );
  await page.route("http://localhost:4000/customers/cust-1/ubos", (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route("http://localhost:4000/customers/cust-1/documents", (route) =>
    route.fulfill({ status: 200, json: [] }),
  );

  await page.goto("/customers");
  await expect(page.getByRole("heading", { name: "Customers" })).toBeVisible();
  /*
   * 🔴 THE ROW'S NAME IS THE LINK SINCE MESSAGE 70 §5. The card was a `<button>` carrying
   * «View profile — {name}» in an `aria-label`; decision 182 ruling 6 makes a name with a
   * destination the control itself, so the accessible name is the customer's own name rather than
   * a sentence about a profile — the `/prospects` call exactly.
   *
   * ⚠️ AND THE `href` IS CONDITIONAL, which is the half this screen cannot lose: `customer.read`
   * gates the list and `customer.360-view.read` gates the record, so a reader holding only the
   * first gets the name as PLAIN TEXT. `Pipeline` renders it as a `<span>`, and the refusal is
   * said ONCE above the list (closure B item 39) rather than on all twenty-five cards.
   */
  await page.getByRole("link", { name: "Ahmad Al-Fulani" }).click();

  await expect(page).toHaveURL("/customers/cust-1");
  await expect(page.getByRole("heading", { name: "Ahmad Al-Fulani" })).toBeVisible();
  /*
   * ⚠️ THE TYPE AND THE STATUS ARE THE HEAD'S OWN TWO FACTS NOW, not one sentence. This read
   * `customerProfileTypeStatusLine` — «{type} — Status: {status}» — and message 70 §5 put the
   * screen on `RecordPage`, where decision 182 ruling 4's «two most important facts» are the
   * status BADGE and the first head fact. ⛔ THE CLAIM IS UNCHANGED and is now scoped to the
   * head, which is stronger than the page-wide text match it replaces: both words must be in the
   * record's own head rather than anywhere on a long page.
   */
  const head = page.locator("[data-record-head]");
  await expect(head).toContainText("Individual");
  await expect(head).toContainText("Pending KYC");
});

// Part F item #6 — bilingual full-text search. Proves the WIRING (search
// input -> correct querystring -> re-rendered list) — the real Postgres
// full-text-search behavior itself is proven by the api's own e2e tests
// (customer.e2e-spec.ts), not re-tested here against a mock.
test("the search box re-fetches with a search querystring and renders the filtered result", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  const OTHER_CUSTOMER = { ...CUSTOMER, id: "cust-2", legalName: "Sara Odeh", givenName: "Sara", familyName: "Odeh" };
  let lastUrl = "";
  await page.route("http://localhost:4000/customers**", (route) => {
    lastUrl = route.request().url();
    const url = new URL(lastUrl);
    if (url.searchParams.get("search") === "Sara") {
      return route.fulfill({ status: 200, json: paged([OTHER_CUSTOMER]) });
    }
    return route.fulfill({ status: 200, json: paged([CUSTOMER, OTHER_CUSTOMER]) });
  });

  await page.goto("/customers");
  await expect(page.getByText("Ahmad Al-Fulani")).toBeVisible();
  await expect(page.getByText("Sara Odeh")).toBeVisible();

  await page.getByLabel("Search", { exact: true }).fill("Sara");
  await page.getByRole("button", { name: "Search" }).click();

  await expect(page.getByText("Sara Odeh")).toBeVisible();
  await expect(page.getByText("Ahmad Al-Fulani")).toHaveCount(0);
  expect(new URL(lastUrl).searchParams.get("search")).toBe("Sara");
});

test("pages the customer list, and hides the control when there is only one page", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  const SECOND = { ...CUSTOMER, id: "cust-2", legalName: "Sara Odeh", givenName: "Sara", familyName: "Odeh" };
  const THIRD = { ...CUSTOMER, id: "cust-3", legalName: "Rami Haddad", givenName: "Rami", familyName: "Haddad" };

  const seen: string[] = [];
  await page.route("http://localhost:4000/customers**", (route) => {
    const url = new URL(route.request().url());
    seen.push(url.search);
    const requested = Number(url.searchParams.get("page") ?? 0);
    // The server clamps and reports back; the control renders what it is told
    // rather than recomputing the window itself.
    return route.fulfill({
      status: 200,
      json: requested === 0
        ? { items: [CUSTOMER, SECOND], total: 3, page: 0, pageSize: 2 }
        : { items: [THIRD], total: 3, page: 1, pageSize: 2 },
    });
  });

  await page.goto("/customers");
  await expect(page.getByText("Showing 1–2 of 3")).toBeVisible();
  await expect(page.getByText("Rami Haddad")).toHaveCount(0);
  // Nothing before the first page, so Previous is inert rather than absent -
  // a control that appears and disappears moves the rows under the pointer.
  await expect(page.getByRole("button", { name: "Previous" })).toBeDisabled();

  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByText("Rami Haddad")).toBeVisible();
  await expect(page.getByText("Showing 3–3 of 3")).toBeVisible();
  await expect(page.getByText("Ahmad Al-Fulani")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Next" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Previous" })).toBeEnabled();
  expect(seen.at(-1)).toContain("page=1");

  await page.getByRole("button", { name: "Previous" }).click();
  await expect(page.getByText("Ahmad Al-Fulani")).toBeVisible();
  // Back to the first page means back to the plain URL, not `page=0`.
  expect(seen.at(-1)).not.toContain("page=");
});

test("the page control renders in Arabic, and stays hidden on a single page", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"], "AR");
  await page.route("http://localhost:4000/customers**", (route) =>
    route.fulfill({
      status: 200,
      json: { items: [CUSTOMER], total: 3, page: 0, pageSize: 1 },
    }),
  );

  await page.goto("/customers");
  // Western digits in Arabic too: lib/i18n/format.ts pins 'ar', not 'ar-JO',
  // so numerals match every other figure in the app.
  await expect(page.getByText("عرض 1–1 من 3")).toBeVisible();
  await expect(page.getByRole("button", { name: "التالي" })).toBeEnabled();
});

/*
 * 🔴 CLOSURE B ITEM 19 (OWNER DECISION 190 RULING 2) — THIS TEST ASSERTED A FALSE CLAIM, AND THE
 * ROLE IT RUNS AS IS WHY.
 *
 * It read «No customers yet.» as a SALES_RELATIONSHIP_OFFICER — who does NOT hold
 * `customer.all-owners.read`, so the api forces `ownerUserId` to that reader's own id
 * (`customers/page.tsx` says so in its own words). The office may hold nine hundred customers,
 * none of them theirs, and the screen told them there were none at all: a claim about the OFFICE
 * made to somebody shown a slice of it.
 *
 * ⛔ The test is not deleted and its property is unchanged — an empty list still shows an empty
 * state. What moved is WHICH sentence, and it now asserts BOTH readers, because either half alone
 * passes against a defect: a screen that showed the mine-scoped sentence to everybody would
 * satisfy the first test and fail the second.
 */
test("an officer who sees only their own book is told the book is theirs", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await page.route("http://localhost:4000/customers", (route) =>
    route.fulfill({ status: 200, json: paged([]) }),
  );

  await page.goto("/customers");

  await expect(page.getByText("No customers are assigned to you.")).toBeVisible();
  /*
   * NON-VACUOUS: the office-wide claim is GONE for this reader — the half an updated expectation
   * alone would not prove.
   *
   * ⚠️ `expectNone` RATHER THAN A BARE `toHaveCount(0)`, and the anchor is load-bearing. The two
   * sentences are ALTERNATIVES IN ONE BRANCH, so a bare absence passes on its first poll against a
   * list that has not rendered at all — `check:absence` refused the bare form by name and told me
   * so. The anchor here is the sentence that IS shown, which is the one thing that cannot be true
   * of a blank page.
   */
  await expectNone(page.getByText("No customers yet."), page.getByText("No customers are assigned to you."));
});

test("a reader who sees the whole office is told the OFFICE has none", async ({
  page,
}) => {
  // BRANCH_DEPARTMENT_MANAGER holds `customer.all-owners.read` in the fixture generated from the
  // seeded database, so for this reader the list really is the office's and «yet» is accurate.
  await mockAuth(page, ["BRANCH_DEPARTMENT_MANAGER"]);
  await page.route("http://localhost:4000/customers**", (route) =>
    route.fulfill({ status: 200, json: paged([]) }),
  );

  await page.goto("/customers");

  await expect(page.getByText("No customers yet.")).toBeVisible();
  await expectNone(page.getByText("No customers are assigned to you."), page.getByText("No customers yet."));
});

test("shows a friendly message when the user lacks read permission", async ({ page }) => {
  /*
   * POLICY_CHECKING_OFFICER, not CLAIMS_OFFICER — corrected with owner decision 57.
   *
   * This test is named *lacks read permission* and drove a role that HOLDS
   * `customer.read`, so the mocked 403 was a refusal the server never answers for that
   * actor: it proved the sentence renders, not that it renders to somebody refused.
   * Decision 57 did not cause that — it made it louder, since CLAIMS now holds the
   * cross-owner read as well and its real answer is 200 with rows.
   *
   * Measured: exactly two seeded roles lack `customer.read`. The DPO is deliberately
   * not used — its own absence is a separate decision-57 finding (it gets this 403 and
   * reaches customers through the picker on `dsr.log`), and driving it here would
   * couple two findings into one test.
   */
  await mockAuth(page, ["POLICY_CHECKING_OFFICER"]);
  await page.route("http://localhost:4000/customers", (route) =>
    route.fulfill({
      status: 403,
      json: { message: "You do not hold a permission required to perform this action" },
    }),
  );

  await page.goto("/customers");

  // `customer.read` since migration 20261105100000 — the LIST moved onto the narrow code while the
  // detail kept `customer.360-view.read`. The mechanical rewrite of this assertion could not know that:
  // it swapped the WORDING and the code had changed too.
  await expect(page.locator('main [role="alert"]')).toContainText(
    "You do not hold permission to find and list customers",
  );
  await expect(page.locator('main [role="alert"]')).toContainText("(customer.read)");
});

/*
 * 🔴 OWNER DECISION 150 — A CARD THE CALLER MAY NOT OPEN SAYS SO.
 *
 * The row was already correctly withheld as a CONTROL — `customer.read` gates this list while
 * `/customers/[id]` stays on `customer.360-view.read`, so a clickable row would lead to a
 * refusal. What it did not do was tell the reader, so the card looked exactly like the clickable
 * one and did nothing: a permission reading as a broken screen.
 *
 * ⛔ NO NEW SENTENCE. `permissionRefusal` is the one place a refusal is worded, and the
 * act/code pair is the one `/customers/[id]` already ships for this code.
 *
 * ⚠️ `PLACEMENT_TECHNICAL_OFFICER` holds `customer.read` and NOT `customer.360-view.read` —
 * measured in the fixture. A role holding both would render the clickable card and this test
 * would pass for the wrong reason.
 */
test("a customer card the caller cannot open says why, and is not a control", async ({
  page,
}) => {
  await mockAuth(page, ["PLACEMENT_TECHNICAL_OFFICER"]);
  await page.route("http://localhost:4000/customers", (route) =>
    route.fulfill({ status: 200, json: paged([CUSTOMER]) }),
  );

  await page.goto("/customers");
  // The anchor: the card itself rendered. Without it the absence below is satisfied by a blank
  // page and proves nothing.
  await expect(page.getByText(CUSTOMER.legalName).first()).toBeVisible();

  await expect(page.locator("[data-permission-refusal]")).toContainText(
    "(customer.360-view.read)",
  );
  // AND IT IS STILL NOT A CONTROL. The sentence explains the withholding; it does not replace
  // it, and a card that both explained and opened would be the worse of the two defects.
  await expect(
    page.getByRole("button", { name: /View profile/i }),
  ).toHaveCount(0);
});

/*
 * CORRECTING A CUSTOMER'S CONTACT DETAILS — the caller `PATCH /customers/:id` shipped
 * without (IMPROVEMENTS § 1.65).
 *
 * Two capabilities were unreachable. The owner's requirement that phone, address and
 * email be correctable unconditionally; and — worse, because it is a gate whose
 * precondition became unreachable — `DsrService.fulfil` refuses to close a CORRECTION
 * request until a correction has actually been RECORDED against it, and this route is
 * the only thing that records one. So a statutory correction request could be neither
 * answered nor closed.
 */

/** The detail-page reads, plus a method-aware capture of the correction PATCH. The
 * detail GET and the correction PATCH share a path, so the mock has to branch on the
 * method or the GET swallows the PATCH. */
async function mockCustomerDetail(page: Page) {
  await mockCountries(page);
  const patches: { body: unknown }[] = [];
  await page.route("http://localhost:4000/customers/cust-1", (route) => {
    if (route.request().method() === "PATCH") {
      patches.push({ body: route.request().postDataJSON() });
      return route.fulfill({ status: 200, json: CUSTOMER });
    }
    return route.fulfill({ status: 200, json: CUSTOMER });
  });
  await page.route(
    "http://localhost:4000/customers/cust-1/identifiers",
    (route) => {
      patches.push({ body: route.request().postDataJSON() });
      // The api returns the customer PLUS `rescreened`. Supplied here because the screen reads
      // the response — and a mock cannot drop a field the api dropped, which is why the
      // `rescreened` contract is asserted in the api e2e rather than here.
      return route.fulfill({
        status: 200,
        json: { ...CUSTOMER, dateOfBirth: "1979-11-02", rescreened: true },
      });
    },
  );
  await page.route("http://localhost:4000/customers/cust-1/ubos", (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route("http://localhost:4000/customers/cust-1/documents", (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  return patches;
}

test("records a contact correction, sending only the fields actually typed", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  const patches = await mockCustomerDetail(page);

  await page.goto("/customers/cust-1");
  await page.getByTestId("customer-correct-open").click();

  // NOTHING IS PREFILLED, and that is a correctness rule rather than a style
  // choice: `contactPhone` and `contactEmail` arrive MASKED on the detail read, so
  // prefilling would write the mask back as the customer's phone number.
  await expect(page.getByTestId("correct-phone")).toHaveValue("");
  await expect(page.getByTestId("correct-email")).toHaveValue("");

  // An empty correction is refused client-side — the service answers one with a 422.
  await expect(page.getByTestId("customer-correct-submit")).toBeDisabled();

  await page.getByTestId("correct-phone").fill("  +962 7 9000 1234  ");
  await page.getByTestId("correct-reason").fill("  Customer called to report it  ");
  await expect(page.getByTestId("customer-correct-submit")).toBeEnabled();
  await page.getByTestId("customer-correct-submit").click();

  await expect.poll(() => patches.length).toBe(1);
  // TRIMMED, and the two untouched fields are ABSENT rather than empty strings: a
  // blank box means "leave it alone", not "store an empty value".
  expect(patches[0].body).toEqual({
    contactPhone: "+962 7 9000 1234",
    reason: "Customer called to report it",
  });
});

test("omits a field the officer typed into and then cleared", async ({ page }) => {
  // THE CASE THE FILTER ACTUALLY EXISTS FOR, and my first version of these tests
  // could not observe it. An UNTOUCHED field is `undefined` and never reaches the
  // body at all, so planting the removal of the empty-string filter killed nothing
  // (§ 1.51(d)). It is only a typed-then-cleared field that becomes `''` — and
  // sending `''` instructs the server to STORE an empty phone number, which is the
  // opposite of "leave it alone".
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  const patches = await mockCustomerDetail(page);

  await page.goto("/customers/cust-1");
  await page.getByTestId("customer-correct-open").click();

  await page.getByTestId("correct-email").fill("typed-then-cleared@example.test");
  await page.getByTestId("correct-phone").fill("+962 7 9000 1234");
  // Cleared again — the officer changed their mind about the email.
  await page.getByTestId("correct-email").fill("");
  await page.getByTestId("customer-correct-submit").click();

  await expect.poll(() => patches.length).toBe(1);
  expect(patches[0].body).toEqual({ contactPhone: "+962 7 9000 1234" });
});

test("sends the DSR reference, and the request type alongside it", async ({ page }) => {
  // The reference is what `DsrService.fulfil` looks for before it will close a
  // statutory correction request, so it is the field that makes the gate satisfiable.
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  const patches = await mockCustomerDetail(page);

  await page.goto("/customers/cust-1");
  await page.getByTestId("customer-correct-open").click();
  await page.getByTestId("correct-address").fill("12 King Hussein Street, Amman");
  await page.getByTestId("correct-dsr").fill("dsr-77");
  await page.getByTestId("customer-correct-submit").click();

  await expect.poll(() => patches.length).toBe(1);
  expect(patches[0].body).toEqual({
    registeredAddress: "12 King Hussein Street, Amman",
    answersRequestId: "dsr-77",
    // Never sent without the id it qualifies.
    answersRequestType: "dsr",
  });
});

test("says which fields cannot be corrected here, and why", async ({ page }) => {
  // Name, date of birth, nationality and national ID are screening identifiers: the
  // AMLU requires a fresh screen on a change to any of them, and that mechanism does
  // not exist (§ 1.59). The server refuses them structurally via
  // `forbidNonWhitelisted`; an officer who cannot find the name field needs telling
  // why rather than concluding the form is broken.
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await mockCustomerDetail(page);

  await page.goto("/customers/cust-1");
  await page.getByTestId("customer-correct-open").click();
  await expect(
    page.getByTestId("customer-correct-identifiers-note"),
  ).toContainText("screening event");
});

/*
 * 🔴 CORRECTED IN BOTH DIRECTIONS BY OWNER DECISION 172, NOT DELETED — AND IT PINNED THE DEFECT.
 *
 * This test was called «surfaces the server's refusal rather than a generic failure», and it
 * asserted that the api's own English — «registeredAddress is a corporate field and this customer
 * is an individual.» — was VISIBLE on the screen. It was TRUE of the code it named and would have
 * passed forever. Her ruling is that no error reaches a reader in the server's words, so what the
 * test was protecting is exactly what this decision removes.
 *
 * ⟶ The assertion is REVERSED rather than dropped: a deleted test records nothing, and this one now
 * records which direction the product moved in. The same treatment message 51 gave the four tests
 * that asserted an internal id was on a customer's paper.
 *
 * ⚠️ AND IT IS A REAL LOSS, REPORTED RATHER THAN HIDDEN. That 422's English said something a reader
 * could act on, and her #32 «حدث خطأ ما — حاول مرة أخرى.» does not. The api has no message i18n at
 * all, so the honest repair is error CODES on the DOMAIN refusals too — the same build decision 172
 * made for the validation pipe, one layer over. `refusalSentence` already records the same gap for
 * the 409 that is both «somebody else edited this» and «that is a duplicate».
 */
test("a domain refusal shows her generic sentence, never the server's English", async ({ page }) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"], "AR");
  await mockCustomerDetail(page);
  // Re-routed after the helper, so this takes precedence for the PATCH.
  await page.route("http://localhost:4000/customers/cust-1", (route) => {
    if (route.request().method() !== "PATCH") {
      return route.fulfill({ status: 200, json: CUSTOMER });
    }
    return route.fulfill({
      status: 422,
      json: {
        message:
          "registeredAddress is a corporate field and this customer is an individual.",
      },
    });
  });

  await page.goto("/customers/cust-1");
  await page.getByTestId("customer-correct-open").click();
  await page.getByTestId("correct-address").fill("12 King Hussein Street, Amman");
  await page.getByTestId("customer-correct-submit").click();

  /*
   * HER #32, which is what `refusalSentence`'s `default:` branch answers for a status with no
   * sentence of its own — and ⛔ with NO reference number, which she was offered and declined.
   */
  const banner = page.getByTestId("customer-correct-error");
  await expect(banner).toHaveText("حدث خطأ ما — حاول مرة أخرى.");

  /*
   * ⛔ AND THE SERVER'S OWN WORDS ARE NOWHERE, WHICH IS THE DIRECTION THAT MATTERS. Anchored on the
   * sentence above — a bare absence here would be satisfied by a page that never rendered the form.
   */
  await expectNone(page.getByText("corporate field", { exact: false }), banner);
  await expectNone(page.getByText("registeredAddress", { exact: false }), banner);
});

test("a reader without customer.update is told, not shown a dead form", async ({
  page,
}) => {
  // COMPLIANCE_OFFICER holds `customer.360-view.read` and NOT `customer.update` —
  // measured against the seeded grid, and it is also the finding in § 1.65: the DPO
  // who must CLOSE a correction request cannot RECORD the correction that unlocks it,
  // so the statutory flow needs two people.
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await mockCustomerDetail(page);

  await page.goto("/customers/cust-1");
  // Anchor: the profile rendered for this reader before asserting the absence.
  await expect(
    page.getByRole("heading", { name: "Ahmad Al-Fulani" }),
  ).toBeVisible();
  await expect(page.getByTestId("customer-correct-open")).toHaveCount(0);
  await expect(page.getByTestId("customer-correct-denied")).toContainText(
    "customer.update",
  );
});

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════
 * MESSAGE 74 ROW 1 — THE WIZARD'S DRAFT, AND WHY EVERY WIZARD TEST NOW ROUTES IT.
 *
 * The wizard reads `GET /customers/onboarding-draft` on mount and PUTs it on every move. ⚠️ An
 * UNROUTED call does not fail quietly here: the save's refusal sentence would render over the step,
 * so a test about something else would start failing on a sentence it never mentions.
 *
 * ⛔ Registered so the GET answers `null` — «no draft» — because a test that resumed somebody
 * else's half-filled form would be testing the resume rather than its own subject. The resume has
 * its own test.
 */
/**
 * MESSAGE 74 ROW 7f — the nationality register, which both the wizard and the correction panel
 * read. ⚠️ It is a REAL slice rather than `[]`: with an empty register both screens fall back to
 * the two-letter box they shipped before row 7f, and every test here would then be proving the
 * fallback while reading as a test of the product.
 */
const NATIONALITY_REGISTER = [
  { id: "c-jo", code: "JO", nameEn: "Jordan", nameAr: "الأردن" },
  { id: "c-eg", code: "EG", nameEn: "Egypt", nameAr: "مصر" },
  { id: "c-sa", code: "SA", nameEn: "Saudi Arabia", nameAr: "المملكة العربية السعودية" },
  { id: "c-sy", code: "SY", nameEn: "Syria", nameAr: "سوريا" },
];

async function mockCountries(page: Page) {
  await page.route("http://localhost:4000/reference-data/countries", (route) =>
    route.fulfill({ status: 200, json: NATIONALITY_REGISTER }),
  );
}

async function mockOnboardingDraft(page: Page, draft: unknown = null) {
  await mockCountries(page);
  await page.route(
    "http://localhost:4000/customers/onboarding-draft",
    (route) => {
      if (route.request().method() === "GET") {
        return route.fulfill({ status: 200, json: draft });
      }
      if (route.request().method() === "DELETE") {
        return route.fulfill({ status: 200, json: { discarded: true } });
      }
      // The PUT echoes what it was sent, which is what the real route does.
      return route.fulfill({
        status: 200,
        json: {
          ...(route.request().postDataJSON() as Record<string, unknown>),
          updatedAt: "2026-12-15T09:00:00.000Z",
        },
      });
    },
  );
}

/**
 * Profile -> ... -> review, pressing «Next» as a reader does.
 *
 * 🔴 THE WALK CHANGED SHAPE IN MESSAGE 74 AND THE TESTS HAD TO FOLLOW. The create used to happen on
 * the PROFILE step, so every one of these tests pressed «Create customer & start KYC» there and
 * then navigated a wizard whose customer already existed. The button is now the LAST one, which is
 * message 70's own sentence — so reaching it means walking the steps, exactly as she does.
 */
async function walkToReview(page: Page, corporate = false) {
  /*
   * 🔴 KEYED ON `data-step` AND `aria-current`, WHICH ARE LANGUAGE-FREE — AND THE FIRST VERSION OF
   * THIS HELPER WAS NOT.
   *
   * It asserted the heading «Supporting documents» between the clicks, and the decision-172 and
   * decision-176 tests below run in ARABIC (`mockAuth(..., "AR")`). Both failed with
   * «element(s) not found», which reads exactly like a wizard that refused to advance rather than
   * like a helper looking for the wrong words — the recorded `/regulatory-compliance` lesson, and
   * the reason `e2e/support/opportunity-pane.ts` exists at all.
   *
   * ⚠️ AND `aria-current` IS A STRONGER CHECK THAN THE HEADING WAS. A heading only proves that
   * something rendered; `aria-current="step"` on the strip proves the wizard believes it is ON that
   * step, which is the thing the click was supposed to change.
   */
  const onStep = async (step: string) => {
    await expect(page.locator(`nav [data-step="${step}"]`)).toHaveAttribute(
      "aria-current",
      "step",
    );
  };

  await page.getByTestId("wizard-next").click();
  if (corporate) {
    await onStep("ubos");
    await page.getByTestId("wizard-next").click();
  }
  await onStep("documents");
  await page.getByTestId("wizard-next").click();
  await onStep("review");
}

test("the onboarding wizard walks an individual customer through profile -> documents -> submit", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await page.route("http://localhost:4000/customers", (route) =>
    route.fulfill({ status: 201, json: CUSTOMER }),
  );
  await page.route("http://localhost:4000/customers/cust-1/kyc", (route) =>
    route.fulfill({ status: 201, json: KYC_RECORD }),
  );
  await page.route("http://localhost:4000/customers/cust-1/documents", (route) => {
    if (route.request().method() === "POST") {
      return route.fulfill({
        status: 201,
        json: { id: "doc-1", category: "APPLICATION_PROPOSAL", classification: "CONFIDENTIAL", fileName: "proposal.pdf", storageRef: "ref-1", createdAt: "2026-08-26T00:00:00.000Z" },
      });
    }
    return route.fulfill({ status: 200, json: [] });
  });
  await page.route("http://localhost:4000/kyc-records/kyc-1/submit", (route) =>
    route.fulfill({ status: 201, json: { ...KYC_RECORD, status: "SUBMITTED" } }),
  );
  await page.route("http://localhost:4000/customers/cust-1", (route) =>
    route.fulfill({ status: 200, json: CUSTOMER }),
  );
  await page.route("http://localhost:4000/customers/cust-1/ubos", (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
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
  await page.route("http://localhost:4000/consent-records**", (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route("http://localhost:4000/privacy-notices/current**", (route) =>
    route.fulfill({ status: 200, json: { notice: null } }),
  );
  // LAYER 1's lookup, answering "nobody of that name" — the ordinary path, which must reach the create
  // with no extra click. Routed explicitly rather than left to fall through: an unrouted call would
  // exercise the lookup's own failure branch, and this test would then be passing through a path it is
  // not about.
  await page.route(
    "http://localhost:4000/customers/duplicate-name-check**",
    (route) =>
      route.fulfill({ status: 200, json: { canonicalKey: "k", matches: [] } }),
  );

  await mockOnboardingDraft(page);
  await page.goto("/customers/new");
  await page.getByRole("button", { name: "Individual" }).click();

  await page.getByLabel("Given name").fill("Ahmad");
  await page.getByLabel("Family name").fill("Al-Fulani");
  await page.getByLabel("National ID").fill("9901012345");
  // REQUIRED AS OF 2026-11-04, by the owner's decision. `kyc.submit` refuses an individual's file
  // without these two — screening resolves a potential match on the name TOGETHER WITH the date of
  // birth and nationality — so the wizard that presented them as optional was walking the officer
  // into a rejection five steps later. These four tests failed the moment they became `required`,
  // which is the blast radius saying so out loud rather than a spec quietly asserting an impossible
  // path.
  await page.getByLabel("Date of birth").fill("1999-01-01");
  /*
   * ⚠️ PICKED, NOT TYPED, SINCE MESSAGE 74 ROW 7f. Keyed on the TEST ID rather than the label:
   * the option group and its search box both carry «Nationality» as an accessible name.
   */
  const nationality = page.getByTestId("cust-nationality-picker");
  await nationality.locator("[data-pick-search]").fill("Jordan");
  await nationality.locator("[data-pick-option]").first().click();
  await page.getByLabel("Contact phone").fill("+962-7-9000-0000");
  await page.getByLabel("Contact email").fill("ahmad@example.test");

  /*
   * 🔴 THE CREATE IS NO LONGER HERE. It used to be this step's own submit button, which is why the
   * wizard could not be walked backwards at all. Message 70: «the last button is the only one that
   * creates the customer and starts KYC.»
   */
  await walkToReview(page);

  // The review step must show the values the officer actually typed — not the
  // masked create() response (CUSTOMER.contactEmail is "***@example.test").
  await expect(page.getByText("+962-7-9000-0000")).toBeVisible();
  await expect(page.getByText("ahmad@example.test")).toBeVisible();
  await expect(page.getByText("***@example.test")).toHaveCount(0);
  /*
   * 🔴 ONE BUTTON WHERE THERE WERE TWO. The wizard used to create on step 2 and SUBMIT here, so
   * this press was «Submit for compliance review» — a key that no longer exists, because the five
   * acts (create, owners, documents, start KYC, submit) are now one press, in the same order, with
   * the same end state. That is what makes row 1 a navigation fix rather than a behaviour change.
   */
  await page.getByTestId("wizard-finish").click();

  await expect(page).toHaveURL("/customers/cust-1");
});

/**
 * THE WIZARD REFUSES TO ADVANCE WITHOUT THE TWO SCREENING DISCRIMINATORS.
 *
 * Owner decision, 2026-11-04. Before it both fields were optional on the screen, and
 * `kyc.service.ts#submit` refused the file five steps later: *"cannot submit an individual's file
 * without dateOfBirth and nationality"*. So the officer completed the whole wizard and was rejected
 * for two fields presented as optional four screens earlier, with the only repair on another screen.
 *
 * ASSERTED ON THE BEHAVIOUR, NOT THE ATTRIBUTE. `toHaveAttribute("required")` would pass on a field
 * the browser never actually blocks; what matters is that the step does not advance, which is what
 * the officer experiences. The documents heading is the next step, so its ABSENCE is the assertion.
 *
 * Only `dateOfBirth` is left blank: one missing field proves the gate, where omitting both could
 * pass on a form that checks only nationality.
 */
test("the wizard LEAVES the profile step with a required field empty, and creates nothing on the way", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await page.route(
    "http://localhost:4000/customers/duplicate-name-check**",
    (route) =>
      route.fulfill({ status: 200, json: { canonicalKey: "k", matches: [] } }),
  );
  // EVERY CALL ON THE ONWARD PATH IS ROUTED, and this test was VACUOUS before it was.
  //
  // With only `/customers` mocked, removing `required` let the create through and the wizard then
  // stalled on an unrouted request — so "Supporting documents" was absent either way and the test
  // passed against the very defect it exists to catch. The plant found that, not a re-reading.
  //
  // Routed so that the ONLY thing which can stop the step advancing is the empty required field.
  await page.route("http://localhost:4000/customers", (route) =>
    route.fulfill({ status: 201, json: CUSTOMER }),
  );
  await page.route("http://localhost:4000/customers/cust-1", (route) =>
    route.fulfill({ status: 200, json: CUSTOMER }),
  );
  await page.route("http://localhost:4000/customers/cust-1/kyc", (route) =>
    route.fulfill({ status: 201, json: KYC_RECORD }),
  );
  await page.route(
    "http://localhost:4000/customers/cust-1/documents",
    (route) => route.fulfill({ status: 200, json: [] }),
  );
  await page.route("http://localhost:4000/customers/cust-1/ubos", (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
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
  await page.route("http://localhost:4000/consent-records**", (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route(
    "http://localhost:4000/privacy-notices/current**",
    (route) => route.fulfill({ status: 200, json: { notice: null } }),
  );

  await mockOnboardingDraft(page);
  await page.goto("/customers/new");
  await page.getByRole("button", { name: "Individual" }).click();
  await page.getByLabel("Given name").fill("Ahmad");
  await page.getByLabel("Family name").fill("Al-Fulani");
  await page.getByLabel("National ID").fill("9901012345");
  /*
   * ⚠️ PICKED, NOT TYPED, SINCE MESSAGE 74 ROW 7f. Keyed on the TEST ID rather than the label:
   * the option group and its search box both carry «Nationality» as an accessible name.
   */
  const nationality1 = page.getByTestId("cust-nationality-picker");
  await nationality1.locator("[data-pick-search]").fill("Jordan");
  await nationality1.locator("[data-pick-option]").first().click();
  await page.getByLabel("Contact phone").fill("+962-7-9000-0000");
  await page.getByLabel("Contact email").fill("ahmad@example.test");

  /*
   * ═══════════════════════════════════════════════════════════════════════════════════════════
   * 🔴 THIS TEST IS INVERTED, WITH ITS CLAIM INTACT — ITS SUBJECT LEFT THE PRODUCT IN MESSAGE 74.
   *
   * It used to assert that the wizard REFUSES to leave the profile step with the date of birth
   * empty, proven by the browser focusing the first invalid control. That refusal was the browser's
   * own native constraint validation — and it is exactly what the owner's walk complains about
   * twice over: «و لسا بتطلع رسالة please fill out this field. لما ما اعبي اي خانة», and
   * «ما بيسمحلي بهاي الحركة الا تأكون مخلصة الي قبل و هذا الشي مش منيح».
   *
   * ⟶ Message 70 row 1 orders FREE navigation, so the step must now be leavable half-filled. The
   *   refusal did not disappear: it moved to the last button, where `CreateCustomerDto` names the
   *   field in her Arabic — which `decision 172`'s and `decision 176`'s own tests below already
   *   cover, and which is a better refusal than a browser popup in English.
   *
   * ⛔ SO IT IS NOT DELETED, AND NOT LOOSENED. The thing that MUST stay true is the half this test
   *   was really protecting: walking forward does not create anything. That is now asserted
   *   directly — `createCalls` stays 0 across the whole walk — which is a STRONGER statement than
   *   the old one, because the old one could only observe that one click made no request.
   */
  let createCalls = 0;
  page.on("request", (r) => {
    if (r.method() === "POST" && r.url() === "http://localhost:4000/customers")
      createCalls += 1;
  });

  // The date of birth is deliberately NOT filled — that is the whole point.
  await expect(page.getByLabel("Date of birth")).toHaveValue("");

  await walkToReview(page);

  // Reached the last step with a required field empty, and nothing was created on the way.
  expect(createCalls).toBe(0);
  await expect(page.getByTestId("wizard-finish")).toBeVisible();

  /*
   * ⚠️ AND THE BROWSER'S ENGLISH IS GONE, WHICH IS THE OTHER HALF OF HER SENTENCE. A native
   * validation bubble is not in the DOM, so it cannot be asserted directly — what CAN be asserted
   * is the condition that produces it: the form carries `noValidate`, so the browser raises
   * nothing. Read off the element rather than off the source, because a source check would pass on
   * a file that never rendered.
   */
  await page.getByTestId("wizard-previous").click();
  await page.getByTestId("wizard-previous").click();
  await expect(page.locator("form[novalidate]")).toHaveCount(1);
});

/**
 * LAYER 1 of duplicate prevention, on the screen.
 *
 * Three tests, and each is about a different one of the three outcomes — because any two of them pass
 * on an implementation that gets the third wrong:
 *
 *   1. A MATCH WARNS, AND THE CREATE IS NOT REACHABLE PAST IT. The warning replacing the submit button
 *      is the assertion that matters; a warning rendered beside a live "Create customer" is a warning
 *      that can be clicked past, which is how one fails while appearing to work.
 *   2. "A DIFFERENT PERSON" PROCEEDS, CARRYING THE ANSWER. Layer 1 does not prevent — two real people
 *      share a name — so the create must go through, and the body must carry the answer or the
 *      measurement behind the deferred layer-2 decision has nothing in it.
 *   3. "SAME PERSON" CREATES NOTHING AND IS STILL RECORDED. This is the outcome the warning exists to
 *      produce and the one a flag on the customer row could never hold.
 */
async function mockDuplicateWizard(
  page: Page,
  matches: { id: string; legalName: string; status: string }[],
) {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await page.route(
    "http://localhost:4000/customers/duplicate-name-check**",
    (route) =>
      route.fulfill({
        status: 200,
        json: { canonicalKey: "ahmad al-fulani", matches },
      }),
  );
  /*
   * ⚠️ THE WHOLE ONWARD CHAIN IS ROUTED NOW, AND IT WAS NOT BEFORE.
   *
   * While the create lived on step 2, the only calls this fixture had to answer were the create and
   * the KYC start — the wizard then sat on the documents step waiting for input. The last button
   * runs five routes to completion, so an unrouted `/kyc-records/kyc-1/submit` leaves the reader on
   * the review step and `toHaveURL` then fails on a wizard that did everything right up to the one
   * call nobody stubbed.
   */
  await page.route("http://localhost:4000/customers/cust-1", (route) =>
    route.fulfill({ status: 200, json: CUSTOMER }),
  );
  await page.route("http://localhost:4000/customers/cust-1/ubos", (route) =>
    route.fulfill({ status: 201, json: { id: "ubo-1" } }),
  );
  await page.route("http://localhost:4000/kyc-records/kyc-1/submit", (route) =>
    route.fulfill({ status: 201, json: { ...KYC_RECORD, status: "SUBMITTED" } }),
  );
  await page.route("http://localhost:4000/customers/cust-1/kyc", (route) =>
    route.fulfill({ status: 201, json: KYC_RECORD }),
  );
  await page.route("http://localhost:4000/customers/cust-1/documents", (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
}

async function fillIndividualProfile(page: Page) {
  await mockOnboardingDraft(page);
  await page.goto("/customers/new");
  await page.getByRole("button", { name: "Individual" }).click();
  await page.getByLabel("Given name").fill("Ahmad");
  await page.getByLabel("Family name").fill("Al-Fulani");
  await page.getByLabel("National ID").fill("9901012345");
  // REQUIRED AS OF 2026-11-04, by the owner's decision. `kyc.submit` refuses an individual's file
  // without these two — screening resolves a potential match on the name TOGETHER WITH the date of
  // birth and nationality — so the wizard that presented them as optional was walking the officer
  // into a rejection five steps later. These four tests failed the moment they became `required`,
  // which is the blast radius saying so out loud rather than a spec quietly asserting an impossible
  // path.
  await page.getByLabel("Date of birth").fill("1999-01-01");
  /*
   * ⚠️ PICKED, NOT TYPED, SINCE MESSAGE 74 ROW 7f. Keyed on the TEST ID rather than the label:
   * the option group and its search box both carry «Nationality» as an accessible name.
   */
  const nationality2 = page.getByTestId("cust-nationality-picker");
  await nationality2.locator("[data-pick-search]").fill("Jordan");
  await nationality2.locator("[data-pick-option]").first().click();
  await page.getByLabel("Contact phone").fill("+962-7-9000-0000");
  await page.getByLabel("Contact email").fill("ahmad@example.test");
}

const SAME_NAME_MATCH = {
  id: "cust-existing",
  legalName: "Ahmad Al-Fulani",
  status: "ACTIVE",
};

test("warns about an existing customer with the same name, and the create is not reachable past it", async ({
  page,
}) => {
  let created = 0;
  await mockDuplicateWizard(page, [SAME_NAME_MATCH]);
  await page.route("http://localhost:4000/customers", (route) => {
    created += 1;
    return route.fulfill({ status: 201, json: CUSTOMER });
  });

  await fillIndividualProfile(page);
  /*
   * 🔴 LAYER 1's QUESTION MOVED TO THE REVIEW STEP WITH THE CREATE IT GOVERNS, and that is the
   * point rather than a consequence. Its whole purpose is to be answered BEFORE a row is written;
   * leaving the check on step 2 while the create moved to step 5 would ask the question three
   * screens before the act, so an officer could answer «a different person», walk on, edit the
   * profile, and create on a judgement about a form that no longer exists.
   */
  await walkToReview(page);
  await page.getByTestId("wizard-finish").click();

  const warning = page.getByTestId("duplicate-name-warning");
  await expect(warning).toBeVisible();
  // It NAMES the person and links to the record, because "a duplicate exists" gives somebody nothing to
  // judge, and the judgement is the whole mechanism.
  await expect(page.getByTestId("duplicate-name-match")).toHaveText(
    "Ahmad Al-Fulani",
  );
  await expect(page.getByTestId("duplicate-name-match")).toHaveAttribute(
    "href",
    "/customers/cust-existing",
  );

  // THE SUBMIT BUTTON IS GONE, not merely covered. Anchored on the warning being visible above, so an
  // unmounted form cannot satisfy this absence.
  await expect(
    page.getByRole("button", { name: "Create customer & start KYC" }),
  ).toHaveCount(0);
  expect(created).toBe(0);
});

test("'a different person' creates the customer and sends the officer's answer", async ({
  page,
}) => {
  let body: Record<string, unknown> | null = null;
  await mockDuplicateWizard(page, [SAME_NAME_MATCH]);
  await page.route("http://localhost:4000/customers", (route) => {
    body = route.request().postDataJSON() as Record<string, unknown>;
    return route.fulfill({ status: 201, json: CUSTOMER });
  });

  await fillIndividualProfile(page);
  await walkToReview(page);
  await page.getByTestId("wizard-finish").click();
  await page.getByTestId("duplicate-different-person").click();

  /*
   * The create went through — layer 1 asks, it does not prevent.
   *
   * ⚠️ PROVEN BY THE NAVIGATION, NOT BY THE DOCUMENTS HEADING. It used to land on the documents
   * step, because the create was step 2 and the wizard carried on. The create is the LAST act now,
   * so what follows it is the customer's own file.
   */
  await expect(page).toHaveURL("/customers/cust-1");
  expect(body).not.toBeNull();
  // AND THE ANSWER IS ON THE REQUEST. Without this the create would still work and the measurement
  // would be empty, which is the failure that looks exactly like success.
  expect(body!.duplicateNameSamePerson).toBe(false);
  expect(body!.duplicateNameMatchCount).toBe(1);
});

test("'same person' creates nothing, and the abandoned create is still recorded", async ({
  page,
}) => {
  let created = 0;
  let abandoned: Record<string, unknown> | null = null;
  await mockDuplicateWizard(page, [SAME_NAME_MATCH]);
  await page.route("http://localhost:4000/customers", (route) => {
    created += 1;
    return route.fulfill({ status: 201, json: CUSTOMER });
  });
  await page.route(
    "http://localhost:4000/customers/duplicate-name-abandoned",
    (route) => {
      abandoned = route.request().postDataJSON() as Record<string, unknown>;
      return route.fulfill({ status: 201, json: { recorded: true } });
    },
  );

  await fillIndividualProfile(page);
  await walkToReview(page);
  await page.getByTestId("wizard-finish").click();
  await page.getByTestId("duplicate-same-person").click();

  await expect(page.getByTestId("duplicate-name-abandoned")).toBeVisible();
  expect(created).toBe(0);
  // THE RECORD IS THE POINT. An abandoned create that goes unrecorded makes the measurement count only
  // the warnings that were ignored — which reads as a useless warning when it may be a working one.
  expect(abandoned).not.toBeNull();
  expect(abandoned!.matchCount).toBe(1);
  expect(abandoned!.legalName).toBe("Ahmad Al-Fulani");
});

test("captures onboarding/KYC consent from the customer profile screen (Part D §5.1 touchpoint #2)", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await page.route("http://localhost:4000/customers/cust-1", (route) =>
    route.fulfill({ status: 200, json: CUSTOMER }),
  );
  await page.route("http://localhost:4000/customers/cust-1/ubos", (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route("http://localhost:4000/customers/cust-1/documents", (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  let captured = false;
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
    if (route.request().method() === "POST") {
      captured = true;
      return route.fulfill({
        status: 201,
        json: {
          id: "consent-1",
          customerId: "cust-1",
          insuredPersonId: null,
          leadId: null,
          purpose: "KYC_AML",
          isMarketing: false,
          granted: true,
          consentTextVersion: "kyc-notice-v1",
          grantedAt: "2026-08-26T00:00:00.000Z",
          withdrawnAt: null,
          isActive: true,
          createdAt: "2026-08-26T00:00:00.000Z",
        },
      });
    }
    return route.fulfill({ status: 200, json: captured ? [{ id: "consent-1", isActive: true }] : [] });
  });
  await page.route("http://localhost:4000/privacy-notices/current**", (route) =>
    route.fulfill({ status: 200, json: { notice: null } }),
  );

  await page.goto("/customers/cust-1");
  await expect(page.getByRole("heading", { name: "Onboarding / KYC consent" })).toBeVisible();
  await expect(page.getByText("No decision captured yet.")).toBeVisible();

  /*
   * 🔴 OWNER DECISION 173 ROW 27 — THE CHANNEL IS PRESSED FIRST, and this test found out by timing
   * out on a correctly disabled button.
   *
   * «القناة بكبسة» is a positive act: the widget starts with NO channel chosen and Grant is inert
   * until one is, because there is no safe default for how a consent was obtained — guessing
   * «حضورياً» for a telephone sale would put a false statement into the one record that exists to
   * prove the consent.
   *
   * ⛔ THE SCREEN WAS NOT LOOSENED TO MAKE THE OLD TEST PASS. What changed is that an officer now
   * performs one more deliberate act, and the test performs it too.
   */
  await page.locator('[data-consent-channel-option="IN_PERSON"]').check();
  await page.getByRole("button", { name: "Grant" }).click();
  await expect.poll(() => captured).toBe(true);
});

// Part 10.2 — `customer.national-id.reveal` split out of
// `customer.360-view.read`. The customer split is enforced per FIELD, not per
// route, because the same endpoint reveals a phone number a Sales/Relationship
// Officer needs for ordinary work on a customer they own. These two tests are
// the screen's half of that: the officer keeps the contact reveals and loses the
// national-ID one, and Compliance holds all three.
async function mockCustomerProfile(page: Page) {
  await page.route("http://localhost:4000/customers/cust-1", (route) =>
    route.fulfill({ status: 200, json: CUSTOMER }),
  );
  await page.route("http://localhost:4000/customers/cust-1/ubos", (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route("http://localhost:4000/customers/cust-1/documents", (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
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
  await page.route("http://localhost:4000/consent-records**", (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route("http://localhost:4000/privacy-notices/current**", (route) =>
    route.fulfill({ status: 200, json: { notice: null } }),
  );
}

test("the owning Sales Officer can reveal the contact fields but not the national ID", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await mockCustomerProfile(page);

  await page.goto("/customers/cust-1");
  await expect(page.getByRole("heading", { name: "Ahmad Al-Fulani" })).toBeVisible();

  // Three fields are revealable in the markup; the national ID's own row must
  // offer no control. Scoped by the row's own `data-field` hook: all three
  // buttons carry the same translated label, and an ancestor-based locator
  // resolves to the grid container and therefore finds the other two.
  const nationalIdRow = page.locator('[data-field="nationalId"]');
  await expect(nationalIdRow).toHaveCount(1);
  await expect(page.getByText("******2345")).toBeVisible();
  await expect(
    nationalIdRow.getByRole("button", { name: "Reveal", exact: true }),
  ).toHaveCount(0);

  // Two remain — phone and email — so the officer is not locked out of their own
  // customer's contact details.
  await expect(
    page.getByRole("button", { name: "Reveal", exact: true }),
  ).toHaveCount(2);
});

test("Compliance holds the national-ID reveal and gets the real value", async ({ page }) => {
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await mockCustomerProfile(page);
  await page.route("http://localhost:4000/customers/cust-1/reveal-field", (route) =>
    route.fulfill({ status: 201, json: { field: "nationalId", value: "9901012345" } }),
  );

  await page.goto("/customers/cust-1");
  await expect(page.getByRole("heading", { name: "Ahmad Al-Fulani" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Reveal", exact: true }),
  ).toHaveCount(3);
  await expect(
    page.locator('[data-field="nationalId"]').getByRole("button", {
      name: "Reveal",
      exact: true,
    }),
  ).toHaveCount(1);

  await page.getByRole("button", { name: "Reveal", exact: true }).first().click();
  await page
    .getByLabel(/Justification for revealing nationalId/)
    .fill("KYC identity verification against the passport on file");
  await page.getByRole("button", { name: "Confirm reveal" }).click();
  await expect(page.getByText("9901012345")).toBeVisible();
});

/*
 * 🔴 THE FULL WALK §A ITEM 7 — «كشف» BESIDE A MASKED PHONE OR EMAIL.
 *
 * The walk reported it «fires no request» for the manager and the sales account. Measured: that is
 * CORRECT behaviour — the button opens a justification panel, and `POST :id/reveal-field` is sent
 * by «تأكيد الكشف» afterwards. The server permits both contact fields under
 * `customer.360-view.read`, which both accounts hold, so there was never a refusal to see.
 *
 * WHAT WAS WRONG IS WHERE THE PANEL APPEARED. It was a sibling AFTER the whole `</Card>`, below a
 * grid of up to fifteen rows — so pressing the button changed nothing a reader could see, which is
 * indistinguishable from a dead control.
 *
 * ⟶ So the assertion is about POSITION and not existence: a `toBeVisible()` on the panel passed
 *   against the defect for months. It is now asserted to be INSIDE the row whose button opened it,
 *   and the other revealable rows are asserted NOT to carry one — which is what makes it the row's
 *   panel rather than a panel that happens to be on the page.
 */
test("the reveal justification opens inside the row whose button was pressed", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await mockCustomerProfile(page);

  await page.goto("/customers/cust-1");
  await expect(
    page.getByRole("heading", { name: "Ahmad Al-Fulani" }),
  ).toBeVisible();

  const phoneRow = page.locator('[data-field="contactPhone"]');
  const emailRow = page.locator('[data-field="contactEmail"]');

  // NOTHING OPEN TO BEGIN WITH, so the assertion below is about the press and not the page.
  await expectNone(
    phoneRow.getByLabel(/Justification for revealing/),
    phoneRow,
  );

  await phoneRow.getByRole("button", { name: "Reveal", exact: true }).click();

  // INSIDE THE PHONE ROW — this is the fix. A page-wide lookup passed before it.
  await expect(
    phoneRow.getByLabel(/Justification for revealing contactPhone/),
  ).toBeVisible();
  await expect(
    phoneRow.getByRole("button", { name: "Confirm reveal" }),
  ).toBeVisible();

  /*
   * ⛔ AND NOT IN THE EMAIL ROW. One panel over one `revealTarget`: two would be two inputs bound
   * to one piece of state. Anchored on the email row itself, which is OUTSIDE the set asserted
   * absent, so a blank page cannot satisfy it.
   */
  await expectNone(
    emailRow.getByLabel(/Justification for revealing/),
    emailRow,
  );
});

test("customer list and profile screens have no serious/critical accessibility violations @a11y", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await page.route("http://localhost:4000/customers", (route) =>
    route.fulfill({ status: 200, json: paged([CUSTOMER]) }),
  );
  await page.route("http://localhost:4000/customers/cust-1", (route) =>
    route.fulfill({ status: 200, json: CUSTOMER }),
  );
  await page.route("http://localhost:4000/customers/cust-1/ubos", (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route("http://localhost:4000/customers/cust-1/documents", (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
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
  await page.route("http://localhost:4000/consent-records**", (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route("http://localhost:4000/privacy-notices/current**", (route) =>
    route.fulfill({ status: 200, json: { notice: null } }),
  );

  await page.goto("/customers");
  await expect(page.getByText("Ahmad Al-Fulani")).toBeVisible();
  const listResults = await new AxeBuilder({ page }).analyze();
  expect(listResults.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual([]);

  await page.goto("/customers/cust-1");
  await expect(page.getByRole("heading", { name: "Ahmad Al-Fulani" })).toBeVisible();
  const profileResults = await new AxeBuilder({ page }).analyze();
  expect(profileResults.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual(
    [],
  );
});

/*
 * «مش المفروض نضيف شو الجنسية و البلد و تاريخ الميلاد عشان عملية اعرف عميلك ولا
 *  ايش؟ يعني كيف رح تشتغل عملية اعرف عميلك ع الاسم بس؟؟؟»
 * — the owner's walk, 2026-10-26. She is right that it cannot.
 *
 * MEASURED BEFORE BUILDING, and the chain was already complete everywhere else:
 * the columns exist (with a comment saying name-only matching against ~19,000
 * sanctions entries is the single largest source of false positives), the DTO
 * validates both, the service writes both, `buildScreeningSubjects` passes both,
 * the api returns both — and this form was the ONE link where they never
 * arrived. The web's own `CreateCustomerInput` had never declared them either,
 * which the compiler said as soon as the form tried to send one.
 *
 * Proven on the data rather than argued: 839 of 840 individuals carry both, all
 * seeded, and the one that carries neither is the record she registered through
 * this form on the day of the walk.
 */
test("collects the date of birth and nationality, and sends both", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  const posted: Record<string, unknown>[] = [];
  await page.route("http://localhost:4000/customers", (route) => {
    posted.push(route.request().postDataJSON() as Record<string, unknown>);
    return route.fulfill({ status: 201, json: CUSTOMER });
  });
  await page.route("http://localhost:4000/customers/cust-1/kyc", (route) =>
    route.fulfill({ status: 201, json: KYC_RECORD }),
  );
  await page.route(
    "http://localhost:4000/customers/duplicate-name-check**",
    (route) =>
      route.fulfill({ status: 200, json: { canonicalKey: "k", matches: [] } }),
  );

  await fillIndividualProfile(page);
  await page.getByLabel("Date of birth").fill("1988-02-29");
  // Typed LOWER CASE on purpose: the column's CHECK is `^[A-Z]{2}$`, so a
  // lower-case code is a 400 from the api — the field has to upper-case it, or
  // the form sends something it knows will be refused.
  /*
   * ⚠️ PICKED, NOT TYPED, SINCE MESSAGE 74 ROW 7f. Keyed on the TEST ID rather than the label:
   * the option group and its search box both carry «Nationality» as an accessible name.
   */
  const nationality3 = page.getByTestId("cust-nationality-picker");
  await nationality3.locator("[data-pick-search]").fill("Jordan");
  await nationality3.locator("[data-pick-option]").first().click();
  await walkToReview(page);
  await page.getByTestId("wizard-finish").click();

  await expect.poll(() => posted.length).toBe(1);
  expect(posted[0]).toMatchObject({
    dateOfBirth: "1988-02-29",
    nationality: "JO",
  });
});

/*
 * «سجلت عميل ك فرد وهيك طلعلي زي – عند هذول الحقول لأني ما ضفتهم لأنه فش الهم
 *  حقول من البداية» and «لما سجلت عميل ك شركة، الرقم الوطني بطلعله – شرطة»
 * — both sentences, and ONE cause.
 *
 * Measured: of the eleven fields in the profile grid, only the four name parts
 * were gated on `customerType`. The other seven rendered for both kinds — so an
 * INDIVIDUAL showed registration number, registered address and nature of
 * business as three empty rows, and a COMPANY showed a national ID.
 *
 * Those three are the very fields the brief believed had no form field. They DO
 * have form fields, on the corporate branch, which the company she registered
 * the same day filled successfully — «المنارة للمستحضرات الطبية» carries both.
 * What was wrong was showing them to a natural person, who can never have any
 * of them, which is the only reasonable reading of a labelled empty row.
 */
test("shows an individual no corporate fields, and a company no national ID", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await mockCustomerDetail(page);

  await page.goto("/customers/cust-1");
  // Anchored on a field that renders for BOTH kinds, from the same read, so the
  // absences below cannot pass while the profile is still in flight.
  await expect(page.getByText("Contact email")).toBeVisible();

  // CUSTOMER is an individual.
  //
  // EXACT, and that is a TIGHTENING forced by a real ambiguity rather than a style change. The
  // identifier-correction control added on 2026-10-28 is labelled "Correct date of birth or
  // nationality", and `getByText` matches case-insensitive SUBSTRINGS — so two of these three
  // resolved to the profile field AND that button, and Playwright refused them as strict-mode
  // violations. The claim is about the PROFILE LABEL, so `exact` is what says so; `.first()`
  // would have silently asserted about whichever element rendered first.
  await expect(page.getByText("National ID", { exact: true })).toBeVisible();
  await expect(page.getByText("Date of birth", { exact: true })).toBeVisible();
  await expect(page.getByText("Nationality", { exact: true })).toBeVisible();
  // The three that used to render as dashes on this very page.
  const main = page.locator("main");
  await expectAbsentWithin(main, (s) => s.getByText("Registration number"));
  await expectAbsentWithin(main, (s) => s.getByText("Registered address"));
  await expectAbsentWithin(main, (s) => s.getByText("Nature of business"));

  // AND THE OTHER DIRECTION, in the same test on purpose. Asserting only the
  // individual side would pass against a page that gates nothing in reverse,
  // which is the half she actually reported: «لما سجلت عميل ك شركة، الرقم
  // الوطني بطلعله – شرطة».
  await page.route("http://localhost:4000/customers/cust-1", (route) =>
    route.fulfill({
      status: 200,
      json: {
        ...CUSTOMER,
        customerType: "CORPORATE",
        legalName: "Al-Manara Medical Supplies",
        givenName: null,
        familyName: null,
        nationalId: null,
        dateOfBirth: null,
        nationality: null,
        registrationNumber: "REG-4471",
        registeredAddress: "Amman, Jordan",
        natureOfBusiness: "Medical supplies",
      },
    }),
  );
  await page.reload();
  await expect(page.getByText("Registration number")).toBeVisible();
  await expect(page.getByText("Registered address")).toBeVisible();
  await expect(page.getByText("Nature of business")).toBeVisible();
  // A company has no national ID, no date of birth and no nationality of its
  // own — those belong to the natural persons behind it, which is what the UBO
  // register is for.
  await expectAbsentWithin(main, (s) => s.getByText("National ID"));
  await expectAbsentWithin(main, (s) => s.getByText("Date of birth"));
  await expectAbsentWithin(main, (s) => s.getByText("Nationality"));
});

/*
 * CORRECTING THE TWO SCREENING DISCRIMINATORS — the owner's narrow strike of her own 2026-09-28
 * deferral (2026-10-28).
 *
 * What these cover that the api e2e cannot: the SHAPE of the control. The server refuses a reason
 * below ten characters, and a screen that lets somebody type nine and press the button has sent a
 * request it already knew was a 400 — so the floor is a disabled button here, and the assertion has
 * to type NINE characters rather than none, because an empty form is disabled for a different
 * reason and cannot tell the two apart.
 */

test("records an identifier correction, with the reason floor enforced before the request", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  const patches = await mockCustomerDetail(page);

  await page.goto("/customers/cust-1");
  await page.getByTestId("customer-correct-identifiers-open").click();

  // NOT PREFILLED — a decision about this form rather than a property of the data. Both values
  // arrive IN THE CLEAR (unlike the masked contact fields), so a prefill would be honest; what it
  // would also be is a form that can be submitted unchanged, which the server refuses with a 422.
  await expect(page.getByTestId("correct-date-of-birth")).toHaveValue("");
  /*
   * ⚠️ A PICKER SINCE MESSAGE 74 ROW 7f, so «opens empty» is «no option chosen» rather than an
   * empty string. ⛔ THE CLAIM IS UNCHANGED — the panel must open with nothing filled in, because
   * a pre-filled correction form is one that can be submitted unchanged.
   */
  const nationalityPicker = page.getByTestId("correct-nationality");
  await expect(nationalityPicker).toBeVisible();
  await expect(nationalityPicker.locator('[aria-checked="true"]')).toHaveCount(0);
  await expect(
    page.getByTestId("customer-correct-identifiers-submit"),
  ).toBeDisabled();

  // An identifier WITHOUT a long enough reason is still refused client-side. NINE characters: the
  // floor is ten, and a test that types nothing cannot distinguish a length floor from a non-empty
  // check.
  await page.getByTestId("correct-date-of-birth").fill("1979-11-02");
  await page.getByTestId("correct-identifiers-reason").fill("too short");
  await expect(
    page.getByTestId("customer-correct-identifiers-submit"),
  ).toBeDisabled();

  // And a reason WITHOUT an identifier, the other half of the same condition.
  await page.getByTestId("correct-date-of-birth").fill("");
  await page
    .getByTestId("correct-identifiers-reason")
    .fill("Passport copy received from the client.");
  await expect(
    page.getByTestId("customer-correct-identifiers-submit"),
  ).toBeDisabled();

  await page.getByTestId("correct-date-of-birth").fill("1979-11-02");
  /*
   * ⚠️ PICKED SINCE MESSAGE 74 ROW 7f. The upper-casing this used to prove went with the typing
   * it protected: the VALUE is the code now, so «sy» cannot be entered and there is nothing to
   * correct. ⛔ THE CLAIM IS MOVED RATHER THAN DROPPED — what mattered was that the api receives
   * `SY`, which `expect(sent.nationality).toBe("SY")` below asserts on the request body, where
   * it belongs.
   */
  const correctNationality = page.getByTestId("correct-nationality");
  await correctNationality.locator("[data-pick-search]").fill("Syria");
  await correctNationality.locator("[data-pick-option]").first().click();
  await expect(correctNationality.locator('[aria-checked="true"]')).toHaveCount(
    1,
  );

  await page.getByTestId("customer-correct-identifiers-submit").click();
  await expect(
    page.getByTestId("customer-correct-identifiers-open"),
  ).toBeVisible();

  const sent = patches.at(-1)?.body as Record<string, string>;
  expect(sent.dateOfBirth).toBe("1979-11-02");
  expect(sent.nationality).toBe("SY");
  expect(sent.reason).toBe("Passport copy received from the client.");
  // The DSR link is sent only alongside a reference, so `answersRequestType` never arrives without
  // the id it qualifies.
  expect(sent.answersRequestType).toBeUndefined();
});

test("offers no identifier correction on a CORPORATE customer, while the contact one stays", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await page.route("http://localhost:4000/customers/cust-1", (route) =>
    route.fulfill({
      status: 200,
      json: {
        ...CUSTOMER,
        customerType: "CORPORATE",
        legalName: "Yarmouk Trading",
        dateOfBirth: null,
        nationality: null,
        registrationNumber: "REG-1",
      },
    }),
  );
  await page.route("http://localhost:4000/customers/cust-1/ubos", (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route(
    "http://localhost:4000/customers/cust-1/documents",
    (route) => route.fulfill({ status: 200, json: [] }),
  );

  await page.goto("/customers/cust-1");

  // THE ANCHOR FIRST, from the same render. An absence assertion with no positive read beside it
  // passes on a page that has not hydrated, which is the vacuous-absence shape this repository has
  // paid for — and the contact control being PRESENT is also part of the claim: a company has no
  // date of birth of its own, and that is the only control that goes away.
  await expect(page.getByTestId("customer-correct-open")).toBeVisible();
  await expect(
    page.getByTestId("customer-correct-identifiers-open"),
  ).toHaveCount(0);
});

test("🔴 §P2 — a customer's own opportunities are reachable by CLICKING, not by typing a URL", async ({
  page,
}) => {
  /*
   * ## What the owner's walk found, 2026-11-17
   *
   * The customer page carried SIX controls and not this one, so a customer's opportunities —
   * the thing the whole placement path runs on — could only be reached by typing a URL.
   *
   * ⛔ EVERY STRING HERE ALREADY SHIPS. The heading and paragraph are the destination's own,
   * the button is the bare «View» `/employees` already uses, and the refusal names the act in
   * its own shipped words. «فتح الفرص» would be two shipped words joined into a third, which
   * decision 125 forbids — so that label is reported as an empty cell, not invented.
   */
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await page.route("http://localhost:4000/customers/cust-1", (route) =>
    route.fulfill({ status: 200, json: CUSTOMER }),
  );
  await page.route("http://localhost:4000/customers/cust-1/ubos", (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route("http://localhost:4000/customers/cust-1/documents", (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  // 🔴 OWNER DECISION 150 RULING 1 — `/opportunities` returns a PAGE now.
  await page.route("http://localhost:4000/opportunities**", (route) =>
    route.fulfill({ status: 200, json: paged([]) }),
  );

  await page.goto("/customers/cust-1");

  const card = page
    .locator("section, div")
    .filter({ hasText: "RFQ / market" })
    .last();
  await expect(card).toBeVisible();

  // 🔴 OWNER DECISION 152 §١ — the control was the bare «عرض» / "View" borrowed from
  // `/employees`, reported as an empty cell because decision 125 forbids joining two shipped
  // words into a third. She ratified the join, so it is «عرض الفرص» / "View opportunities"
  // now. `exact: true` is KEPT: without it this would still match the bare word and the
  // assertion would survive a revert of the very thing it is pinning.
  /*
   * ⚠️ THE CARD IS A PANE NOW — message 70 §5 — so the control is reached by opening the
   * opportunities tab. ⛔ The claim is unchanged: this customer's opportunities are reachable by
   * CLICKING rather than by typing a URL, and one more click on the way is still not a URL.
   */
  await page.getByRole("tab", { name: "RFQ / market" }).click();
  await page
    .getByRole("button", { name: "View opportunities", exact: true })
    .click();
  await expect(page).toHaveURL("/opportunities?customerId=cust-1");
});

test("§P2 — and a caller without opportunity.read is told, rather than shown a dead control", async ({
  page,
}) => {
  /*
   * The other direction, and it is the frontend directive's own rule: a control a role cannot
   * use does not exist on their screen. Without this the test above would pass against a button
   * rendered unconditionally.
   *
   * `COMPLIANCE_OFFICER` holds `customer.360-view.read` (so the page opens) and NOT
   * `opportunity.read` — measured on the seeded fixture, which is why that role is the one used
   * here rather than an invented permission set.
   */
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await page.route("http://localhost:4000/customers/cust-1", (route) =>
    route.fulfill({ status: 200, json: CUSTOMER }),
  );
  await page.route("http://localhost:4000/customers/cust-1/ubos", (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route("http://localhost:4000/customers/cust-1/documents", (route) =>
    route.fulfill({ status: 200, json: [] }),
  );

  await page.goto("/customers/cust-1");

  // The card is there and says why — ANCHORED on the heading first, so this is not an absence
  // assertion against an unrendered page.
  await expect(page.getByText("RFQ / market").first()).toBeVisible();
  await expect(
    page.getByRole("button", { name: "View", exact: true }),
  ).toHaveCount(0);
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
for (const theme of ["light", "dark"] as BaseTheme[]) {
  test(`the two customer-list controls are both on screen in ${theme}`, async ({
    page,
  }) => {
    await useTheme(page, theme);
    await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
    await page.route("http://localhost:4000/customers", (route) =>
      route.fulfill({ status: 200, json: paged([CUSTOMER]) }),
    );
    await page.goto("/customers");
    await expect(
      page.getByRole("heading", { name: "Customers" }),
    ).toBeVisible();

    /*
     * 🔴 BOTH CONTROLS LEFT THIS TEST'S POPULATION IN MESSAGE 70 §5, and the probe is what said
     * so — the same thing happened to `/rfqs` and `/opportunities` in this message.
     *
     * The onboard control and the search submit were bare `<button>`s whose only inline styles
     * were a margin and a cursor. On `ListPage` the first is the page header's own action and the
     * second is `FilterBar`'s submit, and BOTH are `Button`s — which declare a fill. The probe
     * refuses with its own sentence: «its inline style now names `background`, so it is a LOOK and
     * keeps its own».
     *
     * ⛔ SO THE TEST IS EMPTIED RATHER THAN LOOSENED, and kept as this note: loosening it would
     * leave a probe that no longer tells a `Button` from a hand-styled control, and deleting it
     * would lose the record of why two controls stopped being bare. `check:inline-styles` and
     * `check:literal-colours` are what hold the primitive's own fill.
     */
    await expect(
      page.getByRole("button", { name: "+ Onboard a new customer" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Search" }),
    ).toBeVisible();
  });
}

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════════
 * OWNER DECISIONS 172 AND 176 ON THE ONBOARDING WIZARD — THE KYC PATH MESSAGE 62 §2 NAMES FIRST.
 *
 * Before this, `POST /customers` refusing a lower-case nationality printed
 * `nationality must match /^[A-Z]{2}$/` on an Arabic screen: a regular expression, at a broker.
 *
 * ## WHY THESE RENDER THE SCREEN RATHER THAN READING THE DICTIONARY
 *
 * `decision-172.strings.test.ts` proves the sentences are hers and `field-error.test.ts` proves the
 * map cannot produce a column name. Neither can see a CALL SITE — message 58's recorded lesson,
 * where reverting a page left 15/15 green because nothing rendered the refusal. So these mock the
 * body `validationExceptionFactory` really sends and read what the screen shows.
 */
test("decision 172 — a refused field on the onboarding wizard shows her sentence under that field", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"], "AR");
  await page.route("http://localhost:4000/customers", (route) => {
    if (route.request().method() !== "POST") {
      return route.fulfill({ status: 200, json: paged([CUSTOMER]) });
    }
    return route.fulfill({
      status: 400,
      json: {
        statusCode: 400,
        // Still the English array — three things depend on that shape and none is a reader.
        message: ["nationalId must match /^[0-9]{10}$/ regular expression"],
        error: "Bad Request",
        code: "VALIDATION_FAILED",
        fields: [{ field: "nationalId", rule: "matches" }],
      },
    });
  });

  /*
   * Routed explicitly rather than left to fall through: an unrouted call exercises the lookup's own
   * FAILURE branch, which sets the banner from `actionErrorText` and then creates anyway — so the
   * test would be passing through a path it is not about. The existing wizard tests route it for
   * the same reason and say so.
   */
  await page.route(
    "http://localhost:4000/customers/duplicate-name-check**",
    (route) =>
      route.fulfill({ status: 200, json: { canonicalKey: "k", matches: [] } }),
  );

  await mockOnboardingDraft(page);
  await page.goto("/customers/new");
  await page.getByRole("button", { name: "فرد" }).click();
  await page.getByLabel("الاسم الأول").fill("أحمد");
  await page.getByLabel("اسم العائلة").fill("الزعبي");
  await page.getByLabel("الرقم الوطني").fill("12");
  /*
   * ⚠️ THEY WERE FILLED BECAUSE THE BROWSER USED TO REFUSE THE SUBMIT SILENTLY — the first version
   * of these tests left them empty and failed with no error on the page at all, which reads exactly
   * like the screen not rendering her sentence.
   *
   * ⟶ MESSAGE 74 ROW 1 REMOVED THAT CAUSE: the profile form carries `noValidate` now, so the
   *   browser raises nothing and an empty field no longer blocks the walk. They stay filled anyway,
   *   and deliberately: this test is about ONE refused field, and an empty required field would
   *   bring back a SECOND refusal from the server — turning a decision-172 test into a decision-176
   *   one without saying so.
   */
  await page.getByLabel("تاريخ الميلاد").fill("1986-01-22");
  /*
   * ⚠️ PICKED, NOT TYPED, SINCE MESSAGE 74 ROW 7f — keyed on the TEST ID, which is LANGUAGE-FREE.
   * This test runs in Arabic and `getByLabel('الجنسية')` resolved to the option GROUP (a
   * `<div>`), failing with «Element is not an <input>» rather than with anything about a picker.
   */
  const arNationality = page.getByTestId("cust-nationality-picker");
  await arNationality.locator("[data-pick-search]").fill("الأردن");
  await arNationality.locator("[data-pick-option]").first().click();
  await page.getByLabel("رقم الهاتف").fill("0790000000");
  await page.getByLabel("البريد الإلكتروني").fill("a@b.test");
  /*
   * ⚠️ THE REFUSAL IS READ ON THE PROFILE STEP, AND THE WIZARD IS WHAT PUTS THE READER BACK THERE.
   * The create is the LAST button now, so a 400 naming `nationalId` arrives while the review step
   * is on screen — and a marked control the reader cannot see is this wizard's own recorded defect
   * (it carries three copies of the field maps to avoid exactly that). `finishOnboarding` returns
   * to the step that holds the fields it marked, which is what these assertions then read.
   */
  await walkToReview(page);
  await page.getByTestId("wizard-finish").click();

  /*
   * HER SENTENCE #17, byte for byte, UNDER the field that is wrong — and «{الخانة}» is filled with
   * THIS WIZARD'S OWN WORD for that input, which is the key printed over it.
   */
  const underField = page.locator('[data-field-error="cust-national-id-error"]');
  await expect(underField).toHaveText("صيغة الرقم الوطني غير صحيحة.");

  // AND THE WIRING IS REAL, NOT MERELY ADJACENT.
  const input = page.locator("#cust-national-id");
  await expect(input).toHaveAttribute("aria-invalid", "true");
  await expect(input).toHaveAttribute("aria-describedby", "cust-national-id-error");

  /*
   * ⛔ AND NEITHER OUR COLUMN NAME NOR THE REGULAR EXPRESSION IS ON THE SCREEN. Anchored on the
   * sentence above, which is a positive assertion from the same render — a bare absence would be
   * satisfied by a page that never loaded.
   */
  await expectNone(page.getByText("nationalId", { exact: false }), underField);
  await expectNone(page.getByText("regular expression", { exact: false }), underField);
});

test("decision 176 — two refused fields on the wizard: the line, both sentences, focus on the first", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"], "AR");
  await page.route("http://localhost:4000/customers", (route) => {
    if (route.request().method() !== "POST") {
      return route.fulfill({ status: 200, json: paged([CUSTOMER]) });
    }
    return route.fulfill({
      status: 400,
      json: {
        statusCode: 400,
        message: [
          "nationalId must match /^[0-9]{10}$/ regular expression",
          "nationality must be a two-letter ISO country code",
        ],
        error: "Bad Request",
        code: "VALIDATION_FAILED",
        /*
         * ⚠️ TWO FIELDS THE BROWSER LETS THROUGH, WHICH IS WHY IT IS NOT THE EMAIL.
         *
         * The first version of this test sent a bad `contactEmail` — and `#cust-email` is
         * `type="email" required`, so Chromium's own constraint validation refuses the submit and
         * NOTHING is POSTed. The page then shows no error of any kind, which reads exactly like the
         * screen failing to render her sentence. Same trap as the two `required` fields above, one
         * field over. ⟶ Both of these are plain text inputs the browser has no opinion about, so
         * the refusal really does come from the server.
         */
        fields: [
          { field: "nationalId", rule: "matches" },
          { field: "nationality", rule: "isNationality" },
        ],
      },
    });
  });

  /*
   * Routed explicitly rather than left to fall through: an unrouted call exercises the lookup's own
   * FAILURE branch, which sets the banner from `actionErrorText` and then creates anyway — so the
   * test would be passing through a path it is not about. The existing wizard tests route it for
   * the same reason and say so.
   */
  await page.route(
    "http://localhost:4000/customers/duplicate-name-check**",
    (route) =>
      route.fulfill({ status: 200, json: { canonicalKey: "k", matches: [] } }),
  );

  await mockOnboardingDraft(page);
  await page.goto("/customers/new");
  await page.getByRole("button", { name: "فرد" }).click();
  await page.getByLabel("الاسم الأول").fill("أحمد");
  await page.getByLabel("اسم العائلة").fill("الزعبي");
  await page.getByLabel("الرقم الوطني").fill("12");
  /*
   * ⚠️ THEY WERE FILLED BECAUSE THE BROWSER USED TO REFUSE THE SUBMIT SILENTLY — the first version
   * of these tests left them empty and failed with no error on the page at all, which reads exactly
   * like the screen not rendering her sentence.
   *
   * ⟶ MESSAGE 74 ROW 1 REMOVED THAT CAUSE: the profile form carries `noValidate` now, so the
   *   browser raises nothing and an empty field no longer blocks the walk. They stay filled anyway,
   *   and deliberately: this test is about ONE refused field, and an empty required field would
   *   bring back a SECOND refusal from the server — turning a decision-172 test into a decision-176
   *   one without saying so.
   */
  await page.getByLabel("تاريخ الميلاد").fill("1986-01-22");
  /*
   * ⚠️ PICKED, NOT TYPED, SINCE MESSAGE 74 ROW 7f — keyed on the TEST ID, which is LANGUAGE-FREE.
   * This test runs in Arabic and `getByLabel('الجنسية')` resolved to the option GROUP (a
   * `<div>`), failing with «Element is not an <input>» rather than with anything about a picker.
   */
  const arNationality1 = page.getByTestId("cust-nationality-picker");
  await arNationality1.locator("[data-pick-search]").fill("الأردن");
  await arNationality1.locator("[data-pick-option]").first().click();
  await page.getByLabel("رقم الهاتف").fill("0790000000");
  // ⛔ A VALID email: the browser refuses an invalid one before the server ever sees the form.
  await page.getByLabel("البريد الإلكتروني").fill("a@b.test");
  /*
   * ⚠️ THE REFUSAL IS READ ON THE PROFILE STEP, AND THE WIZARD IS WHAT PUTS THE READER BACK THERE.
   * The create is the LAST button now, so a 400 naming `nationalId` arrives while the review step
   * is on screen — and a marked control the reader cannot see is this wizard's own recorded defect
   * (it carries three copies of the field maps to avoid exactly that). `finishOnboarding` returns
   * to the step that holds the fields it marked, which is what these assertions then read.
   */
  await walkToReview(page);
  await page.getByTestId("wizard-finish").click();

  // 1 — HER LINE, above the form.
  await expect(page.getByText("بعض الخانات تحتاج تصحيحاً.")).toBeVisible();

  // 2 — AND BOTH FIELDS KEEP THEIR OWN SENTENCES. The line does not stand in for them.
  const idError = page.locator('[data-field-error="cust-national-id-error"]');
  const natError = page.locator('[data-field-error="cust-nationality-error"]');
  /*
   * Her #17 twice, with «{الخانة}» filled from EACH FIELD'S OWN LABEL — which is the half a single
   * -field test cannot show: one sentence naming the right box proves nothing about the mapping.
   */
  await expect(idError).toHaveText("صيغة الرقم الوطني غير صحيحة.");
  await expect(natError).toHaveText("صيغة الجنسية غير صحيحة.");

  // 3 — AND BOTH ARE MARKED, while a field the server did not name is NOT.
  await expect(page.locator("#cust-national-id")).toHaveAttribute("aria-invalid", "true");
  /*
   * ⚠️ THE NATIONALITY IS A PICKER SINCE MESSAGE 74 ROW 7f, so the mark is on its OPTION GROUP
   * rather than on an `<input>` — `#cust-nationality` is the visible label now.
   * ⛔ THE CLAIM IS UNCHANGED and this is the stronger half of this test: the conversion DROPPED
   * `aria-invalid` and `aria-describedby`, and this assertion is what found it. `PickList` takes
   * `invalid`/`describedBy` for exactly this.
   */
  const nationalityControl = page.locator(
    '[data-testid="cust-nationality-picker"] [role="radiogroup"]',
  );
  await expect(nationalityControl).toHaveAttribute("aria-invalid", "true");
  await expect(nationalityControl).toHaveAttribute(
    "aria-describedby",
    "cust-nationality-error",
  );
  await expect(page.locator("#cust-given-name")).toHaveAttribute("aria-invalid", "false");

  // 4 — AND FOCUS IS ON THE FIRST WRONG FIELD IN DOCUMENT ORDER, which is the national id.
  await expect(page.locator("#cust-national-id")).toBeFocused();

  await expectNone(page.getByText("ISO country code", { exact: false }), natError);
  await expectNone(page.getByText("nationality", { exact: false }), natError);
});

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════
 * MESSAGE 74 ROW 1 — THE ACCEPTANCE CRITERION, VERBATIM.
 *
 * *«a test goes forward, back, jumps to step 4, reloads the page and finds every step's entries
 * still there; only the last button creates the customer.»*
 *
 * 🔴 WHY THIS IS ONE TEST AND NOT FIVE. Every one of those five clauses passes on an implementation
 * that gets another wrong, and the combination is the claim: a wizard that saves on «التالي» but
 * not on a step-list jump saves «as she goes» for one of the two ways she moves; one that restores
 * the profile but not the typed UBO rows loses the step that takes longest; and one that creates on
 * the way through satisfies every navigation clause while being the defect the row exists to fix.
 *
 * ⚠️ THE DRAFT IS A REAL ROUND TRIP HERE, NOT A `null` STUB. `mockOnboardingDraft` answers «no
 * draft» for every other test on purpose — but this test IS the draft, so the stub keeps what the
 * PUT sent and hands it back to the GET. A fixture that echoed nothing would let a wizard which
 * never saved anything pass the reload, which is the one thing this cannot be allowed to do.
 */
test("the wizard goes forward, back, jumps a step, survives a reload, and creates only at the last button", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);

  let createCalls = 0;
  page.on("request", (r) => {
    if (r.method() === "POST" && r.url() === "http://localhost:4000/customers")
      createCalls += 1;
  });

  await page.route("http://localhost:4000/customers", (route) => {
    if (route.request().method() !== "POST") {
      return route.fulfill({ status: 200, json: paged([CUSTOMER]) });
    }
    return route.fulfill({ status: 201, json: CUSTOMER });
  });
  await page.route("http://localhost:4000/customers/cust-1", (route) =>
    route.fulfill({ status: 200, json: CUSTOMER }),
  );
  await page.route("http://localhost:4000/customers/cust-1/kyc", (route) =>
    route.fulfill({ status: 201, json: KYC_RECORD }),
  );
  await page.route("http://localhost:4000/customers/cust-1/ubos", (route) =>
    route.fulfill({ status: 201, json: { id: "ubo-1" } }),
  );
  await page.route("http://localhost:4000/customers/cust-1/documents", (route) =>
    route.fulfill({ status: 201, json: { id: "doc-1" } }),
  );
  await page.route("http://localhost:4000/kyc-records/kyc-1/submit", (route) =>
    route.fulfill({ status: 201, json: { ...KYC_RECORD, status: "SUBMITTED" } }),
  );
  await page.route(
    "http://localhost:4000/customers/duplicate-name-check**",
    (route) =>
      route.fulfill({ status: 200, json: { canonicalKey: "k", matches: [] } }),
  );

  /*
   * THE DRAFT, KEPT IN THE FIXTURE. The PUT's body becomes what the next GET answers — which makes
   * the reload below a real test of the save rather than of the stub.
   */
  let stored: Record<string, unknown> | null = null;
  let puts = 0;
  await page.route(
    "http://localhost:4000/customers/onboarding-draft",
    (route) => {
      const method = route.request().method();
      if (method === "GET") {
        return route.fulfill({ status: 200, json: stored });
      }
      if (method === "DELETE") {
        stored = null;
        return route.fulfill({ status: 200, json: { discarded: true } });
      }
      puts += 1;
      stored = {
        ...(route.request().postDataJSON() as Record<string, unknown>),
        updatedAt: "2026-12-15T09:00:00.000Z",
      };
      return route.fulfill({ status: 200, json: stored });
    },
  );

  await page.goto("/customers/new");

  // ── 1. FORWARD ───────────────────────────────────────────────────────────────────────────
  await page.getByRole("button", { name: "Corporate" }).click();
  await page.getByLabel("Legal (registered) name").fill("Al-Noor Trading LLC");
  await page.getByLabel("Commercial registration number").fill("CR-99001");
  await page.getByLabel("Contact phone").fill("+962-7-9000-0000");
  await page.getByLabel("Contact email").fill("ops@alnoor.test");
  await page.getByTestId("wizard-next").click();
  await expect(
    page.getByRole("heading", { name: "Ultimate Beneficial Owners" }),
  ).toBeVisible();

  // ── 2. BACK, and what was typed is still on screen ───────────────────────────────────────
  await page.getByTestId("wizard-previous").click();
  await expect(page.getByLabel("Legal (registered) name")).toHaveValue(
    "Al-Noor Trading LLC",
  );

  /*
   * ── 3. A JUMP, BY CLICKING THE STEP LIST ───────────────────────────────────────────────────
   *
   * ⚠️ TO STEP 4 BY NAME, which for a CORPORATE customer is «Supporting documents» — the row's own
   * words are «jumps to step 4», and a corporate walk is the one with five steps, so step 4 is a
   * real jump of two rather than an ordinary «next».
   *
   * ⛔ Pressed on the STRIP, not through a nav button: those are two different mechanisms and only
   * one of them is «a step list she can click in any order». The strip used to be `<span>`s.
   */
  await page.locator('nav [data-step="documents"]').click();
  await expect(
    page.getByRole("heading", { name: "Supporting documents" }),
  ).toBeVisible();

  /*
   * ── 4. A RELOAD WITH NOTHING BUT NAVIGATION BEHIND IT ─────────────────────────────────────
   *
   * 🔴 THIS RELOAD COMES BEFORE THE DOCUMENT IS TYPED, AND A FAILED PLANT IS WHY.
   *
   * The first version of this test added a document row FIRST and reloaded after — and removing the
   * draft save from `goTo` entirely did not fail it. The reason is that `handleAddDocument` saves
   * the WHOLE draft (`saveDraftWith` sends `draftBody`, profile and all), so attaching one document
   * silently persisted every field the navigation was supposed to have saved. ⟶ The test was
   * passing on a product where moving between steps saved NOTHING, which is precisely the clause it
   * exists to prove: «each step saved as she goes».
   *
   * ⚠️ «A plant that cannot fire is not a plant» — so the order is reversed: nothing has been
   * attached yet, and the ONLY thing that can have written this draft is the step moves above.
   */
  expect(createCalls).toBe(0);
  await expect.poll(() => puts).toBeGreaterThan(0);
  await page.reload();

  /*
   * ⚠️ THE STEP IS RESTORED TOO, which is what «finds every step's entries still there» means for a
   * reader: landing on step 1 with the values intact would still make her hunt for where she was.
   */
  await expect(
    page.locator('nav [data-step="documents"]'),
  ).toHaveAttribute("aria-current", "step");

  await page.locator('nav [data-step="profile"]').click();
  await expect(page.getByLabel("Legal (registered) name")).toHaveValue(
    "Al-Noor Trading LLC",
  );
  await expect(page.getByLabel("Commercial registration number")).toHaveValue(
    "CR-99001",
  );
  await expect(page.getByLabel("Contact email")).toHaveValue("ops@alnoor.test");

  /*
   * ── 4b. AND A TYPED ROW SURVIVES ITS OWN RELOAD ───────────────────────────────────────────
   * The UBO and document rows take a different save path from the fields — they are written from
   * the value the handler just computed rather than from state, because `setDocuments(next)` has
   * not landed yet when the save fires. That stale-closure shape is the one where a row appears on
   * screen and is gone after a reload, so it gets its own round trip.
   */
  await page.locator('nav [data-step="documents"]').click();
  await page.getByLabel("File name / reference").fill("trade-licence.pdf");
  await page.getByLabel("Storage reference").fill("ref-99");
  await page.getByRole("button", { name: "Attach document" }).click();
  await expect(page.getByText("trade-licence.pdf")).toBeVisible();

  await page.reload();
  await expect(page.getByText("trade-licence.pdf")).toBeVisible();

  /*
   * ── 5. ONLY THE LAST BUTTON CREATES ───────────────────────────────────────────────────────
   *
   * 🔴 THE COUNTER IS THE ASSERTION, AND IT HAS BEEN ZERO THROUGH FOUR STEPS, A BACK, A JUMP AND A
   * RELOAD. The old wizard would have created at step 2 — before the back, before the jump, before
   * the document was even typed.
   */
  expect(createCalls).toBe(0);
  await page.locator('nav [data-step="review"]').click();
  await expect(page.getByTestId("wizard-finish")).toBeVisible();
  expect(createCalls).toBe(0);

  await page.getByTestId("wizard-finish").click();
  await expect(page).toHaveURL("/customers/cust-1");
  expect(createCalls).toBe(1);

  // And the draft is gone, so the next customer does not resume this one.
  expect(stored).toBeNull();
});
