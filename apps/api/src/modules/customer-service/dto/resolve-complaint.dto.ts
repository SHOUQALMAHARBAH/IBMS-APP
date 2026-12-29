import { MaxLength, MinLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { trimIfString } from '../../../common/dto.util';
import { NoLongDigitRun } from '../../../common/no-long-digit-run.validator';

/** Process 42 — `POST /complaints/:id/resolve`. `resolution` is mandatory
 * (what was concluded / offered) and logged verbatim; the closure sign-off
 * (`complaint.close` / MANAGER) then reviews it. */
export class ResolveComplaintDto {
  @Transform(trimIfString)
  @MinLength(10)
  @MaxLength(5000)
  @NoLongDigitRun()
  resolution!: string;
}
