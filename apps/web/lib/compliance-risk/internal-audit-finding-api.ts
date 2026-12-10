// Process 57 — the internal audit findings and remediation tracker
// (backlog Part C #57's first checkbox). Reads/writes apps/api's
// /internal-audit-findings endpoints. internal-audit.record (Compliance)
// gates recording/updating; internal-audit.close (Compliance or Manager)
// gates closure.

import { apiGet, apiPost } from '../auth/api-client';

export type InternalAuditFindingStatus = 'open' | 'closed';

export interface InternalAuditFinding {
  id: string;
  auditPeriodLabel: string;
  /**
   * 🔴 §3 FINDING 8 — the period as two dates.
   *
   * ISO on the wire, formatted by the screen. ⚠️ `null` on the EIGHT rows already recorded,
   * which carry only a label — the screen renders the dates where they exist and the label
   * where they do not, because `2026-H2` cannot be turned into a range without guessing a
   * fiscal calendar nobody recorded.
   */
  auditPeriodStart: string | null;
  auditPeriodEnd: string | null;
  finding: string;
  remediationAction: string | null;
  status: InternalAuditFindingStatus;
  loggedAt: string;
  closedAt: string | null;
}

export function listInternalAuditFindings(
  opts: { status?: string } = {},
): Promise<InternalAuditFinding[]> {
  const params = new URLSearchParams();
  if (opts.status) params.set('status', opts.status);
  const qs = params.toString();
  return apiGet(`/internal-audit-findings${qs ? `?${qs}` : ''}`);
}

export function createInternalAuditFinding(body: {
  auditPeriodLabel: string;
  /** §3 finding 8 — both or neither; the api refuses one alone by name. */
  auditPeriodStart?: string;
  auditPeriodEnd?: string;
  finding: string;
  remediationAction?: string;
}): Promise<InternalAuditFinding> {
  return apiPost('/internal-audit-findings', body);
}

export function recordInternalAuditFindingRemediation(
  id: string,
  remediationAction: string,
): Promise<InternalAuditFinding> {
  return apiPost(`/internal-audit-findings/${id}/remediation`, {
    remediationAction,
  });
}

export function closeInternalAuditFinding(
  id: string,
): Promise<InternalAuditFinding> {
  return apiPost(`/internal-audit-findings/${id}/close`, {});
}
