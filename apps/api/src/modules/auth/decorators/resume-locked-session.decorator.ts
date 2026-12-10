import { SetMetadata } from '@nestjs/common';

export const RESUME_LOCKED_SESSION_KEY = 'resumeLockedSession';

/**
 * The request on the handler this marks may arrive on a session whose IDLE ceiling has already
 * passed, as long as it is still inside `SecurityConfig.hardLogoutAfterIdleMinutes`.
 *
 * ## 🔴 THE DEFECT IT EXISTS TO CLOSE, IN THE OWNER'S OWN WORDS
 *
 * Her full walk of 10 December opens with it: *«لما تنتهي الجلسة و بدي ادخل بكلمة السر و الكود
 * كمان مرة ما بتقبل الكود و ما بخليني ادخل الا اعمل تسجيل خروج و اسجل كمان مرة. فاهم كيف يعني مش
 * شغالة.»* — the session ends, she re-enters her password and her code, the code is not accepted,
 * and nothing lets her back in but signing out and signing in again.
 *
 * ⟶ **MEASURED, THE STEP-UP REQUEST WAS ITSELF WHAT KILLED THE SESSION.** `SecurityConfig` has
 * two numbers and `use-idle-timer.ts`'s own header states what each is for: `idleTimeoutMinutes`
 * (15) *«locks the screen (still signed in, requires a password re-entry to resume)»* and
 * `hardLogoutAfterIdleMinutes` (30) *«signs the session out entirely»*. But
 * `SessionService.validateAndTouch` enforced the FIRST as a TERMINATION — it REVOKES on
 * `idleTimeoutMinutes` — and `POST /auth/step-up` goes through `JwtStrategy` like every other
 * route. So:
 *
 *   1. at minute 15 the web draws `IdleLockOverlay`, a modal with no way past it;
 *   2. the reader types a correct password and a correct code;
 *   3. the step-up request reaches `validateAndTouch`, which revokes the session and 401s;
 *   4. every retry fails identically, because the session is now revoked;
 *   5. the only control left is «تسجيل الخروج».
 *
 * **So the lock was structurally incapable of being unlocked**, and the fifteen minutes between
 * the two thresholds were fifteen minutes in which the overlay asked for a credential it could
 * never accept. ⚠️ And the heartbeat cannot have saved it: `use-idle-timer.ts` returns early from
 * `recordActivity` while locked, on purpose — *«locked screen doesn't count as activity»* — so
 * once the overlay is up the server session is guaranteed to die.
 *
 * ## ⛔ WHY THIS IS NOT «WIDEN THE IDLE CEILING TO THIRTY»
 *
 * That was the first fix and it is the wrong one: between minute 15 and minute 30 every DATA
 * route would then answer a token that is still valid, so the api boundary would move by fifteen
 * minutes to make a web-side modal work. The api is the boundary (Part II §4.1) and a modal is
 * not a control over it.
 *
 * ⟶ This marker is the narrow version. Exactly one handler carries it, every other route keeps
 * refusing an idle-expired session, and the one that does not re-verifies the PASSWORD and the
 * TOTP code before it resumes anything — which is more than `login` demands of a trusted device.
 * So resuming a locked session is not weaker than the sign-in she is forced into today.
 *
 * ⚠️ **AND IT IS HALF THE FIX.** `markSteppedUp` writes `lastStepUpAt` and nothing else, so a
 * step-up that got through would leave the session still idle-expired and the NEXT request would
 * kill it. `AuthService.stepUp` re-touches the session now. A fix that moved only the strategy
 * would have turned «the code is rejected» into «the screen unlocks and dies on the next click»,
 * which is harder to report and no better to live with.
 *
 * ⛔ The set of marked handlers is pinned EXACTLY by `resume-locked-session.inventory.spec.ts`,
 * so a second one fails there rather than widening this quietly.
 */
export const ResumeLockedSession = () =>
  SetMetadata(RESUME_LOCKED_SESSION_KEY, true);

/**
 * Where the guard leaves the answer for the strategy. A request property rather than a second
 * `Reflector` read, because `JwtStrategy` is a passport strategy and has no `ExecutionContext`.
 */
export const RESUME_LOCKED_SESSION_REQUEST_FLAG = '__resumeLockedSession';
