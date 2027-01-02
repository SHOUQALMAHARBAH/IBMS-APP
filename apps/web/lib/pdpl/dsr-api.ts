// M04 — Data Subject Request Management (backlog Part D, bundled under
// Process #52 "Data Protection Compliance"). Reads/writes apps/api's /dsr
// endpoints. dsr.log (broad) gates create+read; dsr.handle (DPO-only) gates
// every working action; dsr.close (DPO-only) gates the mandatory-sign-off
// closure.

import { apiFetchBlob, apiGet, apiPost } from '../auth/api-client';
import type { ConsentPurpose } from './consent-api';
import type { CombinedDutyActOnRecord } from '../../components/ui/CombinedDutyOnRecord';

export const DSR_TYPES = [
  'ACCESS',
  'CORRECTION',
  'DELETION',
  'OBJECTION',
  'RESTRICTION',
  'CONSENT_WITHDRAWAL',
] as const;

/**
 * The four intake channels, mirroring the api's `DSR_INTAKE_CHANNELS`.
 *
 * A hand-copied list, like `DSR_TYPES` above and for the same reason — the web cannot import from
 * the api. What keeps the two honest is `dsr-intake-channel.test.ts`, which parses the enum out of
 * `schema.prisma` and compares BOTH this list and `ENUM_LABEL.DsrIntakeChannel` against it, so a
 * fifth channel fails by name on the commit that adds it rather than rendering an option with no
 * words.
 */
export const DSR_INTAKE_CHANNELS = [
  'POST',
  'EMAIL',
  'TELEPHONE',
  'IN_PERSON',
  'WEBSITE_FORM',
] as const;

/** The api's floor and ceiling on the transcribed request. Mirrored so the textarea refuses what
 *  the server would refuse, rather than letting an officer discover it on submit. */
export const DSR_REQUEST_TEXT_MIN_LENGTH = 3;
export const DSR_REQUEST_TEXT_MAX_LENGTH = 2000;

export type DsrType = (typeof DSR_TYPES)[number];
export type DsrChannel = (typeof DSR_INTAKE_CHANNELS)[number];

/** Who asks: he himself, or somebody who proves that he may ask for him. */
export const DSR_REQUESTER_CAPACITIES = [
  'SELF',
  'GUARDIAN',
  'AGENT',
  'HEIR',
] as const;
export type DsrRequesterCapacity = (typeof DSR_REQUESTER_CAPACITIES)[number];

/** Whose data, when he has no file as a customer. */
export const DSR_OTHER_SUBJECT_KINDS = [
  'BENEFICIARY',
  'EMPLOYEE',
  'FORMER_EMPLOYEE',
  'OTHER',
] as const;
export type DsrOtherSubjectKind = (typeof DSR_OTHER_SUBJECT_KINDS)[number];

export type DsrStatus =
  | 'RECEIVED'
  | 'IDENTITY_VERIFIED'
  | 'IN_PROGRESS'
  | 'PARTIALLY_FULFILLED'
  | 'FULFILLED'
  | 'REJECTED'
  | 'CLOSED';

export interface DataSubjectRequest {
  id: string;
  /** «2026/14». */
  recordNumber: string | null;
  requesterCapacity: DsrRequesterCapacity;
  requesterName: string | null;
  otherSubjectKind: DsrOtherSubjectKind | null;
  otherSubjectName: string | null;
  referredToDpoAt: string | null;
  answeredOn: string | null;
  answeredChannel: DsrChannel | null;
  customerId: string | null;
  insuredPersonId: string | null;
  /** Sent by the list alone. */
  insuredPersonName?: string | null;
  /** Sent by the list alone. A blocked customer has no `name` here: he is his number. */
  customer?: {
    customerNumber: number;
    name: string | null;
    erased: boolean;
  } | null;
  type: DsrType;
  status: DsrStatus;
  receivedAt: string;
  identityVerifiedAt: string | null;
  slaDueAt: string;
  accessExtensionAppliedAt: string | null;
  extensionReason: string | null;
  retentionScheduleReference: string | null;
  partialFulfilmentJustification: string | null;
  closedAt: string | null;
  dpoHandlerUserId: string | null;
  processedByUserId: string | null;
  closedByUserId: string | null;
  /**
   * Set when ONE person both logged and closed this request, in an office that declared COMBINED duty
   * segregation and stated why. Null on every ordinary closure.
   *
   * A statutory request closed by its own logger is exactly what an auditor asks about, and
   * `closedByUserId` alone cannot say it — Part 4 step 5, the act on the record.
   */
  combinedDutyAct: CombinedDutyActOnRecord | null;
  rejectionReason: string | null;
  noOpenRetentionHoldConfirmedAt: string | null;
  isOverdue: boolean;

  /** THE REQUEST'S OWN CLOCK, on the single-request read only.
   *
   * A request carries SEVERAL timers — two escalation stages, and a second pair once an
   * extension re-bases the deadline — so these are counts rather than a boolean: "two of
   * four paused" is a real state and a boolean would be wrong about the rest. Absent on
   * the LIST read deliberately, because populating it there is one timer query per row
   * for a figure no list shows; a caller without it must treat the clock as unknown
   * rather than as running. */
  slaClock?: {
    open: number;
    paused: number;
    pauseReason: string | null;
    pausedAt: string | null;
  };
  createdAt: string;
}

export function listDsrs(
  opts: {
    customerId?: string;
    insuredPersonId?: string;
    status?: string;
    type?: string;
    dpoHandlerUserId?: string;
  } = {},
): Promise<DataSubjectRequest[]> {
  const params = new URLSearchParams();
  if (opts.customerId) params.set('customerId', opts.customerId);
  if (opts.insuredPersonId) params.set('insuredPersonId', opts.insuredPersonId);
  if (opts.status) params.set('status', opts.status);
  if (opts.type) params.set('type', opts.type);
  if (opts.dpoHandlerUserId)
    params.set('dpoHandlerUserId', opts.dpoHandlerUserId);
  const qs = params.toString();
  return apiGet(`/dsr${qs ? `?${qs}` : ''}`);
}

/**
 * `requestText` and `intakeChannel` are REQUIRED by the api's DTO.
 *
 * Required here too, rather than optional: this file's types are hand-copied over HTTP and
 * nothing checks them against the api, so an optional field would turn a 400 the compiler could
 * have caught into one the officer discovers on submit.
 */
export function createDsr(body: {
  customerId?: string;
  insuredPersonId?: string;
  type: string;
  requestText: string;
  intakeChannel: string;
  otherSubjectKind?: string;
  otherSubjectName?: string;
  requesterCapacity?: string;
  requesterName?: string;
  authorityPaperId?: string;
  referToOfficer?: boolean;
}): Promise<DataSubjectRequest> {
  return apiPost('/dsr', body);
}

export function verifyDsrIdentity(
  id: string,
  verificationMeans: string,
): Promise<DataSubjectRequest> {
  return apiPost(`/dsr/${id}/verify-identity`, { verificationMeans });
}

export function referDsr(id: string): Promise<DataSubjectRequest> {
  return apiPost(`/dsr/${id}/refer`, {});
}

export function recordDsrLegalAdvice(
  id: string,
  legalAdviceNote: string,
): Promise<DataSubjectRequest> {
  return apiPost(`/dsr/${id}/legal-advice`, { legalAdviceNote });
}

export function recordDsrAnswer(
  id: string,
  body: { answeredOn: string; answeredChannel: DsrChannel },
): Promise<DataSubjectRequest> {
  return apiPost(`/dsr/${id}/answer`, body);
}

export function printDsrReply(id: string): Promise<Blob> {
  return apiFetchBlob(`/dsr/${id}/reply`);
}

export function openDsrAuthorityPaper(id: string): Promise<Blob> {
  return apiFetchBlob(`/dsr/${id}/authority-paper`);
}

export function startDsr(id: string): Promise<DataSubjectRequest> {
  return apiPost(`/dsr/${id}/start`, {});
}

export function assignDsr(
  id: string,
  dpoHandlerUserId: string,
): Promise<DataSubjectRequest> {
  return apiPost(`/dsr/${id}/assign`, { dpoHandlerUserId });
}

export function applyDsrExtension(
  id: string,
  body: { reason: string; noticeSentOn: string; noticeChannel: DsrChannel },
): Promise<DataSubjectRequest> {
  return apiPost(`/dsr/${id}/apply-extension`, body);
}

export function fulfilDsr(
  id: string,
  confirmNoOpenRetentionHold: boolean | undefined,
  reason: string,
  /** Owner decision 242/7 — how the copy was handed over, for a copy that was not downloaded. */
  copyHandedOverNote?: string,
): Promise<DataSubjectRequest> {
  return apiPost(`/dsr/${id}/fulfil`, {
    confirmNoOpenRetentionHold,
    reason,
    ...(copyHandedOverNote ? { copyHandedOverNote } : {}),
  });
}

export function partiallyFulfilDsr(
  id: string,
  body: {
    retentionScheduleReference: string;
    partialFulfilmentJustification: string;
  },
): Promise<DataSubjectRequest> {
  return apiPost(`/dsr/${id}/partially-fulfil`, body);
}

export function rejectDsr(
  id: string,
  reason: string,
): Promise<DataSubjectRequest> {
  return apiPost(`/dsr/${id}/reject`, { reason });
}

export function closeDsr(
  id: string,
  /**
   * Part 4 — sent only when the approver IS the maker and the office has declared COMBINED mode. Omitted on
   * every ordinary two-person approval, which sends the same body it always did.
   */
  combinedDutyReason?: string,
): Promise<DataSubjectRequest> {
  return apiPost(
    `/dsr/${id}/close`,
    combinedDutyReason ? { combinedDutyReason } : {},
  );
}

/*
 * STOPPING AND RESTARTING ONE REQUEST'S STATUTORY CLOCK.
 *
 * The control lives on the REQUEST and not on the deadlines dashboard, by the owner's
 * decision (IMPROVEMENTS § 1.61). The Data Protection Officer holds `sla.timer.pause` and
 * NOT `sla-dashboard.view`, so for the one role whose own statutory clocks are the
 * likeliest thing anybody would legitimately pause, the capability was unreachable — and
 * granting that role the whole office's deadlines dashboard would widen what it sees to
 * save a line of code. The pause happens for one request, for one stated cause, so it
 * belongs where that request is.
 *
 * Gated on `sla.timer.pause`, not on `dsr.handle`: stopping a compliance clock is the
 * same act here as anywhere else and needs the same permission.
 */

/** The single-request read — the only one that carries `slaClock`. Fetched when the
 * pause control opens rather than for every row of the list. */
export function getDsr(id: string): Promise<DataSubjectRequest> {
  return apiGet(`/dsr/${encodeURIComponent(id)}`);
}

/** Stops EVERY open clock on the request, for one reason. The server covers all of them
 * because pausing one of four looks exactly like a control that worked while the request
 * still escalates. */
export function pauseDsrSla(
  id: string,
  reason: string,
): Promise<{ paused: number; alreadyPaused: number; open: number }> {
  return apiPost(`/dsr/${encodeURIComponent(id)}/sla/pause`, {
    reason: reason.trim(),
  });
}

export function resumeDsrSla(
  id: string,
): Promise<{ resumed: number; notPaused: number }> {
  return apiPost(`/dsr/${encodeURIComponent(id)}/sla/resume`, {});
}

/** The floor `PauseSlaTimerDto` enforces, mirrored so the screen does not send a request
 * it already knows will be refused. The server stays the authority. */
export const DSR_PAUSE_REASON_MIN_LENGTH = 10;

export function dsrPauseReasonIsValid(reason: string): boolean {
  return reason.trim().length >= DSR_PAUSE_REASON_MIN_LENGTH;
}

/*
 * MODULE 11 ITEM 12 — one request, opened: what he asked, what the system can do about it today, and
 * what was decided.
 */
export type DsrTouched =
  | 'COPY_GIVEN'
  | 'CUSTOMER_DETAILS'
  | 'CUSTOMER_FILE'
  | 'MARKETING_CONSENT'
  | 'OTHER_CONSENT';
export type DsrOutcome = 'DONE' | 'PARTLY_DONE' | 'REFUSED';

export interface DsrConsent {
  id: string;
  purpose: ConsentPurpose;
  isMarketing: boolean;
  stands: boolean;
  grantedAt: string | null;
  withdrawnAt: string | null;
}

export interface DsrHandling {
  id: string;
  type: DsrType;
  status: DsrStatus;
  requestText: string | null;
  receivedAt: string;
  slaDueAt: string;
  identityVerified: boolean;
  recordNumber: string | null;
  requester: {
    capacity: DsrRequesterCapacity;
    name: string | null;
    hasPaper: boolean;
  };
  otherSubject: { kind: DsrOtherSubjectKind; name: string } | null;
  verification: {
    at: string;
    means: string | null;
    byName: string | null;
  } | null;
  referredToDpoAt: string | null;
  extension: {
    appliedAt: string;
    reason: string | null;
    noticeSentOn: string | null;
    noticeChannel: DsrChannel | null;
  } | null;
  legalAdviceNote: string | null;
  answer: {
    answeredOn: string;
    channel: DsrChannel | null;
    byName: string | null;
  } | null;
  processedByUserId: string | null;
  closedByUserId: string | null;
  closedByName: string | null;
  closedAt: string | null;
  combinedDutyAct: CombinedDutyActOnRecord | null;
  customer: {
    id: string;
    customerNumber: number;
    legalName: string;
    erased: boolean;
  } | null;
  insuredPersonName: string | null;
  outcomes: {
    outcome: DsrOutcome;
    reason: string;
    touched: DsrTouched[];
    recordedByName: string | null;
    recordedAt: string;
  }[];
  /** Each of the next four is null unless the request is of its own kind. */
  copy: {
    sections: string[];
    takenAt: string | null;
    /** Owner decision 242/7 — how the copy was handed over, where the office wrote it. */
    handedOverNote: string | null;
  } | null;
  correctionsRecorded: number | null;
  erasure: {
    answer: 'NOT_DUE' | 'DUE' | 'COURT_HOLD' | 'ERASED';
    keptYears: number;
  } | null;
  consents: DsrConsent[] | null;
}

export function getDsrHandling(id: string): Promise<DsrHandling> {
  return apiGet(`/dsr/${encodeURIComponent(id)}/handling`);
}

export function downloadDsrCopy(id: string): Promise<Blob> {
  return apiFetchBlob(`/dsr/${encodeURIComponent(id)}/copy`);
}

export function withdrawDsrConsent(
  id: string,
  consentId: string,
): Promise<DsrHandling> {
  return apiPost(
    `/dsr/${encodeURIComponent(id)}/consents/${encodeURIComponent(consentId)}/withdraw`,
    {},
  );
}
