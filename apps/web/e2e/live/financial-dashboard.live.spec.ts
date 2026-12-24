import { expect, test } from '@playwright/test';
import { liveStackReason, settleLive, signInLive } from '../support/live';
import { anchoredAttributes, anchoredCount } from '../support/anchored';

/**
 * 🔴 ACT e2e — WALK FINDING M4. «المالية: مستطيل أخضر مصمت يملأ الشاشة كلها … يبدو عطلاً.»
 *
 * ## WHY THIS IS MEASURED AND NOT LOOKED AT
 *
 * The defect is a SIZE: `<svg viewBox="0 0 640 220" width="100%">` with no height keeps its
 * aspect ratio, so on a 1396px-wide card the browser renders it 1396 × 480 — more than twice what
 * the plot was composed for, with one bucket filling the whole of it. ⛔ Nothing in the markup is
 * wrong and no assertion about labels, colours or data could see it. ⟶ The assertion is the
 * rendered `boundingBox`, which is the only thing that can be.
 */

test.describe('live — the financial dashboard is a chart and not a block', () => {
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('⛔ no plot is taller than the box it was drawn for, and the ageing bar is a bar', async ({
    page,
  }) => {
    await signInLive(page, 'manager');
    await page.goto('/dashboards/financial');
    await settleLive(page);

    const plots = page.locator('svg[data-plot]');
    /* ⚠️ ANCHORED, because `count()` before render answers 0 — and 0 is exactly the number this
       test's non-vacuity check is about, so the bare call would satisfy the thing it exists to
       refuse. The anchor is the first plot itself: if none renders, the assertion below fails
       with «nothing to anchor on» rather than with «0 is not greater than 0». */
    const count = await anchoredCount(plots, plots.first());
    /* ⛔ NON-VACUITY FIRST. «every plot is short enough» is trivially true of a page with no
       plots, which is exactly what a failed load looks like. */
    expect(count, 'the financial dashboard rendered no plot at all').toBeGreaterThan(0);

    for (let i = 0; i < count; i += 1) {
      const plot = plots.nth(i);
      const kind = await plot.getAttribute('data-plot');
      const box = await plot.boundingBox();
      expect(box, `plot ${i} (${kind}) has no box`).not.toBeNull();
      /*
       * 15rem is `chartPlotBoxStyle`'s own ceiling, +2px of slack for sub-pixel rounding. The
       * measured height before the fix was ~480.
       */
      expect(
        box!.height,
        `plot ${i} (${kind}) renders ${Math.round(box!.height)}px tall — walk finding M4 is a ` +
          'plot that keeps its aspect ratio and grows with the card',
      ).toBeLessThanOrEqual(242);
    }

    /*
     * 🔴 AND THE AGEING PLOT'S BAR IS A BAR. With one category the old code drew it 536 of 640
     * viewBox units wide — 84% of the canvas, which reads as a filled background. ⚠️ Measured in
     * viewBox units off the `<rect>`'s own attribute rather than in pixels, because the rendered
     * width depends on the card and the UNIT width is what the plot decided.
     */
    const ageing = page.locator('[data-testid="dfin-chart-ageing"] svg[data-plot="stacked"]');
    if ((await anchoredCount(ageing, ageing.first())) > 0) {
      /* ⚠️ `anchoredAttributes` reads the attribute off a set it has first proved is rendered;
         a bare `evaluateAll` on an unrendered page enumerates nothing and every assertion in the
         loop below is then vacuously true. */
      /* ⚠️ THE ANCHOR IS THE `<svg>`, NOT THE `<rect>`. Playwright's visibility check does not
         hold for an SVG CHILD — the rects are drawn and `toBeVisible` reports them hidden — so
         anchoring on one refuses a chart that is plainly on screen. The svg is what proves the
         plot rendered, which is all the anchor is for. */
      const widths = (
        await anchoredAttributes(ageing.locator('rect'), 'width', ageing)
      ).map((w) => Number(w ?? 0));
      expect(widths.length, 'the ageing plot drew no segment').toBeGreaterThan(0);
      for (const w of widths) {
        expect(w, `an ageing segment is ${w} of 640 viewBox units wide`).toBeLessThanOrEqual(72);
      }
    }
  });
});
