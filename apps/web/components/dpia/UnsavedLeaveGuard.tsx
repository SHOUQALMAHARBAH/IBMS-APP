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

/** Where this entry stands in the tab's history, in a browser that says so. */
function historyIndex(): number | null {
  const navigation = (
    window as { navigation?: { currentEntry?: { index: number } | null } }
  ).navigation;
  return navigation?.currentEntry?.index ?? null;
}

type Asking = { by: 'link'; href: string } | { by: 'history'; steps: number };

/**
 * OWNER DECISION 242/6 — AN IN-APP WAY OUT OF THE ASSESSMENT FORM ASKS FIRST, WHILE TEXT IS UNSAVED.
 *
 * Closing or reloading the tab is the browser's own question (`dpia-draft.ts`). This is the other
 * two ways out, which the browser does not ask about:
 *
 *   - A LINK — of the shell's menu, the trail, anything on the page. The press is caught on
 *     `document` in the capture phase, before the router hears it, and goes on only after «غادِر».
 *   - THE BACK BUTTON. The move has already happened when the page is told, so it is taken back at
 *     once, before the router hears of it, and made again only after «غادِر». The router therefore
 *     never sees a move the reader did not confirm.
 *
 * ⛔ Mounted by the assessment form only. Nothing else in the product asks this question.
 */
export function UnsavedLeaveGuard({ active }: { active: boolean }) {
  const router = useRouter();
  const [asking, setAsking] = useState<Asking | null>(null);
  /** «غادِر» was pressed: the next move is the reader's own and passes. */
  const confirmed = useRef(false);
  /** The move back onto the form that this guard itself made. */
  const returning = useRef(false);

  useEffect(() => {
    document.documentElement.dataset.dbgEffect = `${document.documentElement.dataset.dbgEffect ?? ''}|${active}`;
    if (!active) return;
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
      event.preventDefault();
      event.stopPropagation();
      setAsking({ by: 'link', href });
    };

    const formStandsAt = historyIndex();
    const onPopState = (event: PopStateEvent) => {
      document.documentElement.dataset.dbgPop = `${confirmed.current}/${returning.current}/${formStandsAt}/${historyIndex()}/${window.location.pathname}`;
      if (confirmed.current) return;
      // The router must not hear of a move that is being taken back, nor of the taking back.
      event.stopImmediatePropagation();
      if (returning.current) {
        returning.current = false;
        return;
      }
      const now = historyIndex();
      // Back is one step; a browser that tells where it stands says how many, and which way.
      const steps =
        formStandsAt !== null && now !== null && now !== formStandsAt
          ? formStandsAt - now
          : 1;
      returning.current = true;
      window.history.go(steps);
      setAsking({ by: 'history', steps: -steps });
    };

    document.addEventListener('click', onClick, true);
    window.addEventListener('popstate', onPopState, true);
    return () => {
      document.documentElement.dataset.dbgEffect = `${document.documentElement.dataset.dbgEffect ?? ''}|cleanup`;
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('popstate', onPopState, true);
    };
  }, [active]);

  const leave = () => {
    if (asking === null) return;
    confirmed.current = true;
    setAsking(null);
    if (asking.by === 'link') router.push(asking.href);
    else window.history.go(asking.steps);
  };

  return (
    <UnsavedLeaveDialog
      open={active && asking !== null}
      onStay={() => setAsking(null)}
      onLeave={leave}
    />
  );
}
