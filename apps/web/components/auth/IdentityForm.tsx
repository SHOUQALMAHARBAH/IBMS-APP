'use client';

import { useId, useMemo, useState } from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import { Button, CodeInput, Field, Form, TextInput } from '../ui';
import {
  identityActsStyle,
  identityCardStyle,
  identityErrorStyle,
  identityFormStyle,
  identityIntroStyle,
  identityOverlayStyle,
  identityTitleStyle,
} from './identity-form.styles';

/**
 * The one panel that asks a signed-in person for his password again, and for the code when his
 * account has one. The locked screen and an act that needs a fresh confirmation both draw it.
 */
export function IdentityForm({
  title,
  intro,
  withCode,
  submitLabel,
  busyLabel,
  leaveLabel,
  onLeave,
  onSubmit,
  hook,
}: {
  title: string;
  intro: string;
  withCode: boolean;
  submitLabel: string;
  busyLabel: string;
  leaveLabel: string;
  onLeave: () => void;
  /** Answers the sentence to show, or null when he is through. */
  onSubmit: (input: {
    password: string;
    code?: string;
  }) => Promise<string | null>;
  hook: 'unlock' | 'step-up';
}) {
  const { t } = useLanguage();
  const titleId = useId();
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const labels = useMemo(
    () => ({ password: t('authPasswordLabel'), code: t('authMfaCodeLabel') }),
    [t],
  );

  async function submit() {
    setError(null);
    setBusy(true);
    const refused = await onSubmit({
      password,
      code: withCode ? code : undefined,
    });
    setBusy(false);
    setCode('');
    if (refused === null) setPassword('');
    else setError(refused);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      style={identityOverlayStyle}
      data-identity={hook}
      // The veil stops a press and a key from reaching what is under it.
      onKeyDown={(event) => event.stopPropagation()}
    >
      <div style={identityCardStyle}>
        <h2 id={titleId} style={identityTitleStyle}>
          {title}
        </h2>
        <p style={identityIntroStyle}>{intro}</p>
        <Form
          labels={labels}
          style={identityFormStyle}
          onValidSubmit={() => void submit()}
          data-unlock-form={hook === 'unlock' ? '' : undefined}
        >
          <Field label={t('authPasswordLabel')} name="password" required>
            {(fieldProps) => (
              <TextInput
                {...fieldProps}
                name="password"
                type="password"
                autoComplete="current-password"
                autoFocus
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            )}
          </Field>
          {withCode ? (
            <Field label={t('authMfaCodeLabel')} name="code" required>
              {(fieldProps) => (
                <CodeInput
                  {...fieldProps}
                  name="code"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                />
              )}
            </Field>
          ) : null}
          {error ? (
            <p role="alert" style={identityErrorStyle}>
              {error}
            </p>
          ) : null}
          <div style={identityActsStyle}>
            <Button type="submit" variant="primary" disabled={busy}>
              {busy ? busyLabel : submitLabel}
            </Button>
            <Button variant="ghost" onClick={onLeave}>
              {leaveLabel}
            </Button>
          </div>
        </Form>
      </div>
    </div>
  );
}
