import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { permissionsForRoles } from "./fixtures/role-permissions";
import { expectNone } from "./support/anchored";

const ME_BASE = {
  id: "user-1",
  email: "compliance@ibms.test",
  fullName: "Compliance Officer",
  languagePreference: "EN",
  mfaEnabled: false,
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
};

/*
 * ⚠️ THE LANGUAGE IS A `/auth/me` PARAMETER, not a `localStorage` seed — the recorded lesson
 * from §5: `languagePreference` on this response WINS over an init script, so a test that needs
 * Arabic must say so here. §3 finding 10's line column is only testable in Arabic, because in
 * English `lineDisplayName` returns the stored string either way.
 */
async function mockAuth(page: Page, roles: string[], language = "EN") {
  await page.route("**/auth/refresh", (route) =>
    route.fulfill({ status: 200, json: { accessToken: "fake-access-token" } }),
  );
  await page.route("**/auth/me", (route) =>
    route.fulfill({
      status: 200,
      json: {
        ...ME_BASE,
        languagePreference: language,
        roles,
        permissions: permissionsForRoles(roles),
      },
    }),
  );
}

const AGREEMENTS = [
  {
    id: "ag-open",
    insurerId: "ins-1",
    insurerName: "Acme Insurance",
    insuranceLine: "Property All Risks",
    insuranceLineAr: "التأمين على الممتلكات ضد كل الأخطار",
    ratePercent: "10.00",
    vatRatePercent: "16.00",
    effectiveFrom: "2026-06-01T00:00:00.000Z",
    effectiveTo: null,
    isOpen: true,
  },
  {
    id: "ag-closed",
    insurerId: "ins-1",
    insurerName: "Acme Insurance",
    insuranceLine: "Property All Risks",
    insuranceLineAr: "التأمين على الممتلكات ضد كل الأخطار",
    ratePercent: "15.00",
    vatRatePercent: "0.00",
    effectiveFrom: "2026-01-01T00:00:00.000Z",
    effectiveTo: "2026-06-01T00:00:00.000Z",
    isOpen: false,
  },
];

async function mockCommission(page: Page, opts: { status?: number } = {}) {
  await page.route(
    "http://localhost:4000/commission/agreements**",
    (route) => {
      if (opts.status && opts.status !== 200) {
        return route.fulfill({ status: opts.status, json: { message: "no", ...(opts.status === 403 ? { code: "PERMISSION_IS_NOT_HELD" } : {}) } });
      }
      return route.fulfill({ status: 200, json: AGREEMENTS });
    },
  );
  await page.route("http://localhost:4000/commission/insurers**", (route) =>
    route.fulfill({
      status: 200,
      json: [{ id: "ins-1", name: "Acme Insurance" }],
    }),
  );
  // The managed line catalogue the rate form now PICKS from. It used to be a free-text input with
  // a placeholder showing a line name — and the Arabic placeholder was worded differently from the
  // seeded Arabic name, so following it produced a rate on a line nothing could match. The server
  // now resolves the line and refuses an unknown one, so free text would be a 422 for anyone who
  // typed.
  //
  // The office addition is in this fixture ON PURPOSE: it must NOT be offered, because the API
  // resolves a rate's line from a platform CODE and an office line has none.
  await page.route("http://localhost:4000/insurance-lines**", (route) =>
    route.fulfill({
      status: 200,
      json: [
        {
          id: "line-property",
          code: "PROPERTY_ALL_RISKS",
          nameEn: "Property All Risks",
          nameAr: "تأمين جميع أخطار الممتلكات",
          category: "GENERAL",
          isStandard: true,
        },
        {
          id: "line-cyber",
          code: "CYBER",
          nameEn: "Cyber",
          nameAr: "التأمين السيبراني",
          category: "GENERAL",
          isStandard: true,
        },
        {
          id: "line-office",
          code: null,
          nameEn: "Drone Hull",
          nameAr: "أجسام الطائرات المسيرة",
          category: "GENERAL",
          isStandard: false,
        },
      ],
    }),
  );
}

test("shows the governed rate table with the open + closed windows", async ({
  page,
}) => {
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await mockCommission(page);

  await page.goto("/commission");
  await expect(
    page.getByRole("tab", { name: "Rates table" }),
  ).toBeVisible();

  await expect(page.getByRole("cell", { name: "10.00%" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "15.00%" })).toBeVisible();
  // Process 36 — the governed VAT rate column
  await expect(page.getByRole("cell", { name: "16.00%" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Open", exact: true })).toBeVisible();
  await expect(
    page.getByRole("cell", { name: "Closed", exact: true }),
  ).toBeVisible();

  /*
   * 🔴 OWNER DECISION 167/7 — COMPLIANCE SEES THE TABLE AND **NOT** THE ADD FORM.
   *
   * ⚠️ THIS READ «Compliance sees the add form» AND PASSED FOR FIVE DAYS AFTER HER RULING MADE IT
   * FALSE, because the role fixture still carried `commission-rate.manage` on COMPLIANCE_OFFICER.
   * Decision 167/7 removed that grant on 30 November; the fixture is generated from a DEV database
   * and the seed is upsert-only, so it can never revoke — and the generated copy kept the grant.
   * Closure B item 39's work regenerated the fixture from a database seeded the way CI seeds it
   * (522 → 521 grants, the diff exactly that one line), and this assertion went red.
   *
   * ⛔ CORRECTED, NOT DELETED, and the old expectation is the sentence above: «يرى النسب ولا
   * يغيّرها» is the whole of her ruling, and a screen that showed Compliance the add form was the
   * half she removed. The form's own assertions moved to the MANAGER test below, which is the
   * role that holds `commission-rate.manage` now.
   */
  await expect(page.getByLabel("Insurer")).toHaveCount(0);
  await expect(page.getByLabel("Rate percent", { exact: true })).toHaveCount(0);
  await expect(page.getByLabel("Insurance line")).toHaveCount(0);
});

test("🔴 decision 167/7 — the MANAGER holds the write code, so the add form is THEIRS", async ({
  page,
}) => {
  // The other direction of the correction above, and the reason it is a separate test: «Compliance
  // cannot» and «somebody can» are two facts, and asserting only the first would pass against a
  // screen whose add form had been removed outright.
  await mockAuth(page, ["BRANCH_DEPARTMENT_MANAGER"]);
  await mockCommission(page);

  await page.goto("/commission?tab=rates");
  await expect(
    page.getByRole("tab", { name: "Rates table" }),
  ).toBeVisible();

  /*
   * ⚠️ THE FORM OPENS FROM THE NAMED CONTROL SINCE MESSAGE 70 §5 — the register comes first
   * (195/2), so the create form is asked for rather than met. The CLAIM is unchanged and is still
   * the half this test exists for: somebody CAN add a rate, which is what distinguishes «Compliance
   * may not» from «the form was removed outright».
   *
   * ⚠️ And the control itself is asserted before it is pressed, so a screen that drew no create
   * button at all fails here rather than at the click.
   */
  await expect(
    page.getByTestId("commission-rate-new"),
  ).toBeVisible();
  await page.getByTestId("commission-rate-new").click();

  await expect(page.getByLabel("Insurer")).toBeVisible();
  await expect(page.getByLabel("Rate percent", { exact: true })).toBeVisible();
  await expect(page.getByLabel("VAT rate percent")).toBeVisible();

  // The line field is a PICKER over the managed catalogue, not free text.
  const line = page.getByLabel("Insurance line");
  await expect(line).toBeVisible();
  // Valued by CODE, so what is submitted is language-independent while the label follows the
  // reader. Asserted on the option's value rather than its text for the same reason.
  await expect(line.locator("option[value='PROPERTY_ALL_RISKS']")).toHaveText(
    "Property All Risks",
  );
  // And the office's own added line is NOT offered: it has no platform code, so the server would
  // have to refuse it. Offering a choice the server must reject is worse than not offering it.
  await expect(line.locator("option")).toHaveCount(3);
  await expect(line.getByText("Drone Hull")).toHaveCount(0);
});

test("🔴 decision 192/7 — the FINANCE officer reaches the screen, and sees no add form", async ({
  page,
}) => {
  /*
   * Closure B item 39: «لا يصل وحده إلى «حساب العمولة»». The route and the sidebar now accept
   * `commission.calculate` / `commission.reconcile`, which are FINANCE_COLLECTIONS_OFFICER's.
   *
   * ⛔ AND THE SECOND HALF IS WHAT MAKES IT SAFE: Finance reads the governed table and holds no
   * write code, so the add form is absent for them exactly as it is for Compliance.
   * `roles-and-segregation-of-duties.md` — Finance «cannot alter commission rate tables without
   * approval».
   */
  await mockAuth(page, ["FINANCE_COLLECTIONS_OFFICER"]);
  await mockCommission(page);

  await page.goto("/commission?tab=rates");
  await expect(
    page.getByRole("tab", { name: "Rates table" }),
  ).toBeVisible();
  await expect(page.getByRole("cell", { name: "10.00%" })).toBeVisible();
  await expect(page.getByLabel("Insurer")).toHaveCount(0);
  await expect(page.getByLabel("Insurance line")).toHaveCount(0);
});

test("🔴 the line column reads Arabic for an Arabic reader — walk finding 10", async ({
  page,
}) => {
  /*
   * HER WORDS: *«معدلات العمولة كل الجدول بالانجليزي و مش مفهموم هو هذا للعرض ولا بيقدر الشخص
   * يعدل عليه؟»*
   *
   * ⟶ The line column rendered `insuranceLine`, the STORED ENGLISH catalogue string. ⛔ And the
   * web may NOT look the Arabic up: `lib/i18n/names.ts` records that the catalogue sits behind
   * `GET /insurance-lines`, gated on five codes a commission reader need not hold — so the
   * SERVER sends it, which is the shape `/profitability-analysis` already settled.
   *
   * ⚠️ TESTED IN ARABIC, because that is the only run in which it is testable: in English
   * `lineDisplayName` returns the stored string either way, so an English assertion would pass
   * against the defect AND against the fix. That is the `vendUnassigned` lesson from §5.
   */
  await mockAuth(page, ["BRANCH_DEPARTMENT_MANAGER"], "AR");
  await mockCommission(page);

  await page.goto("/commission?tab=rates");

  await expect(
    page.getByRole("cell", { name: "التأمين على الممتلكات ضد كل الأخطار" }).first(),
  ).toBeVisible();

  // ⛔ AND THE ENGLISH STRING IS GONE from that column, anchored on the Arabic cell from the same
  // render — a bare count of zero cannot tell «translated» from «the table never rendered».
  await expectNone(
    page.getByRole("cell", { name: "Property All Risks", exact: true }),
    page.getByRole("cell", { name: "التأمين على الممتلكات ضد كل الأخطار" }).first(),
  );
});

test("🔴 the intro says who may CHANGE the table, which decision 167/7 made true — walk finding 10", async ({
  page,
}) => {
  /*
   * THE SECOND HALF OF HER QUESTION — *«هو هذا للعرض ولا بيقدر الشخص يعدل عليه؟»* — had an answer
   * on the screen and it was the WRONG one: the intro ended «ويعدّل الجدولَ الالتزامُ والمديرون»,
   * and **decision 167/7 removed `commission-rate.manage` from COMPLIANCE_OFFICER** on 30
   * November («الالتزام يرى النسب ولا يغيّرها»).
   *
   * ⟶ Measured against the fixture generated from the seeded database: that code is held by
   * BRANCH_DEPARTMENT_MANAGER alone, and COMPLIANCE_OFFICER holds `commission-rate.read`.
   *
   * ⚠️ The same stale claim message 67-D found in this very file, where a test had asserted
   * «Compliance sees the add form» and passed for five days after the ruling made it false. One
   * ruling, two places still describing the world before it.
   */
  await mockAuth(page, ["COMPLIANCE_OFFICER"], "AR");
  await mockCommission(page);

  await page.goto("/commission");

  await expect(
    page.getByText("ويرى الالتزامُ النسبَ ولا يغيّرها", { exact: false }),
  ).toBeVisible();
});

test("a user without the permission sees a friendly message", async ({ page }) => {
  /*
   * ⚠️ THE ROLE CHANGED HERE, AND THAT IS OWNER DECISION 192/7 RATHER THAN A TEST PREFERENCE.
   *
   * This mocked FINANCE_COLLECTIONS_OFFICER as «a user without the permission» — true until her
   * ruling widened the route to `commission.calculate` / `commission.reconcile`, which is exactly
   * what that role holds. Left as it was, this test would have asserted a refusal for the one
   * reader closure B item 39 exists to admit.
   *
   * ⟶ SALES_RELATIONSHIP_OFFICER, measured against the fixture generated from the seeded
   * database: it holds none of the four codes the route accepts.
   */
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await mockCommission(page, { status: 403 });

  await page.goto("/commission");
  /*
   * 🔴 OWNER DECISION 167/7 — CORRECTED, NOT DELETED, AND IN BOTH DIRECTIONS.
   *
   * This read `toBeVisible()` on `(commission-rate.manage)` alone, which was true until the
   * ruling split a READ code out of the write one. Naming the manage code by itself now tells a
   * refused reader to ask for the right to CHANGE a rate when the right to READ one is what they
   * need — so the screen uses `permissionRefusalAnyOf` and the sentence names both.
   *
   * ⛔ The READ code is asserted FIRST, because that is the half the correction is about: a
   * sentence that listed only the manage code would still satisfy a `toContainText` on it.
   *
   * 🔴 AND THE TWO FINANCE CODES ARE ASSERTED TOO (decision 192/7): the refusal lists every code
   * the ROUTE accepts, or it sends a reader to ask for a code they do not need.
   */
  const refusal = page.getByText("commission-rate.read", { exact: false });
  await expect(refusal).toBeVisible();
  await expect(refusal).toContainText("commission-rate.manage");
  await expect(refusal).toContainText("commission.calculate");
  await expect(refusal).toContainText("commission.reconcile");
});

test("commission rates screen has no serious/critical accessibility violations @a11y", async ({
  page,
}) => {
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await mockCommission(page);

  await page.goto("/commission");
  await expect(page.getByRole("cell", { name: "10.00%" })).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    ),
  ).toEqual([]);
});
