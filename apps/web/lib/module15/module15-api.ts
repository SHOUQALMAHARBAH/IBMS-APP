// MODULE 15 parts 0–2 — know your customer and anti-money-laundering.
// Talks to apps/api's screening-coverage, screening-list-age, national-list, pep-declaration and
// risk-review controllers, and to `GET /kyc-records/:id/screening-results`.
//
// ⚠️ Every list here is paged BY THE SERVER, and pages are counted from ZERO.

import { apiGet, apiPatch, apiPost, apiPostFormData } from '../auth/api-client';

/* ── the lists a screening consults, and how old each was ─────────────────────────────── */

export type WatchlistSourceCode =
  'OFAC_SDN' | 'UN_CONSOLIDATED' | 'JO_NATIONAL';
export type ListAgeState = 'WITHIN' | 'OLDER' | 'NOT_LOADED';

export interface ListAgeFinding {
  source: WatchlistSourceCode;
  /** The generation consulted, or null when this list was not loaded at all. */
  version: string | null;
  /** `YYYY-MM-DD`, or null when not loaded. */
  asOf: string | null;
  ageDays: number | null;
  limit: { unit: 'DAYS' | 'MONTHS'; value: number };
  state: ListAgeState;
}

export interface ListAgeLimits {
  daysAutomatic: number;
  monthsNational: number;
}

export interface ListAgeView {
  limits: ListAgeLimits;
  lists: ListAgeFinding[];
}

export function getScreeningListAge(): Promise<ListAgeView> {
  return apiGet('/screening-list-age');
}

export function updateScreeningListAge(
  limits: ListAgeLimits,
): Promise<ListAgeView> {
  return apiPatch('/screening-list-age', limits);
}

/* ── item 3: who is screened, and who carries a written reason instead ─────────────────── */

export const COVERAGE_FILTERS = ['unscreened', 'no-reason', 'all'] as const;
export type CoverageFilter = (typeof COVERAGE_FILTERS)[number];

export interface CoverageRow {
  customer: { id: string; name: string; type: 'INDIVIDUAL' | 'CORPORATE' };
  kycRecordId: string | null;
  kycStatus: string | null;
  screened: boolean;
  /** A check ran and could consult no populated list — attempted, and nothing cleared. */
  attemptedWithoutAList: boolean;
  lastScreenedAt: string | null;
  datasetVersion: string | null;
  listAge: ListAgeFinding[] | null;
  reason: {
    text: string;
    recordedBy: string | null;
    recordedAt: string;
  } | null;
}

export interface CoveragePage {
  items: CoverageRow[];
  total: number;
  page: number;
  pageSize: number;
  summary: {
    customers: number;
    unscreened: number;
    unscreenedNoReason: number;
  };
}

export function listScreeningCoverage(query: {
  filter: CoverageFilter;
  search?: string;
  page: number;
  pageSize: number;
}): Promise<CoveragePage> {
  const params = new URLSearchParams();
  params.set('filter', query.filter);
  if (query.search) params.set('search', query.search);
  params.set('page', String(query.page));
  params.set('pageSize', String(query.pageSize));
  return apiGet(`/screening-coverage?${params.toString()}`);
}

export function recordScreeningNotDoneReason(
  customerId: string,
  reason: string,
): Promise<CoverageRow> {
  return apiPost(
    `/screening-coverage/${encodeURIComponent(customerId)}/reason`,
    { reason },
  );
}

export function screenCustomerNow(customerId: string): Promise<CoverageRow> {
  return apiPost(
    `/screening-coverage/${encodeURIComponent(customerId)}/screen`,
    undefined,
  );
}

/* ── item 7: the warnings recorded before an operation ─────────────────────────────────── */

export type ScreenedOperation =
  'POLICY_ISSUANCE' | 'POLICY_MATERIAL_CHANGE' | 'PAYMENT_OUT';

export interface OperationWarning {
  id: string;
  customer: { id: string; name: string };
  operation: ScreenedOperation;
  entityType: string;
  entityId: string;
  /** The opportunity file the record is read in; null when it no longer resolves. */
  opportunityId?: string | null;
  /** Screening-hold conditions, plus NO_KYC_FILE and LIST_OLDER_THAN_OFFICE_ALLOWS. */
  conditions: string[];
  /** What the employee wrote before going on; null when nothing was written. */
  reason?: string | null;
  recordedBy: string | null;
  recordedAt: string;
}

/**
 * MODULE 12 leftovers (owner decision 235, question 3) — what is wrong with this customer's
 * screening, asked BEFORE issuing, applying an endorsement or paying a refund. An empty list
 * means nothing is wrong and the act goes on as it always did.
 */
export function getScreeningBeforeOperation(
  customerId: string,
): Promise<{ customerId: string; conditions: string[] }> {
  return apiGet(
    `/screening-coverage/${encodeURIComponent(customerId)}/before-operation`,
  );
}

export interface OperationWarningPage {
  items: OperationWarning[];
  total: number;
  page: number;
  pageSize: number;
}

export function listOperationWarnings(query: {
  page: number;
  pageSize: number;
}): Promise<OperationWarningPage> {
  return apiGet(
    `/screening-coverage/operation-warnings?page=${query.page}&pageSize=${query.pageSize}`,
  );
}

/* ── items 1 and 5: the screening rows of one KYC file ─────────────────────────────────── */

export type ScreeningTrigger =
  | 'FILE_SUBMITTED'
  | 'PERSON_ASKED'
  | 'IDENTITY_CHANGED'
  | 'NEW_LIST_PUBLISHED'
  | 'RECURRING_BATCH'
  | 'LEGACY_IMPORT';

export interface FileScreeningResult {
  id: string;
  screeningType: 'SANCTIONS' | 'PEP' | 'AML';
  result: 'CLEAR' | 'HIT' | 'PENDING_INVESTIGATION';
  attemptOutcome: string | null;
  screenedAt: string;
  datasetVersion: string | null;
  /** True on an old PEP or AML row: a copy of the sanctions outcome, and no such check ran. */
  recordedWithoutACheck: boolean;
  listAgeFindings: ListAgeFinding[];
  trigger: ScreeningTrigger | null;
}

export interface FileScreeningResults {
  kycRecordId: string;
  results: FileScreeningResult[];
}

export function getFileScreeningResults(
  kycRecordId: string,
): Promise<FileScreeningResults> {
  return apiGet(
    `/kyc-records/${encodeURIComponent(kycRecordId)}/screening-results`,
  );
}

/* ── item 4: the national list, imported by hand ───────────────────────────────────────── */

export type NationalImportStatus =
  'DOWNLOADED' | 'VALIDATED' | 'PUBLISHED' | 'SUPERSEDED' | 'REJECTED';

export interface NationalImport {
  id: string;
  version: string;
  status: NationalImportStatus;
  issuedOn: string | null;
  fileName: string | null;
  fileSha256: string | null;
  recordCount: number | null;
  addedCount: number | null;
  importedBy: string | null;
  importedAt: string;
  publishedBy: string | null;
  publishedAt: string | null;
  supersededAt: string | null;
  rejectedAt: string | null;
  rejectionReason: string | null;
}

export interface NationalImportList {
  items: NationalImport[];
  inForce: ListAgeFinding | null;
}

export interface NationalImportPreview {
  import: NationalImport;
  sample: { reference: string | null; name: string; note: string | null }[];
  /** Sent only in the answer to the upload itself. */
  read?: {
    skippedEmpty: number;
    skippedDuplicate: number;
    hadHeader: boolean;
    truncated: boolean;
  };
}

export function listNationalImports(): Promise<NationalImportList> {
  return apiGet('/watchlist-national/imports');
}

export function importNationalList(
  file: File,
  issuedOn: string,
): Promise<NationalImportPreview> {
  const form = new FormData();
  form.append('file', file);
  form.append('issuedOn', issuedOn);
  return apiPostFormData('/watchlist-national/imports', form);
}

export function getNationalImport(id: string): Promise<NationalImportPreview> {
  return apiGet(`/watchlist-national/imports/${encodeURIComponent(id)}`);
}

export function publishNationalImport(
  id: string,
): Promise<NationalImportPreview> {
  return apiPost(
    `/watchlist-national/imports/${encodeURIComponent(id)}/publish`,
    undefined,
  );
}

export function rejectNationalImport(
  id: string,
  reason: string,
): Promise<NationalImportPreview> {
  return apiPost(
    `/watchlist-national/imports/${encodeURIComponent(id)}/reject`,
    { reason },
  );
}

/* ── item 8: what the customer answered about prominent public positions ───────────────── */

export interface PepDeclaration {
  id: string;
  answer: 'YES' | 'NO';
  isSelf: boolean;
  isFirstDegreeRelative: boolean;
  isCloseAssociate: boolean;
  inJordan: boolean;
  abroad: boolean;
  inInternationalOrganization: boolean;
  /** Holds the position now (true), held it before (false); null on a «no». */
  current: boolean | null;
  position: string | null;
  answeredOn: string;
  recordedBy: string | null;
  recordedAt: string;
}

export interface PepDeclarations {
  customerId: string;
  /** null = not asked, or the answer was never recorded. NEVER read as «no». */
  current: PepDeclaration | null;
  history: PepDeclaration[];
}

export interface RecordPepDeclarationInput {
  customerId: string;
  answer: 'YES' | 'NO';
  isSelf?: boolean;
  isFirstDegreeRelative?: boolean;
  isCloseAssociate?: boolean;
  inJordan?: boolean;
  abroad?: boolean;
  inInternationalOrganization?: boolean;
  current?: boolean;
  position?: string;
  answeredOn: string;
}

export function getPepDeclarations(
  customerId: string,
): Promise<PepDeclarations> {
  return apiGet(
    `/pep-declarations?customerId=${encodeURIComponent(customerId)}`,
  );
}

export function recordPepDeclaration(
  input: RecordPepDeclarationInput,
): Promise<PepDeclarations> {
  return apiPost('/pep-declarations', input);
}

/* ── item 10: the risk rating's history and its periodic review ────────────────────────── */

export type RiskLevel = 'STANDARD' | 'HIGH';
export type RiskReviewTrigger =
  'BEFORE_MODULE_15' | 'AUTOMATIC_SCREENING' | 'PERIODIC' | 'CHANGE';

/** One of the sentences the SYSTEM stores with a rating; drawn in Arabic from this kind. */
export type AutomaticReasonKind =
  'AUTOMATIC_HIT' | 'AUTOMATIC_CLEAR' | 'AUTOMATIC_NOT_SCREENABLE';

export interface RiskReview {
  id: string;
  level: RiskLevel;
  /**
   * False when the level on this row was never assessed: the screening that wrote it could
   * consult no list. The stored level is kept and is NOT drawn as an assessed one.
   */
  levelDetermined?: boolean;
  trigger: RiskReviewTrigger;
  /** What a PERSON typed, as typed. Null on a row whose words the system stored. */
  reason: string | null;
  /** Set instead of `reason` on a row whose words the system stored. */
  reasonKind?: AutomaticReasonKind | null;
  /** Null on a row the system wrote. */
  reviewedBy: string | null;
  reviewedAt: string;
  nextReviewDueOn: string | null;
}

export interface RiskReviews {
  kycRecordId: string;
  customerId: string;
  level: RiskLevel | null;
  /** False until a real check consulted a list, or a person decided. */
  levelDetermined?: boolean;
  /** The last time a PERSON reviewed it; null when nobody has. */
  lastReview: RiskReview | null;
  nextReviewDueOn: string | null;
  overdue: boolean;
  history: RiskReview[];
}

export interface RecordRiskReviewInput {
  kycRecordId: string;
  level: RiskLevel;
  trigger: 'PERIODIC' | 'CHANGE';
  reason: string;
  nextReviewDueOn: string;
}

export function getRiskReviews(kycRecordId: string): Promise<RiskReviews> {
  return apiGet(
    `/risk-rating-reviews?kycRecordId=${encodeURIComponent(kycRecordId)}`,
  );
}

export function recordRiskReview(
  input: RecordRiskReviewInput,
): Promise<RiskReviews> {
  return apiPost('/risk-rating-reviews', input);
}
