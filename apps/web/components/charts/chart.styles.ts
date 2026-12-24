import type { CSSProperties } from 'react';

/**
 * THE CHART KIT'S STYLES, IN ONE PLACE — owner decision 204 ruling 3.
 *
 * Every value is a design token, never a literal: the palette has two chokepoints in this app and
 * a hard-coded hex in a chart is how a theme change silently stops applying to one figure. The
 * dark theme is a token SWAP, so a literal survives it and reads wrong.
 *
 * ⚠️ AND DECLARED HERE RATHER THAN INLINE, because `check:inline-styles` is a ratchet that may
 * only FALL — a kit that declared its styles inline would raise it by a hundred and have to be
 * undone.
 */

/** The card a chart lives in: its title, the plot, its legend, and the table under it. */
export const chartFrameStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-3)',
  minWidth: 0,
};

/**
 * The title, which says what the chart ANSWERS rather than what it plots.
 *
 * ⛔ «الأقساط بالشهر» is a description of the data; «هل الأقساط تنمو؟» is the question a reader
 * opened the dashboard with. Decision 204 ruling 3 asks for «تحليلات … بتوضح كلشي», and a title
 * that only names the axes explains nothing.
 */
export const chartTitleStyle: CSSProperties = {
  fontSize: 'var(--text-base)',
  fontWeight: 'var(--weight-medium)' as CSSProperties['fontWeight'],
  color: 'var(--ink-primary)',
  margin: 0,
};

/** One line under the title, for the period or the denominator a figure needs to be checkable. */
export const chartCaptionStyle: CSSProperties = {
  fontSize: 'var(--text-sm)',
  color: 'var(--ink-secondary)',
  margin: 0,
};

/**
 * The plot box.
 *
 * ⚠️ `overflowX: 'auto'` ON THE CONTAINER rather than letting the page scroll: a wide chart on a
 * phone must scroll inside itself, which is the responsive rule `docs/design-system/DESIGN.md`
 * records — the document body never scrolls sideways.
 */
export const chartPlotStyle: CSSProperties = {
  width: '100%',
  overflowX: 'auto',
  minWidth: 0,
};

/**
 * 🔴 THE PLOT'S OWN BOX — WALK FINDING M4, «مستطيل أخضر مصمت يملأ الشاشة كلها».
 *
 * ## WHY THE FINANCIAL DASHBOARD WAS A GREEN BLOCK
 *
 * Every plot renders `<svg viewBox="0 0 640 220" width="100%">` with **no height**. An SVG with a
 * viewBox and a width but no height keeps its ASPECT RATIO: on a 1396px-wide card the browser
 * renders it 1396 × 480, more than twice the 220 the plot was drawn for. ⛔ Nothing in the SVG is
 * wrong — the browser is doing exactly what the markup asks.
 *
 * ⟶ `maxHeight` on THE `<svg>` ITSELF stops it growing past the height the plot was composed at.
 *   A chart is read at a glance; one that is half a screen tall is read by scrolling.
 *
 * ⛔ AND IT IS NOT A STYLE ON A WRAPPER, WHICH WAS THE FIRST ATTEMPT AND MEASURED 340px AGAINST A
 * 240px CEILING. A wrapper's `maxHeight` does not constrain a child that sizes ITSELF: the
 * `<svg>` computed its own height from its own width and simply overflowed. The bound has to be
 * where the sizing happens.
 */
export function plotSvgStyle(height: number): CSSProperties {
  return {
    width: '100%',
    /*
     * ⛔ `maxHeight` AND NOT `height`. With a plain `height` the drawing would stretch — strokes
     * thicken and the trend plot's markers become ellipses. With `maxHeight` the browser computes
     * the height from the aspect ratio as before and CLAMPS it at the height the plot was composed
     * at; past that point `preserveAspectRatio`'s default («xMidYMid meet») centres the drawing
     * with a little room either side, which costs nothing and distorts nothing.
     */
    maxHeight: `${height}px`,
    /* ⚠️ An inline `<svg>` sits on the text baseline and carries a few px of descender space
       under it, which reads as a gap between the plot and its table. */
    display: 'block',
  };
}

/**
 * The DONUT's box — bounded, but not stretched.
 *
 * ⛔ `plotSvgStyle` WOULD BE WRONG FOR IT. That one sets `width: 100%`, and the donut sizes itself
 * SQUARE on purpose: a full-card box for a 220px ring is a thousand pixels of empty space with a
 * circle centred in it. ⟶ The donut takes only the half of walk finding M4's fix that bounds.
 *
 * ⚠️ AND IT IS A FUNCTION IN THIS FILE RATHER THAN AN OBJECT INLINE IN `plots.tsx` — which is
 * where it was, and `check:inline-styles` refused it: SCREEN 600 against a budget of 599. The
 * gate's own sentence is the instruction («move the declaration into a `*.styles.ts`»), and it is
 * right: a style written at the render site is a style the next plot copies rather than imports.
 */
export function donutSvgStyle(height: number): CSSProperties {
  return { maxHeight: `${height}px`, display: 'block' };
}

/** The legend. Present whenever there are two or more series — identity is never colour alone. */
export const chartLegendStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'var(--space-2) var(--space-4)',
  margin: 0,
  padding: 0,
  listStyle: 'none',
};

export const chartLegendItemStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 'var(--space-2)',
  fontSize: 'var(--text-sm)',
  /* ⛔ The TEXT wears an ink token, never the series colour — the swatch beside it carries the
     identity. A label painted in its series colour is a contrast risk per series. */
  color: 'var(--ink-secondary)',
};

const CHART_SWATCH: CSSProperties = {
  width: '0.75rem',
  height: '0.75rem',
  borderRadius: 'var(--radius-sm)',
  flex: 'none',
};

/**
 * The legend swatch in its series' colour.
 *
 * A FUNCTION rather than a base style the caller spreads: `check:inline-styles` is a ratchet
 * that may only FALL, and `style={{ ...base, background }}` at the call site is an inline
 * declaration however little of it is written there. The composition happens in this file,
 * which is the chokepoint the ratchet exists to protect.
 */
export function chartSwatch(slot: 1 | 2 | 3 | 4): CSSProperties {
  return { ...CHART_SWATCH, background: `var(--chart-${slot})` };
}

/** The axis words — recessive, because they are the scaffolding and not the reading. */
export const chartAxisTextStyle: CSSProperties = {
  fontSize: 'var(--text-xs)',
  fill: 'var(--ink-muted)',
};

/** The `<details>` that opens the exact numbers under every chart. */
export const chartTableToggleStyle: CSSProperties = {
  fontSize: 'var(--text-sm)',
  color: 'var(--ink-secondary)',
  cursor: 'pointer',
};
