import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Min,
} from 'class-validator';
import { InsurerFormFieldType } from '@ibms/db';

/**
 * One field of a company's form: an office's own copy, and the general one the provider keeps. Either
 * name, at least one (walk A9): the two tables carry the same CHECK, and the service refuses first.
 */
export class MapOfficeInsurerFormFieldDto {
  /**
   * The stable machine key a submission is written against.
   *
   * ⚠️ STILL REQUIRED ON THE WIRE, AND NO LONGER TYPED BY A PERSON. The screen derives it from
   * the field's name. ⛔ It is not made optional with a server-side default, because the key is
   * what a stored submission points at — a server that invented one would be choosing the
   * identity of a field whose name it cannot read.
   */
  @IsString()
  @Length(1, 100)
  fieldKey!: string;

  /**
   * The field's name in English — OPTIONAL since 2026-12-22.
   *
   * ⛔ The pair is validated TOGETHER in the service, not here: `class-validator` can refuse each
   * property on its own, and «at least one of these two» is a statement about the pair. A
   * cross-field decorator would put the rule in a third place after the DTO and the CHECK.
   */
  @IsOptional()
  @IsString()
  @Length(1, 200)
  labelEn?: string;

  /**
   * The field's name in Arabic.
   *
   * ⚠️ THE SCREEN REQUIRES THIS AND THE DTO DOES NOT, which is deliberate: an administrator
   * typing into an Arabic UI has an Arabic name, and an insurer's own paper form may be
   * English-only. The table's CHECK is what forbids a field with neither.
   */
  @IsOptional()
  @IsString()
  @Length(1, 200)
  labelAr?: string;

  @IsEnum(InsurerFormFieldType)
  dataType!: InsurerFormFieldType;

  @IsOptional()
  @IsBoolean()
  isRequired?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @ArrayMaxSize(100)
  options?: string[];

  @IsInt()
  @Min(0)
  displayOrder!: number;
}
