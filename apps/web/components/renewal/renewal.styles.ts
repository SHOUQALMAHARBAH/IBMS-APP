import type { CSSProperties } from 'react';

/**
 * A renewal case's acts, stacked: its history link, then whatever transitions and flags the case's
 * own state allows.
 *
 * ⚠️ A `gap` rather than the `marginBottom: '0.4rem'` the history link carried — a gap applies
 * BETWEEN children only, so the stack spaces itself correctly whether or not this reader may act.
 */
export const renewalActionStackStyle: CSSProperties = {
  display: 'inline-flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
  gap: 'var(--space-2)',
};

/**
 * The transitions and the two flags, on one line that wraps.
 *
 * ⚠️ `flex-wrap` IS RIGHT HERE, unlike a filter row: this is a cell holding up to four short
 * buttons whose number depends on the case's own state, so wrapping is the behaviour. What a filter
 * row cannot do is hold a LEVEL, which a button group has no concept of.
 */
export const renewalActionRowStyle: CSSProperties = {
  display: 'inline-flex',
  flexWrap: 'wrap',
  gap: 'var(--space-2)',
};
