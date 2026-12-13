'use client';

import { useState, type FormEvent } from 'react';
import { useLanguage } from '../../../lib/i18n/language-context';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { isMustChangePassword, login, verifyMfaChallenge } from '../../../lib/auth/auth-api';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  AuthFrame,
  Button,
  CodeInput,
  Field,
  Form,
  IconField,
} from '../../../components/ui';
import {
  authFormStyle,
  authFootnoteStyle,
  authPromptStyle,
  authRiseFirstFieldStyle,
  authBoardHeadBlockStyle,
  authBoardHeadingStyle,
  authBoardSubheadingStyle,
  authRiseSecondFieldStyle,
  authRiseSubmitStyle,
  errorStyle,
  helperLinkStyle,
} from '../../../components/auth/auth-form.styles';
import { authErrorText } from '../../../lib/i18n/action-error';

/*
 * THE SIGN-IN SCREEN — the first thing a client sees, and the first screen of the design batch.
 *
 * NOTHING ABOUT WHAT IT DOES CHANGED. The credentials submit, the MFA-challenge branch, the
 * forced-password-change redirect and the deliberate absence of a sign-up link are all byte-for-
 * byte the same decisions, including the one that matters most: only the VERIFY call can mean
 * "bad code", so a failure after it is never reported as one. This is a presentation change, and
 * `auth.spec.ts` is what holds that claim.
 *
 * WHAT CHANGED IS THE FRAME AND THE FIELDS: a brand panel whose mark draws itself in on load, and
 * fields whose icon sits inside the control. `AuthFrame` carries the reasoning.
 *
 * THE PANEL'S PROSE ARRIVED AFTER THE PILOT and is the owner's own brand pack rather than words
 * written here — see `BrandPitch`. The pilot shipped this panel deliberately wordless and said so;
 * that was correct then and is no longer the state.
 *
 * ## 🔴 AND MESSAGE 70 §2 FOUND THAT THE FIRST SCREEN IN THE PRODUCT SPOKE ENGLISH
 *
 * Both forms here were a BARE `<form>` carrying `required` on every control — so submitting an
 * empty one raised the browser's own «Please fill out this field», in English, on the one screen
 * every reader starts at. That is the exact string decision 172 #3 exists to replace, and
 * `components/ui/Form.tsx` is the mechanism built for it in message 70 §3: `noValidate`, then
 * `checkValidity()`, then her sentence under each failing box.
 *
 * ⚠️ IT COST `IconField` A CHANGE TOO, and the reason is worth keeping: `Form` keys its sentences
 * on each control's `name`, and these fields had an `id` and no `name`. A `name` alone would have
 * put the sentence in the form's state with nothing rendering it, because `IconField` did not read
 * the error context. Both halves are done — the names here, the reading there.
 *
 * ## ⟶ AND THE BOARD'S OWN MOTION, which is decision 195 ruling 1
 *
 * `docs/design-system/templates/Login.dc.html` staggers the heading, the fields, the button and
 * its footnote in from below at 300/420/520/620/720ms (`.ws-rise`), draws the code step as one
 * large centred box (`CodeInput`), and closes the form with the line about every sign-in being
 * recorded. ⛔ The board's two-step shape is what already shipped — credentials, then the code —
 * so nothing about the flow changed to match it.
 */
export default function LoginPage() {
  const { t } = useLanguage();
  const router = useRouter();
  const { refreshUser } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [mfaChallengeToken, setMfaChallengeToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleCredentialsSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const res = await login({ email, password });
      if ('mfaRequired' in res) {
        setMfaChallengeToken(res.mfaChallengeToken);
      } else if (isMustChangePassword(res)) {
        // Part II §4.3.1 — a provisioned account owes its first password
        // change and gets an onboarding token INSTEAD of a session. Without
        // this branch the else below ran, pushing to / with no token, and the
        // app bounced straight back here showing nothing: every
        // admin-created employee was locked out of their own first login.
        router.push(
          `/change-password?token=${encodeURIComponent(res.onboardingToken)}`,
        );
      } else {
        await refreshUser();
        router.push('/');
      }
    } catch (err) {
      setError(authErrorText(err, t, 'authGenericError'));
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleMfaSubmit(e: FormEvent) {
    e.preventDefault();
    if (!mfaChallengeToken) return;
    setError(null);
    setIsSubmitting(true);
    // Only the VERIFY call can mean "bad code". Everything after it runs on an
    // already-accepted code, so a failure there must not be reported as one —
    // that is how a correct code ends up showing "Invalid code — try again".
    try {
      await verifyMfaChallenge({ mfaChallengeToken, code });
    } catch (err) {
      setError(authErrorText(err, t, 'authInvalidCode'));
      setIsSubmitting(false);
      return;
    }
    await refreshUser();
    setIsSubmitting(false);
    router.push('/');
  }

  return (
    <AuthFrame>
      {/*
        * THE BOARD'S OWN HEAD BLOCK — owner decision 199 ruling 1. `Login.dc.html` puts the
        * heading and its one line in ONE rising block at 300ms, which is why they share a wrapper
        * rather than each carrying their own delay: they arrive together, as one sentence.
        */}
      <div className="ws-rise" style={authBoardHeadBlockStyle}>
        <h1 style={authBoardHeadingStyle}>{t('authSignInHeading')}</h1>
        <p style={authBoardSubheadingStyle}>{t('authSignInSubheading')}</p>
      </div>

      {mfaChallengeToken ? (
        <Form
          labels={{ code: t('authMfaCodeLabel') }}
          onValidSubmit={(e) => void handleMfaSubmit(e)}
          style={authFormStyle}
        >
          {/* `--ink-secondary`, not `opacity: 0.8` — globals.css forbids muting text with opacity,
              because it composites toward whatever is behind and axe measures the blend. */}
          <p style={authPromptStyle}>{t('authMfaPrompt')}</p>
          {/*
            * `Field` + `CodeInput` AND NOT THE `IconField` THAT WAS HERE. The board draws the code
            * step as one large centred box with no icon beside it, and `CodeInput` is that box —
            * shared with the enrolment screen and the idle overlay, which each drew their own.
            * ⛔ The clock icon is not kept: it said nothing the prompt above does not, and the
            * board's box is wide enough that an icon inside it reads as decoration.
            */}
          <Field label={t('authMfaCodeLabel')} name="code" required>
            {(fieldProps) => (
              <CodeInput
                {...fieldProps}
                name="code"
                autoFocus
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            )}
          </Field>
          {error ? (
            <p role="alert" style={errorStyle}>
              {error}
            </p>
          ) : null}
          <Button
            type="submit"
            variant="primary"
            loading={isSubmitting}
            fullWidth
            className="ws-rise ws-lift"
            style={authRiseSubmitStyle}
          >
            {isSubmitting ? t('authVerifying') : t('authVerifyButton')}
          </Button>
        </Form>
      ) : (
        <Form
          labels={{
            email: t('authEmailLabel'),
            password: t('authPasswordLabel'),
          }}
          onValidSubmit={(e) => void handleCredentialsSubmit(e)}
          style={authFormStyle}
        >
          <IconField
            id="email"
            name="email"
            label={t('authEmailLabel')}
            icon="mail"
            type="email"
            autoComplete="username"
            dir="ltr"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="ws-rise"
            style={authRiseFirstFieldStyle}
          />
          <IconField
            id="password"
            name="password"
            label={t('authPasswordLabel')}
            icon="lock"
            type="password"
            autoComplete="current-password"
            dir="ltr"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="ws-rise"
            style={authRiseSecondFieldStyle}
          />
          {error ? (
            <p role="alert" style={errorStyle}>
              {error}
            </p>
          ) : null}
          {/*
            * `.ws-lift` IS THE BOARD'S OWN `.go:hover`, which lifts the submit on hover. ⚠️ The
            * board lifts it 1px and the shared class lifts 2px: the SHARED rule wins, because a
            * second lift distance would be the same decision written twice and the design system
            * states one figure for it.
            *
            * ⛔ AND THE PRIMARY BUTTON'S HOVER COLOUR IS REPORTED, NOT BUILT. `bundle.css` says a
            * primary button goes to `--brand-700` on hover, and `Button` sets its `background`
            * INLINE — which beats a stylesheet rule. Changing it needs the four variant fills to
            * leave inline styles, across every button in the product; a `!important` here would
            * then win over the resting colour too.
            */}
          <Button
            type="submit"
            variant="primary"
            loading={isSubmitting}
            fullWidth
            className="ws-rise ws-lift"
            style={authRiseSubmitStyle}
          >
            {isSubmitting ? t('authSigningIn') : t('authSignInButton')}
          </Button>
          <p style={helperLinkStyle}>
            <Link href="/forgot-password">{t('authForgotLink')}</Link>
          </p>
          {/*
            * THE SIGN-UP LINK IS REMOVED, MODULE 0-ب ITEM 5, and it promised a path this product
            * does not use.
            *
            * Offices are onboarded by the platform provider at `POST /provider/brokerage-offices`;
            * the first user inside one arrives by invitation. Measured before removing: signup is
            * NOT the bootstrap — a migration creates the default organization and the seed creates
            * the provider, its role and the sample accounts, which `scripts/from-empty.sh` proves
            * reaches a usable system from nothing. And signup assigns NO ROLE, so every account it
            * ever made could authenticate and reach nothing: zero permissions, and `MfaRequiredGuard`
            * refusing every route until TOTP is paired.
            *
            * THE ROUTE AND PAGE STAY, deliberately and measured: `POST /auth/signup` has 120
            * references across the api e2e suite, which creates its users through it. Removing the
            * route would take the suite down to fix a link. What is removed is the PROMISE on the
            * one screen every reader starts at; `/signup` remains reachable by URL with its own
            * four tests, and its refusal text — corrected this module — now names the provider
            * routes rather than claiming no office can be onboarded at all.
            */}
        </Form>
      )}

      {/*
        * THE BOARD'S CLOSING LINE, and it is on BOTH steps because it is true of both: whichever
        * box is on screen, the next press is a recorded sign-in attempt.
        */}
      <p style={authFootnoteStyle} className="ws-rise" data-auth-footnote>
        {t('authSignInFootnote')}
      </p>
    </AuthFrame>
  );
}
