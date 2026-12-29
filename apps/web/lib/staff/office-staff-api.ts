import {
  apiFetchBlob,
  apiGet,
  apiPatch,
  apiPost,
  apiPostFormData,
} from '../auth/api-client';

/**
 * MODULE 16 — `/office-staff`: the office's staff, its vacant posts, what is ending, and its
 * data-protection officer. The shapes are the api's (`apps/api/src/modules/staff/`).
 */

export type VacantPost = 'BUSINESS_MANAGER' | 'PRACTITIONER' | 'STAFF_MEMBER';
export type RegulatedCapacity =
  | 'NATURAL_BROKER'
  | 'BUSINESS_MANAGER'
  | 'PRACTITIONER'
  | 'APPROVED_EMPLOYEE';
export type ClockState = 'DONE' | 'DONE_LATE' | 'RUNNING' | 'NEAR' | 'PASSED';
export type ExpiryState = 'NONE' | 'VALID' | 'ENDING' | 'ENDED';
export type SubstituteGap =
  | 'NO_SUBSTITUTE'
  | 'LEFT_THE_OFFICE'
  | 'NOT_A_MANAGER_OR_PRACTITIONER'
  | 'NOT_APPROVED'
  | 'LINES_MISSING';

export interface StaffLine {
  /** `std:<id>` or `off:<id>` — sent back as it came, never read. */
  key: string;
  nameAr: string;
  nameEn: string;
}

export interface StaffPerson {
  id: string;
  fullName: string;
  position: string | null;
  capacity: RegulatedCapacity | null;
  approvalStatus: string | null;
  lineKeys: string[];
}

/** Somebody who left within the last year: he may be named as a post's former holder only. */
export interface StaffLeaver {
  id: string;
  fullName: string;
}

export interface Clock {
  dueOn: string;
  state: ClockState;
}

export interface OfficeVacancy {
  id: string;
  post: VacantPost;
  vacantSince: string;
  reason: string;
  former: { id: string; fullName: string } | null;
  lines: StaffLine[];
  substitute: {
    id: string;
    fullName: string;
    since: string | null;
    documentId: string | null;
  } | null;
  /** Null for an employee's post: the article asks nobody to cover it. */
  covers: boolean | null;
  gap: SubstituteGap | null;
  missingLines: string[];
  notice: { clock: Clock; on: string | null; documentId: string | null };
  fill: Clock | null;
  lastDay: string;
  afterLastDay: boolean;
  extension: {
    on: string;
    days: number | null;
    documentId: string | null;
  } | null;
  filled: {
    on: string;
    by: { id: string; fullName: string } | null;
    documentId: string | null;
  } | null;
  recordedByName: string | null;
  recordedAt: string;
}

export interface ExpiringItem {
  kind: 'APPROVAL' | 'CERTIFICATE';
  id: string;
  employeeId: string;
  fullName: string;
  what: string;
  expiresOn: string;
  state: ExpiryState;
}

export interface StaffStanding {
  insuranceTypes: number;
  approvedAsked: number;
  approvedRecorded: number;
  approvedShort: number;
  branches: number;
  approvedEmployees: number;
  branchesShort: number;
  capacityNotRecorded: number;
}

export interface OfficeStaffView {
  today: string;
  figures: { noticeDays: number; fillDays: number; extensionDays: number };
  articles: { clocks: string; acts: string };
  staff: StaffStanding;
  lines: StaffLine[];
  people: StaffPerson[];
  leavers: StaffLeaver[];
  vacancies: OfficeVacancy[];
  expiring: ExpiringItem[];
}

export function getOfficeStaff(): Promise<OfficeStaffView> {
  return apiGet('/office-staff');
}

/** One paper, uploaded on its own; the act that follows names it by its id. */
function formOf(file: File): FormData {
  const form = new FormData();
  form.append('file', file);
  return form;
}

async function vacancyPaper(file: File | null): Promise<string | undefined> {
  if (file === null) return undefined;
  const answer = await apiPostFormData<{ documentId: string }>(
    '/office-vacancies/papers',
    formOf(file),
  );
  return answer?.documentId;
}

export function openVacancy(input: {
  post: VacantPost;
  vacantSince: string;
  formerEmployeeId?: string;
  lineKeys: string[];
  reason: string;
}): Promise<OfficeStaffView> {
  return apiPost('/office-vacancies', input);
}

/** Without an employee: nobody covers the post any more. */
export async function setVacancySubstitute(
  id: string,
  input: { employeeId?: string; since?: string },
  file: File | null,
): Promise<OfficeStaffView> {
  return apiPost(`/office-vacancies/${encodeURIComponent(id)}/substitute`, {
    ...input,
    documentId: await vacancyPaper(file),
  });
}

export async function recordCentralBankNotice(
  id: string,
  on: string,
  file: File | null,
): Promise<OfficeStaffView> {
  return apiPost(`/office-vacancies/${encodeURIComponent(id)}/central-bank-notice`, {
    on,
    documentId: await vacancyPaper(file),
  });
}

export async function recordVacancyExtension(
  id: string,
  input: { on: string; days: number },
  file: File | null,
): Promise<OfficeStaffView> {
  return apiPost(`/office-vacancies/${encodeURIComponent(id)}/extension`, {
    ...input,
    documentId: await vacancyPaper(file),
  });
}

export async function fillVacancy(
  id: string,
  input: { on: string; employeeId?: string },
  file: File | null,
): Promise<OfficeStaffView> {
  return apiPost(`/office-vacancies/${encodeURIComponent(id)}/filling`, {
    ...input,
    documentId: await vacancyPaper(file),
  });
}

export function withdrawVacancy(
  id: string,
  reason: string,
): Promise<OfficeStaffView> {
  return apiPost(`/office-vacancies/${encodeURIComponent(id)}/withdrawal`, { reason });
}

export function downloadVacancyPaper(
  id: string,
  documentId: string,
): Promise<Blob> {
  return apiFetchBlob(
    `/office-vacancies/${encodeURIComponent(id)}/papers/${encodeURIComponent(documentId)}`,
  );
}

// ── the window of a vacant post, before an act of the office ──────────────────────────────

export interface VacancyActSubject {
  act: string;
  entity: string;
  entityId: string;
}

export interface VacancyWindowView {
  act: string;
  actNameAr: string;
  needed: boolean;
  afterTheTerm: boolean;
  afterTheTermNotice: string | null;
  articleRef: string;
  articleText: string;
  acknowledgementText: string;
  vacancies: {
    id: string;
    post: VacantPost;
    vacantSince: string;
    formerName: string | null;
    substituteName: string | null;
    gap: SubstituteGap | null;
    afterTheTerm: boolean;
  }[];
}

export function getVacancyWindow(
  subject: VacancyActSubject,
): Promise<VacancyWindowView> {
  const query = new URLSearchParams({ ...subject });
  return apiGet(`/office-vacancies/declarations/window?${query.toString()}`);
}

export function declareVacancyAct(
  subject: VacancyActSubject,
  input: { reason: string; acknowledged: boolean },
): Promise<{ id: string }> {
  return apiPost('/office-vacancies/declarations', { ...subject, ...input });
}

// ── the data-protection officer ───────────────────────────────────────────────────────────

export type OfficerPlacement = 'INSIDE' | 'OUTSIDE';
export type OfficerCondition =
  | 'JORDANIAN'
  | 'GOOD_CONDUCT'
  | 'KNOWLEDGE_OF_THE_FIELD'
  | 'NO_CONFLICTING_DUTIES'
  | 'REPORTS_TO_TOP_MANAGEMENT';
export type OfficerGap =
  | 'NO_OFFICER'
  | 'CONTACTS'
  | 'CONTRACT'
  | 'CONTRACT_ENDED'
  | 'UNIT_NOTICE'
  | 'CONDITIONS'
  | 'CONDITION_NOT_MET';

export interface OfficerConditionRow {
  condition: OfficerCondition;
  met: boolean | null;
  evidence: string | null;
  documentId: string | null;
  recordedByName: string | null;
  recordedAt: string | null;
}

export interface PrivacyOfficer {
  id: string;
  placement: OfficerPlacement;
  fullName: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  startedOn: string;
  endedOn: string | null;
  /** Owner decision 242/5 — an inside officer's own account, where the office named it. */
  account: { userId: string; name: string | null } | null;
  contract: {
    signedOn: string | null;
    endsOn: string | null;
    expiry: ExpiryState;
    documentId: string | null;
  };
  unitNotice: { on: string | null; documentId: string | null };
  conditions: OfficerConditionRow[];
  recordedByName: string | null;
  recordedAt: string;
  updatedAt: string;
}

export interface PrivacyOfficerView {
  today: string;
  serving: PrivacyOfficer | null;
  gaps: OfficerGap[];
  earlier: PrivacyOfficer[];
}

export interface OfficerInput {
  placement: OfficerPlacement;
  fullName: string;
  phone: string;
  email: string;
  address: string;
  startedOn: string;
  contractSignedOn: string;
  contractEndsOn: string;
  unitNotifiedOn: string;
  /** Owner decision 242/5 — his account, for an officer from inside the office. Empty: none. */
  userId: string;
}

/** Owner decision 242/5 — the office's people, for choosing an inside officer's account. */
export function getOfficerAccounts(): Promise<
  { id: string; fullName: string }[]
> {
  return apiGet('/data-protection-officers/accounts');
}

async function officerPaper(file: File | null): Promise<string | undefined> {
  if (file === null) return undefined;
  const answer = await apiPostFormData<{ documentId: string }>(
    '/data-protection-officers/papers',
    formOf(file),
  );
  return answer?.documentId;
}

export function getPrivacyOfficer(): Promise<PrivacyOfficerView> {
  return apiGet('/data-protection-officers');
}

/**
 * The whole form, new or corrected. A box left empty is sent empty and the api clears it; a paper
 * not chosen again is named by the id it already has, so an edit never drops it.
 */
export async function savePrivacyOfficer(
  input: OfficerInput,
  papers: { contract: File | null; unitNotice: File | null },
  existing: PrivacyOfficer | null,
): Promise<PrivacyOfficerView> {
  const body = {
    ...input,
    // The account belongs to an officer from inside the office; the api refuses it for another.
    userId: input.placement === 'INSIDE' ? input.userId : '',
    contractDocumentId:
      (await officerPaper(papers.contract)) ??
      existing?.contract.documentId ??
      undefined,
    unitNoticeDocumentId:
      (await officerPaper(papers.unitNotice)) ??
      existing?.unitNotice.documentId ??
      undefined,
  };
  return existing === null
    ? apiPost('/data-protection-officers', body)
    : apiPatch(`/data-protection-officers/${encodeURIComponent(existing.id)}`, {
        ...body,
        openedAt: existing.updatedAt,
      });
}

export async function recordOfficerCondition(
  id: string,
  input: { condition: OfficerCondition; met: boolean; evidence: string },
  file: File | null,
): Promise<PrivacyOfficerView> {
  return apiPost(`/data-protection-officers/${encodeURIComponent(id)}/conditions`, {
    ...input,
    documentId: await officerPaper(file),
  });
}

export function endPrivacyOfficer(
  id: string,
  endedOn: string,
): Promise<PrivacyOfficerView> {
  return apiPost(`/data-protection-officers/${encodeURIComponent(id)}/ending`, { endedOn });
}

export function downloadOfficerPaper(
  id: string,
  documentId: string,
): Promise<Blob> {
  return apiFetchBlob(
    `/data-protection-officers/${encodeURIComponent(id)}/papers/${encodeURIComponent(documentId)}`,
  );
}
