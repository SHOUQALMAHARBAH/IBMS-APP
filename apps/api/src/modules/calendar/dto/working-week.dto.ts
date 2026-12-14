import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
} from 'class-validator';

import { IsCalendarDate } from '../../../common/is-calendar-date.validator';
import { WEEKDAY_COUNT } from '../working-calendar.config';

/**
 * DECLARING THE OFFICE'S WEEKLY REST DAYS — OWNER DECISION 200 RULING 1.
 *
 * ## ⛔ ANY SET OF WEEKDAYS, NOT A CHOICE FROM A LIST WE APPROVE
 *
 * Her ruling is *«كلُّ مكتبٍ يحدّد أيامَ عطلتِه الأسبوعية»* — each office decides — so this takes
 * the days themselves rather than a named pattern. A `'FRI_SAT' | 'THU_FRI' | 'SUN_MON'` enum was
 * the obvious shape and is exactly what the ruling rules out: it would make every office we had
 * not thought of unable to say what its week is, and the fourth pattern would then arrive as a
 * schema change rather than as a declaration.
 *
 * ⚠️ `Date#getUTCDay()` NUMBERING, 0 = Sunday. The same numbering `SlaPolicy.customWeekendDays`
 * already uses and `isBusinessDay` already reads, so the two cannot disagree about which integer
 * is Friday.
 */
export class DeclareWorkingWeekDto {
  /**
   * ⚠️ AN EMPTY ARRAY IS VALID AND MEANS «we are open every day», which is a real office. ⛔ So
   * there is no `@ArrayMinSize(1)` — the floor that exists is on the other end, and it lives in the
   * service: seven rest days is an office with no working days, which would make every
   * business-day deadline run forever.
   */
  @IsArray()
  @ArrayMaxSize(WEEKDAY_COUNT)
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(6, { each: true })
  restDays!: number[];

  /**
   * The day the new week starts applying.
   *
   * ⚠️ REQUIRED, with no «today» default. Module 2 §6 item 1 makes a week change a dated link in a
   * chain, and a default would let an office declare a change without deciding when deadlines
   * start being counted differently — which is the one fact the chain exists to record.
   */
  @IsCalendarDate()
  effectiveFrom!: string;

  /**
   * ⚠️ OPTIONAL, which is a departure from how this repository treats a reason elsewhere.
   *
   * A transfer reason has a ten-character floor (owner decision 188 ruling 1) because a transfer
   * moves a customer between people and the question «why» always has an answer. An office
   * declaring its weekly rest days is usually stating a fact about itself, not justifying
   * anything — a required reason there teaches people to type «change», which is worse than an
   * empty column because it reads as an answer.
   */
  @IsOptional()
  @IsString()
  @Length(1, 500)
  reason?: string;
}
