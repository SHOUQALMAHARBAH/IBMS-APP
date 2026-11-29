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
