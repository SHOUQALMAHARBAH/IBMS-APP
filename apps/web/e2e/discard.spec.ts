import { expect, test, type Page } from "@playwright/test";
import { permissionsForRoles } from "./fixtures/role-permissions";
import { expectAbsentWithin, expectNone } from "./support/anchored";
import { claimFile, lightClaim, sentClaim } from "./fixtures/claim-file";
import type { Claim } from "../lib/claim/claim-api";

/**
 * THE DISCARD CONTROL — withdrawing a record raised in error, on a screen.
 *
 * ## Why the claim detail page
 *
 * `DiscardControl` is ONE component, wired into four sections (policy, claim, endorsement,
 * recommendation). What differs between them is a boolean the section computes from its own commitment rule,
 * and each of those four rules is proven server-side in `apps/api/test/discard.e2e-spec.ts`. What is worth
 * proving in a browser is the part the API cannot: that the reason field gates the button, that a withdrawn
 * record still SHOWS — with its reason — rather than vanishing, that the forward action disappears, and that
 * a caller without the code sees no control at all.
 *
 * `/claims/[id]` fetches exactly one endpoint, so it proves the component at a fraction of the mocking.
 * Testing it through `/opportunities/[id]` would have meant standing up eleven fixtures to reach the same
 * four assertions.
 *
 * ## MODULE 10 («قرارات ٩ تشرين الأول» رقم ٤٣)
 *
 * The record is `ClaimFollowRecord` now and reads `GET /claims/:id/file`, so the mock answers that route
 * with the FILE and the discard POST with the CLAIM — which is the split the product has. The four
 * purposes are unchanged; what moved is the vocabulary: the withdrawable state is `REPORTED` (was
 * `NOTIFIED`), the forward move from it is «record sending to the company» (was «register»), and the
 * point of no return is `SENT_TO_COMPANY` (was `REGISTERED`).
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

const REASON = "Notified against the wrong policy — the client has two.";

/**
 * MODULE 10 — the served claim is the shared LIGHT-FORM fixture, typed against the wire. It is
 * `REPORTED` by default, which is the one state a claim may still be withdrawn from: once it has
 * been sent to the company it has taken effect.
 */
function claimFixture(over: Partial<Claim> = {}): Claim {
  return lightClaim({ claimNumber: null, insurerClaimReference: null, ...over });
}

async function mockClaimPage(
  page: Page,
  opts: {
    roles?: string[];
    /** Overrides on the served claim — `status`, or an already-set `discard`. */
    claim?: Partial<Claim>;
    onDiscard?: (body: { reason: string }) => void;
  } = {},
) {
  const roles = opts.roles ?? ["CLAIMS_OFFICER"];
  await page.route("**/auth/refresh", (route) =>
    route.fulfill({ status: 200, json: { accessToken: "fake-access-token" } }),
  );
  await page.route("**/auth/me", (route) =>
    route.fulfill({
      status: 200,
      json: { ...ME_BASE, roles, permissions: permissionsForRoles(roles) },
    }),
  );

  // Mutable, so a successful discard is visible on the reload the control triggers — the screen has to show
  // the withdrawal it just made, which is the whole point of the record staying.
  let claim = claimFixture(opts.claim);

  // Host-qualified: a bare glob also matches the page document and would answer the navigation with JSON.
  await page.route("http://localhost:4000/claims/**", (route) => {
    const url = route.request().url();
    if (route.request().method() === "POST" && /\/discard(\?|$)/.test(url)) {
      const body = route.request().postDataJSON() as { reason: string };
      opts.onDiscard?.(body);
      claim = claimFixture({
        ...opts.claim,
        discard: {
          at: "2026-09-25T09:30:00.000Z",
          byUserId: "user-1",
          reason: body.reason,
        },
      });
      return route.fulfill({ status: 201, json: claim });
    }
    // Every read on this page is the claim's FILE.
    return route.fulfill({ status: 200, json: claimFile(claim) });
  });
}

test.describe("discarding a record raised in error", () => {
  test("the reason gates the button, and the withdrawal reaches the API", async ({
    page,
  }) => {
    const posted: { reason: string }[] = [];
    await mockClaimPage(page, { onDiscard: (b) => posted.push(b) });
    await page.goto("/claims/clm-1");

    const open = page.getByTestId("discard-open-clm-1");
    await expect(open).toBeVisible();
    await open.click();

    const confirm = page.getByTestId("discard-confirm-clm-1");
    // Empty is refused by the control itself — the server refuses it too, but a round trip to learn that a
    // mandatory field is mandatory is a worse screen.
    await expect(confirm).toBeDisabled();
    // Still refused at nine characters: the floor is ten, and "too short" has to mean the same thing here as
    // it does in the service and in the CHECK constraint under it.
    await page.getByTestId("discard-reason-clm-1").fill("too short");
    await expect(confirm).toBeDisabled();

    await page.getByTestId("discard-reason-clm-1").fill(REASON);
    await expect(confirm).toBeEnabled();
    await confirm.click();

    // The record comes back showing its own withdrawal, reason included.
    await expect(page.getByTestId("discarded-notice")).toBeVisible();
    await expect(page.getByText(REASON)).toBeVisible();
    expect(posted).toEqual([{ reason: REASON }]);
  });

  test("a withdrawn claim still shows — with its reason — and offers no way forward", async ({
    page,
  }) => {
    await mockClaimPage(page, {
      claim: {
        discard: {
          at: "2026-09-20T08:00:00.000Z",
          byUserId: "user-1",
          reason: REASON,
        },
      },
    });
    await page.goto("/claims/clm-1");

    // Present, not hidden: a withdrawn record that vanished would read as a deletion, and somebody looking
    // for it later would find nothing where the mistake was.
    const notice = page.getByTestId("discarded-notice");
    await expect(notice).toBeVisible();
    await expect(page.getByText(REASON)).toBeVisible();

    /*
     * «Record sending to the company» is the only forward move from REPORTED, and the API refuses it on a
     * withdrawn claim (`WorkflowTransitionService` refuses any transition of a discarded record). An enabled
     * button that 422s teaches the user the screen is broken rather than that the record is closed.
     *
     * ⚠️ WRITTEN AS «no ENABLED send control», so it holds whether the screen removes the button or keeps it
     * disabled with its reason — both are a screen that offers no way forward. Scoped to the next-step
     * block, which is asserted on screen first.
     */
    const next = page.getByTestId("claim-next-step");
    await expectAbsentWithin(next, (n) =>
      n.locator('[data-testid="claim-act-send"]:enabled'),
    );
    // And the control does not offer a second withdrawal — a discard is terminal.
    await expectNone(page.getByTestId("discard-open-clm-1"), notice);
  });

  test("a claim past its point of no return offers no withdrawal", async ({
    page,
  }) => {
    // SENT TO THE COMPANY: the claim has taken effect outside the office, so it is closed with a reason,
    // never withdrawn as though it had not happened.
    await mockClaimPage(page, {
      claim: sentClaim({ claimNumber: "CLM-2026-0007" }),
    });
    await page.goto("/claims/clm-1");

    // Anchored on something that proves the record rendered — otherwise this absence is satisfied by a
    // screen that never loaded. The company block states the claim was sent, which is also WHY there is
    // no withdrawal.
    const anchor = page.getByTestId("claim-company");
    await expectNone(page.getByTestId("discard-open-clm-1"), anchor);
    // ⚠️ NON-VACUITY: the same reader DOES get the control on a claim not yet sent — the first test in
    // this file — so this absence is about the state and not about the role.
  });

  test("without claim.discard there is no control, on a screen that otherwise works", async ({
    page,
  }) => {
    // A Manager holds `claim.read` and NOT `claim.discard` — measured against the seeded grid, which is what
    // decides this rather than the test. (Sales does hold it: `claim.discard` went to Sales and Claims, on
    // the rule that whoever can notify a claim can withdraw one.)
    await mockClaimPage(page, { roles: ["BRANCH_DEPARTMENT_MANAGER"] });
    await page.goto("/claims/clm-1");

    // The record rendered, on its first state — the one a holder of the code may withdraw from.
    const anchor = page.getByTestId("claim-next-step");
    await expect(anchor).toHaveAttribute("data-claim-next", "SEND_TO_COMPANY");
    await expectNone(page.getByTestId("discard-open-clm-1"), anchor);
  });
});
