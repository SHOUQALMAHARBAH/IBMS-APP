'use client';

import { useState } from 'react';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatDate, formatDateTime } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  correctApplicationReceiptDate,
  withdrawApplicationResponse,
  type InsuranceApplication,
} from '../../lib/rfq/module-6-api';
import { Button, Field, Note, SidePanel, TextArea } from '../ui';
import { DateField } from '../ui/DateField';
import {
  m6QuietStyle,
  m6RowStyle,
  m6StackStyle,
  m6StruckStyle,
} from './module6.styles';

/** The database's own floor (`InsuranceApplicationCorrection_reason_length`), mirrored. */
const REASON_MIN = 10;

/**
 * MODULE 19 PART 0 ITEM 5 — A MISTYPED RECEIPT DATE, A MISTYPED COMPANY ANSWER.
 *
 * The date starts a LEGAL count, so it is never edited in place: a correction is a new row, with
 * its reason, and the earlier value stays visible here with who corrected it and when. A
 * withdrawn answer stays on the list, struck.
 *
 * ⚠️ Every list is read as `?? []` — a fixture that answers this route with the body it had
 * before these fields existed must not take the page down (the class PR 119 and PR 120 met).
 */
export function ApplicationCorrections({
  application,
  canManage,
  onChanged,
}: {
  application: InsuranceApplication;
  canManage: boolean;
  onChanged: () => void;
}) {
  const { t, language } = useLanguage();
  // `null` = closed · 'date' = the receipt date · otherwise the id of the answer to withdraw.
  const [target, setTarget] = useState<string | null>(null);
  const [on, setOn] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const corrections = application?.corrections ?? [];
  const responses = application?.responses ?? [];
  const first = application?.receivedByInsurerOnAsFirstRecorded ?? null;
  const dateWasCorrected =
    first !== null &&
    first.split('T')[0] !== application.receivedByInsurerOn.split('T')[0];

  function open(next: string) {
    setError(null);
    setOn('');
    setReason('');
    setTarget(next);
  }

  async function save() {
    if (target === null) return;
    setBusy(true);
    setError(null);
    try {
      if (target === 'date') {
        await correctApplicationReceiptDate(application.id, {
          receivedByInsurerOn: on,
          reason: reason.trim(),
        });
      } else {
        await withdrawApplicationResponse(application.id, target, {
          reason: reason.trim(),
        });
      }
      setTarget(null);
      onChanged();
    } catch (err) {
      setError(actionErrorText(err, t, 'm19AppCorrectionError'));
    } finally {
      setBusy(false);
    }
  }

  const ready =
    reason.trim().length >= REASON_MIN && (target !== 'date' || on !== '');

  return (
    <>
      {dateWasCorrected ? (
        <p
          style={m6QuietStyle}
          data-testid={`application-first-recorded-${application.id}`}
        >
          {t('m19AppFirstRecorded', {
            التاريخ: formatDate(first, language),
          })}
        </p>
      ) : null}
      {responses.length > 0 ? (
        <div
          style={m6StackStyle}
          data-testid={`application-responses-${application.id}`}
        >
          <strong>{t('m19AppResponses')}</strong>
          {responses.map((response, index) => (
            <div
              key={response.id ?? index}
              style={m6RowStyle}
              data-response-withdrawn={response.withdrawn ? 'true' : 'false'}
            >
              <span style={response.withdrawn ? m6StruckStyle : undefined}>
                {t('m19AppResponseLine', {
                  النوع: t(
                    response.kind === 'ACCEPTED'
                      ? 'm6AppRespAccepted'
                      : 'm6AppRespRefused',
                  ),
                  التاريخ: formatDate(response.respondedOn, language),
                })}
              </span>
              {response.withdrawn ? (
                <span style={m6QuietStyle}>{t('m19AppResponseWithdrawn')}</span>
              ) : canManage && response.id ? (
                <Button
                  variant="secondary"
                  onClick={() => open(response.id as string)}
                  data-testid={`application-withdraw-${response.id}`}
                >
                  {t('m19AppWithdraw')}
                </Button>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
      {corrections.length > 0 ? (
        <div
          style={m6StackStyle}
          data-testid={`application-corrections-${application.id}`}
        >
          <strong>{t('m19AppCorrections')}</strong>
          {corrections.map((c) => (
            <p key={c.id} style={m6QuietStyle} data-correction-kind={c.kind}>
              {c.kind === 'RECEIPT_DATE'
                ? t('m19AppCorrectionDate', {
                    السابق: c.previousReceivedOn
                      ? formatDate(c.previousReceivedOn, language)
                      : t('commonEmptyField'),
                    الجديد: c.correctedReceivedOn
                      ? formatDate(c.correctedReceivedOn, language)
                      : t('commonEmptyField'),
                    الاسم: c.correctedByName ?? t('commonEmptyField'),
                    الوقت: formatDateTime(c.correctedAt, language),
                    السبب: c.reason,
                  })
                : t('m19AppCorrectionWithdrawn', {
                    الاسم: c.correctedByName ?? t('commonEmptyField'),
                    الوقت: formatDateTime(c.correctedAt, language),
                    السبب: c.reason,
                  })}
            </p>
          ))}
        </div>
      ) : null}
      {canManage ? (
        <div>
          <Button
            variant="secondary"
            onClick={() => open('date')}
            data-testid={`application-correct-date-${application.id}`}
          >
            {t('m19AppCorrectDate')}
          </Button>
        </div>
      ) : null}
      <SidePanel
        open={target !== null}
        heading={t(target === 'date' ? 'm19AppCorrectDate' : 'm19AppWithdraw')}
        closeLabel={t('commonClose')}
        onClose={() => setTarget(null)}
        testId="application-correction-panel"
        footer={
          <Button
            variant="primary"
            loading={busy}
            disabled={!ready}
            onClick={() => void save()}
            data-testid="application-correction-save"
          >
            {t('m19AppSave')}
          </Button>
        }
      >
        <div style={m6StackStyle}>
          {error ? <p role="alert">{error}</p> : null}
          {target === 'date' ? (
            <DateField
              label={t('m19AppCorrectedDate')}
              value={on}
              onChange={setOn}
              notFuture
              testId="application-correction-date"
            />
          ) : (
            <Note tone="info">{t('m19AppWithdrawHint')}</Note>
          )}
          <Field label={t('m19AppReason')} hint={t('m19AppReasonHint')}>
            {(props) => (
              <TextArea
                {...props}
                value={reason}
                rows={3}
                maxLength={1000}
                onChange={(e) => setReason(e.target.value)}
                data-testid="application-correction-reason"
              />
            )}
          </Field>
        </div>
      </SidePanel>
    </>
  );
}
