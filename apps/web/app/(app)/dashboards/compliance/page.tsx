'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../../lib/auth/auth-context';
import {
  getComplianceDashboard,
  type ComplianceDashboardSummary,
} from '../../../../lib/management-reporting/compliance-dashboard-api';
import { isPermissionRefused } from '../../../../lib/auth/api-client';
import {
  Button,
  Card,
  ErrorState,
  FilterBar,
  Form,
  KpiTile,
  SkeletonList,
  Table,
  Td,
  Tr,
} from '../../../../components/ui';
import { DashboardPage } from '../../../../components/templates';
import {
  ChartFrame,
  ColumnPlot,
  DonutPlot,
} from '../../../../components/charts';
import {
  dashChartRow,
  dashHalfRow,
} from '../../../../components/templates/templates.styles';
import { pageStackStyle } from '../../../../components/lead/lead.styles';
import { useLanguage } from '../../../../lib/i18n/language-context';
import { formatNumber } from '../../../../lib/i18n/format';
import { formatDate } from '../../../../lib/i18n/format';
import { permissionRefusal } from '../../../../lib/i18n/permission-refusal';
import { EntitySearch } from '../../../../components/ui/EntitySearch';
import { ENUM_LABEL } from '../../../../lib/i18n/enum-labels';
import { KYC_STATUS_LABEL_KEY } from '../../../../lib/kyc/kyc-status-labels';
import type { TranslationKey } from '../../../../lib/i18n/translations';
import { actionErrorText } from '../../../../lib/i18n/action-error';

/*
 * 🔴 `statStyle` IS GONE, AND IT HAD BEEN WRITTEN OUT NINE TIMES ON THIS ONE SCREEN.
 *
 * Her walk on `/dashboards/compliance`: *«كلها بدها تغيير … ما فيها ذرة ui/ux»*. Measured, that
 * is a figure declared as `fontSize: '1.4rem', fontWeight: 600` and a `<div>` under it for the
 * label — a `KpiTile` hand-rolled nine times without the tile. ⟶ The eight counts a compliance
 * officer acts on are the figure row now, and the seven breakdowns are cards on a grid.
 */

/**
 * 🔴 OWNER DECISION 153 §C1 — A BREAKDOWN'S KEY IS A STORED VALUE, AND IT WAS RENDERED RAW.
 *
 * This table printed `{key}` for all SEVEN breakdowns on this screen, so a compliance officer
 * reading Arabic met `COMPLIANCE_REVIEW`, `denied_claim`, `ESCALATED_FULL_DPIA` and four more
 * vocabularies' worth of machine text in a column beside Arabic headings.
 *
 * ⟶ Each call site now passes the vocabulary ITS keys belong to. They are seven different
 *   vocabularies and there is no one map: KYC stages, complaint states, complaint categories,
 *   AML pattern types, DSR states, incident states and DPIA outcomes.
 *
 * ⛔ AND A KEY THE MAP DOES NOT CARRY RENDERS AS STORED, never blank. That is owner decision
 * 49's rule — visibly machine text rather than a word invented for it (decision 125) or an
 * empty cell nobody is told about, which is decision 148's own defect: `translate()` returns
 * `undefined` for a missing key and React renders `undefined` as NOTHING.
 */
function BreakdownTable({
  title,
  question,
  testId,
  form = 'columns',
  rows,
  vocabulary,
}: {
  /** The breakdown's own noun, kept as the chart's CAPTION. */
  title: string;
  /** The QUESTION the chart answers, which is its title — owner decision 204 ruling 3. */
  question: TranslationKey;
  testId: string;
  /** `'donut'` for one whole split into states; `'columns'` to compare unrelated members. */
  form?: 'donut' | 'columns';
  rows: Record<string, number>;
  /** The label map this breakdown's keys belong to — `ENUM_LABEL.X`, or a screen family's own
   *  `*_LABEL_KEY`. Keyed on `string` because the key arrives over HTTP; what proves coverage
   *  is each map's own totality, not this signature. */
  vocabulary: Record<string, TranslationKey>;
}) {
  const { t, language } = useLanguage();
  const entries = Object.entries(rows);
  const label = (key: string) => (key in vocabulary ? t(vocabulary[key]) : key);
  /*
   * 🔴 OWNER DECISION 204 RULING 3 — «اللوحات بدي رسمات و تحليلات وأعمدة بتوضح كلشي لانو من
   * اسمهم لوحات مش وثائق».
   *
   * ⚠️ THE COMPONENT IS CONVERTED, NOT THE SEVEN CALL SITES. All seven breakdowns are the same
   * shape — a vocabulary and a count per member — so one change draws all of them, and ⛔ seven
   * hand-written chart blocks would be seven places for one of them to drift from the others.
   *
   * ⚠️ AND THE FORM IS THE CALLER'S, because the two questions differ: a STATUS breakdown is one
   * whole split into states («how much of the KYC book is where?») and a CATEGORY breakdown is a
   * comparison between unrelated things («which complaint category is largest?»). ⛔ A donut over
   * categories would imply a whole that nobody defined.
   */
  const points = entries.map(([key, count]) => ({
    label: label(key),
    values: [count],
  }));
  return (
    <ChartFrame
      testId={`dcmp-chart-${testId}`}
      title={t(question)}
      caption={title}
      state={entries.length === 0 ? 'empty' : 'data'}
      emptyText={t('dcmpChartNoRows')}
      series={
        form === 'donut'
          ? entries
              .slice(0, 4)
              .map(([key], i) => ({
                name: label(key),
                slot: ((i % 4) + 1) as 1 | 2 | 3 | 4,
              }))
          : undefined
      }
      table={{
        columns: [t('dashColKey'), t('dcmpChartCountColumn')],
        rows: entries.map(([key, count]) => [
          label(key),
          formatNumber(count, language),
        ]),
      }}
    >
      {form === 'donut' ? (
        <DonutPlot points={points} slots={[1, 2, 3, 4]} />
      ) : (
        <ColumnPlot points={points} slots={[2]} rtl={language === 'AR'} />
      )}
    </ChartFrame>
  );
}

/** Walk 3, row 4 — `Complaint.category` is optional, and the api counts the rows without one apart. */
const COMPLAINT_CATEGORY_WORDS: Record<string, TranslationKey> = {
  ...ENUM_LABEL.ComplaintCategory,
  uncategorized: 'dcmpCategoryNone',
};

export default function ComplianceDashboardPage() {
  const { t, tPlural, language } = useLanguage();
  const router = useRouter();
  const { user, isLoading } = useAuth();

  const [summary, setSummary] = useState<ComplianceDashboardSummary | null>(
    null,
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [branchId, setBranchId] = useState('');

  /* The one field name in the reader's own words, for decision 172 #3's sentence. */
  const labels = useMemo(
    () => ({ branchId: t('dashBranchCustomerFileOwnerLabel') }),
    [t],
  );

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  const load = useCallback(async () => {
    try {
      setSummary(
        await getComplianceDashboard({
          branchId: branchId.trim() || undefined,
        }),
      );
      setLoadError(null);
    } catch (err) {
      setSummary(null);
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'dcmpRefusalAct', 'dashboard.compliance.view')
          : actionErrorText(err, t, 'dcmpLoadError'),
      );
    }
  }, [branchId, t]);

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
      <DashboardPage
        title={t('dcmpHeading')}
        description={t('dcmpIntro')}
        periodControl={null}
        filters={
          /*
           * THE FILTER WAS A WRAPPING FLEX ROW WITH ITS OWN MARGINS, which is the defect
           * `FilterBar`'s own header records: a wrapping flex row cannot hold a level, so the
           * picker and its button sat at whatever heights their own content gave them. It is a
           * grid with `align-items: end` now — «ع قريد واحد».
           */
          <Form labels={labels} onValidSubmit={applyFilters} data-dcmp-filters="">
            <FilterBar columns="minmax(16rem, auto) auto 1fr">
              <EntitySearch
                kind="branch"
                name="branchId"
                value={branchId}
                onChange={setBranchId}
                label={t('dashBranchCustomerFileOwnerLabel')}
              />
              <Button type="submit">{t('dashApplyFilters')}</Button>
            </FilterBar>
          </Form>
        }
        /*
         * ⚠️ `peers`, AND EIGHT OF THEM. These are the eight counts a compliance officer acts
         * on, and no one of them is the subject: an overdue regulatory filing is not ranked
         * against an open breach. ⛔ Choosing a hero here would be the screen asserting a
         * priority order over statutory obligations, which is not a layout decision.
         */
        kpiLayout="peers"
        kpis={
          summary ? (
            <>
              <KpiTile
                label={t('dcmpOpenAmlAlerts')}
                value={String(summary.complianceExceptions.openAmlAlertsCount)}
              />
              <KpiTile
                label={t('dcmpSelfApprovalViolations')}
                value={String(
                  summary.complianceExceptions.lastSelfApprovalScan?.violationCount ?? '—',
                )}
                /*
                  Item 5 batch 1's sentence, kept and moved rather than rewritten. «no scan has run
                  yet» is the right four-states behaviour — it distinguishes a scan that found
                  nothing from no scan at all — and `KpiTile.provenance` is the slot for exactly
                  this: the «as of …» line under a figure.
                */
                provenance={
                  summary.complianceExceptions.lastSelfApprovalScan
                    ? t('dcmpScanAsOf', {
                        at: formatDate(
                          summary.complianceExceptions.lastSelfApprovalScan.asOf,
                          language,
                        ),
                      })
                    : t('dcmpNoScanYet')
                }
              />
              <KpiTile
                label={t('dcmpSubmitted')}
                value={String(summary.regulatoryFilings.submittedCount)}
              />
              <KpiTile
                label={t('dcmpPending')}
                value={String(summary.regulatoryFilings.pendingCount)}
              />
              <KpiTile
                label={t('dcmpOverdue')}
                value={String(summary.regulatoryFilings.overdueCount)}
              />
              <KpiTile label={t('dcmpOpenDsrs')} value={String(summary.dsr.openCount)} />
              <KpiTile
                label={t('dcmpBreachRegister')}
                value={tPlural('dcmpBreachesOpen', summary.breachRegister.openCount)}
              />
              <KpiTile
                label={t('dcmpDpiaBacklog')}
                value={String(summary.dpiaBacklog.pendingReviewCount)}
              />
            </>
          ) : null
        }
      >
        {loadError ? <ErrorState title={loadError} /> : null}

        {summary ? (
          /*
            SEVEN BREAKDOWNS, IN CARDS OF DIFFERING WIDTHS. They were seven `<section>`s and
            three `Card`s stacked down the page, so a compliance officer scrolled past all of
            them to reach the DPIA backlog. ⚠️ Each keeps its own title: these are SEVEN
            different vocabularies (KYC stages, complaint states, complaint categories, AML
            pattern types, DSR states, incident states, DPIA outcomes) and a reader cannot tell
            two two-column tables apart without them.
          */
          <>
            <div style={dashChartRow} data-dash-row>
              <BreakdownTable
                title={t('dcmpKycStatus')}
                question="dcmpChartKycQuestion"
                testId="kyc"
                form="donut"
                rows={summary.kyc.byStatus}
                vocabulary={KYC_STATUS_LABEL_KEY}
              />
              <BreakdownTable
                title={t('dcmpComplaintsByStatus')}
                question="dcmpChartComplaintStateQuestion"
                testId="complaint-state"
                form="donut"
                rows={summary.complaints.byStatus}
                vocabulary={ENUM_LABEL.ComplaintStatus}
              />
            </div>

            <div style={dashHalfRow} data-dash-row>
              <BreakdownTable
                title={t('dcmpComplaintsByCategory')}
                question="dcmpChartComplaintCategoryQuestion"
                testId="complaint-category"
                form="columns"
                rows={summary.complaints.byCategory}
                vocabulary={COMPLAINT_CATEGORY_WORDS}
              />
              <BreakdownTable
                title={t('dcmpAmlByPattern')}
                question="dcmpChartAmlQuestion"
                testId="aml"
                form="columns"
                rows={summary.complianceExceptions.amlByPatternType}
                vocabulary={ENUM_LABEL.TransactionMonitoringPattern}
              />
            </div>

            <div style={dashChartRow} data-dash-row>
              <BreakdownTable
                title={t('dcmpOpenDsrs')}
                question="dcmpChartDsrQuestion"
                testId="dsr"
                form="donut"
                rows={summary.dsr.byStatus}
                vocabulary={ENUM_LABEL.DsrStatus}
              />
              <BreakdownTable
                title={t('dcmpBreachRegister')}
                question="dcmpChartBreachQuestion"
                testId="breach"
                form="donut"
                rows={summary.breachRegister.byStatus}
                vocabulary={ENUM_LABEL.IncidentStatus}
              />
            </div>

            <div style={dashHalfRow} data-dash-row>
              <BreakdownTable
                title={t('dcmpDpiaBacklog')}
                question="dcmpChartDpiaQuestion"
                testId="dpia"
                form="columns"
                rows={summary.dpiaBacklog.byOutcome}
                vocabulary={ENUM_LABEL.DpiaOutcome}
              />
            </div>
          </>
        ) : loadError ? null : (
          <SkeletonList rows={4} label={t('dashLoading')} />
        )}
      </DashboardPage>
    </main>
  );
}
