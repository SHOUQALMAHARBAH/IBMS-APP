import type { CSSProperties } from 'react';
import { dateFieldInput } from './design-system.styles';

/**
 * ONE APPEARANCE FOR A FIELD'S ERROR SENTENCE — OWNER DECISION 172.
 *
 * `Field` has rendered an error `<p>` with this exact object since it was written, and `FieldError`
 * — extracted so the hand-rolled `<label>` + `<input>` forms on the demo path can carry her
 * sentences without being rewritten around `Field` — needs the identical one. Two copies of one
 * appearance is the thing `check:inline-styles` exists to measure, and it caught the second copy
 * immediately: `UI_BUDGET` went 127 → 128, and that budget may only FALL.
 *
 * ⟶ So the declaration moved here rather than being duplicated, which takes the count DOWN by one
 * instead of up by one. A `*.styles.ts` module is deliberately not counted by that gate: its own
 * header says moving a declaration out of a component and into a shared `CSSProperties` constant is
 * exactly the migration it measures, so counting the destination would make progress invisible.
 *
 * ⛔ `--danger-ink` and not a literal: `check:literal-colours` refuses one, and the token is what
 * carries a value that meets contrast in BOTH themes.
 */
export const fieldErrorStyle: CSSProperties = {
  fontSize: 'var(--text-xs)',
  color: 'var(--danger-ink)',
  /*
   * OWNER DECISION 176 RULING 2 — «مُعلَم على الخانات الغلط», and NOT BY COLOUR ALONE.
   *
   * Her clarification requires the wrong field to be MARKED, and the two markings that existed were
   * both colour: this sentence's `--danger-ink` and the control's `--danger-border`. A reader who
   * cannot distinguish those sees an unremarkable paragraph under an unremarkable box.
   *
   * ⟶ A BAR on the inline-start edge is a SHAPE, so the marking survives any colour vision and any
   * monochrome print. `marginInlineStart` is deliberately absent: the bar hugs the control's own
   * edge, and `padding` is what separates it from the words. ⛔ `Inline` rather than `Left`, because
   * this ships on an Arabic-first screen and a left bar would sit on the wrong side in RTL.
   *
   * ⛔ And no word is added. The non-colour cue is geometry; inventing «خطأ:» as a prefix would be
   * composing Arabic she did not give, on top of thirty-four sentences she did.
   */
  borderInlineStart: '2px solid var(--danger-border)',
  paddingInlineStart: 'var(--space-2)',
};

/**
 * THE ECHO UNDER A DATE OR MONTH CONTROL — one declaration for both.
 *
 * `DateEcho` stated these two properties inline and `MonthEcho` was about to state them again,
 * which is the private-`Stat` class this product closed over six screens in one message. They are
 * read one under the other on the same form, which is exactly where a drift of one property shows.
 */
export const echoStyle: CSSProperties = {
  minHeight: '1.5em',
  fontSize: 'var(--text-xs)',
  color: 'var(--ink-secondary)',
};

/**
 * The row a date control occupies: the product's own text box, then the calendar button.
 *
 * ## 🔴 WHAT THIS REPLACES — WALK PATTERN ن٧, AND THE MEASUREMENT IS KEPT
 *
 * Until 22 December a date was `<input type="date">` with the reader's own three words drawn OVER
 * it while empty (`datePlaceholderWrap` + `datePlaceholderText`). Those two declarations are gone
 * because there is no overlay any more — the box is a text input and its `placeholder` is a real
 * one — but the finding that shaped them is worth more than the code was:
 *
 * ⚠️ **`::-webkit-calendar-picker-indicator` DOES NOT MIRROR.** Measured in Chromium on a bare
 * `<input type="date">` rendered twice, once under `dir="ltr"` and once under `dir="rtl"`: the two
 * element screenshots are byte-identical — segments at the PHYSICAL left, indicator at the
 * PHYSICAL right, in both directions. An overlay reserving its gap with `insetInlineEnd` therefore
 * resolved backwards in Arabic and `/audit-trail` read «📅هر/يوم/سنة».
 *
 * ⟶ That whole class of defect is unreachable now: the visible control is an ordinary text input,
 *   which mirrors like everything else in the product, and the one native date input left draws
 *   nothing at all.
 */
export const dateBoxRow: CSSProperties = {
  /*
   * 🔴 `block`, NOT `flex` — AND `check:every-route-both-themes` IS WHAT SETTLED IT.
   *
   * The first draft laid the box and the button out as a FLEX ROW, which read fine and cost the
   * field 2.25rem plus a gap inside filter cells that were already at their minimum. The gate
   * measured it: **«/audit-trail [crushed] input[from] is 108px wide, under 120px»**, four
   * controls on two screens, in a budget whose own message says a screen leaves the list by
   * being fixed rather than declared.
   *
   * ⟶ The button is positioned INSIDE the box instead, at the inline end, with the input
   *   reserving room for it in its own padding. The field keeps every pixel it had and no filter
   *   bar moved.
   *
   * ⚠️ `position: relative` is therefore load-bearing twice over: it is what both the button and
   * the invisible picker are positioned against.
   *
   * ## 🔴 AND `direction: 'ltr'` IS THE REPAIR FOR WALK 2 ROW 30 — «1990-05-10» READ «0-05-10»
   *
   * The paragraph above this one claimed the mirrored-indicator class of defect was «unreachable
   * now», and every clause of it was true about the native input. ⛔ The conclusion did not hold,
   * because the two halves of the reservation resolve against TWO DIFFERENT DIRECTIONS:
   *
   *   · the BUTTON is `insetInlineEnd`, resolved against THIS element — which inherits the page's
   *     `dir="rtl"`, so inline-end is the physical LEFT;
   *   · the BOX reserves its room with `paddingInlineEnd`, resolved against the INPUT — which is
   *     pinned `direction: ltr` so a half-typed `2026-` does not rewrite itself, so inline-end is
   *     the physical RIGHT.
   *
   * ⟶ Room reserved on the right, glyph drawn on the left, and the value `textAlign: left` under
   *   it. The first three characters of every date in the product sat behind the calendar.
   *
   * ⛔ NOT FIXED BY A PHYSICAL `right`, which would state the same fact twice and leave the next
   * reader to find out which of the two wins. The row carries the SAME direction as the value it
   * frames — the box, the button and the invisible picker are all about a `YYYY-MM-DD` string —
   * so logical and physical agree inside it and the mirroring argument above is restored rather
   * than contradicted. ⚠️ The LABEL and the ECHO are outside this span and keep the page's own
   * direction, which is what that paragraph already requires.
   */
  position: 'relative',
  display: 'block',
  direction: 'ltr',
};

/**
 * The box the reader types into — `dateFieldInput` plus the room the button takes.
 *
 * ⚠️ `minWidth: 0` BECAUSE IT IS A FLEX CHILD. Without it an input's default intrinsic width
 * wins over `flex: 1` and the button is pushed out of a narrow filter cell.
 */
export const dateBoxTextInput: CSSProperties = {
  ...dateFieldInput,
  /*
   * ⚠️ ROOM FOR THE BUTTON, RESERVED IN THE PADDING rather than taken from the width. `2.5rem`
   * is the button's 2.25rem plus the 0.25rem it is inset by, so a long value stops before the
   * glyph instead of running under it.
   */
  paddingInlineEnd: '2.5rem',
  width: '100%',
  /*
   * ⚠️ PHYSICALLY LEFT-ALIGNED, AND `direction: ltr`, which is the one thing this control
   * keeps from the old design. The value is `YYYY-MM-DD` — digits and hyphens, no letters — and
   * under `dir="rtl"` the bidi algorithm puts the trailing hyphen of a half-typed `2026-` on the
   * wrong side, so the box appears to rewrite itself as the reader types. ⚠️ The LABEL above it
   * and the ECHO below it are both in the page's own direction; only the digits are pinned.
   */
  direction: 'ltr',
  textAlign: 'left',
};

/**
 * The calendar button. Square, the same height as the box beside it.
 *
 * ⚠️ `flex: '0 0 auto'` so it never shrinks under a long placeholder, and the emoji inside is
 * `aria-hidden` with the accessible name on the button itself — a screen reader announcing
 * «calendar emoji» is the control naming its glyph rather than its act.
 */
export const dateBoxCalendarButton: CSSProperties = {
  /*
   * ⚠️ BOX METRICS ONLY — ⛔ NOT ONE COLOUR, and that is load-bearing. `Button` paints itself
   * through the `--btn-fill` / `--btn-border` / `--btn-ink` mechanism, and a `style` prop is
   * spread AFTER its own declarations: a `background` here would win over the variable and the
   * hover state would stop working — silently, on the one button that now sits beside every date
   * in the product. ⟶ The square shape is all this contributes.
   */
  position: 'absolute',
  insetInlineEnd: '0.25rem',
  insetBlockStart: '50%',
  transform: 'translateY(-50%)',
  width: '2rem',
  minWidth: '2rem',
  minHeight: '2rem',
  paddingInline: 0,
  lineHeight: 1,
};

/**
 * The browser's calendar, rendered and invisible.
 *
 * ⛔ NOT `display: none` AND NOT `visibility: hidden`. `showPicker()` throws `InvalidStateError`
 * on an element that is not being rendered, so the one thing this style may not do is the obvious
 * thing. ⟶ Zero opacity over the button's own box, out of the tab order, `pointer-events: none`
 * so the button underneath takes every click.
 */
export const dateBoxPicker: CSSProperties = {
  position: 'absolute',
  insetInlineEnd: '0.25rem',
  insetBlockStart: '50%',
  transform: 'translateY(-50%)',
  width: '2rem',
  height: '2rem',
  opacity: 0,
  pointerEvents: 'none',
  border: 0,
  padding: 0,
};

/**
 * A date FIELD's own cell on a stacked form — walk finding A17.
 *
 * 🔴 `DateBox` is `width: 100%` and that is right: it has to fill a filter cell, and
 * `dateBoxRow`'s own header records the 108px crush that settled its layout. ⚠️ On a STACKED
 * form the container is the form, so a ten-character date stretched the whole 26rem — a box four
 * times wider than anything that can be typed into it, which is her «the date field sized».
 *
 * ⛔ THE PRIMITIVE IS NOT CHANGED. A max width inside `DateBox` would reach every filter bar in
 * the product and undo the measurement above; the room a field needs is the SITE's question.
 */
export const dateFieldCellStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-1)',
  maxInlineSize: '11rem',
};

/* ---- the revocation checklist (walk finding S5) ------------------------------------------ */

/**
 * ⛔ NO BULLETS. A revocation checklist is a record an auditor reads, and the browser's own dots
 * made it a bulleted paragraph.
 */
export const revocationChecklistStyle: CSSProperties = {
  listStyle: 'none',
  margin: 0,
  padding: 0,
  display: 'grid',
  gap: 'var(--space-1)',
};

/** State · name · act, in that order — the state is what a reader scans the column for. */
export const revocationChecklistRowStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'minmax(5rem, auto) 1fr auto',
  alignItems: 'center',
  gap: 'var(--space-2)',
};

/** ⚠️ `--ink-secondary` rather than opacity — `globals.css` forbids muting text with opacity. */
export const revocationChecklistStateStyle: CSSProperties = {
  color: 'var(--ink-secondary)',
  fontSize: 'var(--text-xs)',
};

export const requiredMarkStyle: CSSProperties = {
  color: 'var(--danger-ink)',
  marginInlineStart: '0.15rem',
};

/** A telephone number keeps its own order and still sits at the reader's side of the box. */
export const phoneInputStyle = (rtl: boolean, own?: CSSProperties): CSSProperties => ({
  ...own,
  textAlign: rtl ? 'right' : 'left',
});
