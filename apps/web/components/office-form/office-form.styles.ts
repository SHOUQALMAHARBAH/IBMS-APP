import type { CSSProperties } from 'react';

// CLOSING STAGE 1 — what the screens of the office's forms draw beside the shared styles.

/** A cell of the tie table: the whole of it opens its panel. */
export const ofCellStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-1)',
  width: '100%',
  minHeight: '2.5rem',
  alignContent: 'center',
  justifyContent: 'start',
  justifyItems: 'start',
  padding: 'var(--space-2)',
  textAlign: 'start',
  whiteSpace: 'normal',
  overflowWrap: 'anywhere',
};
export const ofCellQuietStyle: CSSProperties = {
  color: 'var(--ink-secondary)',
};
export const ofLineNameStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-1)',
  justifyItems: 'start',
  minWidth: '9rem',
};

/** One form of a place, with its number in the order and its acts. */
export const ofChosenStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-2)',
  padding: 'var(--space-3)',
  border: '1px solid var(--border-default)',
  borderRadius: 'var(--radius-md)',
  minWidth: 0,
};

/** Ticks that belong together, without the browser's own frame round them. */
export const ofPlainGroupStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-2)',
  margin: 0,
  padding: 0,
  border: 'none',
  minWidth: 0,
};
export const ofSearchStyle: CSSProperties = { maxWidth: '28rem' };

/** The acts of the review stay in reach while the form under them is read. */
export const ofBarStyle: CSSProperties = {
  position: 'sticky',
  top: 0,
  zIndex: 2,
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 'var(--space-2) var(--space-4)',
  padding: 'var(--space-3) var(--space-4)',
  border: '1px solid var(--border-default)',
  borderRadius: 'var(--radius-md)',
  background: 'var(--surface-card)',
  boxShadow: 'var(--shadow-sm)',
};
export const ofBarCountStyle: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-md)',
  fontWeight: 600,
};

export const ofPaperStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-2)',
  minWidth: 0,
};
export const ofFrameStyle: CSSProperties = {
  width: '100%',
  border: '1px solid var(--border-default)',
  borderRadius: 'var(--radius-md)',
  background: 'var(--surface-card)',
};

export const ofSectionStyle: CSSProperties = {
  border: '1px solid var(--border-subtle)',
  borderRadius: 'var(--radius-md)',
  background: 'var(--surface-card)',
  minWidth: 0,
};
/** The head of a section and the face of a line: one press opens it. */
export const ofHeadStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'flex-start',
  width: '100%',
  minHeight: 0,
  padding: 'var(--space-3) var(--space-4)',
  borderRadius: 0,
  color: 'var(--ink-primary)',
  fontSize: 'inherit',
  textAlign: 'start',
  whiteSpace: 'normal',
};
export const ofSectionHeadingStyle: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-md)',
};
/** Points at the words while shut, and down at the lines while open. */
export const ofChevronStyle = (
  open: boolean,
  rightToLeft: boolean,
): CSSProperties => ({
  flexShrink: 0,
  transform: `rotate(${open ? 90 : rightToLeft ? 180 : 0}deg)`,
  transition: 'transform var(--transition-fast)',
});
export const ofSectionNameStyle: CSSProperties = {
  flex: '1 1 12rem',
  minWidth: 0,
  fontWeight: 600,
  overflowWrap: 'anywhere',
};
export const ofLinesStyle: CSSProperties = {
  margin: 0,
  padding: 0,
  listStyle: 'none',
  borderTop: '1px solid var(--border-subtle)',
};
export const ofLineStyle = (state: {
  open: boolean;
  column: boolean;
}): CSSProperties => ({
  borderBottom: '1px solid var(--border-subtle)',
  borderInlineStart: `3px solid ${state.open ? 'var(--brand-600)' : 'transparent'}`,
  paddingInlineStart: state.column ? 'var(--space-5)' : 0,
  minWidth: 0,
});
export const ofLineFaceStyle: CSSProperties = {
  ...ofHeadStyle,
  padding: 'var(--space-2) var(--space-4)',
};
/** Long words are cut on the face of a line; its editor shows them whole. */
export const ofLineNameClampStyle = (hidden: boolean): CSSProperties => ({
  flex: '1 1 12rem',
  minWidth: 0,
  display: '-webkit-box',
  WebkitLineClamp: 2,
  WebkitBoxOrient: 'vertical',
  overflow: 'hidden',
  overflowWrap: 'anywhere',
  fontSize: 'var(--text-base)',
  color: hidden ? 'var(--ink-secondary)' : 'var(--ink-primary)',
  textDecoration: hidden ? 'line-through' : 'none',
});
export const ofEditorStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-3)',
  padding: 'var(--space-3) var(--space-4) var(--space-4)',
  background: 'var(--surface-sunken)',
  minWidth: 0,
};
/** Two boxes side by side where there is room for both. */
export const ofPairStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(12rem, 100%), 1fr))',
  gap: 'var(--space-3)',
  alignItems: 'start',
  minWidth: 0,
};
export const ofDoubtStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-2)',
  padding: 'var(--space-3)',
  border: '1px solid var(--warning-border)',
  borderRadius: 'var(--radius-md)',
  background: 'var(--warning-bg)',
  color: 'var(--warning-ink)',
  minWidth: 0,
};
export const ofDoubtTextStyle: CSSProperties = {
  margin: 0,
  overflowWrap: 'anywhere',
};
export const ofAddRowStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'var(--space-2)',
  padding: 'var(--space-3) var(--space-4)',
};
