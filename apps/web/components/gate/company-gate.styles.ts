import type { CSSProperties } from 'react';

/**
 * MODULE 19 — the insurance company's screens. Named constants, because `check:inline-styles`
 * counts a style object written at its use and its budget is not raised for a new screen.
 */
export const cgStackStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-4)',
};
export const cgTightStackStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-2)',
};
export const cgRowStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'var(--space-2)',
  alignItems: 'center',
};
export const cgCardStyle: CSSProperties = {
  borderWidth: 1,
  borderStyle: 'solid',
  borderColor: 'var(--border-subtle)',
  borderRadius: 'var(--radius-md)',
  background: 'var(--surface-card)',
  padding: 'var(--space-3) var(--space-4)',
  display: 'grid',
  gap: 'var(--space-2)',
};
export const cgHeadingStyle: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-md)',
};
export const cgQuietStyle: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-sm)',
  color: 'var(--ink-secondary)',
};
export const cgPlainTextStyle: CSSProperties = {
  margin: 0,
};
/** A letter, an exclusion list, a note: printed as it was written, line breaks kept. */
export const cgVerbatimStyle: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-sm)',
  whiteSpace: 'pre-wrap',
};
export const cgListStyle: CSSProperties = {
  margin: 0,
  paddingInlineStart: 'var(--space-5)',
  display: 'grid',
  gap: 'var(--space-1)',
};
export const cgPanelFormStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-3)',
};
/** Two columns inside a side panel: an amount beside an amount. */
export const cgPairStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(9rem, 1fr))',
  gap: 'var(--space-3)',
  alignItems: 'end',
};
/** A pane whose cards and tables may be wider than a phone: nothing in it widens the page. */
export const ciStackStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  gap: 'var(--space-4)',
  overflowWrap: 'anywhere',
};
export const ciCardStyle: CSSProperties = {
  ...cgCardStyle,
  gridTemplateColumns: 'minmax(0, 1fr)',
  gap: 'var(--space-3)',
};
/** A heading beside its badge, and the act of the block at the far edge. */
export const ciHeadStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'var(--space-2) var(--space-3)',
  alignItems: 'center',
  justifyContent: 'space-between',
};
/** One repeated row of a form (a limit, an instalment, a person). */
export const ciFormRowStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  gap: 'var(--space-2)',
  padding: 'var(--space-3)',
  borderRadius: 'var(--radius-md)',
  background: 'var(--surface-sunken)',
};
/** «في العرض» beside «في الوثيقة». */
export const ciCompareStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 14rem), 1fr))',
  gap: 'var(--space-1) var(--space-4)',
  margin: 0,
};
export const ciCheckListStyle: CSSProperties = {
  margin: 0,
  padding: 0,
  listStyle: 'none',
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
};
export const ciCheckRowStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  gap: 'var(--space-2)',
  padding: 'var(--space-2) 0',
  borderBlockEnd: '1px solid var(--border-subtle)',
};
export const ciDifferenceStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  gap: 'var(--space-1)',
  paddingInlineStart: 'var(--space-3)',
  borderInlineStart: '2px solid var(--border-default)',
};
/** Facts of a record, a line each: the word, then its value. */
export const ciFactsStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 12rem), 1fr))',
  gap: 'var(--space-2) var(--space-4)',
  margin: 0,
};
