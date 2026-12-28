import type { Page } from '@playwright/test';

/** The characters of an element's text in the order the eye meets them, left to right. */
export async function drawnOrder(page: Page, text: string): Promise<string> {
  return page.evaluate((wanted) => {
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
    );
    while (walker.nextNode()) {
      const node = walker.currentNode as Text;
      const at = node.data.indexOf(wanted);
      if (at === -1) continue;
      const range = document.createRange();
      const seen = [...wanted].map((char, i) => {
        range.setStart(node, at + i);
        range.setEnd(node, at + i + 1);
        return { char, x: range.getBoundingClientRect().left };
      });
      if (seen.every((s) => s.x === 0)) continue;
      return seen
        .sort((a, b) => a.x - b.x)
        .map((s) => s.char)
        .join('');
    }
    return 'not on the page';
  }, text);
}
