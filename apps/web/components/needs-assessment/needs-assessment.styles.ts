import type { CSSProperties } from 'react';

export const questionRowStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: '0.75rem',
  alignItems: 'baseline',
  justifyContent: 'space-between',
  padding: '0.75rem 0',
  borderBottom: '1px solid var(--border-subtle)',
};

export const questionPromptStyle: CSSProperties = {
  flex: '1 1 20rem',
};

export const coveragePreviewStyle: CSSProperties = {
  marginTop: '1.5rem',
  padding: '1rem',
  border: '1px solid var(--border-default)',
  borderRadius: '0.5rem',
  background: 'var(--surface-sunken)',
};

export const coverageTagListStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: '0.5rem',
  marginTop: '0.5rem',
  listStyle: 'none',
  padding: 0,
};

export const coverageTagStyle: CSSProperties = {
  padding: '0.25rem 0.6rem',
  fontSize: '0.85rem',
  border: '1px solid var(--border-strong)',
  borderRadius: '999px',
};

export const listGridStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(18rem, 1fr))',
  gap: '1rem',
  marginTop: '1rem',
};

export const reviewPanelStyle: CSSProperties = {
  marginTop: '2rem',
  padding: '1.5rem',
  border: '1px solid var(--border-default)',
  borderRadius: '0.5rem',
};

export const reviewActionsStyle: CSSProperties = {
  display: 'flex',
  gap: '0.6rem',
  flexWrap: 'wrap',
  marginTop: '1rem',
};

/**
 * A NOTE EXPLAINING WHY THIS READER CANNOT ACT — in the declared secondary ink.
 *
 * ⚠️ BOTH ITS SITES WERE `opacity: 0.7`, and both carry the one sentence that tells a reader why
 * the screen offers them nothing: «it is with the manager» and «placement assembles the
 * programme». Fading the explanation for an absent control is the same defect message 70 §5
 * found on three performance dashboards, where the legend for a screen's own blanks was the
 * least legible thing on it.
 *
 * ⛔ `--ink-secondary` rather than a wash of `--ink-primary`: the token passes contrast in both
 * themes, and 0.7 of the primary ink is a colour this product never declared.
 */
export const awaitingNoteStyle: CSSProperties = {
  color: 'var(--ink-secondary)',
  marginTop: '1.5rem',
};
