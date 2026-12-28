import type { CSSProperties } from 'react';

/* The styles of `/regulator-returns` that no neighbouring module already carries. */

/** The year box and the acts that belong to the whole tab, on one wrapping line. */
export const rrToolbarStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'var(--space-3, 0.75rem)',
  alignItems: 'end',
  justifyContent: 'space-between',
  minWidth: 0,
};

export const rrYearFieldStyle: CSSProperties = { minWidth: '9rem' };

/** Four figures on one line at 1440 and two by two on a phone. */
export const rrFiguresStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(11rem, 100%), 1fr))',
  gap: 'var(--space-3, 0.75rem)',
  margin: 0,
  minWidth: 0,
};

export const rrFigureStyle: CSSProperties = {
  background: 'var(--surface-card)',
  borderWidth: 1,
  borderStyle: 'solid',
  borderColor: 'var(--border-subtle)',
  borderRadius: 'var(--radius-md, 8px)',
  padding: 'var(--space-3, 0.75rem)',
  display: 'grid',
  gap: 'var(--space-1, 0.25rem)',
  minWidth: 0,
};

export const rrFigureTermStyle: CSSProperties = {
  fontSize: 'var(--text-sm, 0.875rem)',
  color: 'var(--ink-secondary)',
};

export const rrFigureValueStyle: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-md, 1rem)',
  fontWeight: 600,
  overflowWrap: 'anywhere',
};

/** Two short tables side by side where there is room, one under the other where there is not. */
export const rrPairStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(26rem, 100%), 1fr))',
  gap: 'var(--space-4, 1rem)',
  alignItems: 'start',
  minWidth: 0,
};

export const rrSectionStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-2, 0.5rem)',
  minWidth: 0,
};

/**
 * A row's name is the button that opens what the row counted. A company's legal name can run to
 * a hundred characters, so it wraps inside its cell instead of widening the table.
 */
export const rrRowOpenStyle: CSSProperties = {
  whiteSpace: 'normal',
  textAlign: 'start',
  overflowWrap: 'anywhere',
  height: 'auto',
  justifyContent: 'flex-start',
  maxInlineSize: '100%',
};

/** A name in a table cell: it wraps and never pushes the figures out of the window. */
export const rrNameCellStyle: CSSProperties = {
  overflowWrap: 'anywhere',
  minWidth: '8rem',
};

/** The geographic branches are information only, and are drawn apart from what the article asks. */
export const rrAsideStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-2, 0.5rem)',
  minWidth: 0,
  paddingBlockStart: 'var(--space-4, 1rem)',
  borderTopWidth: 1,
  borderTopStyle: 'dashed',
  borderTopColor: 'var(--border-strong)',
};

export const rrInlineFormStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'var(--space-3, 0.75rem)',
  alignItems: 'end',
  minWidth: 0,
};

export const rrPreStyle: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-base, 0.9375rem)',
  overflowWrap: 'anywhere',
  whiteSpace: 'pre-wrap',
};
