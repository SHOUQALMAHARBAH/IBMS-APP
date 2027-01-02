import type { CSSProperties } from 'react';

export const draftOfferActions: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'var(--space-2)',
  marginBlockStart: 'var(--space-2)',
};

export const pendingDrafts: CSSProperties = {
  marginBlockEnd: 'var(--space-4)',
  display: 'grid',
  gap: 'var(--space-2)',
};
