import { expect, test } from '@playwright/test';
import {
  liveStackReason,
  settleLive,
  signInLive,
  signInProviderLive,
} from '../support/live';
import { anchoredCount } from '../support/anchored';

/**
 * 🔴 ACT e2e — TWO OF THE OWNER'S THREE NOTES OF 22 DECEMBER 2026.
 *
 * Her report lists them together: **الإشعارات · القائمة المطويّة · الرسوم البيانية**. The third is
 * not here and must not be: her own §٥ asks for the boards to go through *«دورة تصميم واحدة بلوحة
 * مرجعية تصادق عليها الإدارة قبل البناء»* — one design cycle with a reference board SHE ratifies
 * before anything is built — which is message 77 part 3, and `/dashboards/executive` is its subject.
 *
 * ## ⚠️ BOTH ARE MEASURED IN A BROWSER, NOT ASSERTED FROM CSS
 *
 * The M4 lesson, one row over: a wrapper's `maxHeight` does not constrain a child that sizes
 * itself, and the first fix measured **340px against a 240px ceiling**. ⟶ So the rail's width is
 * read from its rendered box and the notice's height from its own, rather than inferred from the
 * declarations that are supposed to produce them.
 */

test.describe('live — the owner’s notes: the bell and the collapsed rail', () => {
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('🔴 note 2 — the collapsed rail is ONE icon column at 56px', async ({
    page,
  }) => {
    /*
     * ⚠️ THE BRANCH MANAGER, NOT THE OFFICE ADMINISTRATOR, and the choice is the measurement. The
     * multi-column rail existed because a broad role has more links than fit; a reader with
     * eighteen destinations made ONE column even before this change, so asserting against them
     * would pass on the defect.
     */
    await signInLive(page, 'manager');
    await page.goto('/');
    await settleLive(page);

    /* ⚠️ `data-app-rail` AND `data-rail-collapsed` ALREADY EXIST on the element — read the
       component before inventing a hook, which is the lesson `data-queue-row` taught one row
       over. */
    const rail = page.locator('[data-app-rail]');
    await expect(rail).toBeVisible({ timeout: 20_000 });

    /* Collapse it, by the control a person presses — «طيّ القائمة الجانبية». */
    await page.getByRole('button', { name: 'طيّ القائمة الجانبية' }).first().click();
    /* ⛔ AND THE STATE IS CONFIRMED BEFORE THE BOX IS READ: measuring an expanded rail that is
       about to collapse would read 248px and report the defect that was just fixed. */
    await expect(rail).toHaveAttribute('data-rail-collapsed', 'true');

    /*
     * ⚠️ THE TRANSITION IS 320ms (decision 195 ruling 2), so the box is read AFTER it settles.
     * Reading it immediately measures the rail mid-animation, which is neither width.
     */
    await expect
      .poll(
        async () => {
          const box = await rail.boundingBox();
          return Math.round(box?.width ?? 0);
        },
        {
          timeout: 10_000,
          message:
            'the collapsed rail never settled to a width — she measured 248px and then 216px',
        },
      )
      /*
       * 🔴 56px, HER OWN FIGURE. ⚠️ A RANGE OF ±2 rather than an equality: the border is a
       * subpixel at some zoom levels and a 1px rounding either way is not the defect. ⛔ But it is
       * narrow enough that 72px — the old token — and 216px both fail.
       */
      .toBeGreaterThan(52);

    const box = await rail.boundingBox();
    expect(
      Math.round(box?.width ?? 0),
      'the collapsed rail is wider than one icon column',
    ).toBeLessThan(60);
  });

  test('🔴 note 1 — a bell notice is ONE line and it opens its record', async ({
    page,
  }) => {
    /*
     * ⚠️ THE PROVIDER OPERATOR, because O17 was HER reading and because she is the one reader for
     * whom a legal-value notice HAS a record: she holds `provider.legal-value.declare` and
     * `/provider-legal-values` is her own register. ⛔ `legal-value.read` is held by zero of the
     * twelve seeded roles, so for an office reader the notice correctly stays a block.
     */
    await signInProviderLive(page);
    await settleLive(page);

    await page
      .getByRole('button', { name: /الإشعارات/ })
      .first()
      .click();

    const notices = page.locator('[data-testid^="notif-"]');
    const n = await anchoredCount(notices, page.locator('body'));
    expect(
      n,
      'the bell carries no notice at all, so neither half of note 1 can be observed',
    ).toBeGreaterThan(0);

    const first = notices.first();
    await expect(first).toBeVisible();

    /*
     * 🔴 ONE LINE — «فقرته عشرة أسطر». MEASURED as a rendered height rather than asserted from the
     * clamp: `WebkitLineClamp` silently does nothing without all three of its declarations, which
     * is exactly the class of defect a CSS assertion would miss.
     */
    const noticeBox = await first.boundingBox();
    expect(
      Math.round(noticeBox?.height ?? 0),
      'a bell notice is taller than a single line — she read a ten-line paragraph',
    ).toBeLessThan(40);

    /* ⚠️ AND THE WHOLE SENTENCE IS STILL THERE. The clamp must hide the rest, not delete it. */
    const title = await first.getAttribute('title');
    expect(
      (title ?? '').length,
      'the clamped notice carries no full sentence, so the words were truncated rather than hidden',
    ).toBeGreaterThan(40);

    /*
     * 🔴 AND IT OPENS ITS RECORD — «ولا يُضغَط». For this reader the record is her own legal-values
     * register; a notice that is a block for everybody would also pass a «not a dead control» test,
     * so what is asserted is the NAVIGATION.
     */
    /* ⚠️ `a[...]`, NOT `button[...]` — a notice that NAVIGATES is an anchor. See `BellNotice`:
       `check:raw-controls` asked the question and the anchor is the better answer, not merely the
       cheaper one. */
    const pressable = page.locator('a[data-testid^="notif-legal-value-"]');
    const pressableCount = await anchoredCount(pressable, page.locator('body'));
    expect(
      pressableCount,
      'no legal-value notice is pressable for the provider operator, whose own register they are about',
    ).toBeGreaterThan(0);

    await pressable.first().click();
    await expect(page).toHaveURL(/provider-legal-values/, { timeout: 20_000 });
  });
});
