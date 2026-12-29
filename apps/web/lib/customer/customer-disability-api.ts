import {
  apiFetchBlob,
  apiGet,
  apiPost,
  apiPostFormData,
  apiPut,
} from '../auth/api-client';

/** MODULE 3 item 5. `NOT_ASKED` is having no answer; `NONE` is the answer that there is none;
 * `RECORDED` is one kind or more (owner decision 234, question 7). */
export type DisabilityAnswer = 'NOT_ASKED' | 'NONE' | 'RECORDED';
export type DisabilityKind =
  | 'MOBILITY'
  | 'VISUAL'
  | 'HEARING'
  | 'INTELLECTUAL'
  | 'PSYCHOLOGICAL'
  | 'OTHER';
export type DisabilityDuration = 'PERMANENT' | 'TEMPORARY';

export interface DisabilityKindRecord {
  kind: DisabilityKind;
  duration: DisabilityDuration;
}

export interface CustomerDisability {
  answer: DisabilityAnswer;
  /** Each with its own duration (owner decision 236). */
  kinds: DisabilityKindRecord[];
  updatedAt: string | null;
  reportSeenByName: string | null;
  reportSeenAt: string | null;
  reportStoredAt: string | null;
  /** The api's own answer to «is a report asked for?» — never re-derived here. */
  reportRequest: 'NONE' | 'ASK' | 'NOT_AGAIN' | 'MAY_ASK_AGAIN';
  replacedReportDays: number;
}

export function getDisability(customerId: string): Promise<CustomerDisability> {
  return apiGet(`/customers/${encodeURIComponent(customerId)}/disability`);
}

export function recordDisability(
  customerId: string,
  input: {
    answer: DisabilityAnswer;
    kinds?: DisabilityKindRecord[];
    openedAt?: string;
  },
): Promise<CustomerDisability> {
  return apiPut(
    `/customers/${encodeURIComponent(customerId)}/disability`,
    input,
  );
}

export function recordReportSeen(
  customerId: string,
): Promise<CustomerDisability> {
  return apiPost(
    `/customers/${encodeURIComponent(customerId)}/disability/report-seen`,
  );
}

export function uploadMedicalReport(
  customerId: string,
  file: File,
  correctionReason?: string,
): Promise<CustomerDisability> {
  const form = new FormData();
  if (correctionReason) form.append('correctionReason', correctionReason);
  form.append('file', file);
  return apiPostFormData(
    `/customers/${encodeURIComponent(customerId)}/disability/report`,
    form,
  );
}

export function openMedicalReport(customerId: string): Promise<Blob> {
  return apiFetchBlob(
    `/customers/${encodeURIComponent(customerId)}/disability/report`,
  );
}
