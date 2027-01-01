'use client';

import { useCallback, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { listEntries, type Entry } from '../../lib/ledger/ledger-api';
import { LEDGER_EVENT_KINDS } from '../../lib/ledger/ledger-words';
import { formatDate, formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { usePickedSinceArrival } from '../../lib/navigation/arrival';
import { cfQuietStyle, cfStackStyle } from '../claim/claim-follow.styles';
import { ChoiceField } from '../employee/staff-form';
import {
  MoneyList,
  MONEY_PAGE_SIZE,
  useMoneyData,
  usePageOf,
} from '../finance/money-list';
import { Badge, Button, DateField, Table, Td, Th, Tr } from '../ui';
import { EntryPanel } from './EntryPanel';
import {
  entryNumberText,
  EntryWhat,
  eventLabel,
  PartyLines,
  SeriesChoice,
  type SeriesPick,
} from './shared';
import { ledgerFiltersStyle } from './ledger.styles';

/** MODULE 14 items 3 and 4 — the entries, the newest first. A row opens the whole of its entry beside it. */
export function EntriesTab({ canPrepare }: { canPrepare: boolean }) {
  const { t, language } = useLanguage();
  const asked = useSearchParams().get('entry');
  const [picked, setPicked] = usePickedSinceArrival<string>();
  const openId = (picked ?? asked) || null;
  const [series, setSeries] = useState<SeriesPick>('ALL');
  const [eventKind, setEventKind] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = usePageOf(
    [series, eventKind, from, to, search].join('|'),
  );
  const fetcher = useCallback(
    () =>
      listEntries({
        series: series === 'ALL' ? undefined : series,
        eventKind,
        from,
        to,
        search,
        page,
        pageSize: MONEY_PAGE_SIZE,
      }),
    [series, eventKind, from, to, search, page],
  );
  const { data, current, failed, busy, reload } = useMoneyData(
    fetcher,
    'm14sLoadError',
  );
  const narrowed =
    [eventKind, from, to, search].join('') || (series === 'ALL' ? '' : series);

  return (
    <div style={cfStackStyle}>
      <SeriesChoice value={series} onChange={setSeries} />
      <div style={ledgerFiltersStyle}>
        <ChoiceField
          label={t('m14sMovement')}
          name="eventKind"
          value={eventKind}
          onChange={setEventKind}
          options={LEDGER_EVENT_KINDS.map((kind) => ({
            value: kind,
            label: t(eventLabel(kind)),
          }))}
          emptyLabel={t('m14sEveryMovement')}
          testId="ledger-event-kind"
        />
        <DateField
          label={t('m14sFrom')}
          value={from}
          onChange={setFrom}
          max={to || undefined}
          testId="ledger-from"
        />
        <DateField
          label={t('m14sTo')}
          value={to}
          onChange={setTo}
          min={from || undefined}
          testId="ledger-to"
        />
      </div>
      <MoneyList
        page={current ? data : null}
        failed={failed}
        busy={busy}
        onRetry={() => void reload()}
        onPage={setPage}
        onSearch={setSearch}
        searchKey="m14sSearchNumber"
        searched={narrowed}
        empty={{ title: t('m14sNoEntries'), next: t('m14sNoEntriesNext') }}
        testId="ledger-entries"
      >
        {(rows: Entry[]) => (
          <Table data-pipeline-table="">
            <thead>
              <tr>
                <Th>{t('m14sColEntry')}</Th>
                <Th>{t('m14sColDay')}</Th>
                <Th>{t('m14sMovement')}</Th>
                <Th>{t('m14sColWhose')}</Th>
                <Th numeric>{t('m14sColAmount')}</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <Tr
                  key={row.id}
                  data-entry-row={`${row.year}/${row.sequence}`}
                  data-kind={row.kind}
                >
                  <Td data-cell-label={t('m14sColEntry')}>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setPicked(row.id)}
                      data-open-entry={row.id}
                    >
                      {entryNumberText(row, t)}
                    </Button>
                    {row.reversedBy ? (
                      <Badge tone="neutral">{t('m14sReversed')}</Badge>
                    ) : null}
                  </Td>
                  <Td data-cell-label={t('m14sColDay')}>
                    {formatDate(row.entryDate, language)}
                    {row.occurredOn === row.entryDate ? null : (
                      <p style={cfQuietStyle}>
                        {t('m14sHappenedOn', {
                          التاريخ: formatDate(row.occurredOn, language),
                        })}
                      </p>
                    )}
                  </Td>
                  <Td data-cell-label={t('m14sMovement')}>
                    <EntryWhat entry={{ ...row, reversedBy: null }} />
                  </Td>
                  <Td data-cell-label={t('m14sColWhose')}>
                    <PartyLines row={row} series={row.series} />
                  </Td>
                  <Td numeric data-cell-label={t('m14sColAmount')}>
                    {formatMoney(row.total, language)}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </MoneyList>
      <EntryPanel
        entryId={openId}
        canPrepare={canPrepare}
        onClose={() => setPicked('')}
      />
    </div>
  );
}
