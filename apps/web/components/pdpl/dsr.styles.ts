import type { CSSProperties } from 'react';

/**
 * `/dsr`'s own shapes, moved out of the page when it went onto `ListPage` in message 70 §5.
 * `check:inline-styles`' SCREEN budget may only FALL, so a shape a screen needs moves its
 * declaration out rather than pushing the number up.
 */

/**
 * The action cell's stack.
 *
 * ⚠️ A `gap` and not per-child margins. At most a handful of the eleven controls are ever on
 * screen together — which ones depends on the request's status, its type and the reader's
 * permissions — and a gap applies BETWEEN children only, which per-child margins cannot do when
 * what is present changes.
 */
export const dsrActionStackStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-2)',
  minWidth: '18rem',
};

/** The workflow-history link, on its own line above the acts. */
export const dsrHistoryLineStyle: CSSProperties = {
  marginBottom: 'var(--space-1)',
};

/** The seven act buttons, wrapping. */
export const dsrButtonRowStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'var(--space-2)',
};

/**
 * «There is no retention hold on this record» — the tick box a deletion needs.
 *
 * ⛔ NOT a `Field`: that draws its label ABOVE the control, and a checkbox reads as its label's
 * subject only when the words sit beside it.
 */
export const dsrCheckboxRowStyle: CSSProperties = {
  display: 'flex',
  gap: 'var(--space-2)',
  alignItems: 'center',
};
