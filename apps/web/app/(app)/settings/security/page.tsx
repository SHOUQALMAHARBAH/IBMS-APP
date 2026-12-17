'use client';

import Image from 'next/image';
import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../../lib/auth/auth-context';
import {
  EncryptionKeyInventory,
  canSeeEncryptionKeyInventory,
} from '../../../../components/security/EncryptionKeyInventory';
import { ConflictOfInterestRegister } from '../../../../components/security/ConflictOfInterestRegister';
import {
  OfficeSecurityConfiguration,
  canSeeOfficeSecurityConfiguration,
} from '../../../../components/security/OfficeSecurityConfiguration';
import {
  changePassword,
  enrollTotp,
  listTrustedDevices,
  logout,
  revokeTrustedDevice,
  verifyTotpEnrollment,
  type MfaEnrollResponse,
  type TrustedDevice,
} from '../../../../lib/auth/auth-api';
import {
  buttonDisabledStyle,
  buttonStyle,
  errorStyle,
  inputStyle,
  labelStyle,
  manualKeyStyle,
  successStyle,
} from '../../../../components/auth/auth-form.styles';
import {
  PasswordRequirements,
  meetsPasswordPolicy,
} from '../../../../components/auth/PasswordRequirements';
import { CodeInput, ConfirmButton, Form } from '../../../../components/ui';
import { pageStackStyle } from '../../../../components/lead/lead.styles';
import { securityFormPaneStyle } from '../../../../components/security/security.styles';
import { SettingsPage } from '../../../../components/templates';
import { Button } from '../../../../components/ui';
import { useLanguage } from '../../../../lib/i18n/language-context';
import { formatDateTime } from '../../../../lib/i18n/format';
import { actionErrorText, authErrorText } from '../../../../lib/i18n/action-error';

export default function SecuritySettingsPage() {
  const router = useRouter();
  const { user, isLoading, refreshUser, clearUser } = useAuth();
  const { language, t, tPlural } = useLanguage();

  const [enrollment, setEnrollment] = useState<MfaEnrollResponse | null>(null);

  /**
   * The base32 secret the QR encodes, pulled out of the otpauth:// URI so it can be shown as text.
   * Grouped in fours because a 32-character unbroken run is a transcription error waiting to happen,
   * and authenticators ignore the spaces.
   */
  const manualKey = (() => {
    if (!enrollment?.otpAuthUri) return null;
    try {
      const secret = new URL(enrollment.otpAuthUri).searchParams.get('secret');
      return secret ? (secret.match(/.{1,4}/g) ?? [secret]).join(' ') : null;
    } catch {
      return null;
    }
  })();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  // Part II §4.7 — self-service change. Its own error/message state, so a
  // failed password change never overwrites the MFA section's feedback (or
  // the other way round) on a screen that shows both at once.
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwMessage, setPwMessage] = useState<string | null>(null);
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  // Part II §4.4 — the devices skipping the second factor. Own error state,
  // like the password block: a failed revoke must not blank the MFA section.
  const [devices, setDevices] = useState<TrustedDevice[] | null>(null);
  const [tab, setTab] = useState('mfa');
  const [deviceError, setDeviceError] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<string | null>(null);

  /*
   * WHICH OFFICE-WIDE TABS THIS READER IS OFFERED — decision 199 ruling 4 meeting decision 170.
   *
   * 🔴 THE PAGE ASKS EACH BLOCK'S OWN PREDICATE AND HOLDS NO CODE OF ITS OWN, which is a
   * MEASUREMENT rather than a style: `scripts/generate-screen-permission-sets.mjs` scans a page
   * for permission-code literals, and this screen carries `codes: []`. Writing
   * `hasPermission(user, 'encryption-key.read')` here put two codes into that map, and
   * `screensWithCodes()` offers every screen with a non-empty set in the role administrator's
   * GRANT list — so a screen that previously granted nothing would have begun handing out two
   * office-wide read codes in one click. ⛔ That is an access-scope change, which owner
   * decision 195 ruling 6 names as one of the three things to stop for, and the generated map
   * is unchanged because of it.
   *
   * ⟶ One home per rule: the component owns the code and enforces it, and this page asks the
   * question. The page decides whether the TAB exists; the block still decides whether its
   * CONTENT renders, and both read the same function so they cannot disagree.
   */
  const canReadSecurityConfig = canSeeOfficeSecurityConfiguration(user);
  const canReadEncryptionKeys = canSeeEncryptionKeyInventory(user);

  /*
   * The initial device read.
   *
   * Hooks sit above the early return below, because React requires the same
   * hook order on every render and this page returns null while the session
   * resolves.
   *
   * The state is set inside the promise callback rather than in the effect
   * body — the shape `react-hooks/set-state-in-effect` allows, and the one it
   * rejects when an awaited helper is called directly. `cancelled` closes the
   * other half of the same problem: navigating away mid-request would
   * otherwise set state on an unmounted page.
   */
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    listTrustedDevices()
      .then((list) => {
        if (!cancelled) setDevices(list);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setDeviceError(
          /*
           * ⛔ `actionErrorText` AND NOT `authErrorText` HERE, which is the distinction worth
           * reading. This is an authenticated READ of the trusted-device list, so a 401 really is
           * the session having ended and her #34 «انتهت جلستك. ادخل مرة أخرى.» is the right
           * sentence. Only the two CREDENTIAL checks on this screen — the authenticator code and
           * the current password — mean something else by a 401.
           */
          actionErrorText(err, t, 'authGenericError'),
        );
        // null would render the loading state forever; an empty list beside
        // the error line says "we tried, and could not".
        setDevices([]);
      });
    return () => {
      cancelled = true;
    };
  }, [user, t]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  if (isLoading || !user) return null;

  async function handleStartEnrollment() {
    setError(null);
    setIsBusy(true);
    try {
      setEnrollment(await enrollTotp());
    } catch (err) {
      // ⛔ An authenticated act: a 401 is the session, not a credential. See the read above.
      setError(actionErrorText(err, t, 'secEnrollError'));
    } finally {
      setIsBusy(false);
    }
  }

  async function handleVerify(e: FormEvent) {
    e.preventDefault();
    if (!enrollment) return;
    setError(null);
    setIsBusy(true);
    // Only the VERIFY call can mean "bad code". Once it returns, MFA is enabled
    // server-side, and reporting a later failure as an invalid code tells the
    // user the opposite of what happened.
    try {
      await verifyTotpEnrollment({
        credentialId: enrollment.credentialId,
        code,
      });
    } catch (err) {
      setError(authErrorText(err, t, 'secInvalidCode'));
      setIsBusy(false);
      return;
    }
    setEnrollment(null);
    setCode('');
    setMessage(t('secEnabledMessage'));
    await refreshUser();
    setIsBusy(false);
  }

  const canChangePassword =
    !isChangingPassword &&
    currentPassword.length > 0 &&
    meetsPasswordPolicy(newPassword) &&
    newPassword === confirmPassword;

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setPwError(null);
    setPwMessage(null);
    if (newPassword !== confirmPassword) {
      setPwError(t('authPasswordMismatch'));
      return;
    }
    setIsChangingPassword(true);
    try {
      const { otherSessionsRevoked } = await changePassword({
        currentPassword,
        newPassword,
      });
      // Worth stating rather than swallowing: how a user notices someone else
      // had a session open as them. Through tPlural because Arabic has six
      // forms for a count, not two.
      setPwMessage(
        `${t('secPasswordChanged')} ${tPlural('secOtherSessionsRevoked', otherSessionsRevoked)}`,
      );
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      // The server's own wording: a wrong current password, or a reuse of one
      // of the last five, which only the server can know.
      setPwError(authErrorText(err, t, 'authGenericError'));
    } finally {
      setIsChangingPassword(false);
    }
  }

  async function handleRevokeDevice(id: string) {
    setDeviceError(null);
    setRevoking(id);
    try {
      await revokeTrustedDevice(id);
      // Re-read rather than splice the row out: the server decides what is
      // still live, and a device whose trust lapsed while this page was open
      // should disappear on the same refresh.
      setDevices(await listTrustedDevices());
    } catch (err) {
      setDeviceError(
        // ⛔ An authenticated act: a 401 is the session, not a credential.
        actionErrorText(err, t, 'authGenericError'),
      );
    } finally {
      setRevoking(null);
    }
  }

  async function handleLogout() {
    await logout();
    clearUser();
    router.push('/login');
  }

  /*
   * THE FOUR PANES ARE THE READER'S OWN SECURITY, AND THEY ARE FOUR SEPARATE TASKS: pair an
   * authenticator, change my password, review my trusted devices, see when I will be signed out.
   *
   * ## 🔴 THE THREE OFFICE-WIDE BLOCKS ARE TABS NOW — OWNER DECISION 199 RULING 4
   *
   * They were not, and the reason recorded here was a real one: `OfficeSecurityConfiguration`,
   * `EncryptionKeyInventory` and `ConflictOfInterestRegister` each gate THEMSELVES, so a tab for
   * one would be empty beneath its own gate for most readers (decision 170), and making the tab
   * conditional means this page reading codes the components already read.
   *
   * ⟶ IT WAS ANSWERED BY LOOKING AT THE SCREEN. `docs/message-72-shots/baseline-settings-security.png`
   * is what shipped: the strip says «المصادقة متعدّدة العوامل», and underneath the one line that tab
   * contains come «إعدادات الأمان», «مفاتيح تشفير البيانات» and «الإفصاح عن تضارب المصالح», one after
   * the other, each with its own heading and two of them showing their own load errors. So the
   * strip was navigation over a quarter of the screen while the rest of it ignored the strip
   * entirely — and the owner's sentence is «صفحة الامان صارت ع كبر الشاشة», which is the same
   * screen read from the other end.
   *
   * ⚠️ AND 170 IS STILL OBEYED, which is what the gating below is for: a tab is OFFERED only where
   * its reader holds the code, so nobody meets a tab that opens onto nothing. The two homes
   * objection is answered by both homes reading the SAME code constant — the page decides whether
   * the tab EXISTS and the component decides whether its content renders, which is the shape
   * `/vendors/[id]` already ships. ⛔ What is NOT done is deleting the components' own guards to
   * avoid the duplication: a block that stops gating itself is one careless caller away from
   * rendering an office's key inventory to somebody who may not read it.
   *
   * ⛔ AND THE CONFLICT-OF-INTEREST TAB IS UNGATED, measured rather than assumed. That component
   * returns `null` only when there is no user: the DECLARING half is every reader's (the discloser
   * is the subject, so there is no code for it and there cannot be one) and only the REGISTER half
   * reads `conflict-of-interest.register.read`. A gate on that tab would take away the one place
   * a person can disclose.
   *
   * ⚠️ AND THIS PAGE STILL READS NO PERMISSION TO DECIDE WHETHER IT RENDERS: it is the only
   * universally reachable screen in the application, being the one way through the MFA enrolment
   * guard, and gating the PAGE would lock ten of eleven roles out of pairing an authenticator.
   * Reading two codes to decide which TABS to offer is a different question from reading one to
   * decide whether to open the door.
   *
   * ⛔ AND NO ARABIC WAS WRITTEN: all three labels are the headings those sections already
   * shipped, which is also why each section's own `<h2>` had to go — a pane heading repeating its
   * own tab label is decision 153 ruling 1's two copies in one viewport.
   *
   * ⛔ `count: null` on every tab but devices, which carries its own length, being the one
   * collection here.
   */
  const tabs = [
    { key: 'mfa', label: t('secMfaHeading'), count: null },
    { key: 'password', label: t('secPasswordHeading'), count: null },
    {
      key: 'devices',
      label: t('secDevicesHeading'),
      count: devices?.length ?? null,
    },
    { key: 'session', label: t('secSession'), count: null },
    ...(canReadSecurityConfig
      ? [{ key: 'config', label: t('secCfgHeading'), count: null }]
      : []),
    ...(canReadEncryptionKeys
      ? [{ key: 'keys', label: t('secKeysHeading'), count: null }]
      : []),
    { key: 'coi', label: t('coiRegHeading'), count: null },
  ];

  return (
    <main style={pageStackStyle}>
      {/*
        * `SettingsPage` — owner decision 195 ruling 1.
        *
        * ## 🔴 AND THE `<main>` WAS A HAND-WRITTEN CENTRED COLUMN
        *
        * `maxWidth: '32rem', margin: '0 auto', padding: '2rem'` — so this screen alone sat in a
        * narrow centred strip while every other screen in the product is `pageStackStyle`. Its
        * head was a bare `<h1>` and its four blocks were `<section>`s each spacing itself with its
        * own `marginTop: '2rem'`, which is «فش مسافة موحدة معهم» on a single screen.
        *
        * ⛔ AND NO `description`: there is no `secIntro` in the dictionary and there never was, so
        * the prop is optional now — the same widening `ListPage.description` earned under decision
        * 169 ruling 2. ⛔ Nothing was composed to fill it.
        */}
      <SettingsPage
        title={t('secHeading')}
        tabs={tabs}
        activeTab={tab}
        onSelectTab={setTab}
        tabStripLabel={t('secHeading')}
      >
        {tab === 'mfa' ? (
          <div data-testid="security-mfa" style={securityFormPaneStyle}>
        <p>
          {t('commonStatusLabel')}{' '}
          <strong>
            {user.mfaEnabled ? t('secEnabled') : t('secNotEnrolled')}
          </strong>
        </p>
        {/*
            🔴 WHAT AN ENROLLED READER IS TOLD — message 72 item 17.

            Everything below this point is `user.mfaEnabled ? null : …`, so before this sentence
            existed the whole pane was ONE WORD («مُفعَّلة») for a reader who had already paired
            an authenticator — a tab that opens onto nothing, which is the defect decision 170 and
            the frontend directive's four-states rule both name.

            ⛔ The alternative was a «pair a new authenticator» control, and it is refused on a
            MEASUREMENT: the route would work, but activating the new credential does not
            deactivate the old one, so a lost phone would keep working. See `secMfaEnrolledNote`.
        */}
        {user.mfaEnabled ? <p>{t('secMfaEnrolledNote')}</p> : null}
        {!user.mfaPolicySatisfied && user.mfaEnabled ? (
          <p style={{ fontSize: '0.85rem', opacity: 0.8 }}>
            {t('secHardwareKeyPending')}
          </p>
        ) : null}

        {message ? <p style={successStyle}>{message}</p> : null}

        {/* Parsed from the enrolment URI rather than added to the API response: the secret is
            already there, and a second field carrying the same secret is a second place for it to
            leak from. `URLSearchParams` so a padded or reordered URI still yields it. */}
        {user.mfaEnabled ? null : enrollment ? (
          <div>
            <p>{t('secScanInstruction')}</p>
            <Image
              src={enrollment.qrCodeDataUrl}
              alt={t('secQrAlt')}
              width={200}
              height={200}
              unoptimized
            />
            {/* The same secret the QR encodes, in a form a person can type. A screen whose ONLY
                route is a camera locks out anyone whose authenticator lives on this device, and
                leaves nothing to fall back on if the image does not render. The secret is already
                in `otpAuthUri`; it was simply never shown. */}
            {manualKey ? (
              <p style={{ marginTop: '0.75rem' }}>
                <span style={labelStyle}>{t('secManualKeyLabel')}</span>
                <code data-mfa-manual-key style={manualKeyStyle}>
                  {manualKey}
                </code>
                <span
                  style={{ display: 'block', fontSize: '0.8rem', opacity: 0.8 }}
                >
                  {t('secManualKeyHint')}
                </span>
              </p>
            ) : null}
            <Form
              labels={{  }}
              onValidSubmit={(e) => void handleVerify(e)}>
              <label htmlFor="code" style={labelStyle}>
                {t('secAuthCodeLabel')}
              </label>
              {/*
                * `CodeInput` — the board's own box, and this site is why it is a primitive: this
                * was a bare `<input>` on `inputStyle` while `/login` drew the same six digits with
                * a clock icon beside them and the idle overlay drew them a third way.
                */}
              <CodeInput
                id="code"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
              {error ? (
                <p role="alert" style={errorStyle}>
                  {error}
                </p>
              ) : null}
              <button type="submit" disabled={isBusy} style={buttonStyle}>
                {isBusy ? t('secVerifyingButton') : t('secVerifyButton')}
              </button>
            </Form>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => void handleStartEnrollment()}
            disabled={isBusy}
            style={buttonStyle}
          >
            {isBusy ? t('secStartingButton') : t('secEnrollButton')}
          </button>
        )}
          </div>
        ) : null}

        {tab === 'password' ? (
          <div data-testid="security-password" style={securityFormPaneStyle}>
        <p>{t('secPasswordIntro')}</p>
        <Form
          labels={{ currentPassword: t('secCurrentPasswordLabel'), newPassword: t('authNewPasswordLabel'), confirmPassword: t('authConfirmPasswordLabel') }}
          onValidSubmit={(e) => void handleChangePassword(e)}>
          <label htmlFor="currentPassword" style={labelStyle}>
            {t('secCurrentPasswordLabel')}
          </label>
          <input
            id="currentPassword"
            name="currentPassword"
            type="password"
            autoComplete="current-password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            style={inputStyle}
          />

          <label htmlFor="newPassword" style={labelStyle}>
            {t('authNewPasswordLabel')}
          </label>
          <input
            id="newPassword"
            name="newPassword"
            type="password"
            autoComplete="new-password"
            required
            minLength={12}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            style={inputStyle}
          />

          <PasswordRequirements password={newPassword} />

          <label htmlFor="confirmPassword" style={labelStyle}>
            {t('authConfirmPasswordLabel')}
          </label>
          <input
            id="confirmPassword"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            required
            minLength={12}
            aria-invalid={
              confirmPassword.length > 0 && newPassword !== confirmPassword
            }
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            style={inputStyle}
          />

          {pwError ? (
            <p role="alert" style={errorStyle}>
              {pwError}
            </p>
          ) : null}
          {pwMessage ? <p style={successStyle}>{pwMessage}</p> : null}

          <button
            type="submit"
            disabled={!canChangePassword}
            style={canChangePassword ? buttonStyle : buttonDisabledStyle}
          >
            {isChangingPassword
              ? t('secChangingPasswordButton')
              : t('secChangePasswordButton')}
          </button>
        </Form>
          </div>
        ) : null}

        {tab === 'devices' ? (
          <div data-testid="security-devices" style={securityFormPaneStyle}>
        <p>{t('secDevicesIntro')}</p>
        {deviceError ? (
          <p role="alert" style={errorStyle}>
            {deviceError}
          </p>
        ) : null}
        {devices === null ? (
          <p>{t('commonLoading')}</p>
        ) : devices.length === 0 ? (
          <p>{t('secNoTrustedDevices')}</p>
        ) : (
          <ul
            style={{
              listStyle: 'none',
              padding: 0,
              display: 'grid',
              gap: 'var(--space-2)',
            }}
          >
            {devices.map((d) => (
              <li
                key={d.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 'var(--space-3)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  padding: 'var(--space-2) var(--space-3)',
                }}
              >
                <span style={{ display: 'grid', minWidth: 0 }}>
                  <strong>{d.label ?? t('secUnnamedDevice')}</strong>
                  <span
                    style={{
                      fontSize: 'var(--text-xs)',
                      color: 'var(--ink-secondary)',
                    }}
                  >
                    {t('secDeviceTrustedOn')}{' '}
                    {formatDateTime(d.trustedAt, language)}
                    {' · '}
                    {t('secDeviceExpires')}{' '}
                    {formatDateTime(d.expiresAt, language)}
                  </span>
                </span>
                {/* OWNER MESSAGE 65 §2 — revoking a device makes that machine step up
                    again on its next sign-in, and nothing puts the trust back. ⚠️ The
                    per-device `aria-label` is KEPT and passed through: five identical
                    «Revoke»s is what it was written to prevent, and a dialog does not
                    replace it — the dialog's own body names the device too. */}
                <ConfirmButton
                  variant="secondary"
                  size="sm"
                  disabled={revoking === d.id}
                  onConfirm={() => handleRevokeDevice(d.id)}
                  triggerLabel={
                    revoking === d.id ? t('secRevokingDevice') : t('secRevokeDevice')
                  }
                  confirmLabel={t('secRevokeDevice')}
                  cancelLabel={t('commonCancel')}
                  heading={t('commonConfirmHeading')}
                  body={d.label ?? t('secUnnamedDevice')}
                  irreversibleNote={t('commonIrreversible')}
                  testId="trusted-device-revoke"
                  aria-label={t('secRevokeDeviceAria', {
                    device: d.label ?? t('secUnnamedDevice'),
                  })}
                />
              </li>
            ))}
          </ul>
        )}
          </div>
        ) : null}

        {tab === 'session' ? (
          <div data-testid="security-session" style={securityFormPaneStyle}>
        <p>{tPlural('secIdleTimeoutMinutes', user.idleTimeoutMinutes)}</p>
        <p>
          {tPlural('secHardLogoutMinutes', user.hardLogoutAfterIdleMinutes)}
        </p>
        {user.accessValidUntil ? (
          <p>
            {t('secAccessEnds', {
              at: formatDateTime(user.accessValidUntil, language),
            })}
          </p>
        ) : null}

            {/* ⚠️ SIGN OUT IS IN THIS TAB NOW. It used to sit below the whole strip, belonging to
              * no tab -- which is half of why the strip did not govern the screen. It ends the
              * session this tab describes, so this is the tab it belongs to. */}
            <Button variant="secondary" onClick={() => void handleLogout()}>
              {t('signOut')}
            </Button>
          </div>
        ) : null}
        {/*
          * OWNER DECISION 47, the READ half -- the OFFICE'S policy, gated on
          * `security-config.read`, where the session tab is the reader's OWN session.
          *
          * The two overlap on two numbers (idle timeout, hard logout) and that is deliberate: the
          * session tab answers "when will I be signed out", which every role needs and which is why
          * it is ungated, and this one answers "what is this office's policy of record", which is
          * what an inspector asks. Removing the self-service lines to avoid the repetition would
          * take that answer away from ten of eleven roles.
          *
          * RESOLVED 2026-10-23 -- the owner ruled «مدّة», because it is the word in the six labels
          * she had already approved. «مهلة» SURVIVES EVERYWHERE ELSE AND MUST: in this product it
          * means an SLA DEADLINE, which is a different concept from a session DURATION.
          */}
        {tab === 'config' ? (
          <div data-testid="security-config">
            <OfficeSecurityConfiguration />
          </div>
        ) : null}

        {tab === 'keys' ? (
          <div data-testid="security-keys">
            <EncryptionKeyInventory />
          </div>
        ) : null}

        {/* MODULE 0-ب, decision 36 -- the conflict-of-interest disclosure register. The DECLARING
          * half renders for everybody (the discloser is the subject, so there is no code for it and
          * there cannot be one); the REGISTER half renders only for a holder of
          * `conflict-of-interest.register.read`. ⛔ Which is why this tab is UNGATED while the two
          * above are: gating it would take away the one place a person can disclose. */}
        {tab === 'coi' ? (
          <div data-testid="security-coi">
            <ConflictOfInterestRegister />
          </div>
        ) : null}
      </SettingsPage>
    </main>
  );
}
