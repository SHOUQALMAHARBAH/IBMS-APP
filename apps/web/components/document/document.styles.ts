import type { CSSProperties } from 'react';

/**
 * OWNER DECISION 128's stamp beside a file name — moved out of `app/(app)/documents/page.tsx`
 * when that screen went onto `ListPage` in message 70 §5.
 *
 * A NAMED style, because `check:screen-pass`'s inline budget may only FALL: a new site moves the
 * declaration out rather than the number up.
 *
 * ⚠️ `--surface-card`, NOT `--surface-raised`. `globals.css:126` records that three sites
 * referenced an undefined surface for months and rendered with no background at all, and the same
 * mistake was made again in message 42 inside the comment warning about it.
 * `check:css-properties` is what catches it; run it by name, it is in no chain.
 */
export const stampStyle: CSSProperties = {
  marginInlineStart: 'var(--space-2)',
  padding: '0 var(--space-1)',
  borderRadius: 'var(--radius-sm)',
  background: 'var(--surface-card)',
  border: '1px solid var(--border-default)',
  fontSize: '0.75rem',
};

/**
 * A row's acts, stacked. ⚠️ A `gap` and not per-child margins: at most three of the four controls
 * are ever on screen together, and a gap applies BETWEEN children only — which is the repair
 * `InvoiceCollectionControls` earned in message 70 §3, where three self-spacing siblings sat at
 * whatever distance each one's own margin gave it.
 */
export const docActionStackStyle: CSSProperties = {
  display: 'inline-flex',
  flexWrap: 'wrap',
  gap: 'var(--space-2)',
  alignItems: 'center',
};
