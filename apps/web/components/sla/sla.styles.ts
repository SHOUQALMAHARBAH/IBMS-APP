import type { CSSProperties } from 'react';

/**
 * The row-level control pair — the duration box beside its unit word, and the save/activate pair.
 *
 * ⚠️ ONE DECLARATION FOR BOTH, AND A `gap` RATHER THAN MARGINS. It is the `/invoices` finding
 * (walk finding 14) applied before it could happen again: a gap applies BETWEEN children only, so
 * the pair spaces itself correctly whichever one or two of the controls a policy's status shows,
 * which per-child margins cannot do.
 */
export const slaDurationFieldStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 'var(--space-2)',
};

/**
 * The create form's own footer — the save and the cancel.
 *
 * ⚠️ A `gap`, not a `{' '}` between two buttons, which is what this was: a literal space in JSX
 * sets the distance from the font's own metrics, so it changes with the type and is invisible to
 * anybody retuning the spacing scale.
 */
export const slaFormActionsStyle: CSSProperties = {
  display: 'flex',
  gap: 'var(--space-2)',
  marginTop: 'var(--space-2)',
};

/**
 * The form's three explanatory lines — the code's pattern, the regulatory note, and «a new policy
 * is born DRAFT».
 *
 * ⚠️ ONE DECLARATION FOR THREE SITES that each stated `{ fontSize: '0.8rem', color:
 * 'var(--ink-secondary)' }` inline, which is the repeated-shape class this message closed on six
 * dashboards. ⛔ And `--ink-secondary` rather than `opacity`: the third of these sentences is the
 * one telling a reader their new policy will not do anything until it is activated, so it is
 * exactly the legend-fainter-than-the-screen defect found on three dashboards here.
 */
export const slaFormHintStyle: CSSProperties = {
  fontSize: '0.8rem',
  color: 'var(--ink-secondary)',
};

/**
 * §3 finding 12 — the one declaration for the two muted lines under a process name.
 *
 * ⚠️ `--ink-muted` AND NOT `opacity`. Both lines carried `opacity: 0.7`, which is this
 * repository's recorded contrast-regression class and which `check:opacity-muting` counts — and
 * one of them is the policy CODE, the thing an inspector cites.
 */
export const slaMetaStyle: CSSProperties = {
  fontSize: 'var(--text-sm)',
  color: 'var(--ink-muted)',
};

/** What a duration was, one sentence a line (owner decision 137). */
export const slaChainListStyle: CSSProperties = {
  listStyle: 'none',
  margin: 'var(--space-1) 0',
  padding: 0,
  display: 'grid',
  gap: 'var(--space-1)',
};
