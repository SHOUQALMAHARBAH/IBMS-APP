import type { CSSProperties } from 'react';

/** Large and spaced: it is read out on the telephone, one group at a time. */
export const ppPasswordStyle: CSSProperties = {
  margin: 0,
  padding: 'var(--space-3)',
  textAlign: 'center',
  fontFamily: 'ui-monospace, monospace',
  /* Whole on one line of a phone: a word cut in two is read out wrong. */
  fontSize: 'clamp(0.9rem, 4.2vw, 1.375rem)',
  letterSpacing: '0.06em',
  background: 'var(--surface-sunken)',
  borderRadius: 'var(--radius-md)',
};
