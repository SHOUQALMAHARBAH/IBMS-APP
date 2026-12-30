import { IsString, Length } from 'class-validator';
import { NoLongDigitRun } from '../../../common/no-long-digit-run.validator';

/** M04 — `POST /dsr/:id/partially-fulfil` (`dsr.handle`),
 * `IN_PROGRESS -> PARTIALLY_FULFILLED`. Both fields mandatory — the model's
 * own field pairing for exactly this outcome (a Deletion request that
 * cannot fully complete because a retention obligation is still open). */
export class PartiallyFulfilDsrDto {
  @IsString()
  @Length(1, 500)
  @NoLongDigitRun()
  retentionScheduleReference!: string;

  @IsString()
  @Length(1, 1000)
  @NoLongDigitRun()
  partialFulfilmentJustification!: string;
}
