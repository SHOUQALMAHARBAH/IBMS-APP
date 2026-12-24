import type { CSSProperties } from 'react';

/** Named constants, not inline objects: `check:inline-styles` counts every `style={{`. */
export const m6StackStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-3, 0.75rem)',
};
export const m6RowStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'var(--space-2, 0.5rem)',
  alignItems: 'center',
};
export const m6CardStyle: CSSProperties = {
  // Longhands, not the `border` shorthand: the held card overrides the colour alone.
  borderWidth: 1,
  borderStyle: 'solid',
  borderColor: 'var(--border-subtle)',
  borderRadius: 8,
  padding: '0.75rem 1rem',
  display: 'grid',
  gap: '0.5rem',
};
export const m6HeadingStyle: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-md, 1rem)',
};
export const m6QuietStyle: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-sm, 0.875rem)',
  color: 'var(--ink-secondary)',
};
/** A withdrawn company answer: it stays on the record, struck (module 19 part 0 item 5). */
export const m6StruckStyle: CSSProperties = {
  textDecoration: 'line-through',
  color: 'var(--ink-secondary)',
};
export const m6CheckStyle: CSSProperties = {
  width: 'auto',
  minHeight: 0,
};
export const m6CheckLabelStyle: CSSProperties = {
  display: 'flex',
  gap: '0.5rem',
  alignItems: 'center',
  fontSize: 'var(--text-sm, 0.875rem)',
};
export const m6HeldStyle: CSSProperties = {
  ...m6CardStyle,
  borderColor: 'var(--danger-ink)',
};
export const m6ListStyle: CSSProperties = {
  margin: 0,
  paddingInlineStart: '1.25rem',
  fontSize: 'var(--text-sm, 0.875rem)',
};
export const m6LetterStyle: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-sm, 0.875rem)',
  whiteSpace: 'pre-wrap',
};

/**
 * Two office-wide FIGURES side by side. `/settings/duty-segregation` measured 1419px against a
 * 900px viewport (1.6 screens) the moment a second one-number card joined the first — decision
 * 199 item 17's ceiling is a screen and a half, and its budget is zero. Two cards that each hold
 * one number share a line; below 20rem each they stack again.
 */
export const m6PairStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(20rem, 1fr))',
  gap: 'var(--space-4)',
  alignItems: 'start',
};
