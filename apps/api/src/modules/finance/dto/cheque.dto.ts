import {
  IsIn,
  IsInt,
  IsOptional,
  IsUUID,
  Length,
  Matches,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { IntersectionType } from '@nestjs/swagger';
import {
  emptyStringToUndefined,
  MONEY_STRING,
  trimIfString,
  trimmedOrUndefined,
} from '../../../common/dto.util';
import { DAY } from '../money-day';
import { ExchangeRateDto, OtherCurrencyDto } from './other-currency.dto';
import { MoneyDeclarationDto } from './money-declaration.dto';

import { CHEQUE_LIST_STATES, type ChequeListState } from '../cheque.config';
const dayMessage = (field: string) => ({
  message: `${field} must be a calendar date, YYYY-MM-DD`,
});

export class RecordChequeDto extends IntersectionType(
  MoneyDeclarationDto,
  OtherCurrencyDto,
) {
  @IsIn(['INCOMING', 'OUTGOING'])
  direction!: 'INCOMING' | 'OUTGOING';

  @Transform(trimIfString)
  @Length(1, 60)
  chequeNumber!: string;

  @Transform(trimIfString)
  @Length(2, 120)
  bankName!: string;

  @Transform(trimIfString)
  @ValidateIf((o: RecordChequeDto) => !o.currency || o.currency === 'JOD')
  @Matches(MONEY_STRING, {
    message: 'amount must be a decimal amount with at most 3 places',
  })
  /** In dinars. Of a cheque in another currency it is worked out, at the rate of the day it was taken. */
  amount?: string;

  @Transform(trimIfString)
  @Matches(DAY, dayMessage('dueDate'))
  dueDate!: string;

  /** The day it was received, or written. */
  @Transform(trimIfString)
  @Matches(DAY, dayMessage('occurredOn'))
  occurredOn!: string;

  /** Who drew a cheque that was received; who a written one is payable to. */
  @Transform(trimIfString)
  @Length(2, 200)
  holderName!: string;

  /** For one received: the instalment it pays, which names its customer. */
  @ValidateIf((o: RecordChequeDto) => o.direction === 'INCOMING')
  @IsUUID()
  instalmentId?: string;

  /** For one written: the insurer it goes to, or the customer, or a partner broker. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  insurerId?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  customerId?: string;

  /** Or another broker, for his share of a commission (module 13 part 2). */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  partnerId?: string;

  /** Its picture, uploaded first. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  paperId?: string;
}

/** The rate is asked of a cheque in another currency when the bank collects it: that day's, and not the first. */
export class ChequeStepDto extends ExchangeRateDto {
  @IsIn([
    'DEPOSITED',
    'COLLECTED',
    'RETURNED',
    'HANDED_OVER',
    'CASHED',
    'VOIDED',
  ])
  to!:
    | 'DEPOSITED'
    | 'COLLECTED'
    | 'RETURNED'
    | 'HANDED_OVER'
    | 'CASHED'
    | 'VOIDED';

  @Transform(trimIfString)
  @Matches(DAY, dayMessage('occurredOn'))
  occurredOn!: string;

  /** Why the bank returned it. */
  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Length(2, 500)
  reason?: string;
}

export class ChequeInstalmentsQueryDto {
  @IsUUID()
  customerId!: string;
}

export class ChequesQueryDto {
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsIn(['INCOMING', 'OUTGOING'])
  direction?: 'INCOMING' | 'OUTGOING';

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsIn(CHEQUE_LIST_STATES)
  state?: ChequeListState;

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
}
