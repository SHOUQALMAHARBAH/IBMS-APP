import type { InsurerAgreement } from '@ibms/db';
import type { InsurerAgreementTerms } from '../../repositories/insurer-agreement.repository';

/*
 * MODULE 5 PART 1 — the pure half of the office's agreement with an insurer.
 *
 * ## ⛔ THERE IS NO COMMISSION RATE IN THIS FILE, AND THAT IS THE RULE (owner decision 211 answer 7)
 *
 * «whoever reads the agreement does not see the commission rate unless he already holds the
 * existing permission to read it. The api omits the rate; hiding it on screen is not enough.»
 *
 * The agreement's own response NEVER carries a rate, for anybody. The rates stay where they have
 * always been — `GET /commission/agreements?insurerId=…`, which answers 403 to anyone outside its
 * own four codes — and the screen asks that route only for a reader who holds one of them. So
 * «the api omits the rate» is true by construction rather than by a branch somebody could get
 * wrong: there is no field here to forget to strip. `insurer-agreement.e2e-spec.ts` asserts both
 * sides by role name, and asserts that no key of this response is named like a rate.
 *
 * ## ⛔ AND NOTHING HERE COMPUTES A DATE OR AN AMOUNT
 *
 * No function in this file takes a duration and returns a deadline. The days are returned as the
 * numbers the office entered (module paper §٤.٢ and prohibition 3). `agreementStatus` below reads
 * the CONTRACT's own end date against today, which is a fact about the contract and not a
 * deadline on anybody.
 */

export const PREMIUM_COLLECTION_BY = ['BROKER', 'INSURER'] as const;
export const REMITTANCE_BASES = [
  'FROM_COLLECTION_DATE',
  'FROM_MONTH_END',
] as const;
/** Owner decision 211 answer 4 — exactly these four, in this order. */
export const COMMISSION_SETTLEMENT_CYCLES = [
  'MONTHLY',
  'QUARTERLY',
  'SEMI_ANNUAL',
  'ANNUAL',
] as const;

/**
 * v5 agreement sheet field 7 «حالة الاتفاقية» names three: سارية / منتهية / موقوفة. Two are
 * DERIVED here from the contract's own dates, which is decision 71's rule for a licence state.
 * ⛔ «موقوفة» is not derived and not stored: no decision says who suspends an agreement or what
 * a suspended one stops, and a status nobody can set is a status that lies. `null` when the
 * contract carries no end date — an open-ended contract is neither.
 */
export type AgreementStatus = 'IN_EFFECT' | 'ENDED' | null;

export function agreementStatus(
  endsOn: Date | null,
  today: Date,
): AgreementStatus {
  if (endsOn === null) return null;
  const end = Date.UTC(
    endsOn.getUTCFullYear(),
    endsOn.getUTCMonth(),
    endsOn.getUTCDate(),
  );
  const now = Date.UTC(
    today.getUTCFullYear(),
    today.getUTCMonth(),
    today.getUTCDate(),
  );
  return now > end ? 'ENDED' : 'IN_EFFECT';
}

const day = (d: Date | null): string | null =>
  d === null ? null : d.toISOString().slice(0, 10);

export interface InsurerAgreementView {
  id: string;
  agreementReference: string | null;
  /** `YYYY-MM-DD` — a contract date is a day, never an instant. */
  startsOn: string | null;
  endsOn: string | null;
  signedFileRef: string | null;
  premiumCollectionBy: InsurerAgreement['premiumCollectionBy'];
  remittanceDays: number | null;
  remittanceBasis: InsurerAgreement['remittanceBasis'];
  maxClientCreditDays: number | null;
  quoteResponseDays: number | null;
  commissionPaymentDays: number | null;
  commissionSettlementCycle: InsurerAgreement['commissionSettlementCycle'];
  changeNote: string | null;
  /** When this VERSION of the terms began and (for history) stopped being the one in force. */
  effectiveFrom: string;
  effectiveTo: string | null;
  status: AgreementStatus;
}

export function deriveAgreementView(
  row: InsurerAgreement,
  today: Date,
): InsurerAgreementView {
  return {
    id: row.id,
    agreementReference: row.agreementReference,
    startsOn: day(row.startsOn),
    endsOn: day(row.endsOn),
    signedFileRef: row.signedFileRef,
    premiumCollectionBy: row.premiumCollectionBy,
    remittanceDays: row.remittanceDays,
    remittanceBasis: row.remittanceBasis,
    maxClientCreditDays: row.maxClientCreditDays,
    quoteResponseDays: row.quoteResponseDays,
    commissionPaymentDays: row.commissionPaymentDays,
    commissionSettlementCycle: row.commissionSettlementCycle,
    changeNote: row.changeNote,
    effectiveFrom: row.effectiveFrom.toISOString(),
    effectiveTo: row.effectiveTo?.toISOString() ?? null,
    status: agreementStatus(row.endsOn, today),
  };
}

export function termsOf(row: InsurerAgreement): InsurerAgreementTerms {
  return {
    agreementReference: row.agreementReference,
    startsOn: row.startsOn,
    endsOn: row.endsOn,
    signedFileRef: row.signedFileRef,
    premiumCollectionBy: row.premiumCollectionBy,
    remittanceDays: row.remittanceDays,
    remittanceBasis: row.remittanceBasis,
    maxClientCreditDays: row.maxClientCreditDays,
    quoteResponseDays: row.quoteResponseDays,
    commissionPaymentDays: row.commissionPaymentDays,
    commissionSettlementCycle: row.commissionSettlementCycle,
  };
}

export const EMPTY_TERMS: InsurerAgreementTerms = {
  agreementReference: null,
  startsOn: null,
  endsOn: null,
  signedFileRef: null,
  premiumCollectionBy: null,
  remittanceDays: null,
  remittanceBasis: null,
  maxClientCreditDays: null,
  quoteResponseDays: null,
  commissionPaymentDays: null,
  commissionSettlementCycle: null,
};

/**
 * Are two sets of terms the same? Dates compare by DAY. Used so that saving the form unchanged
 * adds no row: a chain whose every other link says the same thing is a history nobody can read.
 */
export function sameTerms(
  a: InsurerAgreementTerms,
  b: InsurerAgreementTerms,
): boolean {
  return (
    a.agreementReference === b.agreementReference &&
    day(a.startsOn) === day(b.startsOn) &&
    day(a.endsOn) === day(b.endsOn) &&
    a.signedFileRef === b.signedFileRef &&
    a.premiumCollectionBy === b.premiumCollectionBy &&
    a.remittanceDays === b.remittanceDays &&
    a.remittanceBasis === b.remittanceBasis &&
    a.maxClientCreditDays === b.maxClientCreditDays &&
    a.quoteResponseDays === b.quoteResponseDays &&
    a.commissionPaymentDays === b.commissionPaymentDays &&
    a.commissionSettlementCycle === b.commissionSettlementCycle
  );
}

/**
 * The insurer's data-processing agreement, as the insurer's file states it (module 5 Part 2).
 *
 *   NO_VENDOR     — no vendor row names this insurer, so no agreement can have been recorded.
 *   NOT_IN_FORCE  — a vendor row exists and holds no signed, unexpired agreement.
 *   IN_FORCE      — a signed, unexpired agreement exists (`dpoApproved` says whether the DPO has
 *                   approved it — the existing flow's second step).
 *
 * ⛔ NONE OF THESE BLOCKS ANYTHING. «غيابها ينبّه ويُسجَّل ولا يمنع العمل»: the state is shown
 * with a warning when it is not IN_FORCE, and written into the audit row of every agreement
 * version recorded while it is absent.
 */
export type InsurerDpaState = 'NO_VENDOR' | 'NOT_IN_FORCE' | 'IN_FORCE';

export interface InsurerDpaView {
  state: InsurerDpaState;
  vendorId: string | null;
  signedAt: string | null;
  expiresAt: string | null;
  dpoApproved: boolean;
}

export function deriveDpaView(
  vendor: { id: string } | null,
  activeDpa: {
    signedAt: Date | null;
    expiresAt: Date | null;
    dpoApprovedByUserId: string | null;
  } | null,
): InsurerDpaView {
  if (vendor === null) {
    return {
      state: 'NO_VENDOR',
      vendorId: null,
      signedAt: null,
      expiresAt: null,
      dpoApproved: false,
    };
  }
  if (activeDpa === null) {
    return {
      state: 'NOT_IN_FORCE',
      vendorId: vendor.id,
      signedAt: null,
      expiresAt: null,
      dpoApproved: false,
    };
  }
  return {
    state: 'IN_FORCE',
    vendorId: vendor.id,
    signedAt: activeDpa.signedAt?.toISOString() ?? null,
    expiresAt: activeDpa.expiresAt?.toISOString() ?? null,
    dpoApproved: activeDpa.dpoApprovedByUserId !== null,
  };
}

export interface InsurerAgreementRecord {
  /** The terms in force, or null when the office has recorded no agreement with this company. */
  inForce: InsurerAgreementView | null;
  /** Every earlier version, newest first. Never includes `inForce`. */
  history: InsurerAgreementView[];
  dataProcessingAgreement: InsurerDpaView;
}
