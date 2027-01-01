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
/** On the page's own entry, under one of ours: which of ours. */
const BELOW = 'unsavedPaperBelow';
const markOf = (key: typeof GUARD | typeof BELOW): string | null => {
  const mark = (window.history.state as Record<string, unknown> | null)?.[key];
  return typeof mark === 'string' ? mark : null;
};
const stateWith = (mark: Record<string, string>) => ({
  ...(window.history.state as object | null),
  ...mark,
});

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

    /* Our entries that «back» has not met yet. The page's own entry is marked with the one that stands
       above it, so an entry left behind by an earlier form is told from the page the reader goes to
       next, and never makes one press of «back» leave two screens. */
    const standing = new Set<string>();
    let made = 0;
    const guard = () => {
      const mark = `${Date.now()}-${++made}`;
      const here = window.location.href;
      window.history.replaceState(stateWith({ [BELOW]: mark }), '', here);
      window.history.pushState(
        stateWith({ [BELOW]: '', [GUARD]: mark }),
        '',
        here,
      );
      standing.add(mark);
    };
    const onHeldChange = () => {
      if (unsavedPapersWithin(null).length === 0) {
        window.removeEventListener('beforeunload', askTheBrowser);
        return;
      }
      window.addEventListener('beforeunload', askTheBrowser);
      const mine = markOf(GUARD);
      if (mine === null) guard();
      else standing.add(mine);
    };
    const onBack = () => {
      const met = markOf(BELOW);
      if (met === null || !standing.delete(met)) return;
      // Nothing is held any more: the entry of ours is stepped over, and «back» does what it meant.
      if (unsavedPapersWithin(null).length === 0) {
        window.history.back();
        return;
      }
      guard();
      leaveOrAsk(null, () => {
        standing.clear();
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

  const typed = question.papers.flatMap((p) => p.saveTyped ?? []);
  const saveAndLeave = async () => {
    setBusy(true);
    const saved = await Promise.all(typed.map((saveTyped) => saveTyped()));
    setBusy(false);
    // Refused: he stays where the refusal is shown, with everything he typed.
    closeLeaveQuestion();
    if (!saved.every(Boolean)) return;
    window.removeEventListener('beforeunload', askTheBrowser);
    question.leave();
  };
  if (typed.length > 0)
    return (
      <ConfirmDialog
        open
        tone="primary"
        heading={t('c1aLeaveHeading')}
        body={t('c1aLeaveBody')}
        confirmLabel={t('c1aLeaveSave')}
        alternativeLabel={t('c1aLeaveDrop')}
        cancelLabel={t('c1aLeaveStay')}
        onConfirm={() => void saveAndLeave()}
        onAlternative={() => void leaveAndDelete()}
        onCancel={stay}
        busy={busy}
        testId="unsaved-typing-leave"
      />
    );

  // A paper that stands outside any form has nothing to be sent by: it is not offered a save that saves nothing.
  const sends = question.papers.some((paper) => paper.node()?.closest('form'));

  if (question.papers.every((paper) => paper.isWork)) {
    return (
      <ConfirmDialog
        open
        tone="danger"
        heading={t('c1fLeaveHeading')}
        body={t('c1fLeaveBody')}
        confirmLabel={t('c1fLeaveGo')}
        cancelLabel={t('c1fLeaveStay')}
        onConfirm={() => void leaveAndDelete()}
        onCancel={stay}
        busy={busy}
        testId="unsaved-work-leave"
      />
    );
  }

  return (
    <ConfirmDialog
      open
      tone={sends ? 'primary' : 'danger'}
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
      confirmLabel={t(sends ? 'unsavedPaperLeaveSave' : 'unsavedPaperLeaveDelete')}
      alternativeLabel={sends ? t('unsavedPaperLeaveDelete') : undefined}
      cancelLabel={t('unsavedPaperLeaveStay')}
      onConfirm={sends ? save : () => void leaveAndDelete()}
      onAlternative={() => void leaveAndDelete()}
      onCancel={stay}
      busy={busy}
      testId="unsaved-paper-leave"
    />
  );
}
