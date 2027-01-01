import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { emptyStringToUndefined, trimIfString } from '../../../common/dto.util';
import { LEGAL_BASES, type LegalBasis } from '../ropa-entry.config';

/** The columns PRIV-STD-01 and the office's own register of processing ask of each activity. */
export class RopaColumnsDto {
  /** Left out where the office has recorded no departments. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  ownerDepartmentId?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  subjectCategories!: string[];

  @IsIn(LEGAL_BASES)
  legalBasis!: LegalBasis;

  @IsBoolean()
  crossBorderTransfer!: boolean;

  @IsString()
  @Transform(trimIfString)
  @MinLength(1)
  @MaxLength(2000)
  securityControls!: string;
}
