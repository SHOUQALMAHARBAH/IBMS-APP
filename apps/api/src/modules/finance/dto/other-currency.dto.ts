import { IsBoolean, IsOptional, Length, Matches } from 'class-validator';
import { Transform } from 'class-transformer';
import {
  emptyStringToUndefined,
  MONEY_STRING,
  trimIfString,
  trimmedOrUndefined,
} from '../../../common/dto.util';
import { EXCHANGE_RATE } from '../instalments';

/** The rate of a day and where it came from, as a person read it. ⛔ The system fetches none. */
export class ExchangeRateDto {
  /** Dinars for one unit of the currency. */
  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Matches(EXCHANGE_RATE, {
    message: 'exchangeRate must be a decimal with at most 6 places',
  })
  exchangeRate?: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'rateDate must be a calendar date, YYYY-MM-DD',
  })
  rateDate?: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Length(1, 200)
  rateSource?: string;

  /** A person saw that what moved comes to more or less than what it settles, and by how much. */
  @IsOptional()
  @IsBoolean()
  exchangeDifferenceSeen?: boolean;
}

/**
 * Owner decision 252/3 — a payment that was not in dinars. Left out, it was. What it SETTLES is still worked out or
 * typed in dinars; these say what the bank shows.
 */
export class OtherCurrencyDto extends ExchangeRateDto {
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Matches(/^[A-Z]{3}$/, { message: 'currency must be a 3-letter code' })
  currency?: string;

  @IsOptional()
  @Transform(trimIfString)
  @Transform(emptyStringToUndefined)
  @Matches(MONEY_STRING, {
    message: 'currencyAmount must be a decimal amount with at most 3 places',
  })
  currencyAmount?: string;
}
