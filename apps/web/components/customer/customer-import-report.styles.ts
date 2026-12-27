import type { CSSProperties } from 'react';

/** The import's report and its correction form (module 3 items 10 and 11). */
export const importStackStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-4)',
  minWidth: 0,
};
/** «دخل 7 من 40، ورُفض 33.» — the sentence the screen exists for. */
export const importHeadlineStyle: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-lg)',
  fontWeight: 600,
};
export const importLineStyle: CSSProperties = {
  margin: 0,
  overflowWrap: 'anywhere',
};
export const importQuietStyle: CSSProperties = {
  ...importLineStyle,
  fontSize: 'var(--text-sm)',
  color: 'var(--ink-secondary)',
};
export const importRowListStyle: CSSProperties = {
  margin: 0,
  padding: 0,
  listStyle: 'none',
  display: 'grid',
  gap: 'var(--space-3)',
};
export const importRowCardStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'space-between',
  alignItems: 'start',
  gap: 'var(--space-3)',
  padding: 'var(--space-4)',
  background: 'var(--surface-card)',
  borderWidth: 1,
  borderStyle: 'solid',
  borderColor: 'var(--border-subtle)',
  borderRadius: 'var(--radius-md)',
  minWidth: 0,
};
export const importRowTextStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-1)',
  flex: '1 1 18rem',
  minWidth: 0,
};
export const importRowNameStyle: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-md)',
  fontWeight: 600,
  overflowWrap: 'anywhere',
};
export const importReasonsStyle: CSSProperties = {
  margin: 0,
  paddingInlineStart: 'var(--space-4)',
  overflowWrap: 'anywhere',
};
export const importActsStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 'var(--space-2)',
};
export const importCheckStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 'var(--space-2)',
};
