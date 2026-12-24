import { apiGet, apiPost } from '../auth/api-client';
import type { TranslationKey } from '../i18n/translations';

/**
 * MODULE 5, OWNER DECISION 211 — the office's agreement with an insurer.
 *
 * ⛔ THERE IS NO RATE IN ANY TYPE HERE, because there is none in the response: her answer 7 is
 * «the api omits the rate; hiding it on screen is not enough». A reader who may see commission
 * rates gets them from `listCommissionAgreements` — the route that has always served them and
 * whose own guard decides — and the tab calls that only for someone holding one of its codes.
 */

export type PremiumCollectionBy = 'BROKER' | 'INSURER';
export type RemittanceBasis = 'FROM_COLLECTION_DATE' | 'FROM_MONTH_END';
export type CommissionSettlementCycle =
  | 'MONTHLY'
  | 'QUARTERLY'
  | 'SEMI_ANNUAL'
  | 'ANNUAL';

/** The owner's own list, in her order (answer 4). */
export const SETTLEMENT_CYCLES: readonly CommissionSettlementCycle[] = [
  'MONTHLY',
  'QUARTERLY',
  'SEMI_ANNUAL',
  'ANNUAL',
];

export const SETTLEMENT_CYCLE_LABEL_KEY = {
  MONTHLY: 'insAgrCycleMonthly',
  QUARTERLY: 'insAgrCycleQuarterly',
  SEMI_ANNUAL: 'insAgrCycleSemiAnnual',
  ANNUAL: 'insAgrCycleAnnual',
} as const satisfies Record<CommissionSettlementCycle, TranslationKey>;

export const COLLECTION_BY_LABEL_KEY = {
  BROKER: 'insAgrCollectionBroker',
  INSURER: 'insAgrCollectionInsurer',
} as const satisfies Record<PremiumCollectionBy, TranslationKey>;

export const REMITTANCE_BASIS_LABEL_KEY = {
  FROM_COLLECTION_DATE: 'insAgrBasisCollection',
  FROM_MONTH_END: 'insAgrBasisMonthEnd',
} as const satisfies Record<RemittanceBasis, TranslationKey>;

export interface InsurerAgreementTerms {
  agreementReference: string | null;
  /** A calendar day, `YYYY-MM-DD`. */
  startsOn: string | null;
  endsOn: string | null;
  signedFileRef: string | null;
  premiumCollectionBy: PremiumCollectionBy | null;
  remittanceDays: number | null;
  remittanceBasis: RemittanceBasis | null;
  maxClientCreditDays: number | null;
  quoteResponseDays: number | null;
  commissionPaymentDays: number | null;
  commissionSettlementCycle: CommissionSettlementCycle | null;
}

export interface InsurerAgreementVersion extends InsurerAgreementTerms {
  id: string;
  changeNote: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  /** Derived from the end date; `null` when no end date is recorded. */
  status: 'IN_EFFECT' | 'ENDED' | null;
}

export interface InsurerDpa {
  state: 'NO_VENDOR' | 'NOT_IN_FORCE' | 'IN_FORCE';
  vendorId: string | null;
  signedAt: string | null;
  expiresAt: string | null;
  dpoApproved: boolean;
}

export interface InsurerAgreementRecord {
  inForce: InsurerAgreementVersion | null;
  history: InsurerAgreementVersion[];
  dataProcessingAgreement: InsurerDpa;
}

/** What a submission sends: the WHOLE set of terms, each one present only when it has a value. */
export type RecordInsurerAgreementInput = Partial<{
  agreementReference: string;
  startsOn: string;
  endsOn: string;
  signedFileRef: string;
  premiumCollectionBy: PremiumCollectionBy;
  remittanceDays: number;
  remittanceBasis: RemittanceBasis;
  maxClientCreditDays: number;
  quoteResponseDays: number;
  commissionPaymentDays: number;
  commissionSettlementCycle: CommissionSettlementCycle;
  changeNote: string;
}>;

export function getInsurerAgreement(
  insurerId: string,
): Promise<InsurerAgreementRecord> {
  return apiGet(`/insurers/${encodeURIComponent(insurerId)}/agreement`);
}

export function recordInsurerAgreement(
  insurerId: string,
  body: RecordInsurerAgreementInput,
): Promise<InsurerAgreementRecord> {
  return apiPost(`/insurers/${encodeURIComponent(insurerId)}/agreement`, body);
}
