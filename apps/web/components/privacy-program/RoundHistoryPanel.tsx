'use client';

import { useCallback, useState } from 'react';
import { formatWholeDay } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  getRoundHistory,
  type Round,
} from '../../lib/privacy-program/privacy-rounds-api';
import {
  cfListRowStyle,
  cfListStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
  cfTightStackStyle,
} from '../claim/claim-follow.styles';
import { LoadFailed, useTabData } from '../regulatory-returns/shared';
import { Badge, EmptyState, SidePanel, SkeletonList } from '../ui';
import { Pagination } from '../ui/Pagination';
import { roundsRefusal } from './rounds-refusal';
import { RESULT_TONE, RESULT_WORD, ROUND_WORDS } from './rounds-words';

/** Every round of one kind that was recorded, newest first. */
export function RoundHistoryPanel({
  round,
  onClose,
}: {
  round: Round;
  onClose: () => void;
}) {
  const { t, language } = useLanguage();
  const [page, setPage] = useState(0);
  const fetcher = useCallback(
    () => getRoundHistory(round.kind, page),
    [round.kind, page],
  );
  const { data, error, busy, reload } = useTabData(fetcher, roundsRefusal);

  return (
    <SidePanel
      open
      heading={`${t('c1rHistory')}: ${t(ROUND_WORDS[round.kind].name)}`}
      closeLabel={t('commonClose')}
      onClose={onClose}
      testId="round-history"
    >
      {error ? (
        <LoadFailed
          message={error}
          onRetry={() => void reload()}
          testId="round-history-error"
        />
      ) : data === null ? (
        <SkeletonList rows={4} label={t('commonLoading')} />
      ) : data.items.length === 0 ? (
        <EmptyState
          title={t('c1rHistoryEmpty')}
          data-testid="round-history-empty"
        />
      ) : (
        <div style={cfStackStyle}>
          <ul style={cfListStyle}>
            {data.items.map((past) => (
              <li key={past.id} style={cfListRowStyle}>
                <div style={cfTightStackStyle}>
                  <div style={cfRowStyle}>
                    <strong>{formatWholeDay(past.doneOn, language)}</strong>
                    {past.place === null ? null : <span>{past.place}</span>}
                    <Badge tone={RESULT_TONE[past.result]}>
                      {t(RESULT_WORD[past.result])}
                    </Badge>
                  </div>
                  {past.findings === null ? null : <bdi>{past.findings}</bdi>}
                  {past.actionTaken === null ? null : (
                    <span>
                      {t('c1rActionTaken')}: <bdi>{past.actionTaken}</bdi>
                    </span>
                  )}
                  <span style={cfQuietStyle}>
                    {past.by ?? t('commonEmptyField')}
                  </span>
                </div>
              </li>
            ))}
          </ul>
          <Pagination
            page={data.page}
            pageSize={data.pageSize}
            total={data.total}
            onPageChange={setPage}
            busy={busy}
          />
        </div>
      )}
    </SidePanel>
  );
}
