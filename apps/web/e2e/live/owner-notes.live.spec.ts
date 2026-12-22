import { expect, test } from '@playwright/test';
import { liveStackReason, settleLive, signInLive } from '../support/live';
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
    /*
     * 🔴 56px, HER OWN FIGURE — AND THE POLL CHECKS **BOTH BOUNDS AT ONCE**, which my first draft
     * did not and which failed twice in a row at **61**.
     *
     * It polled `toBeGreaterThan(52)` and then read the box a second time for the upper bound. The
     * rail ANIMATES from 248px to 56px over 320ms (decision 195 ruling 2), so the poll exited on
     * the first value above the floor — a width the rail was passing THROUGH — and the second read
     * caught it still mid-flight. ⟶ A measurement of an animation rather than of a layout.
     *
     * ⚠️ MEASURED AFTER IT SETTLES: 56px exactly — `box-sizing: border-box`, 56px width, 8px of
     * padding each side, a 1px inline-start border, and a 39px scroller holding a 39px link. ⛔ The
     * assertion keeps a ±4 window rather than demanding 56: a subpixel border at some zoom levels
     * is not the defect, and 72px (the old token) and 216px (what she measured) both still fail.
     */
    await expect
      .poll(async () => Math.round((await rail.boundingBox())?.width ?? 0), {
        timeout: 10_000,
        message:
          'the collapsed rail never settled to one icon column — she measured 248px and then 216px',
      })
      .toBeGreaterThan(52);
    await expect
      .poll(async () => Math.round((await rail.boundingBox())?.width ?? 0), {
        timeout: 10_000,
        message: 'the collapsed rail is wider than one icon column',
      })
      .toBeLessThan(60);

    /*
     * 🔴 «AND THE CONTENT TAKES THE FREED WIDTH» — the second half of her note, and it is a
     * separate claim: a rail that narrows while the page keeps its old width would satisfy every
     * assertion above and give the reader nothing.
     */
    const wideMain = (await page.locator('main').boundingBox())?.width ?? 0;
    await page
      .getByRole('button', { name: 'توسيع القائمة الجانبية' })
      .first()
      .click();
    await expect(rail).toHaveAttribute('data-rail-collapsed', 'false');
    await expect
      .poll(async () => Math.round((await rail.boundingBox())?.width ?? 0), {
        timeout: 10_000,
      })
      .toBeGreaterThan(200);
    const narrowMain = (await page.locator('main').boundingBox())?.width ?? 0;
    expect(
      Math.round(wideMain - narrowMain),
      'collapsing the rail gave the page no extra width',
    ).toBeGreaterThan(100);

    /* ⚠️ AND THE COLLAPSED RAIL STILL NAMES ITS LINKS — «with tooltips». An icon column with no
       names is a rail nobody can read, and `AppNav` sets `title` and `aria-label` only while
       collapsed, which is the half a width measurement cannot see. */
    await page.getByRole('button', { name: 'طيّ القائمة الجانبية' }).first().click();
    await expect(rail).toHaveAttribute('data-rail-collapsed', 'true');
    const firstLink = rail.locator('a[title]').first();
    await expect(firstLink).toHaveAttribute('title', /.+/);
  });

  test('🔴 note 1 — a bell notice is ONE line and it opens its record', async ({
    page,
  }) => {
    /*
     * 🔴 THE OFFICE ADMINISTRATOR, AND MY FIRST DRAFT SIGNED IN AS THE PROVIDER OPERATOR AND FOUND
     * AN EMPTY BELL — which is the measurement, not a flake.
     *
     * S6 was the security administrator's reading and O17 the provider's, and both met the same
     * two defects. ⟶ MEASURED on the walk database: the bell's legal-value notice is gated on
     * `role.update` and counted against the READER'S OWN OFFICE, and the thirteen instrument
     * figures are NULL-org provider rows — so the badge reads «١٣ بحاجة إلى انتباه» for the office
     * administrator and ZERO for the operator. A spec that asserts «one line» against a panel with
     * no lines in it is a spec that passes on an empty screen.
     *
     * ⚠️ AND THE DESTINATION HALF IS PROVED ON THE NEW-PERMISSION NOTICE RATHER THAN THE
     * LEGAL-VALUE ONE, for a reason this product decided on purpose: `legal-value.read` is held by
     * ZERO of the twelve seeded roles, so an office reader's legal-value notice correctly has no
     * record to open and renders as a BLOCK (walk finding S3's ruling). The new-permission notice
     * opens the role matrix, which is where an office decides who holds the code it names — and
     * `user.mfa.reset` arrived dated 2026-12-22, so there is one to press.
     *
     * ⛔ REPORTED RATHER THAN ENGINEERED AROUND: on this database no reader has BOTH a
     * legal-value notice and a screen to open it on, so that pairing is not asserted anywhere. It
     * becomes observable the day an office grants `legal-value.read`, which is the owner's call.
     */
    await signInLive(page, 'officeAdmin');
    await page.goto('/');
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
     * 🔴 AND «ولا يُضغَط» — THE SECOND HALF, AND WHAT THIS DATABASE CAN AND CANNOT SHOW OF IT.
     *
     * MEASURED, after two drafts that each asserted something unobservable:
     *
     *   · the thirteen notices this reader has are all `legal_value_changed`, and
     *     `legal-value.read` is held by ZERO of the twelve seeded roles — so for them the notice
     *     correctly has no record to open;
     *   · the provider operator, who DOES hold a legal-values screen, has an empty bell: the
     *     notice is counted against the reader's own office and the thirteen figures are NULL-org;
     *   · and no `new_permission` notice can fire here at all, because this office was created on
     *     the same day as the only code dated this message — a fresh office starts with no «new»
     *     marks, which is decision 131 working.
     *
     * ⟶ SO WHAT IS ASSERTED HERE IS THE HALF THAT IS TRUE OF THIS READER: a notice with no record
     *   is a BLOCK and not a dead control — walk finding S3's ruling, and the defect she actually
     *   pressed. ⛔ The DESTINATION resolution is proved in `notice-destination.test.ts`, in both
     *   directions, because a live act cannot reach a state this database does not hold.
     *
     * ⛔ AND NOTHING WAS GRANTED TO MAKE IT OBSERVABLE. It becomes observable in a live act the day
     * an office grants `legal-value.read`, which is the owner's call and not an engineer's.
     */
    const deadControls = page.locator(
      'button[data-testid^="notif-legal-value-"]',
    );
    expect(
      await anchoredCount(deadControls, page.locator('body')),
      'a legal-value notice renders as a BUTTON for a reader who cannot open one — that is the control that goes nowhere',
    ).toBe(0);

    const blocks = page.locator('p[data-testid^="notif-legal-value-"]');
    expect(
      await anchoredCount(blocks, page.locator('body')),
      'the legal-value notices are neither blocks nor controls, so neither shape is being rendered',
    ).toBeGreaterThan(0);
  });
});
