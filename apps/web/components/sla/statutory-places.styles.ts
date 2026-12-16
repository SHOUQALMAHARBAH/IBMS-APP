import type { CSSProperties } from 'react';

/**
 * MESSAGE 74 ROW 8 — the four §٤.٥ places above the durations list.
 *
 * ⚠️ DECLARED HERE RATHER THAN INLINE: `check:inline-styles` is a ratchet that may only FALL, and
 * four lines of a block that must look like one thing is exactly the «four private copies» case
 * this product closed over six screens in one message.
 */
export const placeBlockStyle: CSSProperties = {
  marginBlockEnd: 'var(--space-4)',
};

export const placeLineStyle: CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  gap: 'var(--space-3)',
  paddingBlock: 'var(--space-2)',
  borderBlockEnd: '1px solid var(--border-subtle)',
};

export const placeNameStyle: CSSProperties = {
  fontWeight: 600,
};

/** ⛔ A COLOUR TOKEN, never `opacity` — `check:opacity-muting` is at its budget. */
export const placeValueStyle: CSSProperties = {
  color: 'var(--ink-secondary)',
};
