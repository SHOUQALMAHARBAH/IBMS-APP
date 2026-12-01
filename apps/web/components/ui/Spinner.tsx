'use client';

import type { CSSProperties } from 'react';

import { VISUALLY_HIDDEN } from './a11y.styles';
import type { DataAttributes } from './data-attributes';
import { spinnerCircle, spinnerWrap, type SpinnerSizeName } from './design-system.styles';

/*
 * SOMETHING IS HAPPENING AND IT IS TAKING LONGER THAN A MOMENT. Owner message 65 §2's «Loading
 * indicator on any wait over a moment».
 *
 * ## ⛔ THIS IS NOT A REPLACEMENT FOR `Skeleton`, AND CHOOSING WRONG IS THE COMMON MISTAKE
 *
 * `Skeleton` stands in for CONTENT WHOSE SHAPE IS KNOWN — a table that is about to have six rows
 * — so the layout does not jump when the rows arrive. That is the right answer for a page load
 * and it is what the frontend directive's four-state rule asks for.
 *
 * A spinner is for a wait with NO shape to stand in for: a button that is saving, a figure being
 * recomputed in place, a panel waiting on one value. Using a spinner where a skeleton belongs
 * gives the reader a spinning circle and then a page that jumps.
 *
 * ⟶ `Button`'s own `loading` prop already handles the busy-button case and keeps the label
 *   beside it, which the design system requires («a busy Button keeps its label beside a
 *   spinner»). Reach for this one for an INLINE wait that is not a button and not a page.
 *
 * ## THE DELAY IS THE POINT
 *
 * «Over a moment» is in the owner's own instruction. A spinner that appears for 80ms is a flash
 * of noise that makes a fast system feel broken, so `delayMs` defaults to 400 and NOTHING is
 * rendered before it elapses. ⚠️ The delay is implemented in CSS rather than with a timer: an
 * `animation-delay` on the opacity means no state, no re-render, and no `setTimeout` to clean
 * up — and under `prefers-reduced-motion` the global block collapses the whole animation, so a
 * reader who asked for no motion gets the indicator IMMEDIATELY rather than never.
 */

export interface SpinnerProps extends DataAttributes {
  /** What is being waited for. Announced; ⛔ a bare circle says nothing. */
  label: string;
  size?: SpinnerSizeName;
  /** Milliseconds before it becomes visible. Default 400. */
  delayMs?: number;
  style?: CSSProperties;
}

export function Spinner({ label, size = 'md', delayMs = 400, style, ...dataAttributes }: SpinnerProps) {
  return (
    <span
      role="status"
      aria-live="polite"
      style={style ? { ...spinnerWrap, ...style } : spinnerWrap}
      data-spinner="true"
      {...dataAttributes}
    >
      <span
        aria-hidden="true"
        style={spinnerCircle(size, delayMs)}
      />
      {/* The sentence is what a screen reader gets, and it is off-screen rather than absent so
          the indicator stays a circle visually. */}
      <span style={VISUALLY_HIDDEN}>{label}</span>
    </span>
  );
}
