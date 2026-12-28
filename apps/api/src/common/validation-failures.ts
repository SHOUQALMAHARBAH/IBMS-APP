import { BadRequestException } from '@nestjs/common';
import { getMetadataStorage, type ValidationError } from 'class-validator';

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════════
 * OWNER DECISION 172 — A VALIDATION FAILURE TRAVELS AS A CODE, NOT AS AN ENGLISH SENTENCE.
 *
 * Her own example: Ahmad types «ألف» in the premium field and the screen shows
 * `premium must be a decimal string with at most 3 decimal places`. That sentence is the
 * ValidationPipe naming OUR OWN COLUMN, in English, on an Arabic-first screen — and the rule she
 * gave with it is absolute: «لا رقم داخلي على الشاشة» and no field name, code or framework phrasing
 * ever reaches a reader.
 *
 * ⟶ So the server says WHICH RULE refused WHICH FIELD, and the web owns the words. That split is
 * the whole design: one Arabic sentence per rule in one place on the web, so every screen is fixed
 * at once rather than 288 call sites being edited one at a time.
 *
 * ## WHY THE RULE CODE IS THE DECORATOR'S OWN NAME
 *
 * `ValidationError.constraints` is keyed by the constraint's name — `isUuid`, `minLength`,
 * `matches` — and that key is the DECORATOR'S IDENTITY rather than its prose. It does not move when
 * somebody rewords a `message:` option, and it is the same key whatever language the message is in.
 * Measured: all 28 decorator kinds in use resolve to a stable camel-case name, and the four custom
 * ones keep the name their `registerDecorator` call gives them.
 *
 * ⛔ SO NO MESSAGE TEXT IS PARSED ANYWHERE IN HERE. Reading the number out of «must be longer than
 * or equal to 10 characters» would make a library's English a wire format, and ~60 of our own sites
 * override `message:` with hand-written prose, so that parse would silently find nothing on exactly
 * the fields whose authors cared most.
 *
 * ## AND THE NUMBERS COME FROM THE DECORATOR CALL, NOT FROM ITS SENTENCE
 *
 * Eight of her sentences need a figure — «{العدد}», «{الأدنى}», «{الأعلى}». That figure is written
 * in the decorator (`@MinLength(10)`), and `getMetadataStorage()` hands it over directly:
 * `getTargetValidationMetadatas` returns a row per decorator whose `.name` is the constraint name
 * and whose `.constraints` is the ARGUMENT ARRAY. Joining on `(property, name)` gives the exact
 * values with nothing parsed. Probed before this file was written, on the real library version.
 *
 * ⚠️ AND `@Length(3, 80)` REPORTS ONLY THE BOUND IT VIOLATED. Its message reads «must be longer
 * than or equal to 3 characters» whichever bound failed, so a prose reader could not tell her
 * sentence #5 from #7. The args carry both bounds, so the web decides: one bound → #5 or #6, two
 * bounds → #7.
 */

/** One field the pipe refused, as the wire carries it. ⛔ No prose: a rule name and its figures. */
export interface FieldFailure {
  /**
   * The field's path on the DTO, dotted for a nested object (`insured.dateOfBirth`).
   *
   * ⛔ This is NOT shown to anybody. It is how the screen finds which of ITS OWN labels to put in
   * «{الخانة}» — the web holds `{ premium: t('policyPremiumLabel') }` and looks the label up here.
   * A field with no label on that screen renders her generic sentence rather than this string.
   */
  field: string;
  /** The class-validator constraint name — `isUuid`, `minLength`, `isMoneyString`. */
  rule: string;
  /** The decorator's own arguments, when it had any. `@Length(3, 80)` gives `[3, 80]`. */
  params?: readonly (string | number)[];
}

/**
 * `forbidNonWhitelisted` refuses a property no DTO declares, and that is not a field anybody typed
 * — it is a screen sending a key the route does not take, which is a programming fault. It is
 * carried so the shape is total, and the web maps it to her generic sentence rather than naming the
 * property: «property foo should not exist» is exactly the class of text decision 172 removes.
 */
export const UNKNOWN_PROPERTY_RULE = 'unknownProperty';

/** The body the pipe answers with. `fields` is the new half; everything else is unchanged. */
export interface ValidationFailureBody {
  statusCode: 400;
  /**
   * ⛔ KEPT, AND KEPT AS AN ARRAY. Three things already depend on this shape and none of them is a
   * reader: `api-client.ts` discriminates a field complaint from a domain refusal by
   * `Array.isArray(body.message)`, `actionErrorText` withholds it from the screen on that basis,
   * and `complaints.spec.ts` asserts the raw text never renders. Replacing it would turn a
   * structural discriminator into a prose match, and would silently un-withhold the English on
   * every screen that has not been wired yet. ⟶ `fields` is ADDITIVE.
   */
  message: string[];
  error: 'Bad Request';
  /** The stable half. A screen reads this and never `message`. */
  code: typeof VALIDATION_FAILED;
  fields: FieldFailure[];
}

/** One code for "the pipe refused a field", so a screen can tell it from a domain refusal. */
export const VALIDATION_FAILED = 'VALIDATION_FAILED';

/**
 * A DTO class, as `ValidationError.target.constructor` hands it over.
 *
 * ⛔ NOT the bare `Function` type: `@typescript-eslint/no-unsafe-function-type` refuses it, and it
 * is right to — `Function` accepts any callable and says nothing about what may be read off it.
 * Only `name` is read, and `getTargetValidationMetadatas` takes the class itself.
 */
type MetadataTarget = (new (...args: never[]) => unknown) & { name: string };

/**
 * The ONE metadata row shape this file depends on.
 *
 * ⚠️ DECLARED RATHER THAN INFERRED, because `getTargetValidationMetadatas` is typed to return
 * `any[]` — so every field read off a row is an `@typescript-eslint/no-unsafe-member-access` error,
 * and silencing those with a cast would hide exactly the three properties a class-validator upgrade
 * could rename. Writing the shape out is the assertion: these three names are the contract, and
 * `validation-failures.spec.ts` proves each of them against the real library.
 *
 * `name` is the constraint name (`minLength`), NOT the decorator's exported name (`MinLength`) —
 * the custom validators register camelCase and the spec pins each one.
 */
interface ValidationMetadataRow {
  propertyName?: string;
  name?: string;
  constraints?: unknown;
}

/**
 * The decorator arguments for one `(property, rule)` pair, read off class-validator's own metadata.
 *
 * Returns `undefined` rather than `[]` when the decorator took no arguments, so "no figures" and
 * "a figure that happens to be absent" stay different facts on the wire.
 */
function argsFor(
  target: unknown,
  property: string,
  rule: string,
): readonly (string | number)[] | undefined {
  const constructor = (target as { constructor?: MetadataTarget } | undefined)
    ?.constructor;
  if (typeof constructor !== 'function') return undefined;

  let rows: readonly ValidationMetadataRow[];
  try {
    /*
     * ⛔ NO `as` CAST HERE. The library types this `any[]`, which is assignable to the declared row
     * type on its own — so a cast is `@typescript-eslint/no-unnecessary-type-assertion`, and it is
     * right: the ANNOTATION on `rows` is what makes every read below type-checked, and a cast would
     * merely restate it while looking like it were doing the work.
     */
    rows = getMetadataStorage().getTargetValidationMetadatas(
      constructor,
      constructor.name,
      false,
      false,
    );
  } catch {
    /*
     * A metadata read must never turn a 400 into a 500. The figures are a nicety — her sentences
     * #5, #6, #7, #12, #13, #14, #16 and #24 are the only ones that use them, and the web falls
     * back to a parameterless sentence when they are missing. A refusal that cannot say "10
     * characters" is worse than one that can and better than a crash.
     */
    return undefined;
  }

  for (const row of rows) {
    if (row.propertyName !== property || row.name !== rule) continue;
    const args = row.constraints;
    if (!Array.isArray(args) || args.length === 0) return undefined;
    // Only scalars travel. An `@IsIn([...])` carries the whole allowed list and an `@Matches`
    // carries a RegExp; neither belongs on a wire a screen reads, and her sentences for both (#9,
    // #17) take no figure.
    const scalars = args.filter(
      (arg): arg is string | number =>
        typeof arg === 'number' || typeof arg === 'string',
    );
    return scalars.length > 0 ? scalars : undefined;
  }
  return undefined;
}

/** A list's rules: an empty one was not chosen, where an empty box was not filled. */
const CHOICE_RULES = new Set([
  'isIn',
  'isEnum',
  'isUuid',
  'isNationality',
  'isCountryCode',
]);

/** Rules about more than this one box, or about a box nothing is written in. */
const NOT_ABOUT_EMPTINESS = new Set([
  'isArray',
  'arrayMinSize',
  'arrayNotEmpty',
  'isBoolean',
  'isObject',
  'equals',
  'isNotCbjApproval',
  'customerTypeFieldCoherence',
  'assetFieldCoherence',
]);

/**
 * WHAT AN EMPTY BOX IS TOLD — walk 3, part 2, row 4. Every rule on a field fails when it is empty,
 * and the first one spoke: «الاسم الأول لا تزيد على 150 حرفاً» about a name nobody had typed. An
 * empty value has one fault, whatever else its rules measure.
 */
function emptinessRule(error: ValidationError): string | null {
  const value: unknown = error.value;
  const empty =
    value === undefined ||
    value === null ||
    (typeof value === 'string' && value.trim() === '');
  const rules = Object.keys(error.constraints ?? {});
  if (!empty || rules.length === 0) return null;
  if (rules.some((rule) => NOT_ABOUT_EMPTINESS.has(rule))) return null;
  return rules.some((rule) => CHOICE_RULES.has(rule))
    ? 'isChosen'
    : 'isNotEmpty';
}

/**
 * Flatten the pipe's nested errors into one failure per (field, rule).
 *
 * A field can fail two rules at once — `@MinLength(3)` and `@Matches(...)` on one property — and
 * both are carried, in the order class-validator reports them, so the web can show the first and a
 * later batch can decide whether to show more. ⛔ Nothing is de-duplicated by field: two rules are
 * two facts.
 */
export function fieldFailures(
  errors: readonly ValidationError[],
  prefix = '',
): FieldFailure[] {
  const out: FieldFailure[] = [];

  for (const error of errors) {
    const field = prefix ? `${prefix}.${error.property}` : error.property;

    const empty = emptinessRule(error);
    if (empty) out.push({ field, rule: empty });

    for (const rule of empty ? [] : Object.keys(error.constraints ?? {})) {
      // `whitelistValidation` is `forbidNonWhitelisted`'s own constraint name.
      const normalised =
        rule === 'whitelistValidation' ? UNKNOWN_PROPERTY_RULE : rule;
      const params =
        normalised === UNKNOWN_PROPERTY_RULE
          ? undefined
          : argsFor(error.target, error.property, rule);
      out.push(
        params
          ? { field, rule: normalised, params }
          : { field, rule: normalised },
      );
    }

    if (error.children && error.children.length > 0) {
      out.push(...fieldFailures(error.children, field));
    }
  }

  return out;
}

/** The English the pipe would have produced, kept for the developer and for `message`'s shape. */
function englishMessages(errors: readonly ValidationError[]): string[] {
  const out: string[] = [];
  for (const error of errors) {
    out.push(...Object.values(error.constraints ?? {}));
    if (error.children && error.children.length > 0)
      out.push(...englishMessages(error.children));
  }
  return out;
}

/**
 * `ValidationPipe`'s `exceptionFactory` — the one place a validation refusal is shaped.
 *
 * ⚠️ AND IT IS REGISTERED IN TWO PLACES THAT MUST NOT DIVERGE: `main.ts` and
 * `test/utils/test-app.ts`, which mirrors bootstrap deliberately. `validation-pipe-parity.spec.ts`
 * is the guard — a factory on one and not the other means every api e2e asserts a body no browser
 * ever receives.
 */
export function validationExceptionFactory(
  errors: ValidationError[],
): BadRequestException {
  const body: ValidationFailureBody = {
    statusCode: 400,
    message: englishMessages(errors),
    error: 'Bad Request',
    code: VALIDATION_FAILED,
    fields: fieldFailures(errors),
  };
  return new BadRequestException(body);
}
