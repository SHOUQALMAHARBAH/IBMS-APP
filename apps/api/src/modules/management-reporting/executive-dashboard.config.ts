import type { ClaimsDashboardSummary } from './claims-dashboard.config';
import type { ComplianceDashboardSummary } from './compliance-dashboard.config';
import type { FinancialDashboardSummary } from './financial-dashboard.config';
import type { FigureScope } from '../../common/period.util';
import {
  POLICY_DASHBOARD_METRIC_SCOPE,
  type PolicyDashboardSummary,
} from './policy-dashboard.config';
import {
  SALES_DASHBOARD_METRIC_SCOPE,
  type SalesDashboardSummary,
} from './sales-dashboard.config';
import type { TrendMonth } from '../../repositories/executive-trend.repository';

/**
 * Process 64 — Executive Management Reporting (backlog Part C #64 / Part E).
 *
 * The one dashboard permission that was seeded from the very first RBAC grid
 * and never wired to an endpoint (`dashboard.executive.view`). It is
 * deliberately a ROLL-UP, not a seventh independent set of queries: an
 * executive summary is by definition "the other dashboards, one level up",
 * and re-deriving the same figures from the same tables a second time is
 * precisely how two numbers that should agree stop agreeing (the same
 * two-sources-of-truth failure `IMPROVEMENTS.md` §3.1 records for
 * commission).
 */

/** The handful of figures an executive actually reads first, lifted out of
 * the five underlying summaries. Every value is already computed and
 * formatted by the dashboard it came from — nothing is recalculated here. */
export interface ExecutiveHeadlines {
  /** Sales — premium written in the period, and the commission it earned. */
  newLeadsCount: number;
  /**
   * NULL when no leads arrived in the period — there is no conversion rate, rather than a rate of zero.
   * The headline block is the one place this matters most: it shows the figure with no other context, so a
   * substituted 0% here reads as a measured result to whoever reads the executive summary.
   */
  leadConversionRatePercent: number | null;
  commissionIncomeJod: string;
  /** Policy — the in-force book and what is about to fall out of it. */
  activePoliciesCount: number;
  expiringPoliciesCount: number;
  /** Claims — the open exposure. */
  openClaimsCount: number;
  outstandingClaimsValueJod: string;
  /** Finance — what is owed to the broker and by the broker. */
  receivablesOutstandingJod: string;
  payablesOutstandingJod: string;
  /** Compliance — the count that should be zero. */
  openDsrCount: number;
  openComplianceExceptionsCount: number;
}

/**
 * 🔴 OWNER DECISION 58 — WHICH FIGURES THE PERIOD ABOVE ACTUALLY DESCRIBES, on the one dashboard
 * that prints a period over a MIXED set.
 *
 * `scripts/measurements/dashboard-period-honesty.py` has reported this screen as `api=MIXED` with
 * `web=NOTHING` since it was written, and its own closing instruction names the fix: *«a MIXED row
 * needs a `metricScope` declaration like /dashboards/policy's»*. Message 66 §5 asks for the
 * «كما في …» clause beside each figure, which is the same thing from the other end — the clause
 * cannot be rendered without knowing, per figure, whether the window applies.
 *
 * ## ⛔ FIVE OF THE ELEVEN ARE DERIVED, NOT RE-CLASSIFIED
 *
 * `buildExecutiveHeadlines` LIFTS each headline out of a section summary, and two of those
 * sections already declare their own scope. ⟶ So those five read it from there. A second
 * classification would be free to disagree with the policy dashboard about whether
 * `activePoliciesCount` obeys a window — and then one of the two screens would be lying about
 * the same number, which is exactly the two-sources-of-truth failure this file's own header is
 * about.
 *
 * ## ⚠️ AND SIX ARE DECLARED, WITH THE MEASUREMENT STATED
 *
 * `claims`, `financial` and `compliance` carry NO `metricScope` of their own — measured, not
 * assumed: `grep METRIC_SCOPE` finds declarations in `sales-dashboard.config.ts` and
 * `policy-dashboard.config.ts` and in neither of those three. The period-honesty gate classifies
 * all three services as **`asOf`** by its own declared method (a service mentioning only `asOf`,
 * never `periodStart`/`periodEnd`/`periodLabel`), and both sibling screens print a single as-of
 * line, which is the same reading arrived at independently.
 *
 * ⟶ So the six below say `'asOf'`, and ⛔ nothing was added to those three configs: giving a
 *   dashboard a declaration it does not need is what the gate's own last sentence warns against.
 *
 * ⛔ AND NOT ONE FIGURE OR QUERY CHANGED. This is a classification of figures that already
 * existed, computed by services this file does not touch — message 66 §5's own constraint.
 */
export const EXECUTIVE_DASHBOARD_METRIC_SCOPE = {
  // ── derived from `SALES_DASHBOARD_METRIC_SCOPE` ─────────────────────────────────────────────
  newLeadsCount: SALES_DASHBOARD_METRIC_SCOPE.leads,
  leadConversionRatePercent: SALES_DASHBOARD_METRIC_SCOPE.leads,
  commissionIncomeJod: SALES_DASHBOARD_METRIC_SCOPE.commissionIncomeJod,
  // ── derived from `POLICY_DASHBOARD_METRIC_SCOPE` ────────────────────────────────────────────
  activePoliciesCount: POLICY_DASHBOARD_METRIC_SCOPE.activePoliciesCount,
  expiringPoliciesCount: POLICY_DASHBOARD_METRIC_SCOPE.expiringPoliciesCount,
  // ── declared: these three sections have no scope of their own, and are as-of (see above) ────
  openClaimsCount: 'asOf',
  outstandingClaimsValueJod: 'asOf',
  receivablesOutstandingJod: 'asOf',
  payablesOutstandingJod: 'asOf',
  openDsrCount: 'asOf',
  openComplianceExceptionsCount: 'asOf',
} as const satisfies Record<keyof ExecutiveHeadlines, FigureScope>;

export interface ExecutiveDashboardSummary {
  generatedAt: string;
  /**
   * OWNER DECISION 58 — which figures the period above actually describes. A screen renders the
   * PERIOD clause beside a `'period'` figure and an AS-OF clause beside an `'asOf'` one; ⛔ it
   * must never decide this for itself, because the api is the only layer that knows which of its
   * own queries apply the window.
   */
  metricScope: typeof EXECUTIVE_DASHBOARD_METRIC_SCOPE;
  /** Echoed so the reader can see which window and reference date produced
   * the figures without opening each section. */
  periodLabel: string;
  periodStart: string;
  periodEnd: string;
  asOf: string;
  headlines: ExecutiveHeadlines;
  sales: SalesDashboardSummary;
  policy: PolicyDashboardSummary;
  claims: ClaimsDashboardSummary;
  financial: FinancialDashboardSummary;
  compliance: ComplianceDashboardSummary;
  /*
   * 🔴 THE FIRST TIME SERIES IN THIS PRODUCT — message 77 part 3, row 42, and the walk's own
   * «لا اتجاه زمني في أيّ لوحة», which was literally true of all ten boards.
   *
   * ⚠️ TWELVE ENTRIES ALWAYS, oldest first, INCLUDING the months with nothing in them. A month
   * missing from the array is a month the chart closes up, and a line that never dips is the
   * «بيانات مسطّحة» defect arriving from the other direction.
   */
  trend: TrendMonth[];
}

/**
 * Pure: lift the headline figures out of the five section summaries. Kept
 * separate from the service so the "which numbers matter" decision is
 * unit-testable without a database.
 */
export function buildExecutiveHeadlines(input: {
  sales: SalesDashboardSummary;
  policy: PolicyDashboardSummary;
  claims: ClaimsDashboardSummary;
  financial: FinancialDashboardSummary;
  compliance: ComplianceDashboardSummary;
}): ExecutiveHeadlines {
  const { sales, policy, claims, financial, compliance } = input;
  return {
    newLeadsCount: sales.leads.newLeadsCount,
    leadConversionRatePercent: sales.leads.conversionRatePercent,
    commissionIncomeJod: sales.commissionIncomeJod,
    activePoliciesCount: policy.activePoliciesCount,
    expiringPoliciesCount: policy.expiringPoliciesCount,
    openClaimsCount: claims.openClaimsCount,
    outstandingClaimsValueJod: claims.outstandingClaimsValueJod,
    receivablesOutstandingJod: financial.receivables.totals.outstandingTotal,
    payablesOutstandingJod: financial.payables.totals.outstandingAmount,
    openDsrCount: compliance.dsr.openCount,
    // "Exceptions" an executive is accountable for: an open AML alert and an
    // open breach are both live regulatory exposure, so they are pooled into
    // one number here and left broken out in the compliance section below.
    openComplianceExceptionsCount:
      compliance.complianceExceptions.openAmlAlertsCount +
      compliance.breachRegister.openCount,
  };
}

export function buildExecutiveDashboardSummary(input: {
  now: Date;
  sales: SalesDashboardSummary;
  policy: PolicyDashboardSummary;
  claims: ClaimsDashboardSummary;
  financial: FinancialDashboardSummary;
  compliance: ComplianceDashboardSummary;
  /* 🔴 The twelve-month trend — the executive board's own read, not a sibling's. Row 42. */
  trend: TrendMonth[];
}): ExecutiveDashboardSummary {
  const { now, sales, policy, claims, financial, compliance, trend } = input;
  return {
    generatedAt: now.toISOString(),
    // The Sales and Policy dashboards resolve the same period window from the
    // same query, so either is authoritative; Sales is taken as the source.
    periodLabel: sales.periodLabel,
    periodStart: sales.periodStart,
    periodEnd: sales.periodEnd,
    asOf: financial.asOf,
    metricScope: EXECUTIVE_DASHBOARD_METRIC_SCOPE,
    headlines: buildExecutiveHeadlines({
      sales,
      policy,
      claims,
      financial,
      compliance,
    }),
    sales,
    policy,
    claims,
    financial,
    compliance,
    /* 🔴 The twelve-month trend — row 42. ⛔ NOT folded into `headlines`: a headline is one
       figure as at a moment, and this is twelve of two over a year. */
    trend,
  };
}
