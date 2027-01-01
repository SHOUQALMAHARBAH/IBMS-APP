import {
  ClaimNoticeChannel,
  PolicyEndNoticeKind,
  RenewalLostReason,
  RenewalOutcome,
  RenewalStatementKind,
} from '@ibms/db';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { emptyStringToUndefined, trimIfString } from '../../../common/dto.util';
import { IsMoneyString } from '../../../common/is-money-string.validator';
import { NoLongDigitRun } from '../../../common/no-long-digit-run.validator';
import { RENEWAL_NOTE_MIN_LENGTH } from '../renewal-rules.config';

/** A calendar day, `YYYY-MM-DD`. */
const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** The shape the database accepts for an id: a fixed seed id has no version digit. */
const ID_SHAPE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** MODULE 18 ITEM 2 — the office's own window for one line. */
export class SetRenewalWindowLineDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(365)
  daysBeforeEnd!: number;
}

/** MODULE 18 ITEM 4 — the insurer's renewal notice, as it arrived. */
export class RecordInsurerRenewalNoticeDto {
  @Matches(DAY)
  @IsDateString({ strict: true })
  receivedOn!: string;

  @IsBoolean()
  wishesToRenew!: boolean;

  /** The terms the insurer offers, where it offers any. With no premium, no terms are kept. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsMoneyString()
  premium?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsMoneyString()
  deductible?: string;

  @IsOptional()
  @IsObject()
  sumsInsured?: Record<string, string>;

  @IsOptional()
  @IsObject()
  limits?: Record<string, string>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @ArrayMaxSize(100)
  namedPerils?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @ArrayMaxSize(100)
  extensions?: string[];

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(2000)
  @NoLongDigitRun()
  exclusions?: string;

  /** The answer of `POST /papers`, where the notice itself was sent. Optional. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Matches(ID_SHAPE)
  paperId?: string;
}

/** MODULE 18 ITEM 5 — what the customer was told about the end of his policy, how and when. */
export class RecordPolicyEndNoticeDto {
  @IsEnum(PolicyEndNoticeKind)
  kind!: PolicyEndNoticeKind;

  @Matches(DAY)
  @IsDateString({ strict: true })
  toldOn!: string;

  @IsEnum(ClaimNoticeChannel)
  channel!: ClaimNoticeChannel;
}

/** OWNER DECISION 243/2 — the ready message for one of the two notices. */
export class PolicyEndMessageQueryDto {
  @IsEnum(PolicyEndNoticeKind)
  kind!: PolicyEndNoticeKind;
}

/** The message as the employee left it. Its subject is ours and is not sent. */
export class SendPolicyEndMessageDto {
  @IsEnum(PolicyEndNoticeKind)
  kind!: PolicyEndNoticeKind;

  @Transform(trimIfString)
  @IsString()
  @MinLength(20)
  @MaxLength(4000)
  body!: string;

  /** The last one may have reached the customer, and the employee sends it again knowing that. */
  @IsOptional()
  @IsBoolean()
  evenIfArrived?: boolean;
}

/** OWNER DECISION 243/3 — a statement made by mistake is withdrawn, with a written reason. */
export class WithdrawRenewalStatementDto {
  @IsEnum(RenewalStatementKind)
  kind!: RenewalStatementKind;

  @Transform(trimIfString)
  @IsString()
  @MinLength(RENEWAL_NOTE_MIN_LENGTH)
  @MaxLength(1000)
  @NoLongDigitRun()
  reason!: string;
}

/**
 * MODULE 18 ITEM 6 — the three facts art. 29/ج counts from. A field left out is kept; one sent as
 * `null` is cleared.
 */
export class RecordRenewalRequestDto {
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Matches(DAY)
  @IsDateString({ strict: true })
  requestedOn?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Matches(DAY)
  @IsDateString({ strict: true })
  reachedInsurerOn?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsIn(['ACCEPTED', 'REFUSED'])
  answer?: 'ACCEPTED' | 'REFUSED' | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Matches(DAY)
  @IsDateString({ strict: true })
  answeredOn?: string | null;

  @IsOptional()
  @IsBoolean()
  agreedOtherwise?: boolean;
}

/** MODULE 18 ITEM 8 — how the renewal ended. */
export class RecordRenewalOutcomeDto {
  @IsIn(['RENEWED', 'LOST', 'NOT_WANTED'])
  outcome!: 'RENEWED' | 'LOST' | 'NOT_WANTED';

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsEnum(RenewalLostReason)
  reason?: RenewalLostReason;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(1000)
  @NoLongDigitRun()
  note?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(1000)
  @NoLongDigitRun()
  notRemarketedReason?: string;
}

/** MODULE 18 ITEM 10 — the work list. Pages are counted from zero. */
export class RenewalWorkQueryDto {
  @IsOptional()
  @IsIn(['open', 'ended'])
  view?: 'open' | 'ended';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  pageSize?: number;

  @IsOptional()
  @Matches(ID_SHAPE)
  customerId?: string;

  @IsOptional()
  @Matches(ID_SHAPE)
  insurerId?: string;

  @IsOptional()
  @Matches(ID_SHAPE)
  insuranceLineId?: string;

  @IsOptional()
  @Matches(ID_SHAPE)
  officeInsuranceLineId?: string;

  @IsOptional()
  @Matches(ID_SHAPE)
  responsibleUserId?: string;

  /** `NONE` — ended before module 18 recorded how. */
  @IsOptional()
  @IsIn([...Object.values(RenewalOutcome), 'NONE'])
  outcome?: RenewalOutcome | 'NONE';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2200)
  year?: number;
}

export class RenewalRateQueryDto {
  @IsIn(['line', 'insurer', 'employee'])
  by!: 'line' | 'insurer' | 'employee';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2200)
  year?: number;
}
