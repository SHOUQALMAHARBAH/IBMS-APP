import type { CommissionEarning, InsurerAgreement } from '@ibms/db';
import type {
  InsurerAgreementTerms,
  InsurerAgreementWithCopy,
} from '../../repositories/insurer-agreement.repository';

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
/** MODULE 9 item 4 — when an instalment paid by the customer earns the commission. */
export const COMMISSION_EARNINGS = [
  'PER_INSTALMENT',
  'WHOLE_ON_FIRST_INSTALMENT',
] as const satisfies readonly CommissionEarning[];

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
  claimResponseDays: number | null;
  commissionPaymentDays: number | null;
  commissionSettlementCycle: InsurerAgreement['commissionSettlementCycle'];
  commissionEarning: InsurerAgreement['commissionEarning'];
  changeNote: string | null;
  /** When this VERSION of the terms began and (for history) stopped being the one in force. */
  effectiveFrom: string;
  effectiveTo: string | null;
  status: AgreementStatus;
  /**
   * OWNER DECISION 217 — «موقوفة». Its own field and NOT a third `status`: an agreement can be
   * suspended and ended at once, and both are true. It warns; nothing reads it to refuse.
   */
  suspended: boolean;
  /**
   * What THIS row did about suspension, against the row before it: it suspended, it lifted, or
   * neither. The chain is how «when, and why» is read back, so the act is named per row.
   */
  suspensionAct: SuspensionAct;
  /** The written reason of that act; carried on the rows that follow while it stays suspended. */
  suspensionNote: string | null;
  /** OWNER DECISION 215 item 6 — the stored signed copy this row points at, by name and size. */
  signedCopy: { fileName: string; byteSize: number | null } | null;
}
export type SuspensionAct = 'SUSPENDED' | 'LIFTED' | null;

export function deriveAgreementView(
  row: InsurerAgreementWithCopy,
  today: Date,
  /** The row this one superseded, or null for the first of the chain. */
  previous: Pick<InsurerAgreement, 'suspended'> | null = null,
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
    claimResponseDays: row.claimResponseDays,
    commissionPaymentDays: row.commissionPaymentDays,
    commissionSettlementCycle: row.commissionSettlementCycle,
    commissionEarning: row.commissionEarning,
    changeNote: row.changeNote,
    effectiveFrom: row.effectiveFrom.toISOString(),
    effectiveTo: row.effectiveTo?.toISOString() ?? null,
    status: agreementStatus(row.endsOn, today),
    suspended: row.suspended,
    suspensionAct:
      row.suspended && !(previous?.suspended ?? false)
        ? 'SUSPENDED'
        : !row.suspended && (previous?.suspended ?? false)
          ? 'LIFTED'
          : null,
    suspensionNote: row.suspensionNote,
    signedCopy:
      row.signedCopyDocument === null
        ? null
        : {
            fileName: row.signedCopyDocument.fileName,
            byteSize: row.signedCopyDocument.content?.byteSize ?? null,
          },
  };
}

/**
 * What a signed copy may be, DECIDED BY ITS FIRST BYTES (owner decision 215 item 6: «PDF or
 * images, checked by content»). The name and the browser's declared type are never consulted:
 * both are whatever the sender chose.
 */
export function signedCopyContentType(bytes: Buffer): string | null {
  if (bytes.subarray(0, 5).toString('latin1') === '%PDF-') {
    return 'application/pdf';
  }
  if (
    bytes.length >= 8 &&
    bytes
      .subarray(0, 8)
      .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return 'image/png';
  }
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return 'image/jpeg';
  }
  return null;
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
    claimResponseDays: row.claimResponseDays,
    commissionPaymentDays: row.commissionPaymentDays,
    commissionSettlementCycle: row.commissionSettlementCycle,
    commissionEarning: row.commissionEarning,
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
  claimResponseDays: null,
  commissionPaymentDays: null,
  commissionSettlementCycle: null,
  commissionEarning: null,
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
    a.claimResponseDays === b.claimResponseDays &&
    a.commissionPaymentDays === b.commissionPaymentDays &&
    a.commissionSettlementCycle === b.commissionSettlementCycle &&
    a.commissionEarning === b.commissionEarning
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
