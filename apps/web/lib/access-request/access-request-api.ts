import { apiGet, apiPost } from '../auth/api-client';

export interface PageEnvelope<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface TemporaryPermission {
  id: string;
  code: string;
  personName: string | null;
  startsAt: string;
  untilDay: string;
  reason: string;
  givenBy: string | null;
  endedAt: string | null;
  endedBy: string | null;
  onRequest: boolean;
}
export interface TemporaryPermissionsView {
  running: TemporaryPermission[];
  ended: PageEnvelope<TemporaryPermission>;
}
export interface TemporaryChoices {
  /** `null` while the office has no duration for the longest one. */
  lastDay: string | null;
  people: {
    id: string;
    name: string;
    position: string | null;
    department: string | null;
  }[];
}

export const REQUEST_STATES = ['WAITING', 'GRANTED', 'REFUSED'] as const;
export type RequestState = (typeof REQUEST_STATES)[number];
export interface RoleName {
  name: string;
  nameAr: string | null;
  nameEn: string | null;
}
export interface AccessRequest {
  id: string;
  employeeId: string;
  employeeName: string;
  position: string | null;
  department: string | null;
  hasAccount: boolean;
  roles: RoleName[];
  permissionCodes: string[];
  untilDay: string | null;
  reason: string;
  state: RequestState;
  askedBy: string | null;
  askedAt: string;
  decidedBy: string | null;
  decidedAt: string | null;
  decisionReason: string | null;
  mayAnswer: boolean;
}
export interface AccessRequestsView extends PageEnvelope<AccessRequest> {
  counts: Record<RequestState, number>;
}
export interface RequestChoices {
  /** The asker's own department; `null` when his record names none. */
  department: string | null;
  employees: {
    id: string;
    name: string;
    position: string | null;
    hasAccount: boolean;
  }[];
  roles: (RoleName & { id: string })[];
  codes: string[];
  lastDay: string | null;
}
export interface StaffChange {
  employeeId: string;
  name: string;
  position: string | null;
  department: string | null;
  fromDepartment: string | null;
  moved: boolean;
  at: string;
  by: string | null;
  hasAccount: boolean;
}

const at = encodeURIComponent;

export const getTemporaryPermissions = (
  page: number,
): Promise<TemporaryPermissionsView> =>
  apiGet(`/temporary-permissions?page=${page}`);
export const getTemporaryChoices = (): Promise<TemporaryChoices> =>
  apiGet('/temporary-permissions/choices');
/** The office's permissions this person does not hold now. */
export const getTemporaryCodes = (
  userId: string,
): Promise<{ codes: string[] }> =>
  apiGet(`/temporary-permissions/choices/${at(userId)}`);
export const giveTemporaryPermissions = (input: {
  userId: string;
  permissionCodes: string[];
  untilDay: string;
  reason: string;
}): Promise<unknown> => apiPost('/temporary-permissions', input);
export const endTemporaryPermission = (id: string): Promise<unknown> =>
  apiPost(`/temporary-permissions/${at(id)}/end`, {});

export const getAccessRequests = (
  state: RequestState,
  page: number,
): Promise<AccessRequestsView> =>
  apiGet(`/access-requests?state=${state}&page=${page}`);
export const getRequestChoices = (): Promise<RequestChoices> =>
  apiGet('/access-requests/choices');
export const askForAccess = (input: {
  employeeId: string;
  roleIds?: string[];
  permissionCodes?: string[];
  untilDay?: string;
  reason: string;
}): Promise<unknown> => apiPost('/access-requests', input);
export const grantAccessRequest = (
  id: string,
  decisionReason?: string,
): Promise<unknown> =>
  apiPost(
    `/access-requests/${at(id)}/grant`,
    decisionReason ? { decisionReason } : {},
  );
export const refuseAccessRequest = (
  id: string,
  decisionReason: string,
): Promise<unknown> =>
  apiPost(`/access-requests/${at(id)}/refuse`, { decisionReason });

export const getStaffChanges = (): Promise<StaffChange[]> =>
  apiGet('/access-requests/staff-changes');
export const lookedAtStaffAccess = (employeeId: string): Promise<unknown> =>
  apiPost(`/access-requests/staff-changes/${at(employeeId)}/looked-at`, {});
