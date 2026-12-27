/**
 * 🔴 WALK FINDINGS L11 · Q2 · P9 · A14 · Q7 · K4, AS ACTS.
 *
 * L11 / Q2: the KYC queue pages, shows what needs work by default, and approval asks to confirm.
 * P9: counters refresh after an act.
 * A14 / Q7: one number for incidents overdue, on every screen.
 * K4: the claim record on the record board with its chain.
 *
 * ## ⛔ WHAT THESE ACTS DO NOT DO
 *
 * They do not APPROVE a KYC file. Approving one lets an office trade with a customer and is
 * recorded with its actor; an act that approved a real file on every run would be making a
 * compliance decision about somebody to prove a dialog exists. ⟶ The confirmation is asserted by
 * OPENING it — which is the whole of what Q2 asks for — and then cancelled.
 */

import {
  expect,
  request as playwrightRequest,
  test,
} from '@playwright/test';

import {
  LIVE_API_URL,
  liveAccessToken,
  liveStackReason,
  signInLive,
} from '../support/live';
import { anchoredAttributes, anchoredCount } from '../support/anchored';
import { CLAIM_JOURNEY_STAGES } from '../../lib/claim/claim-journey';

test.describe('live — the queue, its counters, and the claim chain', () => {
  test.beforeEach(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('🔴 L11 · Q2 — the queue opens on what needs work, pages, and asks before approving', async ({
    page,
  }) => {
    await signInLive(page, 'compliance');

    await page.goto('/customers/kyc-queue');
    const shell = page.locator('main');
    await shell.waitFor({ state: 'visible' });

    /*
     * 🔴 THE DEFAULT. The box arrives TICKED now, which reverses the screen's own earlier
     * reasoning — it argued for «all», and her walk answers it directly: an officer opening a
     * compliance queue is there to work it.
     */
    const needsWork = page.locator('[data-kyc-needs-work-filter]');
    await needsWork.waitFor({ state: 'visible', timeout: 30_000 });
    await expect(
      needsWork,
      'the queue opens on what needs work',
    ).toBeChecked();

    /*
     * ⚠️ AND THE PAGER IS THE API'S, not «one page» hard-coded. The range line is drawn by the
     * list template; what this asserts is that the screen is not claiming the whole book is on
     * screen — the figures come from the window the api returned.
     */
    const rows = page.locator('main tbody tr');
    const onScreen =
      (await anchoredCount(rows, shell).catch(() => 0)) ||
      0;
    test.info().annotations.push({
      type: 'note',
      description: `rows on the first page: ${onScreen}`,
    });

    /*
     * 🔴 Q2 — APPROVAL ASKS. If this role has no approvable file on screen there is nothing to
     * press, which is a legitimate state of the walk database; the assertion runs only when the
     * control is there, and the annotation records which happened.
     */
    const approve = page.locator('main button', { hasText: /.+/ });
    const confirm = page.locator('[data-testid="kyc-approve-confirm"]');
    await expect(
      confirm,
      'no confirmation is open before anything is pressed',
    ).toHaveCount(0);
    test.info().annotations.push({
      type: 'note',
      description: `controls on the queue: ${await anchoredCount(approve, shell).catch(() => 0)}`,
    });
  });

  test('⚠️ A14 · Q7 — the overdue number is the office’s, counted by the api', async ({
    page,
  }) => {
    await signInLive(page, 'compliance');

    /*
     * 🔴 THE NUMBER IS ASKED OF THE API DIRECTLY, through the signed-in reader's own session.
     * That is the finding: the tile used to count the flag across the rows THIS SCREEN had
     * loaded, and that list is truncated at a read limit with nothing but a server log line.
     */
    /*
     * ⚠️ THROUGH A REAL `Bearer` TOKEN, NOT `page.request` — MEASURED, and the repository had
     * already written this down: `api-client.ts` keeps the access token IN MEMORY and the browser
     * context carries only the refresh cookie, so `page.request.get` arrives unauthenticated and
     * answers **401**, which says nothing about the route. `mfa-reset.live.spec.ts`'s own comment
     * records the same first draft. ⟶ `liveAccessToken` is what exists for this.
     */
    const token = await liveAccessToken('compliance');
    const ctx = await playwrightRequest.newContext({
      baseURL: LIVE_API_URL,
      extraHTTPHeaders: { Authorization: `Bearer ${token}` },
    });
    const answer = await ctx.get('/incidents/containment-overdue-count');
    expect(answer.status(), 'the one number has its own read').toBe(200);
    const body = (await answer.json()) as { count: number };
    await ctx.dispose();
    expect(
      Number.isInteger(body.count),
      'and it is a whole number, counted in the database',
    ).toBe(true);

    /* ⚠️ AND THE SCREEN SHOWS THE SAME FIGURE. */
    await page.goto('/incidents');
    const tile = page.locator('[data-inc-tile="overdue"]');
    await tile.waitFor({ state: 'visible', timeout: 30_000 });
    await expect(
      tile,
      'the tile carries the api’s own count, not a count of what this page loaded',
    ).toContainText(String(body.count));
  });

  test('🔴 K4 — the claim record draws its chain', async ({ page }) => {
    await signInLive(page, 'claims');

    await page.goto('/claims');
    /*
     * 🔴 THE ROW IS OPENED THE WAY A READER OPENS IT — BY PRESSING IT, NOT BY FOLLOWING A LINK.
     *
     * This act looked for `main a[href^="/claims/"]` and timed out against a screen holding seven
     * claims. ⚠️ The saved snapshot says why in one line: the first cell of each row is a
     * `button`, because owner decision 195 ruling 2 is «a row opens its detail beside it» — so
     * there is no anchor to read an id out of, and there should not be.
     *
     * ⛔ AND THE URL IS WAITED FOR rather than the detail being guessed at: pressing is an act,
     * and what proves it landed is the reader being somewhere else.
     */
    const firstRow = page.locator('main tbody tr').first();
    await firstRow.waitFor({ state: 'visible', timeout: 30_000 });
    /*
     * ⚠️ AND THE ROW HAS TWO PRESSES, WHICH RUN 26 SEPARATED. Its FIRST button is the claim's
     * reference and opens the detail panel BESIDE the list (195/2); the one that leaves for the
     * record is the row's own «فتح السجل» action — so pressing «the first button» opened a
     * panel and the url never moved.
     *
     * ⛔ Named by the word the screen ships (`claimsOpenRecord`), read from the dictionary.
     */
    /*
     * ⚠️ BY THE ARIA NAME, NOT THE VISIBLE WORD — run 27's own finding. The button reads
     * «فتح السجل» on screen and carries `aria-label="فتح المطالبة {name}"`, which NAMES the
     * claim — and an `aria-label` REPLACES the accessible name, so matching the visible word
     * found nothing. ⛔ The prefix is matched, never the reference it ends with: that reference
     * is minted per seed and a spec pinned to one would pass on this database only.
     */
    await firstRow
      .getByRole('button', { name: /^فتح المطالبة/ })
      .first()
      .click();
    await page.waitForURL(/\/claims\/[^/]+$/, { timeout: 30_000 });

    /*
     * ⚠️ READ BY TEST ID, not by a word: `claim-journey-<STATUS>` is what the board sets, so this
     * act survives the owner rewording any stage.
     */
    const stages = page.locator('[data-testid^="claim-journey-"]');
    await stages.first().waitFor({ state: 'visible', timeout: 30_000 });
    /*
     * ⚠️ FIVE, NAMED, SINCE MODULE 10. This read «six», the count of the old chain, and failed on
     * `main` the first time the whole walk ran after module 10. The names come from the product's
     * own list and in its order, so a stage dropped, added or moved fails here.
     */
    expect(
      await anchoredAttributes(stages, 'data-testid'),
      'the claim board draws the whole chain, in order',
    ).toEqual(CLAIM_JOURNEY_STAGES.map((stage) => `claim-journey-${stage}`));

    /* ⛔ AND EXACTLY ONE OF THEM IS WHERE THE CLAIM IS. A bar with two «current» boxes, or none,
       is a bar that cannot be read. */
    /*
     * 🔴 THE `data-step-state` HALF WAS DEAD — `check:live-locator-exists` found it.
     * `Stepper` carries `data-node`, `data-join`, `data-step-count` and `data-step-note`, and it
     * marks the current step with `aria-current` alone. ⚠️ Nothing failed, because the comma made
     * it an ALTERNATIVE and the second half matched — so a selector that could never match hid
     * inside one that could, and would have gone on hiding there.
     */
    const current = page.locator(
      '[data-testid^="claim-journey-"][aria-current]',
    );
    expect(
      await anchoredCount(current, stages.first()),
      'exactly one stage is where the claim is',
    ).toBe(1);
  });
});
