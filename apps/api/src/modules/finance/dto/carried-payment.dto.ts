import { Transform } from 'class-transformer';
import { IsIn, IsOptional, Length, Matches, MaxLength } from 'class-validator';
import { trimIfString, trimmedOrUndefined } from '../../../common/dto.util';
import { DAY } from '../money-day';
import { OUTGOING_PAYMENT_MEANS } from '../payment-means';

export class RequestCarriedPaymentDto {
  @Transform(trimIfString)
  @Length(10, 1000)
  reason!: string;
}

export class DecideCarriedPaymentDto {
  @IsIn(['APPROVED', 'REFUSED'])
  decision!: 'APPROVED' | 'REFUSED';

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Length(10, 1000)
  decisionReason?: string;

  /** Decision 211 and 126 — the reason an office of combined duties writes. */
  @IsOptional()
  @Transform(trimmedOrUndefined)
  @MaxLength(2000)
  combinedDutyReason?: string;
}

/** The money left the office's own account: the day, how, and the transfer's own reference. */
export class PayCarriedPremiumDto {
  @Transform(trimIfString)
  @Matches(DAY, { message: 'occurredOn must be a calendar date, YYYY-MM-DD' })
  occurredOn!: string;

  @IsIn([...OUTGOING_PAYMENT_MEANS])
  means!: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Length(1, 200)
  meansParty?: string;

  /** The number of the cheque where it is paid by one. */
  @Transform(trimIfString)
  @Length(1, 120)
  reference!: string;
}
