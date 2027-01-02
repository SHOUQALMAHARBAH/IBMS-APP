import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { PartialType } from '@nestjs/swagger';
import { trimIfString } from '../../../common/dto.util';
import { RopaColumnsDto } from './ropa-columns.dto';

export class UpdateRopaEntryDto extends PartialType(RopaColumnsDto) {
  @IsOptional()
  @IsString()
  @Transform(trimIfString)
  @MinLength(1)
  @MaxLength(300)
  processingActivity?: string;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  categoriesOfData?: string[];

  @IsOptional()
  @IsString()
  @Transform(trimIfString)
  @MinLength(1)
  @MaxLength(2000)
  purpose?: string;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  recipients?: string[];

  @IsOptional()
  @IsInt()
  @Min(1)
  /** Null empties it: the period is not known any more. */
  retentionPeriodMonths?: number | null;
}
