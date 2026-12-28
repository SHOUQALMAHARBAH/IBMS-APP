import type { CSSProperties } from 'react';

/**
 * A request's acts, stacked: the start control where the request is still open, the outcome note,
 * then the two acts that close it.
 *
 * ⚠️ A `gap` rather than per-child margins — a gap applies BETWEEN children only, so the stack
 * spaces itself correctly whether or not the start control is showing.
 */
export const srActionStackStyle: CSSProperties = {
  display: 'inline-flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
  gap: 'var(--space-2)',
  minWidth: '13rem',
};

/** The two closing acts, side by side. */
export const srActionRowStyle: CSSProperties = {
  display: 'inline-flex',
  gap: 'var(--space-2)',
};

/** MODULE 12 item 5 — the responsible employee's name over the hand-over button; no minimum width. */
export const srResponsibleStyle: CSSProperties = {
  display: 'inline-flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
  gap: 'var(--space-1)',
};
