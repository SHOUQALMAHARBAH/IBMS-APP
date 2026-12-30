'use client';

import { useState } from 'react';

import { useLanguage } from '../../lib/i18n/language-context';
import { useFieldErrors } from '../../lib/i18n/use-field-errors';
import {
  recordRenewalRequest,
  type RenewalCaseRecord,
} from '../../lib/renewal/renewal-api';
import { ActForm, Field, Note, Select, SidePanel } from '../ui';
import { DateField } from '../ui/DateField';
import {
  rrCheckLabelStyle,
  rrCheckStyle,
  rrFormStyle,
  rrQuietStyle,
} from './renewal-record.styles';

type Answer = 'ACCEPTED' | 'REFUSED';

/**
 * MODULE 18 ITEM 6 — the days the renewal request of Law 11/2026 art. 29/ج is counted from: the
 * day it was made, the day it reached the insurer, the insurer's answer with its day, and «unless
 * agreed otherwise».
 *
 * The panel opens with what is recorded. Only what the employee CHANGED is sent: a box he cleared
 * goes as `null` and erases the stored value, a box he left alone is not sent at all — so a
 * correction of one day cannot overwrite another.
 *
 * ⛔ It decides nothing. The state is computed by the api and shown on the record; nothing is
 * issued here or there.
 */
export function RenewalRequestPanel({
  record,
  onClose,
  onSaved,
}: {
  record: RenewalCaseRecord;
  onClose: () => void;
  onSaved: (record: RenewalCaseRecord) => Promise<void> | void;
}) {
  const { t } = useLanguage();
  const stored = record.request;
  const [busy, setBusy] = useState(false);
  const [nothingChanged, setNothingChanged] = useState(false);
  const [requestedOn, setRequestedOn] = useState(stored.requestedOn ?? '');
  const [reachedInsurerOn, setReachedInsurerOn] = useState(
    stored.reachedInsurerOn ?? '',
  );
  const [answer, setAnswer] = useState<string>(stored.answer ?? '');
  const [answeredOn, setAnsweredOn] = useState(stored.answeredOn ?? '');
  const [agreedOtherwise, setAgreedOtherwise] = useState(
    stored.agreedOtherwise === true,
  );
  const labels = {
    requestedOn: t('m18kFieldRequestedOn'),
    reachedInsurerOn: t('m18kFieldReachedOn'),
    answer: t('m18kFieldAnswer'),
    answeredOn: t('m18kFieldAnsweredOn'),
    agreedOtherwise: t('m18rRequestAgreedOtherwise'),
  };
  const errors = useFieldErrors(labels);

  /** `undefined`: untouched, not sent. `null`: cleared. */
  const changedDay = (now: string, before: string | null) =>
    now === (before ?? '') ? undefined : now === '' ? null : now;

  async function save() {
    // With no answer there is no day of an answer: the box is gone and its stored day goes with it.
    const answeredNow = answer === '' ? '' : answeredOn;
    const body = {
      requestedOn: changedDay(requestedOn, stored.requestedOn),
      reachedInsurerOn: changedDay(reachedInsurerOn, stored.reachedInsurerOn),
      answer:
        answer === (stored.answer ?? '')
          ? undefined
          : answer === ''
            ? null
            : (answer as Answer),
      answeredOn: changedDay(answeredNow, stored.answeredOn),
      agreedOtherwise:
        agreedOtherwise === (stored.agreedOtherwise === true)
          ? undefined
          : agreedOtherwise,
    };
    if (Object.values(body).every((value) => value === undefined)) {
      errors.clear();
      setNothingChanged(true);
      return;
    }
    setNothingChanged(false);
    setBusy(true);
    errors.clear();
    try {
      const saved = await recordRenewalRequest(record.id, body);
      await onSaved(saved as unknown as RenewalCaseRecord);
    } catch (err) {
      errors.capture(err, 'm18kActionError');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SidePanel
      open
      heading={t('m18kActRequest')}
      closeLabel={t('commonClose')}
      onClose={onClose}
      error={
        errors.banner ??
        (nothingChanged ? t('m18kRequestNothingChanged') : null)
      }
      testId="renewal-request-panel"
    >
      <p style={rrQuietStyle}>{t('m18kRequestPanelHint')}</p>
      <ActForm
        labels={labels}
        serverError={errors.fieldError}
        onValidSubmit={save}
        submitLabel={t('m18kActRequest')}
        busyLabel={t('commonWorking')}
        busy={busy}
        variant="primary"
        style={rrFormStyle}
        submitTestId="renewal-request-save"
      >
        <DateField
          label={t('m18kFieldRequestedOn')}
          name="requestedOn"
          notFuture
          value={requestedOn}
          onChange={setRequestedOn}
          error={errors.fieldError('requestedOn')}
          testId="renewal-request-requested-on"
        />
        <DateField
          label={t('m18kFieldReachedOn')}
          name="reachedInsurerOn"
          notFuture
          value={reachedInsurerOn}
          onChange={setReachedInsurerOn}
          error={errors.fieldError('reachedInsurerOn')}
          testId="renewal-request-reached-on"
        />
        <Field
          label={t('m18kFieldAnswer')}
          name="answer"
          error={errors.fieldError('answer')}
        >
          {(props) => (
            <Select
              {...props}
              name="answer"
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              data-testid="renewal-request-answer"
            >
              <option value="">{t('m18kAnswerNone')}</option>
              <option value="ACCEPTED">{t('m18kAnswerAccepted')}</option>
              <option value="REFUSED">{t('m18kAnswerRefused')}</option>
            </Select>
          )}
        </Field>
        {answer !== '' ? (
          <DateField
            label={t('m18kFieldAnsweredOn')}
            name="answeredOn"
            required
            notFuture
            value={answeredOn}
            onChange={setAnsweredOn}
            error={errors.fieldError('answeredOn')}
            testId="renewal-request-answered-on"
          />
        ) : null}
        <label style={rrCheckLabelStyle}>
          <input
            type="checkbox"
            name="agreedOtherwise"
            style={rrCheckStyle}
            checked={agreedOtherwise}
            onChange={(e) => setAgreedOtherwise(e.target.checked)}
            data-testid="renewal-request-agreed-otherwise"
          />
          {t('m18rRequestAgreedOtherwise')}
        </label>
        <Note tone="neutral">{t('m18kRequestIssuesNothing')}</Note>
      </ActForm>
    </SidePanel>
  );
}
