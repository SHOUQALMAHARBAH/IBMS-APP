// CLOSING STAGE 1 (owner decisions 245, 252) — the application forms the office fills with its
// customers, in the paper's own order. `office-application.read` reads them, `.fill` writes them.

import { apiDelete, apiGet, apiPost, apiPut } from '../auth/api-client';
import type { ConsentPurpose } from '../pdpl/consent-api';

export const APPLICATION_KINDS = [
  'NEW',
  'RENEWAL',
  'CHANGE',
  'CANCELLATION',
] as const;
export type ApplicationKind = (typeof APPLICATION_KINDS)[number];

export const FILLED_FORM_STATES = [
  'DRAFT',
  'COMPLETE',
  'SIGNED',
  'CANCELLED',
] as const;
export type FilledFormState = (typeof FILLED_FORM_STATES)[number];

export interface FilledFormRow {
  id: string;
  number: string;
  state: FilledFormState;
  applicationKind: ApplicationKind;
  lineNameAr: string;
  form: { id: string; name: string; version: number };
  customer: { id: string; legalName: string; customerNumber: number };
  shared: boolean;
  createdAt: string;
  createdByName: string | null;
}

export interface FilledFormPage {
  items: FilledFormRow[];
  total: number;
  page: number;
  pageSize: number;
  states: Partial<Record<FilledFormState, number>>;
}

export interface FormChoice {
  id: string;
  name: string;
  origin: string;
  versionId: string;
  version: number | null;
  paperOnly: boolean;
}
export interface LineChoice {
  insuranceLineId: string | null;
  officeInsuranceLineId: string | null;
  nameAr: string;
  category: string;
  kinds: { kind: ApplicationKind; forms: FormChoice[] }[];
}

export type FormItemKind =
  | 'SECTION'
  | 'TEXT'
  | 'DECLARATION'
  | 'FIELD'
  | 'GROUP'
  | 'ATTACHMENT'
  | 'SIGNATURE'
  | 'NOT_READ';
export type FormFieldType =
  | 'TEXT'
  | 'LONG_TEXT'
  | 'NUMBER'
  | 'DATE'
  | 'CHOICE'
  | 'CHOICES'
  | 'YES_NO'
  | 'TICK';

export interface FilledAnswer {
  id: string;
  rowIndex: number;
  /** `null` where it is sealed, or where it is a file. */
  value: string | null;
  /** Only its last digits are sent. */
  masked: boolean;
  /** Of the top grade: written, and opened by its code and a reason. */
  sealed: boolean;
  fileName: string | null;
  source: 'FILE' | 'TYPED';
  filledByName: string | null;
  filledAt: string;
}

export interface FilledFormItem {
  id: string;
  key: string;
  kind: FormItemKind;
  label: string;
  hint: string | null;
  dataType: FormFieldType | null;
  options: string[];
  required: boolean;
  /** A column names the table it stands in. */
  groupKey: string | null;
  grade: string | null;
  meaning: string | null;
  answers: FilledAnswer[];
}

export interface MissingSection {
  section: string | null;
  boxes: { id: string; label: string }[];
}

interface CompanyNames {
  legalName: string;
  legalNameAr: string | null;
}

export interface FilledFormShare {
  id: string;
  insurer: CompanyNames;
  at: string;
  byName: string | null;
  purpose: ConsentPurpose;
  channel: string;
  kind: string;
  requestNumber: string | null;
  boxes: string[];
}

export interface FilledForm {
  id: string;
  number: string;
  state: FilledFormState;
  applicationKind: ApplicationKind;
  line: {
    insuranceLineId: string | null;
    officeInsuranceLineId: string | null;
    nameAr: string;
  };
  form: { id: string; name: string; origin: string };
  version: {
    id: string;
    version: number | null;
    title: string;
    paperOnly: boolean;
    isInUse: boolean;
  };
  customer: { id: string; legalName: string; customerNumber: number };
  policy: { id: string; policyNumber: string | null } | null;
  opportunityId: string | null;
  endorsementId: string | null;
  renewalCaseId: string | null;
  createdAt: string;
  createdByName: string | null;
  updatedAt: string;
  completedAt: string | null;
  completedByName: string | null;
  signed: { fileName: string | null; at: string; byName: string | null } | null;
  /** Its signed copy may speak of his health: it is opened, or handed over, with a written reason. */
  signedCopyNeedsReason: boolean;
  cancelled: {
    at: string;
    byName: string | null;
    reason: string | null;
  } | null;
  items: FilledFormItem[];
  missing: MissingSection[];
  hasTopGrade: boolean;
  mayOpenTopGrade: boolean;
  corrections: { itemId: string; label: string; needsReason: boolean }[];
  consents: {
    purpose: ConsentPurpose;
    insurer: CompanyNames | null;
    insurerId: string | null;
    grantedAt: string;
  }[];
  shares: FilledFormShare[];
}

export interface FilledFormsQuery {
  customerId?: string;
  lineId?: string;
  applicationKind?: ApplicationKind;
  formId?: string;
  state?: FilledFormState;
  shared?: 'yes' | 'no';
  q?: string;
  page?: number;
  pageSize?: number;
}

/** The record an application is opened from. */
export interface ApplicationOrigin {
  policyId?: string;
  renewalCaseId?: string;
  endorsementId?: string;
  opportunityId?: string;
}

const addressOf = (query: object): string => {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(query))
    if (value !== undefined && value !== '') params.set(name, String(value));
  const text = params.toString();
  return text === '' ? '' : `?${text}`;
};
const at = (id: string) => encodeURIComponent(id);

export const listFilledForms = (
  query: FilledFormsQuery,
): Promise<FilledFormPage> => apiGet(`/application-forms${addressOf(query)}`);

export const getApplicationChoices = ({
  policyId,
  renewalCaseId,
  endorsementId,
}: ApplicationOrigin = {}): Promise<LineChoice[]> =>
  apiGet(
    `/application-forms/choices${addressOf({ policyId, renewalCaseId, endorsementId })}`,
  );

export const createFilledForm = (
  input: ApplicationOrigin & {
    customerId?: string;
    insuranceLineId?: string;
    officeInsuranceLineId?: string;
    applicationKind: ApplicationKind;
    formId: string;
    another?: boolean;
  },
): Promise<FilledForm> => apiPost('/application-forms', input);

export const getFilledForm = (id: string): Promise<FilledForm> =>
  apiGet(`/application-forms/${at(id)}`);

export interface RowEdit {
  value?: string | string[] | null;
  keepFrom?: number;
}
export interface AnswerEdit {
  itemId: string;
  rows: RowEdit[];
}
export const saveFilledFormAnswers = (
  id: string,
  openedAt: string,
  answers: AnswerEdit[],
): Promise<FilledForm> =>
  apiPut(`/application-forms/${at(id)}/answers`, { openedAt, answers });

export const attachToFilledForm = (
  id: string,
  itemId: string,
  paperId: string,
): Promise<FilledForm> =>
  apiPost(`/application-forms/${at(id)}/attachments`, { itemId, paperId });
export const removeFilledFormPaper = (
  id: string,
  answerId: string,
): Promise<FilledForm> =>
  apiDelete(`/application-forms/${at(id)}/attachments/${at(answerId)}`);
export const openFilledFormPaper = (
  id: string,
  answerId: string,
  reason?: string,
): Promise<Blob> =>
  apiPost(
    `/application-forms/${at(id)}/attachments/${at(answerId)}/open`,
    { reason },
    { answer: 'file' },
  );
export const openSignedFilledForm = (
  id: string,
  reason?: string,
): Promise<Blob> =>
  apiPost(
    `/application-forms/${at(id)}/signed/open`,
    { reason },
    { answer: 'file' },
  );

export interface OpenedAnswer {
  itemId: string;
  rowIndex: number;
  value: string;
}
export const openTopGradeAnswers = (
  id: string,
  reason: string,
): Promise<{ answers: OpenedAnswer[] }> =>
  apiPost(`/application-forms/${at(id)}/open`, { reason });

export const finishFilledForm = (id: string): Promise<FilledForm> =>
  apiPost(`/application-forms/${at(id)}/complete`, {});
export const reopenFilledForm = (id: string): Promise<FilledForm> =>
  apiPost(`/application-forms/${at(id)}/reopen`, {});
export const signFilledForm = (
  id: string,
  paperId: string,
): Promise<FilledForm> =>
  apiPost(`/application-forms/${at(id)}/signed`, { paperId });
export const cancelFilledForm = (
  id: string,
  reason: string,
): Promise<FilledForm> =>
  apiPost(`/application-forms/${at(id)}/cancel`, { reason });

export type PaperFormat = 'pdf' | 'docx';
export interface PaperWanted {
  format?: PaperFormat;
  /** Written only to have what is of the top grade on the paper. */
  reason?: string;
}
export const printFilledForm = (
  id: string,
  wanted: PaperWanted,
): Promise<Blob> =>
  apiPost(`/application-forms/${at(id)}/print`, wanted, { answer: 'file' });
export const shareFilledForm = (
  id: string,
  insurerId: string,
  wanted: PaperWanted,
): Promise<Blob> =>
  apiPost(
    `/application-forms/${at(id)}/share`,
    { insurerId, ...wanted },
    { answer: 'file' },
  );

export const correctFileFromForm = (
  id: string,
  itemIds: string[],
  reason?: string,
): Promise<FilledForm> =>
  apiPost(`/application-forms/${at(id)}/file-corrections`, { itemIds, reason });
