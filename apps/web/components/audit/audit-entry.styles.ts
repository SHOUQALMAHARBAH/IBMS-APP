import type { CSSProperties } from 'react';

export const entryStackStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-4)',
  minWidth: 0,
};

export const changeListStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-3)',
  listStyle: 'none',
  margin: 0,
  padding: 0,
  minWidth: 0,
};

export const changeStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-2)',
  padding: 'var(--space-3)',
  border: '1px solid var(--border-subtle)',
  borderRadius: 'var(--radius-md)',
  minWidth: 0,
};

export const fieldNameStyle: CSSProperties = {
  fontWeight: 'var(--weight-semibold)' as CSSProperties['fontWeight'],
};

/** A typed text keeps its own line breaks, and a long word never widens the panel. */
export const shownValueStyle: CSSProperties = {
  whiteSpace: 'pre-wrap',
  overflowWrap: 'anywhere',
};

export const notShownStyle: CSSProperties = {
  color: 'var(--ink-secondary)',
};

export const customerUnderStyle: CSSProperties = {
  marginBlockStart: 'var(--space-1)',
  fontSize: 'var(--text-sm)',
  color: 'var(--ink-secondary)',
  overflowWrap: 'anywhere',
};
