'use client';

import { forwardRef, useId, useState } from 'react';
import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from 'react';

import { VISUALLY_HIDDEN } from './a11y.styles';
import { SaveWithPaperLabel } from './save-with-paper';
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
  transition:
    'background var(--transition-fast), border-color var(--transition-fast), color var(--transition-fast)',
  whiteSpace: 'nowrap',
  textDecoration: 'none',
};

const SIZES: Record<ButtonSize, CSSProperties> = {
  sm: {
    padding: 'var(--space-1) var(--space-3)',
    fontSize: 'var(--text-sm)',
    minHeight: '1.875rem',
  },
  md: {
    padding: 'var(--space-2) var(--space-4)',
    fontSize: 'var(--text-base)',
    minHeight: '2.25rem',
  },
};

/**
 * 🔴 THE FOUR FILLS READ THREE CUSTOM PROPERTIES, AND THE STYLESHEET OWNS THEIR VALUES —
 * owner decision 197 ruling 4 / message 71 item 9. This is what makes a HOVER colour possible.
 *
 * ## WHY IT HAD TO CHANGE SHAPE AT ALL
 *
 * `bundle.css` specifies `--brand-700` for the primary button's hover, and message 70 §8 reported
 * it as unbuildable: «`Button` sets its `background` inline, and changing it needs the four variant
 * fills to leave inline styles across every button in the product». The premise is right — an
 * inline declaration beats a stylesheet rule — and the conclusion does not follow.
 *
 * An inline `background: var(--btn-fill)` still WINS the cascade; the stylesheet never overrides
 * the declaration. What it overrides is the VALUE the declaration resolves, because a custom
 * property cascades like any other. ⟶ `.ws-btn-primary:hover { --btn-fill: var(--brand-700) }`
 * repaints the button without touching specificity, and ⛔ with no `!important` anywhere.
 *
 * ## ⛔ AND THE THREE WORDS STAY INLINE, WHICH IS LOAD-BEARING
 *
 * `expectBaseShapedPrimitive` asserts that a `Button` CARRIES `background`, `color` and `border`
 * inline — «or it is not the primitive» — and that the painted result still equals the base shape.
 * Both halves survive: the words are here, and the computed colours are the same tokens as before.
 * ⛔ Moving the fills out of inline styles, which is what message 70 thought was required, would
 * have broken that probe and touched every button in the product.
 *
 * ## ⚠️ A DISABLED BUTTON IS UNREACHABLE FROM THE HOVER LAYER, BY CONSTRUCTION
 *
 * `buttonInert` is spread AFTER this and sets `background: var(--surface-sunken)` DIRECTLY, so an
 * inert button's declaration does not read `--btn-fill` at all. A rule that changes that property
 * cannot repaint it — which is why the hover rules need no `:disabled` guard.
 *
 * ⚠️ AND EVERY PROPERTY HAS A FALLBACK EQUAL TO THE SECONDARY SHAPE. `check:css-properties`'
 * own rule is that a bare `var()` on an undefined property drops the WHOLE declaration, so a
 * button that somehow reached the DOM without its class would render with NO background at all.
 * The fallback is the base shape `globals.css` already paints for a bare control.
 */
const FILL: CSSProperties = {
  background: 'var(--btn-fill, var(--surface-card))',
  borderColor: 'var(--btn-border, var(--border-default))',
  // `--on-brand` for primary, not a literal white. The dark theme flips the fill to a light blue,
  // where white would measure 3.02:1 — the defect reference page B shipped — so the ink has to be
  // a token the theme can move and `token-contrast.py` can check. The class supplies which token.
  color: 'var(--btn-ink, var(--ink-primary))',
};

/**
 * Which class carries each variant's three colours. ⚠️ A TOTAL `Record` over the closed union, so
 * a fifth variant is a compile error rather than a button with no fill.
 */
const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary: 'ws-btn-primary',
  secondary: 'ws-btn-secondary',
  danger: 'ws-btn-danger',
  ghost: 'ws-btn-ghost',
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
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    {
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
    }: ButtonProps,
    ref,
  ) {
    const isInert = disabled || loading;
    const reasonId = useId();
    const [showReason, setShowReason] = useState(false);
    // A reason is only reachable while the control is focusable, which means `aria-disabled`.
    const explains = Boolean(isInert && disabledReason && !loading);

    const button = (
      <button
        {...rest}
        ref={ref}
        /*
         * ⚠️ MERGED WITH A CALLER'S OWN, never overwritten. Measured, no caller passes a `className`
         * today — but a primitive that silently dropped one is the recorded `IconField` fault (a
         * prop after the spread replacing what the primitive put there), and this is the same shape
         * facing the other way.
         */
        className={[VARIANT_CLASS[variant], rest.className]
          .filter(Boolean)
          .join(' ')}
        /*
         * ⚠️ THE VARIANT, READABLE FROM OUTSIDE — added in message 74 row 6.
         *
         * «Which control is the primary one» is a real claim about a screen and nothing could assert
         * it: the fill is a CSS custom property resolved by a class, so a test would have to read a
         * computed colour and compare it against a token. The eye-gates cannot see it either — they
         * measure size, overlap and position, not hierarchy.
         *
         * ⟶ Row 6 needed it because its failing-state sentence says «verify first», and a sentence
         *   naming an order beside two identical buttons has told the reader nothing.
         *
         * ⛔ It is NOT read by any styling. A `data-*` the product itself depends on would be a
         * second source of truth for the variant; this one is evidence only.
         */
        data-variant={variant}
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
          ...FILL,
          ...(fullWidth ? { width: '100%' } : null),
          ...(isInert
            ? { ...buttonInert, cursor: loading ? 'progress' : 'not-allowed' }
            : null),
          ...style,
        }}
      >
        {/*
        OWNER DECISION 241/5 — a form's save button says «احفظ مع الورقة» while the form holds a paper
        that is not saved. A button that names its own act among several (`name`) keeps its words.
      */}
        {rest.type === 'submit' && rest.name === undefined ? (
          /* Not ready, with its reason said: still the save button, so it still says what it saves.
           Inert with no reason is a form being sent, and it keeps the words it shows for that. */
          <SaveWithPaperLabel busy={Boolean(isInert) && !explains}>
            {children}
          </SaveWithPaperLabel>
        ) : (
          children
        )}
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
  },
);
