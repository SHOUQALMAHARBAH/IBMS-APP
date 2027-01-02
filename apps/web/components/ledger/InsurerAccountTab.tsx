'use client';

import Link from 'next/link';
import { useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { formatDate, formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  downloadInsurerAccount,
  getInsurerAccount,
  listLedgerInsurers,
  type StatementBook,
  type StatementFilter,
} from '../../lib/ledger/ledger-api';
import { usePickedSinceArrival } from '../../lib/navigation/arrival';
import {
  cfCardStyle,
  cfHeadingStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { ChoiceField } from '../employee/staff-form';
import { InsurerDifferences } from '../insurer/InsurerDifferences';
import {
  MoneyFacts,
  MoneyLoadFailed,
  useMoneyData,
} from '../finance/money-list';
import { StoredFileButton } from '../module12/Module12bShared';
import { EmptyState, SkeletonList, Table, Td, Th, Tr } from '../ui';
import { filterOf, ReportFilters } from './ReportFilters';
import type { StatementTabProps } from './StatementTabs';
import { eventLabel, ledgerInsurerName, PartyLines } from './shared';

const BOOK_LABEL: Record<
  StatementBook,
  { title: TranslationKey; note: TranslationKey }
> = {
  PREMIUMS: { title: 'm14sBookPremiums', note: 'm14sBookPremiumsNote' },
  TRUST: { title: 'm14sBookTrust', note: 'm14sBookTrustNote' },
  COMMISSION: {
    title: 'm14sBookCommission',
    note: 'm14sBookCommissionNote',
  },
};

/** MODULE 14 item 9 — the statement of account of one insurer, for one type of insurance at a time. */
export function InsurerAccountTab({
  years,
  today,
  range,
  onRange,
}: StatementTabProps) {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const asked = useSearchParams().get('insurer');
  const [picked, setPicked] = usePickedSinceArrival<string>();
  const fetcher = useCallback(() => listLedgerInsurers(), []);
  const { data, failed, reload } = useMoneyData(fetcher, 'm14sLoadError');
  if (failed) {
    return <MoneyLoadFailed title={failed} onRetry={() => void reload()} />;
  }
  if (data === null) {
    return <SkeletonList rows={5} label={t('commonLoading')} />;
  }
  const insurerId = picked ?? asked ?? '';
  const insurer = data.items.find((i) => i.id === insurerId);
  if (data.items.length === 0) {
    return (
      <EmptyState
        title={t('m14sNoInsurers')}
        description={t('m14sNoInsurersNext')}
      />
    );
  }
  return (
    <div style={cfStackStyle}>
      {/* A customer's own statement is module 17's paper, and it is prepared there. */}
      {hasPermission(user, 'customer-statement.prepare') ? (
        <p style={cfQuietStyle}>
          <Link href="/customer-statements">{t('m14sCustomerStatement')}</Link>
        </p>
      ) : null}
      <ChoiceField
        label={t('m14sInsurer')}
        name="insurer"
        value={insurerId}
        onChange={setPicked}
        options={data.items.map((i) => ({
          value: i.id,
          label: ledgerInsurerName(i, language),
        }))}
        emptyLabel={t('m10ChooseOne')}
        testId="ledger-insurer"
      />
      <ReportFilters
        years={years}
        today={today}
        value={range}
        onChange={onRange}
        bothSeries={false}
      />
      {insurer ? (
        <TheAccount
          insurerId={insurer.id}
          name={ledgerInsurerName(insurer, language)}
          filter={{
            ...filterOf(range),
            series: range.series === 'LIFE' ? 'LIFE' : 'GENERAL',
          }}
        />
      ) : (
        <EmptyState title={t('m14sPickInsurer')} />
      )}
    </div>
  );
}

function TheAccount({
  insurerId,
  name,
  filter: { series, from, to },
}: {
  insurerId: string;
  name: string;
  filter: StatementFilter;
}) {
  const { t, language } = useLanguage();
  const fetcher = useCallback(
    () => getInsurerAccount(insurerId, { series, from, to }),
    [insurerId, series, from, to],
  );
  const { data, current, failed, reload } = useMoneyData(
    fetcher,
    'm14sLoadError',
  );
  if (failed) {
    return <MoneyLoadFailed title={failed} onRetry={() => void reload()} />;
  }
  if (data === null || !current) {
    return <SkeletonList rows={6} label={t('commonLoading')} />;
  }
  const money = (value: string) => formatMoney(value, language);
  const nothing = data.books.every(
    (b) => b.items.length === 0 && Number(b.closing) === 0,
  );
  if (nothing) return <EmptyState title={t('m14sInsurerEmpty')} />;
  return (
    <div style={cfStackStyle} data-insurer-account={insurerId}>
      <div style={cfRowStyle}>
        {(['xlsx', 'pdf'] as const).map((format) => (
          <StoredFileButton
            key={format}
            label={t(format === 'xlsx' ? 'm9cExcel' : 'm9cPdf')}
            fileName={`${t('m14sTabInsurer')}-${name}`}
            fetchFile={() =>
              downloadInsurerAccount(insurerId, format, { series, from, to })
            }
            testId={`ledger-insurer-${format}`}
          />
        ))}
      </div>
      <InsurerDifferences
        on="STATEMENT"
        insurerId={insurerId}
        series={data.series}
        asOf={data.to}
      />
      {data.books.map((book) => (
        <section
          key={book.book}
          style={cfCardStyle}
          data-book={book.book}
          data-closing={book.closing}
        >
          <h2 style={cfHeadingStyle}>{t(BOOK_LABEL[book.book].title)}</h2>
          <p style={cfQuietStyle}>{t(BOOK_LABEL[book.book].note)}</p>
          <MoneyFacts
            facts={[
              data.from === null
                ? null
                : { term: t('m14sOpening'), value: money(book.opening) },
              {
                term: t('m14sClosing'),
                value: <strong>{money(book.closing)}</strong>,
                key: 'closing',
              },
            ]}
          />
          {book.withoutARate > 0 ? (
            <p style={cfQuietStyle}>
              {t('m14sWithoutRate', { العدد: String(book.withoutARate) })}
            </p>
          ) : null}
          {book.items.length === 0 ? (
            <p style={cfQuietStyle}>{t('m14sBookEmpty')}</p>
          ) : (
            <Table data-pipeline-table="">
              <thead>
                <tr>
                  <Th>{t('m14sColDay')}</Th>
                  <Th>{t('m14sMovement')}</Th>
                  <Th>{t('m14sColWhose')}</Th>
                  <Th numeric>{t('m14sColAmount')}</Th>
                  <Th numeric>{t('m14sBalance')}</Th>
                </tr>
              </thead>
              <tbody>
                {book.items.map((row) => (
                  <Tr key={row.id} data-statement-line={row.eventKind}>
                    <Td data-cell-label={t('m14sColDay')}>
                      {formatDate(row.occurredOn, language)}
                    </Td>
                    <Td data-cell-label={t('m14sMovement')}>
                      {t(eventLabel(row.eventKind))}
                    </Td>
                    <Td data-cell-label={t('m14sColWhose')}>
                      <PartyLines row={row} />
                    </Td>
                    <Td numeric data-cell-label={t('m14sColAmount')}>
                      {row.amount === null
                        ? ltrIsolate(
                            `${row.foreignAmount ?? ''} ${row.currency}`,
                          )
                        : money(row.amount)}
                    </Td>
                    <Td numeric data-cell-label={t('m14sBalance')}>
                      {money(row.running)}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )}
        </section>
      ))}
    </div>
  );
}
