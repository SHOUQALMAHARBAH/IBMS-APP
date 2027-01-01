import {
  IsIn,
  IsOptional,
  IsUUID,
  Length,
  Matches,
  ValidateIf,
} from 'class-validator';
import { Transform } from 'class-transformer';
import {
  emptyStringToUndefined,
  MONEY_STRING,
  trimIfString,
  trimmedOrUndefined,
} from '../../../common/dto.util';
import { DAY } from '../../finance/money-day';
import {
  OUTGOING_PAYMENT_MEANS,
  PAYMENT_MEANS,
} from '../../finance/payment-means';
import { PageQueryDto } from './commission-settlement.dto';

const SERIES = ['GENERAL', 'LIFE'] as const;
type Series = (typeof SERIES)[number];
const dayMessage = (field: string) => ({
  message: `${field} must be a calendar date, YYYY-MM-DD`,
});
const moneyMessage = (field: string) => ({
  message: `${field} must be an amount of money`,
});

/** General and life are two ledgers, and no figure adds them together (art. 17/د). */
export class PartnerSeriesQueryDto {
  @IsIn(SERIES)
  series!: Series;
}

export class PartnerStatementQueryDto extends PageQueryDto {
  @IsIn(SERIES)
  series!: Series;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Length(1, 120)
  search?: string;
}

export class PartnerStatementFileQueryDto extends PartnerSeriesQueryDto {
  @IsIn(['xlsx', 'pdf'])
  format!: 'xlsx' | 'pdf';
}

export class ShareAPolicyDto {
  @IsUUID()
  policyId!: string;
}

/** The invoice he issued the office in the national e-invoicing system. */
export class PartnerInvoiceDto {
  @Transform(trimIfString)
  @Length(1, 120)
  invoiceNumber!: string;

  @Transform(trimIfString)
  @Matches(DAY, dayMessage('invoiceIssuedOn'))
  invoiceIssuedOn!: string;

  /** The tax written on it, for the office's own books. It adds nothing to his share. */
  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Matches(MONEY_STRING, moneyMessage('invoiceTaxAmount'))
  invoiceTaxAmount?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  invoicePaperId?: string;
}

export class RecordGivenBackDto {
  @IsIn(SERIES)
  series!: Series;

  @Transform(trimIfString)
  @Matches(MONEY_STRING, moneyMessage('amount'))
  amount!: string;

  /** The day the money really moved. */
  @Transform(trimIfString)
  @Matches(DAY, dayMessage('occurredOn'))
  occurredOn!: string;

  @IsIn(PAYMENT_MEANS)
  means!: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Length(1, 120)
  reference?: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Length(1, 200)
  meansParty?: string;
}

const namesAnInvoice = (o: PayPartnerDto) =>
  [
    o.invoiceNumber,
    o.invoiceIssuedOn,
    o.invoiceTaxAmount,
    o.invoicePaperId,
  ].some((x) => x !== undefined && x !== '');

export class PayPartnerDto extends RecordGivenBackDto {
  @IsIn([...OUTGOING_PAYMENT_MEANS])
  declare means: string;

  /** Given now with the payment, or later on it: all of it or nothing. */
  @ValidateIf(namesAnInvoice)
  @Transform(trimmedOrUndefined)
  @Length(1, 120)
  invoiceNumber?: string;

  @ValidateIf(namesAnInvoice)
  @Transform(trimmedOrUndefined)
  @Matches(DAY, dayMessage('invoiceIssuedOn'))
  invoiceIssuedOn?: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Matches(MONEY_STRING, moneyMessage('invoiceTaxAmount'))
  invoiceTaxAmount?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  invoicePaperId?: string;
}

export class PartnerTaxNumberDto {
  @Transform(trimIfString)
  @Matches(/^[0-9]{1,20}$/, { message: 'taxNumber must be digits only' })
  taxNumber!: string;
}
