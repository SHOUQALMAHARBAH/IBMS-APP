import { IsOptional, IsString, Length } from 'class-validator';
import { Transform } from 'class-transformer';
import { trimmedOrUndefined } from '../dto.util';

/** At least this many characters when a reason is written at all. */
export const SCREENING_WARNING_REASON_MIN_LENGTH = 10;

/**
 * MODULE 12 leftovers (owner decision 235/3) — what the employee wrote after being shown that the
 * customer's screening is not valid, sent WITH the operation it concerns: issuing a policy,
 * applying an amendment, paying a refund out.
 *
 * ⛔ OPTIONAL, AND THAT IS THE RULE: the warning never blocks. An operation sent without it is
 * performed exactly as before, and its warning is recorded with no reason.
 */
export class ScreeningWarningReasonDto {
  @IsOptional()
  @Transform(trimmedOrUndefined)
  @IsString()
  @Length(SCREENING_WARNING_REASON_MIN_LENGTH, 2000)
  screeningWarningReason?: string;
}
