import type { CSSProperties } from 'react';

/**
 * The reason's floor, in characters — mirrored from `TRANSFER_REASON_MIN_LENGTH` on the api.
 *
 * ⚠️ A MIRROR, AND IT IS PINNED AS ONE. `apps/web` does not depend on `apps/api`, so this is a
 * copy; `owner-transfer-wire-value.test.ts` reads BOTH files as text and fails if the two numbers
 * stop agreeing. Without the pin, raising the server's floor would leave the button enabled on a
 * reason the server then refuses — a refusal the reader could not have predicted from the screen.
 */
export const TRANSFER_REASON_MIN_LENGTH = 10;

/** «الموظف المسؤول: …» above the picker. Secondary, because it states rather than asks. */
export const transferCurrentOwnerStyle: CSSProperties = {
  margin: 0,
  color: 'var(--ink-secondary)',
  fontSize: 'var(--text-sm)',
};

/**
 * The row the «نقل العميل» button sits on, on the lead and the prospect.
 *
 * ⚠️ ONE DECLARATION FOR BOTH rather than the inline `{{ margin: '0 0 1rem' }}` both screens
 * already use beside it — `check:inline-styles` refused the second copy (1027 → 1029) and was
 * right to: two screens carrying one spacing rule is where they start to disagree. ⛔ The
 * surrounding sites were NOT converted with it: that is message 61's lesson about paying for a
 * sweep one object at a time, and those belong to whoever next touches those screens.
 */
export const transferActionRowStyle: CSSProperties = { margin: '0 0 1rem' };
