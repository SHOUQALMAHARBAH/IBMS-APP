import { IsOptional, IsString, IsUUID, Length, Matches } from 'class-validator';
import { Transform } from 'class-transformer';
import { MONEY_STRING, trimmedOrUndefined } from '../../../common/dto.util';
import { DECLARATION_REASON_MIN_LENGTH } from '../../../common/declaration-reason';

/** Module 7 item 16 (decision 198) — what one customer already owed when the office began on the system. */
export class RecordOpeningBalanceDto {
  @IsUUID()
  customerId!: string;

  /** What is still owed, in dinars. */
  @Matches(MONEY_STRING, {
    message: 'amount must be a sum of money with up to 3 decimal places',
  })
  amount!: string;

  /** The day it was due: before today. */
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'dueDate must be YYYY-MM-DD' })
  dueDate!: string;

  /** The company the money goes to, where the office knows it. Without it nothing is sent onward. */
  @IsOptional()
  @Transform(trimmedOrUndefined)
  @IsUUID()
  insurerId?: string;

  /** The number on the office's old papers. */
  @IsOptional()
  @Transform(trimmedOrUndefined)
  @IsString()
  @Length(1, 120)
  oldReference?: string;

  @Transform(trimmedOrUndefined)
  @IsString()
  @Length(DECLARATION_REASON_MIN_LENGTH, 500)
  reason!: string;
}
