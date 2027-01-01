import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsOptional,
  IsUUID,
  Length,
  Matches,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { emptyStringToUndefined, trimIfString } from '../../../common/dto.util';
import { OtherCurrencyDto } from './other-currency.dto';
import { OUTGOING_PAYMENT_MEANS } from '../payment-means';

/** More instalments than this on one transfer is a mistaken entry. */
export const MAX_INSTALMENTS_ON_A_TRANSFER = 200;

/**
 * Module 8 — one transfer to an insurer (owner decision 241/3; part 3 item 8). The amount is
 * derived — what is left of the insurer's share of each instalment named — so the only inputs are
 * WHICH instalments it covers, the real day the money left, and the transfer's own reference.
 */
export class InsurerTransferDto extends OtherCurrencyDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_INSTALMENTS_ON_A_TRANSFER)
  @IsUUID(undefined, { each: true })
  instalmentIds!: string[];

  /** The day the transfer was really made, `YYYY-MM-DD`, on the office's calendar. Never a day
   * still to come, and never before an instalment it covers was collected. */
  @Transform(trimIfString)
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'transferredOn must be a calendar date, YYYY-MM-DD',
  })
  transferredOn!: string;

  /** The transfer's own reference at the bank. Once for an insurer: it is what tells a repeat from
   * a second transfer, and what the bank statement is matched by. */
  @Transform(trimIfString)
  @Length(1, 120, {
    message: 'reference is required — the reference of the transfer itself',
  })
  reference!: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsIn([...OUTGOING_PAYMENT_MEANS])
  means?: string;

  /** Process 38 — the approved insurer `PaymentChannel` the funds went out on. Optional. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  paymentChannelId?: string;
}
