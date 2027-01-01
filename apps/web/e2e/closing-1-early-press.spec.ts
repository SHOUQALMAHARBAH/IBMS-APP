import { expect, test, type Page } from '@playwright/test';
import { mockSignedIn } from './support/signed-in';

/**
 * CLOSING STAGE 1 item «ضغطة مبكرة» — a press on the menu while a group above it slides open. The row leaves the
 * pointer between the press and the release, so the browser gives the click to what is there by then: to the
 * whole menu (nothing opens) with a mouse, to another row with a finger.
 */
const GROUPS = ['navGroupClients', 'navGroupNewBusiness'] as const;
const DELAYS = [0, 40, 80, 120, 160, 200];

async function arrive(page: Page): Promise<void> {
  await mockSignedIn(page, [
    'customer.read',
    'lead.list.read',
    'prospect.read',
    'needs-assessment.read',
    'risk-profile.read',
    'program.read',
    'mandate.read',
    'renewal.read',
  ]);
  await page.addInitScript(
    ([upper, lower]) =>
      window.localStorage.setItem(
        'ibms.nav.openGroups',
        JSON.stringify({ [upper]: false, [lower]: true }),
      ),
    GROUPS,
  );
  await page.goto('/leads');
  await expect(
    page.locator('[data-app-rail] a[href="/prospects"]'),
  ).toBeVisible();
}

test('a press that began on a row opens that row, however early in the slide', async ({
  page,
}) => {
  const lost: string[] = [];
  for (const delay of DELAYS) {
    await arrive(page);
    const row = page.locator('[data-app-rail] a[href="/prospects"]');
    await page
      .locator(`[data-nav-group-toggle="${GROUPS[0]}"]`)
      .evaluate((button) => (button as HTMLElement).click());
    await page.waitForTimeout(delay);
    const box = (await row.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + 4);
    await page.mouse.down();
    // A finger of a person stays down for about a tenth of a second.
    await page.waitForTimeout(100);
    await page.mouse.up();
    const opened = await page
      .waitForURL('**/prospects', { timeout: 1_500 })
      .then(() => true)
      .catch(() => false);
    if (!opened) lost.push(`${delay} ms: ${new URL(page.url()).pathname}`);
  }
  expect(lost).toEqual([]);
});

test('a press dragged off its row opens nothing, and the keyboard is untouched', async ({
  page,
}) => {
  await arrive(page);
  const row = page.locator('[data-app-rail] a[href="/prospects"]');
  const box = (await row.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width + 300, box.y + 200, { steps: 4 });
  await page.mouse.up();
  await expect(page).toHaveURL(/\/leads$/);
  await row.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/prospects$/);
});
