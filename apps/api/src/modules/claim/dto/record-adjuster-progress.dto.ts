import { IsISO8601, IsOptional } from 'class-validator';

import { IsNotFutureDate } from '../../../common/is-not-future-date.validator';

/**
 * Process 26 — stamp the loss adjuster's survey and / or investigation
 * completion. At least one field must be present (enforced in the service).
 * Each value is a "when did this happen" instant: past-only, and a datetime
 * must carry an explicit offset (parsed via `parseHistoricalInstant`).
 *
 * OWNER DECISION 172 §2 item 4 — «the survey» is named in her ruling. The past-only half was
 * enforced by `parseHistoricalInstant` in the service and refused in English with no rule code;
 * `@IsNotFutureDate` makes it a 400 the web maps to her sentence #20. ⛔ The service call stays as
 * the backstop, and both read the same tolerance constant.
 *
 * ⚠️ AND THE SERVICE CARRIES A SECOND, NARROWER RULE THIS DOES NOT REPLACE: a stamp before the
 * LOSS DATE is refused with «the adjuster cannot have surveyed a loss that had not happened». That
 * one compares two fields across two records, so it cannot be a DTO rule — and her sentence #21
 * («تاريخ النهاية يكون بعد تاريخ البداية») is the nearest of hers and is about one form's own two
 * dates. ⚠️ Reported as an empty cell rather than stretched to fit.
 */
export class RecordAdjusterProgressDto {
  @IsOptional()
  @IsISO8601()
  @IsNotFutureDate()
  surveyCompletedAt?: string;

  @IsOptional()
  @IsISO8601()
  @IsNotFutureDate()
  investigationCompletedAt?: string;
}
