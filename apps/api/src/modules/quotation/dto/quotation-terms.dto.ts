import {
  ArrayMaxSize,
  IsArray,
  IsISO8601,
  ValidateNested,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { emptyStringToUndefined } from '../../../common/dto.util';
import { IsMoneyString } from '../../../common/is-money-string.validator';
import {
  MAX_BI_PERIOD_MONTHS,
  MIN_BI_PERIOD_MONTHS,
} from '../quotation.config';

/** The quote terms an insurer sends — shared by `POST /quotations`
 * (capture, a version-1 row) and `POST /quotations/:id/revise` (a new
 * version). Every monetary field is a fils-precision decimal string
 * (`MONEY_STRING`, carried by `@IsMoneyString` so the web can reach owner
 * decision 172's sentence #10), quantized + range-checked in `quotation.config.ts`'s
 * `normalizeQuotationTerms`; `premium` is the only required one. `limits`
 * is a free-form coverage-limits object (e.g. per-occurrence / aggregate) —
 * stored as opaque JSON, its internal shape is not validated here
 * (README § Known gaps, Part C #13). */
/** One sum insured: what it is a sum of (a code from the list), and the amount. */
export class QuotedSumInsuredDto {
  @IsString()
  @MaxLength(60)
  code!: string;

  @IsMoneyString({
    message:
      'a sum insured must be a decimal string with at most 3 decimal places (fils precision)',
  })
  amount!: string;
}

export class QuotationTermsDto {
  /**
   * 🔴 OWNER DECISION 175 — the three the policy check compares besides the limits. CODES from
   * `coverage-terms.config.ts`; the service refuses one the line's list does not offer.
   */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => QuotedSumInsuredDto)
  sumsInsured?: QuotedSumInsuredDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(80)
  @IsString({ each: true })
  namedPerils?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(80)
  @IsString({ each: true })
  extensions?: string[];

  /** 🔴 OWNER DECISION 218 RULING 5 — the COMPANY's own validity date, `YYYY-MM-DD`. Optional. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsISO8601({ strict: true })
  validUntil?: string;

  /*
   * OWNER DECISION 172 sentence #10 — THE OWNER'S OWN WORKED EXAMPLE.
   *
   * «Ahmad types «ألف» in the premium field» and today sees `premium must be a decimal string with
   * at most 3 decimal places`. `@Matches` cannot reach her sentence: its constraint name is
   * `matches` for all 114 of its uses in this api, so the web could only ever offer the generic
   * format sentence #17. `@IsMoneyString` gives the rule a name of its own, and ⛔ validates the
   * SAME `MONEY_STRING` pattern — so no amount that used to pass is refused. The message below is
   * kept word for word, for the developer and the network tab; ⛔ the screen never shows it.
   */
  @IsMoneyString({
    message:
      'premium must be a decimal string with at most 3 decimal places (fils precision), e.g. "125000.500"',
  })
  premium!: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Matches(/^[A-Za-z]{3}$/, {
    message: 'currency must be a 3-letter code, e.g. "JOD"',
  })
  currency?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsMoneyString({
    message:
      'deductible must be a decimal string with at most 3 decimal places (fils precision)',
  })
  deductible?: string;

  @IsOptional()
  @IsObject()
  limits?: Record<string, unknown>;

  @IsOptional()
  @IsInt()
  @Min(MIN_BI_PERIOD_MONTHS)
  @Max(MAX_BI_PERIOD_MONTHS)
  biPeriodMonths?: number;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsMoneyString({
    message:
      'liabilityLimit must be a decimal string with at most 3 decimal places (fils precision)',
  })
  liabilityLimit?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(4000)
  exclusions?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(4000)
  conditions?: string;

  /** The commission rate the insurer quoted, as a percentage string
   * (`"12.5"`), 0..100, at most 2 decimal places. Captured verbatim —
   * applying it to a premium is Finance's job (#31+). */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Matches(/^\d{1,3}(\.\d{1,2})?$/, {
    message:
      'commissionRatePercent must be a percentage with at most 2 decimal places, e.g. "12.50"',
  })
  commissionRatePercent?: string;
}
