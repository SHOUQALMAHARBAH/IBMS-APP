import type { CSSProperties } from 'react';

/** The text of a mandate exactly as it is stored: its own line breaks, right to left. */
export const mandateTextStyle: CSSProperties = {
  margin: 0,
  whiteSpace: 'pre-wrap',
  overflowWrap: 'anywhere',
  lineHeight: 'var(--leading-relaxed, 1.8)',
  padding: 'var(--space-4, 1rem)',
  background: 'var(--surface-sunken)',
  borderRadius: 'var(--radius-md, 8px)',
};

/** The office writes at the width its customer reads. */
export const mandateTextFormStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-3, 0.75rem)',
  maxWidth: '48rem',
};

/** The customer's page: one column that a phone reads without zooming or scrolling sideways. */
export const customerPageShellStyle: CSSProperties = {
  minHeight: '100dvh',
  display: 'grid',
  alignItems: 'start',
  justifyItems: 'center',
  padding: 'var(--space-5, 1.25rem) var(--space-4, 1rem)',
  background: 'var(--surface-page)',
};
export const customerPageCardStyle: CSSProperties = {
  width: '100%',
  maxWidth: '38rem',
  minWidth: 0,
  display: 'grid',
  gap: 'var(--space-4, 1rem)',
  padding: 'var(--space-5, 1.25rem) var(--space-5, 1.25rem)',
  background: 'var(--surface-card)',
  borderRadius: 'var(--radius-lg, 12px)',
  boxShadow: 'var(--shadow-md)',
};
/** A statement of account holds nine columns: as wide as the window lets it be. */
export const customerPageWideCardStyle: CSSProperties = {
  ...customerPageCardStyle,
  maxWidth: '64rem',
};
export const customerPageHeadingStyle: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-xl, 1.375rem)',
  lineHeight: 1.5,
  overflowWrap: 'anywhere',
};
export const customerPageLinesStyle: CSSProperties = {
  margin: 0,
  paddingInlineStart: 'var(--space-5, 1.25rem)',
};
/** The two answers stand side by side and wrap; each is a thumb's height. */
export const customerPageAnswersStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(9rem, 1fr))',
  gap: 'var(--space-3, 0.75rem)',
};
/** The one box of the page stands apart from the button under it. */
export const customerPageBoxStyle: CSSProperties = {
  marginBottom: 'var(--space-3)',
};

export const mandateDevLinkStyle: CSSProperties = {
  color: 'inherit',
  textDecoration: 'underline',
};

/** Four characters, spaced so that they can be checked against a card in the other hand. */
export const customerPageDigitsStyle: CSSProperties = {
  maxWidth: '10rem',
  textAlign: 'center',
  letterSpacing: '0.35em',
  fontSize: 'var(--text-xl, 1.375rem)',
};
