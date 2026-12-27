'use client';

import { escapeWasClaimed } from './escape-claim';
import { useCallback, useEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';

import { Button } from './Button';
import type { DataAttributes } from './data-attributes';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  panelScrim,
  sidePanel,
  sidePanelMotion,
  sidePanelFooter,
  sidePanelHead,
  sidePanelHeading,
  sidePanelError,
  sidePanelInner,
  sidePanelScroll,
} from './design-system.styles';

/*
 * A LONG FORM, BESIDE THE LIST IT BELONGS TO. Owner message 65 §2; owner decision 166 ruling 5
 * puts the leads intake form and the transitions log in side panels.
 *
 * ## WHY A PANEL AND NOT A SECOND SCREEN
 *
 * Decision 182 is about one thing: «مش ادخل سبعين شاشة». A form that takes over the page loses
 * the reader's place in the list, their filter and their scroll position — which is the same
 * reason `DetailPanel` opens a row's detail IN PLACE rather than navigating.
 *
 * ⛔ AND IT IS NOT `DetailPanel`. That one expands a row INSIDE the table, in flow, two columns
 * wide, for READING. This one slides over the page edge for WRITING, and takes focus while it is
 * open because a form that does not take focus is a form a keyboard reader cannot reach.
 *
 * ## IT IS THE RIGHT EDGE IN ARABIC AND THE LEFT IN ENGLISH
 *
 * `inset-inline-end: 0` — the logical property mirrors itself, so the DOCKING needs no
 * per-language branch. ⛔ A `right: 0` plus a branch is what that replaces, and it is the shape
 * that has already produced a mirrored-wrong layout here once.
 *
 * 🔴 BUT THE SLIDE DOES NEED ONE, AND THIS COMMENT USED TO CLAIM OTHERWISE. It said «the
 * transform follows the writing direction because the browser flips the X axis in RTL» — and
 * that is FALSE: `transform: translateX()` is not affected by `direction`, positive X being
 * rightward in both. So with the panel docked LEFT in Arabic, one `translateX(100%)` would have
 * slid it in from the wrong edge. ⟶ `sidePanelMotion(isRtl)` picks the direction's own keyframe.
 *
 * ⚠️ AND IT IS A KEYFRAME RATHER THAN THE `transition` THAT USED TO BE DECLARED HERE: this
 * component returns `null` while closed, so the element MOUNTS at its final position — and a
 * transition needs two states on a living element. The panel appeared instantly for as long as
 * the transition was declared, which nothing could see.
 *
 * ## ⚠️ AND IT SHARES `ConfirmDialog`'s FOCUS RULES BUT NOT ITS DEFAULT
 *
 * Focus goes in and comes back, Tab is trapped, Escape closes. The difference: focus lands on the
 * FIRST FIELD rather than on the cancel button, because the reader opened this to type. A dialog
 * asks a question; a panel takes dictation.
 */

const FOCUSABLE =
  'input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]):not([tabindex="-1"]), [href], [tabindex]:not([tabindex="-1"])';

export interface SidePanelProps extends DataAttributes {
  open: boolean;
  heading: string;
  closeLabel: string;
  onClose: () => void;
  children: ReactNode;
  /** Sticky actions at the foot, e.g. save and cancel. */
  footer?: ReactNode;
  /**
   * 🔴 WHY THE ACT IN THIS PANEL DID NOT HAPPEN — WALK 2 ROW 19.
   *
   *   > «رفض القبض (٩٠٠٠ على فاتورة ٣٤٢٤) تظهر جملته **خلف** اللوحة المعتمة فلا تُقرأ. والنمط
   *   >  يُفحَص في كل لوحة جانبية»
   *
   * The refusal WAS rendered, correctly worded, with `role="alert"` — on the PAGE, behind
   * `panelScrim`. A panel that takes focus and dims the page behind it is a panel whose reader
   * cannot read the page behind it, so a refusal landing there is a refusal nobody gets.
   *
   * ⛔ IT IS A PROP RATHER THAN A CONTEXT, deliberately. Every screen that opens a panel already
   * holds the act's error in its own state — 86 files do, per `silent-acts.py` — and a context
   * that silently captured whatever `role="alert"` was rendered would move errors that belong to
   * the page behind it. ⟶ The caller says WHICH error is the panel's, which is the same thing
   * `ActionStatus` asks of its callers and for the same reason.
   *
   * ⚠️ AND IT IS RENDERED ABOVE THE CONTENT, not in the footer: the reader's eye is at the field
   * they just filled, and the act they pressed is below. A refusal under the button is a refusal
   * in the one place a reader who has just pressed it is not looking.
   */
  error?: string | null;
  testId?: string;
}

export function SidePanel({
  open,
  heading,
  closeLabel,
  onClose,
  children,
  footer,
  error = null,
  testId = 'side-panel',
  ...dataAttributes
}: SidePanelProps) {
  /* §2 motion — the slide's direction. See the header: `translateX` does not mirror. */
  const { language } = useLanguage();
  const headingId = useId();
  const panel = useRef<HTMLDivElement | null>(null);
  const returnTo = useRef<Element | null>(null);

  const close = useCallback(() => onClose(), [onClose]);

  useEffect(() => {
    if (!open) return;
    returnTo.current = document.activeElement;
    /*
     * FOCUS LANDS ON THE FIRST FIELD — AND 🔴 IT DID NOT UNTIL MESSAGE 66 §3 WIRED THIS PANEL.
     *
     * The previous version read `panel.current?.querySelector(FOCUSABLE)` and argued that
     * `FOCUSABLE` listing the form controls before `button` documented the intent while «the DOM
     * decides». The DOM does decide — and it decided the other way: the CLOSE button sits in the
     * panel HEAD, which precedes the children, so the first focusable node in document order is
     * always that button. ⟶ Focus landed on «close» every time, which is the behaviour this
     * file's own header argues AGAINST in as many words: *«a dialog asks a question; a panel takes
     * dictation»*.
     *
     * ⚠️ NOBODY CAUGHT IT BECAUSE NO SCREEN USED THE PANEL. It shipped in message 65 §2 as one of
     * the five pieces decision 186 ruling 1 then put on real screens, and the first keyboard test
     * against a real panel failed on exactly this. **A comment asserting behaviour that no caller
     * exercises is a claim, not a fact.**
     *
     * ⟶ So the content is asked FIRST and the whole panel only as a fallback — which is right for
     *   a read-only panel with no fields in it, where the close button genuinely is the only
     *   place focus can go.
     */
    const content = panel.current?.querySelector<HTMLElement>('[data-side-panel-content]');
    const first =
      content?.querySelector<HTMLElement>(FOCUSABLE) ??
      panel.current?.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? panel.current)?.focus();
    return () => {
      const back = returnTo.current;
      if (back instanceof HTMLElement) back.focus();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        /*
         * ⚠️ A CONTROL INSIDE THIS PANEL MAY OWN ESCAPE FIRST, and it claims it by calling
         * `stopPropagation` — `EntitySearch` does exactly that while its suggestion list is
         * open, so one Escape closes the list and a second closes this panel.
         *
         * ⛔ This listener does NOT inspect the target to decide: it is on `document`, and
         * React flushes a discrete event's state update before the event gets here — so the
         * control's own `aria-expanded` already reads «false» by now. That was the first fix
         * and it stood down for nothing. The control stops the event; this one just acts.
         */
        /* A control inside has already acted on this keystroke — stand down for it. */
        if (escapeWasClaimed(event)) return;
        event.preventDefault();
        close();
        return;
      }
      if (event.key !== 'Tab') return;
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
  }, [open, close]);

  if (!open) return null;

  return (
    <>
      <div style={panelScrim} data-testid={`${testId}-scrim`} onMouseDown={close} />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        tabIndex={-1}
        style={{ ...sidePanel, ...sidePanelMotion(language === 'AR') }}
        data-testid={testId}
        {...dataAttributes}
      >
        <div style={sidePanelHead}>
          <h2
            id={headingId}
            style={sidePanelHeading}
          >
            {heading}
          </h2>
          {/* ⚠️ A STRUCTURAL HOOK, because the label is the reader's own word: a test that
              reaches for «Close» finds nothing on an Arabic screen, and a screen may carry a
              second control with the same word — `/complaints` does. */}
          <Button
            variant="ghost"
            size="sm"
            onClick={close}
            aria-label={closeLabel}
            data-side-panel-close=""
          >
            {closeLabel}
          </Button>
        </div>
        <div style={sidePanelInner}>
          {/* Named so the focus effect above can ask the CONTENT for its first field rather than
              taking the head's close button, which precedes it in document order. */}
          <div style={sidePanelScroll} data-side-panel-content="">
            {/*
              🔴 WALK 2 ROW 19 — THE REFUSAL IS INSIDE THE PANEL IT BELONGS TO.
              `role="alert"`, so it is announced the moment it appears; `ErrorState` is not used
              because that primitive replaces a region's content, and this one sits above a form
              the reader must still be able to correct.
            */}
            {error ? (
              <p role="alert" style={sidePanelError} data-side-panel-error="">
                {error}
              </p>
            ) : null}
            {children}
          </div>
          {footer ? (
            <div
              style={sidePanelFooter}
            >
              {footer}
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
}
