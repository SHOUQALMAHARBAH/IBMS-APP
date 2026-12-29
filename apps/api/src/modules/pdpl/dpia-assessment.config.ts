import type {
  CombinedDutyAct,
  DpiaAssessment,
  DpiaMeasure,
  DpiaRisk,
  DpiaSignature,
  DpiaSignatureRow,
  Prisma,
} from '@ibms/db';
import {
  combinedDutyActView,
  type CombinedDutyActView,
} from '../../common/duty-segregation.view';
import { DPIA_SIGNATURE_ROWS } from './dpia-official-form.config';

/**
 * MODULE 11 item 9 — the full assessment, one row per filled form.
 *
 * Its life is two dates, not a status: written until `completedAt`, then signed row by row. The
 * database refuses any change to a closed one, and a signature is never changed or taken back.
 */

/** The boxes of the form that hold one text each. `controllerName` and `subject` are never empty. */
export const DPIA_TEXT_FIELDS = [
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
export type DpiaTextField = (typeof DPIA_TEXT_FIELDS)[number];

/** What must be filled before the form is closed for signature. */
export type DpiaMissing = DpiaTextField | 'risks' | 'measures';

export const DPIA_STAGES = ['WRITING', 'SIGNING', 'SIGNED'] as const;
export type DpiaStage = (typeof DPIA_STAGES)[number];

/** The act a person who signs a second row is declared by. Not a maker/checker pair: six rows. */
export const DPIA_SECOND_ROW_ACT = 'DpiaSignature_one_person_one_row';

export type DpiaAssessmentRow = DpiaAssessment & {
  risks: DpiaRisk[];
  measures: DpiaMeasure[];
  signatures: (DpiaSignature & { combinedDutyAct: CombinedDutyAct | null })[];
};

export function dpiaMissing(
  row: Pick<DpiaAssessmentRow, DpiaTextField | 'risks' | 'measures'>,
): DpiaMissing[] {
  return [
    ...DPIA_TEXT_FIELDS.filter((f) => (row[f] ?? '').trim() === ''),
    ...(row.risks.length === 0 ? (['risks'] as const) : []),
    ...(row.measures.length === 0 ? (['measures'] as const) : []),
  ];
}

export function dpiaStage(row: {
  completedAt: Date | null;
  signatures: readonly { row: DpiaSignatureRow }[];
}): DpiaStage {
  if (row.completedAt === null) return 'WRITING';
  return row.signatures.length < DPIA_SIGNATURE_ROWS.length
    ? 'SIGNING'
    : 'SIGNED';
}

export interface DpiaSignatureView {
  row: DpiaSignatureRow;
  signedByUserId: string;
  nameShown: string;
  jobShown: string;
  notes: string | null;
  summary: string | null;
  signedAt: string;
  /** Present on a second row of the same person, in an office that declared combined duties. */
  combinedDutyAct: CombinedDutyActView | null;
  /**
   * OWNER DECISION 242/5 — the officer signed this row on PAPER: who uploaded the paper and when.
   * On such a row `nameShown` is the officer's own name and `signedByUserId` the uploader, whose
   * upload is not his signature. The paper is opened from `GET …/:id/officer-paper`.
   */
  onPaper: { uploadedByName: string | null; uploadedAt: string } | null;
}

/** Rows a person signed in his own name. A paper he uploaded for the officer is not one of them. */
export function signedInOwnName<T extends { paperDocumentId: string | null }>(
  signatures: readonly T[],
): T[] {
  return signatures.filter((s) => s.paperDocumentId === null);
}

/** Another assessment, as this one names it: which one, and the day it was begun. */
export interface DpiaLinkView {
  id: string;
  subject: string;
  createdAt: string;
}
export function dpiaLinkView(row: {
  id: string;
  subject: string;
  createdAt: Date;
}): DpiaLinkView {
  return {
    id: row.id,
    subject: row.subject,
    createdAt: row.createdAt.toISOString(),
  };
}

/** What an assessment is tied to, read beside it: never part of what was signed. */
export interface DpiaLinks {
  /** OWNER DECISION 242/6 — the closed assessment this one began as, and those begun from it. */
  copiedFrom: DpiaLinkView | null;
  copies: DpiaLinkView[];
  /** The short screening it was opened from: its id and its day. ⛔ Not its text, which is another code's. */
  screening: { id: string; createdAt: string } | null;
}

export function dpiaListItem(
  row: Pick<
    DpiaAssessment,
    'id' | 'subject' | 'createdByUserId' | 'createdAt' | 'completedAt'
  > & { signatures: { row: DpiaSignatureRow }[] },
  names: ReadonlyMap<string, string>,
) {
  return {
    id: row.id,
    subject: row.subject,
    stage: dpiaStage(row),
    signedRows: row.signatures.length,
    createdByName: names.get(row.createdByUserId) ?? null,
    createdAt: row.createdAt.toISOString(),
    completedAt: row.completedAt?.toISOString() ?? null,
  };
}
export type DpiaListItem = ReturnType<typeof dpiaListItem>;

export function dpiaAssessmentView(
  row: DpiaAssessmentRow,
  names: ReadonlyMap<string, string>,
  links: DpiaLinks = { copiedFrom: null, copies: [], screening: null },
) {
  return {
    ...dpiaListItem(row, names),
    ...links,
    controllerName: row.controllerName,
    ...(Object.fromEntries(DPIA_TEXT_FIELDS.map((f) => [f, row[f]])) as Record<
      DpiaTextField,
      string | null
    >),
    risks: row.risks.map((r) => ({
      description: r.description,
      likelihood: r.likelihood,
      severity: r.severity,
      result: r.result,
    })),
    measures: row.measures.map((m) => ({
      riskNature: m.riskNature,
      measures: m.measures,
      effect: m.effect,
      residualRisk: m.residualRisk,
      approved: m.approved,
    })),
    missing: dpiaMissing(row),
    signatures: row.signatures.map((s): DpiaSignatureView => ({
      row: s.row,
      signedByUserId: s.signedByUserId,
      nameShown: s.nameShown,
      jobShown: s.jobShown,
      notes: s.notes,
      summary: s.summary,
      signedAt: s.signedAt.toISOString(),
      combinedDutyAct: combinedDutyActView(s.combinedDutyAct),
      onPaper:
        s.paperDocumentId === null
          ? null
          : {
              uploadedByName: names.get(s.signedByUserId) ?? null,
              uploadedAt: s.signedAt.toISOString(),
            },
    })),
    updatedAt: row.updatedAt.toISOString(),
  };
}
export type DpiaAssessmentView = ReturnType<typeof dpiaAssessmentView>;

/** The audit row's value: the audit service keeps the ids and moves the texts out of the trail. */
export function dpiaAuditSnapshot(
  row: DpiaAssessmentRow,
): Prisma.InputJsonObject {
  return {
    controllerName: row.controllerName,
    subject: row.subject,
    ...Object.fromEntries(DPIA_TEXT_FIELDS.map((f) => [f, row[f]])),
    risks: row.risks.map(({ description, likelihood, severity, result }) => ({
      description,
      likelihood,
      severity,
      result,
    })),
    measures: row.measures.map(
      ({ riskNature, measures, effect, residualRisk, approved }) => ({
        riskNature,
        measures,
        effect,
        residualRisk,
        approved,
      }),
    ),
    completedAt: row.completedAt?.toISOString() ?? null,
  };
}
