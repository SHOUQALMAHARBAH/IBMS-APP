import {
  IsBoolean,
  IsOptional,
  IsUUID,
  Length,
  Matches,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { MONEY_STRING, trimIfString } from '../../../common/dto.util';
import { DAY } from '../../finance/money-day';

/** MODULE 9 item 10 — a fee from the customer, with the declaration art. 16/ي/٧ asks for. */
export class RecordCustomerFeeDto {
  @IsUUID()
  policyId!: string;

  @Transform(trimIfString)
  @Matches(MONEY_STRING, { message: 'amount must be an amount of money' })
  amount!: string;

  @Transform(trimIfString)
  @Length(3, 300)
  forWhat!: string;

  @Transform(trimIfString)
  @Matches(DAY, { message: 'agreedOn must be a calendar date, YYYY-MM-DD' })
  agreedOn!: string;

  @IsOptional()
  @Transform(trimIfString)
  @Length(1, 2000)
  declarationReason?: string;

  @IsOptional()
  @IsBoolean()
  declarationAcknowledged?: boolean;
}

export class CustomerFeesQueryDto {
  @IsUUID()
  policyId!: string;
}
