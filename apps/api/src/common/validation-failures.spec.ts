import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  ArrayMaxSize,
  ArrayMinSize,
  IsEmail,
  IsISO8601,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
  validateSync,
} from 'class-validator';
import { plainToInstance, Type } from 'class-transformer';
import { describe, expect, it, vi } from 'vitest';

// The SHIPPING DTOs on the demo path. Imported so the adoption is checkable rather than the
// machinery only — see the final describe block.
import { NotifyClaimDto } from '../modules/claim/dto/notify-claim.dto';
import { RecordAdjusterProgressDto } from '../modules/claim/dto/record-adjuster-progress.dto';
import { CreateCustomerDto } from '../modules/customer/dto/create-customer.dto';
import { QuotationTermsDto } from '../modules/quotation/dto/quotation-terms.dto';

import { IsCalendarDate } from './is-calendar-date.validator';
import { IsMoneyString } from './is-money-string.validator';
import { NoLongDigitRun } from './no-long-digit-run.validator';
import {
  UNKNOWN_PROPERTY_RULE,
  VALIDATION_FAILED,
  fieldFailures,
  validationExceptionFactory,
} from './validation-failures';

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════════
 * THE RULE CODE AND ITS FIGURES, OVER THE REAL LIBRARY — OWNER DECISION 172.
 *
 * Every assertion here runs class-validator itself rather than a hand-built `ValidationError`. A
 * fixture would prove only that this file agrees with itself, and the thing that can actually break
 * is the LIBRARY'S constraint naming: `@Length` is `isLength`, `@IsUUID` is `isUuid`, `@IsISO8601`
 * is `isIso8601`. Those are the strings the web's map is keyed on, and a library upgrade that
 * renamed one would turn every sentence on that rule into the generic fallback — silently, because
 * a fallback is a real Arabic sentence and not an error.
 *
 * ⟶ So the names are pinned against the real decorators, and the DTO below carries one field per
 * rule the web maps.
 */

class Nested {
  @IsCalendarDate()
  dateOfBirth!: string;
}

/** One field per rule the web's map names, so a rename in either place fails here. */
class Probe {
  @IsString()
  note!: string;

  @MinLength(10)
  rationale!: string;

  @MaxLength(200)
  summary!: string;

  @Length(3, 80)
  name!: string;

  @IsUUID()
  customerId!: string;

  @IsIn(['OPEN', 'CLOSED'])
  state!: string;

  @IsMoneyString()
  premium!: string;

  @IsInt()
  count!: number;

  @Min(0)
  floor!: number;

  @Max(100)
  ceiling!: number;

  @IsEmail()
  email!: string;

  @IsISO8601()
  effectiveFrom!: string;

  @Matches(/^[A-Z]{2}$/)
  nationality!: string;

  @ArrayMinSize(1)
  picked!: string[];

  @ArrayMaxSize(2)
  tags!: string[];

  @IsOptional()
  @ValidateNested()
  @Type(() => Nested)
  insured?: Nested;
}

/** Every field wrong at once, so one `validateSync` yields the whole table. */
function allWrong(): Probe {
  const probe = new Probe();
  probe.note = 7 as unknown as string;
  probe.rationale = 'short';
  probe.summary = 'x'.repeat(201);
  probe.name = 'ab';
  probe.customerId = 'not-a-uuid';
  probe.state = 'MAYBE';
  probe.premium = 'ألف';
  probe.count = 1.5;
  probe.floor = -1;
  probe.ceiling = 101;
  probe.email = 'not-an-email';
  probe.effectiveFrom = 'yesterday';
  probe.nationality = 'jordan';
  probe.picked = [];
  probe.tags = ['a', 'b', 'c'];
  return probe;
}

function failuresFor(
  instance: object,
): Map<string, { rule: string; params?: readonly (string | number)[] }> {
  const errors = validateSync(instance, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  const failures = fieldFailures(errors);
  expect(
    failures.length,
    'the probe produced no failures — every assertion below would be vacuous',
  ).toBeGreaterThan(0);
  return new Map(
    failures.map((f) => [f.field, { rule: f.rule, params: f.params }]),
  );
}

describe('the rule code is the decorator name, pinned against the real library', () => {
  const byField = failuresFor(allWrong());

  it.each([
    ['note', 'isString'],
    ['rationale', 'minLength'],
    ['summary', 'maxLength'],
    ['name', 'isLength'],
    ['customerId', 'isUuid'],
    ['state', 'isIn'],
    ['premium', 'isMoneyString'],
    ['count', 'isInt'],
    ['floor', 'min'],
    ['ceiling', 'max'],
    ['email', 'isEmail'],
    ['effectiveFrom', 'isIso8601'],
    ['nationality', 'matches'],
    ['picked', 'arrayMinSize'],
    ['tags', 'arrayMaxSize'],
  ])('%s fails with rule `%s`', (field, rule) => {
    expect(byField.get(field)?.rule).toBe(rule);
  });

  it("🔴 AND `premium` IS `isMoneyString`, NOT `matches` — the owner's own worked example", () => {
    /*
     * «ألف» in the premium field is her example, and sentence #10 is the sentence it must reach.
     * Before `IsMoneyString` this failure arrived as `matches`, indistinguishable from a
     * nationality code or an IBAN, so the best the web could offer was the generic format sentence.
     */
    expect(byField.get('premium')?.rule).toBe('isMoneyString');
    expect(byField.get('premium')?.rule).not.toBe('matches');

    // And a generic `@Matches` field in the SAME DTO still reports `matches`, so the two are being
    // told apart rather than every pattern failure being relabelled.
    expect(byField.get('nationality')?.rule).toBe('matches');
  });
});

describe('the figures come from the decorator call, with nothing parsed out of a message', () => {
  const byField = failuresFor(allWrong());

  it('`@MinLength(10)` carries 10', () => {
    expect(byField.get('rationale')?.params).toEqual([10]);
  });

  it('`@MaxLength(200)` carries 200', () => {
    expect(byField.get('summary')?.params).toEqual([200]);
  });

  it('🔴 `@Length(3, 80)` carries BOTH bounds, which its own message does not', () => {
    /*
     * class-validator's `isLength` message names only the bound that was violated — «must be longer
     * than or equal to 3 characters» — so a prose reader could not tell her sentence #5 (one bound)
     * from #7 (two bounds). The args have both, which is what lets the web choose.
     */
    expect(byField.get('name')?.params).toEqual([3, 80]);
  });

  it('`@Min(0)` and `@Max(100)` carry their bounds, zero included', () => {
    // 0 is the bound most likely to be lost by a truthiness check somewhere between here and the
    // screen, and «لا تقلّ عن 0» is a real sentence a reader needs.
    expect(byField.get('floor')?.params).toEqual([0]);
    expect(byField.get('ceiling')?.params).toEqual([100]);
  });

  it('`@ArrayMinSize(1)` and `@ArrayMaxSize(2)` carry their sizes', () => {
    expect(byField.get('picked')?.params).toEqual([1]);
    expect(byField.get('tags')?.params).toEqual([2]);
  });

  it('⛔ AND A RULE WITH NO FIGURE CARRIES NO `params` KEY AT ALL', () => {
    // Not `[]`. "This rule takes no arguments" and "an argument that happened to be missing" are
    // different facts, and a screen that saw `[]` would have to guess which it was looking at.
    expect(byField.get('customerId')).toEqual({
      rule: 'isUuid',
      params: undefined,
    });
    expect(byField.get('email')?.params).toBeUndefined();
  });

  it('⛔ AND NO ALLOWED-VALUE LIST OR REGEXP LEAKS INTO `params`', () => {
    /*
     * `@IsIn(['OPEN', 'CLOSED'])` carries the whole allowed list as its argument and `@Matches`
     * carries a RegExp. Her sentences for both (#9, #17) take no figure, and a list of our own
     * internal state names is exactly the kind of thing decision 172 keeps off a screen.
     */
    expect(byField.get('state')?.params).toBeUndefined();
    expect(byField.get('nationality')?.params).toBeUndefined();
  });
});

describe('the field path, and the shapes a screen has to survive', () => {
  it('a nested DTO reports a DOTTED path', () => {
    const probe = allWrong();
    const nested = new Nested();
    nested.dateOfBirth = '2026-02-30';
    probe.insured = nested;

    const byField = failuresFor(probe);
    /*
     * ⚠️ THE RULE IS THE NAME `registerDecorator` WAS GIVEN, NOT THE DECORATOR'S OWN NAME. The
     * exported function is `IsCalendarDate` and the registered constraint is `isCalendarDate`
     * (`is-calendar-date.validator.ts:43`), and it is the registered one that reaches the wire. A
     * first version of this assertion read the decorator's name and failed here — which matters
     * because the web's map is keyed on these strings, and a key that differs only in its first
     * letter falls silently through to a generic sentence rather than erroring.
     */
    expect(byField.get('insured.dateOfBirth')?.rule).toBe('isCalendarDate');
  });

  it('⛔ AND EVERY CUSTOM VALIDATOR IN THIS api REGISTERS A camelCase NAME', () => {
    /*
     * Pinned against the sources rather than restated, because the web's map holds a copy of each
     * of these strings. The four custom decorators are the ones most likely to be renamed by
     * somebody who does not know a dictionary on the other side is keyed on the name.
     */
    const roots = [
      ['is-calendar-date.validator.ts', 'isCalendarDate'],
      ['is-not-cbj-approval.validator.ts', 'isNotCbjApproval'],
      ['is-money-string.validator.ts', 'isMoneyString'],
      ['no-long-digit-run.validator.ts', 'noLongDigitRun'],
    ] as const;

    for (const [file, name] of roots) {
      const source = readFileSync(join(__dirname, file), 'utf8');
      expect(source, `${file} no longer registers \`${name}\``).toContain(
        `name: '${name}'`,
      );
    }
  });

  it('an undeclared property becomes `unknownProperty` and never names itself', () => {
    const probe = new Probe();
    Object.assign(probe, { smuggled: 'x' });
    const errors = validateSync(probe, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    const smuggled = fieldFailures(errors).find(
      (f) => f.rule === UNKNOWN_PROPERTY_RULE,
    );

    expect(
      smuggled,
      'forbidNonWhitelisted produced no unknown-property failure',
    ).toBeDefined();
    /*
     * The field NAME is still carried — the web needs it to look up a label and will find none —
     * but the RULE is normalised away from `whitelistValidation`, whose English is «property
     * smuggled should not exist». That sentence names our own key, which is the class of text
     * decision 172 removes.
     */
    expect(smuggled?.field).toBe('smuggled');
    expect(smuggled?.params).toBeUndefined();
  });

  it('two rules failing on ONE field are two failures, not one', () => {
    class Both {
      @MinLength(5)
      @Matches(/^[0-9]+$/)
      code!: string;
    }
    const instance = new Both();
    instance.code = 'ab';

    const failures = fieldFailures(validateSync(instance));
    const rules = failures
      .filter((f) => f.field === 'code')
      .map((f) => f.rule)
      .sort();
    // ⛔ Not de-duplicated by field: "too short" and "not digits" send a reader to different places.
    expect(rules).toEqual(['matches', 'minLength']);
  });
});

describe('the body the pipe answers with', () => {
  const exception = validationExceptionFactory(
    validateSync(allWrong(), { whitelist: true, forbidNonWhitelisted: true }),
  );
  const body = exception.getResponse() as Record<string, unknown>;

  it('answers 400 with the stable code', () => {
    expect(exception.getStatus()).toBe(400);
    expect(body.code).toBe(VALIDATION_FAILED);
    expect(body.error).toBe('Bad Request');
  });

  it('🔴 AND `message` IS STILL AN ARRAY OF STRINGS, WHICH THREE THINGS DEPEND ON', () => {
    /*
     * `api-client.ts` discriminates a field complaint from a domain refusal by
     * `Array.isArray(body.message)`; `actionErrorText` withholds it from the screen on that basis;
     * and `complaints.spec.ts` asserts the raw English never renders. Replacing the array with the
     * new `fields` would turn a structural discriminator into a prose match and would silently
     * un-withhold the English on every screen not yet wired. ⟶ `fields` is ADDITIVE.
     */
    expect(Array.isArray(body.message)).toBe(true);
    expect(
      (body.message as unknown[]).every((m) => typeof m === 'string'),
    ).toBe(true);
    expect((body.message as string[]).length).toBeGreaterThan(0);
  });

  it('carries one `fields` entry per failing rule', () => {
    const fields = body.fields as { field: string; rule: string }[];
    expect(Array.isArray(fields)).toBe(true);
    // Fifteen fields are wrong in `allWrong()`, each on exactly one rule.
    expect(fields).toHaveLength(15);
    expect(new Set(fields.map((f) => f.field)).size).toBe(15);
  });

  it('⛔ AND NO `fields` ENTRY CARRIES ANY PROSE', () => {
    /*
     * The one assertion that would catch somebody "helpfully" putting the English message back on
     * the structured half, which is how a screen would quietly start rendering it again.
     */
    const fields = body.fields as Record<string, unknown>[];
    for (const entry of fields) {
      expect(Object.keys(entry).sort()).toEqual(
        entry.params === undefined
          ? ['field', 'rule']
          : ['field', 'params', 'rule'],
      );
      expect(JSON.stringify(entry)).not.toMatch(
        /must be|should not|longer than|shorter than/,
      );
    }
  });
});

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════════
 * 🔴 AND THE REAL DTOs ON THE DEMO PATH, BECAUSE A PROBE CLASS CANNOT SEE THEM.
 *
 * Everything above runs over `Probe`, which this file declares. That proves the MACHINERY and is
 * blind to adoption: a plant putting `premium` back on `@Matches` left all 31 tests above GREEN,
 * because `Probe.premium` carries `@IsMoneyString` whatever the real DTO says. **A plant that fails
 * to bite reads exactly like a guard that works** — the recorded lesson, and this is what it costs.
 *
 * ⟶ These run the SHIPPING DTO classes. The api e2e cannot run on this machine (the recorded
 * db-test credential failure), so a unit test over the real class is the only local place the
 * adoption is checkable at all.
 */
describe('the real DTOs reach her sentences — adoption, not machinery', () => {
  it("🔴 `QuotationTermsDto.premium` IS `isMoneyString` — the owner's own worked example", () => {
    const dto = new QuotationTermsDto();
    // «ألف» — her example, verbatim.
    dto.premium = 'ألف';

    const failures = fieldFailures(validateSync(dto, { whitelist: true }));
    const premium = failures.find((f) => f.field === 'premium');

    expect(premium?.rule).toBe('isMoneyString');
    /*
     * ⛔ AND NOT `matches`. That is what it was before this batch, and `matches` is the rule name
     * for all 114 of that decorator's uses — money, a date shape, a nationality code, an IBAN — so
     * the web could only ever offer the generic format sentence #17 instead of her #10.
     */
    expect(premium?.rule).not.toBe('matches');
  });

  it('`deductible` and `liabilityLimit` moved with it, so the DTO has one spelling for one rule', () => {
    const dto = new QuotationTermsDto();
    dto.premium = '1100.500';
    dto.deductible = 'كثير';
    dto.liabilityLimit = 'أكثر';

    const byField = new Map(
      fieldFailures(validateSync(dto, { whitelist: true })).map((f) => [
        f.field,
        f.rule,
      ]),
    );
    expect(byField.get('deductible')).toBe('isMoneyString');
    expect(byField.get('liabilityLimit')).toBe('isMoneyString');
    // And a valid premium produces no failure at all, so the rule still accepts money.
    expect(byField.has('premium')).toBe(false);
  });

  it('⛔ AND THE CURRENCY FIELD IS STILL `matches`, so the two are told apart', () => {
    // The evidence that `IsMoneyString` narrowed the money fields rather than relabelling every
    // pattern on the class.
    const dto = new QuotationTermsDto();
    dto.premium = '1100.500';
    dto.currency = 'JORDAN';

    const failures = fieldFailures(validateSync(dto, { whitelist: true }));
    expect(failures.find((f) => f.field === 'currency')?.rule).toBe('matches');
  });

  it('🔴 `NotifyClaimDto.lossDate` IS `isNotFutureDate` — her sentence #20 on the demo path', () => {
    /*
     * The clock is frozen: a literal future date would eventually stop being one.
     */
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-29T12:00:00.000Z'));
    try {
      const dto = new NotifyClaimDto();
      dto.policyId = '11111111-1111-4111-8111-111111111111';
      dto.lossDate = '2027-06-01';
      dto.causeOfLoss = 'حريق في المستودع';
      dto.estimatedLoss = '18500.000';

      const failures = fieldFailures(validateSync(dto, { whitelist: true }));
      expect(failures.find((f) => f.field === 'lossDate')?.rule).toBe(
        'isNotFutureDate',
      );

      // And a PAST loss date passes, so the rule did not break the ordinary case.
      dto.lossDate = '2026-06-01';
      const ok = fieldFailures(validateSync(dto, { whitelist: true }));
      expect(ok.filter((f) => f.field === 'lossDate')).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("`RecordAdjusterProgressDto`'s two stamps carry it too — «the survey» is named in her ruling", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-29T12:00:00.000Z'));
    try {
      const dto = new RecordAdjusterProgressDto();
      dto.surveyCompletedAt = '2027-06-01';
      dto.investigationCompletedAt = '2027-06-02';

      const byField = new Map(
        fieldFailures(validateSync(dto, { whitelist: true })).map((f) => [
          f.field,
          f.rule,
        ]),
      );
      expect(byField.get('surveyCompletedAt')).toBe('isNotFutureDate');
      expect(byField.get('investigationCompletedAt')).toBe('isNotFutureDate');
    } finally {
      vi.useRealTimers();
    }
  });
});

/** Walk 3, part 2, row 4: an empty box was told a length or a shape about nothing. */
describe('an empty box is told that it is empty', () => {
  const told = (body: object) =>
    Object.fromEntries(
      fieldFailures(validateSync(plainToInstance(CreateCustomerDto, body))).map(
        ({ field, rule }) => [field, rule],
      ),
    );
  const person = {
    customerType: 'INDIVIDUAL',
    givenName: 'سامي',
    familyName: 'النور',
    nationalId: '9881012345',
    dateOfBirth: '1988-01-01',
    nationality: 'JO',
    contactPhone: '+962790000000',
    contactEmail: 'a@b.test',
    languagePreference: 'AR',
  };

  it('fills or chooses, one failure for one box', () => {
    expect(told(person)).toEqual({});
    expect(
      told({
        ...person,
        givenName: ' ',
        nationalId: '',
        dateOfBirth: undefined,
        nationality: '',
      }),
    ).toEqual({
      givenName: 'isNotEmpty',
      nationalId: 'isNotEmpty',
      dateOfBirth: 'isNotEmpty',
      nationality: 'isChosen',
    });
  });

  it('a value that is wrong keeps its own rule', () => {
    expect(told({ ...person, nationality: 'Jordan' })).toEqual({
      nationality: 'isNationality',
    });
  });

  it('a national number: ten digits is what a short one is told, never «5 to 40 characters»', () => {
    // With a nationality beside it, the service says it in one sentence (NATIONAL_NUMBER_NOT_TEN_DIGITS).
    expect(told({ ...person, nationalId: '123' })).toEqual({});
    expect(
      told({ ...person, nationalId: '123', nationality: undefined }),
    ).toEqual({ nationalId: 'isNationalNumber', nationality: 'isChosen' });
    expect(told({ ...person, nationality: 'IQ', nationalId: '123' })).toEqual({
      nationalId: 'isLength',
    });
  });
});

/**
 * OWNER DECISION 242 — a free text that holds twelve digits in a row is refused WITH ITS REASON.
 *
 * It used to fail as `matches`, the name a telephone number or a nationality code fails under, so
 * a screen could only say the format was wrong. The rule has a name of its own now, and what it
 * refuses has not moved: eleven digits pass and twelve do not.
 */
describe('a long run of digits in a free text has a rule name of its own', () => {
  class Note {
    @IsString()
    @NoLongDigitRun()
    reason!: string;

    @IsString()
    @Matches(/^[A-Z]{2}$/)
    nationality!: string;
  }

  function rulesFor(reason: string): string[] {
    const note = new Note();
    note.reason = reason;
    note.nationality = 'JO';
    return fieldFailures(validateSync(note))
      .filter((f) => f.field === 'reason')
      .map((f) => f.rule);
  }

  it('twelve digits in a row fail as `noLongDigitRun`, and never as `matches`', () => {
    expect(rulesFor('paid from 123456789012 today')).toEqual([
      'noLongDigitRun',
    ]);
  });

  it('eleven digits in a row pass', () => {
    expect(rulesFor('paid from 12345678901 today')).toEqual([]);
  });

  it('a record id whose last group is all digits still passes', () => {
    expect(rulesFor('see 0f8fad5b-d9cb-469f-a165-123456789012')).toEqual([]);
  });

  it('⛔ and another pattern on the same form still fails as `matches`', () => {
    const note = new Note();
    note.reason = 'a short note';
    note.nationality = 'jordan';
    expect(
      fieldFailures(validateSync(note)).map((f) => [f.field, f.rule]),
    ).toEqual([['nationality', 'matches']]);
  });

  it('carries no figure and keeps the English a developer reads', () => {
    const note = new Note();
    note.reason = '123456789012';
    note.nationality = 'JO';
    const errors = validateSync(note);
    expect(fieldFailures(errors)).toEqual([
      { field: 'reason', rule: 'noLongDigitRun' },
    ]);
    expect(errors[0]?.constraints?.noLongDigitRun).toBe(
      'reason must not contain a run of 12+ digits — record a payment-method / account change through an approved payment channel (Process 38), not free text',
    );
  });
});
