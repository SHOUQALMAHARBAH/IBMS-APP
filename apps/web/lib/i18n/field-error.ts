import { CUSTOMER_FILE_KINDS } from '@ibms/db/customer-entity-kind';
import { ApiError } from '../auth/api-client';
import { DOMAIN_REFUSAL_SENTENCE, isDomainRefusalCode } from './domain-refusal';
import { nounOfLabel } from './refusal-noun';
import type { TranslationKey } from './translations';
import {
  decodeMissingFields,
  missingFieldsInWords,
} from '../customer/file-fields';

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════════
 * OWNER DECISION 172 — THE ONE MAP FROM A REFUSAL TO ONE OF HER THIRTY-FOUR SENTENCES.
 *
 * «كل رسالة خطأ في النظام تصير جملة عربية من الجمل الأربع والثلاثين أدناه، تحت الخانة الغلط نفسها،
 * والخطأ الذي لا جملة له يأخذ «حدث خطأ ما — حاول مرة أخرى.» بلا أي رمز للموظف.»
 *
 * ## WHY IT IS ONE PLACE
 *
 * Measured: `err.message` is rendered at 288 sites across 146 files, and `instanceof ApiError`
 * appears 327 times in `app/` alone. Fixing that one site at a time is 288 chances to half-convert
 * a screen, and a screen with some Arabic sentences and some English validator text is worse than
 * one with none — the reader cannot tell which they are looking at. ⟶ The map lives here, a screen
 * passes its own field labels, and every screen that adopts it is fixed completely.
 *
 * ## ⛔ NOTHING HERE READS A MESSAGE
 *
 * The server sends `code: 'VALIDATION_FAILED'` and a `fields` array of `{ field, rule, params }`.
 * This file keys on `rule`. ⛔ It never matches on `err.message`, because matching on prose makes a
 * sentence a wire format — `api-client.ts`'s own comment says so, and that is the rule that keeps a
 * reworded English message from silently changing which Arabic sentence a reader sees.
 *
 * ## AND A RULE WITH NO SENTENCE OF ITS OWN TAKES #4, NOT #32
 *
 * Her #4 IS the field-level catch-all, in her own words: «قيمة بشكل غلط ما إلها جملة خاصّة» — a
 * value in a wrong shape that has no sentence of its own. So an unmapped FIELD rule renders «قيمة
 * {الخانة} غير صحيحة.», which is true and useful and names the field.
 *
 * #32 is for something else: her question 2 asks about «خطأ ما إله جملة بالقائمة (شي ما توقّعناه)»
 * — an error we did not anticipate at all, which is a refusal with no field to attach to. ⟶ The two
 * fallbacks are different because the two situations are, and conflating them would answer "which
 * box is wrong?" with "something went wrong".
 */

/** One field the server refused, exactly as `fields` carries it. ⛔ No prose. */
export interface WireFieldFailure {
  field: string;
  rule: string;
  params?: readonly (string | number)[];
}

/** The code `validation-failures.ts` puts on a pipe refusal. */
export const VALIDATION_FAILED = 'VALIDATION_FAILED';

/**
 * The field's own Arabic label on the screen showing the error, keyed by the DTO property name.
 *
 * Her ruling: «`{الخانة}` filled by that field's own Arabic label on that screen.» So a screen
 * builds `{ premium: t('policyPremiumLabel') }` from the words it already printed over its inputs,
 * and ⛔ there is no central glossary of field names — two screens may legitimately call one column
 * different things, and the word a reader needs is the one in front of them.
 */
export type FieldLabels = Readonly<Record<string, string>>;

/**
 * A sentence with the places its figures go, so a rule's arity is declared once rather than
 * inferred at each use.
 *
 * `params` names which of the decorator's arguments fill «{العدد}» / «{الأدنى}» / «{الأعلى}», in
 * the order the server sends them. An empty list means the sentence takes no figure.
 */
interface Sentence {
  key: TranslationKey;
  /**
   * Which of her tokens this sentence spells, and which wire argument fills each.
   *
   * 🔴 `from` IS EXPLICIT RATHER THAN POSITIONAL, AND A DEFECT IS WHY. The first version of this
   * interface was `params: Token[]` and filled them from `wire.params[index]` in order — which is
   * right only while a sentence's tokens and the decorator's arguments line up one for one. They do
   * not: `@Length(1, 200)` renders #6, whose token is «{العدد}» and whose figure is the argument at
   * index ONE. That version therefore looked up the token `الأعلى` against a sentence spelling
   * `العدد`, found nothing, and rendered «لا تزيد على {العدد} حرفاً» with the braces showing — at a
   * broker. Caught by this file's own brace sweep over every rule × every arity.
   */
  params?: readonly { token: 'العدد' | 'الأدنى' | 'الأعلى'; from: number }[];
  /** True when the sentence contains «{الخانة}» and therefore needs the field's label. */
  needsLabel: boolean;
}

/** Decision 172 #4 — the field-level catch-all, and the fallback for any rule not named below. */
const INVALID_VALUE: Sentence = { key: 'errInvalidValue', needsLabel: true };

/**
 * rule → sentence. The rule is a class-validator constraint NAME, pinned on the api side by
 * `validation-failures.spec.ts` against the real library.
 *
 * ⚠️ THE NAMES ARE camelCase AND THAT INCLUDES THE CUSTOM ONES. `@IsCalendarDate` registers
 * `isCalendarDate`; a key differing only in its first letter falls silently to #4, which is a real
 * Arabic sentence and therefore looks like success. The api spec asserts each registered name.
 */
const BY_RULE: Readonly<Record<string, Sentence>> = {
  /* #3 — required. */
  isDefined: { key: 'errRequired', needsLabel: true },
  isNotEmpty: { key: 'errRequired', needsLabel: true },
  /* Empty, and the box is a list: nothing is typed into it. */
  isChosen: { key: 'errChooseFromList', needsLabel: true },

  /* #5 / #6 / #7 — text length. `isLength` chooses between them on its arity, below. */
  minLength: {
    key: 'errTooShort',
    params: [{ token: 'العدد', from: 0 }],
    needsLabel: true,
  },
  maxLength: {
    key: 'errTooLong',
    params: [{ token: 'العدد', from: 0 }],
    needsLabel: true,
  },
  isLength: {
    key: 'errLengthBetween',
    params: [
      { token: 'الأدنى', from: 0 },
      { token: 'الأعلى', from: 1 },
    ],
    needsLabel: true,
  },

  /* #8 — an internal id is always a list choice on a screen; never typed (decision 170). */
  isUuid: { key: 'errChooseFromList', needsLabel: true },

  /* #9 — outside the allowed set. */
  isIn: { key: 'errValueNotAvailable', needsLabel: true },
  isEnum: { key: 'errValueNotAvailable', needsLabel: true },

  /* #10 — money. Reachable only because `IsMoneyString` gives it a rule name of its own. */
  isMoneyString: { key: 'errMoneyShape', needsLabel: true },

  /* #11 / #12 / #13 — numbers. */
  isInt: { key: 'errWholeNumber', needsLabel: true },
  min: {
    key: 'errBelowMinimum',
    params: [{ token: 'الأدنى', from: 0 }],
    needsLabel: true,
  },
  max: {
    key: 'errAboveMaximum',
    params: [{ token: 'الأعلى', from: 0 }],
    needsLabel: true,
  },

  /* #15 — a letter where digits belong. */
  isNumber: { key: 'errDigitsOnly', needsLabel: false },
  isNumberString: { key: 'errDigitsOnly', needsLabel: false },

  /* #17 — a format with no sentence of its own: telephone, national ID, IBAN. */
  matches: { key: 'errFormat', needsLabel: true },
  isNationality: { key: 'errFormat', needsLabel: true },
  isCountryCode: { key: 'errFormat', needsLabel: true },

  /* #16 — a Jordanian's national number is ten digits (owner decision 234). */
  isNationalNumber: {
    key: 'errExactDigits',
    params: [{ token: 'العدد', from: 0 }],
    needsLabel: true,
  },

  /*
   * OWNER DECISION 242 — twelve digits or more in a row in a free text. It arrived as `matches`
   * and took #17, «صيغة {الخانة} غير صحيحة.», which says nothing about digits. The api names the
   * rule now, and the sentence says what is refused and why. It names no box: it stands under one.
   */
  noLongDigitRun: { key: 'm18cNoLongDigitRun', needsLabel: false },

  /* #18 — email. */
  isEmail: { key: 'errEmail', needsLabel: false },

  /* #19 — dates. All three date rules take the one shape sentence. */
  isIso8601: { key: 'errDate', needsLabel: false },
  isDateString: { key: 'errDate', needsLabel: false },
  isCalendarDate: { key: 'errDate', needsLabel: false },

  /* #20 — a past-event date given in the future. The api names this rule explicitly. */
  isNotFutureDate: { key: 'errPastEventDate', needsLabel: false },

  /* #23 / #24 — how many were chosen. */
  arrayMinSize: { key: 'errChooseAtLeastOne', needsLabel: false },
  arrayNotEmpty: { key: 'errChooseAtLeastOne', needsLabel: false },
  arrayMaxSize: {
    key: 'errChooseAtMost',
    params: [{ token: 'العدد', from: 0 }],
    needsLabel: false,
  },

  /* #25 — a link. */
  isUrl: { key: 'errUrl', needsLabel: false },
};

/**
 * The rules this map deliberately does NOT name, each with the reason, so the fallback to #4 is a
 * decision rather than an oversight.
 *
 * ⛔ This list is not an exemption mechanism — every entry here still renders one of her sentences.
 * It exists so `decision-172.strings.test.ts` can assert the set of unmapped rules is exactly this
 * and not growing silently, which is the only way a rule added to a DTO without a sentence becomes
 * visible to the next reader.
 */
export const RULES_WITHOUT_THEIR_OWN_SENTENCE: Readonly<
  Record<string, string>
> = {
  isString:
    'A type failure, not a shape failure. A reader typing into a text box cannot produce it — it ' +
    'needs a screen sending a number where a string belongs, which is a programming fault. #4.',
  isBoolean:
    'A type failure. A checkbox sends a boolean or nothing, so reaching this needs a screen ' +
    'sending a string where a flag belongs — a programming fault, not a reader mistake. #4.',
  isObject:
    'A type failure on a nested group of fields. There is no single input for a reader to have ' +
    "got wrong, and the group's own fields report themselves separately. #4.",
  isArray:
    'A type failure on a multi-select. The control sends a list or nothing; a non-list means the ' +
    'screen built the body wrongly, which no sentence of hers is addressed to. #4.',
  isBooleanString:
    'A query-string flag, two uses, both on reads a screen builds itself. A reader never types ' +
    'one, so there is no box for «{الخانة}» to name. #4.',
  equals:
    'Two uses, both confirmations of a fixed value the screen supplies. A reader who could get it ' +
    'wrong would be told «قيمة {الخانة} غير صحيحة.», which is exactly right.',
  arrayUnique:
    'The same thing chosen twice. Her table has no sentence for it and #4 names the field, which ' +
    'is what a reader needs in order to look at their own selection.',
  isNotCbjApproval:
    'The guard refusing a CBJ approval recorded as free text. Its English is a PARAGRAPH telling ' +
    'an engineer where the fact belongs, and no sentence of hers covers it. ⚠️ REPORTED as an ' +
    'empty cell rather than papered over: #4 names the field and says no more, which is honest.',
  customerTypeFieldCoherence:
    'A CLASS-level constraint: individual-only fields sent on a corporate form. It belongs to no ' +
    'single field, so there is no «{الخانة}» to fill. ⚠️ An empty cell — and the screens prevent ' +
    'it by showing one form or the other.',
  assetFieldCoherence:
    'A CLASS-level constraint: a vehicle asset carrying a declared value, or a non-vehicle one ' +
    'carrying a fleet count. As with the customer form it belongs to no single field, so there is ' +
    'no «{الخانة}» to fill. ⚠️ An empty cell, and the screen prevents it by branching its inputs.',
  unknownProperty:
    'A property no DTO declares — the screen sending a key the route does not take. ⛔ Never names ' +
    'the property: «property foo should not exist» is the class of text this decision removes.',
};

/** Her #16 and #14 have no rule that produces them yet — recorded so the gap is a stated one. */
export const SENTENCES_WITH_NO_RULE_YET: Readonly<Record<string, string>> = {
  errExactDigits:
    '#16, an exact digit count. Every fixed-length number in the api is a `@Matches` with its own ' +
    'pattern, so it arrives as `matches` and takes #17. Reaching #16 needs a named rule per field ' +
    'length, which is a build and not a map entry.',
  errNumberBetween:
    '#14, a number between two bounds. `@Min(0)` and `@Max(100)` on one field are two separate ' +
    'rules and fail one at a time, so a reader is told the bound they crossed (#12 or #13) rather ' +
    'than both. ⚠️ A stated judgement: #14 would need the two rules merged on the api side.',
  errEndBeforeStart:
    '#21, an end date before its start. A cross-field rule; the api expresses these as domain ' +
    'refusals rather than DTO constraints, so it arrives as a 422 with its own code.',
  errDateOfBirth:
    '#22. `@IsDateOfBirth` composes `@Matches` and `isCalendarDate`, so it arrives as one of those ' +
    'and takes #19. Reaching #22 needs the composite to register its own name.',
  errDuplicate:
    '#30, already recorded. A uniqueness violation is a 409 from the database, not a pipe refusal; ' +
    'it is wired through `refusalSentence` below rather than through the field map.',
};

/**
 * `@Length(min, max)` is three sentences depending on how many bounds it was given.
 *
 * ⚠️ AND THE LIBRARY'S MESSAGE CANNOT TELL THEM APART. `isLength` reports «must be longer than or
 * equal to 3 characters» whichever bound was violated, so only the decorator's ARGS distinguish
 * «{الخانة} بين {الأدنى} و{الأعلى} حرفاً» from «{الخانة} {العدد} أحرف على الأقل».
 *
 * ⚠️ AND `@Length(1, 200)` IS THE COMMON SHAPE IN THIS api — a minimum of 1, which is "not empty"
 * wearing a length rule. A reader who submits an empty box should be told it is REQUIRED (#3), not
 * that it must be «بين 1 و200 حرفاً», which reads as arithmetic about a box they left alone.
 */
function lengthSentence(
  params: readonly (string | number)[] | undefined,
): Sentence {
  if (!params || params.length === 0) return INVALID_VALUE;
  const [min] = params;
  if (params.length === 1) {
    return {
      key: 'errTooShort',
      params: [{ token: 'العدد', from: 0 }],
      needsLabel: true,
    };
  }
  if (min === 1) {
    /*
     * The minimum carries no information a reader can act on; the maximum does. ⚠️ AND THE FIGURE
     * IS THE ARGUMENT AT INDEX ONE while the sentence's token is «{العدد}» — the exact mismatch
     * that made the positional version of `Sentence.params` render literal braces.
     */
    return {
      key: 'errTooLong',
      params: [{ token: 'العدد', from: 1 }],
      needsLabel: true,
    };
  }
  return {
    key: 'errLengthBetween',
    params: [
      { token: 'الأدنى', from: 0 },
      { token: 'الأعلى', from: 1 },
    ],
    needsLabel: true,
  };
}

/** The sentence one failure takes, before any word is looked up. */
function sentenceFor(failure: WireFieldFailure): Sentence {
  if (failure.rule === 'isLength') return lengthSentence(failure.params);
  return BY_RULE[failure.rule] ?? INVALID_VALUE;
}

type Translate = (
  key: TranslationKey,
  params?: Record<string, string | number>,
) => string;

/**
 * Render one failure as her sentence.
 *
 * `labels` is the screen's own map. A field with no label there takes a sentence needing none —
 * because «قيمة customerId غير صحيحة.» would put a column name on the screen, which is the one
 * thing decision 172 forbids outright.
 */
function render(
  failure: WireFieldFailure,
  t: Translate,
  labels: FieldLabels,
): string {
  const sentence = sentenceFor(failure);
  const label = labels[failure.field];

  if (sentence.needsLabel && !label) {
    /*
     * ⛔ NO FALLBACK TO THE FIELD NAME, AND NO HUMANISED VERSION OF IT EITHER. Turning
     * `requestedPremium` into "Requested Premium" is still our column, in English, on an Arabic
     * screen — the defect one step prettier. That half of the original reasoning stands.
     *
     * 🔴 AND THE OTHER HALF WAS WRONG — WALK FINDING O10, 22 December 2026. It fell through to
     * #32, the GENERIC refusal, and the coordinator submitted the provider's 76-field
     * registration form empty and read «حدث خطأ ما — حاول مرة أخرى» **ten times**, under ten
     * different boxes, as if ten unrelated things had failed. ⛔ «Something went wrong» is not
     * what happened: the reader left a box empty, and the product knows exactly that.
     *
     * ⟶ The same instruction with no name in it. The box is already marked, `aria-invalid`,
     *   described by its own sentence and scrolled to with focus on it (decision 176 ruling 2),
     *   so «this one» is unambiguous — which is what makes a nameless sentence honest here and
     *   a nameless «something went wrong» not.
     *
     * ⚠️ AND IT IS KEYED OFF THE SENTENCE, not hard-coded to «required»: a rule whose own
     * sentence needs no label (#15, «هذه الخانة تقبل أرقاماً فقط.») never reaches this branch,
     * and one that does gets the nameless form of the instruction rather than of the failure.
     */
    return t('errRequiredUnnamed');
  }

  // «أدخل لماذا يُحفظ مدّة أطول؟.» and «أدخل يسري من.» are no sentences: the noun of the label, or no name.
  const noun = label ? nounOfLabel(label) : undefined;
  if (
    noun === null &&
    (sentence.key === 'errRequired' || sentence.key === 'errChooseFromList')
  ) {
    return t('errRequiredUnnamed');
  }

  const params: Record<string, string | number> = {};
  if (label) params['الخانة'] = noun ?? label;
  for (const { token, from } of sentence.params ?? []) {
    const value = failure.params?.[from];
    if (value === undefined) {
      // A sentence whose figure did not arrive would render «{العدد}» literally. #4 instead.
      return t(
        INVALID_VALUE.key,
        label ? { الخانة: noun ?? label } : undefined,
      );
    }
    params[token] = value;
  }

  return t(sentence.key, Object.keys(params).length > 0 ? params : undefined);
}

/**
 * Every field the server refused, as her sentences, keyed by field name for rendering under inputs.
 *
 * Returns an EMPTY object when the error is not a pipe refusal, so a caller can ask one question —
 * "are there field errors?" — without first discriminating the error kind.
 *
 * ⚠️ The FIRST rule per field wins when two failed. Two sentences under one box is noise, and the
 * server sends them in the order class-validator reports, which is the order the decorators are
 * declared — so the field's own author decided which complaint comes first.
 */
export function fieldErrors(
  err: unknown,
  t: Translate,
  labels: FieldLabels,
): Record<string, string> {
  if (!(err instanceof ApiError) || err.code !== VALIDATION_FAILED) return {};

  const wire = (err.details as { fields?: unknown } | undefined)?.fields;
  if (!Array.isArray(wire)) return {};

  const out: Record<string, string> = {};
  for (const entry of wire) {
    if (typeof entry !== 'object' || entry === null) continue;
    const { field, rule, params } = entry as Partial<WireFieldFailure>;
    if (typeof field !== 'string' || typeof rule !== 'string') continue;
    if (field in out) continue;
    out[field] = render({ field, rule, params }, t, labels);
  }
  return out;
}

/**
 * How many fields a refusal named.
 *
 * ⚠️ AND DECISION 176's LINE IS **NOT** KEYED ON THIS, WHICH IS A STATED DEPARTURE FROM ITS OWN
 * ENGINEER NOTE. That note says the summary line is «wired through `fieldErrorCount`» — and doing
 * so would mean calling `fieldErrors` TWICE per refusal: once for the map the reader sees under the
 * boxes, once again here to count it. Two derivations of one fact, and the labels are rebuilt from
 * `t` between them, so a language change mid-submit could have the line disagree with the fields it
 * is counting. ⟶ `fieldSummaryLine` takes the MAP THAT WAS RENDERED, so the count cannot disagree
 * with what is on the screen.
 *
 * ⛔ Kept rather than deleted, with no caller today: it is the name her ruling uses, and it is the
 * right entry point for a caller that holds only the error and no map. A reader following her note
 * to this function finds the reason it is not the one wired.
 */
export function fieldErrorCount(
  err: unknown,
  t: Translate,
  labels: FieldLabels,
): number {
  return Object.keys(fieldErrors(err, t, labels)).length;
}

/**
 * The BUSINESS refusals — her sentences #28 to #35 — keyed on the status and code the api sends.
 *
 * ⛔ Separate from the field map on purpose: a field refusal is "that box is wrong" and belongs
 * under the box, and these are "this cannot be done" and belong where the action was. Her own table
 * splits them into sections ب and ج for the same reason.
 */
/**
 * The `params` an api refusal carried, as the translator's slot values.
 *
 * ⚠️ READ DEFENSIVELY AND ON PURPOSE, which is the one place in this file that is. Everything else
 * here reads a shape the api is ASSERTED to send; `params` is OPTIONAL by design — most refusals
 * have no slot — so an absent object is the ordinary case rather than a wire-shape defect. ⛔ A
 * `?? {}` anywhere else in this file would be hiding something.
 */
function domainRefusalParams(err: ApiError): Record<string, string | number> {
  // ⚠️ `details`, not `body`. `ApiError` carries the whole refusal body under that name — its own
  // comment says so, and a first version of this read `err.body` and compiled, because the cast
  // made the wrong field a valid guess. The compiler cannot catch a field name on a cast.
  const params: unknown = err.details?.params;
  if (params === null || typeof params !== 'object') return {};
  const out: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(params as object)) {
    if (typeof value === 'string' || typeof value === 'number') {
      out[key] = value;
    }
  }
  return out;
}

export function refusalSentence(err: unknown, t: Translate): string | null {
  if (
    err instanceof TypeError ||
    (err instanceof Error && err.name === 'TypeError')
  ) {
    // #33 — `fetch` rejects with a TypeError when the network or the host is unreachable. It is
    // not an ApiError at all, so nothing downstream of `api-client.ts` would otherwise see it.
    return t('errNetwork');
  }

  if (!(err instanceof ApiError)) return null;

  /*
   * 🔴 OWNER DECISIONS 178 AND 180 — A CODED DOMAIN REFUSAL HAS ITS OWN SENTENCE, AND IT IS
   * CONSULTED BEFORE ANY STATUS BRANCH.
   *
   * Measured 30 November 2026: 460 refusals in 417 groups reached a reader as «حدث خطأ ما». Each
   * one the api now codes gets the sentence the engineer wrote for it
   * (`lib/i18n/domain-refusal.ts`), with this site's own parameters in the slots.
   *
   * ⛔ BEFORE the status switch, deliberately. A coded 422 is more specific than «this cannot be
   * done» and a coded 409 is more specific than «somebody else edited it» — and the 409 branch
   * below records, in its own words, that it is a STATED JUDGEMENT it would rather not make. A
   * code is exactly what lets it stop guessing.
   *
   * ⛔ AND THE PARAMS ARE PASSED THROUGH UNTOUCHED. A slot the api did not fill renders as its own
   * token, which is visible and reportable; a screen that silently dropped the slot would read as
   * a complete sentence missing its only specific fact.
   */
  if (isDomainRefusalCode(err.code)) {
    const params = domainRefusalParams(err);
    // The one refusal whose slot is a LIST of field names; the words for them are the web's.
    if (
      err.code === 'KYC_FILE_INCOMPLETE' ||
      err.code === 'POLICY_IMPORTED_FILE_INCOMPLETE'
    ) {
      params.missing = missingFieldsInWords(
        decodeMissingFields(String(params.missing ?? '')),
        t,
        CUSTOMER_FILE_KINDS.find((kind) => kind === params.kind),
      );
    }
    return t(DOMAIN_REFUSAL_SENTENCE[err.code], params);
  }

  switch (err.code) {
    // #34 — the three coded 401s `auth.exceptions.ts` defines.
    case 'SESSION_REVOKED':
    case 'SESSION_IDLE_TIMEOUT':
    case 'ACCESS_WINDOW_EXPIRED':
      return t('errSessionExpired');
    // The act asked for the password again and the reader closed the panel.
    case 'STEP_UP_REQUIRED':
      return t('m7StepUpDeclined');
    default:
      break;
  }

  switch (err.status) {
    case 401:
      return t('errSessionExpired');
    case 404:
      return t('errRecordGone');
    case 409:
      /*
       * #29 — somebody else edited the same record.
       *
       * ⚠️ A 409 IS ALSO HOW THIS api REFUSES A DUPLICATE (#30), and the two are not distinguishable
       * from the status alone. #29 is chosen because it is the one that tells the reader what to DO
       * — refresh and try again — and because #30 needs «{الخانة}», which a 409 carries no field
       * for. ⚠️ A STATED JUDGEMENT, and the fix is an error code on the api's conflict refusals,
       * which is a build rather than a map entry.
       */
      return t('errChangedMeanwhile');
    case 0:
      return t('errNetwork');
    default:
      /*
       * 🔴 OWNER DECISION 178 — THIS BRANCH IS WHERE THE api's REASON IS LOST, AND IT IS COUNTED.
       *
       * `scripts/measurements/domain-refusals.py` is the inventory her ruling 2 asks for. Measured
       * 30 November 2026: **940 4xx refusals carry a reason, in 704 distinct groups — and 455 of
       * them, in 413 groups, arrive here** and read «حدث خطأ ما». A broker who typed the wrong
       * current password, chose a password he had used before, or uploaded a customer file missing
       * a column meets the same six words for three different mistakes.
       *
       * ⚠️ AND THE CONCENTRATION IS THE FINDING: 386 of those 413 groups are a SINGLE site, and
       * the hundred largest cover only 31% of the refusals. So ruling 3's answer sheet is a long
       * flat list rather than a short one, and that is worth knowing before she starts writing.
       *
       * 🔴 OWNER DECISION 180 (30 November 2026) AMENDED 178's RULING 3: there is NO answer sheet
       * for these. «الترجمة ع المهندس ع حسب الموضع الي فيه الخطأ، لانو 455 رفض كثار و مش هقدر
       * اقررهم كلهم» — the ENGINEER writes each sentence, per site, from what the refusal actually
       * is, and records every one in `docs/arabic-written-by-engineer.md` for her final walk. So
       * 178's ruling 4 is built WITHOUT waiting: `domainRefusalSentence` below is that map, and
       * `scripts/measurements/domain-refusals.py --gate` holds the count of refusals still reaching
       * this branch at its declared budget. Re-run the script rather than recalling these figures.
       *
       * ⛔ EVERYTHING ELSE IS #32 — «حدث خطأ ما — حاول مرة أخرى.», her answer to question 2 («أ»).
       *
       * ⛔ NO REFERENCE NUMBER. She was offered one («الجملة العامة ومعها رقم مرجع قصير») and chose
       * the option without it, consistent with her standing rule that no internal identifier
       * appears on a screen. The detail is in the api's own log, where the engineer already is.
       *
       * ⛔ AND 403 IS NOT HANDLED HERE. Her #26 is the shipping `permissionRefusal` template, which
       * needs the ACT in Arabic — a fact only the calling screen knows. A generic 403 sentence here
       * would be a worse answer that every screen would quietly accept.
       */
      return t('authGenericError');
  }
}

/**
 * The line ABOVE the form when more than one field is wrong — OWNER DECISION 176 RULING 2.
 *
 * «بعض الخانات تحتاج تصحيحاً.», ratified 29 November 2026 after message 61 reported it as an empty
 * cell rather than composing it out of her question's own words.
 *
 * ## ⛔ TWO OR MORE, NEVER ONE
 *
 * Her ruling's own condition is «حين تخطئ أكثر من خانة». With one wrong field the sentence under it
 * already names it, and a summary saying «some fields» above a single marked field is both vaguer
 * than the sentence beneath it and arithmetically wrong about its own subject.
 *
 * ## ⛔ AND IT IS NOT A REPLACEMENT FOR THE PER-FIELD SENTENCES
 *
 * Her clarification the same evening, 20:45: «بس بكون مُعلَم على الخانات الغلط مش بس يخلي المستخدم
 * يحتار وين الغلط صح؟» — yes. So this returns a line to render BESIDE the marked fields, and
 * `useFieldErrors` is what guarantees the two always ship together: nothing can render this line
 * without also rendering the map it was counted from.
 */
export function fieldSummaryLine(
  perField: Record<string, string>,
  t: Translate,
): string | null {
  return Object.keys(perField).length >= 2
    ? t('errSomeFieldsNeedCorrecting')
    : null;
}

/**
 * Move focus to the first wrong field and scroll it into view — OWNER DECISION 176 RULING 2.
 *
 * ## IT ASKS THE DOM, RATHER THAN TAKING A LIST FROM THE SCREEN
 *
 * «أول خانة غلط» means first on the SCREEN, and `querySelector` returns the first match in document
 * order — which is that, by construction. ⟶ So no screen maintains an ordered list of its own field
 * names, and no screen can get that list out of step with the order it actually renders its inputs
 * in. A hand-maintained order is a second source of truth for something the markup already states.
 *
 * ⛔ AND IT KEYS ON `aria-invalid`, WHICH IS THE ATTRIBUTE THE RULING ALREADY REQUIRES. React
 * serialises `aria-invalid={false}` as the string `"false"`, so `[aria-invalid="true"]` matches only
 * the wrong controls — and a screen that forgot the attribute gets no focus move, which is visible
 * in its own e2e rather than silent.
 *
 * `preventScroll` then an explicit `scrollIntoView`: focus alone scrolls the control to the nearest
 * edge, which on a long form puts it against the top of the viewport with its own label above the
 * fold. `block: 'center'` keeps the label and the sentence together — the same reason message 51 §2
 * ruled that the art. 15/d section is MOVED rather than scrolled to.
 */
export function focusFirstInvalidField(scope?: ParentNode | null): boolean {
  const root = scope ?? (typeof document === 'undefined' ? null : document);
  if (!root) return false;
  const first = root.querySelector<HTMLElement>('[aria-invalid="true"]');
  if (!first) return false;
  first.focus({ preventScroll: true });
  // A marked option group is a `<div>` and takes no focus itself; its first control does.
  if (document.activeElement !== first) {
    first
      .querySelector<HTMLElement>('input, button, [tabindex="0"]')
      ?.focus({ preventScroll: true });
  }
  if (typeof first.scrollIntoView === 'function') {
    first.scrollIntoView({ block: 'center' });
  }
  return true;
}

/* =======================================================================================
 * THE BROWSER'S HALF — owner decision 172 #3, and the defect it names BY NAME.
 *
 * Her row 3 reads: *«خانة إجبارية فاضية (ومكان «Please fill out this field»)»* → **«{الخانة}
 * مطلوبة.»** — the sentence exists to REPLACE the browser's English bubble. And her walk of
 * 10 December reports the bubble still showing: *«و لسا بتطلع رسالة please fill out this field.
 * لما ما اعبي اي خانة»*.
 *
 * ## 🔴 WHY IT WAS STILL THERE, MEASURED
 *
 * Everything above this line translates a SERVER refusal — a 422 that has already crossed the
 * wire. The browser's constraint validation fires BEFORE any request is made: a form with a
 * `required` control and no `noValidate` never reaches `onSubmit` at all, so none of this code
 * runs. Measured across the tree: **111 form elements, 0 carrying `noValidate`, 312 `required`
 * sites, and 0 `.tsx` files consuming `errRequired`.** ⟶ So the ratified sentence shipped in the
 * dictionary and the browser's English was what every reader actually saw.
 *
 * ## ⛔ IT REUSES `BY_RULE` AND `render`, AND THAT IS THE WHOLE DESIGN
 *
 * A native `ValidityState` is translated into the class-validator rule NAME for the same failure,
 * and then rendered by the function the server path already uses. So the client and the server say
 * **the identical sentence for the identical failure** — where a second table would have been a
 * second set of words to keep in step, and the two would disagree the first time one moved. It is
 * the same argument `fieldSummaryLine` makes one function up for taking the rendered map rather
 * than re-deriving it.
 * ======================================================================================= */

/**
 * A native validity failure as the rule name the server would have sent for it.
 *
 * ⚠️ `valueMissing` IS FIRST AND THE ORDER MATTERS. A `required` control that is empty also fails
 * `tooShort` when it carries a `minlength`, and «الاسم ٣ أحرف على الأقل.» under an empty box
 * answers a question the reader has not reached yet — they have not typed anything. The server
 * path has the same rule for the same reason (the first failure per field wins, in decorator
 * order, and `@IsNotEmpty` is declared before `@MinLength`).
 *
 * Returns `null` for a control that is valid, so a caller can ask one question per element.
 */
function ruleForValidity(
  el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement,
): { rule: string; params?: readonly (string | number)[] } | null {
  const v = el.validity;
  if (v.valid) return null;

  if (v.valueMissing)
    return {
      rule:
        el instanceof HTMLSelectElement || 'chosenFromList' in el.dataset
          ? 'isChosen'
          : 'isNotEmpty',
    };

  const minLength = 'minLength' in el ? el.minLength : -1;
  const maxLength = 'maxLength' in el ? el.maxLength : -1;
  if (v.tooShort && minLength >= 0)
    return { rule: 'minLength', params: [minLength] };
  if (v.tooLong && maxLength >= 0)
    return { rule: 'maxLength', params: [maxLength] };

  if (v.rangeUnderflow && 'min' in el && el.min !== '')
    return { rule: 'min', params: [el.min] };
  if (v.rangeOverflow && 'max' in el && el.max !== '')
    return { rule: 'max', params: [el.max] };

  if (v.typeMismatch) {
    // `type="email"` is the only one of these this product uses; anything else falls to #4.
    return {
      rule: el.getAttribute('type') === 'email' ? 'isEmail' : 'matches',
    };
  }
  if (v.patternMismatch) return { rule: 'matches' };

  /*
   * `badInput` and `stepMismatch` fall to decision 172 #4, «قيمة {الخانة} غير صحيحة.», DELIBERATELY.
   * ⛔ Neither has a ratified sentence of its own, and #4 is the row she wrote for exactly this —
   * *«قيمة بشكل غلط ما إلها جملة خاصّة»*. Inventing one would be writing Arabic she has not decided.
   */
  return { rule: '__invalid__' };
}

/**
 * Every control the BROWSER would refuse, as her sentences, keyed by the control's `name`.
 *
 * The shape is identical to `fieldErrors`', so a screen holds ONE `Record<string, string>` of
 * field sentences whether they came from the browser or the server and renders it one way.
 *
 * ⚠️ KEYED ON `name`, WHICH IS THEREFORE LOAD-BEARING MARKUP. A control with no `name` cannot be
 * matched to a label in `labels` and is SKIPPED rather than guessed at — which would mean a
 * reader seeing no sentence under the one box that is wrong. `components/ui/Form.tsx` asserts
 * every invalid control has one in development, so the omission is loud where it is cheap to fix.
 *
 * ⛔ A disabled or unnamed control is not validated by the browser either, so this cannot report a
 * field the form would have submitted happily.
 */
export function nativeFieldErrors(
  form: HTMLFormElement,
  t: Translate,
  labels: FieldLabels,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const el of Array.from(form.elements)) {
    if (
      !(el instanceof HTMLInputElement) &&
      !(el instanceof HTMLSelectElement) &&
      !(el instanceof HTMLTextAreaElement)
    ) {
      continue;
    }
    if (!el.name || el.disabled) continue;
    if (el.name in out) continue; // The first failure per field wins — two sentences is noise.

    /*
     * 🔴 A CUSTOM VALIDITY CARRIES ITS OWN SENTENCE, AND IT IS ALREADY HERS.
     *
     * `EntitySearch` calls `setCustomValidity` with decision 172 #8's «اختر {الخانة} من القائمة.»
     * for the typed-but-not-chosen case — the state where the box shows a name the reader typed
     * and the form holds no id. ⟶ Re-deriving a sentence from `customError` would throw that away
     * and replace a specific, already-ratified line with a generic one. So the control's own
     * message wins, which is also the only branch where the component knows more than this
     * function does.
     */
    if (el.validity.customError && el.validationMessage) {
      out[el.name] = el.validationMessage;
      continue;
    }

    const failure = ruleForValidity(el);
    if (!failure) continue;
    out[el.name] = render(
      { field: el.name, rule: failure.rule, params: failure.params },
      t,
      labels,
    );
  }
  return out;
}
