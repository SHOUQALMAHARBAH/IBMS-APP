import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsISO8601,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
  ValidateNested,
  ValidateIf,
} from 'class-validator';
import { IsCalendarDate } from '../../../common/is-calendar-date.validator';
import { Transform, Type } from 'class-transformer';
import { emptyStringToUndefined, trimIfString } from '../../../common/dto.util';

export const SLA_DURATION_UNITS = [
  'MINUTES',
  'HOURS',
  'BUSINESS_DAYS',
  'CALENDAR_DAYS',
  'MONTHS',
] as const;

/**
 * 🔴 WHOSE WORKING DAYS A DEADLINE IS COUNTED ON — OWNER DECISION 200, message 73 item 5.
 *
 * Module 2 §4.2: *«كلُّ مهلةٍ تقول على أيِّ تقويمٍ تُعَدّ. وهذا حقلٌ إلزاميٌّ على المهلة، لا
 * افتراضٌ في الدالّة — فمهلةٌ بلا تقويمٍ مسمّىً ترفض الحفظ.»*
 *
 * ⛔ NOT OPTIONAL ON CREATE, WHICH IS THE WHOLE REQUIREMENT. `SLA_CALENDAR_TYPES` below IS
 * optional and defaults, and that is right for it: it answers «which weekend pattern», and there
 * was one answer for everybody. This answers «WHOSE week», and the answer that matters most —
 * `COUNTERPARTY` — is never the one a default would pick. A default here is the question nobody
 * asked, answered silently, on a statutory deadline.
 */
export const SLA_CALENDAR_OWNERS = [
  'OFFICE',
  'COUNTERPARTY',
  'CALENDAR_DAYS',
] as const;

export const SLA_CALENDAR_TYPES = [
  'JORDAN_STANDARD',
  'CONTINUOUS_24_7',
  'CUSTOM',
] as const;

export const SLA_SOURCE_TYPES = [
  'REGULATORY',
  'INTERNAL_POLICY',
  'CONTRACTUAL',
  'OPERATIONAL',
  'OTHER',
] as const;

export const SLA_POLICY_STATUSES = ['DRAFT', 'ACTIVE', 'INACTIVE'] as const;

/** "HH:MM", 24-hour. */
const TIME_OF_DAY = /^([01]\d|2[0-3]):[0-5]\d$/;

export class SlaEscalationStageDto {
  @IsOptional()
  @IsInt()
  @Min(0)
  stageOrder?: number;

  /** SIGNED and relative to the due date: 0 is the deadline itself, negative
   * is an early-warning stage before it. */
  @IsInt()
  offsetValue!: number;

  @IsIn([...SLA_DURATION_UNITS])
  offsetUnit!: (typeof SLA_DURATION_UNITS)[number];

  /** Free text — several escalation targets named by the lex have no RBAC
   * role yet (General Manager, Legal Counsel). */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Length(1, 120)
  escalateTo?: string;
}

export class CreateSlaPolicyDto {
  /** Stable identifier quoted in governance documents. Must not change when
   * the duration does. */
  @Transform(trimIfString)
  @Matches(/^[A-Z0-9][A-Z0-9-]{2,63}$/, {
    message:
      'policyCode must be 3-64 characters of upper-case letters, digits and hyphens (e.g. SLA-DSR-ACCESS)',
  })
  policyCode!: string;

  @Transform(trimIfString)
  @Length(3, 200)
  policyName!: string;

  /** Matches `SlaTimer.workflowName` / `SlaRegistryEntry.workflowName`. */
  @Transform(trimIfString)
  @Length(2, 100)
  processType!: string;

  /** NULL/omitted = the whole process. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Length(1, 100)
  workflowState?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Length(1, 2000)
  description?: string;

  /** 0 is valid and meaningful: an SLA whose deadline is the triggering event
   * itself (`termination_access_revocation` is 0 hours — revoke access
   * immediately). Negative is not. */
  @IsInt()
  @Min(0)
  @Max(100_000)
  durationValue!: number;

  @IsIn([...SLA_DURATION_UNITS])
  durationUnit!: (typeof SLA_DURATION_UNITS)[number];

  /**
   * 🔴 REQUIRED — owner decision 200. A deadline that does not say whose days it counts on does
   * not save. ⛔ No `@IsOptional()`, and the refusal carries a NAMED code rather than
   * class-validator's default, because «calendarOwner should not be empty» tells a compliance
   * officer nothing about what to choose.
   */
  @IsIn([...SLA_CALENDAR_OWNERS], { message: 'CALENDAR_OWNER_REQUIRED' })
  calendarOwner!: (typeof SLA_CALENDAR_OWNERS)[number];

  @IsOptional()
  @IsIn([...SLA_CALENDAR_TYPES])
  calendarType?: (typeof SLA_CALENDAR_TYPES)[number];

  /** `Date#getUTCDay()` numbering, 0=Sunday. `CUSTOM` calendars only. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(7)
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(6, { each: true })
  customWeekendDays?: number[];

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Matches(TIME_OF_DAY, { message: 'workingHoursStart must be HH:MM' })
  workingHoursStart?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Matches(TIME_OF_DAY, { message: 'workingHoursEnd must be HH:MM' })
  workingHoursEnd?: string;

  @IsOptional()
  @Transform(trimIfString)
  @Length(1, 60)
  timezone?: string;

  /**
   * WHERE THIS SLA COMES FROM.
   *
   * `REGULATORY` additionally requires `sourceReference` and `sourceDocument`
   * — enforced in `SlaPolicyService` for a readable error and by a DB CHECK so
   * no other write path can assert legal force without naming the instrument.
   * If no authoritative source exists, `INTERNAL_POLICY` is the honest
   * classification; recording an internal target as a legal requirement is the
   * failure this field exists to prevent.
   */
  @IsIn([...SLA_SOURCE_TYPES])
  sourceType!: (typeof SLA_SOURCE_TYPES)[number];

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Length(1, 300)
  sourceReference?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Length(1, 300)
  sourceDocument?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Length(1, 300)
  sourceSection?: string;

  @IsOptional()
  @IsISO8601()
  effectiveFrom?: string;

  @IsOptional()
  @IsISO8601()
  effectiveTo?: string;

  @IsOptional()
  @IsBoolean()
  escalationEnabled?: boolean;

  /** Fraction of the window elapsed at which the status becomes
   * APPROACHING_DUE. Configurable because "approaching" means something
   * different for a 1-hour containment clock and a 30-day DSR. */
  @IsOptional()
  @IsNumber()
  @Min(0.01)
  @Max(1)
  warningThreshold?: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => SlaEscalationStageDto)
  escalations?: SlaEscalationStageDto[];
}

/** Everything editable after creation. `policyCode`, `processType` and
 * `workflowState` are deliberately absent: they identify WHICH slot a policy
 * occupies, and changing them would silently move an in-force SLA onto a
 * different process. Create a new policy and activate it instead — which
 * leaves the previous one in the record rather than rewriting it. */
export class UpdateSlaPolicyDto {
  @IsOptional()
  @Transform(trimIfString)
  @Length(3, 200)
  policyName?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Length(1, 2000)
  description?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000)
  durationValue?: number;

  @IsOptional()
  @IsIn([...SLA_DURATION_UNITS])
  durationUnit?: (typeof SLA_DURATION_UNITS)[number];

  /**
   * ⚠️ OPTIONAL ON UPDATE AND REQUIRED ON CREATE, which is this DTO's own shape for every field:
   * an update sends what it changes.
   *
   * 🔴 AND `@ValidateIf` RATHER THAN `@IsOptional()`, WHICH IS A CORRECTION TO THIS VERY COMMENT.
   * It used to end *«It cannot be set to nothing — a policy that HAS an owner cannot have it
   * removed, which the column's NOT NULL makes structural»* — and `sla-policy.dto.spec.ts` proved
   * that false at this layer the first time it was run: **`@IsOptional()` skips validation when the
   * value is `null` AS WELL AS `undefined`**, so `{ calendarOwner: null }` passed the validator
   * untouched and the NOT NULL then refused it in Postgres — a 500 with no named code, where the
   * reader sees «حدث خطأ ما» over a form whose one wrong box nobody named.
   *
   * ⟶ `undefined` is «I am not changing this» and is skipped; anything else, `null` included, is
   * read as an ANSWER and checked against the three. ⛔ The database constraint stays — it is what
   * makes the guarantee true of every writer rather than of this route.
   */
  @ValidateIf(
    (o: UpdateSlaPolicyDto) =>
      (o as Record<string, unknown>).calendarOwner !== undefined,
  )
  @IsIn([...SLA_CALENDAR_OWNERS], { message: 'CALENDAR_OWNER_REQUIRED' })
  calendarOwner?: (typeof SLA_CALENDAR_OWNERS)[number];

  @IsOptional()
  @IsIn([...SLA_CALENDAR_TYPES])
  calendarType?: (typeof SLA_CALENDAR_TYPES)[number];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(7)
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(6, { each: true })
  customWeekendDays?: number[];

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Matches(TIME_OF_DAY, { message: 'workingHoursStart must be HH:MM' })
  workingHoursStart?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Matches(TIME_OF_DAY, { message: 'workingHoursEnd must be HH:MM' })
  workingHoursEnd?: string;

  @IsOptional()
  @Transform(trimIfString)
  @Length(1, 60)
  timezone?: string;

  @IsOptional()
  @IsIn([...SLA_SOURCE_TYPES])
  sourceType?: (typeof SLA_SOURCE_TYPES)[number];

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Length(1, 300)
  sourceReference?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Length(1, 300)
  sourceDocument?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Length(1, 300)
  sourceSection?: string;

  @IsOptional()
  @IsISO8601()
  effectiveTo?: string;

  @IsOptional()
  @IsBoolean()
  escalationEnabled?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0.01)
  @Max(1)
  warningThreshold?: number;
}

export class ListSlaPoliciesDto {
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Length(2, 100)
  processType?: string;

  @IsOptional()
  @IsIn([...SLA_POLICY_STATUSES])
  status?: (typeof SLA_POLICY_STATUSES)[number];
}

export class CreateSlaHolidayDto {
  /** A whole non-working day, `YYYY-MM-DD`. Not a timestamp: a holiday is a
   * day in the policy's timezone, not an instant. */
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'observedOn must be a YYYY-MM-DD date',
  })
  // AND a day that exists. The regex above accepts `2026-02-30`, which
  // `new Date` silently rolls forward to 2 March — so a holiday would be stored
  // on a day nobody typed, and every business-day deadline in the office would
  // count against the wrong date. `2026-13-01` and `2032-04-00` are worse-looking
  // and less dangerous: they produce an Invalid Date and a 500, which somebody
  // reports. See `is-calendar-date.validator.ts`.
  @IsCalendarDate()
  observedOn!: string;

  @Transform(trimIfString)
  @IsString()
  @Length(2, 200)
  name!: string;

  /** Omitted = applies to every calendar. */
  @IsOptional()
  @IsIn([...SLA_CALENDAR_TYPES])
  calendarType?: (typeof SLA_CALENDAR_TYPES)[number];
}

export class PauseSlaTimerDto {
  /** Mandatory: a stopped compliance clock with no stated basis is
   * indistinguishable from one somebody forgot to restart. */
  @Transform(trimIfString)
  @Length(10, 1000, {
    message: 'reason must explain why the SLA clock is being paused',
  })
  reason!: string;
}

/** The source/citation fields ONLY, behind `sla.policy.regulatory`. Split from
 * `UpdateSlaPolicyDto` so the authority to declare an SLA legally required is
 * a different route, not a different branch inside one handler. */
/**
 * A moving public holiday, entered from the year's official announcement.
 *
 * There is no `days` field and never should be: how long an occasion runs is a fact
 * about the occasion (Eid al-Adha is five days), not something a caller supplies — a
 * request that could say four would let a five-day Eid be entered short.
 */
export class AddMovingHolidayDto {
  @IsString()
  @Length(1, 60)
  occasionKey!: string;

  /** The first day, `YYYY-MM-DD`. A whole day, not an instant. */
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'startDate must be a YYYY-MM-DD date',
  })
  @IsCalendarDate()
  startDate!: string;
}

export class UpdateSlaPolicySourceDto {
  @IsIn([...SLA_SOURCE_TYPES])
  sourceType!: (typeof SLA_SOURCE_TYPES)[number];

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Length(1, 300)
  sourceReference?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Length(1, 300)
  sourceDocument?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Length(1, 300)
  sourceSection?: string;
}
