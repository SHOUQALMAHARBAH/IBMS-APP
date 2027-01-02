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

import {
  apiDelete,
  apiFetchBlob,
  apiGet,
  apiPost,
  apiPostFormData,
  apiPut,
} from '../auth/api-client';
import type { HandedPackage } from '../handed-package';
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

/**
 * MODULE 10 («قرارات ٩ تشرين الأول» رقم ٤٣) — the six LIGHT states a claim moves through now. The eight
 * older words below stay in the type because the status HISTORY keeps them: a claim recorded
 * before the change still reads «مسوّاة» in its trail.
 */
export const LIGHT_CLAIM_STATES = [
  'REPORTED',
  'SENT_TO_COMPANY',
  'COMPANY_ASKED_FOR_PAPERS',
  'COMPANY_DECIDED',
  'CUSTOMER_TOLD',
  'CLOSED',
] as const;
export type LightClaimState = (typeof LIGHT_CLAIM_STATES)[number];

export type ClaimStatus =
  | LightClaimState
  | 'NOTIFIED'
  | 'REGISTERED'
  | 'DOCUMENTATION_IN_PROGRESS'
  | 'UNDER_ASSESSMENT'
  | 'APPROVED'
  | 'PARTIALLY_APPROVED'
  | 'DECLINED'
  | 'SETTLED';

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
  /**
   * MODULE 10 — what the office follows. ⚠️ OPTIONAL ON THE WIRE: a fixture or an older payload
   * without it must not take a page down, so every reader goes through `claim.follow?.x ?? …`.
   */
  follow?: ClaimFollowFacts;
  /** What was claimed, what the company agreed to and paid, and what is left of its decision. */
  money?: {
    claimed: string;
    agreed: string | null;
    received: string;
    left: string | null;
    aboveClaimed: boolean;
  };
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
    /** MODULE 10 — only the reader's own claims / only claims the company is late on. */
    responsible?: 'me';
    late?: boolean;
  } = {},
): Promise<ClaimQueuePage> {
  const qs = new URLSearchParams();
  if (params.customerId) qs.set('customerId', params.customerId);
  if (params.responsible) qs.set('responsible', params.responsible);
  if (params.late) qs.set('late', 'true');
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

/*
 * `runClaimFollowUpSweep` is gone with its button (module 13 part 0 item 5): the alert the
 * sweep raises is shown on no screen since decision 229 answer 12. The api's sweep route stays for
 * the nightly job and is declared in `unreachable-routes.py` as a route with no button — and
 * ⚠️ its path is not spelled here, because that gate reads this file and would count a comment
 * as a caller.
 */

/*
 * ⛔ NO HELPER FOR `POST /claims/:id/follow-up-alerts/:alertId/resolve`, on purpose. Owner
 * decision 229 answer 12 took the old follow-up alert and its «حلّ» button off the screens (its
 * rows stay as history), and `unreachable-routes.py` declares the route in `CLOSED_BY_A_RULING`
 * and fails if web code addresses it again.
 */

// ─────────────────────────────────────────────────────────────────────────────────────────────
// MODULE 10 — FOLLOWING A CLAIM («قرارات ٩ تشرين الأول» رقم ٤٣ and owner decision 223).
//
// The office reports the claim, sends it to the company, records what the company asked for and
// what it decided, tells the customer, and closes. ⛔ No assessment, no approval, no settlement:
// those routes answer a named refusal now and this client does not call them.
// ─────────────────────────────────────────────────────────────────────────────────────────────

export const CLAIM_DECISION_KINDS = [
  'APPROVED',
  'PARTIALLY_APPROVED',
  'REFUSED',
] as const;
export type ClaimDecisionKind = (typeof CLAIM_DECISION_KINDS)[number];

export const CLAIM_NOTICE_CHANNELS = [
  'PHONE',
  'IN_PERSON',
  'EMAIL',
  'TEXT_MESSAGE',
  'WHATSAPP',
  'LETTER',
] as const;
export type ClaimNoticeChannel = (typeof CLAIM_NOTICE_CHANNELS)[number];

/**
 * The means a reader is OFFERED. WhatsApp is not an approved means of telling a customer
 * (owner decision 132), so it is in the type — a notice recorded before the refusal still has
 * a label — and in no choice; the api refuses it by name.
 */
export const CLAIM_NOTICE_CHANNELS_OFFERED: readonly ClaimNoticeChannel[] =
  CLAIM_NOTICE_CHANNELS.filter((c) => c !== 'WHATSAPP');

export const CLAIM_LINE_FAMILIES = [
  'motor',
  'property',
  'medical',
  'liability',
  'marine',
  'other',
] as const;
export type ClaimLineFamily = (typeof CLAIM_LINE_FAMILIES)[number];

export type ClaimNextStep =
  | 'SEND_TO_COMPANY'
  | 'AWAIT_COMPANY'
  | 'COMPLETE_PAPERS'
  | 'RECORD_DECISION_AS_ARRIVED'
  | 'RECORD_NEW_DECISION'
  | 'TELL_CUSTOMER'
  | 'CLOSE';

export interface ClaimDecision {
  id: string;
  decision: ClaimDecisionKind;
  decidedOn: string;
  approvedAmount: string | null;
  /** How the approved money is paid; null on a refusal and on a decision older than the question. */
  moneyThroughOffice?: boolean | null;
  companyReason: string | null;
  hasPaper: boolean;
  paperFileName: string | null;
  /** Marked medical when uploaded; absent on a payload older than the field. */
  paperIsMedical?: boolean;
  inForce: boolean;
  correctsDecisionId: string | null;
  correctionReason: string | null;
  recordedByName: string | null;
  recordedAt: string;
}

export interface ClaimReopening {
  reason: string;
  closedReason: string | null;
  closedWithoutTellingCustomer: boolean;
  reopenedByName: string | null;
  reopenedAt: string;
}

export interface ClaimNotice {
  id: string;
  decisionId: string;
  toldByName: string | null;
  toldAt: string;
  channel: ClaimNoticeChannel;
  whatWasTold: string;
  recordedAt: string;
}

export interface ClaimFollowFacts {
  insurerId: string;
  insurerLegalName: string;
  insurerLegalNameAr: string | null;
  /** Null on a claim recorded before module 10: nobody is guessed. */
  responsible: { userId: string; name: string | null } | null;
  responsibleChanges: {
    fromName: string | null;
    toName: string | null;
    reason: string;
    changedByName: string | null;
    changedAt: string;
  }[];
  statusBeforeModule10: ClaimStatus | null;
  sentToCompanyOn: string | null;
  papersCompleteOn: string | null;
  papersEvents: {
    kind: 'ASKED' | 'COMPLETE';
    onDate: string;
    note: string | null;
    recordedByName: string | null;
    recordedAt: string;
  }[];
  responsePeriodDays: number;
  responsePeriodSource: string | null;
  late: boolean;
  lateSince: string | null;
  daysWaiting: number | null;
  decisions: ClaimDecision[];
  decisionInForce: ClaimDecision | null;
  notices: ClaimNotice[];
  customerToldOfDecisionInForce: boolean;
  closedReason: string | null;
  /** Decision 229 answer 5 — closed with a written reason; the customer could not be reached. */
  closedWithoutTellingCustomer?: boolean;
  /** Decision 231 — each reopening, with the closure it undid. */
  reopenings?: ClaimReopening[];
  nextStep: ClaimNextStep | null;
}

export interface ClaimPaper {
  id: string;
  title: string;
  fileName: string;
  isMedical: boolean;
  hasFile: boolean;
  /** False for a medical paper when this reader does not hold its code. */
  canOpen: boolean;
  requiredPaperId: string | null;
  uploadedAt: string;
}

export interface ClaimMotorReferenceRow {
  code: string;
  name: string | null;
  kind: string;
  value: string | null;
  sourceReference: string | null;
}

export interface ClaimFile {
  claim: Claim;
  decisionPeriod: {
    /** False on a line the vehicle-claims instructions do not cover: nothing is counted there.
     *  Optional on the wire — a fixture with an older body must not take the page down. */
    applies?: boolean;
    days: number | null;
    papersCompleteOn: string | null;
    lastDay: string | null;
    daysElapsed: number | null;
    passed: boolean;
    sourceReference: string | null;
  };
  stale: { limitDays: number | null; isStale: boolean };
  papers: {
    lineFamily: string;
    required: {
      id: string;
      title: string;
      isMedical: boolean;
      received: boolean;
    }[];
    missing: number;
    uploaded: ClaimPaper[];
  };
  adjuster: {
    name: string;
    firm: string | null;
    licenceNumber: string | null;
    licenceExpiresOn: string | null;
    licenceExpired: boolean;
  } | null;
  motorReference: ClaimMotorReferenceRow[] | null;
  /**
   * Decision 229 answer 11 — the customer's phone and e-mail, sent ONLY to a holder of
   * `claim.customer.inform`; `null` (or absent) for everybody else.
   */
  customerContact?: { phone: string | null; email: string | null } | null;
}

// Each path below is written WHOLE, as a template the `unreachable-routes` gate can read: a
// helper that joins a claim id to a tail hid eleven reachable routes from it.

/** The claim with everything the record page shows. */
export function getClaimFile(claimId: string): Promise<ClaimFile> {
  return apiGet(`/claims/${encodeURIComponent(claimId)}/file`);
}

export function sendClaimToCompany(
  claimId: string,
  input: {
    sentOn: string;
    insurerClaimReference?: string;
    /** Module 4 — why it goes on after the mandate was withdrawn. */
    mandateReason?: string;
  },
): Promise<Claim> {
  return apiPost(`/claims/${encodeURIComponent(claimId)}/sent`, input);
}

export function recordClaimPapersAsked(
  claimId: string,
  input: { askedOn: string; note: string },
): Promise<Claim> {
  return apiPost(`/claims/${encodeURIComponent(claimId)}/papers-asked`, input);
}

export function recordClaimPapersComplete(
  claimId: string,
  input: { completeOn: string; note?: string },
): Promise<Claim> {
  return apiPost(
    `/claims/${encodeURIComponent(claimId)}/papers-complete`,
    input,
  );
}

export function uploadClaimPaper(
  claimId: string,
  input: { title: string; requiredPaperId?: string; isMedical?: boolean },
  file: File,
): Promise<unknown> {
  const form = new FormData();
  form.append('title', input.title);
  if (input.requiredPaperId)
    form.append('requiredPaperId', input.requiredPaperId);
  if (input.isMedical) form.append('isMedical', 'true');
  form.append('file', file);
  return apiPostFormData(`/claims/${encodeURIComponent(claimId)}/papers`, form);
}

export function downloadClaimPaper(
  claimId: string,
  paperId: string,
): Promise<Blob> {
  return apiFetchBlob(
    `/claims/${encodeURIComponent(claimId)}/papers/${encodeURIComponent(paperId)}/file`,
  );
}

/** ط٢٠٢ — the chosen papers in one locked file for the company, and its password, answered once. */
export function downloadClaimCompanyPackage(
  claimId: string,
  paperIds: string[],
): Promise<HandedPackage> {
  return apiPost(`/claims/${encodeURIComponent(claimId)}/company-package`, {
    paperIds,
  });
}

export interface RecordClaimDecisionInput {
  /** Module 4 — why the money is followed without a collection mandate. */
  mandateReason?: string;
  decision: ClaimDecisionKind;
  decidedOn: string;
  approvedAmount?: string;
  moneyThroughOffice?: boolean;
  companyReason?: string;
  correctsDecisionId?: string;
  correctionReason?: string;
  /** The company's paper carries medical detail. */
  paperIsMedical?: boolean;
}

/** The company's decision as it arrived; `file` is its paper, when there is one. */
export function recordClaimDecision(
  claimId: string,
  input: RecordClaimDecisionInput,
  file: File | null,
): Promise<Claim> {
  const form = new FormData();
  form.append('decision', input.decision);
  form.append('decidedOn', input.decidedOn);
  if (input.approvedAmount) form.append('approvedAmount', input.approvedAmount);
  if (input.moneyThroughOffice !== undefined)
    form.append('moneyThroughOffice', String(input.moneyThroughOffice));
  if (input.companyReason) form.append('companyReason', input.companyReason);
  if (input.mandateReason) form.append('mandateReason', input.mandateReason);
  if (input.correctsDecisionId)
    form.append('correctsDecisionId', input.correctsDecisionId);
  if (input.correctionReason)
    form.append('correctionReason', input.correctionReason);
  if (file) form.append('file', file);
  if (file && input.paperIsMedical) form.append('paperIsMedical', 'true');
  return apiPostFormData(
    `/claims/${encodeURIComponent(claimId)}/company-decisions`,
    form,
  );
}

export function downloadClaimDecisionPaper(
  claimId: string,
  decisionId: string,
): Promise<Blob> {
  return apiFetchBlob(
    `/claims/${encodeURIComponent(claimId)}/company-decisions/${encodeURIComponent(decisionId)}/paper`,
  );
}

export function tellClaimCustomer(
  claimId: string,
  input: { toldAt: string; channel: ClaimNoticeChannel; whatWasTold: string },
): Promise<Claim> {
  return apiPost(
    `/claims/${encodeURIComponent(claimId)}/customer-notices`,
    input,
  );
}

export function reassignClaim(
  claimId: string,
  input: { toUserId: string; reason: string },
): Promise<Claim> {
  return apiPost(`/claims/${encodeURIComponent(claimId)}/responsible`, input);
}

export function recordClaimAdjuster(
  claimId: string,
  input: {
    name: string;
    firm?: string;
    licenceNumber?: string;
    licenceExpiresOn?: string;
  },
): Promise<unknown> {
  return apiPut(`/claims/${encodeURIComponent(claimId)}/adjuster`, input);
}

/** Closing. A claim not yet decided needs the reason; a decided one needs the customer told. */
export function closeClaim(
  claimId: string,
  input: { reason?: string; customerNotReached?: boolean } = {},
): Promise<Claim> {
  return apiPost(`/claims/${encodeURIComponent(claimId)}/closure`, input);
}

/** Decision 231 — a closed claim is opened again with a written reason. */
export function reopenClaim(
  claimId: string,
  input: { reason: string },
): Promise<Claim> {
  return apiPost(`/claims/${encodeURIComponent(claimId)}/reopening`, input);
}

// ─── The office's own claim settings ─────────────────────────────────────────────────────────

export interface ClaimRequiredPaper {
  id: string;
  title: string;
  isMedical: boolean;
}

export interface ClaimRequiredPaperGroup {
  lineFamily: ClaimLineFamily;
  papers: ClaimRequiredPaper[];
}

export function listClaimRequiredPapers(): Promise<ClaimRequiredPaperGroup[]> {
  return apiGet('/claim-settings/required-papers');
}

export function addClaimRequiredPaper(input: {
  lineFamily: ClaimLineFamily;
  title: string;
  isMedical: boolean;
}): Promise<ClaimRequiredPaper> {
  return apiPost('/claim-settings/required-papers', input);
}

export function retireClaimRequiredPaper(id: string): Promise<unknown> {
  return apiDelete(`/claim-settings/required-papers/${encodeURIComponent(id)}`);
}

export function getClaimStaleLimit(): Promise<{ days: number | null }> {
  return apiGet('/claim-settings/stale-limit');
}

export function setClaimStaleLimit(
  days: number | null,
): Promise<{ days: number | null }> {
  return apiPut('/claim-settings/stale-limit', { days });
}

export interface ClaimAssignableUser {
  id: string;
  fullName: string;
  openClaims: number;
}

/** Active employees a claim may pass to, with the open claims each already carries. */
export function listClaimAssignableUsers(): Promise<ClaimAssignableUser[]> {
  return apiGet('/claim-settings/assignable-users');
}

export interface ClaimHolder extends ClaimAssignableUser {
  isActive: boolean;
  /** MODULE 16 item 1 — open customer requests: they move in the same hand-over. */
  openRequests: number;
}

/** Everyone holding an open claim or an open request, an employee who left included. */
export function listOpenClaimHolders(): Promise<ClaimHolder[]> {
  return apiGet('/claim-settings/open-claim-holders');
}

export function handOverClaims(input: {
  fromUserId: string;
  toUserId: string;
  reason: string;
}): Promise<{
  moved: number;
  remaining: number;
  requestsMoved: number;
  requestsRemaining: number;
}> {
  return apiPost('/claim-settings/hand-over', input);
}
