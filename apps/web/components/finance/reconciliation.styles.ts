import type { CSSProperties } from 'react';

/**
 * An exception row's three acts, stacked in the order the process runs.
 *
 * ⚠️ ONE DECLARATION AND A `gap`, where the screen stated its own column flex with a `0.35rem`
 * literal. A gap applies BETWEEN children only, so the stack spaces itself correctly whether or not
 * the «investigate» control is showing — which per-child margins cannot do when a control appears
 * only while the exception is still open.
 */
export const reconActionStackStyle: CSSProperties = {
  display: 'inline-flex',
  flexDirection: 'column',
  gap: 'var(--space-2)',
  minWidth: '14rem',
};
