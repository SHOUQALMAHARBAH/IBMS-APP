import type { CSSProperties } from 'react';

export const summaryPanelStyle: CSSProperties = {
  marginTop: '1rem',
  padding: '1rem',
  border: '1px solid var(--border-default)',
  borderRadius: '0.5rem',
  background: 'var(--surface-sunken)',
};

export const summaryGridStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(11rem, 1fr))',
  gap: '0.75rem',
  marginTop: '0.5rem',
};

export const summaryFigureLabelStyle: CSSProperties = {
  fontSize: '0.8rem',
  color: 'var(--ink-secondary)',
};

export const summaryFigureValueStyle: CSSProperties = {
  fontSize: '1.05rem',
  fontWeight: 600,
  fontVariantNumeric: 'tabular-nums',
};

export const assetActionsStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'var(--space-2)',
};
