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

export const LEAVING_ELSEWHERE_KINDS = [
  'screeningCases',
  'dataSubjectRequests',
  'calendarItems',
  'accessReviews',
] as const;
export type LeavingElsewhereKind = (typeof LEAVING_ELSEWHERE_KINDS)[number];

export interface LeavingWorkItem {
  id: string;
  /** The record's own name or number; null where it has none. */
  label: string | null;
  /** Whose record it is, where the record itself is not a person's. */
  customerName: string | null;
}

export interface LeavingHandOver {
  id: string;
  toName: string;
  reason: string;
  moved: Partial<Record<LeavingWorkKind, number>>;
  at: string;
}

export interface EmployeeLeaving {
  employeeId: string;
  fullName: string;
  account: { id: string; isActive: boolean } | null;
  work: Record<LeavingWorkKind, LeavingWorkItem[]> | null;
  /** Also in his name, and passed on from its own screen. */
  elsewhere: Record<LeavingElsewhereKind, number> | null;
  total: number;
  recipients: { id: string; fullName: string }[];
  history: LeavingHandOver[];
}

export interface HandOverInput {
  toUserId: string;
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
