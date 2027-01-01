// M08 — Third Parties & Data Sharing (backlog Part D §5.1, Process #52).
// data-sharing.request (maker) gates create; data-sharing.approve (DPO,
// checker) gates approve/decline.

import { apiGet, apiPatch, apiPost } from '../auth/api-client';
import type { CombinedDutyActOnRecord } from '../../components/ui/CombinedDutyOnRecord';
import type {
  FormAnswer,
  FormTemplate,
} from '../operation-form/operation-form';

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

/** `SECURE_DATA_SHARING_CHANNELS` of the api; a test compares the two. */
export const SECURE_CHANNELS: readonly DataSharingChannel[] = [
  'SECURE_SFTP',
  'ENCRYPTED_EMAIL',
  'VENDOR_SECURE_PORTAL',
  'CBJ_REGULATORY_PORTAL',
  'IN_PERSON_ENCRYPTED_MEDIA',
];

export const needsSecureChannel = (grade: DataClassification | ''): boolean =>
  grade === 'CONFIDENTIAL' || grade === 'HIGHLY_CONFIDENTIAL';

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
  noSecureChannelReason: string | null;
  regulatorVerifiedHow: string | null;
  serialYear: number | null;
  serialNumber: number | null;
  recipient: string | null;
  note: string | null;
  waitsForInformation: boolean;
  requestedByMe: boolean;
  requestedByName: string | null;
  /** The name the api resolves (decision 48); null where the account is gone. */
  decidedByName: string | null;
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

export interface DataSharingApprovalFile extends DataSharingApproval {
  answers: FormAnswer[];
}

export interface DataSharingChannels {
  approved: number;
  secure: number;
  topGradeByPlainMail: number;
}

export interface DataSharingRequest {
  vendorId?: string;
  classification: DataClassification;
  channel?: DataSharingChannel;
  noSecureChannelReason?: string;
  isRegulatoryChannel: boolean;
  regulatorVerifiedHow?: string;
  answers: { key: string; value: string }[];
}

export const getDataSharingForm = (): Promise<FormTemplate> =>
  apiGet(`/data-sharing-approvals/form`);
export const getDataSharingChannels = (): Promise<DataSharingChannels> =>
  apiGet(`/data-sharing-approvals/channels`);
export const getDataSharingApproval = (
  id: string,
): Promise<DataSharingApprovalFile> => apiGet(`/data-sharing-approvals/${id}`);

/** A new request, or the one the officer asked more about. */
export const sendDataSharingRequest = (
  id: string | null,
  body: DataSharingRequest,
): Promise<DataSharingApprovalFile> =>
  id === null
    ? apiPost('/data-sharing-approvals', body)
    : apiPatch(`/data-sharing-approvals/${id}`, body);

export const approveDataSharingApproval = (
  id: string,
  body: {
    channel?: DataSharingChannel;
    note?: string;
    /** Only when one person made the request and decides it, where the office declared that. */
    combinedDutyReason?: string;
  },
): Promise<DataSharingApprovalFile> =>
  apiPost(`/data-sharing-approvals/${id}/approve`, body);

export const declineDataSharingApproval = (
  id: string,
  note: string,
): Promise<DataSharingApprovalFile> =>
  apiPost(`/data-sharing-approvals/${id}/decline`, { note });

export const askAboutDataSharing = (
  id: string,
  note: string,
): Promise<DataSharingApprovalFile> =>
  apiPost(`/data-sharing-approvals/${id}/ask`, { note });
