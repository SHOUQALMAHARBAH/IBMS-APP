import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { permissionsForRoles } from "./fixtures/role-permissions";
import { expectNone } from "./support/anchored";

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

/*
 * ⚠️ IT TAKES THE LANGUAGE NOW. Every test in this file ran in English, which cannot see an Arabic
 * sentence at all — and owner decision 172's sentences ARE the Arabic halves; the English ones are
 * the engineer's. Message 61 hit the same thing on `policies.spec.ts` and recorded it: an assertion
 * about her words, made on the English half, is a true assertion about the wrong half.
 *
 * The parameter DEFAULTS to "EN", so the twelve existing tests are untouched.
 */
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

const LEADS = [
  {
    id: "lead-1",
    fullName: "Ahmad Al-Test",
    source: "referral",
    ownerUserId: "user-1",
    status: "NEW",
    contactPhone: "+962-7-0000-0000",
    contactEmail: null,
    marketingConsentGranted: false,
    firstContactAt: "2026-01-01T00:00:00.000Z",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "lead-2",
    fullName: "Not Mine",
    source: "website",
    ownerUserId: "some-other-officer",
    status: "CONTACTED",
    contactPhone: null,
    contactEmail: "notmine@ibms.test",
    marketingConsentGranted: true,
    firstContactAt: "2026-01-01T00:00:00.000Z",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
];

test("renders the pipeline board grouped by status", async ({ page }) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await page.route("http://localhost:4000/privacy-notices/current**", (route) =>
    route.fulfill({ status: 200, json: { notice: null } }),
  );
  await page.route("http://localhost:4000/leads", (route) =>
    route.fulfill({ status: 200, json: LEADS }),
  );

  await page.goto("/leads");

  await expect(page.getByRole("heading", { name: "Leads" })).toBeVisible();
  await expect(page.getByText("Ahmad Al-Test")).toBeVisible();
  await expect(page.getByText("Not Mine")).toBeVisible();
});

test("shows the intake form for a Sales Officer, but not for a Claims Officer", async ({ page }) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await page.route("http://localhost:4000/privacy-notices/current**", (route) =>
    route.fulfill({ status: 200, json: { notice: null } }),
  );
  await page.route("http://localhost:4000/leads", (route) => route.fulfill({ status: 200, json: [] }));
  await page.goto("/leads");
  await expect(page.getByRole("heading", { name: "New lead" })).toBeVisible();

  await mockAuth(page, ["CLAIMS_OFFICER"]);
  await page.goto("/leads");
  await expect(page.getByRole("heading", { name: "New lead" })).toHaveCount(0);
});

test("shows an empty state when there are no leads yet", async ({ page }) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await page.route("http://localhost:4000/privacy-notices/current**", (route) =>
    route.fulfill({ status: 200, json: { notice: null } }),
  );
  await page.route("http://localhost:4000/leads", (route) => route.fulfill({ status: 200, json: [] }));

  await page.goto("/leads");

  await expect(page.getByText("No leads yet — add one above to start your pipeline.")).toBeVisible();
});

test("shows a friendly message when the user lacks list permission", async ({ page }) => {
  await mockAuth(page, ["CLAIMS_OFFICER"]);
  await page.route("http://localhost:4000/leads", (route) =>
    route.fulfill({
      status: 403,
      json: { message: "You do not hold a permission required to perform this action" },
    }),
  );

  await page.goto("/leads");

  await expect(page.locator('main [role="alert"]')).toContainText("(lead.list.read)");
});

/*
 * MODULE 0-c ROW 59 — `/leads/[id]` was built, worked, and nothing in the application linked to it.
 *
 * Measured 2026-11-07: every reference to that path in `apps/web` was the detail page's own fetch,
 * two e2e specs, or a comment naming the file. No `href`, no `router.push`, no nav entry, and not
 * from the leads list itself — so a whole screen was unreachable, and nobody reported it missing
 * because nobody knew it was there. `/prospects/[id]` beside it has always been linked, which is
 * why only this one went unnoticed.
 *
 * Asserted by ARRIVING, not by the link's presence: a test that only checks an anchor exists would
 * pass against an `href` pointing anywhere, and the defect here was a route nobody reached.
 */
test("reaches the lead detail screen from its row in the pipeline", async ({ page }) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await page.route("http://localhost:4000/privacy-notices/current**", (route) =>
    route.fulfill({ status: 200, json: { notice: null } }),
  );
  await page.route("http://localhost:4000/leads", (route) => route.fulfill({ status: 200, json: LEADS }));
  await page.route("http://localhost:4000/leads/lead-1", (route) =>
    route.fulfill({ status: 200, json: LEADS[0] }),
  );

  await page.goto("/leads");
  await page.getByRole("link", { name: "Ahmad Al-Test" }).click();

  await expect(page).toHaveURL(/\/leads\/lead-1$/);
  /*
   * "Marketing Consent" is rendered by the DETAIL page and by nothing on the board, which is what
   * makes it evidence of arrival. The lead's NAME would not be: it is on the card the click
   * started from, so an assertion on it passes against a navigation that never happened.
   *
   * Deliberately not the `leaddLeadDetails` heading, and the reason has changed rather than gone
   * away: that string was waiting on the owner when this was written and it LANDED on 2026-11-08
   * («المرتقب» → «المحتمل»). It is asserted now, in Arabic, by
   * `part-h-detail-pages-screenshots.spec.ts`. Anchoring here on a heading that another spec
   * already owns would be a second home for one fact.
   */
  await expect(page.getByText("Marketing Consent")).toBeVisible();
});

test("only offers a transition action on the officer's own lead, and moving it updates the board", async ({ page }) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await page.route("http://localhost:4000/privacy-notices/current**", (route) =>
    route.fulfill({ status: 200, json: { notice: null } }),
  );
  await page.route("http://localhost:4000/leads", (route) => route.fulfill({ status: 200, json: LEADS }));
  // The real endpoint returns WorkflowTransitionService's generic
  // { id, status } shape, not the full Lead — mocking the full Lead here
  // would mask a crash the same way access-recertification's decide()
  // response mismatch once did (see that spec's comment).
  await page.route("**/leads/lead-1/transition", (route) =>
    route.fulfill({ status: 201, json: { id: "lead-1", status: "CONTACTED" } }),
  );

  await page.goto("/leads");

  // Anchored on the officer's OWN action, which must be present: otherwise "no button on someone
  // else's lead" and "the board has not rendered" are indistinguishable.
  await expectNone(
    page.getByRole("button", { name: /Not Mine/ }),
    page.getByRole("button", { name: "Mark contacted — Ahmad Al-Test" }),
  );
  await page.getByRole("button", { name: "Mark contacted — Ahmad Al-Test" }).click();

  await expect(page.getByRole("button", { name: "Mark contacted — Ahmad Al-Test" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Mark qualified — Ahmad Al-Test" })).toBeVisible();
});

test("leads page has no serious/critical accessibility violations @a11y", async ({ page }) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await page.route("http://localhost:4000/privacy-notices/current**", (route) =>
    route.fulfill({ status: 200, json: { notice: null } }),
  );
  await page.route("http://localhost:4000/leads", (route) => route.fulfill({ status: 200, json: LEADS }));

  await page.goto("/leads");
  await expect(page.getByText("Ahmad Al-Test")).toBeVisible();

  const results = await new AxeBuilder({ page }).analyze();
  const seriousOrCritical = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(seriousOrCritical).toEqual([]);
});

test("the intake form's fields are reachable via keyboard", async ({ page }) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await page.route("http://localhost:4000/privacy-notices/current**", (route) =>
    route.fulfill({ status: 200, json: { notice: null } }),
  );
  await page.route("http://localhost:4000/leads", (route) => route.fulfill({ status: 200, json: [] }));

  await page.goto("/leads");
  const fullNameInput = page.getByLabel("Full name");
  await fullNameInput.focus();
  await expect(fullNameInput).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Source")).toBeFocused();
});


/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════════
 * OWNER DECISIONS 172 AND 176 ON THE LEAD INTAKE FORM.
 *
 * Before this, `POST /leads` refusing a mistyped telephone printed
 * `contactPhone must match /^[+0-9()\s-]{7,20}$/ regular expression` on an Arabic screen.
 *
 * These RENDER the screen rather than reading the dictionary: `decision-172.strings.test.ts` proves
 * the sentences are hers and `field-error.test.ts` proves the map cannot produce a column name, and
 * neither can see a CALL SITE — message 58's recorded lesson.
 */
test("decision 172 — a refused lead field shows her sentence under that field", async ({ page }) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"], "AR");
  await page.route("http://localhost:4000/leads**", (route) => {
    if (route.request().method() !== "POST") {
      return route.fulfill({ status: 200, json: LEADS });
    }
    return route.fulfill({
      status: 400,
      json: {
        statusCode: 400,
        // Still the English array — three things depend on that shape and none is a reader.
        message: ["contactPhone must match /^[+0-9()\\s-]{7,20}$/ regular expression"],
        error: "Bad Request",
        code: "VALIDATION_FAILED",
        fields: [{ field: "contactPhone", rule: "matches" }],
      },
    });
  });

  await page.goto("/leads");
  await page.getByLabel("الاسم الكامل").fill("أحمد الزعبي");
  await page.getByLabel("رقم الهاتف (اختياري)").fill("12");
  await page.getByRole("button", { name: "إضافة عميل محتمل" }).click();

  // HER #17, byte for byte, UNDER the field, with «{الخانة}» filled from this form's own label.
  const underField = page.locator('[data-field-error="lead-phone-error"]');
  await expect(underField).toHaveText("صيغة رقم الهاتف (اختياري) غير صحيحة.");

  // AND THE WIRING IS REAL, NOT MERELY ADJACENT.
  await expect(page.locator("#lead-phone")).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#lead-phone")).toHaveAttribute(
    "aria-describedby",
    "lead-phone-error",
  );

  // ⛔ AND NEITHER OUR COLUMN NAME NOR THE REGULAR EXPRESSION IS ON THE SCREEN.
  await expectNone(page.getByText("contactPhone", { exact: false }), underField);
  await expectNone(page.getByText("regular expression", { exact: false }), underField);
});

test("decision 176 — two refused lead fields: the line, both sentences, focus on the first", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"], "AR");
  await page.route("http://localhost:4000/leads**", (route) => {
    if (route.request().method() !== "POST") {
      return route.fulfill({ status: 200, json: LEADS });
    }
    return route.fulfill({
      status: 400,
      json: {
        statusCode: 400,
        message: [
          "fullName must be longer than or equal to 3 characters",
          "contactPhone must match /^[+0-9()\\s-]{7,20}$/ regular expression",
        ],
        error: "Bad Request",
        code: "VALIDATION_FAILED",
        /*
         * ⚠️ TWO PLAIN TEXT INPUTS, AND NOT THE EMAIL. `#lead-email` is `type="email"`, so Chromium's
         * own constraint validation refuses an invalid address and nothing is POSTed — the page then
         * shows no error at all, which reads exactly like the screen failing to render her sentence.
         */
        fields: [
          { field: "fullName", rule: "minLength", params: [3] },
          { field: "contactPhone", rule: "matches" },
        ],
      },
    });
  });

  await page.goto("/leads");
  await page.getByLabel("الاسم الكامل").fill("أ");
  await page.getByLabel("رقم الهاتف (اختياري)").fill("12");
  await page.getByRole("button", { name: "إضافة عميل محتمل" }).click();

  // 1 — HER LINE, above the form.
  await expect(page.getByText("بعض الخانات تحتاج تصحيحاً.")).toBeVisible();

  // 2 — AND BOTH FIELDS KEEP THEIR OWN SENTENCES, each naming its own box, and #5 carrying its FIGURE.
  const nameError = page.locator('[data-field-error="lead-full-name-error"]');
  const phoneError = page.locator('[data-field-error="lead-phone-error"]');
  await expect(nameError).toHaveText("الاسم الكامل 3 أحرف على الأقل.");
  await expect(phoneError).toHaveText("صيغة رقم الهاتف (اختياري) غير صحيحة.");

  // 3 — AND BOTH ARE MARKED, while a field the server did not name is NOT.
  await expect(page.locator("#lead-full-name")).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#lead-phone")).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#lead-source")).toHaveAttribute("aria-invalid", "false");

  // 4 — AND FOCUS IS ON THE FIRST WRONG FIELD IN DOCUMENT ORDER, which is the full name.
  await expect(page.locator("#lead-full-name")).toBeFocused();

  await expectNone(page.getByText("must be longer than", { exact: false }), nameError);
});
