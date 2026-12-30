import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsOptional,
  IsString,
  Length,
  ValidateIf,
} from 'class-validator';
import { trimIfString } from '../../../common/dto.util';
import { DECLARATION_REASON_MIN_LENGTH } from '../../../common/declaration-reason';

/**
 * `POST /disposal-batches` — whose identity is to be erased, by id: customers whose period ended,
 * leads who never became customers (OWNER DECISION 242/1), or both. One of the two lists names
 * somebody: with no lead, the customers are asked for as they always were.
 */
export class CreateDisposalBatchDto {
  @ValidateIf(
    (dto: CreateDisposalBatchDto) =>
      dto.customerIds !== undefined || !dto.leadIds?.length,
  )
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @IsString({ each: true })
  customerIds?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @IsString({ each: true })
  leadIds?: string[];
}

/** `POST /disposal-batches/:id/items/:itemId/cancel` */
export class CancelDisposalItemDto {
  @IsString()
  @Transform(trimIfString)
  @Length(DECLARATION_REASON_MIN_LENGTH, 2000)
  reason!: string;
}
