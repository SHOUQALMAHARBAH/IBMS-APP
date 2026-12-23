// Process 23-29 — Claim Notification + Registration + Documentation +
// Assessment + Follow-up + Settlement + Closure (backlog Part C #23-29, Domain
// C). Talks to apps/api's claim module: record a reported loss against a Policy
// (with coverage-at-loss-date validation), register it with the insurer +
// assign the adjuster (NOTIFIED -> REGISTERED), file the mandatory
// documentation (a per-claim-type checklist, first attach ->
// DOCUMENTATION_IN_PROGRESS), track the adjuster's survey / investigation,
// submit for insurer assessment (-> UNDER_ASSESSMENT, gated on the checklist),
// record the verdict (-> APPROVED | PARTIALLY_APPROVED | DECLINED), raise /
// resolve insurer non-response follow-up alerts, record the settlement's four
// distinct figures with a mandatory second approver for large / broker-processed
// payments (-> SETTLED), and formally close the claim once the client's payment
// receipt is confirmed (-> CLOSED, triggering a Loss Ratio recompute).

import { apiGet, apiPost } from '../auth/api-client';
import type { CombinedDutyActOnRecord } from '../../components/ui/CombinedDutyOnRecord';
import type { Paginated } from '../api/paginated';
import type { DiscardBlock } from '../discard/discard-api';

export const CLAIM_DOC_TYPE_OPTIONS = [
  'claim_form',
  'police_report',
  'medical_report',
  'photo',
  'invoice',
  'repair_estimate',
  'expert_report',
  'correspondence',
] as const;
export type ClaimDocType = (typeof CLAIM_DOC_TYPE_OPTIONS)[number];

export const CLAIM_DOC_CLASSIFICATION_OPTIONS = [
  'PUBLIC',
  'INTERNAL',
  'CONFIDENTIAL',
  'HIGHLY_CONFIDENTIAL',
] as const;
export type ClaimDocClassification =
  (typeof CLAIM_DOC_CLASSIFICATION_OPTIONS)[number];

export type ClaimStatus =
  | 'NOTIFIED'
  | 'REGISTERED'
  | 'DOCUMENTATION_IN_PROGRESS'
  | 'UNDER_ASSESSMENT'
  | 'APPROVED'
  | 'PARTIALLY_APPROVED'
  | 'DECLINED'
  | 'SETTLED'
  | 'CLOSED';

export const CLAIM_ASSESSMENT_OUTCOMES = [
  'APPROVED',
  'PARTIALLY_APPROVED',
  'DECLINED',
] as const;
export type ClaimAssessmentOutcome = (typeof CLAIM_ASSESSMENT_OUTCOMES)[number];

export interface ClaimStatusHistoryEntry {
  fromStatus: ClaimStatus | null;
  toStatus: ClaimStatus;
  changedByUserId: string;
  /**
   * WHO MOVED IT, BY NAME — owner message 66 §4's side panel.
   *
   * ⛔ `changedByUserId` beside it is a uuid and is NEVER rendered: the design system forbids an
   * internal id on a screen in as many words. NULL is a real state — a `User` can be deactivated
   * while the trail they wrote stands, and Process 27's nightly sweep writes some of these rows as
   * the system service account.
   */
  changedByName: string | null;
  changedAt: string;
}

export interface Claim {
  id: string;
  policyId: string;
  customerId: string;
  /** §W4 — whose claim this is, by name. Gated by this record's own read permission. */
  customerLegalName: string | null;
  policyNumber: string | null;
  insuranceLine: string;
  claimNumber: string | null;
  insurerClaimReference: string | null;
  status: ClaimStatus;
  lossDate: string;
  lossLocation: string | null;
  causeOfLoss: string | null;
  /** Row 7g — the reporting category, or null. */
  causeOfLossCode: string | null;
  estimatedLoss: string;
  isThirdPartyInvolved: boolean;
  isLargeClaim: boolean;
  classification: string;
  followUpAlertThresholdDays: number;
  thirdParty: {
    fullName: string | null;
    subrogationRecoveryFlag: boolean;
  } | null;
  adjuster: {
    name: string;
    firm: string | null;
    assignedAt: string;
    surveyCompletedAt: string | null;
    investigationCompletedAt: string | null;
  } | null;
  coverage: {
    scheduleId: string;
    effectiveFrom: string;
    effectiveTo: string | null;
  } | null;
  coverageResolvedAtLossDate: boolean;
  documents: {
    id: string;
    docType: ClaimDocType;
    category: string;
    classification: string;
    fileName: string;
    versionNumber: number;
    uploadedByUserId: string;
    createdAt: string;
  }[];
  documentChecklist: {
    docType: ClaimDocType;
    required: boolean;
    present: boolean;
  }[];
  documentationComplete: boolean;
  missingMandatoryDocuments: ClaimDocType[];
  assessment: {
    surveyCompletedAt: string | null;
    investigationCompletedAt: string | null;
    adjusterWorkComplete: boolean;
    readyForAssessment: boolean;
    outcome: ClaimAssessmentOutcome | null;
  };
  followUp: {
    followUpAlerts: {
      id: string;
      triggeredAt: string;
      resolvedAt: string | null;
    }[];
    followUpAlertOpen: boolean;
    followUpAlertThresholdDays: number;
    awaitingInsurerResponse: boolean;
    awaitingInsurerSince: string | null;
  };
  settlement: {
    estimatedLoss: string;
    approvedAmount: string | null;
    deductible: string | null;
    netSettlement: string | null;
    brokerProcessedPayment: boolean;
    approvedByUserId: string | null;
    secondApproverUserId: string | null;
    /**
     * Set when ONE person both recorded this settlement and gave the mandatory second approval, in an
     * office that declared COMBINED duty segregation and stated why. Null on every ordinary one.
     *
     * The card prints ` · second-approved` once an approver exists, and that claim is only true of a
     * two-person approval — the same half-truth the commission override had.
     */
    combinedDutyAct: CombinedDutyActOnRecord | null;
    secondApproverRequired: boolean;
    settled: boolean;
    clientPaymentConfirmedAt: string | null;
  } | null;
  closedAt: string | null;
  statusHistory: ClaimStatusHistoryEntry[];
  /**
   * «في هذه المرحلة منذ» — whole days since the last stage change, from the SERVER.
   *
   * ⛔ NEVER DERIVED HERE. The first version computed it from `statusHistory` on the screen and
   * `react-hooks/purity` refused the render: a `Date.now()` during render is impure and is a
   * hydration mismatch on a server-rendered page. The server is also where the leads pipeline's
   * equivalent lives, so the two screens cannot disagree about what a day is.
   */
  daysInStage: number;
  createdAt: string;
  updatedAt: string;
  /**
   * Set once this record was withdrawn as raised in error — null on every live one. The record STAYS in every
   * list; a surface that showed one without this block would read as a live record.
   */
  discard: DiscardBlock | null;
}

export interface RecordSettlementInput {
  approvedAmount: string;
  deductible: string;
  brokerProcessedPayment?: boolean;
}

export interface ClaimFollowUpScanResult {
  awaiting: number;
  due: number;
  raised: number;
  skippedAlreadyAlerted: number;
  autoResolved: number;
  failed: number;
}

export interface NotifyClaimInput {
  policyId: string;
  lossDate: string;
  causeOfLoss: string;
  /** Row 7g — optional: the narrative is what carries a cause nobody listed. */
  causeOfLossCode?: string;
  lossLocation?: string;
  estimatedLoss: string;
  isThirdPartyInvolved?: boolean;
  thirdParty?: {
    fullName?: string;
    contactDetails?: string;
    subrogationRecoveryFlag?: boolean;
  };
}

export interface RegisterClaimInput {
  insurerClaimReference: string;
  claimNumber?: string;
  adjuster: { name: string; firm?: string };
}

/** Scoped to one policy — bounded by construction, so the caller only ever
 *  wanted the rows. The endpoint returns the same paged envelope on every
 *  branch; unwrapping it here keeps that detail out of `ClaimSection`, exactly
 *  as `listPoliciesForOpportunity` does for policies. */
export async function listClaimsForPolicy(policyId: string): Promise<Claim[]> {
  const page: Paginated<Claim> = await apiGet(
    `/claims?policyId=${encodeURIComponent(policyId)}`,
  );
  return page.items;
}

/**
 * The claims QUEUE — every claim this caller may see, newest first.
 *
 * With no policy/customer scope the API returns what THIS caller is entitled
 * to: the whole claims book for a Claims Officer / Manager / Executive, and
 * only claims on customers they own for anyone else. The filtering happens in
 * the query, so the page window narrows matching rows rather than rows
 * scanned.
 */
/**
 * OWNER DECISION 166's STRIP, on claims (message 66 §4 · decision 187 ruling 4).
 *
 * ⚠️ THE SAME LITERAL THE SERVER RECOGNISES. `pipeline-stage-wire-value.test.ts` pins this
 * against the api's own `CLAIM_STAGE_ALL_OPEN` and `LEAD_STAGE_ALL_OPEN` by reading all four
 * files, because there is no shared package and a mismatch does not fail loudly — it makes the
 * default stage fall through to «no filter», which puts CLOSED claims back in the open list.
 */
export type ClaimStage = 'ALL_OPEN' | ClaimStatus;

/** Per stage, under the same filters minus the stage. Present on the QUEUE branch only. */
export interface ClaimQueuePage extends Paginated<Claim> {
  stageCounts?: Partial<Record<ClaimStatus, number>>;
}

export function listClaims(
  params: {
    stage?: ClaimStage;
    status?: ClaimStatus;
    search?: string;
    alertOpen?: boolean;
    page?: number;
    /* Walk finding M19 — the api has always taken it (`ListClaimsQueryDto.customerId`); this
       client simply could not ask. */
    customerId?: string;
  } = {},
): Promise<ClaimQueuePage> {
  const qs = new URLSearchParams();
  if (params.customerId) qs.set('customerId', params.customerId);
  if (params.stage) qs.set('stage', params.stage);
  if (params.status) qs.set('status', params.status);
  if (params.search) qs.set('search', params.search);
  if (params.alertOpen) qs.set('alertOpen', 'true');
  // Sent only past the first page, so the common request keeps the URL it has
  // always had and the server's own default decides the size.
  if (params.page) qs.set('page', String(params.page));
  const suffix = qs.toString();
  return apiGet(`/claims${suffix ? `?${suffix}` : ''}`);
}

/** One claim, by id. Visibility is the server's call: a claim outside this
 *  caller's book is a 404, never a filtered-empty success. */
export function getClaim(claimId: string): Promise<Claim> {
  return apiGet(`/claims/${encodeURIComponent(claimId)}`);
}

export function notifyClaim(input: NotifyClaimInput): Promise<Claim> {
  return apiPost('/claims', input);
}

export function registerClaim(
  claimId: string,
  input: RegisterClaimInput,
): Promise<Claim> {
  return apiPost(`/claims/${encodeURIComponent(claimId)}/registration`, input);
}

export interface ClaimDocumentInput {
  docType: ClaimDocType;
  classification: ClaimDocClassification;
  fileName: string;
  storageRef: string;
}

export function attachClaimDocuments(
  claimId: string,
  documents: ClaimDocumentInput[],
): Promise<Claim> {
  return apiPost(`/claims/${encodeURIComponent(claimId)}/documents`, {
    documents,
  });
}

export interface AdjusterProgressInput {
  surveyCompletedAt?: string;
  investigationCompletedAt?: string;
}

/** Process 26 — stamp the loss adjuster's survey / investigation completion
 * (write-once per field). */
export function recordAdjusterProgress(
  claimId: string,
  input: AdjusterProgressInput,
): Promise<Claim> {
  return apiPost(
    `/claims/${encodeURIComponent(claimId)}/assessment/adjuster-progress`,
    input,
  );
}

/** Process 26 — submit the claim to the insurer for assessment
 * (DOCUMENTATION_IN_PROGRESS -> UNDER_ASSESSMENT). Gated server-side on the
 * mandatory-document checklist being complete. */
export function submitClaimForAssessment(claimId: string): Promise<Claim> {
  return apiPost(
    `/claims/${encodeURIComponent(claimId)}/assessment/submit`,
    {},
  );
}

/** Process 26 — record the insurer's verdict (UNDER_ASSESSMENT -> APPROVED |
 * PARTIALLY_APPROVED | DECLINED). */
export function decideClaimAssessment(
  claimId: string,
  outcome: ClaimAssessmentOutcome,
): Promise<Claim> {
  return apiPost(
    `/claims/${encodeURIComponent(claimId)}/assessment/decision`,
    { outcome },
  );
}

/** Process 27 — run the insurer non-response follow-up sweep now (otherwise
 * nightly). Returns counts only. */
export function runClaimFollowUpSweep(): Promise<ClaimFollowUpScanResult> {
  return apiPost('/claims/follow-up-sweep', {});
}

/** Process 27 — manually resolve an open follow-up alert (the claim's status
 * is not touched). */
export function resolveClaimFollowUpAlert(
  claimId: string,
  alertId: string,
): Promise<Claim> {
  return apiPost(
    `/claims/${encodeURIComponent(claimId)}/follow-up-alerts/${encodeURIComponent(
      alertId,
    )}/resolve`,
    {},
  );
}

/** Process 28 — record the settlement's four distinct figures (first
 * approver). Settles the claim straight through unless a second approver is
 * required. */
export function recordClaimSettlement(
  claimId: string,
  input: RecordSettlementInput,
): Promise<Claim> {
  return apiPost(
    `/claims/${encodeURIComponent(claimId)}/settlement`,
    input,
  );
}

/** Process 28 — the mandatory second approval (never the first approver). */
export function secondApproveClaimSettlement(
  claimId: string,
  /**
   * Part 4 — sent only when the approver IS the maker and the office has declared COMBINED mode. Omitted on
   * every ordinary two-person approval, which sends the same body it always did.
   */
  combinedDutyReason?: string,
): Promise<Claim> {
  return apiPost(
    `/claims/${encodeURIComponent(claimId)}/settlement/second-approve`,
    combinedDutyReason ? { combinedDutyReason } : {},
  );
}

export interface CloseClaimInput {
  /** required to close a SETTLED claim (the client's receipt of the settlement
   * payment); omit for a DECLINED claim. */
  clientPaymentConfirmedAt?: string;
}

/** Process 29 — formal closure. `SETTLED → CLOSED` once the client's payment
 * receipt is confirmed; `DECLINED → CLOSED` directly. Triggers a Loss Ratio
 * recompute for the policy. */
export function closeClaim(
  claimId: string,
  input: CloseClaimInput = {},
): Promise<Claim> {
  return apiPost(`/claims/${encodeURIComponent(claimId)}/closure`, input);
}
