'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import type { PackagePassword } from '../../lib/handed-package';
import { actionErrorText } from '../../lib/i18n/action-error';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { formatDateTime } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  getRfqMail,
  rfqMailArrived,
  sendRfqMail,
  type RfqMailDraft,
  type RfqMailOutcome,
  type SendReadinessLine,
} from '../../lib/rfq/module-6-api';
import {
  ActForm,
  Button,
  Field,
  Ltr,
  Note,
  Select,
  SidePanel,
  Spinner,
  TextArea,
  TextInput,
} from '../ui';
import { m6QuietStyle, m6RowStyle, m6StackStyle } from './module6.styles';

const ADDRESS_OF: Record<
  RfqMailDraft['addresses'][number]['of'],
  TranslationKey
> = {
  RFQ: 'c2MailOfQuotes',
  COMPANY: 'c2MailOfCompany',
  RELATIONS: 'c2MailOfRelations',
  CLAIMS: 'c2MailOfClaims',
};

const NOT_SENT: Partial<Record<RfqMailOutcome, TranslationKey>> = {
  NOT_CONFIGURED: 'c2DrMailNeedsMailbox',
  CREDENTIAL_REJECTED: 'c2MailRejected',
  SEND_FAILED: 'c2MailNotSent',
};

/**
 * ط٥٩ — one request to one company, from the office's own mailbox: to an address its record holds, in
 * words the employee may change, with the package he would have downloaded. What opens the package is
 * handed back to him and is not in the message.
 */
export function RfqMailPanel({
  line,
  companyName,
  onClose,
  onLeft,
}: {
  line: SendReadinessLine;
  companyName: string;
  onClose: () => void;
  /** It left, or may have; null when he answered for an earlier one. */
  onLeft: (shown: PackagePassword | null) => void;
}) {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const [draft, setDraft] = useState<RfqMailDraft | null>(null);
  const [to, setTo] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const id = line.submissionId;

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const answer = await getRfqMail(id);
        if (cancelled) return;
        setDraft(answer);
        setTo(answer.addresses[0]?.email ?? '');
        setSubject(answer.subject);
        setBody(answer.body);
      } catch (err) {
        if (!cancelled) setError(actionErrorText(err, t, 'c2MailLoadError'));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, t]);

  async function run(act: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await act();
    } catch (err) {
      setError(actionErrorText(err, t, 'c2MailNotSent'));
      // Somebody else may have begun it meanwhile: the question is asked from what stands now.
      await getRfqMail(id).then(setDraft, () => undefined);
    } finally {
      setBusy(false);
    }
  }

  const earlier = draft?.mayHaveArrived ?? null;
  const send = () =>
    run(async () => {
      const { outcome, password } = await sendRfqMail(id, {
        to,
        subject: subject.trim(),
        body: body.trim(),
        evenIfArrived: earlier !== null,
      });
      if (password === null) {
        setError(t(NOT_SENT[outcome] ?? 'c2MailNotSent'));
        return;
      }
      onLeft({
        password,
        fileName: '',
        mailed: { to, mayHaveArrived: outcome === 'MAY_HAVE_ARRIVED' },
      });
    });

  return (
    <SidePanel
      open
      heading={t('c2MailHeading', { الشركة: companyName })}
      closeLabel={t('commonClose')}
      onClose={onClose}
      error={error}
      testId="rfq-mail-panel"
    >
      {draft === null ? (
        error === null ? (
          <Spinner label={t('commonLoading')} />
        ) : null
      ) : draft.addresses.length === 0 ? (
        <Note tone="warning" data-testid="rfq-mail-no-address">
          {t('c2MailNoAddress')}{' '}
          {hasPermission(user, 'insurer.read') ? (
            <Link href={`/insurers/${line.insurerId}`}>
              {t('c2MailOpenCompany')}
            </Link>
          ) : null}
        </Note>
      ) : (
        <ActForm
          labels={{
            to: t('c2MailTo'),
            subject: t('c2MailSubject'),
            body: t('c2MailBody'),
          }}
          style={m6StackStyle}
          submitLabel={t(earlier === null ? 'c2MailSend' : 'c2MailSendAgain')}
          onValidSubmit={send}
          busy={busy}
          submitTestId="rfq-mail-send"
        >
          {earlier !== null ? (
            <Note tone="warning" data-testid="rfq-mail-may-have-arrived">
              {t('c2MailCutOff', {
                الموظف: earlier.byName,
                الوقت: formatDateTime(earlier.at, language),
              })}
              <div style={m6RowStyle}>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await rfqMailArrived(id);
                      onLeft(null);
                    })
                  }
                  data-testid="rfq-mail-arrived"
                >
                  {t('c2MailArrived')}
                </Button>
              </div>
            </Note>
          ) : null}
          <p style={m6QuietStyle} data-testid="rfq-mail-from">
            {t('c2MailFrom')} <Ltr>{draft.fromAddress ?? ''}</Ltr>
          </p>
          <Field label={t('c2MailTo')} name="to" required>
            {(props) => (
              <Select
                {...props}
                name="to"
                required
                value={to}
                onChange={(e) => setTo(e.target.value)}
                data-testid="rfq-mail-to"
              >
                {draft.addresses.map((row) => (
                  <option key={row.email} value={row.email}>
                    {[t(ADDRESS_OF[row.of]), row.name, ltrIsolate(row.email)]
                      .filter(Boolean)
                      .join(' · ')}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label={t('c2MailSubject')} name="subject" required>
            {(props) => (
              <TextInput
                {...props}
                name="subject"
                required
                maxLength={200}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                data-testid="rfq-mail-subject"
              />
            )}
          </Field>
          <Field label={t('c2MailBody')} name="body" required>
            {(props) => (
              <TextArea
                {...props}
                name="body"
                required
                dir="auto"
                rows={10}
                maxLength={5000}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                data-testid="rfq-mail-body"
              />
            )}
          </Field>
          <p style={m6QuietStyle}>{t('c2MailFileHint')}</p>
        </ActForm>
      )}
    </SidePanel>
  );
}
