'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import type { DataAttributes } from './data-attributes';
import {
  sdBackdropStyle,
  sdHeadingStyle,
  sdPanelStyle,
} from './shell-dialog.styles';

/*
 * A question the app shell asks between a request and its answer: the vacancy window and the second
 * proof of who is asking.
 *
 * ⚠️ IT STANDS OVER ANOTHER SURFACE, and that is why the keys are taken in the CAPTURE phase on
 * `window`: the act is often pressed inside a side panel whose own Escape and Tab listeners are on
 * `document`, and one Escape would close both and lose what was typed in the panel.
 */

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled])';

export function ShellDialog({
  heading,
  busy,
  onClose,
  testId,
  children,
  ...dataAttributes
}: {
  heading: string;
  /** While the answer is on its way the window cannot be left. */
  busy: boolean;
  onClose: () => void;
  testId: string;
  children: ReactNode;
} & DataAttributes) {
  const headingId = useId();
  const dialog = useRef<HTMLDivElement | null>(null);

  /* Focus goes in when the window opens and back to where it was when it closes. */
  useEffect(() => {
    const back = document.activeElement;
    dialog.current?.focus();
    return () => {
      if (back instanceof HTMLElement) back.focus();
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        if (!busy) onClose();
        return;
      }
      if (event.key !== 'Tab') return;
      event.stopPropagation();
      const nodes = dialog.current?.querySelectorAll<HTMLElement>(FOCUSABLE);
      if (!nodes || nodes.length === 0) {
        // Still loading: there is nothing to move to, and the page behind is not somewhere to go.
        event.preventDefault();
        dialog.current?.focus();
        return;
      }
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      const at = document.activeElement;
      const inside = dialog.current?.contains(at) && at !== dialog.current;
      if (event.shiftKey ? !inside || at === first : at === last) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [busy, onClose]);

  return (
    <div style={sdBackdropStyle} data-testid={`${testId}-backdrop`}>
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        tabIndex={-1}
        style={sdPanelStyle}
        data-testid={testId}
        {...dataAttributes}
      >
        <h2 id={headingId} style={sdHeadingStyle}>
          {heading}
        </h2>
        {children}
      </div>
    </div>
  );
}
