import { IsIn, IsOptional, IsUUID, Length, Matches } from 'class-validator';
import { Transform } from 'class-transformer';
import { emptyStringToUndefined, trimIfString } from '../../../common/dto.util';
import { OtherCurrencyDto } from './other-currency.dto';
import { OUTGOING_PAYMENT_MEANS } from '../payment-means';

/**
 * Process 32 — what goes to the insurer on ONE instalment of an invoice. The amount (what is left
 * of the insurer's share: premium, tax and fees — module 8, owner decision 241/1) and the insurer
 * are both derived server-side. The inputs are the REAL day of the transfer and its reference
 * (241/3), and optionally the means and the approved channel.
 *
 * Several instalments on one transfer: `POST /insurer-transfers`.
 */
export class RecordRemittanceDto extends OtherCurrencyDto {
  /** Module 7 item 5 — the instalment that is sent. Needed when the invoice has more than one. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  instalmentId?: string;

  /** The day the transfer was really made, `YYYY-MM-DD`. */
  @Transform(trimIfString)
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'transferredOn must be a calendar date, YYYY-MM-DD',
  })
  transferredOn!: string;

  /** The transfer's own reference. */
  @Transform(trimIfString)
  @Length(1, 120, {
    message: 'reference is required — the reference of the transfer itself',
  })
  reference!: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsIn([...OUTGOING_PAYMENT_MEANS])
  means?: string;

  /** Process 38 — the approved insurer `PaymentChannel` the funds went out on.
   * Optional; when set it must be an `active` channel belonging to the policy's
   * insurer. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  paymentChannelId?: string;
}
