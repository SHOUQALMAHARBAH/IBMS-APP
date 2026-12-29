'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';

import { useLanguage } from '../../lib/i18n/language-context';
import {
  closeLeaveQuestion,
  hostLeaveQuestions,
  leaveOrAsk,
  leaveQuestion,
  subscribeUnsavedPapers,
  unsavedPapersWithin,
} from '../../lib/paper/unsaved-papers';
import { ConfirmDialog } from '../ui/ConfirmDialog';

/**
 * OWNER DECISION 241/5 — «إن حاول الخروج قبل الحفظ يسأله النظام: يحفظ، أو يخرج ويحذف الورقة، أو يبقى».
 *
 * One dialog for the whole shell, and four ways of leaving a form that holds an unsaved paper:
 *
 *   - closing its side panel — `SidePanel` asks through `leaveOrAsk`;
 *   - pressing a link of the app — caught here, before the link is followed;
 *   - the browser's «back» — which cannot be refused, so an entry of this same page is put above the
 *     page's own while a paper is held: «back» lands on the page again and the question is asked;
 *   - closing or reloading the tab — where a page may only make the browser ask its own question.
 *
 * ⚠️ NOT CAUGHT: a button that moves by itself (the bell's own items, signing out). Nothing is lost
 * there: the paper still waits, and the bell tells of it.
 */
const GUARD = 'unsavedPaperGuard';
const askTheBrowser = (event: BeforeUnloadEvent) => event.preventDefault();
const isOnGuardEntry = () =>
  Boolean((window.history.state as Record<string, unknown> | null)?.[GUARD]);

export function UnsavedPaperLeaveGuard() {
  const { t } = useLanguage();
  const router = useRouter();
  const question = useSyncExternalStore(
    subscribeUnsavedPapers,
    leaveQuestion,
    () => null,
  );
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => hostLeaveQuestions(), []);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const link =
        event.target instanceof Element
          ? event.target.closest('a[href]')
          : null;
      if (
        !(link instanceof HTMLAnchorElement) ||
        link.target === '_blank' ||
        link.hasAttribute('download')
      )
        return;
      const to = new URL(link.href, window.location.href);
      // Another site unloads the page, and the browser asks its own question there.
      if (to.origin !== window.location.origin) return;
      if (
        to.pathname === window.location.pathname &&
        to.search === window.location.search
      )
        return;
      if (unsavedPapersWithin(null).length === 0) return;
      event.preventDefault();
      event.stopPropagation();
      leaveOrAsk(null, () => router.push(`${to.pathname}${to.search}${to.hash}`));
    };

    /* Whether an entry of ours stands above the page's own. */
    let guarded = false;
    const guard = () => {
      window.history.pushState(
        { ...(window.history.state as object | null), [GUARD]: true },
        '',
        window.location.href,
      );
      guarded = true;
    };
    const onHeldChange = () => {
      const holding = unsavedPapersWithin(null).length > 0;
      if (holding) window.addEventListener('beforeunload', askTheBrowser);
      else window.removeEventListener('beforeunload', askTheBrowser);
      if (holding && !guarded) guard();
    };
    const onBack = () => {
      if (!guarded || isOnGuardEntry()) return;
      guarded = false;
      // Nothing is held any more: the entry of ours is stepped over, and «back» does what it meant.
      if (unsavedPapersWithin(null).length === 0) {
        window.history.back();
        return;
      }
      guard();
      leaveOrAsk(null, () => {
        guarded = false;
        window.history.go(-2);
      });
    };

    document.addEventListener('click', onClick, true);
    window.addEventListener('popstate', onBack);
    const unsubscribe = subscribeUnsavedPapers(onHeldChange);
    return () => {
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('popstate', onBack);
      window.removeEventListener('beforeunload', askTheBrowser);
      unsubscribe();
    };
  }, [router]);

  if (question === null) return null;

  const stay = () => {
    setFailure(null);
    closeLeaveQuestion();
  };
  /* «احفظ» sends the form the paper stands in, as its own button would: the form's own rules and its
     own refusals answer, and the reader stays where they are shown. */
  const save = () => {
    const forms = new Set(
      question.papers
        .map((paper) => paper.node()?.closest('form') ?? null)
        .filter((form): form is HTMLFormElement => form !== null),
    );
    stay();
    for (const form of forms) form.requestSubmit();
  };
  const leaveAndDelete = async () => {
    setBusy(true);
    setFailure(null);
    try {
      await Promise.all(question.papers.map((paper) => paper.remove()));
      closeLeaveQuestion();
      // The boxes empty at the next draw, and a way out that unloads the page must not meet the
      // browser's own question about papers that are gone already.
      window.removeEventListener('beforeunload', askTheBrowser);
      question.leave();
    } catch {
      // The paper is still there, so the reader is not taken away from it.
      setFailure(t('unsavedPaperDeleteError'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ConfirmDialog
      open
      tone="primary"
      heading={t('unsavedPaperLeaveHeading')}
      body={
        <>
          {t('unsavedPaperLeaveBody')}
          {failure !== null ? (
            <span role="alert" data-leave-error="">
              {' '}
              {failure}
            </span>
          ) : null}
        </>
      }
      confirmLabel={t('unsavedPaperLeaveSave')}
      alternativeLabel={t('unsavedPaperLeaveDelete')}
      cancelLabel={t('unsavedPaperLeaveStay')}
      onConfirm={save}
      onAlternative={() => void leaveAndDelete()}
      onCancel={stay}
      busy={busy}
      testId="unsaved-paper-leave"
    />
  );
}
