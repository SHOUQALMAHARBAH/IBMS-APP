import type { TranslationKey } from '../../lib/i18n/translations';
import type {
  ExamOutcome,
  ExemptionGround,
  ExperienceKind,
  ExperiencePaper,
  ExpiryState,
  FitnessGap,
  QualificationLevel,
  RegulatedCapacity,
} from '../../lib/staff/employee-fitness-api';

// MODULE 16 — the words for what the api sends as a code. No sentence of an article is here.

export const CAPACITY_WORD: Record<RegulatedCapacity, TranslationKey> = {
  NATURAL_BROKER: 'm16eCapacityNaturalBroker',
  BUSINESS_MANAGER: 'm16eCapacityManager',
  PRACTITIONER: 'm16eCapacityPractitioner',
  APPROVED_EMPLOYEE: 'm16eCapacityApproved',
};

export const LEVEL_WORD: Record<QualificationLevel, TranslationKey> = {
  SECONDARY: 'm16eQualSecondary',
  BACHELOR: 'm16eQualBachelor',
  POSTGRADUATE: 'm16eQualPostgraduate',
  PROFESSIONAL_CERTIFICATE: 'm16eQualCertificate',
};

export const EXPERIENCE_WORD: Record<ExperienceKind, TranslationKey> = {
  TECHNICAL_WORK: 'm16eExpTechnical',
  GENERAL_MANAGER: 'm16eExpGeneralManager',
  DEPUTY_OR_DEPARTMENT_HEAD: 'm16eExpDeputy',
};

export const OUTCOME_WORD: Record<ExamOutcome, TranslationKey> = {
  PASSED: 'm16eExamPassed',
  FAILED: 'm16eExamFailed',
  EXEMPT: 'm16eExamExempt',
};

export const GROUND_WORD: Record<ExemptionGround, TranslationKey> = {
  FORMERLY_APPROVED_WITHIN_THREE_YEARS: 'm16eExamGroundThree',
  FORMERLY_APPROVED_THREE_TO_TEN_YEARS: 'm16eExamGroundTen',
  DEGREE_AND_CERTIFICATE: 'm16eExamGroundDegree',
};

/** A certificate's end. */
export const CERTIFICATE_EXPIRY_WORD: Record<ExpiryState, TranslationKey> = {
  NONE: 'm16eExpiryNone',
  VALID: 'm16eExpiryValid',
  ENDING: 'm16eExpiryEnding',
  ENDED: 'm16eExpiryEnded',
};

/** An approval's end. */
export const APPROVAL_EXPIRY_WORD: Record<ExpiryState, TranslationKey> = {
  NONE: 'm16eCbjNoExpiry',
  VALID: 'm16eCbjValid',
  ENDING: 'm16eCbjEnding',
  ENDED: 'm16eCbjEnded',
};

export const EXPIRY_TONE: Record<
  ExpiryState,
  'neutral' | 'success' | 'warning' | 'danger'
> = {
  NONE: 'neutral',
  VALID: 'success',
  ENDING: 'warning',
  ENDED: 'danger',
};

/**
 * Each gap in words, and the act that puts it right. A paper cannot be added to an entry that is
 * already on the file, so those four say how it is done instead of offering a button.
 */
export const EXPERIENCE_PAPER_WORD: Record<ExperiencePaper, TranslationKey> = {
  CERTIFIED_LETTER: 'm16eExpLetter',
  JOB_DESCRIPTION: 'm16eExpJobDescription',
  SOCIAL_SECURITY: 'm16eExpSocialSecurity',
};

export type GapAct =
  | 'STANDING'
  | 'QUALIFICATION'
  | 'EXPERIENCE'
  | 'EXAM'
  | 'DECLARATION'
  | 'TRAINING'
  | 'APPROVAL'
  | 'PAPER'
  | null;

export const GAP: Record<FitnessGap, { word: TranslationKey; act: GapAct }> = {
  CAPACITY: { word: 'm16eGapCapacity', act: 'STANDING' },
  RESIDENCE_NOT_RECORDED: { word: 'm16eGapResidence', act: 'STANDING' },
  QUALIFICATION: { word: 'm16eGapQualification', act: 'QUALIFICATION' },
  SPECIAL_LINES: { word: 'm16eGapSpecialLines', act: 'QUALIFICATION' },
  EXPERIENCE: { word: 'm16eGapExperience', act: 'EXPERIENCE' },
  NO_CLAUSE_REACHED: { word: 'm16eGapNoClause', act: null },
  COURSES_AFTER_INTERRUPTION: { word: 'm16eGapCourses', act: 'TRAINING' },
  EXAM: { word: 'm16eGapExam', act: 'EXAM' },
  QUALIFICATION_PAPER: { word: 'm16eGapQualificationPaper', act: 'PAPER' },
  EXPERIENCE_CERTIFIED_LETTER: { word: 'm16eGapCertifiedLetter', act: 'PAPER' },
  EXPERIENCE_JOB_DESCRIPTION: { word: 'm16eGapJobDescription', act: 'PAPER' },
  EXPERIENCE_SOCIAL_SECURITY: { word: 'm16eGapSocialSecurity', act: 'PAPER' },
  CENTRAL_BANK_APPROVAL: { word: 'm16eGapApproval', act: 'APPROVAL' },
  YEARLY_DECLARATION: { word: 'm16eGapDeclaration', act: 'DECLARATION' },
};

/** Recorded months as whole years and what is left of them. */
export function yearsAndMonths(months: number): {
  years: number;
  months: number;
} {
  return { years: Math.floor(months / 12), months: months % 12 };
}

/** The first clause the record reaches, or null. ⛔ Never read as «fit»: the Bank approves. */
export function reachedClause(
  steps: readonly {
    options: readonly { clause: string; reached: boolean }[];
  }[],
): string | null {
  for (const step of steps) {
    const option = step.options.find((o) => o.reached);
    if (option !== undefined) return option.clause;
  }
  return null;
}
