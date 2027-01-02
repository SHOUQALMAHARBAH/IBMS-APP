import {
  apiFetchBlob,
  apiGet,
  apiPatch,
  apiPost,
  apiPostFormData,
  apiPut,
} from '../auth/api-client';
import type { HandedPackage } from '../handed-package';

/**
 * MODULE 6 — requests for quotes and quotations. One client file for what the module added:
 * the per-company send (consent, the company's own response time, its form, the package), the
 * transfer register, coverage and validity on a quotation, and what follows the customer's
 * choice (the formal application, the two letters, the cover note).
 *
 * ⚠️ EVERY FIELD A FIXTURE MAY NOT CARRY IS OPTIONAL HERE AND READ WITH `?? null` AT ITS USE.
 * Module 5 met this twice: a payload written before a field existed is `undefined`, not `null`.
 */

export type RfqFormSource =
  'INSURER_WORD_FILE' | 'INSURER_FORM' | 'OFFICE_FORM';

export interface SendReadinessLine {
  submissionId: string;
  insurerId: string;
  status: string;
  consent: {
    id: string;
    channel: string | null;
    consentTextVersion: string;
    grantedAt: string | null;
  } | null;
  agreementSuspended: boolean;
  suspensionNote: string | null;
  followUpThresholdDays: number;
  thresholdSource: 'INSURER_AGREEMENT' | 'OFFICE';
  formSource: RfqFormSource;
  formFilled: boolean;
  /** Linked to the portal: the mailbox is not offered for it. */
  onPortal?: boolean;
  /** The last message about this line that left from the office's mailbox. */
  mail?: {
    state: 'SENDING' | 'SENT' | 'FAILED';
    at: string;
    to: string;
    byName: string;
  } | null;
}

export type RfqMailOutcome =
  | 'SENT'
  | 'MAY_HAVE_ARRIVED'
  | 'NOT_CONFIGURED'
  | 'CREDENTIAL_REJECTED'
  | 'SEND_FAILED';

/** What would leave from the office's mailbox for one company (ط٥٩). */
export interface RfqMailDraft {
  addresses: {
    of: 'RFQ' | 'COMPANY' | 'RELATIONS' | 'CLAIMS';
    name: string | null;
    email: string;
  }[];
  fromAddress: string | null;
  mayHaveArrived: { at: string; byName: string } | null;
  subject: string;
  body: string;
}

export function getRfqMail(submissionId: string): Promise<RfqMailDraft> {
  return apiGet(`/rfq-insurers/${encodeURIComponent(submissionId)}/mail`);
}

export function sendRfqMail(
  submissionId: string,
  input: {
    to: string;
    subject: string;
    body: string;
    evenIfArrived: boolean;
  },
): Promise<{ outcome: RfqMailOutcome; password: string | null }> {
  return apiPost(
    `/rfq-insurers/${encodeURIComponent(submissionId)}/mail`,
    input,
  );
}

export function rfqMailArrived(
  submissionId: string,
): Promise<{ arrived: true }> {
  return apiPost(
    `/rfq-insurers/${encodeURIComponent(submissionId)}/mail/arrived`,
    {},
  );
}

export interface SendReadiness {
  customerId: string;
  mailboxConnected?: boolean;
  lines: SendReadinessLine[];
}

export function getSendReadiness(rfqId: string): Promise<SendReadiness> {
  return apiGet(`/rfqs/${encodeURIComponent(rfqId)}/send-readiness`);
}

export interface PackageFormField {
  fieldKey: string;
  labelAr: string | null;
  labelEn: string | null;
  dataType: 'TEXT' | 'NUMBER' | 'DATE' | 'ENUM' | 'BOOLEAN';
  isRequired: boolean;
  options: string[];
  displayOrder: number;
}

export interface RfqLineForm {
  submissionId: string;
  source: RfqFormSource;
  templateVersion: number | null;
  fields: PackageFormField[];
  prefilled: Record<string, string>;
  answers: Record<string, string>;
  locked: boolean;
}

export function getRfqLineForm(submissionId: string): Promise<RfqLineForm> {
  return apiGet(`/rfq-insurers/${encodeURIComponent(submissionId)}/form`);
}

export function saveRfqLineForm(
  submissionId: string,
  answers: Record<string, string>,
): Promise<RfqLineForm> {
  return apiPut(`/rfq-insurers/${encodeURIComponent(submissionId)}/form`, {
    answers,
  });
}

/** ط٢٠٢ — the locked package and its password, answered once. */
export function downloadRfqPackage(
  submissionId: string,
): Promise<HandedPackage> {
  return apiPost(`/rfq-insurers/${encodeURIComponent(submissionId)}/package`);
}

export interface DataTransferRow {
  id: string;
  sentAt: string;
  sentByUserId: string;
  sentByName?: string | null;
  channel: string;
  purpose: string;
  dataCategories: string[];
  /**
   * Module 19 part 0 item 2 — the LABELS of the boxes that left, never a value. Optional on the
   * wire: a row written before this existed carries none and shows its four categories.
   */
  sentBoxLabels?: string[];
  insurer: { id: string; legalName: string | null; legalNameAr: string | null };
  customer: { id: string; legalName: string };
  consent: {
    id: string;
    channel: string | null;
    consentTextVersion: string;
    grantedAt: string | null;
  };
  rfq: { id: string; requestNumber: string };
}

export function listDataTransfers(): Promise<DataTransferRow[]> {
  return apiGet('/data-transfers');
}

// ─────────────────────────── coverage and validity ───────────────────────────

export interface CoverageTerm {
  code: string;
  nameAr: string;
  nameEn: string;
}

export interface CoverageTermLists {
  family: string | null;
  sumInsuredKinds: CoverageTerm[];
  namedPerils: CoverageTerm[];
  extensions: CoverageTerm[];
}

export function getCoverageTerms(rfqId: string): Promise<CoverageTermLists> {
  return apiGet(`/coverage-terms?rfqId=${encodeURIComponent(rfqId)}`);
}

export type ValiditySource = 'INSURER_DATE' | 'OFFICE_DAYS' | 'NOT_STATED';

export interface ValidityConfirmation {
  id: string;
  confirmedByName: string;
  confirmedAt: string;
  method: string;
  note: string | null;
  createdAt: string;
}

export interface QuotationValidity {
  quotationId: string;
  rfqId: string;
  insurerId: string;
  insurerName?: string | null;
  insurerNameAr?: string | null;
  validUntil: string | null;
  source: ValiditySource;
  ended: boolean;
  confirmations: ValidityConfirmation[];
}

export function listQuotationValidity(
  opportunityId: string,
): Promise<QuotationValidity[]> {
  return apiGet(
    `/quotation-validity?opportunityId=${encodeURIComponent(opportunityId)}`,
  );
}

export const VALIDITY_CONFIRMATION_METHODS = [
  'PHONE',
  'EMAIL',
  'LETTER',
  'IN_PERSON',
] as const;
export type ValidityConfirmationMethod =
  (typeof VALIDITY_CONFIRMATION_METHODS)[number];

export function confirmQuotationValidity(body: {
  quotationId: string;
  confirmedByName: string;
  confirmedAt: string;
  method: ValidityConfirmationMethod;
  note?: string;
}): Promise<ValidityConfirmation> {
  return apiPost('/quotation-validity/confirmations', body);
}

// ─────────────────────────── after the customer chooses ───────────────────────────

export type ApplicationState =
  | 'AWAITING_INSURER'
  | 'ACCEPTED'
  | 'REFUSED'
  | 'DEEMED_ACCEPTED'
  /* Received before the law applies: recorded, no period counted, never deemed accepted. */
  | 'BEFORE_THE_LAW';

export interface ApplicationResponse {
  id?: string;
  kind: 'ACCEPTED' | 'REFUSED';
  respondedOn: string;
  inWriting: boolean;
  note?: string | null;
  /** Part 0 item 5 — withdrawn by a correction: it stays, struck, and the standing ignores it. */
  withdrawn?: boolean;
}

/** Part 0 item 5 — one append-only correction: who, when and why. */
export interface ApplicationCorrection {
  id: string;
  kind: 'RECEIPT_DATE' | 'RESPONSE_WITHDRAWN';
  previousReceivedOn: string | null;
  correctedReceivedOn: string | null;
  responseId: string | null;
  reason: string;
  correctedByUserId: string;
  correctedByName: string | null;
  correctedAt: string;
}

export interface InsuranceApplication {
  id: string;
  quotationId: string;
  opportunityId: string;
  rfqId: string;
  requestNumber: string;
  applicationReference: string | null;
  receivedByInsurerOn: string;
  /** What was typed first; differs from the date in force only after a correction. */
  receivedByInsurerOnAsFirstRecorded?: string;
  corrections?: ApplicationCorrection[];
  insurer: { id: string; legalName: string | null; legalNameAr: string | null };
  customer: { id: string; legalName: string };
  article: string;
  workingDays: number;
  state: ApplicationState;
  /** `null` when the receipt is before the law applies: there is no last day, in ANY state. */
  lastDayToRefuse: string | null;
  /** The first day the law applies — sent only when the receipt is before it. */
  lawAppliesFrom?: string | null;
  lateOrUnwrittenRefusal: ApplicationResponse | null;
  responses: ApplicationResponse[];
  createdAt: string;
}

export function listInsuranceApplications(
  opportunityId?: string,
): Promise<InsuranceApplication[]> {
  // Spelled inline, as every other list client spells it: `check:unreachable-routes-by-verb`
  // reads the call's own literal to pair the path with its verb.
  const qs = opportunityId
    ? `opportunityId=${encodeURIComponent(opportunityId)}`
    : '';
  return apiGet(`/insurance-applications${qs ? `?${qs}` : ''}`);
}

export interface PlacementChoice {
  customerAccepted: boolean;
  quotations: {
    quotationId: string;
    insurerId: string;
    insurerName: string | null;
    insurerNameAr: string | null;
    isTheAcceptedOne: boolean;
  }[];
}

export function getPlacementChoice(
  opportunityId: string,
): Promise<PlacementChoice> {
  return apiGet(
    `/insurance-applications/choice?opportunityId=${encodeURIComponent(opportunityId)}`,
  );
}

export function recordInsuranceApplication(body: {
  quotationId: string;
  receivedByInsurerOn: string;
  applicationReference?: string;
}): Promise<InsuranceApplication> {
  return apiPost('/insurance-applications', body);
}

export function recordApplicationResponse(
  id: string,
  body: {
    kind: 'ACCEPTED' | 'REFUSED';
    respondedOn: string;
    inWriting: boolean;
    note?: string;
  },
): Promise<InsuranceApplication> {
  return apiPost(
    `/insurance-applications/${encodeURIComponent(id)}/responses`,
    body,
  );
}

export function correctApplicationReceiptDate(
  id: string,
  body: { receivedByInsurerOn: string; reason: string },
): Promise<InsuranceApplication> {
  return apiPost(
    `/insurance-applications/${encodeURIComponent(id)}/receipt-date-corrections`,
    body,
  );
}

export function withdrawApplicationResponse(
  id: string,
  responseId: string,
  body: { reason: string },
): Promise<InsuranceApplication> {
  return apiPost(
    `/insurance-applications/${encodeURIComponent(id)}/responses/${encodeURIComponent(responseId)}/withdrawals`,
    body,
  );
}

export interface QuotationLetter {
  id: string;
  quotationId: string;
  kind: 'ACCEPTANCE' | 'APOLOGY';
  bodyText: string;
  issuedAt: string;
}

export function listQuotationLetters(
  opportunityId: string,
): Promise<QuotationLetter[]> {
  return apiGet(
    `/quotation-letters?opportunityId=${encodeURIComponent(opportunityId)}`,
  );
}

export function issueQuotationLetter(body: {
  quotationId: string;
  kind: 'ACCEPTANCE' | 'APOLOGY';
}): Promise<QuotationLetter> {
  return apiPost('/quotation-letters', body);
}

export function downloadQuotationLetter(id: string): Promise<Blob> {
  return apiFetchBlob(`/quotation-letters/${encodeURIComponent(id)}/file`);
}

export type CoverNoteStanding =
  'IN_FORCE' | 'ENDING_SOON' | 'ENDED' | 'NOT_STARTED';

export interface CoverNote {
  id: string;
  quotationId: string | null;
  opportunityId: string | null;
  requestNumber: string | null;
  coverNoteNumber: string | null;
  startsAt: string;
  endsAt: string;
  standing: CoverNoteStanding;
  fileName: string | null;
  insurer: { legalName: string | null; legalNameAr: string | null } | null;
  customer: { id: string; legalName: string } | null;
  hasPolicy: boolean;
}

export function listCoverNotes(opportunityId?: string): Promise<CoverNote[]> {
  // Spelled inline, as every other list client spells it: `check:unreachable-routes-by-verb`
  // reads the call's own literal to pair the path with its verb.
  const qs = opportunityId
    ? `opportunityId=${encodeURIComponent(opportunityId)}`
    : '';
  return apiGet(`/cover-notes${qs ? `?${qs}` : ''}`);
}

export function recordCoverNote(
  body: {
    quotationId: string;
    startsAt: string;
    endsAt: string;
    coverNoteNumber?: string;
  },
  file: File,
): Promise<CoverNote> {
  const form = new FormData();
  form.append('quotationId', body.quotationId);
  form.append('startsAt', body.startsAt);
  form.append('endsAt', body.endsAt);
  if (body.coverNoteNumber)
    form.append('coverNoteNumber', body.coverNoteNumber);
  form.append('file', file);
  return apiPostFormData('/cover-notes', form);
}

export function downloadCoverNote(id: string): Promise<Blob> {
  return apiFetchBlob(`/cover-notes/${encodeURIComponent(id)}/file`);
}

// ─────────────────────────── the small items ───────────────────────────

export interface ProductReferenceLine {
  offeredLineId: string;
  lineNameAr: string | null;
  lineNameEn: string | null;
  referenceNumber: string | null;
  since: string | null;
  history: { referenceNumber: string | null; from: string; to: string }[];
}

export function listProductReferences(
  insurerId: string,
): Promise<ProductReferenceLine[]> {
  return apiGet(
    `/insurers/${encodeURIComponent(insurerId)}/product-references`,
  );
}

export function setProductReference(
  insurerId: string,
  offeredLineId: string,
  referenceNumber: string | null,
): Promise<ProductReferenceLine[]> {
  return apiPut(
    `/insurers/${encodeURIComponent(insurerId)}/product-references/${encodeURIComponent(offeredLineId)}`,
    { referenceNumber },
  );
}

export interface CapitalSplit {
  paidUpCapital: string | null;
  split: { generalAmount: string; lifeAmount: string; since: string } | null;
  history: {
    generalAmount: string;
    lifeAmount: string;
    from: string;
    to: string;
  }[];
}

export function getCapitalSplit(): Promise<CapitalSplit> {
  return apiGet('/office-capital-split');
}

export function setCapitalSplit(body: {
  generalAmount: string;
  lifeAmount: string;
}): Promise<CapitalSplit> {
  return apiPut('/office-capital-split', body);
}

export function setQuotationValidityDays(
  days: number | null,
): Promise<{ quotationValidityDays: number | null }> {
  return apiPatch('/office-settings/quotation-validity-days', { days });
}
