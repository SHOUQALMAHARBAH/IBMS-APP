import { IsString, Length } from 'class-validator';
import { Transform } from 'class-transformer';
import { trimIfString } from '../../../common/dto.util';
import { DECLARATION_REASON_MIN_LENGTH } from '../../../common/declaration-reason';
import { NoLongDigitRun } from '../../../common/no-long-digit-run.validator';

/**
 * Process 55 — `POST /incidents/:id/close` (`incident.contain`) — backlog
 * #55's first checkbox: "Closed (root cause mandatory)." Required, not
 * optional — the model's own field comment says as much.
 */
export class CloseIncidentDto {
  @Transform(trimIfString)
  @IsString()
  @Length(1, 4000)
  @NoLongDigitRun()
  rootCauseAnalysis!: string;

  /** PRIV-SOP-09 step 10 — what is done so that it does not happen again. */
  @Transform(trimIfString)
  @IsString()
  @Length(DECLARATION_REASON_MIN_LENGTH, 4000)
  @NoLongDigitRun()
  correctiveActions!: string;
}
