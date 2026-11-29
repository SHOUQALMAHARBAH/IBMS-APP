import type { CombinedDutyActOnRecord } from "../../components/ui/CombinedDutyOnRecord";
// Process 42 — Complaints Management (backlog Part C #42, Domain E). Reads
// apps/api's /complaints endpoints: log a customer complaint (optionally
// against a disputed claim), assign / work / resolve it, escalate it to the
// Insurance Dispute Resolution Committee, and close it with a mandatory
// supervisor sign-off (a different user than the resolver).
//   - complaint.log      (Sales, Claims, Finance, Compliance, Manager)
//   - complaint.escalate (Manager, Compliance)
//   - complaint.close     (Manager)

import { apiFetchBlob, apiGet, apiPost } from "../auth/api-client";

export interface ComplaintSla {
  timerId: string;
  dueAt: string;
  escalatedAt: string | null;
  escalatedTo: string | null;
  resolvedAt: string | null;
  breached: boolean;
}

export interface ComplaintAction {
  id: string;
  actionText: string;
  takenByUserId: string;
  takenAt: string;
}

export interface ComplaintEscalation {
  id: string;
  escalatedTo: string;
  escalatedByUserId: string | null;
  reason: string | null;
  escalatedAt: string;
}

export interface Complaint {
  id: string;
  customerId: string;
  /**
   * RULE 2 — WHO THE ROW IS ABOUT, resolved by the api. This column used to render the first
   * eight characters of a uuid, which identifies nobody.
   *
   * Hand-copied over HTTP where TypeScript cannot check it against the api's own view, which
   * is how the customer-import result panel broke — so it is asserted on the response body in
   * an api e2e, not only in a Playwright mock that supplies it itself.
   */
  customerName: string;
  claimId: string | null;
  policyId: string | null;
  issue: string;
  category: string | null;
  status: string;
  isClosed: boolean;
  responsibleEmployeeUserId: string | null;
  /**
   * WHO IS HANDLING IT, BY NAME — decision 48, resolved by the api through
   * `UserRepository.displayNamesForUserIds` and never `User.fullName`.
   *
   * The owner's example is this field: «Laila logs a complaint about a delayed claim and must assign
   * it to Samer.» The assign control typed Samer's uuid into a free-text box and the register then
   * rendered nothing back, so a list a regulator reads could not say who was answering the customer.
   *
   * `null` is a real state — a complaint at LOGGED has nobody assigned — and the screen renders the
   * house em dash for it. Hand-copied over HTTP where TypeScript cannot check it against the api's
   * own view, so it is asserted on the RESPONSE BODY in an api e2e and not only in a Playwright mock
   * that supplies it itself, exactly as `customerName` above records.
   */
  responsibleEmployeeName: string | null;
  resolution: string | null;
  resolvedByUserId: string | null;
  closureApprovedByUserId: string | null;
  /**
   * Part 4 step 5 — present when ONE person both resolved this complaint and approved its closure, in an
   * office that declared COMBINED. A closed complaint is what a regulator reads to see the office answered
   * its customer, and the status reads CLOSED either way.
   */
  closureCombinedDutyAct: CombinedDutyActOnRecord | null;
  closedAt: string | null;
  sla: ComplaintSla | null;
  actions: ComplaintAction[];
  escalations: ComplaintEscalation[];
  createdAt: string;
}

export const COMPLAINT_CATEGORIES = [
  "denied_claim",
  "delayed_issuance",
  "premium_dispute",
  "unanswered_claim",
  "other",
] as const;

export function listComplaints(
  opts: {
    customerId?: string;
    status?: string;
    claimId?: string;
    responsibleEmployeeUserId?: string;
  } = {},
): Promise<Complaint[]> {
  const params = new URLSearchParams();
  if (opts.customerId) params.set("customerId", opts.customerId);
  if (opts.status) params.set("status", opts.status);
  if (opts.claimId) params.set("claimId", opts.claimId);
  if (opts.responsibleEmployeeUserId)
    params.set("responsibleEmployeeUserId", opts.responsibleEmployeeUserId);
  const qs = params.toString();
  return apiGet(`/complaints${qs ? `?${qs}` : ""}`);
}

export function createComplaint(body: {
  customerId: string;
  issue: string;
  category?: string;
  claimId?: string;
  policyId?: string;
  responsibleEmployeeUserId?: string;
}): Promise<Complaint> {
  return apiPost("/complaints", body);
}

export function assignComplaint(
  id: string,
  responsibleEmployeeUserId: string,
): Promise<Complaint> {
  return apiPost(`/complaints/${id}/assign`, { responsibleEmployeeUserId });
}

export function startComplaint(id: string): Promise<Complaint> {
  return apiPost(`/complaints/${id}/start`, {});
}

export function addComplaintAction(
  id: string,
  actionText: string,
): Promise<Complaint> {
  return apiPost(`/complaints/${id}/actions`, { actionText });
}

export function resolveComplaint(
  id: string,
  resolution: string,
): Promise<Complaint> {
  return apiPost(`/complaints/${id}/resolve`, { resolution });
}

export function escalateComplaint(
  id: string,
  body: { escalatedTo?: string; reason?: string } = {},
): Promise<Complaint> {
  return apiPost(`/complaints/${id}/escalate`, body);
}

export function closeComplaint(
  id: string,
  /**
   * Part 4 — sent only when the approver IS the maker and the office has declared COMBINED mode. Omitted on
   * every ordinary two-person approval, which sends the same body it always did.
   */
  combinedDutyReason?: string,
): Promise<Complaint> {
  return apiPost(
    `/complaints/${id}/close`,
    combinedDutyReason ? { combinedDutyReason } : {},
  );
}

// Part F item #7 — bilingual complaint-acknowledgement PDF. Omitting
// `language` defaults server-side to the customer's own
// languagePreference; 'DUAL' renders both, Arabic section first.
export function downloadComplaintAcknowledgement(
  id: string,
  language?: "AR" | "EN" | "DUAL",
): Promise<Blob> {
  const qs = language ? `?language=${language}` : "";
  return apiFetchBlob(`/complaints/${id}/acknowledgement${qs}`);
}
