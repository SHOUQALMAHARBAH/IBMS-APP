'use client';

import { useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { formatDate, formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  downloadAccountLedger,
  getAccountLedger,
  type Account,
} from '../../lib/ledger/ledger-api';
import { usePickedSinceArrival } from '../../lib/navigation/arrival';
import {
  cfLineStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { CheckRow } from '../employee/staff-form';
import {
  MoneyFacts,
  MoneyList,
  MONEY_PAGE_SIZE,
  useMoneyData,
  usePageOf,
} from '../finance/money-list';
import { StoredFileButton } from '../module12/Module12bShared';
import { EmptyState, Table, Td, Th, Tr } from '../ui';
import { filterOf, ReportFilters } from './ReportFilters';
import type { StatementTabProps } from './StatementTabs';
import {
  AccountField,
  accountText,
  EntryLink,
  EntryWhat,
  partLabel,
  PartyLines,
} from './shared';

/** MODULE 14 item 6 — the ledger of one account: each entry in it, and what it stood at after each. */
export function AccountTab({
  accounts,
  years,
  today,
  range,
  onRange,
}: StatementTabProps & { accounts: readonly Account[] }) {
  const { t, language } = useLanguage();
  const address = useSearchParams();
  const asked = address.get('account');
  const [picked, setPicked] = usePickedSinceArrival<string>();
  const [closing, setClosing] = usePickedSinceArrival<boolean>();
  const accountId = picked ?? asked ?? '';
  const account = accounts.find((a) => a.id === accountId);
  const { from, to, series } = filterOf(range);
  // Read from the beginning, a closed year is closed; a statement that left its closing out says so.
  const withClosing =
    closing ?? (from === undefined || address.get('closing') !== '0');
  const hasClosing =
    from !== undefined &&
    years.some(
      (y) => y.closed && from <= y.endsOn && y.endsOn <= (to ?? today),
    );

  return (
    <div style={cfStackStyle}>
      <AccountField
        accounts={accounts}
        label={t('m14sColAccount')}
        name="account"
        required={false}
        value={accountId}
        onChange={setPicked}
        testId="ledger-account"
      />
      <ReportFilters
        years={years}
        today={today}
        value={range}
        onChange={onRange}
      />
      {hasClosing ? (
        <CheckRow
          checked={withClosing}
          onChange={setClosing}
          testId="ledger-after-closing"
        >
          {t('m14sWithClosing')}
        </CheckRow>
      ) : null}
      {account ? (
        <AccountEntries
          account={account}
          filter={{ from, to, series, afterClosing: withClosing }}
          title={accountText(account, language)}
        />
      ) : (
        <EmptyState
          title={t(
            accounts.length === 0 ? 'm14sChartEmpty' : 'm14sPickAccount',
          )}
        />
      )}
    </div>
  );
}

function AccountEntries({
  account,
  filter: { from, to, series, afterClosing },
  title,
}: {
  account: Account;
  filter: Parameters<typeof downloadAccountLedger>[2];
  title: string;
}) {
  const { t, language } = useLanguage();
  const [page, setPage] = usePageOf(
    [account.id, from, to, series, String(afterClosing)].join('|'),
  );
  const fetcher = useCallback(
    () =>
      getAccountLedger(account.id, {
        from,
        to,
        series,
        afterClosing,
        page,
        pageSize: MONEY_PAGE_SIZE,
      }),
    [account.id, from, to, series, afterClosing, page],
  );
  const { data, current, failed, busy, reload } = useMoneyData(
    fetcher,
    'm14sLoadError',
  );
  const amount = (value: string) =>
    Number(value) === 0 ? '' : formatMoney(value, language);
  /** A balance is said with the side it stands on, never with a sign. */
  const balance = (value: string) =>
    Number(value) === 0
      ? formatMoney(value, language)
      : t(Number(value) > 0 ? 'm14sBalanceDebit' : 'm14sBalanceCredit', {
          المبلغ: formatMoney(value.replace('-', ''), language),
        });
  const shown = current ? data : null;
  return (
    <div style={cfStackStyle} data-ledger-account={account.code}>
      {account.gathers ? (
        <p style={cfQuietStyle}>{t('m14sGathersNote')}</p>
      ) : null}
      {shown && shown.total > 0 ? (
        <>
          <MoneyFacts
            facts={[
              shown.opening === null
                ? null
                : {
                    term: t(
                      shown.page === 0 ? 'm14sOpening' : 'm14sBeforePage',
                    ),
                    value: balance(shown.opening),
                    key: 'opening',
                  },
              shown.closing === null
                ? null
                : {
                    term: t('m14sClosing'),
                    value: <strong>{balance(shown.closing)}</strong>,
                    key: 'closing',
                  },
            ]}
          />
          <div style={cfRowStyle}>
            {(['xlsx', 'pdf'] as const).map((format) => (
              <StoredFileButton
                key={format}
                label={t(format === 'xlsx' ? 'm9cExcel' : 'm9cPdf')}
                fileName={title}
                fetchFile={() =>
                  downloadAccountLedger(account.id, format, {
                    from,
                    to,
                    series,
                    afterClosing,
                  })
                }
                testId={`ledger-account-${format}`}
              />
            ))}
          </div>
        </>
      ) : null}
      <MoneyList
        page={shown}
        failed={failed}
        busy={busy}
        onRetry={() => void reload()}
        onPage={setPage}
        empty={{ title: t('m14sAccountEmpty') }}
        testId="ledger-account-lines"
      >
        {(rows) => (
          <Table data-pipeline-table="">
            <thead>
              <tr>
                <Th>{t('m14sColEntry')}</Th>
                <Th>{t('m14sMovement')}</Th>
                <Th>{t('m14sColWhose')}</Th>
                <Th numeric>{t('m14sDebit')}</Th>
                <Th numeric>{t('m14sCredit')}</Th>
                <Th numeric>{t('m14sBalance')}</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <Tr
                  key={`${row.entry.id}-${String(index)}`}
                  data-account-line=""
                >
                  <Td data-cell-label={t('m14sColEntry')}>
                    <EntryLink entry={row.entry} />
                    <p style={cfQuietStyle}>
                      {formatDate(row.entryDate, language)}
                    </p>
                  </Td>
                  <Td data-cell-label={t('m14sMovement')}>
                    <EntryWhat
                      entry={{
                        kind: row.entryKind,
                        eventKind: row.eventKind,
                        description: row.description,
                        reverses: null,
                        reversedBy: null,
                        yearEndsOn: null,
                      }}
                    />
                    {row.part ? (
                      <p style={cfQuietStyle}>{t(partLabel(row.part))}</p>
                    ) : null}
                    {account.gathers ? (
                      <p style={cfLineStyle}>
                        <bdi>{accountText(row.account, language)}</bdi>
                      </p>
                    ) : null}
                  </Td>
                  <Td data-cell-label={t('m14sColWhose')}>
                    <PartyLines row={row} series={row.entry.series} />
                  </Td>
                  <Td numeric data-cell-label={t('m14sDebit')}>
                    {amount(row.debit)}
                  </Td>
                  <Td numeric data-cell-label={t('m14sCredit')}>
                    {amount(row.credit)}
                  </Td>
                  <Td numeric data-cell-label={t('m14sBalance')}>
                    {balance(row.running)}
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
