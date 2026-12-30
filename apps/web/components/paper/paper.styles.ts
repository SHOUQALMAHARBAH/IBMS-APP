import type { CSSProperties } from 'react';

/** In the page for the questions asked of it (which form, which panel), and absent from its layout. */
export const paperBoxStyle: CSSProperties = { display: 'contents' };

export const paperOffersStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-2)',
  marginBlockStart: 'var(--space-2)',
};

export const paperOfferRowStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 'var(--space-2)',
};

export const paperOfferNameStyle: CSSProperties = {
  flex: '1 1 12rem',
  minWidth: 0,
  overflowWrap: 'anywhere',
};
