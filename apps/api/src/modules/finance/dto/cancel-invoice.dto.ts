import { IsString, Length } from 'class-validator';
import { Transform } from 'class-transformer';
import { trimmedOrUndefined } from '../../../common/dto.util';
import { DECLARATION_REASON_MIN_LENGTH } from '../../../common/declaration-reason';

/** Why the invoice is cancelled — kept on the invoice, beside who and when. */
export class CancelInvoiceDto {
  @Transform(trimmedOrUndefined)
  @IsString()
  @Length(DECLARATION_REASON_MIN_LENGTH, 500)
  reason!: string;
}
