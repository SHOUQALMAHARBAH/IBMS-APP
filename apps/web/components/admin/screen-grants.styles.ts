import type { CSSProperties } from 'react';

/**
 * OWNER DECISION 171 — the screen-grant list's four style objects.
 *
 * ⛔ A `*.styles.ts` FILE RATHER THAN INLINE OBJECTS, because `check:inline-styles` counts the
 * second kind and its budget may only fall. That gate deliberately does not count a declaration in
 * a `*.styles.ts`, which is the one place a new style object may be born.
 *
 * ⛔ AND NO `opacity` ANYWHERE — `check:opacity-muting`'s rule: axe measures the BLENDED colour, so
 * a muted line fails contrast while reading as muted to the author. `--ink-secondary` is the token
 * for a quieter line.
 */

export const screenGrantListStyle: CSSProperties = {
  listStyle: 'none',
  margin: '0.75rem 0 0',
  padding: 0,
  display: 'flex',
  flexDirection: 'column',
  gap: '0.5rem',
};

export const screenGrantRowStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '0.5rem',
  padding: '0.5rem 0',
  borderBlockEnd: '1px solid var(--border-subtle)',
};

export const screenGrantCountStyle: CSSProperties = {
  color: 'var(--ink-secondary)',
  marginInlineEnd: 'auto',
};

export const screenGrantNoteStyle: CSSProperties = {
  // The maker/checker line. Full width beneath the row's controls — `flexBasis: '100%'` rather
  // than a second row, so it stays attached to the control it is about when the list reflows.
  flexBasis: '100%',
  margin: '0.25rem 0 0',
  color: 'var(--ink-secondary)',
  fontSize: '0.875rem',
};
