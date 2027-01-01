import type { CSSProperties } from 'react';

// The authenticated app shell: a fixed-width sidebar + a flexible content
// column. Every `app/(app)/*` page renders its own `<main style={pageStyle}>`
// (see components/lead/lead.styles.ts) into `contentStyle`, so this file must
// never add a second `<main>` landmark of its own.
//
// The sidebar carries the navy from the approved design's hero panel
// (--nav-gradient-*), which is what makes the shell read as one product
// rather than a default admin template. All values are tokens from
// globals.css; nothing here hard-codes a colour.

/**
 * THE WHOLE AUTHENTICATED FRAME, AND IT IS THE VIEWPORT.
 *
 * The owner asked for this after walking the captures: *«بدي يكون الناف بار و السايد بار ستاتيك
 * يعني ثابتين محلهم و بس البادي هو الي بيتحرك بالسكرول»* — the bar and the rail stay put, only the
 * body moves. Both used to be `position: sticky` with the WINDOW as the scroller, which keeps them
 * in view and still lets the page scrollbar run the full document height.
 *
 * `height` AND `overflow: hidden` TOGETHER ARE WHAT MAKE THE CONTENT COLUMN THE ONLY SCROLLER —
 * neither alone does it. `minHeight` would let the frame grow past the viewport again.
 *
 * `100dvh` RATHER THAN `100vh`, AND THAT IS NOT A PREFERENCE. On a mobile browser `100vh` is the
 * viewport WITHOUT the retracting chrome, so `100vh` plus `overflow: hidden` clips the last
 * 60–100px permanently — a bar at the bottom of a screen nobody can ever reach. The phone does not
 * use this lock at all (see the 64rem block in `globals.css`), and the unit is still `dvh` so that
 * the one case where it is used below the breakpoint cannot be the one that bites.
 */
export const shellStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  height: '100dvh',
  overflow: 'hidden',
};

/** Sidebar + content. Was `shellStyle` itself until the navbar landed above
 *  it; a plain `flex-direction: row` is still what mirrors the sidebar to the
 *  opposite screen edge under `dir="rtl"` for free. */
export const shellRowStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'stretch',
  flex: '1 1 auto',
  minHeight: 0,
};

/**
 * The navbar's own height, as a token rather than a literal.
 *
 * IT HAS ONE READER NOW, WHICH IS THE POINT. This used to say THREE things had to agree on it —
 * the bar, the sidebar's sticky offset and the sidebar's max-height — and that the three going out
 * of step either parks the rail under the bar or grows it a phantom scrollbar exactly one bar
 * tall. Making the shell the viewport retired both of the other two: nothing offsets anything any
 * more, because nothing overlaps. The constant stays because the bar still has a height; the
 * agreement problem is gone rather than kept in step.
 *
 * ⚠️ IT READS A CUSTOM PROPERTY NOW, and that is a second reader arriving: owner decision
 * 199 ruling 2 item 6 docks `SidePanel` below the bar, and `components/ui/` must not import
 * from `components/app/` — a primitive depending on the shell is a dependency pointing the
 * wrong way. The value lives in `globals.css` and both read it.
 */
export const NAVBAR_HEIGHT = 'var(--navbar-height)';

export const navbarStyle: CSSProperties = {
  flex: `0 0 ${NAVBAR_HEIGHT}`,
  height: NAVBAR_HEIGHT,
  display: 'flex',
  alignItems: 'center',
  gap: 'var(--space-3)',
  padding: '0 var(--space-4)',
  background: 'var(--nav-bg)',
  color: 'var(--nav-ink)',
  // Logical: the divider belongs on the edge touching the content below,
  // which is the same reasoning as `sidebarStyle`'s borderInlineEnd.
  borderBlockEnd: '1px solid var(--nav-divider)',
  // NOT `position: sticky`. It was, while the window scrolled; in a non-scrolling column it is a
  // fixed-height flex row that cannot move, so sticky means nothing — and a leftover `sticky` is
  // a thing the next reader reasons from. `zIndex` stays: the bar still sits over the content's
  // own stacking context, which is what keeps a dropdown in the bar above the body.
  zIndex: 20,
};

/*
 * THE BREADCRUMB — what the top bar's leading edge carries now that the brand has moved.
 *
 * The brand used to live here and is now the RAIL's header, which is where the owner named it
 * ("the sidebar header") and where the approved reference screen puts it. That left this edge
 * empty, and the reference answers the question it leaves behind: its top bar reads
 * «الالتزام والمخاطر ⟵ الحوادث» — the group, then the screen. It is derived from the destination
 * catalogue at render, never a per-screen prop, so it cannot go stale against the nav.
 */
export const crumbStyle: CSSProperties = {
  color: 'var(--nav-ink-muted)',
  fontSize: 'var(--text-sm)',
  minWidth: 0,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
};

export const crumbCurrentStyle: CSSProperties = {
  color: 'var(--nav-ink)',
  fontWeight: 'var(--weight-medium)' as CSSProperties['fontWeight'],
};

/** Pushed to the trailing edge by `margin-inline-start: auto` — logical, so
 *  it lands on the correct side in both directions. */
export const trailingGroupStyle: CSSProperties = {
  marginInlineStart: 'auto',
  display: 'flex',
  alignItems: 'center',
  gap: 'var(--space-3)',
};

/**
 * The notifications slot — reserved, not working. No hover, no focus, no
 * pointer cursor: every one of those would promise behaviour that does not
 * exist yet. `--nav-ink-muted` on the nav ground is the same pairing the
 * sidebar's group headings use.
 */
export const navbarToggleStyle: CSSProperties = {
  fontFamily: 'inherit',
  fontSize: 'var(--text-sm)',
  padding: 'var(--space-1) var(--space-2)',
  borderRadius: 'var(--radius-md)',
  // The fix for the grey chrome: these were `navLinkStyle` buttons, which set
  // no background at all, so the browser painted its own default button face
  // on the navy rail.
  background: 'transparent',
  // LONGHAND, DELIBERATELY, and never the `border` shorthand: the variant below
  // overrides `borderColor`, and React refuses to update a longhand on a rerender when the
  // shorthand is also set — *"can lead to styling bugs"*, which is its own warning
  // and not a style preference. Measured across the web tree: FOUR pairs had this
  // shape, and `style-shorthand-conflict.test.ts` refuses a fifth.
  borderWidth: '1px',
  borderStyle: 'solid',
  borderColor: 'var(--nav-divider)',
  color: 'var(--nav-ink)',
  cursor: 'pointer',
  transition: 'background var(--transition-fast)',
};

export const navbarToggleActiveStyle: CSSProperties = {
  ...navbarToggleStyle,
  background: 'var(--nav-item-active)',
  borderColor: 'var(--nav-item-active)',
  fontWeight: 'var(--weight-semibold)' as CSSProperties['fontWeight'],
};

/** The profile disclosure's own box. A named constant because `check:inline-styles` counts
 *  every `style={{` — and this one moved out of the element when it stopped being controlled. */
export const profileDetailsStyle: CSSProperties = {
  position: 'relative',
};

export const profileSummaryStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 'var(--space-2)',
  cursor: 'pointer',
  padding: 'var(--space-1) var(--space-2)',
  borderRadius: 'var(--radius-md)',
  listStyle: 'none',
  maxWidth: '14rem',
};

export const avatarStyle: CSSProperties = {
  flex: '0 0 auto',
  width: '2rem',
  height: '2rem',
  borderRadius: 'var(--radius-full)',
  background: 'var(--nav-item-active)',
  color: 'var(--nav-ink)',
  display: 'grid',
  placeItems: 'center',
  fontSize: 'var(--text-sm)',
  fontWeight: 'var(--weight-semibold)' as CSSProperties['fontWeight'],
};

export const profileNameStyle: CSSProperties = {
  fontSize: 'var(--text-sm)',
  fontWeight: 'var(--weight-medium)' as CSSProperties['fontWeight'],
  color: 'var(--nav-ink)',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
};

export const profileDeptStyle: CSSProperties = {
  fontSize: 'var(--text-xs)',
  color: 'var(--nav-ink-muted)',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
};

/** Anchored to the trailing edge with a logical offset so it opens inward in
 *  both directions rather than off the side of the screen in Arabic. */
export const profileMenuStyle: CSSProperties = {
  position: 'absolute',
  insetInlineEnd: 0,
  top: 'calc(100% + var(--space-2))',
  minWidth: '12rem',
  background: 'var(--surface-card)',
  color: 'var(--ink-primary)',
  border: '1px solid var(--border-default)',
  borderRadius: 'var(--radius-md)',
  boxShadow: 'var(--shadow-md)',
  padding: 'var(--space-1)',
  display: 'grid',
  gap: '2px',
  zIndex: 30,
};

export const profileMenuItemStyle: CSSProperties = {
  display: 'block',
  padding: 'var(--space-2) var(--space-3)',
  borderRadius: 'var(--radius-sm)',
  fontFamily: 'inherit',
  fontSize: 'var(--text-sm)',
  color: 'var(--ink-primary)',
  background: 'transparent',
  border: 'none',
  cursor: 'pointer',
};

export const sidebarStyle: CSSProperties = {
  flex: `0 0 var(--sidebar-width)`,
  width: 'var(--sidebar-width)',
  // Logical, not `borderRight` — `shellStyle`'s plain `flex-direction: row`
  // already mirrors the sidebar to the opposite screen edge for free under
  // `dir="rtl"` (Part F item #1's `<html dir>`); a physical `borderRight`
  // would then land on the OUTER edge instead of the one touching
  // `contentStyle`, which is what this separator is actually for.
  borderInlineEnd: '1px solid var(--nav-divider)',
  background:
    'linear-gradient(180deg, var(--nav-gradient-from) 0%, var(--nav-gradient-to) 100%)',
  color: 'var(--nav-ink)',
  /*
   * ⚠️ THE VERTICAL PADDING IS `--space-3`, NOT `--space-5`, and it is 44px of list.
   *
   * Item 3 is about how many links a reader can see without scrolling, and every pixel of rail
   * chrome is a pixel the list does not get. 22px above the mark and 22px below the collapse
   * control buy nothing on a surface whose own edge is the screen's.
   */
  padding: 'var(--space-3)',
  display: 'flex',
  flexDirection: 'column',
  gap: '0.1rem',
  // The nav is taller than the viewport for a broadly-permissioned role, so it scrolls ITSELF —
  // which is now the only thing it has to do. It was `sticky` with `top: NAVBAR_HEIGHT` and
  // `maxHeight: calc(100vh - NAVBAR_HEIGHT)`, both derived from the bar's height because the bar
  // was sticky in the same window scroller and a zero offset parked the rail underneath it. With
  // the shell as the viewport the rail is simply a full-height cell in a row that cannot scroll,
  // so the offset and the subtraction are both gone: `height: 100%` is the whole of it.
  height: '100%',
  /*
   * 🔴 THE RAIL ITSELF NO LONGER SCROLLS, AND THAT IS WHY THE COLLAPSE CONTROL WAS UNREACHABLE.
   *
   * This was `overflowY: 'auto'`. The owner's walk of 10 December says the rail does not collapse
   * at all — *«لسا السايد بار الي فيه القوائم ما بينطوي مثل ما طلبت»* — and the control had been
   * built and shipped in message 65 §3. ⟶ **It was built and it was invisible.**
   *
   * The mechanism, measured: with the whole rail as the scroller, the toggle is the LAST child of
   * a flex column holding 43 links and eleven group headings for a broadly-permissioned role, so
   * it sits below the fold. That batch's own note recorded the symptom without reading it as one
   * — *«the collapse toggle is the LAST focusable thing in it»* — and raised a keyboard walk's
   * budget to 240 presses so a test could reach it. **A test that has to walk 240 steps to find a
   * control is telling you the reader cannot find it either.**
   *
   * ⚠️ AND THE TWO `auto` MARGINS MADE IT WORSE RATHER THAN BETTER. `sidebarFooterStyle` carried
   * `margin-top: auto` and `railToggleStyle` carried `margin-block-start: auto`, so two siblings
   * both claimed the push-to-the-bottom slot: with room to spare the free space SPLIT between
   * them, and once the links overflowed both collapsed to zero and the pair simply trailed the
   * list. So the control's position was never pinned in either case.
   *
   * ⟶ The rail is a fixed frame now (`overflow: hidden`), `navScrollStyle` is the one thing in it
   *   that scrolls, and the footer is a real block after it. The toggle is on screen at every
   *   scroll position and at every permission level.
   */
  // Two axes, not `overflow`: the folded rail is the same element, and React warns when one state
  // sets the shorthand and the other its part.
  overflowX: 'hidden',
  overflowY: 'hidden',
};

/**
 * THE ONE THING INSIDE THE RAIL THAT SCROLLS — the links.
 *
 * ## WHAT IS LOAD-BEARING HERE, MEASURED WITH FOUR PLANTS RATHER THAN REASONED
 *
 * **It is the EXISTENCE of this element, not any one of its declarations.** Three separate
 * single-property plants were tried and all three left the toggle on screen and the geometry test
 * green; only removing the wrapper itself — putting the links back as direct children of the rail,
 * which is what `main` does — reproduced the defect. Measured at that point: the toggle's bottom
 * edge at **914.8px against a 720px viewport**, with the rail's `scrollHeight` 2616 against a
 * `clientHeight` of 664. ⟶ **The control was about 195px below the fold.**
 *
 * Why the single-property plants did not bite, because each is a thing worth knowing once:
 *
 *   · `minHeight: 0` removed — no effect. A flex item's automatic minimum size (`min-height: auto`
 *     in a column) applies **only while `overflow` is `visible`**, so declaring a scroller here
 *     already zeroes it. The line is KEPT as a statement of intent, not deleted: it is what a
 *     later reader needs if they change the overflow. But it is belt-and-braces.
 *   · `overflowY: 'auto'` removed — no effect either, and this one is a genuine CSS trap:
 *     `overflowX: 'hidden'` is still declared below, and when one axis is `hidden` the other
 *     cannot stay `visible` — it **computes to `auto`**. Measured in the browser: `overflow-y`
 *     read back `auto` with the declaration gone.
 *   · the rail's own `overflow: hidden` put back to `auto` — no effect while this wrapper exists,
 *     because the wrapper bounds the links whatever the parent does.
 *
 * ⟶ So the fix is STRUCTURAL and has redundant guarantees, which is why it is hard to break by
 *   accident — and why the test that guards it measures the toggle's position against the
 *   viewport rather than asserting any of these properties.
 */
export const navScrollStyle: CSSProperties = {
  flex: '1 1 auto',
  minHeight: 0,
  overflowY: 'auto',
  // The rail's own gap, repeated here because this element is now the links' parent.
  display: 'flex',
  flexDirection: 'column',
  // `rowGap`, not `gap`: the folded state sets the same property, and React warns when one state
  // uses the shorthand and the other its part.
  rowGap: '0.1rem',
  // A collapsed rail must not show a horizontal bar while the labels fade out.
  overflowX: 'hidden',
};

/**
 * 🔴 THE COLLAPSED RAIL FITS WITHOUT SCROLLING, BY CONSTRUCTION — message 73 row 5, owner §0d.
 *
 * ## THE MEASUREMENT THAT DECIDED THE SHAPE
 *
 * For `BRANCH_DEPARTMENT_MANAGER` — the broadest of the twelve seeded roles, 90 permission codes —
 * the collapsed rail needs **1678px for 50 destinations and has 663px**. Fifty icons in one column
 * is thirteen pixels a row, which is not a control.
 *
 * ⟶ `grid-auto-flow: column` fills ONE column to the bottom of the scroller and then starts
 *   another, so the rail uses exactly as many columns as this reader's permissions need on this
 *   reader's screen. The office administrator's eighteen stay in one; the branch manager's fifty
 *   take two. ⛔ A number of columns pinned in CSS would be right for one role and wrong for the
 *   other eleven, and would go stale the first time a permission moved.
 *
 * ## ⚠️ `overflowY: hidden` IS WHAT MAKES THE CLAIM CHECKABLE
 *
 * With it `auto`, a grid that did not fit would quietly scroll and the geometry assertion in
 * `message-73-items.spec.ts` would be measuring a scroller that had given up. Hidden, a
 * destination that does not fit is a VISIBLE defect rather than one more scroll.
 *
 * ⛔ AND THE ROW HEIGHT IS A `minmax`, not a fixed figure: the floor is what a finger needs and the
 * ceiling lets a short list breathe rather than crowding at the top of a tall rail.
 */
export const navScrollCollapsedStyle: CSSProperties = {
  ...navScrollStyle,
  /*
   * 🔴 ONE COLUMN — the owner's note 2, and the reversal is argued in `sidebarCollapsedStyle`.
   *
   * It was `gridAutoFlow: 'column'` with `auto-fill` rows, which is what made the rail widen into
   * two and three columns instead of scrolling. ⟶ A single column that scrolls, which is what an
   * icon rail is.
   *
   * ⛔ `justifyItems: 'center'` IS LOAD-BEARING at this width. Each link is a flex row of an icon
   * and a label whose width animates to zero; without centring, a 40px link in a 40px track sits
   * flush to the inline-start and the column reads as ragged while the labels fade.
   */
  display: 'grid',
  gridAutoFlow: 'row',
  gridAutoRows: 'minmax(2.1rem, max-content)',
  justifyItems: 'center',
  alignContent: 'start',
  rowGap: '0.1rem',
  /*
   * ⚠️ `auto`, NOT `hidden`, AND THE FIRST VERSION OF THIS IS THE FINDING. It was `hidden`, which
   * makes `scrollHeight <= clientHeight` true BY DEFINITION on a block that cannot scroll — so the
   * geometry assertion went green over a rail whose extra columns were clipped off a width that
   * never changed. A measurement that stopped measuring, inside the message about exactly that.
   *
   * ⟶ With the rail sizing to its content the columns have somewhere to go, and leaving this
   *   `auto` means that if a reader ever does exceed even the widest rail, they get a scrollbar
   *   rather than a destination that is simply not there. The test reads each LINK'S OWN BOX
   *   against the scroller's, which no overflow setting can fake.
   */
  overflowY: 'auto',
};

/*
 * THE RAIL'S HEADER — the mark, the product's name, and the office you are signed in to.
 *
 * It came back here from the top bar. The note that moved it away said two brand marks stacked
 * diagonally is what the alternative looks like, and that was right — what changed is that there
 * is only ONE now, and the owner named this as its place: *"where the shell names the application
 * (the sidebar header, the login screen, the browser tab title)"*. The approved reference screen
 * is the same arrangement: brand in the rail, where-you-are in the bar.
 */
export const brandStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  color: 'var(--nav-ink)',
  padding: '0 var(--space-2) var(--space-4)',
  marginBottom: 'var(--space-3)',
  borderBottom: '1px solid var(--nav-divider)',
};

/** The section heading above each group of links. */
export const navGroupLabelStyle: CSSProperties = {
  padding: 'var(--space-4) var(--space-2) var(--space-1)',
  fontSize: 'var(--text-xs)',
  fontWeight: 'var(--weight-semibold)' as CSSProperties['fontWeight'],
  /*
   * 🔴 NO `letterSpacing` AND NO `textTransform` — THE SAME ARABIC DEFECT AS THE HOME HEADING,
   * met on the way (195/6). Arabic is cursive and tracking forces its joins apart, so every nav
   * group label in the rail — «العملاء», «المطالبات», «الالتزام» — was drawn with broken
   * ligatures. ⛔ There is no correct amount of tracking for joined script, so it goes rather
   * than shrinking. And `uppercase` did nothing in Arabic while shouting in English, which is one
   * declaration giving the two languages different emphasis.
   */
  color: 'var(--nav-ink-muted)',
};

/*
 * The same heading, now as a <summary>. `display` is deliberately left alone:
 * <summary> is `display: list-item`, and overriding it (to flex, say, for a
 * count badge on the end) REMOVES the disclosure marker in Chrome. Keeping the
 * marker is worth more than the badge — the browser draws it, and it points
 * the correct way under `dir="rtl"` with no work from us, which a
 * hand-rolled chevron would not. Focus comes from globals.css's single
 * `:focus-visible` rule.
 */
export const navGroupSummaryStyle: CSSProperties = {
  ...navGroupLabelStyle,
  cursor: 'pointer',
  // `outside` (the default for a list-item) puts the marker in the margin,
  // where it clips against the rail edge in RTL and forces an indent so deep
  // that the group's own items end up further LEFT than their heading —
  // hierarchy read backwards. `inside` makes the marker the first inline box,
  // so the heading starts just after it and navGroupItemsStyle can sit a
  // hair further in, which is the way round a reader expects.
  listStylePosition: 'inside',
  // A group header is not a text selection target — double-clicking one to
  // open it should not leave the label highlighted.
  userSelect: 'none',
};

/** Holds a group's links, indented just past its heading text so the nesting
 *  reads as nesting. */
export const navGroupItemsStyle: CSSProperties = {
  paddingInlineStart: 'var(--space-3)',
};

/** Wraps the search field. Full-bleed inside the rail's own padding. */
export const navSearchWrapStyle: CSSProperties = {
  padding: '0 var(--space-2)',
  marginBottom: 'var(--space-3)',
};

/*
 * The app's standard control surface on the navy rail, rather than a
 * transparent input tinted with `--nav-ink`. Two reasons, both measured
 * rather than aesthetic: `--surface-card` is the ground the global
 * `::placeholder` colour (`--ink-muted`) was contrast-checked against in
 * both themes, and a transparent input would need a border token of its own
 * to clear WCAG 1.4.11 against the gradient — the same problem the auth card
 * hit, which took `--ink-muted` at 4.99:1 to solve.
 */
export const navSearchInputStyle: CSSProperties = {
  width: '100%',
  fontSize: 'var(--text-sm)',
  padding: 'var(--space-2) var(--space-3)',
};

/** The "N matches" / no-results line under the field. */
export const navSearchStatusStyle: CSSProperties = {
  padding: 'var(--space-1) var(--space-2) 0',
  fontSize: 'var(--text-xs)',
  color: 'var(--nav-ink-muted)',
};

/*
 * A RAIL LINK, WITH ITS ICON.
 *
 * TWO THINGS CHANGED AND BOTH ARE CORRECTIONS RATHER THAN RESTYLINGS.
 *
 * `opacity: 0.85` IS GONE. globals.css's own header forbids muting text that way — it composites
 * toward whatever is behind the element, so the rendered colour is one no token declared and axe
 * measures the blend, not the token. These links sat on a gradient, which makes the blend
 * different at the top of the rail from the bottom. Every link now carries full `--nav-ink`
 * (9.58:1), and the ACTIVE one is distinguished by three things that are not brightness: a
 * background, the weight, and the amber marker. That is a stronger distinction than a dimmer
 * neighbour, and it is the one the reference screen makes.
 *
 * THE AMBER MARKER IS LOGICAL, NOT PHYSICAL. The reference spells it `border-right` inside an RTL
 * document, where the rail sits at the screen's right edge — so the marker is on the rail's OUTER
 * edge. `borderInlineStart` reproduces that in both directions: it is the right edge in Arabic and
 * the left edge in English, which is the outer edge either way. A physical `borderLeft` would jump
 * to the inner edge the moment the reader switched language.
 *
 * This is the amber's one job on this surface — a mark, never a ground — and `--accent on
 * --nav-bg` is a declared pairing at 5.48:1.
 */
export const navLinkStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 'var(--space-2)',
  padding: 'var(--space-2) var(--space-3)',
  borderRadius: 'var(--radius-md)',
  /*
   * 🔴 `--text-sm`, WHICH IS THE BOARD'S OWN 13px -- owner decision 199 ruling 2, item 3: «the
   * open rail uses the full height», «4-5 of 20 links are visible».
   *
   * MEASURED IN A BROWSER AT 1400x900 BEFORE CHANGING ANYTHING, because «it looks cramped» is not
   * a finding: the scroll box is 582px of a 900px viewport, and for the OFFICE ADMINISTRATOR --
   * the walk's own reader, with only 18 destinations -- it held 943px of content, so NINE OF
   * EIGHTEEN links needed scrolling. For a branch manager it was 10 of 50.
   *
   * ⟶ `docs/design-system/templates/Main.dc.html` sets its rows at `font-size: 13px` with
   * `min-height: 44px`, and `--text-sm` IS 0.8125rem. So this is the board's value, not a
   * squeeze invented to fit more in. ⛔ And the padding is unchanged: the board's rows are
   * `10px 16px`, which is what `--space-2 --space-3` already is.
   */
  fontSize: 'var(--text-sm)',
  color: 'var(--nav-ink)',
  // LONGHAND, never the `border` shorthand: the active variant overrides only the colour, and
  // React refuses to update a longhand on a rerender when the shorthand is also set.
  borderInlineStartWidth: '3px',
  borderInlineStartStyle: 'solid',
  borderInlineStartColor: 'transparent',
  transition: 'background var(--transition-fast)',
  // Long module names wrap rather than overflow the fixed-width rail.
  overflowWrap: 'anywhere',
};

/** The link's own words, beside its icon. `minWidth: 0` is what lets a long module name wrap
 *  inside the fixed-width rail instead of pushing the icon out of it. */
export const navLinkLabelStyle: CSSProperties = {
  minWidth: 0,
};

export const navLinkActiveStyle: CSSProperties = {
  ...navLinkStyle,
  background: 'var(--nav-item-active)',
  borderInlineStartColor: 'var(--accent)',
  fontWeight: 'var(--weight-semibold)' as CSSProperties['fontWeight'],
};

/**
 * THE ONLY SCROLLER IN THE AUTHENTICATED APP.
 *
 * `minHeight: 0` is load-bearing and is the half that is easy to drop: a flex child's default
 * `min-height: auto` refuses to shrink below its content, so without it this column grows to fit
 * the page and the `overflow-y` never engages — the frame would then be clipped by
 * `shellStyle`'s own `overflow: hidden` and the bottom of every long screen would be unreachable.
 *
 * `data-app-content` is the hook, and it has two readers rather than one: the 64rem block in
 * `globals.css` hands the scroller back to the page on a phone, and the layout resets this
 * element's `scrollTop` on a route change — which the browser used to do for free when the
 * document was the scroller.
 */
export const contentStyle: CSSProperties = {
  flex: '1 1 auto',
  minWidth: 0,
  minHeight: 0,
  overflowY: 'auto',
  background: 'var(--surface-page)',
};

export const sidebarFooterStyle: CSSProperties = {
  /*
   * ⛔ `marginTop: 'auto'` IS GONE. `navScrollStyle`'s `flex: 1 1 auto` is what pushes this to the
   * bottom now, and it does it at every content height — where an `auto` margin only works while
   * there is free space to absorb, which for a broadly-permissioned role there never is. Two
   * siblings both carrying `auto` was the bug; see `sidebarStyle`.
   */
  paddingTop: 'var(--space-3)',
  marginInline: 'var(--space-2)',
  borderTop: '1px solid var(--nav-divider)',
  fontSize: 'var(--text-xs)',
  color: 'var(--nav-ink-muted)',
  flex: 'none',
};

/**
 * The pinned foot of the rail: the Security link and the collapse control, below the scroller.
 *
 * `flex: none` so it keeps its height while `navScrollStyle` takes the rest — without it the
 * footer would be a flex item competing for space with the links and would shrink instead of
 * holding its ground.
 */
export const railFootStyle: CSSProperties = {
  flex: 'none',
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-2)',
};

// Home page — a responsive grid of module entry-point cards.
export const homeGridStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(16rem, 1fr))',
  gap: 'var(--space-4)',
  marginTop: 'var(--space-5)',
};

export const homeCardStyle: CSSProperties = {
  display: 'block',
  border: '1px solid var(--border-default)',
  borderRadius: 'var(--radius-lg)',
  padding: 'var(--space-4)',
  background: 'var(--surface-card)',
  boxShadow: 'var(--shadow-sm)',
  transition:
    'box-shadow var(--transition-fast), border-color var(--transition-fast)',
};

export const homeCardBlurbStyle: CSSProperties = {
  display: 'block',
  marginTop: 'var(--space-1)',
  fontSize: 'var(--text-sm)',
  color: 'var(--ink-secondary)',
};

/**
 * The forced-MFA-enrolment banner in `app/(app)/layout.tsx`.
 *
 * Built on the existing `--warning-*` triple rather than new colours: that trio is already
 * contrast-checked in both themes by the accessibility gate, and an attention strip that invents
 * its own amber is exactly the kind of one-off that gets past the light theme and fails the dark
 * one. It sits inside `contentStyle`, so it inherits the page gutter and needs only its own
 * bottom gap.
 */
export const mfaBannerStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'baseline',
  gap: '0.5rem 0.75rem',
  marginBottom: '1.25rem',
  padding: '0.875rem 1rem',
  background: 'var(--warning-bg)',
  color: 'var(--warning-ink)',
  border: '1px solid var(--warning-border)',
  borderRadius: '0.5rem',
  lineHeight: 1.6,
};

export const mfaBannerTitleStyle: CSSProperties = {
  fontSize: '0.95rem',
  fontWeight: 600,
};

export const mfaBannerBodyStyle: CSSProperties = {
  fontSize: '0.875rem',
};

export const mfaBannerCtaStyle: CSSProperties = {
  fontSize: '0.875rem',
  fontWeight: 600,
  color: 'var(--warning-ink)',
  textDecoration: 'underline',
  // Never `nowrap` on the Arabic string, which is the longer of the two.
  whiteSpace: 'normal',
};

/** Group heading on the home launcher, which now groups what it offers by module. */
/*
 * 🔴 THE HOME SECTIONS' HEADING, REDESIGNED AT THE OWNER'S REQUEST (16 DECEMBER).
 *
 * «الداشبورد تاعت شغلي اليوم بدي تعدلي تصميمها مش عاجبني بدي اياه الخط أكبر تصميم احلى أوضح
 * للمستخدم».
 *
 * ⟶ It was **0.8rem, uppercase, tracked and muted** — an eyebrow label, which is a Latin editorial
 *   convention for a line nobody is meant to read. «شغلي اليوم» is the name of the thing a broker
 *   opens the product to see, and it was set smaller than the body text under it.
 *
 * 🔴 AND `letterSpacing` ON AN ARABIC HEADING IS A TYPOGRAPHIC DEFECT, NOT A STYLE CHOICE — which
 * is the finding worth keeping. Arabic is CURSIVE: its letters join, and tracking forces the joins
 * apart, so «شغلي اليوم» was being drawn with its ligatures broken. That is invisible to every
 * gate here and to anybody reading the screen in English. ⛔ It is removed rather than reduced:
 * there is no correct amount of tracking for joined script.
 *
 * ⚠️ `textTransform: 'uppercase'` GOES WITH IT, for a quieter reason: Arabic has no case, so the
 * declaration did nothing on the Arabic screen and SHOUTED on the English one — the two languages
 * were being given different emphasis from one line of CSS.
 *
 * ⛔ AND THE SIZE IS A TOKEN NOW. `0.8rem` and `600` were literals beside a scale that already has
 * `--text-xl` and `--weight-semibold`; `check:design-tokens` holds the rest of this file to them.
 */
export const homeGroupHeadingStyle: CSSProperties = {
  fontSize: 'var(--text-xl)',
  fontWeight: 'var(--weight-semibold)' as CSSProperties['fontWeight'],
  color: 'var(--ink-primary)',
  margin: 0,
};

/**
 * The heading line of a home section — the name on one side, the count on the other.
 *
 * ⚠️ THE COUNT IS A FIGURE WITH NO WORD, which is this product's own convention rather than a new
 * one: `Tabs` renders a `count` beside every tab label exactly this way, so a reader has already
 * met it. ⛔ No Arabic was written for it — a number beside «شغلي اليوم» says how much work there
 * is without a sentence, and a sentence here would need her.
 */
export const homeSectionHeadStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  /*
   * ⚠️ `flex-start`, NOT `space-between`, AND THE SCREENSHOT IS WHY. With the two pushed apart the
   * count sat at the far end of a full-width row — eight hundred pixels from the words it counts,
   * so it read as a figure about the page rather than about «شغلي اليوم».
   */
  justifyContent: 'flex-start',
  gap: 'var(--space-3)',
  flexWrap: 'wrap',
};

/** The count beside a home section's name. */
export const homeSectionCountStyle: CSSProperties = {
  paddingInline: 'var(--space-3)',
  paddingBlock: 'var(--space-1)',
  borderRadius: 'var(--radius-full)',
  background: 'var(--surface-sunken)',
  color: 'var(--ink-secondary)',
  fontSize: 'var(--text-sm)',
  fontWeight: 'var(--weight-semibold)' as CSSProperties['fontWeight'],
  fontVariantNumeric: 'tabular-nums',
};

/* ==========================================================================================
 * THE COLLAPSIBLE RAIL AND ITS ANIMATED GROUPS — owner message 65 §3, decision 183 ruling 5.
 *
 * Matched against `docs/design-system/components/Sidebar/preview.html` and the `.ws-rail-*`
 * rules in `bundle.css`.
 *
 * ## 🔴 WHY THE GROUPS STOPPED BEING `<details>`, AND WHAT THAT COST
 *
 * `navGroupSummaryStyle`'s own comment above argued FOR `<details>`, and the argument was good:
 * the browser draws the disclosure marker, *«and it points the correct way under `dir="rtl"` with
 * no work from us, which a hand-rolled chevron would not»*.
 *
 * ⛔ BUT A `<details>` GROUP CANNOT BE ANIMATED. Its content is `display: none` while closed, and
 * no transition runs on `display`. Message 65 §3 asks for the groups to open in about 320ms, and
 * the design system's own `.ws-rail-items` does it with `grid-template-rows: 0fr -> 1fr` — which
 * needs the content to be IN the layout the whole time.
 *
 * ⟶ So it is a button plus a region now, which is the standard disclosure pattern:
 *   `aria-expanded` on the control, `aria-controls` pointing at the region, and the region
 *   labelled by the control. That is not a downgrade in semantics — it is the same semantics
 *   written out instead of inferred.
 *
 * ⚠️ AND THE COST THE OLD COMMENT NAMED IS REAL AND IS PAID IN JS, NOT CSS. The chevron's closed
 * rotation has to point toward the inline-start edge, and that is the opposite sign in Arabic.
 * There is no direction-aware `rotate()`, so `AppNav` reads the active language — which it
 * already has — and passes the sign. ⛔ A `[dir="rtl"]` selector in `globals.css` would have
 * worked too and would have put one component's chevron into the global stylesheet.
 * ========================================================================================== */

/** The rail when the reader has collapsed it: icons only, no words. */
export const sidebarCollapsedStyle: CSSProperties = {
  ...sidebarStyle,
  /*
   * 🔴 THE COLLAPSED RAIL SIZES TO ITS CONTENT — message 73 row 5, owner §0d.
   *
   * It was `flex: 0 0 var(--sidebar-width-collapsed)` with the same value as `width`: ONE column,
   * fixed, whatever the reader's permissions. Measured for the broadest of the twelve seeded
   * roles, that is 1678px of links in a 663px scroller — thirty-two destinations below the fold,
   * and `toBeVisible()` cannot see it because a scrolled-out element still has a box.
   *
   * ⟶ The links flow into as many columns as they need (`navScrollCollapsedStyle`), and the rail
   *   is as wide as they come to. The token becomes a FLOOR: the office administrator's eighteen
   *   still make one column of exactly the width this rail has always had.
   *
   * ⛔ AND A CEILING, because «as wide as it needs» has to stop somewhere: a reader who could
   *   reach every destination on a short screen would otherwise get a rail wider than the content
   *   beside it. At the ceiling the scroller is allowed to scroll again — which is a worse rail
   *   and a better failure than a destination silently clipped.
   */
  /*
   * 🔴 ONE COLUMN, FIXED — AND THIS REVERSES MESSAGE 73 ROW 5 BY THE OWNER'S OWN INSTRUCTION.
   *
   * Everything above this comment is the reasoning for the multi-column rail, and it is kept
   * because the problem it describes is real: the broadest seeded role has 1678px of links in a
   * 663px scroller. ⟶ What that reasoning got wrong is the remedy. Growing the rail to three
   * columns to avoid a scrollbar produced the 248px and 216px she measured on 22 December and
   * read as «the collapsed menu is not collapsed».
   *
   * ⟶ HER ANSWER IS ONE ICON COLUMN AT ~56px, and the clipping is solved the way a single column
   *   must solve it: the scroller SCROLLS. `navScrollCollapsedStyle`'s own note already conceded
   *   that outcome at the ceiling — «a worse rail and a better failure than a destination silently
   *   clipped» — and this makes it the ordinary state rather than the edge.
   *
   * ⛔ AND THE RAIL'S OWN INLINE PADDING DROPS TO `--space-2` HERE, which is the last 16px of the
   * 56: 16px icon + the link's 2×12 + 2×8 = 56 exactly. The link's padding is untouched, because
   * that is the target a finger presses.
   */
  flex: '0 0 var(--sidebar-width-collapsed)',
  width: 'var(--sidebar-width-collapsed)',
  /*
   * ⚠️ THE WHOLE SHORTHAND, NOT `paddingInline` — and `style-shorthand-conflict.test.ts` refused the
   * first draft BY NAME: this object spreads `sidebarStyle`, which carries `padding:
   * var(--space-3)`, and a longhand beside an inherited shorthand is the React warning that gate
   * exists for. ⟶ Block stays 12px, inline becomes 8px, in one declaration.
   */
  padding: 'var(--space-3) var(--space-2)',
};

/**
 * The width transition, applied to both states.
 *
 * ⚠️ SEPARATE FROM THE TWO STYLE OBJECTS so the same declaration cannot drift between them. It
 * transitions `flex-basis` AND `width`, because the rail sets both — a transition on one of a
 * pair that always move together animates half the change and reads as a jump.
 */
export const railWidthTransition: CSSProperties = {
  transition: 'flex-basis var(--transition-open), width var(--transition-open)',
};

/** A group's heading, now a real control. Keeps `navGroupLabelStyle`'s typography exactly. */
export const navGroupButtonStyle: CSSProperties = {
  ...navGroupLabelStyle,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 'var(--space-2)',
  width: '100%',
  background: 'none',
  border: 0,
  font: 'inherit',
  // `navGroupLabelStyle` carries the size, weight, tracking and colour; `font: inherit` above
  // would otherwise throw all four away, which is the one hazard of the `font` shorthand.
  fontSize: 'var(--text-xs)',
  fontWeight: 'var(--weight-semibold)' as CSSProperties['fontWeight'],
  /* 🔴 The tracking and the case go here too — see `navGroupLabelStyle`, whose values this
     mirrors. A mirror that kept them would have put the defect back on the collapsible groups. */
  color: 'var(--nav-ink-muted)',
  textAlign: 'start',
  cursor: 'pointer',
  // A group header is not a text selection target.
  userSelect: 'none',
  transition: 'opacity var(--transition-base)',
};

/**
 * The animated region holding a group's links.
 *
 * `grid-template-rows: 0fr` collapses the row to nothing while the child stays in the layout, so
 * the transition to `1fr` has two real values to move between. ⛔ `height: 0 -> auto` does not
 * animate at all, and a `max-height` guess is a number that is wrong for every group but one.
 */
export const navGroupRegionStyle: CSSProperties = {
  display: 'grid',
  gridTemplateRows: '0fr',
  /*
   * 🔴 `visibility` IS NOT DECORATION HERE, AND THE WHOLE SUITE FOUND THAT OUT.
   *
   * `grid-template-rows: 0fr` plus `overflow: hidden` CLIPS the links — it does not hide them.
   * The parent's row has no height; each child keeps its own, and the clipping only stops them
   * PAINTING. So a closed group's links were still `visible` to the browser, and nine existing
   * sidebar tests failed on `toBeHidden()` with «14 × locator resolved to <a href="/leads">».
   *
   * ⚠️ AND THOSE TESTS WERE RIGHT ABOUT SOMETHING REAL, not merely about `<details>`. A link that
   * is clipped but visible is a link a screen reader reads out and a find-in-page lands on. The
   * old `<details>` gave `display: none` for free and nobody had to think about it.
   *
   * ⟶ `visibility` is in the transition list on purpose. It is a DISCRETE property: going to
   *   `visible` applies at once, so the group's content is there for the whole opening slide;
   *   going to `hidden` waits out the duration, so the closing slide is not an instant blank.
   *   One declaration gets both directions right, which a `setTimeout` would not.
   */
  visibility: 'hidden',
  transition:
    'grid-template-rows var(--transition-open), visibility var(--transition-open)',
};

export const navGroupRegionOpenStyle: CSSProperties = {
  ...navGroupRegionStyle,
  gridTemplateRows: '1fr',
  visibility: 'visible',
};

/** The inner wrapper. `overflow: hidden` is what makes a `0fr` row actually hide its content. */
export const navGroupRegionInnerStyle: CSSProperties = {
  overflow: 'hidden',
  paddingInlineStart: 'var(--space-3)',
};

/** The collapse control, pinned to the foot of the rail like the design system's own. */
/*
 * THE COLLAPSE CONTROL — and it is a labelled button now, not a bare 36px chevron.
 *
 * The board (`docs/design-system/templates/Main.dc.html`) draws it as a full-width bordered
 * control carrying the words «طيّ القائمة» at a 44px minimum, and three separate things were
 * wrong with the old one, all of them reasons the owner could not find it:
 *
 *   1. ⛔ `marginBlockStart: 'auto'` — the second of the two competing `auto` margins. Gone;
 *      `railFootStyle` holds it now. (See `sidebarStyle` for what the pair did.)
 *   2. ⚠️ 2.25rem is 36px, UNDER the 44px touch floor every other control in these templates
 *      clears. A control that is hard to hit is a control that gets reported as not working.
 *   3. 🔴 It had no visible text at all — only a chevron, with the words in `aria-label` and
 *      `title`. So a sighted reader scanning the rail for «طيّ القائمة» found nothing, which is
 *      precisely the report. ⟶ The label is on screen, and `railToggleLabelStyle` fades it with
 *      the rest when the rail narrows, leaving the chevron as the affordance.
 *
 * ⛔ Still no `aria-expanded`: that attribute describes a control revealing its OWN related
 * content, and this one changes the width of the thing it is inside. The two names are the state.
 */
export const railToggleStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 'var(--space-2)',
  border: '1px solid var(--nav-divider)',
  background: 'transparent',
  color: 'var(--nav-ink-muted)',
  borderRadius: 'var(--radius-md)',
  padding: 'var(--space-2)',
  minBlockSize: '2.75rem',
  cursor: 'pointer',
  font: 'inherit',
  fontSize: 'var(--text-sm)',
  flex: 'none',
  inlineSize: '100%',
  textAlign: 'start',
};

/** The toggle's own words, fading with the rail exactly as a nav item's label does. */
export const railToggleLabelStyle = (collapsed: boolean): CSSProperties => ({
  opacity: collapsed ? 0 : 1,
  whiteSpace: 'nowrap',
  transition: 'opacity var(--transition-open)',
});

/**
 * A label that fades out when the rail collapses.
 *
 * ⚠️ `opacity` HERE IS NOT THE MUTING DEFECT `check:opacity-muting` REFUSES. That one takes a
 * colour token and multiplies it, leaving text at an unmeasured contrast a reader still has to
 * read. This goes to ZERO and takes `pointer-events` and `visibility` with it: the text is GONE,
 * not dimmed, and nothing is left for anybody to squint at.
 */
export const navLabelHiddenStyle: CSSProperties = {
  /*
   * 🔴 `display: none`, AND THE PREVIOUS VALUE IS THE WHOLE OF ITEM 2's DEFECT.
   *
   * This read `opacity: 0; visibility: hidden`, which hides a label and LEAVES IT IN THE LAYOUT.
   * The collapsed rail is `--sidebar-width-collapsed`, 4.5rem, and `navLinkStyle` carries
   * `overflowWrap: anywhere` so that long module names wrap instead of overflowing — so inside a
   * 72px column every hidden Arabic label wrapped to five or six lines and made its row about
   * 200px tall.
   *
   * ⟶ So `docs/message-72-shots/baseline-rail-collapsed.png` was NOT «the rail renders one
   * destination». Every destination was rendered, with its icon and its href, stacked in a column
   * roughly 3,600px long inside a 604px scroller. The reader saw the first one and had no way of
   * knowing the rest were below it, because an icon column gives no hint that it scrolls.
   *
   * ⚠️ AND NOTHING COULD HAVE CAUGHT IT. Every link was in the DOM, visible to `toBeVisible()`
   * (Playwright scrolls to it first), present in the accessibility tree, and correct in the
   * source. It is only wrong as a PICTURE, which is what decision 199 is for.
   *
   * ⛔ THE FADE IS GONE WITH IT, deliberately. `display` cannot be transitioned, so the label now
   * disappears at once rather than over `--transition-base`. A rail that works without its fade
   * beats a fade on a rail that cannot be navigated, and the width animation still carries the
   * movement.
   */
  display: 'none',
};

/** The same label while the rail is open. Declared so the transition exists in both directions. */
export const navLabelShownStyle: CSSProperties = {
  transition: 'opacity var(--transition-base)',
};

/**
 * THE OFFICE NAME IN THE TOP BAR — owner message 65 §3.
 *
 * It sits after the breadcrumb and before the trailing group, so the bar reads *where you are*
 * then *whose office this is* then *your controls*. `marginInlineStart: auto` is deliberately NOT
 * here: that would push it against the trailing group, and the breadcrumb already has
 * `minWidth: 0` with `overflow: hidden`, so the office name is what stops a long crumb trail
 * running into the bell.
 */
export const navbarOfficeStyle: CSSProperties = {
  color: 'var(--nav-ink)',
  fontSize: 'var(--text-sm)',
  fontWeight: 'var(--weight-semibold)' as CSSProperties['fontWeight'],
  whiteSpace: 'nowrap',
  flex: 'none',
  paddingInline: 'var(--space-3)',
  // A hairline between «where you are» and «whose office», so the two do not read as one phrase.
  borderInlineStart: '1px solid var(--nav-divider)',
};

/**
 * The rail element itself, in whichever state it is in, with its width transition.
 *
 * ⚠️ A FUNCTION RATHER THAN A SPREAD AT THE CALL SITE, and `inline-styles.py` is why: it counts
 * `style={{ … }}` in a `.tsx` and deliberately does not read a `*.styles.ts`, so composing here
 * is what keeps the rail out of a budget that may only fall. The three objects §3 first wrote
 * inline took SCREEN_BUDGET 1042 -> 1045 and this is where they went instead.
 */
export function railStyle(collapsed: boolean): CSSProperties {
  return {
    ...(collapsed ? sidebarCollapsedStyle : sidebarStyle),
    ...railWidthTransition,
  };
}

/**
 * A chevron's rotation.
 *
 * `Icon`'s `chevron` points toward the inline-end in LTR (`m9 18 6-6-6-6`), so:
 *   · a GROUP heading is 90deg when open — pointing down at its items — in both directions, and
 *     `closedDeg` when shut, which has to be the opposite sign in Arabic;
 *   · the RAIL toggle points at the edge the rail will move toward, which is `closedDeg` when it
 *     is already collapsed and the other way round when it is open.
 *
 * ⚠️ THE SIGN COMES FROM THE CALLER, which has the language. There is no direction-aware
 * `rotate()` in CSS, and a `[dir="rtl"]` rule in `globals.css` would put one component's chevron
 * into the global stylesheet. `navGroupSummaryStyle`'s own comment above records that the
 * browser's `<details>` marker did this for free — this is the work that replaced it.
 */
export function chevronStyle(deg: number, slow = false): CSSProperties {
  return {
    transform: `rotate(${deg}deg)`,
    transition: `transform ${slow ? 'var(--transition-open)' : 'var(--transition-base)'}`,
  };
}

/* ==========================================================================================
 * THE HOME SCREEN'S THREE LAYERS — owner decisions 182 and 183.
 *
 * `homeCardStyle` / `homeGridStyle` above are the OLD launcher's and are kept, because the
 * destination catalogue still renders cards on no screen — ⚠️ measured: they are read by nothing
 * after this change, and `check:dead-helpers` is what will say so. They are left for that gate to
 * report rather than removed in the same commit that removes their only caller, so the removal is
 * a decision somebody takes on purpose.
 * ========================================================================================== */

/** One of the three layers. */
export const homeSectionStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-3)',
  marginBlockStart: 'var(--space-5)',
};

/**
 * The figures.
 *
 * ⚠️ `auto-fit` WITH A FLOOR rather than a fixed column count, the same reasoning `Tiles` records:
 * a reader who may read one figure must not get a row with two holes in it where the two they
 * cannot read would have been.
 */
export const homeKpiRowStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(14rem, 1fr))',
  gap: 'var(--space-3)',
};

/** «ابدأ جديد» — a row of ordinary links, wrapping on a narrow screen. */
export const homeCreateRowStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'var(--space-3)',
};

/**
 * A record crumb that OPENS — owner message 66 §6.
 *
 * ⚠️ UNDERLINED ON HOVER ONLY, not always: a trail of four always-underlined links in a top bar
 * reads as a sentence with every word emphasised. The colour is the rail's own `--nav-ink`
 * rather than `--ink-brand`, because this sits on the navy bar and the brand ink is a
 * content-surface token — the same measurement `check:raw-controls`' `CHROME_SITES` records for
 * `Button`'s four variants.
 */
export const crumbLinkStyle: CSSProperties = {
  color: 'var(--nav-ink)',
  textDecoration: 'none',
};
