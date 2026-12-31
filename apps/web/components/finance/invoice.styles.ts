import type { CSSProperties } from 'react';

/** A line that asks for a look and blocks nothing — the invoices corrected from net to gross. */
export const correctedBannerStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 'var(--space-3)',
  padding: 'var(--space-3) var(--space-4)',
  border: '1px solid var(--warning-border)',
  borderRadius: 'var(--radius-md)',
  background: 'var(--warning-bg)',
  color: 'var(--warning-ink)',
};

export const invoiceSectionStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-4)',
};

export const financeFormStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-3)',
  // Fills a side panel, and does not stretch across a page.
  width: '100%',
  maxWidth: '32rem',
  gridTemplateColumns: 'minmax(0, 1fr)',
};

/** Two boxes of one instalment side by side, one under the other on a phone. */
export const scheduleRowStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(11rem, 100%), 1fr))',
  gap: 'var(--space-3)',
  alignItems: 'start',
};

export const cardLinesStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-1)',
};

export const quietLineStyle: CSSProperties = {
  color: 'var(--ink-muted)',
  fontSize: 'var(--text-sm)',
};

/** One quiet sentence on a line of its own, under what the cell says first. */
export const quietBlockStyle: CSSProperties = {
  ...quietLineStyle,
  display: 'block',
};

/** The quiet lines under a table that fills its card edge to edge. */
export const underTableStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-1)',
  padding: 'var(--space-3) var(--space-4)',
};

/** The acts above the invoices list, on one line where they fit. */
export const listActionsStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'var(--space-3)',
};

/** A quiet choice under the box it changes, at the reading edge and not across the whole form. */
export const otherCurrencyStyle: CSSProperties = { justifySelf: 'start' };
