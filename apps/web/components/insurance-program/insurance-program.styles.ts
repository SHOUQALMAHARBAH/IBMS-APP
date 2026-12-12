import type { CSSProperties } from 'react';

export const programTableStyle: CSSProperties = {
  width: '100%',
  borderCollapse: 'collapse',
  marginTop: '1rem',
};

export const programCellStyle: CSSProperties = {
  textAlign: 'start',
  padding: '0.5rem 0.6rem',
  borderBottom: '1px solid var(--border-subtle)',
  verticalAlign: 'top',
};

export const programCellNumStyle: CSSProperties = {
  ...programCellStyle,
  textAlign: 'end',
  fontVariantNumeric: 'tabular-nums',
};

export const programPanelStyle: CSSProperties = {
  marginTop: '1rem',
  padding: '1rem',
  border: '1px solid var(--border-default)',
  borderRadius: '0.5rem',
  background: 'var(--surface-sunken)',
};

/*
 * 🔴 §2 DARK THEME — «برامج التأمين الوانها في الوضع الداكن مش واضحة نهائيا يعني لون الديف رمادي
 * و اللون الخط ابيض».
 *
 * MEASURED, AND HER SENTENCE IS A DESCRIPTION OF THE CAUSE: this style is on a `<button>` and it
 * declared NEITHER `background` NOR `color`. A button with no background gets the USER AGENT'S
 * OWN grey — which the dark theme does not touch — while the text inherits the page's near-white
 * ink. ⟶ A grey box with white text, exactly what she read back.
 *
 * ⚠️ AND IT IS NOT A DARK-THEME BUG AT ALL, which is why the theme blocks were the wrong place to
 * look: the grey is the browser's default, so no token redefinition can reach it. The fix is for
 * the element to STATE its ground, which is what `Card` does and what `Tile` was given earlier
 * today for the same reason.
 *
 * ⚠️ `font: inherit` and `textAlign: start` with it: a button also carries the UA's own font and
 * centre alignment, so a card-sized one renders as a different card from the `Card` beside it
 * unless it says otherwise — «كل وحدة تصميم» arriving from inside the element.
 *
 * ⛔ A SWEEP AND NOT A SCREEN. `scripts/measurements/ua-default-surfaces.py` finds every style
 * object that makes a pressable surface and leaves the UA's ground showing; her own walk grouped
 * the two that matter — «و نفس الشي طلبات عروض الأسعار شكلها مثل برامج التأمين» — and the
 * measurement agrees with her, because they carry the identical defect.
 */
export const programListCardStyle: CSSProperties = {
  display: 'block',
  width: '100%',
  textAlign: 'start',
  padding: '1rem',
  border: '1px solid var(--border-default)',
  background: 'var(--surface-card)',
  color: 'var(--ink-primary)',
  font: 'inherit',
  borderRadius: '0.5rem',
  cursor: 'pointer',
  marginBottom: '0.75rem',
};

export const programActionsStyle: CSSProperties = {
  display: 'flex',
  gap: '0.75rem',
  flexWrap: 'wrap',
  marginTop: '1.5rem',
};
