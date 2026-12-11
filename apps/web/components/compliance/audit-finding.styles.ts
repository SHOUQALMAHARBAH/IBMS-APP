import type { CSSProperties } from 'react';

/**
 * The row's two acts, stacked.
 *
 * ⚠️ ONE DECLARATION AND A `gap`, where the page drew its own column flex with a `minWidth: 16rem`
 * of its own. A gap applies BETWEEN children only, so the stack spaces itself correctly whichever
 * one or two of the acts a reader's permissions show — which per-child margins cannot do.
 */
export const auditActionStackStyle: CSSProperties = {
  display: 'inline-flex',
  flexDirection: 'column',
  gap: 'var(--space-2)',
  minWidth: '16rem',
};

/** The remediation box beside its save button. */
export const auditActionRowStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 'var(--space-2)',
};

/**
 * `/transaction-monitoring`'s row acts.
 *
 * ⚠️ `flex-wrap` IS KEPT HERE, unlike the filter row the templates fixed: this is a cell holding at
 * most two short buttons, so wrapping is the right behaviour on a narrow screen — what a filter row
 * cannot do is hold a LEVEL, which a two-button pair has no concept of.
 */
export const alertActionRowStyle: CSSProperties = {
  display: 'inline-flex',
  flexWrap: 'wrap',
  gap: 'var(--space-2)',
};

/**
 * Machine text rendered as itself — decision 49's declared fallback, for a stored value this
 * product has no word for.
 *
 * ⚠️ ONE DECLARATION FOR TWO SCREENS. `/transaction-monitoring`'s unlisted `patternType` and
 * `/audit-trail`'s `entityType` each stated the identical two properties inline, which is the
 * repeated-shape class this message closed on six dashboards.
 */
export const machineTextStyle: CSSProperties = {
  fontFamily: 'var(--font-mono, monospace)',
  color: 'var(--ink-secondary)',
};
