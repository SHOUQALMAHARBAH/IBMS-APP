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
import {
  Badge,
  Button,
  Field,
  Note,
  Select,
  SidePanel,
  TextArea,
  TextInput,
} from '../ui';
import { ActForm } from '../ui/ActForm';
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
  BEFORE_THE_LAW: 'm6AppStateBeforeLaw',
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
              : application.state === 'AWAITING_INSURER' ||
                  application.state === 'BEFORE_THE_LAW'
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
        {/* No last day when the receipt is before the law applies — in any state. Said, and never
            handed to `formatDate`, which prints 1970 for a null. */}
        {application.lastDayToRefuse === null
          ? t('m6AppNoPeriod')
          : t('m6AppLastDay', {
              التاريخ: formatDate(application.lastDayToRefuse, language),
            })}
      </p>
      {application.state === 'BEFORE_THE_LAW' ? (
        <Note
          tone="info"
          data-testid={`application-before-law-${application.id}`}
        >
          {application.lawAppliesFrom
            ? t('m6AppBeforeLawExplain', {
                التاريخ: formatDate(application.lawAppliesFrom, language),
              })
            : t('m6AppBeforeLawExplainNoDate')}
        </Note>
      ) : null}
      {application.state === 'DEEMED_ACCEPTED' ? (
        <Note tone="info" data-testid={`application-deemed-${application.id}`}>
          {t('m6AppDeemedExplain', {
            العدد: application.workingDays,
            المادة: application.article,
          })}
        </Note>
      ) : null}
      {late ? (
        <Note
          tone="warning"
          data-testid={`application-late-refusal-${application.id}`}
        >
          {t(
            late.inWriting
              ? 'm6AppLateRefusalWritten'
              : 'm6AppUnwrittenRefusal',
            {
              التاريخ: formatDate(late.respondedOn, language),
            },
          )}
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
      >
        {/*
          🔴 WALK 2 ROW 14 — THE ACT IS A FORM AND THE BUTTON WORKS.
          It was a `SidePanel` FOOTER button reading `disabled={kind === '' || on === ''}`, which
          is the emptiness check `required` states. ⛔ And the footer is not kept with a reason
          bolted on: a footer renders OUTSIDE the panel's content region, so a form there cannot
          wrap its own fields — and this panel's footer held nothing but that one button, so the
          submit moves into the content and the panel's own head keeps «إغلاق».
        */}
        <ActForm
          labels={{
            kind: t('m6AppRespKind'),
            respondedOn: t('m6AppRespOn'),
          }}
          onValidSubmit={() => void save()}
          submitLabel={t('m6AppRespond')}
          busy={busy}
          style={m6StackStyle}
          submitTestId="application-response-save"
        >
          {error ? <p role="alert">{error}</p> : null}
          <Field label={t('m6AppRespKind')} name="kind" required>
            {(props) => (
              <Select
                {...props}
                name="kind"
                required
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
            name="respondedOn"
            value={on}
            onChange={setOn}
            notFuture
            required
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
        </ActForm>
      </SidePanel>
    </div>
  );
}
