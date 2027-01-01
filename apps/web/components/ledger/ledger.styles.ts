import type { CSSProperties } from 'react';

/** The filters above a list or a statement: they wrap, and none stretches across the page. */
export const ledgerFiltersStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(11rem, 100%), 15rem))',
  gap: 'var(--space-3)',
  // One box has a line under it and another has none: their tops stay level.
  alignItems: 'start',
};
/** An account stands under the one that gathers it: one step in for each level. */
const STEPS = [0, 1, 2, 3, 4, 5, 6].map((depth): CSSProperties => ({
  paddingInlineStart: `calc(${String(depth)} * var(--space-4))`,
  overflowWrap: 'anywhere',
}));
export const accountStepStyle = (depth: number): CSSProperties =>
  STEPS[Math.min(depth, STEPS.length - 1)];
/** A long explanation beside figures never pushes them off the page. */
export const ledgerWordsStyle: CSSProperties = { overflowWrap: 'anywhere' };
/** An account's name is long: it takes the line, and what is debited stands beside what is credited under it. */
export const entryAccountStyle: CSSProperties = { gridColumn: '1 / -1' };
