// Process 18-19 — Policy Placement & Issuance (backlog Part C #18-19, Domain
// B). Talks to apps/api's policy module (policy.controller.ts): creates the
// Policy from an accepted Opportunity (inception date set at placement),
// then records the insurer-issued policy/schedule/documents/premium invoice.

import type { Paginated } from '../api/paginated';
import type { CombinedDutyActOnRecord } from '../../components/ui/CombinedDutyOnRecord';
import { apiFetchBlob, apiGet, apiPost } from '../auth/api-client';
import type { DiscardBlock } from '../discard/discard-api';
import type { CoverageTermLists } from '../rfq/module-6-api';

export type PolicyStatus =
  | 'PLACEMENT_CONFIRMED'
  | 'ISSUED'
  | 'CHECKING_IN_PROGRESS'
  | 'DISCREPANCY'
  | 'VERIFIED'
  | 'DELIVERED'
  | 'ACTIVE'
  | 'CANCELLED'
  | 'EXPIRED';

export const DOCUMENT_CATEGORY_OPTIONS = [
  'APPLICATION_PROPOSAL',
  'RISK_SURVEY',
  'QUOTATION',
  'COMPARISON',
  'RECOMMENDATION',
  'CLIENT_APPROVAL',
  'POLICY',
  'ENDORSEMENT',
  'INVOICE',
  'RECEIPT',
  'CLAIM',
  'CORRESPONDENCE',
  'OTHER',
] as const;
export type DocumentCategory = (typeof DOCUMENT_CATEGORY_OPTIONS)[number];

export const DATA_CLASSIFICATION_OPTIONS = [
  'PUBLIC',
  'INTERNAL',
  'CONFIDENTIAL',
  'HIGHLY_CONFIDENTIAL',
] as const;
export type DataClassification = (typeof DATA_CLASSIFICATION_OPTIONS)[number];

export interface PolicyDocumentInput {
  category: DocumentCategory;
  classification: DataClassification;
  /** The answer of `uploadPaper`. */
  paperId: string;
}

export interface PolicyDocument {
  id: string;
  category: DocumentCategory;
  classification: DataClassification;
  fileName: string;
  storageRef: string;
  versionNumber: number;
  previousVersionId: string | null;
  uploadedByUserId: string;
  createdAt: string;
}

export interface PolicySchedule {
  id: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  limits: Record<string, unknown>;
  sumsInsured: Record<string, unknown>;
  namedPerils: string[];
  extensions: string[];
  sourceEndorsementId: string | null;
  /** Module 7 item 11 — these are the terms that count today. */
  inForceToday: boolean;
  createdAt: string;
}

/**
 * One `limits` / `sumsInsured` item compared across the two sides, exactly as
 * `policy-checking.config.ts#FieldComparison` sends it. An item present on only one side carries
 * `null` for the other and `match: false`.
 */
export interface CoverageFieldComparison {
  key: string;
  requested: string | null;
  issued: string | null;
  match: boolean;
}

/** A `namedPerils` / `extensions` set comparison — `policy-checking.config.ts#ListComparison`. */
export interface CoverageListComparison {
  requested: string[];
  issued: string[];
  missing: string[];
  extra: string[];
  match: boolean;
}

/**
 * The server's line-by-line verdict, stored on `PolicyChecking.checklistResult` and sent back on
 * the policy.
 *
 * DECLARED HERE rather than left as `unknown` because message 60 §1 renders it: the screen showed
 * the whole check as one «يوجد اختلاف» and the only detail was `discrepancyDetail`, an English
 * prose blob assembled on the server. The per-item result has reached the wire since Process 20
 * shipped — nothing on a screen read it.
 */
export interface CoverageChecklist {
  limits: CoverageFieldComparison[];
  sumsInsured: CoverageFieldComparison[];
  namedPerils: CoverageListComparison;
  extensions: CoverageListComparison;
}

export interface PolicyChecking {
  placedByUserId: string;
  checkedByUserId: string | null;
  /**
   * The checker's display name, resolved on the server through `displayNameForUserId`.
   *
   * OWNER DECISION 153 §٢ row ٧ (amended by 157 table أ): the checking line reads
   * «دقّقها: {name} في {date}». ⛔ `checkedByUserId` is NOT rendered — 153 §٦ criterion 4.
   * Null when nobody has checked, or when the account is gone.
   */
  checkedByName: string | null;
  checkedAt: string | null;
  discrepancyFound: boolean;
  discrepancyDetail: string | null;
  discrepancyLoggedAsPiRiskEvent: boolean;
  complianceOverrideByUserId: string | null;
  checklist: unknown;
  createdAt: string;
  /**
   * Set when ONE person both placed and checked this policy, in an office that declared COMBINED
   * duty segregation and stated why. Null on every ordinary check, which is nearly all of them.
   *
   * Without it a reader sees `placedByUserId` and `checkedByUserId` and cannot tell they are the
   * same person without looking both up — Part 4 step 5, the act on the record.
   */
  combinedDutyAct: CombinedDutyActOnRecord | null;
}

/*
 * 🔴 CLOSURE B ITEM 31 — the same dead-English case as `client-decision-api.ts`; see the note
 * there. `PolicySection` renders `t(DELIVERY_METHOD_LABEL_KEY[o.value])` and its own comment
 * already said the copy had moved — «the copy moves here and the option list keeps its shape».
 * ⚠️ It kept the shape AND the stale copy, which is why the guard still listed three strings.
 * ⛔ `DeliveryMethod` is derived from this array's `value`, so the values stay.
 */
export const DELIVERY_METHOD_OPTIONS = [
  { value: 'email' },
  { value: 'portal' },
  { value: 'courier' },
  { value: 'in_person' },
] as const;
export type DeliveryMethod = (typeof DELIVERY_METHOD_OPTIONS)[number]['value'];

export interface PolicyDelivery {
  deliveredAt: string;
  method: DeliveryMethod;
  recipient: string;
  receiptAcknowledgedAt: string | null;
}

export interface Policy {
  id: string;
  /** Empty on a policy brought in from before the system (decision 213/2). */
  opportunityId: string | null;
  broughtIn?: { coverWritten: boolean } | null;
  customerId: string;
  /** Identity only — enough for a list row to name its client. */
  customer: { id: string; legalName: string } | null;
  insurerId: string;
  insurer: { id: string; name: string; nameAr: string | null } | null;
  policyNumber: string | null;
  insuranceLine: string;
  /** §P4 — the line's Arabic name, sent by the server. null when none is known. */
  insuranceLineAr: string | null;
  /**
   * 🔴 OWNER DECISION 124 / 173 ROW 23 — «فرع المكتب عند الإصدار: {الاسم}».
   *
   * The branch this record was issued from, BY NAME, stamped at creation and frozen by a database
   * trigger. ⛔ The id is NOT on the wire: decision 182's content rule forbids an internal id on a
   * broker's screen, so there is nothing here to print by mistake.
   *
   * ⚠️ NULL IS THE UNIVERSAL ANSWER TODAY — measured, 0 of 41 employees carry a branch. The screen
   * renders «غير مسجَّل» rather than hiding the row, which is decision 124's criterion 3: a hidden
   * row lets a reader conclude the branch was never asked for.
   */
  issuedFromBranch: { name: string; nameAr: string | null } | null;
  /** Decision 128 — issued while the licence renewal was under study. Optional: an older fixture has none. */
  issuedUnderRenewalStudy?: boolean;
  /** Set when the company issued it through the portal (module 19 part 2). */
  gatePolicyId?: string | null;
  status: PolicyStatus;
  inceptionDate: string | null;
  expiryDate: string | null;
  requestedPremium: string;
  issuedPremium: string | null;
  premiumVariance: string | null;
  currency: string;
  placedByUserId: string | null;
  issuedByUserId: string | null;
  schedules: PolicySchedule[];
  documents: PolicyDocument[];
  checking: PolicyChecking | null;
  delivery: PolicyDelivery | null;
  issuanceComplete: boolean;
  checkingComplete: boolean;
  deliveryComplete: boolean;
  createdAt: string;
  updatedAt: string;
  /**
   * Set once this record was withdrawn as raised in error — null on every live one. The record STAYS in every
   * list; a surface that showed one without this block would read as a live record.
   */
  discard: DiscardBlock | null;
}

/**
 * The coverage the client AGREED to, as the accepted quotation recorded it. Sent by
 * `GET /policies/:id` only.
 *
 * ONE field, because `Quotation` carries one of the four dimensions the check compares —
 * `sumsInsured`, `namedPerils` and `extensions` are columns on `PolicySchedule` and on no other
 * model in the database. `limits` is `unknown` because the column is `Json?`; it is narrowed in
 * `policy-check-form.ts`, once, rather than asserted at each call site.
 */
export interface AcceptedCoverage {
  limits: unknown;
  /** Module 6 item 8 — the accepted quotation's picks, in words. Narrowed in the form module. */
  quoted?: {
    sumsInsured?: { name: string; amount: string }[];
    namedPerils?: string[];
    extensions?: string[];
  } | null;
}

/**
 * A policy as the DETAIL read returns it.
 *
 * DERIVED from `Policy`, never re-declared beside it — the discipline `/policies/[id]`'s own header
 * already states, and which this type now makes available instead of leaving each page to intersect
 * its own guess. That page's hand-written `recommendation` field is exactly what the discipline was
 * meant to prevent: it has never been sent by any route.
 */
export interface PolicyDetail extends Policy {
  contract: PolicyContract;
  acceptedCoverage: AcceptedCoverage | null;
}

export const CONTRACT_CONTENT_KEYS = [
  'INSURER_ADDRESS',
  'INSURED_NAME',
  'INSURED_ADDRESS',
  'BENEFICIARY_ADDRESS',
  'SUBJECT_MATTER',
  'NATURE_OF_RISKS',
  'CONCLUDED_ON',
  'INCEPTION_TIME',
  'LOSS_REPORTING_PERIOD',
  'INSURER_SIGNATURE',
  'INSURED_SIGNATURE',
] as const;
export type ContractContentKey = (typeof CONTRACT_CONTENT_KEYS)[number];

export type LossReportingUnit = 'HOURS' | 'DAYS' | 'WORKING_DAYS';
export type PolicyPartyRole = 'INSURED' | 'LIFE_INSURED' | 'BENEFICIARY';

/** Art. 7 of the contracts law — module 7 item 9. A box left empty is not sent. */
export interface ContractContentInput {
  insurerAddress?: string;
  subjectMatter?: string;
  natureOfRisks?: string;
  concludedOn?: string;
  inceptionTime?: string;
  lossReportingPeriod?: number;
  lossReportingUnit?: LossReportingUnit;
  insurerSignedOn?: string;
  insuredSignedOn?: string;
  otherData?: string;
}

export interface PolicyPersonInput {
  role: PolicyPartyRole;
  fullName: string;
  address?: string;
  /** A beneficiary's share in per cent (decision 241/4). */
  sharePercent?: string;
}

/** A policy that resembles this one. The id, number and customer are null where the reader may not open it. */
export interface ResemblingPolicy {
  id: string | null;
  policyNumber: string | null;
  customerName: string | null;
  insurer: { id: string; name: string; nameAr: string | null } | null;
  insuranceLine: string;
  insuranceLineAr: string | null;
  inceptionDate: string | null;
  expiryDate: string | null;
  status: PolicyStatus;
}

export interface IssuanceCheck {
  missing: ContractContentKey[];
  similar: ResemblingPolicy[];
  exactDuplicate: ResemblingPolicy | null;
}

export interface IssuanceLists {
  coverageTerms: CoverageTermLists;
  mayHaveAnInsuredLife: boolean;
  beneficiaryNeedsNotice: boolean;
}

export interface PolicyParty {
  id: string;
  role: PolicyPartyRole;
  fullName: string;
  address: string | null;
  /** A beneficiary's share in per cent, or null where none was written (decision 241/4). */
  sharePercent: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  sourceEndorsementId: string | null;
  inForceToday: boolean;
}

export interface PolicyContract {
  content: {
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
  } | null;
  parties: PolicyParty[];
  declarations: {
    kind: 'MISSING_CONTENT' | 'SIMILAR_POLICY';
    missing: ContractContentKey[];
    others: { id: string | null; policyNumber: string | null }[];
    reason: string;
    declaredByName: string | null;
    createdAt: string;
  }[];
  coverNote: {
    id: string;
    coverNoteNumber: string | null;
    issuedAt: string;
    expiresAt: string;
  } | null;
}

export interface RequestedCoverageInput {
  limits: Record<string, unknown>;
  sumsInsured: Record<string, unknown>;
  namedPerils?: string[];
  extensions?: string[];
}

export interface PlacePolicyInput {
  opportunityId: string;
  inceptionDate: string;
  expiryDate?: string;
}

export interface RecordPolicyIssuanceInput {
  /** Module 4 — why this act goes on without a mandate; the server records it. */
  mandateReason?: string;
  policyNumber: string;
  issuedPremium: string;
  inceptionDate?: string;
  expiryDate?: string;
  schedule: {
    effectiveFrom?: string;
    limits: Record<string, unknown>;
    sumsInsured: Record<string, unknown>;
    namedPerils?: string[];
    extensions?: string[];
  };
  documents: PolicyDocumentInput[];
  /** Module 7 items 9, 10 and 13. */
  content?: ContractContentInput;
  parties?: PolicyPersonInput[];
  missingContentReason?: string;
  similarPolicyReason?: string;
  /**
   * Module 12 leftovers (decision 235/3) — what the employee wrote when he was shown that this
   * customer's screening is not valid and went on. Sent only then.
   */
  screeningWarningReason?: string;
}

/** Scoped to one opportunity, so at most one policy comes back — but the
 *  endpoint returns the same envelope on every branch, and unwrapping it here
 *  keeps that detail out of the two callers that only ever wanted the rows. */
export async function listPoliciesForOpportunity(
  opportunityId: string,
): Promise<Policy[]> {
  const page: Paginated<Policy> = await apiGet(
    `/policies?opportunityId=${encodeURIComponent(opportunityId)}`,
  );
  return page.items;
}

/**
 * The book-wide policy list. With no opportunity/customer scope the API
 * returns what THIS caller may see — the whole book for Placement /
 * Manager / Executive / Policy Checking, and only policies on customers they
 * own for anyone else. The filtering happens in the query, so the page window
 * narrows matching rows rather than rows scanned.
 */
/** Rows from before module 7 asked for them. */
export type PolicyGap = 'NO_EXPIRY' | 'NO_PLACER';

export function listPolicies(
  params: {
    customerId?: string;
    status?: PolicyStatus;
    search?: string;
    gap?: PolicyGap;
    page?: number;
  } = {},
): Promise<Paginated<Policy>> {
  const qs = new URLSearchParams();
  if (params.customerId) qs.set('customerId', params.customerId);
  if (params.status) qs.set('status', params.status);
  if (params.search) qs.set('search', params.search);
  if (params.gap) qs.set('gap', params.gap);
  // Sent only past the first page, so the common request keeps the URL it has
  // always had and the server's own default decides the size.
  if (params.page) qs.set('page', String(params.page));
  const suffix = qs.toString();
  return apiGet(`/policies${suffix ? `?${suffix}` : ''}`);
}

/**
 * Every policy on one customer — walk finding M19's policies pane.
 *
 * ⚠️ The ENVELOPE is unwrapped here, exactly as `listPoliciesForOpportunity` does: a pane
 * shows the rows a file holds, and a page object would make every caller unwrap it again.
 */
export async function listPoliciesForCustomer(
  customerId: string,
): Promise<Policy[]> {
  const page: Paginated<Policy> = await apiGet(
    `/policies?customerId=${encodeURIComponent(customerId)}`,
  );
  return page.items;
}

export function getPolicy(id: string): Promise<PolicyDetail> {
  return apiGet(`/policies/${encodeURIComponent(id)}`);
}

export function placePolicy(input: PlacePolicyInput): Promise<Policy> {
  return apiPost('/policies', input);
}

export function recordPolicyIssuance(
  id: string,
  input: RecordPolicyIssuanceInput,
): Promise<Policy> {
  return apiPost(`/policies/${encodeURIComponent(id)}/issuance`, input);
}

/** The cover as the company corrected it, after the check found a difference. */
export function correctIssuedCover(
  id: string,
  input: Pick<RecordPolicyIssuanceInput, 'schedule' | 'documents'>,
): Promise<Policy> {
  return apiPost(
    `/policies/${encodeURIComponent(id)}/issuance/correction`,
    input,
  );
}

/** Module 7 — what the policy lacks and which others it resembles. Writes nothing. */
export function checkPolicyIssuance(
  id: string,
  input: RecordPolicyIssuanceInput,
): Promise<IssuanceCheck> {
  return apiPost(`/policies/${encodeURIComponent(id)}/issuance/check`, input);
}

export function getIssuanceLists(id: string): Promise<IssuanceLists> {
  return apiGet(`/policies/${encodeURIComponent(id)}/issuance-lists`);
}

export function attachPolicyDocuments(
  id: string,
  documents: PolicyDocumentInput[],
): Promise<Policy> {
  return apiPost(`/policies/${encodeURIComponent(id)}/documents`, {
    documents,
  });
}

export function checkPolicy(
  id: string,
  requestedCoverage: RequestedCoverageInput,
): Promise<Policy> {
  return apiPost(`/policies/${encodeURIComponent(id)}/checking`, {
    requestedCoverage,
  });
}

export function recordPolicyDelivery(
  id: string,
  input: { method: DeliveryMethod; recipient: string; deliveredAt?: string },
): Promise<Policy> {
  return apiPost(`/policies/${encodeURIComponent(id)}/delivery`, input);
}

export function acknowledgePolicyReceipt(
  id: string,
  acknowledgedAt?: string,
): Promise<Policy> {
  return apiPost(
    `/policies/${encodeURIComponent(id)}/delivery/acknowledge-receipt`,
    acknowledgedAt ? { acknowledgedAt } : {},
  );
}

// Part F item #7 — bilingual policy-schedule-summary PDF. Omitting
// `language` defaults server-side to the customer's own
// languagePreference; 'DUAL' renders both, Arabic section first. The
// api refuses (422) until the policy has been issued — mirrored here by
// only showing the button once `schedules.length > 0` (see
// PolicySection.tsx).
export function downloadPolicyScheduleDocument(
  id: string,
  language?: 'AR' | 'EN' | 'DUAL',
): Promise<Blob> {
  const qs = language ? `?language=${language}` : '';
  return apiFetchBlob(`/policies/${encodeURIComponent(id)}/document${qs}`);
}

// Part F item #7 — bilingual certificate-of-insurance PDF, the 6th and
// final of the 6 named document types. Same defaulting/gating shape as
// downloadPolicyScheduleDocument above, but a genuinely different content
// endpoint (short proof-of-coverage, not the full schedule).
export function downloadPolicyCertificateDocument(
  id: string,
  language?: 'AR' | 'EN' | 'DUAL',
): Promise<Blob> {
  const qs = language ? `?language=${language}` : '';
  return apiFetchBlob(`/policies/${encodeURIComponent(id)}/certificate${qs}`);
}
