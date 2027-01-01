import {
  apiDelete,
  apiGet,
  apiPatch,
  apiPost,
  apiPut,
} from '../auth/api-client';

import type { CoverageTermLists } from '../rfq/module-6-api';

// Part 3.9 — Renewal Management. A RenewalCase opens automatically at the
// configurable lead time before a policy expires (nightly sweep + on demand),
// then walks RenewalStatus through the workflow engine.

export type RenewalStatus =
  | 'RENEWAL_DUE'
  | 'IN_PROGRESS'
  | 'QUOTES_OBTAINED'
  | 'RECOMMENDED'
  | 'CLIENT_DECISION'
  | 'RENEWED'
  | 'LAPSED'
  | 'CANCELLED';

/** The moves the API will accept from each status — mirrors
 * `WORKFLOW_TRANSITIONS.RenewalCase` so the UI only offers legal ones. The
 * server is still the authority; this just avoids offering a guaranteed 422. */
export const RENEWAL_NEXT_STATUSES: Record<RenewalStatus, RenewalStatus[]> = {
  RENEWAL_DUE: ['IN_PROGRESS', 'LAPSED'],
  IN_PROGRESS: ['QUOTES_OBTAINED', 'LAPSED'],
  QUOTES_OBTAINED: ['RECOMMENDED', 'LAPSED'],
  RECOMMENDED: ['CLIENT_DECISION', 'LAPSED'],
  CLIENT_DECISION: ['RENEWED', 'LAPSED', 'CANCELLED'],
  RENEWED: [],
  LAPSED: [],
  CANCELLED: [],
};

/** A date the LAW sets, counted backwards from the end date out of the legal-values register. */
export interface RenewalLawDate {
  lastDay: string | null;
  figure: number | null;
  article: string | null;
  instrument: string | null;
}

export type InsurerNoticeState =
  'NO_FIGURE' | 'NOT_YET_DUE' | 'ON_TIME' | 'LATE' | 'NEVER_CAME';

export type CustomerIntentNoticeState =
  | 'NO_FIGURE'
  | 'NOTHING_TO_TELL'
  | 'DUE'
  | 'OVERDUE'
  | 'TOLD_ON_TIME'
  | 'TOLD_LATE';

/** Law 11 of 2026 art. 29/ج, as the api reads it — shown with its article, and it issues nothing. */
export type RenewalRequestState =
  | 'NO_FIGURE'
  | 'NOT_DERIVED_COMPULSORY'
  | 'BEFORE_THE_LAW'
  | 'NO_REQUEST'
  | 'AGREED_OTHERWISE'
  | 'REQUEST_LATE'
  | 'NOT_YET_WITH_INSURER'
  | 'AWAITING_INSURER'
  | 'ACCEPTED'
  | 'REFUSED'
  | 'DEEMED_ACCEPTED';

export type RenewalNextStep =
  | 'TELL_END_DATE'
  | 'TELL_CUSTOMER_OF_INTENT'
  | 'RECORD_INSURER_NOTICE'
  | 'REQUEST_NEW_QUOTATIONS'
  | 'FOLLOW_OPPORTUNITY'
  | 'RECORD_OUTCOME'
  | 'NONE';

export type RenewalOutcome =
  'RENEWED_SAME_INSURER' | 'RENEWED_OTHER_INSURER' | 'LOST' | 'NOT_WANTED';

export const RENEWAL_LOST_REASONS = [
  'PRICE',
  'COVER',
  'SERVICE',
  'MOVED_TO_ANOTHER_BROKER',
  'WENT_DIRECT_TO_INSURER',
  'INSURER_REFUSED',
  'RISK_ENDED',
  'CUSTOMER_UNREACHABLE',
  'OTHER',
] as const;
export type RenewalLostReason = (typeof RENEWAL_LOST_REASONS)[number];

/** The api's own floor for a written reason on an outcome (`RENEWAL_NOTE_MIN_LENGTH`). */
export const RENEWAL_NOTE_MIN_LENGTH = 10;

/** The channels the api accepts for telling a customer. ⛔ WhatsApp is refused by name. */
export const RENEWAL_NOTICE_CHANNELS = [
  'PHONE',
  'EMAIL',
  'TEXT_MESSAGE',
  'IN_PERSON',
  'LETTER',
] as const;
export type RenewalNoticeChannel = (typeof RENEWAL_NOTICE_CHANNELS)[number];

/** What the customer was told: the day his policy ends (16/م), or that the insurer wishes to renew (15/ن). */
export type PolicyEndNoticeKind = 'END_DATE' | 'INSURER_WISHES_TO_RENEW';

export interface RenewalCase {
  id: string;
  policyId: string;
  customerId: string;
  customerLegalName: string;
  policyNumber: string | null;
  insuranceLine: string;
  /** Walk finding ن6 — the Arabic line name when the policy names a managed line. */
  insuranceLineAr: string | null;
  insurerId: string;
  policyStatus: string;
  inceptionDate: string | null;
  expiryDate: string | null;
  status: RenewalStatus;
  leadTimeDays: number;
  triggeredAt: string;
  riskChangedSinceLastRenewal: boolean;
  insurerTermsWorsened: boolean;
  retentionEscalatedAt: string | null;
  open: boolean;
  requiresRemarketing: boolean;
  lossRatio: {
    periodClaims: string;
    periodPremium: string;
    ratio: string;
  } | null;

  // ── module 18 ──
  customerNumber: number;
  insurerName: string;
  insurerNameAr: string | null;
  responsibleUserId: string | null;
  /** `null` when nobody is recorded — said, never guessed. */
  responsibleName: string | null;
  opportunityId: string | null;
  opportunityStatus: string | null;
  /** Calendar days to the end date; negative once it passed. */
  daysToEnd: number | null;
  /** Working days on the office's own calendar. */
  workingDaysToEnd: number | null;
  lawDates: { customerNotice: RenewalLawDate; insurerNotice: RenewalLawDate };
  endDateTold: { toldOn: string; channel: string } | null;
  insurerNotice: {
    state: InsurerNoticeState;
    receivedOn: string | null;
    daysLate: number | null;
    wishesToRenew: boolean | null;
  };
  customerIntent: {
    state: CustomerIntentNoticeState;
    toldOn: string | null;
    channel: string | null;
    daysLeft: number | null;
    insurerNoticeCameAfterLastDay: boolean;
  };
  request: {
    state: RenewalRequestState;
    article: string | null;
    instrument: string | null;
    lastDayToRequest: string | null;
    lastDayToRefuse: string | null;
    requestedOn: string | null;
    reachedInsurerOn: string | null;
    /** What was recorded, whatever the state reads — the form that corrects it opens with it. */
    answer: 'ACCEPTED' | 'REFUSED' | null;
    answeredOn: string | null;
    agreedOtherwise: boolean;
    lateRefusalOn: string | null;
    lawAppliesFrom: string | null;
  };
  remarketingReasons: ('RISK_CHANGED' | 'TERMS_WORSENED')[];
  quotationsRequested: boolean;
  insurersAsked: number;
  /** The policy issued through the renewal opportunity, before the outcome is recorded. */
  newPolicy: { id: string; policyNumber: string | null } | null;
  nextStep: RenewalNextStep;
  outcome: RenewalOutcome | null;
  outcomeReason: RenewalLostReason | null;
  outcomeAt: string | null;
  outcomeByName: string | null;
  renewedPolicy: {
    id: string;
    policyNumber: string | null;
    insurerName: string;
    insurerNameAr: string | null;
  } | null;
}

export type TermChange = 'SAME' | 'BETTER' | 'WORSE' | 'CHANGED' | 'UNKNOWN';
export type TermKind =
  | 'PREMIUM'
  | 'DEDUCTIBLE'
  | 'SUM_INSURED'
  | 'LIMIT'
  | 'PERIL'
  | 'EXTENSION'
  | 'EXCLUSIONS';

/** One line of «what changed»: the terms in force on the last day beside the offered ones. */
export interface RenewalTermRow {
  kind: TermKind;
  /** The Arabic word the policy stores for a limit, a peril or an extension; `null` otherwise. */
  word: string | null;
  old: string | null;
  offered: string | null;
  change: TermChange;
}

export type RenewalChainBreak =
  'NO_RECORD_BEFORE' | 'ANOTHER_INSURER' | 'GAP_IN_COVER' | 'DATE_NOT_RECORDED';

/** «The insurer's terms got worse» or «the risk changed», as it was recorded or withdrawn. */
export type RenewalStatementKind = 'TERMS_WORSENED' | 'RISK_CHANGED';
export interface RenewalStatement {
  id: string;
  kind: RenewalStatementKind;
  act: 'STATED' | 'WITHDRAWN';
  /** On a withdrawal. */
  reason: string | null;
  /** The insurer's notice raised it, because its terms are worse. */
  raisedByNotice: boolean;
  /** That notice came from the company itself, through its portal. */
  raisedByCompany: boolean;
  byName: string | null;
  /** `null` on one from before statements were kept, when the trail does not say either. */
  at: string | null;
}

/** ONE renewal case, with everything its record page shows. */
export interface RenewalCaseRecord extends RenewalCase {
  terms: RenewalTermRow[];
  /** The day the old terms are read on — the policy's last day. */
  termsAsOf: string | null;
  oldDeductibleAsAtPlacement: boolean;
  worseKinds: TermKind[];
  insurerNotices: {
    id: string;
    receivedOn: string;
    wishesToRenew: boolean;
    premium: string | null;
    hasPaper: boolean;
    recordedByName: string | null;
    recordedAt: string;
    /** The company sent it itself through the portal: when, and the rest of its money and terms. */
    fromCompany?: boolean;
    sentAt?: string | null;
    taxes?: string | null;
    fees?: string | null;
    conditions?: string | null;
  }[];
  endNotices: PolicyEndNotice[];
  /** Newest first; nothing is ever taken off it. */
  statements: RenewalStatement[];
  /** The policy's own line: what a notice may add that the policy did not have. */
  coverageTerms: CoverageTermLists;
  chain: {
    consecutiveYears: number;
    stoppedBy: RenewalChainBreak;
    exemptRenewalsInARow: number;
    groupMedicalYearsLeft: number | null;
    maxYears: number | null;
    article: string | null;
  };
  outcomeNote: string | null;
  notRemarketedReason: string | null;
  minInsurers: number | null;
}

export interface PolicyEndNotice {
  id: string;
  kind: PolicyEndNoticeKind;
  toldOn: string;
  channel: RenewalNoticeChannel | 'WHATSAPP';
  /** What he was sent, on a notice the office's mailbox carried. */
  messageText: string | null;
  recordedByName: string | null;
  recordedAt: string;
}

export interface PolicyEndNotices {
  /** `null`: the policy has no end date, so there is nothing a customer could have been told. */
  expiryDate: string | null;
  notices: PolicyEndNotice[];
}

/** A policy the customer holds through ANOTHER broker — a date to work towards, never edited here. */
export interface HeldPolicyWorkRow {
  id: string;
  customerId: string;
  customerLegalName: string;
  customerNumber: number;
  policyNumber: string | null;
  insurerName: string;
  insurerNameAr: string | null;
  insuranceLine: string | null;
  insuranceLineAr: string | null;
  endsOn: string;
  daysToEnd: number;
  workingDaysToEnd: number;
  renewalOpportunityId: string | null;
}

export interface RenewalWorkQuery {
  view?: 'open' | 'ended';
  /** Pages are counted from ZERO. */
  page?: number;
  pageSize?: number;
  customerId?: string;
  insurerId?: string;
  insuranceLineId?: string;
  officeInsuranceLineId?: string;
  responsibleUserId?: string;
  outcome?: RenewalOutcome | 'NONE';
  year?: number;
}

export interface RenewalWorkPage {
  items: RenewalCase[];
  total: number;
  page: number;
  pageSize: number;
  counts: { open: number; ended: number };
  /** Policies in force with no end date: they have no renewal clock. */
  policiesWithoutEndDate: number;
  /** Sent on the first page of the open view only, and only when nothing narrows the list. */
  heldElsewhere: HeldPolicyWorkRow[];
}

export interface RenewalRateCounts {
  renewedSameInsurer: number;
  renewedOtherInsurer: number;
  lost: number;
  notWanted: number;
  endedWithNoOutcome: number;
}

export interface RenewalRateGroup {
  /** by insurer: the insurer id · by employee: the user id or `NONE` · by line: `office:<id>`, `std:<id>` or `NONE`. */
  key: string;
  name: string;
  nameAr: string | null;
  counts: RenewalRateCounts;
  /** `null` when nothing ended with an outcome — never drawn as 0%. */
  ratePercent: number | null;
  /** Of the cases counted, those of a customer whose file is blocked today: counted here, and
   *  NOT in the list a figure opens — so a figure can be larger than its list. */
  notListed: number;
}

export type RenewalRateBy = 'line' | 'insurer' | 'employee';

export interface RenewalRate {
  by: RenewalRateBy;
  year: number;
  whole: {
    counts: RenewalRateCounts;
    ratePercent: number | null;
    /** As on a group: counted in the figures, absent from the list they open. */
    notListed: number;
  };
  groups: RenewalRateGroup[];
}

export interface RenewalSettings {
  /** The office-wide window, read off its durations row; `null` when the office has no row. */
  officeWideDays: number | null;
  lines: {
    insuranceLineId: string;
    nameAr: string;
    name: string;
    daysBeforeEnd: number;
    setByName: string | null;
    setAt: string;
  }[];
  otherLines: { insuranceLineId: string; nameAr: string; name: string }[];
}

export interface RenewalSweepResult {
  scanned: number;
  opened: number;
  skippedAlreadyOpen: number;
  failed: number;
  /** Cases opened before module 18 that were given their renewal opportunity by this sweep. */
  opportunitiesAttached: number;
  /** Cases whose renewal opportunity issued a policy, closed as renewed by this sweep. */
  settled: number;
}

export function getRenewalCase(id: string): Promise<RenewalCaseRecord> {
  return apiGet(`/renewal-cases/${encodeURIComponent(id)}`);
}

/** Open a case for every ACTIVE policy inside the lead-time window that has
 * none. The nightly scheduler runs the same sweep. */
export function runRenewalSweep(): Promise<RenewalSweepResult> {
  return apiPost('/renewal-cases/detect');
}

export function transitionRenewalCase(
  id: string,
  toStatus: RenewalStatus,
): Promise<RenewalCaseRecord> {
  return apiPost(`/renewal-cases/${encodeURIComponent(id)}/transition`, {
    toStatus,
  });
}

/** The two re-marketing triggers: a materially changed risk needs a fresh
 * Risk Assessment, worsened insurer terms need full re-marketing. Lowered only by a withdrawal. */
export function setRenewalFlags(
  id: string,
  flags: {
    riskChangedSinceLastRenewal?: true;
    insurerTermsWorsened?: true;
  },
): Promise<RenewalCaseRecord> {
  return apiPatch(`/renewal-cases/${encodeURIComponent(id)}/flags`, flags);
}

/** A statement recorded by mistake is withdrawn with its reason, and both stay (decision 243/3). */
export function withdrawRenewalStatement(
  id: string,
  body: { kind: RenewalStatementKind; reason: string },
): Promise<RenewalCaseRecord> {
  return apiPost(
    `/renewal-cases/${encodeURIComponent(id)}/statements/withdrawals`,
    body,
  );
}

// ── module 18 ────────────────────────────────────────────────────────────────────────────────

const enc = encodeURIComponent;

/** The work list: nearest end first, on the office's working calendar, the next step per row. */
export function listRenewalWork(
  query: RenewalWorkQuery = {},
): Promise<RenewalWorkPage> {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') qs.set(key, String(value));
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiGet(`/renewal-cases/work${suffix}`);
}

export function getRenewalRate(
  by: RenewalRateBy,
  year?: number,
): Promise<RenewalRate> {
  const qs = new URLSearchParams({ by });
  if (year !== undefined) qs.set('year', String(year));
  return apiGet(`/renewal-cases/rate?${qs.toString()}`);
}

/** The insurer's renewal notice, with the day it ARRIVED. A paper is uploaded first (`PaperUpload`). */
export function recordInsurerRenewalNotice(
  id: string,
  body: {
    receivedOn: string;
    wishesToRenew: boolean;
    premium?: string;
    deductible?: string;
    sumsInsured?: Record<string, string>;
    limits?: Record<string, string>;
    namedPerils?: string[];
    extensions?: string[];
    exclusions?: string;
    paperId?: string;
  },
): Promise<RenewalCaseRecord> {
  return apiPost(`/renewal-cases/${enc(id)}/insurer-notices`, body);
}

/**
 * Art. 29/ج — the days of the renewal request. A field left out is not touched; `null` clears it.
 */
export function recordRenewalRequest(
  id: string,
  body: {
    requestedOn?: string | null;
    reachedInsurerOn?: string | null;
    answer?: 'ACCEPTED' | 'REFUSED' | null;
    answeredOn?: string | null;
    agreedOtherwise?: boolean;
  },
): Promise<RenewalCaseRecord> {
  return apiPatch(`/renewal-cases/${enc(id)}/renewal-request`, body);
}

/** The ONLY way a renewal ends. `RENEWED` is refused until the renewal opportunity issued a policy. */
export function recordRenewalOutcome(
  id: string,
  body: {
    outcome: 'RENEWED' | 'LOST' | 'NOT_WANTED';
    reason?: RenewalLostReason;
    note?: string;
    notRemarketedReason?: string;
  },
): Promise<RenewalCaseRecord> {
  return apiPost(`/renewal-cases/${enc(id)}/outcome`, body);
}

/** Art. 16/م — per POLICY, with or without a renewal case. */
export function readPolicyEndNotices(
  policyId: string,
): Promise<PolicyEndNotices> {
  return apiGet(`/policies/${enc(policyId)}/end-notices`);
}

export function writePolicyEndNotice(
  policyId: string,
  body: {
    kind: PolicyEndNoticeKind;
    toldOn: string;
    channel: RenewalNoticeChannel;
  },
): Promise<PolicyEndNotices> {
  return apiPost(`/policies/${enc(policyId)}/end-notices`, body);
}

/** The ready message about the end of his policy, and what stands in the way of sending it. */
export interface PolicyEndMessage {
  mailboxConnected: boolean;
  hasAddress: boolean;
  customerId: string;
  subject: string;
  body: string;
  /** The last one began to leave and its result was never recorded. */
  mayHaveArrived?: { at: string; byName: string } | null;
}

export function readPolicyEndMessage(
  policyId: string,
  kind: PolicyEndNoticeKind,
): Promise<PolicyEndMessage> {
  return apiGet(`/policies/${enc(policyId)}/end-notices/message?kind=${kind}`);
}

/** Sent from the office's mailbox; the notice is recorded only once it left. */
export function sendPolicyEndMessage(
  policyId: string,
  body: { kind: PolicyEndNoticeKind; body: string; evenIfArrived?: boolean },
): Promise<PolicyEndNotices> {
  return apiPost(`/policies/${enc(policyId)}/end-notices/send`, body);
}

export function getRenewalSettings(): Promise<RenewalSettings> {
  return apiGet('/renewal-settings');
}

export function setRenewalWindowLine(
  insuranceLineId: string,
  daysBeforeEnd: number,
): Promise<RenewalSettings> {
  return apiPut(`/renewal-settings/lines/${enc(insuranceLineId)}`, {
    daysBeforeEnd,
  });
}

export function clearRenewalWindowLine(
  insuranceLineId: string,
): Promise<RenewalSettings> {
  return apiDelete(`/renewal-settings/lines/${enc(insuranceLineId)}`);
}
