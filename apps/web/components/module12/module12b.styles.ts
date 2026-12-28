import type { CSSProperties } from 'react';

// MODULE 12 — the training register, the Central Bank's letters and the next-day report.
// What these three screens draw that the shared claim-follow styles do not already hold.

/** A card's head: the name takes what is left, the badges keep their own width and wrap under. */
export const m12bHeadStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'var(--space-2, 0.5rem)',
  alignItems: 'center',
  justifyContent: 'space-between',
  minWidth: 0,
};

/** A very long name wraps inside its card and never widens it. */
export const m12bNameStyle: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-md, 1rem)',
  fontWeight: 600,
  minWidth: 0,
  overflowWrap: 'anywhere',
};

/** A withdrawn course stays on the register, read as withdrawn. */
export const m12bWithdrawnTitleStyle: CSSProperties = {
  ...m12bNameStyle,
  textDecoration: 'line-through',
  color: 'var(--ink-secondary)',
};

/** The year box and the date box: one narrow field, never the page's width. */
export const m12bNarrowFieldStyle: CSSProperties = {
  maxWidth: '16rem',
  minWidth: 0,
};

/** The drawn label over the person list, and the required mark beside it. */
export const m12bPickFieldStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-1, 0.25rem)',
  minWidth: 0,
};
export const m12bPickLabelRowStyle: CSSProperties = {
  display: 'flex',
  gap: 'var(--space-1, 0.25rem)',
  alignItems: 'baseline',
};
export const m12bPickLabelStyle: CSSProperties = {
  fontSize: 'var(--text-sm, 0.875rem)',
  fontWeight: 600,
};
export const m12bRequiredMarkStyle: CSSProperties = {
  color: 'var(--danger-ink)',
};

/** One record's line in an employee's day: what it is, what was done to it, and when. */
export const m12bRecordLineStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-1, 0.25rem)',
  paddingBlock: 'var(--space-2, 0.5rem)',
  borderBlockStartWidth: 1,
  borderBlockStartStyle: 'solid',
  borderBlockStartColor: 'var(--border-subtle)',
  minWidth: 0,
};
