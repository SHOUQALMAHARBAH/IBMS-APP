/*
 * MODULE 3 items 7–12 — the office's existing customers, brought in from one Excel template
 * (owner decisions 208 and 213).
 *
 * ⛔ The file is read and not stored, and that is the api's rule: only a refused row's cells are kept,
 * encrypted, until somebody corrects the row or leaves it out.
 *
 * Every reason and column word arrives as `{ ar, en }` from the api, which owns the template: the
 * same words are printed in the Excel file, so the screen and the file cannot disagree.
 * `packages/db/prisma/legacy-import-shape-parity.spec.ts` holds these shapes against the api's.
 */
import type { CustomerFileKind } from '@ibms/db/customer-entity-kind';
import type { CombinedDutyActOnRecord } from '../../components/ui/CombinedDutyOnRecord';
import type { Paginated } from '../api/paginated';
import {
  apiFetchBlob,
  apiGet,
  apiPost,
  apiPostFormData,
} from '../auth/api-client';
import type { MissingFileField } from './customer-api';

/** One thing in both languages. */
export interface TwoWords {
  ar: string;
  en: string;
}

export const IMPORT_ROW_GROUPS = [
  'REFUSED',
  'INCOMPLETE',
  'NEEDS_EMPLOYEE',
  'REVIEW',
  'POLICIES',
] as const;
export type ImportRowGroup = (typeof IMPORT_ROW_GROUPS)[number];

export interface ImportBatchView {
  id: string;
  fileName: string;
  startedAt: string;
  importedBy: string | null;
  totalDataRows: number;
  imported: number;
  refused: number;
  waiting: number;
  policiesRead: number;
  /** The rows go in after the upload is accepted. STOPPED: it ended before its last row. */
  state: 'RUNNING' | 'FINISHED' | 'STOPPED';
}

export interface ImportBatchReport extends ImportBatchView {
  screened: number;
  corrected: number;
  returned: number;
  dropped: number;
  customersWaiting: number;
  incomplete: number;
  needsEmployee: number;
  review: number;
  policiesWithErrors: number;
  deleted: number;
  deletesFrom: string;
}

export interface ImportRowView {
  id: string;
  sheet: TwoWords | null;
  lineNumber: number;
  rowName: string | null;
  reasons: TwoWords[];
  missing: MissingFileField[];
  missingKind?: CustomerFileKind | null;
  customer: { id: string; legalName: string; mayOpen: boolean } | null;
  withEmployee: string | null;
  settled: boolean;
  resolution: 'CORRECTED' | 'REUPLOADED' | 'DROPPED' | null;
  correctable: boolean;
  deletedAt: string | null;
}

/** One policy of the last sheet, ready or already decided (decision 213/2). */
export interface BroughtInPolicy {
  id: string;
  lineNumber: number;
  policyNumber: string;
  customer: { id: string; legalName: string | null; mayOpen: boolean };
  insurer: TwoWords;
  line: TwoWords;
  startsOn: string;
  endsOn: string;
  premium: string;
  state: 'READY' | 'WAITING' | 'CREATED' | 'LEFT_OUT';
  policyId: string | null;
}

export interface BroughtInPolicies extends Paginated<BroughtInPolicy> {
  ready: number;
  waiting: number;
  created: number;
  leftOut: number;
  readyPremium: string;
  request: {
    id: string;
    policies: number;
    requestedBy: string | null;
    requestedByUserId: string;
    requestedAt: string;
    decision: 'APPROVED' | 'REFUSED' | null;
    decisionReason: string | null;
    decidedBy: string | null;
    /** One person in the two halves, where the office declared it, with his reason. */
    combinedDutyAct?: CombinedDutyActOnRecord | null;
    decidedAt: string | null;
  } | null;
}

export type ImportColumnKind =
  'text' | 'date' | 'list' | 'amount' | 'percent' | 'names';

export interface ImportRowColumn {
  field: string;
  ar: string;
  en: string;
  help: string;
  kind: ImportColumnKind;
  star: boolean;
  options: TwoWords[] | null;
  value: string;
  problems: TwoWords[];
}

export interface ImportRowForm {
  id: string;
  batchId: string;
  sheet: TwoWords;
  lineNumber: number;
  columns: ImportRowColumn[];
  problems: TwoWords[];
  mayBeAnotherPerson: boolean;
}

export type CorrectionAnswer =
  { landed: true; customerId: string } | { landed: false; row: ImportRowForm };

export function downloadImportTemplate(): Promise<Blob> {
  return apiFetchBlob('/imports/customers/template');
}

export function importCustomers(file: File): Promise<{ id: string }> {
  const form = new FormData();
  form.append('file', file);
  return apiPostFormData('/imports/customers', form);
}

export function listImportBatches(
  page: number,
  pageSize: number,
): Promise<Paginated<ImportBatchView>> {
  return apiGet(
    `/imports/customers/batches?page=${String(page)}&pageSize=${String(pageSize)}`,
  );
}

export function getImportBatch(id: string): Promise<ImportBatchReport> {
  return apiGet(`/imports/customers/batches/${encodeURIComponent(id)}`);
}

export function listImportRows(
  id: string,
  group: ImportRowGroup,
  page: number,
  pageSize: number,
): Promise<Paginated<ImportRowView>> {
  return apiGet(
    `/imports/customers/batches/${encodeURIComponent(id)}/rows?group=${group}&page=${String(page)}&pageSize=${String(pageSize)}`,
  );
}

export function downloadRefusedRows(id: string): Promise<Blob> {
  return apiFetchBlob(
    `/imports/customers/batches/${encodeURIComponent(id)}/refused`,
  );
}

export function openImportRow(rowId: string): Promise<ImportRowForm> {
  return apiGet(`/imports/customers/rows/${encodeURIComponent(rowId)}`);
}

export function correctImportRow(
  rowId: string,
  input: { values: Record<string, string>; differentPerson?: boolean },
): Promise<CorrectionAnswer> {
  return apiPost(
    `/imports/customers/rows/${encodeURIComponent(rowId)}/correct`,
    input,
  );
}

export function dropImportRow(rowId: string): Promise<void> {
  return apiPost(`/imports/customers/rows/${encodeURIComponent(rowId)}/drop`);
}

export function listBroughtInPolicies(
  batchId: string,
  page: number,
  pageSize: number,
): Promise<BroughtInPolicies> {
  return apiGet(
    `/imports/customers/batches/${encodeURIComponent(batchId)}/policies?page=${String(page)}&pageSize=${String(pageSize)}`,
  );
}

export function askForBroughtInPolicies(
  batchId: string,
): Promise<BroughtInPolicies> {
  return apiPost(
    `/imports/customers/batches/${encodeURIComponent(batchId)}/policies/request`,
  );
}

export function leaveBroughtInPolicyOut(
  rowId: string,
): Promise<BroughtInPolicies> {
  return apiPost(
    `/imports/customers/policies/${encodeURIComponent(rowId)}/leave-out`,
  );
}

export function answerBroughtInPolicies(
  requestId: string,
  input: {
    decision: 'APPROVED' | 'REFUSED';
    decisionReason?: string;
    combinedDutyReason?: string;
  },
): Promise<BroughtInPolicies> {
  return apiPost(
    `/imports/customers/policy-requests/${encodeURIComponent(requestId)}/answer`,
    input,
  );
}
