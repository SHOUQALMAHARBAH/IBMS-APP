/**
 * 🔴 WALK FINDING M19, AS AN ACT — THE HALF OF THE CUSTOMER FILE THAT COMES AFTER THE SALE.
 *
 * Her sentence: the customer file gains policies, claims, invoices and complaints panes, and the
 * journey continues to policy, claim and renewal.
 *
 * ## ⛔ WHY THIS IS A LIVE ACT AND NOT A FIXTURE
 *
 * Decision 206: every capture and act e2e runs against the REAL api on a from-empty + seed +
 * top-up database, signed in as the role the row names. ⚠️ And for THIS row a fixture would prove
 * nothing in particular — the whole finding is that four counted tabs did not exist and that
 * three of their destinations ignored `?customerId=`. A routed fixture would answer both
 * questions with a payload this repository wrote.
 *
 * ## ⚠️ THE MANAGER, BECAUSE THE TABS ARE PER-CODE
 *
 * Each tab is gated on the code its own list screen enforces, so no single role necessarily sees
 * all four — which is decision 182 ruling 6 working as intended rather than a gap. The manager is
 * the role whose file view is widest; the assertions below are written against what the strip
 * actually offers rather than against a list of four names, so a role losing a code fails on the
 * PANE it can still open instead of on a tab nobody promised.
 */

import { expect, test } from '@playwright/test';

import { liveStackReason, settleLive, signInLive } from '../support/live';
import { anchoredCount } from '../support/anchored';

test.describe('live — the customer file carries what happened after the sale', () => {
  test.beforeEach(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('🔴 the four panes exist, and each shows records or says it has none', async ({
    page,
  }) => {
    await signInLive(page, 'manager');

    /* Any customer in the book. ⚠️ The FIRST row, because the seed's order is its own and this
       act is about the file's shape rather than about one customer. */
    await page.goto('/customers');
    const firstCustomer = page
      .locator('main a[href^="/customers/"]')
      .first();
    await firstCustomer.waitFor({ state: 'visible', timeout: 30_000 });
    const href = await firstCustomer.getAttribute('href');
    expect(href, 'the customer list offers at least one file to open').toBeTruthy();

    await page.goto(href as string);
    await page.locator('main').waitFor({ state: 'visible' });

    /*
     * 🔴 THE FOUR TABS, BY THE KEY THE STRIP RENDERS THEM UNDER.
     *
     * ⚠️ A tab the manager's codes do not admit is ABSENT rather than disabled, so each is
     * checked for presence and then opened — and the count of those that appeared must not be
     * zero, which is what stops this test passing on a strip that lost all four.
     */
    const panes = ['policies', 'claims', 'invoices', 'complaints'] as const;
    let opened = 0;

    for (const key of panes) {
      /* The pane is addressed by `?pane=`, which is the strip's own mechanism and is what an old
         link carries. ⛔ Not by clicking a name, which would tie this act to a word. */
      await page.goto(`${href as string}?pane=${key}`);
      /*
       * ⚠️ THE TAB STRIP IS THE ANCHOR, NOT THE PANE. `count()` does not auto-wait, so asking
       * for the pane's count straight after a navigation reads ZERO on a tree that has not
       * rendered — and this loop would then record «this role lacks the code» for all four and
       * pass on a screen that lost them. The strip is on screen whichever pane is open.
       */
      const strip = page.locator('main [role="tab"]').first();
      await strip.waitFor({ state: 'visible', timeout: 30_000 });
      const body = page.locator(`[data-testid="customer-pane-${key}"]`);

      if ((await anchoredCount(body, strip)) === 0) {
        /* This role does not hold that list's code — 182 ruling 6. Nothing to assert. */
        continue;
      }

      await body.waitFor({ state: 'visible', timeout: 30_000 });
      /*
       * 🔴 AND THE PANE'S OWN CONTAINER IS THERE WHILE IT IS STILL A SKELETON — sixth instance
       * of this class in this run, and the fifth that was the act's fault rather than the
       * product's.
       *
       * `PaneFrame` renders `<div data-testid="customer-pane-…">` around a `SkeletonList` while
       * `rows === null`, so waiting for it to be VISIBLE is satisfied before the list call has
       * answered. The act then read neither rows nor the empty state and reported «the invoices
       * pane shows rows when it is not reporting that it has none» about a pane that was still
       * loading. ⟶ `settleLive` is the wait that means something.
       */
      await settleLive(page);
      opened += 1;

      /*
       * ⚠️ FOUR STATES, AND THE ONE THING THAT MUST NEVER BE TRUE IS AN ERROR.
       *
       * A pane may legitimately be empty (this customer has no claims) or hold rows. It may not
       * report a failed read: that would mean the href the counted tab points at, or the list
       * call behind the pane, does not work for the role the row names.
       */
      await expect(
        page.locator(`[data-testid="customer-pane-${key}-error"]`),
        `the ${key} pane loaded without an error for the manager`,
      ).toHaveCount(0);

      const empty = page.locator(`[data-testid="customer-pane-${key}-empty"]`);
      const rows = body.locator('tbody tr');
      /* Anchored on the PANE, which is visible by now. */
      /* Anchored on the PANE, which is visible by now — same discipline. */
      const isEmpty = (await anchoredCount(empty, body)) > 0;
      if (!isEmpty) {
        expect(
          await anchoredCount(rows, body),
          `the ${key} pane shows rows when it is not reporting that it has none`,
        ).toBeGreaterThan(0);
      }
    }

    expect(
      opened,
      'at least one of the four new panes is open to the manager — zero would mean the strip lost them',
    ).toBeGreaterThan(0);
  });

  test('⚠️ the journey reaches the policy, and a stage is a real destination', async ({
    page,
  }) => {
    await signInLive(page, 'manager');

    await page.goto('/customers');
    const firstCustomer = page.locator('main a[href^="/customers/"]').first();
    await firstCustomer.waitFor({ state: 'visible', timeout: 30_000 });
    await page.goto((await firstCustomer.getAttribute('href')) as string);

    /*
     * 🔴 THE THREE NEW STAGES ARE DRAWN. `journey-<stage>` is the test id `useJourneySteps` sets,
     * so this reads the bar itself rather than a label.
     */
    for (const stage of ['policy', 'claim', 'renewal'] as const) {
      await expect(
        page.locator(`[data-testid="journey-${stage}"]`),
        `the journey draws the ${stage} stage`,
      ).toHaveCount(1);
    }

    /*
     * ⚠️ AND THE POLICY STAGE'S DESTINATION RESOLVES. `/renewal-cases` is asserted by name in the
     * api's own unit tests; what cannot be proved there is that pressing the stage reaches a
     * screen that renders — which is the whole of walk finding S3.
     */
    const policyStage = page.locator('[data-testid="journey-policy"]');
    const link = policyStage.locator('a');
    if ((await anchoredCount(link, policyStage)) > 0) {
      await link.first().click();
      await page.locator('main').waitFor({ state: 'visible' });
      expect(
        new URL(page.url()).pathname,
        'the policy stage opens the policies screen, not the page the reader was already on',
      ).toBe('/policies');
      /* ⚠️ AND IT CARRIES THE CUSTOMER, which is the half that was a dead link: a stage landing
         on every policy in the office answers a different question from the one pressed. */
      expect(
        new URL(page.url()).searchParams.get('customerId'),
        'the policy stage narrows the list to this customer',
      ).toBeTruthy();
    }
  });
});
