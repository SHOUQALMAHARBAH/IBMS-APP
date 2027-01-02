import { IsBoolean, IsIn, IsOptional, IsString, Length } from 'class-validator';
import { Transform } from 'class-transformer';
import { trimIfString } from '../../../common/dto.util';
import { DECLARATION_REASON_MIN_LENGTH } from '../../../common/declaration-reason';
import { NoLongDigitRun } from '../../../common/no-long-digit-run.validator';

/**
 * Process 55 — `POST /incidents/:id/classify` (`incident.classify`). Must
 * be a Data Protection Officer specifically (checked in the service, not
 * just the coarse permission — `incident.classify` is ALSO held by
 * Executive Management, whose distinct role is the separate co-sign step).
 */
export class ClassifyIncidentDto {
  @IsIn(['MATERIAL', 'NON_MATERIAL'], {
    message: 'classification must be MATERIAL or NON_MATERIAL',
  })
  classification!: 'MATERIAL' | 'NON_MATERIAL';

  /** PRIV-SOP-09, exception 2 — nobody is sure, so it stands as MATERIAL and may be settled later. */
  @IsOptional()
  @IsBoolean()
  inDoubt?: boolean;

  /** Asked of the lighter answer; the service refuses it without one. */
  @IsOptional()
  @Transform(trimIfString)
  @IsString()
  @Length(DECLARATION_REASON_MIN_LENGTH, 2000)
  @NoLongDigitRun()
  reason?: string;
}
