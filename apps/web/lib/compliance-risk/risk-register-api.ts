// Process 53 — the broker's own operational/cyber/financial/compliance/
// reputational risk register (backlog Part C #53-54's first checkbox).
// Reads/writes apps/api's /risk-register endpoints. risk-register.manage
// (Compliance or Branch/Department Manager).

import { apiGet, apiPost } from '../auth/api-client';

export const RISK_REGISTER_TYPES = [
  'operational',
  'cyber',
  'financial',
  'compliance',
  'reputational',
] as const;
export type RiskRegisterType = (typeof RISK_REGISTER_TYPES)[number];

export type RiskRegisterStatus = 'open' | 'closed';

export interface RiskRegisterItem {
  id: string;
  riskType: string;
  description: string;
  mitigationAction: string | null;
  status: RiskRegisterStatus;
  loggedAt: string;
  closedAt: string | null;
  /** `ENDED`: the day has passed, and it asks for a decision again. */
  acceptance: 'NONE' | 'STANDS' | 'ENDED';
  acceptedUntil: string | null;
  acceptedReason: string | null;
  acceptedByName: string | null;
}

export function listRiskRegisterItems(
  opts: { riskType?: string; status?: string } = {},
): Promise<RiskRegisterItem[]> {
  const params = new URLSearchParams();
  if (opts.riskType) params.set('riskType', opts.riskType);
  if (opts.status) params.set('status', opts.status);
  const qs = params.toString();
  return apiGet(`/risk-register${qs ? `?${qs}` : ''}`);
}

export function createRiskRegisterItem(body: {
  riskType: string;
  description: string;
  mitigationAction?: string;
}): Promise<RiskRegisterItem> {
  return apiPost('/risk-register', body);
}

export function recordRiskRegisterMitigation(
  id: string,
  mitigationAction: string,
): Promise<RiskRegisterItem> {
  return apiPost(`/risk-register/${id}/mitigation`, { mitigationAction });
}

export function acceptRisk(
  id: string,
  body: { acceptedUntil: string; reason: string; mitigationAction?: string },
): Promise<RiskRegisterItem> {
  return apiPost(`/risk-register/${id}/accept`, body);
}

export function withdrawRiskAcceptance(id: string): Promise<RiskRegisterItem> {
  return apiPost(`/risk-register/${id}/accept/withdraw`, {});
}

export function closeRiskRegisterItem(id: string): Promise<RiskRegisterItem> {
  return apiPost(`/risk-register/${id}/close`, {});
}
