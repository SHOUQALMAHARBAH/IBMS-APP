'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useLanguage } from '../../lib/i18n/language-context';
import { leavesFor } from '../../lib/pdpl/dpia-leave';
import { ConfirmDialog } from '../ui/ConfirmDialog';

/** The dialog alone, for a leave that is not a navigation (a side panel closed over its text). */
export function UnsavedLeaveDialog({
  open,
  onStay,
  onLeave,
}: {
  open: boolean;
  onStay: () => void;
  onLeave: () => void;
}) {
  const { t } = useLanguage();
  return (
    <ConfirmDialog
      open={open}
      heading={t('m18bUnsavedHeading')}
      body={t('m18bUnsavedBody')}
      confirmLabel={t('m18bUnsavedLeave')}
      cancelLabel={t('m18bUnsavedStay')}
      onConfirm={onLeave}
      onCancel={onStay}
      testId="dpia-unsaved-leave"
    />
  );
}

/** The mark on the history entry this guard adds. It says nothing about the form or its text. */
const OWN_ENTRY = 'ibmsUnsavedText';
const standsOnOwnEntry = () =>
  (window.history.state as Record<string, unknown> | null)?.[OWN_ENTRY] ===
  true;
const addOwnEntry = () =>
  window.history.pushState({ [OWN_ENTRY]: true }, '', window.location.href);

type Asking = { by: 'link'; href: string } | { by: 'history' };

/**
 * OWNER DECISION 242/6 — AN IN-APP WAY OUT OF THE ASSESSMENT FORM ASKS FIRST, WHILE TEXT IS UNSAVED.
 *
 * Closing or reloading the tab is the browser's own question (`dpia-draft.ts`). This is the other
 * two ways out, which the browser does not ask about:
 *
 *   - A LINK — of the shell's menu, the trail, anything on the page. The press is caught on
 *     `document` in the capture phase, before the router hears it, and goes on only after «غادِر».
 *   - THE BACK BUTTON. A move through the history cannot be refused, and it cannot be caught before
 *     the router either. MEASURED: the router's own listener runs first whatever the phase, and
 *     React draws the screen it went back to before a second listener is called — so a guard that
 *     took the move back was already off the screen when its turn came. ⟶ The first unsaved letter
 *     adds ONE history entry for this same address. «Back» then lands on the form itself, nothing
 *     is redrawn, and the question is asked with the form still under it. «ابقَ» puts the entry
 *     back; «غادِر» goes back once more, which is where he was going.
 *
 * ⚠️ THE ENTRY STAYS after the text is saved, so the guard keeps listening for as long as the form
 * is on the screen: «Back» with nothing unsaved passes straight through it, and a link leaves by
 * REPLACING it, so that coming back to the form does not take two presses.
 *
 * ⛔ Mounted by the assessment form only. Nothing else in the product asks this question.
 * ⚠️ What was typed is still kept in memory after «غادِر» (`keepUnsaved`): leaving without saving
 * does not throw the text away, it leaves it unsaved.
 */
export function UnsavedLeaveGuard({ active }: { active: boolean }) {
  const router = useRouter();
  const [asking, setAsking] = useState<Asking | null>(null);
  // Listening begins with the first unsaved text and lasts as long as the form is on the screen.
  const [armed, setArmed] = useState(active);
  if (active && !armed) setArmed(true);
  const unsaved = useRef(active);
  /** «غادِر» was pressed: the next move is the reader's own and passes. */
  const confirmed = useRef(false);

  useEffect(() => {
    unsaved.current = active;
    if (active && !standsOnOwnEntry()) addOwnEntry();
  }, [active]);

  useEffect(() => {
    if (!armed) return;
    const onClick = (event: MouseEvent) => {
      if (confirmed.current) return;
      const pressed =
        event.target instanceof Element
          ? event.target.closest('a[href]')
          : null;
      if (!(pressed instanceof HTMLAnchorElement)) return;
      const href = leavesFor(
        event,
        {
          href: pressed.href,
          target: pressed.target,
          download: pressed.hasAttribute('download'),
        },
        window.location,
      );
      if (href === null) return;
      // Nothing unsaved and the history is as the router left it: the link is the router's.
      if (!unsaved.current && !standsOnOwnEntry()) return;
      event.preventDefault();
      event.stopPropagation();
      if (unsaved.current) setAsking({ by: 'link', href });
      else router.replace(href);
    };

    const onPopState = () => {
      // «Forward», back onto the guard's own entry: the form never left the screen.
      if (confirmed.current || standsOnOwnEntry()) return;
      if (unsaved.current) setAsking({ by: 'history' });
      else {
        // Nothing to lose: «Back» goes where it was going.
        confirmed.current = true;
        window.history.back();
      }
    };

    document.addEventListener('click', onClick, true);
    window.addEventListener('popstate', onPopState);
    return () => {
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('popstate', onPopState);
    };
  }, [armed, router]);

  const stay = () => {
    // «Back» took the guard's entry off the top: it goes back on, for the next press.
    if (asking?.by === 'history' && !standsOnOwnEntry()) addOwnEntry();
    setAsking(null);
  };
  const leave = () => {
    if (asking === null) return;
    confirmed.current = true;
    setAsking(null);
    if (asking.by === 'history') window.history.back();
    else if (standsOnOwnEntry()) router.replace(asking.href);
    else router.push(asking.href);
  };

  return (
    <UnsavedLeaveDialog open={asking !== null} onStay={stay} onLeave={leave} />
  );
}
