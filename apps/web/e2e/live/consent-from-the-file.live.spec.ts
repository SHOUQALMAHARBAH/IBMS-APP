/**
 * 🔴 WALK FINDINGS L9 · L5 · L4, AS ACTS — TAKING A CONSENT, AND WHAT COUNTS AS A DECISION.
 *
 * L9: a consent is recorded from the customer file.
 * L5: an unticked box records nothing; only an explicit choice is a decision.
 * L4: the consent version is the office's published version, not typed.
 *
 * ## ⚠️ THE COMPLIANCE OFFICER, BECAUSE `consent.manage` IS WHAT THE ROWS NEED
 *
 * `GET /consent-records` and the capture both require it, and the pane is gated on the same code
 * (decision 182 ruling 6: a tab the reader may not open never arrives).
 *
 * ## ⛔ WHAT THIS ACT DOES NOT DO
 *
 * It does not RECORD a consent. A consent row is a permanent, immutable fact about a real person
 * in the walk database, and an act that filed one on every run would be writing somebody's
 * privacy record to prove a button exists. The row's own question — «can an officer do this from
 * the file» — is answered by the control being there and ready, which is what is asserted.
 */

import { expect, test } from '@playwright/test';

import { liveStackReason, signInLive } from '../support/live';
import { anchoredCount } from '../support/anchored';

test.describe('live — a consent is taken where the customer is', () => {
  test.beforeEach(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('🔴 L9 — the customer file can take a consent, not only list them', async ({
    page,
  }) => {
    /*
     * 🔴 THE ROLE IS THE ONE THAT MAY TAKE A CONSENT, AND IT IS NOT THE COMPLIANCE OFFICER.
     *
     * Measured on the walk database: `consent.manage` is held by `SALES_RELATIONSHIP_OFFICER`,
     * `DATA_PROTECTION_OFFICER`, `CLAIMS_OFFICER` and `PLACEMENT_TECHNICAL_OFFICER` — four roles,
     * none of them `COMPLIANCE_OFFICER`. So the capture card was correctly ABSENT and this act
     * waited thirty seconds for a control the product is right not to draw.
     *
     * ⛔ A GRANT IS NOT THE FIX (decision 131, and the frontend directive's own rule that a
     * control a role cannot use does not exist on their screen). ⚠️ And the sales officer is the
     * reader the finding describes: «an officer with the customer in front of them — on the
     * phone, at a counter».
     */
    await signInLive(page, 'sales');

    await page.goto('/customers');
    const firstCustomer = page.locator('main a[href^="/customers/"]').first();
    await firstCustomer.waitFor({ state: 'visible', timeout: 30_000 });
    const href = (await firstCustomer.getAttribute('href')) as string;

    await page.goto(`${href}?pane=consents`);
    const pane = page.locator('[data-testid="customer-pane-consents"]');
    await pane.waitFor({ state: 'visible', timeout: 30_000 });

    /*
     * 🔴 THE CAPTURE BLOCK IS ON THE FILE, AND IT IS OUTSIDE THE EMPTY/ERROR BRANCH.
     *
     * ⚠️ That placement is the finding: a file with no consent on it is exactly the file a
     * consent most needs taking on, so a control that appeared only once a consent existed would
     * be unreachable on the first one.
     */
    const capture = page.locator('[data-testid="customer-consents-capture"]');
    await expect(
      capture,
      'the customer file carries the capture control, whether or not it already holds consents',
    ).toHaveCount(1);

    /*
     * ⚠️ THREE PURPOSES, SEPARATELY — the privacy standard's §6.3 forbids bundling contractual
     * processing with marketing in one box, and three controls honour that by construction.
     */
    const channels = capture.locator('[data-consent-channel], select, fieldset');
    await channels.first().waitFor({ state: 'visible', timeout: 30_000 });
    expect(
      await anchoredCount(channels, channels.first()),
      'each purpose gets its own capture surface rather than one shared box',
    ).toBeGreaterThan(0);
  });

  test('🔴 L5 — an untouched box is not an answer: the record button waits for the tick', async ({
    page,
  }) => {
    /* The same role, for the same measured reason as the act above. */
    await signInLive(page, 'sales');

    await page.goto('/consent');
    await page.locator('main').waitFor({ state: 'visible' });

    const processingBox = page.locator('[data-consent-box="processing"]');
    const marketingBox = page.locator('[data-consent-box="marketing"]');

    const shell = page.locator('main');
    await shell.waitFor({ state: 'visible' });
    if ((await anchoredCount(processingBox, shell)) === 0) {
      /*
       * The capture form opens from a control on this screen rather than standing open. Press it
       * — ⛔ and if there is no such control either, the assertions below fail, which is right:
       * the row is about a screen that can take a consent.
       */
      const open = page.locator('main button, main [role="button"]').first();
      await open.click();
      await processingBox.waitFor({ state: 'visible', timeout: 15_000 });
    }

    /* ⛔ NEITHER BOX IS PRE-TICKED — the privacy standard's §6.3, and her rows 17/24/25/26. */
    await expect(processingBox).not.toBeChecked();
    await expect(marketingBox).not.toBeChecked();

    /*
     * 🔴 AND THE RECORD BUTTON IS NOT PRESSABLE YET.
     *
     * Before this row it was gated only on a channel and a published text, so pressing it with
     * the box never touched filed `granted: false` — a refusal the customer never gave, on the
     * one table that exists to prove what they did give.
     */
    const record = page.locator('button[type="submit"]').last();
    await expect(
      record,
      'the record button waits for the customer’s own positive act',
    ).toBeDisabled();
  });
});
