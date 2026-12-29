import { DECLARATION_REASON_MIN_LENGTH } from '../../../common/declaration-reason';
import {
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { emptyStringToUndefined, trimIfString } from '../../../common/dto.util';
import {
  SUBMISSION_KINDS,
  TRAINING_KINDS,
  type SubmissionKindName,
  type TrainingKindName,
} from '../regulatory-returns.config';

const ID_SHAPE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Hours to two decimals at most — «1.5», «15», never «1e3». */
const HOURS_SHAPE = /^\d{1,3}(\.\d{1,2})?$/;
const PERCENT_SHAPE = /^\d{1,3}(\.\d{1,2})?$/;

export class YearQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2200)
  year?: number;
}

// ── Part 2 — the training register ──────────────────────────────────────────────────────

export class RecordCourseDto {
  @Matches(ID_SHAPE)
  employeeId!: string;

  @IsIn(TRAINING_KINDS)
  kind!: TrainingKindName;

  @Transform(trimIfString)
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title!: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Transform(trimIfString)
  @IsString()
  @MaxLength(200)
  provider?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsISO8601({ strict: true })
  startsOn?: string;

  @IsISO8601({ strict: true })
  endsOn!: string;

  @Matches(HOURS_SHAPE)
  hours!: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Transform(trimIfString)
  @IsString()
  @MaxLength(2000)
  content?: string;
}

export class WithdrawCourseDto {
  @Transform(trimIfString)
  @IsString()
  @MinLength(DECLARATION_REASON_MIN_LENGTH)
  @MaxLength(500)
  reason!: string;
}

// ── Part 3 item 8 — what was sent ───────────────────────────────────────────────────────

export class RecordSubmissionDto {
  @IsIn(SUBMISSION_KINDS)
  kind!: SubmissionKindName;

  @Type(() => Number)
  @IsInt()
  year!: number;

  @IsISO8601({ strict: true })
  sentOn!: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Transform(trimIfString)
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class SaveYearEndDto {
  @IsInt()
  @Min(1)
  @Max(12)
  month!: number;

  @IsInt()
  @Min(1)
  @Max(31)
  day!: number;
}

// ── Part 3 items 9 and 10 — the statement and concentration ─────────────────────────────

export class StatementRecordsQueryDto {
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2200)
  year!: number;

  @IsOptional()
  @Matches(ID_SHAPE)
  insurerId?: string;

  /** The line's own key as the statement sent it — opaque to the caller. */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  line?: string;

  @IsOptional()
  @IsIn(['GENERAL', 'LIFE', 'UNCLASSIFIED'])
  type?: 'GENERAL' | 'LIFE' | 'UNCLASSIFIED';
}

export class StatementFileQueryDto {
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2200)
  year!: number;

  @IsIn(['xlsx', 'pdf'])
  format!: 'xlsx' | 'pdf';
}

export class SaveConcentrationThresholdDto {
  /** Null clears it: the office then judges no concentration by a percentage. */
  @ValidateIf((_, value) => value !== null)
  @Matches(PERCENT_SHAPE)
  percent!: string | null;
}

export class WriteConcentrationReasonDto {
  @IsInt()
  @Min(2000)
  @Max(2200)
  year!: number;

  @Transform(trimIfString)
  @IsString()
  @MinLength(DECLARATION_REASON_MIN_LENGTH)
  @MaxLength(2000)
  reason!: string;
}

// ── Part 3 item 12 — an insurer's violation ─────────────────────────────────────────────

export class RecordViolationDto {
  @Matches(ID_SHAPE)
  insurerId!: string;

  @IsIn(['LATE_RENEWAL_NOTICE', 'NO_RENEWAL_NOTICE', 'OTHER'])
  kind!: 'LATE_RENEWAL_NOTICE' | 'NO_RENEWAL_NOTICE' | 'OTHER';

  /** MODULE 18 item 4 — the policy the notice was about, where the record came from a renewal. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Matches(ID_SHAPE)
  policyId?: string;

  @Transform(trimIfString)
  @IsString()
  @MinLength(DECLARATION_REASON_MIN_LENGTH)
  @MaxLength(2000)
  event!: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsISO8601({ strict: true })
  contractEndsOn?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsISO8601({ strict: true })
  noticeReceivedOn?: string;

  @IsISO8601({ strict: true })
  knownOn!: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsISO8601({ strict: true })
  reportedOn?: string;
}

export class RecordViolationReportDto {
  @IsISO8601({ strict: true })
  reportedOn!: string;
}

// ── Part 3 item 13 — correspondence with the Central Bank ───────────────────────────────

export class RecordCorrespondenceDto {
  @IsIn(['RECEIVED', 'SENT'])
  direction!: 'RECEIVED' | 'SENT';

  @IsISO8601({ strict: true })
  letterDate!: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Transform(trimIfString)
  @IsString()
  @MaxLength(100)
  referenceNumber?: string;

  @Transform(trimIfString)
  @IsString()
  @MinLength(3)
  @MaxLength(300)
  subject!: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Transform(trimIfString)
  @IsString()
  @MaxLength(4000)
  summary?: string;
}

// ── Part 3 item 14 — the next-day report ────────────────────────────────────────────────

export class DailyReportQueryDto {
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date?: string;
}
