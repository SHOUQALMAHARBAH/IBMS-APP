import {
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { trimIfString } from '../../../common/dto.util';

/**
 * OWNER DECISION 236 (M12/4). The text may be EMPTY — that is how the provider takes back what was
 * printed — while where it was read and when are asked for every time.
 */
export class RecordCentralBankContactDto {
  @IsOptional()
  @Transform(trimIfString)
  @IsString()
  @MaxLength(1000)
  text?: string;

  @Transform(trimIfString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  source!: string;

  @IsISO8601({ strict: true })
  sourceDate!: string;
}
