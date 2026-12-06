/**
 * ONE PREDICATE FOR «IS THIS ACCOUNT'S SECOND FACTOR ACTUALLY USABLE», read by every side that
 * asks it.
 *
 * ## The rule, in `auth.service.ts`'s own words
 *
 * «`mfaEnabled` is a FLAG; an active credential is the FACT. When they disagree — the flag set
 * with nothing behind it — challenging the user is a dead end, not a control: there is no
 * credential to check a code against, so every code they type is wrong and no screen offers a way
 * out.»
 *
 * That paragraph was written for `login`, and `MfaRequiredGuard` was made to match it — «both
 * sides now ask the same question». **There were FOUR sides, and the other two asked the flag.**
 * Closure B item 21... no: item **18**, «تناقض «المصادقة مفعّلة» مع الجملة الإنجليزية», is what
 * that costs a reader:
 *
 *   - `AuthService.me` returned the raw flag, so `/settings/security` printed «الحالة: مُفعَّلة»
 *     — "Status: Enabled" — for an account that could not open a single screen, and the shell's
 *     «خطوة واحدة قبل أن يعمل النظام» banner was SUPPRESSED for exactly the person who owed that
 *     step. Worse, the enrolment block on that screen is `user.mfaEnabled ? null : …`, so the one
 *     screen the guard still lets them reach offered no QR, no key and no button: the status said
 *     enabled, every other screen refused, and nothing on screen could resolve it.
 *   - `AuthService.stepUp` keyed the code check on the flag too, so the idle-lock overlay demanded
 *     a six-digit code and then answered «Invalid authentication code» to every one of them. That
 *     is the recorded complaint «I entered the correct code and it says the code is wrong», and it
 *     is why `demo:release` and `sample:release` exist as hand-run repairs — four of eleven demo
 *     accounts were in this state on 2026-10-11.
 *
 * ## Why skipping the code is not a weakening
 *
 * `login` ALREADY lets a flag-without-credential account reach a session on the password alone,
 * deliberately, so that the person can enrol. So `stepUp` accepting the same password alone grants
 * nothing `login` did not already grant, and `MfaRequiredGuard` still refuses every route but
 * enrolment. What changes is only that the dead end stops being a dead end.
 *
 * ⛔ AND IT IS A PURE FUNCTION TAKING TWO MEASUREMENTS, not a repository read. Each caller already
 * holds both facts for its own reasons; a helper that did the query would have to be injected into
 * a guard, a service and a controller, and the thing worth sharing is the RULE rather than the I/O.
 */
export function mfaIsActuallyEnabled(
  flagSet: boolean,
  activeCredentialCount: number,
): boolean {
  return flagSet && activeCredentialCount > 0;
}

/**
 * The other half of the same measurement, named so a caller cannot get the sense backwards.
 *
 * «Enrolment owed» is NOT «MFA off»: an account with the flag clear has never been asked for a
 * second factor, and an account with the flag set and no credential has been asked and cannot
 * answer. Only the second is a state somebody has to be told about — the first is the ordinary
 * day-one state the banner already covers — but both render the same way, which is why this
 * returns a boolean rather than a three-state the screens would have to branch on.
 */
export function mfaEnrolmentIsOwed(
  flagSet: boolean,
  activeCredentialCount: number,
): boolean {
  return flagSet && activeCredentialCount === 0;
}
