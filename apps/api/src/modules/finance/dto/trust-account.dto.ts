import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import {
  emptyStringToUndefined,
  MONEY_STRING,
  trimIfString,
  trimmedOrUndefined,
} from '../../../common/dto.util';
import { PAYMENT_MEANS } from '../payment-means';
import { DAY } from '../money-day';

/** The day-by-day shape every act of this file repeats. */
const dayMessage = (field: string) => ({
  message: `${field} must be a calendar date, YYYY-MM-DD`,
});

export class OpenTrustAccountDto {
  @Transform(trimIfString)
  @Length(2, 120)
  bankName!: string;

  /** The whole number, stored encrypted; only its last four are ever shown. Spaces are taken out. */
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string'
      ? value.replace(/[\s\u200E\u200F-]/g, '').toUpperCase()
      : value,
  )
  @IsString()
  @Length(1, 60)
  iban!: string;

  @Transform(trimIfString)
  @Matches(DAY, dayMessage('openedOn'))
  openedOn!: string;

  @IsIn(['GENERAL', 'LIFE', 'BOTH'])
  serves!: 'GENERAL' | 'LIFE' | 'BOTH';
}

export class CloseTrustAccountDto {
  @Transform(trimIfString)
  @Matches(DAY, dayMessage('closedOn'))
  closedOn!: string;
}

/** Money in or out of the trust account that is neither a premium, a refund nor a claim. */
export class OtherMovementDto {
  /** `true` when it came into the trust account. */
  @IsBoolean()
  into!: boolean;

  /** Named when the money is an insurer's; left out for a declared purpose of the office's. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  insurerId?: string;

  @IsIn(['GENERAL', 'LIFE'])
  series!: 'GENERAL' | 'LIFE';

  @Transform(trimIfString)
  @Matches(MONEY_STRING, {
    message: 'amount must be a decimal amount with at most 3 places',
  })
  amount!: string;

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

  /** Art. 15/ك — what it is for, in the office's own words. */
  @Transform(trimIfString)
  @Length(10, 1000)
  reason!: string;

  /** A person said this is another movement, not the same one pressed twice. */
  @IsOptional()
  @IsBoolean()
  anotherPayment?: boolean;
}

/** Owner decision 252/3 — the bank turned a currency the trust account holds into dinars. */
export class CurrencyExchangeDto {
  @IsIn(['GENERAL', 'LIFE'])
  series!: 'GENERAL' | 'LIFE';

  @Matches(/^[A-Z]{3}$/, { message: 'currency must be a 3-letter code' })
  currency!: string;

  @Transform(trimIfString)
  @Matches(MONEY_STRING, {
    message: 'currencyAmount must be a decimal amount with at most 3 places',
  })
  currencyAmount!: string;

  /** What the bank put in the account for it. */
  @Transform(trimIfString)
  @Matches(MONEY_STRING, {
    message: 'dinars must be a decimal amount with at most 3 places',
  })
  dinars!: string;

  @Transform(trimIfString)
  @Matches(DAY, dayMessage('occurredOn'))
  occurredOn!: string;

  /** The bank's own, once: it is what tells a repeat from a second exchange. */
  @Transform(trimIfString)
  @Length(1, 120)
  reference!: string;
}

export class LedgerQueryDto {
  @IsIn(['CUSTOMER', 'INSURER'])
  holder!: 'CUSTOMER' | 'INSURER';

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

export class PartyLedgerQueryDto {
  @IsIn(['CUSTOMER', 'INSURER', 'OFFICE'])
  holder!: 'CUSTOMER' | 'INSURER' | 'OFFICE';

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  partyId?: string;
}

export class VouchersQueryDto {
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsIn(['RECEIPT', 'PAYMENT'])
  book?: 'RECEIPT' | 'PAYMENT';

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsIn(['GENERAL', 'LIFE'])
  series?: 'GENERAL' | 'LIFE';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2200)
  year?: number;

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

/** One line of a statement typed by the employee, for a file that is a PDF or a picture. */
export interface TypedStatementLine {
  bookedOn: string;
  amount: string;
  reference?: string;
  description?: string;
}

/** Multipart: every value arrives as text beside the file. */
export class UploadStatementDto {
  @Transform(trimIfString)
  @Matches(DAY, dayMessage('periodFrom'))
  periodFrom!: string;

  @Transform(trimIfString)
  @Matches(DAY, dayMessage('periodTo'))
  periodTo!: string;

  /** An account may stand below zero, so a minus is allowed. */
  @Transform(trimIfString)
  @Matches(/^-?\d{1,15}(\.\d{1,3})?$/, {
    message: 'openingBalance must be a decimal amount with at most 3 places',
  })
  openingBalance!: string;

  @Transform(trimIfString)
  @Matches(/^-?\d{1,15}(\.\d{1,3})?$/, {
    message: 'closingBalance must be a decimal amount with at most 3 places',
  })
  closingBalance!: string;

  /** The typed lines as JSON, read only where the file itself is not (a PDF, a picture). */
  @IsOptional()
  @Transform(trimmedOrUndefined)
  @IsString()
  @Length(2, 1_000_000)
  typedLines?: string;
}

export class MatchLineDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @IsUUID(undefined, { each: true })
  voucherIds!: string[];

  /** Asked for when a difference is open about the line: matching it closes that difference. */
  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Length(10, 1000)
  reason?: string;
}

export class DifferencesQueryDto {
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsIn(['open', 'closed'])
  state?: 'open' | 'closed';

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

export class CloseDifferenceDto {
  @Transform(trimIfString)
  @Length(10, 1000)
  reason!: string;
}
