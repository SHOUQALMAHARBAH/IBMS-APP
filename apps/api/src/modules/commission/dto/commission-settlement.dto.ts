import {
  IsIn,
  IsInt,
  IsOptional,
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
import { DAY } from '../../finance/money-day';
import { PAYMENT_MEANS, type PaymentMeans } from '../../finance/payment-means';

const SERIES = ['GENERAL', 'LIFE'] as const;
type Series = (typeof SERIES)[number];
const dayMessage = (field: string) => ({
  message: `${field} must be a calendar date, YYYY-MM-DD`,
});

export class PageQueryDto {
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

/** Every read names its ledger: general and life are two books, and nothing adds them together (art. 17/د). */
export class CommissionBookQueryDto extends PageQueryDto {
  @IsIn(SERIES)
  series!: Series;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  insurerId?: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Length(1, 120)
  search?: string;
}

export const STATEMENT_FILTERS = ['open', 'late', 'received'] as const;
export class CommissionStatementQueryDto extends CommissionBookQueryDto {
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsIn(STATEMENT_FILTERS)
  only?: (typeof STATEMENT_FILTERS)[number];
}

export class CommissionStatementFileQueryDto {
  @IsIn(SERIES)
  series!: Series;

  @IsIn(['xlsx', 'pdf'])
  format!: 'xlsx' | 'pdf';
}

export const SETTLEMENT_FILTERS = [
  'open',
  'difference',
  'without-invoice',
  'credit-note',
] as const;
export class CommissionSettlementsQueryDto extends CommissionBookQueryDto {
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsIn(SETTLEMENT_FILTERS)
  only?: (typeof SETTLEMENT_FILTERS)[number];
}

export class SettlementDraftQueryDto {
  @IsIn(SERIES)
  series!: Series;

  @IsUUID()
  insurerId!: string;

  /** Any day of the period: the agreed cycle says where the period begins and ends. */
  @Transform(trimIfString)
  @Matches(DAY, dayMessage('day'))
  day!: string;
}

export class CreateSettlementDto extends SettlementDraftQueryDto {
  /** What the person saw before pressing. Something recorded meanwhile makes it another settlement. */
  @Transform(trimIfString)
  @Matches(MONEY_STRING, { message: 'expected must be an amount of money' })
  expected!: string;
}

export class RecordCommissionReceiptDto {
  @Transform(trimIfString)
  @Matches(MONEY_STRING, { message: 'amount must be an amount of money' })
  amount!: string;

  @Transform(trimIfString)
  @Matches(DAY, dayMessage('receivedOn'))
  receivedOn!: string;

  @IsIn(PAYMENT_MEANS)
  means!: PaymentMeans;

  @Transform(trimIfString)
  @Length(1, 120)
  reference!: string;
}

export class CloseSettlementDto {
  @Transform(trimIfString)
  @Length(10, 1000)
  reason!: string;
}

export class RecordTaxDocumentDto {
  @IsIn(['INVOICE', 'CREDIT_NOTE'])
  kind!: 'INVOICE' | 'CREDIT_NOTE';

  @Transform(trimIfString)
  @Length(1, 120)
  number!: string;

  @Transform(trimIfString)
  @Matches(DAY, dayMessage('issuedOn'))
  issuedOn!: string;

  @IsUUID()
  paperId!: string;
}

export class InsurerTaxNumberDto {
  @Transform(trimIfString)
  @Matches(/^[0-9]{1,20}$/, { message: 'taxNumber must be digits only' })
  taxNumber!: string;
}
