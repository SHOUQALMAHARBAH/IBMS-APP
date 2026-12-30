'use client';

import { type CSSProperties, useCallback, useEffect, useState } from 'react';
import { FigurePeriod } from '../../../../components/ui';
import { ReportProvenance } from '../../../../components/ui/ReportProvenance';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../../lib/auth/auth-context';
import {
  getSalesDashboard,
  type SalesDashboardSummary,
} from '../../../../lib/management-reporting/sales-dashboard-api';
import { isPermissionRefused } from '../../../../lib/auth/api-client';
import {
  Button,
  DateInput,
  ErrorState,
  Field,
  FilterBar,
  Form,
  SkeletonList,
  TextInput,
} from '../../../../components/ui';
import { DashboardPage } from '../../../../components/templates';
import {
  ChartFrame,
  ColumnPlot,
  DonutPlot,
  FunnelPlot,
} from '../../../../components/charts';
import { pageStackStyle } from '../../../../components/lead/lead.styles';
import { useLanguage } from '../../../../lib/i18n/language-context';
import {
  formatMoney,
  formatNumber,
  periodEndInclusive,
} from '../../../../lib/i18n/format';
import { permissionRefusal } from '../../../../lib/i18n/permission-refusal';
import { EntitySearch } from '../../../../components/ui/EntitySearch';
import { actionErrorText } from '../../../../lib/i18n/action-error';

const sectionStyle: CSSProperties = { margin: '1.75rem 0' };
const statStyle: CSSProperties = { fontSize: '1.4rem', fontWeight: 600 };

/**
 * The rate with no denominator — item 5 batch 1, the owner's ruling. A cohort with nothing in it has NO
 * conversion rate, and 0% would be a claim about performance where none was measured. The same em dash the
 * employee-performance and sales-performance screens already used, so one concept now has one rendering.
 */
const EM_DASH = '—';

export default function SalesDashboardPage() {
  const { t, language } = useLanguage();
  const router = useRouter();
  const { user, isLoading } = useAuth();

  const [summary, setSummary] = useState<SalesDashboardSummary | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [branchId, setBranchId] = useState('');
  const [leadOwnerBranchId, setLeadOwnerBranchId] = useState('');
  const [insuranceLine, setInsuranceLine] = useState('');
  const [insurerId, setInsurerId] = useState('');
  const [periodLabel, setPeriodLabel] = useState('');
  const [periodStart, setPeriodStart] = useState('');
  const [periodEnd, setPeriodEnd] = useState('');

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  const load = useCallback(async () => {
    try {
      setSummary(
        await getSalesDashboard({
          branchId: branchId.trim() || undefined,
          leadOwnerBranchId: leadOwnerBranchId.trim() || undefined,
          insuranceLine: insuranceLine.trim() || undefined,
          insurerId: insurerId.trim() || undefined,
          periodLabel: periodLabel.trim() || undefined,
          periodStart: periodStart.trim() || undefined,
          periodEnd: periodEnd.trim() || undefined,
        }),
      );
      setLoadError(null);
    } catch (err) {
      setSummary(null);
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'dsalRefusalAct', 'dashboard.sales.view')
          : actionErrorText(err, t, 'dsalLoadError'),
      );
    }
  }, [
    branchId,
    leadOwnerBranchId,
    insuranceLine,
    insurerId,
    periodLabel,
    periodStart,
    periodEnd,
    t,
  ]);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load();
    })();
    // Filters apply on explicit "Apply filters" submit only — see below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, t]);

  function applyFilters(ev: React.FormEvent) {
    ev.preventDefault();
    void load();
  }

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      {/*
        * `DashboardPage` — owner decision 195 ruling 1, and `FilterBar` is where the real defect
        * was: her note «بدها تمشي ع قريد واحد و مستوى واحد».
        *
        * ⚠️ THE CONTROL ROW WAS A WRAPPING FLEX, AND EVERY CONTROL IN IT DECLARED ITS OWN COLUMN
        * STACK. So each sized itself: a two-line label made its neighbour ride high, and wrapping
        * broke the row into ragged lines. That is the defect `FilterBar`'s own header says a flex
        * row CANNOT fix — it is a grid with `align-items: end` — and it is the same repair
        * `/dashboards/policy` took in this message's earlier pass.
        *
        * ⚠️ AND THE `<form>` BECOMES `Form`: it carried `required` controls, so an empty submit
        * raised the browser's own «Please fill out this field» in English, which decision 172 #3
        * exists to replace. ⛔ And each control's `aria-label` is GONE, because `Field` now owns
        * the accessible name and an `aria-label` REPLACES it rather than adding to it — two names
        * for one control, free to disagree.
        */}
      <DashboardPage
        title={t('dsalHeading')}
        description={t('dsalIntro')}
        periodControl={null}
        kpis={null}
        filters={
          <Form labels={{}} onValidSubmit={applyFilters}>
            <FilterBar
              actions={
                <Button type="submit" variant="primary">
                  {t('dashApplyFilters')}
                </Button>
              }
            >
        <EntitySearch
          kind="branch"
          value={branchId}
          onChange={setBranchId}
          label={t('dashBranchPlacingOfficerLabel')}
        />
        {/*
          TWO FILTERS, BY THE OWNER'S DECISION OF 2026-11-04, because one was answering two
          questions. `branchId` scopes the premium and commission figures by
          `Policy.placedByUserId`; this one scopes the two lead counts by `Lead.ownerUserId`. A
          manager filtering by one branch was shown two different sets of people under a single
          label reading "show one branch only", with nothing on the screen to tell them apart.

          THIS MEANING IS THE FOURTH, and it was found only when the measurement read the Prisma
          MODEL instead of the field name: `ownerUserId` is `Customer`'s on
          `/dashboards/compliance` and `Lead`'s here. It shipped one round LATER than the other
          three, with this control deliberately wearing the old generic label in between --
          pointing it at the customer-file-owner word would have put CUSTOMER over a count of
          LEADS, which is a false label where a generic one is merely unfinished.

          «فرع مالك ملفِّ العميل المحتمل أو المرتقب» is the owner's, and she approved the
          INFLECTION explicitly: singularising «العملاء المحتملون» / «العملاء المرتقبون» is
          MORPHOLOGY, not derivation, and morphology is the one operation that may never be
          performed on her behalf. Her label names PROSPECTS as well as leads, which is also what
          exposed a site the measurement had missed -- `Prospect` carries `salesOwnerUserId`, a
          field name no pattern anchored on `ownerUserId` could see.
        */}
        <EntitySearch
          kind="branch"
          value={leadOwnerBranchId}
          onChange={setLeadOwnerBranchId}
          label={t('dashBranchLeadFileOwnerLabel')}
        />
        <Field label={t('dashInsuranceLineLabel')}>
          {(fieldProps) => (
            <TextInput
              {...fieldProps}
              dir="auto"
              value={insuranceLine}
              onChange={(e) => setInsuranceLine(e.target.value)}
              />
          )}
        </Field>
        <EntitySearch
          kind="insurer"
          value={insurerId}
          onChange={setInsurerId}
          label={t('dashInsurerIdLabel')}
        />
        <Field label={t('dashPeriodLabel')}>
          {(fieldProps) => (
            <TextInput
              {...fieldProps}
              placeholder={t('dashPeriodLabelPlaceholder')}
              value={periodLabel}
              onChange={(e) => setPeriodLabel(e.target.value)}
              />
          )}
        </Field>
        <Field label={t('dashPeriodStart')}>
          {(fieldProps) => (
            <DateInput
              {...fieldProps}
              value={periodStart}
              onChange={(e) => setPeriodStart(e.target.value)}
              />
          )}
        </Field>
        <Field label={t('dashPeriodEnd')}>
          {(fieldProps) => (
            <DateInput
              {...fieldProps}
              value={periodEnd}
              onChange={(e) => setPeriodEnd(e.target.value)}
              />
          )}
        </Field>
            </FilterBar>
          </Form>
        }
      >

      {loadError ? (
        <ErrorState title={loadError} />
      ) : null}

      {summary ? (
        <>
          <ReportProvenance
            kind="period"
            periodLabel={summary.periodLabel}
            from={summary.periodStart}
            /* THE FINAL WALK §ب-١٠ — `ReportProvenance` renders what it is handed, and the
               api's `periodEnd` is the EXCLUSIVE bound; the inclusive last day is resolved
               here rather than inside the component, which serves thirteen screens and must
               not start assuming every date it is given is a half-open bound. */
            to={periodEndInclusive(summary.periodEnd).toISOString()}
          />

          {/*
            🔴 OWNER DECISION 204 RULING 3 — «اللوحات بدي رسمات و تحليلات وأعمدة بتوضح كلشي لانو
            من اسمهم لوحات مش وثائق بدنا اشي ابداعي».

            ⚠️ A FUNNEL, BECAUSE THAT IS WHAT THE TWO LEAD NUMBERS ARE. Every converted prospect
            was a lead first, so the second bar is a SUBSET of the first — which columns side by
            side do not say and a funnel does. ⛔ And the conversion RATE is not a third bar: a
            percentage and a count on one axis is the dual-scale mistake, so it is the caption.
          */}
          <ChartFrame
            testId="dsal-chart-funnel"
            title={t('dsalChartFunnelQuestion')}
            caption={
              summary.leads.conversionRatePercent === null
                ? t('dsalChartNoRate')
                : `${t('dsalConversionRate')} ${summary.leads.conversionRatePercent}%`
            }
            state={summary.leads.newLeadsCount === 0 ? 'empty' : 'data'}
            emptyText={t('dsalChartNoLeads')}
            series={[
              { name: t('dsalNewLeads'), slot: 1 },
              { name: t('dsalConvertedToProspect'), slot: 2 },
            ]}
            table={{
              columns: [t('dashColKey'), t('dcmpChartCountColumn')],
              rows: [
                [
                  t('dsalNewLeads'),
                  formatNumber(summary.leads.newLeadsCount, language),
                ],
                [
                  t('dsalConvertedToProspect'),
                  formatNumber(summary.leads.convertedToProspectCount, language),
                ],
              ],
            }}
          >
            <FunnelPlot
              points={[
                {
                  label: t('dsalNewLeads'),
                  values: [summary.leads.newLeadsCount],
                },
                {
                  label: t('dsalConvertedToProspect'),
                  values: [summary.leads.convertedToProspectCount],
                },
              ]}
              slots={[1, 2]}
              rtl={language === 'AR'}
            />
          </ChartFrame>

          {/*
            ⚠️ NEW AGAINST RENEWAL AS A SHARE, because the two ARE the whole: a broker's question
            is «how much of this period's book did I have to win», and a share answers it where
            two totals do not. ⛔ `totalJod` is NOT a third slice — it is the whole, and drawing
            it beside its parts would double the book.
          */}
          <ChartFrame
            testId="dsal-chart-premium"
            title={t('dsalChartPremiumQuestion')}
            caption={t('dsalPremiumWritten')}
            state={Number(summary.premiumWritten.totalJod) > 0 ? 'data' : 'empty'}
            emptyText={t('dsalChartNoPremium')}
            series={[
              { name: t('dsalNewBusiness'), slot: 1 },
              { name: t('dsalRenewal'), slot: 3 },
            ]}
            table={{
              columns: [t('dashColKey'), t('dsalPremiumWritten')],
              rows: [
                [
                  t('dsalNewBusiness'),
                  formatMoney(summary.premiumWritten.newJod, language),
                ],
                [
                  t('dsalRenewal'),
                  formatMoney(summary.premiumWritten.renewalJod, language),
                ],
                [
                  t('dsalTotal'),
                  formatMoney(summary.premiumWritten.totalJod, language),
                ],
              ],
            }}
          >
            <DonutPlot
              points={[
                {
                  label: t('dsalNewBusiness'),
                  values: [Number(summary.premiumWritten.newJod) || 0],
                },
                {
                  label: t('dsalRenewal'),
                  values: [Number(summary.premiumWritten.renewalJod) || 0],
                },
              ]}
              slots={[1, 3]}
            />
          </ChartFrame>

          {/*
            ⚠️ CROSS-SELL AND UP-SELL SIDE BY SIDE, both as «offered against taken» — two
            opportunities of the same kind, on one scale, so one chart compares them honestly.
          */}
          <ChartFrame
            testId="dsal-chart-cross-up"
            title={t('dsalChartCrossUpQuestion')}
            state={
              summary.crossSell.totalCount + summary.upSell.totalCount === 0
                ? 'empty'
                : 'data'
            }
            emptyText={t('dsalChartNoCrossUp')}
            series={[
              { name: t('dsalOpportunities'), slot: 1 },
              { name: t('dsalConverted'), slot: 2 },
            ]}
            table={{
              columns: [
                t('dashColKey'),
                t('dsalOpportunities'),
                t('dsalConverted'),
              ],
              rows: [
                [
                  t('dsalCrossSellConversion'),
                  formatNumber(summary.crossSell.totalCount, language),
                  formatNumber(summary.crossSell.convertedCount, language),
                ],
                [
                  t('dsalUpSellConversion'),
                  formatNumber(summary.upSell.totalCount, language),
                  formatNumber(summary.upSell.convertedCount, language),
                ],
              ],
            }}
          >
            <ColumnPlot
              points={[
                {
                  label: t('dsalCrossSellConversion'),
                  values: [
                    summary.crossSell.totalCount,
                    summary.crossSell.convertedCount,
                  ],
                },
                {
                  label: t('dsalUpSellConversion'),
                  values: [
                    summary.upSell.totalCount,
                    summary.upSell.convertedCount,
                  ],
                },
              ]}
              slots={[1, 2]}
              rtl={language === 'AR'}
            />
          </ChartFrame>

          <section style={sectionStyle}>
            <h2>{t('kpiLeads')}</h2>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '2rem' }}>
              <div>
                <div style={statStyle}>{summary.leads.newLeadsCount}</div>
                <div>{t('dsalNewLeads')}</div>
                <FigurePeriod
                  scope={summary.metricScope.leads}
                  periodLabel={summary.periodLabel}
                  generatedAt={summary.generatedAt}
                  testId="dsal-leads-new"
                />
              </div>
              <div>
                <div style={statStyle}>
                  {summary.leads.convertedToProspectCount}
                </div>
                <div>{t('dsalConvertedToProspect')}</div>
                <FigurePeriod
                  scope={summary.metricScope.leads}
                  periodLabel={summary.periodLabel}
                  generatedAt={summary.generatedAt}
                  testId="dsal-leads-converted"
                />
              </div>
              <div>
                <div style={statStyle}>
                  {summary.leads.conversionRatePercent === null
                    ? EM_DASH
                    : `${summary.leads.conversionRatePercent}%`}
                </div>
                <div>{t('dsalConversionRate')}</div>
                <FigurePeriod
                  scope={summary.metricScope.leads}
                  periodLabel={summary.periodLabel}
                  generatedAt={summary.generatedAt}
                  testId="dsal-leads-rate"
                />
              </div>
            </div>
          </section>

          <section style={sectionStyle}>
            <h2>{t('dsalPremiumWritten')}</h2>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '2rem' }}>
              <div>
                <div style={statStyle}>
                  {formatMoney(summary.premiumWritten.newJod, language)}
                </div>
                <div>{t('dsalNewBusiness')}</div>
                <FigurePeriod
                  scope={summary.metricScope.premiumWritten}
                  periodLabel={summary.periodLabel}
                  generatedAt={summary.generatedAt}
                  testId="dsal-premium-new"
                />
              </div>
              <div>
                <div style={statStyle}>
                  {formatMoney(summary.premiumWritten.renewalJod, language)}
                </div>
                <div>{t('dsalRenewal')}</div>
                <FigurePeriod
                  scope={summary.metricScope.premiumWritten}
                  periodLabel={summary.periodLabel}
                  generatedAt={summary.generatedAt}
                  testId="dsal-premium-renewal"
                />
              </div>
              <div>
                <div style={statStyle}>
                  {formatMoney(summary.premiumWritten.totalJod, language)}
                </div>
                <div>{t('dsalTotal')}</div>
                <FigurePeriod
                  scope={summary.metricScope.premiumWritten}
                  periodLabel={summary.periodLabel}
                  generatedAt={summary.generatedAt}
                  testId="dsal-premium-total"
                />
              </div>
            </div>
          </section>

          <section style={sectionStyle}>
            <h2>{t('dsalCommissionIncome')}</h2>
            <div style={statStyle}>
              {formatMoney(summary.commissionIncomeJod, language)}
            </div>
            <FigurePeriod
              scope={summary.metricScope.commissionIncomeJod}
              periodLabel={summary.periodLabel}
              generatedAt={summary.generatedAt}
              testId="dsal-commission"
            />
          </section>

          <section style={sectionStyle}>
            <h2>{t('dsalCrossSellConversion')}</h2>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '2rem' }}>
              <div>
                <div style={statStyle}>{summary.crossSell.totalCount}</div>
                <div>{t('dsalOpportunities')}</div>
                <FigurePeriod
                  scope={summary.metricScope.crossSell}
                  periodLabel={summary.periodLabel}
                  generatedAt={summary.generatedAt}
                  testId="dsal-crosssell-total"
                />
              </div>
              <div>
                <div style={statStyle}>{summary.crossSell.convertedCount}</div>
                <div>{t('dsalConverted')}</div>
                <FigurePeriod
                  scope={summary.metricScope.crossSell}
                  periodLabel={summary.periodLabel}
                  generatedAt={summary.generatedAt}
                  testId="dsal-crosssell-converted"
                />
              </div>
              <div>
                <div style={statStyle}>
                  {summary.crossSell.conversionRatePercent === null
                    ? EM_DASH
                    : `${summary.crossSell.conversionRatePercent}%`}
                </div>
                <div>{t('dsalConversionRate')}</div>
                <FigurePeriod
                  scope={summary.metricScope.crossSell}
                  periodLabel={summary.periodLabel}
                  generatedAt={summary.generatedAt}
                  testId="dsal-crosssell-rate"
                />
              </div>
            </div>
          </section>

          <section style={sectionStyle}>
            <h2>{t('dsalUpSellConversion')}</h2>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '2rem' }}>
              <div>
                <div style={statStyle}>{summary.upSell.totalCount}</div>
                <div>{t('dsalRecommendations')}</div>
                <FigurePeriod
                  scope={summary.metricScope.upSell}
                  periodLabel={summary.periodLabel}
                  generatedAt={summary.generatedAt}
                  testId="dsal-upsell-total"
                />
              </div>
              <div>
                <div style={statStyle}>{summary.upSell.convertedCount}</div>
                <div>{t('dsalConverted')}</div>
                <FigurePeriod
                  scope={summary.metricScope.upSell}
                  periodLabel={summary.periodLabel}
                  generatedAt={summary.generatedAt}
                  testId="dsal-upsell-converted"
                />
              </div>
              <div>
                <div style={statStyle}>
                  {summary.upSell.conversionRatePercent === null
                    ? EM_DASH
                    : `${summary.upSell.conversionRatePercent}%`}
                </div>
                <div>{t('dsalConversionRate')}</div>
                <FigurePeriod
                  scope={summary.metricScope.upSell}
                  periodLabel={summary.periodLabel}
                  generatedAt={summary.generatedAt}
                  testId="dsal-upsell-rate"
                />
              </div>
            </div>
          </section>
        </>
      ) : loadError ? null : (
        <SkeletonList rows={4} label={t('dashLoading')} />
      )}
      </DashboardPage>
    </main>
  );
}
