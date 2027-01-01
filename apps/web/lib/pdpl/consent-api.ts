// M03 — Consent Management (backlog Part D §5.1, Process #52). Reads apps/api's
// /consent-records endpoints: capture a consent decision (grant or explicit
// decline) at a defined touchpoint, and withdraw it through a two-step
// request-withdrawal / confirm-withdrawal flow that gives the
// `consent_withdrawal` SLA timer (2 business days) a real window.
// `consent.manage` (Sales, Placement, Claims, DPO).

import { apiFetchBlob, apiGet, apiPost } from '../auth/api-client';

export const CONSENT_PURPOSES = [
  'UNDERWRITING',
  'CLAIMS',
  'MARKETING',
  'KYC_AML',
  'SHARING_WITH_INSURER',
  'KEEPING_RECORDS_LONGER',
  'OTHER',
] as const;

/**
 * `ConsentRecord.purpose` is a Prisma ENUM with exactly these six members, and this
 * interface declared it `string` — the hand-copied-interface class in its quiet form:
 * not a missing field, a WIDENED TYPE. The wire value was always one of six.
 *
 * Declaring the union is what lets `/consent` index `ENUM_LABEL.ConsentPurpose`
 * totally, so a seventh member is a compile error at the one place that would
 * otherwise render `undefined`. A cast would have silenced the compiler and kept the
 * hole; decision 49's declared fallback would have been wrong too, because that is for
 * a vocabulary which is genuinely OPEN and this one is closed by the database.
 */
export type ConsentPurpose =
  | 'UNDERWRITING'
  | 'CLAIMS'
  | 'MARKETING'
  | 'KYC_AML'
  | 'SHARING_WITH_INSURER'
  | 'KEEPING_RECORDS_LONGER'
  | 'OTHER';

export type ConsentChannel = 'IN_PERSON' | 'PHONE' | 'SIGNED_FORM';

export interface ConsentRecord {
  id: string;
  customerId: string | null;
  insuredPersonId: string | null;
  leadId: string | null;
  purpose: ConsentPurpose;
  isMarketing: boolean;
  granted: boolean;
  consentTextVersion: string;
  grantedAt: string | null;
  withdrawnAt: string | null;
  isActive: boolean;
  createdAt: string;
  /** Batch six item 2 — whichever subject this record names, BY NAME. The KIND is not on the
   *  wire: the three ids are already here, so the screen can see which one is set. */
  subjectName: string | null;
  /** Longer keeping only: what he agreed to, until which day, and whether that day has passed. */
  statedPurpose: string | null;
  validUntil: string | null;
  hasEnded: boolean;
  /** Owner decision 242/4 — the office holds the paper he signed; it opens from this record. */
  hasSignedPaper: boolean;
  /** There was one, and an approved erasure emptied it. */
  signedPaperErased: boolean;
  /** False for what the contract does not rest on: marketing, keeping his records longer, and the rest. */
  isForTheContract: boolean;
  withdrawalRequestedAt: string | null;
  withdrawalReason: string | null;
  withdrawnByName: string | null;
  withdrawalToldOn: string | null;
  withdrawalToldChannel: ConsentChannel | null;
  withdrawalToldByName: string | null;
}

export interface RequestWithdrawalResult {
  consentRecordId: string;
  requestedAt: string;
  dueAt: string | null;
}

export function listConsentRecords(
  opts: {
    customerId?: string;
    insuredPersonId?: string;
    leadId?: string;
    /* Left LOOSE on purpose: this is a querystring filter, and the server validates
     * it. Narrowing it would be tightening the one place where a caller legitimately
     * passes whatever the user typed. */
    purpose?: string;
    granted?: boolean;
  } = {},
): Promise<ConsentRecord[]> {
  const params = new URLSearchParams();
  if (opts.customerId) params.set('customerId', opts.customerId);
  if (opts.insuredPersonId) params.set('insuredPersonId', opts.insuredPersonId);
  if (opts.leadId) params.set('leadId', opts.leadId);
  if (opts.purpose) params.set('purpose', opts.purpose);
  if (opts.granted !== undefined) params.set('granted', String(opts.granted));
  const qs = params.toString();
  return apiGet(`/consent-records${qs ? `?${qs}` : ''}`);
}

export function createConsentRecord(body: {
  customerId?: string;
  insuredPersonId?: string;
  leadId?: string;
  purpose: ConsentPurpose;
  granted: boolean;
  /*
   * 🔴 OWNER DECISION 189 RULING 1 — `consentTextVersion` IS GONE FROM THE WIRE.
   *
   * It was a required string the screen typed into. «لا كتابة يدوية لرقم الإصدار»: the server reads
   * the office's own published version in force and writes both its id and its label, so there is
   * nothing here for a caller to supply, override or guess.
   */
  /** Her row 27's channel. REQUIRED — there is no safe default for how a consent was obtained. */
  channel: string;
  /**
   * 🔴 OWNER DECISION 218 RULING 3 — the insurance company THIS consent names. Only on
   * `SHARING_WITH_INSURER`: a consent to disclose names who the data is disclosed to, and one
   * company's consent never covers another.
   */
  insurerId?: string;
  /** Longer keeping only, and both are then required. */
  statedPurpose?: string;
  validUntil?: string;
  /** Owner decision 242/4 — the paper he signed, where there is one: the answer of `uploadPaper`. */
  signedPaperId?: string;
}): Promise<ConsentRecord> {
  return apiPost('/consent-records', body);
}

/** Owner decision 242/4 — the signed paper of one consent, for a holder of `consent.manage`. */
export function downloadConsentSignedPaper(id: string): Promise<Blob> {
  return apiFetchBlob(`/consent-records/${encodeURIComponent(id)}/signed-paper`);
}

export function requestConsentWithdrawal(
  id: string,
): Promise<RequestWithdrawalResult> {
  return apiPost(`/consent-records/${id}/request-withdrawal`, {});
}

/** PRIV-FRM-05: why, where he says so, and that he was told at once. */
export interface WithdrawalFacts {
  reason?: string;
  toldChannel?: ConsentChannel;
}

export function confirmConsentWithdrawal(
  id: string,
  facts: WithdrawalFacts = {},
): Promise<ConsentRecord> {
  return apiPost(`/consent-records/${id}/confirm-withdrawal`, facts);
}

/** PRIV-SOP-04 exception 1: the ones he was shown, all or none. */
export function withdrawNotForContract(
  body: { customerId: string; consentIds: string[] } & WithdrawalFacts,
): Promise<ConsentRecord[]> {
  return apiPost('/consent-records/not-for-contract/withdrawal', body);
}

export function recordConsentWithdrawalTold(
  id: string,
  body: { toldOn: string; toldChannel: ConsentChannel },
): Promise<ConsentRecord> {
  return apiPost(`/consent-records/${id}/withdrawal-told`, body);
}
