'use client';

import { useState } from 'react';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatDate } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  recordApplicationResponse,
  type ApplicationState,
  type InsuranceApplication,
} from '../../lib/rfq/module-6-api';
import { Badge, Button, Field, Note, Select, SidePanel, TextArea, TextInput } from '../ui';
import { DateField } from '../ui/DateField';
import { ApplicationCorrections } from './ApplicationCorrections';
import {
  m6CheckLabelStyle,
  m6CheckStyle,
  m6QuietStyle,
  m6StackStyle,
} from './module6.styles';

export const APPLICATION_STATE_KEY: Record<ApplicationState, TranslationKey> = {
  AWAITING_INSURER: 'm6AppStateAwaiting',
  ACCEPTED: 'm6AppStateAccepted',
  REFUSED: 'm6AppStateRefused',
  DEEMED_ACCEPTED: 'm6AppStateDeemed',
};

/**
 * 🔴 LAW 11 OF 2026, ART. 4/b — the standing of one formal application.
 *
 * Fourteen working days from the day THE COMPANY RECEIVED the application (not from the request
 * for quotes) with no written refusal: the application reads «مقبول حكماً» with the article.
 * ⛔ It issues nothing. And a refusal that arrives late, or is not in writing, is shown BESIDE
 * the state — its own line under it — never in its place.
 */
export function ApplicationStanding({
  application,
  canManage,
  onChanged,
}: {
  application: InsuranceApplication;
  canManage: boolean;
  onChanged: () => void;
}) {
  const { t, language } = useLanguage();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<'ACCEPTED' | 'REFUSED' | ''>('');
  const [on, setOn] = useState('');
  const [written, setWritten] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (kind === '' || on === '') return;
    setBusy(true);
    setError(null);
    try {
      await recordApplicationResponse(application.id, {
        kind,
        respondedOn: on,
        inWriting: written,
        note: note.trim() || undefined,
      });
      setOpen(false);
      setKind('');
      setOn('');
      setWritten(false);
      setNote('');
      onChanged();
    } catch (err) {
      setError(actionErrorText(err, t, 'm6AppRespError'));
    } finally {
      setBusy(false);
    }
  }

  const late = application.lateOrUnwrittenRefusal ?? null;

  return (
    <div
      style={m6StackStyle}
      data-testid={`application-${application.id}`}
      data-application-state={application.state}
    >
      <div>
        <Badge
          tone={
            application.state === 'REFUSED'
              ? 'danger'
              : application.state === 'AWAITING_INSURER'
                ? 'neutral'
                : 'success'
          }
        >
          {t(APPLICATION_STATE_KEY[application.state])}
        </Badge>
      </div>
      <p style={m6QuietStyle}>
        {t('m6AppReceivedLine', {
          التاريخ: formatDate(application.receivedByInsurerOn, language),
        })}
        {' · '}
        {t('m6AppLastDay', {
          التاريخ: formatDate(application.lastDayToRefuse, language),
        })}
      </p>
      {application.state === 'DEEMED_ACCEPTED' ? (
        <Note tone="info" data-testid={`application-deemed-${application.id}`}>
          {t('m6AppDeemedExplain', {
            العدد: application.workingDays,
            المادة: application.article,
          })}
        </Note>
      ) : null}
      {late ? (
        <Note tone="warning" data-testid={`application-late-refusal-${application.id}`}>
          {t(late.inWriting ? 'm6AppLateRefusalWritten' : 'm6AppUnwrittenRefusal', {
            التاريخ: formatDate(late.respondedOn, language),
          })}
        </Note>
      ) : null}
      {canManage ? (
        <div>
          <Button
            variant="secondary"
            onClick={() => {
              setError(null);
              setOpen(true);
            }}
            data-testid={`application-respond-${application.id}`}
          >
            {t('m6AppRespond')}
          </Button>
        </div>
      ) : null}
      <ApplicationCorrections
        application={application}
        canManage={canManage}
        onChanged={onChanged}
      />
      <SidePanel
        open={open}
        heading={t('m6AppRespond')}
        closeLabel={t('commonClose')}
        onClose={() => setOpen(false)}
        testId="application-response-panel"
        footer={
          <Button
            variant="primary"
            loading={busy}
            disabled={kind === '' || on === ''}
            onClick={() => void save()}
            data-testid="application-response-save"
          >
            {t('m6AppRespond')}
          </Button>
        }
      >
        <div style={m6StackStyle}>
          {error ? <p role="alert">{error}</p> : null}
          <Field label={t('m6AppRespKind')}>
            {(props) => (
              <Select
                {...props}
                value={kind}
                onChange={(e) =>
                  setKind(e.target.value as 'ACCEPTED' | 'REFUSED' | '')
                }
                data-testid="application-response-kind"
              >
                <option value="">{t('m6FormChoose')}</option>
                <option value="ACCEPTED">{t('m6AppRespAccepted')}</option>
                <option value="REFUSED">{t('m6AppRespRefused')}</option>
              </Select>
            )}
          </Field>
          <DateField
            label={t('m6AppRespOn')}
            value={on}
            onChange={setOn}
            notFuture
            testId="application-response-on"
          />
          <label style={m6CheckLabelStyle}>
            <TextInput
              type="checkbox"
              style={m6CheckStyle}
              checked={written}
              onChange={(e) => setWritten(e.target.checked)}
              data-testid="application-response-written"
            />
            <span>{t('m6AppRespWritten')}</span>
          </label>
          <Field label={t('m6AppRespNote')}>
            {(props) => (
              <TextArea
                {...props}
                value={note}
                rows={2}
                maxLength={1000}
                onChange={(e) => setNote(e.target.value)}
              />
            )}
          </Field>
        </div>
      </SidePanel>
    </div>
  );
}
