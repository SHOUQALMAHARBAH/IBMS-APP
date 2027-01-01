import type { StatusCountRow } from '../../repositories/kpi-dashboard.repository';
import { formatMoneySum } from '../../common/money.util';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';

// Re-exported so existing `from './kpi-dashboard.config'` imports keep
// working unchanged — `formatMoneySum` moved to `common/money.util.ts` once
// `portfolio-analysis.config.ts` needed the identical helper.
export { formatMoneySum };

/**
 * Process 58 (backlog Part C #58, Domain G — opens Domain G) — "General KPI
 * dashboard: aggregate queries across every module above." The backlog line
 * names no model and no specific metric list — deliberately scoped here to
 * a curated, low-risk set: a plain count or `groupBy` count per domain
 * already built (Sales/CRM, Policy, Claims, Customer Service, Compliance &
 * Risk), plus three unambiguous money sums for Finance (outstanding
 * invoiced, total issued premium, commission this month) that need no
 * netting/commission-deduction logic to compute correctly — see
 * `ibms-brain/meta/context/kpi-dashboard.md` for why a handful of
 * department-specific dashboards (`#59`–`#64`, already pre-seeded as
 * `dashboard.sales.view` etc.) were deliberately NOT reimplemented here,
 * and why this reads every table directly rather than composing the
 * existing `FinancialReportService`/`SlaDashboardService`/
 * `ClaimsAnalyticsService` summaries.
 */

export interface KpiDashboardSummary {
  generatedAt: string;
  sales: {
    totalCustomers: number;
    leadsByStatus: Record<string, number>;
    prospectsByStatus: Record<string, number>;
    opportunitiesByStatus: Record<string, number>;
  };
  policy: {
    policiesByStatus: Record<string, number>;
    totalIssuedPremiumJod: string;
  };
  claims: {
    claimsByStatus: Record<string, number>;
  };
  finance: {
    outstandingInvoicedJod: string;
    /** Module 7 item 16 — ⛔ not inside the figure above. */
    openingBalancesJod: string;
    /** Module 8 — «دين أُقفل بلا تحصيل». In no figure above. */
    closedUncollectedJod: string;
    invoicesByStatus: Record<string, number>;
    commissionThisMonthJod: string;
  };
  customerService: {
    complaintsByStatus: Record<string, number>;
    openServiceRequests: number;
  };
  complianceRisk: {
    openRiskRegisterItems: number;
    openIncidents: number;
    openInternalAuditFindings: number;
  };
}

/** Pure: `groupBy` rows -> a plain status-to-count map, every known status
 * present (even at zero) is NOT guaranteed — only statuses with at least
 * one row appear, the same "sparse map" shape `groupBy` itself returns. */
export function buildStatusCountMap(
  rows: StatusCountRow[],
): Record<string, number> {
  const map: Record<string, number> = {};
  for (const row of rows) {
    map[row.status] = row.count;
  }
  return map;
}

/** Pure: midnight UTC on the 1st of the month the office's own day falls in. */
export function startOfCurrentUtcMonth(now: Date): Date {
  const today = todayInJordan(now);
  return new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
}
