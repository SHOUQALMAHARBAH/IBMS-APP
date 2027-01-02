// Process 3-4 — the KYC lifecycle. Talks to apps/api's kyc.controller.ts.
// Mirrors lib/lead/lead-api.ts's conventions.

import type { Paginated } from '../api/paginated';
import type { RiskLevel } from '../module15/module15-api';
import { apiGet, apiPost } from "../auth/api-client";
import type { CombinedDutyActOnRecord } from '../../components/ui/CombinedDutyOnRecord';

export type KycStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "SCREENING"
  | "EDD"
  | "COMPLIANCE_REVIEW"
  | "APPROVED"
  | "REJECTED"
  | "PERIODIC_REVIEW_DUE";

export interface KycRecord {
  id: string;
  customerId: string;
  status: KycStatus;
  isEdd: boolean;
  submittedAt: string | null;
  createdByUserId: string;
  approvedByUserId: string | null;
  /**
   * Set when ONE person both created and approved this KYC file, in an office that declared COMBINED
   * duty segregation and stated why. Null on every ordinary approval.
   *
   * IN SCOPE rather than deferred, by the owner's ruling: the money-and-screening deferral covers
   * screening work, and showing who performed an act and who approved it is neither — it does not
   * touch the screening engine, does not extend it, and adds no screening claim.
   */
  combinedDutyAct: CombinedDutyActOnRecord | null;
  approvedAt: string | null;
  /**
   * Module 12 leftovers (decision 234/25) — a refused file keeps WHO refused it, WHEN and WHY,
   * for good. The employee responsible corrects the file and sends a NEW one; this row stays.
   */
  rejectedByUserId?: string | null;
  rejectedByName?: string | null;
  rejectedAt?: string | null;
  rejectionReason?: string | null;
  nextReviewDueAt: string | null;
  createdAt: string;
  updatedAt: string;
}

// GET /kyc-records only (the Compliance queue) enriches each row with just
// enough of the parent Customer to render without an extra per-row fetch —
// see KycRecordRepository.findMany's `include` (apps/api). Neither
// legalName nor customerType is sensitive.
export interface KycQueueRecord extends KycRecord {
  customer: {
    legalName: string;
    customerType: "INDIVIDUAL" | "CORPORATE";
    entityKind?: string | null;
  };
  /** What the file lacks before it can be approved, as the refusal of an approval sends it. */
  missingFields?: string;
  /** Null for a file nobody rated yet, and for a reader who may not see it. */
  risk?: { level: RiskLevel; determined: boolean } | null;
}

export interface ListKycRecordsFilter {
  status?: KycStatus;
  customerId?: string;
  /** Walk finding L11 — the six non-terminal stages, as a query. */
  needsWork?: boolean;
  page?: number;
}

export const KYC_STATUS_LABEL: Record<KycStatus, string> = {
  DRAFT: "Draft",
  SUBMITTED: "Submitted",
  SCREENING: "Screening",
  EDD: "Enhanced due diligence",
  COMPLIANCE_REVIEW: "Compliance review",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  PERIODIC_REVIEW_DUE: "Periodic review due",
};

export function startKyc(customerId: string): Promise<KycRecord> {
  return apiPost(`/customers/${customerId}/kyc`, undefined);
}

export function submitKyc(kycId: string): Promise<KycRecord> {
  return apiPost(`/kyc-records/${kycId}/submit`, undefined);
}

export function runScreening(kycId: string): Promise<KycRecord> {
  return apiPost(`/kyc-records/${kycId}/run-screening`, undefined);
}

export function rerunScreening(kycId: string): Promise<unknown> {
  return apiPost(`/kyc-records/${kycId}/rerun-screening`, undefined);
}

export function triggerEdd(kycId: string): Promise<KycRecord> {
  return apiPost(`/kyc-records/${kycId}/trigger-edd`, undefined);
}

/**
 * Part B §17. `screeningHoldReason` is the written acceptance of a
 * REVIEW_REQUIRED screening hold. Omitting it when one is in force is refused
 * by the API with 400 — the UI asks for it first, but the enforcement is the
 * server's, not this function's.
 */
export function approveKyc(
  kycId: string,
  reason?: string,
  screeningHoldReason?: string,
  /**
   * Part 4 — sent only when the approver IS the maker and the office has declared COMBINED mode. Omitted on
   * every ordinary two-person approval, which sends the same body it always did.
   */
  combinedDutyReason?: string,
): Promise<KycRecord> {
  return apiPost(`/kyc-records/${kycId}/approve`, {
    reason,
    screeningHoldReason,
    ...(combinedDutyReason ? { combinedDutyReason } : {}),
  });
}

export function rejectKyc(kycId: string, reason: string): Promise<KycRecord> {
  return apiPost(`/kyc-records/${kycId}/reject`, { reason });
}

/**
 * 🔴 WALK FINDING L11 — THE QUEUE PAGES, AND «NEEDS WORK» IS NOW A QUERY.
 *
 * ⚠️ THE RETURN SHAPE CHANGED from a bare array to a page. That is the point: a compliance
 * queue only grows, and the screen that rendered all of it got slower every week it was used.
 *
 * ⛔ AND `needsWork` IS SENT RATHER THAN FILTERED HERE. It is SIX of the eight stages, so it
 * cannot be a `status`, and filtering a PAGE on the client shows fewer rows than the page claims
 * beside a total that counts files the reader cannot see.
 */
export function listKycRecords(
  filter: ListKycRecordsFilter = {},
): Promise<Paginated<KycQueueRecord>> {
  const params = new URLSearchParams();
  if (filter.status) params.set("status", filter.status);
  if (filter.customerId) params.set("customerId", filter.customerId);
  if (filter.needsWork) params.set("needsWork", "true");
  if (filter.page) params.set("page", String(filter.page));
  const qs = params.toString();
  return apiGet(`/kyc-records${qs ? `?${qs}` : ""}`);
}

export function getKycRecord(kycId: string): Promise<KycRecord> {
  return apiGet(`/kyc-records/${kycId}`);
}

/** Part B §17 — what is holding this file, and whether it can be released. */
export type ScreeningHoldLevel = "NO_HOLD" | "REVIEW_REQUIRED" | "BLOCKED";

/** The closed set the api raises (`screening-hold.config.ts`). The words are the web's. */
export type ScreeningHoldCondition =
  | 'NEVER_SCREENED'
  | 'UNRESOLVED_SCREENING'
  | 'POTENTIAL_MATCH'
  | 'CONFIRMED_SANCTIONS_MATCH'
  | 'CONFIRMED_PEP_MATCH'
  | 'CONFIRMED_WATCHLIST_MATCH'
  | 'PENDING_MATCH_REVIEW'
  | 'IDENTITY_CHANGED_SINCE_SCREENING'
  | 'LIST_UPDATED_SINCE_SCREENING'
  | 'SCREENING_STALE';

export interface ScreeningHoldReason {
  condition: ScreeningHoldCondition;
  level: ScreeningHoldLevel;
  /** English, for the log and the audit trail — a `title` at most, never text a broker reads. */
  detail: string;
  /** MODULE 15 item 11 — `CHANGED` | `NOT_RECORDED`, on IDENTITY_CHANGED_SINCE_SCREENING only. */
  variant?: string;
  /** What the Arabic sentence needs: `outcomes`; `count`; `ageDays` and `limitDays`. */
  params?: Readonly<Record<string, string | number>>;
}

export interface ScreeningHoldRelease {
  id: string;
  level: string;
  conditions: string[];
  reason: string;
  releasedByUserId: string;
  releasedAt: string;
  workflow: string;
}

export interface ScreeningHoldView {
  kycRecordId: string;
  level: ScreeningHoldLevel;
  releasable: boolean;
  reasons: ScreeningHoldReason[];
  releases: ScreeningHoldRelease[];
  lastScreenedAt: string | null;
  configurationProblems: string[];
}

export function getScreeningHold(kycId: string): Promise<ScreeningHoldView> {
  return apiGet(`/kyc-records/${kycId}/screening-hold`);
}
