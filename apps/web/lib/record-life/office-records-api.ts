import { apiGet, apiPost } from '../auth/api-client';
import type { CombinedDutyActOnRecord } from '../../components/ui/CombinedDutyOnRecord';
import type { ExtendRetentionInput } from '../pdpl/retention-disposal-api';

// MODULE 11 items 1 and 8 — the nine records of art. 17/أ, the contracts kept longer and why, the
// documents nothing names, and the requests to delete a backup.

export type NineRecordPart =
  | 'AGREEMENT'
  | 'CUSTOMER'
  | 'MANDATE'
  | 'CONTACT_NOTE'
  | 'MESSAGE'
  | 'APPLICATION'
  | 'RECEIVED_DOCUMENT'
  | 'POLICY'
  | 'ENDORSEMENT'
  | 'CERTIFICATE'
  | 'INVOICE'
  | 'RECEIPT'
  | 'REMITTANCE'
  | 'COMMISSION'
  | 'REFUND'
  | 'COMPLAINT';

export type NineRecordGap =
  | 'AGREEMENT_HAS_NO_LINE'
  | 'LETTERS_OUTSIDE_THE_SYSTEM'
  | 'NO_SERIAL_NUMBERS'
  | 'BANK_STATEMENTS_NOT_KEPT';

export type RecordType = 'LIFE' | 'GENERAL' | 'UNSORTED';

export interface NineRecord {
  clause: number;
  gaps: NineRecordGap[];
  parts: {
    part: NineRecordPart;
    total: number;
    life: number;
    general: number;
    unsorted: number;
  }[];
  periods: { category: string; months: number | null; confirmed: boolean }[];
}

export interface NineRecordRow {
  id: string;
  reference: string | null;
  recordedOn: string | null;
  customerName: string | null;
  customerNumber: number | null;
  customerErased: boolean;
  customerBlocked: boolean;
  insurerNameAr: string | null;
  insurerNameEn: string | null;
  life: boolean;
  general: boolean;
}

export interface NineRecordRowPage {
  items: NineRecordRow[];
  total: number;
  page: number;
  pageSize: number;
}

export type AmlRecordKind =
  'DUE_DILIGENCE' | 'OPERATIONS' | 'UNIT_REPORTS' | 'TRAINING';

export interface AmlRecord {
  kind: AmlRecordKind;
  category: string;
  leastMonths: number;
  /** What the office confirmed when it is longer; the five years otherwise. */
  months: number;
  confirmed: boolean;
  /** Null for the reports to the Unit: their number is the notification officer's alone. */
  counts: { noClock: number; keeping: number; past: number } | null;
}

export interface KeptContract {
  cause: 'EXTENSION' | 'COURT_HOLD';
  causeId: string;
  policyId: string | null;
  policyNumber: string | null;
  customerNumber: number;
  customerName: string | null;
  customerErased: boolean;
  policyEndedOn: string | null;
  basis: ExtendRetentionInput['basis'] | null;
  reason: string;
  keptUntil: string | null;
  byName: string | null;
}

export interface OwnerlessDocument {
  id: string;
  fileName: string;
  category: string;
  uploadedByName: string | null;
  createdAt: string;
  /**
   * For a paper uploaded in a form and not saved with it (decision 241/5), the one kind here that
   * the system deletes: the days it has, or that a saved form names it. `null` for every other row.
   */
  unsavedPaper: { keptByDraft: boolean; daysLeft: number | null } | null;
}

export interface BackupDeletionRequest {
  id: string;
  backupReference: string;
  backupTakenOn: string;
  reason: string;
  requestedByUserId: string;
  requestedByName: string | null;
  requestedAt: string;
  decision: 'APPROVED' | 'REFUSED' | null;
  decisionReason: string | null;
  decidedByName: string | null;
  decidedAt: string | null;
  combinedDutyAct: CombinedDutyActOnRecord | null;
}

export function getNineRecords(): Promise<NineRecord[]> {
  return apiGet('/office-records/nine');
}

export function listNineRecordRows(query: {
  part: NineRecordPart;
  type: RecordType | null;
  page: number;
  pageSize: number;
}): Promise<NineRecordRowPage> {
  const params = new URLSearchParams({
    part: query.part,
    page: String(query.page),
    pageSize: String(query.pageSize),
    ...(query.type ? { type: query.type } : {}),
  });
  return apiGet(`/office-records/nine/rows?${params.toString()}`);
}

export function getAmlRecords(): Promise<AmlRecord[]> {
  return apiGet('/office-records/aml');
}

export function listContractsKeptLonger(): Promise<KeptContract[]> {
  return apiGet('/office-records/kept-longer');
}

export function listDocumentsWithoutAnOwner(): Promise<OwnerlessDocument[]> {
  return apiGet('/office-records/documents-without-an-owner');
}

export function listBackupDeletions(): Promise<BackupDeletionRequest[]> {
  return apiGet('/backup-deletions');
}

export function requestBackupDeletion(input: {
  backupReference: string;
  backupTakenOn: string;
  reason: string;
}): Promise<{ id: string }> {
  return apiPost('/backup-deletions', input);
}

export function decideBackupDeletion(
  id: string,
  input: {
    decision: 'APPROVED' | 'REFUSED';
    reason?: string;
    combinedDutyReason?: string;
  },
): Promise<{ id: string }> {
  return apiPost(`/backup-deletions/${id}/decision`, input);
}
