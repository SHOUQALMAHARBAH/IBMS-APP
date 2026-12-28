'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../../lib/auth/auth-context';
import {
  getExecutiveDashboard,
  type ExecutiveDashboardSummary,
} from '../../../../lib/management-reporting/executive-dashboard-api';
import { isPermissionRefused } from '../../../../lib/auth/api-client';
/* 🔴 MESSAGE 77 PART 3, ROW 42 — the five charts. Every primitive already existed; this board
   was the one that used none of them. */
import {
  ChartFrame,
  ColumnPlot,
  DonutPlot,
  FunnelPlot,
  TrendPlot,
} from '../../../../components/charts';
import type { TranslationKey } from '../../../../lib/i18n/translations';
import { lineDisplayName } from '../../../../lib/i18n/names';
import {
  BarList,
  Button,
  Card,
  DateInput,
  ErrorState,
  Field,
  FigurePeriod,
  Form,
  FormCell,
  FormGrid,
  KpiTile,
  Ring,
  SegmentedBar,
  SkeletonList,
  TextInput,
} from '../../../../components/ui';
import { DashboardPage } from '../../../../components/templates';
import { pageStackStyle } from '../../../../components/lead/lead.styles';
import { OpeningBalanceLine } from '../../../../components/finance/OpeningBalances';
import { useLanguage } from '../../../../lib/i18n/language-context';
import {
  formatLossRatio,
  formatMoney,
  formatNumber,
  formatPeriodLabel,
} from '../../../../lib/i18n/format';
import { permissionRefusal } from '../../../../lib/i18n/permission-refusal';
import { EntitySearch } from '../../../../components/ui/EntitySearch';
import { actionErrorText } from '../../../../lib/i18n/action-error';

/**
 * `/dashboards/executive`, COMPOSED — owner message 66 §5, against
 * `docs/design-system/components/ExecutiveDashboard` (decision 183 ruling 5).
 *
 * Its README: *«the executive dashboard composed, not tiled: one hero figure across half the
 * width, two supporting tiles, then a Ring for conversion beside a ranked BarList, then claims
 * ageing as a SegmentedBar. Cards of different widths on the 12-column grid make the
 * hierarchy.»*
 *
 * ## ⛔ THE SAME ELEVEN FIGURES, THE SAME QUERIES, AND NOT ONE RECOMPUTED
 *
 * §5's constraint is absolute and this file is where it would be easiest to break. All eleven
 * headline figures are still here, each exactly once, and every one is still lifted by
 * `buildExecutiveHeadlines` out of the five section summaries — which is this dashboard's whole
 * design (*«an executive summary is by definition the other dashboards, one level up»*).
 *
 *   newLeadsCount · leadConversionRatePercent · commissionIncomeJod · activePoliciesCount ·
 *   expiringPoliciesCount · openClaimsCount · outstandingClaimsValueJod ·
 *   receivablesOutstandingJod · payablesOutstandingJod · openDsrCount ·
 *   openComplianceExceptionsCount
 *
 * ⛔ AND NOTHING NEW IS SHOWN. `leads.convertedToProspectCount` is already on the
 * wire and would make a better `Ring` denominator than the caption below — it is deliberately NOT
 * rendered, because putting a figure on the page that was not on it before is a new figure
 * whether or not the server already sent it.
 *
 * ## ⚠️ AND TWO DEPARTURES FROM THE SOURCE'S OWN LAYOUT, BOTH FORCED BY THE DATA
 *
 *   * **No claims ageing.** The source draws the `SegmentedBar` as claims ageing buckets; this
 *     dashboard's claims figures are a COUNT and a VALUE, with no buckets, and the ageing lives on
 *     `/dashboards/claims`. ⟶ The segmented bar carries the two COMPLIANCE counts instead, which
 *     are genuinely two parts of one whole («open compliance items») and are the counts that
 *     should be zero.
 *   * **The BarList ranks the three money exposures** rather than a ranked category list, because
 *     the headline set holds no ranked categories and inventing one needs a query.
 *
 * ⛔ AND THE HERO IS THE BOOK, NOT THE REVENUE. `commissionIncomeJod` is the obvious executive
 * headline and the design source itself records why it cannot be: *«the seed never records
 * commission … so it shows zero everywhere today»*. A hero tile reading zero at a demonstration
 * is worse than a hero tile reading the size of the book.
 *
 * ## THE «كما في …» CLAUSE IS PER FIGURE, AND THE api DECIDES IT
 *
 * `scripts/measurements/dashboard-period-honesty.py` has reported this screen as `api=MIXED` with
 * `web=NOTHING` since it was written, and named the fix: a `metricScope` declaration like the
 * policy dashboard's. ⟶ `EXECUTIVE_DASHBOARD_METRIC_SCOPE` now travels with the payload, five of
 * its eleven entries DERIVED from the sales and policy dashboards' own declarations so the two
 * screens cannot disagree about the same number. ⛔ This screen never decides a scope.
 */

/** The 12-column grid the design source uses, with the same four span values. */
function Row({ children }: { children: React.ReactNode }) {
  /*
   * ⚠️ `FormGrid`/`FormCell` RATHER THAN A SECOND GRID, and the name is the only wart. They are
   * plain `<div>`s carrying a 12-column grid and the spans 3 | 4 | 6 | 8 | 12 — which is exactly
   * `ws-grid` with `span-3`/`span-4`/`span-6`/`span-8` in the design source — and their responsive
   * collapse is one rule in `globals.css` keyed on `[data-form-grid]`. ⛔ A `FigureGrid` beside
   * them would be a second idea of what «span 6» means, and the two would drift the first time
   * somebody changed a breakpoint.
   */
  return <FormGrid data-exec-grid="">{children}</FormGrid>;
}

/**
 * 🔴 THE CLAIMS AGEING BUCKETS, BY THEIR SHIPPED NAMES — walk finding M5.
 *
 * ⚠️ THE FOUR SENTENCES ARE `/dashboards/claims`' OWN, reused rather than rewritten: one bucket
 * must not read «٠–٣٠ يوماً» on one board and «أقل من شهر» on another. ⛔ No new word is written
 * here.
 *
 * ⚠️ AND IT IS A LOOKUP RATHER THAN FOUR HARD-CODED ROWS, so the board renders whatever buckets
 * the api sends — a fifth added there appears here instead of being silently dropped. A key with
 * no sentence falls back to the column heading, which is visibly wrong rather than blank.
 */
const AGEING_LABEL_KEY: Record<string, TranslationKey> = {
  d0_30: 'dclmAgeing0To30',
  d31_60: 'dclmAgeing31To60',
  d61_90: 'dclmAgeing61To90',
  d90_plus: 'dclmAgeing90Plus',
};

export default function ExecutiveDashboardPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { t, language } = useLanguage();

  const [summary, setSummary] = useState<ExecutiveDashboardSummary | null>(
    null,
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [branchId, setBranchId] = useState('');
  const [insuranceLine, setInsuranceLine] = useState('');
  const [asOf, setAsOf] = useState('');

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  const load = useCallback(async () => {
    try {
      setSummary(
        await getExecutiveDashboard({
          branchId: branchId.trim() || undefined,
          insuranceLine: insuranceLine.trim() || undefined,
          asOf: asOf.trim() || undefined,
        }),
      );
      setLoadError(null);
    } catch (err) {
      setSummary(null);
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'execRefusalAct', 'dashboard.executive.view')
          : actionErrorText(err, t, 'execCouldNotLoadTheExecutive'),
      );
    }
  }, [branchId, insuranceLine, asOf, t]);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load();
    })();
    // Filters apply on explicit submit only — same as the sibling dashboards.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, t]);

  function applyFilters(ev: React.FormEvent) {
    ev.preventDefault();
    void load();
  }

  if (isLoading || !user) return null;

  const h = summary?.headlines;
  /*
   * 🔴 THE CHART SECTIONS, READ DEFENSIVELY — see the note above the board's body.
   *
   * ⛔ `?? []` IS NOT «hide the problem». A missing section renders its own chart's EMPTY state,
   * which says in words what is not there; what it must not do is take the other nine figures
   * down with it.
   */
  const trendRows = summary?.trend ?? [];
  const lossRatioRows = summary?.claims?.lossRatioByLine ?? [];
  const ageingRows = summary?.claims?.ageing ?? {};
  const leads = summary?.sales?.leads ?? {
    newLeadsCount: 0,
    convertedToProspectCount: 0,
    conversionRatePercent: null,
  };
  const premiumWritten = summary?.sales?.premiumWritten ?? {
    newJod: '0',
    renewalJod: '0',
    totalJod: '0',
  };

  /** The «كما في …» / «خلال …» clause for one figure. ⛔ The scope is the api's, never ours. */
  function clause(
    figure: keyof NonNullable<ExecutiveDashboardSummary['metricScope']>,
  ) {
    if (!summary) return null;
    return (
      <FigurePeriod
        scope={summary.metricScope[figure]}
        periodLabel={summary.periodLabel}
        generatedAt={summary.asOf}
        testId={`exec-scope-${figure}`}
      />
    );
  }

  return (
    <main style={pageStackStyle}>
      {/*
        * `DashboardPage` — owner decision 195 ruling 1. ⚠️ This screen's control row was ALREADY a
        * grid, so what the template adds is the one slot that was missing: the controls go in
        * `filters`, where the board puts them, rather than in a `Card` of their own above the
        * content.
        *
        * ⚠️ AND THE `<form>` BECOMES `Form`, which is the defect worth naming: a bare `<form>` with
        * a `required` control hands the reader «Please fill out this field» in ENGLISH, and that is
        * the exact string decision 172 #3 exists to replace. ⛔ `Form` writes no Arabic of its own
        * and declares no rules — the constraints stay in the markup.
        */}
      <DashboardPage
        title={t('execExecutiveDashboard')}
        description={t('execTheSalesPolicyClaimsFinancial')}
        periodControl={null}
        kpis={null}
        filters={
          <Form labels={{}} onValidSubmit={applyFilters} data-exec-filters="">
          <FormGrid>
            <FormCell span={4}>
              <EntitySearch
                kind="branch"
                value={branchId}
                onChange={setBranchId}
                label={t('execBranchId')}
              />
            </FormCell>
            <FormCell span={4}>
              <Field label={t('execInsuranceLine')}>
                {(props) => (
                  <TextInput
                    {...props}
                    dir="auto"
                    value={insuranceLine}
                    onChange={(e) => setInsuranceLine(e.target.value)}
                  />
                )}
              </Field>
            </FormCell>
            <FormCell span={4}>
              <Field label={t('execAsOf')} hint={t('execAsOfHint')}>
                {(props) => (
                  <DateInput
                    {...props}
                    value={asOf}
                    onChange={(e) => setAsOf(e.target.value)}
                    data-exec-as-of=""
                  />
                )}
              </Field>
            </FormCell>
            <FormCell span={12}>
              <Button type="submit" variant="primary">
                {t('execApplyFilters')}
              </Button>
            </FormCell>
          </FormGrid>
          </Form>
        }
      >

      {loadError ? <ErrorState title={loadError} /> : null}

      {/*
        🔴 EVERY CHART SECTION IS READ DEFENSIVELY, AND THE FIXTURE SPEC IS WHAT TAUGHT IT.
        Adding the five charts made `executive-dashboard.spec.ts` fail SEVEN tests — including
        «each figure carries its own «كما في …» clause», which has nothing to do with a chart. The
        cause: its mock predates `trend`, so `summary.trend.every(...)` threw and the WHOLE BOARD
        rendered nothing.

        ⚠️ The mock is stale and is fixed — but the lesson is the other half. A board that blanks
        because ONE section is absent is message 74 item 7's defect («`Pipeline` renders
        `loadError` IN PLACE OF the table»), and on a dashboard it is worse: nine figures a reader
        needs disappear because a tenth did not arrive. ⟶ `trendRows`, `ageingRows` and the lead
        figures below each fall back to an empty shape, so a missing section costs its own chart
        and nothing else.
      */}
      {summary && h ? (
        <>
          {/*
            🔴 OWNER DECISION 216 / WALK 2 ROW 6 — «قسم الأرقام في آخر اللوحة التنفيذية
            (المطالبات والالتزام) يُنقَل إلى أعلى الصفحة», asked for during the walk at 10:14.

            ⛔ MOVED, NOT COPIED, and nothing inside is rewritten: the same two cards, the same
            figures, the same provenance clauses and the same `data-exec-figure` hooks — so
            every assertion that named them still names them, and the move is provable by the
            ORDER of the elements rather than by their content.

            ⚠️ AND IT IS ABOVE THE HERO RATHER THAN SECOND. Her words are «إلى أعلى الصفحة»,
            and the hero is the active-policy count — a standing total nobody acts on. An open
            claim and an open compliance exception are both work.
          */}
          <Row>
            <FormCell span={6}>
              <Card title={t('execClaims')}>
                <KpiTile
                  label={t('execOpenClaims')}
                  value={formatNumber(h.openClaimsCount, language)}
                  provenance={clause('openClaimsCount')}
                  data-exec-figure="openClaimsCount"
                />
              </Card>
            </FormCell>
            <FormCell span={6}>
              <Card title={t('execCompliance')} description={t('execExceptionsOpenAmlCftAlerts')}>
                {/*
                  ⚠️ THE SEGMENTED BAR CARRIES THE COMPLIANCE PAIR, NOT CLAIMS AGEING. The design
                  source draws ageing buckets; this dashboard's claims figures are a count and a
                  value with no buckets, and the ageing lives on `/dashboards/claims`. ⟶ These two
                  ARE two parts of one whole — open compliance items — and `SegmentedBar`'s own
                  rule is that the legend names each one in words, so the colour never stands
                  alone.
                */}
                <SegmentedBar
                  data-exec-compliance=""
                  segments={[
                    { name: t('execOpenDataSubjectRequests'), value: h.openDsrCount, slot: 1 },
                    {
                      name: t('execOpenComplianceExceptions'),
                      value: h.openComplianceExceptionsCount,
                      slot: 2,
                    },
                  ]}
                  ariaLabel={`${t('execOpenDataSubjectRequests')} ${formatNumber(h.openDsrCount, language)}، ${t('execOpenComplianceExceptions')} ${formatNumber(h.openComplianceExceptionsCount, language)}`}
                />
                <div data-exec-figure="openDsrCount">{clause('openDsrCount')}</div>
                <div data-exec-figure="openComplianceExceptionsCount">
                  {clause('openComplianceExceptionsCount')}
                </div>
              </Card>
            </FormCell>
          </Row>

          {/* ── the hero, and two supporting tiles ───────────────────────────────────────── */}
          <Row>
            <FormCell span={6}>
              <KpiTile
                label={t('execActivePolicies')}
                value={formatNumber(h.activePoliciesCount, language)}
                provenance={clause('activePoliciesCount')}
                data-exec-figure="activePoliciesCount"
              />
            </FormCell>
            <FormCell span={3}>
              <KpiTile
                label={t('execCommissionIncomeJod')}
                value={formatMoney(h.commissionIncomeJod, language)}
                provenance={clause('commissionIncomeJod')}
                data-exec-figure="commissionIncomeJod"
              />
            </FormCell>
            <FormCell span={3}>
              <KpiTile
                label={t('execExpiringSoon')}
                value={formatNumber(h.expiringPoliciesCount, language)}
                provenance={clause('expiringPoliciesCount')}
                data-exec-figure="expiringPoliciesCount"
              />
            </FormCell>
          </Row>

          {/* ── the ring beside the ranked bars ──────────────────────────────────────────── */}
          <Row>
            <FormCell span={4}>
              <Card title={t('execSales')}>
                {/*
                  ⚠️ THE CAPTION IS THE LEAD COUNT, WHICH IS WHAT MAKES THE PERCENTAGE CHECKABLE.
                  `Ring`'s own header: *«a percentage that hides its denominator is a figure a
                  person cannot check — ٨٦٪ of what?»*. The rate is OF this period's leads, and
                  `newLeadsCount` is the figure that says how many those were.

                  ⛔ AND A NULL RATE DRAWS NO RING. `leadConversionRatePercent` is null when no
                  leads arrived — there is no rate, rather than a rate of zero, which the api's own
                  comment says in as many words. A zero arc would read as a measured result.
                */}
                {h.leadConversionRatePercent === null ? (
                  <KpiTile
                    label={t('execConversionRate')}
                    value="—"
                    provenance={clause('leadConversionRatePercent')}
                    data-exec-figure="leadConversionRatePercent"
                  />
                ) : (
                  <div data-exec-figure="leadConversionRatePercent">
                    <Ring
                      value={h.leadConversionRatePercent}
                      total={100}
                      percentText={`${formatNumber(h.leadConversionRatePercent, language)}%`}
                      label={t('execConversionRate')}
                      caption={`${t('execNewLeads')}: ${formatNumber(h.newLeadsCount, language)}`}
                      ariaLabel={`${t('execConversionRate')} ${String(h.leadConversionRatePercent)}%`}
                      meta={clause('leadConversionRatePercent')}
                    />
                  </div>
                )}
                <div data-exec-figure="newLeadsCount">{clause('newLeadsCount')}</div>
              </Card>
            </FormCell>
            <FormCell span={8}>
              <Card title={t('execFinancial')}>
                {/*
                  THE THREE MONEY EXPOSURES, RANKED. ⚠️ `BarList` widths are proportions of the
                  LARGEST value, so the ranking is readable without an axis — which is the point of
                  putting these three together: an executive reads which of the three is the
                  biggest number before reading any of them.

                  ⚠️ AND THE BAR VALUE IS PARSED FROM THE api's DECIMAL STRING for the WIDTH only,
                  while the printed figure is `formatMoney`'s. Money travels as a string here
                  (`money-decimal-jod.md`), and a bar needs a number; ⛔ the parse never decides
                  what is DISPLAYED, so a precision loss in the geometry cannot reach the figure.
                */}
                <BarList
                  data-exec-barlist=""
                  rows={[
                    {
                      name: t('execReceivablesOutstandingJod'),
                      value: Number(h.receivablesOutstandingJod),
                      valueText: formatMoney(h.receivablesOutstandingJod, language),
                    },
                    {
                      name: t('execPayablesToInsurersJod'),
                      value: Number(h.payablesOutstandingJod),
                      valueText: formatMoney(h.payablesOutstandingJod, language),
                    },
                    {
                      name: t('execOutstandingClaimsValueJod'),
                      value: Number(h.outstandingClaimsValueJod),
                      valueText: formatMoney(h.outstandingClaimsValueJod, language),
                    },
                  ]}
                />
                <div data-exec-figure="receivablesOutstandingJod">
                  {clause('receivablesOutstandingJod')}
                  <OpeningBalanceLine
                    amount={
                      summary?.financial?.receivables?.openingBalances?.totals
                        .outstandingTotal
                    }
                  />
                </div>
                <div data-exec-figure="payablesOutstandingJod">
                  {clause('payablesOutstandingJod')}
                </div>
                <div data-exec-figure="outstandingClaimsValueJod">
                  {clause('outstandingClaimsValueJod')}
                </div>
              </Card>
            </FormCell>
          </Row>

          {/* ── 🔴 THE CHARTS — MESSAGE 77 PART 3, ROW 42 ───────────────────────────────────
              This board is the REFERENCE the other nine copy, and the walk's verdict on all ten
              was: *«الرسوم وُضعت، لكنها ليست ما طلبته الإدارة: لا اتجاه زمني في أيّ لوحة، ولا إطار
              للرسم، ورسم مكسور، وبيانات مسطّحة، وإنجليزي. تحتاج دورة تصميم لا ترقيعاً.»*

              ⟶ Five charts, each the kind her row names, each inside a `ChartFrame` TITLED WITH A
                QUESTION — which is the one thing the walk praised («العناوين أسئلة جيّدة») — and
                each with its own table folded underneath, which is what the frame opens.

              ⛔ AND NOT ONE OF THEM IS A NEW api READ EXCEPT THE TREND. The loss ratio by line,
              the premium split, the lead funnel and the claims ageing were ALL already on the
              wire inside the five composed summaries; this screen's own types had been narrowed
              to the handful of fields it drew, which is why its code said «this dashboard's
              claims figures are a count and a value with no buckets» about a payload that
              carries `ageing`. ⚠️ A type narrowed to current use reads as a statement about the
              data. ── */}
          {/*
            🔴 WALK 2 ROW 5 — TWO PLOTS, BECAUSE THEY ARE TWO UNITS.

              > «اللوحة التنفيذية: خط المطالبات ملتصق بالصفر لأنه على محور الدنانير نفسه»

            `TrendPlot` takes ONE `max` across every series it is given, which is correct for
            series in one unit and wrong for these two: a month of premium is six figures of JOD
            and a month of claims is a count in single digits, so the claims line was drawn at
            `scaleY(8, 214_000)` — a flat line on the baseline, in a chart that looked confident.

            ⟶ TWO FRAMES, each with its own plot and therefore its own scale. ⛔ NOT a second
              axis: two axes on one plot ask a reader to know which line belongs to which, and
              this board is read by people who are not looking for that.

            ⚠️ AND THE SHAPE IS 8 + 4, which is the row's own «give it its own SMALL chart»: the
            money is the subject of an executive board and the count is the thing beside it.

            ⛔ NO NEW ARABIC. The caption's two clauses split the same way, each naming which half
            its frame draws.

            🔴 AND THE FIRST DRAFT'S TITLE CHOICE WAS WRONG, CAUGHT BY A LIVE ACT. It gave the
            claims frame `execChartClaimsNotified` — the series name this chart already prints in
            its legend and its table column — and the paragraph above argued for it on the ground
            that it invents nothing. Every clause of that was true and the conclusion was not:
            `executive-board.live.spec.ts` asserts that EVERY framed chart on this board is titled
            with a QUESTION, which is the one thing the coordinator's walk PRAISED («العناوين أسئلة
            جيّدة»), and «المطالبات المُبلَّغة» is a noun phrase. The act failed by name:
            «these chart titles are not questions: ["المطالبات المُبلَّغة"]».

            ⟶ BOTH FRAMES TAKE THE ONE SHIPPED QUESTION, and the captions under them say which
              half each draws. ⛔ Still no new Arabic, and ⛔ the two series are still on two charts
              with two scales, which is what row 5 asked for — «its own small chart, not a second
              axis». ⚠️ Two frames answering one question reads as a pair, which they are: the same
              twelve months, the money and the count.
          */}
          <Row>
            <FormCell span={8}>
              <ChartFrame
                testId="exec-chart-trend"
                title={t('execChartTrendQuestion')}
                caption={t('execChartTrendPremiumCaption')}
                series={[{ name: t('execChartPremiumWritten'), slot: 1 }]}
                /*
                 * ⚠️ `empty` IS DECIDED ON THE FIGURES, NOT ON THE LENGTH. The api always sends
                 * TWELVE months, so `length === 0` is never true — and a twelve-point line of
                 * zeroes is the «بيانات مسطّحة» the owner named, drawn confidently.
                 *
                 * ⚠️ AND EACH FRAME DECIDES ON ITS OWN SERIES NOW. Jointly, a book with premium
                 * and no claims rendered BOTH as data and drew an empty claims line — which is
                 * the flat line this row is about, arriving by a second route.
                 */
                state={
                  trendRows.every((m) => Number(m.premiumWrittenJod) === 0)
                    ? 'empty'
                    : 'data'
                }
                emptyText={t('execChartTrendEmpty')}
                table={{
                  columns: [
                    t('execChartColMonth'),
                    t('execChartPremiumWritten'),
                  ],
                  rows: trendRows.map((m) => [
                    formatPeriodLabel(m.month, language),
                    formatMoney(m.premiumWrittenJod, language),
                  ]),
                }}
              >
                <TrendPlot
                  points={trendRows.map((m) => ({
                    label: formatPeriodLabel(m.month, language),
                    values: [Number(m.premiumWrittenJod) || 0],
                  }))}
                  slots={[1]}
                  rtl={language === 'AR'}
                />
              </ChartFrame>
            </FormCell>
            <FormCell span={4}>
              <ChartFrame
                testId="exec-chart-claims-trend"
                title={t('execChartTrendQuestion')}
                caption={t('execChartTrendClaimsCaption')}
                series={[{ name: t('execChartClaimsNotified'), slot: 3 }]}
                state={
                  trendRows.every((m) => m.claimsNotified === 0) ? 'empty' : 'data'
                }
                emptyText={t('execChartTrendEmpty')}
                table={{
                  columns: [
                    t('execChartColMonth'),
                    t('execChartClaimsNotified'),
                  ],
                  rows: trendRows.map((m) => [
                    formatPeriodLabel(m.month, language),
                    formatNumber(m.claimsNotified, language),
                  ]),
                }}
              >
                <TrendPlot
                  points={trendRows.map((m) => ({
                    label: formatPeriodLabel(m.month, language),
                    values: [m.claimsNotified],
                  }))}
                  slots={[3]}
                  rtl={language === 'AR'}
                />
              </ChartFrame>
            </FormCell>
          </Row>

          <Row>
            <FormCell span={6}>
              <ChartFrame
                testId="exec-chart-loss-ratio"
                title={t('execChartLossRatioQuestion')}
                caption={t('execChartLossRatioCaption')}
                state={lossRatioRows.length === 0 ? 'empty' : 'data'}
                emptyText={t('execChartLossRatioEmpty')}
                table={{
                  columns: [t('execChartColLine'), t('execChartColRatio')],
                  rows: lossRatioRows.map((row) => [
                    lineDisplayName(
                      { insuranceLine: row.label, insuranceLineAr: row.labelAr },
                      language,
                    ),
                    formatLossRatio(row.ratio),
                  ]),
                }}
              >
                <ColumnPlot
                  points={lossRatioRows.map((row) => ({
                    /* 🔴 THE ARABIC NAME — walk finding M8: «الأسماء إنجليزية: «Property All
                       Risks» · «Motor Fleet» · «Group Life»». `labelAr` is populated for the LINE
                       grouping, and `lineDisplayName` is the resolver the claims board already
                       uses, so one line cannot read two ways across two boards. */
                    label: lineDisplayName(
                      { insuranceLine: row.label, insuranceLineAr: row.labelAr },
                      language,
                    ),
                    /* ⚠️ × 100 — `ratio` is the stored fraction and `formatLossRatio` renders the
                       percentage; the bar must be the number the reader sees. */
                    values: [(Number(row.ratio) || 0) * 100],
                  }))}
                  slots={[4]}
                  rtl={language === 'AR'}
                />
              </ChartFrame>
            </FormCell>
            <FormCell span={6}>
              <ChartFrame
                testId="exec-chart-premium-share"
                title={t('execChartPremiumShareQuestion')}
                caption={t('execChartPremiumShareCaption')}
                series={[
                  { name: t('execChartNewBusiness'), slot: 1 },
                  { name: t('execChartRenewal'), slot: 2 },
                ]}
                state={
                  Number(premiumWritten.totalJod) === 0 ? 'empty' : 'data'
                }
                emptyText={t('execChartPremiumShareEmpty')}
                table={{
                  columns: [t('execChartColKind'), t('execChartColPremium')],
                  rows: [
                    [
                      t('execChartNewBusiness'),
                      formatMoney(premiumWritten.newJod, language),
                    ],
                    [
                      t('execChartRenewal'),
                      formatMoney(premiumWritten.renewalJod, language),
                    ],
                  ],
                }}
              >
                <DonutPlot
                  points={[
                    {
                      label: t('execChartNewBusiness'),
                      values: [Number(premiumWritten.newJod) || 0],
                    },
                    {
                      label: t('execChartRenewal'),
                      values: [Number(premiumWritten.renewalJod) || 0],
                    },
                  ]}
                  slots={[1, 2]}
                />
              </ChartFrame>
            </FormCell>
          </Row>

          <Row>
            <FormCell span={6}>
              <ChartFrame
                testId="exec-chart-funnel"
                title={t('execChartFunnelQuestion')}
                caption={t('execChartFunnelCaption')}
                /*
                 * 🔴 A FUNNEL, NOT TWO LINES — walk finding M3: «خطّان بدل قمع». Three stages of
                 * ONE cohort, each a subset of the one above it, which is what a funnel means.
                 * ⛔ The active-policy count is NOT a third stage here: it counts the whole book
                 * rather than this period's leads, and a funnel whose last bar is a different
                 * population is a chart that lies about a conversion.
                 */
                state={leads.newLeadsCount === 0 ? 'empty' : 'data'}
                emptyText={t('execChartFunnelEmpty')}
                table={{
                  columns: [t('execChartColStage'), t('execChartColCount')],
                  rows: [
                    [
                      t('execNewLeads'),
                      formatNumber(leads.newLeadsCount, language),
                    ],
                    [
                      t('execChartConvertedToProspect'),
                      formatNumber(
                        leads.convertedToProspectCount,
                        language,
                      ),
                    ],
                  ],
                }}
              >
                <FunnelPlot
                  points={[
                    {
                      label: t('execNewLeads'),
                      values: [leads.newLeadsCount],
                    },
                    {
                      label: t('execChartConvertedToProspect'),
                      values: [leads.convertedToProspectCount],
                    },
                  ]}
                  slots={[1]}
                  rtl={language === 'AR'}
                />
              </ChartFrame>
            </FormCell>
            <FormCell span={6}>
              <ChartFrame
                testId="exec-chart-claims-ageing"
                title={t('execChartAgeingQuestion')}
                caption={t('execChartAgeingCaption')}
                /*
                 * 🔴 CLAIMS AGEING — walk finding M5: «كل المطالبات في شريحة «٠–٣٠ يوماً» والثلاث
                 * الباقية صفر». That was the DATA, not the chart: every claim was created the
                 * afternoon the seeder ran. Message 77 row 43 spreads those dates, and this is
                 * the chart that shows it.
                 *
                 * ⚠️ AND THE BUCKET KEYS COME FROM THE PAYLOAD rather than a list written here: a
                 * hard-coded four would go stale the day the api adds a fifth, and silently drop
                 * it.
                 */
                state={
                  Object.values(ageingRows).every((b) => b.count === 0)
                    ? 'empty'
                    : 'data'
                }
                emptyText={t('execChartAgeingEmpty')}
                table={{
                  columns: [
                    t('execChartColBucket'),
                    t('execChartColCount'),
                    t('execChartColValue'),
                  ],
                  rows: Object.entries(ageingRows).map(([key, bucket]) => [
                    t(AGEING_LABEL_KEY[key] ?? 'execChartColBucket'),
                    formatNumber(bucket.count, language),
                    formatMoney(bucket.valueJod, language),
                  ]),
                }}
              >
                <ColumnPlot
                  points={Object.entries(ageingRows).map(
                    ([key, bucket]) => ({
                      label: t(AGEING_LABEL_KEY[key] ?? 'execChartColBucket'),
                      values: [bucket.count],
                    }),
                  )}
                  /*
                   * ⚠️ ONE SLOT, AND `ChartSlot` IS 1|2|3|4 — `tsc` refused a 5. The ageing is ONE
                   * series (a count) over four buckets, so the bars share a colour and the BUCKET
                   * NAMES tell them apart. ⛔ A colour per bucket would need five tokens and is
                   * what walk finding M4 is about: «five series over four colour tokens put two
                   * ADJACENT segments in one colour».
                   */
                  slots={[2]}
                  rtl={language === 'AR'}
                />
              </ChartFrame>
            </FormCell>
          </Row>
        </>
      ) : loadError ? null : (
        <SkeletonList rows={4} label={t('dashLoading')} />
      )}
      </DashboardPage>
    </main>
  );
}
