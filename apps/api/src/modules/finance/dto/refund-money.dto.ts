import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsUUID,
  Length,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { IntersectionType } from '@nestjs/swagger';
import { ScreeningWarningReasonDto } from '../../../common/dto/screening-warning-reason.dto';
import {
  emptyStringToUndefined,
  MONEY_STRING,
  trimIfString,
  trimmedOrUndefined,
} from '../../../common/dto.util';
import { DAY } from '../money-day';
import { OtherCurrencyDto } from './other-currency.dto';
import { MoneyDeclarationDto } from './money-declaration.dto';
import { OUTGOING_PAYMENT_MEANS, PAYMENT_MEANS } from '../payment-means';

const dayMessage = (field: string) => ({
  message: `${field} must be a calendar date, YYYY-MM-DD`,
});
const moneyMessage = (field: string) => ({
  message: `${field} must be a decimal amount with at most 3 places`,
});

export class RefundsQueryDto {
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsIn(['to_pay', 'kept', 'paid'])
  state?: 'to_pay' | 'kept' | 'paid';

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

/** The three figures as the insurer's own credit writes them. */
export class InsurerCreditDto extends OtherCurrencyDto {
  @Transform(trimIfString)
  @Matches(MONEY_STRING, moneyMessage('premium'))
  premium!: string;

  @Transform(trimIfString)
  @Matches(MONEY_STRING, moneyMessage('tax'))
  tax!: string;

  @Transform(trimIfString)
  @Matches(MONEY_STRING, moneyMessage('fees'))
  fees!: string;

  @Transform(trimIfString)
  @Matches(DAY, dayMessage('occurredOn'))
  occurredOn!: string;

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
}

export class DisburseRefundDto extends IntersectionType(
  ScreeningWarningReasonDto,
  OtherCurrencyDto,
) {
  /** The day the money really left. */
  @Transform(trimIfString)
  @Matches(DAY, dayMessage('paidOn'))
  paidOn!: string;

  @IsIn([...OUTGOING_PAYMENT_MEANS])
  means!: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Length(1, 120)
  reference?: string;
}

export class KeepRefundDto {
  /** The customer's written consent, uploaded first. */
  @IsUUID()
  paperId!: string;
}

export class UseBalanceDto extends MoneyDeclarationDto {
  @IsUUID()
  invoiceId!: string;

  @IsUUID()
  instalmentId!: string;

  @Transform(trimIfString)
  @Matches(MONEY_STRING, moneyMessage('amount'))
  amount!: string;

  /** A person said this is another payment, not the same one pressed twice. */
  @IsOptional()
  @IsBoolean()
  anotherPayment?: boolean;
}
