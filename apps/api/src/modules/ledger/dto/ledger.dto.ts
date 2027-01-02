import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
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
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import {
  CommissionIncomeBasis,
  InvoiceSeries,
  JournalEntryKind,
  LedgerAccountKind,
  LedgerEventKind,
} from '@ibms/db';
import { DECLARATION_REASON_MIN_LENGTH } from '../../../common/declaration-reason';
import {
  emptyStringToUndefined,
  MONEY_STRING,
  queryBoolean,
  trimIfString,
  trimmedOrUndefined,
} from '../../../common/dto.util';
import { DAY } from '../../finance/money-day';
import { CHART_CODE_MAX, CHART_NAME_MAX } from '../chart-import.config';

const A_DAY = { message: '$property must be a calendar date, YYYY-MM-DD' };
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
export class SaveAccountDto {
  @Transform(trimIfString)
  @Length(1, CHART_CODE_MAX)
  code!: string;

  @Transform(trimIfString)
  @Length(1, CHART_NAME_MAX)
  nameAr!: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @MaxLength(CHART_NAME_MAX)
  nameEn?: string;

  @IsEnum(LedgerAccountKind)
  kind!: LedgerAccountKind;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  parentId?: string;
}

export class SaveRuleDto {
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  debitAccountId?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  creditAccountId?: string;

  /** Written instead of the two accounts: nothing is posted for it, and why. */
  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Length(DECLARATION_REASON_MIN_LENGTH, 1000)
  noEntryReason?: string;
}

class PageDto {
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

export class WaitingQueryDto extends PageDto {
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsIn(['NO_RULE', 'NO_RATE', 'NO_YEAR', 'ORIGINAL_WAITS'])
  reason?: 'NO_RULE' | 'NO_RATE' | 'NO_YEAR' | 'ORIGINAL_WAITS';

  /** `INVOICE_ISSUED.PREMIUM` — what waits for one part of one kind. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(80)
  missing?: string;
}

export class EntriesQueryDto extends PageDto {
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Matches(DAY, A_DAY)
  from?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Matches(DAY, A_DAY)
  to?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsEnum(InvoiceSeries)
  series?: InvoiceSeries;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsEnum(JournalEntryKind)
  kind?: JournalEntryKind;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsEnum(LedgerEventKind)
  eventKind?: LedgerEventKind;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  accountId?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  customerId?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  insurerId?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  sourceId?: string;

  /** The number of an entry: «14» or «2026/14». */
  @IsOptional()
  @Transform(trimmedOrUndefined)
  @MaxLength(40)
  search?: string;
}

export class RequestsQueryDto extends PageDto {
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsIn(['waiting', 'answered'])
  state?: 'waiting' | 'answered';

  /** One request by itself, whatever page of the list it stands on. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  only?: string;
}

export class EntryLineDto {
  @IsUUID()
  accountId!: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Matches(MONEY_STRING, { message: 'debit must be an amount in dinars' })
  debit?: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Matches(MONEY_STRING, { message: 'credit must be an amount in dinars' })
  credit?: string;
}

export class AskEntryDto {
  /** Left out where the entry is shared between the two types of insurance by a percentage. */
  @ValidateIf((dto: AskEntryDto) => dto.lifePercent === undefined)
  @IsEnum(InvoiceSeries)
  series?: InvoiceSeries;

  /** Life insurance's share of a shared expense, out of a hundred; the rest is general's. */
  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Matches(/^(?!0+(\.0+)?$)\d{1,2}(\.\d{1,2})?$/, {
    message: 'lifePercent must be above 0 and below 100',
  })
  lifePercent?: string;

  @Transform(trimIfString)
  @Matches(DAY, A_DAY)
  entryDate!: string;

  @Transform(trimIfString)
  @Length(DECLARATION_REASON_MIN_LENGTH, 1000)
  description!: string;

  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => EntryLineDto)
  lines!: EntryLineDto[];
}

/** With the file, in a form: the fields come as text. */
export class AskOpeningDto {
  @IsEnum(InvoiceSeries)
  series!: InvoiceSeries;

  @Transform(trimIfString)
  @Matches(DAY, A_DAY)
  entryDate!: string;

  @Transform(trimIfString)
  @Length(DECLARATION_REASON_MIN_LENGTH, 1000)
  description!: string;
}

export class AskReversalDto {
  @Transform(trimIfString)
  @Matches(DAY, A_DAY)
  entryDate!: string;

  @Transform(trimIfString)
  @Length(DECLARATION_REASON_MIN_LENGTH, 1000)
  reason!: string;
}

export class DecideRequestDto {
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

export class DeclareYearDto {
  @Transform(trimIfString)
  @Matches(DAY, A_DAY)
  startsOn!: string;

  @Transform(trimIfString)
  @Matches(DAY, A_DAY)
  endsOn!: string;

  /** What the income of commission is in this year. Chosen once. */
  @IsEnum(CommissionIncomeBasis)
  commissionBasis!: CommissionIncomeBasis;
}

export class CloseMonthDto {
  @Transform(trimIfString)
  @Matches(MONTH, { message: 'month must be YYYY-MM' })
  month!: string;

  /** Asked for when movements of the month still wait. */
  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Length(DECLARATION_REASON_MIN_LENGTH, 1000)
  reason?: string;
}

export class CloseYearDto {
  @IsUUID()
  equityAccountId!: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Length(DECLARATION_REASON_MIN_LENGTH, 1000)
  reason?: string;
}

export class ReopenDto {
  @Transform(trimIfString)
  @Matches(MONTH, { message: 'month must be YYYY-MM' })
  month!: string;

  @Transform(trimIfString)
  @Length(DECLARATION_REASON_MIN_LENGTH, 1000)
  reason!: string;
}

export class RequiredCapitalDto {
  @Transform(trimIfString)
  @Matches(MONEY_STRING, { message: 'amount must be an amount in dinars' })
  amount!: string;
}

export class ReportQueryDto {
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Matches(DAY, A_DAY)
  from?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Matches(DAY, A_DAY)
  to?: string;

  /** Left out: general and life together. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsEnum(InvoiceSeries)
  series?: InvoiceSeries;

  /** With the entries that close a year inside the range. */
  @IsOptional()
  @Transform(queryBoolean)
  @IsBoolean()
  afterClosing?: boolean;
}

export const REPORTS = [
  'trial-balance',
  'income-statement',
  'balance-sheet',
  'final-accounts',
] as const;

export class ReportFileQueryDto extends ReportQueryDto {
  @IsIn(REPORTS)
  report!: (typeof REPORTS)[number];

  @IsIn(['xlsx', 'pdf'])
  format!: 'xlsx' | 'pdf';
}

export class AccountLedgerQueryDto extends ReportQueryDto {
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  customerId?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  insurerId?: string;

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

export class AccountLedgerFileQueryDto extends AccountLedgerQueryDto {
  @IsIn(['xlsx', 'pdf'])
  format!: 'xlsx' | 'pdf';
}

export class InsurerStatementQueryDto {
  /** One type of insurance: the two have two accounts (art. 17/د). */
  @IsEnum(InvoiceSeries)
  series!: InvoiceSeries;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Matches(DAY, A_DAY)
  from?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Matches(DAY, A_DAY)
  to?: string;
}

export class InsurerStatementFileQueryDto extends InsurerStatementQueryDto {
  @IsIn(['xlsx', 'pdf'])
  format!: 'xlsx' | 'pdf';
}
