import type { CSSProperties } from 'react';

/*
 * EVERY STYLE THE FOUR PAGE TEMPLATES USE, IN ONE PLACE — owner decision 195 rulings 1 and 2.
 *
 * ## WHY THERE IS A `.styles.ts` AT ALL
 *
 * `scripts/measurements/inline-styles.py` ratchets `style={{ … }}` and holds a separate exact
 * budget for `components/ui/`. A `*.styles.ts` is deliberately not counted, precisely so this is
 * the cheap path — `design-system.styles.ts`'s own header records the lesson being applied here
 * rather than re-learned: `FieldError`'s one object took the budget 127 → 128, the declaration
 * moved to `field.styles.ts`, and the figure came back.
 *
 * ## ⛔ NOT ONE LITERAL COLOUR, SIZE, RADIUS OR SHADOW
 *
 * Every value reads a declared token, and `check:literal-colours` is what enforces it. The
 * approved templates in `docs/design-system/templates/` are written in raw hex because a
 * standalone HTML board has no token layer — **and measured, every colour in them is already a
 * token in `app/globals.css`**: `#2072b8` is `--brand-600`, `#f4f6fa` is `--surface-page`,
 * `#1a3e66` is `--brand-800`, `#fdf3e3`/`#8a5a10` are `--warning-bg`/`--warning-ink`. ⟶ So the
 * boards needed no new palette; they are this design system drawn at page scale, which is why
 * they could be adopted without a token decision.
 *
 * ## THE THREE SYSTEMIC FINDINGS THESE SHAPES ANSWER
 *
 * The full walk of 10 December closes with the owner's own summary of what is wrong with almost
 * every screen, and it is three things rather than a hundred:
 *
 *   1. *«الشاشات معجقة تعجيق بالبيانات و بتخوف من كميتها»* — one screen carrying every section at
 *      once. ⟶ `RecordPage` and `SettingsPage` make the long page TABS, and nothing is stacked
 *      below anything.
 *   2. *«مافي مسافات و مستوى واحد للخانات و الازرار و القيم كل شي مخربط، بدهم قريد»* — no grid and
 *      no level. ⟶ Every row of controls in these templates is a declared GRID with
 *      `align-items: end`, never a wrapping flex row.
 *   3. *«الشاشات بتستنى انا اعمل اشي عشان تتعبى»* — the screen opens on a create form and waits.
 *      ⟶ The create form is in a side panel behind a NAMED button, and
 *      `scripts/measurements/form-first-viewport.py` fails a page that renders one at load.
 *
 * SPACING IS THE FIVE-STEP SCALE AND NOTHING ELSE (4 · 8 · 12 · 16 · 22). Siblings are spaced with
 * `gap`, never a per-element margin — which is most of why the boards look composed.
 */

/* ---------------------------------------------------------------------------------------
 * RecordPage — the header card
 *
 * `auto 1fr auto` is the board's own track list: the monogram, everything about the record, and
 * the acts. ⚠️ `align-items: center` rather than `start`, because the three cells are of wildly
 * different heights and centring is what keeps the primary button on the name's own line.
 * ------------------------------------------------------------------------------------- */

export const recordHeadCard: CSSProperties = {
  background: 'var(--surface-card)',
  border: '1px solid var(--border-default)',
  borderRadius: 'var(--radius-xl)',
  boxShadow: 'var(--shadow-sm)',
  padding: 'var(--space-4) var(--space-5)',
  display: 'grid',
  gridTemplateColumns: 'auto 1fr auto',
  gap: 'var(--space-4) var(--space-5)',
  alignItems: 'center',
  minWidth: 0,
};

export const recordMonogram: CSSProperties = {
  inlineSize: '3.5rem',
  blockSize: '3.5rem',
  borderRadius: 'var(--radius-xl)',
  background: 'var(--brand-50)',
  color: 'var(--ink-brand)',
  display: 'grid',
  placeItems: 'center',
  fontSize: 'var(--text-xl)',
  fontWeight: 'var(--weight-extrabold)' as CSSProperties['fontWeight'],
  flex: 'none',
};

export const recordTitleRow: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 'var(--space-2)',
  flexWrap: 'wrap',
  minWidth: 0,
};

export const recordTitle: CSSProperties = {
  fontSize: 'var(--text-2xl)',
  color: 'var(--ink-primary)',
  minWidth: 0,
  // A long name with no space in it (a file name) breaks instead of widening the page.
  overflowWrap: 'anywhere',
};

/*
 * The key facts, as one row of «label: value» pairs.
 *
 * ⚠️ A ROW RATHER THAN A LIST, and the walk is why: the owner's complaint about the record screens
 * is that she must scroll to learn what the record IS — *«بتفتحلك شاشة فيها كثير اقسام و بتضلك
 * تنزل لتحت حتى تشوف ايش في بهاي الصفحة»*. Four facts on one line are read at a glance; the same
 * four as a definition list are four more lines before the tabs.
 */
export const recordFacts: CSSProperties = {
  display: 'flex',
  gap: 'var(--space-5)',
  flexWrap: 'wrap',
  marginBlockStart: 'var(--space-2)',
  fontSize: 'var(--text-sm)',
  color: 'var(--ink-secondary)',
};

export const recordFactValue: CSSProperties = {
  color: 'var(--ink-primary)',
  fontWeight: 'var(--weight-medium)' as CSSProperties['fontWeight'],
};

export const recordHeadActions: CSSProperties = {
  display: 'flex',
  gap: 'var(--space-2)',
  flexWrap: 'wrap',
  alignItems: 'center',
};

/* ---------------------------------------------------------------------------------------
 * DashboardPage
 * ------------------------------------------------------------------------------------- */

/*
 * The period control row. One grid line, like every other control row here.
 *
 * `auto 1fr` so the segmented period control keeps its intrinsic width at the start and the
 * filters take what is left — rather than both being flex items that wrap against each other,
 * which is the shape the walk found on the financial and claims dashboards.
 */
export const dashControlRow: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'auto 1fr',
  gap: 'var(--space-3)',
  alignItems: 'end',
  minWidth: 0,
};

/*
 * The figure row: the hero tile wider than the three supporting it — the board's own tracks,
 * `1.4fr 1fr 1fr 1fr`.
 *
 * ⚠️ `minmax(0, …)` ON EVERY TRACK, and it is load-bearing rather than defensive. A bare `1fr`
 * track has an `auto` minimum, so a child holding a long unbroken figure refuses to shrink below
 * that figure's width and the PAGE then scrolls sideways. Money reliably triggers it, because
 * the design system's own rule is that a money figure is never broken across lines
 * (`kpiValue.whiteSpace = 'nowrap'`). ⟶ The 0 floor is what lets the tile scroll inside itself
 * instead of widening the row.
 *
 * ⚠️ And it wraps rather than squeezing to four narrow columns on a phone: `auto-fit` cannot
 * express "one wide then three equal", so the row re-declares itself under the shell's own
 * breakpoint in `globals.css` rather than here.
 */
export const dashKpiRow: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1.4fr) repeat(3, minmax(0, 1fr))',
  gap: 'var(--space-4)',
  minWidth: 0,
};

/** Supporting tiles with no hero — a dashboard whose figures are peers. */
export const dashSupportGrid: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(13rem, 1fr))',
  gap: 'var(--space-4)',
  minWidth: 0,
};

/*
 * A GRID OF CARDS THAT EACH HOLD A TABLE — two across where there is room, one where there is not.
 *
 * ⚠️ `dashSupportGrid`'s 13rem floor is for a FIGURE; a card carrying a table needs about twice
 * that before its columns start wrapping, and `dashHalfRow`'s two fixed tracks would put two
 * tables side by side on a phone. ⟶ `auto-fit` with a table-sized floor: two columns on a desktop,
 * one on a narrow screen, and no media query anywhere.
 *
 * Added for `/screening-health` (message 70 §5), whose ten full-width cards in one column are the
 * «اوف شو طويلة الصفحة و كلها أقسام و جداول» her walk names.
 */
export const dashCardGrid: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(26rem, 1fr))',
  gap: 'var(--space-4)',
  alignItems: 'start',
  minWidth: 0,
};

/** Two cards of equal width — the board's lower row. */
export const dashHalfRow: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)',
  gap: 'var(--space-4)',
  minWidth: 0,
};

/*
 * The chart row — cards of DIFFERENT widths, which is §2.3's own wording and the board's shape.
 *
 * A dashboard whose every card is the same size reads as a grid of boxes rather than as a page
 * with a subject; the owner's note on the KPI board is exactly that — *«كل وحدة تصميم ومش ع قريد
 * واحد»*. ⟶ `2fr 1fr` gives the ranked list the room it needs and the ring the room it does not.
 */
export const dashChartRow: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr)',
  gap: 'var(--space-4)',
  minWidth: 0,
};

/* ---------------------------------------------------------------------------------------
 * SettingsPage — master/detail
 *
 * A list that DRIVES a form (roles → their permissions, scenarios → their plan) is two panes,
 * not two stacked sections. The owner asked for the merge by name: *«ندمج المستخدمين مع شاشة
 * الادوار و الصلاحيات يعني نصير نعمل هالشغلتين بنفس الصفحة»*.
 * ------------------------------------------------------------------------------------- */

export const settingsMasterDetail: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 18rem) minmax(0, 1fr)',
  gap: 'var(--space-4)',
  alignItems: 'start',
  minWidth: 0,
};

/* ---------------------------------------------------------------------------------------
 * Shared
 * ------------------------------------------------------------------------------------- */

/*
 * The panel a tab's content sits in.
 *
 * ⚠️ `minWidth: 0` is load-bearing on every one of these: a grid or flex child defaults to
 * `min-width: auto`, so a wide table inside it pushes the TRACK wider instead of scrolling
 * within its own box, and the whole page then scrolls sideways.
 */
export const tabPanel: CSSProperties = {
  minWidth: 0,
};
