// MODULE 11 item 9 — the full impact assessment on the directorate's own form.
//
// The form's words come from the api (`officialForm`), which holds them once for this screen and for
// the printed sheet. ⛔ None of them is written in this app. The shapes below are held to the api's by
// `dpia-assessment-api.test.ts`.

import { apiFetchBlob, apiGet, apiPatch, apiPost } from '../auth/api-client';
import type { CombinedDutyActOnRecord } from '../../components/ui/CombinedDutyOnRecord';

export const DPIA_STAGES = ['WRITING', 'SIGNING', 'SIGNED'] as const;
export type DpiaStage = (typeof DPIA_STAGES)[number];

export type DpiaLikelihood = 'LOW' | 'POSSIBLE' | 'LIKELY';
export type DpiaSeverity = 'MINOR' | 'MAJOR' | 'SEVERE';
export type DpiaLevel = 'LOW' | 'MEDIUM' | 'HIGH';
export type DpiaMeasureEffect = 'ELIMINATED' | 'REDUCED' | 'ACCEPTED';
export type DpiaSignatureRow =
  | 'MEASURES_APPROVED'
  | 'RESIDUAL_RISKS_APPROVED'
  | 'OFFICER_RECOMMENDATION'
  | 'RECOMMENDATION_ADOPTED'
  | 'RESULTS_REVIEWED'
  | 'KEPT_UNDER_REVIEW';

/** The three rows under which the form prints «ملاحظات:». The api refuses a note beside another. */
export const DPIA_ROWS_WITH_NOTES: readonly DpiaSignatureRow[] = [
  'OFFICER_RECOMMENDATION',
  'RECOMMENDATION_ADOPTED',
  'RESULTS_REVIEWED',
];

/** The boxes of the form that hold one text each. */
export const DPIA_BOXES = [
  'controllerName',
  'subject',
  'controllerPhones',
  'controllerEmail',
  'officerName',
  'officerPhones',
  'officerEmail',
  'need',
  'processingNature',
  'processingScope',
  'processingContext',
  'processingPurposes',
  'consultation',
  'complianceProcedures',
] as const;
export type DpiaBox = (typeof DPIA_BOXES)[number];

export interface DpiaRisk {
  description: string;
  likelihood: DpiaLikelihood;
  severity: DpiaSeverity;
  result: DpiaLevel;
}
export interface DpiaMeasure {
  riskNature: string;
  measures: string;
  effect: DpiaMeasureEffect;
  residualRisk: DpiaLevel;
  approved: boolean;
}
export interface DpiaSignature {
  row: DpiaSignatureRow;
  signedByUserId: string;
  nameShown: string;
  jobShown: string;
  notes: string | null;
  summary: string | null;
  signedAt: string;
  combinedDutyAct: CombinedDutyActOnRecord | null;
  /**
   * Owner decision 242/5 — the officer signed this row on PAPER: who uploaded it and when. Then
   * `nameShown` is the officer and `signedByUserId` the uploader, whose upload is not his signature.
   */
  onPaper: { uploadedByName: string | null; uploadedAt: string } | null;
}

/** Another assessment as this one names it: which, and the day it was begun. */
export interface DpiaLink {
  id: string;
  subject: string;
  createdAt: string;
}

/** Owner decision 242/5 — the officer the office records, as this reader meets him. */
export interface DpiaOfficer {
  placement: 'INSIDE' | 'OUTSIDE';
  fullName: string;
  hasAccount: boolean;
  /** This reader is the officer: the row is his to sign. */
  isReader: boolean;
}

export interface DpiaListItem {
  id: string;
  subject: string;
  stage: DpiaStage;
  signedRows: number;
  createdByName: string | null;
  createdAt: string;
  completedAt: string | null;
}

export type DpiaMissing =
  Exclude<DpiaBox, 'controllerName' | 'subject'> | 'risks' | 'measures';

export interface DpiaAssessment
  extends DpiaListItem, Record<Exclude<DpiaBox, 'subject'>, string | null> {
  risks: DpiaRisk[];
  measures: DpiaMeasure[];
  missing: DpiaMissing[];
  signatures: DpiaSignature[];
  updatedAt: string;
  /** Owner decision 242/6 — the closed assessment this one began as, and those begun from it. */
  copiedFrom: DpiaLink | null;
  copies: DpiaLink[];
  /** The short screening it was opened from: its id and its day, never its text. */
  screening: { id: string; createdAt: string } | null;
}

interface Choice<K extends string> {
  label: string;
  values: Record<K, string>;
}
interface Guided {
  label: string;
  guidance: string;
}

/** The form's own words, in the order it prints them. */
export interface DpiaOfficialForm {
  issuer: string;
  documentName: string;
  title: string;
  intro: readonly string[];
  controller: Record<
    | 'heading'
    | 'controllerName'
    | 'subject'
    | 'controllerPhones'
    | 'controllerEmail',
    string
  >;
  officer: Record<
    'heading' | 'officerName' | 'officerPhones' | 'officerEmail',
    string
  >;
  need: { heading: string; guidance: string };
  processing: { heading: string } & Record<
    | 'processingNature'
    | 'processingScope'
    | 'processingContext'
    | 'processingPurposes',
    Guided
  >;
  consultation: { heading: string } & Guided;
  compliance: { heading: string; guidance: string };
  risks: {
    heading: string;
    guidance: string;
    description: string;
    likelihood: Choice<DpiaLikelihood>;
    severity: Choice<DpiaSeverity>;
    result: Choice<DpiaLevel>;
  };
  measures: {
    heading: string;
    guidance: string;
    riskNature: string;
    measures: string;
    effect: Choice<DpiaMeasureEffect>;
    residualRisk: Choice<DpiaLevel>;
    approved: Choice<'YES' | 'NO'>;
  };
  documentation: {
    heading: string;
    columns: Record<'item' | 'name' | 'job' | 'date', string>;
    notes: string;
    summary: string;
    rows: Record<DpiaSignatureRow, string>;
  };
  signatureRows: readonly DpiaSignatureRow[];
}

export interface DpiaAssessmentPage {
  items: DpiaListItem[];
  total: number;
  page: number;
  pageSize: number;
  stageCounts: Record<DpiaStage, number>;
}

export function listDpiaAssessments(query: {
  stage?: DpiaStage;
  search?: string;
  page: number;
}): Promise<DpiaAssessmentPage> {
  const params = new URLSearchParams({ page: String(query.page) });
  if (query.stage) params.set('stage', query.stage);
  if (query.search) params.set('search', query.search);
  return apiGet(`/dpia-assessments?${params.toString()}`);
}

export function getDpiaOfficialForm(): Promise<DpiaOfficialForm> {
  return apiGet('/dpia-assessments/official-form');
}

export function getDpiaAssessment(id: string): Promise<{
  assessment: DpiaAssessment;
  /** What this reader's own signature would say. The job is offered, never decided for him. */
  signer: { nameShown: string | null; jobShown: string | null };
  /** Null: the office has recorded no officer. */
  officer: DpiaOfficer | null;
}> {
  return apiGet(`/dpia-assessments/${encodeURIComponent(id)}`);
}

/** `screeningId`: the short screening it is opened from, so that each names the other. */
export function createDpiaAssessment(
  subject: string,
  screeningId?: string,
): Promise<DpiaAssessment> {
  return apiPost('/dpia-assessments', {
    subject,
    ...(screeningId ? { screeningId } : {}),
  });
}

/** Owner decision 242/6 — «تقييم جديد من هذا»: a new draft with a closed one's content, unsigned. */
export function copyDpiaAssessment(id: string): Promise<DpiaAssessment> {
  return apiPost(`/dpia-assessments/${encodeURIComponent(id)}/copy`);
}

/** Owner decision 242/5 — the paper an officer from outside the office signed his row on. */
export function signDpiaOfficerRowOnPaper(
  id: string,
  body: { paperId: string; jobShown: string; summary: string; notes?: string },
): Promise<DpiaAssessment> {
  return apiPost(
    `/dpia-assessments/${encodeURIComponent(id)}/officer-paper`,
    body,
  );
}

export function downloadDpiaOfficerPaper(id: string): Promise<Blob> {
  return apiFetchBlob(
    `/dpia-assessments/${encodeURIComponent(id)}/officer-paper`,
  );
}

export type DpiaSection = Partial<Record<DpiaBox, string>> & {
  risks?: DpiaRisk[];
  measures?: DpiaMeasure[];
};

/** `openedAt` is the record as this reader last read it: of two saves, only one lands. */
export function saveDpiaSection(
  id: string,
  openedAt: string,
  section: DpiaSection,
): Promise<DpiaAssessment> {
  return apiPatch(`/dpia-assessments/${encodeURIComponent(id)}`, {
    openedAt,
    ...section,
  });
}

export function closeDpiaForSignature(
  id: string,
  openedAt: string,
): Promise<DpiaAssessment> {
  return apiPost(`/dpia-assessments/${encodeURIComponent(id)}/complete`, {
    openedAt,
  });
}

export function signDpiaRow(
  id: string,
  body: {
    row: DpiaSignatureRow;
    jobShown: string;
    notes?: string;
    summary?: string;
    combinedDutyReason?: string;
  },
): Promise<DpiaAssessment> {
  return apiPost(
    `/dpia-assessments/${encodeURIComponent(id)}/signatures`,
    body,
  );
}

export function printDpiaForm(id: string): Promise<Blob> {
  return apiFetchBlob(`/dpia-assessments/${encodeURIComponent(id)}/sheet`);
}
