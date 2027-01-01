import type { CSSProperties } from 'react';

/** The one appearance of a control; `Field` says why there is one. */
export const CONTROL: CSSProperties = {
  width: '100%',
  padding: 'var(--space-2) var(--space-3)',
  fontFamily: 'inherit',
  fontSize: 'var(--text-base)',
  color: 'var(--ink-primary)',
  background: 'var(--surface-card)',
  border: '1px solid var(--border-default)',
  borderRadius: 'var(--radius-md)',
  minHeight: '2.25rem',
  transition:
    'border-color var(--transition-fast), box-shadow var(--transition-fast)',
};
