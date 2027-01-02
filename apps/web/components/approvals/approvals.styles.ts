import type { CSSProperties } from 'react';

/** The stages of one request, side by side where they fit and under each other on a phone. */
export const apStagesStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(12rem, 100%), 1fr))',
  gap: 'var(--space-2)',
  margin: 0,
  padding: 0,
  listStyle: 'none',
};
export const apStageStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-1)',
  alignContent: 'start',
  padding: 'var(--space-3)',
  borderRadius: 'var(--radius-md)',
  border: '1px solid var(--border-subtle)',
  background: 'var(--surface-sunken)',
  minWidth: 0,
};
export const apWaitingStageStyle: CSSProperties = {
  ...apStageStyle,
  border: '1px solid var(--border-strong)',
  background: 'var(--surface-card)',
};
/** A stage of the form: its role beside the button that takes it out. */
export const apStageRowStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'end',
  gap: 'var(--space-2)',
};
export const apStageFieldStyle: CSSProperties = {
  flex: '1 1 14rem',
  minWidth: 0,
};
