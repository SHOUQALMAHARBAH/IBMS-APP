import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  DISABILITY_ANSWERS,
  DISABILITY_DURATIONS,
  DISABILITY_TYPES,
  type DisabilityAnswer,
  type DisabilityDuration,
  type DisabilityType,
} from '../customer-disability.config';

export class DisabilityKindDto {
  @IsIn(DISABILITY_TYPES)
  kind: DisabilityType;

  /** Required for each kind; the service says so in words. */
  @IsOptional()
  @IsIn(DISABILITY_DURATIONS)
  duration?: DisabilityDuration;
}

export class RecordDisabilityDto {
  @IsIn(DISABILITY_ANSWERS)
  answer: DisabilityAnswer;

  /** One or more with `RECORDED`, and none otherwise; the service says which. */
  @IsOptional()
  @IsArray()
  @ArrayUnique((entry: DisabilityKindDto) => entry?.kind)
  @ArrayMaxSize(DISABILITY_TYPES.length)
  @ValidateNested({ each: true })
  @Type(() => DisabilityKindDto)
  kinds?: DisabilityKindDto[];

  /** The `updatedAt` the form was opened on; absent when nothing had been recorded. */
  @IsOptional()
  @IsISO8601()
  openedAt?: string;
}

export class UploadMedicalReportDto {
  /** Only to replace the report of a PERMANENT disability, which is never asked for again. */
  @IsOptional()
  @IsString()
  @MaxLength(500)
  correctionReason?: string;
}
