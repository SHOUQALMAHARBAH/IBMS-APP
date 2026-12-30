import type { CSSProperties } from 'react';

/**
 * MODULE 18 — the renewal work list, the rate and the office's window.
 *
 * Named constants, not inline objects: `check:inline-styles` counts every `style={{`.
 */

/** A note's sentence with the one control that follows it, on a line that wraps on a phone. */
export const rwNoteBodyStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'var(--space-2, 0.5rem) var(--space-3, 0.75rem)',
  alignItems: 'center',
  minWidth: 0,
};

/** What a list is narrowed to: a customer's name can be very long, and wraps inside the note. */
export const rwNarrowedTextStyle: CSSProperties = {
  minWidth: 0,
  overflowWrap: 'anywhere',
};

/** The year above the figures: a short box, not the width of the page. */
export const rwYearFieldStyle: CSSProperties = { minWidth: '9rem' };

/** A group's name in the rate table: a long line or company name wraps in its own cell. */
export const rwNameCellStyle: CSSProperties = {
  overflowWrap: 'anywhere',
  minWidth: '8rem',
};

/** Under a group's name: how many of its renewals the list will not show. On its own line. */
export const rwRowNoteStyle: CSSProperties = {
  display: 'block',
  fontSize: 'var(--text-sm, 0.875rem)',
  color: 'var(--ink-secondary)',
  overflowWrap: 'anywhere',
};

/** A figure that opens its cases: the number itself is the link, and reads left to right. */
export const rwFigureLinkStyle: CSSProperties = {
  fontVariantNumeric: 'tabular-nums',
  textDecoration: 'underline',
};

/** A link inside a sentence, told apart from the words round it. */
export const rwTextLinkStyle: CSSProperties = {
  color: 'var(--ink-brand)',
  textDecoration: 'underline',
};

/** The two acts of one line of the window table, side by side, wrapping on a phone. */
export const rwRowActsStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'var(--space-2, 0.5rem)',
  alignItems: 'center',
};

/** The table and the sentence over it never ask for more than the page gives. */
export const rwSectionStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-3, 0.75rem)',
  minWidth: 0,
};
