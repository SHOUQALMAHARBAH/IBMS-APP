import type { CSSProperties } from 'react';

/**
 * `/complaints` — the layout this screen improvises, hoisted out of the JSX.
 *
 * WHY A MODULE AND NOT `style={{}}` AT THE CALL SITE
 * --------------------------------------------------
 * `check:inline-styles` counts a `style={{` site in a screen and its budget MAY ONLY FALL. Splitting
 * the row's one free-text box into a control per action multiplies the layout this cell needs, so
 * leaving the objects inline would have taken the screen from five sites to roughly a dozen and the
 * gate would have refused the commit — rightly. Hoisting is the migration that gate measures, and a
 * `*.styles.ts` module is deliberately not counted (see the script's own header), so the screen's
 * count falls to ZERO and the ratchet comes down with it.
 *
 * ⛔ EVERY VALUE IS A TOKEN. Nothing here is a hand-written colour or spacing — `check:literal-colours`
 *   and the token-contrast gate both read this tree, and a pixel written here is a pixel outside the
 *   design system.
 */

/** The log form: one column, token gutter, capped so the fields do not run the width of the page. */
export const logFormStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-3)',
  maxWidth: '34rem',
};

/**
 * A control that sits above whatever follows it in the Action cell — the workflow-history link and
 * the acknowledgement button.
 */
export const stackedControlStyle: CSSProperties = {
  marginBottom: 'var(--space-2)',
};

/**
 * The Action cell's stack of ACTIONS. One block per action the reader may perform, separated by a
 * gutter wide enough that two blocks do not read as one form.
 *
 * `minWidth` stops the column collapsing to the width of its narrowest button once a field is inside
 * it; it was on the old single-input wrapper and does the same job here.
 */
export const actionStackStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-3)',
  minWidth: '16rem',
};

/**
 * ONE ACTION: its own input (where its route takes one) and its own button, together.
 *
 * The grouping is the fix. Before this, four routes shared one text box and five buttons sat in a
 * single wrapped row, so nothing on screen said which box belonged to which press — the placeholder
 * had to list all four purposes («معرّف المُسنَد إليه / الإجراء / الحل / السبب»). A tighter gap than
 * the stack's keeps a field visually attached to the button that sends it.
 */
export const actionBlockStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-2)',
};

/**
 * THE LINE ABOVE THE LOG FORM — OWNER DECISION 176 RULING 2.
 *
 * ⚠️ DECLARED HERE RATHER THAN AT THE CALL SITE, AND `check:inline-styles` IS WHY. Written inline it
 * took SCREEN_BUDGET from 1043 to 1044, and that budget may only FALL — so the gate refused the
 * commit and named this file as the destination. The seventeenth batch running that it has caught
 * its own author.
 *
 * ⛔ `--danger-ink` and not a literal: `check:literal-colours` refuses one, and the token is what
 * carries a value meeting contrast in BOTH themes. `margin: 0` because the form is a grid and the
 * gap belongs to the container.
 */
export const logFormBannerStyle: CSSProperties = {
  color: 'var(--danger-ink)',
  margin: 0,
};
