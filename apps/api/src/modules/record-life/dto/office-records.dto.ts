import { Transform, Type } from 'class-transformer';
import {
  IsDateString,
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
import { NINE_RECORD_PARTS, type NineRecordPart } from '../nine-records.config';

export class ListNineRecordQueryDto {
  @IsIn(NINE_RECORD_PARTS)
  part!: NineRecordPart;

  @IsOptional()
  @IsIn(['LIFE', 'GENERAL', 'UNSORTED'])
  type?: 'LIFE' | 'GENERAL' | 'UNSORTED';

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
}

export class RequestBackupDeletionDto {
  /** Which copy, in the words of whoever hosts the system. */
  @IsString()
  @Transform(trimIfString)
  @Length(1, 200)
  backupReference!: string;

  @IsDateString({ strict: true })
  backupTakenOn!: string;

  @IsString()
  @Transform(trimIfString)
  @Length(DECLARATION_REASON_MIN_LENGTH, 2000)
  reason!: string;
}

export class DecideBackupDeletionDto {
  @IsIn(['APPROVED', 'REFUSED'])
  decision!: 'APPROVED' | 'REFUSED';

  /** Required for a refusal; the service says so by name. */
  @IsOptional()
  @IsString()
  @Transform(trimIfString)
  @MaxLength(2000)
  reason?: string;

  /** Only where the same person asked and the office declared combined duties. */
  @IsOptional()
  @IsString()
  @Transform(trimIfString)
  @MaxLength(2000)
  combinedDutyReason?: string;
}
