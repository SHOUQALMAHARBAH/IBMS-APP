'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { listCommissionMovements } from '../../lib/commission/commission-ledger-api';
import { invoiceNumberText } from '../../lib/finance/invoice-number';
import type { NumberSeries } from '../../lib/finance/money-api';
import { formatDate, formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  cfCardStyle,
  cfLineStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import {
  MoneyList,
  MONEY_PAGE_SIZE,
  useMoneyData,
  usePageOf,
} from '../finance/money-list';
import { Table, Td, Th, Tr } from '../ui';
import { DueCell, MovementCell, PolicyCell, useInsurerName } from './shared';

/** MODULE 9 items 1 and 6 — the ledger itself: numbered movements of one type of insurance, none rewritten. */
export function LedgerTab({ series }: { series: NumberSeries }) {
  const { t, language } = useLanguage();
  const nameOf = useInsurerName();
  const [search, setSearch] = useState('');
  const [page, setPage] = usePageOf(`${series}|${search}`);
  const fetcher = useCallback(
    () =>
      listCommissionMovements({
        series,
        search: search || undefined,
        page,
        pageSize: MONEY_PAGE_SIZE,
      }),
    [series, search, page],
  );
  const { data, current, failed, busy, reload } = useMoneyData(
    fetcher,
    'm9cLoadError',
  );
  const money = (amount: string) => formatMoney(amount, language);
  return (
    <div style={cfStackStyle}>
      {data && current && data.total > 0 ? (
        <section style={cfCardStyle} data-ledger-totals={series}>
          <p style={cfLineStyle}>
            {t('m9cLedgerTotals')}:{' '}
            <strong>
              {t('m9cLedgerTotalsLine', {
                الصافي: money(data.totals.net),
                الضريبة: money(data.totals.tax),
              })}
            </strong>
          </p>
        </section>
      ) : null}
      <MoneyList
        page={current ? data : null}
        failed={failed}
        busy={busy}
        onRetry={() => void reload()}
        onPage={setPage}
        onSearch={setSearch}
        searchKey="m9cSearchLedger"
        searched={search}
        empty={{ title: t('m9cLedgerEmpty'), next: t('m9cStatementEmptyNext') }}
        testId="commission-ledger"
      >
        {(rows) => (
          <Table data-pipeline-table="">
            <thead>
              <tr>
                <Th>{t('m9cColMovement')}</Th>
                <Th>{t('m9cColWhen')}</Th>
                <Th>{t('m8ColInsurer')}</Th>
                <Th>{t('m9cColPolicy')}</Th>
                <Th numeric>{t('m9cNet')}</Th>
                <Th numeric>{t('m9cTax')}</Th>
                <Th>{t('m9cColDue')}</Th>
                <Th>{t('m9cColSettlement')}</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <Tr
                  key={row.id}
                  data-commission-movement={row.id}
                  data-kind={row.kind}
                >
                  <Td data-cell-label={t('m9cColMovement')}>
                    <MovementCell line={row} />
                  </Td>
                  <Td data-cell-label={t('m9cColWhen')}>
                    {formatDate(row.occurredOn, language)}
                  </Td>
                  <Td data-cell-label={t('m8ColInsurer')}>
                    <Link
                      href={`/commission/insurers/${row.insurer.id}?series=${series}`}
                    >
                      <bdi>{nameOf(row.insurer)}</bdi>
                    </Link>
                  </Td>
                  <Td data-cell-label={t('m9cColPolicy')}>
                    <PolicyCell policy={row.policy} />
                  </Td>
                  <Td numeric data-cell-label={t('m9cNet')}>
                    <strong>{money(row.netAmount)}</strong>
                  </Td>
                  <Td numeric data-cell-label={t('m9cTax')}>
                    {money(row.taxAmount)}
                  </Td>
                  <Td data-cell-label={t('m9cColDue')}>
                    <DueCell due={row.due} />
                  </Td>
                  <Td data-cell-label={t('m9cColSettlement')}>
                    {row.settlement ? (
                      <Link
                        href={`/commission/settlements/${row.settlement.id}`}
                      >
                        {invoiceNumberText(row.settlement.number, t)}
                      </Link>
                    ) : (
                      '—'
                    )}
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
