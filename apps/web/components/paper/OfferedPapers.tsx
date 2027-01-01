'use client';

import {
  Suspense,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import type { ReadonlyURLSearchParams } from 'next/navigation';

import { useLanguage } from '../../lib/i18n/language-context';
import { useArrivalPresses } from '../../lib/navigation/arrival';
import {
  discardPaper,
  listUnsavedPapers,
  type UnsavedPapersAnswer,
  type UploadedPaper,
} from '../../lib/paper/paper-api';
import {
  isSameBox,
  isUnsavedPaperHeld,
  PAPER_OFFER_EVENT,
  subscribeUnsavedPapers,
  UNSAVED_PAPER_QUERY_KEY,
  unsavedPapersVersion,
} from '../../lib/paper/unsaved-papers';
import { Button } from '../ui/Button';
import { Note } from '../ui/Panels';
import {
  paperOfferNameStyle,
  paperOfferRowStyle,
  paperOffersStyle,
} from './paper.styles';

/**
 * OWNER DECISION 241/5 — «يصله تنبيه بالجرس، يفتح النموذج نفسه والورقة فيه».
 *
 * The bell's address names the papers that wait in a form (`?unsavedPaper=…`). Two pieces read it:
 *
 *   - `OpenForUnsavedPaper`, for a screen whose paper form is behind a button or a tab: it says that
 *     the reader arrived for a paper, and the screen opens the same panel;
 *   - `OfferedPapers`, inside the paper box: it asks the api which of them still wait and offers each
 *     in the box it was chosen in, with «استعملها» or «احذفها».
 *
 * ⚠️ Each carries its own `Suspense`: reading the address would otherwise stop a page from being
 * built ahead of time, and the shared box stands on pages that are.
 */

export function OpenForUnsavedPaper({
  onArrive,
}: {
  /** Called once for each arrival, with the whole address: a screen may need another word of it. */
  onArrive: (address: ReadonlyURLSearchParams) => void;
}) {
  return (
    <Suspense fallback={null}>
      <Arrival onArrive={onArrive} />
    </Suspense>
  );
}

function Arrival({
  onArrive,
}: {
  onArrive: (address: ReadonlyURLSearchParams) => void;
}) {
  const searchParams = useSearchParams();
  const asked = searchParams.getAll(UNSAVED_PAPER_QUERY_KEY).join(',');
  const presses = useArrivalPresses();
  const arrive = useRef(onArrive);
  const address = useRef(searchParams);
  useEffect(() => {
    arrive.current = onArrive;
    address.current = searchParams;
  });
  useEffect(() => {
    if (asked !== '') arrive.current(address.current);
    // The same notice pressed again, after its form was closed with the paper still waiting.
  }, [asked, presses]);
  return null;
}

/* Several boxes of one form ask the same question in the same moment: it is sent once. */
const ASKED_AGAIN_AFTER_MS = 5_000;
let lastAsked: {
  asked: string;
  at: number;
  answer: Promise<UnsavedPapersAnswer>;
} | null = null;
/* And only the first of them says that a paper is gone: the api does not tell whose box it was. */
let goneSaidFor: string | null = null;

function askOnce(asked: string): Promise<UnsavedPapersAnswer> {
  const now = Date.now();
  if (
    lastAsked === null ||
    lastAsked.asked !== asked ||
    now - lastAsked.at > ASKED_AGAIN_AFTER_MS
  ) {
    lastAsked = { asked, at: now, answer: listUnsavedPapers(asked.split(',')) };
  }
  return lastAsked.answer;
}

export interface OfferedPapersProps {
  /** The box's own name: a paper is offered only where it was chosen. */
  boxName: string;
  /** Whether the box is free to take one. A box that holds a paper offers nothing. */
  empty: boolean;
  onUse: (paper: UploadedPaper) => void;
  testId: string;
}

export function OfferedPapers(props: OfferedPapersProps) {
  return (
    <Suspense fallback={null}>
      <Offers {...props} />
    </Suspense>
  );
}

function Offers({ boxName, empty, onUse, testId }: OfferedPapersProps) {
  const { t } = useLanguage();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const asked = searchParams.getAll(UNSAVED_PAPER_QUERY_KEY).join(',');
  const [answer, setAnswer] = useState<UnsavedPapersAnswer | null>(null);
  const [handled, setHandled] = useState<readonly string[]>([]);
  const [goneSaid, setGoneSaid] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const node = useRef<HTMLDivElement | null>(null);
  // A paper another box of the form took is not offered a second time.
  useSyncExternalStore(subscribeUnsavedPapers, unsavedPapersVersion, () => 0);

  /** The address stops naming a paper that was dealt with: opened again, the form offers nothing stale. */
  const forget = (ids: readonly string[]) => {
    const next = new URLSearchParams(window.location.search);
    const kept = next
      .getAll(UNSAVED_PAPER_QUERY_KEY)
      .filter((id) => !ids.includes(id));
    next.delete(UNSAVED_PAPER_QUERY_KEY);
    for (const id of kept) next.append(UNSAVED_PAPER_QUERY_KEY, id);
    const query = next.toString();
    router.replace(query === '' ? pathname : `${pathname}?${query}`, {
      scroll: false,
    });
  };
  const forgetLatest = useRef(forget);
  useEffect(() => {
    forgetLatest.current = forget;
  });

  useEffect(() => {
    if (asked === '') return;
    let live = true;
    askOnce(asked).then(
      (found) => {
        if (!live) return;
        setAnswer(found);
        if (found.gone.length === 0) return;
        if (goneSaidFor !== asked) {
          goneSaidFor = asked;
          setGoneSaid(true);
        }
        forgetLatest.current(found.gone);
      },
      /* Not answered: nothing is offered now, and nothing is lost. The paper still waits, the bell
         still rings for it, and the form works as it does with no paper waiting. */
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [asked]);

  const offers = empty
    ? (answer?.waiting ?? []).filter(
        (paper) =>
          isSameBox(paper.boxName, boxName) &&
          !handled.includes(paper.id) &&
          !isUnsavedPaperHeld(paper.id),
      )
    : [];
  const speaks = offers.length > 0 || goneSaid;

  useEffect(() => {
    if (!speaks) return;
    const box = node.current;
    if (!box) return;
    box.dispatchEvent(new CustomEvent(PAPER_OFFER_EVENT, { bubbles: true }));
    if (typeof box.scrollIntoView === 'function')
      box.scrollIntoView({ block: 'center' });
  }, [speaks]);

  const dealtWith = (id: string) => {
    setHandled((now) => [...now, id]);
    forget([id]);
  };

  async function remove(id: string) {
    setBusy(true);
    setFailure(null);
    try {
      await discardPaper(id);
      dealtWith(id);
    } catch {
      setFailure(t('unsavedPaperDeleteError'));
    } finally {
      setBusy(false);
    }
  }

  if (!speaks && failure === null) return null;
  return (
        <div ref={node} style={paperOffersStyle} data-paper-offers={boxName}>
          {offers.map((paper) => (
            <Note
              key={paper.id}
              tone="warning"
              role="status"
              data-paper-offer={paper.id}
            >
              <span style={paperOfferRowStyle}>
                <span style={paperOfferNameStyle}>
                  {t('unsavedPaperOffer')} <bdi>{paper.fileName}</bdi>
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  disabled={busy}
                  onClick={() => {
                    onUse({ id: paper.id, fileName: paper.fileName });
                    dealtWith(paper.id);
                  }}
                  data-testid={`${testId}-offer-use`}
                >
                  {t('unsavedPaperUseIt')}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={busy}
                  onClick={() => void remove(paper.id)}
                  data-testid={`${testId}-offer-delete`}
                >
                  {t('unsavedPaperDeleteIt')}
                </Button>
              </span>
            </Note>
          ))}
          {goneSaid ? (
            <Note tone="neutral" role="status" data-paper-gone="">
              {t('unsavedPaperGone')}
            </Note>
          ) : null}
          {failure !== null ? (
            <Note tone="warning" role="alert" data-paper-offer-error="">
              {failure}
            </Note>
          ) : null}
        </div>
  );
}
