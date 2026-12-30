import type { CSSProperties } from 'react';

/* One renewal's record and a policy's end notices — every style of the two, in one place. */

export const rrStackStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-4, 1rem)',
  minWidth: 0,
};
export const rrTightStackStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-2, 0.5rem)',
  minWidth: 0,
};
export const rrRowStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'var(--space-2, 0.5rem)',
  alignItems: 'center',
  minWidth: 0,
};
export const rrCardStyle: CSSProperties = {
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
export const rrHeadRowStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'space-between',
  alignItems: 'center',
  gap: 'var(--space-2, 0.5rem)',
  minWidth: 0,
};
export const rrHeadingStyle: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-md, 1rem)',
  fontWeight: 600,
  overflowWrap: 'anywhere',
};
export const rrSubHeadingStyle: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-base, 0.9375rem)',
  fontWeight: 600,
  overflowWrap: 'anywhere',
};
export const rrLineStyle: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-base, 0.9375rem)',
  overflowWrap: 'anywhere',
};
export const rrQuietStyle: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-sm, 0.875rem)',
  color: 'var(--ink-secondary)',
  overflowWrap: 'anywhere',
};
export const rrListStyle: CSSProperties = {
  margin: 0,
  padding: 0,
  listStyle: 'none',
  display: 'grid',
  gap: 'var(--space-2, 0.5rem)',
  minWidth: 0,
};
export const rrListRowStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-1, 0.25rem)',
  paddingBlock: 'var(--space-2, 0.5rem)',
  borderBottomWidth: 1,
  borderBottomStyle: 'solid',
  borderBottomColor: 'var(--border-subtle)',
  minWidth: 0,
};
export const rrGridStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(19rem, 100%), 1fr))',
  gap: 'var(--space-4, 1rem)',
  alignItems: 'start',
  minWidth: 0,
};
export const rrFormStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-3, 0.75rem)',
  minWidth: 0,
};
export const rrFieldsetStyle: CSSProperties = {
  margin: 0,
  padding: 0,
  border: 'none',
  display: 'grid',
  gap: 'var(--space-2, 0.5rem)',
  minWidth: 0,
};
export const rrLegendStyle: CSSProperties = {
  padding: 0,
  fontSize: 'var(--text-sm, 0.875rem)',
  fontWeight: 600,
  marginBottom: 'var(--space-1, 0.25rem)',
};
export const rrCheckLabelStyle: CSSProperties = {
  display: 'flex',
  gap: '0.5rem',
  alignItems: 'center',
  fontSize: 'var(--text-sm, 0.875rem)',
  overflowWrap: 'anywhere',
  minWidth: 0,
};
export const rrCheckStyle: CSSProperties = {
  width: 'auto',
  minHeight: 0,
  flex: 'none',
};
/** A term that got worse for the customer: marked by its word and its edge, not by colour alone. */
export const rrWorseCellStyle: CSSProperties = {
  fontWeight: 600,
};
export const rrTermTextStyle: CSSProperties = {
  overflowWrap: 'anywhere',
  whiteSpace: 'pre-wrap',
};
/** The policy page's section: set apart from the dates above it. */
export const rrPolicySectionStyle: CSSProperties = {
  ...rrCardStyle,
  marginTop: 'var(--space-4, 1rem)',
};
