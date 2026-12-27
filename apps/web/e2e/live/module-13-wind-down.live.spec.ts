import { expect, request as playwrightRequest, test } from '@playwright/test';
import { openTab } from '../support/claims-live';
import {
  LIVE_API_URL,
  LIVE_ORG_SLUG_D,
  liveAccessToken,
  liveStackReason,
  settleLive,
  signInLive,
} from '../support/live';

/**
 * MODULE 15, «LEFT FROM MODULE 13» ITEM 8 — the list of contracts served after the licence
 * stops, read on the REAL api, in the demo office whose licence is suspended.
 *
 * Module 13 could not give this list a live act: no demo office had a stopped licence, and
 * stopping one of the three would have blocked every other act. The fourth office exists for it.
 *
 * ⚠️ The act READS and opens the form; it saves nothing, so a second run on the same database
 * meets the same three contracts.
 */
interface WindDown {
  stoppedAs: string;
  since: string | null;
  maxMonths: number | null;
  counts: { open: number; arranged: number };
  items: {
    policyId: string;
    endsBy: 'POLICY_END' | 'LEGAL_MAXIMUM';
    daysLeft: number;
    arrangement: { kind: string; insurerToldOn: string | null } | null;
    missing: {
      arrangement: boolean;
      customerConsent: boolean;
      insurerTold: boolean;
    };
  }[];
}

test.describe('live — module 13: contracts served after the licence stops', () => {
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('the suspended office lists its three contracts: one served to its own end, one only to the legal maximum, one already arranged — and the first two say what is still owed', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const token = await liveAccessToken('manager', LIVE_ORG_SLUG_D);
    const api = await playwrightRequest.newContext({
      baseURL: LIVE_API_URL,
      extraHTTPHeaders: { Authorization: `Bearer ${token}` },
    });
    let view: WindDown;
    try {
      const res = await api.get('/license-wind-down');
      expect(res.status()).toBe(200);
      view = (await res.json()) as WindDown;
    } finally {
      await api.dispose();
    }

    // What the api says, by name — the screen is then held to it.
    expect(view.stoppedAs).toBe('SUSPENDED');
    expect(view.since).not.toBeNull();
    expect(view.maxMonths).toBe(6);
    expect(view.items).toHaveLength(3);
    expect(view.counts).toEqual({ open: 2, arranged: 1 });
    const toItsEnd = view.items.find(
      (c) => c.endsBy === 'POLICY_END' && c.arrangement === null,
    );
    const toTheMaximum = view.items.find((c) => c.endsBy === 'LEGAL_MAXIMUM');
    const arranged = view.items.find((c) => c.arrangement !== null);
    expect(toItsEnd, 'no contract ends before the six months').toBeDefined();
    expect(toTheMaximum, 'no contract outlasts the six months').toBeDefined();
    expect(arranged, 'no contract is already arranged').toBeDefined();
    expect(toItsEnd!.missing.arrangement).toBe(true);
    expect(toTheMaximum!.missing.arrangement).toBe(true);
    expect(arranged!.arrangement!.kind).toBe('INSURER');
    expect(arranged!.missing).toEqual({
      arrangement: false,
      customerConsent: false,
      insurerTold: false,
    });
    // Served to the legal maximum means fewer days than the policy itself has left.
    expect(toTheMaximum!.daysLeft).toBeGreaterThan(toItsEnd!.daysLeft);
    expect(toTheMaximum!.daysLeft).toBeLessThan(200);

    await signInLive(page, 'manager', { orgSlug: LIVE_ORG_SLUG_D });
    await page.goto('/license-wind-down');
    await settleLive(page);
    const list = page.getByTestId('wind-down-list');
    await expect(list).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId('wind-down-standing')).toBeVisible();

    const rowOf = (id: string) => list.locator(`[data-wind-down="${id}"]`);
    await expect(
      rowOf(toItsEnd!.policyId).locator('[data-ends-by="POLICY_END"]'),
    ).toBeVisible();
    await expect(
      rowOf(toTheMaximum!.policyId).locator('[data-ends-by="LEGAL_MAXIMUM"]'),
    ).toBeVisible();
    // What is owed is said on the two that are not arranged. The screen opens on them: the list
    // is filtered and paged by the server (left from module 13, item 4), so the arranged
    // contract is on its own tab and NOT among these.
    await expect(
      rowOf(toItsEnd!.policyId).locator('[data-missing]'),
    ).toBeVisible();
    await expect(
      rowOf(toTheMaximum!.policyId).locator('[data-missing]'),
    ).toBeVisible();
    await expect(rowOf(arranged!.policyId)).toBeHidden();

    // The form opens from the row; nothing is saved by this act.
    await page.getByTestId(`wind-down-arrange-${toItsEnd!.policyId}`).click();
    await expect(page.getByTestId('wind-down-panel')).toBeVisible();
    await expect(page.getByTestId('wind-down-kind')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('wind-down-panel')).toBeHidden();

    // And the one that is arranged says who follows it, and owes nothing.
    await openTab(page, 'arranged');
    await expect(
      rowOf(arranged!.policyId).locator('[data-arrangement="INSURER"]'),
    ).toBeVisible();
    await expect(
      rowOf(arranged!.policyId).locator('[data-missing]'),
    ).toBeHidden();
    await expect(rowOf(toItsEnd!.policyId)).toBeHidden();
  });
});
