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

/** One question with its answer under it — module 3 item 0, where an answer is rarely one word. */
export const questionBlockStyle: CSSProperties = {
  border: 'none',
  margin: 0,
  padding: 'var(--space-3) 0',
  minWidth: 0,
  borderBottom: '1px solid var(--border-subtle)',
};

export const questionLegendStyle: CSSProperties = {
  // A legend sits ON its fieldset's top edge, above the fieldset's own padding.
  padding: 'var(--space-3) 0 0',
  fontWeight: 600,
};

export const questionHintStyle: CSSProperties = {
  color: 'var(--ink-secondary)',
  fontWeight: 400,
  fontSize: '0.85rem',
  marginInlineStart: 'var(--space-2)',
};

export const optionRowStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'var(--space-2)',
  marginTop: 'var(--space-2)',
};

/** An option is a pressable box, so a thumb finds it at 390 as easily as a mouse at 1440. */
export const optionStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 'var(--space-2)',
  padding: 'var(--space-2) var(--space-3)',
  border: '1px solid var(--border-default)',
  borderRadius: 'var(--radius-md)',
  background: 'var(--surface-card)',
  cursor: 'pointer',
};

/** The boxes that belong to the question above them. */
export const followUpGridStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 14rem), 1fr))',
  gap: 'var(--space-3)',
  marginTop: 'var(--space-3)',
};

export const answerFieldStyle: CSSProperties = {
  marginTop: 'var(--space-2)',
  maxWidth: '28rem',
};

export const answerListStyle: CSSProperties = {
  listStyle: 'none',
  margin: 0,
  padding: 0,
  display: 'grid',
  gap: 'var(--space-2)',
};
