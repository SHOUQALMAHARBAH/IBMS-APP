// MODULE 15 PART 3 — the notification officer and his deputy, the yearly risk assessment, and
// suspicion reports. Talks to apps/api's aml-program module.
//
// 🔴 AML Instructions 2/2016 art. 16/ج — no tipping off. `reportSuspicion` answers
// `{ received: true }` and nothing else: the employee who reports is never handed the report
// back, and nothing here is called from a customer's file.

import {
  apiFetch,
  apiFetchBlob,
  apiGet,
  apiPatch,
  apiPost,
  apiPostFormData,
} from '../auth/api-client';

export interface AmlPaper {
  documentId: string;
  fileName: string | null;
}

// ── the notification officer and his deputy ──────────────────────────────────────────────────

export const AML_OFFICER_ROLES = ['OFFICER', 'DEPUTY'] as const;
export type AmlOfficerRole = (typeof AML_OFFICER_ROLES)[number];

export type OfficerMissingFact =
  'NON_OBJECTION' | 'UNIT_NOTICE' | 'CENTRAL_BANK_NOTICE';
export type OfficerEndMissingFact =
  'END_NON_OBJECTION' | 'END_UNIT_NOTICE' | 'END_CENTRAL_BANK_NOTICE';

export interface AmlOfficer {
  id: string;
  role: AmlOfficerRole;
  user: { id: string; name: string | null };
  startedOn: string;
  cbjNonObjectionOn: string | null;
  nonObjectionPaper: AmlPaper | null;
  unitNotifiedOn: string | null;
  cbjNotifiedOn: string | null;
  endedOn: string | null;
  endNonObjectionOn: string | null;
  endUnitNotifiedOn: string | null;
  endCbjNotifiedOn: string | null;
  missing: OfficerMissingFact[];
  endMissing: OfficerEndMissingFact[];
  recordedByName: string | null;
  recordedAt: string;
  updatedAt: string;
}

export interface AmlOfficers {
  mayManage: boolean;
  inPost: { officer: AmlOfficer | null; deputy: AmlOfficer | null };
  history: AmlOfficer[];
  missing: ('NO_OFFICER' | 'NO_DEPUTY')[];
}

export interface AssignableUser {
  id: string;
  fullName: string;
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

export function getAmlOfficers(): Promise<AmlOfficers> {
  return apiGet<AmlOfficers>('/aml-program/officers');
}

export function getAssignableUsers(): Promise<AssignableUser[]> {
  return apiGet<AssignableUser[]>('/aml-program/assignable-users');
}

export interface DesignateOfficerInput {
  role: AmlOfficerRole;
  userId: string;
  startedOn: string;
  cbjNonObjectionOn?: string;
  unitNotifiedOn?: string;
  cbjNotifiedOn?: string;
}

export function designateOfficer(
  input: DesignateOfficerInput,
  file: File | null,
): Promise<AmlOfficers> {
  return apiPostFormData<AmlOfficers>(
    '/aml-program/officers',
    formOf({ ...input }, file),
  );
}

export interface UpdateOfficerInput {
  cbjNonObjectionOn?: string;
  unitNotifiedOn?: string;
  cbjNotifiedOn?: string;
  endedOn?: string;
  endNonObjectionOn?: string;
  endUnitNotifiedOn?: string;
  endCbjNotifiedOn?: string;
}

/** `openedUpdatedAt` is the row as the reader opened it: a save on a stale copy is refused. */
export function updateOfficer(
  id: string,
  openedUpdatedAt: string,
  input: UpdateOfficerInput,
  file: File | null,
): Promise<AmlOfficers> {
  return apiFetch<AmlOfficers>(
    `/aml-program/officers/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: formOf({ ...input, expectedUpdatedAt: openedUpdatedAt }, file),
    },
  );
}

export function downloadOfficerPaper(officerId: string): Promise<Blob> {
  return apiFetchBlob(
    `/aml-program/officers/${encodeURIComponent(officerId)}/paper`,
  );
}

// ── the yearly risk assessment ───────────────────────────────────────────────────────────────

export interface AmlAssessment {
  id: string;
  periodFrom: string;
  periodTo: string;
  paper: AmlPaper;
  approvedByName: string;
  approvedOn: string;
  submittedOn: string | null;
  recordedByName: string | null;
  recordedAt: string;
}

export interface AmlAssessments {
  mayManage: boolean;
  items: AmlAssessment[];
  next: {
    state: 'NEVER_RECORDED' | 'DUE';
    dueOn: string | null;
    alert: boolean;
    overdue: boolean;
  };
  alertDays: number;
}

export function getAmlAssessments(): Promise<AmlAssessments> {
  return apiGet<AmlAssessments>('/aml-program/assessments');
}

export interface RecordAssessmentInput {
  periodFrom: string;
  periodTo: string;
  approvedByName: string;
  approvedOn: string;
  submittedOn?: string;
}

export function recordAssessment(
  input: RecordAssessmentInput,
  file: File | null,
): Promise<AmlAssessments> {
  return apiPostFormData<AmlAssessments>(
    '/aml-program/assessments',
    formOf({ ...input }, file),
  );
}

export function recordAssessmentSubmission(
  id: string,
  submittedOn: string,
): Promise<AmlAssessments> {
  return apiPatch<AmlAssessments>(
    `/aml-program/assessments/${encodeURIComponent(id)}`,
    { submittedOn },
  );
}

export function downloadAssessmentPaper(assessmentId: string): Promise<Blob> {
  return apiFetchBlob(
    `/aml-program/assessments/${encodeURIComponent(assessmentId)}/paper`,
  );
}

// ── suspicion reports ────────────────────────────────────────────────────────────────────────

export type SuspicionState =
  'AWAITING_DECISION' | 'FILED' | 'TO_NOTIFY_UNIT' | 'UNIT_NOTIFIED';

export const SUSPICION_DECISIONS = ['NOTIFY_UNIT', 'FILED'] as const;
export type SuspicionDecision = (typeof SUSPICION_DECISIONS)[number];

export type SuspicionTab = 'awaiting' | 'decided' | 'keeping';

export interface SuspicionReportRow {
  id: string;
  reportedAt: string;
  reportedByName: string | null;
  customer: { id: string; name: string } | null;
  subjectName: string | null;
  state: SuspicionState;
  /** This report keeps a former customer's file past its five years. No last day while it is undecided. */
  keepsFile: { until: string | null } | null;
}

export interface SuspicionReportEvent {
  id: string;
  kind: 'REPORTED' | 'OPENED' | 'DECIDED' | 'UNIT_NOTIFIED' | 'FORM_OPENED';
  byName: string | null;
  at: string;
}

export interface SuspicionReportDetail extends SuspicionReportRow {
  description: string;
  decision: SuspicionDecision | null;
  decisionReason: string | null;
  decidedByName: string | null;
  decidedAt: string | null;
  unitNotifiedAt: string | null;
  unitNotifiedBy: string | null;
  unitForm: { fileName: string | null } | null;
  events: SuspicionReportEvent[];
}

export interface SuspicionReportPage {
  counts: { awaiting: number; decided: number; keeping: number };
  items: SuspicionReportRow[];
  total: number;
  page: number;
  pageSize: number;
}

/** The employee's report. The answer says it was received and carries nothing to read back. */
export function reportSuspicion(input: {
  customerId?: string;
  subjectName?: string;
  description: string;
}): Promise<{ received: true }> {
  return apiPost<{ received: true }>('/suspicion-reports', input);
}

/** Pages are counted from ZERO. */
export function getSuspicionReports(query: {
  state: SuspicionTab;
  page: number;
  pageSize: number;
}): Promise<SuspicionReportPage> {
  const params = new URLSearchParams({
    state: query.state,
    page: String(query.page),
    pageSize: String(query.pageSize),
  });
  return apiGet<SuspicionReportPage>(`/suspicion-reports?${params}`);
}

export function openSuspicionReport(
  id: string,
): Promise<SuspicionReportDetail> {
  return apiGet<SuspicionReportDetail>(
    `/suspicion-reports/${encodeURIComponent(id)}`,
  );
}

export function decideSuspicionReport(
  id: string,
  input: { decision: SuspicionDecision; reason?: string },
): Promise<SuspicionReportDetail> {
  return apiPost<SuspicionReportDetail>(
    `/suspicion-reports/${encodeURIComponent(id)}/decision`,
    input,
  );
}

export function recordUnitNotice(
  id: string,
  input: { notifiedAt: string; notifiedBy: string },
  file: File | null,
): Promise<SuspicionReportDetail> {
  return apiPostFormData<SuspicionReportDetail>(
    `/suspicion-reports/${encodeURIComponent(id)}/unit-notice`,
    formOf(input, file),
  );
}

export function downloadUnitForm(reportId: string): Promise<Blob> {
  return apiFetchBlob(
    `/suspicion-reports/${encodeURIComponent(reportId)}/unit-form`,
  );
}

// ── item 9 — the instructions' own figures, read-only ────────────────────────────────────────

/** One figure the AML instructions state. `note` is the article's own sentence, in Arabic. */
export interface AmlInstructionFigure {
  code: string;
  nameAr: string;
  kind: string;
  value: string | null;
  article: string | null;
  instrument: string | null;
  effectiveFrom: string;
  note: string | null;
}

export function getAmlInstructionFigures(): Promise<AmlInstructionFigure[]> {
  return apiGet<AmlInstructionFigure[]>('/aml-program/instruction-figures');
}
