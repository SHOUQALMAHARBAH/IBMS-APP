'use client';

import { useEffect, useRef, useState } from 'react';
import { ApiError, registerStepUp } from '../../lib/auth/api-client';
import { stepUp } from '../../lib/auth/auth-api';
import { useAuth } from '../../lib/auth/auth-context';
import { actionErrorText } from '../../lib/i18n/action-error';
import { useLanguage } from '../../lib/i18n/language-context';
import { IdentityForm } from './IdentityForm';

/**
 * Answers every act the api refuses with `STEP_UP_REQUIRED`: the panel opens over the screen, and
 * once the person confirms, `api-client` sends the same act again. No screen calls this.
 */
export function StepUpHost() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const answer = useRef<((confirmed: boolean) => void) | null>(null);
  const returnTo = useRef<Element | null>(null);

  useEffect(() => {
    registerStepUp(
      () =>
        new Promise<boolean>((resolve) => {
          returnTo.current = document.activeElement;
          answer.current = resolve;
          setOpen(true);
        }),
    );
    return () => registerStepUp(null);
  }, []);

  // Whoever was asked has left. His act is answered «no», and is never sent under the next person's name.
  const userId = user?.id ?? null;
  useEffect(
    () => () => {
      answer.current?.(false);
      answer.current = null;
      setOpen(false);
    },
    [userId],
  );

  if (!open || !user) return null;

  function close(confirmed: boolean) {
    setOpen(false);
    answer.current?.(confirmed);
    answer.current = null;
    if (returnTo.current instanceof HTMLElement) returnTo.current.focus();
  }

  return (
    <IdentityForm
      hook="step-up"
      title={t('roleStepUpHeading')}
      intro={t('m7StepUpIntro')}
      withCode={user.mfaEnabled}
      submitLabel={t('roleStepUpConfirm')}
      busyLabel={t('authUnlocking')}
      leaveLabel={t('commonCancel')}
      onLeave={() => close(false)}
      onSubmit={async (input) => {
        try {
          await stepUp(input);
        } catch (err) {
          // A 401 without a code is the password or the code; a session that ended carries one.
          return err instanceof ApiError && err.status === 401 && !err.code
            ? t('roleStepUpFailed')
            : actionErrorText(err, t, 'roleStepUpFailed');
        }
        close(true);
        return null;
      }}
    />
  );
}
