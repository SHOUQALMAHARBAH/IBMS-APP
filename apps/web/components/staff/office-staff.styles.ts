import type { CSSProperties } from 'react';
import { dialogBackdrop } from '../ui/design-system.styles';

/* The styles of `/office-staff` and of the vacancy window that no neighbour already carries. */

/** An article's own words: read, never edited, and closed until the reader opens it. */
export const osArticleStyle: CSSProperties = {
  margin: 'var(--space-2) 0 0',
  paddingInlineStart: 'var(--space-3)',
  borderInlineStartWidth: 3,
  borderInlineStartStyle: 'solid',
  borderInlineStartColor: 'var(--border-strong)',
  fontSize: 'var(--text-base, 0.9375rem)',
  lineHeight: 1.7,
  overflowWrap: 'anywhere',
};

export const osArticlesStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-2)',
  fontSize: 'var(--text-sm)',
  minWidth: 0,
};

export const osSummaryStyle: CSSProperties = {
  cursor: 'pointer',
  color: 'var(--ink-secondary)',
  minHeight: '1.75rem',
};

/** A fact of a record: its name, then its value, each on its own line on a phone. */
export const osFactsStyle: CSSProperties = {
  margin: 0,
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(16rem, 100%), 1fr))',
  gap: 'var(--space-3)',
  minWidth: 0,
};

export const osFactStyle: CSSProperties = { minWidth: 0 };

export const osFactTermStyle: CSSProperties = {
  fontSize: 'var(--text-sm)',
  color: 'var(--ink-secondary)',
};

export const osFactValueStyle: CSSProperties = {
  margin: 0,
  overflowWrap: 'anywhere',
};

/** One clock of a vacancy: its name with its state, and its days under them. */
export const osClockStyle: CSSProperties = {
  background: 'var(--surface-sunken)',
  borderRadius: 'var(--radius-md)',
  padding: 'var(--space-3)',
  display: 'grid',
  gap: 'var(--space-1)',
  alignContent: 'start',
  minWidth: 0,
};

export const osGapListStyle: CSSProperties = {
  margin: 0,
  paddingInlineStart: '1.25rem',
  display: 'grid',
  gap: 'var(--space-1)',
};

/** A way out of a warning's sentence: told from the sentence by its line, not by its colour. */
export const osNoteLinkStyle: CSSProperties = {
  textDecoration: 'underline',
  textUnderlineOffset: '0.2em',
  fontWeight: 'var(--weight-semibold)' as CSSProperties['fontWeight'],
  whiteSpace: 'nowrap',
};

/** What is declared stands apart from the licence under it. */
export const osDeclarationsStyle: CSSProperties = {
  marginBlockEnd: 'var(--space-4)',
};

/** The window asks a question before an act, over whatever is open, a side panel included. */
export const vwBackdropStyle: CSSProperties = {
  ...dialogBackdrop,
  padding: 'var(--space-3)',
  zIndex: 110,
};

export const vwPanelStyle: CSSProperties = {
  background: 'var(--surface-card)',
  color: 'var(--ink-primary)',
  borderWidth: 1,
  borderStyle: 'solid',
  borderColor: 'var(--border-default)',
  borderRadius: 'var(--radius-lg)',
  boxShadow: 'var(--shadow-lg)',
  padding: 'var(--space-5)',
  inlineSize: 'min(38rem, 100%)',
  maxBlockSize: 'calc(100dvh - 2 * var(--space-3))',
  overflowY: 'auto',
  display: 'grid',
  gap: 'var(--space-4)',
  textAlign: 'start',
};

export const vwHeadingStyle: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-lg)',
  overflowWrap: 'anywhere',
};

/** The acknowledgement is a sentence of three lines: its box stands at the first of them. */
export const vwAckStyle: CSSProperties = {
  display: 'flex',
  gap: 'var(--space-2)',
  alignItems: 'flex-start',
  fontSize: 'var(--text-base, 0.9375rem)',
  lineHeight: 1.6,
};

export const vwAckBoxStyle: CSSProperties = {
  width: 'auto',
  minHeight: 0,
  marginBlockStart: '0.35rem',
  flexShrink: 0,
};
