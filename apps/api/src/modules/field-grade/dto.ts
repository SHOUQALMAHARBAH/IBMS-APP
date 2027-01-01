import { IsIn, IsInt, IsOptional, Length, Max, Min } from 'class-validator';
import { Transform, Type } from 'class-transformer';
import type { DataClassification } from '@ibms/db';
import {
  emptyStringToUndefined,
  trimmedOrUndefined,
} from '../../common/dto.util';
import { GRADES } from '../office-form/field-grade.config';

export class FieldGradeFilterDto {
  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Length(1, 120)
  q?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsIn(GRADES)
  grade?: DataClassification;

  /** One record of the system, or one form of the office. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Length(1, 80)
  of?: string;
}

export class FieldGradeQueryDto extends FieldGradeFilterDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(10_000)
  page?: number;
}
