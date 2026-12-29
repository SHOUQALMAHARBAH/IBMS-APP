import { IsString, Length } from 'class-validator';
import { Transform } from 'class-transformer';
import { trimIfString } from '../../../common/dto.util';
import { NoLongDigitRun } from '../../../common/no-long-digit-run.validator';

/**
 * Process 53-54 — `POST /pi-policy/:id/claims-history` (`pi-policy.manage` /
 * Compliance). Overwrites a PI policy record's claims-history summary as new
 * claims information comes in — full-replace, not append; the `UPDATE`
 * audit row (before/after) is the history of how the summary changed over
 * time, not a bespoke revision field on the model.
 */
export class RecordPiClaimsHistoryDto {
  @Transform(trimIfString)
  @IsString()
  @Length(1, 4000)
  @NoLongDigitRun()
  claimsHistorySummary!: string;
}
