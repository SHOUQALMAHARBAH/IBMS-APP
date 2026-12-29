import {
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { emptyStringToUndefined, trimIfString } from '../../../common/dto.util';

/**
 * The shape the database accepts for an id. ⛔ Not `@IsUUID()`: that also checks the VERSION
 * digit, which a fixed seed id does not carry, so it refuses a record the picker just offered.
 */
const ID_SHAPE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const AML_OFFICER_ROLES = ['OFFICER', 'DEPUTY'] as const;

/** Multipart: every field arrives as text, and the one optional file is the non-objection. */
export class DesignateOfficerDto {
  @IsIn(AML_OFFICER_ROLES)
  role!: (typeof AML_OFFICER_ROLES)[number];

  @Matches(ID_SHAPE)
  userId!: string;

  @IsISO8601({ strict: true })
  startedOn!: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsISO8601({ strict: true })
  cbjNonObjectionOn?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsISO8601({ strict: true })
  unitNotifiedOn?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsISO8601({ strict: true })
  cbjNotifiedOn?: string;
}

/** The later facts of a designation. Only what is sent is written; nothing is cleared. */
export class UpdateOfficerDto {
  /** The `updatedAt` of the designation AS THE EDITOR OPENED IT — the save lands only on it. */
  @IsISO8601({ strict: true })
  expectedUpdatedAt!: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsISO8601({ strict: true })
  cbjNonObjectionOn?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsISO8601({ strict: true })
  unitNotifiedOn?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsISO8601({ strict: true })
  cbjNotifiedOn?: string;

  /** Ends a holder with no successor named. The office then declares the role vacant. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsISO8601({ strict: true })
  endedOn?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsISO8601({ strict: true })
  endNonObjectionOn?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsISO8601({ strict: true })
  endUnitNotifiedOn?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsISO8601({ strict: true })
  endCbjNotifiedOn?: string;
}

/** Multipart: the assessment's own file is REQUIRED and is checked by the service. */
export class RecordAssessmentDto {
  @IsISO8601({ strict: true })
  periodFrom!: string;

  @IsISO8601({ strict: true })
  periodTo!: string;

  @Transform(trimIfString)
  @IsString()
  @Length(1, 200)
  approvedByName!: string;

  @IsISO8601({ strict: true })
  approvedOn!: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsISO8601({ strict: true })
  submittedOn?: string;
}

export class RecordAssessmentSubmissionDto {
  @IsISO8601({ strict: true })
  submittedOn!: string;
}

/**
 * An employee's report to the notification officer. The description's floor is the SERVICE's,
 * so a short one is answered by a refusal that says what to write rather than a field rule.
 */
export class CreateSuspicionReportDto {
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Matches(ID_SHAPE)
  customerId?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(200)
  subjectName?: string;

  @IsString()
  @MaxLength(5000)
  description!: string;
}

export const SUSPICION_LIST_STATES = [
  'awaiting',
  'decided',
  'keeping',
] as const;

export class SuspicionListQuery {
  /** Absent: every report. Otherwise the ones awaiting a decision, the ones decided, or the ones that keep a
   * former customer's file past its five years (module 11, for the officer alone). */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsIn(SUSPICION_LIST_STATES)
  state?: (typeof SUSPICION_LIST_STATES)[number];

  /** Pages are counted from ZERO, as everywhere in this api. */
  @IsOptional()
  @Transform(({ value }) => (value === undefined ? undefined : Number(value)))
  @IsInt()
  page?: number;

  @IsOptional()
  @Transform(({ value }) => (value === undefined ? undefined : Number(value)))
  @IsInt()
  pageSize?: number;
}

export const SUSPICION_DECISIONS = ['NOTIFY_UNIT', 'FILED'] as const;

export class DecideSuspicionReportDto {
  @IsIn(SUSPICION_DECISIONS)
  decision!: (typeof SUSPICION_DECISIONS)[number];

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  reason?: string;
}

/** Multipart: when and how the Unit was notified; the one optional file is the filled form. */
export class RecordUnitNoticeDto {
  @IsISO8601({ strict: true })
  notifiedAt!: string;

  /** By which means, and by whom — free text, as the Unit decides its own means. */
  @IsString()
  @MaxLength(300)
  notifiedBy!: string;
}
