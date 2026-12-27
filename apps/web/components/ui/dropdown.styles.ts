import type { CSSProperties } from 'react';

import { CONTROL } from './control.styles';

/** The closed box: one line, the chosen name, and the arrow. */
export function dropdownFace(input: {
  open: boolean;
  invalid: boolean;
  disabled: boolean;
  placeholder: boolean;
}): CSSProperties {
  return {
    ...CONTROL,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 'var(--space-2)',
    textAlign: 'start',
    cursor: input.disabled ? 'not-allowed' : 'pointer',
    color: input.placeholder ? 'var(--ink-muted)' : 'var(--ink-primary)',
    ...(input.open
      ? {
          borderColor: 'var(--brand-600)',
          boxShadow: '0 0 0 2px var(--brand-100)',
        }
      : null),
    ...(input.invalid ? { borderColor: 'var(--danger-border)' } : null),
    ...(input.disabled
      ? { background: 'var(--surface-sunken)', color: 'var(--ink-muted)' }
      : null),
  };
}

export const dropdownFaceText: CSSProperties = {
  minWidth: 0,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
};

export const dropdownArrow = (open: boolean): CSSProperties => ({
  flex: 'none',
  display: 'grid',
  color: 'var(--ink-muted)',
  transform: open ? 'rotate(-90deg)' : 'rotate(90deg)',
  transition: 'transform var(--transition-fast)',
});

export const dropdownWrap: CSSProperties = {
  position: 'relative',
  minWidth: 0,
};

/** The real `<select>`: it carries the value, the label, the keyboard focus and the browser's own
 * «required», lies exactly over the box the reader sees, and is never what is clicked. */
export const dropdownNative: CSSProperties = {
  position: 'absolute',
  insetBlockStart: 0,
  insetInlineStart: 0,
  inlineSize: '100%',
  blockSize: '100%',
  margin: 0,
  opacity: 0,
  pointerEvents: 'none',
};

export const dropdownPanel: CSSProperties = {
  position: 'fixed',
  inset: 'auto',
  margin: 0,
  padding: 0,
  background: 'var(--surface-card)',
  color: 'var(--ink-primary)',
  border: '1px solid var(--border-default)',
  borderRadius: 'var(--radius-md)',
  boxShadow: 'var(--shadow-lg)',
  overflow: 'hidden',
  flexDirection: 'column',
  display: 'flex',
};

/** Lies over the words of the closed box and leaves its arrow, which closes the list. */
export const dropdownSearch: CSSProperties = {
  ...CONTROL,
  position: 'absolute',
  insetBlock: '1px',
  insetInlineStart: '1px',
  inlineSize: 'calc(100% - 2.5rem)',
  blockSize: 'auto',
  minHeight: 0,
  border: 0,
  paddingBlock: 0,
  background: 'var(--surface-card)',
  outline: 'none',
  boxShadow: 'none',
};

export const dropdownList: CSSProperties = {
  overflowY: 'auto',
  overscrollBehavior: 'contain',
  padding: 'var(--space-1)',
  minHeight: 0,
  outline: 'none',
};

export function dropdownOption(input: {
  active: boolean;
  chosen: boolean;
  disabled: boolean;
}): CSSProperties {
  return {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 'var(--space-3)',
    minHeight: '2.5rem',
    padding: 'var(--space-2) var(--space-3)',
    borderRadius: 'var(--radius-sm)',
    cursor: input.disabled ? 'not-allowed' : 'pointer',
    fontSize: 'var(--text-base)',
    fontWeight: input.chosen
      ? ('var(--weight-semibold)' as CSSProperties['fontWeight'])
      : undefined,
    color: input.disabled ? 'var(--ink-muted)' : 'var(--ink-primary)',
    background: input.active ? 'var(--surface-sunken)' : 'transparent',
  };
}

export const dropdownTick: CSSProperties = {
  flex: 'none',
  color: 'var(--brand-600)',
  fontWeight: 'var(--weight-semibold)' as CSSProperties['fontWeight'],
};

/** The caller's `style` was written for a `<select>`: its width belongs to the box, the rest of it
 * (padding, border, font) would draw the old one under the new. */
export function selectWrap(own: CSSProperties | undefined): CSSProperties {
  const {
    width,
    minWidth,
    maxWidth,
    margin,
    marginTop,
    marginBlockStart,
    flex,
  } = own ?? {};
  const kept = {
    width,
    minWidth,
    maxWidth,
    margin,
    marginTop,
    marginBlockStart,
    flex,
  };
  return {
    ...dropdownWrap,
    display: 'block',
    ...Object.fromEntries(
      Object.entries(kept).filter(([, value]) => value !== undefined),
    ),
  };
}

/** The open list where it was measured to fit; unseen until then. */
export const dropdownPlaced = (
  place: ({ left: number } & CSSProperties) | null,
): CSSProperties => ({
  ...dropdownPanel,
  ...(place ?? { visibility: 'hidden' }),
  insetInline: 'auto',
  left: place?.left,
});
