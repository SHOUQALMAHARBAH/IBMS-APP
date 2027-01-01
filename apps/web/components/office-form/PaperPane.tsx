'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import type { FormItem } from '../../lib/office-form/office-form-api';
import { isOpenMark, itemAt } from '../../lib/office-form/review-model';
import { cfQuietStyle } from '../claim/claim-follow.styles';
import { MoneyLoadFailed } from '../finance/money-list';
import { SkeletonList } from '../ui';
import { ofFrameStyle, ofPaperStyle } from './office-form.styles';

/** The paper stays white in both themes; what waits for an answer and what is open are marked on it. */
const MARKS = `<style>
  html { color-scheme: light; background: Canvas; }
  body { padding: 1.25rem !important; }
  [data-at] { cursor: pointer; }
  [data-waits] { background: color-mix(in srgb, Mark 45%, Canvas) !important; }
  [data-here] { outline: 3px solid Highlight; outline-offset: 2px; }
</style></head>`;

const marked = (doc: Document, place: string) =>
  doc.querySelector<HTMLElement>(`[data-at="${CSS.escape(place)}"]`);

/**
 * The paper's own page. It is an office's uploaded file, so it runs no script: the sandbox lets this screen
 * mark it and hear a press on it, and lets the page itself do nothing.
 */
export function PaperPane({
  html,
  failed,
  items,
  open,
  shown,
  readOnly,
  onPick,
  onRetry,
}: {
  html: string | null;
  failed: boolean;
  items: readonly FormItem[];
  /** The line whose editor is open. */
  open: string | null;
  /** On a phone the paper is a side of its own, and cannot be scrolled while it is away. */
  shown: boolean;
  readOnly: boolean;
  onPick: (key: string) => void;
  onRetry: () => void;
}) {
  const { t } = useLanguage();
  const frame = useRef<HTMLIFrameElement>(null);
  const [drawn, setDrawn] = useState(0);
  const page = useMemo(() => html?.replace('</head>', MARKS), [html]);

  useEffect(() => {
    const doc = frame.current?.contentDocument;
    if (drawn === 0 || !doc) return;
    const press = (event: MouseEvent) => {
      // A node of the page's own window is no `Element` of ours.
      const at = (event.target as Element | null)
        ?.closest?.('[data-at]')
        ?.getAttribute('data-at');
      const found = at ? itemAt(items, at) : null;
      if (found) onPick(found.key);
    };
    doc.addEventListener('click', press);
    return () => doc.removeEventListener('click', press);
  }, [drawn, items, onPick]);

  useEffect(() => {
    const doc = frame.current?.contentDocument;
    if (drawn === 0 || !doc) return;
    for (const was of doc.querySelectorAll('[data-waits]'))
      was.removeAttribute('data-waits');
    if (readOnly) return;
    for (const item of items.filter(isOpenMark))
      for (const place of item.places)
        marked(doc, place)?.setAttribute('data-waits', '');
  }, [drawn, items, readOnly]);

  const places = items.find((i) => i.key === open)?.places.join(' ') ?? '';
  useEffect(() => {
    const doc = frame.current?.contentDocument;
    const view = frame.current?.contentWindow;
    if (drawn === 0 || !doc || !view) return;
    for (const was of doc.querySelectorAll('[data-here]'))
      was.removeAttribute('data-here');
    const here = places
      .split(' ')
      .flatMap((place) => (place ? (marked(doc, place) ?? []) : []));
    for (const node of here) node.setAttribute('data-here', '');
    if (here.length === 0) return;
    // Not `scrollIntoView`, which would slide the screen round the paper as well.
    const box = here[0].getBoundingClientRect();
    view.scrollTo({
      top: view.scrollY + box.top - view.innerHeight / 3,
      behavior: view.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'auto'
        : 'smooth',
    });
  }, [drawn, places, shown]);

  return (
    <div style={ofPaperStyle} data-review-paper="">
      {failed ? (
        <MoneyLoadFailed title={t('c1fPaperLoadError')} onRetry={onRetry} />
      ) : page === undefined ? (
        <SkeletonList rows={8} label={t('commonLoading')} />
      ) : (
        <>
          <p style={cfQuietStyle}>
            {t(readOnly ? 'c1fPaperHintReadOnly' : 'c1fPaperHint')}
          </p>
          <iframe
            ref={frame}
            title={t('c1fPaperTitle')}
            sandbox="allow-same-origin"
            srcDoc={page}
            onLoad={() => setDrawn((n) => n + 1)}
            style={ofFrameStyle}
            data-testid="office-form-paper"
          />
        </>
      )}
    </div>
  );
}
