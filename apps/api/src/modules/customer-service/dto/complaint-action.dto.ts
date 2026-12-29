import { MaxLength, MinLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { trimIfString } from '../../../common/dto.util';
import { NoLongDigitRun } from '../../../common/no-long-digit-run.validator';

/** Process 42 — `POST /complaints/:id/actions`. Appends a `ComplaintAction`
 * (what was done) while the complaint is open. Logged verbatim. */
export class ComplaintActionDto {
  @Transform(trimIfString)
  @MinLength(3)
  @MaxLength(2000)
  @NoLongDigitRun()
  actionText!: string;
}
