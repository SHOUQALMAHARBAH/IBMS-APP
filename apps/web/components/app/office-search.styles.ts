import type { CSSProperties } from 'react';

export const officeSearchStyle: CSSProperties = {
  position: 'relative',
  flex: '0 1 26rem',
  minWidth: 0,
  marginInlineStart: 'auto',
};

/** The product's own box, as in the rail's: the nav ground has no border of its own that reads. */
export const officeSearchInputStyle: CSSProperties = {
  width: '100%',
  fontSize: 'var(--text-sm)',
  padding: 'var(--space-2) var(--space-3)',
};

export const officeSearchListStyle: CSSProperties = {
  position: 'absolute',
  insetBlockStart: 'calc(100% + var(--space-1))',
  insetInline: 0,
  zIndex: 30,
  maxHeight: 'min(28rem, 70dvh)',
  overflowY: 'auto',
  overscrollBehavior: 'contain',
  padding: 'var(--space-1)',
  background: 'var(--surface-card)',
  color: 'var(--ink-primary)',
  border: '1px solid var(--border-default)',
  borderRadius: 'var(--radius-md)',
  boxShadow: 'var(--shadow-lg)',
};

export const officeSearchOptionStyle = (active: boolean): CSSProperties => ({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 'var(--space-3)',
  padding: 'var(--space-2) var(--space-3)',
  borderRadius: 'var(--radius-sm)',
  cursor: 'pointer',
  background: active ? 'var(--surface-sunken)' : 'transparent',
});

export const officeSearchWordsStyle: CSSProperties = {
  display: 'grid',
  gap: '0.125rem',
  minWidth: 0,
};

export const officeSearchNameStyle: CSSProperties = {
  fontSize: 'var(--text-base)',
  overflowWrap: 'anywhere',
};

export const officeSearchLineStyle: CSSProperties = {
  fontSize: 'var(--text-sm)',
  color: 'var(--ink-secondary)',
  overflowWrap: 'anywhere',
};

export const officeSearchWordStyle: CSSProperties = {
  margin: 0,
  padding: 'var(--space-2) var(--space-3)',
  fontSize: 'var(--text-sm)',
  color: 'var(--ink-secondary)',
};
