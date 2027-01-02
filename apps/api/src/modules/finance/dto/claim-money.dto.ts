import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import {
  emptyStringToUndefined,
  MONEY_STRING,
  trimIfString,
  trimmedOrUndefined,
} from '../../../common/dto.util';
import { DAY } from '../money-day';
import { OUTGOING_PAYMENT_MEANS, PAYMENT_MEANS } from '../payment-means';

const dayMessage = (field: string) => ({
  message: `${field} must be a calendar date, YYYY-MM-DD`,
});

export class ClaimMoneyQueryDto {
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsIn(['expected', 'held', 'done', 'above'])
  state?: 'expected' | 'held' | 'done' | 'above';

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Length(1, 120)
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  pageSize?: number;

  /** One record by itself: the bell opens its form whatever page of the list it stands on. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  only?: string;
}

export class ClaimPaidDirectDto {
  @Transform(trimIfString)
  @Matches(MONEY_STRING, {
    message: 'amount must be a decimal amount with at most 3 places',
  })
  amount!: string;

  @Transform(trimIfString)
  @Matches(DAY, dayMessage('paidOn'))
  paidOn!: string;
}

export class ClaimMoneyReceivedDto {
  @Transform(trimIfString)
  @Matches(MONEY_STRING, {
    message: 'amount must be a decimal amount with at most 3 places',
  })
  amount!: string;

  @Transform(trimIfString)
  @Matches(DAY, dayMessage('receivedOn'))
  receivedOn!: string;

  @IsIn([...PAYMENT_MEANS])
  means!: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Length(1, 120)
  reference?: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Length(1, 120)
  meansParty?: string;

  /** MODULE 4 — why it was received without the claims-collection mandate. Recorded, never required. */
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  mandateReason?: string;
}

/** ط٢٣٥ — the answer to money above the company's decision. «Yes» says why as «no» does. */
export class DecideClaimMoneyAboveDto {
  @IsIn(['APPROVED', 'REFUSED'])
  decision!: 'APPROVED' | 'REFUSED';

  @Transform(trimIfString)
  @Length(10, 1000)
  decisionReason!: string;

  /** The reason an office of combined duties writes. */
  @IsOptional()
  @Transform(trimmedOrUndefined)
  @MaxLength(2000)
  combinedDutyReason?: string;
}

export class ClaimMoneyHandOverDto {
  /** Which part of the money: named where the office holds more than one. */
  @IsOptional()
  @IsUUID()
  partId?: string;

  @Transform(trimIfString)
  @Matches(DAY, dayMessage('handedOverOn'))
  handedOverOn!: string;

  @IsIn([...OUTGOING_PAYMENT_MEANS])
  means!: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Length(1, 120)
  reference?: string;

  /** The proof he signed, uploaded first. */
  @IsUUID()
  paperId!: string;
}
