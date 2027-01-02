// Process 40 — Financial Reporting (backlog Part C #40, Domain D). Reads
// apps/api's GET /financial-report/summary: the consolidated "Financial
// Dashboard" — AR / ageing totals (#33), insurer AP totals (#34), a commission
// income roll-up (earned / paid / outstanding / reversed, by insurer), and a
// profitability section (written policies grouped by line / customer segment).
// `financial-report.view`.

import { apiGet } from '../auth/api-client';

export interface FinancialReportReceivables {
  outstandingTotal: string;
  current: string;
  d1_30: string;
  d31_60: string;
  d61_90: string;
  d90_plus: string;
  invoiceCount: number;
  customerCount: number;
}

export interface FinancialReportPayables {
  outstandingAmount: string;
  outstandingCount: number;
  remittedAmount: string;
  remittedCount: number;
  insurerCount: number;
}

export interface CommissionRollupFigures {
  earned: string;
  vat: string;
  gross: string;
  /** `earned − reversed` — commission income recognised after clawbacks. */
  netEarned: string;
  paid: string;
  reversed: string;
  /** `Σ max(0, amount − paid − reversed)` — never negative. */
  outstanding: string;
  entryCount: number;
  /** Owner decision 252/15 — of `netEarned`: the partners' share, and the office's own. */
  partnerShare: string;
  officeNet: string;
}

export interface CommissionRollupInsurerRow extends CommissionRollupFigures {
  insurerId: string;
  insurerName: string;
  /** The insurer's Arabic name, or null — contents §أ row ١١. */
  insurerNameAr: string | null;
}

export interface CommissionRollup extends CommissionRollupFigures {
  byInsurer: CommissionRollupInsurerRow[];
}

export interface ProfitabilityRow {
  key: string;
  label: string;
  /** The same label in Arabic, or null — contents §أ row ١١. Populated for the insurer and
   *  line groupings only; `null` means render `label`, the English the record stored. */
  labelAr: string | null;
  premiumWritten: string;
  claimsPaid: string;
  commissionEarned: string;
  netPosition: string;
  policyCount: number;
  claimCount: number;
}

export interface ProfitabilitySection {
  byLine: ProfitabilityRow[];
  bySegment: ProfitabilityRow[];
  totals: Omit<ProfitabilityRow, 'key' | 'label'>;
}

export interface FinancialReportSummary {
  asOf: string;
  currency: string;
  receivables: FinancialReportReceivables;
  /** Module 7 item 16 — in none of the figures above. */
  openingBalances?: FinancialReportReceivables;
  /** Module 8 item 15 — «دين أُقفل بلا تحصيل». In none of the figures above. */
  closedUncollectedAmount?: string;
  payables: FinancialReportPayables;
  commission: CommissionRollup;
  profitability: ProfitabilitySection;
}

export function getFinancialReportSummary(
  opts: { asOf?: string } = {},
): Promise<FinancialReportSummary> {
  const qs = opts.asOf ? `?asOf=${encodeURIComponent(opts.asOf)}` : '';
  return apiGet(`/financial-report/summary${qs}`);
}
