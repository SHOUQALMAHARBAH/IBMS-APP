import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsISO8601,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { DECLARATION_REASON_MIN_LENGTH } from '../../../common/declaration-reason';
import { trimIfString, trimmedOrUndefined } from '../../../common/dto.util';
import { IsCalendarDate } from '../../../common/is-calendar-date.validator';
import { STAFF_ACTS, type StaffAct } from '../staff-act.config';

/*
 * MODULE 16 — what the staff routes accept. Every day is a whole calendar day (`IsCalendarDate`),
 * every reason has the one shared floor, and a paper is named by the id its own upload answered.
 */

const ID_SHAPE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LINE_KEY =
  /^(std|off):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const CATEGORIES = ['GENERAL', 'LIFE'] as const;

class ReasonDto {
  @Transform(trimIfString)
  @IsString()
  @MinLength(DECLARATION_REASON_MIN_LENGTH)
  @MaxLength(1000)
  reason!: string;
}

export class JobTitleDto {
  @Transform(trimIfString)
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  nameAr!: string;

  @Transform(trimmedOrUndefined)
  @IsOptional()
  @IsString()
  @MaxLength(120)
  nameEn?: string;
}

// ── the employee's file ───────────────────────────────────────────────────────────────────

export class FitnessStandingDto {
  /** Null clears it; absent leaves it. */
  @IsOptional()
  @IsIn([
    'NATURAL_BROKER',
    'BUSINESS_MANAGER',
    'PRACTITIONER',
    'APPROVED_EMPLOYEE',
    null,
  ])
  capacity?:
    | 'NATURAL_BROKER'
    | 'BUSINESS_MANAGER'
    | 'PRACTITIONER'
    | 'APPROVED_EMPLOYEE'
    | null;

  @IsOptional()
  @IsBoolean()
  residesInJordan?: boolean;

  @IsOptional()
  @IsBoolean()
  worksFullTime?: boolean;
}

export class QualificationDto {
  @IsIn(['SECONDARY', 'BACHELOR', 'POSTGRADUATE', 'PROFESSIONAL_CERTIFICATE'])
  level!:
    'SECONDARY' | 'BACHELOR' | 'POSTGRADUATE' | 'PROFESSIONAL_CERTIFICATE';

  @Transform(trimIfString)
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  subject!: string;

  @Transform(trimIfString)
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  issuer!: string;

  @Transform(trimmedOrUndefined)
  @IsOptional()
  @IsCalendarDate()
  awardedOn?: string;

  @Transform(trimmedOrUndefined)
  @IsOptional()
  @IsCalendarDate()
  expiresOn?: string;

  @IsOptional()
  @IsBoolean()
  servesSpecialLines?: boolean;

  @IsOptional()
  @Matches(ID_SHAPE)
  documentId?: string;
}

export class ExperienceDto {
  @IsIn(['TECHNICAL_WORK', 'GENERAL_MANAGER', 'DEPUTY_OR_DEPARTMENT_HEAD'])
  kind!: 'TECHNICAL_WORK' | 'GENERAL_MANAGER' | 'DEPUTY_OR_DEPARTMENT_HEAD';

  @Transform(trimIfString)
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  employerName!: string;

  @IsIn(CATEGORIES)
  category!: (typeof CATEGORIES)[number];

  @Transform(trimmedOrUndefined)
  @IsOptional()
  @IsString()
  @MaxLength(500)
  linesNote?: string;

  @IsCalendarDate()
  startsOn!: string;

  @Transform(trimmedOrUndefined)
  @IsOptional()
  @IsCalendarDate()
  endsOn?: string;

  @IsOptional()
  @Matches(ID_SHAPE)
  certifiedLetterDocumentId?: string;

  @IsOptional()
  @Matches(ID_SHAPE)
  jobDescriptionDocumentId?: string;

  @IsOptional()
  @Matches(ID_SHAPE)
  socialSecurityDocumentId?: string;
}

export class ExamDto {
  @IsIn(['PASSED', 'FAILED', 'EXEMPT'])
  outcome!: 'PASSED' | 'FAILED' | 'EXEMPT';

  @Transform(trimmedOrUndefined)
  @IsOptional()
  @IsCalendarDate()
  applicationOn?: string;

  @IsCalendarDate()
  happenedOn!: string;

  @IsOptional()
  @IsIn([
    'FORMERLY_APPROVED_WITHIN_THREE_YEARS',
    'FORMERLY_APPROVED_THREE_TO_TEN_YEARS',
    'DEGREE_AND_CERTIFICATE',
  ])
  exemptionGround?:
    | 'FORMERLY_APPROVED_WITHIN_THREE_YEARS'
    | 'FORMERLY_APPROVED_THREE_TO_TEN_YEARS'
    | 'DEGREE_AND_CERTIFICATE';

  @Transform(trimmedOrUndefined)
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;

  @IsOptional()
  @Matches(ID_SHAPE)
  documentId?: string;
}

export class YearlyDeclarationDto {
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2200)
  year!: number;

  @IsCalendarDate()
  declaredOn!: string;

  /** «لا أقوم بأعمال تنفيذية…» — false records that he does, with a note. */
  @IsBoolean()
  noExecutiveWork!: boolean;

  @IsBoolean()
  noOtherBrokerInterest!: boolean;

  @Transform(trimmedOrUndefined)
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;

  @IsOptional()
  @Matches(ID_SHAPE)
  documentId?: string;
}

/** A paper that arrived after its entry was saved. */
export class AddEntryPaperDto {
  @IsIn(['QUALIFICATION', 'EXPERIENCE', 'EXAM', 'DECLARATION'])
  kind!: 'QUALIFICATION' | 'EXPERIENCE' | 'EXAM' | 'DECLARATION';

  @Matches(ID_SHAPE)
  id!: string;

  /** Which of an experience's three papers; every other entry has one place. */
  @ValidateIf((dto: AddEntryPaperDto) => dto.kind === 'EXPERIENCE')
  @IsIn(['CERTIFIED_LETTER', 'JOB_DESCRIPTION', 'SOCIAL_SECURITY'])
  place?: 'CERTIFIED_LETTER' | 'JOB_DESCRIPTION' | 'SOCIAL_SECURITY';

  @Matches(ID_SHAPE)
  documentId!: string;
}

export class WithdrawFitnessEntryDto extends ReasonDto {
  @IsIn(['QUALIFICATION', 'EXPERIENCE', 'EXAM'])
  kind!: 'QUALIFICATION' | 'EXPERIENCE' | 'EXAM';

  @Matches(ID_SHAPE)
  id!: string;
}

// ── vacancies ─────────────────────────────────────────────────────────────────────────────

export class OpenVacancyDto extends ReasonDto {
  @IsIn(['BUSINESS_MANAGER', 'PRACTITIONER', 'STAFF_MEMBER'])
  post!: 'BUSINESS_MANAGER' | 'PRACTITIONER' | 'STAFF_MEMBER';

  @IsCalendarDate()
  vacantSince!: string;

  @IsOptional()
  @Matches(ID_SHAPE)
  formerEmployeeId?: string;

  /** `std:<id>` for a standard line, `off:<id>` for one of the office's own. */
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(200)
  @Matches(LINE_KEY, { each: true })
  lineKeys!: string[];
}

export class SubstituteDto {
  /** Null records that nobody covers the post any more. */
  @IsOptional()
  @Matches(ID_SHAPE)
  employeeId?: string;

  @Transform(trimmedOrUndefined)
  @IsOptional()
  @IsCalendarDate()
  since?: string;

  @IsOptional()
  @Matches(ID_SHAPE)
  documentId?: string;
}

export class VacancyStepDto {
  @IsCalendarDate()
  on!: string;

  @IsOptional()
  @Matches(ID_SHAPE)
  documentId?: string;
}

export class VacancyExtensionDto extends VacancyStepDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(3650)
  days!: number;
}

export class FillVacancyDto extends VacancyStepDto {
  @IsOptional()
  @Matches(ID_SHAPE)
  employeeId?: string;
}

export class WithdrawVacancyDto extends ReasonDto {}

export class StaffActQueryDto {
  @IsIn(Object.keys(STAFF_ACTS))
  act!: StaffAct;

  @IsString()
  @MaxLength(60)
  entity!: string;

  @Matches(ID_SHAPE)
  entityId!: string;
}

export class DeclareStaffActDto extends StaffActQueryDto {
  @Transform(trimIfString)
  @IsString()
  @MaxLength(2000)
  reason!: string;

  @IsBoolean()
  acknowledged!: boolean;
}

// ── the data-protection officer ───────────────────────────────────────────────────────────

export class OfficerDto {
  @IsIn(['INSIDE', 'OUTSIDE'])
  placement!: 'INSIDE' | 'OUTSIDE';

  @Transform(trimIfString)
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  fullName!: string;

  @Transform(trimmedOrUndefined)
  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @Transform(trimmedOrUndefined)
  @IsOptional()
  @IsEmail()
  @MaxLength(200)
  email?: string;

  @Transform(trimmedOrUndefined)
  @IsOptional()
  @IsString()
  @MaxLength(500)
  address?: string;

  @IsCalendarDate()
  startedOn!: string;

  @Transform(trimmedOrUndefined)
  @IsOptional()
  @IsCalendarDate()
  contractSignedOn?: string;

  @Transform(trimmedOrUndefined)
  @IsOptional()
  @IsCalendarDate()
  contractEndsOn?: string;

  @IsOptional()
  @Matches(ID_SHAPE)
  contractDocumentId?: string;

  @Transform(trimmedOrUndefined)
  @IsOptional()
  @IsCalendarDate()
  unitNotifiedOn?: string;

  @IsOptional()
  @Matches(ID_SHAPE)
  unitNoticeDocumentId?: string;

  /**
   * OWNER DECISION 242/5 — an officer from INSIDE the office: which account is his, so that his
   * row of an impact assessment is signed by him alone. Optional, and refused for an officer from
   * outside. ⛔ It names an account that exists; recording an officer still creates none.
   */
  @Transform(trimmedOrUndefined)
  @IsOptional()
  @Matches(ID_SHAPE)
  userId?: string;
}

/** The whole form again, and the `updatedAt` it was opened with: a second save overwrites nothing. */
export class UpdateOfficerDto extends OfficerDto {
  @IsISO8601()
  openedAt!: string;
}

export class OfficerConditionDto {
  @IsIn([
    'JORDANIAN',
    'GOOD_CONDUCT',
    'KNOWLEDGE_OF_THE_FIELD',
    'NO_CONFLICTING_DUTIES',
    'REPORTS_TO_TOP_MANAGEMENT',
  ])
  condition!:
    | 'JORDANIAN'
    | 'GOOD_CONDUCT'
    | 'KNOWLEDGE_OF_THE_FIELD'
    | 'NO_CONFLICTING_DUTIES'
    | 'REPORTS_TO_TOP_MANAGEMENT';

  @IsBoolean()
  met!: boolean;

  @Transform(trimIfString)
  @IsString()
  @MinLength(3)
  @MaxLength(1000)
  evidence!: string;

  @IsOptional()
  @Matches(ID_SHAPE)
  documentId?: string;
}

export class EndOfficerDto {
  @IsCalendarDate()
  endedOn!: string;
}

// ── leaving ───────────────────────────────────────────────────────────────────────────────

/** Owner decision 239 — four kinds each go to a colleague who holds their own code. */
export class HandOverRecipientsDto {
  @IsOptional()
  @Matches(ID_SHAPE)
  screeningCases?: string;

  @IsOptional()
  @Matches(ID_SHAPE)
  dataSubjectRequests?: string;

  @IsOptional()
  @Matches(ID_SHAPE)
  calendarItems?: string;

  @IsOptional()
  @Matches(ID_SHAPE)
  accessReviews?: string;
}

export class HandOverDto extends ReasonDto {
  /** Who takes the seven kinds; absent when only the four kinds below are open. */
  @IsOptional()
  @Matches(ID_SHAPE)
  toUserId?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => HandOverRecipientsDto)
  recipients?: HandOverRecipientsDto;

  @IsOptional()
  @IsBoolean()
  closeAccount?: boolean;
}
