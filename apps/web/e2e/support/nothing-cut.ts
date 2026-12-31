import { expect, type Page } from '@playwright/test';

/** Every text of a board's cards lies inside its own card: at 390 a figure cut in half reads as another figure. */
export async function expectNoCardCutsItsText(page: Page): Promise<void> {
  const cards = page.locator('[data-dash-kpis] > *, [data-dash-row] > *');
  await expect(cards.first()).toBeVisible();
  const read = await page.evaluate(() => {
    const cut: string[] = [];
    let texts = 0;
    for (const card of document.querySelectorAll(
      '[data-dash-kpis] > *, [data-dash-row] > *',
    )) {
      const box = card.getBoundingClientRect();
      const words = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
      while (words.nextNode()) {
        const word = words.currentNode;
        if (!word.textContent?.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(word);
        const text = range.getBoundingClientRect();
        texts += 1;
        if (text.left < box.left - 1 || text.right > box.right + 1)
          cut.push(word.textContent.trim());
      }
    }
    return { cut, texts };
  });
  expect(read.texts, 'texts read inside the cards').toBeGreaterThan(10);
  expect(read.cut).toEqual([]);
}
