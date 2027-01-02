'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';

import { onSessionSignal } from '../../lib/auth/api-client';
import { FIELD_EDITED } from '../../lib/i18n/edited-field';
import { formatDateTimeToMinute } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  boxIsNeverKept,
  boxKey,
  boxOfEdit,
  giveBack,
  readBox,
} from '../../lib/drafts/draft-boxes';
import {
  DRAFTS_CHANGED,
  forgetDraft,
  keepDraft,
  keptDrafts,
  VAULT_OPENED,
  type DraftValue,
  type KeptDraft,
} from '../../lib/drafts/draft-store';
import { openedFor } from '../../lib/drafts/opened-by';
import { screenIsNeverKept } from '../../lib/drafts/never-kept';
import { Button } from '../ui/Button';
import { Note } from '../ui/Panels';
import { draftOfferActions } from './typed-draft.styles';

const EDITS = ['input', 'change', FIELD_EDITED] as const;
const AFTER_TYPING_MS = 400;
/** How long a box that is not there yet is waited for: a list still loading, a box another answer opens. */
const WAIT_FOR_BOX_MS = 15_000;

/** The forms that stand on the screen with something to give back, so the shell does not say it twice. */
const offering = new Set<string>();
export function isOfferedByItsForm(formKey: string): boolean {
  return offering.has(formKey);
}

const wordsOf = (node: Element | null | undefined): string =>
  node?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

/** What the reader calls the form: its panel, or the heading it stands under. */
function headingOf(form: HTMLFormElement): string {
  const panel = form.closest('[role="dialog"]');
  const named =
    panel?.getAttribute('aria-label') ?? wordsOf(panel?.querySelector('h1,h2'));
  if (named) return named;
  for (let at = form.parentElement; at; at = at.parentElement) {
    const heading = at.querySelector('h1,h2,h3');
    if (heading && !form.contains(heading)) return wordsOf(heading);
  }
  return '';
}

/** The same form again: its place, its name and the record it is about. */
function keyOf(form: HTMLFormElement, heading: string): string {
  const marks = Object.entries(form.dataset)
    .filter(([name]) => name !== 'savesWithPaper')
    .map(([name, value]) => `${name}=${value}`);
  const acts = Array.from(
    form.querySelectorAll<HTMLElement>('button[type="submit"]'),
    (b) => Object.values(b.dataset).join(','),
  );
  return [
    window.location.pathname,
    window.location.search,
    heading,
    openedFor(form),
    ...marks,
    ...acts,
  ].join('|');
}

/**
 * OWNER DECISION 253, ط١٥ — stands inside a form, keeps what is typed in it while it is open, and offers it back
 * to the same person after a session that ended under it. Nothing is drawn until there is something to offer.
 *
 * Leaving the form by hand, or saving it, forgets it.
 */
export function TypedDraft() {
  const mark = useRef<HTMLSpanElement>(null);
  const path = usePathname();
  const { t, language } = useLanguage();
  const [offer, setOffer] = useState<KeptDraft | null>(null);
  const restore = useRef<(draft: KeptDraft) => void>(() => undefined);

  useEffect(() => {
    const form = mark.current?.closest('form');
    if (!form || screenIsNeverKept(path) || form.dataset.noDraft !== undefined)
      return;
    const typed = new Map<string, unknown>();
    const touched = new Map<string, HTMLElement>();
    let withheld = false;
    let mineIsKept = false;
    let sessionEnded = false;
    let sent = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let watcher: MutationObserver | undefined;
    let giveUp: ReturnType<typeof setTimeout> | undefined;
    const heading = headingOf(form);
    const formKey = keyOf(form, heading);

    const look = () => {
      void keptDrafts().then((drafts) => {
        const found = drafts.find((d) => d.formKey === formKey);
        if (!found || mineIsKept || !form.isConnected) return;
        offering.add(formKey);
        setOffer(found);
        window.dispatchEvent(new Event(DRAFTS_CHANGED));
      });
    };
    const keep = () => {
      timer = undefined;
      for (const [key, box] of touched)
        if (box.isConnected) typed.set(key, readBox(box));
      const values = [...typed].map(([box, value]) => ({ box, value }));
      if (values.length === 0) return;
      mineIsKept = true;
      void keepDraft(formKey, {
        path: window.location.pathname + window.location.search,
        screen: wordsOf(document.querySelector('[data-app-content] h1')),
        form: heading,
        savedAt: Date.now(),
        values,
        withheld,
      });
    };
    const forget = () => {
      clearTimeout(timer);
      timer = undefined;
      typed.clear();
      touched.clear();
      offering.delete(formKey);
      if (mineIsKept) void forgetDraft(formKey);
      mineIsKept = false;
    };
    const edited = (event: Event) => {
      if (!(event.target instanceof Node) || !form.contains(event.target))
        return;
      const box = boxOfEdit(event.target);
      const key = box ? boxKey(box) : '';
      if (!box || key === '') return;
      sent = false;
      if (boxIsNeverKept(box)) {
        withheld = true;
        return;
      }
      touched.set(key, box);
      clearTimeout(timer);
      timer = setTimeout(keep, AFTER_TYPING_MS);
    };
    const pressed = () => {
      sent = true;
    };

    restore.current = (draft) => {
      let waiting: DraftValue[] = draft.values;
      withheld = draft.withheld;
      const give = () => {
        waiting = giveBack(form, waiting);
        if (waiting.length === 0) stop();
      };
      const stop = () => {
        watcher?.disconnect();
        clearTimeout(giveUp);
      };
      for (const { box, value } of draft.values) typed.set(box, value);
      watcher = new MutationObserver(() => queueMicrotask(give));
      watcher.observe(form, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['disabled'],
      });
      giveUp = setTimeout(stop, WAIT_FOR_BOX_MS);
      offering.delete(formKey);
      setOffer(null);
      give();
      keep();
      window.dispatchEvent(new Event(DRAFTS_CHANGED));
    };

    for (const edit of EDITS) document.addEventListener(edit, edited);
    form.addEventListener('submit', pressed);
    window.addEventListener(VAULT_OPENED, look);
    const unhear = onSessionSignal((signal) => {
      if (signal === 'over') {
        sessionEnded = true;
        if (timer) {
          clearTimeout(timer);
          keep();
        }
      } else if (sent) {
        sent = false;
        forget();
      }
    });
    look();
    return () => {
      for (const edit of EDITS) document.removeEventListener(edit, edited);
      form.removeEventListener('submit', pressed);
      window.removeEventListener(VAULT_OPENED, look);
      unhear();
      watcher?.disconnect();
      clearTimeout(giveUp);
      if (sessionEnded) clearTimeout(timer);
      else forget();
      offering.delete(formKey);
      window.dispatchEvent(new Event(DRAFTS_CHANGED));
    };
  }, [path]);

  const discard = (draft: KeptDraft) => {
    offering.delete(draft.formKey);
    setOffer(null);
    void forgetDraft(draft.formKey).then(() =>
      window.dispatchEvent(new Event(DRAFTS_CHANGED)),
    );
  };

  return (
    <>
      <span ref={mark} hidden data-typed-draft="" />
      {offer ? (
        <Note tone="info" role="status" data-draft-offer="">
          <span>
            {t('c2DraftOffer', {
              when: formatDateTimeToMinute(
                new Date(offer.savedAt).toISOString(),
                language,
              ),
            })}
            {offer.withheld ? ` ${t('c2DraftWithheld')}` : ''}
          </span>
          <span style={draftOfferActions}>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => restore.current(offer)}
              data-draft-restore=""
            >
              {t('c2DraftRestore')}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => discard(offer)}
              data-draft-discard=""
            >
              {t('c2DraftDiscard')}
            </Button>
          </span>
        </Note>
      ) : null}
    </>
  );
}
