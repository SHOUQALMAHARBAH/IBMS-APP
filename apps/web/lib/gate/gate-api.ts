import { apiGet, apiPatch, apiPost } from '../auth/api-client';
import type { GateDocument } from './gate-policy-company-api';

/**
 * MODULE 19, PART 1 — the insurer's portal: pricing. ONE client file for both sides.
 *
 * `company*` functions are an INSURANCE COMPANY's (`/company-gate/…`): its incoming requests, its
 * prices and approvals, the application, its own figures. `office*` functions are a brokerage
 * office's (`/rfq-gate/…`): the route each company has, the send through the portal, what came
 * back, answering a question, sending the application.
 *
 * ⚠️ EVERY FIELD A FIXTURE MAY NOT CARRY IS OPTIONAL HERE AND READ WITH `?? null` / `?? []` AT ITS
 * USE. Modules 5 and 6 each met this: a payload written before a field existed is `undefined`.
 *
 * ⛔ THE STATE'S ARABIC WORD COMES FROM THE API (`stateLabelAr`) — one list, the api's — and the
 * screens print it. No second copy of the eleven words lives in the web.
 */

export type GateRequestState =
  | 'NEW'
  | 'UNDER_REVIEW'
  | 'INFORMATION_REQUIRED'
  | 'UNDERWRITING'
  | 'QUOTATION_PREPARED'
  | 'QUOTATION_SENT'
  | 'SELECTED'
  | 'NOT_SELECTED'
  | 'DECLINED'
  | 'EXPIRED'
  | 'CANCELLED'
  // Part 2: the policy is being issued, issued, arrived at the office, received by it.
  | 'ISSUANCE_PENDING'
  | 'POLICY_ISSUED'
  | 'SENT_TO_BROKER'
  | 'COMPLETED';

export type GateQuotationKind =
  'ORIGINAL' | 'REVISION' | 'EXTENSION' | 'AMENDMENT';

export type PricingApprovalMode = 'SEGREGATED' | 'COMBINED';

export interface GateFormBox {
  label: string;
  value: string | number | boolean | null;
}

export interface GateEvent {
  id: string;
  fromState: GateRequestState | null;
  toState: GateRequestState;
  toStateLabelAr?: string;
  actorSide: 'OFFICE' | 'COMPANY' | 'SYSTEM';
  /** Present on the company's side only — the office is not told who at the company acted. */
  actorName?: string | null;
  reason: string | null;
  /** The letter's text, byte for byte, on the two moves that carry one (owner decision 212). */
  message: string | null;
  occurredAt: string;
}

export interface GateInformationItem {
  kind: 'BOX' | 'DOCUMENT';
  label: string;
}

export interface GateInformationRequest {
  id: string;
  items: GateInformationItem[];
  note: string | null;
  askedByName: string | null;
  askedAt: string;
  answeredAt: string | null;
  answeredByName: string | null;
  answerBoxes: { label: string; value: string }[] | null;
  answerNote: string | null;
  /** The papers the office answered with. */
  documents?: GateDocument[];
}

export interface GateSumInsured {
  code: string;
  amount: string;
}

/** An APPROVED price — the only kind the office ever receives. */
export interface GateQuotation {
  id: string;
  versionNumber: number;
  kind: GateQuotationKind;
  quotationNumber: string;
  premium: string;
  fees: string;
  taxes: string;
  total: string;
  currency: string;
  sumsInsured: GateSumInsured[] | null;
  namedPerils: string[];
  extensions: string[];
  limits: Record<string, unknown> | null;
  deductible: string | null;
  exclusions: string | null;
  conditions: string | null;
  validUntil: string;
  amendmentReason: string | null;
  /** The period an amendment changes. */
  periodStart?: string | null;
  periodEnd?: string | null;
  /** The customer's recorded agreement to an amendment made after his choice. */
  customerAgreedAt?: string | null;
  customerAgreedByName?: string | null;
  approvedByName: string | null;
  approvedAt: string;
  sentAt: string;
  /** Office side only: the ordinary quotation this version landed as. */
  officeQuotationId?: string | null;
}

export interface GateApplication {
  id: string;
  applicationReference: string | null;
  /** The period the customer asked to be covered for. */
  requestedStart?: string | null;
  requestedEnd?: string | null;
  sentAt: string;
  sentByName: string | null;
  openedAt: string | null;
  openedByName?: string | null;
  responses?: {
    id: string;
    kind: 'ACCEPTED' | 'REFUSED';
    note: string | null;
    respondedAt: string;
    respondedByName?: string | null;
  }[];
}

// ── the company's side ───────────────────────────────────────────────────────────────────

export interface CompanyGateListRow {
  id: string;
  requestNumber: string;
  officeNameAr: string;
  officeNameEn: string;
  customerName: string;
  insuranceLineCode: string | null;
  insuranceLineNameAr: string | null;
  insuranceLineNameEn: string | null;
  sentAt: string;
  state: GateRequestState;
  stateLabelAr: string;
  stateChangedAt: string;
  firstOpenedAt: string | null;
}

export interface CompanyDraft {
  id: string;
  kind: GateQuotationKind;
  status: 'DRAFT' | 'AWAITING_APPROVAL' | 'RETURNED' | 'APPROVED';
  quotationNumber: string;
  premium: string;
  fees: string;
  taxes: string;
  sumsInsured: GateSumInsured[] | null;
  namedPerils: string[];
  extensions: string[];
  limits: Record<string, unknown> | null;
  deductible: string | null;
  exclusions: string | null;
  conditions: string | null;
  validUntil: string;
  amendmentReason: string | null;
  periodStart?: string | null;
  periodEnd?: string | null;
  returnReason: string | null;
  preparedByName: string | null;
  decidedByName: string | null;
  preparedByMe: boolean;
  submittedAt: string | null;
  decidedAt: string | null;
  createdAt: string;
}

export interface CoverageTermOption {
  code: string;
  nameAr: string;
  nameEn: string;
}

export interface CompanyGateDetail extends CompanyGateListRow {
  formTitle: string;
  formBoxes: GateFormBox[];
  sentByName: string;
  declineReason: string | null;
  events: GateEvent[];
  informationRequests: GateInformationRequest[];
  quotations: GateQuotation[];
  applications: GateApplication[];
  /** Internal notes — the office never receives these. */
  notes: {
    id: string;
    body: string;
    authorName: string | null;
    createdAt: string;
  }[];
  /** Prices being prepared or decided — the office never receives these. */
  drafts: CompanyDraft[];
  pricingApprovalMode: PricingApprovalMode;
  coverage: {
    sumInsuredKinds: CoverageTermOption[];
    namedPerils: CoverageTermOption[];
    extensions: CoverageTermOption[];
  };
}

export interface DraftQuotationInput {
  quotationNumber: string;
  premium: string;
  fees?: string;
  taxes?: string;
  sumsInsured?: GateSumInsured[];
  namedPerils?: string[];
  extensions?: string[];
  /** Carried through unchanged from the version a change starts from; no screen edits it. */
  limits?: Record<string, unknown>;
  deductible?: string;
  exclusions?: string;
  conditions?: string;
  validUntil: string;
  amendmentReason?: string;
  /** On an amendment only, both days or neither. */
  periodStart?: string;
  periodEnd?: string;
}

export interface CompanyFigures {
  received: number;
  responseTimeHours: number | null;
  responseRatePercent: number | null;
  informationRequestRatePercent: number | null;
  declineRatePercent: number | null;
}

export interface PricingModeView {
  mode: PricingApprovalMode;
  declaredAt: string | null;
  declaredByName: string | null;
}

const id = encodeURIComponent;

export function companyListRequests(): Promise<CompanyGateListRow[]> {
  return apiGet('/company-gate/requests');
}
export function companyGetRequest(
  requestId: string,
): Promise<CompanyGateDetail> {
  return apiGet(`/company-gate/requests/${id(requestId)}`);
}
export function companyMoveRequest(
  requestId: string,
  body: { to: 'UNDER_REVIEW' | 'UNDERWRITING' | 'DECLINED'; reason?: string },
): Promise<CompanyGateDetail> {
  return apiPost(`/company-gate/requests/${id(requestId)}/move`, body);
}
export function companyAskInformation(
  requestId: string,
  body: { items: GateInformationItem[]; note?: string },
): Promise<CompanyGateDetail> {
  return apiPost(
    `/company-gate/requests/${id(requestId)}/information-requests`,
    body,
  );
}
export function companyAddNote(
  requestId: string,
  body: string,
): Promise<CompanyGateDetail> {
  return apiPost(`/company-gate/requests/${id(requestId)}/notes`, { body });
}
export function companyCreateDraft(
  requestId: string,
  body: DraftQuotationInput,
): Promise<CompanyGateDetail> {
  return apiPost(
    `/company-gate/requests/${id(requestId)}/quotation-drafts`,
    body,
  );
}
export function companyExtend(
  requestId: string,
  validUntil: string,
): Promise<CompanyGateDetail> {
  return apiPost(`/company-gate/requests/${id(requestId)}/extend`, {
    validUntil,
  });
}
export function companyUpdateDraft(
  draftId: string,
  body: DraftQuotationInput,
): Promise<CompanyGateDetail> {
  return apiPatch(`/company-gate/quotation-drafts/${id(draftId)}`, body);
}
export function companySubmitDraft(
  draftId: string,
): Promise<CompanyGateDetail> {
  return apiPost(`/company-gate/quotation-drafts/${id(draftId)}/submit`, {});
}
export function companyApproveDraft(
  draftId: string,
): Promise<CompanyGateDetail> {
  return apiPost(`/company-gate/quotation-drafts/${id(draftId)}/approve`, {});
}
export function companyReturnDraft(
  draftId: string,
  reason: string,
): Promise<CompanyGateDetail> {
  return apiPost(`/company-gate/quotation-drafts/${id(draftId)}/return`, {
    reason,
  });
}
export function companyOpenApplication(
  applicationId: string,
): Promise<CompanyGateDetail> {
  return apiPost(`/company-gate/applications/${id(applicationId)}/open`, {});
}
export function companyRespondToApplication(
  applicationId: string,
  body: { kind: 'ACCEPTED' | 'REFUSED'; note?: string },
): Promise<CompanyGateDetail> {
  return apiPost(
    `/company-gate/applications/${id(applicationId)}/respond`,
    body,
  );
}
export function companyGetFigures(): Promise<CompanyFigures> {
  return apiGet('/company-gate/figures');
}
export function companyGetPricingMode(): Promise<PricingModeView> {
  return apiGet('/company-gate/pricing-mode');
}
export function companyDeclarePricingMode(
  mode: PricingApprovalMode,
): Promise<PricingModeView> {
  return apiPost('/company-gate/pricing-mode', { mode });
}

// ── the office's side ────────────────────────────────────────────────────────────────────

export interface OfficeGateRoute {
  rfqInsurerId: string;
  insurerId: string;
  /** PORTAL — the company has a portal organization. DOWNLOAD — registered by this office only. */
  route: 'PORTAL' | 'DOWNLOAD';
  sentThrough: string | null;
  gate: {
    state: GateRequestState;
    stateLabelAr: string;
    needsAttention: boolean;
  } | null;
}

export interface OfficeGateView {
  id: string;
  rfqInsurerId: string;
  requestNumber: string;
  sentAt: string;
  sentByName: string;
  state: GateRequestState;
  stateLabelAr: string;
  stateChangedAt: string;
  firstOpenedAt: string | null;
  declineReason: string | null;
  events: GateEvent[];
  informationRequests: GateInformationRequest[];
  quotations: GateQuotation[];
  applications: GateApplication[];
}

export interface OfficeGateAttention {
  rfqId: string;
  rfqInsurerId: string;
  requestNumber: string;
  state: GateRequestState;
  stateLabelAr: string;
  since: string;
}

export function officeGateRoutes(rfqId: string): Promise<OfficeGateRoute[]> {
  return apiGet(`/rfq-gate/rfqs/${id(rfqId)}/routes`);
}
export function officeGateView(
  rfqInsurerId: string,
): Promise<OfficeGateView | null> {
  return apiGet(`/rfq-gate/rfq-insurers/${id(rfqInsurerId)}`);
}
export function officeSendThroughPortal(
  rfqInsurerId: string,
): Promise<OfficeGateView> {
  return apiPost(`/rfq-gate/rfq-insurers/${id(rfqInsurerId)}/send`, {});
}
export function officeAnswerInformation(
  informationRequestId: string,
  body: {
    answers: { label: string; value: string }[];
    /** A paper the company asked for, uploaded first (`POST /papers`). */
    papers?: { label: string; paperId: string; isMedical: boolean }[];
    note?: string;
  },
): Promise<OfficeGateView> {
  return apiPost(
    `/rfq-gate/information-requests/${id(informationRequestId)}/answer`,
    body,
  );
}
export interface ApplicationToSend {
  requestedStart: string;
  requestedEnd: string;
  applicationReference?: string;
}
export function officeSendApplication(
  rfqInsurerId: string,
  application: ApplicationToSend,
): Promise<OfficeGateView> {
  return apiPost(
    `/rfq-gate/rfq-insurers/${id(rfqInsurerId)}/application`,
    application,
  );
}
export function officeGateAttention(): Promise<OfficeGateAttention[]> {
  return apiGet('/rfq-gate/attention');
}
