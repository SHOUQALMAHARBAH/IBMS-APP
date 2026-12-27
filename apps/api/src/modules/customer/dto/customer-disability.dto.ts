import {
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import {
  DISABILITY_ANSWERS,
  DISABILITY_DURATIONS,
  type DisabilityAnswer,
  type DisabilityDuration,
} from '../customer-disability.config';

export class RecordDisabilityDto {
  @IsIn(DISABILITY_ANSWERS)
  answer: DisabilityAnswer;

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
