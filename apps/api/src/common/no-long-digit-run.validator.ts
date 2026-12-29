import {
  registerDecorator,
  type ValidationArguments,
  type ValidationOptions,
} from 'class-validator';
import {
  NO_FULL_ACCOUNT_NUMBER,
  NO_FULL_ACCOUNT_NUMBER_MESSAGE,
} from './dto.util';

/**
 * OWNER DECISION 242 — A FREE TEXT THAT HOLDS TWELVE DIGITS IN A ROW IS REFUSED WITH ITS REASON.
 *
 * The rule itself is `NO_FULL_ACCOUNT_NUMBER` and is unchanged: a note, a reason or a description
 * must not become the place a full card or account number is written
 * (`ibms-brain/meta/lex/sensitive-data-handling.md`). It was applied as
 * `@Matches(NO_FULL_ACCOUNT_NUMBER, …)`, so the refusal travelled under the rule name `matches` —
 * the same name a telephone number or a nationality code fails under — and the best a screen could
 * say was «صيغة {الخانة} غير صحيحة.», which tells the reader nothing about digits.
 *
 * ⟶ So the rule gets a NAME, the way `IsMoneyString` gave the money shape one. `noLongDigitRun`
 * reaches the web as the rule code and the web says what is refused and why.
 *
 * ## ⛔ AND IT CHANGES NO FIELD'S VALIDITY
 *
 * The predicate is `typeof value === 'string' && NO_FULL_ACCOUNT_NUMBER.test(value)`, which is what
 * `@Matches` evaluated. A value this accepts is exactly a value the old decorator accepted — the
 * UUID exemption and the scan across lines included, because the pattern is imported and not
 * restated.
 *
 * The English stays what every site wrote by hand, `<field> ${NO_FULL_ACCOUNT_NUMBER_MESSAGE}`,
 * with the field read from the property the decorator stands on. ⛔ A screen never shows it.
 */
export function NoLongDigitRun(options?: ValidationOptions) {
  return function (target: object, propertyName: string | symbol): void {
    registerDecorator({
      // A literal, as its neighbours are: `validation-failures.spec.ts` pins the name by reading it.
      name: 'noLongDigitRun',
      target: target.constructor,
      propertyName: String(propertyName),
      options,
      validator: {
        validate(value: unknown): boolean {
          return (
            typeof value === 'string' && NO_FULL_ACCOUNT_NUMBER.test(value)
          );
        },
        defaultMessage(args: ValidationArguments): string {
          return `${args.property} ${NO_FULL_ACCOUNT_NUMBER_MESSAGE}`;
        },
      },
    });
  };
}
