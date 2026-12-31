import { expect, type Page } from '@playwright/test';
import { shellPiecesOutsideWindow } from './anchored';
import { settleLive } from './live';
import { contentPastTheEdge } from './module-7-live';

/*
 * The two halves of a live act's picture: nothing on the page runs past the window at 1440 or at 390,
 * which every run asserts, and the picture itself, which only a run that asks for it writes.
 */

const SIZES = [
  [1440, 900],
  [390, 844],
] as const;

export async function liveBoxesInside(
  page: Page,
  name: string,
  at: (width: number) => Promise<void>,
  /** `false` for a page outside the office's frame, the customer's own, which has no bar and no menu. */
  inShell = true,
): Promise<void> {
  const before = page.viewportSize();
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    if (inShell)
      await expect
        .poll(() => shellPiecesOutsideWindow(page), {
          message: `${name} at ${String(width)}`,
        })
        .toEqual([]);
    await expect
      .poll(() => contentPastTheEdge(page), {
        message: `${name} at ${String(width)}: drawn past the edge`,
      })
      .toEqual([]);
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
        { message: `${name} at ${String(width)}: wider than the window` },
      )
      .toBeLessThanOrEqual(1);
    await at(width);
  }
  if (before) await page.setViewportSize(before);
}

export async function savePicture(page: Page, file: string): Promise<void> {
  const size = page.viewportSize()!;
  const panel = await page.getByRole('dialog').first().isVisible();
  if (!panel && size.width === 1440) {
    // At 1440 the page scrolls inside its own frame, so the window is made as tall as what it holds.
    const tall = await page.evaluate(() => {
      const main = document.querySelector('main');
      for (const el of [document.scrollingElement, main, main?.parentElement])
        el?.scrollTo({ top: 0 });
      return Math.max(
        main?.scrollHeight ?? 0,
        main?.parentElement?.scrollHeight ?? 0,
      );
    });
    await page.setViewportSize({
      width: size.width,
      height: Math.min(Math.max(size.height, tall + 60), 2400),
    });
  }
  await settleLive(page);
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .filter((a) => a.effect?.getTiming().iterations !== Infinity)
      .every((a) => a.playState !== 'running'),
  );
  const tall = await page.evaluate(() => document.body.scrollHeight);
  await page.screenshot({
    path: file,
    type: 'jpeg',
    quality: 60,
    fullPage: !panel,
    ...(!panel && tall > 3200
      ? { clip: { x: 0, y: 0, width: size.width, height: 3200 } }
      : {}),
  });
}
