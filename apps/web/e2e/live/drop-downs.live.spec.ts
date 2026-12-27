/**
 * Every drop-down on every screen is one shape — the owner's request of 27 December 2026
 * (`docs/owner-request-one-shape-for-every-list.md`): a closed box that becomes its own search field
 * when its list opens.
 *
 * The one account of office C (decision 220) is walked over every entry of its menu, over the first
 * record of each list, and over the panel each «+» button opens. Every box it meets is opened and
 * closed. ⛔ The real api; no request is intercepted.
 *
 * With `DROPDOWN_WALK_PICTURES=<folder>` the first open list of each screen is photographed.
 */
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { anchoredAttributes, expectAbsentWithin } from '../support/anchored';
import {
  LIVE_ORG_SLUG_C,
  liveStackReason,
  settleLive,
  signInLive,
} from '../support/live';

const PICTURES = process.env.DROPDOWN_WALK_PICTURES;

/**
 * A screen of the real api is drawn in steps, and the first quiet moment of the network comes before
 * its own first request. ⟶ It is ready when nothing has been added or removed for half a second.
 */
async function drawn(page: Page): Promise<void> {
  await settleLive(page);
  await page.evaluate(
    () =>
      new Promise<void>((done) => {
        const giveUp = setTimeout(done, 8_000);
        let quiet = setTimeout(finish, 500);
        const watch = new MutationObserver(() => {
          clearTimeout(quiet);
          quiet = setTimeout(finish, 500);
        });
        function finish() {
          clearTimeout(giveUp);
          watch.disconnect();
          done();
        }
        watch.observe(document.body, { childList: true, subtree: true });
      }),
  );
  await settleLive(page);
}

/** Open and close every box on the page in one pass, and say in words what is wrong with each. */
async function faultsOfEveryBox(
  page: Page,
): Promise<{ opened: number; faults: string[] }> {
  return page.evaluate(async () => {
    const pause = () => new Promise((r) => setTimeout(r, 60));
    const faults: string[] = [];
    let opened = 0;
    const faces = [
      ...document.querySelectorAll<HTMLButtonElement>(
        '[data-dropdown-face], [data-pick-open]',
      ),
    ].filter((b) => !b.disabled && b.checkVisibility());
    for (const face of faces) {
      const name = face.getAttribute('aria-label') ?? face.textContent ?? '';
      face.scrollIntoView({ block: 'center' });
      const closed = face.getBoundingClientRect();
      if (closed.width < 60)
        faults.push(`${name}: the box is ${closed.width}px wide`);
      face.click();
      await pause();
      const list = document.querySelector<HTMLElement>(
        '[data-dropdown-panel]:popover-open',
      );
      if (!list) {
        faults.push(`${name}: pressing the box opened no list`);
        continue;
      }
      opened += 1;
      const at = list.getBoundingClientRect();
      if (at.left < -1 || at.right > window.innerWidth + 1)
        faults.push(`${name}: the list runs off the side`);
      if (at.top < -1 || at.bottom > window.innerHeight + 1)
        faults.push(`${name}: the list runs off the top or the bottom`);
      const search = document.querySelector<HTMLElement>('[data-pick-search]');
      const box = search?.getBoundingClientRect();
      if (!box) faults.push(`${name}: there is no search`);
      else if (
        box.top < closed.top - 2 ||
        box.bottom > closed.bottom + 2 ||
        box.left < closed.left - 2 ||
        box.right > closed.right + 2
      )
        faults.push(`${name}: the search is not inside the box`);
      if (list.querySelector('input[type="radio"], [role="radio"]'))
        faults.push(`${name}: a radio mark is drawn in the list`);
      for (const row of list.querySelectorAll<HTMLElement>('[role="option"]'))
        if (row.scrollWidth > row.clientWidth + 1) {
          faults.push(`${name}: «${row.textContent}» is cut`);
          break;
        }
      face.click();
      await pause();
      if (document.querySelector('[data-dropdown-panel]:popover-open'))
        faults.push(`${name}: pressing the box again did not close its list`);
    }
    return { opened, faults };
  });
}

for (const size of [
  { name: '1440', width: 1440, height: 900 },
  { name: '390', width: 390, height: 844 },
] as const) {
  test.describe(`live — every drop-down, at ${size.name}`, () => {
    test.beforeAll(async () => {
      const reason = await liveStackReason();
      test.skip(reason !== null, `live stack not available: ${reason}`);
    });

    test('🔴 each one is a closed box whose list opens inside the window, with its search in the box', async ({
      page,
    }) => {
      test.setTimeout(15 * 60_000);
      await page.setViewportSize({ width: 1440, height: 900 });
      await signInLive(page, 'manager', { orgSlug: LIVE_ORG_SLUG_C });
      const rail = page.locator('[data-nav-scroll]').locator('a[href]');
      await expect(rail.first()).toBeAttached({ timeout: 30_000 });
      const screens = [
        ...new Set(
          (
            await anchoredAttributes(
              rail,
              'href',
              page.locator('[data-nav-scroll]'),
            )
          )
            .map((href) => href ?? '')
            .filter((href) => href.startsWith('/')),
        ),
      ];
      expect(screens.length).toBeGreaterThan(40);
      await page.setViewportSize({ width: size.width, height: size.height });

      const faults: string[] = [];
      let opened = 0;
      const seenAt: string[] = [];
      const look = async (where: string) => {
        const seen = await faultsOfEveryBox(page);
        opened += seen.opened;
        seenAt.push(`${where}: ${seen.opened}`);
        faults.push(...seen.faults.map((f) => `${where} — ${f}`));
        await expectAbsentWithin(page.locator('body'), (s) =>
          s.locator('select:not([data-dropdown-native])'),
        );
        if (PICTURES && seen.opened > 0) {
          // A box nothing covers: under an open panel the page's own boxes cannot be pressed.
          const open = await page.evaluate(() => {
            for (const face of document.querySelectorAll<HTMLButtonElement>(
              '[data-dropdown-face], [data-pick-open]',
            )) {
              if (face.disabled || !face.checkVisibility()) continue;
              face.scrollIntoView({ block: 'center' });
              const at = face.getBoundingClientRect();
              const top = document.elementFromPoint(
                at.left + at.width / 2,
                at.top + at.height / 2,
              );
              if (!top || !face.contains(top)) continue;
              face.click();
              return true;
            }
            return false;
          });
          if (open) {
            await page.screenshot({
              path: path.join(
                PICTURES,
                `${where.replace(/[^a-z0-9+-]+/gi, '_')}-${size.name}.jpg`,
              ),
              type: 'jpeg',
              quality: 55,
            });
            // The open list's search stands where the closed box was; Escape closes the list alone.
            await page.keyboard.press('Escape');
          }
        }
      };
      const queue = [...screens];
      const visited = new Set<string>();
      while (queue.length > 0) {
        const href = queue.shift()!;
        if (visited.has(href)) continue;
        visited.add(href);
        await page.goto(href);
        await drawn(page);
        await look(href);
        // The first record of a list, once: its panes hold boxes of their own.
        const record = await page
          .locator('main')
          .evaluate(
            (main, here) =>
              [...main.querySelectorAll('a[href]')]
                .map((a) => a.getAttribute('href')!.split('?')[0])
                .find(
                  (h) =>
                    /^\/[a-z-]+\/[0-9a-f-]{36}$/.test(h) && h.startsWith(here),
                ) ?? null,
            href,
          );
        if (record && !visited.has(record)) queue.push(record);
        // The panes of a record or of a settings screen.
        const tabs = page.locator('main [role="tab"]');
        const panes = await page
          .locator('main')
          .evaluate((main) => main.querySelectorAll('[role="tab"]').length);
        for (let i = 1; i < panes; i += 1) {
          await tabs.nth(i).click();
          await drawn(page);
          await look(`${href} tab ${i + 1}`);
        }
        // The panel its «+» button opens.
        const create = page
          .locator('main button')
          .filter({ hasText: /^\s*\+/ })
          .filter({ visible: true })
          .first();
        if ((await create.isVisible()) && (await create.isEnabled())) {
          await create.click();
          await drawn(page);
          await look(`${href} +`);
        }
      }
      expect(
        opened,
        `the walk opened almost no list, so it proves nothing: ${seenAt.join(' · ')}`,
      ).toBeGreaterThan(100);
      expect(faults, faults.join('\n')).toEqual([]);
      console.log(
        `${size.name}: ${visited.size} screens, ${opened} lists opened`,
      );
    });
  });
}
