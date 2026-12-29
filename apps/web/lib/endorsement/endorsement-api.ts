// Process 22 — Endorsement Management (backlog Part C #22, Domain B). Talks to
// apps/api's endorsement module (endorsement.controller.ts): raise a
// positive/negative mid-term endorsement or a cancellation on an ACTIVE
// policy, walk it to the insurer, calculate the premium adjustment (which
// auto-creates the tied commission reversal + a maker/checker refund for a
// return premium), apply it (opening a NEW coverage-schedule version), and
// notify the client.

import { apiGet, apiPost } from '../auth/api-client';
import type { DiscardBlock } from '../discard/discard-api';

export type EndorsementStatus =
  | 'REQUESTED'
  | 'SUBMITTED_TO_INSURER'
  | 'INSURER_CONFIRMED'
  | 'FINANCIAL_ADJUSTMENT_CALCULATED'
  | 'REFUND_APPROVAL_PENDING'
  | 'APPLIED'
  | 'CLIENT_NOTIFIED';

export const ENDORSEMENT_CHANGE_TYPE_OPTIONS = [
  'add_vehicle',
  'remove_vehicle',
  'add_employee',
  'remove_employee',
  'address_change',
  'sum_insured_increase',
  'add_location',
  'change_beneficiary',
  'coverage_amendment',
] as const;
export type EndorsementChangeType =
  (typeof ENDORSEMENT_CHANGE_TYPE_OPTIONS)[number];

/**
 * OWNER DECISION 153 §٢ rows ١٤-أ and ١٤-ب — «تناسبي» · «المدة القصيرة».
 *
 * ⚠️ A `label` HERE was the whole defect: this file is under `lib/`, so the screens' English
 * sweep never looked at it, and the two words reached a `<option>` on an Arabic screen as
 * written. The option carries a KEY now and the screen translates it, so the one place a
 * reader can change the word is the dictionary.
 */
export const CANCELLATION_BASIS_OPTIONS = [
  { value: 'pro_rata', labelKey: 'endorsementBasisProRata' },
  { value: 'short_period', labelKey: 'endorsementBasisShortPeriod' },
] as const;
export type CancellationBasis =
  (typeof CANCELLATION_BASIS_OPTIONS)[number]['value'];

export interface Endorsement {
  id: string;
  policyId: string;
  customerId: string;
  type: 'POSITIVE' | 'NEGATIVE';
  changeType: string;
  status: EndorsementStatus;
  premiumAdjustment: string;
  /** The day its terms begin (module 7 item 11). */
  effectiveFrom?: string | null;
  newBeneficiaries?: {
    fullName: string;
    address: string | null;
    /** Absent on an endorsement written before decision 241/4. */
    sharePercent?: string | null;
  }[];
  requestedByUserId: string;
  submittedToInsurerAt: string | null;
  insurerConfirmedAt: string | null;
  financialAdjustmentCalculatedAt: string | null;
  appliedAt: string | null;
  clientNotifiedAt: string | null;
  cancellation: {
    reason: string;
    basis: string;
    returnPremium: string;
    clientNotifiedAt: string | null;
  } | null;
  refund: {
    id: string;
    /**
     * Part 4 step 5 — the declared combined-duty act, when one person raised AND approved this refund in an
     * office that has declared COMBINED mode. Null on every ordinary approval, which is every one today.
     */
    combinedDutyAct: {
      id: string;
      at: string;
      actorUserId: string;
      reason: string;
      pair: string;
      roles: string[];
      hatAmbiguous: boolean;
    } | null;
    amount: string;
    reason: string;
    raisedByUserId: string;
    approvedByUserId: string | null;
    /** The approver's name, or null when nobody approved it or the account is gone. */
    approvedByName?: string | null;
    approvalThresholdMatrixLevel: string | null;
    paidAt: string | null;
    needsApproval: boolean;
  } | null;
  commissionReversal: { amount: string } | null;
  scheduleVersioned: boolean;
  createdAt: string;
  /**
   * Set once this record was withdrawn as raised in error — null on every live one. The record STAYS in every
   * list; a surface that showed one without this block would read as a live record.
   */
  discard: DiscardBlock | null;
}

export interface RequestEndorsementInput {
  type: 'POSITIVE' | 'NEGATIVE';
  changeType: EndorsementChangeType;
  premiumAmount: string;
  effectiveFrom: string;
  /** Module 4 — why this act goes on without a mandate; the server records it. */
  mandateReason?: string;
  /** Module 7 item 10 — only on `change_beneficiary`. */
  newBeneficiaries?: {
    fullName: string;
    address?: string;
    sharePercent?: string;
  }[];
  /** The customer's written notice, uploaded first. */
  noticePaperId?: string;
  targetCoverage?: {
    limits: Record<string, unknown>;
    sumsInsured: Record<string, unknown>;
    namedPerils?: string[];
    extensions?: string[];
  };
}

export interface RequestCancellationInput {
  reason: string;
  basis: CancellationBasis;
  effectiveFrom: string;
  /** Module 4 — why this act goes on without a mandate; the server records it. */
  mandateReason?: string;
}

export function listEndorsementsForPolicy(
  policyId: string,
): Promise<Endorsement[]> {
  return apiGet(`/policies/${encodeURIComponent(policyId)}/endorsements`);
}

export function requestEndorsement(
  policyId: string,
  input: RequestEndorsementInput,
): Promise<Endorsement> {
  return apiPost(
    `/policies/${encodeURIComponent(policyId)}/endorsements`,
    input,
  );
}

export function requestCancellation(
  policyId: string,
  input: RequestCancellationInput,
): Promise<Endorsement> {
  return apiPost(
    `/policies/${encodeURIComponent(policyId)}/cancellation`,
    input,
  );
}

export function advanceEndorsement(id: string): Promise<Endorsement> {
  return apiPost(`/endorsements/${encodeURIComponent(id)}/advance`, {});
}

export function calculateEndorsementAdjustment(
  id: string,
  premiumAmount?: string,
): Promise<Endorsement> {
  return apiPost(
    `/endorsements/${encodeURIComponent(id)}/calculate-adjustment`,
    premiumAmount ? { premiumAmount } : {},
  );
}

/**
 * `screeningWarningReason` — module 12 leftovers (decision 235/3): what the employee wrote when
 * he was shown that this customer's screening is not valid and went on. Sent only then.
 */
export function applyEndorsement(
  id: string,
  screeningWarningReason?: string,
): Promise<Endorsement> {
  return apiPost(
    `/endorsements/${encodeURIComponent(id)}/apply`,
    screeningWarningReason ? { screeningWarningReason } : {},
  );
}

export function approveEndorsementRefund(
  refundId: string,
  /**
   * Part 4 — required only when the approver IS the raiser and the office has declared COMBINED mode. Omitted
   * on every ordinary two-person approval, which sends no body at all and behaves exactly as before.
   */
  combinedDutyReason?: string,
): Promise<Endorsement> {
  return apiPost(
    `/refunds/${encodeURIComponent(refundId)}/approve`,
    combinedDutyReason ? { combinedDutyReason } : {},
  );
}

/**
 * Is there a refund here that can actually be PAID?
 *
 * Exported and tested rather than inlined in the button, for the reason `needsCombinedDutyDeclaration` is:
 * the condition decides whether money can leave the office, and three separate facts have to agree. A
 * condition of that kind written inside JSX is a condition nothing can observe.
 *
 * Three facts, each with a reason:
 *   - a refund EXISTS (a positive endorsement produces none);
 *   - it is UNPAID (`paidAt`), so the button does not reappear after a payment — the service refuses a
 *     second attempt with a 409 regardless, because a status-conditional write is the real guard and a
 *     disabled button is only a courtesy;
 *   - it is APPROVED, or was cleared below the value threshold. That second branch matters: a
 *     below-threshold refund is auto-cleared with `approvedByUserId` left NULL and `needsApproval` false,
 *     so testing only for an approver would make every small refund unpayable.
 */
export function refundIsPayable(
  refund: Endorsement['refund'],
): refund is NonNullable<Endorsement['refund']> {
  if (refund === null) return false;
  if (refund.paidAt !== null) return false;
  return refund.approvedByUserId !== null || !refund.needsApproval;
}

/**
 * Pay an approved refund: stamps `paidAt` and books the client-funds `out` movement in one transaction.
 *
 * IMPROVEMENTS § 1.44 — this route existed with NO web caller, so **money left the office through a path
 * nothing could invoke**. An approved refund could not be paid from the application at all. It is the first
 * of the 33 unreachable routes to close, on the owner's instruction, because it is the one where the
 * unreachability has a balance attached to it.
 */
export function disburseRefund(
  refundId: string,
  /** As on `applyEndorsement`: the reason written at the screening warning, when one was shown. */
  screeningWarningReason?: string,
): Promise<{ paidAt: string }> {
  return apiPost(
    `/refunds/${encodeURIComponent(refundId)}/disburse`,
    screeningWarningReason ? { screeningWarningReason } : {},
  );
}

export function notifyEndorsementClient(id: string): Promise<Endorsement> {
  return apiPost(`/endorsements/${encodeURIComponent(id)}/notify-client`, {});
}
