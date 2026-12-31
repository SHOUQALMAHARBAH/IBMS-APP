'use client';

import { useEffect, useState } from 'react';
import { ReportProvenance } from '../../../components/ui/ReportProvenance';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  getKpiDashboardSummary,
  type KpiDashboardSummary,
} from '../../../lib/management-reporting/kpi-dashboard-api';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import {
  Card,
  EmptyState,
  ErrorState,
  KpiTile,
  SkeletonList,
  Table,
  Td,
  Th,
  Tr,
} from '../../../components/ui';
import { DashboardPage } from '../../../components/templates';
import {
  dashChartRow,
  dashHalfRow,
  dashSupportGrid,
} from '../../../components/templates/templates.styles';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import {
  ClosedUncollectedLine,
  OpeningBalanceLine,
} from '../../../components/finance/OpeningBalances';
import { underTableStyle } from '../../../components/finance/invoice.styles';
import { useLanguage } from '../../../lib/i18n/language-context';
import { formatMoney } from '../../../lib/i18n/format';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { LEAD_STATUS_LABEL_KEY } from '../../../lib/lead/lead-status';
import { OPPORTUNITY_STATUS_LABEL_KEY } from '../../../lib/opportunity/opportunity-status';
import { INVOICE_STATUS_LABEL_KEY } from '../../../lib/finance/invoice-status';
import type { TranslationKey } from '../../../lib/i18n/translations';
import { actionErrorText } from '../../../lib/i18n/action-error';

/*
 * 🔴 `Stat` IS GONE, AND IT IS THE SCREEN HER WALK IS HARSHEST ABOUT: *«شكلها عرة و
 * بيخزي … اغلبها فاضي بس المعلومات ع طرف واحد من الشاشة و مش متسقات يعني فش مسافة
 * موحدة معهم كل وحدة تصميم ومش ع قريد واحد»*. It was a figure box declared HERE, in one file,
 * drawing its own border, radius, padding and two font sizes — so this screen's figures agreed
 * with no other screen's, which is «كل وحدة تصميم» exactly.
 *
 * ⚠️ AND ITS LABEL WAS MUTED WITH `opacity: 0.7`, which is this repository's own recorded
 * contrast-regression class — `--ink-muted` is the token and opacity-as-muting is what broke the
 * a11y gate once before. `KpiTile` uses the token, so the replacement closes a second defect that
 * nothing on this page could have reported: the axe run here is computed-only.
 *
 * ⛔ And `statRow` went with it. A wrapping flex row cannot hold a level — `FilterBar`'s own
 * header records why — and that is the other half of «مش ع قريد واحد».
 */

/**
 * 🔴 OWNER DECISION 153 §M1 — THE STATUS IS A STORED VALUE, AND IT WAS RENDERED RAW.
 *
 * This table printed `{status}` for all SEVEN breakdowns on this screen, so a reader in Arabic
 * met `CONVERTED_TO_PROSPECT`, `RECOMMENDATION_DRAFTED`, `EXCEPTION_RAISED` and four more
 * vocabularies' worth of machine text under Arabic headings.
 *
 * ⟶ Each call site passes the vocabulary ITS keys belong to — seven different ones, and ⛔ not
 *   one shared map, because `leadsByStatus` and `claimsByStatus` are different closed sets that
 *   happen to be rendered by one component.
 *
 * ⛔ A key the map does not carry renders AS STORED (owner decision 49), never blank: an empty
 * cell is decision 148's defect, where a missing label printed nothing and nobody was told.
 */
function StatusTable({
  counts,
  vocabulary,
}: {
  counts: Record<string, number>;
  vocabulary: Record<string, TranslationKey>;
}) {
  const { t } = useLanguage();
  const entries = Object.entries(counts);
  if (entries.length === 0) {
    return <EmptyState title={t('kpiNone')} />;
  }
  return (
    <Card padded={false}>
            <Table>
      <thead>
        <tr>
          <Th>{t('kpiColStatus')}</Th>
          <Th>{t('kpiColCount')}</Th>
        </tr>
      </thead>
      <tbody>
        {entries.map(([status, count]) => (
          <Tr key={status}>
            <Td>{status in vocabulary ? t(vocabulary[status]) : status}</Td>
            <Td>{count}</Td>
          </Tr>
        ))}
      </tbody>
    </Table>
          </Card>
  );
}

export default function KpiDashboardPage() {
  // 🔴 `language` ADDED — three `Stat` tiles printed the API's raw decimal string. ⚠️ The
  // OTHER tiles on this screen are COUNTS (customers, leads, open claims) and are correct
  // unformatted: `formatMoney` would stamp «JOD» on a number of people.
  const { t, language } = useLanguage();
  const router = useRouter();
  const { user, isLoading } = useAuth();

  const [summary, setSummary] = useState<KpiDashboardSummary | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);
  useEffect(() => {
    if (!user) return;
    void (async () => {
      try {
        setSummary(await getKpiDashboardSummary());
        setLoadError(null);
      } catch (err) {
        setSummary(null);
        setLoadError(
          isPermissionRefused(err)
            ? permissionRefusal(t, 'kpiRefusalAct', 'kpi-dashboard.view')
            : actionErrorText(err, t, 'kpiLoadError'),
        );
      }
    })();
  }, [user, t]);

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      <DashboardPage
        title={t('kpiHeading')}
        description={t('kpiIntro')}
        /*
         * ⛔ NEITHER CONTROL, MEASURED: `getKpiDashboardSummary()` takes no argument and the
         * payload carries a `generatedAt` and nothing else about a window, so every figure is
         * as-of-now. `DashboardPage` skips the whole row rather than drawing it empty, which
         * matters here because an empty grid row still costs its gap — one of the uneven spaces
         * she names.
         */
        periodControl={null}
        filters={null}
        kpis={
          /*
           * THE EIGHT FIGURES WERE SCATTERED ACROSS SIX SECTIONS, one or three at a time, each
           * group in its own wrapping flex row. The four that say how big the book is come to
           * the top in the board's own `1.4fr 1fr 1fr 1fr`.
           *
           * ⚠️ THE HERO IS THE PREMIUM AND NOT THE COMMISSION, for the reason the executive
           * dashboard records in its own source: commission reads zero on the seed, and a hero
           * tile reading zero at a demonstration is worse than one reading the size of the book.
           */
          summary ? (
            <>
              <KpiTile
                label={t('kpiTotalIssuedPremium')}
                value={formatMoney(summary.policy.totalIssuedPremiumJod, language)}
                /*
                 * §2 MOTION — the 700ms count-up the design system specifies for the figure a
                 * dashboard opens with. ⚠️ The NUMBER and the CALLER'S formatter, because
                 * `value` is already a formatted string and `KpiTile` must not learn what a
                 * currency is: `formatMoney` stays here, where the language is known.
                 *
                 * ⛔ THE HERO ALONE, which is the design system's own rule rather than economy:
                 * «Lead with ONE hero tile», and four figures counting up at once is the «wall of
                 * equal tiles» its «Don't» list names. The three supporting figures render plain,
                 * which is the stated state for a tile without the pair.
                 */
                countTo={Number(summary.policy.totalIssuedPremiumJod)}
                formatValue={(n) => formatMoney(n.toFixed(3), language)}
                data-kpi-hero=""
              />
              <KpiTile
                label={t('kpiCustomers')}
                value={String(summary.sales.totalCustomers)}
              />
              <KpiTile
                label={t('kpiOutstandingInvoiced')}
                value={formatMoney(summary.finance.outstandingInvoicedJod, language)}
              />
              <KpiTile
                label={t('kpiCommissionThisMonth')}
                value={formatMoney(summary.finance.commissionThisMonthJod, language)}
              />
            </>
          ) : null
        }
        provenance={
          summary ? <ReportProvenance kind="generatedAt" at={summary.generatedAt} /> : null
        }
      >
        {loadError ? <ErrorState title={loadError} /> : null}

        {summary ? (
          <>
            {/*
              THE SEVEN STATUS BREAKDOWNS, IN CARDS OF DIFFERENT WIDTHS — «كل وحدة تصميم ومش
              ع قريد واحد» is answered by them all being on ONE grid, and the differing widths
              are what stop the page reading as a column of identical boxes.

              ⚠️ The three sales breakdowns stay in ONE card, because that is what they were: a
              lead becomes a prospect becomes an opportunity, so they are three views of one
              funnel rather than three unrelated tables. Splitting them into three cards would
              have been the restructure saying something the data does not.
            */}
            <div style={dashChartRow} data-dash-row>
              <Card title={t('kpiSales')}>
                <div style={dashSupportGrid}>
                  <div>
                    <h3>{t('kpiLeads')}</h3>
                    <StatusTable
                      counts={summary.sales.leadsByStatus}
                      vocabulary={LEAD_STATUS_LABEL_KEY}
                    />
                  </div>
                  <div>
                    <h3>{t('kpiProspects')}</h3>
                    <StatusTable
                      counts={summary.sales.prospectsByStatus}
                      vocabulary={ENUM_LABEL.ProspectStatus}
                    />
                  </div>
                  <div>
                    <h3>{t('kpiOpportunities')}</h3>
                    <StatusTable
                      counts={summary.sales.opportunitiesByStatus}
                      vocabulary={OPPORTUNITY_STATUS_LABEL_KEY}
                    />
                  </div>
                </div>
              </Card>
              <Card title={t('kpiPolicy')} padded={false}>
                <StatusTable
                  counts={summary.policy.policiesByStatus}
                  vocabulary={ENUM_LABEL.PolicyStatus}
                />
              </Card>
            </div>

            <div style={dashHalfRow} data-dash-row>
              <Card title={t('kpiClaims')} padded={false}>
                <StatusTable
                  counts={summary.claims.claimsByStatus}
                  vocabulary={ENUM_LABEL.ClaimStatus}
                />
              </Card>
              <Card title={t('kpiFinance')} padded={false}>
                <StatusTable
                  counts={summary.finance.invoicesByStatus}
                  vocabulary={INVOICE_STATUS_LABEL_KEY}
                />
                {Number(summary.finance.openingBalancesJod ?? 0) !== 0 ||
                Number(summary.finance.closedUncollectedJod ?? 0) !== 0 ? (
                  <div style={underTableStyle}>
                    <OpeningBalanceLine
                      amount={summary.finance.openingBalancesJod}
                    />
                    <ClosedUncollectedLine
                      amount={summary.finance.closedUncollectedJod}
                    />
                  </div>
                ) : null}
              </Card>
            </div>

            {/*
              ⚠️ THE FOUR OPEN-WORK COUNTS STAY UNDER THE TWO HEADINGS THEY HAD, and my first
              attempt got this wrong: it put all four in one unheaded `dashSupportGrid`, which
              dropped «الالتزام والمخاطر» from the screen entirely — the spec caught it by name,
              because it asserts that heading. ⟶ They are grouped by DOMAIN, exactly as the six
              `<section>`s grouped them: a reader who wants to know what compliance is carrying
              reads one card, not three tiles out of four in a row that also holds a service
              figure.

              ⛔ And they are NOT in the hero row either: that grid's first track is `1.4fr`, so a
              fifth tile would land in it and read as a second hero — a figure made to look more
              important by where it happened to fall.
            */}
            <div style={dashHalfRow} data-dash-row>
              <Card title={t('kpiCustomerService')}>
                <KpiTile
                  label={t('kpiOpenServiceRequests')}
                  value={String(summary.customerService.openServiceRequests)}
                />
                <StatusTable
                  counts={summary.customerService.complaintsByStatus}
                  vocabulary={ENUM_LABEL.ComplaintStatus}
                />
              </Card>
              <Card title={t('kpiComplianceRisk')}>
                <div style={dashSupportGrid} data-kpi-open-work>
                  <KpiTile
                    label={t('kpiOpenRiskItems')}
                    value={String(summary.complianceRisk.openRiskRegisterItems)}
                  />
                  <KpiTile
                    label={t('kpiOpenIncidents')}
                    value={String(summary.complianceRisk.openIncidents)}
                  />
                  <KpiTile
                    label={t('kpiOpenAuditFindings')}
                    value={String(summary.complianceRisk.openInternalAuditFindings)}
                  />
                </div>
              </Card>
            </div>
          </>
        ) : loadError ? null : (
          <SkeletonList rows={4} label={t('dashLoading')} />
        )}
      </DashboardPage>
    </main>
  );
}
