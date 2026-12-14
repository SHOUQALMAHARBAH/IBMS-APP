import { IsOptional, IsString, Length, Matches } from 'class-validator';

import { IsCalendarDate } from '../../../common/is-calendar-date.validator';

/**
 * AN OFFICE'S OWN NON-WORKING DAY — OWNER DECISION 200 RULING 3, message 73 row 11.
 *
 * *«والعُطل المتحرّكة والخاصّة يُدخلها كلُّ مكتب»*. The fixed national dates are ours, entered once
 * for everybody; what an office enters is the occasions that MOVE (the Islamic calendar's, set by
 * official announcement each year) and its own private closures.
 *
 * ## ⚠️ A RANGE, NOT A DAY
 *
 * Eid runs several days, and the number of them is a fact about the occasion rather than something
 * a caller supplies — which `AddMovingHolidayDto` already says in its own words («a request that
 * could say four would let a five-day Eid be entered short»). Here the caller gives the first and
 * the last day they are closed, which is what an office actually knows about its own closure.
 *
 * ⛔ `endsOn` IS OPTIONAL AND MEANS «one day», not «open-ended». A holiday with no end would keep
 * extending deadlines forever, and the one thing decision 200 ruling 5 requires is that every
 * extension can be explained beside the date it moved.
 */
export class DeclareOfficeHolidayDto {
  /** The first day the office is closed. */
  @IsCalendarDate()
  startsOn!: string;

  /** The last day, inclusive. Omit for a single day. */
  @IsOptional()
  @IsCalendarDate()
  endsOn?: string;

  /**
   * The occasion, in Arabic.
   *
   * 🔴 REQUIRED, AND IN ARABIC, because this string is read beside a date that MOVED — decision
   * 200 ruling 5: *«وبجانب كل موعد امتدّ بها: المهلة امتدّت بعطلة أعلنها المكتب»*. A deadline
   * explained by «holiday» explains nothing, and one explained in English on an Arabic screen
   * explains nothing to the reader it is for.
   *
   * ⚠️ THE ENGLISH IS OPTIONAL, which is the opposite of most bilingual pairs here and is
   * deliberate: an office's own closure is its own business and most will never be read in
   * English, where a national holiday is a published fact that belongs in both.
   */
  @IsString()
  @Length(2, 120)
  @Matches(/\p{Script=Arabic}/u, {
    message: 'OFFICE_HOLIDAY_NAME_MUST_BE_ARABIC',
  })
  nameAr!: string;

  @IsOptional()
  @IsString()
  @Length(2, 120)
  nameEn?: string;
}

/**
 * ENDING an office holiday — ⛔ never deleting one.
 *
 * Decision 200 ruling 5 makes every office holiday a thing that may already have moved a deadline,
 * and a date with nothing accounting for it is the one state the ledger cannot survive. So a
 * holiday entered in error is ENDED at a moment: every deadline computed before that moment still
 * sees it, and nothing computed after it does.
 */
export class EndOfficeHolidayDto {
  /**
   * ⚠️ REQUIRED. «Why is this day no longer a holiday» is a question with an answer — it was
   * entered twice, the announcement moved it, the office changed its mind — and unlike the weekly
   * week, ending a holiday CHANGES what a future deadline computes, so the reason is the record.
   */
  @IsString()
  @Length(3, 500)
  reason!: string;
}
