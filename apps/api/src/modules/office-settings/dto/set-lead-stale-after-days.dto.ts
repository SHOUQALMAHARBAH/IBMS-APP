import { IsInt, Max, Min } from 'class-validator';

/**
 * 🔴 OWNER DECISION 167/15 — the office's «راكد» threshold.
 *
 * The bounds are the database's `Organization_leadStaleAfterDays_is_a_duration` CHECK, stated
 * twice ON PURPOSE and in that order of authority: the DTO so a refusal reaches the reader as one
 * of HER field sentences through decision 172's `VALIDATION_FAILED` mechanism, and the CHECK so
 * no other writer — a future route, a script, a console — can get past it.
 *
 * ⚠️ A DTO MORE LENIENT THAN THE DATABASE WOULD MOVE THE REFUSAL RATHER THAN SOFTEN IT: a 0 that
 * passed here would come back as a constraint violation with no field, no rule and no sentence —
 * message 61's `IsNotFutureDate` lesson exactly. `office-settings.service.spec.ts` asserts the
 * two bounds are the same numbers.
 *
 * ⛔ AND ZERO IS REFUSED RATHER THAN READ AS «OFF». A threshold of zero marks every row stale,
 * including one moved a minute ago, which makes the word mean nothing instead of meaning
 * «everything». An office that wants no mark has 365.
 */
export const LEAD_STALE_AFTER_DAYS_MIN = 1;
export const LEAD_STALE_AFTER_DAYS_MAX = 365;

export class SetLeadStaleAfterDaysDto {
  @IsInt()
  @Min(LEAD_STALE_AFTER_DAYS_MIN)
  @Max(LEAD_STALE_AFTER_DAYS_MAX)
  days!: number;
}
