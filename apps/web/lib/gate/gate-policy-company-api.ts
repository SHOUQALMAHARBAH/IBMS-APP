import { apiFetchBlob, apiGet, apiPost, apiPut } from '../auth/api-client';
import { saveBlob } from '../download-blob';
import type {
  ContractContentKey,
  LossReportingUnit,
  PolicyPartyRole,
} from '../policy/policy-api';
import type {
  CompanyGateDetail,
  GateRequestState,
  GateSumInsured,
  PricingApprovalMode,
  PricingModeView,
} from './gate-api';

/**
 * MODULE 19, PART 2 — what an INSURANCE COMPANY does after its price is chosen: it fills and issues the
 * policy, answers the changes its offices ask for, and keeps its own book. Every route is under
 * `/company-gate`, and the company is always the caller's own.
 *
 * ⛔ Nothing here carries the office's commission, its invoice, or what its customer paid it: no route
 * answers any of them to a company.
 */

const id = encodeURIComponent;

/** A paper that crossed between the two sides. Its bytes are asked for apart. */
export interface GateDocument {
  id: string;
  purpose: string;
  label: string;
  isMedical: boolean;
  uploadedBySide: 'OFFICE' | 'COMPANY';
  fileName: string;
  byteSize: number;
  uploadedByName: string | null;
  uploadedAt: string;
}

export interface GateParty {
  role: PolicyPartyRole;
  fullName: string;
  address: string | null;
  sharePercent: string | null;
}

export interface GateContractContent {
  insurerAddress: string | null;
  subjectMatter: string | null;
  natureOfRisks: string | null;
  concludedOn: string | null;
  inceptionTime: string | null;
  lossReportingPeriod: number | null;
  lossReportingUnit: LossReportingUnit | null;
  insurerSignedOn: string | null;
  insuredSignedOn: string | null;
  otherData: string | null;
}

export interface GateInstalment {
  amount: string;
  dueDate: string;
}

/** The policy as the company fills it: kept as typed until it is issued. */
export interface PolicyForm {
  policyNumber: string;
  issuedOn: string;
  inceptionDate: string;
  expiryDate: string;
  premium: string;
  taxes: string;
  fees: string;
  sumsInsured: GateSumInsured[];
  /** `code` is the limit's own name. */
  limits: GateSumInsured[];
  namedPerils: string[];
  extensions: string[];
  deductible: string;
  exclusions: string;
  conditions: string;
  content: GateContractContent;
  parties: GateParty[];
  instalments: GateInstalment[];
  splitReason: string;
  correctionNote: string;
}

export type IssueCheckName =
  | 'CUSTOMER'
  | 'COVERAGE'
  | 'LIMITS'
  | 'EXCLUSIONS'
  | 'PERIOD'
  | 'PRICE'
  | 'PAPERS'
  | 'APPROVALS';

export type IssueDifferenceCode =
  | 'CUSTOMER_NAME'
  | 'SUM_INSURED'
  | 'PERIL_MISSING'
  | 'PERIL_ADDED'
  | 'EXTENSION_MISSING'
  | 'EXTENSION_ADDED'
  | 'CONDITIONS'
  | 'LIMIT'
  | 'DEDUCTIBLE'
  | 'EXCLUSIONS'
  | 'STARTS_ON'
  | 'ENDS_ON'
  | 'PREMIUM'
  | 'TAXES'
  | 'FEES'
  | 'INFORMATION_NOT_ANSWERED'
  | 'POLICY_FILE_MISSING'
  | 'QUOTATION_ENDED'
  | 'CUSTOMER_HAS_NOT_AGREED'
  | 'APPLICATION_NOT_SENT'
  | 'APPLICATION_NOT_ACCEPTED';

export interface IssueDifference {
  code: IssueDifferenceCode;
  item?: string | null;
  quoted?: string | null;
  stated?: string | null;
}

export interface IssueCheck {
  check: IssueCheckName;
  passed: boolean;
  differences: IssueDifference[];
  /** The quotation says nothing of this, so there was nothing to compare with. */
  notStated: boolean;
}

export type PolicyFormFault =
  | 'POLICY_NUMBER'
  | 'ISSUED_ON'
  | 'INCEPTION_DATE'
  | 'EXPIRY_DATE'
  | 'ENDS_BEFORE_IT_STARTS'
  | 'PREMIUM'
  | 'TAXES'
  | 'FEES'
  | 'SUMS_INSURED'
  | 'LIMITS'
  | 'DEDUCTIBLE'
  | 'INSURED'
  | 'LOSS_PERIOD_UNIT'
  | 'BENEFICIARY_SHARES'
  | 'INSTALMENTS'
  | 'INSTALMENT_DATES'
  | 'INSTALMENTS_DO_NOT_ADD_UP'
  | 'CORRECTION_NOTE'
  | 'PARTY_WITHOUT_A_NAME';

/** The cover as the api sends it: sums by code, limits by name (a list or an object). */
export interface GateCover {
  sumsInsured: GateSumInsured[] | Record<string, unknown> | null;
  limits: GateSumInsured[] | Record<string, unknown> | null;
  namedPerils: string[];
  extensions: string[];
  deductible: string | null;
  exclusions: string | null;
  conditions: string | null;
}

export interface GatePolicyVersion extends GateCover {
  id: string;
  versionNumber: number;
  policyNumber: string;
  issuedOn: string;
  inceptionDate: string;
  expiryDate: string;
  premium: string;
  taxes: string;
  fees: string;
  total: string;
  currency: string;
  correctionNote: string | null;
  issuedByName: string | null;
  issuedAt: string;
  deliveredAt: string | null;
  acceptedAt: string | null;
  acceptedByName: string | null;
  returnedAt: string | null;
  returnedByName: string | null;
  returnReason: string | null;
  deliveries: {
    id: string;
    outcome: 'DELIVERED' | 'FAILED';
    failureKind: string | null;
    attemptedAt: string;
  }[];
  documents: GateDocument[];
}

/** What an office asks to change on a policy this company issued, and the company's answer. */
export interface GateChange {
  id: string;
  gatePolicyId: string;
  isCancellation: boolean;
  /** POSITIVE adds to what is due, NEGATIVE gives back, ZERO moves no money. */
  direction: string;
  changeType: string;
  effectiveFrom: string;
  /** In the office's own words: names, never codes. */
  requestedCoverage: {
    limits?: Record<string, unknown> | null;
    sumsInsured?: Record<string, unknown> | null;
    namedPerils?: string[] | null;
    extensions?: string[] | null;
  } | null;
  newBeneficiaries:
    | {
        fullName: string;
        address: string | null;
        sharePercent?: string | null;
      }[]
    | null;
  reason: string | null;
  sentAt: string;
  sentByName: string | null;
  state: 'SENT' | 'CONFIRMED' | 'REFUSED';
  endorsementNumber: string | null;
  issuedOn: string | null;
  premium: string | null;
  taxes: string | null;
  fees: string | null;
  total: string | null;
  refusalReason: string | null;
  answeredAt: string | null;
  answeredByName: string | null;
  /** The company began it, and the office recorded it from this notice (module 17). */
  gateCompanyNoticeId?: string | null;
  documents: GateDocument[];
}

/** MODULE 17 — a cancellation or a change the company began itself, and the office's answer to it. */
export interface CompanyNotice {
  id: string;
  gatePolicyId: string;
  isCancellation: boolean;
  direction: 'POSITIVE' | 'NEGATIVE' | 'ZERO';
  changeType: string;
  basis: string | null;
  effectiveFrom: string;
  reason: string;
  endorsementNumber: string | null;
  premium: string;
  taxes: string;
  fees: string;
  total: string;
  /** In words, as an endorsement keeps them: names, never codes. */
  newCoverage: GateChange['requestedCoverage'];
  sentAt: string;
  sentByName: string | null;
  state: 'SENT' | 'RECORDED' | 'DECLINED';
  answeredAt: string | null;
  answeredByName: string | null;
  declineReason: string | null;
  documents: GateDocument[];
}

export interface IssuanceView {
  requestId: string;
  state: GateRequestState;
  canStart: boolean;
  /** An insured life is offered on insurance of persons only. */
  mayHaveAnInsuredLife: boolean;
  form: PolicyForm | null;
  savedAt: string | null;
  fileName: string | null;
  isCorrection: boolean;
  returned: {
    reason: string | null;
    byName: string | null;
    at: string;
  } | null;
  checks: IssueCheck[];
  faults: PolicyFormFault[];
  missingContent: ContractContentKey[];
  agreedPeriod: { from: string; to: string } | null;
  issuerIsThePricer: boolean;
  policies: GatePolicyVersion[];
  changes: GateChange[];
}

export function companyGetIssuance(requestId: string): Promise<IssuanceView> {
  return apiGet(`/company-gate/requests/${id(requestId)}/issuance`);
}
export function companyStartIssuance(requestId: string): Promise<IssuanceView> {
  return apiPost(`/company-gate/requests/${id(requestId)}/issuance/start`, {});
}
export function companySavePolicyDraft(
  requestId: string,
  body: { form: PolicyForm; paperId?: string; savedAt: string | null },
): Promise<IssuanceView> {
  return apiPut(`/company-gate/requests/${id(requestId)}/issuance/draft`, body);
}
export function companyIssuePolicy(
  requestId: string,
  savedAt: string,
): Promise<IssuanceView> {
  return apiPost(`/company-gate/requests/${id(requestId)}/issuance/issue`, {
    savedAt,
  });
}
export function companySendPolicyAgain(
  gatePolicyId: string,
  paperId?: string,
): Promise<IssuanceView> {
  return apiPost(`/company-gate/policies/${id(gatePolicyId)}/send-again`, {
    paperId,
  });
}

/** Hands a crossed paper to the browser under its own name. A medical one is refused without its code. */
export async function companySaveDocument(doc: GateDocument): Promise<void> {
  saveBlob(
    await apiFetchBlob(`/company-gate/documents/${id(doc.id)}/file`),
    doc.fileName,
  );
}

export type AnswerChangeInput =
  | {
      answer: 'CONFIRMED';
      endorsementNumber: string;
      issuedOn: string;
      premium: string;
      taxes?: string;
      fees?: string;
      paperId?: string;
    }
  | { answer: 'REFUSED'; reason: string };

export function companyAnswerChange(
  changeId: string,
  body: AnswerChangeInput,
): Promise<SentOrWaits> {
  return apiPost(`/company-gate/changes/${id(changeId)}/answer`, body);
}

/** It left for the office, or it waits for a colleague where the company chose two people. */
export interface SentOrWaits {
  waitsForSecondPerson: boolean;
}

export interface CompanyNoticeInput {
  changeType: string;
  direction?: string;
  basis?: string;
  effectiveFrom: string;
  reason: string;
  endorsementNumber?: string;
  premium?: string;
  taxes?: string;
  fees?: string;
  newCoverage?: Pick<
    RenewalNoticeInput,
    'sumsInsured' | 'limits' | 'namedPerils' | 'extensions'
  >;
  paperId: string;
}

export function companyBeginChange(
  gatePolicyId: string,
  body: CompanyNoticeInput,
): Promise<SentOrWaits> {
  return apiPost(
    `/company-gate/policies/${id(gatePolicyId)}/change-notices`,
    body,
  );
}

/** What one person wrote and another confirms, where the company chose it so. */
export interface ChangeDraft {
  id: string;
  /** The office's change it answers; none where the company began it. */
  gateChangeId: string | null;
  /** What the first person typed, as it will be sent. */
  form: Partial<CompanyNoticeInput> & { issuedOn?: string };
  preparedByName: string;
  preparedAt: string;
  state: 'WAITING' | 'RETURNED';
  decidedByName: string | null;
  returnReason: string | null;
  mine: boolean;
  hasPaper: boolean;
  change: GateChange | null;
  policy: Pick<
    CompanyIssuedPolicy,
    'id' | 'policyNumber' | 'gateRequest'
  > | null;
}

export function companyChangeDrafts(): Promise<ChangeDraft[]> {
  return apiGet('/company-gate/change-drafts');
}
export function companyConfirmDraft(draftId: string): Promise<unknown> {
  return apiPost(`/company-gate/change-drafts/${id(draftId)}/confirmation`, {});
}
export function companyReturnDraft(
  draftId: string,
  reason: string,
): Promise<unknown> {
  return apiPost(`/company-gate/change-drafts/${id(draftId)}/return`, {
    reason,
  });
}
export function companySawReturn(draftId: string): Promise<unknown> {
  return apiPost(`/company-gate/change-drafts/${id(draftId)}/seen`, {});
}

export function companyGetChangeMode(): Promise<PricingModeView> {
  return apiGet('/company-gate/change-mode');
}
export function companyDeclareChangeMode(
  mode: PricingApprovalMode,
): Promise<PricingModeView> {
  return apiPost('/company-gate/change-mode', { mode });
}

// ── the company's own book ───────────────────────────────────────────────────────────────

export interface CompanyReceipt {
  id: string;
  amount: string;
  receivedOn: string;
  reference: string | null;
  withdrawnAt: string | null;
  withdrawnReason: string | null;
  /** Written by the confirmation of a transfer: it is corrected there. */
  withTransfer: boolean;
}

export interface CompanyRenewalNotice extends GateCover {
  id: string;
  wishesToRenew: boolean;
  premium: string | null;
  taxes: string | null;
  fees: string | null;
  total: string | null;
  sentAt: string;
  sentByName: string | null;
}

export interface CompanyIssuedPolicy extends GateCover {
  id: string;
  gateRequestId: string;
  policyNumber: string;
  issuedOn: string;
  inceptionDate: string;
  expiryDate: string;
  premium: string;
  taxes: string;
  fees: string;
  total: string;
  currency: string;
  deliveredAt: string | null;
  acceptedAt: string | null;
  gateRequest: {
    id: string;
    requestNumber: string;
    officeNameAr: string | null;
    officeNameEn: string | null;
    customerName: string;
    insuranceLineCode: string | null;
    insuranceLineNameAr: string | null;
    insuranceLineNameEn: string | null;
    state: GateRequestState;
  };
  changes: GateChange[];
  /** Newest first. */
  companyNotices: CompanyNotice[];
  /** Newest first. */
  renewalNotices: CompanyRenewalNotice[];
  /** Its last day passed, or the company confirmed its cancellation. */
  ended: boolean;
  money: { due: string; received: string; open: string };
  receipts: CompanyReceipt[];
  /** The line's own lists. Where the book does not carry them, the request does. */
  coverage: CompanyGateDetail['coverage'];
}

export interface RenewalNoticeInput {
  wishesToRenew: boolean;
  premium?: string;
  taxes?: string;
  fees?: string;
  deductible?: string;
  sumsInsured?: GateSumInsured[];
  limits?: GateSumInsured[];
  namedPerils?: string[];
  extensions?: string[];
  exclusions?: string;
  conditions?: string;
}

export function companyListPolicies(): Promise<CompanyIssuedPolicy[]> {
  return apiGet('/company-gate/policies');
}
export function companySendRenewalNotice(
  gatePolicyId: string,
  body: RenewalNoticeInput,
): Promise<CompanyIssuedPolicy[]> {
  return apiPost(
    `/company-gate/policies/${id(gatePolicyId)}/renewal-notices`,
    body,
  );
}
export function companyRecordReceipt(
  gatePolicyId: string,
  body: { amount: string; receivedOn: string; reference?: string },
): Promise<CompanyIssuedPolicy[]> {
  return apiPost(`/company-gate/policies/${id(gatePolicyId)}/receipts`, body);
}
export function companyWithdrawReceipt(
  receiptId: string,
  reason: string,
): Promise<CompanyIssuedPolicy[]> {
  return apiPost(`/company-gate/receipts/${id(receiptId)}/withdrawal`, {
    reason,
  });
}

export interface CompanyPolicyFigures {
  chosen: number;
  issued: number;
  quoteToPolicyPercent: number | null;
  averageIssueHours: number | null;
  versions: number;
  delivered: number;
  deliveryPercent: number | null;
  openReceivables: { officeName: string; amount: string }[];
  openTotal: string;
}

export function companyGetPolicyFigures(): Promise<CompanyPolicyFigures> {
  return apiGet('/company-gate/policy-figures');
}

/** What the company's offices read of it. Its name is the platform's to change, so it is only shown. */
export interface CompanyCard {
  legalName: string;
  legalNameAr: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  quotationEmail: string | null;
  claimsEmail: string | null;
  /** 0 is Sunday. */
  companyRestDays: number[];
}

export function companyGetCard(): Promise<CompanyCard | null> {
  return apiGet('/company-gate/card');
}
export function companySaveCard(
  body: Omit<CompanyCard, 'legalName' | 'legalNameAr'>,
): Promise<CompanyCard> {
  return apiPut('/company-gate/card', body);
}
