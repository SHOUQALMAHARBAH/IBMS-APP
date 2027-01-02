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
import { MoneyDeclarationDto } from './money-declaration.dto';

const dayMessage = (field: string) => ({
  message: `${field} must be a calendar date, YYYY-MM-DD`,
});

export class UnpaidPremiumsQueryDto {
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsIn(['owed', 'carried', 'waiting', 'closed'])
  state?: 'owed' | 'carried' | 'waiting' | 'closed';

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

export class DirectPaymentDto {
  /** What he paid the insurer: all that is left of the instalment where it is not said. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Matches(MONEY_STRING, { message: 'amount must be an amount of money' })
  amount?: string;

  @Transform(trimIfString)
  @Matches(DAY, dayMessage('paidOn'))
  paidOn!: string;

  /** The insurer's own receipt number. */
  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Length(1, 120)
  reference?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  paperId?: string;
}

export class NonPaymentNoticeDto {
  @Transform(trimIfString)
  @Matches(DAY, dayMessage('toldOn'))
  toldOn!: string;

  @IsUUID()
  paperId!: string;
}

export class CarryUnpaidDto extends MoneyDeclarationDto {
  @IsIn(['OFFICE_DEBT', 'SET_AGAINST_COMMISSION'])
  way!: 'OFFICE_DEBT' | 'SET_AGAINST_COMMISSION';

  @Transform(trimIfString)
  @Matches(DAY, dayMessage('occurredOn'))
  occurredOn!: string;
}

export class RequestDebtClosureDto {
  @Transform(trimIfString)
  @Length(10, 1000)
  reason!: string;
}

export class DecideDebtClosureDto {
  @IsIn(['APPROVED', 'REFUSED'])
  decision!: 'APPROVED' | 'REFUSED';

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Length(10, 1000)
  decisionReason?: string;

  /** Decision 211 and 126 — the reason an office of combined duties writes. */
  @IsOptional()
  @Transform(trimmedOrUndefined)
  @IsString()
  @MaxLength(2000)
  combinedDutyReason?: string;
}
