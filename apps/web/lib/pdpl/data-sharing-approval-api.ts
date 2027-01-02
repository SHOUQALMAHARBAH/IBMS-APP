// M08 — Third Parties & Data Sharing (backlog Part D §5.1, Process #52).
// data-sharing.request (maker) gates create; data-sharing.approve (DPO,
// checker) gates approve/decline.

import { apiGet, apiPost } from '../auth/api-client';
import type { CombinedDutyActOnRecord } from '../../components/ui/CombinedDutyOnRecord';

export const DATA_CLASSIFICATIONS = [
  'PUBLIC',
  'INTERNAL',
  'CONFIDENTIAL',
  'HIGHLY_CONFIDENTIAL',
] as const;

export const DATA_SHARING_CHANNELS = [
  'SECURE_SFTP',
  'ENCRYPTED_EMAIL',
  'VENDOR_SECURE_PORTAL',
  'CBJ_REGULATORY_PORTAL',
  'IN_PERSON_ENCRYPTED_MEDIA',
  'UNENCRYPTED_EMAIL',
  'POSTAL_MAIL',
  'OTHER_UNSECURED',
] as const;

export type DataSharingChannel =
  | 'SECURE_SFTP'
  | 'ENCRYPTED_EMAIL'
  | 'VENDOR_SECURE_PORTAL'
  | 'CBJ_REGULATORY_PORTAL'
  | 'IN_PERSON_ENCRYPTED_MEDIA'
  | 'UNENCRYPTED_EMAIL'
  | 'POSTAL_MAIL'
  | 'OTHER_UNSECURED';

export type DataClassification =
  'PUBLIC' | 'INTERNAL' | 'CONFIDENTIAL' | 'HIGHLY_CONFIDENTIAL';

export interface DataSharingApproval {
  id: string;
  vendorId: string | null;
  description: string;
  classification: DataClassification;
  channel: DataSharingChannel;
  isRegulatoryChannel: boolean;
  requestedByUserId: string;
  approvedByUserId: string | null;
  /**
   * Set when ONE person both requested and decided this approval, in an office that declared COMBINED
   * duty segregation and stated why. Null on every ordinary decision.
   *
   * This pair guards personal data LEAVING THE OFFICE to a third party, and the status cell asserts
   * "Approved" — a claim only true of a two-person decision.
   */
  combinedDutyAct: CombinedDutyActOnRecord | null;
  slaDueAt: string;
  /** Owner decision 200/5 — a holiday the office declared moved that day. */
  extendedByOfficeHoliday: boolean;
  decidedAt: string | null;
  createdAt: string;
  isApproved: boolean;
  isDeclined: boolean;
  isPending: boolean;
}

export function listDataSharingApprovals(
  opts: {
    vendorId?: string;
    classification?: string;
    pendingOnly?: boolean;
  } = {},
): Promise<DataSharingApproval[]> {
  const params = new URLSearchParams();
  if (opts.vendorId) params.set('vendorId', opts.vendorId);
  if (opts.classification) params.set('classification', opts.classification);
  if (opts.pendingOnly !== undefined)
    params.set('pendingOnly', String(opts.pendingOnly));
  const qs = params.toString();
  return apiGet(`/data-sharing-approvals${qs ? `?${qs}` : ''}`);
}

export function createDataSharingApproval(body: {
  vendorId?: string;
  description: string;
  classification: string;
  channel: DataSharingChannel;
  isRegulatoryChannel?: boolean;
}): Promise<DataSharingApproval> {
  return apiPost('/data-sharing-approvals', body);
}

export function approveDataSharingApproval(
  id: string,
  /**
   * Part 4 — sent only when the approver IS the maker and the office has declared COMBINED mode. Omitted on
   * every ordinary two-person approval, which sends the same body it always did.
   */
  combinedDutyReason?: string,
): Promise<DataSharingApproval> {
  return apiPost(
    `/data-sharing-approvals/${id}/approve`,
    combinedDutyReason ? { combinedDutyReason } : {},
  );
}

export function declineDataSharingApproval(
  id: string,
): Promise<DataSharingApproval> {
  return apiPost(`/data-sharing-approvals/${id}/decline`, {});
}
