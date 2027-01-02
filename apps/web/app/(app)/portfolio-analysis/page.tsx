'use client';

import { useCallback, useEffect, useState } from 'react';
import { CUSTOMER_SEGMENT_LABEL } from '../../../lib/customer/customer-kind';
import { ReportProvenance } from '../../../components/ui/ReportProvenance';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  getPortfolioAnalysis,
  type PortfolioAnalysisSummary,
  type PortfolioBreakdownRow,
} from '../../../lib/management-reporting/portfolio-analysis-api';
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
import {
  ChartFrame,
  ColumnPlot,
  DonutPlot,
  type PlotPoint,
  type ChartTable,
} from '../../../components/charts';
import { dashHalfRow } from '../../../components/templates/templates.styles';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import {
  lookupOptional,
  type Language,
  type TranslationKey,
} from '../../../lib/i18n/translations';
import { formatMoney, formatNumber } from '../../../lib/i18n/format';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';

/*
 * 🔴 «و بتطلع في عمود المفتاح انجليزي» — HER WALK, ON THIS SCREEN, AND IT IS FOUR DIFFERENT FACTS
 * IN ONE COLUMN.
 *
 * All four tables rendered `row.key` raw. Measured against what the api actually puts there:
 *
 *   byLine          the STORED ENGLISH line name («Motor»)   — needs `keyAr` from the server
 *   byClientSegment a raw ENUM token («CORPORATE»)           — the screen maps it  ← FIXED HERE
 *   byInsurer       the insurer's own NAME                   — correct as entered (192/6)
 *   byGeography     a branch NAME, or the api's `'Unassigned'` — a name, plus one English label
 *
 * ⟶ `keyKind` makes the caller SAY which, exactly as `/profitability-analysis` does — that screen
 *   solved the same column for two of these kinds in message 67-B, and its header records why one
 *   mechanism for all of them would be wrong in whichever direction it picked: a server `keyAr`
 *   for an enum is a second home for vocabulary the dictionary owns, and an `ENUM_LABEL` lookup
 *   for a catalogue row would be the web inventing names for rows it may not even read.
 *
 * ⚠️ TWO OF THE FOUR ARE REPORTED AND NOT FIXED HERE, because both need the api:
 *   · `byLine` needs the service to send `keyAr`, which means the policy query carrying the line
 *     relation and `unanimousGroupName` over the group — `profitability-analysis.config.ts` has
 *     the whole pattern and `group-name.util.ts` the rule. ⛔ The web must NOT look a line name
 *     up: `lib/i18n/names.ts` records that `GET /insurance-lines` is gated on five codes that
 *     `policy.read` is not among.
 *   · `byGeography` can be the literal `UNASSIGNED_GEOGRAPHY_LABEL = 'Unassigned'`, which is the
 *     api sending an English WORD as data. The fix is the api sending absence and the web wording
 *     it, not the web matching an English sentinel.
 */
const LINE_SLOTS = [1, 2, 3, 4] as const;
const SEGMENT_SLOTS = [3, 1, 4, 2] as const;

type KeyKind = 'segment' | 'name';
/** The page's own `t`, narrowed to what these helpers use. ⛔ `(key: string)` would
 *  accept a key that does not exist and render the key itself at a reader. */
type Tr8 = (key: TranslationKey) => string;

/**
 * ONE breakdown row's visible key.
 *
 * ⛔ The four partitions put four DIFFERENT kinds of thing in `key` — the header above records
 * all four — so the caller SAYS which, exactly as `/profitability-analysis` does. A single
 * mechanism would be wrong in whichever direction it picked.
 */
function keyText(
  row: PortfolioBreakdownRow,
  keyKind: KeyKind,
  language: Language,
): string {
  return keyKind === 'name'
    ? /*
       * 🔴 WALK FINDING M8, PATTERN ن٦ — «الأسماء إنجليزية: «Property All Risks» · «Motor Fleet»
       * · «Group Life»», and «Sample…» · «Middle…» · «Jordan…» one column over.
       *
       * ⟶ THE ARABIC NAME TRAVELS WITH THE ROW NOW. `byLine` carries it from
       *   `unanimousGroupName` over the group's own rows; `byInsurer` from
       *   `namePairsForInsurerIds`, the resolver that was selecting `legalNameAr` and throwing it
       *   away. ⛔ The web still does not LOOK a line name up — `GET /insurance-lines` is gated on
       *   five codes `policy.read` is not among, which is why the api had to send it.
       *
       * ⚠️ AND `null` FALLS BACK TO `key`, which is exactly what this rendered before: a group
       * whose rows do not agree on one Arabic name has none, and inventing one would put a name
       * on rows it does not describe.
       */
      (language === 'AR' ? (row.keyAr?.trim() || row.key) : row.key)
    : // A MISSING label renders NOTHING (`translate()` returns undefined), which is worse than a
      // raw token — so the stored value is the fallback, never an empty cell.
      (lookupOptional(
        language,
        CUSTOMER_SEGMENT_LABEL[
          row.key as keyof typeof CUSTOMER_SEGMENT_LABEL
        ],
      ) ?? row.key);
}

/**
 * The PREMIUM points.
 *
 * ⚠️ `Number(...)` ON A DECIMAL STRING, and only for the GEOMETRY. The api sends a `Decimal` as
 * text because a JOD figure must not go through a float — `money-decimal-jod` is a standing rule
 * — and this number decides a bar's HEIGHT, never a displayed amount. ⛔ Every figure a reader
 * actually reads comes from `formatMoney` over the original string, in the table below the chart.
 */
function premiumPoints(
  rows: readonly PortfolioBreakdownRow[],
  keyKind: KeyKind,
  _t: Tr8,
  language: Language,
): PlotPoint[] {
  return rows.map((row) => ({
    label: keyText(row, keyKind, language),
    values: [Number(row.totalIssuedPremiumJod) || 0],
  }));
}

/** The policy-COUNT points, for the partition where «how many» is the question. */
function countPoints(
  rows: readonly PortfolioBreakdownRow[],
  keyKind: KeyKind,
  _t: Tr8,
  language: Language,
): PlotPoint[] {
  return rows.map((row) => ({
    label: keyText(row, keyKind, language),
    values: [row.policyCount],
  }));
}

/**
 * The legend for a SHARE chart.
 *
 * ⚠️ Only the first four rows carry a slot, because the palette is four and is never cycled. A
 * fifth slice reuses a hue and the legend would then name two things one colour — which is worse
 * than no legend. ⛔ The table under the chart still carries every row, so nothing is lost.
 */
function seriesFor(
  rows: readonly PortfolioBreakdownRow[],
  /*
   * 🔴 THE KIND, AND ITS ABSENCE WAS A DEFECT FOUND BY READING THE CAPTURE.
   *
   * This hard-coded `'name'`, so the client-segment legend printed the STORED ENUM —
   * «INDIVIDUAL» and «CORPORATE» — at an Arabic reader, four lines from the table that words
   * the identical two values. ⚠️ The table was right and the legend was wrong, which is why
   * nothing failed: both rendered, and only one of them was readable.
   */
  keyKind: KeyKind,
  language: Language,
  /** The plot's own colours, in its order: a legend that counts for itself names another slice. */
  slots: readonly (1 | 2 | 3 | 4)[],
): { name: string; slot: 1 | 2 | 3 | 4 }[] {
  return rows
    .slice(0, 4)
    .map((row, i) => ({
      name: keyText(row, keyKind, language),
      slot: slots[i % slots.length] ?? 1,
    }));
}

/** The exact numbers, which the frame opens under the chart. */
function breakdownTable(
  rows: readonly PortfolioBreakdownRow[],
  keyKind: KeyKind,
  t: Tr8,
  language: Language,
): ChartTable {
  return {
    columns: [t('dashColKey'), t('dashColPolicies'), t('dashTotalIssuedPremium')],
    rows: rows.map((row) => [
      keyText(row, keyKind, language),
      formatNumber(row.policyCount, language),
      formatMoney(row.totalIssuedPremiumJod, language),
    ]),
  };
}

export default function PortfolioAnalysisPage() {
  const { t, language } = useLanguage();
  const router = useRouter();
  const { user, isLoading } = useAuth();

  const [summary, setSummary] = useState<PortfolioAnalysisSummary | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  const load = useCallback(async () => {
    try {
      setSummary(await getPortfolioAnalysis());
      setLoadError(null);
    } catch (err) {
      setSummary(null);
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'paRefusalAct', 'portfolio-analysis.view')
          : actionErrorText(err, t, 'paLoadError'),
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
        title={t('paHeading')}
        description={t('paIntro')}
        /*
         * ⛔ NEITHER CONTROL. `GET /portfolio-analysis` takes no argument at all — measured, its
         * client is `getPortfolioAnalysis()` with an empty signature — so there is nothing to
         * choose and nothing to filter. `DashboardPage` skips the control row entirely rather
         * than drawing it empty, because an empty grid row still costs its gap and that is one of
         * the uneven spaces her walk complains about.
         */
        periodControl={null}
        filters={null}
        /*
         * ⛔ AND NO FIGURE TILES, WHICH IS A MEASUREMENT RATHER THAN A GAP IN THE WORK.
         *
         * `PortfolioAnalysisSummary` carries four breakdowns and a `generatedAt` and NO totals.
         * The obvious move is to sum one breakdown for a headline — and that would be inventing a
         * figure: nothing on the wire says a partition is complete, and `byGeography` is known to
         * carry an `Unassigned` bucket, so «total premium» derived here could disagree with the
         * same total on `/profitability-analysis`, which reads it from the service that owns it.
         * ⟶ The totals are the api's to send. Reported, not computed.
         */
        kpis={null}
        provenance={summary ? <ReportProvenance kind="generatedAt" at={summary.generatedAt} /> : null}
      >
        {loadError ? <ErrorState title={loadError} /> : null}

        {summary ? (
          /*
           * 🔴 «بدي اضل انززززززززل لتحت» — AND ON THIS SCREEN THAT WAS FOUR FULL-WIDTH TABLES
           * STACKED, each in a `<section>` carrying its own `1.75rem` margins.
           *
           * The four breakdowns are PEERS — the same two measures over four different partitions
           * of one book — so they are a 2×2 and not a column. That is half the scrolling, and
           * `dashHalfRow` is the approved board's own track pair rather than a new grid declared
           * here. ⚠️ And each table keeps its own `Card` title, which is what it had as an `<h2>`:
           * the heading is what tells a reader which partition they are looking at, and four
           * tables of identical columns with no headings would be unreadable.
           */
          /*
           * 🔴 OWNER DECISION 204 RULING 3 — «اللوحات بدي رسمات و تحليلات وأعمدة بتوضح كلشي لانو
           * من اسمهم لوحات مش وثائق».
           *
           * The four breakdowns were four TABLES. They are four charts now, each titled with the
           * question it answers rather than with the column it plots, and ⛔ each table is kept
           * under its own chart, collapsed — «والجدول يبقى تحت الرسم لمن يريد الرقم».
           *
           * ⚠️ THE FORM COMES FROM THE DATA, and the two measures are never on one chart: a
           * policy COUNT and a premium in JOD have different scales, so plotting them together
           * would need a second y-axis — the one chart mistake that lets the author choose where
           * the lines cross.
           *
           *   share of one book  -> donut      (by line, by client segment)
           *   comparison across named things -> columns  (by insurer, by geography)
           */
          <>
            <div style={dashHalfRow} data-dash-row>
              <ChartFrame
                testId="pa-chart-line"
                title={t('paChartLineQuestion')}
                caption={t('paByLine')}
                state={summary.byLine.length === 0 ? 'empty' : 'data'}
                emptyText={t('paChartNoPolicies')}
                series={seriesFor(summary.byLine, 'name', language, LINE_SLOTS)}
                table={breakdownTable(summary.byLine, 'name', t, language)}
              >
                <DonutPlot
                  points={premiumPoints(summary.byLine, 'name', t, language)}
                  slots={LINE_SLOTS}
                />
              </ChartFrame>
              <ChartFrame
                testId="pa-chart-insurer"
                title={t('paChartInsurerQuestion')}
                caption={t('paByInsurer')}
                state={summary.byInsurer.length === 0 ? 'empty' : 'data'}
                emptyText={t('paChartNoPolicies')}
                table={breakdownTable(summary.byInsurer, 'name', t, language)}
              >
                <ColumnPlot
                  points={premiumPoints(summary.byInsurer, 'name', t, language)}
                  slots={[2]}
                  rtl={language === 'AR'}
                />
              </ChartFrame>
            </div>
            <div style={dashHalfRow} data-dash-row>
              <ChartFrame
                testId="pa-chart-segment"
                title={t('paChartSegmentQuestion')}
                caption={t('paByClientSegment')}
                state={
                  summary.byClientSegment.length === 0 ? 'empty' : 'data'
                }
                emptyText={t('paChartNoPolicies')}
                series={seriesFor(
                  summary.byClientSegment,
                  'segment',
                  language,
                  SEGMENT_SLOTS,
                )}
                table={breakdownTable(
                  summary.byClientSegment,
                  'segment',
                  t,
                  language,
                )}
              >
                <DonutPlot
                  points={premiumPoints(
                    summary.byClientSegment,
                    'segment',
                    t,
                    language,
                  )}
                  slots={SEGMENT_SLOTS}
                />
              </ChartFrame>
              <ChartFrame
                testId="pa-chart-geography"
                title={t('paChartGeographyQuestion')}
                caption={t('paByGeography')}
                state={summary.byGeography.length === 0 ? 'empty' : 'data'}
                emptyText={t('paChartNoPolicies')}
                table={breakdownTable(summary.byGeography, 'name', t, language)}
              >
                <ColumnPlot
                  points={countPoints(summary.byGeography, 'name', t, language)}
                  slots={[4]}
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
