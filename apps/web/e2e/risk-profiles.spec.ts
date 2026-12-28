import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { permissionsForRoles } from "./fixtures/role-permissions";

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

async function mockAuth(page: Page, roles: string[]) {
  await page.route("**/auth/refresh", (route) =>
    route.fulfill({ status: 200, json: { accessToken: "fake-access-token" } }),
  );
  await page.route("**/auth/me", (route) =>
    route.fulfill({ status: 200, json: { ...ME_BASE, roles, permissions: permissionsForRoles(roles) } }),
  );
}

const RP_1 = {
  id: "rp-1",
  customerId: "cust-1",
  siteLabel: "Head office",
  priorClaimsHistorySummary: null,
  createdAt: "2026-02-01T00:00:00.000Z",
  updatedAt: "2026-02-01T00:00:00.000Z",
};

const EMPTY_SUMMARY = {
  propertySumInsured: "0.000",
  businessInterruptionSumInsured: "0.000",
  totalSumInsured: "0.000",
  indemnityPeriodMonths: null,
  fleetVehicleCount: 0,
  assetCount: 0,
};

const SURVEY_EMPTY = { ...RP_1, assets: [], sumInsured: EMPTY_SUMMARY };

const SURVEY_WITH_ASSET = {
  ...RP_1,
  assets: [
    {
      id: "asset-1",
      riskProfileId: "rp-1",
      assetType: "building",
      description: "Main office",
      declaredValue: "500000",
      annualGrossProfit: null,
      indemnityPeriodMonths: null,
      fleetVehicleCount: null,
      createdAt: "2026-02-01T00:00:00.000Z",
    },
  ],
  sumInsured: {
    propertySumInsured: "500000.000",
    businessInterruptionSumInsured: "0.000",
    totalSumInsured: "500000.000",
    indemnityPeriodMonths: null,
    fleetVehicleCount: 0,
    assetCount: 1,
  },
};

const CONSOLIDATED = {
  customerId: "cust-1",
  sites: [{ riskProfileId: "rp-1", siteLabel: "Head office", summary: EMPTY_SUMMARY }],
  consolidated: {
    propertySumInsured: "500000.000",
    businessInterruptionSumInsured: "0.000",
    totalSumInsured: "500000.000",
    indemnityPeriodMonths: null,
    fleetVehicleCount: 0,
    siteCount: 1,
  },
};

/** One handler for every `/risk-profiles*` call, branching on method + path —
 * Playwright glob ordering is otherwise fiddly for list vs `:id` vs
 * `/consolidated`. `survey` picks which survey body the `:id` GET returns. */
async function mockRiskProfiles(
  page: Page,
  opts: {
    list?: unknown;
    listStatus?: number;
    /** Set it apart from `listStatus` to refuse ONE of the two reads — the partial case. */
    consolidatedStatus?: number;
    survey?: unknown;
    onAssetPost?: () => void;
    onAssetPatch?: (body: unknown) => void;
  } = {},
) {
  // Scope to the API host only — the page itself is served from
  // /risk-profiles on the web origin, and a bare `**/risk-profiles**` glob
  // would fulfil the document navigation with JSON. NEXT_PUBLIC_API_URL
  // defaults to http://localhost:4000 (see lib/auth/api-client.ts).
  await page.route("http://localhost:4000/risk-profiles**", (route) => {
    const url = route.request().url();
    const method = route.request().method();

    if (url.includes("/risk-profiles/consolidated")) {
      // ITEM 8 — the consolidated read is gated on `risk-profile.read`, the SAME code as the list
      // (verified in `risk-profile.controller.ts`), so a reader who lacks it is refused BOTH. This
      // mock used to refuse only the list, which was indistinguishable from refusing both while
      // `Promise.all` collapsed them — and is not any more.
      return route.fulfill({
        status: opts.consolidatedStatus ?? opts.listStatus ?? 200,
        json:
          (opts.consolidatedStatus ?? opts.listStatus) === 403
            ? {
                code: 'PERMISSION_IS_NOT_HELD', message:
                  "You do not hold a permission required to perform this action",
              }
            : CONSOLIDATED,
      });
    }
    if (/\/risk-profiles\/rp-1\/assets/.test(url)) {
      if (method === "POST") {
        opts.onAssetPost?.();
        return route.fulfill({ status: 201, json: SURVEY_WITH_ASSET.assets[0] });
      }
      if (method === "PATCH") {
        opts.onAssetPatch?.(route.request().postDataJSON());
        return route.fulfill({ status: 200, json: SURVEY_WITH_ASSET.assets[0] });
      }
      return route.fulfill({ status: 204, body: "" });
    }
    if (/\/risk-profiles\/rp-1(\?|$)/.test(url)) {
      return route.fulfill({ status: 200, json: opts.survey ?? SURVEY_EMPTY });
    }
    return route.fulfill({
      status: opts.listStatus ?? 200,
      json:
        opts.listStatus === 403
          ? { code: 'PERMISSION_IS_NOT_HELD', message: "You do not hold a permission required to perform this action" }
          : (opts.list ?? [RP_1]),
    });
  });
}

test("lists a customer's sites with the consolidated Sum Insured, and opens a site's survey", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await mockRiskProfiles(page, { survey: SURVEY_WITH_ASSET });

  await page.goto("/risk-profiles?customerId=cust-1");
  await expect(page.getByRole("heading", { name: "Risk surveys" })).toBeVisible();
  await expect(page.getByText("Consolidated Sum Insured (1 site)")).toBeVisible();

  /*
   * ⚠️ RE-POINTED BY MESSAGE 74 ROW 9c, WITH THE CLAIM INTACT. Each site was a `<button>` carrying
   * an `aria-label` and showing its label in a `<strong>`; on `ListPage` it is a LINK named by the
   * site itself — «`href` → a link, because it navigates», which is `PipelineRow`'s own rule.
   * 🔴 And the name is now what a reader SEES rather than a sentence only a screen reader heard.
   */
  await page.getByRole("link", { name: "Head office" }).click();
  await expect(page).toHaveURL("/risk-profiles/rp-1");
  await expect(page.getByRole("heading", { name: "Risk survey — Head office" })).toBeVisible();
  await expect(page.getByText("Derived Sum Insured")).toBeVisible();
  await expect(page.getByText("Main office")).toBeVisible();
});

test("shows an empty state when the customer has no risk profile yet", async ({ page }) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await mockRiskProfiles(page, { list: [] });

  await page.goto("/risk-profiles?customerId=cust-1");
  await expect(
    page.getByText("No risk profile yet for this customer — add the first site below."),
  ).toBeVisible();
});

test("prompts to pick a customer when none is in the URL", async ({ page }) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await mockRiskProfiles(page);

  await page.goto("/risk-profiles");
  /*
   * 🔴 THE ROLE CHANGED WITH THE SCREEN — WALK FINDING M18, 22 DECEMBER.
   *
   * This asserted `main [role="alert"]`, and when the screen was ONLY this sentence that was
   * right: arriving at a screen that cannot be used is something a reader must be told at once.
   *
   * ⟶ There is a CUSTOMER PICKER on it now, and the sentence stands beside a control that acts
   *   on it — guidance rather than a refusal — so it is `role="note"`. ⚠️ An `alert` here would
   *   interrupt a screen reader on every arrival to say the reader has not yet done the thing the
   *   box in front of them is for.
   *
   * ⛔ AND THE PROPERTY IS UNCHANGED: the sentence is still on the screen and still says what it
   * said. `[data-choose-customer-note]` is what the picker marks it with, which is a narrower
   * anchor than a page-wide role was.
   */
  await expect(page.locator("[data-choose-customer-note]")).toContainText(
    "No customer selected",
  );
});

test("shows a friendly message when the user lacks read permission", async ({ page }) => {
  await mockAuth(page, ["CLAIMS_OFFICER"]);
  // BOTH reads, because both are gated on the same code and a real reader loses both.
  await mockRiskProfiles(page, { listStatus: 403 });

  await page.goto("/risk-profiles?customerId=cust-1");
  await expect(page.locator('main [role="alert"]')).toContainText(
    "(risk-profile.read)",
  );
});

test("ITEM 8 — one refused read names ITSELF and leaves the other rendered", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  // Only the roll-up refuses. Before item 8 this emptied the site list too, under a sentence
  // naming a permission the reader actually holds.
  await mockRiskProfiles(page, { consolidatedStatus: 403 });

  await page.goto("/risk-profiles?customerId=cust-1");
  // The list that arrived is on screen...
  await expect(page.getByText("Head office")).toBeVisible();
  // ...and the one that did not is NAMED, not described as a permission problem.
  const alert = page.locator('main [role="alert"]');
  await expect(alert).toContainText("the consolidated summary");
  await expect(alert).not.toContainText("(risk-profile.read)");
});

test("captures an asset from the survey screen", async ({ page }) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  let posted = false;
  await mockRiskProfiles(page, {
    survey: SURVEY_EMPTY,
    onAssetPost: () => {
      posted = true;
    },
  });

  await page.goto("/risk-profiles/rp-1");
  await expect(page.getByText("No assets surveyed yet for this location.")).toBeVisible();

  await page.getByTestId("asset-new").click();
  const panel = page.getByTestId("asset-panel");
  // Nothing written yet: the form names the box and sends nothing.
  await page.getByTestId("asset-save").click();
  await expect(panel).toContainText("Declared value (JOD) is required.");
  expect(posted).toBe(false);
  await panel.getByLabel("Declared value (JOD)").fill("500000");
  await page.getByTestId("asset-save").click();
  await expect.poll(() => posted).toBe(true);
  await expect(page.getByTestId("asset-outcome")).toContainText("was added");
});

test("corrects an asset on the survey: the form opens on what is stored and sends the whole asset", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  let patched: unknown = null;
  await mockRiskProfiles(page, {
    survey: SURVEY_WITH_ASSET,
    onAssetPatch: (body) => {
      patched = body;
    },
  });

  await page.goto("/risk-profiles/rp-1");
  await page.getByTestId("asset-edit-asset-1").click();
  const panel = page.getByTestId("asset-panel");
  const value = panel.getByLabel("Declared value (JOD)");
  await expect(value).toHaveValue("500000");
  await expect(panel.getByLabel("Description (optional)")).toHaveValue(
    "Main office",
  );
  await value.fill("620000");
  await page.getByTestId("asset-save").click();
  await expect
    .poll(() => patched)
    .toEqual({
      assetType: "building",
      description: "Main office",
      declaredValue: "620000",
    });
  await expect(panel).toBeHidden();
  await expect(page.getByTestId("asset-outcome")).toContainText("was saved");
});

test("risk survey list and detail screens have no serious/critical accessibility violations @a11y", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await mockRiskProfiles(page, { survey: SURVEY_WITH_ASSET });

  await page.goto("/risk-profiles?customerId=cust-1");
  await expect(page.getByText("Consolidated Sum Insured (1 site)")).toBeVisible();
  const listResults = await new AxeBuilder({ page }).analyze();
  expect(
    listResults.violations.filter((v) => v.impact === "serious" || v.impact === "critical"),
  ).toEqual([]);

  await page.goto("/risk-profiles/rp-1");
  await expect(page.getByText("Derived Sum Insured")).toBeVisible();
  const detailResults = await new AxeBuilder({ page }).analyze();
  expect(
    detailResults.violations.filter((v) => v.impact === "serious" || v.impact === "critical"),
  ).toEqual([]);
});

test("the asset-type control is reachable via keyboard", async ({ page }) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await mockRiskProfiles(page, { survey: SURVEY_EMPTY });

  await page.goto("/risk-profiles/rp-1");
  await page.getByTestId("asset-new").click();
  const assetType = page.getByLabel("Asset type");
  await assetType.focus();
  await expect(assetType).toBeFocused();
});
