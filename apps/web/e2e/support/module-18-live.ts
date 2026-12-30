import path from 'node:path';
import { expect, type Page } from '@playwright/test';
import { shellPiecesOutsideWindow } from './anchored';
import { day } from './claims-live';
import { settleLive } from './live';
import { throughTheRail } from './module-16-live';
import {
  aContract,
  aNewCompany,
  aPolicyToIssue,
  contentPastTheEdge,
  putInForce,
  read,
  send,
  type LiveCompany,
} from './module-7-live';

/**
 * MODULE 18 — what the live acts of renewal share. Every act that WRITES makes its own policy and
 * lets the sweep open its renewal, so no act uses up what the demo left for the pictures and the
 * walk. ⛔ Nothing intercepts a request, and no renewal is opened by hand: the sweep is the only
 * thing that opens one.
 */

/** A work-list row, as much of it as the acts read. */
export interface LiveRenewal {
  id: string;
  policyId: string;
  policyNumber: string | null;
  customerId: string;
  insurerId: string | null;
  insuranceLine: string;
  expiryDate: string;
  daysToEnd: number;
  status: string;
  opportunityId: string | null;
  nextStep: string;
}

export interface OwnRenewal {
  customer: LiveCompany;
  policyId: string;
  insurerId: string;
  renewal: LiveRenewal;
}

/**
 * A property policy in force for a company made now, ending in `endsInDays`, with the renewal the
 * sweep opens for it. `beganDaysAgo` puts the day it was concluded: after 4 August 2026 for an act
 * about art. 29/ج, which is not judged on an older contract.
 */
export async function aRenewalOfItsOwn(
  name: string,
  { endsInDays, beganDaysAgo }: { endsInDays: number; beganDaysAgo: number },
): Promise<OwnRenewal> {
  const customer = await aNewCompany(name);
  const dates = {
    inceptionDate: day(-beganDaysAgo),
    expiryDate: day(endsInDays),
  };
  const placed = await aPolicyToIssue(
    customer,
    'المبنى الرئيسي',
    '1000.000',
    dates,
  );
  await send(
    'placement',
    `/policies/${placed.policyId}/issuance`,
    aContract(dates),
  );
  await putInForce(placed.policyId);
  await send('manager', '/renewal-cases/detect', {});
  const work = await read<{ items: LiveRenewal[] }>(
    'manager',
    `/renewal-cases/work?view=open&customerId=${customer.id}&pageSize=20`,
  );
  const renewal = work.items.find((row) => row.policyId === placed.policyId);
  expect(
    renewal,
    'the sweep opened no renewal for the policy this act made',
  ).toBeDefined();
  expect(
    renewal?.opportunityId,
    'a renewal opens with its opportunity',
  ).not.toBeNull();
  return {
    customer,
    policyId: placed.policyId,
    insurerId: placed.insurerId,
    renewal: renewal as LiveRenewal,
  };
}

/** A day in Jordan as the api and a date box take it. */
export { day };

/** The renewal's own record through its door: the menu, the list narrowed to it, its row. */
export async function openRenewal(page: Page, own: OwnRenewal): Promise<void> {
  await throughTheRail(page, '/renewal-cases');
  await page.goto(`/renewal-cases?customerId=${own.customer.id}`);
  await settleLive(page);
  await page.locator(`[data-renewal-open="${own.renewal.id}"]`).click();
  await expect(page.getByTestId('renewal-record')).toBeVisible();
}

/** Save a panel and wait for it to close; a panel that stays open says why. */
export async function savePanel(
  page: Page,
  panelId: string,
  saveId: string,
): Promise<void> {
  const panel = page.getByTestId(panelId);
  await panel.getByTestId(saveId).click();
  try {
    await expect(panel).toBeHidden({ timeout: 20_000 });
  } catch {
    const said = await panel.innerText({ timeout: 2_000 }).catch(() => '');
    throw new Error(`«${panelId}» stayed open: ${said.slice(0, 600)}`);
  }
}

const OUT = path.resolve(__dirname, '../../../../docs/screens/module-18');

/**
 * The page (or the open panel) at 1440 and at 390: nothing runs past the window at either width on
 * every run; the picture itself is written only when `MODULE_18_PICTURES=1`. Demo data only.
 */
export async function picture(page: Page, name: string): Promise<void> {
  const before = page.viewportSize();
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(() => shellPiecesOutsideWindow(page), {
        message: `${name} at ${width}`,
      })
      .toEqual([]);
    await expect
      .poll(() => contentPastTheEdge(page), {
        message: `${name} at ${width}: drawn past the edge`,
      })
      .toEqual([]);
    // A row of figures runs past the window without any of the boxes above: the page itself says so.
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const main = document.querySelector('main');
            return Math.max(
              document.documentElement.scrollWidth - window.innerWidth,
              main ? main.scrollWidth - main.clientWidth : 0,
            );
          }),
        { message: `${name} at ${width}: wider than the window` },
      )
      .toBeLessThanOrEqual(1);
    if (process.env.MODULE_18_PICTURES !== '1') continue;
    if (!(await page.getByRole('dialog').first().isVisible())) {
      // From its top; at 1440 the page scrolls inside its own frame, so the window is made as tall.
      const tall = await page.evaluate(() => {
        const main = document.querySelector('main');
        for (const el of [document.scrollingElement, main, main?.parentElement])
          el?.scrollTo({ top: 0 });
        return Math.max(
          main?.scrollHeight ?? 0,
          main?.parentElement?.scrollHeight ?? 0,
        );
      });
      if (width === 1440)
        await page.setViewportSize({
          width,
          height: Math.min(Math.max(height, tall + 60), 2400),
        });
    }
    await settleLive(page);
    await page.waitForFunction(() =>
      document
        .getAnimations()
        // One that never ends is a mark that pulses, not a panel on its way in.
        .filter((a) => a.effect?.getTiming().iterations !== Infinity)
        .every((a) => a.playState !== 'running'),
    );
    const panel = await page.getByRole('dialog').first().isVisible();
    const tall = await page.evaluate(() => document.body.scrollHeight);
    await page.screenshot({
      path: path.join(OUT, `${name}-${width}.jpg`),
      type: 'jpeg',
      quality: 60,
      fullPage: !panel,
      ...(!panel && tall > 3200
        ? { clip: { x: 0, y: 0, width, height: 3200 } }
        : {}),
    });
  }
  if (before) await page.setViewportSize(before);
}
