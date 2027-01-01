import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import type {
  PrivacyRoundKind,
  PrivacyRoundResult,
  PrivacySampleKind,
} from '@ibms/db';
import {
  emptyStringToUndefined,
  trimmedOrUndefined,
} from '../../../common/dto.util';
import { IsCalendarDate } from '../../../common/is-calendar-date.validator';
import {
  PRIVACY_ROUNDS,
  PRIVACY_SAMPLE_KINDS,
} from '../privacy-program.config';

const ID_SHAPE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ROUND_KINDS = PRIVACY_ROUNDS.map((r) => r.kind);
const RESULTS = ['IN_ORDER', 'FAULT_FOUND'] as const;

class PageDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(10_000)
  page?: number;
}

export class RoundHistoryQueryDto extends PageDto {
  @IsIn(ROUND_KINDS)
  kind!: PrivacyRoundKind;
}

export class RecordRoundDto {
  @IsIn(ROUND_KINDS)
  kind!: PrivacyRoundKind;

  @IsCalendarDate()
  doneOn!: string;

  @Transform(emptyStringToUndefined)
  @IsOptional()
  @Matches(ID_SHAPE)
  branchId?: string;

  @Transform(emptyStringToUndefined)
  @IsOptional()
  @Matches(ID_SHAPE)
  departmentId?: string;

  @IsIn(RESULTS)
  result!: PrivacyRoundResult;

  @Transform(trimmedOrUndefined)
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(2000)
  findings?: string;

  @Transform(trimmedOrUndefined)
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(2000)
  actionTaken?: string;
}

export class SamplesQueryDto extends PageDto {
  @IsIn(PRIVACY_SAMPLE_KINDS)
  kind!: PrivacySampleKind;
}

export class DrawSampleDto {
  @IsIn(PRIVACY_SAMPLE_KINDS)
  kind!: PrivacySampleKind;
}

export class CheckSampleItemDto {
  @IsIn(RESULTS)
  result!: PrivacyRoundResult;

  @Transform(trimmedOrUndefined)
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(2000)
  note?: string;
}
