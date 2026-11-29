import {
  registerDecorator,
  type ValidationArguments,
  type ValidationOptions,
} from 'class-validator';

import { MONEY_STRING } from './dto.util';

/**
 * A fils-precision money string, under a rule name of its own.
 *
 * ## WHY THIS EXISTS AT ALL, WHEN `@Matches(MONEY_STRING)` ALREADY WORKED
 *
 * OWNER DECISION 172 sentence #10 is the money sentence — «{الخانة} مبلغ بالأرقام، وبثلاث خانات
 * عشرية على الأكثر (مثل 1100.500).» — and it is the sentence in her own worked example: Ahmad types
 * «ألف» in the premium field. Reaching it needs the web to know that THIS failure was a money
 * failure.
 *
 * `@Matches` cannot say so. Its constraint name is `matches` for all 114 of its uses in this api —
 * money, a date shape, a nationality code, an IBAN, the no-full-account-number guard — so a web map
 * keyed on `matches` can only offer her generic format sentence #17 («صيغة {الخانة} غير صحيحة.»).
 * That is a true sentence and it is not the one she wrote for money.
 *
 * ⛔ AND THE DISCRIMINATOR IS NOT THE MESSAGE TEXT. The obvious alternative — have the web read the
 * `message:` string and notice it mentions decimals — fails twice over. It makes English prose a
 * wire format, which decision 172 exists to stop; and the prose is not even consistent, there being
 * FOUR incompatible phrasings in use across the money fields («with at most 3 decimal places (fils
 * precision)», «with at most 3 places», «a JOD amount with at most three decimal places (fils)»,
 * «with up to 3 decimal places»). A discriminator that disagrees with itself four ways is not one.
 *
 * ⟶ So the rule gets a NAME. `isMoneyString` reaches the web as the rule code and the four
 * phrasings stop being load-bearing for anything.
 *
 * ## THE PATTERN IS IMPORTED, NEVER RESTATED
 *
 * `MONEY_STRING` stays the one home. ⚠️ Two copies of that regex already exist outside
 * `dto.util.ts` — `risk-profile.config.ts` and `create-prospect.dto.ts` — which its own comment
 * records; this file does not become a third.
 *
 * ## ⛔ AND IT CHANGES NO FIELD'S VALIDITY
 *
 * The predicate is `MONEY_STRING.test(value)` and nothing else, so a value this accepts is exactly
 * a value `@Matches(MONEY_STRING)` accepted. Adopting it on a field cannot refuse an amount that
 * used to pass or pass one that used to be refused — which is what makes the adoption safe to do a
 * few fields at a time rather than all 25 at once.
 */
export function IsMoneyString(options?: ValidationOptions) {
  return function (target: object, propertyName: string): void {
    registerDecorator({
      name: 'isMoneyString',
      target: target.constructor,
      propertyName,
      options,
      validator: {
        validate(value: unknown): boolean {
          return typeof value === 'string' && MONEY_STRING.test(value);
        },
        defaultMessage(args: ValidationArguments): string {
          /*
           * The English stays what it was, word for word, because it is what a developer reads in
           * the network tab and what `message` carries for the discriminator in `api-client.ts`.
           * ⛔ The screen never shows it — that is sentence #10's job.
           */
          return `${args.property} must be a decimal string with at most 3 decimal places (fils precision), e.g. "125000.500"`;
        },
      },
    });
  };
}
