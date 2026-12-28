import type {
  ClockState,
  OfficeVacancy,
  OfficerCondition,
  OfficerGap,
  RegulatedCapacity,
  SubstituteGap,
  VacantPost,
} from '../../lib/staff/office-staff-api';
import type { TranslationKey } from '../../lib/i18n/translations';
import type { BadgeTone } from '../ui';

/* What each stored value of module 16 is called on a screen. Total maps: a new value of the api
 * is a compile error here and never a code in front of a reader. */

export const POST_LABEL: Record<VacantPost, TranslationKey> = {
  BUSINESS_MANAGER: 'm16oPostManager',
  PRACTITIONER: 'm16oPostPractitioner',
  STAFF_MEMBER: 'm16oPostEmployee',
};

export const CAPACITY_LABEL: Record<RegulatedCapacity, TranslationKey> = {
  NATURAL_BROKER: 'm16oCapNaturalBroker',
  BUSINESS_MANAGER: 'm16oCapManager',
  PRACTITIONER: 'm16oCapPractitioner',
  APPROVED_EMPLOYEE: 'm16oCapEmployee',
};

export const CLOCK_LABEL: Record<ClockState, TranslationKey> = {
  RUNNING: 'm16oClockRunning',
  NEAR: 'm16oClockNear',
  PASSED: 'm16oClockPassed',
  DONE: 'm16oClockDone',
  DONE_LATE: 'm16oClockDoneLate',
};

export const CLOCK_TONE: Record<ClockState, BadgeTone> = {
  RUNNING: 'neutral',
  NEAR: 'warning',
  PASSED: 'danger',
  DONE: 'success',
  DONE_LATE: 'warning',
};

/** Why the named substitute does not count. The lines he lacks are named by the caller. */
export const GAP_LABEL: Record<SubstituteGap, TranslationKey> = {
  NO_SUBSTITUTE: 'm16oGapNone',
  LEFT_THE_OFFICE: 'm16oGapLeft',
  NOT_A_MANAGER_OR_PRACTITIONER: 'm16oGapCapacity',
  NOT_APPROVED: 'm16oGapApproval',
  LINES_MISSING: 'm16oGapLines',
};

export const CONDITION_LABEL: Record<OfficerCondition, TranslationKey> = {
  JORDANIAN: 'm16oCondJordanian',
  GOOD_CONDUCT: 'm16oCondConduct',
  KNOWLEDGE_OF_THE_FIELD: 'm16oCondKnowledge',
  NO_CONFLICTING_DUTIES: 'm16oCondNoConflict',
  REPORTS_TO_TOP_MANAGEMENT: 'm16oCondReports',
};

export const OFFICER_GAP_LABEL: Record<OfficerGap, TranslationKey> = {
  NO_OFFICER: 'm16oGapNoOfficer',
  CONTACTS: 'm16oGapContacts',
  CONTRACT: 'm16oGapContract',
  CONTRACT_ENDED: 'm16oGapContractEnded',
  UNIT_NOTICE: 'm16oGapUnitNotice',
  CONDITIONS: 'm16oGapConditions',
  CONDITION_NOT_MET: 'm16oGapConditionNotMet',
};

export type VacancyAct = 'notice' | 'substitute' | 'fill';

/**
 * The one act a vacancy asks for next: a post nobody covers first, because the office's acts are
 * asked for a declaration until somebody does; then the notice; then the filling.
 */
export function nextVacancyAct(vacancy: OfficeVacancy): VacancyAct {
  if (vacancy.covers === false) return 'substitute';
  if (vacancy.notice?.on == null) return 'notice';
  return 'fill';
}

/** Open posts nobody covers: what the compliance screen declares. */
export function uncoveredCount(vacancies: readonly OfficeVacancy[]): number {
  return vacancies.filter((v) => v.filled === null && v.covers === false)
    .length;
}
