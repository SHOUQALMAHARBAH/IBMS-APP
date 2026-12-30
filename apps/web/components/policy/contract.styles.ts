import type { CSSProperties } from 'react';

/** The issuance form, the check before it, and the contract as the policy's file shows it (module 7). */

export const contractStackStyle: CSSProperties = {
  display: 'grid',
  // A box wider than the panel is narrowed; without this the whole form takes its width.
  gridTemplateColumns: 'minmax(0, 1fr)',
  gap: 'var(--space-5)',
};

export const contractBlockStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-3)',
  minWidth: 0,
};

export const contractHeadingStyle: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-base)',
};

export const contractQuietStyle: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-sm)',
  color: 'var(--ink-secondary)',
};

export const contractListStyle: CSSProperties = {
  margin: 0,
  paddingInlineStart: '1.25rem',
  display: 'grid',
  gap: 'var(--space-1)',
};

export const contractCardStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-2)',
  minWidth: 0,
  padding: 'var(--space-3) var(--space-4)',
  border: '1px solid var(--border-subtle)',
  borderRadius: 'var(--radius-md)',
  overflowWrap: 'anywhere',
};

/** Cards side by side where there is room for them, one under the other on a phone. */
export const contractCardsStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(16rem, 100%), 1fr))',
  gap: 'var(--space-3)',
};

export const contractActionsStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'var(--space-2)',
};

/** The acts at the foot of a card, apart from the facts above them. */
export const contractCardActionsStyle: CSSProperties = {
  ...contractActionsStyle,
  marginBlockStart: 'var(--space-3)',
};

export const documentRowStyle: CSSProperties = {
  display: 'flex',
  gap: '0.4rem',
  flexWrap: 'wrap',
  alignItems: 'center',
  margin: '0.3rem 0',
};
