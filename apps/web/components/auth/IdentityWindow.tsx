'use client';

import { useEffect, useRef, useState } from 'react';
import { stepUp } from '../../lib/auth/auth-api';
import { registerIdentityAsker } from '../../lib/auth/api-client';
import { useAuth } from '../../lib/auth/auth-context';
import { authErrorText } from '../../lib/i18n/action-error';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  cfFormStyle,
  cfLineStyle,
  cfRowStyle,
} from '../claim/claim-follow.styles';
import { Button, CodeInput, ErrorState, Field, Form, TextInput } from '../ui';
import { ShellDialog } from '../ui/ShellDialog';

/*
 * THE SECOND PROOF OF WHO IS ASKING, ONCE FOR THE WHOLE APP.
 *
 * A few acts and files are given only to somebody who proved himself a short while ago: approving an
 * erasure or a refund, taking a file of people's data. The api answers 403 `STEP_UP_REQUIRED` when
 * that proof is old. The api client asks this window, waits, and sends the same request again; the
 * screen that pressed the act never knows. Turning back sends nothing, and the refusal is the
 * screen's to show.
 *
 * One proof serves every request that was stopped, so several at once are asked one question.
 */
export function IdentityWindow() {
  const waiting = useRef<((proved: boolean) => void)[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(
    () =>
      registerIdentityAsker(
        () =>
          new Promise<boolean>((resolve) => {
            waiting.current.push(resolve);
            setOpen(true);
          }),
      ),
    [],
  );

  if (!open) return null;
  return (
    <ProofDialog
      onAnswer={(proved) => {
        setOpen(false);
        for (const answer of waiting.current.splice(0)) answer(proved);
      }}
    />
  );
}

function ProofDialog({ onAnswer }: { onAnswer: (proved: boolean) => void }) {
  const { t } = useLanguage();
  const { user } = useAuth();
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await stepUp({ password, code: user?.mfaEnabled ? code : undefined });
    } catch (err) {
      setError(authErrorText(err, t, 'drConfirmError'));
      setBusy(false);
      return;
    }
    onAnswer(true);
  }

  return (
    <ShellDialog
      heading={t('drConfirmHeading')}
      busy={busy}
      onClose={() => onAnswer(false)}
      testId="confirm-identity"
    >
      <p style={cfLineStyle}>{t('drConfirmIntro')}</p>
      {error === null ? null : (
        <ErrorState title={error} data-testid="confirm-identity-error" />
      )}
      <Form
        labels={{
          password: t('authPasswordLabel'),
          code: t('authMfaCodeLabel'),
        }}
        onValidSubmit={() => void confirm()}
        style={cfFormStyle}
        data-testid="confirm-identity-form"
      >
        <Field label={t('authPasswordLabel')} name="password" required>
          {(props) => (
            <TextInput
              {...props}
              name="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              data-testid="confirm-identity-password"
            />
          )}
        </Field>
        {user?.mfaEnabled ? (
          <Field label={t('authMfaCodeLabel')} name="code" required>
            {(props) => (
              <CodeInput
                {...props}
                name="code"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                data-testid="confirm-identity-code"
              />
            )}
          </Field>
        ) : null}
        <div style={cfRowStyle}>
          <Button
            type="submit"
            variant="primary"
            loading={busy}
            data-testid="confirm-identity-submit"
          >
            {t('drConfirmSubmit')}
          </Button>
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => onAnswer(false)}
            data-testid="confirm-identity-back"
          >
            {t('m16oWinBack')}
          </Button>
        </div>
      </Form>
    </ShellDialog>
  );
}
