import type { GateRequestState } from '@prisma/client';

/**
 * MODULE 19, PART 1 — THE INSURER'S PORTAL: PRICING. The declared facts of the portal.
 *
 * Source: `docs/forms/brokerage-gate-ins-brk-pr-001.md`, tasks 1–8 and sections 16–19, and owner
 * decisions 212 and 221, with «قرارات ٩ تشرين الأول» رقم ٣٣. The issuance half (tasks 9–13) is part 2,
 * in `modules/gate-policy`; what the two share — the codes, the states and their words — is here.
 */

/** The codes that belong to an insurance company («قرارات ٩ تشرين الأول» رقم ٣٣). */
export const GATE_CODES = {
  read: 'gate.request.read',
  handle: 'gate.request.handle',
  prepare: 'gate.quotation.prepare',
  approve: 'gate.quotation.approve',
  application: 'gate.application.handle',
  figures: 'gate.figures.read',
  pricingMode: 'gate.pricing-mode.declare',
  issue: 'gate.policy.issue',
  medical: 'gate.medical-document.read',
  renewalNotice: 'gate.renewal-notice.send',
  receivable: 'gate.receivable.record',
  profile: 'gate.company-profile.manage',
} as const;

/**
 * Every state, in Arabic, for every surface (item 11). The engineer's words under owner decision
 * 191, registered in `docs/arabic-written-by-engineer.md` §٥٧.
 */
export const GATE_STATE_LABEL_AR: Record<GateRequestState, string> = {
  NEW: 'جديد',
  UNDER_REVIEW: 'قيد المراجعة',
  INFORMATION_REQUIRED: 'معلومات مطلوبة',
  UNDERWRITING: 'قيد الاكتتاب',
  QUOTATION_PREPARED: 'العرض جاهز',
  QUOTATION_SENT: 'أُرسل العرض',
  SELECTED: 'تمّ اختيار العرض',
  ISSUANCE_PENDING: 'قيد إصدار الوثيقة',
  POLICY_ISSUED: 'صدرت الوثيقة',
  SENT_TO_BROKER: 'أُرسلت الوثيقة إلى المكتب',
  COMPLETED: 'اكتمل',
  NOT_SELECTED: 'لم يُختَر العرض',
  DECLINED: 'اعتذرت الشركة',
  EXPIRED: 'انتهت صلاحية العرض',
  CANCELLED: 'أُلغي الطلب',
};

/**
 * 🔴 WHO MAY MOVE A REQUEST WHERE. A request's state is never assigned: `GateRepository.move`
 * writes it only as `from -> to` with the `from` in the WHERE, so two people moving the same
 * request cannot both win (`meta/lex/race-safe-invariants.md`).
 *
 * `COMPANY_MOVES` are the moves a person at the company makes by hand. Every other move happens
 * as part of an act that has its own route and its own check:
 *   INFORMATION_REQUIRED  <- asking for information      (and back, when the office answers)
 *   QUOTATION_PREPARED    <- a price submitted for approval
 *   QUOTATION_SENT        <- a price approved
 *   SELECTED/NOT_SELECTED <- the customer's choice, from the office
 *   ISSUANCE_PENDING      <- the company beginning to issue, or the office returning a policy
 *   POLICY_ISSUED         <- the policy issued
 *   SENT_TO_BROKER        <- its file reaching the office, read whole
 *   COMPLETED             <- the office receiving it
 *   EXPIRED               <- the quotation's validity passing
 *   CANCELLED             <- the office withdrawing the request
 */
export const COMPANY_MOVES: Partial<
  Record<GateRequestState, readonly GateRequestState[]>
> = {
  NEW: ['UNDER_REVIEW', 'DECLINED'],
  UNDER_REVIEW: ['UNDERWRITING', 'DECLINED'],
  INFORMATION_REQUIRED: ['DECLINED'],
  UNDERWRITING: ['UNDER_REVIEW', 'DECLINED'],
  QUOTATION_PREPARED: ['DECLINED'],
};

/** States in which the company may still ask the office for information. */
export const CAN_ASK_INFORMATION: readonly GateRequestState[] = [
  'NEW',
  'UNDER_REVIEW',
  'UNDERWRITING',
];

/**
 * After the customer's choice a missing paper is still asked for (item 9), and the request STAYS where it
 * is: asking does not undo the choice, and the unanswered question is what stops the issue.
 */
export const CAN_ASK_WHILE_ISSUING: readonly GateRequestState[] = [
  'SELECTED',
  'ISSUANCE_PENDING',
];

/** «An expired quotation is extended or repriced first» — also while its policy is being issued. */
export const CAN_EXTEND: readonly GateRequestState[] = [
  'QUOTATION_SENT',
  'EXPIRED',
  'SELECTED',
  'ISSUANCE_PENDING',
];

/** States in which a FIRST price may be prepared. */
export const CAN_PREPARE_ORIGINAL: readonly GateRequestState[] = [
  'NEW',
  'UNDER_REVIEW',
  'UNDERWRITING',
  'QUOTATION_PREPARED',
];

/** States that are over: nothing more is prepared, asked or sent. */
export const GATE_TERMINAL: readonly GateRequestState[] = [
  'NOT_SELECTED',
  'DECLINED',
  'CANCELLED',
];

/** A written reason — for a decline, a return, an amendment — is at least this long. */
export const GATE_REASON_MIN_LENGTH = 10;

/** One item of an «information required» request. */
export interface GateInformationItem {
  kind: 'BOX' | 'DOCUMENT';
  label: string;
}

/** One box of the request as it left the office: its label, its type and its value. */
export interface GateFormBox {
  label: string;
  dataType: string;
  value: string;
}

/**
 * What the company's four figures count (source paper §19). Each counts ONLY the company's own
 * rows; the figures that need a policy (issuance time, premium collected) are part 2.
 */
export interface GateFigures {
  /** Requests received. */
  received: number;
  /** Quote Response Time — mean hours from receipt to the first quotation sent; null with none. */
  responseTimeHours: number | null;
  /** Quote Response Rate — requests answered with a quotation, of those received. */
  responseRatePercent: number | null;
  /** Information Request Rate — requests on which information was asked, of those received. */
  informationRequestRatePercent: number | null;
  /** Decline Rate — requests declined, of those received. */
  declineRatePercent: number | null;
}

function percent(part: number, whole: number): number | null {
  if (whole === 0) return null;
  return Math.round((part / whole) * 1000) / 10;
}

export function computeGateFigures(
  rows: readonly {
    sentAt: Date;
    state: GateRequestState;
    firstQuotationAt: Date | null;
    askedInformation: boolean;
  }[],
): GateFigures {
  const received = rows.length;
  const quoted = rows.filter((r) => r.firstQuotationAt !== null);
  const totalHours = quoted.reduce(
    (sum, r) =>
      sum +
      ((r.firstQuotationAt as Date).getTime() - r.sentAt.getTime()) / 3_600_000,
    0,
  );
  return {
    received,
    responseTimeHours:
      quoted.length === 0
        ? null
        : Math.round((totalHours / quoted.length) * 10) / 10,
    responseRatePercent: percent(quoted.length, received),
    informationRequestRatePercent: percent(
      rows.filter((r) => r.askedInformation).length,
      received,
    ),
    declineRatePercent: percent(
      rows.filter((r) => r.state === 'DECLINED').length,
      received,
    ),
  };
}
