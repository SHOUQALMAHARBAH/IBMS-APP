import type { CSSProperties } from 'react';

/** The sections beside the one that is open; on a phone they stand above it. */
export const afLayoutStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'var(--space-4, 1rem)',
  alignItems: 'flex-start',
  minWidth: 0,
};
export const afNavStyle: CSSProperties = {
  flex: '1 1 15rem',
  display: 'grid',
  gap: 'var(--space-1, 0.25rem)',
  minWidth: 0,
};
export const afBodyStyle: CSSProperties = {
  flex: '999 1 min(34rem, 100%)',
  display: 'grid',
  gap: 'var(--space-4, 1rem)',
  minWidth: 0,
};
const navButton: CSSProperties = {
  justifyContent: 'space-between',
  whiteSpace: 'normal',
  textAlign: 'start',
};
export const afNavButtonStyle = (open: boolean): CSSProperties =>
  open
    ? {
        ...navButton,
        background: 'var(--info-bg)',
        borderColor: 'var(--info-border)',
        color: 'var(--info-ink)',
      }
    : navButton;

export const afBoxesStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(17rem, 100%), 1fr))',
  gap: 'var(--space-4, 1rem)',
  alignItems: 'start',
  minWidth: 0,
};
export const afBoxStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-1, 0.25rem)',
  minWidth: 0,
  // A jump to a box leaves it clear of the shell's own bar and of the save bar.
  scrollMarginBlock: '7rem',
};
export const afWideBoxStyle: CSSProperties = {
  ...afBoxStyle,
  gridColumn: '1 / -1',
};
export const afLabelStyle: CSSProperties = {
  fontSize: 'var(--text-sm)',
  fontWeight: 500,
  color: 'var(--ink-secondary)',
  overflowWrap: 'anywhere',
};
/** The paper's own words: read, never typed in. */
export const afPaperTextStyle: CSSProperties = {
  margin: 0,
  gridColumn: '1 / -1',
  lineHeight: 1.9,
  whiteSpace: 'pre-line',
  overflowWrap: 'anywhere',
};
export const afChoiceStyle = (on: boolean): CSSProperties => ({
  whiteSpace: 'normal',
  textAlign: 'start',
  ...(on
    ? {
        background: 'var(--info-bg)',
        borderColor: 'var(--info-border)',
        color: 'var(--info-ink)',
      }
    : null),
});
export const afSaveBarStyle: CSSProperties = {
  position: 'sticky',
  insetBlockEnd: 0,
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'var(--space-2, 0.5rem)',
  alignItems: 'center',
  padding: 'var(--space-3, 0.75rem)',
  background: 'var(--surface-card)',
  borderWidth: 1,
  borderStyle: 'solid',
  borderColor: 'var(--border-default)',
  borderRadius: 'var(--radius-md, 8px)',
};
export const afPushStyle: CSSProperties = { marginInlineStart: 'auto' };
export const afSummaryStyle: CSSProperties = {
  cursor: 'pointer',
  fontSize: 'var(--text-sm, 0.875rem)',
};

/** A table's lines stand a little apart; each is a card of its own. */
export const afTableStyle: CSSProperties = {
  ...afWideBoxStyle,
  gap: 'var(--space-3, 0.75rem)',
};
