import { expect, test, type Page } from '@playwright/test';
import { mockSignedIn } from './support/signed-in';

/**
 * MODULE 8, LEFT FROM MODULE 7 (item 6) — the first step of the customer wizard printed each choice
 * and its description as one word: «فردله رقم وطني», «شركةلها رقم سجل».
 *
 * The cause was in `Card`: a grid written in its `style` laid out the card's one inner block, and the
 * name and the description ran inline inside it. `toHaveText` on the card cannot see that — the string
 * is the same either way — so this reads where each of the two is drawn.
 */
const API = 'http://localhost:4000';

async function openWizard(page: Page): Promise<void> {
  await mockSignedIn(page, ['customer.create', 'kyc.capture', 'customer.read']);
  await page.route(`${API}/customers/form-lists`, (route) =>
    route.fulfill({ json: { countries: [], legalForms: [] } }),
  );
  await page.route(`${API}/customers/onboarding-draft`, (route) =>
    route.fulfill({
      json:
        route.request().method() === 'GET'
          ? null
          : { updatedAt: '2026-12-29T09:00:00.000Z' },
    }),
  );
  await page.goto('/customers/new');
}

for (const width of [1440, 390]) {
  test(`each kind card draws its description under its name, at ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await openWizard(page);
    for (const [kind, name, hint] of [
      ['INDIVIDUAL', 'فرد', 'له رقم وطني'],
      ['COMPANY', 'شركة', 'لها رقم سجل'],
      ['GOVERNMENT', 'جهة حكومية', 'وزارة أو بلدية'],
      ['NON_PROFIT', 'جهة غير ربحية', 'جمعية أو نقابة'],
      ['OTHER', 'جهة أخرى', 'ليست فرداً ولا شركة'],
    ] as const) {
      const card = page.locator(`[data-kind-card="${kind}"]`);
      const title = card.locator('[data-kind-name]');
      const description = card.locator('[data-kind-hint]');
      await expect(title).toHaveText(name);
      await expect(description).toContainText(hint);
      const [above, below] = [
        await title.boundingBox(),
        await description.boundingBox(),
      ];
      expect(above, `${kind}: the name is drawn`).not.toBeNull();
      expect(below, `${kind}: the description is drawn`).not.toBeNull();
      // On its own line: the description starts at or below where the name ends.
      expect(below!.y).toBeGreaterThanOrEqual(above!.y + above!.height);
      // And a reader of the text alone gets a line break between them, never «فردله».
      expect(await card.innerText()).toMatch(
        new RegExp(`${name}\\s*\\n\\s*${hint}`),
      );
    }
  });
}
