import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsOptional,
  IsUUID,
  Length,
  Matches,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import {
  MONEY_STRING,
  trimIfString,
  trimmedOrUndefined,
} from '../../../common/dto.util';
import { MAX_INSTALMENTS } from '../instalments';

/** A calendar date, `YYYY-MM-DD`, no time component. */
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** One part of an invoice: how much, and the day it is due. */
export class InvoiceInstalmentDto {
  @Transform(trimIfString)
  @Matches(MONEY_STRING, {
    message: 'amount must be a decimal amount with at most 3 places',
  })
  amount!: string;

  @Transform(trimIfString)
  @Matches(DATE_ONLY, {
    message: 'dueDate must be a calendar date, YYYY-MM-DD',
  })
  dueDate!: string;
}

/**
 * Process 31 — raise a premium invoice against a policy.
 *
 * The customer, the `premiumAmount` (carried from `Policy.issuedPremium`) and
 * the `commissionAmount` (`premium x` the placed commission rate, kept beside the total) are all
 * server-derived — never accepted here. `totalAmount` is computed
 * (`premium + tax + fees`, gross). The only inputs are the
 * policy, the applicable tax, the broker fees, and the due date.
 */
export class CreateInvoiceDto {
  /** The issued policy to bill. Must have an `issuedPremium` (422 otherwise). */
  @IsUUID()
  policyId!: string;

  /** Owner decision 250 — the endorsement that raised the premium. Its own premium is billed then, and the
   * policy's own invoice is not touched. */
  @IsOptional()
  @IsUUID()
  endorsementId?: string;

  /** The applicable premium tax. `>= 0`, `<= premiumAmount`. Finance supplies
   * this (there is no governed tax-rate table yet — see
   * ibms-brain/meta/context/finance-lifecycle.md). */
  @Transform(trimIfString)
  @Matches(MONEY_STRING, {
    message: 'taxAmount must be a decimal amount with at most 3 places',
  })
  taxAmount!: string;

  /** Broker / issuance fees. `>= 0`, `<= premiumAmount`. Defaults to `0`. */
  @IsOptional()
  @Transform(trimIfString)
  @Matches(MONEY_STRING, {
    message: 'feesAmount must be a decimal amount with at most 3 places',
  })
  feesAmount?: string;

  /** When payment is due — a calendar date, today or later, at most a year
   * ahead. Left out when `instalments` says when each part is due. */
  @ValidateIf((dto: CreateInvoiceDto) => dto.instalments === undefined)
  @Transform(trimIfString)
  @Matches(DATE_ONLY, {
    message: 'dueDate must be a calendar date, YYYY-MM-DD',
  })
  dueDate?: string;

  /** Module 7 item 5 — the parts it is paid in, in order. They add up to the invoice to the fils. Left
   * out, the whole invoice is one instalment due on `dueDate`. */
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_INSTALMENTS)
  @ValidateNested({ each: true })
  @Type(() => InvoiceInstalmentDto)
  instalments?: InvoiceInstalmentDto[];

  /** Module 7 item 6 — why a compulsory motor policy is paid in parts all the same. */
  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Length(1, 1000)
  splitReason?: string;
}
