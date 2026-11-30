import { ApiError } from '../auth/api-client';
import { refusalSentence } from './field-error';
import type { TranslationKey } from './translations';

/**
 * THE ONE PLACE A FAILED ACT IS WORDED — and the one place the server's own prose is refused.
 *
 * ## Why this exists
 *
 * The owner's walk, on `/complaints`: «لما أبحث أول مرة عملية البحث ممتازة، بس لما أبحث كمان مرة
 * بتعلّق ما بتظهر اشي، وبتطلع هاي الرسالة "customerId must be a UUID"». Her instruction attached to
 * it is absolute: **no raw validator text may surface as UI copy anywhere.**
 *
 * `customerId must be a UUID` is Nest's `ValidationPipe` naming OUR OWN COLUMN, in English, on an
 * Arabic-first screen. It breaks owner decision 21 (a label never names a column) and it is never
 * actionable for a broker, because it only ever appears when the WEB sent something invalid — there
 * is nothing she could have typed differently. The honest line is the screen's own.
 *
 * ## 🔴 WHAT THIS FILE USED TO DO, AND WHY IT STOPPED — OWNER DECISION 172
 *
 * Until message 62 the body was:
 *
 *     if (isFieldValidationError(err)) return t(fallbackKey);
 *     if (err instanceof ApiError) return err.message;
 *     return t(fallbackKey);
 *
 * — it withheld the VALIDATOR's English and passed a DOMAIN refusal through in the server's own
 * words. Its own header said so and said why it could not be closed:
 *
 *   > Passing those through is DELIBERATE here and is not a repair … Closing it properly needs
 *   > either message i18n on the server or error CODES on the wire that the web maps to Arabic — a
 *   > decision, and a build, both of which are reported rather than guessed at.
 *
 * **Both arrived.** Decision 172 is the decision; message 61 built the codes —
 * `validationExceptionFactory` sends `code: 'VALIDATION_FAILED'` with a `fields` array, and
 * `auth.exceptions.ts`'s coded 401s and the status itself carry the rest. ⟶ So the sentence is now
 * `refusalSentence`'s, which is one of HERS, and the debt that paragraph recorded is paid.
 *
 * ⚠️ AND `isFieldValidationError` IS NO LONGER CONSULTED HERE, which is not a loosening. A field
 * refusal reaches `default:` in `refusalSentence` and takes her #32 «حدث خطأ ما — حاول مرة أخرى.»
 * — never the validator's prose. ⛔ The structural `Array.isArray` discriminator STAYS in
 * `api-client.ts`, because three things still depend on `message` arriving as an array and
 * `complaints.spec.ts` asserts the raw text never renders.
 *
 * ## WHERE THIS IS THE WRONG TOOL
 *
 * ⛔ A FORM USES `useFieldErrors`, NOT THIS. This returns ONE line for the whole act, which is right
 * for a load failure or a button with no inputs of its own — and wrong for a form, where decision
 * 172's answer «أ» puts the sentence under the field that is wrong. A form calling this would show
 * «حدث خطأ ما» over three perfectly nameable bad fields.
 *
 * ## No new words
 *
 * `fallbackKey` is the key the screen ALREADY has, and it is reached only when the error is not an
 * `ApiError` and not a network `TypeError` at all. Every screen that renders an action error
 * declares one — `complaintsActionError`, `tmActionError`, `srActionError`, … — so adopting this
 * costs nothing in copy.
 */
export function actionErrorText(
  err: unknown,
  /*
   * ⚠️ WIDENED TO ACCEPT PARAMS. `refusalSentence` renders her #35 («{الحالة}») and others that
   * take a figure, so a `t` that cannot carry params would silently drop one and leave a literal
   * brace on the screen — the exact defect `Sentence.params` was made explicit to prevent.
   * `useLanguage`'s own `t` already has this signature, so no call site changes.
   */
  t: (key: TranslationKey, params?: Record<string, string | number>) => string,
  fallbackKey: TranslationKey,
): string {
  return refusalSentence(err, t) ?? t(fallbackKey);
}

/**
 * THE SAME THING, FOR A SCREEN WHERE A 401 MEANS «THAT CREDENTIAL IS WRONG».
 *
 * 🔴 WHY THIS EXISTS, AND IT IS A DEFECT MESSAGE 62 INTRODUCED AND THE SUITE CAUGHT.
 *
 * `refusalSentence` answers a 401 with her #34 «انتهت جلستك. ادخل مرة أخرى.» — correct on every
 * authenticated screen, because there a 401 is the session having ended. ⛔ IT IS NONSENSE ON FIVE
 * SCREENS: sign-in, the MFA challenge, authenticator enrolment, the password change, and the role
 * screen's step-up. There a 401 is the CREDENTIAL being refused — so a reader who mistyped a
 * password was told to «sign in again», which is what they were already doing, and a reader who
 * mistyped six digits was told their session had ended when it had not even begun.
 *
 * ⟶ #34's unstated precondition is that a session EXISTED. That is a property of the call site, and
 * there are five, so it is named once here rather than re-reasoned at each.
 *
 * ## AND THE FALLBACK IS THE SCREEN'S OWN WORD, WHICH IS ALREADY RIGHT
 *
 * `authInvalidCode` «رمز غير صحيح — حاول مرة أخرى.» for a code; `authGenericError` — which IS her
 * #32 — for a password. ⛔ No new word: her thirty-four contain no «wrong email or password»
 * sentence, and #32 is what her own ruling prescribes for an error with no sentence of its own.
 *
 * ⛔ AND EVERY OTHER STATUS STILL GOES THROUGH `refusalSentence`, so a 404, a 409 and a network
 * failure read the same on these screens as everywhere else.
 */
export function authErrorText(
  err: unknown,
  t: (key: TranslationKey, params?: Record<string, string | number>) => string,
  fallbackKey: TranslationKey,
): string {
  if (err instanceof ApiError && err.status === 401) return t(fallbackKey);
  return refusalSentence(err, t) ?? t(fallbackKey);
}
