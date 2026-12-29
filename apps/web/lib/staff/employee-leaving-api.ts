import { apiGet, apiPost } from '../auth/api-client';

// MODULE 16 item 15 — what is open in an employee's name, and passing it on.

export const LEAVING_WORK_KINDS = [
  'customers',
  'leads',
  'prospects',
  'quoteRequests',
  'claims',
  'complaints',
  'serviceRequests',
] as const;
export type LeavingWorkKind = (typeof LEAVING_WORK_KINDS)[number];

/** Owner decision 239 — each of these goes to a colleague who holds its own permission. */
export const LEAVING_CODED_KINDS = [
  'screeningCases',
  'dataSubjectRequests',
  'calendarItems',
  'accessReviews',
] as const;
export type LeavingCodedKind = (typeof LEAVING_CODED_KINDS)[number];

export interface LeavingCodedWork {
  kind: LeavingCodedKind;
  /** A count, and no name: whoever hands work over need not be allowed to read a sanctions case. */
  count: number;
  /** How many somebody may take today. */
  movable: number;
  recipients: { id: string; fullName: string }[];
  staysBecause: 'NOBODY_HOLDS_IT' | 'ONLY_THE_PERSON_REVIEWED' | null;
}

export interface LeavingWorkItem {
  id: string;
  /** The record's own name or number; null where it has none. */
  label: string | null;
  /** Whose record it is, where the record itself is not a person's. */
  customerName: string | null;
  /** His file is blocked: his name is not sent. */
  blocked: boolean;
}

export interface LeavingHandOver {
  id: string;
  toName: string;
  reason: string;
  moved: Partial<Record<LeavingWorkKind | LeavingCodedKind, number>>;
  at: string;
}

export interface EmployeeLeaving {
  employeeId: string;
  fullName: string;
  account: { id: string; isActive: boolean } | null;
  work: Record<LeavingWorkKind, LeavingWorkItem[]> | null;
  codedWork: LeavingCodedWork[];
  total: number;
  /** Of the total, how many can be handed over today. */
  movable: number;
  recipients: { id: string; fullName: string }[];
  history: LeavingHandOver[];
}

export interface HandOverInput {
  /** Absent when nothing of the seven ordinary kinds is open. */
  toUserId?: string;
  recipients?: Partial<Record<LeavingCodedKind, string>>;
  reason: string;
  closeAccount: boolean;
}

export const getEmployeeLeaving = (employeeId: string) =>
  apiGet<EmployeeLeaving>(
    `/employees/${encodeURIComponent(employeeId)}/leaving`,
  );

export const handOverEmployeeWork = (
  employeeId: string,
  input: HandOverInput,
) =>
  apiPost<EmployeeLeaving>(
    `/employees/${encodeURIComponent(employeeId)}/leaving/hand-over`,
    input,
  );
