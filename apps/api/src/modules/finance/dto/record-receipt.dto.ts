import {
  IsBoolean,
  IsIn,
  IsISO8601,
  IsOptional,
  IsUUID,
  Length,
  Matches,
} from 'class-validator';
import { Transform } from 'class-transformer';
import {
  emptyStringToUndefined,
  MONEY_STRING,
  trimIfString,
  trimmedOrUndefined,
} from '../../../common/dto.util';
import { PAYMENT_MEANS } from '../payment-means';
import { MoneyDeclarationDto } from './money-declaration.dto';
import { EXCHANGE_RATE } from '../instalments';

/**
 * Process 32 — record one collection receipt against an `INVOICED` invoice.
 *
 * An invoice may be settled in INSTALMENTS: `amount` must be positive and may
 * be less than the invoice's `totalAmount`, but the running total can never
 * exceed it — an over payment is still a 422 pointing at Process 39, never a
 * silent write-off (`ibms-brain/meta/lex/money-decimal-jod.md`). The invoice
 * only walks `INVOICED -> COLLECTED` on the instalment that completes it.
 *
 * With several receipts allowed on an instalment, `reference` is what tells a retry from a second
 * payment of the same amount — and where the means has none, a person does (`anotherPayment`).
 */
export class RecordReceiptDto extends MoneyDeclarationDto {
  /** Module 7 item 5 — the instalment it is paid on. Needed when the invoice has more than one. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  instalmentId?: string;

  /** What the client paid, in `currency`. May be less than the instalment; the running total across
   * its receipts may not exceed it. */
  @Transform(trimIfString)
  @Matches(MONEY_STRING, {
    message: 'amount must be a decimal amount with at most 3 places',
  })
  amount!: string;

  /** How it was received (module 8 item 3). When `paymentChannelId` is also supplied,
   * `method` is derived from the channel and any conflicting value is a 422. */
  @IsOptional()
  @Transform(trimIfString)
  @IsIn([...PAYMENT_MEANS], {
    message: `method must be one of: ${PAYMENT_MEANS.join(', ')}`,
  })
  method?: string;

  /** The wallet, the employer or the financing company, where the means has one. */
  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Length(1, 120)
  meansParty?: string;

  /** Process 38 — the approved customer `PaymentChannel` the money came in on.
   * Optional; when set it must be an `active` channel belonging to the
   * invoice's customer, and it derives `method`. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  paymentChannelId?: string;

  /** When it was received — a past-or-now instant. Optional; defaults to now. */
  @IsOptional()
  @IsISO8601()
  receivedAt?: string;

  /** The payment's own reference, taken once on an instalment: a retry with the same one changes
   * nothing. Each means says whether it has one (`PAYMENT_MEANS_NEEDS`); cash has none, and there the
   * same amount on the same day is asked about instead (`anotherPayment`). */
  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Length(1, 120)
  reference?: string;

  /** A person said this is a second payment, not the same one pressed twice. */
  @IsOptional()
  @IsBoolean()
  anotherPayment?: boolean;

  /** Module 7 item 8 — the currency the client paid in. Left out, it is the invoice's own. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Matches(/^[A-Z]{3}$/, { message: 'currency must be a 3-letter code' })
  currency?: string;

  /** Dinars for one unit of `currency`. Required for any currency but the dinar, with its day and its
   * source. */
  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Matches(EXCHANGE_RATE, {
    message: 'exchangeRate must be a decimal with at most 6 places',
  })
  exchangeRate?: string;

  /** The day of the rate, `YYYY-MM-DD`. */
  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'rateDate must be a calendar date, YYYY-MM-DD',
  })
  rateDate?: string;

  /** Where the rate came from, as the office names it (a bank's own rate, the Central Bank's). */
  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Length(1, 200)
  rateSource?: string;
}
