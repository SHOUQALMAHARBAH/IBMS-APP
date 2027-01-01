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
  trimIfString,
  trimmedOrUndefined,
} from '../../../common/dto.util';
import { DECLARATION_REASON_MIN_LENGTH } from '../../../common/declaration-reason';
import { DAY } from '../money-day';

export class VoucherCancellationsQueryDto {
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsIn(['waiting', 'answered'])
  state?: 'waiting' | 'answered';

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

  /** One request by itself, whatever page of the list it stands on. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  only?: string;
}

export class RequestVoucherCancellationDto {
  @Transform(trimIfString)
  @Length(DECLARATION_REASON_MIN_LENGTH, 1000)
  reason!: string;
}

export class DecideVoucherCancellationDto {
  @IsIn(['APPROVED', 'REFUSED'])
  decision!: 'APPROVED' | 'REFUSED';

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Length(DECLARATION_REASON_MIN_LENGTH, 1000)
  decisionReason?: string;

  /** The reason an office of combined duties writes. */
  @IsOptional()
  @Transform(trimmedOrUndefined)
  @IsString()
  @MaxLength(2000)
  combinedDutyReason?: string;
}

export class PremiumToOfficeDto {
  /** The day the money moved between the two accounts. */
  @Transform(trimIfString)
  @Matches(DAY, { message: 'occurredOn must be a calendar date, YYYY-MM-DD' })
  occurredOn!: string;

  /** The bank's own reference of that transfer. */
  @Transform(trimIfString)
  @Length(1, 120)
  reference!: string;
}
