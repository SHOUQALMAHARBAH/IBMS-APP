'use client';

/**
 * MODULE 4 — «التفويض» in the customer's file: today's standing, every mandate with its history, and
 * the acts done without one. Offered to a holder of `mandate.read`.
 *
 * ⛔ There is no «approve» here. The customer answers from his own page; an employee asks, sends the
 * link again, cancels a request that is still waiting, or records that the customer withdrew.
 */
import { useCallback, useEffect, useState } from 'react';

import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import { mayHaveArrived } from '../../lib/customer-message';
import { saveBlob } from '../../lib/download-blob';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatDate, formatDateTime } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import { useFieldErrors } from '../../lib/i18n/use-field-errors';
import {
  cancelMandateRequest,
  getCustomerMandates,
  MANDATE_KIND_LABEL,
  MANDATE_OPERATION_LABEL,
  MANDATE_REASON_MAX,
  MANDATE_REASON_MIN,
  MANDATE_STATE_LABEL,
  MANDATE_STATE_TONE,
  mandateGapKey,
  openSignedMandate,
  recordMandateWithdrawal,
  sendMandateLink,
  writeMandateReason,
  type CustomerMandates,
  type Mandate,
  type MandateSendResult,
  type MandateWarning,
} from '../../lib/mandate/mandate-api';
import {
  ActForm,
  Badge,
  Button,
  Card,
  ConfirmButton,
  EmptyState,
  ErrorState,
  Field,
  KeyValue,
  Note,
  SidePanel,
  SkeletonList,
  TextArea,
  TimelineLog,
} from '../ui';
import {
  cfCardStyle,
  cfFormStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfListStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
  cfTightStackStyle,
} from '../claim/claim-follow.styles';
import {
  lineNames,
  RequestMandatePanel,
  SignedMandatePanel,
} from './MandateForms';
import { mandateDevLinkStyle, mandateTextStyle } from './mandate.styles';

type Panel =
  | { kind: 'request'; replaces: Mandate | null }
  | { kind: 'paper'; collection: boolean }
  | { kind: 'withdraw'; mandate: Mandate }
  | { kind: 'reason'; warning: MandateWarning };

const EXTENSION: Readonly<Record<string, string>> = {
  'application/pdf': 'pdf',
  'image/png': 'png',
  'image/jpeg': 'jpg',
};

const OUTCOME: Readonly<Record<MandateSendResult['outcome'], TranslationKey>> =
  {
    SENT: 'm4OutcomeSent',
    NOT_CONFIGURED: 'm4OutcomeNotConnected',
    CREDENTIAL_REJECTED: 'm4OutcomeNotConnected',
    SEND_FAILED: 'm4OutcomeFailed',
  };

export function MandatePane({
  customerId,
  onName,
}: {
  customerId: string;
  /** The customer's name once it is known, for a screen that is not his file. */
  onName?: (name: string) => void;
}) {
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const canAsk = hasPermission(user, 'mandate.request');
  const canWithdraw = hasPermission(user, 'mandate.withdraw');

  const [held, setHeld] = useState<CustomerMandates | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [busy, setBusy] = useState(false);
  const [actError, setActError] = useState<string | null>(null);
  /** The mandate whose last message may have reached the customer. */
  const [askAgain, setAskAgain] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<{
    text: string;
    warn: boolean;
    devLink?: string;
  } | null>(null);

  const load = useCallback(async () => {
    try {
      const next = await getCustomerMandates(customerId);
      setHeld(next);
      onName?.(next.customerName);
      setLoadError(null);
    } catch (err) {
      setLoadError(actionErrorText(err, t, 'm4LoadError'));
    }
  }, [customerId, onName, t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  if (loadError)
    return (
      <div data-testid="customer-pane-mandates">
        <ErrorState
          title={loadError}
          action={
            <Button onClick={() => void load()}>{t('m4CpTryAgain')}</Button>
          }
        />
      </div>
    );
  if (held === null)
    return <SkeletonList rows={3} label={t('commonLoading')} />;

  function open(next: Panel) {
    setOutcome(null);
    setActError(null);
    setPanel(next);
  }

  async function after(text: string, warn = false, devLink?: string) {
    setPanel(null);
    setActError(null);
    setOutcome({ text, warn, devLink });
    await load();
  }

  const sent = (result: MandateSendResult) =>
    after(
      t(OUTCOME[result.outcome]),
      result.outcome !== 'SENT',
      result.devLink,
    );

  async function act(work: () => Promise<void>) {
    setBusy(true);
    setActError(null);
    setOutcome(null);
    try {
      await work();
    } catch (err) {
      setActError(actionErrorText(err, t, 'm4ActError'));
      // Somebody else may have acted on it, or the customer himself: show it as it is now.
      await load();
    } finally {
      setBusy(false);
    }
  }

  /** 247/3 — never a second message in silence: the first answer may be «it may have arrived». */
  function resend(id: string, evenIfArrived: boolean) {
    setAskAgain(null);
    void act(async () => {
      try {
        await sent(await sendMandateLink(id, evenIfArrived));
      } catch (err) {
        if (!mayHaveArrived(err)) throw err;
        setAskAgain(id);
        await load();
      }
    });
  }

  const inForce = held.mandates.filter(
    (mandate) =>
      mandate.state === 'IN_FORCE' && mandate.kind !== 'CLAIMS_COLLECTION',
  );
  const covered = [
    ...new Map(
      inForce.flatMap((mandate) => mandate.lines.map((l) => [l.id, l])),
    ).values(),
  ];
  const latest = held.mandates[0];
  const { emailConnected, smsEnabled } = held.channels;
  const missing = held.missing.length > 0;

  return (
    <div style={cfStackStyle} data-testid="customer-pane-mandates">
      <Card title={t('m4Tab')} description={t('m4PaneIntro')}>
        <div style={cfTightStackStyle}>
          <KeyValue
            data-testid="mandate-standing"
            rows={[
              {
                term: t('m4StateNow'),
                value:
                  covered.length > 0
                    ? t('m4CoveredLines', {
                        الفروع: lineNames(covered, language),
                      })
                    : latest && latest.state !== 'IN_FORCE'
                      ? `${t('m4NothingInForce')} (${t(MANDATE_STATE_LABEL[latest.state])})`
                      : t('m4NothingInForce'),
              },
            ]}
          />
          {canAsk && missing ? (
            <Note tone="warning" data-testid="mandate-missing">
              <strong>{t('m4Missing')}</strong>
              {held.missing.includes('EMAIL') ? (
                <p style={cfLineStyle}>{t('m4MissingEmail')}</p>
              ) : null}
              {held.missing.includes('IDENTITY') ? (
                <p style={cfLineStyle}>{t('m4MissingIdentity')}</p>
              ) : null}
            </Note>
          ) : null}
          {canAsk && !emailConnected ? (
            <Note tone="warning" data-testid="mandate-mailbox-off">
              {t('m4MailboxOff')}
            </Note>
          ) : null}
          {outcome ? (
            <Note
              tone={outcome.warn ? 'warning' : 'info'}
              role="status"
              data-testid="mandate-outcome"
            >
              {outcome.text}
              {outcome.devLink ? (
                <p style={cfLineStyle}>
                  <a
                    href={outcome.devLink}
                    style={mandateDevLinkStyle}
                    data-testid="mandate-dev-link"
                  >
                    {t('m4DevLink')}
                  </a>
                </p>
              ) : null}
            </Note>
          ) : null}
          {actError ? (
            <Note tone="warning" role="alert" data-testid="mandate-act-error">
              {actError}
            </Note>
          ) : null}
          {canAsk ? (
            <>
              <div style={cfRowStyle}>
                <Button
                  variant="primary"
                  disabled={missing}
                  onClick={() => open({ kind: 'request', replaces: null })}
                  data-testid="mandate-ask"
                >
                  {t(held.mandates.length === 0 ? 'm4Ask' : 'm4AskAnother')}
                </Button>
                {emailConnected ? null : (
                  <Button
                    variant="secondary"
                    onClick={() => open({ kind: 'paper', collection: false })}
                    data-testid="mandate-paper"
                  >
                    {t('m4PaperUpload')}
                  </Button>
                )}
                <Button
                  variant="secondary"
                  onClick={() => open({ kind: 'paper', collection: true })}
                  data-testid="mandate-collection"
                >
                  {t('m4CollectionUpload')}
                </Button>
              </div>
              {smsEnabled ? null : (
                <p style={cfQuietStyle} data-testid="mandate-sms-off">
                  {t('m4SmsOff')}
                </p>
              )}
            </>
          ) : null}
        </div>
      </Card>

      {held.warnings.length > 0 ? (
        <Card title={t('m4Warnings')} description={t('m4WarningsIntro')}>
          <ul style={cfListStyle} data-testid="mandate-warnings">
            {held.warnings.map((warning) => (
              <WarningRow
                key={warning.id}
                warning={warning}
                onWrite={
                  canAsk ? () => open({ kind: 'reason', warning }) : null
                }
              />
            ))}
          </ul>
        </Card>
      ) : null}

      <Card title={t('m4History')}>
        {held.mandates.length === 0 ? (
          <EmptyState
            title={t('m4None')}
            description={canAsk ? t('m4NoneNext') : undefined}
            data-testid="mandate-none"
          />
        ) : (
          <ul style={cfListStyle} data-testid="mandate-list">
            {held.mandates.map((mandate) => (
              <MandateRow
                key={mandate.id}
                mandate={mandate}
                busy={busy}
                canAsk={canAsk}
                canWithdraw={canWithdraw}
                onChange={() => open({ kind: 'request', replaces: mandate })}
                onWithdraw={() => open({ kind: 'withdraw', mandate })}
                asking={askAgain === mandate.id}
                onAsked={() => setAskAgain(null)}
                onResend={(evenIfArrived) => resend(mandate.id, evenIfArrived)}
                onCancel={() =>
                  void act(async () => {
                    await cancelMandateRequest(mandate.id);
                    await after(t('m4Cancelled'));
                  })
                }
                onPaper={() =>
                  void act(async () => {
                    const file = await openSignedMandate(mandate.id);
                    saveBlob(
                      file,
                      mandate.signedPaper ??
                        `${t('m4PaperFile')}.${EXTENSION[file.type] ?? 'pdf'}`,
                    );
                  })
                }
              />
            ))}
          </ul>
        )}
      </Card>

      {panel?.kind === 'request' ? (
        <RequestMandatePanel
          customerId={customerId}
          held={held}
          replaces={panel.replaces}
          onClose={() => setPanel(null)}
          onSent={(result) => void sent(result)}
        />
      ) : null}
      {panel?.kind === 'paper' ? (
        <SignedMandatePanel
          customerId={customerId}
          held={held}
          collection={panel.collection}
          onClose={() => setPanel(null)}
          onSaved={() => void after(t('m4PaperSaved'))}
        />
      ) : null}
      {panel?.kind === 'withdraw' ? (
        <NotePanel
          key={panel.mandate.id}
          heading={t('m4WithdrawPanel')}
          intro={t('m4WithdrawIntro')}
          field={{
            name: 'note',
            label: t('m4WithdrawNote'),
            hint: t('m4WithdrawNoteHint'),
            required: false,
          }}
          submitLabel={t('m4WithdrawSave')}
          testId="mandate-withdraw-panel"
          onClose={() => setPanel(null)}
          onSave={async (note) => {
            await recordMandateWithdrawal(
              panel.mandate.id,
              note === '' ? undefined : note,
            );
            await after(t('m4Withdrawn'));
          }}
        />
      ) : null}
      {panel?.kind === 'reason' ? (
        <NotePanel
          key={panel.warning.id}
          heading={t('m4WarnWrite')}
          intro={t(mandateGapKey(panel.warning.operation, panel.warning.gap))}
          field={{
            name: 'reason',
            label: t('m4ReasonLabel'),
            hint: t('m4ReasonHint'),
            required: true,
          }}
          submitLabel={t('m4ReasonSave')}
          testId="mandate-reason-panel"
          onClose={() => setPanel(null)}
          onSave={async (reason) => {
            await writeMandateReason(panel.warning.id, reason);
            await after(t('m4WarnSaved'));
          }}
        />
      ) : null}
    </div>
  );
}

function WarningRow({
  warning,
  onWrite,
}: {
  warning: MandateWarning;
  onWrite: (() => void) | null;
}) {
  const { t, language } = useLanguage();
  const operation = t(MANDATE_OPERATION_LABEL[warning.operation]);
  return (
    <li style={cfCardStyle} data-mandate-warning={warning.operation}>
      <div style={cfRowStyle}>
        <h3 style={cfHeadingStyle}>
          {warning.lineName
            ? t('m4OpWithLine', { العمل: operation, الفرع: warning.lineName })
            : operation}
        </h3>
        {warning.reason === null ? (
          <Badge tone="warning">{t('m4WarnNoReason')}</Badge>
        ) : null}
      </div>
      <p style={cfLineStyle}>
        {t(mandateGapKey(warning.operation, warning.gap))}
      </p>
      {warning.reason !== null ? (
        <p style={cfLineStyle}>
          {t('m4WarnReason', { السبب: warning.reason })}
        </p>
      ) : null}
      <p style={cfQuietStyle}>
        {t('m4WarnBy', {
          الاسم: warning.recordedByName,
          التاريخ: formatDate(warning.recordedAt, language),
        })}
      </p>
      {warning.reason === null && onWrite ? (
        <div>
          <Button
            size="sm"
            variant="secondary"
            onClick={onWrite}
            data-testid="mandate-write-reason"
          >
            {t('m4WarnWrite')}
          </Button>
        </div>
      ) : null}
    </li>
  );
}

function MandateRow({
  mandate,
  busy,
  canAsk,
  canWithdraw,
  onChange,
  onWithdraw,
  asking,
  onAsked,
  onResend,
  onCancel,
  onPaper,
}: {
  mandate: Mandate;
  busy: boolean;
  canAsk: boolean;
  canWithdraw: boolean;
  onChange: () => void;
  onWithdraw: () => void;
  /** The last message may have reached him: the row asks before another leaves. */
  asking: boolean;
  onAsked: () => void;
  onResend: (evenIfArrived: boolean) => void;
  onCancel: () => void;
  onPaper: () => void;
}) {
  const { t, language } = useLanguage();
  const waiting = mandate.state === 'AWAITING_CUSTOMER';
  const { link } = mandate;

  let linkLine: string | null = null;
  if (waiting && link !== null) {
    if (link.state === 'WRONG_ATTEMPTS') linkLine = t('m4LinkWrong');
    else if (link.state === 'EXPIRED') linkLine = t('m4LinkExpired');
    else if (link.sent && link.sentAt && link.expiresAt)
      linkLine = t('m4LinkOpenSent', {
        أُرسل: formatDate(link.sentAt, language),
        ينتهي: formatDate(link.expiresAt, language),
      });
    else if (link.mayHaveArrived) linkLine = t('m17MsgLinkMayHaveArrived');
    else linkLine = t('m4LinkNotSent');
  }

  const eventText = (event: Mandate['events'][number]): string => {
    const name = event.byName ?? t('m3SomebodyWhoLeft');
    switch (event.kind) {
      case 'CONFIRMED_BY_CUSTOMER':
        return t('m4EvConfirmed');
      case 'DECLINED_BY_CUSTOMER':
        return t('m4EvDeclined');
      case 'CONFIRMED_BY_SIGNED_PAPER':
        return t('m4EvPaper');
      case 'WITHDRAWN_BY_CUSTOMER':
        return t('m4EvWithdrawnByCustomer');
      case 'WITHDRAWAL_RECORDED':
        return t('m4EvWithdrawalRecorded', { الاسم: name });
      case 'REQUEST_CANCELLED':
        return t('m4EvCancelled', { الاسم: name });
      case 'REPLACED':
        return t('m4EvReplaced');
    }
  };

  return (
    <li
      style={cfCardStyle}
      data-mandate={mandate.id}
      data-mandate-state={mandate.state}
    >
      <div style={cfRowStyle}>
        <h3 style={cfHeadingStyle}>{t(MANDATE_KIND_LABEL[mandate.kind])}</h3>
        <Badge tone={MANDATE_STATE_TONE[mandate.state]}>
          {t(MANDATE_STATE_LABEL[mandate.state])}
        </Badge>
        {mandate.onPaper ? <Badge>{t('m4PaperBadge')}</Badge> : null}
      </div>
      <p style={cfLineStyle}>{lineNames(mandate.lines, language)}</p>
      <p style={cfQuietStyle}>
        {mandate.endsOn === null
          ? t('m4PeriodOpen', { من: formatDate(mandate.startsOn, language) })
          : t('m4Period', {
              من: formatDate(mandate.startsOn, language),
              إلى: formatDate(mandate.endsOn, language),
            })}
      </p>
      {linkLine ? (
        <p style={cfLineStyle} data-mandate-link={link?.state}>
          {linkLine}
        </p>
      ) : null}
      {asking ? (
        <Note
          tone="warning"
          role="alert"
          data-testid="mandate-may-have-arrived"
        >
          <p style={cfLineStyle}>{t('drCustomerMessageMayHaveArrived')}</p>
          <div style={cfRowStyle}>
            <Button
              size="sm"
              disabled={busy}
              onClick={() => onResend(true)}
              data-testid="mandate-send-again"
            >
              {t('m17MsgSendAgain')}
            </Button>
            <Button size="sm" disabled={busy} onClick={onAsked}>
              {t('m17MsgDoNot')}
            </Button>
          </div>
        </Note>
      ) : null}
      <div style={cfRowStyle}>
        {waiting && canAsk ? (
          <>
            <Button
              size="sm"
              disabled={busy}
              onClick={() => onResend(false)}
              data-testid="mandate-resend"
            >
              {t('m4LinkResend')}
            </Button>
            <ConfirmButton
              triggerLabel={t('m4Cancel')}
              heading={t('m4Cancel')}
              body={t('m4CancelBody')}
              confirmLabel={t('m4Cancel')}
              cancelLabel={t('commonCancel')}
              onConfirm={onCancel}
              variant="secondary"
              size="sm"
              disabled={busy}
              testId="mandate-cancel"
            />
          </>
        ) : null}
        {mandate.canWithdraw &&
        canAsk &&
        mandate.kind !== 'CLAIMS_COLLECTION' ? (
          <Button
            size="sm"
            variant="secondary"
            onClick={onChange}
            data-testid="mandate-change"
          >
            {t('m4Change')}
          </Button>
        ) : null}
        {mandate.canWithdraw && canAsk ? (
          <Button
            size="sm"
            variant="secondary"
            disabled={busy}
            onClick={() => onResend(false)}
            data-testid="mandate-withdrawal-link"
          >
            {t('m4LinkWithdraw')}
          </Button>
        ) : null}
        {mandate.canWithdraw && canWithdraw ? (
          <Button
            size="sm"
            variant="secondary"
            onClick={onWithdraw}
            data-testid="mandate-withdraw"
          >
            {t('m4Withdraw')}
          </Button>
        ) : null}
        {mandate.signedPaper !== null ? (
          <Button
            size="sm"
            variant="secondary"
            disabled={busy}
            onClick={onPaper}
            data-testid="mandate-open-paper"
          >
            {t('m4PaperOpen')}
          </Button>
        ) : null}
      </div>
      <details data-testid="mandate-read-text">
        <summary>
          {t('m4TextOfVersion', { رقم: mandate.textVersionNumber })}
        </summary>
        <p style={mandateTextStyle} dir="rtl" lang="ar">
          {mandate.textShown}
        </p>
      </details>
      <TimelineLog
        data-testid="mandate-history"
        entries={[
          ...mandate.events
            .map((event) => ({
              when: formatDateTime(event.at, language),
              what: event.note
                ? `${eventText(event)}: ${event.note}`
                : eventText(event),
            }))
            .reverse(),
          {
            when: formatDateTime(mandate.createdAt, language),
            what: t(mandate.onPaper ? 'm4EvUploaded' : 'm4EvAsked', {
              الاسم: mandate.createdByName,
            }),
          },
        ]}
      />
    </li>
  );
}

/** One written box and one act: a withdrawal's note, or the reason of an act already done. */
function NotePanel({
  heading,
  intro,
  field,
  submitLabel,
  testId,
  onClose,
  onSave,
}: {
  heading: string;
  intro: string;
  field: { name: string; label: string; hint: string; required: boolean };
  submitLabel: string;
  testId: string;
  onClose: () => void;
  onSave: (text: string) => Promise<void>;
}) {
  const { t } = useLanguage();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const labels = { [field.name]: field.label };
  const errors = useFieldErrors(labels);

  async function save() {
    setBusy(true);
    errors.clear();
    try {
      await onSave(text.trim());
    } catch (err) {
      errors.capture(err, 'm4ActError');
      setBusy(false);
    }
  }

  return (
    <SidePanel
      open
      heading={heading}
      closeLabel={t('commonClose')}
      onClose={onClose}
      error={errors.banner}
      testId={testId}
    >
      <div style={cfTightStackStyle}>
        <p style={cfLineStyle}>{intro}</p>
        <ActForm
          labels={labels}
          style={cfFormStyle}
          onValidSubmit={save}
          submitLabel={submitLabel}
          busyLabel={t('commonWorking')}
          busy={busy}
          serverError={errors.fieldError}
          variant="primary"
          submitTestId={`${testId}-save`}
        >
          <Field
            label={field.label}
            name={field.name}
            required={field.required}
            hint={field.hint}
            error={errors.fieldError(field.name)}
          >
            {(fp) => (
              <TextArea
                {...fp}
                name={field.name}
                dir="auto"
                rows={3}
                required={field.required}
                minLength={field.required ? MANDATE_REASON_MIN : undefined}
                maxLength={MANDATE_REASON_MAX}
                value={text}
                onChange={(e) => setText(e.target.value)}
                data-testid={`${testId}-text`}
              />
            )}
          </Field>
        </ActForm>
      </div>
    </SidePanel>
  );
}
