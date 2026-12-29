import type { CSSProperties } from 'react';

/** The official form stands inside this frame. Whatever is ours stands outside it. */
export const dfFrameStyle: CSSProperties = {
  background: 'var(--surface-card)',
  borderWidth: 2,
  borderStyle: 'solid',
  borderColor: 'var(--border-strong)',
  borderRadius: 'var(--radius-md)',
  padding: 'var(--space-4)',
  display: 'grid',
  gap: 'var(--space-4)',
  minWidth: 0,
};

export const dfHeadingStyle: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-lg)',
  overflowWrap: 'anywhere',
};

export const dfGroupStyle: CSSProperties = {
  border: 0,
  margin: 0,
  padding: 0,
  minWidth: 0,
  display: 'grid',
  gap: 'var(--space-3)',
};

export const dfLegendStyle: CSSProperties = {
  ...dfHeadingStyle,
  padding: 0,
  margin: '0 0 var(--space-3)',
  fontWeight: 600,
};

export const dfProseStyle: CSSProperties = {
  margin: 0,
  lineHeight: 1.8,
  overflowWrap: 'anywhere',
};

export const dfGuidanceStyle: CSSProperties = {
  ...dfProseStyle,
  fontSize: 'var(--text-sm)',
  color: 'var(--ink-secondary)',
};

/** A box as it reads once the form is closed: the same place, without a cursor. */
export const dfAnswerStyle: CSSProperties = {
  margin: 0,
  minHeight: '2.5rem',
  padding: 'var(--space-2) var(--space-3)',
  background: 'var(--surface-sunken)',
  borderRadius: 'var(--radius-sm)',
  whiteSpace: 'pre-wrap',
  overflowWrap: 'anywhere',
};

export const dfUnfilledStyle: CSSProperties = {
  ...dfAnswerStyle,
  color: 'var(--ink-muted)',
};

export const dfPairsStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(16rem, 100%), 1fr))',
  gap: 'var(--space-3)',
  alignItems: 'start',
  minWidth: 0,
};

/** One line of a table of the form. On a wide screen its columns stand side by side. */
export const dfRowStyle: CSSProperties = {
  borderTop: '1px solid var(--border-default)',
  paddingTop: 'var(--space-3)',
  display: 'grid',
  gap: 'var(--space-3)',
  minWidth: 0,
};

export const dfRowCellsStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(11rem, 100%), 1fr))',
  gap: 'var(--space-3)',
  alignItems: 'start',
  minWidth: 0,
};

export const dfTermStyle: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-sm)',
  color: 'var(--ink-secondary)',
};

/** What we say about the form, under it or above it. */
export const dfOutsideStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-3)',
  minWidth: 0,
};

export const dfButtonsStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'var(--space-2)',
  alignItems: 'center',
};

export const dfLineStyle: CSSProperties = {
  margin: 0,
  overflowWrap: 'anywhere',
};

/** Owner decision 242/6 — the new assessments begun from a closed one, under their heading. */
export const dfCopiesStyle: CSSProperties = {
  margin: 0,
  paddingInlineStart: 'var(--space-5)',
  display: 'grid',
  gap: 'var(--space-1)',
  overflowWrap: 'anywhere',
};
