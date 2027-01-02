'use client';

import { useCallback } from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import { useRouter } from 'next/navigation';
import { useIdleTimer } from '../../lib/auth/use-idle-timer';
import { logout, stepUp, type MeResponse } from '../../lib/auth/auth-api';
import { ApiError, sessionIsOver } from '../../lib/auth/api-client';
import { actionErrorText } from '../../lib/i18n/action-error';
import { IdentityForm } from './IdentityForm';

/**
 * Every refusal that means THIS SESSION IS OVER, so the only way forward is the sign-in screen.
 *
 * 🔴 OWNER WALK FINDING 1, AND THIS IS THE HALF THAT WAS STILL BROKEN. Her sentence: «لما تنتهي
 * الجلسة و بدي ادخل بكلمة السر و الكود كمان مرة ما بتقبل الكود و ما بخليني ادخل الا اعمل تسجيل
 * خروج و اسجل كمان مرة». The api side was built — `POST /auth/step-up` is the one handler
 * reachable on a locked session and re-proves the password AND the code — and this screen then
 * threw the answer away for every code but one.
 *
 * ⟶ MEASURED, `SessionService.validateAndTouch` can refuse in FOUR ways, and this branch tested
 *   for ONE of them. The other three all reach a reader whose session is genuinely finished:
 *
 *     SESSION_IDLE_TIMEOUT     either ceiling elapsed on THIS request
 *     SESSION_REVOKED          the row is already `revokedAt` — which is what the FIRST refusal
 *                              set, so it is the code every attempt AFTER the first one gets
 *     ACCESS_WINDOW_EXPIRED    the reader's `accessValidUntil` has passed
 *     ORGANIZATION_NOT_ACTIVE  the office may no longer be entered
 *
 * 🔴 AND `SESSION_REVOKED` IS THE ONE SHE MET, which is why the bug reads as «it does not accept
 * the code». Either ceiling elapsing REVOKES the row and throws `SESSION_IDLE_TIMEOUT` once; from
 * the next request onward the row is revoked, so step-up answers `SESSION_REVOKED` — and this
 * screen rendered it as «could not unlock», kept her on the overlay, and offered no way out but
 * signing out. Her password and her code were right every time.
 *
 * ⛔ A SET, NOT A PREFIX AND NOT A `startsWith('SESSION_')`. `ACCESS_WINDOW_EXPIRED` and
 * `ORGANIZATION_NOT_ACTIVE` share no prefix with the other two, and a prefix test would silently
 * admit a future `SESSION_*` code that means something else entirely. Adding a row here is a
 * decision about when a reader is thrown out, so it is written out.
 *
 * ⚠️ AND A WRONG PASSWORD OR A WRONG CODE IS NOT IN THIS SET, deliberately: that is the one case
 * where the reader should stay on the overlay and try again, which is what `authUnlockError`
 * below is for. Throwing them to sign-in for a typo would be the opposite defect.
 */
const SESSION_IS_OVER: ReadonlySet<string> = new Set([
  'SESSION_IDLE_TIMEOUT',
  'SESSION_REVOKED',
  'ACCESS_WINDOW_EXPIRED',
  'ORGANIZATION_NOT_ACTIVE',
]);

interface IdleLockOverlayProps {
  user: MeResponse;
  onLockedOut: () => void;
}

/*
 * 🔴 OWNER WALK FINDING 1 — THIS MODAL COULD NOT BE DISMISSED BY ANSWERING IT CORRECTLY.
 *
 * *«لما تنتهي الجلسة و بدي ادخل بكلمة السر و الكود كمان مرة ما بتقبل الكود و ما بخليني ادخل الا
 * اعمل تسجيل خروج و اسجل كمان مرة. فاهم كيف يعني مش شغالة.»*
 *
 * The cause was on the api side and is fixed there — `resume-locked-session.decorator.ts` carries
 * the measurement: the step-up request was itself what revoked the session, because
 * `validateAndTouch` enforced the LOCK threshold as a termination. Two things on this side were
 * wrong with it, and both are the kind that make a defect unreportable:
 *
 *   1. **ONE SENTENCE FOR EVERY REFUSAL.** `actionErrorText(err, t, 'authUnlockError')` renders
 *      «تعذّر إلغاء القفل — حاول مرة أخرى.» — *try again* — for a wrong code AND for a session
 *      that no longer exists. So the reader was told to retry a thing that could never succeed,
 *      which is why her sentence is about trying repeatedly. ⟶ `SESSION_IDLE_TIMEOUT` now says
 *      what is true and LEAVES, because retrying is not the way forward.
 *   2. **TWO `required` RAW `<input>`s**, so an empty field was answered by the browser's own
 *      «Please fill out this field» — in English, on the one screen a reader cannot navigate away
 *      from. That is the defect decision 172 #3 exists to replace, and `Form` is the mechanism.
 *
 * ⛔ The overlay still writes no Arabic of its own: `errSessionExpired` is decision 172 #34's own
 * ratified sentence («انتهت جلستك. ادخل مرة أخرى.»), which decision 180 ruling 1 says to USE
 * rather than compose a second one beside.
 */
export function IdleLockOverlay({ user, onLockedOut }: IdleLockOverlayProps) {
  const { t } = useLanguage();
  const router = useRouter();

  const handleHardLogout = useCallback(() => {
    sessionIsOver();
    logout()
      .catch(() => {
        /* best-effort — the local session is being torn down either way */
      })
      .finally(() => {
        onLockedOut();
        router.push('/login?reason=idle');
      });
  }, [onLockedOut, router]);

  const { isLocked, unlock } = useIdleTimer({
    idleTimeoutMinutes: user.idleTimeoutMinutes,
    hardLogoutAfterIdleMinutes: user.hardLogoutAfterIdleMinutes,
    onHardLogout: handleHardLogout,
  });

  if (!isLocked) return null;

  async function handleUnlock(input: { password: string; code?: string }) {
    try {
      await stepUp(input);
      unlock();
      return null;
    } catch (err) {
      /*
       * 🔴 THE SESSION REALLY BEING OVER IS NOT A WRONG CODE, AND IT IS NOT A DEAD END EITHER.
       *
       * With the api fixed, `SESSION_IDLE_TIMEOUT` reaches here only past
       * `hardLogoutAfterIdleMinutes` — the office's own «sign the session out entirely» window.
       * Nothing typed into this form can recover that, so telling the reader to try again is the
       * `check:load-error-way-forward` defect in its most trapping shape: a modal with no way out
       * and an instruction that cannot work. ⟶ Her own ratified sentence, and then the sign-in
       * screen, which is the way forward.
       */
      if (err instanceof ApiError && SESSION_IS_OVER.has(err.code ?? '')) {
        handleHardLogout();
        return t('errSessionExpired');
      }
      return actionErrorText(err, t, 'authUnlockError');
    }
  }

  return (
    <IdentityForm
      hook="unlock"
      title={t('authSessionLocked')}
      intro={t('authIdlePrompt')}
      withCode={user.mfaEnabled}
      submitLabel={t('authUnlockButton')}
      busyLabel={t('authUnlocking')}
      leaveLabel={t('authSignOutInstead')}
      onLeave={handleHardLogout}
      onSubmit={handleUnlock}
    />
  );
}
