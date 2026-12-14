import type { CSSProperties } from 'react';

/*
 * `/settings/customer-import`'s own declarations — owner decision 199 ruling 2, item 10.
 *
 * ⚠️ A FILE RATHER THAN FOUR OBJECT LITERALS IN THE SCREEN, which `check:inline-styles` would
 * refuse and be right to: this screen's whole complaint is that its layout was decided nowhere.
 */

/**
 * The native file input, present and unseen.
 *
 * 🔴 IT IS NOT `display: none`. A hidden-by-display input cannot be focused, and this one is the
 * control: `customer-import.spec.ts` sets files on it, and a keyboard reader reaches it through
 * the `Button` that clicks it. The clip-rect shape keeps it in the layout and in the
 * accessibility tree while taking it off the screen -- which is what lets the browser's own
 * English «Choose File / No file chosen» be replaced by Arabic without removing the control that
 * carries them.
 */
export const visuallyHiddenFileInput: CSSProperties = {
  position: 'absolute',
  width: '1px',
  height: '1px',
  padding: 0,
  margin: '-1px',
  overflow: 'hidden',
  clip: 'rect(0, 0, 0, 0)',
  whiteSpace: 'nowrap',
  border: 0,
};

/** The Arabic «choose a file» control and the chosen name beside it. */
export const importFileRowStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 'var(--space-3)',
  flexWrap: 'wrap',
};

/** The file's name, or «لم يُختَر ملف». ⛔ `--ink-secondary`, never an opacity. */
export const importFileNameStyle: CSSProperties = {
  color: 'var(--ink-secondary)',
};

/** A line of guidance under a step's heading. */
export const importHintStyle: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-sm)',
  color: 'var(--ink-secondary)',
};

/**
 * The «السابق / التالي» bar under the open step — message 73 row 4.
 *
 * ⚠️ `space-between` AND NOT A GAP, so «السابق» sits at the inline start and «التالي» at the end
 * whichever way the page reads — and the first step, which has no «السابق», still puts «التالي»
 * where every other step put it. A flex gap would slide it to the start on that one step, which is
 * the control moving under the reader's hand between steps.
 */
export const importStepNavStyle: CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  gap: 'var(--space-3)',
  marginBlockStart: 'var(--space-3)',
};
