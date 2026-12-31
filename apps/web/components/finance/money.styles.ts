import type { CSSProperties } from 'react';

/** Counsel's window: apart from the boxes of the form it stands in, and never red. */
export const declarationWindowStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-3)',
  padding: 'var(--space-4)',
  border: '1px solid var(--warning-border)',
  borderRadius: 'var(--radius-md)',
  background: 'var(--surface-card)',
  minWidth: 0,
};
/** The way the law leaves open, read before the window and pressed instead of it. */
export const lawfulWayStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-2)',
  justifyItems: 'start',
  padding: 'var(--space-3)',
  borderRadius: 'var(--radius-md)',
  background: 'var(--info-bg)',
  color: 'var(--info-ink)',
};
export const declarationTextStyle: CSSProperties = {
  margin: 0,
  whiteSpace: 'pre-line',
  overflowWrap: 'anywhere',
  lineHeight: 1.8,
};

/** A sum of money that a card is about. */
export const moneyFigureStyle: CSSProperties = {
  fontSize: 'var(--text-lg)',
  fontWeight: 700,
  fontVariantNumeric: 'tabular-nums',
};
/** A card's name and its state on one line, the state under the name where they do not fit. */
export const moneyHeadStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'space-between',
  alignItems: 'baseline',
  gap: 'var(--space-2) var(--space-4)',
};
export const moneyNameStyle: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-md)',
  fontWeight: 600,
  minWidth: 0,
  overflowWrap: 'anywhere',
};
/** One part of a sum inside its card: under a line, never a card inside a card. */
export const moneyPartStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-2)',
  paddingBlockStart: 'var(--space-3)',
  borderTop: '1px solid var(--border-subtle)',
  minWidth: 0,
};
/** The facts of a card in as many columns as fit, one on a phone. */
export const moneyFactsStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(13rem, 100%), 1fr))',
  gap: 'var(--space-2) var(--space-4)',
  margin: 0,
};
export const moneyFactStyle: CSSProperties = { minWidth: 0 };
export const moneyFactTermStyle: CSSProperties = {
  display: 'block',
  fontSize: 'var(--text-sm)',
  color: 'var(--ink-secondary)',
};
/** The choices above a list: they wrap, and none stretches across the page. */
export const moneyChoicesStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(12rem, 100%), 16rem))',
  gap: 'var(--space-3)',
  alignItems: 'end',
};
/** One typed line of a bank statement: four boxes and its remove button. */
export const typedLineStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(9rem, 100%), 1fr))',
  gap: 'var(--space-2)',
  alignItems: 'end',
  paddingBlockEnd: 'var(--space-3)',
  borderBottom: '1px solid var(--border-subtle)',
};
