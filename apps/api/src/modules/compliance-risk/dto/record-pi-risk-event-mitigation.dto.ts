import { IsString, Length } from 'class-validator';
import { Transform } from 'class-transformer';
import { trimIfString } from '../../../common/dto.util';
import { NoLongDigitRun } from '../../../common/no-long-digit-run.validator';

/**
 * Process 54 — `POST /pi-risk-events/:id/mitigation` (`pi-policy.manage` /
 * Compliance). Sets or updates the mitigation action recorded against a PI
 * risk event — full-replace, the `RecordPiClaimsHistoryDto` shape.
 */
export class RecordPiRiskEventMitigationDto {
  @Transform(trimIfString)
  @IsString()
  @Length(1, 2000)
  @NoLongDigitRun()
  mitigationAction!: string;
}
