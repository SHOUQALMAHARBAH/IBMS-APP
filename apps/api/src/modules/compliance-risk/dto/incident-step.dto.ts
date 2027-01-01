import { IsIn, IsISO8601, IsString, Length } from 'class-validator';
import { Transform } from 'class-transformer';
import { trimIfString } from '../../../common/dto.util';
import { DECLARATION_REASON_MIN_LENGTH } from '../../../common/declaration-reason';
import { NoLongDigitRun } from '../../../common/no-long-digit-run.validator';

/** PRIV-SOP-09 step 5 — the way in was found and shut. */
export class RecordIncidentEradicationDto {
  @Transform(trimIfString)
  @IsString()
  @Length(DECLARATION_REASON_MIN_LENGTH, 4000)
  @NoLongDigitRun()
  eradicationNote!: string;
}

export const INCIDENT_TOLD_INSIDE = ['OFFICER', 'TECHNICAL'] as const;

/** PRIV-FRM-06 § IV — when the officer, or the technical side, was told. */
export class RecordIncidentToldInsideDto {
  @IsIn(INCIDENT_TOLD_INSIDE)
  toldWhom!: (typeof INCIDENT_TOLD_INSIDE)[number];

  @IsISO8601()
  toldAt!: string;
}
