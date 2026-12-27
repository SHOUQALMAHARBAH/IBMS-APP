import type { CSSProperties } from 'react';

/*
 * MODULE 13 — the few styles the broker-relations screens need beyond the claim-follow set they
 * already share. Named constants in a styles file, never an object written at a JSX site.
 */

/** A field that is a list of check boxes: label, list, hint and refusal, with `Field`'s own gap. */
export const brPickFieldStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-1)',
  minWidth: 0,
};

/** The drawn label of such a field — the same drawing as `Field`'s label. */
export const brLabelStyle: CSSProperties = {
  fontSize: 'var(--text-sm)',
  fontWeight: 'var(--weight-medium)' as CSSProperties['fontWeight'],
  color: 'var(--ink-secondary)',
};

/** The star of a required field — the same drawing as `Field`'s. */
export const brRequiredMarkStyle: CSSProperties = {
  color: 'var(--danger-ink)',
  marginInlineStart: '0.15rem',
};

/**
 * What a screen's tab panel holds, one under the other WITH ROOM BETWEEN: a notice, a second
 * notice, the search box, the list. The template's panel has no gap of its own, so a notice
 * touched the card or the notice under it.
 */
export const brPanelStackStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-4, 1rem)',
  minWidth: 0,
};
