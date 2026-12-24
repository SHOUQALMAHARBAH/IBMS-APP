/**
 * 🔴 AN IDENTIFIER CODE IS TYPED IN CAPITALS — WALK 2 ROW 53, 24 DECEMBER 2026.
 *
 *   > «تسجيل المكتب يُرفَض ولا يقول شيئاً: رمز المكتب بحروف صغيرة ← الخادم يرفض (٤٠٠) … والمطلوب
 *   >  حروف كبيرة»
 *
 * `RegisterBrokerageOfficeDto.code` carries `@Matches(/^[A-Z0-9][A-Z0-9_-]*$/)`, whose own message
 * explains why: *«it is an identifier people type and quote, not a label»*. The rule is right and
 * the screen left it to the server — so a reader who typed `walk-two-office` filled seventy-six
 * boxes, pressed register on step 8, and was refused for the first one.
 *
 * ## ⛔ IT IS A TRANSFORM, NOT A VALIDATION, AND THAT IS THE WHOLE CHOICE
 *
 * The three alternatives were each worse:
 *
 *   · **Refuse it at the field.** The reader still has to retype what the machine could have
 *     done, and «المطلوب حروف كبيرة» is a sentence nobody needs to read twice.
 *   · **Upper-case it at submit.** The box then disagrees with what is sent, which is the class
 *     of defect where a reader swears they typed something else — and they did.
 *   · **A key filter.** It breaks paste, the Arabic numeral keyboard and every assistive input,
 *     which is the argument `DateField` already records for refusing one.
 *
 * ⟶ The value upper-cases AS IT IS TYPED, so the box always shows exactly what will be sent.
 *
 * ## ⚠️ WHAT IT DOES NOT DO
 *
 * ⛔ It does not strip or substitute anything else. A space, an Arabic letter or a `/` is still
 * refused by `pattern` and by the server, and inventing a transliteration here would be this
 * screen deciding what an office's code IS. Upper-casing is the one change that cannot alter
 * which identifier the reader meant: `toUpperCase` is identity on digits, on `-` and on `_`, and
 * on every character the pattern admits.
 *
 * ⚠️ AND IT IS LOCALE-INDEPENDENT ON PURPOSE. `toLocaleUpperCase` under a Turkish locale maps
 * `i` to `İ`, which the pattern refuses — a reader's own machine settings would decide whether
 * their code was legal.
 */
export function asIdentifierCode(typed: string): string {
  return typed.toUpperCase();
}
