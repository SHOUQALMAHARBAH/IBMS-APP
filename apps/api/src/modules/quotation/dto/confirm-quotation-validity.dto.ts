import {
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { emptyStringToUndefined } from '../../../common/dto.util';

export const VALIDITY_CONFIRMATION_METHODS = [
  'PHONE',
  'EMAIL',
  'LETTER',
  'IN_PERSON',
] as const;

/** Who at the company confirmed the ended quotation still stands, when, and how. */
export class ConfirmQuotationValidityDto {
  @IsUUID()
  quotationId!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(200)
  confirmedByName!: string;

  @IsISO8601({ strict: true })
  confirmedAt!: string;

  @IsIn(VALIDITY_CONFIRMATION_METHODS)
  method!: (typeof VALIDITY_CONFIRMATION_METHODS)[number];

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(1000)
  note?: string;
}
