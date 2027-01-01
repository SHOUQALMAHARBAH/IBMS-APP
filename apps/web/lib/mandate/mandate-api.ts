// MODULE 4 — the mandate a customer gives the office. Talks to apps/api's mandate module.
//
// ⛔ Nothing here confirms a mandate for a customer: he answers from his own page, and the api has no
// route that would let an employee do it for him.

import {
  apiFetchBlob,
  apiGet,
  apiPost,
  apiPostFormData,
} from '../auth/api-client';
import type { TranslationKey } from '../i18n/translations';

export type MandateKind = 'GENERAL' | 'ONE_REQUEST' | 'CLAIMS_COLLECTION';
export type MandateState =
  | 'AWAITING_CUSTOMER'
  | 'IN_FORCE'
  | 'NOT_STARTED'
  | 'ENDED'
  | 'DECLINED'
  | 'WITHDRAWN'
  | 'CANCELLED'
  | 'REPLACED';
export type MandateEventKind =
  | 'CONFIRMED_BY_CUSTOMER'
  | 'DECLINED_BY_CUSTOMER'
  | 'CONFIRMED_BY_SIGNED_PAPER'
  | 'WITHDRAWN_BY_CUSTOMER'
  | 'WITHDRAWAL_RECORDED'
  | 'REQUEST_CANCELLED'
  | 'REPLACED';
export type MandateLinkState =
  | 'OPEN'
  | 'EXPIRED'
  | 'ANSWERED'
  | 'WRONG_ATTEMPTS'
  | 'NEWER_LINK'
  | 'NOT_NEEDED';
export type MandateGap =
  | 'NEVER_GIVEN'
  | 'AWAITING_CUSTOMER'
  | 'DECLINED'
  | 'WITHDRAWN'
  | 'ENDED'
  | 'NOT_STARTED'
  | 'LINE_NOT_COVERED';
export type MandateOperation =
  | 'REQUEST_QUOTES'
  | 'RECORD_QUOTATION'
  | 'ISSUE_POLICY'
  | 'REQUEST_ENDORSEMENT'
  | 'SEND_CLAIM'
  | 'CLAIM_APPROVED';

export interface MandateLineRef {
  id: string;
  nameAr: string;
}

export interface Mandate {
  id: string;
  customer: { id: string; name: string };
  kind: MandateKind;
  onPaper: boolean;
  state: MandateState;
  lines: MandateLineRef[];
  opportunity: { id: string; createdAt: string } | null;
  textVersionNumber: number;
  textShown: string;
  startsOn: string;
  endsOn: string | null;
  signedPaper: string | null;
  replacesMandateId: string | null;
  createdByName: string;
  createdAt: string;
  canWithdraw: boolean;
  link: {
    state: MandateLinkState;
    sent: boolean;
    /** Its message began to leave and what became of it was never recorded. */
    mayHaveArrived?: boolean;
    sentAt: string | null;
    expiresAt: string | null;
  } | null;
  events: {
    kind: MandateEventKind;
    at: string;
    byName: string | null;
    note: string | null;
  }[];
}

export interface MandateWarning {
  id: string;
  operation: MandateOperation;
  gap: MandateGap;
  lineName: string | null;
  recordedAt: string;
  recordedByName: string;
  reason: string | null;
  reasonByName: string | null;
  reasonAt: string | null;
}

export interface CustomerMandates {
  customerName: string;
  mandates: Mandate[];
  warnings: MandateWarning[];
  requests: { id: string; createdAt: string; lines: MandateLineRef[] }[];
  lines: MandateLineRef[];
  texts: Record<
    'MANDATE' | 'CLAIMS_COLLECTION',
    { versionNumber: number; bodyAr: string }
  >;
  missing: ('EMAIL' | 'IDENTITY')[];
  channels: { emailConnected: boolean; smsEnabled: boolean };
}

export interface MandateList {
  items: Mandate[];
  total: number;
  /** How many stand behind each of the three views, whichever one is open. */
  counts: Record<MandateView, number>;
  /** «About to end» means up to this day, by the office's own figure; `null` when it is switched off. */
  endingBy: string | null;
  page: number;
  pageSize: number;
}
export type MandateView = 'WAITING' | 'ENDING' | 'ALL';

/** What sending answered. ⚠️ `devLink` exists only behind the local development switch. */
export interface MandateSendResult {
  outcome: 'SENT' | 'NOT_CONFIGURED' | 'CREDENTIAL_REJECTED' | 'SEND_FAILED';
  devLink?: string;
}

const id = encodeURIComponent;

export function listMandates(
  view: MandateView,
  page: number,
): Promise<MandateList> {
  return apiGet(`/mandates?view=${view}&page=${page}`);
}

export function getCustomerMandates(
  customerId: string,
): Promise<CustomerMandates> {
  return apiGet(`/mandates/customers/${id(customerId)}`);
}

export interface MandateTerms {
  customerId: string;
  opportunityId?: string;
  lineIds: string[];
  startsOn?: string;
  endsOn?: string;
  replacesMandateId?: string;
}

export function requestMandate(
  input: MandateTerms & { kind: 'GENERAL' | 'ONE_REQUEST' },
): Promise<MandateSendResult & { id: string }> {
  return apiPost('/mandates', input);
}

export function uploadSignedMandate(
  input: MandateTerms & { kind: MandateKind },
  file: File,
): Promise<unknown> {
  const form = new FormData();
  const { lineIds, ...terms } = input;
  for (const [name, value] of Object.entries(terms)) {
    if (value) form.append(name, value);
  }
  form.append(
    'lineIds',
    lineIds.reduce(
      (list, line) => (list === '' ? line : `${list},${line}`),
      '',
    ),
  );
  form.append('file', file);
  return apiPostFormData('/mandates/signed-papers', form);
}

export function openSignedMandate(mandateId: string): Promise<Blob> {
  return apiFetchBlob(`/mandates/${id(mandateId)}/signed-paper`);
}

export function sendMandateLink(
  mandateId: string,
  evenIfArrived = false,
): Promise<MandateSendResult> {
  return apiPost(`/mandates/${id(mandateId)}/link`, { evenIfArrived });
}

export function cancelMandateRequest(mandateId: string): Promise<void> {
  return apiPost(`/mandates/${id(mandateId)}/cancellation`);
}

export function recordMandateWithdrawal(
  mandateId: string,
  note?: string,
): Promise<void> {
  return apiPost(`/mandates/${id(mandateId)}/withdrawal`, { note });
}

export function writeMandateReason(
  warningId: string,
  reason: string,
): Promise<void> {
  return apiPost(`/mandates/warnings/${id(warningId)}/reason`, { reason });
}

export function getMandateStanding(
  operation: MandateOperation,
  subjectId: string,
  insuranceLine?: string,
): Promise<{ gap: MandateGap | null; lineName: string | null }> {
  const line = insuranceLine ? `&insuranceLine=${id(insuranceLine)}` : '';
  return apiGet(
    `/mandates/standing?operation=${operation}&subjectId=${id(subjectId)}${line}`,
  );
}

export type MandateTextKind = 'MANDATE' | 'CLAIMS_COLLECTION';
export interface MandateTextVersion {
  id: string;
  versionNumber: number;
  bodyAr: string;
  publishedAt: string;
  publishedByNameShown: string | null;
}
export interface MandateTexts {
  texts: {
    kind: MandateTextKind;
    /** Newest first, so the one in force is the first; never empty. */
    series: MandateTextVersion[];
  }[];
}

export function getMandateTexts(): Promise<MandateTexts> {
  return apiGet('/mandate-text');
}

export function publishMandateText(
  kind: MandateTextKind,
  bodyAr: string,
): Promise<MandateTextVersion> {
  return apiPost('/mandate-text/versions', { kind, bodyAr });
}

export const MANDATE_STATE_LABEL: Readonly<
  Record<MandateState, TranslationKey>
> = {
  AWAITING_CUSTOMER: 'm4StAwaiting',
  IN_FORCE: 'm4StInForce',
  NOT_STARTED: 'm4StNotStarted',
  ENDED: 'm4StEnded',
  DECLINED: 'm4StDeclined',
  WITHDRAWN: 'm4StWithdrawn',
  CANCELLED: 'm4StCancelled',
  REPLACED: 'm4StReplaced',
};
export const MANDATE_STATE_TONE: Readonly<
  Record<MandateState, 'success' | 'warning' | 'danger' | 'neutral'>
> = {
  AWAITING_CUSTOMER: 'warning',
  IN_FORCE: 'success',
  NOT_STARTED: 'neutral',
  ENDED: 'neutral',
  DECLINED: 'danger',
  WITHDRAWN: 'danger',
  CANCELLED: 'neutral',
  REPLACED: 'neutral',
};
export const MANDATE_KIND_LABEL: Readonly<Record<MandateKind, TranslationKey>> =
  {
    GENERAL: 'm4KindGeneral',
    ONE_REQUEST: 'm4KindOneRequest',
    CLAIMS_COLLECTION: 'm4KindCollection',
  };
export const MANDATE_GAP_LABEL: Readonly<Record<MandateGap, TranslationKey>> = {
  NEVER_GIVEN: 'm4GapNever',
  AWAITING_CUSTOMER: 'm4GapAwaiting',
  DECLINED: 'm4GapDeclined',
  WITHDRAWN: 'm4GapWithdrawn',
  ENDED: 'm4GapEnded',
  NOT_STARTED: 'm4GapNotStarted',
  LINE_NOT_COVERED: 'm4GapLine',
};
export const MANDATE_OPERATION_LABEL: Readonly<
  Record<MandateOperation, TranslationKey>
> = {
  REQUEST_QUOTES: 'm4OpQuotes',
  RECORD_QUOTATION: 'm4OpQuotation',
  ISSUE_POLICY: 'm4OpPolicy',
  REQUEST_ENDORSEMENT: 'm4OpEndorsement',
  SEND_CLAIM: 'm4OpClaimSent',
  CLAIM_APPROVED: 'm4OpClaimApproved',
};

/** Why the act has no mandate, in words. The money of a claim needs its own signed mandate. */
export function mandateGapKey(
  operation: MandateOperation,
  gap: MandateGap,
): TranslationKey {
  return operation === 'CLAIM_APPROVED' && gap === 'NEVER_GIVEN'
    ? 'm4GapCollection'
    : MANDATE_GAP_LABEL[gap];
}

export const MANDATE_REASON_MIN = 10;
export const MANDATE_REASON_MAX = 1000;
