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
 * 🔴 ONE FIELD OF **THIS OFFICE'S** COPY OF AN INSURER'S FORM — WALK FINDING A9.
 *
 * ## ⚠️ WHY THIS IS NOT `MapInsurerFormFieldDto`, WHICH IT WAS UNTIL 22 DECEMBER 2026
 *
 * `MapOfficeInsurerFormDto`'s own header says the field shape is imported rather than restated,
 * «because a field is a field whichever table its template lands in, and two copies of that
 * validation is two places for a future `maxLength` to be raised in one of them». That was true
 * and it has stopped being true: the two tables now differ.
 *
 *   `InsurerFormField`        (the GLOBAL registry)  `labelEn` NOT NULL — unchanged.
 *   `OfficeInsurerFormField`  (this office's copy)   either label, at least one.
 *
 * ⛔ So the shared DTO could not simply be loosened: that would let a GLOBAL mapping — the one
 * every office on the platform submits against — be written with no English name, against a
 * column that still forbids it, and the refusal would arrive from Postgres as a 500.
 *
 * ## WHAT IS AND IS NOT COPIED
 *
 * Only `labelEn` and `labelAr` differ, and the shared DTO's own bounds are repeated verbatim for
 * every other property so a `maxLength` raised there is visibly not raised here. ⚠️ The
 * `fieldKey` bound is the one that matters least now: the screen DERIVES the key and no
 * administrator types one, which is the whole of A9.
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
