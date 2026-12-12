import type { CSSProperties } from 'react';

/**
 * The row's decision controls, and the request form's regulatory tick box.
 *
 * ⚠️ ONE DECLARATION FOR BOTH, and a `gap` rather than the `0.35rem`/`0.5rem` literals the screen
 * had in three places. A gap applies BETWEEN children only, so the decision row spaces itself
 * correctly whether or not the combined-duty reason box is showing — which per-child margins
 * cannot do when a control appears conditionally.
 */
export const dsaDecisionRowStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 'var(--space-2)',
};
