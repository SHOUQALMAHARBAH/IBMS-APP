'use client';

import { forwardRef, useId, useState } from 'react';
import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from 'react';

import { VISUALLY_HIDDEN } from './a11y.styles';
import {
  buttonInert,
  buttonReasonBubble,
  buttonReasonWrap,
} from './design-system.styles';

/*
 * The one button in the system. Frontend directive §6: the same action is
 * styled the same way in every module, so a variant is chosen by what the
 * action MEANS, never by which screen it happens to be on.
 *
 *   primary   the single main action on a screen (Submit, Approve, Save)
 *   secondary a real but non-primary action (Cancel, Export, Back)
 *   danger    destructive or refusing (Delete, Reject) — always paired with
 *             a confirmation step, never a one-click destroy
 *   ghost     low-emphasis, typically inside a table row or card header
 */
export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';
export type ButtonSize = 'sm' | 'md';

const BASE: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 'var(--space-2)',
  fontFamily: 'inherit',
  fontWeight: 'var(--weight-medium)' as CSSProperties['fontWeight'],
  borderRadius: 'var(--radius-md)',
  border: '1px solid transparent',
  cursor: 'pointer',
  transition: 'background var(--transition-fast), border-color var(--transition-fast), color var(--transition-fast)',
  whiteSpace: 'nowrap',
  textDecoration: 'none',
};

const SIZES: Record<ButtonSize, CSSProperties> = {
  sm: { padding: 'var(--space-1) var(--space-3)', fontSize: 'var(--text-sm)', minHeight: '1.875rem' },
  md: { padding: 'var(--space-2) var(--space-4)', fontSize: 'var(--text-base)', minHeight: '2.25rem' },
};

const VARIANTS: Record<ButtonVariant, CSSProperties> = {
  primary: {
    background: 'var(--brand-600)',
    borderColor: 'var(--brand-600)',
    // `--on-brand`, not a literal white. The dark theme flips the fill to a light blue, where
    // white would measure 3.02:1 — the defect reference page B shipped — so the ink has to be a
    // token the theme can move and `token-contrast.py` can check.
    color: 'var(--on-brand)',
  },
  secondary: {
    background: 'var(--surface-card)',
    borderColor: 'var(--border-default)',
    color: 'var(--ink-primary)',
  },
  danger: {
    background: 'var(--danger-bg)',
    borderColor: 'var(--danger-border)',
    color: 'var(--danger-ink)',
  },
  ghost: {
    background: 'transparent',
    borderColor: 'transparent',
    color: 'var(--ink-brand)',
  },
};

/*
 * ## 🔴 THE DISABLED TREATMENT IS NO LONGER `opacity`, AND THAT IS THE DESIGN SYSTEM'S ONE
 * ## DELIBERATE CHANGE TO AN EXISTING PART
 *
 * `docs/design-system/README.md` states it twice — in «States»: *«Disabled: `surface-sunken`
 * fill, `ink-muted` text — readable, never faded with opacity»*, and again in «Intentional
 * additions»: *«One intentional change: disabled buttons are no longer faded with opacity.»*
 *
 * This file shipped `opacity: 0.55`. Multiplying every colour by 0.55 takes a label that passed
 * contrast and makes it fail — which is the whole reason `check:opacity-muting` exists here as a
 * ratchet, and this button was one of its sites. A disabled control still has to be READ: it is
 * how a person learns the action exists and what it needs.
 *
 * ⟶ `surface-sunken` behind `ink-muted` ink, both tokens, both checked in both themes.
 *
 * ## AND A DISABLED BUTTON SAYS WHY — WHICH FORCED `aria-disabled` RATHER THAN `disabled`
 *
 * Owner message 65 §2 wants the reason «visible on hover and focus, read by screen readers».
 *
 * 🔴 A `disabled` ELEMENT CANNOT DO ANY OF THAT. The HTML attribute removes the control from the
 * tab order, so it never receives focus; it suppresses hover events in several browsers; and
 * most screen readers skip a disabled control's description entirely. So a reason attached to a
 * `disabled` button is a sentence nobody can reach — the `data-*` defect in another shape:
 * present in the markup, and going nowhere.
 *
 * ⟶ When a reason is given the button is `aria-disabled="true"` instead: still focusable, still
 *   announced, with the reason wired through `aria-describedby`, and the click BLOCKED in the
 *   handler. `disabled` is kept for the no-reason case, where there is nothing to read anyway.
 *
 * ⚠️ THE BLOCK IS THE LOAD-BEARING HALF. `aria-disabled` is an announcement, not an enforcement:
 * without the guard in `onClick` this would be a button that says it is disabled and fires.
 */
export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Renders the button inert with a busy cursor and blocks the click. */
  loading?: boolean;
  fullWidth?: boolean;
  /**
   * Why this action is not available, in the reader's own language.
   *
   * Giving it switches the button to `aria-disabled` so the sentence can actually be reached —
   * see the note above. ⛔ It does not imply `disabled`: pass `disabled` as well.
   */
  disabledReason?: string;
  children: ReactNode;
}

/*
 * ⚠️ `forwardRef` BECAUSE A DIALOG HAS TO PUT FOCUS ON ONE. `ConfirmDialog` focuses its CANCEL
 * button on open — the fourth of the four things a dialog must get right — and without a
 * forwarded ref it could not reach the element to do it. A `querySelector` into the panel would
 * have worked and would have coupled the dialog to this component's markup.
 */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({
  variant = 'secondary',
  size = 'md',
  loading = false,
  fullWidth = false,
  disabled,
  disabledReason,
  style,
  children,
  onClick,
  ...rest
}: ButtonProps, ref) {
  const isInert = disabled || loading;
  const reasonId = useId();
  const [showReason, setShowReason] = useState(false);
  // A reason is only reachable while the control is focusable, which means `aria-disabled`.
  const explains = Boolean(isInert && disabledReason && !loading);

  const button = (
    <button
      {...rest}
      ref={ref}
      // ⛔ EXACTLY ONE OF THESE. `disabled` wins where there is nothing to read; `aria-disabled`
      // where there is, because the native attribute would hide the sentence it exists to show.
      disabled={explains ? undefined : isInert}
      aria-disabled={explains ? true : undefined}
      aria-describedby={explains ? reasonId : rest['aria-describedby']}
      aria-busy={loading || undefined}
      onClick={(event) => {
        // THE ENFORCEMENT. `aria-disabled` announces; it does not prevent.
        if (isInert) {
          event.preventDefault();
          return;
        }
        onClick?.(event);
      }}
      onMouseEnter={explains ? () => setShowReason(true) : rest.onMouseEnter}
      onMouseLeave={explains ? () => setShowReason(false) : rest.onMouseLeave}
      onFocus={explains ? () => setShowReason(true) : rest.onFocus}
      onBlur={explains ? () => setShowReason(false) : rest.onBlur}
      style={{
        ...BASE,
        ...SIZES[size],
        ...VARIANTS[variant],
        ...(fullWidth ? { width: '100%' } : null),
        ...(isInert
          ? { ...buttonInert, cursor: loading ? 'progress' : 'not-allowed' }
          : null),
        ...style,
      }}
    >
      {children}
    </button>
  );

  if (!explains) return button;

  return (
    /* `position: relative` so the bubble is placed against the button rather than the page, and
       `display: inline-flex` so wrapping does not change the button's own layout. */
    <span style={buttonReasonWrap(fullWidth)}>
      {button}
      {/*
       * ALWAYS RENDERED, never conditionally mounted. `aria-describedby` points at this id, and
       * a referenced element that does not exist until hover is a description a screen reader
       * cannot find.
       *
       * 🔴 AND THE HIDDEN STATE IS `VISUALLY_HIDDEN`, NOT `visibility: hidden`. The first version
       * of this used `visibility: hidden`, one line under a comment arguing that the element has
       * to stay reachable — and `visibility: hidden` REMOVES A NODE FROM THE ACCESSIBILITY TREE,
       * so the description `aria-describedby` points at would have been unreachable in exactly
       * the case this whole branch exists for. `display: none` would have been the same mistake.
       *
       * ⟶ Off-screen-but-present is the only state that is both invisible and announced.
       */}
      <span
        id={reasonId}
        role="note"
        data-disabled-reason={disabledReason}
        style={showReason ? buttonReasonBubble : VISUALLY_HIDDEN}
      >
        {disabledReason}
      </span>
    </span>
  );
});
