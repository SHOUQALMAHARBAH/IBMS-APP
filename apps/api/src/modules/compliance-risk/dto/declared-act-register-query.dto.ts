import { Type } from 'class-transformer';
import { IsInt, IsISO8601, IsOptional, IsString, Length, Max, Min } from 'class-validator';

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
