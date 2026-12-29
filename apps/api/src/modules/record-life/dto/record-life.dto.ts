import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  MaxLength,
  Min,
} from 'class-validator';
import { trimIfString } from '../../../common/dto.util';
import { DECLARATION_REASON_MIN_LENGTH } from '../../../common/declaration-reason';
import {
  ARCHIVE_RETRIEVAL_BASES,
  type ArchiveRetrievalBasis,
} from '../../pdpl/retention-archive.config';

export class ListBlockedRecordsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pageSize?: number;

  /** His number, or part of his name. */
  @IsOptional()
  @IsString()
  @Transform(trimIfString)
  @MaxLength(200)
  search?: string;
}

export class OpenBlockedRecordDto {
  @IsIn(ARCHIVE_RETRIEVAL_BASES)
  basis!: ArchiveRetrievalBasis;

  @IsString()
  @Transform(trimIfString)
  @Length(DECLARATION_REASON_MIN_LENGTH, 2000)
  reason!: string;
}

export class RecordCustomerReturnDto {
  @IsString()
  @Transform(trimIfString)
  @Length(DECLARATION_REASON_MIN_LENGTH, 2000)
  reason!: string;
}
