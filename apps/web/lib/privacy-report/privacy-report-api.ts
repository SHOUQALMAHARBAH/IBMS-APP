import { apiFetchBlob, apiGet, apiPost } from '../auth/api-client';

export interface ReportFigure {
  key: string;
  paper: string;
  paperTitle: string;
  text: string;
  target: string;
  kind: 'SHARE' | 'COUNT' | 'DAYS' | 'WORKING_DAYS' | 'HOURS';
  how: string | null;
  notCounted: string | null;
  count: number | null;
  total: number | null;
  value: number | null;
  met: boolean | null;
  opens: string | null;
}
export interface PrivacyReportOverview {
  dueOn: string | null;
  late: boolean;
  /** Null on the very day a report was issued: the next one begins tomorrow. */
  current: {
    periodStart: string;
    periodEnd: string;
    figures: ReportFigure[];
  } | null;
  reports: {
    id: string;
    periodStart: string;
    periodEnd: string;
    issuedAt: string;
    issuedByName: string | null;
  }[];
}
export interface PrivacyReport {
  id: string;
  periodStart: string;
  periodEnd: string;
  issuedAt: string;
  issuedByName: string | null;
  note: string | null;
  figures: ReportFigure[];
}

export const getPrivacyReportOverview = (): Promise<PrivacyReportOverview> =>
  apiGet('/privacy-report');
export const issuePrivacyReport = (note: string): Promise<{ id: string }> =>
  apiPost('/privacy-report', note ? { note } : {});
export const getPrivacyReport = (id: string): Promise<PrivacyReport> =>
  apiGet(`/privacy-report/${encodeURIComponent(id)}`);
export const printPrivacyReport = (id: string): Promise<Blob> =>
  apiFetchBlob(`/privacy-report/${encodeURIComponent(id)}/file`);
