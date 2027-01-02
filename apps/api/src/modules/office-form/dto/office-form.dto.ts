import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import type {
  ApplicationKind,
  DataClassification,
  FormOperation,
  OfficeFormFieldType,
  OfficeFormItemKind,
  OfficeFormPurpose,
} from '@ibms/db';
import { trimIfString, trimmedOrUndefined } from '../../../common/dto.util';
import {
  APPLICATION_KINDS,
  FORM_FIELD_TYPES,
  FORM_GRADES,
  FORM_ITEM_KINDS,
  FORM_OPERATIONS,
} from '../office-form.types';

const PURPOSES: readonly OfficeFormPurpose[] = ['APPLICATION', 'OPERATION'];

export class ListFormsQuery {
  @IsOptional()
  @IsIn(PURPOSES)
  purpose?: OfficeFormPurpose;
}

export class NewFormDto {
  @Transform(trimIfString)
  @IsString()
  @Length(2, 150)
  name!: string;

  @IsIn(PURPOSES)
  purpose!: OfficeFormPurpose;
}

export class RenameFormDto {
  @Transform(trimIfString)
  @IsString()
  @Length(2, 150)
  name!: string;
}

export class FormItemDto {
  /** `f001` for what the paper holds, `a001` for what the office wrote. */
  @IsString()
  @Matches(/^[fa]\d{3}$/u)
  key!: string;

  @IsIn(FORM_ITEM_KINDS)
  kind!: OfficeFormItemKind;

  @IsString()
  @MaxLength(8000)
  label!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  hint?: string | null;

  @IsOptional()
  @IsIn(FORM_FIELD_TYPES)
  dataType?: OfficeFormFieldType | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(60)
  @IsString({ each: true })
  @MaxLength(300, { each: true })
  options?: string[];

  @IsOptional()
  @IsBoolean()
  required?: boolean;

  @IsOptional()
  @IsBoolean()
  hidden?: boolean;

  @IsOptional()
  @IsString()
  @Matches(/^[fa]\d{3}$/u)
  groupKey?: string | null;

  @IsOptional()
  @IsIn(FORM_GRADES)
  grade?: DataClassification | null;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  meaning?: string | null;

  @IsOptional()
  @IsBoolean()
  doubtAnswered?: boolean;

  @IsOptional()
  @IsBoolean()
  aboutHealth?: boolean;
}

export class GradeForQuery {
  @Transform(trimIfString)
  @IsString()
  @Length(1, 8000)
  label!: string;

  @IsIn(FORM_ITEM_KINDS)
  kind!: OfficeFormItemKind;

  @IsOptional()
  @IsIn(FORM_FIELD_TYPES)
  dataType?: OfficeFormFieldType;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  hint?: string;

  @IsOptional()
  @IsString()
  @MaxLength(8000)
  section?: string;
}

class WholeForm {
  @Transform(trimIfString)
  @IsString()
  @Length(2, 300)
  title!: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @IsString()
  @MaxLength(1000)
  subtitle?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(1000)
  @ValidateNested({ each: true })
  @Type(() => FormItemDto)
  items!: FormItemDto[];
}

export class SaveReviewDto extends WholeForm {
  /** The form as it was opened; another person's save in between is not written over. */
  @IsString()
  @Length(64, 64)
  stamp!: string;
}

/** The form as it was opened, for an act that takes it whole. */
export class AsOpenedDto {
  @IsString()
  @Length(64, 64)
  stamp!: string;
}

export class BuildFormDto extends WholeForm {
  @Transform(trimIfString)
  @IsString()
  @Length(2, 150)
  name!: string;

  @IsIn(PURPOSES)
  purpose!: OfficeFormPurpose;
}

export class SetUsesDto {
  @IsOptional()
  @IsIn(FORM_OPERATIONS)
  operation?: FormOperation;

  @ValidateIf((o: SetUsesDto) => o.operation === undefined)
  @IsIn(APPLICATION_KINDS)
  applicationKind?: ApplicationKind;

  @IsOptional()
  @IsUUID()
  insuranceLineId?: string;

  @IsOptional()
  @IsUUID()
  officeInsuranceLineId?: string;

  @IsArray()
  @ArrayMaxSize(20)
  @IsUUID(undefined, { each: true })
  formIds!: string[];
}

export const PRINT_FORMATS = ['pdf', 'docx'] as const;
export type PrintFormat = (typeof PRINT_FORMATS)[number];

export class BlankPaperQuery {
  @IsOptional()
  @IsIn(PRINT_FORMATS)
  format?: PrintFormat;
}
