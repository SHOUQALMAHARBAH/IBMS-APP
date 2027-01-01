'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';

import {
  CONSENT_TAKEN,
  ConsentForm,
  HandOverForm,
} from '../../../../components/customer-statement/StatementForms';
import { StatementSheetView } from '../../../../components/customer-statement/StatementSheetView';
import { plainLineStyle } from '../../../../components/customer-statement/statement.styles';
import { invoiceSectionStyle } from '../../../../components/finance/invoice.styles';
import { pageStackStyle } from '../../../../components/lead/lead.styles';
import { RecordPage } from '../../../../components/templates';
import {
  Badge,
  Button,
  Card,
  ErrorState,
  KeyValue,
  Note,
  SidePanel,
  SkeletonList,
} from '../../../../components/ui';
import { ApiError, isPermissionRefused } from '../../../../lib/auth/api-client';
import { useAuth } from '../../../../lib/auth/auth-context';
import { hasPermission } from '../../../../lib/auth/permissions';
import { savePdf } from '../../../../lib/customer-statement/save-file';
import {
  downloadCustomerStatement,
  getCustomerStatement,
  MESSAGE_CHANNEL_LABEL,
  SENT_STATE_LABEL,
  SENT_STATE_TONE,
  sendStatement,
  type SendOutcome,
  type StatementRecord,
} from '../../../../lib/customer-statement/statement-api';
import { actionErrorText } from '../../../../lib/i18n/action-error';
import { formatDate, formatDateTime } from '../../../../lib/i18n/format';
import { useLanguage } from '../../../../lib/i18n/language-context';
import { permissionRefusal } from '../../../../lib/i18n/permission-refusal';
import type { TranslationKey } from '../../../../lib/i18n/translations';

const OUTCOME: Readonly<Record<SendOutcome, TranslationKey>> = {
  SENT: 'm4OutcomeSent',
  NOT_CONFIGURED: 'm17StNotConnected',
  CREDENTIAL_REJECTED: 'm17StNotConnected',
  SEND_FAILED: 'm17StNotSent',
};

/**
 * MODULE 17 items 2, 4 and 6 — ONE STATEMENT: what it says, exactly as he will read it, and the ways it
 * reaches him. A statement is never changed: another period, or a corrected movement, is a new one.
 */
export default function CustomerStatementPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const canRead = hasPermission(user, 'customer-statement.prepare');
  const [statement, setStatement] = useState<StatementRecord | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [panel, setPanel] = useState<'send' | 'hand' | 'consent' | null>(null);
  const [busy, setBusy] = useState<'send' | 'file' | 'large' | null>(null);
  const [actError, setActError] = useState<string | null>(null);
  const [sent, setSent] = useState<{
    outcome: SendOutcome;
    devLink?: string;
  } | null>(null);

  const load = useCallback(async () => {
    try {
      setStatement(await getCustomerStatement(id));
      setLoadError(null);
    } catch (err) {
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusal(
              t,
              'm17StRefusalAct',
              'customer-statement.prepare',
            )
          : err instanceof ApiError && err.status === 404
            ? t('m17StNotFound')
            : actionErrorText(err, t, 'm17StLoadError'),
      );
    }
  }, [id, t]);

  useEffect(() => {
    if (!canRead) return;
    void (async () => {
      await load();
    })();
  }, [canRead, load]);

  if (!user) return null;
  const refused = canRead
    ? loadError
    : permissionRefusal(t, 'm17StRefusalAct', 'customer-statement.prepare');
  if (refused)
    return (
      <main style={pageStackStyle}>
        <ErrorState title={refused} />
      </main>
    );
  if (statement === null)
    return (
      <main style={pageStackStyle}>
        <SkeletonList rows={6} label={t('commonLoading')} />
      </main>
    );

  const { sending, mayHaveArrived, consent, link, customer } = statement;
  const canOpenFile = hasPermission(user, 'customer.360-view.read');
  // What stops a sending, each with the place it is put right.
  const stops: { sentence: string; href: string | null; link: string }[] = [
    ...(sending.mailboxConnected || sending.linkIsShownHere
      ? []
      : [
          {
            sentence: t('m4PnMailboxOff'),
            href: hasPermission(user, 'email.integration.read')
              ? '/settings/email'
              : null,
            link: t('m18kSendOpenMailbox'),
          },
        ]),
    ...sending.missing.map((what) => ({
      sentence: t(
        what === 'EMAIL'
          ? 'drStatementCustomerHasNoEmail'
          : 'drStatementCustomerHasNoIdentity',
      ),
      href: canOpenFile ? `/customers/${customer.id}` : null,
      link: t('m18kSendOpenCustomer'),
    })),
  ];

  async function download(large: boolean) {
    setBusy(large ? 'large' : 'file');
    setActError(null);
    try {
      savePdf(
        await downloadCustomerStatement(id, large),
        t(large ? 'm17CpFileNameLarge' : 'm17CpFileName'),
      );
    } catch (err) {
      setActError(actionErrorText(err, t, 'm17StDownloadError'));
    } finally {
      setBusy(null);
    }
  }

  async function send() {
    setBusy('send');
    setActError(null);
    setSent(null);
    try {
      setSent(await sendStatement(id, mayHaveArrived !== null));
      setPanel(null);
    } catch (err) {
      setActError(actionErrorText(err, t, 'm17StNotSent'));
    } finally {
      setBusy(null);
      // A message that was cut off is read again, so that the panel asks before another goes.
      await load();
    }
  }

  const linkStanding =
    link === null
      ? null
      : link.closedByWrongAnswers
        ? t('m17StLinkWrong')
        : link.openedAt && link.readableUntil
          ? t(
              new Date(link.readableUntil) < new Date()
                ? 'm17StOpenedAndEnded'
                : 'm17StOpenedAt',
              {
                الوقت: formatDateTime(link.openedAt, language),
                النهاية: formatDateTime(link.readableUntil, language),
              },
            )
          : link.neverLeft
            ? t('m17StLinkNeverLeft')
            : new Date(link.expiresAt) < new Date()
              ? t('m17StLinkExpired')
              : t('m17StLinkOpen', {
                  الوقت: formatDateTime(link.expiresAt, language),
                });
  const everSent = statement.messages.some((m) => m.state !== 'FAILED');

  return (
    <main style={pageStackStyle}>
      <RecordPage
        monogram={t('m17StKindStatement').slice(0, 2)}
        name={t('m17StTitleOf', { العميل: customer.name })}
        status={null}
        facts={[
          {
            label: t('m17StColPeriod'),
            value: t('m17StPeriod', {
              من: formatDate(statement.from, language),
              إلى: formatDate(statement.to, language),
            }),
          },
          {
            label: t('m17StColPreparedBy'),
            value: (
              <bdi>
                {statement.scheduled
                  ? t('m17StBySchedule')
                  : statement.preparedByName}
              </bdi>
            ),
          },
          {
            label: t('m17StColPreparedOn'),
            value: formatDate(statement.preparedAt, language),
          },
        ]}
        primaryAction={
          <Button
            variant="primary"
            onClick={() => {
              setActError(null);
              setPanel('send');
            }}
            data-testid="statement-send-open"
          >
            {t('m17StSend')}
          </Button>
        }
        moreActions={
          <>
            <Button
              variant="secondary"
              loading={busy === 'file'}
              onClick={() => void download(false)}
              data-testid="statement-download"
            >
              {t('m17CpDownload')}
            </Button>
            <Button
              variant="secondary"
              loading={busy === 'large'}
              onClick={() => void download(true)}
              data-testid="statement-download-large"
            >
              {t('m17CpDownloadLarge')}
            </Button>
            <Button
              variant="secondary"
              onClick={() => setPanel('hand')}
              data-testid="statement-hand-over-open"
            >
              {t('m17StHandOver')}
            </Button>
          </>
        }
        journey={[]}
        journeyLabels={null}
        alerts={
          <>
            {actError && panel === null ? (
              <ErrorState title={actError} />
            ) : null}
            {sent ? (
              <Note
                tone={sent.outcome === 'SENT' ? 'info' : 'warning'}
                role="status"
                data-testid="statement-send-outcome"
              >
                {t(OUTCOME[sent.outcome])}
                {sent.devLink ? (
                  <>
                    {' '}
                    <a href={sent.devLink} data-testid="statement-dev-link">
                      {t('m17StDevLink')}
                    </a>
                  </>
                ) : null}
              </Note>
            ) : null}
            {mayHaveArrived ? (
              <Note tone="warning" data-testid="statement-may-have-arrived">
                {t('m17MsgCutOff', {
                  الموظف: mayHaveArrived.byName,
                  الوقت: formatDateTime(mayHaveArrived.at, language),
                })}
              </Note>
            ) : null}
          </>
        }
        tabs={[]}
        activeTab={null}
        onSelectTab={() => undefined}
        tabStripLabel={t('navCustomerStatements')}
        data-testid="statement-record"
      >
        <div style={invoiceSectionStyle}>
          <Card
            title={t('m17StReachedHeading')}
            data-testid="statement-reached"
          >
            {statement.messages.length === 0 &&
            statement.handOvers.length === 0 ? (
              <p style={plainLineStyle}>{t('m17StReachedNobody')}</p>
            ) : (
              <KeyValue
                rows={[
                  ...statement.messages.map((m) => ({
                    term: formatDateTime(m.at, language),
                    value: (
                      <>
                        {t('m17StByEmail')}{' '}
                        <Badge tone={SENT_STATE_TONE[m.state]}>
                          {t(SENT_STATE_LABEL[m.state])}
                        </Badge>{' '}
                        <bdi>{m.byName}</bdi>
                      </>
                    ),
                  })),
                  ...statement.handOvers.map((h) => ({
                    term: formatDate(h.handedOn, language),
                    value: (
                      <>
                        {t('m17StHandedOver')}:{' '}
                        {t(MESSAGE_CHANNEL_LABEL[h.channel])}{' '}
                        <bdi>{h.recordedByName}</bdi>
                      </>
                    ),
                  })),
                  ...((everSent || link?.openedAt) && linkStanding
                    ? [{ term: t('m17StLink'), value: linkStanding }]
                    : []),
                ]}
              />
            )}
          </Card>
          <Card
            title={t('m17EmHeading')}
            actions={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setPanel('consent')}
                data-testid="consent-open"
              >
                {t(consent ? 'm17EmWithdrawOpen' : 'm17EmOpen')}
              </Button>
            }
            data-testid="statement-consent"
          >
            <p style={plainLineStyle}>
              {consent
                ? t('m17EmInForce', {
                    التاريخ: formatDate(consent.givenOn, language),
                    الطريقة: t(CONSENT_TAKEN[consent.takenBy]),
                    الموظف: consent.recordedByName,
                  })
                : t('m17EmNone')}
            </p>
          </Card>
          <Card title={t('m17StSheetHeading')}>
            <StatementSheetView
              sheet={statement.sheet}
              topHeading={2}
              largeType={statement.largeType}
            />
          </Card>
        </div>
      </RecordPage>

      <SidePanel
        open={panel === 'send'}
        heading={t('m17StSend')}
        closeLabel={t('commonClose')}
        onClose={() => setPanel(null)}
        error={actError}
        testId="statement-send-panel"
        footer={
          <Button
            variant="primary"
            loading={busy === 'send'}
            disabled={stops.length > 0}
            onClick={() => void send()}
            data-testid="statement-send"
          >
            {t(mayHaveArrived ? 'm17MsgSendAgain' : 'm17StSendNow')}
          </Button>
        }
      >
        <div style={invoiceSectionStyle}>
          <p style={plainLineStyle}>{t('m17StSendIntro')}</p>
          {mayHaveArrived ? (
            <Note tone="warning" data-testid="statement-send-again-question">
              {t('m17MsgCutOff', {
                الموظف: mayHaveArrived.byName,
                الوقت: formatDateTime(mayHaveArrived.at, language),
              })}{' '}
              <strong>{t('m17MsgAgainQuestion')}</strong>
            </Note>
          ) : null}
          {stops.map((stop) => (
            <Note
              key={stop.sentence}
              tone="warning"
              data-testid="statement-send-stopped"
            >
              {stop.sentence}{' '}
              {stop.href ? <Link href={stop.href}>{stop.link}</Link> : null}
            </Note>
          ))}
          {!sending.mailboxConnected && sending.linkIsShownHere ? (
            <Note tone="info">{t('m17StLinkShownHere')}</Note>
          ) : null}
          {stops.length > 0 ? (
            <p style={plainLineStyle}>{t('m17StOrByHand')}</p>
          ) : null}
        </div>
      </SidePanel>
      <SidePanel
        open={panel === 'hand'}
        heading={t('m17StHandOver')}
        closeLabel={t('commonClose')}
        onClose={() => setPanel(null)}
        testId="statement-hand-over-panel"
      >
        <HandOverForm
          statementId={id}
          preparedOn={statement.preparedDay}
          onDone={async () => {
            await load();
            setPanel(null);
          }}
        />
      </SidePanel>
      <SidePanel
        open={panel === 'consent'}
        heading={t(consent ? 'm17EmWithdrawOpen' : 'm17EmOpen')}
        closeLabel={t('commonClose')}
        onClose={() => setPanel(null)}
        testId="statement-consent-panel"
      >
        <ConsentForm
          customerId={customer.id}
          inForce={consent !== null}
          onDone={async () => {
            await load();
            setPanel(null);
          }}
        />
      </SidePanel>
    </main>
  );
}
