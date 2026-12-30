'use client';

import { useState } from 'react';

import { useLanguage } from '../../lib/i18n/language-context';
import { formatNumber } from '../../lib/i18n/format';
import { useFieldErrors } from '../../lib/i18n/use-field-errors';
import {
  RENEWAL_LOST_REASONS,
  RENEWAL_NOTE_MIN_LENGTH,
  recordRenewalOutcome,
  type RenewalCaseRecord,
  type RenewalLostReason,
} from '../../lib/renewal/renewal-api';
import { RENEWAL_LOST_REASON_WORD } from '../../lib/renewal/renewal-words';
import { ActForm, Field, Note, Select, SidePanel, TextArea } from '../ui';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { rrFormStyle, rrQuietStyle } from './renewal-record.styles';

type Ending = 'RENEWED' | 'LOST' | 'NOT_WANTED';

/** Renewing where the terms got worse or the risk changed, and too few insurers were asked. */
export function renewingAsksWhyNotRemarketed(
  record: RenewalCaseRecord,
): boolean {
  return (
    record.requiresRemarketing &&
    record.minInsurers !== null &&
    record.insurersAsked < record.minInsurers
  );
}

/**
 * MODULE 18 ITEM 8 — the ONLY way a renewal ends: renewed, not renewed through the office with its
 * reason, or not wanted by the customer.
 *
 * ⛔ «جُدّدت» is recorded only where the renewal opportunity already has its new policy ISSUED, and
 * then it is the only ending: the api refuses «lost» and «not wanted» for a renewal whose policy is
 * issued (`RENEWAL_HAS_A_NEW_POLICY`), so the panel states it and offers no choice. Whether it is
 * with the same insurer or another is read off that policy by the api, never chosen here.
 * ⛔ And nothing is issued by this panel: it records how the renewal ended.
 *
 * The licence gate and the vacant-post declaration are the api's and the shell's: a refusal of the
 * first is worded like every other, and the second opens its own window and sends this same request
 * again.
 */
export function RenewalOutcomePanel({
  record,
  onClose,
  onSaved,
}: {
  record: RenewalCaseRecord;
  onClose: () => void;
  onSaved: (record: RenewalCaseRecord) => Promise<void> | void;
}) {
  const { language, t } = useLanguage();
  const mayRenew = record.newPolicy !== null;
  const asksWhy = renewingAsksWhyNotRemarketed(record);

  const [busy, setBusy] = useState(false);
  // With its new policy issued a renewal is renewed: the api refuses every other ending, so
  // there is nothing to choose and the ending is stated.
  const [ending, setEnding] = useState<string>(mayRenew ? 'RENEWED' : '');
  const [reason, setReason] = useState<string>('');
  const [note, setNote] = useState('');
  const [notRemarketedReason, setNotRemarketedReason] = useState('');
  const labels = {
    outcome: t('m18kFieldOutcome'),
    reason: t('m18kFieldLostReason'),
    note: t('m18kFieldOutcomeNote'),
    notRemarketedReason: t('m18kFieldNotRemarketed'),
  };
  const errors = useFieldErrors(labels);

  async function save() {
    setBusy(true);
    errors.clear();
    try {
      const saved = await recordRenewalOutcome(record.id, {
        outcome: ending as Ending,
        reason:
          ending === 'LOST' && reason !== ''
            ? (reason as RenewalLostReason)
            : undefined,
        note: ending !== 'RENEWED' && note.trim() ? note.trim() : undefined,
        notRemarketedReason:
          ending === 'RENEWED' && asksWhy
            ? notRemarketedReason.trim() || undefined
            : undefined,
      });
      await onSaved(saved as unknown as RenewalCaseRecord);
    } catch (err) {
      errors.capture(err, 'm18kActionError');
    } finally {
      setBusy(false);
    }
  }

  const noteIsRequired = ending === 'LOST' && reason === 'OTHER';
  const newPolicyNumber = record.newPolicy?.policyNumber ?? null;
  const newPolicyName =
    newPolicyNumber !== null && newPolicyNumber !== ''
      ? ltrIsolate(newPolicyNumber)
      : t('m18kPolicyNoNumber');

  return (
    <SidePanel
      open
      heading={t('m18rStepRecordOutcome')}
      closeLabel={t('commonClose')}
      onClose={onClose}
      error={errors.banner}
      testId="renewal-outcome-panel"
    >
      <p style={rrQuietStyle}>{t('m18kOutcomeFinal')}</p>
      <ActForm
        labels={labels}
        serverError={errors.fieldError}
        onValidSubmit={save}
        submitLabel={t('m18rStepRecordOutcome')}
        busyLabel={t('commonWorking')}
        busy={busy}
        variant="primary"
        style={rrFormStyle}
        submitTestId="renewal-outcome-save"
      >
        {mayRenew ? (
          <Note tone="neutral" data-testid="renewal-outcome-new-policy">
            {t('m18kOutcomeRenewedNames', {
              الوثيقة: newPolicyName,
            })}
          </Note>
        ) : (
          <>
            <Field
              label={t('m18kFieldOutcome')}
              name="outcome"
              required
              error={errors.fieldError('outcome')}
            >
              {(props) => (
                <Select
                  {...props}
                  name="outcome"
                  required
                  value={ending}
                  onChange={(e) => setEnding(e.target.value)}
                  data-testid="renewal-outcome-ending"
                >
                  <option value="">{t('m18kChoose')}</option>
                  <option value="LOST">{t('m18rOutcomeLost')}</option>
                  <option value="NOT_WANTED">
                    {t('m18rOutcomeNotWanted')}
                  </option>
                </Select>
              )}
            </Field>
            <p
              style={rrQuietStyle}
              data-testid="renewal-outcome-renewed-not-offered"
            >
              {t('m18kOutcomeRenewedNotOffered')}
            </p>
          </>
        )}

        {ending === 'RENEWED' && asksWhy ? (
          <Field
            label={t('m18kFieldNotRemarketed')}
            name="notRemarketedReason"
            required
            hint={t('m18kNotRemarketedHint', {
              العدد: formatNumber(record.insurersAsked, language),
              الحدّ: formatNumber(record.minInsurers ?? 0, language),
              الأحرف: formatNumber(RENEWAL_NOTE_MIN_LENGTH, language),
            })}
            error={errors.fieldError('notRemarketedReason')}
          >
            {(props) => (
              <TextArea
                {...props}
                name="notRemarketedReason"
                dir="auto"
                rows={3}
                required
                minLength={RENEWAL_NOTE_MIN_LENGTH}
                maxLength={1000}
                value={notRemarketedReason}
                onChange={(e) => setNotRemarketedReason(e.target.value)}
                data-testid="renewal-outcome-not-remarketed"
              />
            )}
          </Field>
        ) : null}

        {ending === 'LOST' ? (
          <Field
            label={t('m18kFieldLostReason')}
            name="reason"
            required
            error={errors.fieldError('reason')}
          >
            {(props) => (
              <Select
                {...props}
                name="reason"
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                data-testid="renewal-outcome-reason"
              >
                <option value="">{t('m18kChoose')}</option>
                {RENEWAL_LOST_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {t(RENEWAL_LOST_REASON_WORD[r])}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        ) : null}

        {ending === 'LOST' || ending === 'NOT_WANTED' ? (
          <Field
            label={t('m18kFieldOutcomeNote')}
            name="note"
            required={noteIsRequired}
            hint={
              noteIsRequired
                ? t('m18kOutcomeNoteHintOther', {
                    الحدّ: formatNumber(RENEWAL_NOTE_MIN_LENGTH, language),
                  })
                : undefined
            }
            error={errors.fieldError('note')}
          >
            {(props) => (
              <TextArea
                {...props}
                name="note"
                dir="auto"
                rows={3}
                required={noteIsRequired}
                minLength={noteIsRequired ? RENEWAL_NOTE_MIN_LENGTH : undefined}
                maxLength={1000}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                data-testid="renewal-outcome-note"
              />
            )}
          </Field>
        ) : null}
      </ActForm>
    </SidePanel>
  );
}
