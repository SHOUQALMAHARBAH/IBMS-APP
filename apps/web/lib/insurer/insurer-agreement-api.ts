import {
  apiFetchBlob,
  apiGet,
  apiPost,
  apiPostFormData,
} from '../auth/api-client';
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

/** MODULE 9 item 4 — the whole commission with the first instalment, or a share with each. */
export type CommissionEarning = 'WHOLE_ON_FIRST_INSTALMENT' | 'PER_INSTALMENT';
export const COMMISSION_EARNINGS: readonly CommissionEarning[] = [
  'PER_INSTALMENT',
  'WHOLE_ON_FIRST_INSTALMENT',
];
export const COMMISSION_EARNING_LABEL_KEY = {
  PER_INSTALMENT: 'm9cEarnPerInstalment',
  WHOLE_ON_FIRST_INSTALMENT: 'm9cEarnWhole',
} as const satisfies Record<CommissionEarning, TranslationKey>;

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
  /** MODULE 10 item 8 — optional on the wire: a payload from before it reads as «not set». */
  claimResponseDays?: number | null;
  commissionPaymentDays: number | null;
  commissionSettlementCycle: CommissionSettlementCycle | null;
  /** MODULE 9 item 4 — optional on the wire, like the claim days above. */
  commissionEarning?: CommissionEarning | null;
}

export interface InsurerAgreementVersion extends InsurerAgreementTerms {
  id: string;
  changeNote: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  /** Derived from the end date; `null` when no end date is recorded. */
  status: 'IN_EFFECT' | 'ENDED' | null;
  /** OWNER DECISION 217 — «موقوفة». A fact of its own, beside `status`: an agreement can be in
   *  its dates and suspended at once. ⛔ It warns and never blocks. */
  suspended: boolean;
  /** What THIS row did, so the history can say «أُوقفت» / «رُفع الإيقاف» on the row that did it. */
  suspensionAct: 'SUSPENDED' | 'LIFTED' | null;
  /** The written reason of the latest suspension act. */
  suspensionNote: string | null;
  /** OWNER DECISION 215 item 6 — the signed copy itself, when one was uploaded. */
  /**
   * OPTIONAL ON THE WIRE, deliberately. An api that predates this field sends none, and a pane
   * that tests `!== null` then reads a property of `undefined` and takes the whole tab down —
   * the fixture suite found exactly that on the first push. Read it as `?? null`.
   */
  signedCopy?: { fileName: string; byteSize: number } | null;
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
  claimResponseDays: number;
  commissionPaymentDays: number;
  commissionSettlementCycle: CommissionSettlementCycle;
  commissionEarning: CommissionEarning;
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


/* ───────────── OWNER DECISIONS 217 («موقوفة») AND 215 item 6 (the signed copy) ───────────── */

export const SIGNED_COPY_MAX_BYTES = 2 * 1024 * 1024;

export function suspendInsurerAgreement(
  insurerId: string,
  reason: string,
): Promise<InsurerAgreementRecord> {
  return apiPost(`/insurers/${encodeURIComponent(insurerId)}/agreement/suspend`, {
    reason,
  });
}

export function liftInsurerAgreementSuspension(
  insurerId: string,
  reason: string,
): Promise<InsurerAgreementRecord> {
  return apiPost(
    `/insurers/${encodeURIComponent(insurerId)}/agreement/lift-suspension`,
    { reason },
  );
}

export function attachAgreementSignedCopy(
  insurerId: string,
  file: File,
): Promise<InsurerAgreementRecord> {
  const form = new FormData();
  form.append('file', file);
  return apiPostFormData(
    `/insurers/${encodeURIComponent(insurerId)}/agreement/signed-copy`,
    form,
  );
}

export function downloadAgreementSignedCopy(
  insurerId: string,
  rowId: string,
): Promise<Blob> {
  return apiFetchBlob(
    `/insurers/${encodeURIComponent(insurerId)}/agreement/rows/${encodeURIComponent(rowId)}/signed-copy`,
  );
}

/**
 * The insurers whose agreement is suspended — the mark on the insurers LIST.
 *
 * ⛔ A route of its own, asked only on behalf of a reader who holds an agreement code: the list's
 * own payload is unchanged, so a reader who may open the list and not the agreement is sent
 * nothing about it (the module's own rule — a reader who may not see a fact is not sent it).
 */
export async function listSuspendedAgreementInsurerIds(): Promise<string[]> {
  const body = await apiGet<{ insurerIds: string[] }>(
    '/insurer-agreements/suspended',
  );
  return body.insurerIds;
}
