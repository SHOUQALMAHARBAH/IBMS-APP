import type { CSSProperties } from 'react';

export const bnStackStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-3)',
  minWidth: 0,
};

/** One question of the section, ruled off from the one before it. */
export const bnPartStyle: CSSProperties = {
  ...bnStackStyle,
  borderTop: '1px solid var(--border-subtle)',
  paddingTop: 'var(--space-3)',
};

export const bnHeadingStyle: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-sm)',
  color: 'var(--ink-secondary)',
};

export const bnLineStyle: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-sm)',
  overflowWrap: 'anywhere',
};

/** The text of a notice keeps the lines it was written in. */
export const bnTextStyle: CSSProperties = {
  ...bnLineStyle,
  whiteSpace: 'pre-wrap',
  color: 'var(--ink-secondary)',
};

export const bnClockStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'baseline',
  gap: 'var(--space-1) var(--space-3)',
};

export const bnClocksStyle: CSSProperties = {
  listStyle: 'none',
  margin: 0,
  padding: 0,
  display: 'grid',
  gap: 'var(--space-3)',
};
