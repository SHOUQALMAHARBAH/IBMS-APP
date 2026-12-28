import {
  apiFetchBlob,
  apiGet,
  apiPatch,
  apiPost,
  apiPostFormData,
} from '../auth/api-client';

// MODULE 16 items 2–7 — an employee's regulated file. Every quoted article arrives from the api.

export const CAPACITIES = [
  'NATURAL_BROKER',
  'BUSINESS_MANAGER',
  'PRACTITIONER',
  'APPROVED_EMPLOYEE',
] as const;
export type RegulatedCapacity = (typeof CAPACITIES)[number];

export const QUALIFICATION_LEVELS = [
  'SECONDARY',
  'BACHELOR',
  'POSTGRADUATE',
  'PROFESSIONAL_CERTIFICATE',
] as const;
export type QualificationLevel = (typeof QUALIFICATION_LEVELS)[number];

export const EXPERIENCE_KINDS = [
  'TECHNICAL_WORK',
  'GENERAL_MANAGER',
  'DEPUTY_OR_DEPARTMENT_HEAD',
] as const;
export type ExperienceKind = (typeof EXPERIENCE_KINDS)[number];

export const EXAM_OUTCOMES = ['PASSED', 'FAILED', 'EXEMPT'] as const;
export type ExamOutcome = (typeof EXAM_OUTCOMES)[number];

export const EXEMPTION_GROUNDS = [
  'FORMERLY_APPROVED_WITHIN_THREE_YEARS',
  'FORMERLY_APPROVED_THREE_TO_TEN_YEARS',
  'DEGREE_AND_CERTIFICATE',
] as const;
export type ExemptionGround = (typeof EXEMPTION_GROUNDS)[number];

export type InsuranceCategory = 'GENERAL' | 'LIFE';
export type ExpiryState = 'NONE' | 'VALID' | 'ENDING' | 'ENDED';

export type FitnessGap =
  | 'CAPACITY'
  | 'QUALIFICATION'
  | 'EXPERIENCE'
  | 'NO_CLAUSE_REACHED'
  | 'SPECIAL_LINES'
  | 'COURSES_AFTER_INTERRUPTION'
  | 'EXAM'
  | 'RESIDENCE_NOT_RECORDED'
  | 'QUALIFICATION_PAPER'
  | 'EXPERIENCE_CERTIFIED_LETTER'
  | 'EXPERIENCE_JOB_DESCRIPTION'
  | 'EXPERIENCE_SOCIAL_SECURITY'
  | 'CENTRAL_BANK_APPROVAL'
  | 'YEARLY_DECLARATION';

/** One paper of an entry, oldest first; the first is the one its own place holds. */
export interface EntryPaper {
  documentId: string;
  addedByName: string | null;
  addedAt: string;
}

export const EXPERIENCE_PAPERS = [
  'CERTIFIED_LETTER',
  'JOB_DESCRIPTION',
  'SOCIAL_SECURITY',
] as const;
export type ExperiencePaper = (typeof EXPERIENCE_PAPERS)[number];

export interface EntryStamp {
  recordedByName: string | null;
  recordedAt: string;
  withdrawn: { at: string; reason: string; byName: string | null } | null;
}

export interface FitnessQualification extends EntryStamp {
  id: string;
  level: QualificationLevel;
  subject: string;
  issuer: string;
  awardedOn: string | null;
  expiresOn: string | null;
  expiry: ExpiryState;
  servesSpecialLines: boolean;
  documentId: string | null;
  papers?: EntryPaper[];
}

export interface FitnessExperience extends EntryStamp {
  id: string;
  kind: ExperienceKind;
  employerName: string;
  category: InsuranceCategory;
  linesNote: string | null;
  startsOn: string;
  endsOn: string | null;
  certifiedLetterDocumentId: string | null;
  jobDescriptionDocumentId: string | null;
  socialSecurityDocumentId: string | null;
  certifiedLetterPapers?: EntryPaper[];
  jobDescriptionPapers?: EntryPaper[];
  socialSecurityPapers?: EntryPaper[];
}

export interface FitnessExam extends EntryStamp {
  id: string;
  outcome: ExamOutcome;
  applicationOn: string | null;
  happenedOn: string;
  exemptionGround: ExemptionGround | null;
  note: string | null;
  documentId: string | null;
  papers?: EntryPaper[];
}

export interface FitnessDeclaration {
  id: string;
  year: number;
  declaredOn: string;
  noExecutiveWork: boolean;
  noOtherBrokerInterest: boolean;
  note: string | null;
  documentId: string | null;
  papers?: EntryPaper[];
  recordedByName: string | null;
  recordedAt: string;
}

export interface LadderOption {
  kind: ExperienceKind;
  clause: string;
  text: string;
  /** Null where the article names no minimum. */
  yearsAsked: number | null;
  monthsRecorded: number;
  reached: boolean;
}

export interface LadderStep {
  level: string;
  clause: string;
  text: string;
  qualificationRecorded: boolean;
  options: LadderOption[];
}

export interface FitnessLadder {
  article: string;
  intro: string;
  types: { category: InsuranceCategory; steps: LadderStep[] }[];
  specialLines: {
    clause: string;
    intro: string;
    options: string[];
    asked: string[];
    recorded: boolean;
  };
  interruption: {
    clause: string;
    text: string;
    applies: boolean;
    hoursAsked: number | null;
  };
  exam: {
    clause: string;
    text: string;
    formerlyApproved: string;
    grounds: { ground: ExemptionGround; clause: string; text: string }[];
  };
}

export interface ExamStanding {
  state: 'PASSED' | 'EXEMPT' | 'NOT_RECORDED' | 'MAY_SIT_AGAIN' | 'MUST_WAIT';
  on: string | null;
  retakesLeft: number | null;
  until: string | null;
  from: string | null;
  courseHoursAsked: number | null;
}

export interface EmployeeFitness {
  employeeId: string;
  fullName: string;
  today: string;
  left: boolean;
  capacity: RegulatedCapacity | null;
  residence: {
    residesInJordan: boolean | null;
    worksFullTime: boolean | null;
    recordedByName: string | null;
    recordedAt: string | null;
    clause: string;
    articleText: string;
  };
  ladder: FitnessLadder | null;
  gaps: FitnessGap[];
  qualifications: FitnessQualification[];
  experiences: FitnessExperience[];
  exams: FitnessExam[];
  exam: ExamStanding | null;
  declaration: {
    asked: boolean;
    year: number;
    recordedThisYear: boolean;
    clause: string;
    intro: string;
    executiveWork: string;
    otherBroker: string;
  };
  declarations: FitnessDeclaration[];
}

export interface StandingInput {
  capacity: RegulatedCapacity | null;
  residesInJordan?: boolean;
  worksFullTime?: boolean;
}

export interface QualificationInput {
  level: QualificationLevel;
  subject: string;
  issuer: string;
  awardedOn?: string;
  expiresOn?: string;
  servesSpecialLines: boolean;
  documentId?: string;
}

export interface ExperienceInput {
  kind: ExperienceKind;
  employerName: string;
  category: InsuranceCategory;
  linesNote?: string;
  startsOn: string;
  endsOn?: string;
  certifiedLetterDocumentId?: string;
  jobDescriptionDocumentId?: string;
  socialSecurityDocumentId?: string;
}

export interface ExamInput {
  outcome: ExamOutcome;
  applicationOn?: string;
  happenedOn: string;
  exemptionGround?: ExemptionGround;
  note?: string;
  documentId?: string;
}

export interface DeclarationInput {
  year: number;
  declaredOn: string;
  noExecutiveWork: boolean;
  noOtherBrokerInterest: boolean;
  note?: string;
  documentId?: string;
}

export type WithdrawableKind = 'QUALIFICATION' | 'EXPERIENCE' | 'EXAM';

export const getEmployeeFitness = (employeeId: string) =>
  apiGet<EmployeeFitness>(
    `/employees/${encodeURIComponent(employeeId)}/fitness`,
  );

export const setFitnessStanding = (employeeId: string, input: StandingInput) =>
  apiPatch<EmployeeFitness>(
    `/employees/${encodeURIComponent(employeeId)}/fitness/standing`,
    input,
  );

export const addFitnessQualification = (
  employeeId: string,
  input: QualificationInput,
) =>
  apiPost<EmployeeFitness>(
    `/employees/${encodeURIComponent(employeeId)}/fitness/qualifications`,
    input,
  );

export const addFitnessExperience = (
  employeeId: string,
  input: ExperienceInput,
) =>
  apiPost<EmployeeFitness>(
    `/employees/${encodeURIComponent(employeeId)}/fitness/experiences`,
    input,
  );

export const addFitnessExam = (employeeId: string, input: ExamInput) =>
  apiPost<EmployeeFitness>(
    `/employees/${encodeURIComponent(employeeId)}/fitness/exams`,
    input,
  );

export const addFitnessDeclaration = (
  employeeId: string,
  input: DeclarationInput,
) =>
  apiPost<EmployeeFitness>(
    `/employees/${encodeURIComponent(employeeId)}/fitness/declarations`,
    input,
  );

/** A paper that arrived after its entry was saved: added after the ones there, never in their place. */
export const addFitnessEntryPaper = (
  employeeId: string,
  input: {
    kind: WithdrawableKind | 'DECLARATION';
    id: string;
    place?: ExperiencePaper;
    documentId: string;
  },
) =>
  apiPost<EmployeeFitness>(
    `/employees/${encodeURIComponent(employeeId)}/fitness/entry-papers`,
    input,
  );

export const withdrawFitnessEntry = (
  employeeId: string,
  input: { kind: WithdrawableKind; id: string; reason: string },
) =>
  apiPost<EmployeeFitness>(
    `/employees/${encodeURIComponent(employeeId)}/fitness/withdrawals`,
    input,
  );

/** One paper on its own; the record that follows names it by the id answered here. */
export async function uploadFitnessPaper(
  employeeId: string,
  file: File,
): Promise<string> {
  const form = new FormData();
  form.append('file', file);
  const stored = await apiPostFormData<{ documentId: string }>(
    `/employees/${encodeURIComponent(employeeId)}/fitness/papers`,
    form,
  );
  return stored.documentId;
}

export const downloadFitnessPaper = (employeeId: string, documentId: string) =>
  apiFetchBlob(
    `/employees/${encodeURIComponent(employeeId)}/fitness/papers/${encodeURIComponent(documentId)}`,
  );
