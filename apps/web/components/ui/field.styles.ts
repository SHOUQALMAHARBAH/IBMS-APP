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
