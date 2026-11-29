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
import { ApiError } from '../../../../lib/auth/api-client';
import {
  ErrorState,
  PageHeader,
  SkeletonList,
} from '../../../../components/ui';
import { pageStackStyle } from '../../../../components/lead/lead.styles';
import { useLanguage } from '../../../../lib/i18n/language-context';
import {
  formatMoney,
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
        err instanceof ApiError && err.status === 403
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
      <PageHeader
        title={t('dsalHeading')}
        description={t('dsalIntro')}
      />

      <form
        onSubmit={applyFilters}
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '0.5rem',
          alignItems: 'flex-end',
          margin: '0.75rem 0',
        }}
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
        <label
          style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}
        >
          {t('dashInsuranceLineLabel')}
          <input
            dir="auto"
            value={insuranceLine}
            onChange={(e) => setInsuranceLine(e.target.value)}
          />
        </label>
        <EntitySearch
          kind="insurer"
          value={insurerId}
          onChange={setInsurerId}
          label={t('dashInsurerIdLabel')}
        />
        <label
          style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}
        >
          {t('dashPeriodLabel')}
          <input
            aria-label={t('dashPeriodLabel')}
            placeholder={t('dashPeriodLabelPlaceholder')}
            value={periodLabel}
            onChange={(e) => setPeriodLabel(e.target.value)}
          />
        </label>
        <label
          style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}
        >
          {t('dashPeriodStart')}
          <input
            aria-label={t('dashPeriodStart')}
            placeholder={t('dashDatePlaceholder')}
            value={periodStart}
            onChange={(e) => setPeriodStart(e.target.value)}
          />
        </label>
        <label
          style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}
        >
          {t('dashPeriodEnd')}
          <input
            aria-label={t('dashPeriodEnd')}
            placeholder={t('dashDatePlaceholder')}
            value={periodEnd}
            onChange={(e) => setPeriodEnd(e.target.value)}
          />
        </label>
        <button type="submit">{t('dashApplyFilters')}</button>
      </form>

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

          <section style={sectionStyle}>
            <h2>{t('kpiLeads')}</h2>
            <div style={{ display: 'flex', gap: '2rem' }}>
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
            <div style={{ display: 'flex', gap: '2rem' }}>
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
            <div style={{ display: 'flex', gap: '2rem' }}>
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
            <div style={{ display: 'flex', gap: '2rem' }}>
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
    </main>
  );
}
