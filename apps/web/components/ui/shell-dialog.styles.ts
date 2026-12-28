import type { CSSProperties } from 'react';
import { dialogBackdrop } from './design-system.styles';

/** The window asks a question before an act, over whatever is open, a side panel included. */
export const sdBackdropStyle: CSSProperties = {
  ...dialogBackdrop,
  padding: 'var(--space-3)',
  zIndex: 110,
};

export const sdPanelStyle: CSSProperties = {
  background: 'var(--surface-card)',
  color: 'var(--ink-primary)',
  borderWidth: 1,
  borderStyle: 'solid',
  borderColor: 'var(--border-default)',
  borderRadius: 'var(--radius-lg)',
  boxShadow: 'var(--shadow-lg)',
  padding: 'var(--space-5)',
  inlineSize: 'min(38rem, 100%)',
  maxBlockSize: 'calc(100dvh - 2 * var(--space-3))',
  overflowY: 'auto',
  display: 'grid',
  gap: 'var(--space-4)',
  textAlign: 'start',
};

export const sdHeadingStyle: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-lg)',
  overflowWrap: 'anywhere',
};
