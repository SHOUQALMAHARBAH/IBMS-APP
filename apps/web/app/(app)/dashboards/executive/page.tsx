'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../../lib/auth/auth-context';
import {
  getExecutiveDashboard,
  type ExecutiveDashboardSummary,
} from '../../../../lib/management-reporting/executive-dashboard-api';
import { ApiError } from '../../../../lib/auth/api-client';
import {
  BarList,
  Button,
  Card,
  DateEcho,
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
import { useLanguage } from '../../../../lib/i18n/language-context';
import { formatMoney, formatNumber } from '../../../../lib/i18n/format';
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
 * ⛔ AND NOTHING NEW IS SHOWN. `summary.sales.leads.convertedToProspectCount` is already on the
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
        err instanceof ApiError && err.status === 403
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
                  <TextInput
                    {...props}
                    type="date"
                    value={asOf}
                    onChange={(e) => setAsOf(e.target.value)}
                    data-exec-as-of=""
                  />
                )}
              </Field>
              <DateEcho value={asOf} />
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

      {summary && h ? (
        <>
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

          {/* ── claims beside compliance ─────────────────────────────────────────────────── */}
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
        </>
      ) : loadError ? null : (
        <SkeletonList rows={4} label={t('dashLoading')} />
      )}
      </DashboardPage>
    </main>
  );
}
