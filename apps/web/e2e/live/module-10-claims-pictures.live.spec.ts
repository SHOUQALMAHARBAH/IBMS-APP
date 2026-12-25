import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { liveStackReason, settleLive, signInLive } from '../support/live';
import { apiAs, openTab } from '../support/claims-live';

/*
 * MODULE 10 — EVERY NEW OR CHANGED SCREEN AT 1440 AND AT 390 (owner decision 226, items 4 and 6).
 *
 * Two things, and only the first is a gate:
 *
 *   1. at each width the screen is drawn and NOTHING RUNS OFF ITS SIDE — the document is no wider
 *      than the window. That is asserted on every run.
 *   2. the picture itself, written to `docs/screens/module-10/` ONLY when `MODULE_10_PICTURES=1`.
 *      An ordinary run of the live suite must not rewrite files that are in the repository.
 *
 * ⛔ Demo data only, the real api, no request intercepted. JPEG, so each file stays under 300 KB.
 */

const OUT = path.resolve(__dirname, '../../../../docs/screens/module-10');
const WIDTHS = [
  { name: '1440', width: 1440, height: 900 },
  { name: '390', width: 390, height: 844 },
] as const;

interface Row {
  id: string;
  status: string;
  customerId?: string;
}

async function demoClaims(): Promise<Row[]> {
  const api = await apiAs('claims');
  try {
    const res = await api.get('/claims');
    expect(res.ok(), `GET /claims answered ${res.status()}`).toBe(true);
    return ((await res.json()) as { items: Row[] }).items;
  } finally {
    await api.dispose();
  }
}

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
  if (process.env.MODULE_10_PICTURES === '1') {
    await page.screenshot({
      path: path.join(OUT, `${name}-${width}.jpg`),
      type: 'jpeg',
      quality: 62,
      fullPage,
    });
  }
}

for (const size of WIDTHS) {
  test.describe(`live — module 10 screens at ${size.name}`, () => {
    test.use({ viewport: { width: size.width, height: size.height } });

    test.beforeAll(async () => {
      const reason = await liveStackReason();
      test.skip(reason !== null, `live stack not available: ${reason}`);
    });

    test('the claims employee: his day home, the list, the record and its three tabs, the decision panel', async ({
      page,
    }) => {
      const rows = await demoClaims();
      expect(rows.length, 'the demo holds no claim').toBeGreaterThan(0);
      const rich =
        rows.find((r) => r.status === 'CUSTOMER_TOLD') ??
        rows.find((r) => r.status === 'COMPANY_DECIDED') ??
        rows[0];
      const sent = rows.find((r) => r.status === 'SENT_TO_COMPANY');

      await signInLive(page, 'claims');
      await page.goto('/');
      await settleLive(page);
      await shoot(page, '01-day-home', size.name);

      await page.goto('/claims');
      await settleLive(page);
      await expect(page.locator('[data-pipeline-row]').first()).toBeVisible();
      await shoot(page, '02-claims-list', size.name);

      await page.goto(`/claims/${rich.id}`);
      await settleLive(page);
      await expect(page.getByTestId('claim-tab-follow')).toBeVisible();
      // Every demo claim has a responsible employee, and the record NAMES them.
      const responsible = page.getByTestId('claim-responsible');
      await expect(responsible).toBeVisible();
      await expect(responsible).not.toContainText('غير متوفّر');
      await expect(page.getByTestId('claim-no-responsible')).toHaveCount(0);
      await shoot(page, '03-record-follow', size.name);
      await openTab(page, 'papers');
      await expect(page.getByTestId('claim-tab-papers')).toBeVisible();
      await shoot(page, '04-record-papers', size.name);
      await openTab(page, 'history');
      await expect(page.getByTestId('claim-tab-history')).toBeVisible();
      await shoot(page, '05-record-history', size.name);

      test.skip(
        sent === undefined,
        'the demo holds no claim still with its company',
      );
      await page.goto(`/claims/${sent!.id}`);
      await settleLive(page);
      await page.getByTestId('claim-act-decision').first().click();
      const panel = page.getByTestId('claim-act-panel');
      await expect(panel).toBeVisible();
      // The panel SLIDES in. A picture taken while it moves shows half a form off the screen's
      // edge, which is not a state any reader meets: wait until it has stopped inside the window.
      await expect
        .poll(async () => (await panel.boundingBox())?.x ?? -1)
        .toBeGreaterThanOrEqual(0);
      // The window only: a fixed panel has no place in a picture of the whole scrolled page.
      await shoot(page, '06-record-decision-panel', size.name, false);
    });

    test('the manager: the claims settings and a customer’s claims on his file', async ({
      page,
    }) => {
      const rows = await demoClaims();
      await signInLive(page, 'manager');
      await page.goto('/settings/claims');
      await settleLive(page);
      await expect(page.getByTestId('claim-settings-papers')).toBeVisible();
      await shoot(page, '07-settings-required-papers', size.name);
      await page.locator('[role="tab"][data-tab="stale"]').click();
      await expect(page.getByTestId('claim-stale-now')).toBeVisible();
      await shoot(page, '08-settings-stale-limit', size.name);
      await page.locator('[role="tab"][data-tab="handover"]').click();
      await settleLive(page);
      await shoot(page, '09-settings-hand-over', size.name);

      const withCustomer = rows.find((r) => r.customerId !== undefined);
      test.skip(withCustomer === undefined, 'the list carries no customer id');
      await page.goto(`/customers/${withCustomer!.customerId}?pane=claims`);
      await settleLive(page);
      await expect(
        page.locator('[data-customer-claim-state]').first(),
      ).toBeVisible();
      await shoot(page, '10-customer-claims', size.name);
    });

    test('an employee holding no claim code: the refusal and its reason', async ({
      page,
    }) => {
      await signInLive(page, 'finance');
      await page.goto('/claims');
      await settleLive(page);
      await expect(page.locator('main [role="alert"]')).toContainText(
        'ليست لديك صلاحية عرض المطالبات',
      );
      await shoot(page, '11-refused', size.name);
    });
  });
}
