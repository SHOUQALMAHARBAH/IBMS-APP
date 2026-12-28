import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import {
  DISABILITY_ANSWERS,
  DISABILITY_DURATIONS,
  DISABILITY_TYPES,
  type DisabilityAnswer,
  type DisabilityDuration,
  type DisabilityType,
} from '../customer-disability.config';

export class RecordDisabilityDto {
  @IsIn(DISABILITY_ANSWERS)
  answer: DisabilityAnswer;

  /** One or more with `RECORDED`, and none otherwise; the service says which. */
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(DISABILITY_TYPES.length)
  @IsIn(DISABILITY_TYPES, { each: true })
  kinds?: DisabilityType[];

  /** Required with a disability and meaningless without one; the service says which. */
  @IsOptional()
  @IsIn(DISABILITY_DURATIONS)
  duration?: DisabilityDuration;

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
