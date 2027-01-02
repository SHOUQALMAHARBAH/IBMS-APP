'use client';

import { type CSSProperties, useCallback, useEffect, useState } from 'react';
import { CUSTOMER_SEGMENT_LABEL } from '../../../lib/customer/customer-kind';
import { ReportProvenance } from '../../../components/ui/ReportProvenance';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  getProfitabilityAnalysis,
  type ProfitabilityAnalysisSummary,
  type ProfitabilityBreakdownRow,
} from '../../../lib/management-reporting/profitability-analysis-api';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import {
  Card,
  EmptyState,
  ErrorState,
  SkeletonList,
  Table,
  Td,
  Th,
  Tr,
} from '../../../components/ui';
import { DashboardPage } from '../../../components/templates';
import { dashHalfRow } from '../../../components/templates/templates.styles';
import {
  ChartFrame,
  ColumnPlot,
  DonutPlot,
  type ChartTable,
  type PlotPoint,
} from '../../../components/charts';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { formatMoney, formatNumber } from '../../../lib/i18n/format';
import { lineDisplayName } from '../../../lib/i18n/names';
import {
  lookupOptional,
  type Language,
  type TranslationKey,
} from '../../../lib/i18n/translations';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';


/**
 * 🔴 CLOSURE B ITEMS 9 AND 28 (OWNER DECISION 190 RULING 2) — THE SLICE KEY IS A WORD NOW.
 *
 * Both tables rendered `row.key` raw. By LINE that is the stored English name («Motor») at an
 * Arabic reader, which is item 9's «اسم فرع التأمين بالعربي حيث لا يرسله الخادم … ربحية
 * الفروع»; by SEGMENT it is a raw enum token («CORPORATE»), which is item 28.
 *
 * ⟶ TWO DIFFERENT MECHANISMS, because they are two different kinds of fact, and `keyKind` makes
 *   the caller say which. A line name lives in the 32-row catalogue and comes FROM THE SERVER as
 *   `keyAr` (the house rule — `lib/i18n/names.ts` records that the web never looks a line name
 *   up, because `GET /insurance-lines` is gated on five codes that `policy.read` is not among).
 *   A segment is a closed enum with a shipped label map, and the map belongs on the screen.
 *
 * ⛔ ONE mechanism for both would have been wrong in whichever direction it picked: a server
 *   `keyAr` for the segment is a second home for a vocabulary the dictionary already owns, and
 *   an `ENUM_LABEL` lookup for the line would be the web inventing names for catalogue rows.
 */
function BreakdownTable({
  rows,
  keyKind,
}: {
  rows: ProfitabilityBreakdownRow[];
  keyKind: 'line' | 'segment';
}) {
  const { language, t } = useLanguage();
  const keyText = (row: ProfitabilityBreakdownRow): string =>
    keyKind === 'line'
      ? lineDisplayName(
          { insuranceLine: row.key, insuranceLineAr: row.keyAr },
          language,
        )
      : // A MISSING label renders NOTHING (`translate()` returns undefined), which is worse
        // than a raw token — so the stored value is the fallback, never an empty cell.
        (lookupOptional(language, CUSTOMER_SEGMENT_LABEL[
          row.key as keyof typeof CUSTOMER_SEGMENT_LABEL
        ]) ?? row.key);
  if (rows.length === 0) {
    return <EmptyState title={t('praNone')} />;
  }
  return (
    <Card padded={false}>
            <Table>
      <thead>
        <tr>
          <Th>{t('dashColKey')}</Th>
          <Th>{t('praColCommissionIncome')}</Th>
          <Th>{t('praColCostToServe')}</Th>
          <Th>{t('praColNetProfitability')}</Th>
          <Th>{t('dashColPolicies')}</Th>
          <Th>{t('praColClaims')}</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <Tr key={row.key}>
            <Td>
              <bdi>{keyText(row)}</bdi>
            </Td>
            {/* ROW 69 — fixed 2026-11-06 (module 0-c batch 6), and NOT the half the brief named.
                 THE NAMING COMPLAINT IS DISPROVED BY MEASUREMENT: the brief said the repo declares
                 the cost-to-serve substitution and the screen does not. The screen DOES, in its own
                 intro paragraph, in both languages — `praIntro` reads *"Commission income vs.
                 cost-to-serve (claims settlement payouts, the closest existing signal for servicing
                 cost) by line and by client segment"*, and the Arabic carries the identical
                 parenthetical. So no relabelling is owed and none was done; renaming the column to
                 «المطالبات المدفوعة» would also have re-decided a metric whose framing the
                 permission description names.
                 WHAT WAS REAL AT THIS SITE: all three money columns rendered the api's raw
                 `Decimal` strings — `5000.000` with no grouping — on the screen that says whether a
                 book makes money. Same class as row 16, needs no words. */}
            <Td>{formatMoney(row.commissionIncomeJod, language)}</Td>
            <Td>{formatMoney(row.costToServeJod, language)}</Td>
            <Td>{formatMoney(row.netProfitabilityJod, language)}</Td>
            <Td>{row.policyCount}</Td>
            <Td>{row.claimCount}</Td>
          </Tr>
        ))}
      </tbody>
    </Table>
          </Card>
  );
}


type PraKeyKind = 'line' | 'segment';

/** One row's visible key. ⛔ Two kinds of thing, so the caller says which — as it already did. */
function praKeyText(
  row: ProfitabilityBreakdownRow,
  keyKind: PraKeyKind,
  language: Language,
): string {
  return keyKind === 'line'
    ? lineDisplayName(
        { insuranceLine: row.key, insuranceLineAr: row.keyAr },
        language,
      )
    : (lookupOptional(
        language,
        CUSTOMER_SEGMENT_LABEL[
          row.key as keyof typeof CUSTOMER_SEGMENT_LABEL
        ],
      ) ?? row.key);
}

/**
 * COMMISSION AND COST ON ONE CHART, which is legitimate HERE and is not elsewhere.
 *
 * 🔴 The rule is one y-axis, never two — and these two series share a unit (JOD) and a scale, so
 * one axis carries both honestly. ⛔ What may NOT share a chart is a JOD figure and a COUNT,
 * which is why the policy and claim counts stay in the table and are not a third bar.
 */
function praIncomeVsCost(
  rows: readonly ProfitabilityBreakdownRow[],
  keyKind: PraKeyKind,
  language: Language,
): PlotPoint[] {
  return rows.map((row) => ({
    label: praKeyText(row, keyKind, language),
    values: [
      Number(row.commissionIncomeJod) || 0,
      Number(row.costToServeJod) || 0,
    ],
  }));
}

/**
 * NET PROFITABILITY AS A SHARE.
 *
 * ⚠️ NEGATIVE ROWS ARE DROPPED, and the chart says so through its caption rather than drawing
 * them. A donut encodes a share of a whole, and a negative slice has no length — plotting
 * `Math.abs` would show a loss-making line as a CONTRIBUTION, which is the opposite of what it
 * is. ⛔ The table underneath still carries every row with its sign.
 */
function praNetShare(
  rows: readonly ProfitabilityBreakdownRow[],
  keyKind: PraKeyKind,
  language: Language,
): PlotPoint[] {
  return rows
    .map((row) => ({
      label: praKeyText(row, keyKind, language),
      values: [Number(row.netProfitabilityJod) || 0],
    }))
    .filter((p) => (p.values[0] ?? 0) > 0);
}

function praTable(
  rows: readonly ProfitabilityBreakdownRow[],
  keyKind: PraKeyKind,
  t: (key: TranslationKey) => string,
  language: Language,
): ChartTable {
  return {
    columns: [
      t('dashColKey'),
      t('praColCommissionIncome'),
      t('praColCostToServe'),
      t('praColNetProfitability'),
      t('dashColPolicies'),
      t('praColClaims'),
    ],
    rows: rows.map((row) => [
      praKeyText(row, keyKind, language),
      formatMoney(row.commissionIncomeJod, language),
      formatMoney(row.costToServeJod, language),
      formatMoney(row.netProfitabilityJod, language),
      formatNumber(row.policyCount, language),
      formatNumber(row.claimCount, language),
    ]),
  };
}

export default function ProfitabilityAnalysisPage() {
  const { t, language } = useLanguage();
  const router = useRouter();
  const { user, isLoading } = useAuth();

  const [summary, setSummary] = useState<ProfitabilityAnalysisSummary | null>(
    null,
  );
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  const load = useCallback(async () => {
    try {
      setSummary(await getProfitabilityAnalysis());
      setLoadError(null);
    } catch (err) {
      setSummary(null);
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'praRefusalAct', 'profitability-analysis.view')
          : actionErrorText(err, t, 'praLoadError'),
      );
    }
  }, [t]);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load();
    })();
  }, [user, load, t]);

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      <DashboardPage
        title={t('praHeading')}
        description={t('praIntro')}
        /*
         * ⚠️ NO PERIOD AND NO FILTER, AND NO KPI TILE EITHER -- the call its own sibling
         * `/portfolio-analysis` already records: this report is as-of-now with nothing to choose,
         * and every figure in it belongs to one of the two breakdowns rather than standing alone
         * as the screen's answer. A hero tile here would have to be invented from one of them.
         */
        periodControl={null}
        filters={null}
        kpis={null}
        provenance={
          summary ? (
            <ReportProvenance kind="generatedAt" at={summary.generatedAt} />
          ) : null
        }
      >
        {loadError ? <ErrorState title={loadError} /> : null}

        {summary ? (
          /*
           * 🔴 THE TWO BREAKDOWNS SIT SIDE BY SIDE RATHER THAN STACKED. They were two
           * `<section>`s each with its own `<h2>`, one under the other, so reading the second
           * meant scrolling past the first -- and `dashHalfRow` is the approved board's own
           * track pair rather than a grid declared here, which is the same call the sibling made.
           */
          /*
           * 🔴 OWNER DECISION 204 RULING 3 — two tables become three charts, each titled with
           * the question it answers, each keeping its own six-column table underneath.
           *
           * ⚠️ A FRAGMENT, because the two rows are SIBLINGS now where one `<div>` stood before.
           */
          <>
          <div style={dashHalfRow} data-dash-row>
            <ChartFrame
              testId="pra-chart-income-cost"
              title={t('praChartIncomeCostQuestion')}
              caption={t('praByLine')}
              state={summary.byLine.length === 0 ? 'empty' : 'data'}
              emptyText={t('praChartNoRows')}
              series={[
                { name: t('praColCommissionIncome'), slot: 1 },
                { name: t('praColCostToServe'), slot: 4 },
              ]}
              table={praTable(summary.byLine, 'line', t, language)}
            >
              <ColumnPlot
                points={praIncomeVsCost(summary.byLine, 'line', language)}
                slots={[1, 4]}
                rtl={language === 'AR'}
              />
            </ChartFrame>
            <ChartFrame
              testId="pra-chart-net-share"
              title={t('praChartNetShareQuestion')}
              caption={t('praChartNetShareCaption')}
              state={
                praNetShare(summary.byLine, 'line', language).length === 0
                  ? 'empty'
                  : 'data'
              }
              emptyText={t('praChartNoProfitableLine')}
              table={praTable(summary.byLine, 'line', t, language)}
            >
              <DonutPlot
                points={praNetShare(summary.byLine, 'line', language)}
                slots={[1, 2, 3, 4]}
              />
            </ChartFrame>
          </div>
          <div style={dashHalfRow} data-dash-row>
            <ChartFrame
              testId="pra-chart-segment"
              title={t('praChartSegmentQuestion')}
              caption={t('praByClientSegment')}
              state={summary.bySegment.length === 0 ? 'empty' : 'data'}
              emptyText={t('praChartNoRows')}
              series={[
                { name: t('praColCommissionIncome'), slot: 1 },
                { name: t('praColCostToServe'), slot: 4 },
              ]}
              table={praTable(summary.bySegment, 'segment', t, language)}
            >
              <ColumnPlot
                points={praIncomeVsCost(summary.bySegment, 'segment', language)}
                slots={[1, 4]}
                rtl={language === 'AR'}
              />
            </ChartFrame>
          </div>
          </>
        ) : loadError ? null : (
          <SkeletonList rows={4} label={t('dashLoading')} />
        )}
      </DashboardPage>
    </main>
  );
}
