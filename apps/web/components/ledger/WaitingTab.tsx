'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import {
  listWaiting,
  WAIT_REASONS,
  type WaitReason,
} from '../../lib/ledger/ledger-api';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { formatDate, formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import { SERIES_LABEL } from '../../lib/finance/money-words';
import { cfQuietStyle, cfStackStyle } from '../claim/claim-follow.styles';
import {
  MoneyList,
  MONEY_PAGE_SIZE,
  StateButtons,
  useMoneyData,
  usePageOf,
} from '../finance/money-list';
import { Table, Td, Th, Tr } from '../ui';
import { eventLabel, partLabel, PartyLines, StillWaiting } from './shared';

const REASON_LABEL: Record<
  WaitReason,
  { short: TranslationKey; why: TranslationKey }
> = {
  NO_RULE: { short: 'm14sWaitNoRule', why: 'm14sWaitNoRuleWhy' },
  NO_RATE: { short: 'm14sWaitNoRate', why: 'm14sWaitNoRateWhy' },
  NO_YEAR: { short: 'm14sWaitNoYear', why: 'm14sWaitNoYearWhy' },
  ORIGINAL_WAITS: {
    short: 'm14sWaitOriginal',
    why: 'm14sWaitOriginalWhy',
  },
};

/**
 * MODULE 14 item 2 — «بلا حساب»: what happened and has no entry yet, with what each waits for. Nothing is
 * posted by a guess, and nothing leaves this list in silence.
 */
export function WaitingTab({ canManage }: { canManage: boolean }) {
  const { t, language } = useLanguage();
  const [reason, setReason] = useState<WaitReason | 'ALL'>('ALL');
  const [page, setPage] = usePageOf(reason);
  const fetcher = useCallback(
    () =>
      listWaiting({
        reason: reason === 'ALL' ? undefined : reason,
        page,
        pageSize: MONEY_PAGE_SIZE,
      }),
    [reason, page],
  );
  const { data, current, failed, busy, reload } = useMoneyData(
    fetcher,
    'm14sLoadError',
  );
  const counts = data?.counts;
  return (
    <div style={cfStackStyle}>
      <p style={cfQuietStyle}>{t('m14sWaitingIntro')}</p>
      <StateButtons
        label={t('m14sWaitFor')}
        value={reason}
        onChange={setReason}
        options={[
          {
            value: 'ALL' as const,
            label: t('m9cFilterAll'),
            count: counts && WAIT_REASONS.reduce((n, r) => n + counts[r], 0),
          },
          ...WAIT_REASONS.map((value) => ({
            value,
            label: t(REASON_LABEL[value].short),
            count: counts?.[value],
          })),
        ]}
        testId="ledger-waiting-reason"
      />
      <StillWaiting waiting={0} noEntry={data?.noEntry ?? 0} />
      <MoneyList
        page={current ? data : null}
        failed={failed}
        busy={busy}
        onRetry={() => void reload()}
        onPage={setPage}
        empty={{ title: t('m14sNothingWaits') }}
        testId="ledger-waiting"
      >
        {(rows) => (
          <Table data-pipeline-table="">
            <thead>
              <tr>
                <Th>{t('m14sMovement')}</Th>
                <Th>{t('m14sColDay')}</Th>
                <Th>{t('m14sColWhose')}</Th>
                <Th>{t('m14sColAmounts')}</Th>
                <Th>{t('m14sWaitFor')}</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <Tr
                  key={row.id}
                  data-waiting={row.eventKind}
                  data-reason={row.reason}
                >
                  <Td data-cell-label={t('m14sMovement')}>
                    {t(eventLabel(row.eventKind))}
                    <p style={cfQuietStyle}>{t(SERIES_LABEL[row.series])}</p>
                  </Td>
                  <Td data-cell-label={t('m14sColDay')}>
                    {formatDate(row.occurredOn, language)}
                  </Td>
                  <Td data-cell-label={t('m14sColWhose')}>
                    <PartyLines row={row} series={row.series} />
                  </Td>
                  <Td data-cell-label={t('m14sColAmounts')}>
                    {row.parts.map((part) => (
                      <p key={part.part} data-part={part.part}>
                        {t('m14sPartAmount', {
                          الجزء: t(partLabel(part.part)),
                          المبلغ:
                            part.amount === null
                              ? ltrIsolate(
                                  `${part.foreignAmount ?? ''} ${part.currency}`,
                                )
                              : formatMoney(part.amount, language),
                        })}
                      </p>
                    ))}
                  </Td>
                  <Td data-cell-label={t('m14sWaitFor')}>
                    {t(REASON_LABEL[row.reason].why)}
                    {row.reason === 'NO_RULE' && canManage ? (
                      <p>
                        <Link
                          href={`/ledger/setup?tab=rules&kind=${row.missing[0]?.split('.')[0] ?? row.eventKind}`}
                          data-set-rule={row.missing[0] ?? row.eventKind}
                        >
                          {t('m14sSetRule')}
                        </Link>
                      </p>
                    ) : null}
                    {row.reason === 'NO_YEAR' && canManage ? (
                      <p>
                        <Link href="/ledger/setup?tab=periods">
                          {t('m14sDeclareYear')}
                        </Link>
                      </p>
                    ) : null}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </MoneyList>
    </div>
  );
}
