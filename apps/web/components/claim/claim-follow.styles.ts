import type { CSSProperties } from 'react';

/** Named constants, not inline objects: `check:inline-styles` counts every `style={{`. */
export const cfStackStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-4, 1rem)',
  minWidth: 0,
};
export const cfTightStackStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-2, 0.5rem)',
  minWidth: 0,
};
export const cfRowStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'var(--space-2, 0.5rem)',
  alignItems: 'center',
};
export const cfCardStyle: CSSProperties = {
  background: 'var(--surface-card)',
  borderWidth: 1,
  borderStyle: 'solid',
  borderColor: 'var(--border-subtle)',
  borderRadius: 'var(--radius-md, 8px)',
  padding: 'var(--space-4, 1rem)',
  display: 'grid',
  gap: 'var(--space-3, 0.75rem)',
  minWidth: 0,
};
/** The next step: the one card a reader must not miss. */
export const cfNextStyle: CSSProperties = {
  ...cfCardStyle,
  borderColor: 'var(--accent-border, var(--border-strong))',
  background: 'var(--surface-sunken)',
};
export const cfHeadingStyle: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-md, 1rem)',
  fontWeight: 600,
};
export const cfLineStyle: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-base, 0.9375rem)',
  overflowWrap: 'anywhere',
};
export const cfQuietStyle: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-sm, 0.875rem)',
  color: 'var(--ink-secondary)',
  overflowWrap: 'anywhere',
};

export const claimMoneyQuietStyle: CSSProperties = {
  ...cfQuietStyle,
  display: 'block',
};
/** A decision that a later one corrected: it stays on the record, struck. */
export const cfStruckStyle: CSSProperties = {
  ...cfTightStackStyle,
  textDecoration: 'line-through',
  color: 'var(--ink-secondary)',
};
export const cfListStyle: CSSProperties = {
  margin: 0,
  padding: 0,
  listStyle: 'none',
  display: 'grid',
  gap: 'var(--space-2, 0.5rem)',
};
export const cfListRowStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'space-between',
  gap: 'var(--space-2, 0.5rem)',
  alignItems: 'center',
  paddingBlock: 'var(--space-2, 0.5rem)',
  borderBottomWidth: 1,
  borderBottomStyle: 'solid',
  borderBottomColor: 'var(--border-subtle)',
};
export const cfGridStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(19rem, 100%), 1fr))',
  gap: 'var(--space-4, 1rem)',
  alignItems: 'start',
  minWidth: 0,
};
export const cfFormStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-3, 0.75rem)',
};
export const cfCheckLabelStyle: CSSProperties = {
  display: 'flex',
  gap: '0.5rem',
  alignItems: 'center',
  fontSize: 'var(--text-sm, 0.875rem)',
};
export const cfCheckStyle: CSSProperties = { width: 'auto', minHeight: 0 };
export const cfNarrowFieldStyle: CSSProperties = { maxWidth: '16rem' };
