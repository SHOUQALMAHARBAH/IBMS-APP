import { PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { DataClassification } from '@ibms/db';
import { emptyStringToUndefined, trimIfString } from '../../../common/dto.util';

/** PRIV-STD-02, annex B: the fields of a set of data in the office's inventory. */
export class CreateDataSetDto {
  @IsString()
  @Transform(trimIfString)
  @MinLength(1)
  @MaxLength(200)
  name!: string;

  /** Left out where the office has recorded no departments. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  ownerDepartmentId?: string;

  @IsIn(Object.values(DataClassification))
  classification!: DataClassification;

  @IsString()
  @Transform(trimIfString)
  @MinLength(1)
  @MaxLength(300)
  storageLocation!: string;

  @IsString()
  @Transform(trimIfString)
  @MinLength(1)
  @MaxLength(100)
  approximateSize!: string;
}

export class UpdateDataSetDto extends PartialType(CreateDataSetDto) {}
