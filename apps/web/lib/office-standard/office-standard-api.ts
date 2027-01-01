import { apiFetchBlob, apiGet, apiPost } from '../auth/api-client';

export interface Approver {
  name: string;
  title: string;
}
export interface IssuedVersion {
  id: string;
  version: number;
  issuedOn: string;
  nextReviewOn: string | null;
  approvers: Approver[];
}
export interface StandardRow {
  key: string;
  title: string;
  kind: 'STANDARD' | 'PROCEDURE';
  inForce: IssuedVersion | null;
  acknowledgedAt: string | null;
  /** Only for whoever follows who read it. */
  readers: { acknowledged: number; of: number } | null;
}
export interface StandardsList {
  mayManage: boolean;
  lastReviewOn: string | null;
  nextReviewOn: string | null;
  items: StandardRow[];
}
export interface Standard {
  key: string;
  title: string;
  kind: StandardRow['kind'];
  /** Where the system works otherwise than the paper says. */
  differs: string[];
  mayManage: boolean;
  inForce: IssuedVersion | null;
  /** The newest first. */
  versions: IssuedVersion[];
  acknowledgedAt: string | null;
  /** The whole paper as one page of its own. */
  page: string;
}
export interface StandardReaders {
  inForce: number | null;
  people: {
    id: string;
    name: string;
    version: number | null;
    acknowledgedAt: string | null;
    upToDate: boolean;
  }[];
}

export interface StandardsIssue {
  papers: { key: string; afterVersion: number }[];
  issuedOn: string;
  approvers: Approver[];
}

/** The paper's own numbering. */
export const versionText = (version: number): string => `${version}.0`;

export const listStandards = (): Promise<StandardsList> =>
  apiGet('/office-standards');
export const getStandard = (key: string): Promise<Standard> =>
  apiGet(`/office-standards/${encodeURIComponent(key)}`);
export const printStandard = (key: string, version: number): Promise<Blob> =>
  apiFetchBlob(
    `/office-standards/${encodeURIComponent(key)}/file?version=${version}`,
  );
export const issueStandards = (
  input: StandardsIssue,
): Promise<{ issued: IssuedVersion[] }> =>
  apiPost('/office-standards/versions', input);
export const acknowledgeStandard = (
  key: string,
  standardId: string,
): Promise<{ acknowledgedAt: string }> =>
  apiPost(`/office-standards/${encodeURIComponent(key)}/acknowledgements`, {
    standardId,
  });
export const getStandardReaders = (key: string): Promise<StandardReaders> =>
  apiGet(`/office-standards/${encodeURIComponent(key)}/acknowledgements`);
