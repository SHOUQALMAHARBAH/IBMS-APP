import type { CSSProperties } from 'react';

/**
 * The two name boxes and the category select, stacked, while a row is being corrected.
 *
 * ⚠️ A grid with a `gap` rather than three self-spacing controls — the `/invoices` finding (walk
 * finding 14) applied before it could happen again: a gap applies BETWEEN children only, so the
 * stack spaces itself correctly however many of the three a cell shows.
 */
export const lineEditStackStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-2)',
};

/**
 * The screen's quiet sentences — the «both names are required» note, the «an office cannot mint a
 * code» note, and the locked-row word.
 *
 * ⚠️ `--ink-secondary` AND NOT `opacity`: opacity on an ancestor is invisible to a computed-colour
 * contrast check, so an axe run passes while the text is genuinely too faint —
 * `check:opacity-muting` is the gate that reports it, and three dashboards in this message had
 * made the legend explaining their own blanks the least legible thing on the screen.
 */
export const lineHintStyle: CSSProperties = {
  fontSize: '0.8rem',
  color: 'var(--ink-secondary)',
  margin: 0,
};
