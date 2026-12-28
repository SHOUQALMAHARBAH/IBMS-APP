import { expect, test, type Locator, type Page } from "@playwright/test";
import { permissionsForRoles } from "./fixtures/role-permissions";
import type { Claim } from "../lib/claim/claim-api";
import {
  anchoredAttributes,
  anchoredTexts,
  expectAbsentWithin,
} from "./support/anchored";
import {
  CLAIM_FILE_URL,
  claimFile,
  decidedClaim,
  followFacts,
  lightClaim,
  sentClaim,
} from "./fixtures/claim-file";
import { MODULE10 } from "../lib/i18n/translations/module10";

/**
 * A SETTLEMENT RECORDED BEFORE MODULE 10 IS SHOWN, READ-ONLY — AND NOTHING ELSE ABOUT SETTLING
 * OR ASSESSING A CLAIM IS ON THE RECORD («قرارات ٩ تشرين الأول» رقم ٤٣).
 *
 * ## WHAT THIS FILE WAS, AND WHY ITS FIVE TESTS ARE REPLACED RATHER THAN REPAIRED
 *
 * It proved the settlement FORM and its summary line on `ClaimCard`:
 *
 *   1. «shows that one person both recorded a settlement and second-approved it»
 *   2. «prints second-approved and declares nothing when the two approvals are two people»
 *   3. «the settlement amount a customer BEARS is labelled «مبلغ التحمّل», on the input itself»
 *   4. «decision 172 — a refused settlement amount shows her sentence under that field»
 *   5. «decision 176 — both settlement amounts refused: the line, both sentences, focus on the first»
 *
 * ⛔ THE BEHAVIOUR ALL FIVE DESCRIBE WAS REMOVED BY «قرارات ٩ تشرين الأول» رقم ٤٣: «المطالبات مش شغل الوسيط». The
 * office does not record, approve or second-approve a settlement any more; `ClaimCard.tsx` is
 * deleted and there is no settlement input for a label, a refusal sentence or a focus rule to be
 * about. A test of a form that does not exist cannot be kept green honestly, and it is not
 * skipped.
 *
 * ## WHAT REPLACES THEM
 *
 * The two things that ARE true of settlements now, and that a regression would break silently:
 *
 *   (a) a claim that carries a settlement from before the change still SHOWS it — on the history
 *       tab, under its own heading, read-only, with no control of any kind inside it. Hiding it
 *       would read as the record having been rewritten.
 *   (b) no settlement or assessment CONTROL exists anywhere on the record, in any of its three
 *       tabs, for the roles that used to hold those codes — a leftover «Record settlement» button
 *       would post to a route that now answers a named refusal.
 *
 * The file keeps its name so the history of what stood here stays findable.
 */

const ME_BASE = {
  id: "user-1",
  email: "claims@ibms.test",
  fullName: "Claims Officer",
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

const AR = MODULE10.AR;
const EN = MODULE10.EN;

/**
 * A claim CLOSED before the change, carrying the settlement that was recorded on it — the four
 * distinct figures, two approvers. `statusBeforeModule10` is what the migration kept of the old
 * word.
 */
const OLD_SETTLED: Claim = lightClaim({
  status: "CLOSED",
  closedAt: "2026-10-02T09:00:00.000Z",
  settlement: {
    estimatedLoss: "42000.000",
    approvedAmount: "38000.000",
    deductible: "1000.000",
    netSettlement: "37000.000",
    brokerProcessedPayment: false,
    approvedByUserId: "user-1",
    secondApproverUserId: "user-2",
    combinedDutyAct: null,
    secondApproverRequired: true,
    settled: true,
    clientPaymentConfirmedAt: "2026-10-01T09:00:00.000Z",
  },
  statusHistory: [
    {
      fromStatus: "APPROVED",
      toStatus: "SETTLED",
      changedByUserId: "user-1",
      changedByName: "Lina Haddad",
      changedAt: "2026-09-28T09:00:00.000Z",
    },
    {
      fromStatus: "SETTLED",
      toStatus: "CLOSED",
      changedByUserId: "user-1",
      changedByName: "Lina Haddad",
      changedAt: "2026-10-02T09:00:00.000Z",
    },
  ],
  follow: followFacts({
    statusBeforeModule10: "SETTLED",
    sentToCompanyOn: null,
    nextStep: null,
  }),
});

async function mockFile(page: Page, claim: Claim) {
  // The exact path: a wildcard that also caught another route would answer it with this shape.
  await page.route(CLAIM_FILE_URL, (route) =>
    route.fulfill({ status: 200, json: claimFile(claim) }),
  );
}

async function openTab(page: Page, key: "follow" | "papers" | "history"): Promise<Locator> {
  await page.locator(`[data-record-tabs] [data-tab="${key}"]`).click();
  const pane = page.getByTestId(`claim-tab-${key}`);
  await expect(pane).toBeVisible();
  return pane;
}

/** Anything a reader could type into or press. */
const ANY_CONTROL = "input, textarea, select, button, [role='button'], [contenteditable='true']";

test("a settlement recorded before the change is shown on the history tab, read-only, with no input", async ({
  page,
}) => {
  await mockAuth(page, ["CLAIMS_OFFICER"], "AR");
  await mockFile(page, OLD_SETTLED);
  await page.goto("/claims/clm-1");

  const history = await openTab(page, "history");
  const old = history.getByTestId("claim-old-settlement");
  await expect(old).toBeVisible();

  // UNDER ITS OWN HEADING, which says WHEN it was recorded — and the note says why it is only read.
  await expect(old.getByRole("heading")).toHaveText(AR.m10SecOldSettlement);
  await expect(old).toContainText(AR.m10OldSettlementNote);

  /*
   * THE THREE FIGURES, each beside its own shipped label, in Western digits. Read as term/value
   * PAIRS rather than as page text, so «the approved amount» cannot be satisfied by the net.
   */
  const rows = old.locator("dl > div");
  // The count is the auto-waiting step: three rows, each one term and one value.
  await expect(rows).toHaveCount(3);
  await expect(rows.locator("dt")).toHaveCount(3);
  await expect(rows.locator("dd")).toHaveCount(3);
  const terms = await anchoredTexts(rows.locator("dt"));
  const values = await anchoredTexts(rows.locator("dd"));
  const pairs = terms.map((term, i) => [
    term.trim(),
    // The currency and its amount are held on one line by a no-break space.
    values[i].trim().replace(/\u00A0/g, " "),
  ]);
  expect(pairs).toEqual([
    ["المبلغ المعتمد", "JOD 38,000.000"],
    ["التحمّل", "JOD 1,000.000"],
    ["الصافي", "JOD 37,000.000"],
  ]);

  // ⛔ READ-ONLY MEANS NO CONTROL OF ANY KIND INSIDE IT — not a disabled one, none.
  await expectAbsentWithin(old, (o) => o.locator(ANY_CONTROL));

  // And the trail keeps the OLD word: the claim reads «مسوّاة» in its history and as its state
  // before the change, which is the only place that word may still appear.
  const trail = history.getByTestId("claim-status-history");
  await expect(trail).toContainText("مسوّاة");
});

test("a claim with no earlier settlement shows no settlement block at all", async ({ page }) => {
  /*
   * NON-VACUITY for the test above, and its own claim: the block is evidence of something that
   * happened, so a claim on which it did not happen must not carry an empty one.
   */
  await mockAuth(page, ["CLAIMS_OFFICER"], "AR");
  await mockFile(page, decidedClaim());
  await page.goto("/claims/clm-1");

  const history = await openTab(page, "history");
  await expect(history.getByTestId("claim-status-history")).toBeVisible();
  await expectAbsentWithin(history, (h) => h.getByTestId("claim-old-settlement"));
});

/*
 * (b) — NO SETTLEMENT OR ASSESSMENT CONTROL, ANYWHERE ON THE RECORD.
 *
 * ⚠️ DRIVEN AS THE TWO ROLES THAT HELD THOSE CODES. `claim.assess` and `claim.settle.approve` are
 * still in the seeded grid (measured in `fixtures/role-permissions.ts`: CLAIMS_OFFICER holds both,
 * BRANCH_DEPARTMENT_MANAGER the second), so «the reader lacks the permission» cannot be why the
 * controls are absent — the screen does not offer them to anybody.
 *
 * ⚠️ AND ON THREE STATES, because the old card chose its controls BY STATUS: a claim with the
 * company (where assessment used to sit), a decided claim (where settlement used to sit), and a
 * claim closed with an old settlement on it (where the summary line used to sit).
 */
const NO_SUCH_CONTROL: { name: string; claim: Claim }[] = [
  { name: "a claim with the company", claim: sentClaim() },
  { name: "a claim the company decided", claim: decidedClaim() },
  { name: "a claim closed with an old settlement", claim: OLD_SETTLED },
];

/** The old card's control names, in both languages — every one a BUTTON's accessible name. */
const OLD_CONTROL_NAMES =
  /settle|settlement|assess|verdict|survey|investigation|second.approv|register|submit for|تسوية|التقييم|تقييم|المعاينة|التحقيق|اعتماد ثان|تسجيل المطالبة لدى/i;

for (const { name, claim } of NO_SUCH_CONTROL) {
  for (const language of ["AR", "EN"] as const) {
    test(`no settlement or assessment control exists on ${name}, in any tab (${language})`, async ({
      page,
    }) => {
      await mockAuth(page, ["CLAIMS_OFFICER", "BRANCH_DEPARTMENT_MANAGER"], language);
      await mockFile(page, claim);
      await page.goto("/claims/clm-1");

      for (const key of ["follow", "papers", "history"] as const) {
        const pane = await openTab(page, key);
        // The old form's own inputs, by the ids it gave them.
        await expectAbsentWithin(pane, (p) => p.locator('[id^="stl-"]'));
        // The old combined-duty declaration under the settlement summary.
        await expectAbsentWithin(pane, (p) =>
          p.locator('[data-testid^="combined-duty-settlement-"]'),
        );
        // And no button, in either language, that names one of the acts the office stopped doing.
        await expectAbsentWithin(pane, (p) =>
          p.getByRole("button", { name: OLD_CONTROL_NAMES }),
        );
      }

      /*
       * ⚠️ NON-VACUITY, IN THE SAME RENDER: the pane DOES carry buttons, so the absences above
       * were not satisfied by a screen with no controls at all. «Pass to another employee» is on
       * the follow tab in every state, for every reader.
       */
      const follow = await openTab(page, "follow");
      await expect(follow.getByTestId("claim-act-reassign")).toHaveText(
        MODULE10[language].m10ActReassign,
      );
    });
  }
}

test("the company's decision is recorded AS IT ARRIVED — an amount and a reason, and nothing the office approves", async ({
  page,
}) => {
  /*
   * WHAT STANDS WHERE THE SETTLEMENT FORM STOOD. The one sum a broker still types on a claim is
   * the amount THE COMPANY approved, and the panel that takes it has exactly the company's own
   * facts in it: its decision, its date, its amount, its reason, its paper. ⛔ No deductible, no
   * net figure, no second approver and no «broker processed the payment» box — those were the
   * office's settlement, which it no longer performs.
   */
  await mockAuth(page, ["CLAIMS_OFFICER"], "EN");
  await mockFile(page, sentClaim());
  await page.goto("/claims/clm-1");

  await page.getByTestId("claim-next-step").getByTestId("claim-act-decision").click();
  const panel = page.getByTestId("claim-act-panel");
  await expect(panel).toBeVisible();
  await expect(panel.getByRole("heading", { name: EN.m10ActDecision })).toBeVisible();

  const fields = await anchoredAttributes(
    panel.locator("[data-testid^='claim-field-']"),
    "data-testid",
  );
  expect(fields).toEqual([
    "claim-field-decision",
    "claim-field-decidedOn",
    "claim-field-approvedAmount",
    "claim-field-moneyRoute",
    "claim-field-companyReason",
    // ONE field, three parts (decision 229, picture 4): the native control, which takes no room,
    // the product's own button and the chosen file's name. Still the company's paper and nothing
    // else — the list is exact so a sixth FIELD cannot arrive unnoticed.
    "claim-field-file",
    "claim-field-file-choose",
    "claim-field-file-name",
  ]);

  // A REFUSAL has no amount: the box goes, rather than taking a zero nobody approved.
  await panel.getByTestId("claim-field-decision").selectOption("REFUSED");
  await expectAbsentWithin(panel, (p) => p.getByTestId("claim-field-approvedAmount"));
});
