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
};
