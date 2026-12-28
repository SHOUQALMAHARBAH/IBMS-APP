import type { CSSProperties } from 'react';

// MODULE 16 — what the employee's file draws that the shared styles do not already hold.

/** The words of an article: quoted, set apart, never reworded. */
export const sfQuoteStyle: CSSProperties = {
  margin: 0,
  paddingInlineStart: 'var(--space-3, 0.75rem)',
  borderInlineStartWidth: 3,
  borderInlineStartStyle: 'solid',
  borderInlineStartColor: 'var(--border-strong)',
  fontSize: 'var(--text-sm, 0.875rem)',
  lineHeight: 1.8,
  minWidth: 0,
  overflowWrap: 'anywhere',
};

/** A section's heading and its one act, on a line that wraps on a phone. */
export const sfSectionHeadStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'var(--space-2, 0.5rem)',
  alignItems: 'center',
  justifyContent: 'space-between',
  minWidth: 0,
};

/** One thing missing from the file, and the act that puts it right. */
export const sfGapRowStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'var(--space-2, 0.5rem)',
  alignItems: 'center',
  justifyContent: 'space-between',
  paddingBlock: 'var(--space-2, 0.5rem)',
  borderBlockStartWidth: 1,
  borderBlockStartStyle: 'solid',
  borderBlockStartColor: 'var(--border-subtle)',
  minWidth: 0,
};

/** One clause of the ladder under the words of its step. */
export const sfClauseStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-2, 0.5rem)',
  paddingBlock: 'var(--space-3, 0.75rem)',
  borderBlockStartWidth: 1,
  borderBlockStartStyle: 'solid',
  borderBlockStartColor: 'var(--border-subtle)',
  minWidth: 0,
};

export const sfSummaryStyle: CSSProperties = {
  cursor: 'pointer',
  color: 'var(--ink-brand)',
  fontSize: 'var(--text-sm, 0.875rem)',
  fontWeight: 600,
};

/** A tick box and its words, the words wrapping beside it. */
export const sfCheckRowStyle: CSSProperties = {
  display: 'flex',
  gap: '0.5rem',
  alignItems: 'flex-start',
  fontSize: 'var(--text-sm, 0.875rem)',
  minWidth: 0,
};
export const sfCheckBoxStyle: CSSProperties = {
  width: 'auto',
  minHeight: 0,
  marginBlockStart: '0.3rem',
  flexShrink: 0,
};

/** A single box beside the page's text is a box's width, not the page's. */
export const sfFormStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-3, 0.75rem)',
  maxWidth: '34rem',
  minWidth: 0,
};

export const sfPlainListStyle: CSSProperties = {
  margin: 0,
  paddingInlineStart: '1.2rem',
  display: 'grid',
  gap: 'var(--space-1, 0.25rem)',
  fontSize: 'var(--text-sm, 0.875rem)',
  minWidth: 0,
  overflowWrap: 'anywhere',
};

export const sfWarningTextStyle: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-sm, 0.875rem)',
  color: 'var(--warning-ink)',
  overflowWrap: 'anywhere',
};

/** The approval as a whole: its facts, its lines, then the form that changes it. */
export const sfApprovalStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-3, 0.75rem)',
  marginBlockStart: 'var(--space-4, 1rem)',
  minWidth: 0,
};

/** The form that changes the approval, no wider than its two boxes need. */
export const sfApprovalFormStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-3, 0.75rem)',
  justifyItems: 'start',
  maxWidth: '34rem',
  minWidth: 0,
};

export const sfApprovalFieldsStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-3, 0.75rem)',
  justifyItems: 'start',
  width: '100%',
  minWidth: 0,
};

/** One box of that form: as wide as the form, while its button is as wide as its word. */
export const sfApprovalFieldStyle: CSSProperties = { width: '100%' };

/** A title and its acts across the whole row: the acts end it, and drop under the title on a phone. */
export const sfTitleRowStyle: CSSProperties = {
  ...sfSectionHeadStyle,
  flex: '1 1 100%',
};
export const sfTitleWordsStyle: CSSProperties = {
  flex: '1 1 14rem',
  minWidth: 0,
  overflowWrap: 'anywhere',
};
