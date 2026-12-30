'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { Button } from './Button';
import type { DataAttributes } from './data-attributes';
import {
  dialogActions,
  dialogBackdrop,
  dialogBody,
  dialogBodyText,
  dialogHeading,
  dialogIrreversible,
  dialogPanel,
} from './design-system.styles';

/*
 * ASK BEFORE SOMETHING IRREVERSIBLE. Owner message 65 §2; the design system's «Confirm dialog
 * before any irreversible act».
 *
 * ## 🔴 MEASURED FIRST: THERE WAS NO DIALOG IN THIS PRODUCT AT ALL
 *
 * Message 56 §2 measured it and recorded the answer: no modal, no `ConfirmDialog`, and no
 * `window.confirm` anywhere under `apps/web`. The house pattern was a COLLAPSED TRIGGER opening
 * an in-page section with a REQUIRED REASON — «the field IS the confirmation» — and
 * `insurers/[id]` is the richest instance.
 *
 * ⛔ SO THIS DOES NOT REPLACE THAT PATTERN, AND MUST NOT BE USED WHERE IT APPLIES. Where an act
 * needs a written reason, the reason box is the confirmation and it is already built
 * (`DiscardControl`, `CombinedDutyReasonField`). A dialog on top of it would ask twice and
 * record once.
 *
 * ⟶ THIS IS FOR THE OTHER CASE: a ONE-CLICK act that cannot be undone and takes no reason.
 *   Those are the ones message 65 §2 names — publishing a privacy notice, terminating an
 *   employee, deactivating an office or an insurer — and before this they fired on the first
 *   press with nothing between.
 *
 * ## THE FOUR THINGS A DIALOG HAS TO GET RIGHT, AND WHY EACH IS HERE
 *
 *   1. **FOCUS GOES IN AND COMES BACK.** On open, focus moves to the dialog; on close it returns
 *      to whatever opened it. Without the return a keyboard reader is dropped at the top of the
 *      document after every cancel.
 *   2. **FOCUS IS TRAPPED WHILE IT IS OPEN.** Tab cycles inside. A dialog you can tab out of is
 *      a dialog a screen-reader user answers without ever seeing.
 *   3. **ESCAPE CANCELS.** Never confirms.
 *   4. **THE CONFIRMING BUTTON IS NOT THE DEFAULT FOCUS.** Focus lands on CANCEL. An irreversible
 *      act whose confirm button is pre-focused is one Enter away from happening, which is the
 *      thing the dialog was added to prevent.
 *
 * ## ⛔ AND IT IS NOT `<dialog>`
 *
 * The native element's `showModal()` is imperative and its backdrop is not themeable through our
 * tokens in every browser we support. Worse, it moves the element to the top layer, which puts
 * it outside the `[data-theme]` subtree in some engines — so a dark-theme reader gets a
 * light-theme dialog. `role="dialog"` + `aria-modal` on a positioned div is the portable answer.
 */

const FOCUSABLE =
  'button:not([disabled]):not([tabindex="-1"]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export interface ConfirmDialogProps extends DataAttributes {
  open: boolean;
  /** What is being confirmed. From the dictionary. */
  heading: string;
  /** The consequence, in the reader's language. ⛔ Never «Are you sure?» — that says nothing. */
  body: ReactNode;
  /** The sentence that says this cannot be undone. */
  irreversibleNote?: string;
  /** The confirming button's own verb — the ACT, never «OK». */
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  /**
   * A THIRD ANSWER, for the one question that has three — leaving a form that holds an unsaved paper
   * (owner decision 241/5): save, leave and delete the paper, or stay. It stands between the other
   * two, and it is the destructive one of the three.
   */
  alternativeLabel?: string;
  onAlternative?: () => void;
  /** `danger` for a destroying act, `primary` for a publishing one. */
  tone?: 'danger' | 'primary';
  busy?: boolean;
  testId?: string;
}

export function ConfirmDialog({
  open,
  heading,
  body,
  irreversibleNote,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  alternativeLabel,
  onAlternative,
  tone = 'danger',
  busy = false,
  testId = 'confirm-dialog',
  ...dataAttributes
}: ConfirmDialogProps) {
  const headingId = useId();
  const bodyId = useId();
  const panel = useRef<HTMLDivElement | null>(null);
  const cancelButton = useRef<HTMLButtonElement | null>(null);
  /* What had focus before we took it, so it can be given back. */
  const returnTo = useRef<Element | null>(null);

  const cancel = useCallback(() => {
    if (!busy) onCancel();
  }, [busy, onCancel]);

  useEffect(() => {
    if (!open) return;
    returnTo.current = document.activeElement;
    // (4) CANCEL takes focus, not confirm.
    cancelButton.current?.focus();
    return () => {
      const back = returnTo.current;
      if (back instanceof HTMLElement) back.focus();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      // (3) Escape cancels. ⛔ Enter is NOT bound to confirm: see the note above.
      if (event.key === 'Escape') {
        event.preventDefault();
        cancel();
        return;
      }
      if (event.key !== 'Tab') return;
      // (2) The trap.
      const nodes = panel.current?.querySelectorAll<HTMLElement>(FOCUSABLE);
      if (!nodes || nodes.length === 0) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, cancel]);

  if (!open) return null;

  return (
    <div
      style={dialogBackdrop}
      data-testid={`${testId}-backdrop`}
      /*
       * A press on the scrim cancels — the same answer as Escape. ⚠️ Guarded on the target being
       * the scrim ITSELF: without that, a click that began inside the panel and ended on the
       * scrim (a drag over a sentence) would cancel the dialog mid-read.
       */
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) cancel();
      }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        aria-describedby={bodyId}
        style={dialogPanel}
        data-testid={testId}
        {...dataAttributes}
      >
        <h2
          id={headingId}
          style={dialogHeading}
        >
          {heading}
        </h2>
        <div id={bodyId} style={dialogBody}>
          <div style={dialogBodyText}>{body}</div>
          {irreversibleNote ? (
            <p
              data-irreversible="true"
              style={dialogIrreversible}
            >
              {irreversibleNote}
            </p>
          ) : null}
        </div>
        <div
          style={dialogActions}
        >
          <Button ref={cancelButton} variant="secondary" onClick={cancel} disabled={busy}>
            {cancelLabel}
          </Button>
          {alternativeLabel && onAlternative ? (
            <Button
              variant="danger"
              onClick={onAlternative}
              loading={busy}
              data-confirm-alternative="true"
            >
              {alternativeLabel}
            </Button>
          ) : null}
          <Button
            variant={tone === 'danger' ? 'danger' : 'primary'}
            onClick={onConfirm}
            loading={busy}
            data-confirm="true"
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

/*
 * THE CONTROL AND ITS DIALOG AS ONE ELEMENT.
 *
 * Nine screens needed this, and wiring nine `useState` pairs by hand would have put the same
 * four lines in nine places — which is how the ninth ends up subtly different from the first.
 * This is the whole pattern: a button that opens a dialog, a dialog that calls the act, and the
 * dialog closing itself afterwards.
 *
 * ⛔ IT STILL DOES NOT REPLACE THE REASON-FIELD PATTERN. See the note at the top of this file:
 * where an act takes a written reason, the field IS the confirmation and `DiscardControl` is
 * already the answer. This is for the one-click case only.
 */
export function ConfirmButton({
  onConfirm,
  heading,
  body,
  irreversibleNote,
  confirmLabel,
  cancelLabel,
  triggerLabel,
  tone = 'danger',
  variant,
  size,
  disabled,
  disabledReason,
  testId,
  ...dataAttributes
}: {
  onConfirm: () => void | Promise<unknown>;
  heading: string;
  body: ReactNode;
  irreversibleNote?: string;
  confirmLabel: string;
  cancelLabel: string;
  /** The word on the control that OPENS the dialog. Often the same verb as `confirmLabel`. */
  triggerLabel: string;
  tone?: 'danger' | 'primary';
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  size?: 'sm' | 'md';
  disabled?: boolean;
  disabledReason?: string;
  testId?: string;
} & DataAttributes) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  return (
    <>
      <Button
        variant={variant ?? (tone === 'danger' ? 'danger' : 'primary')}
        size={size}
        disabled={disabled}
        disabledReason={disabledReason}
        onClick={() => setOpen(true)}
        data-testid={testId ? `${testId}-trigger` : undefined}
        {...dataAttributes}
      >
        {triggerLabel}
      </Button>
      <ConfirmDialog
        open={open}
        heading={heading}
        body={body}
        irreversibleNote={irreversibleNote}
        confirmLabel={confirmLabel}
        cancelLabel={cancelLabel}
        tone={tone}
        busy={busy}
        testId={testId}
        onCancel={() => setOpen(false)}
        onConfirm={() => {
          /*
           * ⚠️ THE DIALOG CLOSES AFTER THE ACT RESOLVES, NOT BEFORE IT.
           *
           * Closing first would let a reader press the same control again while the first write
           * was still in flight — two terminations, two deletions. `busy` makes both buttons
           * inert in the meantime, and `finally` closes it whether the act succeeded or threw,
           * because the ERROR belongs on the screen behind (where `actionErrorText` already
           * renders it) rather than inside a dialog the reader has to dismiss to read it.
           */
          setBusy(true);
          void Promise.resolve(onConfirm()).finally(() => {
            setBusy(false);
            setOpen(false);
          });
        }}
      />
    </>
  );
}
