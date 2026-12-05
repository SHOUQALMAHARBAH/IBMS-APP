// Process 63 — Profitability Analysis (backlog Part C #63, Domain G). Reads
// apps/api's GET /profitability-analysis: commission income vs. cost-to-serve
// per line/segment. profitability-analysis.view (already pre-seeded for
// Executive Management / Finance — NOT Branch/Department Manager, unlike
// #58-62).

import { apiGet } from '../auth/api-client';

export interface ProfitabilityBreakdownRow {
  key: string;
  /** The same key in Arabic, or `null` — populated for `byLine` only; `bySegment`'s key is an
   *  enum this screen maps through `ENUM_LABEL.CustomerType`. See the api's own
   *  `ProfitabilityBreakdownRow.keyAr` for why, and ⛔ `null` is not a cue to invent a name. */
  keyAr: string | null;
  commissionIncomeJod: string;
  costToServeJod: string;
  netProfitabilityJod: string;
  policyCount: number;
  claimCount: number;
}

export interface ProfitabilityAnalysisSummary {
  generatedAt: string;
  byLine: ProfitabilityBreakdownRow[];
  bySegment: ProfitabilityBreakdownRow[];
  totals: Omit<ProfitabilityBreakdownRow, 'key' | 'keyAr'>;
}

export function getProfitabilityAnalysis(): Promise<ProfitabilityAnalysisSummary> {
  return apiGet('/profitability-analysis');
}
