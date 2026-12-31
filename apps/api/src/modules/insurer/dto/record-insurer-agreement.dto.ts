import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
} from 'class-validator';
import {
  COMMISSION_EARNINGS,
  COMMISSION_SETTLEMENT_CYCLES,
  PREMIUM_COLLECTION_BY,
  REMITTANCE_BASES,
} from '../insurer-agreement.config';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * MODULE 5 PART 1 — one version of the office's agreement with an insurer.
 *
 * ## EVERY FIELD IS OPTIONAL, AND THE WHOLE SET IS SENT EVERY TIME
 *
 * Decision 137: no field is mandatory before an office may work with a company. And the body is
 * the COMPLETE terms of the new version, not a patch: a field left out is a term the new version
 * does not carry. That is what makes a version readable on its own — each row of the chain says
 * everything the office had agreed on that day.
 *
 * ## ⛔ `@Min(0)` IS A SANITY CHECK, NOT A MINIMUM, AND `@Max` IS A TYPO GUARD, NOT A CEILING
 *
 * A count of days is not negative; ten years of days is not a term anybody agreed. Neither is a
 * business rule: zero is accepted, and art. 15/ي's remittance ceiling is NOT compared here (it is
 * the provider's legal value, and comparing it is a deadline rule for the module that computes
 * remittance deadlines).
 *
 * ⛔ NO COMMISSION RATE. Not here, not in the response. See `insurer-agreement.config.ts`.
 */
export class RecordInsurerAgreementDto {
  @IsOptional()
  @IsString()
  @Length(1, 60)
  agreementReference?: string;

  @IsOptional()
  @Matches(DAY)
  startsOn?: string;

  @IsOptional()
  @Matches(DAY)
  endsOn?: string;

  @IsOptional()
  @IsString()
  @Length(1, 500)
  signedFileRef?: string;

  @IsOptional()
  @IsIn(PREMIUM_COLLECTION_BY)
  premiumCollectionBy?: (typeof PREMIUM_COLLECTION_BY)[number];

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(3650)
  remittanceDays?: number;

  @IsOptional()
  @IsIn(REMITTANCE_BASES)
  remittanceBasis?: (typeof REMITTANCE_BASES)[number];

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(3650)
  maxClientCreditDays?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(3650)
  quoteResponseDays?: number;

  /**
   * MODULE 10 item 8 — how many of THIS COMPANY's working days it has to answer a claim, as
   * agreed with the office. ⛔ Not `quoteResponseDays`, which is for quotations. A change is a
   * new dated row like every other term; a claim already open keeps the number it began with.
   */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3650)
  claimResponseDays?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(3650)
  commissionPaymentDays?: number;

  @IsOptional()
  @IsIn(COMMISSION_SETTLEMENT_CYCLES)
  commissionSettlementCycle?: (typeof COMMISSION_SETTLEMENT_CYCLES)[number];

  @IsOptional()
  @IsIn(COMMISSION_EARNINGS)
  commissionEarning?: (typeof COMMISSION_EARNINGS)[number];

  @IsOptional()
  @IsString()
  @Length(1, 500)
  changeNote?: string;
}
