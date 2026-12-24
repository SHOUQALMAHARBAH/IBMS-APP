// Process 62 — Portfolio Analysis (backlog Part C #62, Domain G). Reads
// apps/api's GET /portfolio-analysis: a live snapshot of the issued book by
// line/insurer/client segment/geography. portfolio-analysis.view (already
// pre-seeded for Branch/Department Manager, Executive Management).

import { apiGet } from '../auth/api-client';

export interface PortfolioBreakdownRow {
  key: string;
  /** The same group in Arabic, or `null` — walk finding M8. `byLine` computes it from the
   *  group's own rows; `byInsurer` resolves it from the catalogue; the two cross-table
   *  breakdowns carry `null`, because an enum and a branch name are different questions. */
  keyAr: string | null;
  policyCount: number;
  totalIssuedPremiumJod: string;
}

export interface PortfolioAnalysisSummary {
  generatedAt: string;
  byLine: PortfolioBreakdownRow[];
  byInsurer: PortfolioBreakdownRow[];
  byClientSegment: PortfolioBreakdownRow[];
  byGeography: PortfolioBreakdownRow[];
}

export function getPortfolioAnalysis(): Promise<PortfolioAnalysisSummary> {
  return apiGet('/portfolio-analysis');
}
