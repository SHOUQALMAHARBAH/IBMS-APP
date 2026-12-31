'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';

import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatDateTime } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { FormErrors } from '../../lib/i18n/use-field-errors';
import {
  readPolicyEndMessage,
  type PolicyEndMessage,
  type PolicyEndNoticeKind,
} from '../../lib/renewal/renewal-api';
import { ActForm, Field, Note, SkeletonList, TextArea } from '../ui';
import {
  rrFormStyle,
  rrLineStyle,
  rrQuietStyle,
} from './renewal-record.styles';
import { rwTextLinkStyle } from './renewal-work.styles';

/**
 * OWNER DECISION 243/2 — the ready message about the end of his policy: read, changed if needed,
 * and sent from the office's mailbox by a press.
 *
 * ⛔ Nothing leaves by opening this. Without a mailbox or an address the act is off, and the
 * sentence beside it says which of the two is missing and where it is put right.
 */
export function EndNoticeMessage({
  policyId,
  kind,
  head,
  errors,
  busy,
  cutOff,
  onSend,
}: {
  policyId: string;
  kind: PolicyEndNoticeKind;
  /** The panel's own questions, drawn above the message. */
  head: ReactNode;
  errors: FormErrors;
  busy: boolean;
  /** The one just sent was cut off: he may have it. */
  cutOff: boolean;
  onSend: (body: string, evenIfArrived: boolean) => Promise<void>;
}) {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const [message, setMessage] = useState<PolicyEndMessage | null>(null);
  const [body, setBody] = useState('');
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const answer = await readPolicyEndMessage(policyId, kind);
        if (cancelled) return;
        setMessage(answer);
        setBody(answer.body);
      } catch (err) {
        if (!cancelled)
          setLoadError(actionErrorText(err, t, 'm18kSendLoadError'));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [policyId, kind, t]);

  if (message === null) {
    return (
      <div style={rrFormStyle}>
        {head}
        {loadError !== null ? (
          <Note tone="warning" role="alert" data-testid="renewal-send-error">
            {loadError}
          </Note>
        ) : (
          <SkeletonList rows={3} label={t('commonLoading')} />
        )}
      </div>
    );
  }

  const missing = !message.mailboxConnected
    ? {
        sentence: t('m4PnMailboxOff'),
        href: hasPermission(user, 'email.integration.read')
          ? '/settings/email'
          : null,
        link: t('m18kSendOpenMailbox'),
      }
    : !message.hasAddress
      ? {
          sentence: t('m18kSendNoAddress'),
          href: hasPermission(user, 'customer.360-view.read')
            ? `/customers/${message.customerId}`
            : null,
          link: t('m18kSendOpenCustomer'),
        }
      : null;

  // 247/3 — «تقول الشاشة إن الرسالة ربما وصلت، وتسأل قبل إرسالها ثانية.»
  const earlier = message.mayHaveArrived ?? null;
  const again = cutOff || earlier !== null;

  return (
    <ActForm
      labels={{ body: t('m18kSendBody') }}
      serverError={errors.fieldError}
      onValidSubmit={() => onSend(body.trim(), again)}
      submitLabel={t(again ? 'm17MsgSendAgain' : 'm18kTellSend')}
      busyLabel={t('commonWorking')}
      busy={busy}
      blockedReason={missing?.sentence ?? null}
      variant="primary"
      style={rrFormStyle}
      submitTestId="renewal-end-notice-send"
    >
      {head}
      <p style={rrQuietStyle}>{t('m18kSendIntro')}</p>
      {again ? (
        <Note tone="warning" data-testid="renewal-send-may-have-arrived">
          {earlier !== null ? (
            <>
              <bdi>
                {t('m17MsgCutOff', {
                  الموظف: earlier.byName,
                  الوقت: formatDateTime(earlier.at, language),
                })}
              </bdi>{' '}
            </>
          ) : null}
          <strong>{t('m17MsgAgainQuestion')}</strong>
        </Note>
      ) : null}
      {missing ? (
        <Note tone="warning" data-testid="renewal-send-missing">
          {missing.sentence}
          {missing.href !== null ? (
            <>
              {' '}
              <Link href={missing.href} style={rwTextLinkStyle}>
                {missing.link}
              </Link>
            </>
          ) : null}
        </Note>
      ) : null}
      <p style={rrLineStyle} data-testid="renewal-send-subject">
        {t('m18kSendSubject', { العنوان: message.subject })}
      </p>
      <Field
        label={t('m18kSendBody')}
        name="body"
        required
        error={errors.fieldError('body')}
      >
        {(props) => (
          <TextArea
            {...props}
            name="body"
            required
            dir="auto"
            rows={11}
            minLength={20}
            maxLength={4000}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            data-testid="renewal-send-body"
          />
        )}
      </Field>
    </ActForm>
  );
}
