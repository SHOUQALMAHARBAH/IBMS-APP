import type { CSSProperties } from 'react';

export const pageStyle: CSSProperties = {
  maxWidth: '60rem',
  margin: '0 auto',
  padding: '2rem',
};

export const sectionStyle: CSSProperties = {
  marginTop: '2rem',
  padding: '1.5rem',
  border: '1px solid var(--border-default)',
  borderRadius: '0.5rem',
};

export const formRowStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: '1rem',
  alignItems: 'flex-end',
  marginTop: '1rem',
};

export const fieldStyle: CSSProperties = { flex: '1 1 12rem' };

export const inlineButtonStyle: CSSProperties = {
  padding: '0.5rem 1rem',
  cursor: 'pointer',
};

export const tableStyle: CSSProperties = {
  width: '100%',
  borderCollapse: 'collapse',
  marginTop: '1rem',
};

export const thStyle: CSSProperties = {
  textAlign: 'start',
  padding: '0.5rem',
  borderBottom: '1px solid var(--border-default)',
  fontSize: '0.85rem',
  opacity: 0.75,
};

export const tdStyle: CSSProperties = {
  padding: '0.5rem',
  borderBottom: '1px solid var(--border-subtle)',
  verticalAlign: 'top',
};

export const roleBadgeStyle: CSSProperties = {
  display: 'inline-block',
  fontSize: '0.75rem',
  padding: '0.15rem 0.5rem',
  borderRadius: '999px',
  // LONGHAND, DELIBERATELY, and never the `border` shorthand: the variant below
  // overrides `borderColor`, and React refuses to update a longhand on a rerender when the
  // shorthand is also set — *"can lead to styling bugs"*, which is its own warning
  // and not a style preference. Measured across the web tree: FOUR pairs had this
  // shape, and `style-shorthand-conflict.test.ts` refuses a fifth.
  borderWidth: '1px',
  borderStyle: 'solid',
  borderColor: 'var(--border-strong)',
  marginInlineEnd: '0.25rem',
  marginBottom: '0.25rem',
};

export const adminBadgeStyle: CSSProperties = {
  ...roleBadgeStyle,
  borderColor: 'var(--danger-ink)',
  color: 'var(--danger-ink)',
  fontWeight: 'bold',
};

export const decisionButtonRowStyle: CSSProperties = {
  display: 'flex',
  gap: '0.5rem',
  flexWrap: 'wrap',
};

export const decidedTagStyle: CSSProperties = {
  fontSize: '0.85rem',
  fontWeight: 'bold',
};

export const emptyStateStyle: CSSProperties = {
  marginTop: '1.5rem',
  opacity: 0.75,
};

/**
 * The gap above each of this screen's own sections.
 *
 * Closure B item 37 gave the screen a second section (the refusal for a reader holding neither
 * code), and `check:inline-styles` refused the batch at 1025 against a budget of 1024 — correctly:
 * a `style={{ marginTop: '2rem' }}` literal is a new improvisation site whichever branch it is in.
 * ⛔ The budget was NOT raised, which that gate's own message forbids by name. Both sections share
 * this declaration now, so the figure FELL rather than holding.
 */
export const acrSectionStyle: CSSProperties = { marginTop: '2rem' };

/**
 * The subject's role badges, on one line that wraps.
 *
 * ⚠️ A `gap` rather than each badge spacing itself — the badges were siblings with no container,
 * so the distance between them came from whatever margin each carried.
 */
export const recertBadgeRowStyle: CSSProperties = {
  display: 'inline-flex',
  flexWrap: 'wrap',
  gap: 'var(--space-1)',
};

/**
 * The row's three decision acts, its combined-duty reason box where one is owed, and its own
 * refusal sentence.
 *
 * ⚠️ ONE DECLARATION AND A `gap`: the reason field appears only for a reviewer deciding their OWN
 * access, so a gap — which applies BETWEEN children only — is the one thing that spaces this
 * correctly whether or not it is showing.
 */
export const recertDecisionStackStyle: CSSProperties = {
  display: 'inline-flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
  gap: 'var(--space-2)',
  minWidth: '13rem',
};

/** The administrator-access record, as a disclosure under the page header's controls. */
export const adminRecordSectionStyle: CSSProperties = {
  marginTop: 'var(--space-4)',
};

/**
 * What the administrator record is evidence OF.
 *
 * ⚠️ `--ink-secondary`, which is what it already used — recorded here only because the two
 * properties were stated inline and this file is where this screen's shapes live.
 */
export const adminRecordIntroStyle: CSSProperties = {
  color: 'var(--ink-secondary)',
  fontSize: '0.85rem',
};
