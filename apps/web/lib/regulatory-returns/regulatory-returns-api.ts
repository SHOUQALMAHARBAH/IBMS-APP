// MODULE 12 — training, and what the Central Bank is given (CBJ Instructions 9/2026 art. 15/ل،
// م، ص, 18 and 21/أ/10). Talks to apps/api's regulatory-returns module.
//
// Every list here is small and whole: none is paged. A date on the wire is a calendar day
// («2026-12-31»), never an instant, except the `…At` fields, which are instants.

import {
  apiFetchBlob,
  apiGet,
  apiPost,
  apiPostFormData,
  apiPut,
} from '../auth/api-client';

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

function withYear(path: string, year: number | undefined): string {
  return year === undefined ? path : `${path}?year=${year}`;
}

/** A figure the instructions state, as the legal-values register holds it. */
export interface LegalFigure {
  code: string;
  nameAr: string;
  kind: string;
  value: number;
  article: string | null;
  instrument: string | null;
}

// ── Part 2 — the training register ───────────────────────────────────────────────────────────

export const TRAINING_KINDS = [
  'PROFESSIONAL',
  'AML',
  'SECURITY_AWARENESS',
] as const;
export type TrainingKind = (typeof TRAINING_KINDS)[number];

export interface TrainingCourse {
  id: string;
  employeeId: string;
  kind: TrainingKind;
  title: string;
  provider: string | null;
  startsOn: string | null;
  endsOn: string | null;
  hours: string | null;
  content: string | null;
  hasCertificate: boolean;
  /** Came from the old security-awareness register; it may have no hours and no end date. */
  movedFromOldRegister: boolean;
  dueAt: string | null;
  recordedByName: string | null;
  recordedAt: string;
  withdrawn: { at: string; reason: string; byName: string | null } | null;
}

export interface TrainingStanding {
  year: number;
  required: number;
  done: number;
  left: number;
  short: boolean;
  /** The year is over and the hours were not reached. Declared; it blocks nothing. */
  yearEndedShort: boolean;
  /** The year is about to end and hours are still owed. */
  alert: boolean;
  daysLeftInYear: number;
}

export interface TrainingPerson {
  employeeId: string;
  fullName: string;
  position: string | null;
  licensedRole: string | null;
  hasCentralBankApproval: boolean;
  /** The hours are asked of this person (art. 15/ل). Others are on the register and not counted. */
  asked: boolean;
  leftBeforeThisYear: boolean;
  /** Null when no figure was in force for that year. */
  standing: TrainingStanding | null;
  courses: TrainingCourse[];
}

export interface TrainingRegister {
  year: number;
  today: string;
  figure: LegalFigure | null;
  people: TrainingPerson[];
  summary: {
    asked: number;
    short: number;
    alerting: number;
    yearEndedShort: number;
  };
}

export function getTrainingRegister(year?: number): Promise<TrainingRegister> {
  return apiGet<TrainingRegister>(withYear('/training', year));
}

export interface RecordCourseInput {
  employeeId: string;
  kind: TrainingKind;
  title: string;
  provider?: string;
  startsOn?: string;
  endsOn: string;
  hours: string;
  content?: string;
}

export function recordTrainingCourse(
  input: RecordCourseInput,
  certificate: File | null,
): Promise<unknown> {
  return apiPostFormData<unknown>(
    '/training/courses',
    formOf({ ...input }, certificate),
  );
}

export function withdrawTrainingCourse(
  courseId: string,
  reason: string,
): Promise<unknown> {
  return apiPost<unknown>(
    `/training/courses/${encodeURIComponent(courseId)}/withdrawal`,
    { reason },
  );
}

export function downloadTrainingCertificate(courseId: string): Promise<Blob> {
  return apiFetchBlob(
    `/training/courses/${encodeURIComponent(courseId)}/certificate`,
  );
}

// ── Part 3 item 8 — what is given to the Central Bank each year ──────────────────────────────

export const SUBMISSION_KINDS = [
  'FINAL_ACCOUNTS',
  'BROKERAGE_STATEMENT',
  'PI_POLICY',
  'ASSOCIATION_MEMBERSHIP',
  'FEES_PROOF',
] as const;
export type SubmissionKind = (typeof SUBMISSION_KINDS)[number];
export type SubmissionStatus = 'SENT' | 'SENT_LATE' | 'NOT_SENT' | 'OVERDUE';

export interface SubmissionItem {
  kind: SubmissionKind;
  article: string;
  /** Only the final accounts have a date in the text. */
  hasLegalDate: boolean;
  dueOn: string | null;
  /** The final accounts' date cannot be computed: the office has not entered its year end. */
  yearEndMissing: boolean;
  status: SubmissionStatus;
  submissions: {
    id: string;
    sentOn: string;
    fileName: string | null;
    note: string | null;
    recordedByName: string | null;
    recordedAt: string;
  }[];
}

export interface SubmissionOverview {
  year: number;
  today: string;
  yearEnd: { month: number; day: number; endsOn: string } | null;
  finalAccountsMonths: LegalFigure | null;
  items: SubmissionItem[];
  overdue: number;
}

export function getSubmissions(year?: number): Promise<SubmissionOverview> {
  return apiGet<SubmissionOverview>(withYear('/regulator-submissions', year));
}

export function recordSubmission(
  input: { kind: SubmissionKind; year: number; sentOn: string; note?: string },
  file: File | null,
): Promise<SubmissionOverview> {
  return apiPostFormData<SubmissionOverview>(
    '/regulator-submissions',
    formOf({ ...input, year: String(input.year) }, file),
  );
}

export function saveFinancialYearEnd(input: {
  month: number;
  day: number;
}): Promise<{ month: number; day: number }> {
  return apiPut<{ month: number; day: number }>(
    '/regulator-submissions/year-end',
    input,
  );
}

export function downloadSubmissionPaper(submissionId: string): Promise<Blob> {
  return apiFetchBlob(
    `/regulator-submissions/${encodeURIComponent(submissionId)}/paper`,
  );
}

// ── Part 3 item 11 — a licensed line with no business ────────────────────────────────────────

export interface IdleLines {
  today: string;
  /** The legal period, in months (art. 21/أ/10). */
  figure: LegalFigure | null;
  /** The office is alerted from this month on. */
  alertFromMonths: number;
  licence: { licenseNumber: string; expiresOn: string } | null;
  lines: {
    scopeLineId: string;
    nameAr: string | null;
    nameEn: string | null;
    category: string | null;
    lastContractOn: string | null;
    countedFrom: string | null;
    monthsIdle: number | null;
    alert: boolean;
    reachedLegalPeriod: boolean;
  }[];
  alerting: number;
  /** Geographic branches — information only; the article is about licensed lines. */
  branches: {
    branchId: string;
    name: string | null;
    lastContractOn: string | null;
  }[];
}

export function getIdleLines(): Promise<IdleLines> {
  return apiGet<IdleLines>('/regulator-submissions/idle-lines');
}

// ── Part 3 items 9 and 10 — the yearly statement, and concentration ──────────────────────────

export type StatementType = 'GENERAL' | 'LIFE' | 'UNCLASSIFIED';

/** Money is a decimal string with three places («4000.500»). Never parse it into a float to add. */
export interface StatementFigures {
  contracts: number;
  premium: string;
  commissionEarned: string;
  commissionNetEarned: string;
}

export interface ConcentrationStanding {
  insurerCount: number;
  fewerThanThree: boolean;
  shares: { insurerId: string; sharePercent: number }[];
  topSharePercent: number | null;
  /** The office's own percentage; null until it sets one. */
  thresholdPercent: number | null;
  concentrated: boolean;
  reasonsAsked: boolean;
}

export interface BrokerageStatement {
  year: number;
  /** Every year that has a contract, newest first. */
  years: number[];
  /** «This layout is the system's own…» — shown on the page as it is. */
  layoutNotice: string;
  basisNotice: string;
  totals: StatementFigures & { insurers: number };
  byInsurer: (StatementFigures & {
    insurerId: string;
    insurerName: string;
    insurerNameAr: string | null;
    sharePercent: number | null;
  })[];
  byLine: (StatementFigures & { line: string; lineNameAr: string | null })[];
  byType: (StatementFigures & { type: StatementType; typeAr: string })[];
  concentration: ConcentrationStanding;
}

export function getBrokerageStatement(
  year?: number,
): Promise<BrokerageStatement> {
  return apiGet<BrokerageStatement>(withYear('/brokerage-statement', year));
}

export interface StatementRecords {
  year: number;
  totals: StatementFigures;
  records: {
    policyId: string;
    policyNumber: string | null;
    customerId: string;
    customerName: string;
    insurerName: string;
    insurerNameAr: string | null;
    line: string;
    lineNameAr: string | null;
    type: StatementType;
    day: string;
    countedAsContract: boolean;
    premium: string | null;
    commissionEarned: string;
  }[];
}

/** The records one figure counted. With no filter: every contract of the year. */
export function getStatementRecords(query: {
  year: number;
  insurerId?: string;
  line?: string;
  type?: StatementType;
}): Promise<StatementRecords> {
  const params = new URLSearchParams({ year: String(query.year) });
  if (query.insurerId) params.set('insurerId', query.insurerId);
  if (query.line) params.set('line', query.line);
  if (query.type) params.set('type', query.type);
  return apiGet<StatementRecords>(`/brokerage-statement/records?${params}`);
}

export function downloadBrokerageStatement(
  year: number,
  format: 'xlsx' | 'pdf',
): Promise<Blob> {
  return apiFetchBlob(`/brokerage-statement/file?year=${year}&format=${format}`);
}

export interface Concentration extends ConcentrationStanding {
  year: number;
  years: number[];
  insurers: {
    insurerId: string;
    insurerName: string;
    insurerNameAr: string | null;
    contracts: number;
    premium: string;
    sharePercent: number | null;
  }[];
  reasons: {
    id: string;
    reason: string;
    insurerCountAtWriting: number;
    topSharePercentAtWriting: number | null;
    thresholdPercentAtWriting: number | null;
    writtenByName: string | null;
    writtenAt: string;
  }[];
}

export function getConcentration(year?: number): Promise<Concentration> {
  return apiGet<Concentration>(
    withYear('/brokerage-statement/concentration', year),
  );
}

export function writeConcentrationReason(input: {
  year: number;
  reason: string;
}): Promise<unknown> {
  return apiPost<unknown>('/brokerage-statement/concentration-reasons', input);
}

/** `null` clears the office's percentage: nothing is judged concentrated without one. */
export function saveConcentrationThreshold(
  percent: string | null,
): Promise<{ thresholdPercent: number | null }> {
  return apiPut<{ thresholdPercent: number | null }>(
    '/brokerage-statement/concentration-threshold',
    { percent },
  );
}

// ── Part 3 item 12 — an insurer's violation, and telling the Central Bank ────────────────────

export type ViolationKind =
  | 'LATE_RENEWAL_NOTICE'
  /** MODULE 18 — the renewal notice never came at all. */
  | 'NO_RENEWAL_NOTICE'
  | 'OTHER';

/**
 * MODULE 18 ITEM 4 — a renewal notice that arrived late or never came, for a policy no violation
 * is recorded for yet. OFFERED by the renewal records and recorded by a person: nothing here is
 * a violation until somebody writes it down. ⛔ It names no customer.
 */
export interface RenewalNoticeFault {
  renewalCaseId: string;
  policyId: string;
  policyNumber: string | null;
  insurerId: string;
  insurerName: string;
  insurerNameAr: string | null;
  kind: 'LATE_RENEWAL_NOTICE' | 'NO_RENEWAL_NOTICE';
  contractEndsOn: string;
  noticeReceivedOn: string | null;
  /** Days before the contract's end the notice arrived; `null` when it never came. */
  noticeDaysBeforeEnd: number | null;
}

export interface InsurerViolation {
  id: string;
  insurerId: string;
  insurerName: string;
  insurerNameAr: string | null;
  kind: ViolationKind;
  /** The policy a renewal-notice violation is about; one violation per policy. */
  policyId?: string | null;
  event: string;
  contractEndsOn: string | null;
  noticeReceivedOn: string | null;
  noticeDaysBeforeEnd: number | null;
  knownOn: string;
  reportedOn: string | null;
  /** Days since the office knew, while the Central Bank has not been told. */
  daysKnownUnreported: number | null;
  hasPaper: boolean;
  recordedByName: string | null;
  recordedAt: string;
  reportRecordedByName: string | null;
}

export interface InsurerViolations {
  today: string;
  /** The days before a contract ends by which the renewal notice is due. */
  noticeFigure: LegalFigure | null;
  /** What the renewal records offer for recording; absent from an answer older than module 18. */
  fromRenewals?: RenewalNoticeFault[];
  violations: InsurerViolation[];
  unreported: number;
}

export function getInsurerViolations(): Promise<InsurerViolations> {
  return apiGet<InsurerViolations>('/insurer-violations');
}

export function getViolationInsurers(): Promise<
  { id: string; name: string; nameAr: string | null }[]
> {
  return apiGet('/insurer-violations/insurers');
}

export interface RecordViolationInput {
  insurerId: string;
  kind: ViolationKind;
  event: string;
  contractEndsOn?: string;
  noticeReceivedOn?: string;
  knownOn: string;
  reportedOn?: string;
  /** The policy the notice was about, when the violation is recorded from a renewal. */
  policyId?: string;
}

export function recordInsurerViolation(
  input: RecordViolationInput,
  paper: File | null,
): Promise<InsurerViolations> {
  return apiPostFormData<InsurerViolations>(
    '/insurer-violations',
    formOf({ ...input }, paper),
  );
}

export function recordViolationReport(
  violationId: string,
  reportedOn: string,
  paper: File | null,
): Promise<InsurerViolations> {
  return apiPostFormData<InsurerViolations>(
    `/insurer-violations/${encodeURIComponent(violationId)}/report`,
    formOf({ reportedOn }, paper),
  );
}

export function downloadViolationPaper(violationId: string): Promise<Blob> {
  return apiFetchBlob(
    `/insurer-violations/${encodeURIComponent(violationId)}/paper`,
  );
}

// ── Part 3 item 13 — correspondence with the Central Bank ────────────────────────────────────

export type LetterDirection = 'RECEIVED' | 'SENT';

export interface RegulatorLetter {
  id: string;
  direction: LetterDirection;
  letterDate: string;
  referenceNumber: string | null;
  subject: string;
  summary: string | null;
  hasPaper: boolean;
  recordedByName: string | null;
  recordedAt: string;
}

/** Needs `regulator-correspondence.read`. A holder of the recording code alone is refused. */
export function getRegulatorLetters(): Promise<RegulatorLetter[]> {
  return apiGet<RegulatorLetter[]>('/regulator-correspondence');
}

/** The answer says the letter was filed and carries nothing to read back. */
export function recordRegulatorLetter(
  input: {
    direction: LetterDirection;
    letterDate: string;
    referenceNumber?: string;
    subject: string;
    summary?: string;
  },
  paper: File | null,
): Promise<{ id: string; recorded: true }> {
  return apiPostFormData<{ id: string; recorded: true }>(
    '/regulator-correspondence',
    formOf({ ...input }, paper),
  );
}

export function downloadRegulatorLetter(letterId: string): Promise<Blob> {
  return apiFetchBlob(
    `/regulator-correspondence/${encodeURIComponent(letterId)}/paper`,
  );
}

// ── Part 3 item 14 — the next-day report ─────────────────────────────────────────────────────

export interface DailyRecordGroup {
  entityType: string;
  entityId: string;
  /** The record's own name where it has one; null otherwise — never an id shown as a name. */
  recordName: string | null;
  acts: { action: string; count: number }[];
  total: number;
  firstAt: string;
  lastAt: string;
}

export interface DailyActivityReport {
  date: string;
  yesterday: string;
  employees: {
    userId: string;
    name: string | null;
    total: number;
    signIns: number;
    records: DailyRecordGroup[];
  }[];
  totalActs: number;
  /** The day held more rows than one report reads. */
  truncated: boolean;
}

/** With no date: yesterday. Today is refused — the day is not over. */
export function getDailyActivityReport(
  date?: string,
): Promise<DailyActivityReport> {
  return apiGet<DailyActivityReport>(
    date === undefined
      ? '/daily-activity-report'
      : `/daily-activity-report?date=${date}`,
  );
}
