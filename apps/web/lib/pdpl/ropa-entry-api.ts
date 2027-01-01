// The register of processing activities (Process #52). `ropa.manage` opens all of it.

import type { OwnerDepartment } from '../../components/pdpl/OwnerDepartment';
import { apiGet, apiPatch, apiPost } from '../auth/api-client';

/** PRIV-STD-01, 6.1: its three grounds, and the two together that its own example names. */
export const LEGAL_BASES = [
  'CONTRACT',
  'CONSENT',
  'LEGAL_OBLIGATION',
  'CONTRACT_AND_LEGAL_OBLIGATION',
] as const;
export type LegalBasis = (typeof LEGAL_BASES)[number];

export interface RopaEntry {
  id: string;
  /** Its place in the register. */
  serial: number;
  processingActivity: string;
  ownerDepartment: OwnerDepartment | null;
  categoriesOfData: string[];
  subjectCategories: string[];
  purpose: string;
  /** Null, like the two after it, on a line written before the register asked for it. */
  legalBasis: LegalBasis | null;
  crossBorderTransfer: boolean | null;
  securityControls: string | null;
  recipients: string[];
  retentionPeriodMonths: number | null;
  lastReviewedOn: string | null;
  lastReviewedByName: string | null;
  reviewDue: boolean;
  updatedAt: string;
  createdAt: string;
}

export interface RopaEntryBody {
  processingActivity: string;
  ownerDepartmentId?: string;
  categoriesOfData: string[];
  subjectCategories: string[];
  purpose: string;
  legalBasis: LegalBasis;
  crossBorderTransfer: boolean;
  securityControls: string;
  recipients: string[];
  /** Null says the period is not known any more; leaving it out changes nothing. */
  retentionPeriodMonths?: number | null;
}

export const listRopaEntries = (): Promise<RopaEntry[]> =>
  apiGet('/ropa-entries');

/** One line as it stands now: a colleague may have changed it since the list was read. */
export const getRopaEntry = (id: string): Promise<RopaEntry> =>
  apiGet(`/ropa-entries/${id}`);

export const createRopaEntry = (body: RopaEntryBody): Promise<RopaEntry> =>
  apiPost('/ropa-entries', body);

export const updateRopaEntry = (
  id: string,
  body: Partial<RopaEntryBody>,
): Promise<RopaEntry> => apiPatch(`/ropa-entries/${id}`, body);

/** Its keeper says today that the line is right as it stands. */
export const reviewRopaEntry = (id: string): Promise<RopaEntry> =>
  apiPost(`/ropa-entries/${id}/review`, {});
