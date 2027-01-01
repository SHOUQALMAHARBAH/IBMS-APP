import { expect, test, type Page } from '@playwright/test';
import { mockSignedIn } from './support/signed-in';

/**
 * CLOSING STAGE 1 item «ضغطة مبكرة» — a press on the menu while a group above it slides open. The row leaves the
 * pointer between the press and the release, so the browser gives the click to what is there by then: to the
 * whole menu (nothing opens) with a mouse, to another row with a finger.
 */
const GROUPS = ['navGroupClients', 'navGroupNewBusiness'] as const;
const DELAYS = [0, 100, 200, 300, 400, 500];

async function arrive(page: Page): Promise<void> {
  await mockSignedIn(page, [
    'customer.read',
    'lead.list.read',
    'prospect.read',
    'needs-assessment.read',
    'risk-profile.read',
    'program.read',
    // A group of seven rows, so that what is under it moves while it opens.
    'mandate.read',
    'customer-message.read',
    'interaction.log',
    'kyc.capture',
    'cross-sell.read',
    'up-sell.read',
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
  await page.addInitScript(() =>
    window.addEventListener(
      'pointerdown',
      (event) => {
        const row = (event.target as Element).closest('a');
        (window as unknown as { pressed: string }).pressed = row
          ? new URL(row.href).pathname
          : '';
      },
      { capture: true },
    ),
  );
  // None of the rows the pointer can begin on is the screen it starts from.
  await page.goto('/insurance-programs');
  // The same slide, slow and even: on its own 320 ms a test's press falls inside it by luck.
  await page.addStyleTag({
    content: ':root { --transition-open: 900ms linear !important; }',
  });
  await expect(
    page.locator('[data-app-rail] a[href="/prospects"]'),
  ).toBeVisible();
}

test('a press that began on a row opens that row, however early in the slide', async ({
  page,
}) => {
  const lost: string[] = [];
  const began: string[] = [];
  for (const delay of DELAYS) {
    await arrive(page);
    const row = page.locator('[data-app-rail] a[href="/prospects"]');
    await page
      .locator(`[data-nav-group-toggle="${GROUPS[0]}"]`)
      .evaluate((button) => (button as HTMLElement).click());
    await page.waitForTimeout(delay);
    const box = (await row.boundingBox())!;
    // By its upper edge, which the slide takes from under the pointer first.
    await page.mouse.move(box.x + box.width / 2, box.y + 4);
    await page.mouse.down();
    // A finger of a person stays down for about a tenth of a second.
    await page.waitForTimeout(100);
    await page.mouse.up();
    const pressed = await page.evaluate(
      () => (window as unknown as { pressed: string }).pressed,
    );
    if (!pressed) continue;
    began.push(pressed);
    const opened = await page
      .waitForURL(`**${pressed}`, { timeout: 1_500 })
      .then(() => true)
      .catch(() => false);
    if (!opened)
      lost.push(`${delay} ms, ${pressed}: ${new URL(page.url()).pathname}`);
  }
  // The pointer may come down between two rows on a slow machine; most of them begin on one.
  expect(began.length).toBeGreaterThan(3);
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
  await expect(page).toHaveURL(/\/insurance-programs$/);
  await row.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/prospects$/);
});
