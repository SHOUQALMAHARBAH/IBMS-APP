import {
  apiDelete,
  apiFetchBlob,
  apiGet,
  apiPatch,
  apiPost,
  apiPostFormData,
  apiPut,
} from '../auth/api-client';

/** OWNER DECISIONS 249 AND 252/4 — the office's forms, as the api sends them. */
export type FormOrigin = 'DEFAULT' | 'UPLOADED' | 'BUILT';
export type FormPurpose = 'APPLICATION' | 'OPERATION';
export type ApplicationKind = 'NEW' | 'RENEWAL' | 'CHANGE' | 'CANCELLATION';
export type FormOperation =
  | 'ACCESS_REQUEST'
  | 'CORRECTION_REQUEST'
  | 'ERASURE_REQUEST'
  | 'CONSENT'
  | 'CONSENT_WITHDRAWAL'
  | 'INCIDENT'
  | 'THIRD_PARTY'
  | 'IMPACT_ASSESSMENT'
  | 'DATA_SHARING'
  | 'DESTRUCTION';
export type VersionState = 'REVIEW' | 'ACTIVE' | 'RETIRED';
export type FormGrade =
  'PUBLIC' | 'INTERNAL' | 'CONFIDENTIAL' | 'HIGHLY_CONFIDENTIAL';
export type ItemKind =
  | 'SECTION'
  | 'TEXT'
  | 'DECLARATION'
  | 'FIELD'
  | 'GROUP'
  | 'ATTACHMENT'
  | 'SIGNATURE'
  | 'NOT_READ';
export type AnswerType =
  | 'TEXT'
  | 'LONG_TEXT'
  | 'NUMBER'
  | 'DATE'
  | 'CHOICE'
  | 'CHOICES'
  | 'YES_NO'
  | 'TICK';
export type Doubt =
  | 'ONE_OR_MANY'
  | 'NO_PLACE_FOR_ANSWER'
  | 'NO_LABEL'
  | 'TABLE_SHAPE'
  | 'HEALTH_QUESTION'
  | 'NOT_READ';

export interface FormHead {
  id: string;
  name: string;
  origin: FormOrigin;
  defaultKey: string | null;
  purpose: FormPurpose;
}
export interface FormUse {
  applicationKind: ApplicationKind | null;
  operation: FormOperation | null;
  lineNameAr: string | null;
}
export interface VersionSummary {
  id: string;
  version: number;
  title: string;
  paperOnly: boolean;
  createdAt: string;
  fields: number;
  unanswered: number;
}
export interface FormRow extends FormHead {
  active: VersionSummary | null;
  review: VersionSummary | null;
  uses: FormUse[];
  filled: number;
  versions: number;
}
export interface FormVersionRow {
  id: string;
  version: number;
  state: VersionState;
  title: string;
  paperOnly: boolean;
  hasFile: boolean;
  createdAt: string;
  createdByName: string | null;
  activatedAt: string | null;
  activatedByName: string | null;
  filled: number;
}
export interface FormRecord extends FormHead {
  uses: FormUse[];
  versions: FormVersionRow[];
}

export interface FormItem {
  id: string;
  key: string;
  kind: ItemKind;
  label: string;
  hint: string | null;
  dataType: AnswerType | null;
  options: string[];
  required: boolean;
  hidden: boolean;
  groupKey: string | null;
  grade: FormGrade | null;
  gradeFloor: FormGrade | null;
  meaning: string | null;
  doubt: Doubt | null;
  doubtAnswered: boolean;
  /** Sent only: what was just answered to «is this about somebody's health?». */
  aboutHealth?: boolean;
  onPaper: boolean;
  optionsOnPaper: boolean;
  hasPlace: boolean;
  /** Where it stands on the page, as `data-at` names it there. */
  places: string[];
}
export interface OfferedMeaning {
  meaning: string;
  label: string;
  inTable: boolean;
}
export interface FormVersion {
  id: string;
  form: FormHead;
  version: number;
  state: VersionState;
  title: string;
  subtitle: string | null;
  paperOnly: boolean;
  hasFile: boolean;
  unanswered: number;
  stamp: string;
  meanings: OfferedMeaning[];
  items: FormItem[];
}
export type SentItem = Pick<
  FormItem,
  | 'key'
  | 'kind'
  | 'label'
  | 'hint'
  | 'dataType'
  | 'options'
  | 'required'
  | 'hidden'
  | 'groupKey'
  | 'grade'
  | 'meaning'
  | 'doubtAnswered'
  | 'aboutHealth'
>;

export interface UseForm extends FormHead {
  activeVersionId: string | null;
  version: number | null;
  paperOnly: boolean;
}
export interface UseCell {
  formIds: string[];
  /** The one the system gave for this place; null where there is none. */
  defaultFormId: string | null;
}
export interface UseLine {
  insuranceLineId: string | null;
  officeInsuranceLineId: string | null;
  nameAr: string;
  category: 'GENERAL' | 'LIFE';
  kinds: (UseCell & { kind: ApplicationKind; untied: boolean })[];
}
export interface FormUses {
  forms: UseForm[];
  lines: UseLine[];
  operations: (UseCell & { operation: FormOperation })[];
}
export type UsePlace =
  | { operation: FormOperation }
  | {
      applicationKind: ApplicationKind;
      insuranceLineId?: string;
      officeInsuranceLineId?: string;
    };

export interface NewForm {
  formId: string;
  versionId: string;
}

const at = encodeURIComponent;

export function listForms(): Promise<FormRow[]> {
  return apiGet('/office-forms');
}
export function getForm(id: string): Promise<FormRecord> {
  return apiGet(`/office-forms/${at(id)}`);
}
export function renameForm(id: string, name: string): Promise<FormRecord> {
  return apiPatch(`/office-forms/${at(id)}`, { name });
}
export function getFormUses(): Promise<FormUses> {
  return apiGet('/office-forms/uses');
}
/** The forms of one place, whole and in their order: the first is the one the employee is offered first. */
export function setFormUses(
  place: UsePlace,
  formIds: readonly string[],
): Promise<FormUses> {
  return apiPut('/office-forms/uses', { ...place, formIds });
}

export function uploadForm(
  input: { name: string; purpose: FormPurpose },
  file: File,
): Promise<NewForm> {
  const form = new FormData();
  form.set('name', input.name);
  form.set('purpose', input.purpose);
  form.set('file', file);
  return apiPostFormData('/office-forms/upload', form);
}
export function buildForm(input: {
  name: string;
  purpose: FormPurpose;
  title: string;
  items: SentItem[];
}): Promise<NewForm> {
  return apiPost('/office-forms/built', input);
}
/** With a file: another paper. Without one: the version in use, copied to be changed. */
export function newFormVersion(
  id: string,
  file: File | null,
): Promise<NewForm> {
  const form = new FormData();
  if (file !== null) form.set('file', file);
  return apiPostFormData(`/office-forms/${at(id)}/versions`, form);
}

export function getFormVersion(versionId: string): Promise<FormVersion> {
  return apiGet(`/office-forms/versions/${at(versionId)}`);
}
export function getFormPage(versionId: string): Promise<{ html: string }> {
  return apiGet(`/office-forms/versions/${at(versionId)}/page`);
}
export function saveFormVersion(
  versionId: string,
  input: {
    title: string;
    subtitle?: string;
    stamp: string;
    items: SentItem[];
  },
): Promise<FormVersion> {
  return apiPut(`/office-forms/versions/${at(versionId)}`, input);
}
/** Both take the form as it was opened: what somebody else saved since is neither switched on nor dropped unseen. */
export function activateFormVersion(
  versionId: string,
  stamp: string,
): Promise<FormRecord> {
  return apiPost(`/office-forms/versions/${at(versionId)}/activate`, { stamp });
}
export function discardFormVersion(
  versionId: string,
  stamp: string,
): Promise<unknown> {
  return apiDelete(
    `/office-forms/versions/${at(versionId)}?stamp=${at(stamp)}`,
  );
}
export function downloadFormFile(versionId: string): Promise<Blob> {
  return apiFetchBlob(`/office-forms/versions/${at(versionId)}/file`);
}
export function downloadBlankForm(
  versionId: string,
  format: 'pdf' | 'docx',
): Promise<Blob> {
  return apiFetchBlob(
    `/office-forms/versions/${at(versionId)}/blank?format=${format}`,
  );
}

/** The grade the system proposes for words the office just wrote, and the least it allows. */
export function gradeForWords(input: {
  label: string;
  kind: ItemKind;
  dataType: AnswerType | null;
  hint: string | null;
  section: string | null;
}): Promise<{ grade: FormGrade; floor: FormGrade | null }> {
  const query = new URLSearchParams({ label: input.label, kind: input.kind });
  if (input.dataType) query.set('dataType', input.dataType);
  if (input.hint) query.set('hint', input.hint);
  if (input.section) query.set('section', input.section);
  return apiGet(`/office-forms/grade?${query}`);
}
