import type { CSSProperties } from 'react';

/**
 * `/communications`' own shapes, moved out of the page when it went onto `ListPage` in message
 * 70 §5. `check:inline-styles`' SCREEN budget may only FALL, so a shape a screen needs moves its
 * declaration out rather than pushing the number up.
 */

/**
 * ⚠️ A TICK BOX IS NOT A `Field`. `Field` draws its label ABOVE the control, and a checkbox reads
 * as its label's subject only when the words sit beside it — the same call `/employees` records
 * for its «give them a login» box and every role in its fieldset.
 */
export const checkboxRowStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 'var(--space-2)',
};

/** The submit and the consent check, side by side. */
export const commActionRowStyle: CSSProperties = {
  display: 'flex',
  gap: 'var(--space-2)',
  flexWrap: 'wrap',
};

/**
 * 🔴 THE CONSENT ANSWER, AND WHY IT IS TWO NAMED STYLES RATHER THAN ONE WITH A COLOUR PICKED
 * INLINE.
 *
 * The line said whether marketing consent is on file, and it was faded with `opacity: 0.8` — so
 * the one sentence telling a sender whether they may lawfully send was the least legible thing in
 * the block. The opacity is gone; ⛔ the COLOUR stays, because here it is a MEANING and not
 * decoration: allowed and blocked are different answers and the colour is the fastest reading of
 * which one came back.
 *
 * ⛔ NOT `Note`, whose tones are `info | warning | neutral` — it has no `success`, so the allowed
 * half would have had to borrow a tone that says something else.
 */
export const consentAllowedStyle: CSSProperties = {
  color: 'var(--success-ink)',
};
export const consentBlockedStyle: CSSProperties = {
  color: 'var(--warning-ink)',
};
