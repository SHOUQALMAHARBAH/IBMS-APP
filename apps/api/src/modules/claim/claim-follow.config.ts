import { Prisma } from '@ibms/db';
import { DECLARATION_REASON_MIN_LENGTH } from '../../common/declaration-reason';
import type {
  ClaimCompanyDecisionKind,
  ClaimNoticeChannel,
  ClaimStatus,
} from '@ibms/db';

/**
 * MODULE 10 («قرارات ٩ تشرين الأول» رقم ٤٣ and owner decision 223) — THE CLAIM, FOLLOWED AND NOT HANDLED.
 *
 * «المطالبات مش شغل الوسيط. الوسيط إله بس يعرف إنه لهذا العميل مطالبة ويتبع إيش صار فيها».
 *
 * Everything here is PURE: the states, the mapping the migration applied, the amount the figures
 * read, the next step a claim's record shows, and the counts that are shown beside it. The
 * service reads rows and calendars and hands them in.
 */

/** The six states a claim is in from module 10 on. */
export const LIGHT_CLAIM_STATES = [
  'REPORTED',
  'SENT_TO_COMPANY',
  'COMPANY_ASKED_FOR_PAPERS',
  'COMPANY_DECIDED',
  'CUSTOMER_TOLD',
  'CLOSED',
] as const satisfies readonly ClaimStatus[];
export type LightClaimState = (typeof LIGHT_CLAIM_STATES)[number];

/** The eight words no claim is IN any longer. They stay in the enum for the history. */
export const RETIRED_CLAIM_STATES = [
  'NOTIFIED',
  'REGISTERED',
  'DOCUMENTATION_IN_PROGRESS',
  'UNDER_ASSESSMENT',
  'APPROVED',
  'PARTIALLY_APPROVED',
  'DECLINED',
  'SETTLED',
] as const satisfies readonly ClaimStatus[];
export type RetiredClaimState = (typeof RETIRED_CLAIM_STATES)[number];

/**
 * THE MAPPING, as the migration `module_10_claims_follow` applied it. Kept here as well so a
 * spec can hold the two together: the SQL is the act and this is its statement.
 *
 * ⛔ NOTHING IS GUESSED. A SETTLED claim reads «company decided» because that much is certain;
 * whether the customer was told is not on record, so it is not claimed.
 */
export const LIGHT_STATE_FOR_OLD: Record<ClaimStatus, LightClaimState> = {
  NOTIFIED: 'REPORTED',
  REGISTERED: 'SENT_TO_COMPANY',
  DOCUMENTATION_IN_PROGRESS: 'SENT_TO_COMPANY',
  UNDER_ASSESSMENT: 'SENT_TO_COMPANY',
  APPROVED: 'COMPANY_DECIDED',
  PARTIALLY_APPROVED: 'COMPANY_DECIDED',
  DECLINED: 'COMPANY_DECIDED',
  SETTLED: 'COMPANY_DECIDED',
  CLOSED: 'CLOSED',
  REPORTED: 'REPORTED',
  SENT_TO_COMPANY: 'SENT_TO_COMPANY',
  COMPANY_ASKED_FOR_PAPERS: 'COMPANY_ASKED_FOR_PAPERS',
  COMPANY_DECIDED: 'COMPANY_DECIDED',
  CUSTOMER_TOLD: 'CUSTOMER_TOLD',
};

export function isLightState(status: string): status is LightClaimState {
  return (LIGHT_CLAIM_STATES as readonly string[]).includes(status);
}

/** The office's own figure for a company's answer to a claim — a row of the durations table. */
export const CLAIM_OFFICE_RESPONSE_PERIOD_WORKFLOW =
  'claim_followup_insurer_response';

/** The company still owes an answer in these two. */
export const CLAIM_WITH_COMPANY_STATES: readonly ClaimStatus[] = [
  'SENT_TO_COMPANY',
  'COMPANY_ASKED_FOR_PAPERS',
];

/** The states in which the claim's amount is read by the figures. */
export const CLAIM_DECIDED_STATES: readonly ClaimStatus[] = [
  'COMPANY_DECIDED',
  'CUSTOMER_TOLD',
  'CLOSED',
];

/** The old states whose settlement the figures counted before module 10. */
export const SETTLEMENT_COUNTED_BEFORE: readonly ClaimStatus[] = [
  'SETTLED',
  'CLOSED',
];

export const CLAIM_COMPANY_DECISION_KINDS = [
  'APPROVED',
  'PARTIALLY_APPROVED',
  'REFUSED',
] as const satisfies readonly ClaimCompanyDecisionKind[];

export const CLAIM_NOTICE_CHANNELS = [
  'PHONE',
  'IN_PERSON',
  'EMAIL',
  'TEXT_MESSAGE',
  'WHATSAPP',
  'LETTER',
] as const satisfies readonly ClaimNoticeChannel[];

/**
 * WhatsApp is not an approved means of telling a customer (owner decision 132, and
 * «قرارات ٩ تشرين الأول» رقم ٤٤: «الواتساب غير معتمد»). The enum value stays so a notice
 * recorded before this refusal stays readable; it is offered nowhere and refused by name.
 */
export const CLAIM_NOTICE_CHANNELS_NOT_APPROVED: readonly ClaimNoticeChannel[] =
  ['WHATSAPP'];

export const CLAIM_NOTICE_CHANNELS_OFFERED: readonly ClaimNoticeChannel[] =
  CLAIM_NOTICE_CHANNELS.filter(
    (c) => !CLAIM_NOTICE_CHANNELS_NOT_APPROVED.includes(c),
  );

/** Reasons are sentences, not a tick: the same floor a transfer reason has (decision 188/1). */
export const CLAIM_REASON_MIN_LENGTH = DECLARATION_REASON_MIN_LENGTH;

// ─── The amount the figures read ─────────────────────────────────────────────────────────────

type Money = Prisma.Decimal | string | null;

export interface FigureClaimRow {
  status: ClaimStatus;
  statusBeforeModule10: ClaimStatus | null;
  /** The decision no other decision corrects, or null. */
  decisionInForce: {
    decision: ClaimCompanyDecisionKind;
    approvedAmount: Money;
  } | null;
  /** `Settlement.netSettlement`, where an old settlement exists. */
  settlementNet: Money;
}

/**
 * Whether a claim is one the figures count at all, and with what amount.
 *
 * Loss ratio, the claims dashboard, profitability, the executive board and insurer performance
 * all read this ONE answer:
 *
 *   1. the amount THE COMPANY APPROVED, where a decision is recorded;
 *   2. otherwise the old settlement — and ONLY where the claim had been SETTLED or CLOSED before
 *      the change, which is exactly the set those figures counted then. An old settlement that
 *      was still waiting for its second approval was not counted, and is not counted now.
 *
 * `counted: false` means the claim contributes nothing — not a zero, an absence.
 */
export function claimAmountForFigures(row: FigureClaimRow): {
  counted: boolean;
  amount: Money;
} {
  if (
    row.decisionInForce !== null &&
    (CLAIM_DECIDED_STATES as readonly string[]).includes(row.status)
  ) {
    return {
      counted: true,
      amount:
        row.decisionInForce.decision === 'REFUSED'
          ? null
          : row.decisionInForce.approvedAmount,
    };
  }
  if (
    row.statusBeforeModule10 !== null &&
    (SETTLEMENT_COUNTED_BEFORE as readonly string[]).includes(
      row.statusBeforeModule10,
    )
  ) {
    return { counted: true, amount: row.settlementNet };
  }
  return { counted: false, amount: null };
}

/**
 * The Prisma `where` that selects exactly the claims `claimAmountForFigures` counts. The three
 * figure repositories filter with this and then read the amount with the function above, so the
 * set and the amount cannot drift apart.
 */
export const CLAIMS_COUNTED_BY_FIGURES_WHERE = {
  OR: [
    { statusBeforeModule10: { in: [...SETTLEMENT_COUNTED_BEFORE] } },
    {
      status: { in: [...CLAIM_DECIDED_STATES] },
      companyDecisions: { some: {} },
    },
  ],
} satisfies Prisma.ClaimWhereInput;

/** What the figure repositories select off each counted claim. */
export const CLAIM_FIGURE_SELECT = {
  status: true,
  statusBeforeModule10: true,
  settlement: { select: { netSettlement: true } },
  companyDecisions: {
    where: { correctedBy: null },
    orderBy: { recordedAt: 'desc' },
    take: 1,
    select: { decision: true, approvedAmount: true },
  },
} satisfies Prisma.ClaimSelect;

export function figureAmountOf(claim: {
  status: ClaimStatus;
  statusBeforeModule10: ClaimStatus | null;
  settlement: { netSettlement: Prisma.Decimal | null } | null;
  companyDecisions: readonly {
    decision: ClaimCompanyDecisionKind;
    approvedAmount: Prisma.Decimal | null;
  }[];
}): Prisma.Decimal | null {
  const answer = claimAmountForFigures({
    status: claim.status,
    statusBeforeModule10: claim.statusBeforeModule10,
    decisionInForce: claim.companyDecisions.at(0) ?? null,
    settlementNet: claim.settlement?.netSettlement ?? null,
  });
  return answer.amount === null ? null : new Prisma.Decimal(answer.amount);
}

// ─── The next step ───────────────────────────────────────────────────────────────────────────

/**
 * What the claim's record says to do next. ONE step, the one that moves the claim; the screen
 * words it. `null` on a closed claim.
 */
export type ClaimNextStep =
  | 'SEND_TO_COMPANY'
  | 'AWAIT_COMPANY'
  | 'COMPLETE_PAPERS'
  | 'RECORD_DECISION_AS_ARRIVED'
  | 'RECORD_NEW_DECISION'
  | 'TELL_CUSTOMER'
  | 'CLOSE';

export function nextStepFor(input: {
  status: ClaimStatus;
  hasDecisionInForce: boolean;
  /** The claim was opened again after the decision in force was recorded (decision 231/2). */
  reopenedAfterDecision?: boolean;
}): ClaimNextStep | null {
  switch (input.status) {
    case 'REPORTED':
      return 'SEND_TO_COMPANY';
    case 'SENT_TO_COMPANY':
      return 'AWAIT_COMPANY';
    case 'COMPANY_ASKED_FOR_PAPERS':
      return 'COMPLETE_PAPERS';
    case 'COMPANY_DECIDED':
      // A claim decided BEFORE the change carries the old word and no decision row: the customer
      // cannot be told of a decision that is not on record as it arrived.
      if (!input.hasDecisionInForce) return 'RECORD_DECISION_AS_ARRIVED';
      // Decision 231/2 — it was opened because the company answered again: the new decision comes
      // first, and only then is the customer told.
      return input.reopenedAfterDecision === true
        ? 'RECORD_NEW_DECISION'
        : 'TELL_CUSTOMER';
    case 'CUSTOMER_TOLD':
      return 'CLOSE';
    default:
      return null;
  }
}

// ─── The fourteen days (decision 223/1) ──────────────────────────────────────────────────────

/** Whole calendar days from one date to another, on the dates as written (UTC midnight). */
export function calendarDaysBetween(from: Date, to: Date): number {
  const a = Date.UTC(
    from.getUTCFullYear(),
    from.getUTCMonth(),
    from.getUTCDate(),
  );
  const b = Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate());
  return Math.round((b - a) / 86_400_000);
}

export function addCalendarDays(from: Date, days: number): Date {
  return new Date(
    Date.UTC(
      from.getUTCFullYear(),
      from.getUTCMonth(),
      from.getUTCDate() + days,
    ),
  );
}

export interface CompanyDecisionPeriodView {
  /** The figure from the legal-values register, or null when no row is in force. */
  days: number | null;
  /** The day the company held the papers complete; null ⟶ the count has not started. */
  papersCompleteOn: Date | null;
  /** The last day of the period, when it has started and the figure is known. */
  lastDay: Date | null;
  daysElapsed: number | null;
  /** Past its last day with no decision recorded. */
  passed: boolean;
}

/**
 * The company's own period for deciding, counted in CALENDAR days from the day it held the
 * papers complete — the source writes «يوماً», and «يوم عمل» where it means working days.
 *
 * ⛔ Without the papers-complete date nothing is counted: `lastDay` and `daysElapsed` are null,
 * and the screen says what is missing rather than starting a clock from a date nobody recorded.
 */
export function companyDecisionPeriod(input: {
  days: number | null;
  papersCompleteOn: Date | null;
  decided: boolean;
  today: Date;
}): CompanyDecisionPeriodView {
  if (input.papersCompleteOn === null || input.days === null) {
    return {
      days: input.days,
      papersCompleteOn: input.papersCompleteOn,
      lastDay: null,
      daysElapsed: null,
      passed: false,
    };
  }
  const lastDay = addCalendarDays(input.papersCompleteOn, input.days);
  const daysElapsed = calendarDaysBetween(input.papersCompleteOn, input.today);
  return {
    days: input.days,
    papersCompleteOn: input.papersCompleteOn,
    lastDay,
    daysElapsed,
    passed: !input.decided && daysElapsed > input.days,
  };
}

// ─── «راكد» (decision 188/3) ─────────────────────────────────────────────────────────────────

/**
 * A claim is «راكد» when it has sat in ONE state longer than the limit the OFFICE set. With no
 * limit set, no claim is ever marked — «لا يُخترَع رقم». A closed claim is never stale.
 */
export function isClaimStale(input: {
  status: ClaimStatus;
  daysInState: number;
  officeLimitDays: number | null;
}): boolean {
  if (input.officeLimitDays === null) return false;
  if (input.status === 'CLOSED') return false;
  return input.daysInState > input.officeLimitDays;
}

// ─── The loss adjuster's licence (item 12) ───────────────────────────────────────────────────

/** Declared, never blocked: the screen says the licence has expired and accepts the record. */
export function adjusterLicenceExpired(
  licenceExpiresOn: Date | null,
  today: Date,
): boolean {
  if (licenceExpiresOn === null) return false;
  return calendarDaysBetween(licenceExpiresOn, today) > 0;
}

// ─── Audit snapshots: what changed, never the customer's words ───────────────────────────────

export function companyDecisionAuditSnapshot(row: {
  id: string;
  claimId: string;
  decision: ClaimCompanyDecisionKind;
  decidedOn: Date;
  approvedAmount: Prisma.Decimal | null;
  hasReason: boolean;
  hasPaper: boolean;
  correctsDecisionId: string | null;
}): Prisma.InputJsonObject {
  return {
    claimCompanyDecisionId: row.id,
    claimId: row.claimId,
    decision: row.decision,
    decidedOn: row.decidedOn.toISOString().split('T')[0],
    approvedAmount: row.approvedAmount ? row.approvedAmount.toFixed(3) : null,
    hasReason: row.hasReason,
    hasPaper: row.hasPaper,
    correctsDecisionId: row.correctsDecisionId,
  };
}

export function customerNoticeAuditSnapshot(row: {
  id: string;
  claimId: string;
  decisionId: string;
  toldByUserId: string;
  toldAt: Date;
  channel: ClaimNoticeChannel;
}): Prisma.InputJsonObject {
  return {
    claimCustomerNoticeId: row.id,
    claimId: row.claimId,
    decisionId: row.decisionId,
    toldByUserId: row.toldByUserId,
    toldAt: row.toldAt.toISOString(),
    channel: row.channel,
  };
}

// ─── Line families, for the office's list of required papers ───────

export const CLAIM_LINE_FAMILIES = [
  'motor',
  'property',
  'medical',
  'liability',
  'marine',
  'other',
] as const;

// ─── The legal-values register's codes this module READS ───────────
//
// Source as we hold it: the Central Bank session, day one, file 3 — a presentation ABOUT the
// vehicle-claims settlement instructions of 2024. We do not hold the instrument itself, so each
// row says so and carries no article and no page.

/** 14 CALENDAR days from the day the company held the papers complete (decision 223/1). */
export const CLAIM_COMPANY_DECISION_DAYS_CODE =
  'MOTOR_CLAIM_COMPANY_DECISION_CALENDAR_DAYS';

/** The vehicle-claim periods shown as REFERENCE beside a motor claim, in reading order. */
export const MOTOR_CLAIM_REFERENCE_CODES = [
  'MOTOR_CLAIM_INSPECTION_WORKING_DAYS',
  'MOTOR_CLAIM_MISSING_PAPERS_NOTICE_WORKING_DAYS',
  CLAIM_COMPANY_DECISION_DAYS_CODE,
  'MOTOR_CLAIM_PAYMENT_WORKING_DAYS_UP_TO_THRESHOLD',
  'MOTOR_CLAIM_PAYMENT_WORKING_DAYS_ABOVE_THRESHOLD',
  'MOTOR_CLAIM_PAYMENT_THRESHOLD_JOD',
] as const;

/** The permission that alone opens a medical paper. */
export const CLAIM_MEDICAL_DOCUMENT_READ = 'claim.medical-document.read';
/** Holds the act of telling the customer — and, with it, sight of his phone and e-mail on the claim. */
export const CLAIM_CUSTOMER_INFORM = 'claim.customer.inform';
