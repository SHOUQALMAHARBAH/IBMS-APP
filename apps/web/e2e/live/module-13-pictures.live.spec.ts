import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { shellPiecesOutsideWindow } from '../support/anchored';
import {
  LIVE_ORG_SLUG_D,
  liveStackReason,
  settleLive,
  signInLive,
} from '../support/live';
import { openTab } from '../support/claims-live';
import { moves } from '../support/broker-relations-live';

/*
 * MODULE 13 — EVERY NEW OR CHANGED SCREEN AT 1440 AND AT 390 (owner decision 226, items 4 and 6).
 *
 * Two things, and only the first is a gate:
 *
 *   1. at each width the screen is drawn and NOTHING RUNS OFF ITS SIDE. Asserted on every run.
 *   2. the picture itself, written to `docs/screens/module-13/` ONLY when `MODULE_13_PICTURES=1`.
 *      An ordinary run of the live suite must not rewrite files that are in the repository.
 *
 * ⛔ Demo data only, the real api, no request intercepted. JPEG, so each file stays under 300 KB.
 */

const OUT = path.resolve(__dirname, '../../../../docs/screens/module-13');
const WIDTHS = [
  { name: '1440', width: 1440, height: 900 },
  { name: '390', width: 390, height: 844 },
] as const;

async function shoot(
  page: Page,
  name: string,
  width: string,
  fullPage = true,
): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(
    overflow,
    `«${name}» at ${width} is wider than its window`,
  ).toBeLessThanOrEqual(1);
  expect(
    await shellPiecesOutsideWindow(page),
    `«${name}» at ${width}: a piece of the shell is outside the window`,
  ).toEqual([]);
  if (process.env.MODULE_13_PICTURES === '1') {
    await page.screenshot({
      path: path.join(OUT, `${name}-${width}.jpg`),
      type: 'jpeg',
      quality: 62,
      fullPage,
    });
  }
}

/** A side panel slides in: wait until it has stopped inside the window before a picture. */
async function panelSettled(page: Page, testId: string): Promise<void> {
  const panel = page.getByTestId(testId);
  await expect(panel).toBeVisible();
  await expect
    .poll(async () => (await panel.boundingBox())?.x ?? -1)
    .toBeGreaterThanOrEqual(0);
}

for (const size of WIDTHS) {
  test.describe(`live — module 13 screens at ${size.name}`, () => {
    test.use({ viewport: { width: size.width, height: size.height } });

    test.beforeAll(async () => {
      const reason = await liveStackReason();
      test.skip(reason !== null, `live stack not available: ${reason}`);
    });

    test('the manager: the four tabs of customers moving between brokers, the arrival form, and one customer’s two sides', async ({
      page,
    }) => {
      const all = await moves('manager');
      expect(all.arrivals.length, 'the demo holds no arrival').toBeGreaterThan(
        0,
      );

      await signInLive(page, 'manager');
      await page.goto('/broker-moves');
      await settleLive(page);
      await expect(page.getByTestId('broker-arrivals')).toBeVisible();
      await shoot(page, '01-arrivals', size.name);

      await openTab(page, 'held');
      await expect(page.getByTestId('broker-held-policies')).toBeVisible();
      await shoot(page, '02-held-policies', size.name);

      await openTab(page, 'departures');
      await expect(page.getByTestId('broker-departures')).toBeVisible();
      await shoot(page, '03-departures', size.name);

      await openTab(page, 'appointments');
      await expect(page.getByTestId('broker-appointments')).toBeVisible();
      await shoot(page, '04-appointment-letters', size.name);

      await openTab(page, 'arrivals');
      await page.getByTestId('broker-moves-new').click();
      await panelSettled(page, 'broker-moves-panel');
      await shoot(page, '05-arrival-form', size.name, false);
      await page.keyboard.press('Escape');

      let both: string | undefined;
      for (const held of all.heldPolicies) {
        const own = await moves('manager', held.customer.id);
        if (own.ownPoliciesInForce.length > 0) {
          both = held.customer.id;
          break;
        }
      }
      test.skip(
        both === undefined,
        'the demo holds no customer with both sides',
      );
      await page.goto(`/customers/${both}?pane=activity`);
      await settleLive(page);
      await expect(page.getByTestId('customer-broker-moves')).toBeVisible();
      await shoot(page, '06-customer-file-card', size.name);
      await page.goto(`/broker-moves?customerId=${both}`);
      await settleLive(page);
      await openTab(page, 'held');
      await expect(page.getByTestId('broker-two-sides')).toBeVisible();
      await shoot(page, '07-one-customer-two-sides', size.name);
    });

    test('the manager: co-brokerage — the agreements missing a condition, the complete ones, and the form', async ({
      page,
    }) => {
      await signInLive(page, 'manager');
      await page.goto('/co-brokerage');
      await settleLive(page);
      await expect(page.getByTestId('co-brokerage-list')).toBeVisible();
      await shoot(page, '08-co-brokerage-missing', size.name);
      await openTab(page, 'complete');
      await expect(page.getByTestId('co-brokerage-list')).toBeVisible();
      await shoot(page, '09-co-brokerage-complete', size.name);
      await page.getByTestId('co-brokerage-new').click();
      await panelSettled(page, 'co-brokerage-panel');
      await shoot(page, '10-co-brokerage-form', size.name, false);
    });

    test('the compliance officer: the wind-down screen while the licence is not stopped; the claims officer: refused by name', async ({
      page,
    }) => {
      await signInLive(page, 'compliance');
      await page.goto('/license-wind-down');
      await settleLive(page);
      await expect(page.getByTestId('wind-down-standing')).toBeVisible();
      await shoot(page, '11-wind-down-not-stopped', size.name);

      await signInLive(page, 'claims');
      await page.goto('/broker-moves');
      await settleLive(page);
      await expect(page.locator('main [role="alert"]').first()).toBeVisible();
      await shoot(page, '12-refused-with-its-reason', size.name);
    });

    test('the fourth demo office, whose licence is suspended: its three contracts, and the form that arranges one', async ({
      page,
    }) => {
      // Real rows now — module 13 drew this list from made-up ones, and said so.
      await signInLive(page, 'manager', { orgSlug: LIVE_ORG_SLUG_D });
      await page.goto('/license-wind-down');
      await settleLive(page);
      await expect(page.getByTestId('wind-down-list')).toBeVisible();
      await shoot(page, '13-wind-down-suspended', size.name);

      await page.locator('[data-testid^="wind-down-arrange-"]').first().click();
      await panelSettled(page, 'wind-down-panel');
      await shoot(page, '15-wind-down-arrange-form', size.name, false);
    });
  });
}
