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
