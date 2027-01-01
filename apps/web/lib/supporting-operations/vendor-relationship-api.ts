import { apiFetchBlob, apiGet, apiPatch, apiPost } from '../auth/api-client';
import type {
  FormAnswer,
  FormTemplate,
} from '../operation-form/operation-form';
import type { RiskTier } from './vendor-api';

/** PRIV-STD-04, annex A. Mirrors `AGREEMENT_CLAUSES` on the api, compared at test time. */
export const AGREEMENT_CLAUSES = [
  'PURPOSE_AND_SCOPE',
  'SECURITY_MEASURES',
  'BREACH_NOTICE',
  'SUB_PROCESSORS',
  'EVIDENCE_OF_COMPLIANCE',
  'RETURN_OR_DESTROY',
  'CROSS_BORDER_TERMS',
] as const;
export type AgreementClause = (typeof AGREEMENT_CLAUSES)[number];

/** PRIV-STD-03, annex B. */
export const DISPOSAL_CHECKS = [
  'CERTIFICATE_PER_BATCH',
  'METHOD_FITS_GRADE',
  'CUSTODY_RECORDS',
  'SIGNS_CONFIDENTIALITY',
] as const;
export type DisposalCheck = (typeof DISPOSAL_CHECKS)[number];

export const ASSESSMENT_DECISIONS = [
  'APPROVED',
  'REFUSED',
  'MORE_INFORMATION',
] as const;
export type AssessmentDecision = (typeof ASSESSMENT_DECISIONS)[number];

export const REVIEW_RESULTS = [
  'CONTINUE',
  'CONTINUE_WITH_CONDITIONS',
  'END',
] as const;
export type ReviewResult = (typeof REVIEW_RESULTS)[number];

export interface VendorAssessment {
  id: string;
  serialYear: number | null;
  serialNumber: number | null;
  waiting: boolean;
  cancelled: boolean;
  decision: AssessmentDecision | null;
  note: string | null;
  writtenByMe: boolean;
  createdAt: string;
  createdByName: string | null;
  decidedAt: string | null;
  decidedByName: string | null;
  answers: FormAnswer[];
}

export interface VendorReview {
  id: string;
  reviewedOn: string;
  result: ReviewResult;
  refusedUpdatedAgreement: boolean;
  note: string | null;
  recordedByName: string | null;
}

export interface SubProcessor {
  id: string;
  name: string;
  service: string;
  outsideJordan: boolean;
  state: 'WAITING' | 'APPROVED' | 'OBJECTED' | 'ENDED';
  recordedByMe: boolean;
  approvedOn: string | null;
  endedOn: string | null;
  recordedAt: string;
  recordedByName: string | null;
  approvedByName: string | null;
}

export interface VendorRelationship {
  suggestedTiers: RiskTier[];
  contractStartedOn: string | null;
  crossBorderTransfer: boolean | null;
  usesSubProcessors: boolean | null;
  disposalChecks: DisposalCheck[];
  returnProof: { fileName: string } | null;
  form: FormTemplate;
  assessments: VendorAssessment[];
  reviews: VendorReview[];
  subProcessors: SubProcessor[];
}

export interface AgreementCoverage {
  mediumAndHigh: number;
  withoutAgreement: number;
  vendorIds: string[];
}

const at = (id: string) => `/vendors/${encodeURIComponent(id)}`;

export const getVendorRelationship = (id: string) =>
  apiGet<VendorRelationship>(`${at(id)}/relationship`);

export const getAgreementCoverage = () =>
  apiGet<AgreementCoverage>('/vendors/agreement-coverage');

export const saveVendorAssessment = (
  id: string,
  input: {
    answers: { key: string; value: string }[];
    crossBorderTransfer: boolean;
    usesSubProcessors: boolean;
    subProcessorDetails?: string;
    riskTier: RiskTier;
  },
) => apiPost<{ id: string }>(`${at(id)}/assessments`, input);

export const decideVendorAssessment = (
  id: string,
  assessmentId: string,
  input: {
    decision: AssessmentDecision;
    note?: string;
    combinedDutyReason?: string;
  },
) =>
  apiPost<{ id: string }>(
    `${at(id)}/assessments/${encodeURIComponent(assessmentId)}/decision`,
    input,
  );

export const setVendorContract = (id: string, contractStartedOn: string) =>
  apiPatch<{ id: string }>(`${at(id)}/contract`, { contractStartedOn });

export const setVendorDisposalChecks = (
  id: string,
  checks: readonly DisposalCheck[],
) => apiPatch<{ id: string }>(`${at(id)}/disposal-checks`, { checks });

export const recordVendorAnnualReview = (
  id: string,
  input: {
    reviewedOn: string;
    result: ReviewResult;
    refusedUpdatedAgreement: boolean;
    note?: string;
  },
) => apiPost<{ id: string }>(`${at(id)}/annual-review`, input);

export const addSubProcessor = (
  id: string,
  input: { name: string; service: string; outsideJordan: boolean },
) => apiPost<{ id: string }>(`${at(id)}/sub-processors`, input);

const subAt = (id: string, subId: string) =>
  `${at(id)}/sub-processors/${encodeURIComponent(subId)}`;

export const approveSubProcessor = (
  id: string,
  subId: string,
  combinedDutyReason?: string,
) =>
  apiPost<{ id: string }>(
    `${subAt(id, subId)}/approve`,
    combinedDutyReason ? { combinedDutyReason } : {},
  );

export const objectToSubProcessor = (
  id: string,
  subId: string,
  reason: string,
) => apiPost<{ id: string }>(`${subAt(id, subId)}/object`, { reason });

export const endSubProcessor = (id: string, subId: string) =>
  apiPost<{ id: string }>(`${subAt(id, subId)}/end`);

export const fileVendorReturnProof = (id: string, paperId: string) =>
  apiPost<{ id: string }>(`${at(id)}/return-proof`, { paperId });

export const openVendorReturnProof = (id: string) =>
  apiFetchBlob(`${at(id)}/return-proof`);

export const openSignedAgreement = (agreementId: string) =>
  apiFetchBlob(
    `/data-processing-agreements/${encodeURIComponent(agreementId)}/paper`,
  );
