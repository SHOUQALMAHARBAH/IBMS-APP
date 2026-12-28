import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { shellPiecesOutsideWindow } from '../support/anchored';
import { liveStackReason, settleLive, signInLive } from '../support/live';
import { getJson } from '../support/broker-relations-live';
import { openTab } from '../support/claims-live';

/*
 * MODULE 12 — COMPLAINTS, CUSTOMER REQUESTS, `/regulator-returns` AND THE SCREENS THE LEFTOVERS
 * CHANGED, AT 1440 AND AT 390.
 *
 * Two things, and only the first is a gate:
 *
 *   1. at each width the screen is drawn and NOTHING RUNS OFF ITS SIDE. Asserted on every run.
 *   2. the picture itself, written to `docs/screens/module-12/` ONLY when `MODULE_12_PICTURES=1`.
 *      An ordinary run of the live suite must not rewrite files that are in the repository.
 *
 * ⛔ Demo data only, the real api, no request intercepted. JPEG, so each file stays under 300 KB.
 */

const OUT = path.resolve(__dirname, '../../../../docs/screens/module-12');
const WIDTHS = [
  { name: '1440', width: 1440, height: 900 },
  { name: '390', width: 390, height: 844 },
] as const;

/** A long list is very tall on a phone: such a picture is cut here. */
const TALLEST_PICTURE = 4200;

async function shoot(
  page: Page,
  name: string,
  width: string,
  firstScreensOnly = false,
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
  if (process.env.MODULE_12_PICTURES === '1') {
    const viewport = page.viewportSize();
    await page.screenshot({
      path: path.join(OUT, `${name}-${width}.jpg`),
      type: 'jpeg',
      quality: 60,
      fullPage: true,
      // The top of a very long list only — under 300 KB, and the rest is more of the same cards.
      ...(firstScreensOnly && viewport
        ? {
            clip: {
              x: 0,
              y: 0,
              width: viewport.width,
              height: TALLEST_PICTURE,
            },
          }
        : {}),
    });
  }
}

/** A side panel slides in: wait until it has stopped inside the window before a picture. */
async function panelSettled(page: Page, testId: string): Promise<void> {
  const panel = page.getByTestId(testId);
  await expect(panel).toBeVisible();
  let last = -1;
  await expect
    .poll(async () => {
      const x = (await panel.boundingBox())?.x ?? -1;
      const still = x >= 0 && x === last;
      last = x;
      return still;
    })
    .toBe(true);
}

for (const size of WIDTHS) {
  test.describe(`live — module 12 screens (complaints, requests, the regulator’s returns, the KYC queue) at ${size.name}`, () => {
    test.use({ viewport: { width: size.width, height: size.height } });

    test.beforeAll(async () => {
      const reason = await liveStackReason();
      test.skip(reason !== null, `live stack not available: ${reason}`);
    });

    test('manager: the complaints register, one complaint’s levels, a new complaint, and the office’s contact', async ({
      page,
    }) => {
      test.setTimeout(240_000);
      const { body } = await getJson<
        { id: string; register?: { levelReached: string } }[]
      >('manager', '/complaints');
      const raised = body.find(
        (c) => c.register && c.register.levelReached !== 'OFFICE',
      );
      expect(raised, 'a complaint that went up a level').toBeDefined();

      await signInLive(page, 'manager');
      await page.goto('/complaints');
      await settleLive(page);
      await expect(page.locator('[data-complaint-mechanism]')).toBeVisible();
      await shoot(page, 'a-01-complaints', size.name, size.name === '390');

      await page
        .locator(`[data-open-complaint-actions="${raised!.id}"]`)
        .click();
      await panelSettled(page, `complaint-actions-${raised!.id}`);
      await shoot(
        page,
        'a-02-complaint-levels',
        size.name,
        size.name === '390',
      );
      await page.keyboard.press('Escape');

      await page.getByTestId('complaint-new').click();
      const other = page.getByTestId('complaint-complainant-other');
      await expect(other).toBeVisible();
      await other.check();
      await expect(
        page.getByTestId('complaint-complainant-name'),
      ).toBeVisible();
      await shoot(page, 'a-03-complaint-new', size.name, size.name === '390');
      await page.keyboard.press('Escape');

      await page.getByTestId('complaint-mechanism-edit').click();
      await panelSettled(page, 'complaint-mechanism-panel');
      await shoot(
        page,
        'a-04-complaint-contact',
        size.name,
        size.name === '390',
      );
    });

    test('manager: customer requests and the hand-over of one', async ({
      page,
    }) => {
      test.setTimeout(240_000);
      await signInLive(page, 'manager');
      await page.goto('/service-requests');
      await settleLive(page);
      const open = page.locator('[data-testid^="sr-handover-open-"]').first();
      await expect(open).toBeVisible();
      await shoot(
        page,
        'a-05-service-requests',
        size.name,
        size.name === '390',
      );
      const requestId = (await open.getAttribute('data-testid'))!.replace(
        'sr-handover-open-',
        '',
      );
      await open.click();
      await panelSettled(page, `sr-handover-${requestId}`);
      await expect(page.locator('[data-sr-current-responsible]')).toBeVisible();
      await expect(page.getByTestId('sr-handover-reason')).toBeInViewport();
      await shoot(
        page,
        'a-06-service-request-hand-over',
        size.name,
        size.name === '390',
      );
    });

    test('compliance: the five tabs of the regulator’s returns and their panels', async ({
      page,
    }) => {
      test.setTimeout(300_000);
      await signInLive(page, 'compliance');
      await page.goto('/regulator-returns');
      await settleLive(page);
      await expect(page.getByTestId('rr-submissions-list')).toBeVisible();
      await shoot(page, 'c-01-yearly-submissions', size.name);
      await page
        .locator('[data-testid^="rr-submission-record-"]')
        .first()
        .click();
      await panelSettled(page, 'rr-submission-panel');
      await shoot(page, 'c-02-record-a-submission', size.name);
      await page.keyboard.press('Escape');

      await openTab(page, 'statement');
      await expect(page.getByTestId('rr-statement-totals')).toBeVisible();
      await shoot(page, 'c-03-yearly-statement', size.name);
      await page.getByTestId('rr-open-all').click();
      await panelSettled(page, 'rr-records-panel');
      await expect(page.getByTestId('rr-records-list')).toBeVisible();
      await shoot(page, 'c-04-the-records-counted', size.name);
      await page.keyboard.press('Escape');

      await openTab(page, 'concentration');
      await expect(page.getByTestId('rr-insurer-count')).toBeVisible();
      await shoot(page, 'c-05-insurer-concentration', size.name);

      await openTab(page, 'idle-lines');
      await expect(page.locator('[data-idle-line]').first()).toBeVisible();
      await shoot(page, 'c-06-idle-lines', size.name);

      await openTab(page, 'violations');
      await expect(page.getByTestId('rr-violations-list')).toBeVisible();
      await shoot(page, 'c-07-insurer-violations', size.name);
      await page.getByTestId('rr-violation-new').click();
      await panelSettled(page, 'rr-violation-panel');
      await shoot(page, 'c-08-record-a-violation', size.name);
    });

    test('compliance: the KYC queue, and refusing a file in its side panel', async ({
      page,
    }) => {
      test.setTimeout(240_000);
      await signInLive(page, 'compliance');
      await page.goto('/customers/kyc-queue');
      await settleLive(page);
      const refuse = page.locator('button[data-testid^="kyc-reject-"]').first();
      await expect(refuse).toBeVisible({ timeout: 30_000 });
      await shoot(page, 'd-01-kyc-queue', size.name, true);
      await refuse.click();
      await panelSettled(page, 'kyc-reject-panel');
      await shoot(page, 'd-02-kyc-refuse-panel', size.name, true);
    });
  });
}
