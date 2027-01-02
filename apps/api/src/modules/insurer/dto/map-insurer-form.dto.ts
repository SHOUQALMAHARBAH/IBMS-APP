import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  ValidateNested,
} from 'class-validator';
import { MapOfficeInsurerFormFieldDto } from './map-office-insurer-form-field.dto';

/**
 * Part I §5 — the one-time mapping of an insurer's official form for one
 * product line. Submitting this again for the same insurer+line records a NEW
 * version; it never edits the mapping other offices are already submitting
 * against.
 */
export class MapInsurerFormDto {
  /** The GLOBAL `InsuranceLine.id` this form is for. A uuid, not a name — and the lookup, not
   *  the validator, decides whether it exists: an unknown id is a 422 naming it, and an
   *  OFFICE's own line id is a 422 explaining that a globally-readable mapping cannot point at
   *  one office's private vocabulary. `@IsUUID()` only rejects things that are not ids at all. */
  @IsUUID()
  insuranceLineId!: string;

  /** The uploaded PDF/Word this mapping was derived from, so the mapping can
   * always be checked back against its source. */
  @IsOptional()
  @IsString()
  @Length(1, 500)
  sourceDocumentRef?: string;

  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(300)
  @ValidateNested({ each: true })
  @Type(() => MapOfficeInsurerFormFieldDto)
  fields!: MapOfficeInsurerFormFieldDto[];
}

/** Stops the company's general form for one line. */
export class RetireInsurerFormDto {
  @IsUUID()
  insuranceLineId!: string;
}
