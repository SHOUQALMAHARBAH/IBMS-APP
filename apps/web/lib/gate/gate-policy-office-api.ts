import { apiFetchBlob, apiGet, apiPost } from '../auth/api-client';
import { saveBlob } from '../download-blob';
import type {
  ContractContentKey,
  IssuanceCheck,
  PolicyStatus,
} from '../policy/policy-api';
import type { CompanyGateDetail, GateRequestState } from './gate-api';
import type {
  CompanyNotice,
  GateChange,
  GateContractContent,
  GateDocument,
  GateInstalment,
  GateParty,
  GatePolicyVersion,
} from './gate-policy-company-api';

/**
 * MODULE 19, PART 2 — the OFFICE's side of what an insurance company issues through the portal: the policy
 * that arrived, taking it or sending it back, and the changes asked of the company. Every route is under
 * `/rfq-gate`.
 *
 * ⛔ Nothing here edits what the company stated. A mistake goes back with a reason.
 */

const id = encodeURIComponent;

export interface FailedDelivery {
  id: string;
  failureKind: string | null;
  attemptedAt: string;
}

/** A policy whose file has not reached the office: only that it is coming. */
export interface PolicyOnItsWay {
  id: string;
  versionNumber: number;
  policyNumber: string;
  issuedAt: string;
  arrived: false;
  failedDeliveries: FailedDelivery[];
}

export interface ArrivedPolicy extends Omit<GatePolicyVersion, 'deliveries'> {
  arrived: true;
  failedDeliveries: FailedDelivery[];
  content: GateContractContent;
  parties: GateParty[];
  instalments: GateInstalment[];
  splitReason: string | null;
  missingContent: ContractContentKey[];
  /** Owner decision 241/1 — premium, tax and fees, all three, and no commission taken off them. */
  dueToCompany: { premium: string; tax: string; fees: string; total: string };
}

export type StatedPolicy = PolicyOnItsWay | ArrivedPolicy;

/** A change the office asked for, by which endorsement of its own it is. */
export type OfficeGateChange = GateChange & { officeEndorsementId: string };

export type CoverageLists = CompanyGateDetail['coverage'];

export interface OfficeIssuance {
  requestId: string;
  state: GateRequestState;
  customerId: string;
  coverage: CoverageLists;
  /** Newest first. */
  policies: StatedPolicy[];
  changes: OfficeGateChange[];
  /** The amended quotation the customer has not been recorded as agreeing to. */
  amendmentToAgreeTo: string | null;
  officePolicy: {
    id: string;
    status: PolicyStatus;
    policyNumber: string | null;
    fromCompany: boolean;
    invoiceId: string | null;
  } | null;
  canReceive: boolean;
  canReturn: boolean;
  /** What it lacks and resembles, once the policy has a place in the office. */
  check: IssuanceCheck | null;
}

export interface CompanyStatedOnPolicy {
  rfqInsurerId: string;
  coverage: CoverageLists;
  stated: StatedPolicy;
  canReturn: boolean;
  changes: OfficeGateChange[];
  /** What the company began itself, answered or not. Newest first. */
  companyNotices?: CompanyNotice[];
  /** What the confirmed changes added to what is due to the company, less what they gave back. */
  dueFromChanges: string;
}

export interface ReceiveReasons {
  missingContentReason?: string;
  similarPolicyReason?: string;
  splitReason?: string;
  mandateReason?: string;
  screeningWarningReason?: string;
}

export function officeIssuance(
  rfqInsurerId: string,
): Promise<OfficeIssuance | null> {
  return apiGet(`/rfq-gate/rfq-insurers/${id(rfqInsurerId)}/issuance`);
}
export function officeCustomerAgreed(
  gateQuotationId: string,
): Promise<OfficeIssuance> {
  return apiPost(
    `/rfq-gate/quotations/${id(gateQuotationId)}/customer-agreed`,
    {},
  );
}
/** `invoiceWaitsFor` — the policy is in, and its invoice waits on the invoices screen for this reason. */
export function officeReceivePolicy(
  gatePolicyId: string,
  reasons: ReceiveReasons,
): Promise<OfficeIssuance & { invoiceWaitsFor: string | null }> {
  return apiPost(`/rfq-gate/policies/${id(gatePolicyId)}/receive`, reasons);
}
export function officeReturnPolicy(
  gatePolicyId: string,
  reason: string,
): Promise<{ returned: true }> {
  return apiPost(`/rfq-gate/policies/${id(gatePolicyId)}/return`, { reason });
}
export function officeStatedOnPolicy(
  policyId: string,
): Promise<CompanyStatedOnPolicy | null> {
  return apiGet(`/rfq-gate/office-policies/${id(policyId)}`);
}
export function officeSendChange(endorsementId: string): Promise<unknown> {
  return apiPost(`/rfq-gate/endorsements/${id(endorsementId)}/send`, {});
}

// ── what a company began itself (module 17) ──────────────────────────────────────────────

export interface OfficeCompanyNotice extends CompanyNotice {
  insurerName: string | null;
  insuranceLineCode: string | null;
  policy: {
    id: string;
    policyNumber: string | null;
    customerId: string;
    customerName: string;
    customerNumber: number;
  };
}
export interface CompanyNoticePage {
  items: OfficeCompanyNotice[];
  total: number;
  page: number;
  pageSize: number;
  counts: Record<'all' | CompanyNotice['state'], number>;
}

export function officeCompanyNotices(
  state: CompanyNotice['state'] | '',
  page: number,
): Promise<CompanyNoticePage> {
  const query = new URLSearchParams({ page: String(page) });
  if (state !== '') query.set('state', state);
  return apiGet(`/rfq-gate/company-notices?${query.toString()}`);
}
export function officeRecordNotice(
  noticeId: string,
  mandateReason?: string,
): Promise<{ policyId: string; endorsementId: string }> {
  return apiPost(`/rfq-gate/company-notices/${id(noticeId)}/recording`, {
    mandateReason,
  });
}
export function officeDeclineNotice(
  noticeId: string,
  reason: string,
): Promise<{ policyId: string }> {
  return apiPost(`/rfq-gate/company-notices/${id(noticeId)}/decline`, {
    reason,
  });
}
export async function officeSaveNoticePaper(
  noticeId: string,
  doc: GateDocument,
): Promise<void> {
  saveBlob(
    await apiFetchBlob(
      `/rfq-gate/company-notices/${id(noticeId)}/papers/${id(doc.id)}/file`,
    ),
    doc.fileName,
  );
}

/** Hands a paper to the browser under its own name. A medical one is refused without its code. */
export async function officeSaveDocument(doc: GateDocument): Promise<void> {
  saveBlob(
    await apiFetchBlob(`/rfq-gate/documents/${id(doc.id)}/file`),
    doc.fileName,
  );
}
