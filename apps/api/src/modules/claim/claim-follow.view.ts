import type {
  ClaimCompanyDecisionKind,
  ClaimNoticeChannel,
  ClaimPapersEventKind,
  ClaimStatus,
} from '@ibms/db';
import { formatMoney } from '../../common/money.util';
import { insurerNamePair } from '../../repositories/insurer-identity';
import type { ClaimWithContext } from '../../repositories/claim.repository';
import {
  calendarDaysBetween,
  nextStepFor,
  type ClaimNextStep,
} from './claim-follow.config';

/**
 * MODULE 10 — what a FOLLOWED claim says about itself, built from the claim's own rows and
 * nothing else. Everything that needs another table (the legal period, the office's «راكد»
 * limit, the list of required papers) is added by `ClaimFollowService.file()`.
 */

export interface ClaimDecisionView {
  id: string;
  decision: ClaimCompanyDecisionKind;
  decidedOn: string;
  approvedAmount: string | null;
  /** Null: a refusal, or recorded before the question was asked. */
  moneyThroughOffice: boolean | null;
  companyReason: string | null;
  hasPaper: boolean;
  paperFileName: string | null;
  /** Marked medical when uploaded: opened only with `claim.medical-document.read`. */
  paperIsMedical: boolean;
  /** True for the one decision no later decision corrects. */
  inForce: boolean;
  correctsDecisionId: string | null;
  correctionReason: string | null;
  recordedByUserId: string;
  recordedByName: string | null;
  recordedAt: Date;
}

export interface ClaimNoticeView {
  id: string;
  decisionId: string;
  toldByUserId: string;
  toldByName: string | null;
  toldAt: Date;
  channel: ClaimNoticeChannel;
  whatWasTold: string;
  recordedAt: Date;
}

export interface ClaimFollowFacts {
  /** The company this claim is with — by the one name resolver, never a raw column. */
  insurerId: string;
  insurerLegalName: string;
  insurerLegalNameAr: string | null;
  /** Null on a claim recorded before module 10: nobody is guessed. */
  responsible: { userId: string; name: string | null } | null;
  responsibleChanges: {
    fromUserId: string | null;
    fromName: string | null;
    toUserId: string;
    toName: string | null;
    reason: string;
    changedByUserId: string;
    changedByName: string | null;
    changedAt: Date;
  }[];
  /** The state this claim was in before the light states — set by the migration, else null. */
  statusBeforeModule10: ClaimStatus | null;
  sentToCompanyOn: string | null;
  papersCompleteOn: string | null;
  papersEvents: {
    kind: ClaimPapersEventKind;
    onDate: string;
    note: string | null;
    recordedByName: string | null;
    recordedAt: Date;
  }[];
  /** The company's own period for answering, in ITS working days, as the claim began with it. */
  responsePeriodDays: number;
  /** 'AGREEMENT' | 'OFFICE'; null on a claim that began before module 10. */
  responsePeriodSource: string | null;
  /** «لم يتم الرد في الوقت المحدد» — an alert, never a block. */
  late: boolean;
  lateSince: Date | null;
  /** Whole days since the claim went to the company, while the company still holds it. */
  daysWaiting: number | null;
  decisions: ClaimDecisionView[];
  decisionInForce: ClaimDecisionView | null;
  notices: ClaimNoticeView[];
  /** True when the decision in force is the one the customer was last told of. */
  customerToldOfDecisionInForce: boolean;
  closedReason: string | null;
  /** Decision 229 answer 5 — closed with a written reason; the customer could not be reached. */
  closedWithoutTellingCustomer: boolean;
  /** Decision 231 — each time the claim was opened again, with the closure it undid. */
  reopenings: {
    reason: string;
    closedReason: string | null;
    closedWithoutTellingCustomer: boolean;
    reopenedByName: string | null;
    reopenedAt: Date;
  }[];
  nextStep: ClaimNextStep | null;
}

function day(value: Date | null): string | null {
  return value === null ? null : value.toISOString().split('T')[0];
}

export function claimFollowFacts(
  claim: ClaimWithContext,
  names: ReadonlyMap<string, string> | undefined,
  now: Date = new Date(),
): ClaimFollowFacts {
  const name = (id: string | null) =>
    id === null ? null : (names?.get(id) ?? null);
  const insurer = insurerNamePair(claim.policy.insurer);

  const decisions: ClaimDecisionView[] = claim.companyDecisions.map((d) => ({
    id: d.id,
    decision: d.decision,
    decidedOn: day(d.decidedOn) as string,
    approvedAmount:
      d.approvedAmount === null ? null : formatMoney(d.approvedAmount),
    moneyThroughOffice: d.moneyThroughOffice,
    companyReason: d.companyReason,
    hasPaper: d.documentId !== null,
    paperFileName: d.document?.fileName ?? null,
    paperIsMedical:
      d.document?.category === 'CLAIM_MEDICAL_PAPER' ||
      d.document?.classification === 'HIGHLY_CONFIDENTIAL',
    inForce: d.correctedBy === null,
    correctsDecisionId: d.correctsDecisionId,
    correctionReason: d.correctionReason,
    recordedByUserId: d.recordedByUserId,
    recordedByName: name(d.recordedByUserId),
    recordedAt: d.recordedAt,
  }));
  const inForce = [...decisions].reverse().find((d) => d.inForce) ?? null;

  const notices: ClaimNoticeView[] = claim.customerNotices.map((n) => ({
    id: n.id,
    decisionId: n.decisionId,
    toldByUserId: n.toldByUserId,
    toldByName: name(n.toldByUserId),
    toldAt: n.toldAt,
    channel: n.channel,
    whatWasTold: n.whatWasTold,
    recordedAt: n.recordedAt,
  }));

  const withCompany =
    claim.status === 'SENT_TO_COMPANY' ||
    claim.status === 'COMPANY_ASKED_FOR_PAPERS';
  const waitingFrom = claim.sentToCompanyOn;

  return {
    insurerId: claim.policy.insurerId,
    insurerLegalName: insurer.legalName,
    insurerLegalNameAr: insurer.legalNameAr,
    responsible:
      claim.responsibleUserId === null
        ? null
        : {
            userId: claim.responsibleUserId,
            name: name(claim.responsibleUserId),
          },
    responsibleChanges: claim.responsibleChanges.map((c) => ({
      fromUserId: c.fromUserId,
      fromName: name(c.fromUserId),
      toUserId: c.toUserId,
      toName: name(c.toUserId),
      reason: c.reason,
      changedByUserId: c.changedByUserId,
      changedByName: name(c.changedByUserId),
      changedAt: c.changedAt,
    })),
    statusBeforeModule10: claim.statusBeforeModule10,
    sentToCompanyOn: day(claim.sentToCompanyOn),
    papersCompleteOn: day(claim.papersCompleteOn),
    papersEvents: claim.papersEvents.map((e) => ({
      kind: e.kind,
      onDate: day(e.onDate) as string,
      note: e.note,
      recordedByName: name(e.recordedByUserId),
      recordedAt: e.recordedAt,
    })),
    responsePeriodDays: claim.followUpAlertThresholdDays,
    responsePeriodSource: claim.responsePeriodSource,
    late: claim.status === 'SENT_TO_COMPANY' && claim.lateSince !== null,
    lateSince: claim.lateSince,
    daysWaiting:
      withCompany && waitingFrom !== null
        ? Math.max(0, calendarDaysBetween(waitingFrom, now))
        : null,
    decisions,
    decisionInForce: inForce,
    notices,
    customerToldOfDecisionInForce:
      inForce !== null &&
      notices.length > 0 &&
      notices[notices.length - 1].decisionId === inForce.id,
    closedReason: claim.closedReason,
    closedWithoutTellingCustomer: claim.closedWithoutTellingCustomer,
    reopenings: claim.reopenings.map((r) => ({
      reason: r.reason,
      closedReason: r.closedReason,
      closedWithoutTellingCustomer: r.closedWithoutTellingCustomer,
      reopenedByName: name(r.reopenedByUserId),
      reopenedAt: r.reopenedAt,
    })),
    nextStep: nextStepFor({
      status: claim.status,
      hasDecisionInForce: inForce !== null,
      reopenedAfterDecision:
        inForce !== null &&
        claim.reopenings.some((r) => r.reopenedAt > inForce.recordedAt),
    }),
  };
}

/** Every user id a followed claim names, for the ONE name lookup a page makes. */
export function userIdsNamedByFollow(claim: ClaimWithContext): string[] {
  return [
    ...(claim.responsibleUserId ? [claim.responsibleUserId] : []),
    ...claim.companyDecisions.map((d) => d.recordedByUserId),
    ...claim.customerNotices.map((n) => n.toldByUserId),
    ...claim.papersEvents.map((e) => e.recordedByUserId),
    ...claim.reopenings.map((r) => r.reopenedByUserId),
    ...claim.responsibleChanges.flatMap((c) => [
      c.toUserId,
      c.changedByUserId,
      ...(c.fromUserId ? [c.fromUserId] : []),
    ]),
  ];
}
