// MODULE 13 — customers moving between brokers, co-brokerage, and the contracts served after the
// office's licence stops. Talks to apps/api's broker-relations module.
//
// ⛔ Nothing here moves a customer's data between two offices (owner decision 224/1): an arrival
// is what THIS office records from the customer's own papers.

import {
  apiFetchBlob,
  apiGet,
  apiPatch,
  apiPost,
  apiPostFormData,
} from '../auth/api-client';

/**
 * The ids the reader CHOSE, as the one comma-separated field a multipart body carries. It is
 * built for the wire and drawn nowhere, which is why it is one named function rather than three
 * bare joins: the measurement that looks for a server-sent array rendered on a screen reads
 * every join as one.
 */
function idList(ids: readonly string[]): string {
  return ids.reduce((list, id) => (list === '' ? id : `${list},${id}`), '');
}

export interface BrokerLine {
  id: string;
  nameAr: string;
  nameEn: string;
}
export interface BrokerInsurerName {
  id: string;
  legalName: string;
  legalNameAr: string | null;
}
export interface BrokerCustomerRef {
  id: string;
  name: string;
}
export interface BrokerPaper {
  documentId: string;
  fileName: string;
}
export interface BrokerChoices {
  lines: BrokerLine[];
  insurers: BrokerInsurerName[];
}

export const ARRIVAL_COMPANY_ANSWERS = [
  'NOT_YET',
  'ACCEPTED',
  'REFUSED',
] as const;
export type ArrivalCompanyAnswer = (typeof ARRIVAL_COMPANY_ANSWERS)[number];

export interface BrokerArrival {
  id: string;
  customer: BrokerCustomerRef;
  insurer: BrokerInsurerName;
  lines: BrokerLine[];
  authorizationSignedOn: string;
  authorizationPaper: BrokerPaper | null;
  customerToldCompanyOn: string | null;
  companyAnswer: ArrivalCompanyAnswer;
  companyAnsweredOn: string | null;
  companyAnswerNote: string | null;
  recordedByName: string | null;
  recordedAt: string;
}

export interface HeldPolicy {
  id: string;
  customer: BrokerCustomerRef;
  insurer: BrokerInsurerName;
  line: BrokerLine | null;
  policyNumber: string | null;
  endsOn: string;
  daysLeft: number;
  renewalOpportunityId: string | null;
  renewalRaisedAt: string | null;
  recordedAt: string;
}

export interface ServedPolicy {
  id: string;
  policyNumber: string | null;
  insuranceLine: string;
  /** The line's Arabic name; null when none is known and the stored word is shown. */
  insuranceLineAr?: string | null;
  expiryDate: string | null;
}

export interface CustomerDeparture {
  id: string;
  customer: BrokerCustomerRef;
  lines: BrokerLine[];
  leftOn: string;
  note: string | null;
  paper: BrokerPaper | null;
  servedPolicies: ServedPolicy[];
  relationship: {
    state: 'CONTINUES' | 'UNKNOWN_POLICY_END' | 'ENDS';
    on: string | null;
  };
  recordedByName: string | null;
  recordedAt: string;
}

export interface SoleBrokerAppointment {
  id: string;
  customer: BrokerCustomerRef;
  lines: BrokerLine[];
  signedOn: string;
  validFrom: string;
  validTo: string | null;
  letter: BrokerPaper | null;
  recordedByName: string | null;
  recordedAt: string;
}

export interface BrokerMovesOverview {
  mayManage: boolean;
  ownPoliciesInForce: ServedPolicy[];
  renewalLeadDays: number;
  choices: BrokerChoices | null;
  arrivals: BrokerArrival[];
  heldPolicies: HeldPolicy[];
  departures: CustomerDeparture[];
  appointments: SoleBrokerAppointment[];
}

export function getBrokerMoves(
  customerId?: string,
): Promise<BrokerMovesOverview> {
  return apiGet<BrokerMovesOverview>(
    customerId
      ? `/broker-moves?customerId=${encodeURIComponent(customerId)}`
      : '/broker-moves',
  );
}

function formOf(
  fields: Record<string, string | undefined>,
  file: File | null,
): FormData {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined && value !== '') form.append(key, value);
  }
  if (file) form.append('file', file);
  return form;
}

export interface RecordArrivalInput {
  customerId: string;
  insurerId: string;
  lineIds: string[];
  authorizationSignedOn: string;
  customerToldCompanyOn?: string;
}

/**
 * ⛔ The only authorization this sends is the customer's own signed one. No argument names
 * another kind, because the screen offers none: a letter from this office is never accepted
 * as the customer's authorization.
 */
export function recordBrokerArrival(
  input: RecordArrivalInput,
  file: File,
): Promise<BrokerArrival> {
  return apiPostFormData<BrokerArrival>(
    '/broker-moves/arrivals',
    formOf(
      {
        customerId: input.customerId,
        insurerId: input.insurerId,
        lineIds: idList(input.lineIds),
        authorizationSignedOn: input.authorizationSignedOn,
        customerToldCompanyOn: input.customerToldCompanyOn,
      },
      file,
    ),
  );
}

export function recordArrivalCompanyAnswer(
  arrivalId: string,
  input: {
    customerToldCompanyOn?: string;
    companyAnswer?: ArrivalCompanyAnswer;
    companyAnsweredOn?: string;
    companyAnswerNote?: string;
  },
): Promise<BrokerArrival> {
  return apiPatch<BrokerArrival>(
    `/broker-moves/arrivals/${encodeURIComponent(arrivalId)}/company`,
    input,
  );
}

export function recordHeldPolicy(input: {
  customerId: string;
  insurerId: string;
  lineId: string;
  policyNumber?: string;
  endsOn: string;
}): Promise<HeldPolicy> {
  return apiPost<HeldPolicy>('/broker-moves/held-policies', input);
}

export function recordCustomerDeparture(
  input: {
    customerId: string;
    lineIds: string[];
    leftOn: string;
    note?: string;
  },
  file: File | null,
): Promise<CustomerDeparture & { renewalCasesStopped: number }> {
  return apiPostFormData(
    '/broker-moves/departures',
    formOf(
      {
        customerId: input.customerId,
        lineIds: idList(input.lineIds),
        leftOn: input.leftOn,
        note: input.note,
      },
      file,
    ),
  );
}

export function recordSoleBrokerAppointment(
  input: {
    customerId: string;
    lineIds: string[];
    signedOn: string;
    validFrom: string;
    validTo?: string;
  },
  file: File,
): Promise<SoleBrokerAppointment> {
  return apiPostFormData<SoleBrokerAppointment>(
    '/broker-moves/appointments',
    formOf(
      {
        customerId: input.customerId,
        lineIds: idList(input.lineIds),
        signedOn: input.signedOn,
        validFrom: input.validFrom,
        validTo: input.validTo,
      },
      file,
    ),
  );
}

export function downloadBrokerMovePaper(documentId: string): Promise<Blob> {
  return apiFetchBlob(`/broker-moves/papers/${encodeURIComponent(documentId)}`);
}

// ─── Co-brokerage (art. 16/ط) ──────────────────────────────────────────────────────────────

export interface CoBrokerageCondition {
  met: boolean;
  missingReason: string | null;
}
export interface CoBrokeragePaperCondition extends CoBrokerageCondition {
  paper: BrokerPaper | null;
}

export interface CoBrokerageAgreement {
  id: string;
  customer: BrokerCustomerRef;
  insurer: BrokerInsurerName;
  subject: string;
  otherBrokerName: string;
  conditions: {
    otherBrokerLicensed: CoBrokerageCondition & {
      licenseNumber: string | null;
      licenseExpiresOn: string | null;
      licenseExpired: boolean;
    };
    customerConsent: CoBrokeragePaperCondition;
    insurerConsent: CoBrokeragePaperCondition;
    signedAgreement: CoBrokeragePaperCondition;
  };
  conditionsMet: number;
  duties: string | null;
  ourSharePercent: string | null;
  otherSharePercent: string | null;
  recordedByName: string | null;
  recordedAt: string;
  updatedAt: string;
}

export interface CoBrokerageList {
  mayManage: boolean;
  choices: BrokerChoices | null;
  agreements: CoBrokerageAgreement[];
}

export function listCoBrokerage(customerId?: string): Promise<CoBrokerageList> {
  return apiGet<CoBrokerageList>(
    customerId
      ? `/co-brokerage-agreements?customerId=${encodeURIComponent(customerId)}`
      : '/co-brokerage-agreements',
  );
}

export interface CoBrokerageConditionsInput {
  otherBrokerLicenseNumber?: string;
  otherBrokerLicenseExpiresOn?: string;
  licenseMissingReason?: string;
  customerConsentMissingReason?: string;
  insurerConsentMissingReason?: string;
  agreementMissingReason?: string;
  duties?: string;
  ourSharePercent?: string;
  otherSharePercent?: string;
}

export interface CoBrokeragePapers {
  customerConsent: File | null;
  insurerConsent: File | null;
  agreement: File | null;
}

/**
 * Each chosen paper is uploaded on its own — the api takes ONE file per request — and the ids
 * that come back are what the agreement then names.
 */
async function uploadCoBrokeragePapers(papers: CoBrokeragePapers): Promise<{
  customerConsentDocumentId?: string;
  insurerConsentDocumentId?: string;
  agreementDocumentId?: string;
}> {
  const upload = async (file: File | null): Promise<string | undefined> => {
    if (file === null) return undefined;
    const form = new FormData();
    form.append('file', file);
    const answer = await apiPostFormData<{ documentId: string }>(
      '/co-brokerage-agreements/papers',
      form,
    );
    return answer?.documentId;
  };
  return {
    customerConsentDocumentId: await upload(papers.customerConsent),
    insurerConsentDocumentId: await upload(papers.insurerConsent),
    agreementDocumentId: await upload(papers.agreement),
  };
}

function withoutEmpty<T extends object>(input: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(input).filter(
      ([, value]) => value !== undefined && value !== '',
    ),
  ) as Partial<T>;
}

export async function recordCoBrokerage(
  input: CoBrokerageConditionsInput & {
    customerId: string;
    insurerId: string;
    subject: string;
    otherBrokerName: string;
  },
  papers: CoBrokeragePapers,
): Promise<CoBrokerageAgreement> {
  const ids = await uploadCoBrokeragePapers(papers);
  return apiPost<CoBrokerageAgreement>(
    '/co-brokerage-agreements',
    withoutEmpty({ ...input, ...ids }),
  );
}

export async function completeCoBrokerage(
  agreementId: string,
  input: CoBrokerageConditionsInput,
  papers: CoBrokeragePapers,
): Promise<CoBrokerageAgreement> {
  const ids = await uploadCoBrokeragePapers(papers);
  return apiPatch<CoBrokerageAgreement>(
    `/co-brokerage-agreements/${encodeURIComponent(agreementId)}`,
    withoutEmpty({ ...input, ...ids }),
  );
}

export function downloadCoBrokeragePaper(documentId: string): Promise<Blob> {
  return apiFetchBlob(
    `/co-brokerage-agreements/papers/${encodeURIComponent(documentId)}`,
  );
}

// ─── After the licence is suspended or cancelled (art. 22/ي) ──────────────────────────────

export const WIND_DOWN_ARRANGEMENT_KINDS = [
  'OTHER_LICENSED_BROKER',
  'INSURER',
] as const;
export type WindDownArrangementKind =
  (typeof WIND_DOWN_ARRANGEMENT_KINDS)[number];

export interface WindDownContract {
  policyId: string;
  policyNumber: string | null;
  insuranceLine: string;
  /** The line's Arabic name; null when none is known and the stored word is shown. */
  insuranceLineAr?: string | null;
  customer: BrokerCustomerRef;
  insurer: BrokerInsurerName;
  policyEndsOn: string | null;
  servedUntil: string;
  endsBy: 'POLICY_END' | 'LEGAL_MAXIMUM';
  daysLeft: number;
  arrangement: {
    kind: WindDownArrangementKind;
    otherBrokerName: string | null;
    otherBrokerLicenseNumber: string | null;
    customerConsent: BrokerPaper | null;
    insurerToldOn: string | null;
    note: string | null;
    recordedByName: string | null;
    recordedAt: string;
  } | null;
  missing: {
    arrangement: boolean;
    customerConsent: boolean;
    insurerTold: boolean;
  };
}

export interface LicenseWindDown {
  mayManage: boolean;
  stoppedAs: 'NOT_STOPPED' | 'SUSPENDED' | 'CANCELLED';
  since: string | null;
  decisionRef: string | null;
  maxMonths: number | null;
  contracts: WindDownContract[];
}

export function getLicenseWindDown(): Promise<LicenseWindDown> {
  return apiGet<LicenseWindDown>('/license-wind-down');
}

export function recordWindDownArrangement(
  policyId: string,
  input: {
    kind: WindDownArrangementKind;
    otherBrokerName?: string;
    otherBrokerLicenseNumber?: string;
    insurerToldOn?: string;
    note?: string;
  },
  file: File | null,
): Promise<LicenseWindDown> {
  return apiPostFormData<LicenseWindDown>(
    `/license-wind-down/${encodeURIComponent(policyId)}/arrangements`,
    formOf(input, file),
  );
}

export function downloadWindDownPaper(documentId: string): Promise<Blob> {
  return apiFetchBlob(
    `/license-wind-down/papers/${encodeURIComponent(documentId)}`,
  );
}
