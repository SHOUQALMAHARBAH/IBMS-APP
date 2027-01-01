// Process 67 — Procurement (backlog Part C #67, Domain H). Calls apps/api's
// /vendors routes. The four vendor.* codes (vendor.manage, since split). The backlog names no
// purchase-request model — this is a general Vendor record, `vendorType:
// 'other'` for the non-insurance procurement use case #67 covers.
//
// Process 71 — Vendor Management (backlog Part C #71) extends the SAME
// routes with risk tiering, the annual-review action, termination + access
// revocation, and Data Processing Agreements. `dpa.approve` (DPO only)
// gates the DPO-approval step; everything else is under the `vendor.*` code for its action.

import type { CombinedDutyActOnRecord } from '../../components/ui/CombinedDutyOnRecord';
import { apiGet, apiPatch, apiPost } from "../auth/api-client";
import type { AgreementClause } from './vendor-relationship-api';

export const RISK_TIERS = ["low", "medium", "high"] as const;
export type RiskTier = (typeof RISK_TIERS)[number];

export interface DataProcessingAgreement {
  id: string;
  vendorId: string;
  signedAt: string | null;
  assessedByUserId: string | null;
  dpoApprovedByUserId: string | null;
  /* Item 4(a) — the two people, resolved by the api through decision 48's resolver. BOTH, not only
   * the approver: a DPA's approval is a maker/checker decision, and a reader cannot see that two
   * people were involved from one name. NULL means no such account (or, for the assessor, none
   * recorded), never the uuid. */
  assessedByName: string | null;
  dpoApprovedByName: string | null;
  /**
   * Part 4 step 5 — present when ONE person both assessed the processor and DPO-approved the agreement,
   * in an office that declared COMBINED. A DPA is what makes a third party lawful to send personal data
   * to at all, so whether two people agreed belongs on the record and not only in the report.
   */
  combinedDutyAct: CombinedDutyActOnRecord | null;
  expiresAt: string | null;
  /** PRIV-STD-04, annex A — what the signed paper holds, what it lacks, and why it was taken so. */
  clauses: AgreementClause[];
  missingClauses: AgreementClause[];
  missingClausesReason: string | null;
  document: { fileName: string } | null;
}

/** The reasons the api can give. Mirrors `DATA_SHARE_NOT_READY_REASONS` in
 *  `apps/api/src/modules/supporting-operations/vendor.config.ts`, compared at test time. */
export const DATA_SHARE_NOT_READY_REASONS = [
  'RISK_TIER_NOT_ASSIGNED',
  'NO_SIGNED_DPA',
  'DPO_HAS_NOT_APPROVED',
  'VENDOR_TERMINATED',
  'VENDOR_ASSESSMENT_REFUSED',
] as const;
export type DataShareNotReadyReason =
  (typeof DATA_SHARE_NOT_READY_REASONS)[number];

export interface DataShareReadiness {
  vendorId: string;
  riskTier: RiskTier | null;
  ready: boolean;
  /**
   * 🔴 OWNER DECISION 178/180 — CODES, never prose.
   *
   * This was `string[]` and carried the api's own ENGLISH sentences, which `/vendors/[id]`
   * rendered inside an Arabic frame. The union is CLOSED so `DATA_SHARE_REASON_LABEL_KEY` below
   * is a `Record<…>`: a reason added on the api with no sentence here is a COMPILE error rather
   * than a blank line on a broker's screen (decision 148's rule).
   *
   * ⚠️ Mirrored rather than imported — `apps/web` does not depend on `apps/api`.
   * `vendor-readiness-codes.test.ts` reads BOTH sources and compares them, which is the shape
   * `email-gap-code.test.ts` established for exactly this.
   */
  reasons: DataShareNotReadyReason[];
}

export const VENDOR_TYPES = [
  "insurer",
  "reinsurer",
  "loss_adjuster",
  "it_cloud",
  "printing_archiving",
  "marketing_call_centre",
  "other",
] as const;
export type VendorType = (typeof VENDOR_TYPES)[number];

export interface Vendor {
  id: string;
  name: string;
  vendorType: string;
  riskTier: string | null;
  annualReviewDueAt: string | null;
  terminationDataReturnConfirmedAt: string | null;
  accessRevokedAt: string | null;
  createdAt: string;
}

/** `search` — Part F item #6 — bilingual full-text search over name. */
export function listVendors(
  vendorType?: string,
  search?: string,
): Promise<Vendor[]> {
  const params = new URLSearchParams();
  if (vendorType) params.set("vendorType", vendorType);
  if (search) params.set("search", search);
  const qs = params.toString();
  return apiGet(`/vendors${qs ? `?${qs}` : ""}`);
}

export function getVendor(id: string): Promise<Vendor> {
  return apiGet(`/vendors/${id}`);
}

export function createVendor(input: {
  name: string;
  vendorType: VendorType;
  /** Module 5 Part 2 — the office's insurer record this vendor row IS. Only with `insurer`. */
  insurerId?: string;
}): Promise<Vendor> {
  return apiPost("/vendors", input);
}

export function updateVendor(
  id: string,
  input: { name?: string; vendorType?: VendorType },
): Promise<Vendor> {
  return apiPatch(`/vendors/${id}`, input);
}

export function setVendorRiskTier(
  id: string,
  riskTier: RiskTier,
): Promise<Vendor> {
  return apiPatch(`/vendors/${id}/risk-tier`, { riskTier });
}

/**
 * ROW 29 — THE ATTESTATION IS THE CALLER'S NOW, NOT THIS FUNCTION'S. Changed 2026-11-06.
 *
 * This hardcoded `confirmDataReturnOrDestruction: true`. `TerminateVendorDto`'s own comment says
 * what that flag is: *"there is no automated verification that a vendor actually returned or
 * destroyed the data it held, so this is a deliberate, conscious attestation by the officer
 * terminating the relationship, not a system-verified fact."* The web was signing it for them —
 * one click, no checkbox, no reason, and the record then said an officer had attested.
 *
 * Making it a REQUIRED parameter does not by itself obtain the attestation, and this comment does
 * not pretend otherwise. What it does is make the obligation impossible to inherit by accident: a
 * second caller (a bulk termination, a different screen) can no longer get a signed declaration for
 * free, and every call site now names the value it is asserting.
 *
 * **WHAT IS STILL OWED, AND IT IS A SENTENCE: the screen has no checkbox, because no shipping
 * Arabic says this.** Measured 2026-11-06: nothing in `apps/web/lib/i18n/translations/` carries an
 * attestation label of this kind. The one call site below therefore still passes `true`, which is
 * the unchanged behaviour, and the control is recorded as owed rather than invented — the
 * declaration a person signs is the owner's words and nobody else's.
 */
export function terminateVendor(
  id: string,
  confirmDataReturnOrDestruction: boolean,
  returnProofPaperId?: string,
): Promise<Vendor> {
  return apiPost(`/vendors/${id}/terminate`, {
    confirmDataReturnOrDestruction,
    ...(returnProofPaperId ? { returnProofPaperId } : {}),
  });
}

export function revokeVendorAccess(id: string): Promise<Vendor> {
  return apiPost(`/vendors/${id}/revoke-access`);
}

export function getVendorDataShareReadiness(
  id: string,
): Promise<DataShareReadiness> {
  return apiGet(`/vendors/${id}/data-share-readiness`);
}

export function listVendorDpas(
  vendorId: string,
): Promise<DataProcessingAgreement[]> {
  return apiGet(`/vendors/${vendorId}/data-processing-agreements`);
}

export function createVendorDpa(
  vendorId: string,
): Promise<DataProcessingAgreement> {
  return apiPost(`/vendors/${vendorId}/data-processing-agreements`);
}

export function signDpa(
  id: string,
  input: {
    paperId: string;
    signedOn: string;
    expiresOn?: string;
    clauses: readonly AgreementClause[];
    missingClausesReason?: string;
  },
): Promise<DataProcessingAgreement> {
  return apiPost(`/data-processing-agreements/${id}/sign`, input);
}

export function dpoApproveDpa(
  id: string,
  /**
   * Part 4 — sent only when the approver IS the maker and the office has declared COMBINED mode. Omitted on
   * every ordinary two-person approval, which sends the same body it always did.
   */
  combinedDutyReason?: string,
): Promise<DataProcessingAgreement> {
  return apiPost(
    `/data-processing-agreements/${id}/dpo-approve`,
    combinedDutyReason ? { combinedDutyReason } : {},
  );
}
