'use client';

/*
 * The office's own corporate mailbox — the six `/admin/email-integration` routes, which had no web
 * caller, so `email.integration.read` and `email.integration.manage` were both granted and neither
 * could be exercised.
 *
 * ## Four states, per the frontend directive § 2
 *
 * LOADING, EMPTY (no mailbox connected — and the empty state offers the one action that fills it),
 * ERROR, POPULATED. The empty state is the important one here: an office that has connected nothing
 * is the normal starting state, not a fault, and it must say what belongs there.
 *
 * ## The deployment gap is NOT shown as implementation detail — directive § 2
 *
 * With no OAuth application configured, the API refuses with a 422 naming the exact environment
 * variables. That message is correct and it is internal detail, which the directive reserves for
 * the System/Security Administrator. So the reader gets the fact in their own terms — this office
 * cannot connect a mailbox on this deployment, and it is not something they can fix — and the
 * variable names are shown only to the role that would act on them.
 *
 * The service's own comment agrees about the substance: "a deployment-side gap, so it is stated as
 * one. The administrator cannot fix this from the UI and should not be told to try."
 *
 * ## `state` is compared here, because nothing else can
 *
 * `authorize-url` returns a `state` and the API never sees the redirect, so the comparison is the
 * screen's job — "an authorization code accepted without checking it can be replayed from another
 * site". The administrator pastes the whole redirect address and the screen extracts both halves,
 * rather than offering two fields one of which can be left blank.
 *
 * ## Read and write are different grants, and the read-only view is a real state
 *
 * `email.integration.read` is held by four roles, `.manage` by two — measured. So a Manager or an
 * Executive sees whether the mailbox works and is offered no control, which is directive § 1: the
 * control does not exist on their screen rather than existing and refusing.
 */

import { ltrIsolate } from '../../../../lib/i18n/bidi';
import { useCallback, useEffect, useState } from 'react';
import { errorStyle } from '../../../../components/auth/auth-form.styles';
import { useRouter } from 'next/navigation';
import { ApiError, isMfaEnrolmentError } from '../../../../lib/auth/api-client';
import { hasPermission } from '../../../../lib/auth/permissions';
import { useAuth } from '../../../../lib/auth/auth-context';
import { useLanguage } from '../../../../lib/i18n/language-context';
import { formatDate } from '../../../../lib/i18n/format';
import {
  Button,
  ConfirmButton,
  ErrorState,
  Field,
  Note,
  PageHeader,
  Select,
  TextInput,
  Form,
} from '../../../../components/ui';
import { pageStackStyle, sectionStyle } from '../../../../components/lead/lead.styles';
import { SettingsPage } from '../../../../components/templates';
import {
  connectEmailIntegration,
  emailAuthorizeUrl,
  getEmailIntegration,
  parseOAuthRedirect,
  revokeEmailIntegration,
  sendEmailIntegrationTest,
  verifyEmailIntegration,
  type EmailIntegrationStatus,
  type EmailProviderKind,
  type EmailSendResult,
} from '../../../../lib/email/email-integration-api';
import type { TranslationKey } from '../../../../lib/i18n/translations';
import { permissionRefusal } from '../../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../../lib/i18n/action-error';
import { TypedDraft } from '../../../../components/drafts/TypedDraft';

/**
 * TOTAL maps, not concatenated keys — § 1.45. A missing label would otherwise render its own key on
 * screen, and `satisfies` makes a new provider or outcome a build error until both languages name it.
 */
const PROVIDER_LABEL = {
  MICROSOFT365: 'emailProviderMicrosoft',
  GOOGLE_WORKSPACE: 'emailProviderGoogle',
} satisfies Record<EmailProviderKind, TranslationKey>;

const OUTCOME_LABEL = {
  SENT: 'emailTestSent',
  NOT_CONFIGURED: 'emailTestNotConfigured',
  CREDENTIAL_REJECTED: 'emailTestCredentialRejected',
  SEND_FAILED: 'emailTestSendFailed',
} satisfies Record<EmailSendResult['outcome'], TranslationKey>;

const PROVIDERS: EmailProviderKind[] = ['MICROSOFT365', 'GOOGLE_WORKSPACE'];

/** The deployment-gap refusal, which names environment variables. */
/**
 * The api's own name for this refusal, copied rather than imported.
 *
 * ⛔ `apps/web` does not depend on `apps/api`, so the literal is the most the two can share — the
 * same constraint the document templates live under, where a word copied from the web dictionary is
 * PINNED to it by a test. `email-gap-code.test.ts` reads both files and compares.
 */
const EMAIL_OAUTH_APP_NOT_CONFIGURED = 'EMAIL_OAUTH_APP_NOT_CONFIGURED';

function isDeploymentGap(error: unknown): boolean {
  /*
   * 🔴 IT READS THE CODE NOW, NOT THE PROSE — OWNER DECISION 172, message 62.
   *
   * This was `error.message.includes('No OAuth application is configured')`, which makes a SENTENCE
   * a wire format: rewording the api's message for clarity would silently stop this screen
   * recognising its own case, and the reader would get a generic action error on the one screen
   * whose whole subject is a deployment gap. The api now sends
   * `code: 'EMAIL_OAUTH_APP_NOT_CONFIGURED'`, and `email-gap-code.test.ts` pins the two spellings
   * together across the workspace boundary.
   *
   * ⛔ The 422 is still checked, so a future refusal reusing the code at another status cannot
   * quietly take this branch.
   */
  return (
    error instanceof ApiError &&
    error.status === 422 &&
    error.code === EMAIL_OAUTH_APP_NOT_CONFIGURED
  );
}

export default function EmailIntegrationPage() {
  const { t, language } = useLanguage();
  const router = useRouter();
  const { user, isLoading } = useAuth();

  const canRead = !!user && hasPermission(user, 'email.integration.read');
  const canManage = !!user && hasPermission(user, 'email.integration.manage');
  // A PERMISSION CODE, NOT A ROLE NAME.
  //
  // This read `user.roles.includes('SYSTEM_SECURITY_ADMINISTRATOR')` — the frontend directive implemented
  // as written, since it reserves implementation detail to the System/Security Administrator and names that
  // role. It is also what office-scoped RBAC constraint 1 forbids: an office defines its own roles under
  // its own names, so an office whose security administrator is called anything else was silently
  // unrecognised here. No error, no complaint — just a weaker message and no way to find out why.
  //
  // Same decision as `customer.read`, and the same decision as naming the administrator BY FUNCTION in the
  // 100 permission refusals: having removed role names from a hundred sentences, the code must not read one.
  //
  // `diagnostics.view` is granted to exactly the role the old line matched, so no office sees more or less
  // than before; an office with a differently named administrator can now simply be granted it.
  const seesInternalDetail = !!user && hasPermission(user, 'diagnostics.view');

  const [status, setStatus] = useState<EmailIntegrationStatus | null>(null);

  /*
   * ⚠️ FAILING IS DERIVED FROM THE STORED STATUS, NOT FROM `lastError` BEING SET.
   *
   * `lastError` is the provider's own complaint and it SURVIVES a recovery — a mailbox that failed
   * last Tuesday and sends fine today still carries the string. Keying the state on it would mark
   * a working mailbox as broken for ever. `EmailIntegrationStatus.ERROR` is the thing the api sets
   * and clears.
   */
  const failing = status !== null && status.connected && status.status === 'ERROR';
  const [loadError, setLoadError] = useState<string | null>(null);
  const [gapDetail, setGapDetail] = useState<string | null>(null);

  const [provider, setProvider] = useState<EmailProviderKind>('MICROSOFT365');
  const [expectedState, setExpectedState] = useState<string | null>(null);
  const [authUrl, setAuthUrl] = useState<string | null>(null);
  const [pastedRedirect, setPastedRedirect] = useState('');
  const [connectedEmail, setConnectedEmail] = useState('');
  const [tenantId, setTenantId] = useState('');

  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setStatus(await getEmailIntegration());
      setLoadError(null);
    } catch (error) {
      if (error instanceof ApiError && isMfaEnrolmentError(error)) {
        router.push('/settings/security');
        return;
      }
      setLoadError(
        actionErrorText(error, t, 'emailLoadFailed'),
      );
    }
  }, [router, t]);

  useEffect(() => {
    if (!canRead) return;
    let live = true;
    void (async () => {
      if (live) await load();
    })();
    return () => {
      live = false;
    };
  }, [canRead, load]);

  function reportError(error: unknown, fallback: TranslationKey) {
    if (isDeploymentGap(error)) {
      // Job language for everybody; the variable names only where they can be acted on.
      setActionError(t('emailNotConfiguredOnDeployment'));
      setGapDetail(
        seesInternalDetail && error instanceof ApiError ? error.message : null,
      );
      return;
    }
    setGapDetail(null);
    setActionError(
      // OWNER DECISION 172 — `fallback` is already a `TranslationKey`, so it passes straight through.
      actionErrorText(error, t, fallback),
    );
  }

  async function beginConnect() {
    setBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      const { url, state } = await emailAuthorizeUrl(provider);
      setAuthUrl(url);
      setExpectedState(state);
    } catch (error) {
      reportError(error, 'emailAuthorizeFailed');
    } finally {
      setBusy(false);
    }
  }

  async function finishConnect() {
    const { code, state } = parseOAuthRedirect(pastedRedirect);
    if (code === null) {
      setActionError(t('emailRedirectNoCode'));
      return;
    }
    // THE COMPARISON. Refusing here is the whole reason `authorize-url` returns a state: an
    // authorization code accepted without it can be replayed from another site.
    if (state === null || state !== expectedState) {
      setActionError(t('emailRedirectStateMismatch'));
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      const next = await connectEmailIntegration({
        provider,
        authorizationCode: code,
        connectedEmail: connectedEmail.trim(),
        // Absent, never '' — an empty tenant id is a different claim from "this provider has none".
        providerTenantId: tenantId.trim() || undefined,
      });
      setStatus(next);
      setAuthUrl(null);
      setExpectedState(null);
      setPastedRedirect('');
      setTenantId('');
      setNotice(
        t('emailConnectedNotice', {
          address: ltrIsolate(next.connectedEmail ?? ''),
        }),
      );
    } catch (error) {
      reportError(error, 'emailConnectFailed');
    } finally {
      setBusy(false);
    }
  }

  async function runVerify() {
    setBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      const health = await verifyEmailIntegration();
      // The provider's own sentence is the useful part — it says WHY a credential is refused.
      setNotice(
        health.operational
          ? t('emailVerifyOk', {
              address: ltrIsolate(health.fromAddress ?? ''),
              detail: health.detail,
            })
          : t('emailVerifyNotOperational', { detail: health.detail }),
      );
      await load();
    } catch (error) {
      reportError(error, 'emailVerifyFailed');
    } finally {
      setBusy(false);
    }
  }

  async function runTest() {
    setBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      const result = await sendEmailIntegrationTest();
      // Specific about what happened, per directive § 2 — including WHERE it was sent, because a
      // test that mails the office's own mailbox is the whole point and a reader needs to know
      // which inbox to open.
      setNotice(
        t(OUTCOME_LABEL[result.outcome], {
          address: ltrIsolate(
            result.fromAddress ?? status?.connectedEmail ?? '',
          ),
          detail: result.detail ?? '',
        }),
      );
      await load();
    } catch (error) {
      reportError(error, 'emailTestFailed');
    } finally {
      setBusy(false);
    }
  }

  async function runRevoke() {
    setBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      const next = await revokeEmailIntegration();
      setStatus(next);
      setNotice(t('emailRevokedNotice'));
    } catch (error) {
      reportError(error, 'emailRevokeFailed');
    } finally {
      setBusy(false);
    }
  }

  if (isLoading) return <main style={pageStackStyle}>{t('emailLoading')}</main>;

  if (!canRead) {
    return (
      <main style={pageStackStyle}>
        <PageHeader title={t('emailHeading')} />
        <p role="alert" style={errorStyle}>
          {permissionRefusal(t, 'emailRefusalAct', 'email.integration.read')}
        </p>
      </main>
    );
  }

  return (
    <main style={pageStackStyle}>
      {/*
        * `SettingsPage` — owner decision 195 ruling 1, WITH NO TAB STRIP.
        *
        * ⛔ AND THAT IS A REFUSAL TO INVENT TABS, not a shortcut. This screen is ONE settings
        * subject — the office's mailbox connection — shown as a status, a gap note and the controls
        * that fix it. A reader connecting a mailbox needs the status AND the controls in view, so
        * splitting them would hide the thing being diagnosed from the thing that fixes it.
        * `SettingsPage`'s strip is optional for exactly this (the same widening `Pipeline`'s own
        * strip needed), so the screen gains the shared head and no band of navigation over
        * nothing.
        *
        * ⚠️ THE INTRO IS THE HEADER'S `description` NOW, and it loses its own hand-written
        * `color` + `maxWidth` — `PageHeader` owns that line's look, which is the whole reason every
        * screen has the same head.
        *
        * ⚠️ AND THE THREE `<h2>`s STAY. The rule that a panel heading repeating its own TAB
        * label is two copies in one viewport (153/1) does not apply where there is no strip:
        * nothing else on the screen names the status, the gap or the controls.
        */}
      <SettingsPage
        title={t('emailHeading')}
        description={t('emailIntro')}
        tabs={[]}
        activeTab=""
        onSelectTab={() => undefined}
        tabStripLabel={t('emailHeading')}
      />

      {/* ERROR state — the load failed, so there is nothing to report about the mailbox. */}
      {loadError !== null && (
        <ErrorState title={loadError} data-testid="email-load-error" />
      )}

      {/* LOADING state. */}
      {status === null && loadError === null && (
        <p data-testid="email-loading">{t('emailLoading')}</p>
      )}

      {status !== null && (
        <section style={sectionStyle} data-testid="email-status">
          <h2>{t('emailStatusHeading')}</h2>

          {/*
            🔴 MESSAGE 74 ROW 6 — THREE NAMED STATES, AND THE THIRD ONE EXISTED AS A FOOTNOTE.
            «not connected · connected · failing, with what to do» is row 6's own wording. The
            screen had every fact for the third — `status === 'ERROR'` is the provider rejecting
            the stored credential — and printed the provider's complaint UNDER the connected
            address, so a failing mailbox read as «connected, with a note».
            ⟶ A mailbox that cannot send is not a connected one. It gets its own `Note`, its own
              tone, and the two acts NAMED IN ORDER: verify, and only then disconnect-and-reconnect.
          */}
          {failing ? (
            <Note tone="warning" role="alert" data-testid="email-failing">
              {t('emailFailingState')}
            </Note>
          ) : null}

          {status.connected ? (
            /* POPULATED. */
            <div data-testid="email-connected">
              <p>
                {t('emailConnectedTo', {
                  address: ltrIsolate(status.connectedEmail ?? ''),
                })}
              </p>
              <p>
                {t('emailProviderLabel')}{' '}
                {status.provider ? t(PROVIDER_LABEL[status.provider]) : '—'}
              </p>
              <p>
                {t('emailLastSucceeded')}{' '}
                {status.lastSucceededAt
                ? formatDate(status.lastSucceededAt, language)
                : t('emailNeverSent')}
              </p>
              {/* The provider's own complaint, already sanitised server-side. Shown because it is
                  the only thing that says WHY sending stopped working. */}
              {status.lastError !== null && (
                <p style={errorStyle} data-testid="email-last-error">
                  {t('emailLastError', { detail: status.lastError })}
                </p>
              )}
            </div>
          ) : (
            /* EMPTY — the normal starting state, not a fault, and it names the one action that
               fills it. Per directive § 2 an empty state explains what belongs there. */
            <p data-testid="email-empty">
              {canManage ? t('emailEmptyWithAction') : t('emailEmptyReadOnly')}
            </p>
          )}
        </section>
      )}

      {notice !== null && (
        <p role="status" style={sectionStyle} data-testid="email-notice">
          {notice}
        </p>
      )}

      {actionError !== null && (
        <section style={sectionStyle}>
          <ErrorState title={actionError} data-testid="email-action-error" />
          {/* Implementation detail, for whoever holds `diagnostics.view` — a code, never a role name. */}
          {gapDetail !== null && (
            <p
              style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)' }}
              data-testid="email-gap-detail"
            >
              {gapDetail}
            </p>
          )}
        </section>
      )}

      {canManage && status !== null && (
        <section style={sectionStyle} data-testid="email-controls">
          <h2>
            {status.connected
              ? t('emailManageHeading')
              : t('emailConnectHeading')}
          </h2>

          {status.connected ? (
            <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
              {/*
                ⚠️ VERIFY IS THE PRIMARY WHEN THE MAILBOX IS FAILING, and the ordinary secondary
                when it is not. Row 6's failing sentence names verify as the FIRST act, and a
                sentence saying «افحص الاتصال أولاً» beside two identical buttons has told the reader
                nothing they can act on.
              */}
              <Button
                variant={failing ? 'primary' : 'secondary'}
                onClick={() => void runVerify()}
                disabled={busy}
                data-testid="email-verify"
              >
                {t('emailVerifyButton')}
              </Button>
              <Button
                variant="secondary"
                onClick={() => void runTest()}
                disabled={busy}
                data-testid="email-test"
              >
                {t('emailTestButton')}
              </Button>
              {/* OWNER MESSAGE 65 §2 — revoking the mailbox connection drops the office's
                  OAuth grant. Re-connecting means walking the consent screen again with the
                  provider, which is not something this screen can undo. */}
              <ConfirmButton
                variant="secondary"
                onConfirm={() => runRevoke()}
                disabled={busy}
                triggerLabel={t('emailRevokeButton')}
                confirmLabel={t('emailRevokeButton')}
                cancelLabel={t('commonCancel')}
                heading={t('commonConfirmHeading')}
                body={t('emailRevokeButton')}
                irreversibleNote={t('commonIrreversible')}
                testId="email-revoke"
              />
            </div>
          ) : authUrl === null ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void beginConnect();
              }}
              data-testid="email-begin-form"
            >
              <TypedDraft />
              <Field label={t('emailProviderLabel')} name="provider">
                {(fp) => (
                  <Select
                    {...fp}
                    name="provider"
                    value={provider}
                    onChange={(e) =>
                      setProvider(e.target.value as EmailProviderKind)
                    }
                    data-testid="email-provider"
                  >
                    {PROVIDERS.map((kind) => (
                      <option key={kind} value={kind}>
                        {t(PROVIDER_LABEL[kind])}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Button type="submit" disabled={busy} data-testid="email-begin">
                {t('emailBeginButton')}
              </Button>
            </form>
          ) : (
            <Form
              labels={{ tenant: t('emailTenantLabel'), mailbox: t('emailMailboxLabel'), redirect: t('emailRedirectLabel') }}
             
              onValidSubmit={(event) => {
                event.preventDefault();
                void finishConnect();
              }}
              data-testid="email-finish-form"
            >
              <p>{t('emailStep1')}</p>
              {/* `rel="noreferrer"` matters here: the address carries the `state`, and a referrer
                  header would leak it to whatever the provider links onward to. */}
              <p>
                <a
                  href={authUrl}
                  target="_blank"
                  rel="noreferrer"
                  data-testid="email-auth-link"
                >
                  {t('emailOpenProvider')}
                </a>
              </p>
              <p>{t('emailStep2')}</p>

              <Field label={t('emailRedirectLabel')} name="redirect">
                {(fp) => (
                  <TextInput
                    {...fp}
                    name="redirect"
                    value={pastedRedirect}
                    onChange={(e) => setPastedRedirect(e.target.value)}
                    required
                    data-testid="email-redirect"
                  />
                )}
              </Field>

              <Field label={t('emailMailboxLabel')} name="mailbox">
                {(fp) => (
                  <TextInput
                    {...fp}
                    name="mailbox"
                    type="email"
                    value={connectedEmail}
                    onChange={(e) => setConnectedEmail(e.target.value)}
                    required
                    data-testid="email-mailbox"
                  />
                )}
              </Field>

              {provider === 'MICROSOFT365' && (
                <Field label={t('emailTenantLabel')} name="tenant">
                  {(fp) => (
                    <TextInput
                      {...fp}
                      name="tenant"
                      value={tenantId}
                      onChange={(e) => setTenantId(e.target.value)}
                      data-testid="email-tenant"
                    />
                  )}
                </Field>
              )}

              <div style={{ marginTop: '0.5rem' }}>
                {/*
                  🔴 WALK 2 ROW 14 — THE CONTROL ALREADY HAD `required` AND THE BUTTON STILL
                  REFUSED FIRST. `Field name="mailbox"` with `required` on the input is the whole
                  mechanism, inside a `Form` that was already here — so the sentence and the focus
                  move were built and the `disabled` reached the reader before either could. ⟶ The
                  emptiness leaves `disabled`; `busy` is all that stays.
                */}
                <Button
                  type="submit"
                  variant="primary"
                  disabled={busy}
                  data-testid="email-connect"
                >
                  {t('emailConnectButton')}
                </Button>{' '}
                <Button
                  variant="secondary"
                  onClick={() => {
                    setAuthUrl(null);
                    setExpectedState(null);
                    setPastedRedirect('');
                    setActionError(null);
                  }}
                >
                  {t('emailCancelButton')}
                </Button>
              </div>
            </Form>
          )}
        </section>
      )}
    </main>
  );
}
