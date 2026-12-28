import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsString,
  Length,
} from 'class-validator';
import { trimIfString } from '../../../common/dto.util';
import { DECLARATION_REASON_MIN_LENGTH } from '../../../common/declaration-reason';

/** `POST /disposal-batches` — the customers whose identity is to be erased, by id. */
export class CreateDisposalBatchDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @IsString({ each: true })
  customerIds!: string[];
}

/** `POST /disposal-batches/:id/items/:itemId/cancel` */
export class CancelDisposalItemDto {
  @IsString()
  @Transform(trimIfString)
  @Length(DECLARATION_REASON_MIN_LENGTH, 2000)
  reason!: string;
}
