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
