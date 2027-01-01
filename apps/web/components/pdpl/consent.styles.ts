import type { CSSProperties } from 'react';

/**
 * `/consent`'s own shapes, moved out of the page when it went onto `ListPage` in message 70 §5.
 * `check:inline-styles`' SCREEN budget may only FALL, so a shape a screen needs moves its
 * declaration out rather than pushing the number up.
 */

/**
 * The two withdrawal controls, side by side.
 *
 * ⚠️ A `gap` and not per-child margins: it keeps the spacing in ONE place rather than on whichever
 * child happens to be first in the reading direction, which a `marginInlineStart` would get wrong
 * the day the pair is reordered.
 */
export const consentActionRowStyle: CSSProperties = {
  display: 'inline-flex',
  flexWrap: 'wrap',
  gap: 'var(--space-2)',
};

/** The five things a privacy notice says, ticked one by one. */
export const noticePartsStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-3)',
  margin: 0,
  padding: 'var(--space-3)',
  borderWidth: 1,
  borderStyle: 'solid',
  borderColor: 'var(--border-subtle)',
  borderRadius: 'var(--radius-md, 8px)',
  minWidth: 0,
};
