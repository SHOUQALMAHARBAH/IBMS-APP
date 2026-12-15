import type { CSSProperties } from 'react';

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
  fontSize: 'var(--text-xs)',
  color: 'var(--ink-secondary)',
};

/**
 * The frame a date control's own placeholder is positioned against — message 73 row 1.
 *
 * ⚠️ `display: block` AND NOT `inline-block`: the input inside is `width: 100%`, and an
 * inline-block wrapper would shrink to its content and take the field off the grid line its
 * `FilterBar` put it on.
 */
export const datePlaceholderWrap: CSSProperties = {
  position: 'relative',
  display: 'block',
};

/**
 * The words themselves, over the empty control.
 *
 * ⛔ `pointerEvents: 'none'` is load-bearing: without it the overlay eats the click that opens the
 * browser's own date picker, which would trade an English placeholder for a control that does not
 * open. ⚠️ And the colour is `--ink-muted`, the same token every other placeholder in the product
 * uses, so this reads as a placeholder rather than as a value.
 */
export const datePlaceholderText: CSSProperties = {
  position: 'absolute',
  /*
   * 🔴 PHYSICAL `left`/`right`, AND THAT IS THE WHOLE FIX — message 73-b row 22.
   *
   * This reserved its gap with `insetInlineEnd: '2rem'`, which MIRRORS, against a calendar
   * indicator that does NOT. Measured in Chromium on a bare `<input type="date">` rendered twice,
   * once under `dir="ltr"` and once under `dir="rtl"`: **the two element screenshots are
   * byte-identical** — the date segments sit at the PHYSICAL left (15px) and
   * `::-webkit-calendar-picker-indicator` at the PHYSICAL right (~18px from that edge) in BOTH
   * directions. The control does not mirror itself.
   *
   * ⟶ So in Arabic the logical pair resolved backwards: `insetInlineStart` put the words 12px
   *   from the RIGHT, directly under the icon, and the 2rem gap was reserved on the LEFT where
   *   there is no icon. `/audit-trail`'s two date boxes read «📅هر/يوم/سنة», the first glyph
   *   under the glyph — and the defect was in the one declaration every date in the product reads.
   *
   * ⛔ AND IT IS NOT FIXED BY RESERVING 2rem ON BOTH SIDES, which would be direction-proof and
   *   wrong: the native segments start at the field's own `var(--space-3)` padding, so an overlay
   *   indented further would JUMP leftwards the moment a reader types a date.
   *
   * ⚠️ This is the recorded `transform-origin` class — a logical property paired with a box the
   *   user agent lays out physically. The overflow rules below still cut a longer word set
   *   cleanly rather than drawing it over the icon.
   */
  left: 'var(--space-3)',
  right: '2rem',
  /*
   * ⚠️ AND THE WORDS ARE PHYSICALLY LEFT-ALIGNED, for the same measurement: they stand in for
   * the native segments, which are at the physical left in both directions. `textAlign: 'start'`
   * would flip them to the right in Arabic and re-create the collision inside the clear box.
   */
  textAlign: 'left',
  insetBlockStart: '50%',
  transform: 'translateY(-50%)',
  pointerEvents: 'none',
  color: 'var(--ink-muted)',
  fontSize: 'var(--text-sm)',
  whiteSpace: 'nowrap',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
};
