import { apiFetchBlob, apiGet, apiPatch, apiPost } from '../auth/api-client';

/** MODULE 11 item 13 — a copy of the office's own data, taken by whoever holds the one code. */
export type OfficeCopyFormat = 'EXCEL' | 'CSV';
export type OfficeCopyArea =
  | 'OFFICE'
  | 'STAFF'
  | 'LICENCES'
  | 'CUSTOMERS'
  | 'LEADS'
  | 'KYC'
  | 'NEEDS'
  | 'INSURERS'
  | 'QUOTES'
  | 'POLICIES'
  | 'CLAIMS'
  | 'MONEY'
  | 'COMPLAINTS'
  | 'MANDATES'
  | 'PRIVACY'
  | 'RETENTION'
  | 'COMPLIANCE'
  | 'HISTORY';
export type OfficeCopyLeftOut =
  'SIGN_IN' | 'SUSPICION' | 'COMPANY_SIDE' | 'COPIES';

export interface OfficeCopyPart {
  id: string;
  position: number;
  kind: 'CONTENTS' | 'DATA' | 'FILES' | 'FILE';
  fileName: string;
  byteSize: number;
}

export interface OfficeCopy {
  id: string;
  state: 'RUNNING' | 'FINISHED' | 'FAILED';
  format: OfficeCopyFormat;
  reason: string;
  requestedByName: string | null;
  requestedAt: string;
  /** The last day it is handed over. */
  availableUntil: string;
  available: boolean;
  /** A customer's identity was erased after it was taken, so nothing of it is left. */
  emptiedByErasure: boolean;
  /**
   * OWNER DECISION 242/3 — the day the sealed file was deleted because the copy's period ended. The
   * line stays; nothing of it is downloaded. Null while the file stands.
   */
  fileDeletedOn: string | null;
  contents: {
    areas: { area: OfficeCopyArea; records: number }[];
    files: { listed: number; handedOver: number };
  } | null;
  parts: OfficeCopyPart[];
}

export interface OfficeCopySettings {
  format: OfficeCopyFormat;
  availableDays: number;
}

export interface OfficeCopies {
  settings: OfficeCopySettings;
  holds: OfficeCopyArea[];
  leftOut: OfficeCopyLeftOut[];
  exports: OfficeCopy[];
}

export function listOfficeCopies(): Promise<OfficeCopies> {
  return apiGet('/office-data-exports');
}

export function requestOfficeCopy(reason: string): Promise<{ id: string }> {
  return apiPost('/office-data-exports', { reason });
}

export function saveOfficeCopySettings(
  settings: OfficeCopySettings,
): Promise<OfficeCopies> {
  return apiPatch('/office-data-exports/settings', settings);
}

export function downloadOfficeCopyPart(
  copyId: string,
  partId: string,
): Promise<Blob> {
  return apiFetchBlob(
    `/office-data-exports/${encodeURIComponent(copyId)}/parts/${encodeURIComponent(partId)}`,
  );
}
