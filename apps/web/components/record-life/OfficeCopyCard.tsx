'use client';

import { formatDate, formatNumber } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  downloadOfficeCopyPart,
  type OfficeCopy,
  type OfficeCopyPart,
} from '../../lib/record-life/office-copy-api';
import { useConfirmedDownload } from '../auth/ConfirmedDownload';
import { Badge, Button, ErrorState } from '../ui';
import {
  cfCardStyle,
  cfLineStyle,
  cfListRowStyle,
  cfListStyle,
  cfQuietStyle,
  cfRowStyle,
} from '../claim/claim-follow.styles';

const PART_WORD = {
  CONTENTS: 'drOcPartContents',
  DATA: 'drOcPartData',
  FILES: 'drOcPartFiles',
  FILE: 'drOcPartFile',
} satisfies Record<OfficeCopyPart['kind'], TranslationKey>;

type Tone = 'info' | 'success' | 'warning' | 'neutral';

/** What a copy is today, in one word and what to do about it. */
function standing(copy: OfficeCopy): {
  key: 'RUNNING' | 'FAILED' | 'DELETED' | 'EMPTIED' | 'EXPIRED' | 'READY';
  word: TranslationKey;
  tone: Tone;
  next: TranslationKey | null;
} {
  if (copy.state === 'RUNNING')
    return {
      key: 'RUNNING',
      word: 'drOcRunning',
      tone: 'info',
      next: 'drOcRunningNote',
    };
  if (copy.state === 'FAILED')
    return {
      key: 'FAILED',
      word: 'drOcFailed',
      tone: 'warning',
      next: 'drOcFailedNext',
    };
  // OWNER DECISION 242/3 — its period ended and its file was deleted that night. Said before
  // «emptied»: the same files are empty, and for another reason.
  if (copy.fileDeletedOn !== null)
    return {
      key: 'DELETED',
      word: 'm18aCopyFileDeletedBadge',
      tone: 'neutral',
      next: null,
    };
  if (copy.emptiedByErasure)
    return {
      key: 'EMPTIED',
      word: 'drOcEmptied',
      tone: 'warning',
      next: 'drOcEmptiedWhy',
    };
  return copy.available
    ? { key: 'READY', word: 'drOcReady', tone: 'success', next: null }
    : { key: 'EXPIRED', word: 'drOcExpired', tone: 'neutral', next: null };
}

export function OfficeCopyCard({ copy }: { copy: OfficeCopy }) {
  const { t, language } = useLanguage();
  const { busy, error, download } = useConfirmedDownload();
  const state = standing(copy);
  // Parts of one kind are told apart by their own number, not by their place in the whole copy.
  const numberOf = (part: OfficeCopyPart) =>
    copy.parts.filter(
      (p) => p.kind === part.kind && p.position <= part.position,
    ).length;
  const files = copy.contents?.files;

  return (
    <article
      style={cfCardStyle}
      data-office-copy={copy.id}
      data-copy-state={state.key}
    >
      <div style={cfRowStyle}>
        <Badge tone={state.tone}>{t(state.word)}</Badge>
        <span style={cfQuietStyle}>
          {t('drOcAskedBy', {
            الاسم: copy.requestedByName ?? t('commonNameNotResolved'),
            التاريخ: formatDate(copy.requestedAt, language),
          })}
        </span>
      </div>
      <p style={cfLineStyle} dir="auto">
        {copy.reason}
      </p>
      {state.next ? <p style={cfQuietStyle}>{t(state.next)}</p> : null}
      {state.key === 'DELETED' && copy.fileDeletedOn !== null ? (
        <p style={cfQuietStyle} data-testid="office-copy-file-deleted">
          {t('m18aCopyFileDeleted', {
            التاريخ: formatDate(copy.fileDeletedOn, language),
          })}
        </p>
      ) : null}
      {state.key === 'READY' || state.key === 'EXPIRED' ? (
        <p style={cfQuietStyle}>
          {t('drOcUntil', {
            التاريخ: formatDate(copy.availableUntil, language),
          })}
        </p>
      ) : null}
      {copy.contents && files ? (
        <p style={cfQuietStyle} data-testid="office-copy-counts">
          {t('drOcCounts', {
            السجلات: formatNumber(
              copy.contents.areas.reduce((sum, a) => sum + a.records, 0),
              language,
            ),
            المسلمة: formatNumber(files.handedOver, language),
            المذكورة: formatNumber(files.listed, language),
          })}
        </p>
      ) : null}
      {files && files.listed > 0 && files.handedOver === 0 ? (
        <p style={cfQuietStyle}>{t('drOcFilesOnlyListed')}</p>
      ) : null}
      {error ? <ErrorState title={error} /> : null}
      {state.key === 'READY' ? (
        <ul style={cfListStyle}>
          {copy.parts.map((part) => (
            <li key={part.id} style={cfListRowStyle} data-copy-part={part.kind}>
              <span>
                {t(PART_WORD[part.kind], {
                  الرقم: formatNumber(numberOf(part), language),
                })}
              </span>
              <Button
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() =>
                  void download({
                    fetchFile: () => downloadOfficeCopyPart(copy.id, part.id),
                    fileName: part.fileName,
                  })
                }
                data-testid={`office-copy-download-${part.id}`}
              >
                {t('drOcDownload')}
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </article>
  );
}
