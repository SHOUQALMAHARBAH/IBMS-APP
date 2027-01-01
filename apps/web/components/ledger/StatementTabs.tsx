'use client';

import { useCallback, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { jordanDayOf } from '../../lib/finance/instalments';
import { formatDate, formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  getBalanceSheet,
  getIncomeStatement,
  getTrialBalance,
  type AccountInTree,
  type LedgerYear,
  type ReportFilter,
  type ReportHead,
  type ReportName,
  type Section,
  type TrialFigures,
  type YearBasis,
} from '../../lib/ledger/ledger-api';
import {
  cfLineStyle,
  cfQuietStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { CheckRow } from '../employee/staff-form';
import { MoneyLoadFailed, useMoneyData } from '../finance/money-list';
import { EmptyState, Note, SkeletonList, Table, Td, Th, Tr } from '../ui';
import { accountStepStyle } from './ledger.styles';
import { filterOf, ReportFilters, type RangePick } from './ReportFilters';
import { ReportFiles } from './ReportFiles';
import { AccountLink, BASIS_LABEL, StillWaiting } from './shared';

/** The years and the days are the page's: a reader who changes the statement keeps the days he chose. */
export interface StatementTabProps {
  years: readonly LedgerYear[];
  today: string;
  range: RangePick;
  onRange: (next: RangePick) => void;
}

/** What every statement says first: its days, and how much is not in it yet. */
function Statement<T extends ReportHead>({
  report,
  filter,
  fetcher,
  isEmpty,
  children,
}: {
  report: ReportName;
  filter: ReportFilter;
  fetcher: () => Promise<T>;
  isEmpty: (data: T) => boolean;
  children: (data: T) => ReactNode;
}) {
  const { t, language } = useLanguage();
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
  const to = formatDate(data.to, language);
  return (
    <div style={cfStackStyle} data-testid={`ledger-${report}`}>
      <p style={cfLineStyle} data-report-days={`${data.from ?? ''}/${data.to}`}>
        {report === 'balance-sheet'
          ? t('m14sAsOn', { التاريخ: to })
          : data.from === null
            ? t('m14sThrough', { التاريخ: to })
            : t('m14sYearSpan', {
                من: formatDate(data.from, language),
                إلى: to,
              })}
      </p>
      <StillWaiting waiting={data.waiting} noEntry={data.noEntry} />
      {isEmpty(data) ? (
        <EmptyState
          title={t('m14sNoFigures')}
          description={t('m14sNoEntriesNext')}
        />
      ) : (
        <>
          <ReportFiles report={report} filter={filter} />
          {children(data)}
        </>
      )}
    </div>
  );
}

const TRIAL_COLUMNS: readonly {
  figure: keyof TrialFigures;
  label: TranslationKey;
}[] = [
  { figure: 'openingDebit', label: 'm14sOpeningDebit' },
  { figure: 'openingCredit', label: 'm14sOpeningCredit' },
  { figure: 'debit', label: 'm14sMovedDebit' },
  { figure: 'credit', label: 'm14sMovedCredit' },
  { figure: 'closingDebit', label: 'm14sClosingDebit' },
  { figure: 'closingCredit', label: 'm14sClosingCredit' },
];
const dayBefore = (iso: string) =>
  jordanDayOf(
    new Date(new Date(`${iso}T12:00:00Z`).getTime() - 86_400_000).toISOString(),
  );

/** MODULE 14 item 6 — the trial balance. Every figure opens the entries it was added up from. */
export function TrialBalanceTab({
  years,
  today,
  range,
  onRange,
}: StatementTabProps) {
  const { t, language } = useLanguage();
  const [withClosing, setWithClosing] = useState(false);
  const { from, to, series } = filterOf(range);
  // From the beginning, a year that was closed is closed: nothing of it stands in income or expenses.
  const afterClosing = from === undefined || withClosing;
  const fetcher = useCallback(
    () => getTrialBalance({ from, to, series, afterClosing }),
    [from, to, series, afterClosing],
  );
  const until = to ?? today;
  const hasClosing =
    from !== undefined &&
    years.some((y) => y.closed && from <= y.endsOn && y.endsOn <= until);
  const filter = { from, to, series, afterClosing };
  const amount = (value: string) =>
    Number(value) === 0 ? '' : formatMoney(value, language);

  return (
    <div style={cfStackStyle}>
      <ReportFilters
        years={years}
        today={today}
        value={range}
        onChange={onRange}
      />
      {hasClosing ? (
        <CheckRow
          checked={withClosing}
          onChange={setWithClosing}
          testId="ledger-after-closing"
        >
          {t('m14sWithClosing')}
        </CheckRow>
      ) : null}
      <Statement
        report="trial-balance"
        filter={filter}
        fetcher={fetcher}
        isEmpty={(data) => data.rows.length === 0}
      >
        {(data) => (
          <>
            {data.balances ? null : (
              <Note tone="warning" role="alert">
                {t('m14sTrialDiffers')}
              </Note>
            )}
            <Table data-pipeline-table="">
              <thead>
                <tr>
                  <Th>{t('m14sColAccount')}</Th>
                  {TRIAL_COLUMNS.map((c) => (
                    <Th key={c.figure} numeric>
                      {t(c.label)}
                    </Th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row) => (
                  <Tr key={row.account.id} data-trial={row.account.code}>
                    <Td data-cell-label={t('m14sColAccount')}>
                      <AccountCell account={row.account} filter={filter} />
                    </Td>
                    {TRIAL_COLUMNS.map((c) => (
                      <Td
                        key={c.figure}
                        numeric
                        data-cell-label={t(c.label)}
                        data-figure={c.figure}
                      >
                        {Number(row[c.figure]) === 0 ? (
                          ''
                        ) : (
                          <AccountLink
                            account={row.account}
                            filter={
                              c.figure.startsWith('opening') && from
                                ? { to: dayBefore(from), series }
                                : filter
                            }
                          >
                            {amount(row[c.figure])}
                          </AccountLink>
                        )}
                      </Td>
                    ))}
                  </Tr>
                ))}
                <Tr data-trial="total">
                  <Td data-cell-label={t('m14sColAccount')}>
                    <strong>{t('m14sTotal')}</strong>
                  </Td>
                  {TRIAL_COLUMNS.map((c) => (
                    <Td
                      key={c.figure}
                      numeric
                      data-cell-label={t(c.label)}
                      data-figure={c.figure}
                    >
                      <strong>
                        {formatMoney(data.totals[c.figure], language)}
                      </strong>
                    </Td>
                  ))}
                </Tr>
              </tbody>
            </Table>
          </>
        )}
      </Statement>
    </div>
  );
}

function AccountCell({
  account,
  filter,
}: {
  account: AccountInTree;
  filter: ReportFilter;
}) {
  const link = <AccountLink account={account} filter={filter} />;
  return (
    <div style={accountStepStyle(account.depth)}>
      {account.gathers ? <strong>{link}</strong> : link}
    </div>
  );
}

/** One side of a statement: its accounts, then what they come to. */
function SectionRows({
  section,
  total,
  filter,
  name,
}: {
  section: Section;
  total: TranslationKey;
  filter: ReportFilter;
  name: string;
}) {
  const { t, language } = useLanguage();
  return (
    <>
      {section.rows.map((row) => (
        <Tr key={row.account.id} data-amount-of={row.account.code}>
          <Td data-cell-label={t('m14sColAccount')}>
            <AccountCell account={row.account} filter={filter} />
          </Td>
          <Td numeric data-cell-label={t('m14sColAmount')}>
            <AccountLink account={row.account} filter={filter}>
              {formatMoney(row.amount, language)}
            </AccountLink>
          </Td>
        </Tr>
      ))}
      <TotalRow label={t(total)} amount={section.total} name={name} />
    </>
  );
}

function TotalRow({
  label,
  amount,
  name,
}: {
  label: string;
  amount: string;
  name: string;
}) {
  const { t, language } = useLanguage();
  return (
    <Tr data-total={name}>
      <Td data-cell-label={t('m14sColAccount')}>
        <strong>{label}</strong>
      </Td>
      <Td numeric data-cell-label={t('m14sColAmount')}>
        <strong>{formatMoney(amount, language)}</strong>
      </Td>
    </Tr>
  );
}

function AmountTable({ children }: { children: ReactNode }) {
  const { t } = useLanguage();
  return (
    <Table data-pipeline-table="">
      <thead>
        <tr>
          <Th>{t('m14sColAccount')}</Th>
          <Th numeric>{t('m14sColAmount')}</Th>
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </Table>
  );
}

/** ⛔ Every statement that shows a commission says which of the two it reads, year by year. */
function CommissionBasisLines({ years }: { years: readonly YearBasis[] }) {
  const { t, language } = useLanguage();
  if (years.length === 0) {
    return (
      <p style={cfQuietStyle} data-testid="ledger-basis">
        {t('m14sBasisUnknown')}{' '}
        <Link href="/ledger/setup?tab=periods">{t('m14sDeclareYear')}</Link>
      </p>
    );
  }
  return (
    <div data-testid="ledger-basis">
      {years.map((y) => (
        <p key={y.startsOn} style={cfQuietStyle} data-basis={y.commissionBasis}>
          {t('m14sBasisInYear', {
            من: formatDate(y.startsOn, language),
            إلى: formatDate(y.endsOn, language),
            الأساس: t(BASIS_LABEL[y.commissionBasis]),
          })}
        </p>
      ))}
    </div>
  );
}

export function IncomeStatementTab({
  years,
  today,
  range,
  onRange,
}: StatementTabProps) {
  const { t } = useLanguage();
  const { from, to, series } = filterOf(range);
  const fetcher = useCallback(
    () => getIncomeStatement({ from, to, series }),
    [from, to, series],
  );
  // The closing of a year empties these accounts, so the statement and what it opens leave it out.
  const filter: ReportFilter = { from, to, series, afterClosing: false };
  return (
    <div style={cfStackStyle}>
      <ReportFilters
        years={years}
        today={today}
        value={range}
        onChange={onRange}
      />
      <Statement
        report="income-statement"
        filter={filter}
        fetcher={fetcher}
        isEmpty={(d) => d.income.rows.length + d.expense.rows.length === 0}
      >
        {(data) => (
          <>
            <CommissionBasisLines years={data.commission} />
            <AmountTable>
              <SectionRows
                section={data.income}
                total="m14sTotalIncome"
                filter={filter}
                name="income"
              />
              <SectionRows
                section={data.expense}
                total="m14sTotalExpense"
                filter={filter}
                name="expense"
              />
              <TotalRow
                label={t('m14sResult')}
                amount={data.result}
                name="result"
              />
            </AmountTable>
          </>
        )}
      </Statement>
    </div>
  );
}

export function BalanceSheetTab({
  years,
  today,
  range,
  onRange,
}: StatementTabProps) {
  const { t, language } = useLanguage();
  const { to, series } = filterOf(range);
  const fetcher = useCallback(
    () => getBalanceSheet({ to, series }),
    [to, series],
  );
  const filter: ReportFilter = { to: to ?? today, series };
  return (
    <div style={cfStackStyle}>
      <ReportFilters
        years={years}
        today={today}
        value={range}
        onChange={onRange}
        untilOnly
      />
      <Statement
        report="balance-sheet"
        filter={{ to, series }}
        fetcher={fetcher}
        isEmpty={(d) =>
          d.assets.rows.length +
            d.liabilities.rows.length +
            d.equity.rows.length ===
          0
        }
      >
        {(data) => (
          <>
            <CommissionBasisLines years={data.commission} />
            {data.balances ? null : (
              <Note tone="warning" role="alert">
                {t('m14sTrialDiffers')}
              </Note>
            )}
            <AmountTable>
              <SectionRows
                section={data.assets}
                total="m14sTotalAssets"
                filter={filter}
                name="assets"
              />
              <SectionRows
                section={data.liabilities}
                total="m14sTotalLiabilities"
                filter={filter}
                name="liabilities"
              />
              <SectionRows
                section={data.equity}
                total="m14sTotalEquity"
                filter={filter}
                name="equity"
              />
              <TotalRow
                label={t('m14sOpenResult')}
                amount={data.openResult}
                name="open-result"
              />
              <TotalRow
                label={t('m14sNetEquity')}
                amount={data.netEquity}
                name="net-equity"
              />
            </AmountTable>
            <p style={cfQuietStyle}>
              {t('m14sBalanceNote', {
                الأصول: formatMoney(data.assets.total, language),
              })}
            </p>
          </>
        )}
      </Statement>
    </div>
  );
}
