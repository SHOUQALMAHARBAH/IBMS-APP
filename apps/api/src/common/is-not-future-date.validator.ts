import {
  registerDecorator,
  type ValidationArguments,
  type ValidationOptions,
} from 'class-validator';

import { HISTORICAL_INSTANT_FUTURE_SKEW_MS } from './historical-instant.util';

/**
 * A date that records something which ALREADY HAPPENED, so it cannot be in the future.
 *
 * ## WHY THIS IS A DTO RULE WHEN A SERVICE ALREADY REFUSES
 *
 * OWNER DECISION 172 §2 item 4: past-event dates — the loss, the survey, and every date that
 * records something that happened — get `max=today` on the client AND the same rule on the server,
 * with her sentence #20: «هذا التاريخ سجلّ لما وقع فعلاً، فلا يمكن أن يكون في المستقبل.»
 *
 * The refusal is not new. `parseHistoricalInstant` has refused a future instant for 17 fields since
 * Part C, throwing a 422 whose words are *«occurredAt cannot be in the future — it is a record of
 * something that already happened»*. ⟶ WHAT IS NEW IS THAT A READER CAN UNDERSTAND IT. A 422 with
 * hand-written English prose carries no rule code, so the web has nothing to key her sentence on
 * and the screen prints the server's sentence verbatim. A DTO rule arrives as `isNotFutureDate` in
 * the `fields` array and reaches #20.
 *
 * ⚠️ AND THE EXISTING SENTENCE SHIPPED AS A NOTE RATHER THAN A CONTROL IN ONE PLACE TOO.
 * `empdCorrectNote` tells a reader, in the dual, «التاريخان سجل لما وقع فعلاً، فلا يمكن أن يكونا في
 * المستقبل.» — a paragraph above a form, asking them not to. Nothing refused those two fields.
 *
 * ## 🔴 THE TOLERANCE IS `parseHistoricalInstant`'s OWN, IMPORTED AND NOT RESTATED
 *
 * This matters more than it looks. A first version compared UTC DAY NUMBERS with a day of slack, to
 * avoid refusing an Amman reader their own calendar date in the three hours after local midnight.
 * It was wrong for a reason the day arithmetic hid: the service still runs after the DTO, with a
 * 60-SECOND tolerance — so every date inside that one-day window would pass the DTO, reach the
 * service, and come back as the 422 English this decision exists to remove. **A more lenient DTO
 * does not soften a refusal; it moves it somewhere that cannot speak Arabic.**
 *
 * ⟶ So the predicate is byte-for-byte the service's, over the shared constant. The DTO now refuses
 * first, in her words, and the service's English becomes unreachable through any route that has a
 * DTO — while staying as the backstop for the paths that do not.
 *
 * ## ⚠️ AND THE AMMAN EDGE IS REAL, PRE-EXISTING, AND REPORTED RATHER THAN FIXED HERE
 *
 * Because the bound is an instant, a date-only value is parsed as UTC midnight — so between 21:00Z
 * and midnight, when Amman is already on the next day, a reader entering their own today is
 * refused. That is exactly what `parseHistoricalInstant` has always done to all 17 of its fields,
 * so this rule does not introduce it and softening it HERE would re-open the seam above. Fixing it
 * means giving the office's own zone to `parseHistoricalInstant`, which changes a shipped refusal
 * across 17 fields and is beyond an error-wording section.
 *
 * ⛔ AND NOT A HARD-CODED `Asia/Amman`: that bakes one office's zone into a multi-tenant api, and
 * `TZ=` does not even apply on this host (recorded, message 50 §19).
 *
 * ## ⛔ AND IT DOES NOT VALIDATE THE SHAPE
 *
 * Paired with `@IsISO8601` / `@IsCalendarDate` rather than replacing either, which is the reason
 * that validator's own header gives for the same pairing: "that is not a date" and "that day has
 * not happened yet" send a reader to different places, and her #19 and #20 are different sentences.
 * A value this cannot parse is left for the shape rule, so one wrong entry never produces two
 * complaints.
 *
 * ## ⛔ AND THE CLIENT'S `max=today` IS NOT THIS RULE EITHER
 *
 * `<input type="date" max="…">` greys out the days and refuses the picker, and is bypassed by any
 * request that does not come from the form. It is where a reader FINDS OUT; this is what holds.
 */
export function IsNotFutureDate(options?: ValidationOptions) {
  return function (target: object, propertyName: string): void {
    registerDecorator({
      name: 'isNotFutureDate',
      target: target.constructor,
      propertyName,
      options,
      validator: {
        validate(value: unknown): boolean {
          if (typeof value !== 'string') return true; // not ours to refuse — see the header.
          const parsed = Date.parse(value);
          if (Number.isNaN(parsed)) return true; // the shape rule's business.

          // `parseHistoricalInstant`'s own predicate, over its own constant.
          return parsed <= Date.now() + HISTORICAL_INSTANT_FUTURE_SKEW_MS;
        },
        defaultMessage(args: ValidationArguments): string {
          // For the developer and for `message`'s shape. ⛔ The screen shows her #20 instead.
          return `${args.property} records something that already happened, so it cannot be a future date`;
        },
      },
    });
  };
}
