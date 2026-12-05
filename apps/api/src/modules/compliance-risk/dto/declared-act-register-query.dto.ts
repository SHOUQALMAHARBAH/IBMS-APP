import { Type } from 'class-transformer';
/*
 * ⚠️ NO `Max` ON `page`, AND `npx eslint` IS WHAT SAID SO — it was imported and never used.
 *
 * The import survived a field that did not: the DTO first carried a `pageSize`, which was removed
 * because the SERVER's own figure governs (message 66 §79 recorded what happens when a page size
 * is a client convention — `/claims` served 50 because its client sent none). ⟶ A `Max` on the
 * PAGE NUMBER would be a ceiling on how deep a register can be read, which is a different and
 * wrong thing: an office with 300 declarations has a page 6, and refusing it would hide the
 * oldest rows from an inspector.
 */
import {
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Length,
  Min,
} from 'class-validator';

/**
 * THE REGISTER'S THREE FILTERS — the module-1 paper's screen 2, «بتصفيةٍ بالتاريخِ والموظفِ
 * والمادّة».
 *
 * ⛔ ALL FOUR FIELDS ARE OPTIONAL, which is what makes the screen's default state the WHOLE
 * register. An inspector who has filtered nothing must see everything the office declared; a
 * required date range would make the default a subset and the subset look like the total.
 *
 * ⚠️ AND `to` IS AN INCLUSIVE DAY, resolved to an exclusive instant in the service. The DTO takes
 * what a date input sends; the arithmetic that keeps the last day's afternoon in the register is
 * one layer in, where it is written once.
 */
export class DeclaredActRegisterQueryDto {
  /** Inclusive. A calendar day, parsed by `parseCalendarDate` so Amman does not become yesterday. */
  @IsOptional()
  @IsISO8601()
  from?: string;

  /** INCLUSIVE — the service turns it into the start of the following day. */
  @IsOptional()
  @IsISO8601()
  to?: string;

  /**
   * One employee's declarations.
   *
   * ⚠️ A USER id, because `DeclaredAct.actorUserId` holds one — NOT an Employee id, which is the
   * recorded trap that silently matches nothing and makes a register read empty. The screen's
   * picker resolves it.
   */
  @IsOptional()
  @IsString()
  @Length(1, 64)
  actorUserId?: string;

  /** As CITED, e.g. `15/d` — the column the report groups by, which is why it is stable. */
  @IsOptional()
  @IsString()
  @Length(1, 60)
  articleRef?: string;

  /**
   * 1-based. `@Type` because a query string is text and `@IsInt` would refuse `'2'` — the
   * class-transformer coercion every paged read in this product uses.
   */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;
}
