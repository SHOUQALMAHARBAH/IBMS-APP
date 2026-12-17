'use client';

import { useState, type FormEvent } from 'react';
import { useLanguage } from '../../../lib/i18n/language-context';
import Link from 'next/link';
import { forgotPassword } from '../../../lib/auth/auth-api';
import { ApiError } from '../../../lib/auth/api-client';
import {
  buttonStyle,
  errorStyle,
  helperLinkStyle,
  inputStyle,
  labelStyle,
  successStyle,
} from '../../../components/auth/auth-form.styles';
import { AuthFrame, Form } from '../../../components/ui';

export default function ForgotPasswordPage() {
  const { t } = useLanguage();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Dev-only convenience: no email/notification provider exists yet (see
  // A.1 plan) — the API returns the raw reset token outside production so
  // this flow can be exercised end-to-end without a real mailbox.
  const [devResetLink, setDevResetLink] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const res = await forgotPassword(email);
      setMessage(res.message);
      setDevResetLink(res.devResetToken ? `/reset-password?token=${encodeURIComponent(res.devResetToken)}` : null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('authGenericError'));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthFrame>
      {/*
        The same frame `/login` wears. The pilot gave it only to the sign-in screen, and `/login`
        LINKS here — so a person clicking «نسيت كلمة المرور؟» left the designed screen and landed
        on the old bare card, which is this product's first impression going wrong one click in.
        `pitch` is deliberately OMITTED: `AuthFrame`'s own comment already records why — a reader
        who is already resetting a password is not being sold to, so the panel here is the mark
        alone. No new words, and the frame renders its own `<main>`.
      */}
        <h1 style={{ marginTop: 0 }}>{t('authForgotHeading')}</h1>
        {message ? (
          <>
            <p style={successStyle}>{message}</p>
            {devResetLink ? (
              <p style={{ fontSize: '0.85rem' }}>
                {t('authDevModeNotice')}{' '}
                <Link href={devResetLink}>{t('authDevModeLink')}</Link>
              </p>
            ) : null}
          </>
        ) : (
          /* WALK 37 — a bare `<form>` with a `required` control hands an Arabic reader the
             browser's own «Please fill out this field». `Form` is the mechanism decision 172 #3 is
             rendered through: `noValidate`, `checkValidity()`, then her sentence. ⚠️ And the
             control needs its `name` — that is what the sentence is keyed on. */
          <Form
            labels={{ email: t('authEmailLabel') }}
            onValidSubmit={(e) => void handleSubmit(e)}
          >
            <label htmlFor="email" style={labelStyle}>
              {t('authEmailLabel')}
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="username"
              autoFocus
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              style={inputStyle}
            />
            {error ? (
              <p role="alert" style={errorStyle}>
                {error}
              </p>
            ) : null}
            <button type="submit" disabled={isSubmitting} style={buttonStyle}>
              {isSubmitting ? t('authSending') : t('authSendResetLinkButton')}
            </button>
          </Form>
        )}
        <p style={helperLinkStyle}>
          <Link href="/login">{t('authBackToSignIn')}</Link>
        </p>
    </AuthFrame>
  );
}
