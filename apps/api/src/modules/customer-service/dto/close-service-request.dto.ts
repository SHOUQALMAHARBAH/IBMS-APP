import { Transform } from 'class-transformer';
import { MaxLength, MinLength } from 'class-validator';
import { trimIfString } from '../../../common/dto.util';
import { NoLongDigitRun } from '../../../common/no-long-digit-run.validator';

/**
 * Process 41 — the body for both `POST /service-requests/:id/fulfil` and
 * `POST /service-requests/:id/cancel`. `outcomeNote` is mandatory (what was
 * done / why cancelled) and logged verbatim — a Confidential-tier business
 * note; `@Matches` keeps a full account / card number out of it (Process 38's
 * `PaymentChannel` is where that data lives).
 */
export class CloseServiceRequestDto {
  @Transform(trimIfString)
  @MinLength(3)
  @MaxLength(2000)
  @NoLongDigitRun()
  outcomeNote!: string;
}
