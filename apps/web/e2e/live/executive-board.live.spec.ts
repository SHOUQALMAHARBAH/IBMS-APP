import { expect, test } from '@playwright/test';
import { liveStackReason, settleLive, signInLive } from '../support/live';
import {
  anchoredCount,
  anchoredTextContents,
  anchoredTexts,
} from '../support/anchored';

/**
 * 🔴 ACT e2e — MESSAGE 77 PART 3, ROWS 42 AND 43. The reference board.
 *
 * Her verdict on all ten boards: *«الرسوم وُضعت، لكنها ليست ما طلبته الإدارة: لا اتجاه زمني في أيّ
 * لوحة، ولا إطار للرسم، ورسم مكسور، وبيانات مسطّحة، وإنجليزي. تحتاج دورة تصميم لا ترقيعاً.»*
 *
 * And her own §٥: *«اللوحات: دورة تصميم واحدة بلوحة مرجعية تصادق عليها الإدارة قبل البناء»* — one
 * design cycle with a reference board she ratifies BEFORE the rest are built. ⟶ `/dashboards/
 * executive` is that board, and ⛔ the other nine are message 78.
 *
 * ## ⚠️ WHAT THIS ASSERTS, AND WHY IT IS NOT «the charts look right»
 *
 * A screenshot cannot be a gate and «it renders» is what message 75 proved worthless. So each
 * assertion is a property of her row that a picture could not settle: there ARE five charts; each
 * is inside a frame; each frame's title is a QUESTION; every chart has a table under it; the trend
 * really covers twelve months; and no chart is a single bar, which is row 43's whole subject.
 */

test.describe('live — the executive board is the reference the other nine copy', () => {
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('🔴 row 42 — five framed charts, each titled with a question and each with its table', async ({
    page,
  }) => {
    /*
     * ⚠️ THE EXECUTIVE READER, not the manager: `/dashboards/executive` is gated on
     * `dashboard.executive.view` and the board is about the whole office's money.
     */
    await signInLive(page, 'managerApprover');
    await page.goto('/dashboards/executive');
    await settleLive(page);

    const main = page.locator('main');
    await expect(main).toBeVisible({ timeout: 20_000 });

    /*
     * 🔴 FIVE CHARTS, EACH IN A FRAME — «ولا إطار للرسم». `ChartFrame` is what draws the card, so
     * counting frames counts framed charts; an unframed `<svg>` dropped on the page would not be
     * among them, which is exactly the defect she named.
     */
    /* ⚠️ `[data-chart]` IS THE REAL ATTRIBUTE — read from `ChartFrame` rather than invented,
       which is the `data-queue-row` lesson from two parts ago. */
    const frames = page.locator('[data-chart]');
    const frameCount = await anchoredCount(frames, main);
    expect(
      frameCount,
      'the executive board does not carry five framed charts',
    ).toBeGreaterThanOrEqual(5);

    /*
     * ⛔ AND EVERY FRAME'S TITLE IS A QUESTION. This is the one thing the walk PRAISED —
     * «العناوين أسئلة جيّدة» — and it is checkable: an Arabic question ends in «؟».
     */
    const titles = await anchoredTexts(main.locator('[data-chart] h3'), main);
    expect(titles.length, 'no chart frame carries a heading').toBeGreaterThanOrEqual(5);
    const notQuestions = titles.filter((title) => !title.trim().endsWith('؟'));
    expect(
      notQuestions,
      `these chart titles are not questions: ${JSON.stringify(notQuestions)}`,
    ).toEqual([]);

    /*
     * ⛔ AND EVERY CHART HAS ITS TABLE UNDERNEATH — «the table collapsed under each chart». It is
     * the text alternative as well as the exact figures, so a chart without one is a picture a
     * screen reader cannot read.
     */
    const tables = page.locator('[data-chart] details');
    expect(
      await anchoredCount(tables, main),
      'a chart on this board has no table folded under it',
    ).toBeGreaterThanOrEqual(5);
  });

  test('🔴 rows 42 + 43 — the trend covers twelve months and is not one bar', async ({
    page,
  }) => {
    await signInLive(page, 'managerApprover');
    await page.goto('/dashboards/executive');
    await settleLive(page);

    const trend = page.locator('[data-testid="exec-chart-trend"]');
    await expect(trend).toBeVisible({ timeout: 20_000 });

    /*
     * 🔴 TWELVE ROWS IN ITS TABLE — one per month, INCLUDING the empty ones. The api builds the
     * axis from the clock rather than from the data, so a quiet month is a visible dip; an axis
     * derived from the rows would close the gaps and draw a line that never falls, which is
     * «بيانات مسطّحة» produced by the fix for «لا اتجاه زمني».
     */
    /* ⚠️ THE TABLE IS INSIDE A `<details>` AND IS IN THE DOM WHETHER OR NOT IT IS OPEN, which
       is what makes it a text alternative rather than a disclosure. `tbody tr` finds it either
       way; ⛔ a `.click()` on the summary first would be testing the disclosure, not the data. */
    const rows = trend.locator('tbody tr');
    /* ⛔ AND THE CELLS ARE READ WITH `allTextContents`, NOT `allInnerTexts`. A closed `<details>`
       is `display: none`, so `innerText` — which reads the RENDERING — comes back empty for every
       row, and the first draft measured twelve empty strings and reported «the data is still
       flat». `textContent` reads the DOM, which is the thing a screen reader reads too. */
    expect(
      await anchoredCount(rows, trend),
      'the twelve-month trend does not carry twelve months',
    ).toBe(12);

    /*
     * 🔴 AND IT IS NOT A FLAT LINE — ROW 43's WHOLE SUBJECT. MEASURED: the claims counts in the
     * table are not all the same number. ⛔ Asserted on the FIGURES rather than on the drawing,
     * because an `<svg>` with twelve identical points still has twelve points.
     */
    const texts = await anchoredTextContents(
      trend.locator('tbody tr td:last-child'),
      trend,
    );
    const distinct = new Set(texts);
    expect(
      distinct.size,
      `every month reports the same claims figure (${[...distinct].join(', ')}) — the demo data is still flat`,
    ).toBeGreaterThan(1);
  });

  test('⛔ M8 — no insurance line is named in English on this board', async ({
    page,
  }) => {
    await signInLive(page, 'managerApprover');
    await page.goto('/dashboards/executive');
    await settleLive(page);

    const lossRatio = page.locator('[data-testid="exec-chart-loss-ratio"]');
    await expect(lossRatio).toBeVisible({ timeout: 20_000 });

    /*
     * 🔴 WALK FINDING M8: «الأسماء إنجليزية: «Property All Risks» · «Motor Fleet» · «Group Life»».
     * `LossRatioBreakdownRow.labelAr` is populated for the LINE grouping, and `lineDisplayName`
     * is the resolver `/dashboards/claims` already uses — so one line cannot read two ways across
     * two boards.
     *
     * ⛔ Keyed on the three names she quoted rather than on a Latin-letter regex: this board
     * legitimately carries Latin in a `data-` attribute, and a letter-class assertion would match
     * that and say nothing about the sentence a reader meets.
     */
    await expect(lossRatio).not.toContainText('Property All Risks');
    await expect(lossRatio).not.toContainText('Motor Fleet');
    await expect(lossRatio).not.toContainText('Group Life');
  });
});
