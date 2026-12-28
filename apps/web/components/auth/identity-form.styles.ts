import type { CSSProperties } from 'react';

/** The veil over the whole app. Above every side panel and dialog: an act inside one may ask. */
export const identityOverlayStyle: CSSProperties = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(0, 0, 0, 0.6)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 9999,
};

export const identityCardStyle: CSSProperties = {
  background: 'var(--surface-card)',
  color: 'var(--ink-primary)',
  padding: 'var(--space-5)',
  borderRadius: 'var(--radius-lg)',
  width: '22rem',
  maxWidth: '90vw',
  boxShadow: 'var(--shadow-lg)',
};

export const identityTitleStyle: CSSProperties = { marginTop: 0 };

export const identityIntroStyle: CSSProperties = {
  color: 'var(--ink-secondary)',
};

export const identityErrorStyle: CSSProperties = {
  color: 'var(--danger-ink)',
  fontSize: 'var(--text-sm)',
};

/** The form's own spacing: a label never touches the box above it. */
export const identityFormStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-4)',
  marginTop: 'var(--space-4)',
};

export const identityActsStyle: CSSProperties = {
  display: 'flex',
  gap: 'var(--space-3)',
  marginTop: 'var(--space-2)',
};
