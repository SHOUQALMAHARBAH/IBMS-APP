'use client';

import { useCallback, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { permissionRefusalAnyOf } from '../../lib/i18n/permission-refusal';
import { useLanguage } from '../../lib/i18n/language-context';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatDate, formatMoney, formatNumber } from '../../lib/i18n/format';
import { legalDisplayName, lineDisplayName } from '../../lib/i18n/names';
import { saveBlob } from '../../lib/download-blob';
import {
  downloadBrokerageStatement,
  getBrokerageStatement,
  getStatementRecords,
  type BrokerageStatement,
  type StatementFigures,
  type StatementRecords,
  type StatementType,
} from '../../lib/regulatory-returns/regulatory-returns-api';
import {
  Button,
  EmptyState,
  Note,
  SidePanel,
  SkeletonList,
  Table,
  Td,
  Th,
  Tr,
} from '../ui';
import { Ltr } from '../ui/Ltr';
import {
  cfCardStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfListStyle,
  cfQuietStyle,
  cfRowStyle,
} from '../claim/claim-follow.styles';
import { brPanelStackStyle } from '../broker-relations/broker-relations.styles';
import {
  rrFiguresStyle,
  rrNameCellStyle,
  rrPairStyle,
  rrRowOpenStyle,
  rrSectionStyle,
  rrToolbarStyle,
} from './regulatory-returns.styles';
import {
  FigureBox,
  LoadFailed,
  ShowAllButton,
  YearSelect,
  percentText,
  useShownRows,
  useTabData,
  type TabRefusal,
} from './shared';

/*
 * MODULE 12 item 9 — the yearly statement of brokerage business (art. 18).
 *
 * The layout is the system's own, and the api says so in two sentences that are drawn as they
 * arrive. Every figure opens the contracts it counted.
 *
 * ⚠️ MONEY IS A DECIMAL STRING and is only ever handed to `formatMoney`: nothing here adds two
 * amounts — the totals are the api's.
 */

const FIRST_ROWS = 6;

/** Which figure was pressed: what is asked of the api, and the name the panel is headed with. */
interface Opened {
  name: string;
  query: { insurerId?: string; line?: string; type?: StatementType };
}

const refusal: TabRefusal = (t) =>
  permissionRefusalAnyOf(t, 'm12cRefusalStatement', [
    'brokerage-statement.read',
    'brokerage-statement.manage',
  ]);

export function StatementTab() {
  const { t, language } = useLanguage();
  const [year, setYear] = useState<number | undefined>(undefined);
  const fetcher = useCallback(() => getBrokerageStatement(year), [year]);
  const { data, error, reload } = useTabData<BrokerageStatement>(
    fetcher,
    refusal,
  );

  const [opened, setOpened] = useState<Opened | null>(null);
  const [records, setRecords] = useState<StatementRecords | null>(null);
  const [recordsError, setRecordsError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<'xlsx' | 'pdf' | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const insurerRows = useShownRows(data?.byInsurer ?? [], FIRST_ROWS);
  const lineRows = useShownRows(data?.byLine ?? [], FIRST_ROWS);

  if (error) {
    return (
      <LoadFailed
        message={error}
        onRetry={() => void reload()}
        testId="rr-statement-error"
      />
    );
  }
  if (data === null) {
    return <SkeletonList rows={4} label={t('commonLoading')} />;
  }
  if (data.years.length === 0) {
    return (
      <EmptyState
        title={t('m12cStatementEmpty')}
        description={t('m12cStatementEmptyNext')}
        action={<Link href="/policies">{t('m12cOpenPolicies')}</Link>}
        data-testid="rr-statement-empty"
      />
    );
  }

  const view = data;
  const money = (value: string | null) => (
    <Ltr>{formatMoney(value, language)}</Ltr>
  );
  const count = (value: number) => <Ltr>{formatNumber(value, language)}</Ltr>;

  function open(next: Opened) {
    setOpened(next);
    setRecords(null);
    setRecordsError(null);
    getStatementRecords({ year: view.year, ...next.query })
      .then(setRecords)
      .catch((err: unknown) =>
        setRecordsError(actionErrorText(err, t, 'm12cLoadError')),
      );
  }

  function download(format: 'xlsx' | 'pdf') {
    setDownloading(format);
    setDownloadError(null);
    downloadBrokerageStatement(view.year, format)
      .then((blob) =>
        saveBlob(
          blob,
          `${t('m12cStatementFileName', { السنة: view.year })}.${format}`,
        ),
      )
      .catch((err: unknown) =>
        setDownloadError(actionErrorText(err, t, 'm12cDownloadError')),
      )
      .finally(() => setDownloading(null));
  }

  /** A row's name is the button that opens what the row counted. */
  const opener = (next: Opened, testId: string) => (
    <Button
      variant="ghost"
      size="sm"
      style={rrRowOpenStyle}
      onClick={() => open(next)}
      aria-label={t('m12cOpenCounted', { الاسم: next.name })}
      data-testid={testId}
    >
      <bdi>{next.name}</bdi>
    </Button>
  );

  const figureCells = (row: StatementFigures) => (
    <>
      <Td data-cell-label={t('m12cColContracts')}>{count(row.contracts)}</Td>
      <Td data-cell-label={t('m12cColPremium')}>{money(row.premium)}</Td>
      <Td data-cell-label={t('m12cColCommission')}>
        {money(row.commissionEarned)}
      </Td>
    </>
  );

  const head = (first: string, last?: string) => (
    <thead>
      <Tr>
        <Th>{first}</Th>
        <Th>{t('m12cColContracts')}</Th>
        <Th>{t('m12cColPremium')}</Th>
        <Th>{t('m12cColCommission')}</Th>
        {last ? <Th>{last}</Th> : null}
      </Tr>
    </thead>
  );

  const section = (heading: string, body: ReactNode, testId: string) => (
    <section style={rrSectionStyle} data-testid={testId}>
      <h3 style={cfHeadingStyle}>{heading}</h3>
      {body}
    </section>
  );

  const none = <p style={cfQuietStyle}>{t('m12cStatementNoRows')}</p>;

  return (
    <div style={brPanelStackStyle} data-testid="rr-statement">
      <div style={rrToolbarStyle}>
        <YearSelect
          years={view.years}
          value={view.year}
          onChange={setYear}
          testId="rr-statement-year"
        />
        <div style={cfRowStyle}>
          <Button
            variant="secondary"
            loading={downloading === 'xlsx'}
            onClick={() => download('xlsx')}
            data-testid="rr-statement-xlsx"
          >
            {t('m12cDownloadExcel')}
          </Button>
          <Button
            variant="secondary"
            loading={downloading === 'pdf'}
            onClick={() => download('pdf')}
            data-testid="rr-statement-pdf"
          >
            {t('m12cDownloadPdf')}
          </Button>
        </div>
      </div>
      {downloadError ? (
        <Note
          tone="warning"
          role="alert"
          data-testid="rr-statement-download-error"
        >
          {downloadError}
        </Note>
      ) : null}
      <Note tone="info" data-testid="rr-statement-layout">
        <bdi>{view.layoutNotice}</bdi> <bdi>{view.basisNotice}</bdi>
      </Note>

      <dl style={rrFiguresStyle} data-testid="rr-statement-totals">
        <FigureBox term={t('m12cColContracts')} testId="rr-total-contracts">
          {count(view.totals.contracts)}
        </FigureBox>
        <FigureBox term={t('m12cColPremium')} testId="rr-total-premium">
          {money(view.totals.premium)}
        </FigureBox>
        <FigureBox term={t('m12cColCommission')} testId="rr-total-commission">
          {money(view.totals.commissionEarned)}
        </FigureBox>
        <FigureBox term={t('m12cNetCommission')} testId="rr-total-net">
          {money(view.totals.commissionNetEarned)}
        </FigureBox>
        <FigureBox term={t('m12cInsurerCount')} testId="rr-total-insurers">
          {count(view.totals.insurers)}
        </FigureBox>
      </dl>
      <div style={cfRowStyle}>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => open({ name: t('m12cAllOfYear'), query: {} })}
          data-testid="rr-open-all"
        >
          {t('m12cOpenAllOfYear')}
        </Button>
        <span style={cfQuietStyle}>{t('m12cPressHint')}</span>
      </div>

      {section(
        t('m12cByInsurer'),
        view.byInsurer.length === 0 ? (
          none
        ) : (
          <>
            <Table data-pipeline-table="rr-by-insurer">
              {head(t('m12cColInsurer'), t('m12cColShare'))}
              <tbody>
                {insurerRows.shown.map((row) => {
                  const name = legalDisplayName(
                    {
                      legalName: row.insurerName,
                      legalNameAr: row.insurerNameAr,
                    },
                    language,
                  );
                  return (
                    <Tr key={row.insurerId} data-insurer-row={row.insurerId}>
                      <Td style={rrNameCellStyle}>
                        {opener(
                          { name, query: { insurerId: row.insurerId } },
                          `rr-open-insurer-${row.insurerId}`,
                        )}
                      </Td>
                      {figureCells(row)}
                      <Td data-cell-label={t('m12cColShare')}>
                        {row.sharePercent === null
                          ? t('m12cNoShare')
                          : percentText(row.sharePercent, language)}
                      </Td>
                    </Tr>
                  );
                })}
              </tbody>
            </Table>
            <ShowAllButton
              total={view.byInsurer.length}
              all={insurerRows.all}
              hidden={insurerRows.hidden}
              onToggle={() => insurerRows.setAll(!insurerRows.all)}
              testId="rr-by-insurer-all"
            />
          </>
        ),
        'rr-by-insurer',
      )}

      <div style={rrPairStyle}>
        {section(
          t('m12cByLine'),
          view.byLine.length === 0 ? (
            none
          ) : (
            <>
              <Table data-pipeline-table="rr-by-line">
                {head(t('m12cColLine'))}
                <tbody>
                  {lineRows.shown.map((row) => (
                    <Tr key={row.line} data-line-row={row.line}>
                      <Td style={rrNameCellStyle}>
                        {opener(
                          {
                            name: lineDisplayName(
                              {
                                insuranceLine: row.line,
                                insuranceLineAr: row.lineNameAr,
                              },
                              language,
                            ),
                            query: { line: row.line },
                          },
                          `rr-open-line-${row.line}`,
                        )}
                      </Td>
                      {figureCells(row)}
                    </Tr>
                  ))}
                </tbody>
              </Table>
              <ShowAllButton
                total={view.byLine.length}
                all={lineRows.all}
                hidden={lineRows.hidden}
                onToggle={() => lineRows.setAll(!lineRows.all)}
                testId="rr-by-line-all"
              />
            </>
          ),
          'rr-by-line',
        )}
        {section(
          t('m12cByType'),
          view.byType.length === 0 ? (
            none
          ) : (
            <Table data-pipeline-table="rr-by-type">
              {head(t('m12cColType'))}
              <tbody>
                {view.byType.map((row) => (
                  <Tr key={row.type} data-type-row={row.type}>
                    <Td style={rrNameCellStyle}>
                      {opener(
                        { name: row.typeAr, query: { type: row.type } },
                        `rr-open-type-${row.type}`,
                      )}
                    </Td>
                    {figureCells(row)}
                  </Tr>
                ))}
              </tbody>
            </Table>
          ),
          'rr-by-type',
        )}
      </div>

      <SidePanel
        open={opened !== null}
        heading={
          opened === null
            ? t('m12cCountedHeading')
            : t('m12cCountedFor', { الاسم: opened.name })
        }
        closeLabel={t('commonClose')}
        onClose={() => setOpened(null)}
        testId="rr-records-panel"
        error={recordsError}
      >
        {opened === null || recordsError ? null : records === null ? (
          <SkeletonList rows={4} label={t('commonLoading')} />
        ) : (
          <div style={brPanelStackStyle}>
            <dl style={rrFiguresStyle} data-testid="rr-records-totals">
              <FigureBox
                term={t('m12cColContracts')}
                testId="rr-records-contracts"
              >
                {count(records.totals.contracts)}
              </FigureBox>
              <FigureBox term={t('m12cColPremium')} testId="rr-records-premium">
                {money(records.totals.premium)}
              </FigureBox>
              <FigureBox
                term={t('m12cColCommission')}
                testId="rr-records-commission"
              >
                {money(records.totals.commissionEarned)}
              </FigureBox>
            </dl>
            {records.records.length === 0 ? (
              <EmptyState
                title={t('m12cCountedNone')}
                data-testid="rr-records-empty"
              />
            ) : (
              <ul style={cfListStyle} data-testid="rr-records-list">
                {records.records.map((r, index) => (
                  <li
                    key={`${r.policyId}-${String(index)}`}
                    style={cfCardStyle}
                    data-record={r.policyId}
                  >
                    <p style={cfLineStyle}>
                      <Link href={`/policies/${r.policyId}`}>
                        {r.policyNumber ? (
                          <Ltr>{r.policyNumber}</Ltr>
                        ) : (
                          t('m12cPolicyNoNumber')
                        )}
                      </Link>
                      {' — '}
                      <bdi>{r.customerName}</bdi>
                    </p>
                    <p style={cfQuietStyle}>
                      {formatDate(r.day, language)}
                      {' · '}
                      {t('m12cColPremium')}:{' '}
                      {r.premium === null
                        ? t('m12cNoPremium')
                        : money(r.premium)}
                      {' · '}
                      {t('m12cColCommission')}: {money(r.commissionEarned)}
                    </p>
                    {r.countedAsContract ? null : (
                      <p style={cfQuietStyle} data-not-a-contract="">
                        {t('m12cNotCountedAsContract')}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </SidePanel>
    </div>
  );
}
