import type { CSSProperties } from 'react';

/*
 * The list inside `Form`'s orphan-sentence note — see `Form.tsx`.
 *
 * ⛔ A declaration and not an inline object: `check:inline-styles` is a ratchet that may only
 * fall, and a style written at the call site is the thing it counts.
 */
export const orphanListStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-1)',
  margin: 0,
  paddingInlineStart: 'var(--space-3)',
};
