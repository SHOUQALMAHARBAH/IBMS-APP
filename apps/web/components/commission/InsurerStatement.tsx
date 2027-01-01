'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  downloadCommissionStatement,
  getCommissionStatement,
  type StatementFilter,
} from '../../lib/commission/commission-ledger-api';
import { invoiceNumberText } from '../../lib/finance/invoice-number';
import type { NumberSeries } from '../../lib/finance/money-api';
import { formatDate, formatMoney } from '../../lib/i18n/format';
import { usePickedSinceArrival } from '../../lib/navigation/arrival';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  cfCardStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import {
  MoneyList,
  MONEY_PAGE_SIZE,
  StateButtons,
  useMoneyData,
  usePageOf,
} from '../finance/money-list';
import { StoredFileButton } from '../module12/Module12bShared';
import { RecordPage } from '../templates';
import { Badge, Table, Td, Th, Tr } from '../ui';
import { StatementFigures } from './InsurersOwingTab';
import {
  BookSwitch,
  CommissionReader,
  DueCell,
  MovementCell,
  PolicyCell,
  STATEMENT_STATE,
  useInsurerName,
} from './shared';

const FILTERS: readonly StatementFilter[] = ['open', 'late', 'received'];

/** MODULE 9 item 7 — one insurer's statement of due and late commission, on screen and as a file. */
export function InsurerStatement({ insurerId }: { insurerId: string }) {
  const address = useSearchParams();
  const [picked, setPicked] = usePickedSinceArrival<NumberSeries>();
  const series: NumberSeries =
    picked ?? (address.get('series') === 'LIFE' ? 'LIFE' : 'GENERAL');
  const only = FILTERS.find((f) => f === address.get('only')) ?? 'all';
  return (
    <CommissionReader
      back={{
        href: `/commission?tab=statement&series=${series}`,
        label: 'm9cBackToStatements',
      }}
    >
      <TheStatement
        key={only}
        insurerId={insurerId}
        series={series}
        onSeries={setPicked}
        startWith={only}
      />
    </CommissionReader>
  );
}

function TheStatement({
  insurerId,
  series,
  onSeries,
  startWith,
}: {
  insurerId: string;
  series: NumberSeries;
  onSeries: (next: NumberSeries) => void;
  startWith: StatementFilter | 'all';
}) {
  const { t, language } = useLanguage();
  const nameOf = useInsurerName();
  const [only, setOnly] = useState<StatementFilter | 'all'>(startWith);
  const [search, setSearch] = useState('');
  const [page, setPage] = usePageOf(`${series}|${only}|${search}`);
  const fetcher = useCallback(
    () =>
      getCommissionStatement(insurerId, {
        series,
        only: only === 'all' ? undefined : only,
        search: search || undefined,
        page,
        pageSize: MONEY_PAGE_SIZE,
      }),
    [insurerId, series, only, search, page],
  );
  const { data, current, failed, busy, reload } = useMoneyData(
    fetcher,
    'm9cLoadError',
  );
  const money = (amount: string) => formatMoney(amount, language);
  const name = data ? nameOf(data.insurer) : null;
  const file = (format: 'xlsx' | 'pdf') => () =>
    downloadCommissionStatement(insurerId, series, format);
  const fileName = `${t('m9cTabStatement')}-${name ?? ''}`;

  return (
    <div style={cfStackStyle} data-testid="commission-statement">
      <RecordPage
        monogram={(name ?? t('m9cTabStatement')).slice(0, 2)}
        name={
          name === null
            ? t('m9cTabStatement')
            : t('m9cStatementOf', { الشركة: name })
        }
        status={
          data && Number(data.totals.late) > 0
            ? { label: t('m9cStateLate'), tone: 'danger' }
            : null
        }
        facts={
          data
            ? [
                {
                  label: null,
                  value: t('m9cAsOf', {
                    التاريخ: formatDate(data.asOf, language),
                  }),
                },
                { label: t('m9cLeft'), value: money(data.totals.left) },
              ]
            : []
        }
        primaryAction={null}
        moreActions={
          <span style={cfRowStyle}>
            <StoredFileButton
              label={t('m9cExcel')}
              fileName={fileName}
              fetchFile={file('xlsx')}
              testId="commission-statement-xlsx"
            />
            <StoredFileButton
              label={t('m9cPdf')}
              fileName={fileName}
              fetchFile={file('pdf')}
              testId="commission-statement-pdf"
            />
          </span>
        }
        journey={[]}
        journeyLabels={null}
        tabs={[]}
        activeTab={null}
        onSelectTab={() => undefined}
        tabStripLabel={t('m9cTabStatement')}
      >
        <div style={cfStackStyle}>
          <BookSwitch value={series} onChange={onSeries} />
          {data ? (
            <section style={cfCardStyle} data-commission-totals={data.series}>
              <StatementFigures totals={data.totals} />
            </section>
          ) : null}
          <StateButtons
            label={t('m9cFilterLabel')}
            value={only}
            onChange={setOnly}
            options={[
              {
                value: 'all' as const,
                label: t('m9cFilterAll'),
                count: data?.counts.all,
              },
              {
                value: 'open' as const,
                label: t('m9cFilterOpen'),
                count: data?.counts.open,
              },
              {
                value: 'late' as const,
                label: t('m9cFilterLate'),
                count: data?.counts.late,
              },
              {
                value: 'received' as const,
                label: t('m9cFilterReceived'),
                count: data?.counts.received,
              },
            ]}
            testId="commission-statement-filter"
          />
          <MoneyList
            page={current ? data : null}
            failed={failed}
            busy={busy}
            onRetry={() => void reload()}
            onPage={setPage}
            onSearch={setSearch}
            searchKey="m9cSearch"
            searched={search || (only === 'all' ? '' : only)}
            empty={{
              title: t('m9cStatementRowsEmpty'),
              next: t('m9cStatementEmptyNext'),
            }}
            testId="commission-statement-rows"
          >
            {(rows) => (
              <Table data-pipeline-table="">
                <thead>
                  <tr>
                    <Th>{t('m9cColMovement')}</Th>
                    <Th>{t('m9cColPolicy')}</Th>
                    <Th>{t('m9cColPaidOn')}</Th>
                    <Th>{t('m9cColDue')}</Th>
                    <Th numeric>{t('m9cTotal')}</Th>
                    <Th numeric>{t('m9cLeft')}</Th>
                    <Th>{t('m9cColState')}</Th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <Tr
                      key={row.id}
                      data-statement-row={row.id}
                      data-state={row.state}
                    >
                      <Td data-cell-label={t('m9cColMovement')}>
                        <MovementCell line={row} />
                      </Td>
                      <Td data-cell-label={t('m9cColPolicy')}>
                        <PolicyCell policy={row.policy} />
                      </Td>
                      <Td data-cell-label={t('m9cColPaidOn')}>
                        {formatDate(row.occurredOn, language)}
                      </Td>
                      <Td data-cell-label={t('m9cColDue')}>
                        <DueCell due={row.due} />
                      </Td>
                      <Td numeric data-cell-label={t('m9cTotal')}>
                        <strong>{money(row.owed)}</strong>
                        <p style={cfQuietStyle}>
                          {t('m9cLedgerTotalsLine', {
                            الصافي: money(row.owedNet),
                            الضريبة: money(row.owedTax),
                          })}
                        </p>
                        {Number(row.partnerShare) !== 0 ? (
                          <p
                            style={cfQuietStyle}
                            data-partner-share={row.partnerShare}
                          >
                            {t('c1ShOfIt', {
                              الشريك: money(row.partnerShare),
                              المكتب: money(row.officeNet),
                            })}
                          </p>
                        ) : null}
                        {Number(row.corrected) !== 0 ? (
                          <p
                            style={cfQuietStyle}
                            data-corrected={row.corrected}
                          >
                            {t('m9cCorrectedBy', {
                              المبلغ: money(row.corrected),
                            })}
                          </p>
                        ) : null}
                      </Td>
                      <Td numeric data-cell-label={t('m9cLeft')}>
                        {money(row.left)}
                      </Td>
                      <Td data-cell-label={t('m9cColState')}>
                        <Badge tone={STATEMENT_STATE[row.state].tone}>
                          {t(STATEMENT_STATE[row.state].label)}
                        </Badge>
                        {row.daysLate > 0 ? (
                          <p style={cfQuietStyle}>
                            {t('m9cLateBy', { الأيام: String(row.daysLate) })}
                          </p>
                        ) : null}
                        {row.receivedOn ? (
                          <p style={cfQuietStyle}>
                            {t('m9cReceivedOn', {
                              التاريخ: formatDate(row.receivedOn, language),
                            })}
                          </p>
                        ) : null}
                        {row.settlement ? (
                          <Link
                            href={`/commission/settlements/${row.settlement.id}`}
                          >
                            {t('m9cSettlementName', {
                              الرقم: invoiceNumberText(
                                row.settlement.number,
                                t,
                              ),
                            })}
                          </Link>
                        ) : null}
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            )}
          </MoneyList>
        </div>
      </RecordPage>
    </div>
  );
}
