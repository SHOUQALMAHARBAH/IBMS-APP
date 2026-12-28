import { apiGet, apiPatch, apiPost } from '../auth/api-client';

// MODULE 16 item 1 — the office's own list of job titles.

export interface JobTitle {
  id: string;
  nameAr: string;
  nameEn: string | null;
  /** Taken out of use: kept on the records that carry it, and not offered to a new one. */
  retired: boolean;
  /** How many employees carry it. */
  employees: number;
}

export interface JobTitleInput {
  nameAr: string;
  nameEn?: string;
}

export const listJobTitles = () => apiGet<JobTitle[]>('/job-titles');

export const createJobTitle = (input: JobTitleInput) =>
  apiPost<JobTitle>('/job-titles', input);

export const updateJobTitle = (id: string, input: JobTitleInput) =>
  apiPatch<JobTitle>(`/job-titles/${encodeURIComponent(id)}`, input);

export const retireJobTitle = (id: string) =>
  apiPost<JobTitle>(`/job-titles/${encodeURIComponent(id)}/retirement`);

export const returnJobTitle = (id: string) =>
  apiPost<JobTitle>(`/job-titles/${encodeURIComponent(id)}/return`);
